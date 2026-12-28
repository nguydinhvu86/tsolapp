import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';

export const dynamic = 'force-dynamic';

/**
 * Generates an official EMVCo / Napas 247 VietQR payload string (CRC-16/CCITT-FALSE)
 * as a zero-dependency local fallback if img.vietqr.io is unreachable.
 */
function tlv(id: string, value: string): string {
    const len = String(value.length).padStart(2, '0');
    return `${id}${len}${value}`;
}

function crc16CcittFalse(str: string): string {
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
        crc ^= str.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildLocalVietQrPayload(bankBin: string, accountNumber: string, amount?: string, addInfo?: string): string {
    const cleanBin = bankBin.replace(/\D/g, '');
    const cleanAccount = accountNumber.replace(/\s+/g, '');
    const numericAmount = amount ? String(Math.round(Number(amount))) : '';
    const hasAmount = numericAmount && Number(numericAmount) > 0;

    // Napas 247 Consumer Account Information (Tag 38)
    const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAccount);
    const merchantAccountInfo =
        tlv('00', 'A000000727') +
        tlv('01', beneficiary) +
        tlv('02', 'QRIBFTTA');

    let payload =
        tlv('00', '01') + // Payload Format Indicator
        tlv('01', hasAmount ? '12' : '11') + // 11 = static, 12 = dynamic
        tlv('38', merchantAccountInfo) +
        tlv('53', '704'); // VND currency

    if (hasAmount) {
        payload += tlv('54', numericAmount);
    }

    payload += tlv('58', 'VN');

    if (addInfo && addInfo.trim()) {
        const cleanMemo = addInfo
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .replace(/[^a-zA-Z0-9\s\-_./]/g, '')
            .trim()
            .slice(0, 50);
        if (cleanMemo) {
            payload += tlv('62', tlv('08', cleanMemo));
        }
    }

    const withCrcPrefix = `${payload}6304`;
    return `${withCrcPrefix}${crc16CcittFalse(withCrcPrefix)}`;
}

export async function GET(req: NextRequest) {
    const { searchParams } = req.nextUrl;
    const bankBin = (searchParams.get('bin') || '').trim();
    const accountNumber = (searchParams.get('account') || '').trim().replace(/\s+/g, '');
    const template = (searchParams.get('template') || 'qr_only').trim();
    const amount = (searchParams.get('amount') || '').trim();
    const addInfo = (searchParams.get('addInfo') || '').trim();
    const accountName = (searchParams.get('accountName') || '').trim();

    if (!bankBin || !accountNumber) {
        return NextResponse.json({ error: 'Missing bank bin or account number' }, { status: 400 });
    }

    const allowedTemplates = new Set(['qr_only', 'compact', 'compact2', 'print']);
    const safeTemplate = allowedTemplates.has(template) ? template : 'qr_only';

    const upstreamParams = new URLSearchParams();
    if (amount && Number(amount) > 0) {
        upstreamParams.set('amount', String(Math.round(Number(amount))));
    }
    if (addInfo) {
        upstreamParams.set('addInfo', addInfo.slice(0, 50));
    }
    if (accountName) {
        upstreamParams.set('accountName', accountName);
    }

    const qs = upstreamParams.toString();
    const upstreamUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(accountNumber)}-${safeTemplate}.png${qs ? `?${qs}` : ''}`;

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        const upstreamRes = await fetch(upstreamUrl, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'image/png,image/*,*/*',
                'User-Agent': 'TSOL-ERP-VietQR/1.0',
            },
            cache: 'force-cache',
        });
        clearTimeout(timeout);

        if (upstreamRes.ok) {
            const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
            // Only pass through raster PNG/JPEG/WEBP (html2canvas reliably renders raster PNG in PDFs, whereas SVG can fail)
            if (
                contentType.startsWith('image/png') ||
                contentType.startsWith('image/jpeg') ||
                contentType.startsWith('image/webp')
            ) {
                const arrayBuffer = await upstreamRes.arrayBuffer();
                return new NextResponse(Buffer.from(arrayBuffer), {
                    status: 200,
                    headers: {
                        'Content-Type': contentType,
                        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
                        'Access-Control-Allow-Origin': '*',
                    },
                });
            }
        }
    } catch {
        // Fall through to local Napas VietQR generator
    }

    // Fallback: generate official Napas VietQR PNG locally via qrcode
    try {
        const emvPayload = buildLocalVietQrPayload(bankBin, accountNumber, amount, addInfo);
        const pngBuffer = await QRCode.toBuffer(emvPayload, {
            type: 'png',
            width: 320,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#000000', light: '#ffffff' },
        });

        return new NextResponse(new Uint8Array(pngBuffer), {
            status: 200,
            headers: {
                'Content-Type': 'image/png',
                'Cache-Control': 'public, max-age=3600',
                'Access-Control-Allow-Origin': '*',
            },
        });
    } catch (err) {
        console.error('VietQR generation error:', err);
        return NextResponse.json({ error: 'Failed to generate VietQR image' }, { status: 500 });
    }
}
