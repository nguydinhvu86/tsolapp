export interface ParsedUserAgent {
    os: string;
    browser: string;
    deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Email Proxy' | 'Bot' | 'Unknown';
    isProxy: boolean;
    isPreviewBot: boolean;
    summary: string;
}

/**
 * Extracts the real client IP from incoming request headers (Cloudflare / Nginx / Next.js).
 */
export function extractClientIp(headersLike: { get(name: string): string | null }): string {
    const candidates = [
        headersLike.get('cf-connecting-ip'),
        headersLike.get('x-forwarded-for')?.split(',')[0],
        headersLike.get('x-real-ip'),
        headersLike.get('x-client-ip'),
    ];

    for (const raw of candidates) {
        if (!raw) continue;
        const cleaned = raw.trim().replace(/^::ffff:/i, '');
        if (cleaned && cleaned.toLowerCase() !== 'unknown') {
            return cleaned.slice(0, 64);
        }
    }

    return 'Không xác định';
}

/**
 * Parses a raw User-Agent string into human-readable OS, Browser/App, Device Type,
 * and flags email image proxies (Gmail / Apple Mail Privacy Protection) or link preview crawlers.
 */
export function parseUserAgent(rawUa?: string | null): ParsedUserAgent {
    const ua = (rawUa || '').trim();
    if (!ua) {
        return {
            os: 'Không xác định',
            browser: 'Không xác định',
            deviceType: 'Unknown',
            isProxy: false,
            isPreviewBot: false,
            summary: 'Không xác định',
        };
    }

    const lower = ua.toLowerCase();

    // 1. Email image proxies (Gmail Image Proxy, Yahoo Mail Proxy, Outlook SafeLinks/Proxy, Apple MPP)
    if (lower.includes('googleimageproxy')) {
        return {
            os: 'Google Mail Server',
            browser: 'Gmail Image Proxy',
            deviceType: 'Email Proxy',
            isProxy: true,
            isPreviewBot: false,
            summary: 'Gmail (Image Proxy)',
        };
    }
    if (lower.includes('yahoomailproxy')) {
        return {
            os: 'Yahoo Mail Server',
            browser: 'Yahoo Mail Proxy',
            deviceType: 'Email Proxy',
            isProxy: true,
            isPreviewBot: false,
            summary: 'Yahoo Mail Proxy',
        };
    }
    if (lower.includes('outlook-ios') || lower.includes('outlook-android')) {
        const isIos = lower.includes('outlook-ios');
        return {
            os: isIos ? 'iOS' : 'Android',
            browser: 'Outlook Mobile',
            deviceType: 'Mobile',
            isProxy: false,
            isPreviewBot: false,
            summary: `${isIos ? 'iOS' : 'Android'} • Outlook Mobile`,
        };
    }

    // 2. Link preview crawlers / bots (should be ignored on LINK_VIEW)
    // Note: Real Zalo in-app browser includes "Mozilla/5.0" + ("iPhone"|"Android") + "Zalo"
    const isRealMobileBrowser = lower.includes('mozilla/5.0') && (lower.includes('iphone') || lower.includes('ipad') || lower.includes('android') || lower.includes('windows nt') || lower.includes('macintosh'));
    const previewBotPatterns = [
        'facebookexternalhit',
        'facebot',
        'twitterbot',
        'telegrambot',
        'whatsapp',
        'slackbot',
        'discordbot',
        'linkedinbot',
        'skypeuripreview',
        'googlebot',
        'bingbot',
        'applebot',
        'yandexbot',
        'baiduspider',
        'duckduckbot',
        'headlesschrome',
        'phantomjs',
        'puppeteer',
        'playwright',
        'python-requests',
        'curl/',
        'wget/',
        'postmanruntime',
        'go-http-client',
        'axios/',
        'node-fetch',
        'zalobot',
    ];
    const isPreviewBot =
        previewBotPatterns.some((p) => lower.includes(p)) ||
        (!isRealMobileBrowser && (lower.includes('bot') || lower.includes('crawler') || lower.includes('spider') || lower.includes('preview') || lower.includes('zalo')));

    // 3. Detect OS
    let os = 'Khác';
    if (/windows nt 10\.0/i.test(ua)) {
        os = 'Windows 10/11';
    } else if (/windows nt 6\.3/i.test(ua)) {
        os = 'Windows 8.1';
    } else if (/windows nt 6\.2/i.test(ua)) {
        os = 'Windows 8';
    } else if (/windows nt 6\.1/i.test(ua)) {
        os = 'Windows 7';
    } else if (/windows/i.test(ua)) {
        os = 'Windows';
    } else if (/iphone|ipod/i.test(ua)) {
        const m = ua.match(/OS (\d+)[._](\d+)/i);
        os = m ? `iOS ${m[1]}.${m[2]}` : 'iOS (iPhone)';
    } else if (/ipad/i.test(ua)) {
        const m = ua.match(/OS (\d+)[._](\d+)/i);
        os = m ? `iPadOS ${m[1]}.${m[2]}` : 'iPadOS';
    } else if (/android/i.test(ua)) {
        const m = ua.match(/Android (\d+(?:\.\d+)?)/i);
        os = m ? `Android ${m[1]}` : 'Android';
    } else if (/mac os x|macintosh/i.test(ua)) {
        const m = ua.match(/Mac OS X (\d+)[._](\d+)/i);
        os = m ? `macOS ${m[1]}.${m[2]}` : 'macOS';
    } else if (/cros/i.test(ua)) {
        os = 'ChromeOS';
    } else if (/linux/i.test(ua)) {
        os = 'Linux';
    }

    // 4. Detect Browser / In-App WebView
    let browser = 'Trình duyệt khác';
    if (/zalo|zalotheme/i.test(ua)) {
        browser = 'Zalo In-App';
    } else if (/fban|fbav|fb_iab/i.test(ua)) {
        browser = 'Facebook In-App';
    } else if (/messenger/i.test(ua)) {
        browser = 'Messenger';
    } else if (/line\//i.test(ua)) {
        browser = 'LINE';
    } else if (/coc_coc_browser/i.test(ua)) {
        browser = 'Cốc Cốc';
    } else if (/edg(?:a|ios)?\//i.test(ua)) {
        browser = 'Microsoft Edge';
    } else if (/opr\/|opera/i.test(ua)) {
        browser = 'Opera';
    } else if (/samsungbrowser/i.test(ua)) {
        browser = 'Samsung Internet';
    } else if (/firefox|fxios/i.test(ua)) {
        browser = 'Firefox';
    } else if (/chrome|crios/i.test(ua) && !/edg|opr/i.test(ua)) {
        browser = 'Chrome';
    } else if (/safari/i.test(ua) && !/chrome|crios|android/i.test(ua)) {
        browser = 'Safari';
    } else if (/microsoft outlook|msoffice/i.test(ua)) {
        browser = 'Microsoft Outlook';
    } else if (/thunderbird/i.test(ua)) {
        browser = 'Thunderbird';
    } else if (/applewebkit/i.test(ua) && /mac os x|iphone|ipad/i.test(ua)) {
        browser = 'Apple Mail';
    }

    // 5. Detect Device Type
    let deviceType: ParsedUserAgent['deviceType'] = 'Desktop';
    if (isPreviewBot) {
        deviceType = 'Bot';
    } else if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
        deviceType = 'Tablet';
    } else if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) {
        deviceType = 'Mobile';
    } else if (os === 'Khác' && browser === 'Trình duyệt khác') {
        deviceType = 'Unknown';
    }

    // Apple Mail Privacy Protection heuristic: generic Mozilla/5.0 AppleWebKit without browser token
    const isAppleMpp =
        ua === 'Mozilla/5.0' ||
        (lower.includes('applewebkit') && !lower.includes('safari') && !lower.includes('chrome') && !lower.includes('zalo') && !lower.includes('fban') && !lower.includes('mobile'));

    return {
        os: isAppleMpp ? 'Apple Mail Privacy' : os,
        browser: isAppleMpp ? 'Apple Mail Proxy' : browser,
        deviceType: isAppleMpp ? 'Email Proxy' : deviceType,
        isProxy: isAppleMpp,
        isPreviewBot,
        summary: isAppleMpp ? 'Apple Mail (Proxy)' : `${os} • ${browser}`,
    };
}

/**
 * Removes tracking pixel <img> tags from stored email HTML before previewing in ERP UI
 * so staff viewing email logs never accidentally trigger email open tracking.
 */
export function stripTrackingPixelHtml(html?: string | null): string {
    if (!html) return '';
    return html.replace(/<img[^>]*\/api\/email\/track[^>]*>/gi, '');
}
