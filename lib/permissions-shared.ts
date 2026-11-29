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

export class PermissionHelper {
    static generateCode(resource: ResourceId, action: ActionId): string {
        return `${resource}_${action}`;
    }

    static readonly VIEW_DASHBOARD = 'VIEW_DASHBOARD';
    static readonly VIEW_EXECUTIVE_BI = 'VIEW_EXECUTIVE_BI';
    static readonly USE_SOFTPHONE = 'USE_SOFTPHONE';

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
        return {};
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
        return { [creatorField]: userId };
    }
    return { id: 'UNAUTHORIZED_NO_ACCESS' };
}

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
