import {
    RESOURCES,
    ACTIONS,
    PermissionHelper,
    buildViewFilter,
    hasMatchingPermission,
    type ResourceId,
    type ActionId,
} from './permissions-shared';

export {
    RESOURCES,
    ACTIONS,
    PermissionHelper,
    buildViewFilter,
    hasMatchingPermission,
    type ResourceId,
    type ActionId,
};

// ---------------------------------------------------------------------------
// SERVER ACTION AUTHORIZATION HELPERS
// ---------------------------------------------------------------------------

import type { Session } from "next-auth";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "./authOptions";

/**
 * Ensures caller is an authenticated internal staff member (rejects unauthenticated & CUSTOMER).
 */
export async function requireStaffSession(throwError?: true): Promise<Session['user']>;
export async function requireStaffSession(throwError: false): Promise<Session['user'] | null>;
export async function requireStaffSession(throwError: boolean = true): Promise<Session['user'] | null> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        if (throwError) throw new Error("Unauthorized: Phiên đăng nhập nội bộ không hợp lệ");
        return null;
    }
    return session.user;
}

/**
 * Page-level Server Component guard: requires authenticated internal staff, optionally with RBAC codes.
 */
export async function requirePagePermission(requiredPerm?: string | string[]) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        redirect('/login');
    }
    if (session.user.role === 'CUSTOMER') {
        redirect('/portal/dashboard');
    }
    if (requiredPerm) {
        const perms = (session.user.permissions as string[]) || [];
        if (!hasMatchingPermission(perms, session.user.role, requiredPerm)) {
            redirect('/dashboard');
        }
    }
    return session;
}

/**
 * Validates if the current user has the required permission string (supports *_VIEW matching *_VIEW_ALL or *_VIEW_OWN).
 * @param requiredPermission e.g., "SUPPLIERS_CREATE"
 * @param throwError If true, throws Error if unauthorized. If false, returns a boolean.
 */
export async function verifyActionPermission(requiredPermission: string | string[], throwError: boolean = true) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id || session.user.role === 'CUSTOMER') {
        if (throwError) throw new Error("Unauthorized: Phiên đăng nhập không hợp lệ");
        return false;
    }

    // ADMIN has universal permission
    const permissions = (session.user.permissions as string[]) || [];
    if (session.user.role === 'ADMIN' || permissions.includes('ADMIN')) return session.user;

    if (!hasMatchingPermission(permissions, session.user.role, requiredPermission)) {
        const label = Array.isArray(requiredPermission) ? requiredPermission.join(' | ') : requiredPermission;
        if (throwError) throw new Error(`Forbidden: Bạn không có quyền thực hiện thao tác này (${label})`);
        return false;
    }

    return session.user;
}

/**
 * Validates ownership logic for EDIT/DELETE actions.
 * First checks if the user has the base EDIT/DELETE permission.
 * Then checks if they have VIEW_ALL (global access) or VIEW_OWN (scoped access).
 */
export async function verifyActionOwnership(
    resourceId: ResourceId,
    actionType: 'EDIT' | 'DELETE',
    recordCreatorId: string,
    recordManagerIds: string[] = []
) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id || session.user.role === 'CUSTOMER') {
        throw new Error("Unauthorized: Phiên đăng nhập không hợp lệ");
    }
    
    // ADMIN has universal permission
    const permissions = (session.user.permissions as string[]) || [];
    if (session.user.role === 'ADMIN' || permissions.includes('ADMIN')) {
        return session.user;
    }

    const baseActionPerm = `${resourceId}_${actionType}`;

    // 1. Check if user actually has the base EDIT or DELETE permission for this resource
    if (!permissions.includes(baseActionPerm)) {
        throw new Error(`Forbidden: Bạn không có quyền thao tác này (${baseActionPerm})`);
    }

    const viewAllPerm = `${resourceId}_VIEW_ALL`;
    const viewOwnPerm = `${resourceId}_VIEW_OWN`;

    // 2. If they have VIEW_ALL, they can edit/delete any record 
    if (permissions.includes(viewAllPerm)) {
        return session.user;
    }

    // 3. Intrinsic Ownership fallback: if they are the creator or explicit manager
    const isOwner = session.user.id === recordCreatorId || recordManagerIds.includes(session.user.id);
    if (isOwner) {
        return session.user;
    }

    // 4. If they only have VIEW_OWN but are not creator/manager
    if (permissions.includes(viewOwnPerm)) {
        throw new Error(`Forbidden: Bản ghi này thuộc về người khác, bạn chỉ có quyền thao tác trên dữ liệu của mình`);
    }

    // 5. No valid scope found
    throw new Error(`Forbidden: Bạn không có quyền xem hoặc thao tác trên bản ghi này.`);
}

export const SAFE_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    avatar: true,
    role: true,
} as const;
