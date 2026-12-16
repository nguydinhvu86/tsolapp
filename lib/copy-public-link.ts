import { getSignedPublicLink } from '@/app/actions/public-links';

/**
 * Generates an HMAC-signed public URL via Server Action so externally shared links
 * work reliably for recipients without login while enforcing Anti-IDOR.
 */
export async function buildClientSignedPublicUrl(
    basePath: string,
    docId: string,
    docType: string
): Promise<string> {
    const signedPath = await getSignedPublicLink(basePath, docId, docType);
    if (typeof window !== 'undefined') {
        return `${window.location.origin}${signedPath}`;
    }
    return signedPath;
}

/**
 * Copies plain text to clipboard with execCommand fallback for Safari/iOS/non-secure contexts.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to legacy textarea copy (handles expired user-gesture on Safari/iOS)
        }
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

/**
 * Generates a signed public URL, copies it to clipboard (Safari/iOS user-gesture safe), and returns it.
 */
export async function copySignedPublicUrl(
    basePath: string,
    docId: string,
    docType: string
): Promise<string> {
    const fallbackUrl = typeof window !== 'undefined' ? `${window.location.origin}${basePath}` : basePath;
    const urlPromise = buildClientSignedPublicUrl(basePath, docId, docType).catch(() => fallbackUrl);

    // On Safari/WebKit, start clipboard.write synchronously with a ClipboardItem wrapping a Promise
    // so the user gesture never expires while waiting for the Server Action.
    if (
        typeof window !== 'undefined' &&
        typeof ClipboardItem !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function'
    ) {
        try {
            const item = new ClipboardItem({
                'text/plain': urlPromise.then((u) => new Blob([u], { type: 'text/plain' })),
            });
            await navigator.clipboard.write([item]);
            return await urlPromise;
        } catch {
            // Fallback below if browser rejects promise-based ClipboardItem
        }
    }

    const url = await urlPromise;
    await copyTextWithFallback(url);
    return url;
}

/**
 * Opens an HMAC-signed public URL in a new tab without triggering Safari popup blockers.
 */
export async function openSignedPublicUrl(
    basePath: string,
    docId: string,
    docType: string
): Promise<string> {
    const fallbackUrl = typeof window !== 'undefined' ? `${window.location.origin}${basePath}` : basePath;
    const popup = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null;

    let url = fallbackUrl;
    try {
        url = await buildClientSignedPublicUrl(basePath, docId, docType);
    } catch {
        // fallback if unauthenticated
    }

    if (popup && !popup.closed) {
        popup.location.href = url;
    } else if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
    }

    return url;
}
