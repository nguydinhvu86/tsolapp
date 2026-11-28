/**
 * Client-safe HTML & text sanitization utilities (zero Node/jsdom dependencies).
 */

const FORBIDDEN_TAGS = new Set([
    'script', 'iframe', 'object', 'embed', 'form', 'input', 'button',
    'select', 'textarea', 'meta', 'base', 'link', 'applet', 'frame', 'frameset'
]);

const SAFE_URI_REGEX = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;

/**
 * Sanitizes HTML strings on the browser using native DOMParser, stripping dangerous
 * tags, inline event handlers (`on*`), and executable URIs (`javascript:`, `data:text/html`).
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
                        if (name.startsWith('on') || name === 'srcdoc') {
                            el.removeAttribute(attr.name);
                            continue;
                        }
                        if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') {
                            if (val && !SAFE_URI_REGEX.test(val)) {
                                el.removeAttribute(attr.name);
                            }
                        }
                        if (name === 'style' && /(?:javascript:|expression\s*\(|url\s*\(\s*['"]?\s*javascript:)/i.test(val)) {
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

    // Minimal SSR fallback if invoked during SSR pass of a client component
    return String(dirty)
        .replace(/<\s*(script|iframe|object|embed|meta|base|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
        .replace(/<\s*(script|iframe|object|embed|meta|base|link)\b[^>]*\/?>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src|action)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, '$1=$2#$2');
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
