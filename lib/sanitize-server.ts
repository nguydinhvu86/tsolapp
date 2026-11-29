import * as cheerio from 'cheerio';

const FORBIDDEN_SELECTOR =
    'script, iframe, object, embed, form, input, button, select, textarea, meta, base, link, applet, frame, frameset, svg, math, style, template, noscript, title, xmp, plaintext';

const FORBIDDEN_ATTRS = new Set([
    'srcdoc', 'srcset', 'poster', 'formaction', 'xlink:href',
    'xmlns', 'background', 'dynsrc', 'lowsrc', 'ping'
]);

const URI_ATTRS = new Set(['href', 'src', 'action', 'cite', 'data', 'codebase']);

const SAFE_URI_REGEX = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#|data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$)/i;
const DANGEROUS_URI_REGEX = /(?:javascript|vbscript|livescript|mocha)\s*:|data\s*:\s*(?:text\/html|image\/svg|application\/xhtml)/i;
const DANGEROUS_STYLE_REGEX = /(?:javascript\s*:|vbscript\s*:|expression\s*\(|behavior\s*:|-moz-binding|@import|url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data\s*:\s*(?:text\/html|image\/svg)))/i;

function decodeEntities(input: string): string {
    return input
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
        })
        .replace(/&#(\d+);?/g, (_, dec) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
        })
        .replace(/&colon;/gi, ':')
        .replace(/&tab;/gi, '\t')
        .replace(/&newline;/gi, '\n')
        .replace(/&amp;/gi, '&');
}

function isSafeServerUri(rawVal: string): boolean {
    const trimmed = rawVal.trim();
    if (!trimmed) return true;
    const normalized = decodeEntities(trimmed)
        .replace(/[\u0000-\u0020\u007f]+/g, '')
        .trim();
    if (DANGEROUS_URI_REGEX.test(normalized)) return false;
    return SAFE_URI_REGEX.test(normalized);
}

function normalizeServerStyle(rawStyle: string): string {
    return decodeEntities(rawStyle)
        .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
        })
        .replace(/\/\*[\s\S]*?\*\//g, '');
}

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
            if (name.startsWith('on') || FORBIDDEN_ATTRS.has(name)) {
                el.removeAttr(rawName);
                continue;
            }
            if (URI_ATTRS.has(name)) {
                if (val && !isSafeServerUri(val)) {
                    el.removeAttr(rawName);
                }
                continue;
            }
            if (name === 'style' && DANGEROUS_STYLE_REGEX.test(normalizeServerStyle(val))) {
                el.removeAttr(rawName);
            }
        }
    });

    return root.html() || '';
}
