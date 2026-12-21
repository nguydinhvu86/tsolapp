// Safe, idempotent, additive-only migration for Task reminder columns.
// NEVER drops, alters, or deletes any existing table, column, or data.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
    const beforeRows = await prisma.$queryRawUnsafe('SELECT COUNT(*) as cnt FROM `Task`');
    const beforeCount = Number(beforeRows[0].cnt);
    console.log(`[SafeDB] Task rows before: ${beforeCount}`);

    const cols = await prisma.$queryRawUnsafe(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Task'"
    );
    const colNames = new Set(cols.map((c) => c.COLUMN_NAME));

    const toAdd = [
        ['muteReminders', 'BOOLEAN NOT NULL DEFAULT false'],
        ['futureNotifiedAt', 'DATETIME(3) NULL'],
        ['dueSoonNotifiedAt', 'DATETIME(3) NULL'],
        ['overdueReminderStage', 'INTEGER NOT NULL DEFAULT 0'],
        ['lastOverdueNotifiedAt', 'DATETIME(3) NULL'],
    ];

    for (const [name, def] of toAdd) {
        if (!colNames.has(name)) {
            console.log(`[SafeDB] Adding column Task.${name}...`);
            await prisma.$executeRawUnsafe(`ALTER TABLE \`Task\` ADD COLUMN \`${name}\` ${def}`);
        } else {
            console.log(`[SafeDB] Column Task.${name} already exists (skipped).`);
        }
    }

    const idxs = await prisma.$queryRawUnsafe(
        "SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Task'"
    );
    const idxNames = new Set(idxs.map((i) => i.INDEX_NAME));
    if (!idxNames.has('Task_muteReminders_status_dueDate_idx')) {
        console.log('[SafeDB] Creating index Task_muteReminders_status_dueDate_idx...');
        await prisma.$executeRawUnsafe(
            'CREATE INDEX `Task_muteReminders_status_dueDate_idx` ON `Task`(`muteReminders`, `status`, `dueDate`)'
        );
    } else {
        console.log('[SafeDB] Index Task_muteReminders_status_dueDate_idx already exists (skipped).');
    }

    const afterRows = await prisma.$queryRawUnsafe('SELECT COUNT(*) as cnt FROM `Task`');
    const afterCount = Number(afterRows[0].cnt);
    console.log(`[SafeDB] Task rows after: ${afterCount}`);

    if (beforeCount !== afterCount) {
        throw new Error(`Row count mismatch! Before=${beforeCount}, After=${afterCount}`);
    }

    await prisma.$disconnect();
    console.log('[SafeDB] ✅ Safe additive DB update completed with 0 data loss.');
})().catch(async (e) => {
    console.error('[SafeDB] ❌ Error:', e);
    await prisma.$disconnect();
    process.exit(1);
});
