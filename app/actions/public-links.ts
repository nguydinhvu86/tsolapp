'use server';

import { requireStaffSession, hasMatchingPermission } from '@/lib/permissions';
import { createSignedDocToken } from '@/lib/crypto';
import { prisma } from '@/lib/prisma';
import { recordSecurityAuditLog } from '@/lib/audit-log';
import { createOrReusePublicShortLink, revokePublicShortLinks } from '@/lib/short-links';

const DOC_TYPE_PERMISSION_MAP: Record<string, string[]> = {
    SALES_ESTIMATE: ['SALES_ESTIMATES_VIEW', 'SALES_ESTIMATES_EDIT'],
    ESTIMATE: ['SALES_ESTIMATES_VIEW', 'SALES_ESTIMATES_EDIT'],
    SALES_INVOICE: ['SALES_INVOICES_VIEW', 'SALES_INVOICES_EDIT'],
    INVOICE: ['SALES_INVOICES_VIEW', 'SALES_INVOICES_EDIT'],
    SALES_ORDER: ['SALES_ORDERS_VIEW', 'SALES_ORDERS_EDIT'],
    ORDER: ['SALES_ORDERS_VIEW', 'SALES_ORDERS_EDIT'],
    SALES_PAYMENT: ['SALES_PAYMENTS_VIEW', 'SALES_PAYMENTS_EDIT'],
    SALES_PAYMENTS: ['SALES_PAYMENTS_VIEW', 'SALES_PAYMENTS_EDIT'],
    PAYMENT: ['SALES_PAYMENTS_VIEW', 'SALES_PAYMENTS_EDIT'],
    CASH_TRANSACTION: ['ACCOUNTING_VIEW', 'ACCOUNTING_EDIT'],
    ACCOUNTING_TRANSACTIONS: ['ACCOUNTING_VIEW', 'ACCOUNTING_EDIT'],
    CONTRACT: ['CONTRACTS_VIEW', 'CONTRACTS_EDIT'],
    CONTRACTS: ['CONTRACTS_VIEW', 'CONTRACTS_EDIT'],
    CONTRACT_APPENDIX: ['CONTRACTS_VIEW', 'CONTRACTS_EDIT'],
    CONTRACT_APPENDICES: ['CONTRACTS_VIEW', 'CONTRACTS_EDIT'],
    APPENDIX: ['CONTRACTS_VIEW', 'CONTRACTS_EDIT'],
    QUOTE: ['QUOTES_VIEW', 'QUOTES_EDIT'],
    QUOTES: ['QUOTES_VIEW', 'QUOTES_EDIT'],
    HANDOVER: ['HANDOVERS_VIEW', 'HANDOVERS_EDIT'],
    HANDOVERS: ['HANDOVERS_VIEW', 'HANDOVERS_EDIT'],
    DISPATCH: ['DISPATCHES_VIEW', 'DISPATCHES_EDIT'],
    DISPATCHES: ['DISPATCHES_VIEW', 'DISPATCHES_EDIT'],
    PAYMENT_REQUEST: ['PAYMENTS_VIEW', 'PAYMENTS_EDIT'],
    PAYMENT_REQUESTS: ['PAYMENTS_VIEW', 'PAYMENTS_EDIT'],
    PURCHASE_ORDER: ['PURCHASE_ORDERS_VIEW', 'PURCHASE_ORDERS_EDIT'],
    PURCHASING_ORDERS: ['PURCHASE_ORDERS_VIEW', 'PURCHASE_ORDERS_EDIT'],
    PURCHASE_BILL: ['PURCHASE_BILLS_VIEW', 'PURCHASE_BILLS_EDIT'],
    PURCHASING_BILLS: ['PURCHASE_BILLS_VIEW', 'PURCHASE_BILLS_EDIT'],
    PURCHASE_PAYMENT: ['PURCHASE_PAYMENTS_VIEW', 'PURCHASE_PAYMENTS_EDIT'],
    PURCHASING_PAYMENTS: ['PURCHASE_PAYMENTS_VIEW', 'PURCHASE_PAYMENTS_EDIT'],
    CUSTOMER: ['CUSTOMERS_VIEW', 'CUSTOMERS_EDIT'],
    DEBT: ['CUSTOMERS_VIEW', 'SALES_INVOICES_VIEW', 'ACCOUNTING_VIEW'],
    STATEMENT: ['CUSTOMERS_VIEW', 'SALES_INVOICES_VIEW', 'ACCOUNTING_VIEW'],
    EXPENSE: ['SALES_EXPENSES_VIEW', 'SALES_EXPENSES_EDIT'],
    ECATALOG: ['ECATALOGS_VIEW', 'SALES_ESTIMATES_VIEW'],
};

function assertPublicLinkPermission(user: any, docType: string, requireEdit = false) {
    const perms = (user.permissions as string[]) || [];
    if (user.role === 'ADMIN' || perms.includes('ADMIN')) {
        return;
    }

    const normalizedType = (docType || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const mapped = DOC_TYPE_PERMISSION_MAP[normalizedType];

    if (mapped) {
        const required = requireEdit
            ? mapped.filter((p) => p.endsWith('_EDIT') || p.endsWith('_VIEW'))
            : mapped;
        if (!hasMatchingPermission(perms, user.role, required)) {
            throw new Error(`Forbidden: Bạn không có quyền tạo hoặc thu hồi liên kết công khai cho loại tài liệu ${docType}`);
        }
        return;
    }

    // Fallback for custom doc types: require at least one business permission (deny zero-permission accounts)
    if (perms.length === 0) {
        throw new Error('Forbidden: Bạn không có quyền tạo hoặc thu hồi liên kết công khai');
    }
}

/**
 * Generates a compact DB-backed short link (`/s/<code>`) for staff members sending external links to clients.
 * Falls back to HMAC-signed URL if short-link table is unavailable.
 */
export async function getSignedPublicLink(basePath: string, docId: string, docType: string) {
    const user = await requireStaffSession();
    assertPublicLinkPermission(user, docType, false);

    try {
        const { shortPath } = await createOrReusePublicShortLink({
            targetPath: basePath,
            docId,
            docType,
            createdById: (user as any).id || null,
            expiresInDays: 30,
        });
        return shortPath;
    } catch (err) {
        console.error('[public-links] Failed to create short link, falling back to signed URL:', err);
        const token = createSignedDocToken(docId, docType, 30);
        const sep = basePath.includes('?') ? '&' : '?';
        return `${basePath}${sep}token=${encodeURIComponent(token)}`;
    }
}

/**
 * Revokes all previously issued short links & `?token=` links for `docId` and returns a freshly minted short link.
 */
export async function revokeAndRegeneratePublicLink(basePath: string, docId: string, docType: string) {
    const user = await requireStaffSession();
    assertPublicLinkPermission(user, docType, true);
    const nowSec = Math.floor(Date.now() / 1000);
    const key = `DOC_REVOKED_BEFORE_${docId}`;

    await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: String(nowSec), description: `Public link revocation timestamp for ${docType}:${docId}` },
        update: { value: String(nowSec) },
    });

    await revokePublicShortLinks(docId).catch((err) => {
        console.error('[public-links] Failed to revoke short links:', err);
    });

    await recordSecurityAuditLog({
        userId: (user as any).id,
        entityType: docType || 'PUBLIC_DOC',
        entityId: docId,
        action: 'REVOKE_PUBLIC_LINK',
        details: `Thu hồi tất cả liên kết chia sẻ cũ (bao gồm short link) và cấp lại liên kết mới (${docType}:${docId})`,
    });

    try {
        const { shortPath } = await createOrReusePublicShortLink({
            targetPath: basePath,
            docId,
            docType,
            createdById: (user as any).id || null,
            expiresInDays: 30,
            forceNew: true,
        });
        return shortPath;
    } catch (err) {
        console.error('[public-links] Failed to regenerate short link, falling back to signed URL:', err);
        const token = createSignedDocToken(docId, docType, 30);
        const sep = basePath.includes('?') ? '&' : '?';
        return `${basePath}${sep}token=${encodeURIComponent(token)}`;
    }
}
