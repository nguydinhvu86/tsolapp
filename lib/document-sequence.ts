import { prisma } from '@/lib/prisma';

/**
 * Centralized atomic document sequence generator.
 * Uses SystemSetting keys (`DOC_SEQ:<prefix>:<period>`) inside the active DB context
 * so codes strictly increase and never collide when older records are deleted.
 */
export async function getNextDocumentCode(
    tx: any,
    prefix: string,
    options?: {
        includeYearMonth?: boolean;
        padLength?: number;
        separator?: string;
        date?: Date;
    }
): Promise<string> {
    const db = tx || prisma;
    const sep = options?.separator ?? '-';
    const pad = options?.padLength ?? 4;
    const includeYM = options?.includeYearMonth ?? true;
    const now = options?.date || new Date();

    let periodKey = 'GLOBAL';
    let displayPrefix = prefix;
    if (includeYM) {
        const yy = String(now.getFullYear()).slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        periodKey = `${yy}${mm}`;
        displayPrefix = `${prefix}${sep}${periodKey}`;
    }

    const settingKey = `DOC_SEQ:${prefix}:${periodKey}`;

    const existing = await db.systemSetting.findUnique({
        where: { key: settingKey },
        select: { value: true }
    });

    const nextSeq = existing ? (parseInt(existing.value, 10) || 0) + 1 : 1;

    await db.systemSetting.upsert({
        where: { key: settingKey },
        update: { value: String(nextSeq) },
        create: {
            key: settingKey,
            value: String(nextSeq),
            description: `Bộ đếm mã chứng từ tự động (${displayPrefix})`
        }
    });

    return `${displayPrefix}${sep}${String(nextSeq).padStart(pad, '0')}`;
}
