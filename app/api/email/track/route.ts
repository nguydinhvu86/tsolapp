import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { triggerPusherEvent } from '@/lib/pusher-server';
import { extractClientIp, parseUserAgent } from '@/lib/tracking';
import { checkRateLimit } from '@/lib/rate-limit';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { dispatchNotification } from '@/lib/notifications-internal';

export const dynamic = 'force-dynamic';

const TRANSPARENT_PIXEL = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
);

function pixelResponse() {
    return new NextResponse(TRANSPARENT_PIXEL, {
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
            'Surrogate-Control': 'no-store',
        },
    });
}

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const trackingId = searchParams.get('id');

    if (!trackingId) {
        return pixelResponse();
    }

    const clientIp = extractClientIp(request.headers);
    const rl = checkRateLimit(`email:track:${clientIp}`, 120, 60 * 1000);
    if (!rl.allowed) {
        return pixelResponse();
    }

    try {
        // Ignore opens triggered by logged-in internal staff previewing the ERP
        const session = await getServerSession(authOptions).catch(() => null);
        const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
        if (isStaff) {
            return pixelResponse();
        }

        const emailLog = await prisma.emailLog.findUnique({
            where: { trackingId },
            include: {
                estimate: { select: { id: true, code: true, creatorId: true, salespersonId: true } },
                quote: { select: { id: true, title: true, creatorId: true } },
            },
        });

        if (!emailLog) {
            return pixelResponse();
        }

        const rawUa = (request.headers.get('user-agent') || '').slice(0, 500);
        const referer = (request.headers.get('referer') || '').slice(0, 500) || null;
        const ua = parseUserAgent(rawUa);
        const now = new Date();

        // Deduplicate rapid duplicate pixel fetches within 30 seconds from same IP + UA
        const dedupeCutoff = new Date(now.getTime() - 30 * 1000);
        const recentDuplicate = await prisma.documentTrackingEvent.findFirst({
            where: {
                emailLogId: emailLog.id,
                eventType: 'EMAIL_OPEN',
                ipAddress: clientIp,
                userAgent: rawUa || null,
                createdAt: { gte: dedupeCutoff },
            },
            select: { id: true },
        });

        if (recentDuplicate) {
            return pixelResponse();
        }

        const entityType = emailLog.estimateId
            ? 'SALES_ESTIMATE'
            : emailLog.quoteId
            ? 'QUOTE'
            : emailLog.invoiceId
            ? 'SALES_INVOICE'
            : 'EMAIL';
        const entityId = emailLog.estimateId || emailLog.quoteId || emailLog.invoiceId || emailLog.id;

        const isFirstOpen = !emailLog.openedAt;

        await prisma.$transaction([
            prisma.documentTrackingEvent.create({
                data: {
                    eventType: 'EMAIL_OPEN',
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
                    isProxy: ua.isProxy,
                },
            }),
            prisma.emailLog.update({
                where: { id: emailLog.id },
                data: {
                    status: 'OPENED',
                    openedAt: emailLog.openedAt || now,
                    lastOpenedAt: now,
                    openCount: { increment: 1 },
                    lastIpAddress: clientIp,
                    lastUserAgent: rawUa || null,
                    lastOs: ua.os,
                    lastBrowser: ua.browser,
                    lastDevice: ua.deviceType,
                },
            }),
        ]);

        if (emailLog.senderId) {
            await triggerPusherEvent(`user-${emailLog.senderId}`, 'new-notification', { type: 'SILENT_REFRESH' });

            if (isFirstOpen && (emailLog.estimateId || emailLog.quoteId)) {
                const docLabel = emailLog.estimate
                    ? `Báo giá #${emailLog.estimate.code}`
                    : emailLog.quote
                    ? `Báo giá "${emailLog.quote.title}"`
                    : 'Email báo giá';
                const link = emailLog.estimateId
                    ? `/sales/estimates/${emailLog.estimateId}`
                    : emailLog.quoteId
                    ? `/quotes/${emailLog.quoteId}`
                    : null;

                await dispatchNotification(
                    emailLog.senderId,
                    `Khách vừa mở Email ${docLabel}`,
                    `${emailLog.toEmail} đã mở email từ ${ua.summary} (IP: ${clientIp}).`,
                    'INFO',
                    link
                );
            }
        }
    } catch (error) {
        console.error('Error tracking email open:', error);
    }

    return pixelResponse();
}
