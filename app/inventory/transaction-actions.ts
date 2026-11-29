'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { buildViewFilter, verifyActionPermission, verifyActionOwnership, requireStaffSession } from '@/lib/permissions';
import { isValidPositiveAmount, isValidNonNegativeAmount } from '@/lib/prisma-safe';

export async function getTransactions(filters?: { type?: string; status?: string; warehouseId?: string }) {
    const staffUser = await requireStaffSession();
    await verifyActionPermission('INVENTORY_TX_VIEW');

    const perms = ((staffUser as any).permissions as string[]) || [];
    const viewFilter = buildViewFilter(staffUser.id, perms, 'INVENTORY_TX', 'creatorId', false, staffUser.role);
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return [];

    const andConditions: any[] = [];
    if (Object.keys(viewFilter).length > 0) andConditions.push(viewFilter);
    if (filters?.type) andConditions.push({ type: filters.type });
    if (filters?.status) andConditions.push({ status: filters.status });
    if (filters?.warehouseId) {
        andConditions.push({
            OR: [
                { fromWarehouseId: filters.warehouseId },
                { toWarehouseId: filters.warehouseId }
            ]
        });
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {};

    return prisma.inventoryTransaction.findMany({
        where,
        include: {
            fromWarehouse: true,
            toWarehouse: true,
            creator: { select: { name: true, email: true } },
            items: {
                include: { product: true }
            }
        },
        orderBy: { date: 'desc' }
    });
}

export async function getTransactionById(id: string) {
    const staffUser = await requireStaffSession();
    await verifyActionPermission('INVENTORY_TX_VIEW');

    const perms = ((staffUser as any).permissions as string[]) || [];
    const viewFilter = buildViewFilter(staffUser.id, perms, 'INVENTORY_TX', 'creatorId', false, staffUser.role);
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return null;

    return prisma.inventoryTransaction.findFirst({
        where: { id, ...viewFilter },
        include: {
            fromWarehouse: true,
            toWarehouse: true,
            creator: { select: { name: true, email: true } },
            items: {
                include: { product: true }
            }
        }
    });
}

export async function createTransaction(data: {
    code: string;
    type: string;
    notes?: string;
    date?: Date;
    fromWarehouseId?: string;
    toWarehouseId?: string;
    creatorId: string;
    items: { productId: string; quantity: number; price?: number }[];
}) {
    const user = await verifyActionPermission('INVENTORY_TX_CREATE');
    const uId = user ? (user as any).id : data.creatorId;

    const existing = await prisma.inventoryTransaction.findUnique({ where: { code: data.code } });
    if (existing) {
        throw new Error(`Mã giao dịch (Phiếu) ${data.code} đã tồn tại!`);
    }

    // Validation based on type
    if (data.type === 'OUT' && !data.fromWarehouseId) throw new Error("Xuất kho cần chọn Kho xuất.");
    if (data.type === 'IN' && !data.toWarehouseId) throw new Error("Nhập kho cần chọn Kho nhập.");
    if (data.type === 'TRANSFER' && (!data.fromWarehouseId || !data.toWarehouseId)) throw new Error("Chuyển kho cần chọn Kho xuất và Kho nhập.");
    if (!Array.isArray(data.items) || data.items.length === 0) throw new Error("Phải có ít nhất 1 sản phẩm.");

    for (const item of data.items) {
        const qty = Number(item.quantity);
        if (data.type === 'ADJUSTMENT') {
            if (!Number.isFinite(qty) || qty === 0) {
                throw new Error("Số lượng điều chỉnh kho phải là số hợp lệ khác 0.");
            }
        } else if (!isValidPositiveAmount(qty)) {
            throw new Error("Số lượng sản phẩm trong phiếu kho phải là số dương lớn hơn 0.");
        }
        const price = Number(item.price ?? 0);
        if (!isValidNonNegativeAmount(price)) {
            throw new Error("Đơn giá sản phẩm trong phiếu kho không hợp lệ.");
        }
    }

    const transaction = await prisma.inventoryTransaction.create({
        data: {
            code: data.code,
            type: data.type,
            notes: data.notes,
            date: data.date || new Date(),
            fromWarehouseId: data.fromWarehouseId,
            toWarehouseId: data.toWarehouseId,
            creatorId: uId,
            status: 'DRAFT',
            items: {
                create: data.items.map(item => ({
                    productId: item.productId,
                    quantity: Number(item.quantity),
                    price: Number(item.price || 0)
                }))
            }
        }
    });

    revalidatePath('/inventory/transactions');
    return transaction;
}

export async function updateTransactionStatus(id: string, status: string, _userId?: string) {
    const transaction = await prisma.inventoryTransaction.findUnique({
        where: { id },
        include: { items: true }
    });

    if (!transaction) throw new Error("Không tìm thấy giao dịch.");
    await verifyActionOwnership('INVENTORY_TX', 'EDIT', transaction.creatorId);

    if (transaction.status === 'COMPLETED') throw new Error("Giao dịch đã hoàn tất, không thể thay đổi trạng thái.");

    if (status === 'COMPLETED') {
        // Execute status transition + inventory updates atomically inside transaction (prevents TOCTOU double-deduction)
        await prisma.$transaction(async (tx) => {
            const claimed = await tx.inventoryTransaction.updateMany({
                where: { id, status: { not: 'COMPLETED' } },
                data: { status: 'COMPLETED' }
            });
            if (claimed.count === 0) {
                throw new Error("Giao dịch đã hoàn tất trước đó, không thể xử lý trùng lặp.");
            }

            const txItems = await tx.inventoryTransactionItem.findMany({ where: { transactionId: id } });

            for (const item of txItems) {
                // OUT / TRANSFER: Decrease fromWarehouseId
                if ((transaction.type === 'OUT' || transaction.type === 'TRANSFER') && transaction.fromWarehouseId) {
                    const invOut = await tx.inventory.findUnique({
                        where: { productId_warehouseId: { productId: item.productId, warehouseId: transaction.fromWarehouseId } }
                    });

                    if (!invOut || invOut.quantity < item.quantity) {
                        throw new Error(`Không đủ hàng trong kho xuất cho sản phẩm ID: ${item.productId}`);
                    }

                    await tx.inventory.update({
                        where: { id: invOut.id },
                        data: { quantity: { decrement: item.quantity } }
                    });
                }

                // IN / TRANSFER: Increase toWarehouseId
                if ((transaction.type === 'IN' || transaction.type === 'TRANSFER') && transaction.toWarehouseId) {
                    const invIn = await tx.inventory.findUnique({
                        where: { productId_warehouseId: { productId: item.productId, warehouseId: transaction.toWarehouseId } }
                    });

                    if (invIn) {
                        await tx.inventory.update({
                            where: { id: invIn.id },
                            data: { quantity: { increment: item.quantity } }
                        });
                    } else {
                        await tx.inventory.create({
                            data: {
                                productId: item.productId,
                                warehouseId: transaction.toWarehouseId,
                                quantity: item.quantity
                            }
                        });
                    }
                }

                // ADJUSTMENT
                if (transaction.type === 'ADJUSTMENT' && transaction.fromWarehouseId) {
                    const invOut = await tx.inventory.findUnique({
                        where: { productId_warehouseId: { productId: item.productId, warehouseId: transaction.fromWarehouseId } }
                    });

                    if (invOut) {
                        const newQty = invOut.quantity + item.quantity;
                        if (newQty < 0) {
                            throw new Error(`Số lượng điều chỉnh làm tồn kho bị âm (${newQty}) cho sản phẩm ID: ${item.productId}`);
                        }
                        await tx.inventory.update({
                            where: { id: invOut.id },
                            data: { quantity: newQty } // quantity có thể âm hoặc dương nhưng không âm tồn
                        });
                    } else {
                        if (item.quantity < 0) {
                            throw new Error(`Không thể điều chỉnh giảm tồn kho khi sản phẩm ID ${item.productId} chưa có tồn tại kho.`);
                        }
                        await tx.inventory.create({
                            data: {
                                productId: item.productId,
                                warehouseId: transaction.fromWarehouseId,
                                quantity: item.quantity
                            }
                        });
                    }
                }
            }
        });
    } else {
        // Just update status if not completed
        await prisma.inventoryTransaction.updateMany({
            where: { id, status: { not: 'COMPLETED' } },
            data: { status }
        });
    }

    revalidatePath('/inventory/transactions');
    revalidatePath(`/inventory/transactions/${id}`);
    revalidatePath('/inventory/products');
}

export async function deleteTransaction(id: string) {
    const transaction = await prisma.inventoryTransaction.findUnique({ where: { id } });
    if (transaction?.status === 'COMPLETED') {
        throw new Error("Không thể xóa giao dịch đã hoàn tất.");
    }
    await verifyActionOwnership('INVENTORY_TX', 'DELETE', transaction?.creatorId || '');
    
    await prisma.inventoryTransaction.delete({ where: { id } });
    revalidatePath('/inventory/transactions');
}

export async function processTransaction(id: string, userId: string) {
    return updateTransactionStatus(id, 'COMPLETED', userId);
}
