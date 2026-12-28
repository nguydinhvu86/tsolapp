'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission, requireStaffSession } from '@/lib/permissions';
import { ensureUnitExists } from './units/actions';
import { parseProductAliases, serializeProductAliases } from '@/lib/product-matcher';
import { recordSecurityAuditLog } from '@/lib/audit-log';

// --- WAREHOUSE ACTIONS ---

export async function getWarehouses() {
    await requireStaffSession();
    return prisma.warehouse.findMany({
        orderBy: { name: 'asc' }
    });
}

export async function createWarehouse(data: { name: string, location?: string, isDefault?: boolean }) {
    await verifyActionPermission('WAREHOUSES_CREATE');
    if (data.isDefault) {
        // If this is set to default, unset others
        await prisma.warehouse.updateMany({
            where: { isDefault: true },
            data: { isDefault: false }
        });
    }

    const warehouse = await prisma.warehouse.create({ data });
    revalidatePath('/inventory/warehouses');
    return warehouse;
}

export async function updateWarehouse(id: string, data: { name?: string, location?: string, isDefault?: boolean }) {
    await verifyActionPermission('WAREHOUSES_EDIT');
    if (data.isDefault) {
        await prisma.warehouse.updateMany({
            where: { isDefault: true, id: { not: id } },
            data: { isDefault: false }
        });
    }

    const warehouse = await prisma.warehouse.update({
        where: { id },
        data
    });
    revalidatePath('/inventory/warehouses');
    return warehouse;
}

// --- PRODUCT GROUP ACTIONS ---

export async function getProductGroups() {
    await requireStaffSession();
    return prisma.productGroup.findMany({
        orderBy: { name: 'asc' }
    });
}

export async function createProductGroup(data: { name: string; description?: string }) {
    await verifyActionPermission('PRODUCTS_CREATE');
    const existing = await prisma.productGroup.findUnique({ where: { name: data.name } });
    if (existing) {
        throw new Error(`Nhóm sản phẩm "${data.name}" đã tồn tại!`);
    }

    const group = await prisma.productGroup.create({ data });
    revalidatePath('/inventory/products');
    revalidatePath('/inventory/reports');
    return group;
}

export async function updateProductGroup(id: string, data: { name?: string; description?: string }) {
    await verifyActionPermission('PRODUCTS_EDIT');
    if (data.name) {
        const existing = await prisma.productGroup.findUnique({ where: { name: data.name } });
        if (existing && existing.id !== id) {
            throw new Error(`Nhóm sản phẩm "${data.name}" đã tồn tại!`);
        }
    }

    const group = await prisma.productGroup.update({
        where: { id },
        data
    });
    revalidatePath('/inventory/products');
    revalidatePath('/inventory/reports');
    return group;
}

export async function deleteProductGroup(id: string) {
    await verifyActionPermission('PRODUCTS_DELETE');
    // Check if there are products in this group before deleting
    const productCount = await prisma.product.count({ where: { groupId: id } });
    if (productCount > 0) {
        throw new Error(`Không thể xóa! Có ${productCount} sản phẩm đang thuộc nhóm này.`);
    }

    await prisma.productGroup.delete({ where: { id } });
    revalidatePath('/inventory/products');
    revalidatePath('/inventory/reports');
}

// --- PRODUCT ACTIONS ---

export async function getProducts(type?: 'PRODUCT' | 'SERVICE') {
    await requireStaffSession();
    return prisma.product.findMany({
        where: type ? { type } : undefined,
        include: {
            inventories: {
                include: { warehouse: true }
            },
            group: true
        },
        orderBy: { name: 'asc' }
    });
}

export async function createProduct(data: {
    sku: string;
    name: string;
    type: string;
    unit?: string;
    taxRate?: number;
    importPrice?: number;
    salePrice?: number;
    description?: string;
    notes?: string;
    minStockLevel?: number;
    warrantyMonths?: number;
    isActive?: boolean;
    groupId?: string | null;
}) {
    await verifyActionPermission('PRODUCTS_CREATE');
    const existing = await prisma.product.findUnique({ where: { sku: data.sku } });
    if (existing) {
        throw new Error(`Mã sản phẩm (SKU) ${data.sku} đã tồn tại!`);
    }

    if (data.unit) {
        await ensureUnitExists(data.unit);
    }

    const product = await prisma.product.create({ data });
    revalidatePath('/inventory/products');
    revalidatePath('/inventory/units');
    return product;
}

export async function updateProduct(id: string, data: Partial<{
    sku: string;
    name: string;
    type: string;
    unit: string;
    taxRate: number;
    importPrice: number;
    salePrice: number;
    description: string;
    notes: string;
    minStockLevel: number;
    warrantyMonths?: number;
    isActive: boolean;
    groupId: string | null;
}>) {
    await verifyActionPermission('PRODUCTS_EDIT');
    if (data.sku) {
        const existing = await prisma.product.findUnique({ where: { sku: data.sku } });
        if (existing && existing.id !== id) {
            throw new Error(`Mã sản phẩm (SKU) ${data.sku} đã tồn tại!`);
        }
    }

    if (data.unit) {
        await ensureUnitExists(data.unit);
    }

    const product = await prisma.product.update({
        where: { id },
        data
    });
    revalidatePath('/inventory/products');
    revalidatePath('/inventory/units');
    return product;
}

export async function deleteProduct(id: string) {
    await verifyActionPermission('PRODUCTS_DELETE');
    await prisma.product.delete({ where: { id } });
    revalidatePath('/inventory/products');
}

export interface BulkImportProductItem {
    rowNumber: number;
    sku: string;
    name: string;
    type: 'PRODUCT' | 'SERVICE';
    groupName?: string;
    unit: string;
    importPrice?: number;
    salePrice: number;
    taxRate: number;
    warrantyMonths: number;
    minStockLevel: number;
    description?: string;
    notes?: string;
    action: 'CREATE' | 'UPDATE' | 'SKIP';
    existingProductId?: string;
}

export interface BulkImportProductsResult {
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    errors: { rowNumber: number; sku: string; message: string }[];
}

export async function bulkImportProducts(
    items: BulkImportProductItem[],
    options?: { allowUpdateImportPrice?: boolean }
): Promise<BulkImportProductsResult> {
    await verifyActionPermission('PRODUCTS_CREATE');

    const hasUpdates = items.some((it) => it.action === 'UPDATE');
    if (hasUpdates) {
        await verifyActionPermission('PRODUCTS_EDIT');
    }

    const allowUpdateImportPrice = options?.allowUpdateImportPrice ?? true;

    // Preload existing groups for fast case-insensitive matching
    const existingGroups = await prisma.productGroup.findMany();
    const groupByName = new Map<string, string>();
    existingGroups.forEach((g) => {
        groupByName.set(g.name.trim().toLowerCase(), g.id);
    });

    const resolveGroupId = async (groupName?: string): Promise<string | null> => {
        const clean = (groupName || '').trim();
        if (!clean) return null;
        const key = clean.toLowerCase();
        const found = groupByName.get(key);
        if (found) return found;
        try {
            const created = await prisma.productGroup.create({ data: { name: clean } });
            groupByName.set(key, created.id);
            return created.id;
        } catch {
            const retry = await prisma.productGroup.findUnique({ where: { name: clean } });
            if (retry) {
                groupByName.set(key, retry.id);
                return retry.id;
            }
            return null;
        }
    };

    // Ensure all unique units exist once
    const uniqueUnits = Array.from(
        new Set(items.filter((i) => i.action !== 'SKIP').map((i) => (i.unit || 'Cái').trim()).filter(Boolean))
    );
    for (const u of uniqueUnits) {
        await ensureUnitExists(u);
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: { rowNumber: number; sku: string; message: string }[] = [];

    for (const item of items) {
        if (item.action === 'SKIP') {
            skippedCount++;
            continue;
        }

        const cleanSku = (item.sku || '').trim().toUpperCase();
        const cleanName = (item.name || '').trim();
        if (!cleanSku || !cleanName) {
            errors.push({
                rowNumber: item.rowNumber,
                sku: cleanSku || '(trống)',
                message: 'Thiếu mã SKU hoặc tên sản phẩm',
            });
            continue;
        }

        try {
            const groupId = await resolveGroupId(item.groupName);
            const cleanUnit = (item.unit || 'Cái').trim() || 'Cái';
            const cleanType = item.type === 'SERVICE' ? 'SERVICE' : 'PRODUCT';

            if (item.action === 'UPDATE') {
                // Find target product by existingProductId or fallback by SKU
                let targetId = item.existingProductId;
                if (!targetId) {
                    const bySku = await prisma.product.findUnique({ where: { sku: cleanSku }, select: { id: true } });
                    targetId = bySku?.id;
                }

                if (!targetId) {
                    errors.push({
                        rowNumber: item.rowNumber,
                        sku: cleanSku,
                        message: 'Không tìm thấy sản phẩm cũ để cập nhật',
                    });
                    continue;
                }

                const updatePayload: Record<string, any> = {
                    name: cleanName,
                    type: cleanType,
                    unit: cleanUnit,
                    salePrice: Number(item.salePrice) || 0,
                    taxRate: Number(item.taxRate) ?? 0,
                    warrantyMonths: Math.max(0, Math.round(Number(item.warrantyMonths) || 0)),
                    minStockLevel: cleanType === 'SERVICE' ? 0 : Math.max(0, Math.round(Number(item.minStockLevel) || 0)),
                    description: item.description?.trim() || undefined,
                    notes: item.notes?.trim() || undefined,
                };
                if (groupId) updatePayload.groupId = groupId;
                if (allowUpdateImportPrice && item.importPrice !== undefined) {
                    updatePayload.importPrice = Number(item.importPrice) || 0;
                }

                await prisma.product.update({
                    where: { id: targetId },
                    data: updatePayload,
                });
                updatedCount++;
            } else {
                // CREATE
                const existingBySku = await prisma.product.findUnique({
                    where: { sku: cleanSku },
                    select: { id: true },
                });
                if (existingBySku) {
                    errors.push({
                        rowNumber: item.rowNumber,
                        sku: cleanSku,
                        message: `Mã SKU "${cleanSku}" đã tồn tại (hãy chọn Cập nhật hoặc Bỏ qua)`,
                    });
                    continue;
                }

                await prisma.product.create({
                    data: {
                        sku: cleanSku,
                        name: cleanName,
                        type: cleanType,
                        unit: cleanUnit,
                        importPrice: allowUpdateImportPrice ? Number(item.importPrice) || 0 : 0,
                        salePrice: Number(item.salePrice) || 0,
                        taxRate: Number(item.taxRate) ?? 0,
                        warrantyMonths: Math.max(0, Math.round(Number(item.warrantyMonths) || 0)),
                        minStockLevel: cleanType === 'SERVICE' ? 0 : Math.max(0, Math.round(Number(item.minStockLevel) || 0)),
                        description: item.description?.trim() || null,
                        notes: item.notes?.trim() || null,
                        groupId,
                        isActive: true,
                    },
                });
                createdCount++;
            }
        } catch (err: any) {
            errors.push({
                rowNumber: item.rowNumber,
                sku: cleanSku,
                message: err?.message || 'Lỗi không xác định khi lưu sản phẩm',
            });
        }
    }

    revalidatePath('/inventory/products');
    revalidatePath('/inventory/units');
    revalidatePath('/inventory/reports');

    return { createdCount, updatedCount, skippedCount, errors };
}

// --- INVENTORY QUERIES ---

export async function getInventories(warehouseId?: string) {
    await requireStaffSession();
    return prisma.inventory.findMany({
        where: warehouseId ? { warehouseId } : undefined,
        include: {
            product: true,
            warehouse: true
        }
    });
}

export async function getLowStockProducts() {
    await requireStaffSession();
    // Find products where total inventory quantity <= minStockLevel
    const products = await prisma.product.findMany({
        where: { type: 'PRODUCT', isActive: true },
        include: {
            inventories: true
        }
    });

    return products.filter(p => {
        const totalStock = p.inventories.reduce((acc, inv) => acc + inv.quantity, 0);
        return totalStock <= p.minStockLevel;
    }).map(p => ({
        ...p,
        totalStock: p.inventories.reduce((acc, inv) => acc + inv.quantity, 0)
    }));
}

// --- PRODUCT DEDUPLICATION & MERGE ACTIONS ---

export interface MergeWarehouseSummary {
    warehouseId: string;
    warehouseName: string;
    perProduct: { productId: string; sku: string; name: string; quantity: number }[];
    summedQuantity: number;
}

export async function getProductMergePreview(productIds: string[]) {
    await verifyActionPermission('PRODUCTS_EDIT');

    const uniqueIds = Array.from(new Set((productIds || []).filter(Boolean)));
    if (uniqueIds.length < 2) {
        throw new Error('Vui lòng chọn ít nhất 2 sản phẩm để gộp.');
    }

    const [products, warehouses] = await Promise.all([
        prisma.product.findMany({
            where: { id: { in: uniqueIds } },
            include: {
                group: { select: { id: true, name: true } },
                inventories: { include: { warehouse: { select: { id: true, name: true } } } },
                _count: {
                    select: {
                        salesEstimateItems: true,
                        salesOrderItems: true,
                        salesInvoiceItems: true,
                        purchaseRequisitionItems: true,
                        purchaseOrderItems: true,
                        purchaseBillItems: true,
                        transactionItems: true,
                        serials: true,
                        supplierProducts: true,
                        unitConversions: true,
                        ecatalogItems: true,
                    },
                },
            },
        }),
        prisma.warehouse.findMany({
            orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
            select: { id: true, name: true, isDefault: true },
        }),
    ]);

    if (products.length < 2) {
        throw new Error('Không tìm thấy đủ sản phẩm hợp lệ để gộp.');
    }

    // Build per-warehouse stock breakdown across all warehouses that have stock (or default warehouse if all 0)
    const warehouseIdsWithStock = new Set<string>();
    products.forEach((p) => {
        p.inventories.forEach((inv) => {
            if (inv.quantity !== 0) warehouseIdsWithStock.add(inv.warehouseId);
        });
    });

    if (warehouseIdsWithStock.size === 0 && warehouses.length > 0) {
        warehouseIdsWithStock.add(warehouses[0].id);
    }

    const warehouseSummaries: MergeWarehouseSummary[] = warehouses
        .filter((w) => warehouseIdsWithStock.has(w.id))
        .map((w) => {
            const perProduct = products.map((p) => {
                const inv = p.inventories.find((i) => i.warehouseId === w.id);
                return {
                    productId: p.id,
                    sku: p.sku,
                    name: p.name,
                    quantity: inv?.quantity || 0,
                };
            });
            const summedQuantity = perProduct.reduce((s, item) => s + item.quantity, 0);
            return {
                warehouseId: w.id,
                warehouseName: w.name,
                perProduct,
                summedQuantity,
            };
        });

    const formattedProducts = products.map((p) => {
        const totalStock = p.inventories.reduce((s, inv) => s + inv.quantity, 0);
        const totalLinkedDocs =
            p._count.salesEstimateItems +
            p._count.salesOrderItems +
            p._count.salesInvoiceItems +
            p._count.purchaseRequisitionItems +
            p._count.purchaseOrderItems +
            p._count.purchaseBillItems +
            p._count.transactionItems +
            p._count.serials +
            p._count.ecatalogItems;

        return {
            id: p.id,
            sku: p.sku,
            name: p.name,
            type: p.type,
            unit: p.unit,
            importPrice: p.importPrice,
            salePrice: p.salePrice,
            groupId: p.groupId,
            groupName: p.group?.name || null,
            aliases: parseProductAliases(p.aliases),
            totalStock,
            counts: p._count,
            totalLinkedDocs,
        };
    });

    return {
        products: formattedProducts,
        warehouseSummaries,
    };
}

export async function mergeProducts(params: {
    masterId: string;
    duplicateIds: string[];
    masterName?: string;
    masterSku?: string;
    unit?: string;
    importPrice?: number;
    salePrice?: number;
    groupId?: string | null;
    actualStockByWarehouse: { warehouseId: string; actualQuantity: number }[];
    stockAdjustmentNote?: string;
}) {
    const actor = await verifyActionPermission('PRODUCTS_EDIT');
    await verifyActionPermission('PRODUCTS_DELETE');

    const masterId = params.masterId?.trim();
    const duplicateIds = Array.from(new Set((params.duplicateIds || []).filter((id) => id && id !== masterId)));

    if (!masterId || duplicateIds.length === 0) {
        throw new Error('Cần chọn 1 sản phẩm chuẩn và ít nhất 1 sản phẩm trùng để gộp.');
    }

    const result = await prisma.$transaction(async (tx) => {
        const master = await tx.product.findUnique({
            where: { id: masterId },
            include: { inventories: true, supplierProducts: true, unitConversions: true },
        });
        if (!master) throw new Error('Không tìm thấy sản phẩm chuẩn.');

        const duplicates = await tx.product.findMany({
            where: { id: { in: duplicateIds } },
            include: { inventories: true, supplierProducts: true, unitConversions: true },
        });
        if (duplicates.length === 0) {
            throw new Error('Không tìm thấy sản phẩm trùng cần gộp.');
        }

        const newMasterSku = (params.masterSku || master.sku).trim();
        const newMasterName = (params.masterName || master.name).trim();
        if (!newMasterName || !newMasterSku) {
            throw new Error('Tên sản phẩm chuẩn và mã SKU không được để trống.');
        }

        // Check SKU uniqueness against products outside this merge batch
        const skuConflict = await tx.product.findFirst({
            where: {
                sku: newMasterSku,
                id: { notIn: [masterId, ...duplicateIds] },
            },
            select: { id: true, name: true },
        });
        if (skuConflict) {
            throw new Error(`Mã SKU "${newMasterSku}" đã thuộc về sản phẩm "${skuConflict.name}".`);
        }

        // 1. Collect all old names/SKUs/aliases into master.aliases (excluding master's new canonical name/SKU)
        const aliasSet = new Set<string>(parseProductAliases(master.aliases));
        if (master.name !== newMasterName) aliasSet.add(master.name);
        if (master.sku !== newMasterSku) aliasSet.add(master.sku);

        for (const dup of duplicates) {
            if (dup.name && dup.name !== newMasterName) aliasSet.add(dup.name);
            if (dup.sku && dup.sku !== newMasterSku) aliasSet.add(dup.sku);
            parseProductAliases(dup.aliases).forEach((al) => {
                if (al !== newMasterName && al !== newMasterSku) aliasSet.add(al);
            });
        }
        const mergedAliasesJson = serializeProductAliases(Array.from(aliasSet));

        // 1b. Snapshot original product names into customName on historical Sales documents
        // so merging NEVER alters how past Estimates, Orders, or Invoices display!
        const itemsToSnapshot: { id: string; name: string }[] = duplicates.map((d) => ({ id: d.id, name: d.name }));
        if (master.name !== newMasterName) {
            itemsToSnapshot.push({ id: masterId, name: master.name });
        }
        for (const snap of itemsToSnapshot) {
            if (!snap.name) continue;
            const emptyCustomWhere = {
                productId: snap.id,
                OR: [{ customName: null }, { customName: '' }],
            };
            await Promise.all([
                tx.salesEstimateItem.updateMany({ where: emptyCustomWhere, data: { customName: snap.name } }),
                tx.salesOrderItem.updateMany({ where: emptyCustomWhere, data: { customName: snap.name } }),
                tx.salesInvoiceItem.updateMany({ where: emptyCustomWhere, data: { customName: snap.name } }),
            ]);
        }

        // 2. Re-point all non-unique dependent document & serial tables to masterId
        const [
            estCount,
            ordCount,
            invCount,
            prCount,
            poCount,
            pbCount,
            txItemCount,
            serialCount,
            ecatCount,
        ] = await Promise.all([
            tx.salesEstimateItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.salesOrderItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.salesInvoiceItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.purchaseRequisitionItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.purchaseOrderItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.purchaseBillItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.inventoryTransactionItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.productSerial.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
            tx.ecatalogItem.updateMany({ where: { productId: { in: duplicateIds } }, data: { productId: masterId } }),
        ]);

        // 3. Merge SupplierProduct safely (@@unique([supplierId, productId]))
        const existingSupplierIds = new Set(master.supplierProducts.map((sp) => sp.supplierId));
        for (const dup of duplicates) {
            for (const sp of dup.supplierProducts) {
                if (!existingSupplierIds.has(sp.supplierId)) {
                    await tx.supplierProduct.update({
                        where: { id: sp.id },
                        data: { productId: masterId },
                    });
                    existingSupplierIds.add(sp.supplierId);
                } else {
                    await tx.supplierProduct.delete({ where: { id: sp.id } });
                }
            }
        }

        // 4. Merge ProductUnitConversion safely (@@unique([productId, unitName]))
        const existingUnits = new Set(master.unitConversions.map((u) => u.unitName.toLowerCase()));
        for (const dup of duplicates) {
            for (const uc of dup.unitConversions) {
                const key = uc.unitName.toLowerCase();
                if (!existingUnits.has(key)) {
                    await tx.productUnitConversion.update({
                        where: { id: uc.id },
                        data: { productId: masterId },
                    });
                    existingUnits.add(key);
                } else {
                    await tx.productUnitConversion.delete({ where: { id: uc.id } });
                }
            }
        }

        // 5. Reconcile Inventory per warehouse using the user's confirmed actualQuantity!
        const allWarehouseIds = new Set<string>();
        master.inventories.forEach((inv) => allWarehouseIds.add(inv.warehouseId));
        duplicates.forEach((dup) => dup.inventories.forEach((inv) => allWarehouseIds.add(inv.warehouseId)));
        (params.actualStockByWarehouse || []).forEach((item) => {
            if (item.warehouseId) allWarehouseIds.add(item.warehouseId);
        });

        const confirmedByWh = new Map<string, number>();
        (params.actualStockByWarehouse || []).forEach((item) => {
            if (item.warehouseId) {
                const qty = Math.max(0, Math.round(Number(item.actualQuantity) || 0));
                confirmedByWh.set(item.warehouseId, qty);
            }
        });

        const stockAuditDetails: { warehouseId: string; summedBefore: number; actualConfirmed: number; delta: number }[] = [];

        for (const whId of Array.from(allWarehouseIds)) {
            const masterInv = master.inventories.find((i) => i.warehouseId === whId);
            const dupSum = duplicates.reduce((sum, dup) => {
                const dInv = dup.inventories.find((i) => i.warehouseId === whId);
                return sum + (dInv?.quantity || 0);
            }, 0);
            const summedBefore = (masterInv?.quantity || 0) + dupSum;
            const actualConfirmed = confirmedByWh.has(whId) ? confirmedByWh.get(whId)! : summedBefore;
            const delta = actualConfirmed - summedBefore;

            // Delete duplicate inventory rows in this warehouse first
            await tx.inventory.deleteMany({
                where: { productId: { in: duplicateIds }, warehouseId: whId },
            });

            // Upsert master inventory with the confirmed actual quantity
            if (masterInv) {
                await tx.inventory.update({
                    where: { id: masterInv.id },
                    data: { quantity: actualConfirmed },
                });
            } else if (actualConfirmed > 0 || summedBefore > 0) {
                await tx.inventory.create({
                    data: { productId: masterId, warehouseId: whId, quantity: actualConfirmed },
                });
            }

            stockAuditDetails.push({ warehouseId: whId, summedBefore, actualConfirmed, delta });

            // Record an official ADJUSTMENT InventoryTransaction whenever confirmed actual stock != naive sum
            if (delta !== 0) {
                let txCount = await tx.inventoryTransaction.count();
                let adjCode = `ADJ-MERGE-${(txCount + 1).toString().padStart(5, '0')}`;
                let step = 1;
                while (await tx.inventoryTransaction.findUnique({ where: { code: adjCode }, select: { id: true } })) {
                    adjCode = `ADJ-MERGE-${(txCount + 1 + step).toString().padStart(5, '0')}`;
                    step++;
                }

                await tx.inventoryTransaction.create({
                    data: {
                        code: adjCode,
                        type: 'ADJUSTMENT',
                        status: 'COMPLETED',
                        date: new Date(),
                        toWarehouseId: delta > 0 ? whId : null,
                        fromWarehouseId: delta < 0 ? whId : null,
                        creatorId: (actor as any).id,
                        notes:
                            `Điều chỉnh tồn kho thực tế khi gộp sản phẩm (${duplicates.map((d) => d.sku).join(', ')} -> ${newMasterSku}): ` +
                            `Tổng sổ sách ${summedBefore} -> Thực tế xác nhận ${actualConfirmed} (Chênh lệch ${delta > 0 ? '+' : ''}${delta})` +
                            (params.stockAdjustmentNote ? `. Ghi chú: ${params.stockAdjustmentNote}` : ''),
                        items: {
                            create: [
                                {
                                    productId: masterId,
                                    quantity: delta,
                                    price: params.importPrice ?? master.importPrice ?? 0,
                                },
                            ],
                        },
                    },
                });
            }
        }

        // 6. Delete duplicate products FIRST so if masterSku was one of the duplicate SKUs it's freed cleanly
        await tx.product.deleteMany({
            where: { id: { in: duplicateIds } },
        });

        // 7. Update Master Product with canonical fields + merged aliases
        if (params.unit) {
            await ensureUnitExists(params.unit);
        }

        const updatedMaster = await tx.product.update({
            where: { id: masterId },
            data: {
                name: newMasterName,
                sku: newMasterSku,
                unit: params.unit || master.unit,
                importPrice: params.importPrice !== undefined ? params.importPrice : master.importPrice,
                salePrice: params.salePrice !== undefined ? params.salePrice : master.salePrice,
                groupId: params.groupId !== undefined ? params.groupId : master.groupId,
                aliases: mergedAliasesJson,
            },
        });

        return {
            updatedMaster,
            mergedCount: duplicates.length,
            deletedDuplicates: duplicates.map((d) => ({ id: d.id, sku: d.sku, name: d.name })),
            transferred: {
                estimates: estCount.count,
                orders: ordCount.count,
                invoices: invCount.count,
                purchaseRequisitions: prCount.count,
                purchaseOrders: poCount.count,
                purchaseBills: pbCount.count,
                inventoryTransactions: txItemCount.count,
                serials: serialCount.count,
                ecatalogs: ecatCount.count,
            },
            stockAuditDetails,
            aliasesCount: aliasSet.size,
        };
    });

    await recordSecurityAuditLog({
        userId: (actor as any).id,
        entityType: 'PRODUCT',
        entityId: masterId,
        action: 'MERGE',
        details: `Gộp ${result.mergedCount} sản phẩm trùng (${result.deletedDuplicates.map((d) => `${d.sku}: ${d.name}`).join('; ')}) vào [${result.updatedMaster.sku}] ${result.updatedMaster.name}`,
        oldData: result.deletedDuplicates,
        newData: {
            master: { id: result.updatedMaster.id, sku: result.updatedMaster.sku, name: result.updatedMaster.name },
            stockAuditDetails: result.stockAuditDetails,
            transferred: result.transferred,
        },
    });

    revalidatePath('/inventory/products');
    revalidatePath('/inventory/reports');
    revalidatePath('/inventory/transactions');
    revalidatePath('/sales/estimates');
    revalidatePath('/sales/orders');
    revalidatePath('/sales/invoices');
    revalidatePath('/purchasing/bills');
    revalidatePath('/accounting/invoices');

    return { success: true, ...result };
}
