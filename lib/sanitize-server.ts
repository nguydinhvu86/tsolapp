import * as cheerio from 'cheerio';

const FORBIDDEN_SELECTOR = 'script, iframe, object, embed, form, input, button, select, textarea, meta, base, link, applet, frame, frameset, svg script';
const SAFE_URI_REGEX = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;

/**
 * Server-side HTML sanitizer using cheerio DOM parser (safe inside Next.js RSC without jsdom).
 */
export function sanitizeServerHtml(dirty: string | null | undefined): string {
    if (!dirty) return '';
    const $ = cheerio.load(`<div id="__sanitize_root">${dirty}</div>`, null, false);
    const root = $('#__sanitize_root');

    root.find(FORBIDDEN_SELECTOR).remove();

    root.find('*').each((_, node) => {
        const el = $(node);
        const attribs = (node as any).attribs as Record<string, string> | undefined;
        if (!attribs) return;

        for (const [rawName, rawVal] of Object.entries(attribs)) {
            const name = rawName.toLowerCase();
            const val = (rawVal || '').trim();
            if (name.startsWith('on') || name === 'srcdoc') {
                el.removeAttr(rawName);
                continue;
            }
            if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') {
                if (val && !SAFE_URI_REGEX.test(val)) {
                    el.removeAttr(rawName);
                }
            }
            if (name === 'style' && /(?:javascript:|expression\s*\(|url\s*\(\s*['"]?\s*javascript:)/i.test(val)) {
                el.removeAttr(rawName);
            }
        }
    });

    return root.html() || '';
}
