import crypto from 'crypto';
import { prisma } from '@/lib/prisma';

/**
 * Unambiguous lowercase alphabet (31 chars: no 0/o/1/l/i).
 * Immune to MySQL utf8mb4_unicode_ci case-insensitive unique index collisions.
 * 10 chars => 31^10 ≈ 8.19 × 10^14 combinations (~49.5 bits of entropy).
 */
const SHORT_CODE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const SHORT_CODE_LENGTH = 10;
const SHORT_CODE_REGEX = /^[2-9a-hjkmnp-z]{6,32}$/i;
const REUSE_MIN_REMAINING_MS = 7 * 24 * 60 * 60 * 1000; // Reuse existing link if >= 7 days left

export function generateShortCode(length = SHORT_CODE_LENGTH): string {
    const alphabetLen = SHORT_CODE_ALPHABET.length; // 31
    const maxUnbiased = Math.floor(256 / alphabetLen) * alphabetLen; // 248
    let result = '';

    while (result.length < length) {
        const bytes = crypto.randomBytes(length * 2);
        for (let i = 0; i < bytes.length && result.length < length; i++) {
            const b = bytes[i];
            if (b < maxUnbiased) {
                result += SHORT_CODE_ALPHABET[b % alphabetLen];
            }
        }
    }

    return result;
}

/**
 * Validates and normalizes an internal `/public/...` path to prevent open redirects
 * and strips any pre-existing `token` query parameter.
 */
export function sanitizePublicTargetPath(rawPath: string): string {
    const trimmed = (rawPath || '').trim();
    if (!trimmed.startsWith('/public/') || trimmed.startsWith('//') || trimmed.includes('\\') || /[\r\n]/.test(trimmed)) {
        throw new Error('Invalid public document path');
    }

    const parsed = new URL(trimmed, 'http://localhost');
    if (!parsed.pathname.startsWith('/public/')) {
        throw new Error('Invalid public document path');
    }

    parsed.searchParams.delete('token');
    const qs = parsed.searchParams.toString();
    return qs ? `${parsed.pathname}?${qs}` : parsed.pathname;
}

async function getDocRevokedBeforeSec(docId: string): Promise<number> {
    const setting = await prisma.systemSetting
        .findUnique({
            where: { key: `DOC_REVOKED_BEFORE_${docId}` },
            select: { value: true },
        })
        .catch(() => null);

    if (!setting?.value) return 0;
    const sec = Number(setting.value);
    return Number.isNaN(sec) ? 0 : sec;
}

/**
 * Creates a new DB-backed short link `/s/<code>` or reuses an active, non-revoked one
 * with sufficient remaining validity.
 */
export async function createOrReusePublicShortLink(params: {
    targetPath: string;
    docId: string;
    docType: string;
    createdById?: string | null;
    expiresInDays?: number;
    forceNew?: boolean;
}): Promise<{ code: string; shortPath: string; expiresAt: Date }> {
    const targetPath = sanitizePublicTargetPath(params.targetPath);
    const docId = params.docId.trim();
    const docType = (params.docType || 'DOC').trim().toUpperCase().slice(0, 64);
    const expiresInDays = Math.max(1, Math.min(365, params.expiresInDays ?? 30));

    if (!docId) {
        throw new Error('Missing document ID');
    }

    const now = new Date();
    const revokedBeforeSec = await getDocRevokedBeforeSec(docId);

    if (!params.forceNew) {
        const minExpiry = new Date(now.getTime() + REUSE_MIN_REMAINING_MS);
        const existing = await prisma.publicShortLink.findFirst({
            where: {
                docId,
                docType,
                targetPath,
                revokedAt: null,
                expiresAt: { gte: minExpiry },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (existing) {
            const createdSec = Math.floor(existing.createdAt.getTime() / 1000);
            if (createdSec >= revokedBeforeSec) {
                return {
                    code: existing.code,
                    shortPath: `/s/${existing.code}`,
                    expiresAt: existing.expiresAt,
                };
            }
        }
    }

    const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);

    for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateShortCode();
        try {
            const created = await prisma.publicShortLink.create({
                data: {
                    code,
                    docType,
                    docId,
                    targetPath,
                    createdById: params.createdById || null,
                    expiresAt,
                },
            });
            return {
                code: created.code,
                shortPath: `/s/${created.code}`,
                expiresAt: created.expiresAt,
            };
        } catch (err: any) {
            if (err?.code === 'P2002' && attempt < 4) {
                continue;
            }
            throw err;
        }
    }

    throw new Error('Could not generate unique short link code');
}

/**
 * Revokes all active short links for a given document ID.
 */
export async function revokePublicShortLinks(docId: string): Promise<number> {
    if (!docId) return 0;
    const result = await prisma.publicShortLink.updateMany({
        where: {
            docId,
            revokedAt: null,
        },
        data: {
            revokedAt: new Date(),
        },
    });
    return result.count;
}

export type ResolveShortLinkResult =
    | {
          status: 'ok';
          record: {
              id: string;
              code: string;
              docType: string;
              docId: string;
              targetPath: string;
              expiresAt: Date;
              createdAt: Date;
          };
      }
    | { status: 'not_found' | 'expired' | 'revoked' };

/**
 * Resolves a short link code and verifies expiration + revocation.
 */
export async function resolvePublicShortLink(rawCode: string): Promise<ResolveShortLinkResult> {
    const trimmed = (rawCode || '').trim();
    if (!SHORT_CODE_REGEX.test(trimmed)) {
        return { status: 'not_found' };
    }

    const code = trimmed.toLowerCase();
    const record = await prisma.publicShortLink.findUnique({
        where: { code },
        select: {
            id: true,
            code: true,
            docType: true,
            docId: true,
            targetPath: true,
            expiresAt: true,
            revokedAt: true,
            createdAt: true,
        },
    });

    if (!record) {
        return { status: 'not_found' };
    }

    if (record.revokedAt) {
        return { status: 'revoked' };
    }

    const now = new Date();
    if (record.expiresAt.getTime() <= now.getTime()) {
        return { status: 'expired' };
    }

    const revokedBeforeSec = await getDocRevokedBeforeSec(record.docId);
    const createdSec = Math.floor(record.createdAt.getTime() / 1000);
    if (revokedBeforeSec > 0 && createdSec < revokedBeforeSec) {
        return { status: 'revoked' };
    }

    return {
        status: 'ok',
        record: {
            id: record.id,
            code: record.code,
            docType: record.docType,
            docId: record.docId,
            targetPath: record.targetPath,
            expiresAt: record.expiresAt,
            createdAt: record.createdAt,
        },
    };
}
