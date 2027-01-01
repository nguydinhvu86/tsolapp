'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission } from '@/lib/permissions';
import { encryptSensitive } from '@/lib/crypto';

const SENSITIVE_SETTING_KEYS = new Set(['PUSHER_SECRET', 'PBX_KEY', 'TSOL_BRIDGE_SECRET']);
const MASKED_SECRET = '********';

// Các key mặc định
const SETTING_KEYS = [
    'COMPANY_NAME', 'COMPANY_DISPLAY_NAME', 'COMPANY_FULL_NAME',
    'COMPANY_LOGO', 'COMPANY_PHONE', 'COMPANY_EMAIL',
    'COMPANY_ADDRESS', 'COMPANY_TAX',
    'ESTIMATE_CODE_FORMAT', 'INVOICE_CODE_FORMAT',
    'ESTIMATE_START_SEQ', 'INVOICE_START_SEQ',
    'PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER',
    'WATERMARK_ENABLED', 'WATERMARK_TYPE', 'WATERMARK_TEXT', 'WATERMARK_IMAGE_URL',
    'WATERMARK_OPACITY', 'WATERMARK_ROTATION', 'WATERMARK_COLOR', 'WATERMARK_SIZE',
    'WATERMARK_DOCUMENTS',
    'BANK_INFO_ENABLED', 'BANK_INFO_CONTENT',
    'BANK_QR_ENABLED', 'BANK_BIN', 'BANK_NAME', 'BANK_ACCOUNT_NUMBER', 'BANK_ACCOUNT_NAME',
    'PBX_URL', 'PBX_KEY', 'PBX_DOMAIN',
    'TSOL_WEB_BASE_URL', 'TSOL_BRIDGE_SECRET'
];

export async function getSystemSettings() {
    await verifyActionPermission('SETTINGS_VIEW_ALL');

    const settings = await prisma.systemSetting.findMany({
        where: { key: { in: SETTING_KEYS } }
    });

    const settingsMap: Record<string, string> = {};
    settings.forEach(s => {
        if (SENSITIVE_SETTING_KEYS.has(s.key)) {
            settingsMap[s.key] = s.value ? MASKED_SECRET : '';
        } else {
            settingsMap[s.key] = s.value;
        }
    });
    return settingsMap;
}

export async function updateSystemSettings(data: Record<string, string>) {
    await verifyActionPermission('SETTINGS_EDIT');

    // Upsert từng key
    for (const key of Object.keys(data)) {
        if (!SETTING_KEYS.includes(key)) continue;

        let valueToStore = data[key];
        if (SENSITIVE_SETTING_KEYS.has(key)) {
            const trimmed = (valueToStore || '').trim();
            if (!trimmed || trimmed === MASKED_SECRET) {
                continue;
            }
            valueToStore = encryptSensitive(trimmed) || trimmed;
        }

        await prisma.systemSetting.upsert({
            where: { key },
            update: { value: valueToStore },
            create: { key, value: valueToStore }
        });
    }

    revalidatePath('/', 'layout');

    return true;
}
