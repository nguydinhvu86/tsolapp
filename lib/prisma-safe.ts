import { requireStaffSession, type ResourceId } from '@/lib/permissions';

export const SAFE_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    avatar: true,
    role: true,
} as const;

export const PUBLIC_COMPANY_SETTING_KEYS = [
    'COMPANY_NAME',
    'COMPANY_FULL_NAME',
    'COMPANY_DISPLAY_NAME',
    'COMPANY_ADDRESS',
    'COMPANY_PHONE',
    'COMPANY_EMAIL',
    'COMPANY_TAX',
    'COMPANY_LOGO',
    'COMPANY_WEBSITE',
    'COMPANY_BANK_INFO',
    'WATERMARK_ENABLED',
    'WATERMARK_TYPE',
    'WATERMARK_TEXT',
    'WATERMARK_IMAGE_URL',
    'WATERMARK_OPACITY',
    'WATERMARK_ROTATION',
    'WATERMARK_COLOR',
    'WATERMARK_SIZE',
    'WATERMARK_DOCUMENTS',
] as const;

export function isValidPositiveAmount(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

export function isValidNonNegativeAmount(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/**
 * Verifies that the authenticated internal staff user has permission to VIEW a specific record:
 * - ADMIN or `${resourceId}_VIEW_ALL` can view any record.
 * - `${resourceId}_VIEW_OWN` can view records they created or manage.
 */
export async function verifyViewOwnership(
    resourceId: ResourceId,
    recordCreatorId?: string | null,
    recordManagerIds: string[] = []
) {
    const user = await requireStaffSession();
    const permissions = ((user as any).permissions as string[]) || [];

    if (user.role === 'ADMIN' || permissions.includes('ADMIN') || permissions.includes(`${resourceId}_VIEW_ALL`)) {
        return user;
    }

    if (permissions.includes(`${resourceId}_VIEW_OWN`)) {
        const isOwner =
            (Boolean(recordCreatorId) && user.id === recordCreatorId) ||
            recordManagerIds.includes(user.id);
        if (isOwner) {
            return user;
        }
        throw new Error('Forbidden: Bản ghi này thuộc về người khác, bạn chỉ có quyền xem dữ liệu của mình');
    }

    throw new Error(`Forbidden: Bạn không có quyền xem dữ liệu này (${resourceId}_VIEW)`);
}

export function stripSensitiveUserFields<T extends Record<string, any>>(user: T): Omit<T, 'password' | 'twoFactorSecret'> {
    if (!user || typeof user !== 'object') return user;
    const { password: _password, twoFactorSecret: _twoFactorSecret, ...safe } = user;
    return safe;
}
