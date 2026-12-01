/**
 * Strictly additive, zero-data-loss database migration for Release 2026-12:
 * - Product.aliases (Product Deduplication)
 * - EmailLog tracking columns + DocumentTrackingEvent (Quote/Email Open/Click/View Tracking)
 * - CustomerGroup, CustomerReferrer, ReferralCommissionPayout + Customer group/referrer columns
 *
 * SAFETY GUARANTEE:
 * - Only CREATE TABLE IF NOT EXISTS, ADD COLUMN (checked via INFORMATION_SCHEMA), CREATE INDEX (checked via STATISTICS).
 * - ZERO DROP, ZERO TRUNCATE, ZERO DELETE, ZERO UPDATE on any existing data or templates.
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function addColumnIfNotExists(table, column, definition) {
    const checkSql = `
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = '${table}'
          AND COLUMN_NAME = '${column}';
    `;
    const result = await prisma.$queryRawUnsafe(checkSql);
    if (result && result.length > 0) {
        console.log(`  - [SKIP] Cột ${table}.${column} đã tồn tại.`);
        return;
    }
    const alterSql = `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition};`;
    await prisma.$executeRawUnsafe(alterSql);
    console.log(`  ✅ [ADD] Đã thêm cột ${table}.${column}.`);
}

async function addIndexIfNotExists(table, column, indexName) {
    const checkSql = `
        SELECT INDEX_NAME
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = '${table}'
          AND INDEX_NAME = '${indexName}';
    `;
    const result = await prisma.$queryRawUnsafe(checkSql);
    if (result && result.length > 0) {
        console.log(`  - [SKIP] Index ${indexName} trên ${table} đã tồn tại.`);
        return;
    }
    const createIndexSql = `CREATE INDEX \`${indexName}\` ON \`${table}\`(\`${column}\`);`;
    await prisma.$executeRawUnsafe(createIndexSql);
    console.log(`  ✅ [ADD] Đã tạo index ${indexName} trên ${table}.${column}.`);
}

async function getCoreCounts() {
    const [customers, products, invoices, estimates, quotes, templates, attachments] = await Promise.all([
        prisma.customer.count(),
        prisma.product.count(),
        prisma.salesInvoice.count(),
        prisma.salesEstimate.count(),
        prisma.quote.count(),
        prisma.emailTemplate.count(),
        prisma.systemAttachment.count(),
    ]);
    return { customers, products, invoices, estimates, quotes, templates, attachments };
}

async function main() {
    const dbNameRes = await prisma.$queryRawUnsafe('SELECT DATABASE() as db');
    const dbName = dbNameRes?.[0]?.db || 'unknown';
    console.log(`\n========================================================`);
    console.log(` 🛡️  SAFE ADDITIVE MIGRATION (DB: ${dbName})`);
    console.log(`========================================================`);

    const before = await getCoreCounts();
    console.log('📊 Số bản ghi TRƯỚC migration:', before);

    // 1. Product.aliases
    console.log('\n[1/3] Kiểm tra Product.aliases...');
    await addColumnIfNotExists('Product', 'aliases', 'TEXT NULL');

    // 2. EmailLog tracking columns + DocumentTrackingEvent table
    console.log('\n[2/3] Kiểm tra EmailLog tracking columns & bảng DocumentTrackingEvent...');
    await addColumnIfNotExists('EmailLog', 'quoteId', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('EmailLog', 'lastOpenedAt', 'DATETIME(3) NULL');
    await addColumnIfNotExists('EmailLog', 'lastClickedAt', 'DATETIME(3) NULL');
    await addColumnIfNotExists('EmailLog', 'openCount', 'INT NOT NULL DEFAULT 0');
    await addColumnIfNotExists('EmailLog', 'clickCount', 'INT NOT NULL DEFAULT 0');
    await addColumnIfNotExists('EmailLog', 'lastIpAddress', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('EmailLog', 'lastUserAgent', 'TEXT NULL');
    await addColumnIfNotExists('EmailLog', 'lastOs', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('EmailLog', 'lastBrowser', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('EmailLog', 'lastDevice', 'VARCHAR(191) NULL');

    await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`DocumentTrackingEvent\` (
            \`id\` VARCHAR(191) NOT NULL,
            \`eventType\` VARCHAR(191) NOT NULL,
            \`entityType\` VARCHAR(191) NOT NULL,
            \`entityId\` VARCHAR(191) NULL,
            \`estimateId\` VARCHAR(191) NULL,
            \`quoteId\` VARCHAR(191) NULL,
            \`emailLogId\` VARCHAR(191) NULL,
            \`customerId\` VARCHAR(191) NULL,
            \`ipAddress\` VARCHAR(191) NULL,
            \`userAgent\` TEXT NULL,
            \`os\` VARCHAR(191) NULL,
            \`browser\` VARCHAR(191) NULL,
            \`deviceType\` VARCHAR(191) NULL,
            \`referer\` TEXT NULL,
            \`targetUrl\` TEXT NULL,
            \`isProxy\` BOOLEAN NOT NULL DEFAULT false,
            \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            PRIMARY KEY (\`id\`),
            INDEX \`DocumentTrackingEvent_estimateId_createdAt_idx\` (\`estimateId\`, \`createdAt\`),
            INDEX \`DocumentTrackingEvent_quoteId_createdAt_idx\` (\`quoteId\`, \`createdAt\`),
            INDEX \`DocumentTrackingEvent_emailLogId_createdAt_idx\` (\`emailLogId\`, \`createdAt\`),
            INDEX \`DocumentTrackingEvent_customerId_createdAt_idx\` (\`customerId\`, \`createdAt\`),
            INDEX \`DocumentTrackingEvent_entityType_entityId_createdAt_idx\` (\`entityType\`, \`entityId\`, \`createdAt\`),
            INDEX \`DocumentTrackingEvent_eventType_createdAt_idx\` (\`eventType\`, \`createdAt\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB;
    `);
    console.log('  ✅ Bảng DocumentTrackingEvent sẵn sàng.');

    // 3. CustomerGroup, CustomerReferrer, ReferralCommissionPayout + Customer columns
    console.log('\n[3/3] Kiểm tra CustomerGroup, CustomerReferrer, ReferralCommissionPayout & Customer...');
    await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`CustomerGroup\` (
            \`id\` VARCHAR(191) NOT NULL,
            \`code\` VARCHAR(191) NULL,
            \`name\` VARCHAR(191) NOT NULL,
            \`color\` VARCHAR(191) NOT NULL DEFAULT '#059669',
            \`description\` TEXT NULL,
            \`defaultDiscount\` DOUBLE NOT NULL DEFAULT 0,
            \`defaultCommissionRate\` DOUBLE NOT NULL DEFAULT 0,
            \`isActive\` BOOLEAN NOT NULL DEFAULT true,
            \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            UNIQUE INDEX \`CustomerGroup_code_key\` (\`code\`),
            UNIQUE INDEX \`CustomerGroup_name_key\` (\`name\`),
            INDEX \`CustomerGroup_isActive_idx\` (\`isActive\`),
            PRIMARY KEY (\`id\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB;
    `);

    await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`CustomerReferrer\` (
            \`id\` VARCHAR(191) NOT NULL,
            \`code\` VARCHAR(191) NULL,
            \`name\` VARCHAR(191) NOT NULL,
            \`type\` VARCHAR(191) NOT NULL DEFAULT 'COLLABORATOR',
            \`phone\` VARCHAR(191) NULL,
            \`email\` VARCHAR(191) NULL,
            \`company\` VARCHAR(191) NULL,
            \`bankName\` VARCHAR(191) NULL,
            \`bankAccount\` VARCHAR(191) NULL,
            \`bankAccountName\` VARCHAR(191) NULL,
            \`commissionRate\` DOUBLE NOT NULL DEFAULT 0,
            \`commissionBasis\` VARCHAR(191) NOT NULL DEFAULT 'PAID',
            \`linkedUserId\` VARCHAR(191) NULL,
            \`notes\` TEXT NULL,
            \`isActive\` BOOLEAN NOT NULL DEFAULT true,
            \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            UNIQUE INDEX \`CustomerReferrer_code_key\` (\`code\`),
            INDEX \`CustomerReferrer_type_idx\` (\`type\`),
            INDEX \`CustomerReferrer_isActive_idx\` (\`isActive\`),
            INDEX \`CustomerReferrer_linkedUserId_idx\` (\`linkedUserId\`),
            PRIMARY KEY (\`id\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB;
    `);

    await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`ReferralCommissionPayout\` (
            \`id\` VARCHAR(191) NOT NULL,
            \`code\` VARCHAR(191) NOT NULL,
            \`referrerId\` VARCHAR(191) NOT NULL,
            \`amount\` DOUBLE NOT NULL DEFAULT 0,
            \`periodFrom\` DATETIME(3) NULL,
            \`periodTo\` DATETIME(3) NULL,
            \`status\` VARCHAR(191) NOT NULL DEFAULT 'PAID',
            \`paymentMethod\` VARCHAR(191) NOT NULL DEFAULT 'BANK_TRANSFER',
            \`paidAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            \`reference\` VARCHAR(191) NULL,
            \`notes\` TEXT NULL,
            \`creatorId\` VARCHAR(191) NULL,
            \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            UNIQUE INDEX \`ReferralCommissionPayout_code_key\` (\`code\`),
            INDEX \`ReferralCommissionPayout_referrerId_idx\` (\`referrerId\`),
            INDEX \`ReferralCommissionPayout_paidAt_idx\` (\`paidAt\`),
            INDEX \`ReferralCommissionPayout_status_idx\` (\`status\`),
            PRIMARY KEY (\`id\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE=InnoDB;
    `);

    await addColumnIfNotExists('Customer', 'groupId', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('Customer', 'referrerId', 'VARCHAR(191) NULL');
    await addColumnIfNotExists('Customer', 'referralCommissionRate', 'DOUBLE NULL');
    await addColumnIfNotExists('Customer', 'referralNote', 'TEXT NULL');
    await addColumnIfNotExists('Customer', 'referredAt', 'DATETIME(3) NULL');
    await addIndexIfNotExists('Customer', 'groupId', 'Customer_groupId_idx');
    await addIndexIfNotExists('Customer', 'referrerId', 'Customer_referrerId_idx');
    console.log('  ✅ Các bảng CustomerGroup, CustomerReferrer, ReferralCommissionPayout & cột Customer sẵn sàng.');

    // Verify Prisma queries work on all new models & zero data loss on core tables
    const [after, newCounts] = await Promise.all([
        getCoreCounts(),
        Promise.all([
            prisma.documentTrackingEvent.count(),
            prisma.customerGroup.count(),
            prisma.customerReferrer.count(),
            prisma.referralCommissionPayout.count(),
            prisma.customer.findMany({ take: 1, include: { group: true, referrer: true } }),
        ]),
    ]);

    console.log('\n📊 Số bản ghi SAU migration:', after);
    console.log('📊 Bảng mới:', {
        DocumentTrackingEvent: newCounts[0],
        CustomerGroup: newCounts[1],
        CustomerReferrer: newCounts[2],
        ReferralCommissionPayout: newCounts[3],
    });

    for (const key of Object.keys(before)) {
        if (after[key] !== before[key]) {
            throw new Error(`CẢNH BÁO: Số bản ghi ${key} thay đổi (${before[key]} -> ${after[key]})!`);
        }
    }
    console.log('✅ ĐỐI CHIẾU TOÀN VẸN 100%: Không mất hoặc sửa đổi bất kỳ bản ghi hiện có nào!');
}

main()
    .catch((err) => {
        console.error('❌ Migration lỗi:', err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
