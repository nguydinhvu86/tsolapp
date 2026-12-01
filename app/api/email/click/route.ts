import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractClientIp, parseUserAgent } from '@/lib/tracking';
import { triggerPusherEvent } from '@/lib/pusher-server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';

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
    const clientIp = extractClientIp(request.headers);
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

    // Validate redirect URL strictly against configured NEXTAUTH_URL origin (prevents Open Redirect & Host header attacks)
    let safeRedirect = new URL('/', allowedAppUrl.origin).toString();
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
                    safeRedirect = normalized.toString();
                }
            } catch {
                // Malformed redirect URL falls back safely to configured app home
            }
        }
    }

    if (trackingId) {
        try {
            const session = await getServerSession(authOptions).catch(() => null);
            const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');

            if (!isStaff) {
                const emailLog = await prisma.emailLog.findUnique({
                    where: { trackingId },
                });

                if (emailLog) {
                    const rawUa = (request.headers.get('user-agent') || '').slice(0, 500);
                    const referer = (request.headers.get('referer') || '').slice(0, 500) || null;
                    const ua = parseUserAgent(rawUa);
                    const now = new Date();
                    const cleanTargetUrl = safeRedirect.slice(0, 1000);

                    const dedupeCutoff = new Date(now.getTime() - 15 * 1000);
                    const recentDuplicate = await prisma.documentTrackingEvent.findFirst({
                        where: {
                            emailLogId: emailLog.id,
                            eventType: 'EMAIL_CLICK',
                            ipAddress: clientIp,
                            targetUrl: cleanTargetUrl,
                            createdAt: { gte: dedupeCutoff },
                        },
                        select: { id: true },
                    });

                    if (!recentDuplicate) {
                        const entityType = emailLog.estimateId
                            ? 'SALES_ESTIMATE'
                            : emailLog.quoteId
                            ? 'QUOTE'
                            : emailLog.invoiceId
                            ? 'SALES_INVOICE'
                            : 'EMAIL';
                        const entityId = emailLog.estimateId || emailLog.quoteId || emailLog.invoiceId || emailLog.id;

                        await prisma.$transaction([
                            prisma.documentTrackingEvent.create({
                                data: {
                                    eventType: 'EMAIL_CLICK',
                                    entityType,
                                    entityId,
                                    estimateId: emailLog.estimateId,
                                    quoteId: emailLog.quoteId,
                                    emailLogId: emailLog.id,
                                    customerId: emailLog.customerId,
                                    ipAddress: clientIp,
                                    userAgent: rawUa || null,
                                    os: ua.os,
                                    browser: ua.browser,
                                    deviceType: ua.deviceType,
                                    referer,
                                    targetUrl: cleanTargetUrl,
                                    isProxy: ua.isProxy,
                                },
                            }),
                            prisma.emailLog.update({
                                where: { id: emailLog.id },
                                data: {
                                    status: 'OPENED',
                                    openedAt: emailLog.openedAt || now,
                                    lastClickedAt: now,
                                    clickCount: { increment: 1 },
                                    lastIpAddress: clientIp,
                                    lastUserAgent: rawUa || null,
                                    lastOs: ua.os,
                                    lastBrowser: ua.browser,
                                    lastDevice: ua.deviceType,
                                },
                            }),
                        ]);

                        if (emailLog.senderId) {
                            await triggerPusherEvent(`user-${emailLog.senderId}`, 'new-notification', {
                                type: 'SILENT_REFRESH',
                            });
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Error tracking email click:', error);
        }
    }

    return NextResponse.redirect(safeRedirect);
}
