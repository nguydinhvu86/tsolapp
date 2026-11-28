import crypto from 'crypto';
import { getServerSession } from 'next-auth';
import { authOptions } from './authOptions';

function timingSafeMatch(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies inbound webhook requests (e.g. PBX / Call Center webhooks) using either:
 * 1. Shared secret (`PBX_WEBHOOK_SECRET` or `CRON_SECRET`) passed via header
 *    (`x-webhook-secret`, `x-pbx-secret`, `authorization: Bearer <secret>`) or query (`token`, `secret`), OR
 * 2. Authenticated internal staff session (ADMIN / staff with CALL_CENTER permissions).
 */
export async function verifyWebhookOrStaffRequest(
    request: Request,
    secretEnvName: 'PBX_WEBHOOK_SECRET' | 'CRON_SECRET' = 'PBX_WEBHOOK_SECRET'
): Promise<boolean> {
    const expectedSecret = process.env[secretEnvName] || process.env.CRON_SECRET;

    if (expectedSecret) {
        const url = new URL(request.url);
        const headerAuth = request.headers.get('authorization');
        const bearerToken = headerAuth?.startsWith('Bearer ') ? headerAuth.slice(7).trim() : null;
        const candidates = [
            request.headers.get('x-webhook-secret'),
            request.headers.get('x-pbx-secret'),
            bearerToken,
            url.searchParams.get('token'),
            url.searchParams.get('secret'),
        ].filter((v): v is string => Boolean(v));

        for (const candidate of candidates) {
            if (timingSafeMatch(candidate, expectedSecret)) {
                return true;
            }
        }
    }

    const session = await getServerSession(authOptions);
    if (session?.user?.id && session.user.role !== 'CUSTOMER') {
        return true;
    }

    return false;
}
