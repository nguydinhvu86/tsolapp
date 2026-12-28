'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { verifyActionPermission } from "@/lib/permissions";

async function requireInventoryReportAccess() {
    await verifyActionPermission(['INVENTORY_TX_VIEW', 'WAREHOUSES_VIEW', 'PRODUCTS_VIEW']);
}

function parseLocalDateStart(dateStr?: string): Date | undefined {
    if (!dateStr) return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return undefined;
    d.setHours(0, 0, 0, 0);
    return d;
}

function parseLocalDateEnd(dateStr?: string): Date | undefined {
    if (!dateStr) return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return undefined;
    d.setHours(23, 59, 59, 999);
    return d;
}

// --- REPORTS ---

export async function getStockValuation(warehouseId?: string, productId?: string, groupId?: string) {
    await requireInventoryReportAccess();
    const products = await (prisma as any).product.findMany({
        where: {
            type: 'PRODUCT',
            isActive: true,
            ...(productId ? { id: productId } : {}),
            ...(groupId ? { groupId } : {})
        },
        include: {
            inventories: warehouseId
                ? { where: { warehouseId }, include: { warehouse: true } }
                : { include: { warehouse: true } },
            group: true
        },
        orderBy: { name: 'asc' }
    });

    return products.map((p: any) => {
        const totalQty = p.inventories.reduce((acc: number, inv: any) => acc + (Number(inv.quantity) || 0), 0);
        const unitCost = Number(p.importPrice) || 0;
        const salePrice = Number(p.salePrice) || 0;
        const warehouseDetails = (p.inventories || [])
            .filter((inv: any) => (Number(inv.quantity) || 0) !== 0)
            .map((inv: any) => ({
                warehouseId: inv.warehouseId,
                warehouseName: inv.warehouse?.name || 'Kho',
                quantity: Number(inv.quantity) || 0,
            }));

        return {
            id: p.id,
            sku: p.sku,
            name: p.name,
            unit: p.unit || 'Cái',
            price: unitCost,
            salePrice,
            qty: totalQty,
            totalValue: totalQty * unitCost,
            minStockLevel: Number(p.minStockLevel) || 0,
            groupId: p.groupId || null,
            groupName: p.group?.name || undefined,
            warehouseDetails,
        };
    });
}

export async function getStockLedger(productId: string, warehouseId?: string) {
    await requireInventoryReportAccess();

    const transactions = await prisma.inventoryTransactionItem.findMany({
        where: {
            productId,
            transaction: {
                status: 'COMPLETED',
                ...(warehouseId ? {
                    OR: [
                        { fromWarehouseId: warehouseId },
                        { toWarehouseId: warehouseId }
                    ]
                } : {})
            }
        },
        include: {
            transaction: {
                include: {
                    fromWarehouse: true,
                    toWarehouse: true,
                }
            }
        },
        orderBy: [
            { transaction: { date: 'asc' } },
            { id: 'asc' }
        ]
    });

    let runningBalance = 0;

    return transactions.map(item => {
        const t = item.transaction;
        let change = 0;
        let typeLabel = 'KHÔNG XÁC ĐỊNH';

        if (t.type === 'IN') {
            if (!warehouseId || t.toWarehouseId === warehouseId) {
                change = item.quantity;
                typeLabel = `NHẬP KHO${t.toWarehouse?.name ? ` (${t.toWarehouse.name})` : ''}`;
            }
        } else if (t.type === 'OUT') {
            if (!warehouseId || t.fromWarehouseId === warehouseId) {
                change = -item.quantity;
                typeLabel = `XUẤT KHO${t.fromWarehouse?.name ? ` (${t.fromWarehouse.name})` : ''}`;
            }
        } else if (t.type === 'TRANSFER') {
            if (warehouseId) {
                if (t.toWarehouseId === warehouseId) {
                    change = item.quantity;
                    typeLabel = `NHẬN CHUYỂN TỪ: ${t.fromWarehouse?.name || ''}`;
                } else if (t.fromWarehouseId === warehouseId) {
                    change = -item.quantity;
                    typeLabel = `CHUYỂN ĐẾN: ${t.toWarehouse?.name || ''}`;
                }
            } else {
                typeLabel = `CHUYỂN KHO: ${t.fromWarehouse?.name || ''} → ${t.toWarehouse?.name || ''}`;
            }
        } else if (t.type === 'ADJUSTMENT') {
            if (!warehouseId || t.fromWarehouseId === warehouseId || t.toWarehouseId === warehouseId) {
                // Support both signed quantity (+/-) and legacy positive quantity with fromWarehouseId only
                change = item.quantity > 0 && t.fromWarehouseId && !t.toWarehouseId
                    ? -item.quantity
                    : item.quantity;
                typeLabel = 'KIỂM KÊ / ĐIỀU CHỈNH';
            }
        }

        runningBalance += change;

        return {
            date: t.date,
            code: t.code,
            type: typeLabel,
            notes: t.notes,
            change,
            runningBalance,
            documentId: t.id
        };
    });
}

export async function getTransactionReport(
    type?: string,
    startDate?: string,
    endDate?: string,
    warehouseId?: string,
    productId?: string,
    groupId?: string
) {
    await requireInventoryReportAccess();

    const whereClause: any = {
        status: 'COMPLETED'
    };

    if (type && type !== 'ALL') {
        whereClause.type = type;
    }

    const start = parseLocalDateStart(startDate);
    const end = parseLocalDateEnd(endDate);
    if (start || end) {
        whereClause.date = {};
        if (start) whereClause.date.gte = start;
        if (end) whereClause.date.lte = end;
    }

    if (warehouseId) {
        whereClause.OR = [
            { fromWarehouseId: warehouseId },
            { toWarehouseId: warehouseId }
        ];
    }

    const transactions = await (prisma as any).inventoryTransaction.findMany({
        where: {
            ...whereClause,
            ...(productId || groupId ? {
                items: {
                    some: {
                        ...(productId ? { productId } : {}),
                        ...(groupId ? { product: { groupId } } : {})
                    }
                }
            } : {})
        },
        include: {
            fromWarehouse: true,
            toWarehouse: true,
            creator: { select: { name: true } },
            items: {
                include: { product: { include: { group: true } } }
            }
        },
        orderBy: { date: 'desc' }
    });

    return transactions;
}

export async function getInOutBalanceReport(
    startDate?: string,
    endDate?: string,
    warehouseId?: string,
    productId?: string,
    groupId?: string
) {
    await requireInventoryReportAccess();

    const products = await (prisma as any).product.findMany({
        where: {
            type: 'PRODUCT',
            isActive: true,
            ...(productId ? { id: productId } : {}),
            ...(groupId ? { groupId } : {})
        },
        include: {
            group: true,
            inventories: warehouseId ? { where: { warehouseId } } : true,
        },
        orderBy: { name: 'asc' }
    });

    const start = parseLocalDateStart(startDate) || new Date(0);
    const end = parseLocalDateEnd(endDate) || new Date();

    const allItems = await prisma.inventoryTransactionItem.findMany({
        where: {
            ...(productId ? { productId } : {}),
            transaction: {
                status: 'COMPLETED',
                date: { lte: end },
                ...(warehouseId ? {
                    OR: [
                        { fromWarehouseId: warehouseId },
                        { toWarehouseId: warehouseId }
                    ]
                } : {})
            }
        },
        include: {
            transaction: { select: { type: true, date: true, fromWarehouseId: true, toWarehouseId: true } }
        }
    });

    // Group items by productId for O(N) performance
    const itemsByProduct = new Map<string, typeof allItems>();
    for (const item of allItems) {
        const list = itemsByProduct.get(item.productId);
        if (list) list.push(item);
        else itemsByProduct.set(item.productId, [item]);
    }

    const report = products.map((p: any) => {
        let openingBalance = 0;
        let totalIn = 0;
        let totalOut = 0;

        const productItems = itemsByProduct.get(p.id) || [];

        for (const item of productItems) {
            const t = item.transaction;
            let change = 0;

            if (t.type === 'IN') {
                if (!warehouseId || t.toWarehouseId === warehouseId) change = item.quantity;
            } else if (t.type === 'OUT') {
                if (!warehouseId || t.fromWarehouseId === warehouseId) change = -item.quantity;
            } else if (t.type === 'TRANSFER') {
                if (warehouseId) {
                    if (t.toWarehouseId === warehouseId) change = item.quantity;
                    else if (t.fromWarehouseId === warehouseId) change = -item.quantity;
                }
            } else if (t.type === 'ADJUSTMENT') {
                if (!warehouseId || t.fromWarehouseId === warehouseId || t.toWarehouseId === warehouseId) {
                    // Support both signed quantity (+/-) and legacy positive quantity with fromWarehouseId only
                    change = item.quantity > 0 && t.fromWarehouseId && !t.toWarehouseId
                        ? -item.quantity
                        : item.quantity;
                }
            }

            if (t.date < start) {
                openingBalance += change;
            } else if (t.date >= start && t.date <= end) {
                if (change > 0) totalIn += change;
                else if (change < 0) totalOut += Math.abs(change);
            }
        }

        const closingBalance = openingBalance + totalIn - totalOut;
        const unitCost = Number(p.importPrice) || 0;
        const currentStock = (p.inventories || []).reduce((acc: number, inv: any) => acc + (Number(inv.quantity) || 0), 0);

        return {
            productId: p.id,
            sku: p.sku,
            name: p.name,
            groupName: p.group?.name || undefined,
            unit: p.unit || 'Cái',
            unitCost,
            openingBalance,
            openingValue: openingBalance * unitCost,
            totalIn,
            inValue: totalIn * unitCost,
            totalOut,
            outValue: totalOut * unitCost,
            closingBalance,
            closingValue: closingBalance * unitCost,
            currentStock,
            minStockLevel: Number(p.minStockLevel) || 0,
        };
    });

    return report;
}


// --- ADJUSTMENTS ---

// Fetches current state of warehouse to help user enter actuals
export async function getWarehouseStockForAdjustment(warehouseId: string) {
    await requireInventoryReportAccess();

    return prisma.inventory.findMany({
        where: {
            warehouseId,
            product: { type: 'PRODUCT', isActive: true }
        },
        include: {
            product: {
                select: { id: true, sku: true, name: true, unit: true, isActive: true, type: true }
            }
        },
        orderBy: { product: { name: 'asc' } }
    });
}
