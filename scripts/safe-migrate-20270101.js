/**
 * Idempotent, zero-downtime DB migration for release new01012027:
 * Adds salesPaymentId & purchasePaymentId columns + indexes to CashTransaction if not present.
 * Safe to run repeatedly on production MySQL databases without touching existing data.
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const cols = await prisma.$queryRawUnsafe(
        `SHOW COLUMNS FROM CashTransaction LIKE 'salesPaymentId'`
    );
    if (!cols || cols.length === 0) {
        console.log('Adding salesPaymentId & purchasePaymentId columns to CashTransaction...');
        await prisma.$executeRawUnsafe(
            `ALTER TABLE CashTransaction ADD COLUMN salesPaymentId VARCHAR(191) NULL, ADD COLUMN purchasePaymentId VARCHAR(191) NULL, ADD INDEX CashTransaction_salesPaymentId_idx (salesPaymentId), ADD INDEX CashTransaction_purchasePaymentId_idx (purchasePaymentId)`
        );
        console.log('✅ Added columns & indexes successfully.');
    } else {
        console.log('✅ CashTransaction already has salesPaymentId & purchasePaymentId.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Migration error:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
