import crypto from 'crypto';

function getEnvSecret(primaryEnv: 'ENCRYPTION_KEY' | 'DOC_SIGNING_SECRET' | 'NEXTAUTH_SECRET'): string {
    if (typeof window !== 'undefined') {
        throw new Error('[SECURITY] lib/crypto is strictly server-only.');
    }
    const val = process.env[primaryEnv] || process.env.ENCRYPTION_KEY || process.env.NEXTAUTH_SECRET;
    if (val) return val;
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
        throw new Error(`[SECURITY] ${primaryEnv} / ENCRYPTION_KEY / NEXTAUTH_SECRET must be configured in production.`);
    }
    return 'dev-local-ephemeral-tsol-key';
}

function deriveAesKey(secret: string): Buffer {
    return crypto.createHash('sha256').update(secret).digest();
}

function deriveHmacKey(secret: string): Buffer {
    return crypto.createHash('sha256').update(secret + '-hmac-salt').digest();
}

function getEncryptionKey(): Buffer {
    return deriveAesKey(getEnvSecret('ENCRYPTION_KEY'));
}

function getLegacyEncryptionKey(): Buffer | null {
    return process.env.NEXTAUTH_SECRET ? deriveAesKey(process.env.NEXTAUTH_SECRET) : null;
}

function getHmacKey(): Buffer {
    return deriveHmacKey(getEnvSecret('DOC_SIGNING_SECRET'));
}

function getLegacyHmacKey(): Buffer | null {
    return process.env.NEXTAUTH_SECRET ? deriveHmacKey(process.env.NEXTAUTH_SECRET) : null;
}

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const PREFIX = 'enc:v1:';

/**
 * Mã hóa một chuỗi văn bản (như SIP password, API token) bằng AES-256-GCM
 */
export function encryptSensitive(plainText: string | null | undefined): string | null {
    if (!plainText) return null;
    if (plainText.startsWith(PREFIX)) {
        return plainText;
    }

    try {
        const iv = crypto.randomBytes(IV_LENGTH);
        const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);

        let encrypted = cipher.update(plainText, 'utf8', 'hex');
        encrypted += cipher.final('hex');

        const authTag = cipher.getAuthTag().toString('hex');
        return `${PREFIX}${iv.toString('hex')}:${authTag}:${encrypted}`;
    } catch (err) {
        console.error('Lỗi mã hóa dữ liệu nhạy cảm:', err);
        throw new Error('Failed to encrypt sensitive data');
    }
}

function tryDecryptWithKey(key: Buffer, iv: Buffer, authTag: Buffer, encryptedHex: string): string | null {
    try {
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch {
        return null;
    }
}

/**
 * Giải mã AES-256-GCM; tự động hỗ trợ key rotation fallback về NEXTAUTH_SECRET cũ và plaintext legacy.
 */
export function decryptSensitive(cipherText: string | null | undefined): string | null {
    if (!cipherText) return null;
    if (!cipherText.startsWith(PREFIX)) {
        return cipherText;
    }

    try {
        const parts = cipherText.replace(PREFIX, '').split(':');
        if (parts.length !== 3) {
            return cipherText;
        }

        const [ivHex, authTagHex, encryptedHex] = parts;
        const iv = Buffer.from(ivHex, 'hex');
        const authTag = Buffer.from(authTagHex, 'hex');

        const primary = tryDecryptWithKey(getEncryptionKey(), iv, authTag, encryptedHex);
        if (primary !== null) return primary;

        const legacyKey = getLegacyEncryptionKey();
        if (legacyKey) {
            const legacy = tryDecryptWithKey(legacyKey, iv, authTag, encryptedHex);
            if (legacy !== null) return legacy;
        }

        return cipherText;
    } catch (err) {
        console.error('Lỗi giải mã dữ liệu nhạy cảm:', err);
        return cipherText;
    }
}

/**
 * Tạo HMAC Signed Token (v2 kèm issuedAt) cho tài liệu công khai, hỗ trợ kiểm tra thu hồi link.
 */
export function createSignedDocToken(docId: string, docType: string, expiresInDays: number = 30): string {
    const iat = Math.floor(Date.now() / 1000);
    const expiresAt = iat + (expiresInDays * 24 * 60 * 60);
    const payload = `v2:${docId}:${docType}:${iat}:${expiresAt}`;
    const signature = crypto.createHmac('sha256', getHmacKey()).update(payload).digest('hex').slice(0, 32);

    const tokenRaw = `${payload}:${signature}`;
    return Buffer.from(tokenRaw).toString('base64url');
}

function verifyHmacDigest(payload: string, signature: string): boolean {
    const checkWith = (key: Buffer) => {
        const expected = crypto.createHmac('sha256', key).update(payload).digest('hex').slice(0, 32);
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length) return false;
        return crypto.timingSafeEqual(sigBuf, expBuf);
    };

    if (checkWith(getHmacKey())) return true;
    const legacyHmacKey = getLegacyHmacKey();
    if (legacyHmacKey && checkWith(legacyHmacKey)) return true;
    return false;
}

/**
 * Xác thực HMAC Signed Token (tương thích cả v2 và v1 cũ).
 */
export function verifySignedDocToken(
    token: string | null | undefined,
    expectedDocId?: string,
    expectedDocType?: string
): {
    isValid: boolean;
    docId?: string;
    docType?: string;
    issuedAt?: number;
    expiresAt?: number;
    isExpired?: boolean;
} {
    if (!token) return { isValid: false };

    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const parts = decoded.split(':');
        const now = Math.floor(Date.now() / 1000);

        // v2 format: v2:docId:docType:iat:expiresAt:signature
        if (parts.length === 6 && parts[0] === 'v2') {
            const [, docId, docType, iatStr, expiresAtStr, signature] = parts;
            const iat = parseInt(iatStr, 10);
            const expiresAt = parseInt(expiresAtStr, 10);
            if (isNaN(iat) || isNaN(expiresAt)) return { isValid: false };
            if (now > expiresAt) return { isValid: false, docId, docType, issuedAt: iat, expiresAt, isExpired: true };

            const payload = `v2:${docId}:${docType}:${iat}:${expiresAt}`;
            if (!verifyHmacDigest(payload, signature)) return { isValid: false };
            if (expectedDocId && expectedDocId !== docId) return { isValid: false };
            if (expectedDocType && expectedDocType !== docType) return { isValid: false };
            return { isValid: true, docId, docType, issuedAt: iat, expiresAt, isExpired: false };
        }

        // Legacy v1 format: docId:docType:expiresAt:signature
        if (parts.length === 4) {
            const [docId, docType, expiresAtStr, signature] = parts;
            const expiresAt = parseInt(expiresAtStr, 10);
            if (isNaN(expiresAt)) return { isValid: false };
            if (now > expiresAt) return { isValid: false, docId, docType, expiresAt, isExpired: true };

            const payload = `${docId}:${docType}:${expiresAt}`;
            if (!verifyHmacDigest(payload, signature)) return { isValid: false };
            if (expectedDocId && expectedDocId !== docId) return { isValid: false };
            if (expectedDocType && expectedDocType !== docType) return { isValid: false };
            return { isValid: true, docId, docType, issuedAt: 0, expiresAt, isExpired: false };
        }

        return { isValid: false };
    } catch {
        return { isValid: false };
    }
}

/**
 * Tạo token truy cập file `/api/files/...` có thời hạn & gắn với đường dẫn tương đối cụ thể.
 */
export function createSignedFileToken(relPath: string, expiresInSeconds: number = 3600): string {
    const cleanRel = relPath.replace(/^\/api\/files\//, '').replace(/^\/+/, '').split('?')[0];
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const payload = `file:${cleanRel}:${expiresAt}`;
    const signature = crypto.createHmac('sha256', getHmacKey()).update(payload).digest('hex').slice(0, 32);
    return Buffer.from(`${payload}:${signature}`).toString('base64url');
}

export function verifySignedFileToken(token: string | null | undefined, expectedRelPath: string): boolean {
    if (!token || !expectedRelPath) return false;
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf8');
        const idxLast = decoded.lastIndexOf(':');
        const idxSecondLast = decoded.lastIndexOf(':', idxLast - 1);
        if (idxLast === -1 || idxSecondLast === -1 || !decoded.startsWith('file:')) return false;

        const cleanRel = decoded.slice(5, idxSecondLast);
        const expiresAt = parseInt(decoded.slice(idxSecondLast + 1, idxLast), 10);
        const signature = decoded.slice(idxLast + 1);
        const now = Math.floor(Date.now() / 1000);
        if (isNaN(expiresAt) || now > expiresAt) return false;

        const normalizedExpected = expectedRelPath.replace(/^\/api\/files\//, '').replace(/^\/+/, '').split('?')[0];
        if (cleanRel !== normalizedExpected) return false;

        return verifyHmacDigest(`file:${cleanRel}:${expiresAt}`, signature);
    } catch {
        return false;
    }
}

const PUBLIC_FILE_PREFIXES = ['avatars/', 'branding/', 'company/'];

export function signLocalFileUrl(url: string | null | undefined, expiresInSeconds: number = 3600): string {
    if (!url) return '';
    let prefix = '';
    if (url.startsWith('/api/files/')) prefix = '/api/files/';
    else if (url.startsWith('/uploads/')) prefix = '/uploads/';
    else return url;

    if (/[?&]ftok=/.test(url)) return url;

    const relPath = url.slice(prefix.length).split('?')[0];
    if (PUBLIC_FILE_PREFIXES.some(pub => relPath.startsWith(pub))) return url;

    const ftok = createSignedFileToken(relPath, expiresInSeconds);
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}ftok=${encodeURIComponent(ftok)}`;
}

/**
 * Ký URL ảnh branding (logo, watermark) trong settingsMap khi render ở trang công khai.
 */
export function signBrandingSettings<T extends Record<string, string>>(settingsMap: T, expiresInSeconds: number = 7200): T {
    const signed: Record<string, string> = { ...settingsMap };
    if (signed.COMPANY_LOGO) {
        signed.COMPANY_LOGO = signLocalFileUrl(signed.COMPANY_LOGO, expiresInSeconds);
    }
    if (signed.WATERMARK_IMAGE_URL) {
        signed.WATERMARK_IMAGE_URL = signLocalFileUrl(signed.WATERMARK_IMAGE_URL, expiresInSeconds);
    }
    return signed as T;
}
