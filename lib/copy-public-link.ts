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
 * Generates a signed public URL, copies it to clipboard, and returns it.
 */
export async function copySignedPublicUrl(
    basePath: string,
    docId: string,
    docType: string
): Promise<string> {
    let url = typeof window !== 'undefined' ? `${window.location.origin}${basePath}` : basePath;
    try {
        url = await buildClientSignedPublicUrl(basePath, docId, docType);
    } catch {
        // fallback if unauthenticated
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
    }
    return url;
}
