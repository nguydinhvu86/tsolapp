'use server';

import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { verifyActionPermission } from '@/lib/permissions';
import { recordSecurityAuditLog } from '@/lib/audit-log';

export async function getPbxConfig() {
    await verifyActionPermission('SETTINGS_VIEW_ALL');
    const config = await (prisma as any).pbxConfig.findFirst();
    return config;
}

export async function savePbxConfig(data: any) {
    const actor = await verifyActionPermission('SETTINGS_EDIT_ALL');

    const existing = await (prisma as any).pbxConfig.findFirst();
    let result;
    if (existing) {
        result = await (prisma as any).pbxConfig.update({
            where: { id: existing.id },
            data: {
                pbxEndpoint: data.pbxEndpoint,
                pbxReportEndpoint: data.pbxReportEndpoint,
                apiKey: data.apiKey,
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
                apiKey: data.apiKey,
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
        newData: { pbxEndpoint: data.pbxEndpoint, domain: data.domain, cacheDays: data.cacheDays, apiKeyUpdated: Boolean(data.apiKey) },
    });

    return result;
}
