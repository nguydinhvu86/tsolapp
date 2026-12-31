import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { canAccessPublicDoc } from '@/lib/public-access';
import { extractClientIp, parseUserAgent } from '@/lib/tracking';
import { checkRateLimit } from '@/lib/rate-limit';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { dispatchNotification } from '@/lib/notifications-internal';
import { triggerPusherEvent } from '@/lib/pusher-server';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    const clientIp = extractClientIp(request.headers);
    const rl = checkRateLimit(`public:track-view:${clientIp}`, 60, 60 * 1000);
    if (!rl.allowed) {
        return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
    }

    try {
        // Ignore logged-in internal staff viewing/testing documents
        const session = await getServerSession(authOptions).catch(() => null);
        const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
        if (isStaff) {
            return NextResponse.json({ ok: true, skipped: 'staff' });
        }

        const body = await request.json().catch(() => null);
        const entityType = typeof body?.entityType === 'string' ? body.entityType.trim().toUpperCase() : '';
        const entityId = typeof body?.entityId === 'string' ? body.entityId.trim() : '';
        const token = typeof body?.token === 'string' ? body.token.trim() : undefined;
        const targetUrl = typeof body?.targetUrl === 'string' ? body.targetUrl.slice(0, 1000) : null;
        const bodyReferer = typeof body?.referer === 'string' ? body.referer.slice(0, 500) : null;

        if (!entityId || (entityType !== 'SALES_ESTIMATE' && entityType !== 'QUOTE' && entityType !== 'SALES_INVOICE')) {
            return NextResponse.json({ ok: false, error: 'Invalid parameters' }, { status: 400 });
        }

        const rawUa = (request.headers.get('user-agent') || '').slice(0, 500);
        const referer = bodyReferer || (request.headers.get('referer') || '').slice(0, 500) || null;
        const ua = parseUserAgent(rawUa);

        if (ua.isPreviewBot) {
            return NextResponse.json({ ok: true, skipped: 'bot' });
        }

        let customerId: string | null = null;
        let customerName = 'Khách hàng';
        let docLabel = '';
        let detailLink = '';
        const notifyUserIds = new Set<string>();

        if (entityType === 'SALES_ESTIMATE') {
            const estimate = await prisma.salesEstimate.findUnique({
                where: { id: entityId },
                select: {
                    id: true,
                    code: true,
                    customerId: true,
                    creatorId: true,
                    salespersonId: true,
                    customer: { select: { name: true } },
                    lead: { select: { name: true, company: true } },
                    managers: { select: { id: true } },
                },
            });

            if (!estimate) {
                return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
            }

            const allowed = await canAccessPublicDoc({
                token,
                entityId: estimate.id,
                customerId: estimate.customerId,
            });
            if (!allowed) {
                return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
            }

            customerId = estimate.customerId;
            customerName = estimate.customer?.name || estimate.lead?.company || estimate.lead?.name || 'Khách hàng';
            docLabel = `Báo giá #${estimate.code}`;
            detailLink = `/sales/estimates/${estimate.id}`;
            if (estimate.creatorId) notifyUserIds.add(estimate.creatorId);
            if (estimate.salespersonId) notifyUserIds.add(estimate.salespersonId);
            estimate.managers?.forEach((m) => notifyUserIds.add(m.id));
        } else if (entityType === 'QUOTE') {
            const quote = await prisma.quote.findUnique({
                where: { id: entityId },
                select: {
                    id: true,
                    title: true,
                    customerId: true,
                    creatorId: true,
                    customer: { select: { name: true } },
                },
            });

            if (!quote) {
                return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
            }

            const allowed = await canAccessPublicDoc({
                token,
                entityId: quote.id,
                customerId: quote.customerId,
            });
            if (!allowed) {
                return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
            }

            customerId = quote.customerId;
            customerName = quote.customer?.name || 'Khách hàng';
            docLabel = `Báo giá "${quote.title}"`;
            detailLink = `/quotes/${quote.id}`;
            if (quote.creatorId) notifyUserIds.add(quote.creatorId);
        } else if (entityType === 'SALES_INVOICE') {
            const invoice = await prisma.salesInvoice.findUnique({
                where: { id: entityId },
                select: {
                    id: true,
                    code: true,
                    customerId: true,
                    creatorId: true,
                    salespersonId: true,
                    customer: { select: { name: true } },
                    managers: { select: { id: true } },
                },
            });

            if (!invoice) {
                return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
            }

            const allowed = await canAccessPublicDoc({
                token,
                entityId: invoice.id,
                customerId: invoice.customerId,
            });
            if (!allowed) {
                return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
            }

            customerId = invoice.customerId;
            customerName = invoice.customer?.name || 'Khách hàng';
            docLabel = `Hóa đơn #${invoice.code}`;
            detailLink = `/sales/invoices/${invoice.id}`;
            if (invoice.creatorId) notifyUserIds.add(invoice.creatorId);
            if (invoice.salespersonId) notifyUserIds.add(invoice.salespersonId);
            invoice.managers?.forEach((m) => notifyUserIds.add(m.id));
        }

        const now = new Date();
        // Deduplicate rapid reloads within 60 seconds from same IP + UA
        const dedupeCutoff = new Date(now.getTime() - 60 * 1000);
        const recentDuplicate = await prisma.documentTrackingEvent.findFirst({
            where: {
                entityType,
                entityId,
                eventType: 'LINK_VIEW',
                ipAddress: clientIp,
                userAgent: rawUa || null,
                createdAt: { gte: dedupeCutoff },
            },
            select: { id: true },
        });

        if (recentDuplicate) {
            return NextResponse.json({ ok: true, deduplicated: true });
        }

        // Check if we already sent a view notification within the last 10 minutes to avoid notification spam
        const notifyCooldownCutoff = new Date(now.getTime() - 10 * 60 * 1000);
        const recentViewForNotif = await prisma.documentTrackingEvent.findFirst({
            where: {
                entityType,
                entityId,
                eventType: 'LINK_VIEW',
                createdAt: { gte: notifyCooldownCutoff },
            },
            select: { id: true },
        });

        await prisma.documentTrackingEvent.create({
            data: {
                eventType: 'LINK_VIEW',
                entityType,
                entityId,
                estimateId: entityType === 'SALES_ESTIMATE' ? entityId : null,
                quoteId: entityType === 'QUOTE' ? entityId : null,
                invoiceId: entityType === 'SALES_INVOICE' ? entityId : null,
                customerId,
                ipAddress: clientIp,
                userAgent: rawUa || null,
                os: ua.os,
                browser: ua.browser,
                deviceType: ua.deviceType,
                referer,
                targetUrl,
                isProxy: ua.isProxy,
            },
        });

        const recipients = Array.from(notifyUserIds);
        if (recipients.length > 0) {
            await Promise.all(
                recipients.map(async (uid) => {
                    await triggerPusherEvent(`user-${uid}`, 'new-notification', { type: 'SILENT_REFRESH' });
                    if (!recentViewForNotif) {
                        await dispatchNotification(
                            uid,
                            `Khách vừa mở link ${docLabel}`,
                            `${customerName} đang xem ${docLabel} từ ${ua.summary} (IP: ${clientIp}).`,
                            'INFO',
                            detailLink
                        );
                    }
                })
            );
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Error tracking public document view:', error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}
