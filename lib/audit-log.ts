import { headers } from 'next/headers';
import { prisma } from './prisma';

export async function recordSecurityAuditLog(params: {
    userId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    details: string;
    oldData?: unknown;
    newData?: unknown;
}) {
    try {
        const hdrs = headers();
        const forwardedFor = hdrs.get('x-forwarded-for');
        const realIp = hdrs.get('x-real-ip');
        const ipAddress = forwardedFor ? forwardedFor.split(',')[0].trim() : (realIp || '127.0.0.1');
        const userAgent = (hdrs.get('user-agent') || '').slice(0, 500);

        await prisma.unifiedActivityLog.create({
            data: {
                entityType: params.entityType,
                entityId: params.entityId,
                userId: params.userId || null,
                action: params.action,
                details: params.details,
                oldData: params.oldData !== undefined ? JSON.stringify(params.oldData) : null,
                newData: params.newData !== undefined ? JSON.stringify(params.newData) : null,
                ipAddress,
                userAgent,
            }
        });
    } catch (err) {
        console.error('[AUDIT_LOG_ERROR]', err);
    }
}
