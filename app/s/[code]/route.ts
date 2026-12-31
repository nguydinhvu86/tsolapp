import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { createSignedDocToken } from '@/lib/crypto';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractClientIp, parseUserAgent } from '@/lib/tracking';
import { resolvePublicShortLink, sanitizePublicTargetPath } from '@/lib/short-links';

export const dynamic = 'force-dynamic';

function getSafeAppOrigin(request: NextRequest): string {
    const configured = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
    if (configured) {
        try {
            return new URL(configured).origin;
        } catch {
            // Fall through to request origin
        }
    }
    return request.nextUrl.origin;
}

function renderStatusHtml(title: string, message: string, status: number): NextResponse {
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${title} | T-SOLUTION</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f2f6f4; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .card { max-width: 460px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px 28px; text-align: center; box-shadow: 0 10px 30px -12px rgba(15,23,42,0.12); }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #fef2f2; color: #b91c1c; font-size: 12px; font-weight: 700; margin-bottom: 14px; }
    h1 { margin: 0 0 10px 0; font-size: 20px; font-weight: 700; color: #0f172a; }
    p { margin: 0; font-size: 14px; line-height: 1.6; color: #475569; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Liên kết không khả dụng (${status})</div>
    <h1>${title}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;

    return new NextResponse(html, {
        status,
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
    });
}

export async function GET(
    request: NextRequest,
    context: { params: { code: string } }
) {
    const clientIp = extractClientIp(request.headers);
    const rl = checkRateLimit(`public:short-link:${clientIp}`, 120, 60 * 1000);
    if (!rl.allowed) {
        return NextResponse.json(
            { error: 'Too many requests' },
            {
                status: 429,
                headers: {
                    'Retry-After': String(rl.retryAfterSeconds),
                    'Cache-Control': 'no-store',
                },
            }
        );
    }

    const code = context?.params?.code || '';
    const resolved = await resolvePublicShortLink(code);

    if (resolved.status !== 'ok') {
        if (resolved.status === 'not_found') {
            return renderStatusHtml(
                'Liên kết không tồn tại',
                'Đường dẫn chứng từ bạn truy cập không đúng hoặc đã bị xóa. Vui lòng liên hệ nhân viên phụ trách để nhận liên kết mới.',
                404
            );
        }

        if (resolved.status === 'revoked') {
            return renderStatusHtml(
                'Liên kết đã bị thu hồi',
                'Liên kết chia sẻ này đã được thu hồi để bảo mật. Vui lòng liên hệ nhân viên phụ trách để nhận liên kết mới nhất.',
                410
            );
        }

        return renderStatusHtml(
            'Liên kết đã hết hạn',
            'Liên kết chứng từ đã quá thời hạn truy cập. Vui lòng liên hệ nhân viên phụ trách để được cấp lại liên kết mới.',
            410
        );
    }

    const { record } = resolved;

    let safeTargetPath: string;
    try {
        safeTargetPath = sanitizePublicTargetPath(record.targetPath);
    } catch {
        return renderStatusHtml(
            'Liên kết không hợp lệ',
            'Đích đến của liên kết không hợp lệ.',
            400
        );
    }

    // Mint a signed HMAC token bounded by the short link's remaining validity
    const remainingMs = Math.max(60 * 1000, record.expiresAt.getTime() - Date.now());
    const remainingDays = Math.max(1, Math.min(30, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))));
    const token = createSignedDocToken(record.docId, record.docType, remainingDays);

    const sep = safeTargetPath.includes('?') ? '&' : '?';
    const signedRelativePath = `${safeTargetPath}${sep}token=${encodeURIComponent(token)}`;
    const destinationUrl = new URL(signedRelativePath, getSafeAppOrigin(request));

    // Track short-link click count only for real external visitors (ignore preview bots & logged-in staff)
    const rawUa = (request.headers.get('user-agent') || '').slice(0, 500);
    const ua = parseUserAgent(rawUa);
    if (!ua.isPreviewBot) {
        const session = await getServerSession(authOptions).catch(() => null);
        const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
        if (!isStaff) {
            prisma.publicShortLink
                .update({
                    where: { id: record.id },
                    data: {
                        clickCount: { increment: 1 },
                        lastAccessedAt: new Date(),
                    },
                })
                .catch(() => {});
        }
    }

    return NextResponse.redirect(destinationUrl, {
        status: 302,
        headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
    });
}
