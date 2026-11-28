import { getServerSession } from 'next-auth';
import { authOptions } from './authOptions';
import { createSignedDocToken, verifySignedDocToken } from './crypto';
import { prisma } from './prisma';

/**
 * Verifies whether a caller may view a document under `/public/*`:
 * 1. Valid HMAC-signed `?token=` scoped to `entityId` AND issued after any revocation cutoff, OR
 * 2. Authenticated internal employee (`session.user.id` non-empty and role !== 'CUSTOMER'), OR
 * 3. Authenticated Customer Portal user whose `session.user.id === customerId`.
 */
export async function canAccessPublicDoc(params: {
    token?: string | null;
    entityId: string;
    customerId?: string | null;
}): Promise<boolean> {
    if (params.token) {
        const verified = verifySignedDocToken(params.token, params.entityId);
        if (verified.isValid) {
            const revokedSetting = await prisma.systemSetting.findUnique({
                where: { key: `DOC_REVOKED_BEFORE_${params.entityId}` },
                select: { value: true }
            }).catch(() => null);

            if (revokedSetting?.value) {
                const revokedBeforeSec = Number(revokedSetting.value);
                const tokenIssuedSec = verified.issuedAt || 0;
                if (!Number.isNaN(revokedBeforeSec) && tokenIssuedSec < revokedBeforeSec) {
                    return false;
                }
            }
            return true;
        }
    }

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return false;
    }

    if (session.user.role !== 'CUSTOMER') {
        return true;
    }

    if (params.customerId && session.user.id === params.customerId) {
        return true;
    }

    return false;
}

export function buildSignedPublicDocUrl(basePath: string, docId: string, docType: string, expiresInDays = 30): string {
    const token = createSignedDocToken(docId, docType, expiresInDays);
    return `${basePath}?token=${encodeURIComponent(token)}`;
}
