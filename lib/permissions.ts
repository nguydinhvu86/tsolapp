export const RESOURCES = [
    { id: 'USERS', name: 'Người dùng' },
    { id: 'CONTRACTS', name: 'Hợp đồng' },
    { id: 'CUSTOMERS', name: 'Khách hàng' },
    { id: 'QUOTES', name: 'Báo giá' },
    { id: 'HANDOVERS', name: 'Biên bản bàn giao' },
    { id: 'PAYMENTS', name: 'Thanh toán' },
    { id: 'DISPATCHES', name: 'Công văn' },
    { id: 'TEMPLATES', name: 'Biểu mẫu' },
    { id: 'TASKS', name: 'Công việc' },
    { id: 'PRODUCTS', name: 'Sản phẩm & Dịch vụ' },
    { id: 'WAREHOUSES', name: 'Kho hàng' },
    { id: 'INVENTORY_TX', name: 'Giao dịch kho' },
    { id: 'SUPPLIERS', name: 'Nhà cung cấp' },
    { id: 'PURCHASE_REQUISITIONS', name: 'Yêu cầu mua hàng' },
    { id: 'PURCHASE_ORDERS', name: 'Đơn mua hàng' },
    { id: 'PURCHASE_BILLS', name: 'Hóa đơn mua hàng' },
    { id: 'PURCHASE_PAYMENTS', name: 'Thanh toán mua hàng' },
    { id: 'SALES_ESTIMATES', name: 'Báo giá / Ước tính' },
    { id: 'SALES_ORDERS', name: 'Đơn bán hàng' },
    { id: 'SALES_INVOICES', name: 'Hóa đơn bán hàng' },
    { id: 'SALES_PAYMENTS', name: 'Thanh toán bán hàng' },
    { id: 'SALES_EXPENSES', name: 'Chi phí' },
    { id: 'CALL_CENTER', name: 'Tổng Đài PBX' },
    { id: 'ACCOUNTING', name: 'Kế toán' },
    { id: 'SETTINGS', name: 'Cài đặt hệ thống' },
    { id: 'PROJECTS', name: 'Dự án' },
    { id: 'ROLES', name: 'Quản lý Nhóm Quyền' },
    { id: 'ATTENDANCE', name: 'Chấm Công & Nghỉ Phép' },
    { id: 'EMPLOYEES', name: 'Hồ Sơ Nhân Sự' },
    { id: 'PAYROLL', name: 'Bảng Lương' },
    { id: 'RECRUITMENT', name: 'Tuyển Dụng' },
    { id: 'MONITORING', name: 'Giám Sát Ping' },
    { id: 'MARKETING', name: 'Chiến dịch Marketing' },
    { id: 'LIBRARY', name: 'T-Drive & Tài Liệu' },
    { id: 'LEADS', name: 'Cơ Hội Bán Hàng (Leads)' },
    { id: 'ECATALOGS', name: 'E-Catalog' },
] as const;

export const ACTIONS = [
    { id: 'VIEW_ALL', name: 'Xem Toàn Bộ' },
    { id: 'VIEW_OWN', name: 'Xem Của Tôi' },
    { id: 'CREATE', name: 'Thêm mới' },
    { id: 'EDIT', name: 'Sửa' },
    { id: 'DELETE', name: 'Xóa' }
] as const;

export type ResourceId = typeof RESOURCES[number]['id'];
export type ActionId = typeof ACTIONS[number]['id'];

// Helper class to generate and check permissions
export class PermissionHelper {
    static generateCode(resource: ResourceId, action: ActionId): string {
        return `${resource}_${action}`;
    }

    // Special standalone permissions that don't fit the CRUD matrix
    static readonly VIEW_DASHBOARD = 'VIEW_DASHBOARD';
    static readonly VIEW_EXECUTIVE_BI = 'VIEW_EXECUTIVE_BI';
    static readonly USE_SOFTPHONE = 'USE_SOFTPHONE';

    // Generates a flat list of all possible permission strings
    static getAllPermissions(): string[] {
        const perms: string[] = [this.VIEW_DASHBOARD, this.VIEW_EXECUTIVE_BI, this.USE_SOFTPHONE];
        for (const r of RESOURCES) {
            for (const a of ACTIONS) {
                perms.push(this.generateCode(r.id, a.id));
            }
        }
        return perms;
    }
}

// Helper to quickly apply View All / View Own matrix
export function buildViewFilter(
    userId: string,
    permissions: string[],
    resource: ResourceId,
    creatorField: string = 'creatorId',
    includeManagers: boolean = false,
    role?: string
): any {
    if (!userId || role === 'CUSTOMER') {
        return { id: 'UNAUTHORIZED_NO_ACCESS' };
    }
    if (role === 'ADMIN' || permissions?.includes('ADMIN') || permissions?.includes(`${resource}_VIEW_ALL`)) {
        return {}; // Can view everything
    }
    if (permissions.includes(`${resource}_VIEW_OWN`)) {
        if (includeManagers) {
            return {
                OR: [
                    { [creatorField]: userId },
                    { managers: { some: { id: userId } } }
                ]
            };
        }
        return { [creatorField]: userId }; // Can only view own
    }
    // If no view permission
    return { id: 'UNAUTHORIZED_NO_ACCESS' };
}

// ---------------------------------------------------------------------------
// SERVER ACTION AUTHORIZATION HELPERS
// ---------------------------------------------------------------------------

import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "./authOptions";

export function hasMatchingPermission(
    userPermissions: string[] = [],
    role: string | undefined,
    requiredPerm: string | string[]
): boolean {
    if (role === 'CUSTOMER') return false;
    if (role === 'ADMIN' || userPermissions.includes('ADMIN')) return true;

    const checkSingle = (perm: string) => {
        if (userPermissions.includes(perm)) return true;
        if (perm.endsWith('_VIEW')) {
            const base = perm.replace('_VIEW', '');
            return userPermissions.includes(`${base}_VIEW_ALL`) || userPermissions.includes(`${base}_VIEW_OWN`);
        }
        return false;
    };

    if (Array.isArray(requiredPerm)) {
        return requiredPerm.some(checkSingle);
    }
    return checkSingle(requiredPerm);
}

/**
 * Ensures caller is an authenticated internal staff member (rejects unauthenticated & CUSTOMER).
 */
export async function requireStaffSession(throwError: boolean = true) {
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
