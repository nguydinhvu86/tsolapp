'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { sendEmailWithTracking } from '@/lib/mailer';
import { buildViewFilter, verifyActionPermission, verifyActionOwnership, requireStaffSession } from '@/lib/permissions';
import { verifyViewOwnership } from '@/lib/prisma-safe';
import { calcTaxAmount } from '@/lib/utils/formatters';

async function getUser() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
        throw new Error('Unauthorized');
    }
    return session.user;
}

async function syncPurchaseBillSerials(
    txOrPrisma: any, 
    billId: string, 
    billCode: string, 
    items: any[], 
    warehouseId?: string | null
) {
    if (!billId) return;

    const newSerialsMap = new Map<string, { productId: string }>();
    for (const item of (items || [])) {
        if (item.productId && item.productId !== 'EXTERNAL' && item.serials) {
            try {
                const raw = Array.isArray(item.serials) 
                    ? item.serials 
                    : (typeof item.serials === 'string' && item.serials.trim() ? JSON.parse(item.serials) : []);
                const clean = Array.from(new Set(raw.map((s: any) => String(s).trim()).filter(Boolean)));
                for (const sn of clean) {
                    newSerialsMap.set(sn as string, { productId: item.productId });
                }
            } catch (e) {
                console.error('Lỗi parse serial trong syncPurchaseBillSerials:', e);
            }
        }
    }

    const existingBillSerials = await txOrPrisma.productSerial.findMany({
        where: { purchaseBillId: billId }
    });

    for (const ex of existingBillSerials) {
        if (!newSerialsMap.has(ex.serialNumber)) {
            if (ex.status === 'IN_STOCK') {
                await txOrPrisma.productSerial.delete({ where: { id: ex.id } });
            } else {
                await txOrPrisma.productSerial.update({
                    where: { id: ex.id },
                    data: { purchaseBillId: null }
                });
            }
        }
    }

    for (const [sn, info] of Array.from(newSerialsMap.entries())) {
        const existing = await txOrPrisma.productSerial.findUnique({
            where: { serialNumber: sn }
        });

        if (existing) {
            await txOrPrisma.productSerial.update({
                where: { serialNumber: sn },
                data: {
                    productId: info.productId,
                    purchaseBillId: billId,
                    warehouseId: warehouseId !== undefined ? warehouseId : existing.warehouseId,
                    status: existing.status === 'SOLD' ? 'SOLD' : 'IN_STOCK',
                    notes: existing.notes || `Nhập từ HĐ mua hàng ${billCode}`
                }
            });
        } else {
            await txOrPrisma.productSerial.create({
                data: {
                    productId: info.productId,
                    serialNumber: sn,
                    purchaseBillId: billId,
                    warehouseId: warehouseId || null,
                    status: 'IN_STOCK',
                    notes: `Nhập từ HĐ mua hàng ${billCode}`
                }
            });
        }
    }
}

// ---------------------------------------------------------------------------
// SUPPLIERS
// ---------------------------------------------------------------------------

export async function getSuppliers() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return [];

    const role = (session.user as any).role;
    const permissions = (session.user as any).permissions as string[] || [];
    const isAdminOrManager = role === 'ADMIN' || role === 'MANAGER';
    const viewAll = isAdminOrManager || permissions.includes('SUPPLIERS_VIEW_ALL');
    const viewOwn = permissions.includes('SUPPLIERS_VIEW_OWN');

    if (!viewAll && !viewOwn) return [];

    let filter: any = {};
    if (!viewAll && viewOwn) {
        filter = {
            OR: [
                { orders: { some: { creatorId: session.user.id } } },
                { bills: { some: { creatorId: session.user.id } } },
                { payments: { some: { creatorId: session.user.id } } }
            ]
        };
    }

    try {
        const suppliers = await prisma.supplier.findMany({
            where: filter,
            orderBy: { updatedAt: 'desc' },
            include: {
                bills: {
                    where: {
                        status: { notIn: ['DRAFT', 'CANCELLED'] } // Need this for dynamic debt
                    }
                },
                payments: true,
                cashTransactions: {
                    where: { type: 'RECEIPT', status: 'COMPLETED' },
                    select: { id: true, code: true, amount: true, transactionDate: true, reason: true, paymentMethod: true }
                }
            }
        });

        return suppliers.map((s: any) => {
            const validBills = (s.bills || []).filter((b: any) => !['DRAFT', 'CANCELLED'].includes(b?.status));
            const exactPurchases = validBills.reduce((acc: number, b: any) => acc + (b?.totalAmount || 0), 0);
            const validPayments = (s.payments || []).filter((p: any) => p?.status !== 'CANCELLED');
            const exactPayments = validPayments.reduce((acc: number, p: any) => acc + (p?.amount || 0), 0);
            // Tiền NCC hoàn trả / mình thu lại từ NCC (khi trả thừa hoặc hoàn cọc)
            const exactRefunds = (s.cashTransactions || []).reduce((acc: number, c: any) => acc + (c?.amount || 0), 0);
            const rawDebt = Math.round((exactPurchases - exactPayments + exactRefunds) * 100) / 100;
            const dynamicDebt = Math.abs(rawDebt) < 0.01 ? 0 : rawDebt;

            return {
                ...s,
                exactRefunds,
                totalDebt: dynamicDebt,
                computedDebt: dynamicDebt
            };
        });
    } catch (error) {
        console.error('getSuppliers error:', error);
        return [];
    }
}

export async function getSupplier(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return null;

    const role = (session.user as any).role;
    const permissions = (session.user as any).permissions as string[] || [];
    const isAdminOrManager = role === 'ADMIN' || role === 'MANAGER';
    const viewAll = isAdminOrManager || permissions.includes('SUPPLIERS_VIEW_ALL');
    const viewOwn = permissions.includes('SUPPLIERS_VIEW_OWN');

    if (!viewAll && !viewOwn) return null;

    let filter: any = {};
    if (!viewAll && viewOwn) {
        filter = {
            OR: [
                { orders: { some: { creatorId: session.user.id } } },
                { bills: { some: { creatorId: session.user.id } } },
                { payments: { some: { creatorId: session.user.id } } }
            ]
        };
    }

    try {
        const supplier = await prisma.supplier.findFirst({
            where: { id, ...filter },
            include: {
                products: {
                    include: { product: true }
                },
                orders: {
                    include: { creator: { select: { id: true, name: true, email: true, avatar: true, role: true } } },
                    orderBy: { date: 'desc' },
                    take: 10
                },
                bills: {
                    include: { creator: { select: { id: true, name: true, email: true, avatar: true, role: true } } },
                    orderBy: { date: 'desc' }
                },
                payments: {
                    include: { creator: { select: { id: true, name: true, email: true, avatar: true, role: true } } },
                    orderBy: { date: 'desc' }
                },
                cashTransactions: {
                    where: { type: 'RECEIPT', status: 'COMPLETED' },
                    orderBy: { transactionDate: 'desc' },
                    select: { id: true, code: true, amount: true, transactionDate: true, reason: true, paymentMethod: true, notes: true }
                }
            }
        });

        if (!supplier) return null;

        const validBills = (supplier.bills || []).filter((b: any) => !['DRAFT', 'CANCELLED'].includes(b?.status));
        const exactPurchases = validBills.reduce((acc: number, b: any) => acc + (b?.totalAmount || 0), 0);
        const validPayments = (supplier.payments || []).filter((p: any) => p?.status !== 'CANCELLED');
        const exactPayments = validPayments.reduce((acc: number, p: any) => acc + (p?.amount || 0), 0);
        const exactRefunds = (supplier.cashTransactions || []).reduce((acc: number, c: any) => acc + (c?.amount || 0), 0);
        const rawDebt = Math.round((exactPurchases - exactPayments + exactRefunds) * 100) / 100;
        const dynamicDebt = Math.abs(rawDebt) < 0.01 ? 0 : rawDebt;

        return {
            ...supplier,
            exactRefunds,
            totalDebt: dynamicDebt,
            computedDebt: dynamicDebt
        };
    } catch (error) {
        console.error('getSupplier error:', error);
        return null;
    }
}

import { lookupBusinessByTaxCode } from '@/lib/vietqr';

function normalizePhoneNumber(phone?: string | null): string {
    if (!phone) return '';
    let digits = phone.replace(/\D/g, '');
    if (digits.startsWith('84') && digits.length >= 10) {
        digits = '0' + digits.slice(2);
    }
    return digits;
}

export async function lookupSupplierTaxCode(taxCode: string) {
    await requireStaffSession();
    await verifyActionPermission(['SUPPLIERS_VIEW', 'SUPPLIERS_CREATE', 'SUPPLIERS_EDIT']);
    return await lookupBusinessByTaxCode(taxCode);
}

export async function checkSupplierDuplicate(
    data: { taxCode?: string | null; email?: string | null; phone?: string | null; code?: string | null },
    excludeId?: string
) {
    await requireStaffSession();
    await verifyActionPermission(['SUPPLIERS_VIEW', 'SUPPLIERS_CREATE', 'SUPPLIERS_EDIT']);
    const taxCode = data.taxCode?.trim();
    const email = data.email?.trim()?.toLowerCase();
    const phone = data.phone?.trim();
    const code = data.code?.trim();

    const duplicates: { field: string; message: string; duplicateEntity?: any }[] = [];

    // 1. Check Code
    if (code) {
        const existing = await prisma.supplier.findFirst({
            where: {
                code: { equals: code },
                ...(excludeId ? { id: { not: excludeId } } : {})
            },
            select: { id: true, code: true, name: true }
        });
        if (existing) {
            duplicates.push({
                field: 'code',
                message: `Mã nhà cung cấp "${code}" đã tồn tại trên NCC "${existing.name}".`,
                duplicateEntity: existing
            });
        }
    }

    // 2. Check Tax Code (MST)
    if (taxCode) {
        const existing = await prisma.supplier.findFirst({
            where: {
                taxCode: { equals: taxCode },
                ...(excludeId ? { id: { not: excludeId } } : {})
            },
            select: { id: true, code: true, name: true, taxCode: true }
        });
        if (existing) {
            duplicates.push({
                field: 'taxCode',
                message: `Mã số thuế "${taxCode}" đã tồn tại trên nhà cung cấp "${existing.name}" (Mã: ${existing.code || 'Chưa có'}).`,
                duplicateEntity: existing
            });
        }
    }

    // 3. Check Email
    if (email) {
        const existing = await prisma.supplier.findFirst({
            where: {
                email: { equals: email },
                ...(excludeId ? { id: { not: excludeId } } : {})
            },
            select: { id: true, code: true, name: true, email: true }
        });
        if (existing) {
            duplicates.push({
                field: 'email',
                message: `Email "${email}" đã tồn tại trên nhà cung cấp "${existing.name}" (Mã: ${existing.code || 'Chưa có'}).`,
                duplicateEntity: existing
            });
        }
    }

    // 4. Check Phone (SĐT)
    if (phone) {
        const normInputPhone = normalizePhoneNumber(phone);
        const candidates = await prisma.supplier.findMany({
            where: {
                phone: { not: null },
                ...(excludeId ? { id: { not: excludeId } } : {})
            },
            select: { id: true, code: true, name: true, phone: true }
        });

        const matching = candidates.find(s => {
            if (!s.phone) return false;
            if (s.phone.trim() === phone) return true;
            if (normInputPhone && normalizePhoneNumber(s.phone) === normInputPhone) return true;
            return false;
        });

        if (matching) {
            duplicates.push({
                field: 'phone',
                message: `Số điện thoại "${phone}" đã tồn tại trên nhà cung cấp "${matching.name}" (Mã: ${matching.code || 'Chưa có'}).`,
                duplicateEntity: matching
            });
        }
    }

    return {
        hasDuplicate: duplicates.length > 0,
        duplicates
    };
}

export async function createSupplier(data: any) {
    await verifyActionPermission('SUPPLIERS_CREATE');

    // Auto-generate code if empty
    let code = data.code?.trim();
    if (!code) {
        const { getNextDocumentCode } = await import('@/lib/document-sequence');
        code = await getNextDocumentCode(prisma, 'NCC', { includeYearMonth: false, padLength: 4 });
    }

    // Strict duplicate check before creating
    const dupCheck = await checkSupplierDuplicate({
        code,
        taxCode: data.taxCode,
        email: data.email,
        phone: data.phone
    });

    if (dupCheck.hasDuplicate) {
        const msg = dupCheck.duplicates.map(d => `• ${d.message}`).join('\n');
        throw new Error(`CẢNH BÁO TRÙNG LẶP THÔNG TIN:\n${msg}\n\nHệ thống không cho phép tạo nhà cung cấp bị trùng lặp MST, Email hoặc SĐT!`);
    }

    const creditLimit = typeof data.creditLimit === 'number' ? data.creditLimit : (data.creditLimit ? parseFloat(data.creditLimit) : 0);

    const supplier = await prisma.supplier.create({
        data: {
            name: data.name?.trim(),
            code,
            shortName: data.shortName?.trim() || null,
            internationalName: data.internationalName?.trim() || null,
            contactName: data.contactName?.trim() || null,
            email: data.email?.trim() || null,
            phone: data.phone?.trim() || null,
            address: data.address?.trim() || null,
            billingAddress: data.billingAddress?.trim() || null,
            shippingAddress: data.shippingAddress?.trim() || null,
            taxCode: data.taxCode?.trim() || null,
            taxStatus: data.taxStatus?.trim() || null,
            website: data.website?.trim() || null,
            businessType: data.businessType?.trim() || null,
            bankAccount: data.bankAccount?.trim() || null,
            bankName: data.bankName?.trim() || null,
            bankBranch: data.bankBranch?.trim() || null,
            paymentTerms: data.paymentTerms?.trim() || null,
            creditLimit: isNaN(creditLimit) ? 0 : creditLimit,
            notes: data.notes?.trim() || null
        }
    });

    revalidatePath('/suppliers');
    return supplier;
}

export async function updateSupplier(id: string, data: any) {
    await verifyActionPermission('SUPPLIERS_EDIT');

    // Strict duplicate check before updating
    const dupCheck = await checkSupplierDuplicate({
        code: data.code,
        taxCode: data.taxCode,
        email: data.email,
        phone: data.phone
    }, id);

    if (dupCheck.hasDuplicate) {
        const msg = dupCheck.duplicates.map(d => `• ${d.message}`).join('\n');
        throw new Error(`CẢNH BÁO TRÙNG LẶP THÔNG TIN:\n${msg}\n\nHệ thống không cho phép lưu nhà cung cấp bị trùng lặp MST, Email hoặc SĐT!`);
    }

    const creditLimit = typeof data.creditLimit === 'number' ? data.creditLimit : (data.creditLimit ? parseFloat(data.creditLimit) : 0);

    const supplier = await prisma.supplier.update({
        where: { id },
        data: {
            name: data.name?.trim(),
            code: data.code?.trim(),
            shortName: data.shortName?.trim() || null,
            internationalName: data.internationalName?.trim() || null,
            contactName: data.contactName?.trim() || null,
            email: data.email?.trim() || null,
            phone: data.phone?.trim() || null,
            address: data.address?.trim() || null,
            billingAddress: data.billingAddress?.trim() || null,
            shippingAddress: data.shippingAddress?.trim() || null,
            taxCode: data.taxCode?.trim() || null,
            taxStatus: data.taxStatus?.trim() || null,
            website: data.website?.trim() || null,
            businessType: data.businessType?.trim() || null,
            bankAccount: data.bankAccount?.trim() || null,
            bankName: data.bankName?.trim() || null,
            bankBranch: data.bankBranch?.trim() || null,
            paymentTerms: data.paymentTerms?.trim() || null,
            creditLimit: isNaN(creditLimit) ? 0 : creditLimit,
            notes: data.notes?.trim() || null
        }
    });

    revalidatePath('/suppliers');
    revalidatePath(`/suppliers/${id}`);
    return supplier;
}

export async function deleteSupplier(id: string) {
    await verifyActionPermission('SUPPLIERS_DELETE');
    await prisma.supplier.delete({ where: { id } });
    revalidatePath('/suppliers');
}

// ---------------------------------------------------------------------------
// SUPPLIER CONTACTS
// ---------------------------------------------------------------------------

export async function createSupplierContact(data: { supplierId: string, name: string, position?: string, phone?: string, email?: string, notes?: string }) {
    await verifyActionPermission('SUPPLIERS_EDIT');
    const contact = await prisma.supplierContact.create({ data });
    revalidatePath(`/purchasing/suppliers/${data.supplierId}`);
    return contact;
}

export async function updateSupplierContact(id: string, data: any) {
    await verifyActionPermission('SUPPLIERS_EDIT');
    const contact = await prisma.supplierContact.update({
        where: { id },
        data: {
            name: data.name,
            position: data.position,
            phone: data.phone,
            email: data.email,
            notes: data.notes
        }
    });
    revalidatePath(`/purchasing/suppliers/${contact.supplierId}`);
    return contact;
}

export async function deleteSupplierContact(id: string) {
    await verifyActionPermission('SUPPLIERS_EDIT');
    const contact = await prisma.supplierContact.findUnique({ where: { id } });
    if (contact) {
        await prisma.supplierContact.delete({ where: { id } });
        revalidatePath(`/purchasing/suppliers/${contact.supplierId}`);
    }
    return true;
}

// ---------------------------------------------------------------------------
// PURCHASE ORDERS (Đơn Đặt Hàng)
// ---------------------------------------------------------------------------

export async function getPurchaseOrders() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'PURCHASE_ORDERS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return [];

    return prisma.purchaseOrder.findMany({
        where: viewFilter,
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            items: {
                include: { product: true }
            },
            _count: { select: { items: true } }
        },
        orderBy: { date: 'desc' }
    });
}

export async function getPurchaseOrder(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'PURCHASE_ORDERS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return null;

    return prisma.purchaseOrder.findFirst({
        where: { id, ...viewFilter },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            items: {
                include: { product: true }
            },
            bills: true
        }
    });
}

export async function createPurchaseOrder(data: any) {
    const user = await verifyActionPermission('PURCHASE_ORDERS_CREATE');



    let code = (data.code || '').trim();
    if (!code) {
        const count = await prisma.purchaseOrder.count();
        code = `PO-${(count + 1).toString().padStart(6, '0')}`;
    }
    let dupOrder = await prisma.purchaseOrder.findUnique({ where: { code } });
    let poStep = 1;
    const basePoCode = code;
    while (dupOrder) {
        code = `${basePoCode}-${poStep}`;
        dupOrder = await prisma.purchaseOrder.findUnique({ where: { code } });
        poStep++;
    }

    await ensureCustomProductsExist(prisma, data.items, 'PURCHASE');

    const order = await prisma.purchaseOrder.create({
        data: {
            code,
            supplierId: data.supplierId,
            date: data.date ? new Date(data.date) : new Date(),
            status: data.status || 'DRAFT',
            notes: data.notes,
            totalAmount: data.totalAmount,
            subTotal: data.subTotal || 0,
            taxAmount: data.taxAmount || 0,
            creatorId: user ? (user as any).id : null,
            items: {
                create: data.items.map((item: any) => {
                    const lineSubTotal = item.quantity * item.unitPrice;
                    const lineTaxAmount = calcTaxAmount(lineSubTotal, item.taxRate);
                    const isExternal = item.productId === 'EXTERNAL' || !item.productId;
                    return {
                        productId: isExternal ? null : item.productId,
                        productName: isExternal ? item.productName || item.customName : null,
                        unit: item.unit || null,
                        description: item.description || null,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate !== undefined ? item.taxRate : 0,
                        taxAmount: lineTaxAmount,
                        totalPrice: lineSubTotal + lineTaxAmount,
            serials: Array.isArray(item.serials) && item.serials.length > 0 ? JSON.stringify(item.serials.map((x: any) => String(x).trim()).filter(Boolean)) : (typeof item.serials === 'string' && item.serials.trim() ? item.serials : null)
                    };
                })
            }
        }
    });

    revalidatePath('/purchasing/orders');
    return order;
}

export async function updatePurchaseOrder(id: string, data: any) {
    const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!existing) throw new Error("Đơn đặt hàng không tồn tại");

    await verifyActionOwnership('PURCHASE_ORDERS', 'EDIT', existing.creatorId);

    await ensureCustomProductsExist(prisma, data.items, 'PURCHASE');

    const order = await prisma.purchaseOrder.update({
        where: { id },
        data: {
            supplierId: data.supplierId,
            date: data.date ? new Date(data.date) : new Date(),
            status: data.status || 'DRAFT',
            notes: data.notes,
            totalAmount: data.totalAmount,
            subTotal: data.subTotal || 0,
            taxAmount: data.taxAmount || 0,
            items: {
                deleteMany: {},
                create: data.items.map((item: any) => {
                    const lineSubTotal = item.quantity * item.unitPrice;
                    const lineTaxAmount = calcTaxAmount(lineSubTotal, item.taxRate);
                    const isExternal = item.productId === 'EXTERNAL' || !item.productId;
                    return {
                        productId: isExternal ? null : item.productId,
                        productName: isExternal ? item.productName || item.customName : null,
                        unit: item.unit || null,
                        description: item.description || null,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate !== undefined ? item.taxRate : 0,
                        taxAmount: lineTaxAmount,
                        totalPrice: lineSubTotal + lineTaxAmount
                    };
                })
            }
        },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } }
        }
    });

    revalidatePath('/purchasing/orders');
    revalidatePath(`/purchasing/orders/${id}`);
    return order;
}

export async function deletePurchaseOrder(id: string) {
    const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!existing) throw new Error("Đơn đặt hàng không tồn tại");
    
    await verifyActionOwnership('PURCHASE_ORDERS', 'DELETE', existing.creatorId);
    
    if (existing?.status !== 'DRAFT') throw new Error("Chỉ có thể xóa đơn hàng Nháp");

    await prisma.purchaseOrderItem.deleteMany({ where: { orderId: id } });
    await prisma.purchaseOrder.delete({ where: { id } });

    revalidatePath('/purchasing/orders');
    return true;
}

// ---------------------------------------------------------------------------
// PURCHASE BILLS (Hóa Đơn Mua Hàng)
// ---------------------------------------------------------------------------

export async function getPurchaseBills() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'PURCHASE_BILLS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return [];

    return prisma.purchaseBill.findMany({
        where: viewFilter,
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            order: true,
            _count: { select: { items: true } },
            items: {
                include: { product: true }
            }
        },
        orderBy: { date: 'desc' }
    });
}

export async function getPurchaseBill(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'PURCHASE_BILLS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return null;

    return prisma.purchaseBill.findFirst({
        where: { id, ...viewFilter },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            order: true,
            items: {
                include: { product: true }
            },
            allocations: {
                include: { payment: true }
            },
            activityLogs: {
                include: {
                    user: {
                        select: { id: true, name: true, avatar: true, email: true }
                    }
                },
                orderBy: { createdAt: 'desc' }
            }
        }
    });
}

function computePurchaseBillDiff(oldBill: any, newFormData: any, oldItems: any[], newItems: any[]) {
    const changes: string[] = [];

    const oldTotal = oldBill.totalAmount || 0;
    const newTotal = newFormData.totalAmount || 0;
    const delta = newTotal - oldTotal;

    if (oldTotal !== newTotal) {
        changes.push(`Tổng tiền: **${oldTotal.toLocaleString('vi-VN')} đ** ➔ **${newTotal.toLocaleString('vi-VN')} đ** (Chênh lệch: ${delta >= 0 ? '+' : ''}${delta.toLocaleString('vi-VN')} đ)`);
    }

    if (oldBill.supplierInvoice !== newFormData.supplierInvoice && (oldBill.supplierInvoice || newFormData.supplierInvoice)) {
        changes.push(`Số HĐ NCC: **${oldBill.supplierInvoice || 'Trống'}** ➔ **${newFormData.supplierInvoice || 'Trống'}**`);
    }

    if (oldBill.dueDate && newFormData.dueDate) {
        const oldDue = new Date(oldBill.dueDate).toISOString().split('T')[0];
        const newDue = new Date(newFormData.dueDate).toISOString().split('T')[0];
        if (oldDue !== newDue) {
            changes.push(`Hạn thanh toán: **${new Date(oldBill.dueDate).toLocaleDateString('vi-VN')}** ➔ **${new Date(newFormData.dueDate).toLocaleDateString('vi-VN')}**`);
        }
    }

    const oldMap = new Map();
    for (const item of oldItems) {
        const key = item.productId ? `ID_${item.productId}` : `CUSTOM_${item.productName || item.customName || item.description || ''}`;
        oldMap.set(key, item);
    }

    const newMap = new Map();
    for (const item of newItems) {
        const key = item.productId && item.productId !== 'EXTERNAL' ? `ID_${item.productId}` : `CUSTOM_${item.productName || item.customName || item.description || ''}`;
        newMap.set(key, item);
    }

    // Check removed items
    oldMap.forEach((oldItem, key) => {
        if (!newMap.has(key)) {
            const name = oldItem.product?.name || oldItem.productName || oldItem.customName || 'Sản phẩm';
            changes.push(`🗑️ Xóa sản phẩm: **${name}** (SL cũ: ${oldItem.quantity}, Giá cũ: ${oldItem.unitPrice.toLocaleString('vi-VN')} đ)`);
        }
    });

    // Check added or updated items
    newMap.forEach((newItem, key) => {
        const name = newItem.product?.name || newItem.productName || newItem.customName || 'Sản phẩm';
        if (!oldMap.has(key)) {
            changes.push(`➕ Thêm sản phẩm mới: **${name}** (SL: ${newItem.quantity} ${newItem.unit || ''}, Giá: ${newItem.unitPrice.toLocaleString('vi-VN')} đ)`);
        } else {
            const oldItem = oldMap.get(key);
            const itemDiffs = [];
            if (oldItem.quantity !== newItem.quantity) {
                itemDiffs.push(`Số lượng: ${oldItem.quantity} ➔ **${newItem.quantity}**`);
            }
            if (oldItem.unitPrice !== newItem.unitPrice) {
                itemDiffs.push(`Đơn giá: ${oldItem.unitPrice.toLocaleString('vi-VN')} đ ➔ **${newItem.unitPrice.toLocaleString('vi-VN')} đ**`);
            }
            if ((oldItem.taxRate ?? 0) !== (newItem.taxRate ?? 0)) {
                const oldT = oldItem.taxRate === -1 ? 'KCT' : `${oldItem.taxRate ?? 0}%`;
                const newT = newItem.taxRate === -1 ? 'KCT' : `${newItem.taxRate ?? 0}%`;
                itemDiffs.push(`Thuế: ${oldT} ➔ **${newT}**`);
            }
            if (itemDiffs.length > 0) {
                changes.push(`✏️ Điều chỉnh **${name}**: ${itemDiffs.join(', ')}`);
            }
        }
    });

    if ((oldBill.notes || '') !== (newFormData.notes || '')) {
        changes.push(`Ghi chú hóa đơn đã được cập nhật.`);
    }

    return changes;
}

async function ensureCustomProductsExist(tx: any, items: any[], context: 'PURCHASE' | 'SALES') {
    const { ensureCustomProductsExistShared } = await import('@/lib/ensure-product');
    return ensureCustomProductsExistShared(tx, items, context);
}

export async function createPurchaseBill(data: any) {
    const user = await verifyActionPermission('PURCHASE_BILLS_CREATE');
    const uId = user ? (user as any).id : null;

    // Tự động tạo sản phẩm vào kho/danh mục nếu là nhập tự do
    await ensureCustomProductsExist(prisma, data.items, 'PURCHASE');

    let code = (data.code || '').trim();
    if (!code) {
        const count = await prisma.purchaseBill.count();
        code = `PB-${(count + 1).toString().padStart(6, '0')}`;
    }
    let dupBill = await prisma.purchaseBill.findUnique({ where: { code } });
    let pbStep = 1;
    const basePbCode = code;
    while (dupBill) {
        code = `${basePbCode}-${pbStep}`;
        dupBill = await prisma.purchaseBill.findUnique({ where: { code } });
        pbStep++;
    }

    const bill = await prisma.purchaseBill.create({
        data: {
            code,
            supplierInvoice: data.supplierInvoice,
            supplierId: data.supplierId,
            orderId: data.orderId || null,
            projectId: data.projectId || null,
            date: data.date ? new Date(data.date) : new Date(),
            dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
            status: 'DRAFT',
            notes: data.notes,
            tags: data.tags || null,
            attachment: data.attachment || null,
            totalAmount: data.totalAmount,
            subTotal: data.subTotal || 0,
            taxAmount: data.taxAmount || 0,
            creatorId: uId,
            items: {
                create: data.items.map((item: any) => {
                    const lineSubTotal = item.quantity * item.unitPrice;
                    const lineTaxAmount = calcTaxAmount(lineSubTotal, item.taxRate);
                    const isExternal = item.productId === 'EXTERNAL' || !item.productId;
                    const rawSerials = item.serials;
                    const serialsStr = Array.isArray(rawSerials) && rawSerials.length > 0 
                        ? JSON.stringify(rawSerials.map((x: any) => String(x).trim()).filter(Boolean)) 
                        : (typeof rawSerials === 'string' && rawSerials.trim() ? rawSerials : null);
                    return {
                        productId: isExternal ? null : item.productId,
                        productName: isExternal ? item.productName || item.customName : null,
                        unit: item.unit || null,
                        description: item.description || null,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate !== undefined ? item.taxRate : 0,
                        taxAmount: lineTaxAmount,
                        totalPrice: lineSubTotal + lineTaxAmount,
                        serials: serialsStr
                    };
                })
            }
        }
    });

    // Tự động phân bổ và đồng bộ số Serial/IMEI vào quản lý ProductSerial
    await syncPurchaseBillSerials(prisma, bill.id, bill.code, data.items);

    if (data.attachment) {
        try {
            const { saveAttachment, parseAttachmentString } = await import('@/lib/storage-vault');
            const files = parseAttachmentString(data.attachment);
            for (const f of files) {
                await saveAttachment({
                    fileName: f.name,
                    fileUrl: f.url,
                    entityType: 'PURCHASE_BILL',
                    entityId: bill.id,
                    uploadedById: uId
                });
            }
        } catch (vaultErr) {
            console.error('Lỗi khi đồng bộ SystemAttachment cho PurchaseBill:', vaultErr);
        }
    }

    if (uId) {
        try {
            await prisma.purchaseBillActivityLog.create({
                data: {
                    billId: bill.id,
                    userId: uId,
                    action: 'CREATED',
                    details: `Khởi tạo hóa đơn mua hàng: ${bill.code}`
                }
            });
        } catch (logErr) {
            console.error("Lỗi ghi log khởi tạo PB:", logErr);
        }
    }

    revalidatePath('/purchasing/bills');
    revalidatePath('/inventory/serials');
    return bill;
}

export async function approvePurchaseBill(billId: string, toWarehouseId: string) {
    const user = await verifyActionPermission('PURCHASE_BILLS_EDIT');
    const uId = user ? (user as any).id : null;

    return prisma.$transaction(async (tx: any) => {
        // 1. Get the bill
        const bill = await tx.purchaseBill.findUnique({
            where: { id: billId },
            include: { items: true, supplier: true }
        });

        if (!bill) throw new Error("Không tìm thấy hóa đơn này");
        if (bill.status !== 'DRAFT') throw new Error("Hóa đơn đã được duyệt hoặc đang ở trạng thái khác DRAFT");
        if (!toWarehouseId) throw new Error("Vui lòng chọn Kho nhập hàng");

        // 2. Setup internal inventory items (chỉ nhập kho các sản phẩm vật lý PRODUCT)
        const billProductIds = bill.items.map((i: any) => i.productId).filter(Boolean) as string[];
        const physicalProds = billProductIds.length > 0
            ? await tx.product.findMany({ where: { id: { in: billProductIds }, type: 'PRODUCT' }, select: { id: true } })
            : [];
        const physicalProdIdSet = new Set(physicalProds.map((p: any) => p.id));
        const inventoryItems = bill.items.filter((item: any) => item.productId && physicalProdIdSet.has(item.productId));

        if (inventoryItems.length > 0) {
            // 2. Create Inventory Transaction IN
            const invTxCode = `IN-${bill.code}`;
            await tx.inventoryTransaction.create({
                data: {
                    code: invTxCode,
                    type: 'IN',
                    status: 'COMPLETED',
                    date: new Date(),
                    notes: `Nhập kho tự động từ Hóa đơn mua hàng ${bill.code}`,
                    toWarehouseId: toWarehouseId,
                    supplierId: bill.supplierId,
                    creatorId: uId,
                    items: {
                        create: inventoryItems.map((item: any) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            price: item.unitPrice
                        }))
                    }
                }
            });

            // 3. Update Inventory Quantities
            for (const item of inventoryItems) {
                const inventory = await tx.inventory.findUnique({
                    where: {
                        productId_warehouseId: {
                            productId: item.productId,
                            warehouseId: toWarehouseId
                        }
                    }
                });

                if (inventory) {
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: inventory.quantity + item.quantity }
                    });
                } else {
                    await tx.inventory.create({
                        data: {
                            productId: item.productId,
                            warehouseId: toWarehouseId,
                            quantity: item.quantity
                        }
                    });
                }
            }
        }

        // 3.5. Đồng bộ phân bổ kho cho toàn bộ số Serial của Hóa đơn mua hàng này
        await syncPurchaseBillSerials(tx, bill.id, bill.code, bill.items, toWarehouseId);

        // 4. Update Supplier Debt
        await tx.supplier.update({
            where: { id: bill.supplierId },
            data: { totalDebt: bill.supplier.totalDebt + bill.totalAmount }
        });

        // 5. Update Bill Status
        const updatedBill = await tx.purchaseBill.update({
            where: { id: billId },
            data: { status: 'APPROVED' }
        });

        const { postPurchaseBillToLedgerTx } = await import('@/lib/accounting-ledger');
        await postPurchaseBillToLedgerTx(tx, bill.id, uId || undefined);

        if (uId) {
            await tx.purchaseBillActivityLog.create({
                data: {
                    billId: bill.id,
                    userId: uId,
                    action: 'APPROVED',
                    details: `Duyệt nhập kho & ghi nhận công nợ Nhà cung cấp (${bill.totalAmount.toLocaleString('vi-VN')} đ)`
                }
            });
        }

        revalidatePath('/purchasing/bills');
        revalidatePath(`/purchasing/bills/${billId}`);
        revalidatePath('/inventory/serials');
        return updatedBill;
    });
}

export async function updatePurchaseBill(id: string, data: any) {
    const existing = await prisma.purchaseBill.findUnique({
        where: { id },
        include: { items: { include: { product: true } }, supplier: true }
    });
    if (!existing) throw new Error("Không tìm thấy hóa đơn");
    
    const user = await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', existing.creatorId);
    const uId = user ? (user as any).id : existing.creatorId;

    if (existing.status === 'CANCELLED') {
        throw new Error("Không thể chỉnh sửa hóa đơn đã bị hủy.");
    }

    // Tự động tạo sản phẩm vào kho/danh mục nếu là nhập tự do
    await ensureCustomProductsExist(prisma, data.items, 'PURCHASE');

    const isApprovedOrPaid = existing.status === 'APPROVED' || existing.status === 'PARTIAL_PAID' || existing.status === 'PAID';

    // Format new items
    const formattedNewItems = data.items.map((item: any) => {
        const lineSubTotal = item.quantity * item.unitPrice;
        const lineTaxAmount = calcTaxAmount(lineSubTotal, item.taxRate);
        const isExternal = item.productId === 'EXTERNAL' || !item.productId;
        const rawSerials = item.serials;
        const serialsStr = Array.isArray(rawSerials) && rawSerials.length > 0 
            ? JSON.stringify(rawSerials.map((x: any) => String(x).trim()).filter(Boolean)) 
            : (typeof rawSerials === 'string' && rawSerials.trim() ? rawSerials : null);
        return {
            productId: isExternal ? null : item.productId,
            productName: isExternal ? item.productName || item.customName : null,
            unit: item.unit || null,
            description: item.description || null,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            taxRate: item.taxRate !== undefined ? item.taxRate : 0,
            taxAmount: lineTaxAmount,
            totalPrice: lineSubTotal + lineTaxAmount,
            serials: serialsStr
        };
    });

    const diffChanges = computePurchaseBillDiff(existing, data, existing.items, data.items);

    if (!isApprovedOrPaid) {
        // Simple draft update
        const bill = await prisma.purchaseBill.update({
            where: { id },
            data: {
                code: data.code,
                supplierInvoice: data.supplierInvoice,
                supplierId: data.supplierId,
                orderId: data.orderId || null,
                projectId: data.projectId || null,
                date: data.date ? new Date(data.date) : new Date(),
                dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
                notes: data.notes,
                tags: data.tags || null,
                attachment: data.attachment !== undefined ? data.attachment : existing.attachment,
                totalAmount: data.totalAmount,
                subTotal: data.subTotal || 0,
                taxAmount: data.taxAmount || 0,
                items: {
                    deleteMany: {},
                    create: formattedNewItems
                }
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } }
            }
        });

        // Đồng bộ serial trong trạng thái nháp
        await syncPurchaseBillSerials(prisma, id, data.code, data.items);

        if (uId) {
            try {
                await prisma.purchaseBillActivityLog.create({
                    data: {
                        billId: id,
                        userId: uId,
                        action: 'UPDATED',
                        details: JSON.stringify({
                            type: 'UPDATE_DIFF',
                            summary: 'Cập nhật thông tin hóa đơn mua hàng (Nháp)',
                            changes: diffChanges.length > 0 ? diffChanges : ['Cập nhật thông tin chung']
                        })
                    }
                });
            } catch (logErr) {
                console.error("Lỗi ghi log PB draft update:", logErr);
            }
        }

        revalidatePath('/purchasing/bills');
        revalidatePath(`/purchasing/bills/${id}`);
        revalidatePath('/inventory/serials');
        return bill;
    }

    // Adjustment for APPROVED / PARTIAL_PAID / PAID bill
    return prisma.$transaction(async (tx: any) => {
        const currentBill = await tx.purchaseBill.findUnique({
            where: { id },
            include: { items: true, supplier: true }
        });

        if (!currentBill) throw new Error("Hóa đơn không tồn tại");

        const invTxCode = `IN-${currentBill.code}`;
        const invTx = await tx.inventoryTransaction.findUnique({
            where: { code: invTxCode },
            include: { items: true }
        });

        let targetWarehouseId = invTx?.toWarehouseId;
        if (!targetWarehouseId) {
            const defaultWh = await tx.warehouse.findFirst({ where: { isDefault: true } }) || await tx.warehouse.findFirst();
            if (defaultWh) targetWarehouseId = defaultWh.id;
        }

        // 1. Rollback old inventory
        if (invTx && invTx.status === 'COMPLETED' && invTx.toWarehouseId) {
            for (const oldItem of invTx.items) {
                const inv = await tx.inventory.findUnique({
                    where: {
                        productId_warehouseId: {
                            productId: oldItem.productId,
                            warehouseId: invTx.toWarehouseId
                        }
                    }
                });

                if (inv) {
                    await tx.inventory.update({
                        where: { id: inv.id },
                        data: { quantity: inv.quantity - oldItem.quantity }
                    });
                }
            }
        }

        // 2. Apply new internal products into inventory (chỉ nhập kho các sản phẩm vật lý PRODUCT)
        const newProductIds = formattedNewItems.map((i: any) => i.productId).filter(Boolean) as string[];
        const physicalProds = newProductIds.length > 0
            ? await tx.product.findMany({ where: { id: { in: newProductIds }, type: 'PRODUCT' }, select: { id: true } })
            : [];
        const physicalProdIdSet = new Set(physicalProds.map((p: any) => p.id));
        const newInventoryItems = formattedNewItems.filter((i: any) => i.productId && physicalProdIdSet.has(i.productId));

        if (targetWarehouseId && newInventoryItems.length > 0) {
            for (const item of newInventoryItems) {
                const inv = await tx.inventory.findUnique({
                    where: {
                        productId_warehouseId: {
                            productId: item.productId,
                            warehouseId: targetWarehouseId
                        }
                    }
                });

                if (inv) {
                    await tx.inventory.update({
                        where: { id: inv.id },
                        data: { quantity: inv.quantity + item.quantity }
                    });
                } else {
                    await tx.inventory.create({
                        data: {
                            productId: item.productId,
                            warehouseId: targetWarehouseId,
                            quantity: item.quantity
                        }
                    });
                }
            }

            // Update or create InventoryTransaction
            if (invTx) {
                await tx.inventoryTransactionItem.deleteMany({ where: { transactionId: invTx.id } });
                await tx.inventoryTransaction.update({
                    where: { id: invTx.id },
                    data: {
                        status: 'COMPLETED',
                        notes: `Nhập kho tự động từ Hóa đơn mua hàng ${currentBill.code} (Đã đồng bộ điều chỉnh lúc ${new Date().toLocaleString('vi-VN')})`,
                        items: {
                            create: newInventoryItems.map((item: any) => ({
                                productId: item.productId,
                                quantity: item.quantity,
                                price: item.unitPrice
                            }))
                        }
                    }
                });
            } else {
                await tx.inventoryTransaction.create({
                    data: {
                        code: invTxCode,
                        type: 'IN',
                        status: 'COMPLETED',
                        date: new Date(),
                        notes: `Nhập kho tự động từ Hóa đơn mua hàng ${currentBill.code}`,
                        toWarehouseId: targetWarehouseId,
                        supplierId: currentBill.supplierId,
                        creatorId: uId,
                        items: {
                            create: newInventoryItems.map((item: any) => ({
                                productId: item.productId,
                                quantity: item.quantity,
                                price: item.unitPrice
                            }))
                        }
                    }
                });
            }
        }

        // 3. Update Supplier Debt
        const oldTotal = currentBill.totalAmount || 0;
        const newTotal = data.totalAmount || 0;
        const delta = newTotal - oldTotal;

        // If supplier changed
        if (currentBill.supplierId !== data.supplierId) {
            // Deduct old supplier
            await tx.supplier.update({
                where: { id: currentBill.supplierId },
                data: { totalDebt: Math.max(0, currentBill.supplier.totalDebt - oldTotal) }
            });
            // Add new supplier
            const newSup = await tx.supplier.findUnique({ where: { id: data.supplierId } });
            if (newSup) {
                await tx.supplier.update({
                    where: { id: data.supplierId },
                    data: { totalDebt: newSup.totalDebt + newTotal }
                });
            }
        } else {
            await tx.supplier.update({
                where: { id: currentBill.supplierId },
                data: { totalDebt: Math.max(0, currentBill.supplier.totalDebt + delta) }
            });
        }

        // 4. Determine new bill status based on paidAmount
        let newStatus = currentBill.status;
        const paid = currentBill.paidAmount || 0;
        if (paid >= newTotal && newTotal > 0) {
            newStatus = 'PAID';
        } else if (paid > 0) {
            newStatus = 'PARTIAL_PAID';
        } else {
            newStatus = 'APPROVED';
        }

        // 5. Update Bill records
        const updatedBill = await tx.purchaseBill.update({
            where: { id },
            data: {
                code: data.code,
                supplierInvoice: data.supplierInvoice,
                supplierId: data.supplierId,
                orderId: data.orderId || null,
                projectId: data.projectId || null,
                date: data.date ? new Date(data.date) : new Date(),
                dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
                notes: data.notes,
                tags: data.tags || null,
                status: newStatus,
                attachment: data.attachment !== undefined ? data.attachment : currentBill.attachment,
                totalAmount: newTotal,
                subTotal: data.subTotal || 0,
                taxAmount: data.taxAmount || 0,
                items: {
                    deleteMany: {},
                    create: formattedNewItems
                }
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } }
            }
        });

        // 5.5. Đồng bộ phân bổ kho cho toàn bộ số Serial của Hóa đơn mua hàng này
        await syncPurchaseBillSerials(tx, id, data.code, data.items, targetWarehouseId);

        // 6. Record Activity Log
        const logChanges = [...diffChanges];
        logChanges.push(`🔄 **Hệ thống tự động đồng bộ**: Đã hoàn nhập và cập nhật lại tồn kho theo danh mục mới.`);
        logChanges.push(`💳 **Công nợ NCC tự động cập nhật**: ${delta >= 0 ? '+' : ''}${delta.toLocaleString('vi-VN')} đ (Tổng nợ mới ghi nhận: ${newTotal.toLocaleString('vi-VN')} đ).`);

        if (uId) {
            await tx.purchaseBillActivityLog.create({
                data: {
                    billId: id,
                    userId: uId,
                    action: 'ADJUSTED',
                    details: JSON.stringify({
                        type: 'UPDATE_DIFF',
                        summary: 'Điều chỉnh hóa đơn mua hàng (đã đồng bộ kho & công nợ NCC)',
                        changes: logChanges
                    })
                }
            });
        }

        revalidatePath('/purchasing/bills');
        revalidatePath(`/purchasing/bills/${id}`);
        revalidatePath('/inventory/serials');
        return updatedBill;
    });
}

export async function updatePurchaseBillNotes(id: string, notes: string) {
    const existing = await prisma.purchaseBill.findUnique({ where: { id } });
    if (!existing) throw new Error("Không tìm thấy hóa đơn");
    
    await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', existing.creatorId);

    const bill = await prisma.purchaseBill.update({
        where: { id },
        data: { notes },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            items: { include: { product: true } },
            allocations: { include: { payment: true } }
        }
    });

    revalidatePath('/purchasing/bills');
    revalidatePath(`/purchasing/bills/${id}`);
    return bill;
}

export async function updatePurchaseBillTags(id: string, tags: string) {
    const existing = await prisma.purchaseBill.findUnique({ where: { id } });
    if (!existing) throw new Error("Không tìm thấy hóa đơn");
    
    await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', existing.creatorId);

    const bill = await prisma.purchaseBill.update({
        where: { id },
        data: { tags },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } }
        }
    });

    revalidatePath('/purchasing/bills');
    revalidatePath(`/purchasing/bills/${id}`);
    return bill;
}

export async function deletePurchaseBill(id: string) {
    const existing = await prisma.purchaseBill.findUnique({ where: { id } });
    if (!existing) throw new Error("Không tìm thấy hóa đơn");
    
    await verifyActionOwnership('PURCHASE_BILLS', 'DELETE', existing.creatorId);

    if (existing?.status !== 'DRAFT') throw new Error("Chỉ có thể xóa hóa đơn Nháp");

    await prisma.productSerial.deleteMany({
        where: { purchaseBillId: id, status: 'IN_STOCK' }
    });
    await prisma.productSerial.updateMany({
        where: { purchaseBillId: id },
        data: { purchaseBillId: null }
    });

    await prisma.purchaseBillItem.deleteMany({ where: { billId: id } });
    await prisma.purchaseBill.delete({ where: { id } });

    revalidatePath('/purchasing/bills');
    revalidatePath('/inventory/serials');
    return true;
}

export async function cancelPurchaseBill(id: string) {
    const user = await verifyActionPermission('PURCHASE_BILLS_EDIT');
    const uId = user ? (user as any).id : null;

    return prisma.$transaction(async (tx: any) => {
        const bill = await tx.purchaseBill.findUnique({
            where: { id },
            include: { items: true, allocations: true, supplier: true }
        });

        if (!bill) throw new Error("Không tìm thấy hóa đơn này");
        await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', bill.creatorId);
        if (bill.status === 'CANCELLED') throw new Error("Hóa đơn đã bị hủy từ trước");
        if (bill.status === 'PAID' || bill.status === 'PARTIAL_PAID') {
            throw new Error("Hóa đơn đang có phiếu chi thanh toán. Vui lòng hủy phiếu chi liên quan trước khi hủy hóa đơn.");
        }
        if (bill.allocations && bill.allocations.length > 0) {
            throw new Error("Hóa đơn này đã được phân bổ thanh toán. Vui lòng gỡ hoặc hủy phiếu thu trước.");
        }

        if (bill.status === 'APPROVED') {
            // Find related inventory transaction
            const invTxCode = `IN-${bill.code}`;
            const invTx = await tx.inventoryTransaction.findUnique({
                where: { code: invTxCode },
                include: { items: true }
            });

            if (invTx && invTx.status === 'COMPLETED') {
                // Revert inventory quantities
                for (const item of invTx.items) {
                    const inventory = await tx.inventory.findUnique({
                        where: {
                            productId_warehouseId: {
                                productId: item.productId,
                                warehouseId: invTx.toWarehouseId
                            }
                        }
                    });

                    if (inventory && inventory.quantity >= item.quantity) {
                        await tx.inventory.update({
                            where: { id: inventory.id },
                            data: { quantity: inventory.quantity - item.quantity }
                        });
                    }
                }
                // Mark inventory transaction as cancelled
                await tx.inventoryTransaction.update({
                    where: { id: invTx.id },
                    data: { status: 'CANCELLED', notes: `${invTx.notes || ''} (Đã hủy do hủy hóa đơn mua hàng)` }
                });
            }

            // Reverse Supplier Debt
            await tx.supplier.update({
                where: { id: bill.supplierId },
                data: { totalDebt: Math.max(0, bill.supplier.totalDebt - bill.totalAmount) }
            });
        }

        // Hoàn tác / ghi chú serial thuộc hóa đơn mua hàng này
        await tx.productSerial.updateMany({
            where: { purchaseBillId: bill.id, status: 'IN_STOCK' },
            data: { notes: `Đã hủy theo HĐ mua hàng ${bill.code}`, purchaseBillId: null, warehouseId: null }
        });

        const updatedBill = await tx.purchaseBill.update({
            where: { id },
            data: { status: 'CANCELLED', notes: `${bill.notes || ''}\n[Đã hủy bởi ${(user as any)?.name || 'System'}]`.trim() }
        });

        const { reverseJournalByRefTx } = await import('@/lib/accounting-ledger');
        await reverseJournalByRefTx(tx, 'PURCHASE_BILL', id, `Hủy hóa đơn mua ${bill.code}`);

        if (uId) {
            await tx.purchaseBillActivityLog.create({
                data: {
                    billId: id,
                    userId: uId,
                    action: 'CANCELLED',
                    details: `Hủy hóa đơn mua hàng, hoàn tác tồn kho và giảm trừ công nợ NCC (${bill.totalAmount.toLocaleString('vi-VN')} đ)`
                }
            });
        }

        revalidatePath('/purchasing/bills');
        revalidatePath(`/purchasing/bills/${id}`);
        revalidatePath('/inventory/serials');
        return updatedBill;
    });
}

// ---------------------------------------------------------------------------
// PURCHASE PAYMENTS (Quản lý Thanh Toán Công Nợ)
// ---------------------------------------------------------------------------

export async function getPurchasePayments() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'PURCHASE_PAYMENTS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return [];

    return prisma.purchasePayment.findMany({
        where: viewFilter,
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            allocations: {
                include: { bill: true }
            }
        },
        orderBy: { date: 'desc' }
    });
}

export async function createPurchasePayment(data: any) {
    const user = await verifyActionPermission('PURCHASE_PAYMENTS_CREATE');
    const uId = (user as any).id;

    const payment = await prisma.$transaction(async (tx: any) => {
        let code = data.code;
        if (!code) {
            const { getNextDocumentCode } = await import('@/lib/document-sequence');
            code = await getNextDocumentCode(tx, 'PC', { date: data.date ? new Date(data.date) : new Date() });
        }

        const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
        if (!supplier) throw new Error("Nhà cung cấp không tồn tại");

        let allocationsData = [];
        let totalAllocated = 0;

        // Ensure allocations array exists
        const providedAllocations = data.allocations || [];

        for (const alloc of providedAllocations) {
            if (alloc.amount > 0) {
                // Verify bill
                const bill = await tx.purchaseBill.findUnique({ where: { id: alloc.billId } });
                if (!bill) throw new Error(`Hóa đơn ${alloc.billId} không tồn tại`);

                const remainingOnBill = bill.totalAmount - bill.paidAmount;
                if (alloc.amount > remainingOnBill + 0.01) { // Add small tolerance for float issues
                    throw new Error(`Số tiền phân bổ cho hóa đơn ${bill.code} vượt quá số tiền còn lại phải trả`);
                }

                allocationsData.push({
                    billId: alloc.billId,
                    amount: alloc.amount
                });
                totalAllocated += alloc.amount;

                // Update bill paid amount and status
                const newPaidAmount = bill.paidAmount + alloc.amount;
                const newStatus = (newPaidAmount >= bill.totalAmount - 0.01) ? 'PAID' : 'PARTIAL_PAID'; // Tolerance again

                await tx.purchaseBill.update({
                    where: { id: bill.id },
                    data: {
                        paidAmount: newPaidAmount,
                        status: newStatus
                    }
                });
            }
        }

        // Validate total payment amount against allocations if allocations are provided explicitly
        if (providedAllocations.length > 0 && Math.abs(data.amount - totalAllocated) > 0.01) {
            // Note: in a real system, unallocated amounts could be saved as supplier credit. We're keeping it simple here.
            // Or we just allow the total amount to be higher and only allocate what's specified.
        }

        // 1. Create Payment
        const payment = await tx.purchasePayment.create({
            data: {
                code,
                date: data.date ? new Date(data.date) : new Date(),
                amount: data.amount,
                paymentMethod: data.paymentMethod || 'BANK_TRANSFER',
                reference: data.reference,
                notes: data.notes,
                attachment: data.attachment,
                supplierId: data.supplierId,
                creatorId: uId,
                allocations: {
                    create: allocationsData
                }
            }
        });

        if (data.attachment) {
            try {
                const { saveAttachment, parseAttachmentString } = await import('@/lib/storage-vault');
                const files = parseAttachmentString(data.attachment);
                for (const f of files) {
                    await saveAttachment({
                        fileName: f.name,
                        fileUrl: f.url,
                        entityType: 'PURCHASE_PAYMENT',
                        entityId: payment.id,
                        uploadedById: uId
                    });
                }
            } catch (vaultErr) {
                console.error('Lỗi khi đồng bộ SystemAttachment cho PurchasePayment:', vaultErr);
            }
        }

        // 2. Reduce Supplier Debt
        await tx.supplier.update({
            where: { id: data.supplierId },
            data: { totalDebt: supplier.totalDebt - data.amount }
        });

        // 3. Auto-create Accounting CashTransaction (Phiếu Chi Kế Toán)
        try {
            const billCodes: string[] = [];
            for (const alloc of allocationsData) {
                const bill = await tx.purchaseBill.findUnique({ where: { id: alloc.billId }, select: { code: true } });
                if (bill?.code) billCodes.push(bill.code);
            }

            const { createAutoPaymentFromPurchasePayment } = await import('@/app/accounting/actions');
            await createAutoPaymentFromPurchasePayment(tx, {
                paymentCode: code,
                supplierId: data.supplierId,
                amount: data.amount,
                date: data.date ? new Date(data.date) : new Date(),
                paymentMethod: data.paymentMethod || 'BANK_TRANSFER',
                reference: data.reference,
                notes: data.notes,
                userId: uId,
                billCodes
            });
        } catch (accErr) {
            console.error('Error auto-creating accounting payment:', accErr);
        }

        const { postPurchasePaymentToLedgerTx } = await import('@/lib/accounting-ledger');
        await postPurchasePaymentToLedgerTx(tx, payment.id, uId || undefined);

        return payment;
    });

    revalidatePath('/purchasing/payments');
    revalidatePath('/accounting/cash-book');
    return payment;
}

export async function payPurchaseBill(
    billId: string,
    amount: number,
    paymentMethod: string = 'BANK_TRANSFER',
    reference: string = '',
    notes: string = ''
) {
    try {
        const u = await verifyActionPermission('PURCHASE_PAYMENTS_CREATE');
        const creatorId = u ? (u as any).id : 'system';

        const result = await prisma.$transaction(async (tx) => {
            const bill = await tx.purchaseBill.findUnique({
                where: { id: billId }
            });
            if (!bill) throw new Error("Hóa đơn không tồn tại");

            // Get next payment code robustly
            const payments = await tx.purchasePayment.findMany({ select: { code: true } });
            let maxPayNum = 0;
            for (const pay of payments) {
                const m = pay.code.match(/\d+/);
                if (m) {
                    const n = parseInt(m[0], 10);
                    if (!isNaN(n) && n > maxPayNum) maxPayNum = n;
                }
            }
            const nextCode = `PAY${String(maxPayNum + 1).padStart(4, '0')}`;

            // Create payment
            const payment = await tx.purchasePayment.create({
                data: {
                    code: nextCode,
                    date: new Date(),
                    amount,
                    paymentMethod,
                    reference,
                    notes: notes || `Chi tiền theo hóa đơn ${bill.code}`,
                    supplierId: bill.supplierId,
                    creatorId,
                    allocations: {
                        create: [{ billId: bill.id, amount }]
                    }
                }
            });

            // Decrease supplier debt
            await tx.supplier.update({
                where: { id: bill.supplierId },
                data: { totalDebt: { decrement: amount } }
            });

            // Increase bill paidAmount
            const updatedBill = await tx.purchaseBill.update({
                where: { id: bill.id },
                data: { paidAmount: { increment: amount } }
            });

            // Auto-create Accounting CashTransaction (Phiếu Chi Kế Toán)
            try {
                const { createAutoPaymentFromPurchasePayment } = await import('@/app/accounting/actions');
                await createAutoPaymentFromPurchasePayment(tx, {
                    paymentCode: nextCode,
                    supplierId: bill.supplierId,
                    amount,
                    date: new Date(),
                    paymentMethod,
                    reference,
                    notes: notes || `Chi tiền theo hóa đơn ${bill.code}`,
                    userId: creatorId,
                    billCodes: [bill.code]
                });
            } catch (accErr) {
                console.error('Error auto-creating accounting payment from payPurchaseBill:', accErr);
            }

            await tx.purchaseBillActivityLog.create({
                data: {
                    billId: bill.id,
                    userId: creatorId,
                    action: 'UPDATED',
                    details: `Chi tiền thanh toán: ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Math.round(amount))} (Phiếu chi: ${payment.code})`
                }
            });

            // Update status if needed
            const newStatus = (updatedBill.paidAmount >= updatedBill.totalAmount - 0.0001) ? 'PAID' : 'PARTIAL_PAID';
            if (updatedBill.status !== newStatus && updatedBill.status !== 'DRAFT' && updatedBill.status !== 'CANCELLED') {
                await tx.purchaseBill.update({
                    where: { id: updatedBill.id },
                    data: { status: newStatus }
                });
            }

            const { postPurchasePaymentToLedgerTx } = await import('@/lib/accounting-ledger');
            await postPurchasePaymentToLedgerTx(tx, payment.id, creatorId);

            return payment;
        });

        revalidatePath('/purchasing/bills');
        revalidatePath(`/purchasing/bills/${billId}`);
        revalidatePath('/purchasing/payments');
        revalidatePath('/accounting/cash-book');
        return { success: true, data: result };
    } catch (error: any) {
        console.error("Lỗi khi chi tiền thanh toán hóa đơn:", error);
        return { success: false, error: error.message };
    }
}

export async function updatePurchasePayment(id: string, data: any) {
    const oldPayment = await prisma.purchasePayment.findUnique({ where: { id } });
    if (!oldPayment) throw new Error("Phiếu chi không tồn tại");
    await verifyActionOwnership('PURCHASE_PAYMENTS', 'EDIT', oldPayment.creatorId);

    // Simplification: only allow updating notes and reference
    const payment = await prisma.purchasePayment.update({
        where: { id },
        data: {
            reference: data.reference,
            notes: data.notes,
            paymentMethod: data.paymentMethod,
        }
    });

    revalidatePath('/purchasing/payments');
    revalidatePath(`/purchasing/payments/${id}`);
    revalidatePath('/accounting/cash-book');
    return payment;
}

export async function cancelPurchasePayment(id: string) {
    const user: any = await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.purchasePayment.findUnique({
            where: { id },
            include: {
                allocations: {
                    include: { bill: true }
                },
                supplier: true
            }
        });

        if (!payment) throw new Error("Phiếu chi không tồn tại");
        await verifyActionOwnership('PURCHASE_PAYMENTS', 'EDIT', payment.creatorId);
        if (payment.status === 'CANCELLED') throw new Error("Phiếu chi đã bị hủy từ trước");

        // 1. Reverse supplier debt: Cộng số tiền bị hủy vào công nợ NCC
        const supplier = await tx.supplier.findUnique({ where: { id: payment.supplierId } });
        if (supplier) {
            await tx.supplier.update({
                where: { id: payment.supplierId },
                data: { totalDebt: supplier.totalDebt + payment.amount }
            });
        }

        // 2. Reverse bill allocations & ghi vào lịch sử hóa đơn (PurchaseBillActivityLog)
        for (const alloc of payment.allocations) {
            const bill = await tx.purchaseBill.findUnique({ where: { id: alloc.billId } });
            if (bill) {
                const newPaidAmount = Math.max(0, bill.paidAmount - alloc.amount);
                const newStatus = (newPaidAmount >= bill.totalAmount - 0.01) ? 'PAID' : (newPaidAmount > 0 ? 'PARTIAL_PAID' : 'APPROVED');
                await tx.purchaseBill.update({
                    where: { id: bill.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });

                // Ghi nhận vào nhật ký hoạt động của Hóa đơn
                await tx.purchaseBillActivityLog.create({
                    data: {
                        billId: bill.id,
                        userId: user.id,
                        action: 'PAYMENT_CANCELLED',
                        details: `Hủy phiếu chi ${payment.code}: Hoàn trả ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Math.round(alloc.amount))} vào công nợ hóa đơn.`
                    }
                });
            }
        }

        // 3. Update related CashTransaction (Phiếu Chi Kế Toán) if any
        try {
            const relatedCashTx = await tx.cashTransaction.findFirst({
                where: {
                    OR: [
                        { notes: { contains: payment.code } },
                        { reason: { contains: payment.code } }
                    ]
                }
            });
            if (relatedCashTx && relatedCashTx.status !== 'CANCELLED') {
                await tx.cashTransaction.update({
                    where: { id: relatedCashTx.id },
                    data: {
                        status: 'CANCELLED',
                        notes: `${relatedCashTx.notes || ''} [Đã hủy cùng Phiếu chi NCC ${payment.code}]`
                    }
                });
            }
        } catch (accErr) {
            console.error('Error updating related CashTransaction on payment cancel:', accErr);
        }

        // 4. Update status of PurchasePayment to CANCELLED & record history in notes
        const cancelNote = `[ĐÃ HỦY vào ${new Date().toLocaleString('vi-VN')} bởi ${user.name || user.email || 'Người dùng'}]`;
        const updatedNotes = payment.notes ? `${payment.notes}\n${cancelNote}` : cancelNote;

        const updatedPayment = await tx.purchasePayment.update({
            where: { id },
            data: {
                status: 'CANCELLED',
                notes: updatedNotes
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
                allocations: {
                    include: { bill: true }
                }
            }
        });

        const { reverseJournalByRefTx } = await import('@/lib/accounting-ledger');
        await reverseJournalByRefTx(tx, 'PURCHASE_PAYMENT', id, `Hủy phiếu chi ${payment.code}`);

        revalidatePath('/purchasing/payments');
        revalidatePath(`/purchasing/payments/${id}`);
        revalidatePath('/purchasing/bills');
        for (const alloc of payment.allocations) {
            revalidatePath(`/purchasing/bills/${alloc.billId}`);
        }
        revalidatePath('/suppliers');
        revalidatePath(`/suppliers/${payment.supplierId}`);
        revalidatePath('/accounting/cash-book');
        return updatedPayment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function restorePurchasePayment(id: string) {
    const user: any = await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.purchasePayment.findUnique({
            where: { id },
            include: {
                allocations: {
                    include: { bill: true }
                },
                supplier: true
            }
        });

        if (!payment) throw new Error("Phiếu chi không tồn tại");
        await verifyActionOwnership('PURCHASE_PAYMENTS', 'EDIT', payment.creatorId);
        if (payment.status !== 'CANCELLED') throw new Error("Phiếu chi đang hoạt động, không thể khôi phục");

        // 1. Áp dụng lại công nợ NCC: Trừ tiền nợ
        const supplier = await tx.supplier.findUnique({ where: { id: payment.supplierId } });
        if (supplier) {
            await tx.supplier.update({
                where: { id: payment.supplierId },
                data: { totalDebt: supplier.totalDebt - payment.amount }
            });
        }

        // 2. Áp dụng lại allocations và ghi log vào hóa đơn
        for (const alloc of payment.allocations) {
            const bill = await tx.purchaseBill.findUnique({ where: { id: alloc.billId } });
            if (bill) {
                const newPaidAmount = bill.paidAmount + alloc.amount;
                const newStatus = (newPaidAmount >= bill.totalAmount - 0.01) ? 'PAID' : 'PARTIAL_PAID';
                await tx.purchaseBill.update({
                    where: { id: bill.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });

                await tx.purchaseBillActivityLog.create({
                    data: {
                        billId: bill.id,
                        userId: user.id,
                        action: 'PAYMENT_RESTORED',
                        details: `Khôi phục phiếu chi ${payment.code}: Cấn trừ ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Math.round(alloc.amount))} vào hóa đơn.`
                    }
                });
            }
        }

        // 3. Restore related CashTransaction if any
        try {
            const relatedCashTx = await tx.cashTransaction.findFirst({
                where: {
                    OR: [
                        { notes: { contains: payment.code } },
                        { reason: { contains: payment.code } }
                    ]
                }
            });
            if (relatedCashTx) {
                await tx.cashTransaction.update({
                    where: { id: relatedCashTx.id },
                    data: { status: 'COMPLETED' }
                });
            }
        } catch (accErr) {
            console.error('Error updating related CashTransaction on restore:', accErr);
        }

        // 4. Update status to COMPLETED & note
        const restoreNote = `[KHÔI PHỤC vào ${new Date().toLocaleString('vi-VN')} bởi ${user.name || user.email || 'Người dùng'}]`;
        const updatedNotes = payment.notes ? `${payment.notes}\n${restoreNote}` : restoreNote;

        const updatedPayment = await tx.purchasePayment.update({
            where: { id },
            data: {
                status: 'COMPLETED',
                notes: updatedNotes
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
                allocations: {
                    include: { bill: true }
                }
            }
        });

        revalidatePath('/purchasing/payments');
        revalidatePath(`/purchasing/payments/${id}`);
        revalidatePath('/purchasing/bills');
        for (const alloc of payment.allocations) {
            revalidatePath(`/purchasing/bills/${alloc.billId}`);
        }
        revalidatePath('/suppliers');
        revalidatePath(`/suppliers/${payment.supplierId}`);
        return updatedPayment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function deletePurchasePayment(id: string) {
    await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.purchasePayment.findUnique({
            where: { id },
            include: { allocations: true }
        });

        if (!payment) throw new Error("Phiếu chi không tồn tại");
        await verifyActionOwnership('PURCHASE_PAYMENTS', 'DELETE', payment.creatorId);

        // If payment was not cancelled, reverse debt and bill allocations before deleting
        if (payment.status !== 'CANCELLED') {
            const supplier = await tx.supplier.findUnique({ where: { id: payment.supplierId } });
            if (supplier) {
                await tx.supplier.update({
                    where: { id: payment.supplierId },
                    data: { totalDebt: supplier.totalDebt + payment.amount }
                });
            }

            for (const alloc of payment.allocations) {
                const bill = await tx.purchaseBill.findUnique({ where: { id: alloc.billId } });
                if (bill) {
                    const newPaidAmount = Math.max(0, bill.paidAmount - alloc.amount);
                    const newStatus = (newPaidAmount >= bill.totalAmount - 0.01) ? 'PAID' : (newPaidAmount > 0 ? 'PARTIAL_PAID' : 'APPROVED');
                    await tx.purchaseBill.update({
                        where: { id: bill.id },
                        data: { paidAmount: newPaidAmount, status: newStatus }
                    });
                }
            }
        }

        // Delete related CashTransaction if any
        try {
            const relatedCashTx = await tx.cashTransaction.findFirst({
                where: {
                    OR: [
                        { notes: { contains: payment.code } },
                        { reason: { contains: payment.code } }
                    ]
                }
            });
            if (relatedCashTx) {
                await tx.cashTransaction.delete({ where: { id: relatedCashTx.id } });
            }
        } catch (accErr) {
            console.error('Error deleting related CashTransaction on payment delete:', accErr);
        }

        // Delete allocations then payment
        await tx.purchasePaymentAllocation.deleteMany({ where: { paymentId: id } });
        await tx.purchasePayment.delete({ where: { id } });

        revalidatePath('/purchasing/payments');
        revalidatePath('/purchasing/bills');
        revalidatePath('/suppliers');
        return true;
    });
}

export async function uploadPurchasePaymentDocument(paymentId: string, url: string, name: string) {
    const session = await getServerSession(authOptions);
    if (!session) throw new Error("Unauthorized");

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.purchasePayment.findUnique({
            where: { id: paymentId }
        });

        if (!payment) throw new Error("Không tìm thấy Phiếu Chi này");
        await verifyActionOwnership('PURCHASE_PAYMENTS', 'EDIT', payment.creatorId);

        let existingDocs: any[] = [];
        if (payment.attachment) {
            try {
                existingDocs = JSON.parse(payment.attachment);
            } catch (e) {
                existingDocs = [{
                    url: payment.attachment,
                    name: "Chứng từ gốc",
                    uploadedAt: payment.createdAt
                }];
            }
        }

        existingDocs.push({
            url,
            name,
            uploadedAt: new Date().toISOString()
        });

        const updatedPayment = await tx.purchasePayment.update({
            where: { id: paymentId },
            data: {
                attachment: JSON.stringify(existingDocs)
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
                allocations: {
                    include: { bill: true }
                }
            }
        });

        try {
            const { saveAttachment } = await import('@/lib/storage-vault');
            await saveAttachment({
                fileName: name,
                fileUrl: url,
                entityType: 'PURCHASE_PAYMENT',
                entityId: paymentId,
                uploadedById: session.user.id
            });
        } catch (vaultErr) {
            console.error('Lỗi khi đồng bộ SystemAttachment cho PurchasePayment:', vaultErr);
        }

        revalidatePath(`/purchasing/payments/${paymentId}`);
        return updatedPayment;
    });
}

// ---------------------------------------------------------------------------
// UPLOAD DOCUMENTS FOR BILLS
// ---------------------------------------------------------------------------

export async function uploadPurchaseBillDocument(billId: string, url: string, name: string) {
    const session = await getServerSession(authOptions);
    if (!session) throw new Error("Unauthorized");

    return prisma.$transaction(async (tx: any) => {
        const bill = await tx.purchaseBill.findUnique({
            where: { id: billId }
        });

        if (!bill) throw new Error("Không tìm thấy Hóa đơn này");
        await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', bill.creatorId);

        let existingDocs: any[] = [];
        if (bill.attachment) {
            try {
                existingDocs = JSON.parse(bill.attachment);
            } catch (e) {
                existingDocs = [{
                    url: bill.attachment,
                    name: "Tài liệu",
                    uploadedAt: bill.createdAt
                }];
            }
        }

        existingDocs.push({
            url,
            name,
            uploadedAt: new Date().toISOString()
        });

        const updatedBill = await tx.purchaseBill.update({
            where: { id: billId },
            data: {
                attachment: JSON.stringify(existingDocs)
            },
            include: {
                supplier: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
                items: { include: { product: true } },
                allocations: { include: { payment: true } }
            }
        });

        try {
            const { saveAttachment } = await import('@/lib/storage-vault');
            await saveAttachment({
                fileName: name,
                fileUrl: url,
                entityType: 'PURCHASE_BILL',
                entityId: billId,
                uploadedById: session.user.id
            });
        } catch (vaultErr) {
            console.error('Lỗi khi đồng bộ SystemAttachment cho PurchaseBill:', vaultErr);
        }

        revalidatePath(`/purchasing/bills/${billId}`);
        return updatedBill;
    });
}

export async function sendPurchaseOrderEmail(orderId: string, to: string, subject: string, htmlBody: string) {
    try {
        const order = await prisma.purchaseOrder.findUnique({
            where: { id: orderId },
            include: { supplier: true }
        });

        if (!order) {
            return { success: false, error: "Không tìm thấy đơn hàng." };
        }

        const staffUser = await verifyViewOwnership('PURCHASE_ORDERS', order.creatorId);

        const res = await sendEmailWithTracking({
            to,
            subject,
            htmlBody,
            senderId: staffUser.id,
        });

        return res;
    } catch (error: any) {
        console.error("Lỗi khi gửi email Đơn Mua Hàng:", error);
        return { success: false, error: error.message };
    }
}

export async function reorderPurchaseBillItems(billId: string, items: any[]) {
    try {
        const bill = await prisma.purchaseBill.findUnique({
            where: { id: billId },
            include: { items: true }
        });
        if (!bill) {
            return { success: false, error: "Không tìm thấy hóa đơn mua hàng." };
        }

        await verifyActionOwnership('PURCHASE_BILLS', 'EDIT', bill.creatorId);

        if (!Array.isArray(items) || items.length !== bill.items.length) {
            return { success: false, error: "Danh sách sản phẩm sắp xếp không khớp với hóa đơn mua hàng." };
        }

        const existingMap = new Map(bill.items.map((it) => [it.id, it]));
        const seenIds = new Set<string>();
        const orderedExisting: typeof bill.items = [];
        for (const submitted of items) {
            const itemId = typeof submitted === 'string' ? submitted : submitted?.id;
            if (!itemId || !existingMap.has(itemId) || seenIds.has(itemId)) {
                return { success: false, error: "ID sản phẩm không hợp lệ hoặc không thuộc hóa đơn này." };
            }
            seenIds.add(itemId);
            orderedExisting.push(existingMap.get(itemId)!);
        }

        await prisma.$transaction(async (tx) => {
            await tx.purchaseBillItem.deleteMany({
                where: { billId }
            });
            for (const existingItem of orderedExisting) {
                await tx.purchaseBillItem.create({
                    data: {
                        billId,
                        productId: existingItem.productId,
                        productName: existingItem.productName,
                        description: existingItem.description,
                        unit: existingItem.unit,
                        quantity: existingItem.quantity,
                        unitPrice: existingItem.unitPrice,
                        taxRate: existingItem.taxRate,
                        taxAmount: existingItem.taxAmount,
                        totalPrice: existingItem.totalPrice,
                        serials: existingItem.serials
                    }
                });
            }
        });

        revalidatePath(`/purchasing/bills/${billId}`);
        revalidatePath('/purchasing/bills');
        return { success: true };
    } catch (error: any) {
        console.error("reorderPurchaseBillItems error:", error);
        return { success: false, error: error.message || "Lỗi khi sắp xếp sản phẩm" };
    }
}

export async function reorderPurchaseOrderItems(orderId: string, items: any[]) {
    try {
        const order = await prisma.purchaseOrder.findUnique({
            where: { id: orderId },
            include: { items: true }
        });
        if (!order) {
            return { success: false, error: "Không tìm thấy đơn mua hàng." };
        }

        await verifyActionOwnership('PURCHASE_ORDERS', 'EDIT', order.creatorId);

        if (!Array.isArray(items) || items.length !== order.items.length) {
            return { success: false, error: "Danh sách sản phẩm sắp xếp không khớp với đơn mua hàng." };
        }

        const existingMap = new Map(order.items.map((it) => [it.id, it]));
        const seenIds = new Set<string>();
        const orderedExisting: typeof order.items = [];
        for (const submitted of items) {
            const itemId = typeof submitted === 'string' ? submitted : submitted?.id;
            if (!itemId || !existingMap.has(itemId) || seenIds.has(itemId)) {
                return { success: false, error: "ID sản phẩm không hợp lệ hoặc không thuộc đơn mua hàng này." };
            }
            seenIds.add(itemId);
            orderedExisting.push(existingMap.get(itemId)!);
        }

        await prisma.$transaction(async (tx) => {
            await tx.purchaseOrderItem.deleteMany({
                where: { orderId }
            });
            for (const existingItem of orderedExisting) {
                await tx.purchaseOrderItem.create({
                    data: {
                        orderId,
                        productId: existingItem.productId,
                        productName: existingItem.productName,
                        description: existingItem.description,
                        unit: existingItem.unit,
                        quantity: existingItem.quantity,
                        unitPrice: existingItem.unitPrice,
                        taxRate: existingItem.taxRate,
                        taxAmount: existingItem.taxAmount,
                        totalPrice: existingItem.totalPrice
                    }
                });
            }
        });

        revalidatePath(`/purchasing/orders/${orderId}`);
        revalidatePath('/purchasing/orders');
        return { success: true };
    } catch (error: any) {
        console.error("reorderPurchaseOrderItems error:", error);
        return { success: false, error: error.message || "Lỗi khi sắp xếp sản phẩm" };
    }
}

/**
 * Thu hồi công nợ / Hoàn tiền từ Nhà Cung Cấp (khi mình trả thừa hoặc NCC nợ ngược lại mình).
 * - Tạo Phiếu Thu (CashTransaction type='RECEIPT', category='REFUND', supplierId)
 * - Cộng số dư Tài khoản Quỹ/Ngân hàng tương ứng
 * - Tăng Supplier.totalDebt (ví dụ từ -2đ cộng +2đ về đúng 0đ)
 * - Hạch toán Sổ cái Nợ 111/112 / Có 331 và ghi Nhật ký kiểm toán
 */
export async function createSupplierRefund(data: {
    supplierId: string;
    amount: number;
    paymentMethod?: 'CASH' | 'BANK_TRANSFER';
    date?: string;
    reason?: string;
    notes?: string;
}) {
    const user = await verifyActionPermission('PURCHASE_PAYMENTS_CREATE');
    const uId = (user as any).id;

    const cleanAmount = Math.round(Number(data.amount) * 100) / 100;
    if (!cleanAmount || isNaN(cleanAmount) || cleanAmount <= 0) {
        throw new Error('Số tiền thu lại từ nhà cung cấp phải lớn hơn 0.');
    }

    const txDate = data.date ? new Date(data.date) : new Date();
    const method = data.paymentMethod || 'BANK_TRANSFER';

    const result = await prisma.$transaction(async (tx: any) => {
        const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
        if (!supplier) throw new Error('Không tìm thấy nhà cung cấp');

        const { getNextDocumentCode } = await import('@/lib/document-sequence');
        const code = await getNextDocumentCode(tx, 'PT', { date: txDate });

        const defaultAcc = await tx.financeAccount.findFirst({
            where: {
                isActive: true,
                ...(method === 'CASH' ? { type: 'CASH' } : { type: 'BANK' })
            },
            orderBy: { isDefault: 'desc' }
        }) || await tx.financeAccount.findFirst({ where: { isActive: true }, orderBy: { isDefault: 'desc' } });

        const cashTx = await tx.cashTransaction.create({
            data: {
                code,
                type: 'RECEIPT',
                category: 'REFUND',
                transactionDate: txDate,
                amount: cleanAmount,
                payerReceiver: supplier.name,
                phone: supplier.phone || null,
                address: supplier.address || null,
                reason: data.reason?.trim() || `Thu hồi tiền trả thừa / hoàn tiền từ NCC ${supplier.name}`,
                paymentMethod: method,
                financeAccountId: defaultAcc?.id || null,
                supplierId: supplier.id,
                createdById: uId,
                status: 'COMPLETED',
                notes: data.notes?.trim() || `Thu lại công nợ từ NCC ${supplier.code}`
            }
        });

        if (defaultAcc) {
            await tx.financeAccount.update({
                where: { id: defaultAcc.id },
                data: { currentBalance: { increment: cleanAmount } }
            });
        }

        const nextDebtRaw = Math.round(((supplier.totalDebt || 0) + cleanAmount) * 100) / 100;
        const nextDebt = Math.abs(nextDebtRaw) < 0.01 ? 0 : nextDebtRaw;
        await tx.supplier.update({
            where: { id: supplier.id },
            data: { totalDebt: nextDebt }
        });

        try {
            const { postJournalEntryTx } = await import('@/lib/accounting-ledger');
            const cashAcc = method === 'CASH' ? '111' : '112';
            await postJournalEntryTx(tx, {
                date: txDate,
                description: `Thu hồi công nợ / hoàn tiền từ NCC ${supplier.name} (${code})`,
                refType: 'CASH_TRANSACTION',
                refId: cashTx.id,
                creatorId: uId,
                lines: [
                    { accountCode: cashAcc, debitAmount: cleanAmount, creditAmount: 0, description: `Thu tiền hoàn từ NCC ${supplier.name}` },
                    { accountCode: '331', debitAmount: 0, creditAmount: cleanAmount, description: `Giảm công nợ NCC nợ lại ${supplier.name}`, partnerType: 'SUPPLIER', partnerId: supplier.id }
                ]
            });
        } catch (jeErr) {
            console.error('Lỗi hạch toán Sổ cái khi thu hoàn tiền NCC:', jeErr);
        }

        return cashTx;
    });

    const { logUnifiedActivity } = await import('@/lib/audit-logger');
    await logUnifiedActivity({
        entityType: 'CASH_TRANSACTION',
        entityId: result.id,
        userId: uId,
        action: 'CREATE',
        details: `Thu hồi công nợ từ NCC (${result.code}): ${cleanAmount.toLocaleString('vi-VN')} đ`,
        newData: { supplierId: data.supplierId, amount: cleanAmount, code: result.code }
    });

    revalidatePath('/suppliers');
    revalidatePath(`/suppliers/${data.supplierId}`);
    revalidatePath('/accounting');
    revalidatePath('/accounting/cash-book');
    revalidatePath('/accounting/debts');
    revalidatePath('/accounting/accounts');
    return { success: true, data: result };
}
