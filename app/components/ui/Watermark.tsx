import React from 'react';

interface WatermarkProps {
    settings?: Record<string, string>;
    documentType?: string;
}

export function Watermark({ settings, documentType }: WatermarkProps) {
    if (!settings) return null;
    if (settings.WATERMARK_ENABLED !== 'true') return null;

    let allowedDocs: string[] = [];
    try {
        if (settings.WATERMARK_DOCUMENTS) {
            allowedDocs = JSON.parse(settings.WATERMARK_DOCUMENTS);
        }
    } catch (error) {
        console.error("Failed to parse WATERMARK_DOCUMENTS", error);
    }

    if (!Array.isArray(allowedDocs)) {
        allowedDocs = [];
    }

    // Kiểm tra tài liệu có nằm trong danh sách cho phép hay không
    if (documentType) {
        const isAllowed = allowedDocs.includes(documentType) || 
            (documentType === 'SERIAL_HANDOVER' && (allowedDocs.includes('SERIAL_HANDOVER') || allowedDocs.includes('HANDOVER'))) ||
            (documentType === 'SALES_ESTIMATE' && (allowedDocs.includes('SALES_ESTIMATE') || allowedDocs.includes('QUOTE')));

        if (!isAllowed) {
            return null;
        }
    } else {
        // Nếu không truyền loại chứng từ nhưng hệ thống có cấu hình danh sách hạn chế
        if (allowedDocs.length > 0) {
            return null;
        }
    }

    const escapeXml = (str: string): string =>
        str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

    const sanitizeColor = (rawColor: string): string => {
        const trimmed = rawColor.trim();
        if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
        if (/^(?:rgb|rgba)\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/.test(trimmed)) {
            return trimmed;
        }
        return '#000000';
    };

    const sanitizeImageUrl = (rawUrl: string): string => {
        const trimmed = rawUrl.trim();
        if (!trimmed) return '';
        const isAllowedPrefix =
            (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
            /^https?:\/\//i.test(trimmed);
        if (!isAllowedPrefix) return '';
        return trimmed.replace(/[\\'"()\r\n]/g, (ch) => encodeURIComponent(ch));
    };

    const type = settings.WATERMARK_TYPE || 'TEXT';
    const text = settings.WATERMARK_TEXT || 'BẢN SAO';
    const safeText = escapeXml(text);
    const safeImageUrl = sanitizeImageUrl(settings.WATERMARK_IMAGE_URL || '');
    const parsedOpacity = parseFloat(settings.WATERMARK_OPACITY || '0.1');
    const opacity = Number.isFinite(parsedOpacity) ? Math.min(1, Math.max(0, parsedOpacity)) : 0.1;
    const parsedRotation = parseInt(settings.WATERMARK_ROTATION || '-45', 10);
    const rotation = Number.isFinite(parsedRotation) ? parsedRotation : -45;
    const safeColor = escapeXml(sanitizeColor(settings.WATERMARK_COLOR || '#000000'));
    const parsedSize = parseInt(settings.WATERMARK_SIZE || '150', 10);
    const size = Number.isFinite(parsedSize) && parsedSize > 0 ? Math.min(parsedSize, 1000) : 150;

    let backgroundStyle = {};

    if (type === 'TEXT') {
        const svgBoxSize = Math.max(size * 2, text.length * size * 0.7);
        const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgBoxSize}" height="${svgBoxSize}">
            <rect width="100%" height="100%" fill="none"/>
            <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="${size}px" font-weight="bold" fill="${safeColor}" opacity="${opacity}" transform="rotate(${rotation}, ${svgBoxSize / 2}, ${svgBoxSize / 2})">${safeText}</text>
        </svg>`;
        const isLarge = svgBoxSize > 400;
        backgroundStyle = {
            backgroundImage: `url("data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svgString)}")`,
            backgroundRepeat: isLarge ? 'no-repeat' : 'space',
            backgroundPosition: 'center center',
            backgroundSize: isLarge ? 'contain' : `${svgBoxSize}px`
        };
    } else if (type === 'IMAGE' && safeImageUrl) {
        backgroundStyle = {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage: `url('${safeImageUrl}')`,
            backgroundRepeat: 'space',
            backgroundSize: `${size}px`,
            backgroundPosition: 'center center',
            opacity: opacity,
            transform: `rotate(${rotation}deg)`,
            pointerEvents: 'none' as any
        };
        // Using an inner div for image rotation so we don't rotate the full container
        return (
            <div style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                pointerEvents: 'none',
                zIndex: 1,
                overflow: 'hidden',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact'
            }}>
                <div style={backgroundStyle as any}></div>
            </div>
        );
    }

    return (
        <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            pointerEvents: 'none',
            zIndex: 1,
            overflow: 'hidden',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
            ...backgroundStyle
        }} />
    );
}
