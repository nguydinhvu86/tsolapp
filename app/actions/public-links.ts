'use server';

import { requireStaffSession } from '@/lib/permissions';
import { createSignedDocToken } from '@/lib/crypto';
import { prisma } from '@/lib/prisma';
import { recordSecurityAuditLog } from '@/lib/audit-log';

/**
 * Generates an HMAC-signed public share URL for staff members sending external links to clients.
 */
export async function getSignedPublicLink(basePath: string, docId: string, docType: string) {
    await requireStaffSession();
    const token = createSignedDocToken(docId, docType, 30);
    const sep = basePath.includes('?') ? '&' : '?';
    return `${basePath}${sep}token=${encodeURIComponent(token)}`;
}

/**
 * Revokes all previously issued `?token=` links for `docId` and returns a freshly minted signed link.
 */
export async function revokeAndRegeneratePublicLink(basePath: string, docId: string, docType: string) {
    const user = await requireStaffSession();
    const nowSec = Math.floor(Date.now() / 1000);
    const key = `DOC_REVOKED_BEFORE_${docId}`;

    await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: String(nowSec), description: `Public link revocation timestamp for ${docType}:${docId}` },
        update: { value: String(nowSec) },
    });

    await recordSecurityAuditLog({
        userId: (user as any).id,
        entityType: docType || 'PUBLIC_DOC',
        entityId: docId,
        action: 'REVOKE_PUBLIC_LINK',
        details: `Thu hồi tất cả liên kết chia sẻ cũ và cấp lại token mới (${docType}:${docId})`,
    });

    // Wait 1 second alignment safely by setting issuedAt at nowSec and cutoff strictly < nowSec
    // Set cutoff = nowSec so any token created before nowSec (strictly < nowSec) is invalidated;
    // wait: if createSignedDocToken happens in same second (iat === nowSec), tokenIssuedSec < revokedBeforeSec is false -> new token works, all prior tokens (< nowSec) fail!
    const token = createSignedDocToken(docId, docType, 30);
    const sep = basePath.includes('?') ? '&' : '?';
    return `${basePath}${sep}token=${encodeURIComponent(token)}`;
}
