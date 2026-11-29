import crypto from 'crypto';
import { getServerSession } from 'next-auth';
import { authOptions } from './authOptions';
import { hasMatchingPermission } from './permissions';

function timingSafeMatch(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

const SENSITIVE_QUERY_KEYS = new Set([
    'token', 'secret', 'key', 'api_key', 'apikey', 'password', 'pass', 'auth', 'authorization'
]);

/**
 * Strips sensitive query parameter values (`token`, `secret`, `key`, etc.) before logging URLs.
 */
export function redactUrlSecrets(rawUrl: string): string {
    if (!rawUrl) return '';
    try {
        const parsed = new URL(rawUrl);
        for (const key of Array.from(parsed.searchParams.keys())) {
            const lower = key.toLowerCase();
            if (
                SENSITIVE_QUERY_KEYS.has(lower) ||
                lower.includes('token') ||
                lower.includes('secret') ||
                lower.includes('key')
            ) {
                parsed.searchParams.set(key, '[REDACTED]');
            }
        }
        return parsed.toString();
    } catch {
        return rawUrl.replace(/([?&](?:token|secret|key|api_?key|password|auth)=)[^&]*/gi, '$1[REDACTED]');
    }
}

/**
 * Verifies inbound webhook requests (e.g. PBX / Call Center webhooks) using either:
 * 1. Shared secret (`PBX_WEBHOOK_SECRET` or `CRON_SECRET`) passed via header
 *    (`x-webhook-secret`, `x-pbx-secret`, `authorization: Bearer <secret>`) or query (`token`, `secret`), OR
 * 2. Authenticated internal staff session with ADMIN or CALL_CENTER_EDIT / CALL_CENTER_VIEW_ALL permissions.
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
        const perms = (session.user.permissions as string[]) || [];
        if (hasMatchingPermission(perms, session.user.role, ['CALL_CENTER_EDIT', 'CALL_CENTER_VIEW_ALL'])) {
            return true;
        }
    }

    return false;
}
