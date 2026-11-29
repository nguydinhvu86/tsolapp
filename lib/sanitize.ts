/**
 * Client-safe HTML & text sanitization utilities (zero Node/jsdom dependencies).
 */

const FORBIDDEN_TAGS = new Set([
    'script', 'iframe', 'object', 'embed', 'form', 'input', 'button',
    'select', 'textarea', 'meta', 'base', 'link', 'applet', 'frame', 'frameset',
    'svg', 'math', 'style', 'template', 'noscript', 'title', 'xmp', 'plaintext'
]);

const FORBIDDEN_ATTRS = new Set([
    'srcdoc', 'srcset', 'poster', 'formaction', 'xlink:href',
    'xmlns', 'background', 'dynsrc', 'lowsrc', 'ping'
]);

const URI_ATTRS = new Set(['href', 'src', 'action', 'cite', 'data', 'codebase']);

const SAFE_URI_REGEX = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#|data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$)/i;
const DANGEROUS_URI_REGEX = /(?:javascript|vbscript|livescript|mocha)\s*:|data\s*:\s*(?:text\/html|image\/svg|application\/xhtml)/i;
const DANGEROUS_STYLE_REGEX = /(?:javascript\s*:|vbscript\s*:|expression\s*\(|behavior\s*:|-moz-binding|@import|url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data\s*:\s*(?:text\/html|image\/svg)))/i;

function decodeHtmlEntitiesBasic(input: string): string {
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

function normalizeForUriCheck(rawVal: string): string {
    return decodeHtmlEntitiesBasic(rawVal)
        .replace(/[\u0000-\u0020\u007f]+/g, '')
        .trim();
}

function normalizeStyleValue(rawStyle: string): string {
    return decodeHtmlEntitiesBasic(rawStyle)
        .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(Math.min(code, 0x10ffff)) : '';
        })
        .replace(/\/\*[\s\S]*?\*\//g, '');
}

function isSafeUri(rawVal: string): boolean {
    const trimmed = rawVal.trim();
    if (!trimmed) return true;
    const normalized = normalizeForUriCheck(trimmed);
    if (DANGEROUS_URI_REGEX.test(normalized)) return false;
    return SAFE_URI_REGEX.test(normalized);
}

/**
 * Sanitizes HTML strings on the browser using native DOMParser, stripping dangerous
 * tags, inline event handlers (`on*`), dangerous attributes, and executable URIs.
 */
export function sanitizeHtml(dirty: string | null | undefined): string {
    if (!dirty) return '';

    if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
        try {
            const doc = new DOMParser().parseFromString(dirty, 'text/html');
            const walk = (root: Element) => {
                const children = Array.from(root.children);
                for (const el of children) {
                    const tag = el.tagName.toLowerCase();
                    if (FORBIDDEN_TAGS.has(tag)) {
                        el.remove();
                        continue;
                    }
                    for (const attr of Array.from(el.attributes)) {
                        const name = attr.name.toLowerCase();
                        const val = attr.value.trim();
                        if (name.startsWith('on') || FORBIDDEN_ATTRS.has(name)) {
                            el.removeAttribute(attr.name);
                            continue;
                        }
                        if (URI_ATTRS.has(name)) {
                            if (val && !isSafeUri(val)) {
                                el.removeAttribute(attr.name);
                            }
                            continue;
                        }
                        if (name === 'style' && DANGEROUS_STYLE_REGEX.test(normalizeStyleValue(val))) {
                            el.removeAttribute(attr.name);
                        }
                    }
                    walk(el);
                }
            };
            walk(doc.body);
            return doc.body.innerHTML;
        } catch {
            return escapeHtml(dirty);
        }
    }

    // Hardened SSR fallback if invoked during SSR pass of a client component
    const tagList = Array.from(FORBIDDEN_TAGS).join('|');
    const pairedTagRegex = new RegExp(`<\\s*(${tagList})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`, 'gi');
    const singleTagRegex = new RegExp(`<\\s*\\/?\\s*(?:${tagList})\\b[^>]*\\/?>`, 'gi');
    const forbiddenAttrRegex = /\s+(?:on[a-z0-9_-]*|srcdoc|srcset|poster|formaction|xlink:href|xmlns|background|dynsrc|lowsrc|ping)\s*(?:=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi;

    let clean = String(dirty);
    let prev = '';
    for (let i = 0; i < 5 && clean !== prev; i++) {
        prev = clean;
        clean = clean
            .replace(pairedTagRegex, '')
            .replace(singleTagRegex, '')
            .replace(forbiddenAttrRegex, '')
            .replace(/\b(href|src|action|cite|data|codebase)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (match, attr, dq, sq, uq) => {
                const raw = dq ?? sq ?? uq ?? '';
                if (!isSafeUri(raw)) {
                    return '';
                }
                return match;
            })
            .replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (match, dq, sq) => {
                const raw = dq ?? sq ?? '';
                if (DANGEROUS_STYLE_REGEX.test(normalizeStyleValue(raw))) {
                    return '';
                }
                return match;
            });
    }
    return clean;
}

/**
 * Escape plain text before interpolating into HTML templates.
 */
export function escapeHtml(input: string | null | undefined): string {
    if (!input) return '';
    return String(input)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
