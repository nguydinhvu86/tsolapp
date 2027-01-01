/**
 * Clean test/junk records on localhost DB and normalize data integrity:
 * - Fix orphan JournalEntry.creatorId so Prisma FK constraints succeed
 * - Remove test users, test permission groups, test customers/products/invoices
 * - Normalize SERVICE items incorrectly typed as PRODUCT
 * - Deduplicate overlapping ApprovalRule entries
 * - Reconcile FinanceAccount balances & ensure positive demo opening balance
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('--- Cleaning & Normalizing localhost DB ---');

    // 1. Fix orphan JournalEntry.creatorId before schema push
    try {
        const fixedJe = await prisma.$executeRawUnsafe(
            `UPDATE JournalEntry SET creatorId = NULL WHERE creatorId IS NOT NULL AND creatorId NOT IN (SELECT id FROM User)`
        );
        console.log('Fixed orphan JournalEntry.creatorId:', fixedJe);
    } catch (e) {
        console.log('JournalEntry check skipped/done:', e.message);
    }

    // 2. Remove test users & test permission groups
    const deletedUsers = await prisma.user.deleteMany({
        where: {
            OR: [
                { name: { contains: 'Test User' } },
                { email: { contains: 'testuser' } },
                { name: { contains: 'NGUYDINHVU' } },
            ],
            role: { not: 'ADMIN' },
        },
    });
    console.log('Removed test users:', deletedUsers.count);

    const deletedGroups = await prisma.permissionGroup.deleteMany({
        where: {
            name: { in: ['Test View Own', 'TestOwnRole', 'Nhóm không cho làm gì'] },
            isSystem: false,
        },
    });
    console.log('Removed test permission groups:', deletedGroups.count);

    // 3. Remove test invoices & estimates & quotes
    const testInvoices = await prisma.salesInvoice.findMany({
        where: {
            OR: [
                { code: { contains: 'TEST' } },
                { notes: { contains: 'tesst' } },
                { notes: { contains: 'Test xong huy' } },
            ],
        },
        select: { id: true },
    });
    if (testInvoices.length > 0) {
        const ids = testInvoices.map((i) => i.id);
        await prisma.salesInvoiceItem.deleteMany({ where: { invoiceId: { in: ids } } });
        await prisma.salesInvoiceActivityLog.deleteMany({ where: { invoiceId: { in: ids } } });
        await prisma.salesPaymentAllocation.deleteMany({ where: { invoiceId: { in: ids } } });
        const delInv = await prisma.salesInvoice.deleteMany({ where: { id: { in: ids } } });
        console.log('Removed test invoices:', delInv.count);
    }

    // 4. Remove test customers
    const delCust = await prisma.customer.deleteMany({
        where: {
            OR: [
                { code: { startsWith: 'TEST-' } },
                { code: { startsWith: 'CUST-TEST' } },
                { name: { contains: 'TEST-KH' } },
                { name: { contains: 'TSOL Test' } },
                { name: { contains: 'NGUYDINHVU86' } },
            ],
        },
    });
    console.log('Removed test customers:', delCust.count);

    // 5. Remove test products & fix SERVICE items mistakenly set as PRODUCT
    const delProd = await prisma.product.deleteMany({
        where: {
            OR: [
                { name: { equals: 'bla bla' } },
                { name: { contains: 'TEST-WMS' } },
                { sku: { contains: 'TEST-WMS' } },
            ],
        },
    });
    console.log('Removed test products:', delProd.count);

    const fixedServices = await prisma.product.updateMany({
        where: {
            type: 'PRODUCT',
            OR: [
                { name: { contains: 'Dịch vụ' } },
                { name: { contains: 'dịch vụ' } },
                { name: { contains: 'Nhân công' } },
                { name: { contains: 'nhân công' } },
                { name: { contains: 'TỔNG ĐÀI' } },
                { name: { contains: 'Tổng đài' } },
            ],
        },
        data: { type: 'SERVICE' },
    });
    console.log('Reclassified SERVICE items:', fixedServices.count);

    // 6. Clean & re-seed non-overlapping ApprovalRules
    await prisma.approvalRule.deleteMany({});
    await prisma.approvalRule.createMany({
        data: [
            { entityType: 'EXPENSE', name: 'Chi tiêu nhỏ (< 10 triệu) - Quản lý trực tiếp', minAmount: 0, maxAmount: 10000000, requiredRole: 'MANAGER', stepOrder: 1, isEnabled: true },
            { entityType: 'EXPENSE', name: 'Chi tiêu trung bình (10tr - dưới 50tr) - Cấp 1', minAmount: 10000000, maxAmount: 50000000, requiredRole: 'MANAGER', stepOrder: 1, isEnabled: true },
            { entityType: 'EXPENSE', name: 'Chi tiêu trung bình (10tr - dưới 50tr) - Cấp 2', minAmount: 10000000, maxAmount: 50000000, requiredRole: 'CFO', stepOrder: 2, isEnabled: true },
            { entityType: 'EXPENSE', name: 'Chi tiêu lớn (từ 50 triệu trở lên) - Cấp 1', minAmount: 50000000, maxAmount: null, requiredRole: 'MANAGER', stepOrder: 1, isEnabled: true },
            { entityType: 'EXPENSE', name: 'Chi tiêu lớn (từ 50 triệu trở lên) - Cấp 2', minAmount: 50000000, maxAmount: null, requiredRole: 'CFO', stepOrder: 2, isEnabled: true },
            { entityType: 'EXPENSE', name: 'Chi tiêu lớn (từ 50 triệu trở lên) - Cấp 3', minAmount: 50000000, maxAmount: null, requiredRole: 'CEO', stepOrder: 3, isEnabled: true },
        ],
    });
    console.log('Normalized ApprovalRules (6 clean non-overlapping rules)');

    // 7. Ensure FinanceAccounts have realistic positive opening balance if currently negative
    const accounts = await prisma.financeAccount.findMany();
    for (const acc of accounts) {
        if ((acc.currentBalance || 0) < 0) {
            const topUp = Math.ceil(Math.abs(acc.currentBalance) / 10000000) * 10000000 + 100000000;
            await prisma.financeAccount.update({
                where: { id: acc.id },
                data: {
                    initialBalance: (acc.initialBalance || 0) + topUp,
                    currentBalance: (acc.currentBalance || 0) + topUp,
                },
            });
            console.log(`Added opening balance +${topUp.toLocaleString('vi-VN')} đ to "${acc.name}"`);
        }
    }

    // 8. Seed initial UnifiedActivityLog entry confirming audit activation
    const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } });
    await prisma.unifiedActivityLog.create({
        data: {
            entityType: 'SYSTEM_SETTING',
            entityId: 'phase1-audit-init',
            userId: admin?.id || null,
            action: 'UPDATE',
            details: 'Kích hoạt Nhật ký Kiểm toán Hợp nhất và chuẩn hóa dữ liệu Phase 1',
        },
    });
    console.log('Logged Phase 1 audit initialization entry.');

    console.log('--- Done! ---');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
