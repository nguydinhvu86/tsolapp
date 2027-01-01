import { prisma } from '@/lib/prisma';
import { headers } from 'next/headers';

const SENSITIVE_AUDIT_KEYS = new Set([
    'password',
    'twofactorsecret',
    'sippassword',
    'apikey',
    'secret',
    'token',
    'smtp_pass',
    'pusher_secret',
    'pbx_key',
    'invoice_sync_password',
    'sharepassword',
]);

function redactAuditPayload(value: unknown, depth = 0): unknown {
    if (value === null || value === undefined || depth > 5) return value;
    if (Array.isArray(value)) {
        return value.map((item) => redactAuditPayload(item, depth + 1));
    }
    if (typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (SENSITIVE_AUDIT_KEYS.has(k.toLowerCase())) {
                out[k] = '[REDACTED]';
            } else {
                out[k] = redactAuditPayload(v, depth + 1);
            }
        }
        return out;
    }
    return value;
}

function resolveRequestAuditMeta(): { ipAddress: string | null; userAgent: string | null } {
    try {
        const reqHeaders = headers();
        const realIp = reqHeaders.get('x-real-ip')?.trim();
        const forwardedFor = reqHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();
        const userAgent = reqHeaders.get('user-agent')?.slice(0, 300) || null;
        return {
            ipAddress: realIp || forwardedFor || null,
            userAgent,
        };
    } catch {
        return { ipAddress: null, userAgent: null };
    }
}

export type AuditEntityType = 
    | 'CUSTOMER' 
    | 'SUPPLIER' 
    | 'SALES_ESTIMATE' 
    | 'SALES_ORDER' 
    | 'SALES_INVOICE' 
    | 'SALES_PAYMENT' 
    | 'PURCHASE_ORDER' 
    | 'PURCHASE_BILL' 
    | 'PURCHASE_PAYMENT' 
    | 'CASH_TRANSACTION' 
    | 'EXPENSE' 
    | 'TASK' 
    | 'PROJECT' 
    | 'LEAD' 
    | 'PAYROLL' 
    | 'USER'
    | 'SYSTEM_SETTING';

export type AuditActionType = 
    | 'CREATE' 
    | 'UPDATE' 
    | 'DELETE' 
    | 'STATUS_CHANGE' 
    | 'APPROVE' 
    | 'REJECT' 
    | 'CANCEL' 
    | 'ALLOCATE' 
    | 'SIGN_CUSTOMER' 
    | 'SIGN_COMPANY' 
    | 'EXPORT_PDF' 
    | 'SEND_EMAIL';

export interface LogActivityInput {
    entityType: AuditEntityType;
    entityId: string;
    userId?: string | null;
    action: AuditActionType | string;
    details?: string | null;
    oldData?: any;
    newData?: any;
    ipAddress?: string | null;
    userAgent?: string | null;
}

/**
 * Ghi vết một hoạt động nghiệp vụ vào UnifiedActivityLog
 * Tự động chuẩn hóa dữ liệu trước và sau thay đổi thành chuỗi JSON
 */
export async function logUnifiedActivity(input: LogActivityInput) {
    try {
        const sanitizedOld = input.oldData !== undefined ? redactAuditPayload(input.oldData) : undefined;
        const sanitizedNew = input.newData !== undefined ? redactAuditPayload(input.newData) : undefined;
        const oldDataStr = sanitizedOld !== undefined && sanitizedOld !== null
            ? (typeof sanitizedOld === 'string' ? sanitizedOld : JSON.stringify(sanitizedOld))
            : null;
        const newDataStr = sanitizedNew !== undefined && sanitizedNew !== null
            ? (typeof sanitizedNew === 'string' ? sanitizedNew : JSON.stringify(sanitizedNew))
            : null;

        const meta = (!input.ipAddress || !input.userAgent) ? resolveRequestAuditMeta() : { ipAddress: null, userAgent: null };

        return await prisma.unifiedActivityLog.create({
            data: {
                entityType: input.entityType,
                entityId: input.entityId,
                userId: input.userId || null,
                action: input.action,
                details: input.details || null,
                oldData: oldDataStr,
                newData: newDataStr,
                ipAddress: input.ipAddress || meta.ipAddress,
                userAgent: input.userAgent || meta.userAgent,
            }
        });
    } catch (err) {
        console.error('Lỗi khi ghi UnifiedActivityLog:', err);
        return null;
    }
}

/**
 * Truy vấn nhật ký hoạt động theo thực thể
 */
export async function getUnifiedActivityLogs(entityType: AuditEntityType, entityId: string, limit: number = 50) {
    return await prisma.unifiedActivityLog.findMany({
        where: {
            entityType,
            entityId
        },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    avatar: true,
                    role: true
                }
            }
        },
        orderBy: {
            createdAt: 'desc'
        },
        take: limit
    });
}
