import dns from 'dns/promises';
import net from 'net';
import * as cheerio from 'cheerio';
import { prisma } from './prisma';

export interface LinkPreviewData {
    url: string;
    title: string;
    description?: string | null;
    image?: string | null;
    siteName?: string | null;
    domain: string;
    isInternal?: boolean;
    badge?: string | null;
}

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<>"'`]+/i;

export function extractFirstUrlFromText(text?: string | null): string | null {
    if (!text) return null;
    const match = text.match(URL_EXTRACT_REGEX);
    if (!match) return null;
    // Strip trailing punctuation like .,;!?)]
    return match[0].replace(/[.,;!?)\]]+$/, '');
}

function isPrivateOrReservedIp(ip: string): boolean {
    if (net.isIPv4(ip)) {
        const parts = ip.split('.').map(Number);
        if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
        const [a, b] = parts;
        if (a === 0 || a === 10 || a === 127) return true;
        if (a === 169 && b === 254) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
        if (a >= 224) return true;
        return false;
    }
    if (net.isIPv6(ip)) {
        const lower = ip.toLowerCase();
        if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
            return true;
        }
        if (lower.startsWith('::ffff:')) {
            return isPrivateOrReservedIp(lower.replace('::ffff:', ''));
        }
        return false;
    }
    return true;
}

function isInternalAppOrigin(urlObj: URL): boolean {
    const host = urlObj.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
        return true;
    }
    const configuredUrls = [process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_APP_URL].filter(Boolean) as string[];
    for (const raw of configuredUrls) {
        try {
            const parsed = new URL(raw);
            if (parsed.hostname.toLowerCase() === host) {
                return true;
            }
        } catch {
            // ignore invalid env URL
        }
    }
    return false;
}

function formatVndCompact(amount?: number | null): string {
    return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
    }).format(Math.round(amount || 0));
}

function resolveAbsoluteUrl(maybeRelative: string | undefined | null, base: URL): string | null {
    if (!maybeRelative) return null;
    const trimmed = maybeRelative.trim();
    if (!trimmed) return null;
    try {
        const resolved = new URL(trimmed, base);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
            return resolved.toString();
        }
    } catch {
        // ignore invalid image URL
    }
    return null;
}

/**
 * Resolves internal ERP routes directly via Prisma (authenticated staff caller only)
 * so sharing links like /leaderboard?postId=..., /sales/estimates/..., /customers/...
 * produces crisp, instant rich cards without hitting /login redirects.
 */
async function resolveInternalErpPreview(urlObj: URL): Promise<LinkPreviewData | null> {
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
    const domain = urlObj.host;

    try {
        // 1. /leaderboard?postId=...
        if (pathname === '/leaderboard') {
            const postId = urlObj.searchParams.get('postId');
            if (postId) {
                const post = await prisma.leaderboardPost.findUnique({
                    where: { id: postId },
                    select: {
                        id: true,
                        content: true,
                        images: true,
                        type: true,
                        author: { select: { name: true, avatar: true } },
                    },
                });
                if (post) {
                    let firstImg: string | null = null;
                    if (post.images) {
                        try {
                            const arr = JSON.parse(post.images);
                            if (Array.isArray(arr) && arr[0]) firstImg = arr[0];
                        } catch {
                            if (typeof post.images === 'string' && post.images.startsWith('/')) firstImg = post.images;
                        }
                    }
                    const cleanText = (post.content || '').replace(/\s+/g, ' ').trim();
                    const snippet = cleanText.length > 160 ? cleanText.slice(0, 160) + '...' : cleanText;
                    return {
                        url: urlObj.toString(),
                        title: `Bài viết của ${post.author?.name || 'Thành viên'} trên Mạng Nội Bộ`,
                        description: snippet || 'Xem bài viết và thảo luận trên Mạng Nội Bộ & Vinh Danh.',
                        image: firstImg || post.author?.avatar || null,
                        siteName: 'Mạng Nội Bộ TSOL',
                        domain,
                        isInternal: true,
                        badge: post.type === 'ACHIEVEMENT_ANNOUNCEMENT' ? 'Vinh danh' : 'Bài viết nội bộ',
                    };
                }
            }
            return {
                url: urlObj.toString(),
                title: 'Mạng Nội Bộ & Bảng Vinh Danh TSOL',
                description: 'Không gian trao đổi chung, chia sẻ kinh nghiệm và tôn vinh đồng đội.',
                image: null,
                siteName: 'T-SOLUTION ERP',
                domain,
                isInternal: true,
                badge: 'Nội bộ',
            };
        }

        // 2. Sales Estimate (/sales/estimates/[id] or /public/sales/estimate/[id])
        const estMatch = pathname.match(/^\/(?:public\/)?sales\/estimates?\/([^/]+)$/);
        if (estMatch) {
            const est = await prisma.salesEstimate.findUnique({
                where: { id: estMatch[1] },
                select: {
                    code: true,
                    status: true,
                    totalAmount: true,
                    customer: { select: { name: true } },
                    lead: { select: { name: true, company: true } },
                },
            });
            if (est) {
                const target = est.customer?.name || est.lead?.company || est.lead?.name || 'Khách hàng';
                return {
                    url: urlObj.toString(),
                    title: `Báo Giá #${est.code} — ${target}`,
                    description: `Tổng giá trị: ${formatVndCompact(est.totalAmount)} • Trạng thái: ${est.status}`,
                    image: null,
                    siteName: 'Báo Giá Kinh Doanh',
                    domain,
                    isInternal: true,
                    badge: 'Báo giá',
                };
            }
        }

        // 3. Sales Invoice (/sales/invoices/[id] or /public/sales/invoice/[id])
        const invMatch = pathname.match(/^\/(?:public\/)?sales\/invoices?\/([^/]+)$/);
        if (invMatch) {
            const inv = await prisma.salesInvoice.findUnique({
                where: { id: invMatch[1] },
                select: {
                    code: true,
                    status: true,
                    totalAmount: true,
                    customer: { select: { name: true } },
                },
            });
            if (inv) {
                return {
                    url: urlObj.toString(),
                    title: `Hóa Đơn #${inv.code} — ${inv.customer?.name || 'Khách hàng'}`,
                    description: `Tổng tiền: ${formatVndCompact(inv.totalAmount)} • Trạng thái: ${inv.status}`,
                    image: null,
                    siteName: 'Hóa Đơn Bán Hàng',
                    domain,
                    isInternal: true,
                    badge: 'Hóa đơn',
                };
            }
        }

        // 4. Sales Order (/sales/orders/[id] or /public/sales/order/[id])
        const ordMatch = pathname.match(/^\/(?:public\/)?sales\/orders?\/([^/]+)$/);
        if (ordMatch) {
            const ord = await prisma.salesOrder.findUnique({
                where: { id: ordMatch[1] },
                select: {
                    code: true,
                    status: true,
                    totalAmount: true,
                    customer: { select: { name: true } },
                },
            });
            if (ord) {
                return {
                    url: urlObj.toString(),
                    title: `Đơn Đặt Hàng #${ord.code} — ${ord.customer?.name || 'Khách hàng'}`,
                    description: `Giá trị đơn: ${formatVndCompact(ord.totalAmount)} • Trạng thái: ${ord.status}`,
                    image: null,
                    siteName: 'Đơn Đặt Hàng',
                    domain,
                    isInternal: true,
                    badge: 'Đơn hàng',
                };
            }
        }

        // 5. Quote (/quotes/[id] or /public/quotes/[id])
        const quoteMatch = pathname.match(/^\/(?:public\/)?quotes\/([^/]+)$/);
        if (quoteMatch) {
            const q = await prisma.quote.findUnique({
                where: { id: quoteMatch[1] },
                select: {
                    title: true,
                    status: true,
                    customer: { select: { name: true } },
                },
            });
            if (q) {
                return {
                    url: urlObj.toString(),
                    title: q.title,
                    description: `Khách hàng: ${q.customer?.name || '—'} • Trạng thái: ${q.status}`,
                    image: null,
                    siteName: 'Báo Giá Văn Bản',
                    domain,
                    isInternal: true,
                    badge: 'Báo giá',
                };
            }
        }

        // 6. Customer (/customers/[id])
        const custMatch = pathname.match(/^\/customers\/([^/]+)$/);
        if (custMatch) {
            const cust = await prisma.customer.findUnique({
                where: { id: custMatch[1] },
                select: { name: true, phone: true, address: true },
            });
            if (cust) {
                return {
                    url: urlObj.toString(),
                    title: cust.name,
                    description: [cust.phone, cust.address].filter(Boolean).join(' • ') || 'Hồ sơ khách hàng trên hệ thống ERP',
                    image: null,
                    siteName: 'Hồ Sơ Khách Hàng',
                    domain,
                    isInternal: true,
                    badge: 'Khách hàng',
                };
            }
        }

        // 7. E-Catalog (/ecatalogs/[id] or /public/ecatalog/[id])
        const ecatMatch = pathname.match(/^\/(?:public\/)?ecatalogs?\/([^/]+)$/);
        if (ecatMatch) {
            const ecat = await prisma.ecatalog.findFirst({
                where: { OR: [{ id: ecatMatch[1] }, { code: ecatMatch[1] }] },
                select: { name: true, description: true, coverImage: true },
            });
            if (ecat) {
                return {
                    url: urlObj.toString(),
                    title: ecat.name,
                    description: ecat.description || 'E-Catalog sản phẩm trực tuyến',
                    image: ecat.coverImage || null,
                    siteName: 'E-Catalog TSOL',
                    domain,
                    isInternal: true,
                    badge: 'E-Catalog',
                };
            }
        }

        // 8. Tasks (/tasks/[id])
        const taskMatch = pathname.match(/^\/tasks\/([^/]+)$/);
        if (taskMatch) {
            const task = await prisma.task.findUnique({
                where: { id: taskMatch[1] },
                select: { title: true, status: true, priority: true },
            });
            if (task) {
                return {
                    url: urlObj.toString(),
                    title: task.title,
                    description: `Trạng thái: ${task.status} • Ưu tiên: ${task.priority}`,
                    image: null,
                    siteName: 'Quản Lý Công Việc',
                    domain,
                    isInternal: true,
                    badge: 'Công việc',
                };
            }
        }

        // Generic internal fallback
        return {
            url: urlObj.toString(),
            title: `Liên kết nội bộ: ${pathname}`,
            description: 'Mở trang trực tiếp trong hệ thống quản trị T-SOLUTION ERP.',
            image: null,
            siteName: 'T-SOLUTION ERP',
            domain,
            isInternal: true,
            badge: 'Nội bộ',
        };
    } catch (err) {
        console.warn('resolveInternalErpPreview error:', err);
        return null;
    }
}

function extractYouTubeVideoId(urlObj: URL): string | null {
    const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
        const id = urlObj.pathname.replace(/^\//, '').split('/')[0];
        return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
        const v = urlObj.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
        const shorts = urlObj.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/);
        if (shorts) return shorts[1];
    }
    return null;
}

/**
 * Fetches rich link metadata (title, description, og:image, siteName) for any URL.
 * Handles internal ERP URLs directly via Prisma and external URLs with strict SSRF checks.
 */
export async function resolveLinkPreview(rawUrl: string): Promise<LinkPreviewData | null> {
    if (!rawUrl || typeof rawUrl !== 'string') return null;

    let urlObj: URL;
    try {
        urlObj = new URL(rawUrl.trim());
    } catch {
        return null;
    }

    if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
        return null;
    }

    // 1. Internal ERP URL -> resolve safely via Prisma without external HTTP fetch
    if (isInternalAppOrigin(urlObj)) {
        return resolveInternalErpPreview(urlObj);
    }

    // 2. External URL -> Strict SSRF DNS guard
    try {
        const addresses = await dns.lookup(urlObj.hostname, { all: true });
        if (!addresses || addresses.length === 0) return null;
        if (addresses.some((a) => isPrivateOrReservedIp(a.address))) {
            return null;
        }
    } catch {
        return null;
    }

    const domain = urlObj.hostname.replace(/^www\./i, '');
    const ytId = extractYouTubeVideoId(urlObj);

    // 2.5. Fast-path for YouTube via official lightweight oEmbed JSON (avoids >150KB YouTube HTML head)
    if (ytId) {
        try {
            const ytCtrl = new AbortController();
            const ytTimeout = setTimeout(() => ytCtrl.abort(), 3500);
            const oembedRes = await fetch(
                `https://www.youtube.com/oembed?url=${encodeURIComponent(urlObj.toString())}&format=json`,
                { signal: ytCtrl.signal }
            );
            clearTimeout(ytTimeout);
            if (oembedRes.ok) {
                const ytData = (await oembedRes.json()) as {
                    title?: string;
                    author_name?: string;
                    thumbnail_url?: string;
                };
                if (ytData.title) {
                    return {
                        url: urlObj.toString(),
                        title: ytData.title.slice(0, 200),
                        description: ytData.author_name ? `Kênh YouTube: ${ytData.author_name}` : 'Xem video trên YouTube',
                        image: ytData.thumbnail_url || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
                        siteName: 'YouTube',
                        domain: 'youtube.com',
                        isInternal: false,
                        badge: 'YouTube',
                    };
                }
            }
        } catch {
            // Fall through to normal HTML fetch + hqdefault fallback
        }
    }

    // 3. Fetch up to 256KB of HTML with 4s timeout
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);

        const res = await fetch(urlObj.toString(), {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; TSOLPreviewBot/1.0; +https://inside.tsol.vn)',
                Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
            },
        });
        clearTimeout(timeout);

        // Verify final redirected host isn't private either
        const finalUrl = new URL(res.url || urlObj.toString());
        if (finalUrl.hostname !== urlObj.hostname) {
            const redirectAddrs = await dns.lookup(finalUrl.hostname, { all: true }).catch(() => []);
            if (redirectAddrs.some((a) => isPrivateOrReservedIp(a.address))) {
                return null;
            }
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !contentType.includes('text/html')) {
            if (ytId) {
                return {
                    url: urlObj.toString(),
                    title: 'Video YouTube',
                    description: urlObj.toString(),
                    image: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
                    siteName: 'YouTube',
                    domain: 'youtube.com',
                };
            }
            return null;
        }

        // Stream-read capped at 256 KB so huge pages don't waste memory
        const reader = res.body?.getReader();
        let html = '';
        if (reader) {
            const decoder = new TextDecoder('utf-8');
            let bytesRead = 0;
            const MAX_BYTES = 256 * 1024;
            while (bytesRead < MAX_BYTES) {
                const { done, value } = await reader.read();
                if (done || !value) break;
                bytesRead += value.byteLength;
                html += decoder.decode(value, { stream: true });
                if (html.toLowerCase().includes('</head>')) break;
            }
            reader.cancel().catch(() => {});
        } else {
            html = (await res.text()).slice(0, 256 * 1024);
        }

        const $ = cheerio.load(html);
        const getMeta = (selector: string) => $(selector).attr('content')?.trim() || '';

        const title =
            getMeta('meta[property="og:title"]') ||
            getMeta('meta[name="twitter:title"]') ||
            $('title').first().text().trim() ||
            domain;

        const description =
            getMeta('meta[property="og:description"]') ||
            getMeta('meta[name="twitter:description"]') ||
            getMeta('meta[name="description"]') ||
            null;

        const rawImage =
            getMeta('meta[property="og:image"]') ||
            getMeta('meta[property="og:image:secure_url"]') ||
            getMeta('meta[name="twitter:image"]') ||
            (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');

        const image = resolveAbsoluteUrl(rawImage, finalUrl);
        const siteName = getMeta('meta[property="og:site_name"]') || domain;

        return {
            url: urlObj.toString(),
            title: title.slice(0, 200),
            description: description ? description.slice(0, 300) : null,
            image,
            siteName: siteName.slice(0, 80),
            domain,
            isInternal: false,
        };
    } catch {
        if (ytId) {
            return {
                url: urlObj.toString(),
                title: 'Video YouTube',
                description: urlObj.toString(),
                image: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
                siteName: 'YouTube',
                domain: 'youtube.com',
            };
        }
        return null;
    }
}
