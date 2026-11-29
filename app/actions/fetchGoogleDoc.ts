'use server';

import * as cheerio from 'cheerio';
import { requireStaffSession } from '@/lib/permissions';
import { sanitizeServerHtml } from '@/lib/sanitize-server';

function sanitizeCssStyleBlock(rawCss: string | null): string {
    if (!rawCss) return '';
    return rawCss
        .replace(/<\s*\/\s*style[^>]*>/gi, '')
        .replace(/<\s*\/\s*style/gi, '')
        .replace(/</g, '')
        .replace(/@import[^;]*;/gi, '')
        .replace(/expression\s*\([^)]*\)/gi, '')
        .replace(/behavior\s*:[^;]*/gi, '')
        .replace(/-moz-binding\s*:[^;]*/gi, '')
        .replace(/javascript\s*:/gi, '')
        .replace(/vbscript\s*:/gi, '')
        .replace(/url\s*\([^)]*\)/gi, '');
}

export async function fetchGoogleDocHTML(url: string): Promise<{ success: boolean; html?: string; error?: string }> {
    try {
        await requireStaffSession();
        // 1. Validate and extract Document ID
        // Expected formats:
        // https://docs.google.com/document/d/1ABC123.../edit
        // https://docs.google.com/document/d/1ABC123.../view
        const match = url.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
        if (!match || !match[1]) {
            return {
                success: false,
                error: 'Link Google Docs không hợp lệ. Vui lòng đảm bảo link có định dạng hợp lệ (có chứa /document/d/...)'
            };
        }

        const docId = match[1];

        // 2. Construct the export URL
        // We export as html to get the raw document structure and formatting
        const exportUrl = `https://docs.google.com/document/d/${docId}/export?format=html`;

        // 3. Fetch from Google
        const response = await fetch(exportUrl, {
            method: 'GET',
            headers: {
                // Mimic a standard browser to avoid basic blocks if any, though public exports shouldn't strictly require it
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            },
            // We shouldn't cache this strictly if users are updating docs frequently, but revalidate is okay
            next: { revalidate: 0 }
        });

        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                return {
                    success: false,
                    error: 'Không thể truy cập tài liệu. Vui lòng đảm bảo bạn đã bật quyền "Bất kỳ ai có liên kết đều có thể xem" trong cài đặt Chia sẻ của Google Docs.'
                };
            }
            if (response.status === 404) {
                return {
                    success: false,
                    error: 'Không tìm thấy tài liệu. Link có thể bị sai hoặc tài liệu đã bị xóa.'
                };
            }
            throw new Error(`Google trả về mã lỗi: ${response.status} ${response.statusText}`);
        }

        const htmlRaw = await response.text();

        // 4. Sanitize and Extract the Core Body (strips <script>, event handlers, javascript: URLs)
        const $ = cheerio.load(htmlRaw);

        const styles = sanitizeCssStyleBlock($('head style').html());
        const rawBodyContent = $('body').html();

        if (!rawBodyContent) {
            return {
                success: false,
                error: 'Tài liệu trống hoặc không thể phân tích định dạng.'
            };
        }

        const safeBodyContent = sanitizeServerHtml(rawBodyContent);

        const assembledHtml = `
            <div class="google-doc-import">
                ${styles ? `<style>${styles}</style>` : ''}
                ${safeBodyContent}
            </div>
        `;
        const finalHtml = sanitizeServerHtml(assembledHtml);

        return {
            success: true,
            html: finalHtml
        };

    } catch (error: any) {
        console.error('Error fetching Google Doc:', error);
        return {
            success: false,
            error: 'Đã xảy ra lỗi không xác định khi tải dữ liệu từ Google Docs.'
        };
    }
}
