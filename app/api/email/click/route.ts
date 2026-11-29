import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

function getConfiguredAppUrl(): URL {
    const raw = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:6688';
    try {
        return new URL(raw);
    } catch {
        return new URL('http://localhost:6688');
    }
}

export async function GET(request: NextRequest) {
    const forwardedFor = request.headers.get('x-forwarded-for');
    const clientIp = forwardedFor ? forwardedFor.split(',')[0].trim() : (request.headers.get('x-real-ip') || 'unknown');
    const rl = checkRateLimit(`email:click:${clientIp}`, 60, 60 * 1000);
    if (!rl.allowed) {
        return NextResponse.json(
            { error: 'Too many requests' },
            { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
        );
    }

    const searchParams = request.nextUrl.searchParams;
    const trackingId = searchParams.get('id');
    const redirectUrl = searchParams.get('url');
    const allowedAppUrl = getConfiguredAppUrl();

    if (trackingId) {
        try {
            // Find the email log by tracking ID
            const emailLog = await prisma.emailLog.findUnique({
                where: { trackingId }
            });

            // If it exists, mark it as OPENED (clicking implies opening)
            if (emailLog && emailLog.status !== 'OPENED') {
                await prisma.emailLog.update({
                    where: { trackingId },
                    data: {
                        status: 'OPENED',
                        openedAt: new Date(),
                    }
                });
            }
        } catch (error) {
            console.error('Error tracking email click:', error);
            // Even if tracking fails, we still want to redirect the user
        }
    }

    // Validate redirect URL strictly against configured NEXTAUTH_URL origin (prevents Open Redirect & Host header attacks)
    if (redirectUrl) {
        const trimmed = redirectUrl.trim();
        const hasProtocolRelativeOrBackslash =
            trimmed.startsWith('//') ||
            trimmed.includes('\\') ||
            /^\/+[\\/]/.test(trimmed);

        if (!hasProtocolRelativeOrBackslash) {
            try {
                const normalized = trimmed.startsWith('/')
                    ? new URL(trimmed, allowedAppUrl.origin)
                    : new URL(trimmed);
                const isAllowedProtocol = normalized.protocol === 'http:' || normalized.protocol === 'https:';
                const isExactAllowedOrigin =
                    normalized.hostname.toLowerCase() === allowedAppUrl.hostname.toLowerCase() &&
                    normalized.origin === allowedAppUrl.origin;

                if (isAllowedProtocol && isExactAllowedOrigin) {
                    return NextResponse.redirect(normalized.toString());
                }
            } catch {
                // Malformed redirect URL falls back safely to configured app home
            }
        }
    }
    return NextResponse.redirect(new URL('/', allowedAppUrl.origin));
}
