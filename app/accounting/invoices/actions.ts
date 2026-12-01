'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission } from '@/lib/permissions';
import { findBestStrictProductMatch, MatchableProduct } from '@/lib/product-matcher';
import fs from 'fs';
import path from 'path';

export interface InvoiceItemProductMapping {
    invoiceItemId: string;
    mode: 'EXISTING' | 'CREATE';
    productId?: string;
    newName?: string;
    unit?: string;
}

export async function importInventoryFromInvoice(
    invoiceId: string,
    actionType: 'DEBT_ONLY' | 'INVENTORY_ONLY' | 'BOTH' = 'BOTH',
    toWarehouseId?: string,
    itemMappings?: InvoiceItemProductMapping[]
) {
    const user = await verifyActionPermission('ACCOUNTING_CREATE');
    const uId = (user as any).id;

    let targetWarehouseId = toWarehouseId;
    if (!targetWarehouseId || targetWarehouseId === 'W-0001') {
        const defaultWh = await prisma.warehouse.findFirst({ where: { isDefault: true } });
        if (defaultWh) targetWarehouseId = defaultWh.id;
        else {
            const anyWh = await prisma.warehouse.findFirst();
            if (anyWh) targetWarehouseId = anyWh.id;
            else throw new Error("Hệ thống chưa có Kho hàng nào. Vui lòng tạo ít nhất 1 Kho trước khi nhập.");
        }
    }

    return prisma.$transaction(async (tx: any) => {
        // 1. Fetch Supplier Invoice
        const invoice = await tx.supplierInvoice.findUnique({
            where: { id: invoiceId },
            include: { items: true }
        });

        if (!invoice) throw new Error("Không tìm thấy hóa đơn điện tử");
        if (invoice.status === 'COMPLETED') {
            throw new Error("Hóa đơn này đã hoàn tất nhập kho và ghi nhận công nợ");
        }
        if ((actionType === 'INVENTORY_ONLY' || actionType === 'BOTH') && invoice.status === 'INVENTORY_IMPORTED') {
            throw new Error("Hóa đơn này đã được nhập kho trước đó");
        }
        if ((actionType === 'DEBT_ONLY' || actionType === 'BOTH') && invoice.status === 'DEBT_RECORDED') {
            throw new Error("Hóa đơn này đã được ghi nhận công nợ trước đó");
        }
        if (!invoice.supplierId) throw new Error("Hóa đơn chưa được map với Nhà cung cấp nào");

        // Tính trạng thái kế tiếp và khóa bản ghi bằng conditional updateMany để chống double-import / double-debt
        let nextStatus = 'INVENTORY_IMPORTED';
        if (actionType === 'DEBT_ONLY') nextStatus = 'DEBT_RECORDED';
        if (actionType === 'BOTH') nextStatus = 'COMPLETED';
        if (invoice.status === 'DEBT_RECORDED' && actionType === 'INVENTORY_ONLY') nextStatus = 'COMPLETED';
        if (invoice.status === 'INVENTORY_IMPORTED' && actionType === 'DEBT_ONLY') nextStatus = 'COMPLETED';

        const disallowedStatuses =
            actionType === 'BOTH'
                ? ['COMPLETED', 'INVENTORY_IMPORTED', 'DEBT_RECORDED']
                : actionType === 'INVENTORY_ONLY'
                    ? ['COMPLETED', 'INVENTORY_IMPORTED']
                    : ['COMPLETED', 'DEBT_RECORDED'];

        const claimed = await tx.supplierInvoice.updateMany({
            where: {
                id: invoiceId,
                status: { notIn: disallowedStatuses }
            },
            data: { status: nextStatus }
        });
        if (claimed.count === 0) {
            throw new Error("Hóa đơn này đã được xử lý trước đó");
        }

        // 2. Resolve or Auto-Create Products safely (strict matching or explicit user mapping)
        const allProducts: MatchableProduct[] = await tx.product.findMany({
            select: { id: true, sku: true, name: true, unit: true, importPrice: true, salePrice: true, aliases: true, isActive: true }
        });
        const mappingByItemId = new Map<string, InvoiceItemProductMapping>();
        if (Array.isArray(itemMappings)) {
            itemMappings.forEach((m) => {
                if (m?.invoiceItemId) mappingByItemId.set(m.invoiceItemId, m);
            });
        }

        const generateUniqueSku = async () => {
            let pcount = await tx.product.count();
            let step = 1;
            while (true) {
                const candidate = `TSOL-${(pcount + step).toString().padStart(6, '0')}`;
                const exists = await tx.product.findUnique({ where: { sku: candidate }, select: { id: true } });
                if (!exists) return candidate;
                step++;
            }
        };

        const resolvedItems = [];
        for (const item of invoice.items) {
            const explicit = mappingByItemId.get(item.id);
            let product: MatchableProduct | null = null;

            if (explicit?.mode === 'EXISTING' && explicit.productId) {
                const found = await tx.product.findUnique({
                    where: { id: explicit.productId },
                    select: { id: true, sku: true, name: true, unit: true, importPrice: true, salePrice: true, isActive: true }
                });
                if (!found) {
                    throw new Error(`Sản phẩm được chọn cho dòng "${item.productName}" không tồn tại trong kho.`);
                }
                product = found;
            } else if (explicit?.mode === 'CREATE') {
                const newName = (explicit.newName || item.productName || '').trim();
                const pcode = await generateUniqueSku();
                product = await tx.product.create({
                    data: {
                        name: newName,
                        sku: pcode,
                        unit: (explicit.unit || 'Cái').trim() || 'Cái',
                        type: 'PRODUCT',
                        salePrice: 0,
                        importPrice: item.unitPrice > 0 ? item.unitPrice : 0,
                        taxRate: item.taxRate || 0,
                        description: null,
                        notes: `Tự động tạo từ Hóa đơn điện tử ${invoice.invoiceNumber}`,
                        isActive: true
                    }
                });
                if (product) allProducts.push(product);
            } else {
                // Safe fallback: STRICT matcher only (never blind `contains` substring match!)
                const strictMatch = findBestStrictProductMatch(item.productName, allProducts);
                if (strictMatch.product && strictMatch.ambiguousCandidates.length === 0) {
                    product = strictMatch.product;
                } else {
                    const pcode = await generateUniqueSku();
                    product = await tx.product.create({
                        data: {
                            name: item.productName.trim(),
                            sku: pcode,
                            unit: 'Cái',
                            type: 'PRODUCT',
                            salePrice: 0,
                            importPrice: item.unitPrice > 0 ? item.unitPrice : 0,
                            taxRate: item.taxRate || 0,
                            description: null,
                            notes: `Tự động tạo từ Hóa đơn điện tử ${invoice.invoiceNumber}`,
                            isActive: true
                        }
                    });
                    if (product) allProducts.push(product);
                }
            }

            if (!product) {
                throw new Error(`Không thể xác định sản phẩm cho dòng "${item.productName}"`);
            }

            resolvedItems.push({
                productId: product.id,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                taxRate: item.taxRate,
                totalPrice: item.totalPrice,
                taxAmount: item.quantity * item.unitPrice * ((item.taxRate || 0) / 100)
            });
        }

        // 3. Create the PurchaseBill if calculating Debt
        let code = '';
        if (actionType === 'DEBT_ONLY' || actionType === 'BOTH') {
            const count = await tx.purchaseBill.count();
            code = `PB-${(count + 1).toString().padStart(6, '0')}`;

            const bill = await tx.purchaseBill.create({
                data: {
                    code,
                    supplierInvoice: invoice.invoiceNumber,
                    supplierId: invoice.supplierId,
                    date: new Date(),
                    status: 'APPROVED', // Immediately approved as requested
                    totalAmount: invoice.totalAmount,
                    subTotal: invoice.totalAmount - invoice.taxAmount,
                    taxAmount: invoice.taxAmount,
                    creatorId: uId,
                    notes: `[NỘI BỘ] Tự động sinh từ hóa đơn điện tử ${invoice.invoiceNumber}. Các sản phẩm mới đã được tự động xuất vào thư viện kho.`,
                    items: {
                        create: resolvedItems.map((item: any) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            taxRate: item.taxRate,
                            taxAmount: item.taxAmount,
                            totalPrice: item.totalPrice
                        }))
                    }
                }
            });

            // 4. Update Supplier Debt (Cộng nợ)
            await tx.supplier.update({
                where: { id: invoice.supplierId },
                data: { totalDebt: { increment: bill.totalAmount } }
            });
        }

        // 5. Generate Inventory Transaction if Importing
        if (actionType === 'INVENTORY_ONLY' || actionType === 'BOTH') {
            const countTx = await tx.inventoryTransaction.count();
            const invTxCode = `IN-${(countTx + 1).toString().padStart(6, '0')}`; // Use count if PB code isn't available

            await tx.inventoryTransaction.create({
                data: {
                    code: invTxCode,
                    type: 'IN',
                    status: 'COMPLETED',
                    date: new Date(),
                    notes: null,
                    toWarehouseId: targetWarehouseId,
                    supplierId: invoice.supplierId,
                    creatorId: uId,
                    items: {
                        create: resolvedItems.map((item: any) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            price: item.unitPrice
                        }))
                    }
                }
            });

            // 6. Update actual Warehouse Inventories (Cộng Tồn trực tiếp)
            for (const item of resolvedItems) {
                const inventory = await tx.inventory.findUnique({
                    where: {
                        productId_warehouseId: { productId: item.productId, warehouseId: targetWarehouseId! }
                    }
                });

                if (inventory) {
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: inventory.quantity + item.quantity }
                    });
                } else {
                    await tx.inventory.create({
                        data: { productId: item.productId, warehouseId: targetWarehouseId!, quantity: item.quantity }
                    });
                }
            }
        }

        // 7. Trạng thái đã được cập nhật nguyên tử (atomic) bằng updateMany ở đầu transaction

        revalidatePath('/accounting/invoices');
        revalidatePath(`/suppliers/${invoice.supplierId}`);

        return true;
    });
}

export async function triggerManualScan() {
    try {
        await verifyActionPermission('ACCOUNTING_CREATE');

        // We can't import this at the top to avoid circular deps if any, but it's safe to import dynamically
        const { fetchUnreadInvoices } = await import('@/lib/email-scanner');
        const result = await fetchUnreadInvoices();

        if (result.success) {
            revalidatePath('/accounting/invoices');
            return { success: true, count: result.processedCount || 0 };
        } else {
            return { success: false, error: result.error || "Có lỗi khi lấy hóa đơn từ email." };
        }
    } catch (e: any) {
        console.error("Lỗi triggerManualScan:", e);
        return { success: false, error: e.message || "Lỗi xử lý hệ thống khi quét hóa đơn." };
    }
}

export async function uploadInvoiceFiles(invoiceId: string, formData: FormData) {
    await verifyActionPermission('ACCOUNTING_CREATE');

    const xmlFile = formData.get('xmlFile') as File | null;
    const pdfFile = formData.get('pdfFile') as File | null;

    if (!xmlFile) {
        throw new Error("Bắt buộc phải tải lên file XML gốc của hóa đơn.");
    }

    const xmlBuffer = Buffer.from(await xmlFile.arrayBuffer());
    let pdfBuffer: Buffer | null = null;
    if (pdfFile) {
        pdfBuffer = Buffer.from(await pdfFile.arrayBuffer());
    }

    // 1. Vị trí lưu trữ
    const invoicesDir = path.join(process.cwd(), 'uploads_data', 'invoices');
    if (!fs.existsSync(invoicesDir)) {
        fs.mkdirSync(invoicesDir, { recursive: true });
    }

    const invoice = await prisma.supplierInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new Error("Không tìm thấy hóa đơn này trong hệ thống.");

    const timestamp = Date.now();
    let invoiceNumClean = invoice.invoiceNumber || 'HD';
    // Lọc ký tự lạ nếu có
    invoiceNumClean = invoiceNumClean.replace(/[^a-zA-Z0-9-]/g, '');

    const xmlFilename = `${invoiceNumClean}_${timestamp}.xml`;
    const xmlPath = path.join(invoicesDir, xmlFilename);
    fs.writeFileSync(xmlPath, xmlBuffer);
    const xmlUrl = `/api/files/invoices/${xmlFilename}`;

    let pdfUrl = '';
    if (pdfBuffer) {
        const pdfFilename = `${invoiceNumClean}_${timestamp}.pdf`;
        const pdfPath = path.join(invoicesDir, pdfFilename);
        fs.writeFileSync(pdfPath, pdfBuffer);
        pdfUrl = `/api/files/invoices/${pdfFilename}`;
    }

    // 2. Parse XML
    const { parseXmlInvoice } = await import('@/lib/invoice-parser');
    const xmlString = xmlBuffer.toString('utf8');
    const invoiceData = parseXmlInvoice(xmlString);

    if (!invoiceData) {
        throw new Error("Không thể trích xuất dữ liệu từ File XML này. Có thể XML không đúng chuẩn của Tổng cục Thuế.");
    }

    // 3. Xử lý lại Supplier (Map NCC chính xác theo MST/Tên thật từ file XML)
    const { resolveSupplierForInvoice } = await import('@/lib/supplier-matcher');
    
    // 4. Update Invoice
    return prisma.$transaction(async (tx: any) => {
        const finalSupplierId = await resolveSupplierForInvoice(tx, {
            supplierTaxCode: invoiceData.supplierTaxCode,
            supplierName: invoiceData.supplierName,
            autoCreate: true
        });
         // Cập nhật thông tin invoice gốc
         await tx.supplierInvoice.update({
             where: { id: invoiceId },
             data: {
                 invoiceNumber: invoiceData.invoiceNumber,
                 issueDate: invoiceData.issueDate || undefined,
                 totalAmount: invoiceData.totalAmount || 0,
                 taxAmount: invoiceData.taxAmount || 0,
                 supplierName: invoiceData.supplierName,
                 supplierTaxCode: invoiceData.supplierTaxCode,
                 xmlUrl,
                 pdfUrl: pdfUrl || invoice.pdfUrl,
                 supplierId: finalSupplierId,
                 // Đưa status về bình thường nếu đang bị treo (Wait File không phải 1 cột database logic riêng biệt, 
                 // nó tự biến mất dựa trên việc xmlUrl != null theo thiết kế view).
             }
         });

         // Clear old items if they existed (unlikely for wait file but safe to do)
         await tx.supplierInvoiceItem.deleteMany({
             where: { invoiceId: invoiceId }
         });

         // Insert new items
         if (invoiceData.items && invoiceData.items.length > 0) {
             await tx.supplierInvoiceItem.createMany({
                 data: invoiceData.items.map((item: any) => ({
                     invoiceId: invoiceId,
                     productName: item.productName || 'Không có tên',
                     quantity: item.quantity || 0,
                     unitPrice: item.unitPrice || 0,
                     totalPrice: item.totalPrice || 0,
                     taxRate: item.taxRate || 0
                 }))
             });
         }

         revalidatePath('/accounting/invoices');
         return { success: true };
    });
}

export async function deleteInvoice(invoiceId: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    // Chỉ cho phép admin hoặc người có quyền kế toán xóa
    const permissions = (session.user as any)?.permissions as string[] || [];
    const canDelete = permissions.includes('ACCOUNTING_DELETE_ALL') || permissions.includes('ACCOUNTING_DELETE') || (session.user as any)?.role === 'ADMIN';

    if (!canDelete) {
        throw new Error("Bạn không có quyền xóa hóa đơn đầu vào!");
    }

    return prisma.$transaction(async (tx: any) => {
        const inv = await tx.supplierInvoice.findUnique({ where: { id: invoiceId } });
        if (!inv) throw new Error("Không tìm thấy hóa đơn");

        if (inv.status === 'INVENTORY_IMPORTED' || inv.status === 'DEBT_RECORDED' || inv.status === 'COMPLETED') {
            throw new Error("Không thể xóa hóa đơn đã được ghi nhận Công Nợ / Nhập Kho!");
        }

        // Delete items first (though onDelete: Cascade usually handles this, it's safer)
        await tx.supplierInvoiceItem.deleteMany({
            where: { invoiceId: invoiceId }
        });

        // Delete invoice
        await tx.supplierInvoice.delete({
            where: { id: invoiceId }
        });

        revalidatePath('/accounting/invoices');
        return true;
    });
}

export async function assignInvoiceSupplier(invoiceId: string, supplierId: string | null) {
    await verifyActionPermission('ACCOUNTING_CREATE');

    let updateData: any = {
        supplierId: supplierId || null,
    };

    if (supplierId) {
        const sup = await prisma.supplier.findUnique({ where: { id: supplierId } });
        if (!sup) throw new Error("Không tìm thấy Nhà cung cấp được chọn");
        updateData.supplierName = sup.name;
        if (sup.taxCode) {
            updateData.supplierTaxCode = sup.taxCode;
        }
    }

    await prisma.supplierInvoice.update({
        where: { id: invoiceId },
        data: updateData
    });

    revalidatePath('/accounting/invoices');
    return { success: true };
}

export async function autoReassignAllInvoices() {
    await verifyActionPermission('ACCOUNTING_CREATE');
    const { resolveSupplierForInvoice } = await import('@/lib/supplier-matcher');

    const invoices = await prisma.supplierInvoice.findMany({
        where: {
            status: { in: ['NEW', 'DRAFT'] }
        }
    });

    let updatedCount = 0;
    for (const inv of invoices) {
        const supId = await resolveSupplierForInvoice(prisma, {
            supplierTaxCode: inv.supplierTaxCode,
            supplierName: inv.supplierName,
            autoCreate: false
        });

        if (supId && supId !== inv.supplierId) {
            await prisma.supplierInvoice.update({
                where: { id: inv.id },
                data: { supplierId: supId }
            });
            updatedCount++;
        }
    }

    revalidatePath('/accounting/invoices');
    return { success: true, updatedCount };
}

