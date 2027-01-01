/**
 * TSOL Website <-> CRM/ERP Realtime Connector SDK (TypeScript / Node.js / Next.js)
 * Zero external dependencies (uses Node.js built-in fetch + crypto).
 *
 * Configuration priority:
 *   1. Explicit constructor cfg
 *   2. Database SystemSetting (TSOL_WEB_BASE_URL, TSOL_BRIDGE_SECRET - decrypted via AES-256-GCM)
 *   3. Environment variables (TSOL_WEB_BASE_URL, TSOL_BRIDGE_SECRET)
 */

import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { decryptSensitive } from '@/lib/crypto';

export interface TsolBridgeConfig {
    baseUrl: string;
    bridgeSecret: string;
    timeoutMs?: number;
}

export interface TsolWebhookEnvelope<T = Record<string, unknown>> {
    event: 'chat.message.created' | 'chat.contact.identified' | 'visitor.intent.hot' | 'bridge.ping' | string;
    timestamp: string;
    source: string;
    reply_api: string | null;
    embed_url: string;
    data: T;
}

export interface TsolBridgeConfigStatus {
    configured: boolean;
    baseUrl: string;
    source: 'database' | 'env' | 'none';
}

export class TsolBridgeClient {
    private readonly baseUrl: string;
    private readonly secret: string;
    private readonly timeoutMs: number;

    constructor(cfg?: Partial<TsolBridgeConfig>) {
        this.baseUrl = (cfg?.baseUrl || process.env.TSOL_WEB_BASE_URL || 'https://tsol.vn').replace(/\/+$/, '');
        this.secret = (cfg?.bridgeSecret || process.env.TSOL_BRIDGE_SECRET || '').trim();
        this.timeoutMs = cfg?.timeoutMs ?? 8000;
        if (!this.secret) {
            throw new Error('TSOL_BRIDGE_SECRET is required');
        }
    }

    public getBaseUrl(): string {
        return this.baseUrl;
    }

    private async request<T>(method: 'GET' | 'POST', path: string, body?: Record<string, unknown>): Promise<T> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const res = await fetch(`${this.baseUrl}${path}`, {
                method,
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'X-TSOL-Bridge-Key': this.secret,
                },
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal,
                cache: 'no-store',
            });
            const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
            if (!res.ok) {
                throw new Error(data?.error || data?.message || `TSOL Bridge HTTP ${res.status}`);
            }
            return data as T;
        } finally {
            clearTimeout(timer);
        }
    }

    // ===== LIVE CHAT =====

    /** Lấy toàn bộ hộp thư chat, khách đang online (5 phút) và thống kê tổng quan */
    getInbox() {
        return this.request<Record<string, unknown>>('GET', '/api/bridge/livechat/inbox');
    }

    /** Lấy chi tiết 1 phiên chat + lịch sử hành vi + gợi ý sản phẩm */
    getSession(sessionId: number, opts?: { afterId?: number; markRead?: boolean }) {
        const qs = new URLSearchParams();
        if (opts?.afterId) qs.set('after_id', String(opts.afterId));
        if (opts?.markRead) qs.set('mark_read', '1');
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        return this.request<Record<string, unknown>>('GET', `/api/bridge/livechat/session/${sessionId}${suffix}`);
    }

    /** Gửi tin nhắn trả lời (tùy chọn kèm thẻ sản phẩm theo SKU) */
    replySession(sessionId: number, params: { agentName: string; message?: string; productSku?: string }) {
        return this.request<Record<string, unknown>>('POST', `/api/bridge/livechat/reply/${sessionId}`, {
            agent_name: params.agentName,
            message: params.message || '',
            product_sku: params.productSku || '',
        });
    }

    /** Chủ động nhắn tin cho khách đang online trên website */
    proactiveGreet(visitorId: number, params: { agentName: string; message: string }) {
        return this.request<Record<string, unknown>>('POST', `/api/bridge/livechat/proactive/${visitorId}`, {
            agent_name: params.agentName,
            message: params.message,
        });
    }

    /** Đẩy phiên chat thành Lead sang CRM */
    syncSessionToCrm(sessionId: number) {
        return this.request<Record<string, unknown>>('POST', `/api/bridge/livechat/sync-crm/${sessionId}`, {});
    }

    /** Đóng phiên chat */
    closeSession(sessionId: number) {
        return this.request<Record<string, unknown>>('POST', `/api/bridge/livechat/close/${sessionId}`, {});
    }

    // ===== VISITOR BEHAVIOR & COOKIE INTELLIGENCE =====

    /** Lấy danh sách hồ sơ hành vi khách hàng (all | online | hot | returning) */
    getVisitors(filter: 'all' | 'online' | 'hot' | 'returning' = 'all', limit = 50) {
        return this.request<Record<string, unknown>>(
            'GET',
            `/api/bridge/visitors?filter=${encodeURIComponent(filter)}&limit=${limit}`
        );
    }

    /** Lấy hồ sơ 360° & lịch sử xem trang/sản phẩm của 1 khách hàng */
    getVisitorDetail(visitorId: number, eventsLimit = 50) {
        return this.request<Record<string, unknown>>(
            'GET',
            `/api/bridge/visitors/${visitorId}?events_limit=${eventsLimit}`
        );
    }

    // ===== EMBED IFRAME & WEBHOOK SECURITY =====

    /** Tạo URL nhúng Live Chat + Hành vi vào iframe trên ERP (không cần đăng nhập lại) */
    buildEmbedUrl(opts?: { agentName?: string; sessionId?: number }): string {
        const token = crypto.createHmac('sha256', this.secret).update('tsol-erp-livechat-embed-v1').digest('hex');
        const qs = new URLSearchParams({ token });
        if (opts?.agentName) qs.set('agent', opts.agentName);
        if (opts?.sessionId) qs.set('session', String(opts.sessionId));
        return `${this.baseUrl}/admin/livechat/embed?${qs.toString()}`;
    }

    /** Xác thực chữ ký HMAC-SHA256 & chống Replay Attack (5 phút) cho Webhook gửi từ TSOL Web */
    verifyWebhook(rawBody: string, timestampHeader: string, signatureHeader: string, maxSkewSec = 300): boolean {
        const ts = Number(timestampHeader);
        if (!ts || Math.abs(Math.floor(Date.now() / 1000) - ts) > maxSkewSec) {
            return false;
        }
        const expected = 'sha256=' + crypto.createHmac('sha256', this.secret).update(`${timestampHeader}.${rawBody}`).digest('hex');
        const sigBuf = Buffer.from(signatureHeader || '', 'utf8');
        const expBuf = Buffer.from(expected, 'utf8');
        return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
    }
}

/**
 * Đọc cấu hình TSOL Bridge từ SystemSetting (DB) hoặc fallback sang biến môi trường (.env).
 */
export async function resolveTsolBridgeConfig(): Promise<{
    baseUrl: string;
    bridgeSecret: string;
    source: 'database' | 'env' | 'none';
}> {
    let dbBaseUrl = '';
    let dbSecret = '';

    try {
        const settings = await prisma.systemSetting.findMany({
            where: { key: { in: ['TSOL_WEB_BASE_URL', 'TSOL_BRIDGE_SECRET'] } },
        });
        for (const s of settings) {
            if (s.key === 'TSOL_WEB_BASE_URL' && s.value) {
                dbBaseUrl = s.value.trim();
            }
            if (s.key === 'TSOL_BRIDGE_SECRET' && s.value) {
                dbSecret = (decryptSensitive(s.value) || '').trim();
            }
        }
    } catch (err) {
        console.warn('[TSOL Bridge] Could not read SystemSetting, falling back to env:', err);
    }

    const envBaseUrl = (process.env.TSOL_WEB_BASE_URL || '').trim();
    const envSecret = (process.env.TSOL_BRIDGE_SECRET || '').trim();

    const baseUrl = (dbBaseUrl || envBaseUrl || 'https://tsol.vn').replace(/\/+$/, '');
    const bridgeSecret = dbSecret || envSecret;
    const source: 'database' | 'env' | 'none' = dbSecret ? 'database' : envSecret ? 'env' : 'none';

    return { baseUrl, bridgeSecret, source };
}

/**
 * Kiểm tra trạng thái cấu hình (an toàn để trả về UI, không bao giờ lộ secret).
 */
export async function getTsolBridgeConfigStatus(): Promise<TsolBridgeConfigStatus> {
    const cfg = await resolveTsolBridgeConfig();
    return {
        configured: Boolean(cfg.bridgeSecret),
        baseUrl: cfg.baseUrl,
        source: cfg.source,
    };
}

/**
 * Khởi tạo TsolBridgeClient từ cấu hình DB / ENV. Trả về null nếu chưa cấu hình khóa bí mật.
 */
export async function createTsolBridgeClient(timeoutMs = 8000): Promise<TsolBridgeClient | null> {
    const cfg = await resolveTsolBridgeConfig();
    if (!cfg.bridgeSecret) {
        return null;
    }
    return new TsolBridgeClient({
        baseUrl: cfg.baseUrl,
        bridgeSecret: cfg.bridgeSecret,
        timeoutMs,
    });
}
