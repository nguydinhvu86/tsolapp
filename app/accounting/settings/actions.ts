'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission } from '@/lib/permissions';
import { encryptSensitive } from '@/lib/crypto';

export async function getInvoiceSettings() {
    await verifyActionPermission('SETTINGS_VIEW_ALL');

    const settings = await prisma.systemSetting.findMany({
        where: { key: { startsWith: 'INVOICE_SYNC_' } }
    });

    const config: any = {};
    settings.forEach((s: any) => {
        // Redact password for client-side rendering
        if (s.key === 'INVOICE_SYNC_PASSWORD') {
            config[s.key] = s.value ? '********' : '';
        } else {
            config[s.key] = s.value;
        }
    });
    
    return config;
}

export async function saveInvoiceSettings(data: any) {
    await verifyActionPermission('SETTINGS_EDIT');

    const keys = ['INVOICE_SYNC_EMAIL', 'INVOICE_SYNC_PASSWORD', 'INVOICE_SYNC_HOST', 'INVOICE_SYNC_PORT'];

    for (const key of keys) {
        if (data[key] !== undefined) {
            let valueToStore = data[key].toString();
            // Do not override password if it wasn't edited (i.e. remains '********' or empty)
            if (key === 'INVOICE_SYNC_PASSWORD') {
                const trimmed = valueToStore.trim();
                if (!trimmed || trimmed === '********') {
                    continue;
                }
                valueToStore = encryptSensitive(trimmed) || trimmed;
            }
            await prisma.systemSetting.upsert({
                where: { key },
                update: { value: valueToStore },
                create: { key, value: valueToStore, description: `IMAP settings for E-Invoices` }
            });
        }
    }

    revalidatePath('/accounting/settings');
    revalidatePath('/accounting/invoices');
    return { success: true };
}
