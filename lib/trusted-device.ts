import crypto from 'crypto';
import { prisma } from '@/lib/prisma';

export const TRUSTED_DEVICE_COOKIE = 'erp_trusted_device';
export const TRUSTED_SESSION_MAX_AGE = 90 * 24 * 60 * 60; // 90 days in seconds
export const DEFAULT_SESSION_MAX_AGE = 24 * 60 * 60; // 24 hours in seconds
const MAX_TRUSTED_DEVICES_PER_USER = 10;

export interface TrustedDeviceRecord {
    id: string;
    tokenHash: string;
    deviceName: string;
    platform: string;
    browser: string;
    ipAddress: string;
    createdAt: string;
    lastUsedAt: string;
    expiresAt: number; // Unix timestamp in seconds
}

export interface PublicTrustedDevice {
    id: string;
    deviceName: string;
    platform: string;
    browser: string;
    ipAddress: string;
    createdAt: string;
    lastUsedAt: string;
    expiresAt: number;
}

function settingKey(userId: string): string {
    return `TRUSTED_DEVICES_${userId}`;
}

export function hashDeviceSecret(secret: string): string {
    return crypto.createHash('sha256').update(secret).digest('hex');
}

export function parseUserAgentDevice(userAgent?: string | null): {
    platform: string;
    browser: string;
    deviceName: string;
} {
    const ua = userAgent || '';

    let platform = 'Khác';
    if (/iPhone/i.test(ua)) platform = 'iPhone';
    else if (/iPad/i.test(ua)) platform = 'iPad';
    else if (/Android/i.test(ua)) platform = 'Android';
    else if (/Windows/i.test(ua)) platform = 'Windows';
    else if (/Macintosh|Mac OS X/i.test(ua)) platform = 'MacOS';
    else if (/Linux/i.test(ua)) platform = 'Linux';

    let browser = 'Trình duyệt';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\//i.test(ua)) browser = 'Opera';
    else if (/CriOS|Chrome/i.test(ua)) browser = 'Chrome';
    else if (/FxiOS|Firefox/i.test(ua)) browser = 'Firefox';
    else if (/Safari/i.test(ua)) browser = 'Safari';

    return {
        platform,
        browser,
        deviceName: `${platform} - ${browser}`,
    };
}

export function extractCookieFromHeader(
    cookieHeader: string | undefined | null,
    cookieName: string
): string | null {
    if (!cookieHeader) return null;
    const parts = cookieHeader.split(';');
    for (const part of parts) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        const name = part.slice(0, idx).trim();
        if (name === cookieName) {
            const rawVal = part.slice(idx + 1).trim();
            try {
                return decodeURIComponent(rawVal);
            } catch {
                return rawVal;
            }
        }
    }
    return null;
}

export function parseTrustedDeviceCookieValue(
    value?: string | null
): { userId: string; deviceId: string; secret: string } | null {
    if (!value || typeof value !== 'string') return null;
    const parts = value.split('.');
    if (parts.length !== 3) return null;
    const [userId, deviceId, secret] = parts;
    if (!userId || !deviceId || !secret || secret.length < 32) return null;
    return { userId, deviceId, secret };
}

export function buildTrustedDeviceCookieValue(
    userId: string,
    deviceId: string,
    secret: string
): string {
    return `${userId}.${deviceId}.${secret}`;
}

export function shouldUseSecureCookie(reqHeaders?: Headers | Record<string, any> | null): boolean {
    if (process.env.NEXTAUTH_URL?.startsWith('https://')) return true;
    if (reqHeaders) {
        const proto =
            typeof (reqHeaders as Headers).get === 'function'
                ? (reqHeaders as Headers).get('x-forwarded-proto')
                : (reqHeaders as Record<string, any>)['x-forwarded-proto'];
        if (proto && String(proto).toLowerCase().includes('https')) return true;
    }
    return false;
}

async function readStoredDevices(userId: string): Promise<TrustedDeviceRecord[]> {
    const row = await prisma.systemSetting.findUnique({
        where: { key: settingKey(userId) },
        select: { value: true },
    });
    if (!row?.value) return [];
    try {
        const parsed = JSON.parse(row.value);
        if (!Array.isArray(parsed)) return [];
        const nowSec = Math.floor(Date.now() / 1000);
        return parsed.filter(
            (d: any) =>
                d &&
                typeof d.id === 'string' &&
                typeof d.tokenHash === 'string' &&
                typeof d.expiresAt === 'number' &&
                d.expiresAt > nowSec
        );
    } catch {
        return [];
    }
}

async function writeStoredDevices(userId: string, devices: TrustedDeviceRecord[]): Promise<void> {
    if (devices.length === 0) {
        await prisma.systemSetting.deleteMany({
            where: { key: settingKey(userId) },
        });
        return;
    }
    await prisma.systemSetting.upsert({
        where: { key: settingKey(userId) },
        create: {
            key: settingKey(userId),
            value: JSON.stringify(devices),
            description: 'Danh sách thiết bị tin cậy của người dùng',
        },
        update: {
            value: JSON.stringify(devices),
        },
    });
}

export function toPublicTrustedDevice(record: TrustedDeviceRecord): PublicTrustedDevice {
    return {
        id: record.id,
        deviceName: record.deviceName,
        platform: record.platform,
        browser: record.browser,
        ipAddress: record.ipAddress,
        createdAt: record.createdAt,
        lastUsedAt: record.lastUsedAt,
        expiresAt: record.expiresAt,
    };
}

export async function listTrustedDevices(userId: string): Promise<PublicTrustedDevice[]> {
    const devices = await readStoredDevices(userId);
    return devices
        .sort((a, b) => new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime())
        .map(toPublicTrustedDevice);
}

export async function createOrRefreshTrustedDevice(
    userId: string,
    opts: {
        userAgent?: string | null;
        ipAddress?: string | null;
        existingDeviceId?: string | null;
    }
): Promise<{ record: TrustedDeviceRecord; cookieValue: string }> {
    const now = new Date();
    const nowSec = Math.floor(now.getTime() / 1000);
    const expiresAt = nowSec + TRUSTED_SESSION_MAX_AGE;
    const { platform, browser, deviceName } = parseUserAgentDevice(opts.userAgent);
    const ipAddress = (opts.ipAddress || '127.0.0.1').split(',')[0].trim();

    const devices = await readStoredDevices(userId);
    const deviceId = opts.existingDeviceId && devices.some(d => d.id === opts.existingDeviceId)
        ? opts.existingDeviceId
        : crypto.randomBytes(16).toString('hex');

    const rawSecret = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashDeviceSecret(rawSecret);

    const existing = devices.find(d => d.id === deviceId);
    const record: TrustedDeviceRecord = {
        id: deviceId,
        tokenHash,
        deviceName,
        platform,
        browser,
        ipAddress,
        createdAt: existing?.createdAt || now.toISOString(),
        lastUsedAt: now.toISOString(),
        expiresAt,
    };

    const nextDevices = [
        record,
        ...devices.filter(d => d.id !== deviceId),
    ].slice(0, MAX_TRUSTED_DEVICES_PER_USER);

    await writeStoredDevices(userId, nextDevices);

    return {
        record,
        cookieValue: buildTrustedDeviceCookieValue(userId, deviceId, rawSecret),
    };
}

function timingSafeHexEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    try {
        return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
    } catch {
        return false;
    }
}

export async function verifyTrustedDeviceToken(
    cookieValue?: string | null,
    options?: { touchLastUsed?: boolean; ipAddress?: string | null }
): Promise<{ valid: true; userId: string; device: TrustedDeviceRecord } | { valid: false }> {
    const parsed = parseTrustedDeviceCookieValue(cookieValue);
    if (!parsed) return { valid: false };

    const { userId, deviceId, secret } = parsed;
    const devices = await readStoredDevices(userId);
    const found = devices.find(d => d.id === deviceId);
    if (!found) return { valid: false };

    const nowSec = Math.floor(Date.now() / 1000);
    if (found.expiresAt <= nowSec) return { valid: false };

    // Respect global revocation timestamp (e.g., password changed/reset)
    const revokedSetting = await prisma.systemSetting.findUnique({
        where: { key: `AUTH_REVOKED_BEFORE_${userId}` },
        select: { value: true },
    }).catch(() => null);
    const revokedBeforeSec = revokedSetting?.value ? Number(revokedSetting.value) : 0;
    const createdAtSec = Math.floor(new Date(found.createdAt).getTime() / 1000);
    if (revokedBeforeSec > 0 && createdAtSec > 0 && createdAtSec < revokedBeforeSec) {
        return { valid: false };
    }

    const expectedHash = hashDeviceSecret(secret);
    if (!timingSafeHexEqual(found.tokenHash, expectedHash)) {
        return { valid: false };
    }

    // Verify user still exists and is active
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
        return { valid: false };
    }

    if (options?.touchLastUsed) {
        const updatedRecord: TrustedDeviceRecord = {
            ...found,
            lastUsedAt: new Date().toISOString(),
            ipAddress: options.ipAddress ? options.ipAddress.split(',')[0].trim() : found.ipAddress,
        };
        const nextDevices = devices.map(d => (d.id === deviceId ? updatedRecord : d));
        await writeStoredDevices(userId, nextDevices).catch(() => {});
        return { valid: true, userId, device: updatedRecord };
    }

    return { valid: true, userId, device: found };
}

export async function isTrustedDeviceActive(userId: string, deviceId: string): Promise<boolean> {
    if (!userId || !deviceId) return false;
    const devices = await readStoredDevices(userId);
    const found = devices.find(d => d.id === deviceId);
    if (!found) return false;
    return found.expiresAt > Math.floor(Date.now() / 1000);
}

export async function revokeTrustedDevice(userId: string, deviceId: string): Promise<void> {
    if (!userId || !deviceId) return;
    const devices = await readStoredDevices(userId);
    const nextDevices = devices.filter(d => d.id !== deviceId);
    await writeStoredDevices(userId, nextDevices);
}

export async function revokeAllTrustedDevices(userId: string): Promise<void> {
    if (!userId) return;
    await prisma.systemSetting.deleteMany({
        where: { key: settingKey(userId) },
    }).catch(() => {});
}
