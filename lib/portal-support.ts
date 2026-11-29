export const PORTAL_SUPPORT_PREFIX = '[PORTAL_SUPPORT]';

export type PortalSupportType = 'RMA' | 'BILLING' | 'QUOTE' | 'TECHNICAL' | 'OTHER';
export type PortalSupportStatus = 'RECEIVED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface PortalSupportReply {
    id: string;
    authorName: string;
    authorRole: 'STAFF' | 'CUSTOMER';
    message: string;
    createdAt: string;
}

export interface PortalSupportPayload {
    ticketCode: string;
    type: PortalSupportType;
    subject: string;
    reference: string | null;
    contactPhone: string | null;
    message: string;
    status: PortalSupportStatus;
    taskId?: string | null;
    submittedAt: string;
    updatedAt?: string;
    assignedToUserId?: string | null;
    assignedToName?: string | null;
    ccManagerIds?: string[];
    ccManagerNames?: string[];
    replies: PortalSupportReply[];
}

export const SUPPORT_TYPE_LABELS: Record<PortalSupportType, string> = {
    RMA: 'Bảo hành / RMA',
    BILLING: 'Công nợ / Hóa đơn',
    QUOTE: 'Báo giá / Đặt hàng',
    TECHNICAL: 'Hỗ trợ Kỹ thuật',
    OTHER: 'Hỗ trợ khác',
};

export const SUPPORT_STATUS_META: Record<PortalSupportStatus, { label: string; color: string }> = {
    RECEIVED: { label: 'Mới tiếp nhận', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    IN_PROGRESS: { label: 'Đang xử lý', color: 'bg-blue-100 text-blue-700 border-blue-200' },
    RESOLVED: { label: 'Đã giải quyết', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    CLOSED: { label: 'Đã đóng', color: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const DEPARTMENT_PERMISSIONS_BY_TYPE: Record<PortalSupportType, string[]> = {
    RMA: ['INVENTORY_TX_VIEW', 'PRODUCTS_VIEW', 'TASKS_VIEW', 'CUSTOMERS_VIEW_ALL', 'CUSTOMERS_EDIT'],
    BILLING: ['ACCOUNTING_VIEW', 'SALES_INVOICES_VIEW', 'SALES_PAYMENTS_VIEW', 'PAYMENTS_VIEW', 'CUSTOMERS_VIEW_ALL'],
    QUOTE: ['SALES_ESTIMATES_VIEW', 'SALES_ORDERS_VIEW', 'QUOTES_VIEW', 'CUSTOMERS_VIEW_ALL', 'CUSTOMERS_EDIT'],
    TECHNICAL: ['TASKS_VIEW', 'PROJECTS_VIEW', 'PRODUCTS_VIEW', 'CUSTOMERS_VIEW_ALL'],
    OTHER: ['CUSTOMERS_VIEW_ALL', 'CUSTOMERS_EDIT', 'TASKS_VIEW'],
};

export function parsePortalSupportNote(content: string, fallbackId?: string, createdAtIso?: string): PortalSupportPayload | null {
    if (!content || !content.startsWith(PORTAL_SUPPORT_PREFIX)) return null;
    try {
        const raw = JSON.parse(content.slice(PORTAL_SUPPORT_PREFIX.length));
        const type: PortalSupportType = ['RMA', 'BILLING', 'QUOTE', 'TECHNICAL', 'OTHER'].includes(raw.type)
            ? raw.type
            : 'OTHER';
        const status: PortalSupportStatus = ['RECEIVED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(raw.status)
            ? raw.status
            : 'RECEIVED';

        return {
            ticketCode: raw.ticketCode || `YC-${(fallbackId || '0000').slice(-6).toUpperCase()}`,
            type,
            subject: raw.subject || 'Yêu cầu hỗ trợ',
            reference: raw.reference || null,
            contactPhone: raw.contactPhone || null,
            message: raw.message || '',
            status,
            taskId: raw.taskId || null,
            submittedAt: raw.submittedAt || createdAtIso || new Date().toISOString(),
            updatedAt: raw.updatedAt || raw.submittedAt || createdAtIso,
            assignedToUserId: raw.assignedToUserId || null,
            assignedToName: raw.assignedToName || null,
            ccManagerIds: Array.isArray(raw.ccManagerIds) ? raw.ccManagerIds : [],
            ccManagerNames: Array.isArray(raw.ccManagerNames) ? raw.ccManagerNames : [],
            replies: Array.isArray(raw.replies) ? raw.replies : [],
        };
    } catch {
        return null;
    }
}

export function serializePortalSupportNote(payload: PortalSupportPayload): string {
    return `${PORTAL_SUPPORT_PREFIX}${JSON.stringify(payload)}`;
}

export function generatePortalTicketCode(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `YC-${ymd}-${rand}`;
}

export function parseUserPermissionArray(rawPerms: string | null | undefined): string[] {
    if (!rawPerms) return [];
    try {
        const parsed = JSON.parse(rawPerms);
        return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

export function isManagementUser(user: {
    role?: string | null;
    permissionGroup?: { name?: string | null } | null;
}): boolean {
    if (user.role === 'ADMIN') return true;
    const grp = (user.permissionGroup?.name || '').toLowerCase();
    return (
        grp.includes('admin') ||
        grp.includes('quản lý') ||
        grp.includes('quan ly') ||
        grp.includes('giám đốc') ||
        grp.includes('giam doc') ||
        grp.includes('manager')
    );
}

