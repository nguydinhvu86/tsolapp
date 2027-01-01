/**
 * Webhook Receiver for TSOL Website Live Chat & Visitor Intelligence (inside.tsol.vn)
 * Endpoint: POST /api/webhooks/tsol-livechat
 *
 * Receives realtime events from TSOL Website (tsol.vn) with HMAC-SHA256 verification:
 * - chat.message.created     : Khách vừa gửi tin nhắn mới
 * - chat.contact.identified  : Khách vừa để lại Họ tên / SĐT / Công ty trong khung chat
 * - visitor.intent.hot       : Khách đạt điểm Intent >= 60 (xem nhiều sản phẩm/giải pháp)
 * - bridge.ping              : Kiểm tra kết nối từ Admin Website
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createTsolBridgeClient, TsolWebhookEnvelope } from '@/lib/tsolBridgeClient';
import { dispatchManyNotifications } from '@/lib/notifications-internal';
import { triggerPusherEvent } from '@/lib/pusher-server';

interface WebhookCustomer {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    company?: string | null;
}

function normalizeText(val: unknown): string {
    return typeof val === 'string' ? val.trim() : '';
}

function normalizeNeeds(val: unknown): string {
    if (Array.isArray(val)) {
        return val.map(v => String(v).trim()).filter(Boolean).join(', ');
    }
    if (typeof val === 'string') return val.trim();
    return '';
}

function mapIntentToTemperature(score: number, level?: string): 'HOT' | 'WARM' | 'COLD' {
    const upper = (level || '').toUpperCase();
    if (upper === 'HOT' || score >= 60) return 'HOT';
    if (upper === 'WARM' || score >= 30) return 'WARM';
    return 'COLD';
}

/**
 * Tìm danh sách nhân sự Sales / Admin đang hoạt động để nhận cảnh báo realtime từ Website.
 */
async function getSalesRecipientIds(): Promise<string[]> {
    const users = await prisma.user.findMany({
        where: { isActive: true },
        select: {
            id: true,
            role: true,
            permissions: true,
            permissionGroup: { select: { permissions: true } },
        },
    });

    const recipientIds: string[] = [];
    for (const u of users) {
        if (u.role === 'CUSTOMER') continue;
        if (u.role === 'ADMIN' || u.role === 'MANAGER' || u.role === 'DIRECTOR' || u.role === 'CEO') {
            recipientIds.push(u.id);
            continue;
        }
        try {
            const ownPerms: string[] = JSON.parse(u.permissions || '[]');
            const groupPerms: string[] = u.permissionGroup ? JSON.parse(u.permissionGroup.permissions || '[]') : [];
            const merged = new Set([...ownPerms, ...groupPerms]);
            if (
                merged.has('SALES_ESTIMATES_VIEW_ALL') ||
                merged.has('SALES_ESTIMATES_VIEW_OWN') ||
                merged.has('SALES_ESTIMATES_VIEW') ||
                merged.has('CUSTOMERS_VIEW_ALL') ||
                merged.has('CUSTOMERS_VIEW')
            ) {
                recipientIds.push(u.id);
            }
        } catch {
            // ignore malformed permissions JSON
        }
    }

    return recipientIds;
}

/**
 * Tạo mới hoặc cập nhật Lead trong CRM khi khách để lại thông tin trong Live Chat.
 */
async function upsertLeadFromLiveChat(data: Record<string, any>): Promise<{ leadId: string; isNew: boolean } | null> {
    const customer: WebhookCustomer = data.customer || {};
    const contactName = normalizeText(customer.name) || 'Khách Live Chat Website';
    const phone = normalizeText(customer.phone) || null;
    const email = normalizeText(customer.email) || null;
    const company = normalizeText(customer.company) || null;
    const needs = normalizeNeeds(data.detected_needs);
    const currentUrl = normalizeText(data.current_url);
    const sessionId = data.session_id ? String(data.session_id) : '';
    const visitorId = data.visitor_id ? String(data.visitor_id) : '';
    const intentScore = Math.max(0, Math.min(100, Number(data.intent_score) || 0));
    const temperature = mapIntentToTemperature(intentScore, normalizeText(data.intent_level));

    if (!phone && !email && !normalizeText(customer.name)) {
        return null;
    }

    const noteLines = [
        `[TSOL Website Live Chat]`,
        sessionId ? `- Phiên chat: #${sessionId}` : null,
        visitorId ? `- Visitor ID: #${visitorId}` : null,
        needs ? `- Nhu cầu phát hiện: ${needs}` : null,
        currentUrl ? `- Trang đang xem: ${currentUrl}` : null,
        intentScore > 0 ? `- Điểm Intent Website: ${intentScore}/100 (${temperature})` : null,
    ].filter(Boolean).join('\n');

    // Tìm Lead trùng theo SĐT hoặc Email để tránh tạo trùng
    const orFilters: any[] = [];
    if (phone) orFilters.push({ phone });
    if (email) orFilters.push({ email });

    const existingLead = orFilters.length > 0
        ? await prisma.lead.findFirst({
            where: { OR: orFilters },
            orderBy: { createdAt: 'desc' },
        })
        : null;

    const fallbackAdmin = await prisma.user.findFirst({
        where: { role: 'ADMIN', isActive: true },
        select: { id: true },
    });

    if (existingLead) {
        const updatedNotes = existingLead.notes
            ? `${existingLead.notes}\n\n${noteLines}`
            : noteLines;

        // Chỉ cập nhật email nếu chưa có lead khác dùng email này (unique constraint)
        let safeEmail = existingLead.email;
        if (!safeEmail && email) {
            const emailOwner = await prisma.lead.findUnique({ where: { email }, select: { id: true } });
            if (!emailOwner) safeEmail = email;
        }

        const updated = await prisma.lead.update({
            where: { id: existingLead.id },
            data: {
                contactName: existingLead.contactName || contactName,
                phone: existingLead.phone || phone,
                email: safeEmail,
                company: existingLead.company || company,
                notes: updatedNotes,
                score: Math.max(existingLead.score || 0, intentScore),
                temperature: temperature === 'HOT' ? 'HOT' : existingLead.temperature,
            },
        });

        if (fallbackAdmin) {
            await prisma.leadActivityLog.create({
                data: {
                    leadId: updated.id,
                    userId: fallbackAdmin.id,
                    action: 'CẬP_NHẬT_LIVECHAT',
                    details: `Cập nhật thông tin từ Live Chat Website${needs ? ` — Nhu cầu: ${needs}` : ''}`,
                },
            });
        }

        return { leadId: updated.id, isNew: false };
    }

    // Tạo mới Lead với mã LEAD-YYMM-XXXX
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `LEAD-${yy}${mm}-`;

    // Kiểm tra email unique trước khi tạo
    let safeNewEmail = email;
    if (safeNewEmail) {
        const emailOwner = await prisma.lead.findUnique({ where: { email: safeNewEmail }, select: { id: true } });
        if (emailOwner) safeNewEmail = null;
    }

    const created = await prisma.$transaction(async (tx) => {
        const lastLead = await tx.lead.findFirst({
            where: { code: { startsWith: prefix } },
            orderBy: { code: 'desc' },
        });
        let nextSeq = '0001';
        if (lastLead?.code) {
            const parts = lastLead.code.split('-');
            if (parts.length === 3) {
                const parsed = parseInt(parts[2], 10);
                if (!isNaN(parsed)) {
                    nextSeq = String(parsed + 1).padStart(4, '0');
                }
            }
        }
        const finalCode = `${prefix}${nextSeq}`;
        const leadTitle = company
            ? `${company} — ${contactName} (Live Chat)`
            : `Live Chat: ${contactName}${phone ? ` (${phone})` : ''}`;

        return tx.lead.create({
            data: {
                code: finalCode,
                name: leadTitle,
                contactName,
                phone,
                email: safeNewEmail,
                company,
                source: 'Website Live Chat',
                status: 'NEW',
                score: intentScore,
                temperature,
                notes: noteLines,
            },
        });
    });

    if (fallbackAdmin) {
        await prisma.leadActivityLog.create({
            data: {
                leadId: created.id,
                userId: fallbackAdmin.id,
                action: 'TẠO_MỚI',
                details: `Tự động tạo từ TSOL Website Live Chat${sessionId ? ` (Phiên #${sessionId})` : ''}`,
            },
        });
    }

    return { leadId: created.id, isNew: true };
}

export async function POST(req: NextRequest) {
    try {
        const client = await createTsolBridgeClient();
        if (!client) {
            return NextResponse.json(
                { ok: false, error: 'TSOL_BRIDGE_SECRET is not configured on ERP' },
                { status: 503 }
            );
        }

        const rawBody = await req.text();
        const timestamp = req.headers.get('x-tsol-timestamp') || '';
        const signature = req.headers.get('x-tsol-signature') || '';
        const eventHeader = req.headers.get('x-tsol-event') || '';

        if (!client.verifyWebhook(rawBody, timestamp, signature)) {
            return NextResponse.json(
                { ok: false, error: 'Invalid HMAC signature or expired timestamp' },
                { status: 401 }
            );
        }

        let envelope: TsolWebhookEnvelope<Record<string, any>>;
        try {
            envelope = JSON.parse(rawBody);
        } catch {
            return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
        }

        const eventName = eventHeader || envelope.event || '';
        const d = envelope.data || {};

        switch (eventName) {
            case 'bridge.ping':
                return NextResponse.json({
                    ok: true,
                    pong: true,
                    received_at: new Date().toISOString(),
                });

            case 'chat.message.created': {
                const customer: WebhookCustomer = d.customer || {};
                const senderName = normalizeText(customer.name) || normalizeText(customer.phone) || `Khách #${d.visitor_id || d.session_id || ''}`;
                const msgPreview = normalizeText(typeof d.message === 'string' ? d.message : d.message?.content || d.message?.text).slice(0, 140);
                const sessionId = d.session_id ? String(d.session_id) : '';
                const intentScore = Number(d.intent_score) || 0;
                const link = sessionId ? `/livechat?session=${encodeURIComponent(sessionId)}` : '/livechat';

                const recipientIds = await getSalesRecipientIds();
                if (recipientIds.length > 0) {
                    await dispatchManyNotifications(
                        recipientIds.map((userId) => ({
                            userId,
                            title: `💬 Live Chat mới từ ${senderName}`,
                            message: msgPreview
                                ? `${msgPreview}${intentScore >= 60 ? ` 🔥 (Intent ${intentScore})` : ''}`
                                : `Khách hàng vừa gửi tin nhắn trên website tsol.vn`,
                            type: intentScore >= 60 ? 'WARNING' : 'INFO',
                            link,
                        }))
                    );
                }

                await triggerPusherEvent('tsol-livechat', 'chat.message.created', {
                    sessionId: d.session_id,
                    visitorId: d.visitor_id,
                    senderName,
                    message: msgPreview,
                    intentScore,
                    receivedAt: new Date().toISOString(),
                });
                break;
            }

            case 'chat.contact.identified': {
                const customer: WebhookCustomer = d.customer || {};
                const leadResult = await upsertLeadFromLiveChat(d);
                const senderName = normalizeText(customer.name) || normalizeText(customer.phone) || 'Khách Website';
                const phoneText = normalizeText(customer.phone);
                const needsText = normalizeNeeds(d.detected_needs);
                const link = leadResult ? `/sales/leads/${leadResult.leadId}` : '/livechat';

                const recipientIds = await getSalesRecipientIds();
                if (recipientIds.length > 0) {
                    await dispatchManyNotifications(
                        recipientIds.map((userId) => ({
                            userId,
                            title: leadResult?.isNew
                                ? `🎯 Lead mới từ Live Chat: ${senderName}`
                                : `🎯 Khách Live Chat để lại liên hệ: ${senderName}`,
                            message: [
                                phoneText ? `SĐT: ${phoneText}` : null,
                                needsText ? `Nhu cầu: ${needsText}` : null,
                            ].filter(Boolean).join(' • ') || 'Khách hàng vừa cung cấp thông tin liên hệ trên website.',
                            type: 'SUCCESS',
                            link,
                        }))
                    );
                }

                await triggerPusherEvent('tsol-livechat', 'chat.contact.identified', {
                    leadId: leadResult?.leadId || null,
                    isNew: leadResult?.isNew || false,
                    sessionId: d.session_id,
                    visitorId: d.visitor_id,
                    customer,
                });
                break;
            }

            case 'visitor.intent.hot': {
                const visitorId = d.visitor_id ? String(d.visitor_id) : '';
                const needsText = normalizeNeeds(d.detected_needs);
                const currentUrl = normalizeText(d.current_url);
                const intentScore = Number(d.intent_score) || 60;
                const link = visitorId
                    ? `/livechat?tab=visitors&visitor=${encodeURIComponent(visitorId)}`
                    : '/livechat?tab=visitors';

                const recipientIds = await getSalesRecipientIds();
                if (recipientIds.length > 0) {
                    await dispatchManyNotifications(
                        recipientIds.map((userId) => ({
                            userId,
                            title: `🔥 Khách hàng NÓNG đang online trên website (Intent ${intentScore})`,
                            message: [
                                needsText ? `Quan tâm: ${needsText}` : null,
                                currentUrl ? `Đang xem: ${currentUrl}` : null,
                            ].filter(Boolean).join(' • ') || `Visitor #${visitorId} đang xem nhiều sản phẩm/giải pháp trên tsol.vn.`,
                            type: 'WARNING',
                            link,
                        }))
                    );
                }

                await triggerPusherEvent('tsol-livechat', 'visitor.intent.hot', {
                    visitorId: d.visitor_id,
                    intentScore,
                    detectedNeeds: d.detected_needs,
                    currentUrl,
                });
                break;
            }

            default:
                console.log('[TSOL LiveChat Webhook] Unhandled event:', eventName);
        }

        // Luôn trả HTTP 200 nhanh để không làm chậm trải nghiệm khách trên website
        return NextResponse.json({ ok: true, event: eventName });
    } catch (error: any) {
        console.error('[TSOL LiveChat Webhook] Error:', error);
        return NextResponse.json(
            { ok: false, error: error?.message || 'Internal Server Error' },
            { status: 500 }
        );
    }
}
