'use server';

import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { verifyActionPermission } from '@/lib/permissions';
import { recordSecurityAuditLog } from '@/lib/audit-log';
import { encryptSensitive } from '@/lib/crypto';

const MASKED_SECRET = '********';

export async function getPbxConfig() {
    await verifyActionPermission('SETTINGS_VIEW_ALL');
    const config = await (prisma as any).pbxConfig.findFirst();
    if (!config) return null;
    return {
        ...config,
        apiKey: config.apiKey ? MASKED_SECRET : '',
    };
}

export async function savePbxConfig(data: any) {
    const actor = await verifyActionPermission('SETTINGS_EDIT');

    const existing = await (prisma as any).pbxConfig.findFirst();
    const submittedKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
    const isKeyUpdated = Boolean(submittedKey && submittedKey !== MASKED_SECRET);
    const resolvedApiKey = isKeyUpdated
        ? encryptSensitive(submittedKey)
        : (existing?.apiKey || null);

    let result;
    if (existing) {
        result = await (prisma as any).pbxConfig.update({
            where: { id: existing.id },
            data: {
                pbxEndpoint: data.pbxEndpoint,
                pbxReportEndpoint: data.pbxReportEndpoint,
                apiKey: resolvedApiKey,
                domain: data.domain,
                cacheDays: Number(data.cacheDays),
                directional: data.directional
            }
        });
    } else {
        result = await (prisma as any).pbxConfig.create({
            data: {
                pbxEndpoint: data.pbxEndpoint,
                pbxReportEndpoint: data.pbxReportEndpoint,
                apiKey: resolvedApiKey,
                domain: data.domain,
                cacheDays: Number(data.cacheDays),
                directional: data.directional
            }
        });
    }

    await recordSecurityAuditLog({
        userId: (actor as any)?.id,
        entityType: 'PBX_CONFIG',
        entityId: result.id,
        action: 'UPDATE_PBX_CONFIG',
        details: `Cập nhật cấu hình tổng đài PBX (domain=${data.domain || ''})`,
        newData: { pbxEndpoint: data.pbxEndpoint, domain: data.domain, cacheDays: data.cacheDays, apiKeyUpdated: isKeyUpdated },
    });

    return {
        ...result,
        apiKey: result.apiKey ? MASKED_SECRET : '',
    };
}
