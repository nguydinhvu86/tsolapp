'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { encryptSensitive, decryptSensitive } from '@/lib/crypto';
import { recordSecurityAuditLog } from '@/lib/audit-log';
import { revokeAllTrustedDevices } from '@/lib/trusted-device';
import { stripSensitiveUserFields } from '@/lib/prisma-safe';

const PROTECTED_LEADERSHIP_ROLES = new Set(['ADMIN', 'MANAGER', 'CEO', 'CFO', 'DIRECTOR']);

// Kiểm tra quyền với fallback cho Admin chưa gán nhóm
async function checkUserPermission(action: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') throw new Error('Unauthorized');

    if (session.user.role === 'ADMIN' || (session.user.permissions as string[])?.includes('ADMIN')) {
        return session;
    }

    const perms = (session.user.permissions as string[]) || [];
    const hasPerm = perms.includes(`USERS_${action}`);

    if (!hasPerm) {
        throw new Error('Unauthorized');
    }
    return session;
}

// Kiểm tra quyền Admin tuyệt đối cho cấu hình Role gốc
async function checkAdmin() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
        throw new Error('Unauthorized');
    }
    return session;
}

export async function getUsers() {
    const session = await checkUserPermission('VIEW_ALL');
    const isAdmin = session.user.role === 'ADMIN' || (session.user.permissions as string[])?.includes('ADMIN');
    const users = await prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            permissions: true,
            permissionGroupId: true,
            permissionGroup: {
                select: {
                    id: true,
                    name: true,
                    permissions: true
                }
            },
            extension: true,
            sipPassword: true,
            createdAt: true
        } // Không trả về password hash cho client
    });
    return users.map(u => {
        let parsedPermissions = [];
        try {
            parsedPermissions = JSON.parse(u.permissions || "[]");
        } catch (e) {
            console.error("Lỗi parse JSON permissions cho user", u.email, e);
        }
        return {
            ...u,
            // Only ADMIN receives decrypted SIP credentials across all employees
            sipPassword: isAdmin ? decryptSensitive(u.sipPassword) : null,
            permissions: parsedPermissions as string[]
        };
    });
}

// Data form tạo User
export type CreateUserData = {
    email: string;
    name: string;
    role: string;
    password?: string;
    permissionGroupId?: string;
    permissions?: string[]; // Legacy/override
    extension?: string;
    sipPassword?: string;
};

export async function createUser(data: CreateUserData) {
    const session = await checkUserPermission('CREATE');
    const isCallerAdmin = session.user.role === 'ADMIN';

    // Chặn non-ADMIN tạo tài khoản đặc quyền ADMIN hoặc gán quyền/nhóm quyền
    if (!isCallerAdmin) {
        if ((data.role || '').toUpperCase() === 'ADMIN') {
            throw new Error('Forbidden: Chỉ Quản trị viên tối cao (ADMIN) mới được tạo tài khoản ADMIN.');
        }
        if (data.permissionGroupId) {
            throw new Error('Forbidden: Chỉ Quản trị viên tối cao (ADMIN) mới được gán nhóm quyền.');
        }
        if (data.permissions?.some(p => p === 'ADMIN' || p.startsWith('ROLES_'))) {
            throw new Error('Forbidden: Không thể tự gán quyền quản trị hệ thống.');
        }
    }

    const rawPassword = (data.password || '').trim();
    if (rawPassword.length < 8) {
        throw new Error('Mật khẩu là bắt buộc và phải có tối thiểu 8 ký tự.');
    }
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const checkExist = await prisma.user.findUnique({
        where: { email: data.email }
    });

    if (checkExist) {
        throw new Error('Email đã tồn tại trong hệ thống!');
    }

    const dataPayload: any = {
        email: data.email,
        name: data.name,
        role: isCallerAdmin ? (data.role || 'USER') : (data.role === 'ADMIN' ? 'USER' : (data.role || 'USER')),
        password: hashedPassword,
        permissions: JSON.stringify(isCallerAdmin ? (data.permissions || []) : (data.permissions || []).filter(p => p !== 'ADMIN' && !p.startsWith('ROLES_'))),
        isActive: true,
        dashboardConfig: "{}",
        sidebarOrder: "[]",
        customerMenuOrder: "[]",
        extension: data.extension || null,
        sipPassword: encryptSensitive(data.sipPassword)
    };

    if (isCallerAdmin && data.permissionGroupId) {
        dataPayload.permissionGroupId = data.permissionGroupId;
    }

    const newUser = await prisma.user.create({
        data: dataPayload
    });

    await recordSecurityAuditLog({
        userId: (session.user as any).id,
        entityType: 'USER',
        entityId: newUser.id,
        action: 'CREATE_USER',
        details: `Tạo tài khoản nhân viên ${newUser.email} (role=${newUser.role})`,
        newData: { email: newUser.email, role: newUser.role, permissionGroupId: newUser.permissionGroupId },
    });

    revalidatePath('/users');
    return stripSensitiveUserFields(newUser);
}

// Data form cập nhật User
export type UpdateUserData = {
    email?: string;
    name?: string;
    role?: string;
    password?: string;
    permissionGroupId?: string;
    permissions?: string[];
    extension?: string;
    sipPassword?: string;
};

export async function updateUser(id: string, data: UpdateUserData) {
    const session = (await getServerSession(authOptions)) as any;
    if (!session?.user?.id || session.user.role === 'CUSTOMER') throw new Error('Unauthorized');
    const perms = (session.user.permissions as string[]) || [];
    const hasPerm = perms.includes(`USERS_EDIT`);
    const isCallerAdmin = session.user.role === 'ADMIN' || perms.includes('ADMIN');

    if (!hasPerm && !isCallerAdmin) throw new Error('Unauthorized');

    const targetUser = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!targetUser) throw new Error('Người dùng không tồn tại');

    // Chống leo thang đặc quyền: non-ADMIN không được chỉnh sửa tài khoản ADMIN/Lãnh đạo hoặc thay đổi role/nhóm quyền/permissions
    if (!isCallerAdmin) {
        if (PROTECTED_LEADERSHIP_ROLES.has((targetUser.role || '').toUpperCase())) {
            throw new Error('Forbidden: Bạn không có quyền chỉnh sửa tài khoản Quản trị viên / Ban lãnh đạo.');
        }
        if (data.role !== undefined || data.permissions !== undefined || data.permissionGroupId !== undefined) {
            throw new Error('Forbidden: Chỉ Quản trị viên tối cao (ADMIN) mới có quyền thay đổi Vai trò hoặc Nhóm quyền.');
        }
    }

    const updateData: any = {};
    if (data.email) updateData.email = data.email;
    if (data.name !== undefined) updateData.name = data.name;

    // Ngăn chặn admin tự hạ quyền của chính mình để tránh mất quyền quản trị hệ thống
    if (data.role && isCallerAdmin) {
        if (id === session.user.id && data.role !== 'ADMIN') {
            throw new Error('Bạn không thể tự gỡ quyền ADMIN của chính mình.');
        }
        updateData.role = data.role;
    }

    // Nếu admin muốn đổi password của tài khoản này
    if (data.password && data.password.trim() !== '') {
        if (data.password.trim().length < 8) {
            throw new Error('Mật khẩu mới phải có tối thiểu 8 ký tự.');
        }
        updateData.password = await bcrypt.hash(data.password.trim(), 10);
    }

    if (data.permissions !== undefined && isCallerAdmin) {
        updateData.permissions = JSON.stringify(data.permissions);
    }

    if (data.permissionGroupId !== undefined && isCallerAdmin) {
        updateData.permissionGroupId = data.permissionGroupId;
    }

    if (data.extension !== undefined) {
        updateData.extension = data.extension || null;
    }

    if (data.sipPassword !== undefined) {
        updateData.sipPassword = encryptSensitive(data.sipPassword);
    }

    const updatedUser = await prisma.user.update({
        where: { id },
        data: updateData
    });

    // Thu hồi phiên JWT cũ ngay lập tức nếu thay đổi mật khẩu, vai trò hoặc quyền
    if (
        (data.password && data.password.trim() !== '') ||
        data.role !== undefined ||
        data.permissions !== undefined ||
        data.permissionGroupId !== undefined
    ) {
        const nowSec = Math.floor(Date.now() / 1000) + 1;
        await prisma.systemSetting.upsert({
            where: { key: `AUTH_REVOKED_BEFORE_${id}` },
            create: { key: `AUTH_REVOKED_BEFORE_${id}`, value: String(nowSec), description: 'JWT revocation timestamp on privilege/password change' },
            update: { value: String(nowSec) },
        }).catch(() => {});
        await revokeAllTrustedDevices(id);
    }

    await recordSecurityAuditLog({
        userId: session.user.id,
        entityType: 'USER',
        entityId: id,
        action: 'UPDATE_USER',
        details: `Cập nhật thông tin / phân quyền tài khoản ${updatedUser.email} (role=${updatedUser.role})`,
        oldData: { role: targetUser.role },
        newData: {
            email: updatedUser.email,
            role: updatedUser.role,
            permissionGroupId: updatedUser.permissionGroupId,
            passwordChanged: Boolean(data.password && data.password.trim() !== ''),
        },
    });

    revalidatePath('/users');
    return stripSensitiveUserFields(updatedUser);
}

export async function deleteUser(id: string) {
    const session = await checkUserPermission('DELETE');
    const isCallerAdmin = session.user.role === 'ADMIN';

    if (id === session.user.id) {
        throw new Error('Bạn không thể tự xóa tài khoản của chính mình.');
    }

    const target = await prisma.user.findUnique({ where: { id }, select: { email: true, role: true } });
    if (target?.role === 'ADMIN' && !isCallerAdmin) {
        throw new Error('Forbidden: Không thể xóa tài khoản Quản trị viên (ADMIN).');
    }

    await prisma.user.delete({
        where: { id }
    });

    await recordSecurityAuditLog({
        userId: (session.user as any).id,
        entityType: 'USER',
        entityId: id,
        action: 'DELETE_USER',
        details: `Xóa tài khoản nhân viên ${target?.email || id} (role=${target?.role || 'UNKNOWN'})`,
        oldData: target || undefined,
    });

    revalidatePath('/users');
    return true;
}

// ----------------------------------------------------------------------------
// PERMISSION GROUP ACTIONS
// ----------------------------------------------------------------------------

export async function getPermissionGroups() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        throw new Error('Unauthorized');
    }
    const perms = (session.user.permissions as string[]) || [];
    const isAllowed =
        session.user.role === 'ADMIN' ||
        perms.includes('ADMIN') ||
        perms.includes('ROLES_VIEW_ALL') ||
        perms.includes('ROLES_VIEW_OWN') ||
        perms.includes('USERS_VIEW_ALL') ||
        perms.includes('USERS_CREATE') ||
        perms.includes('USERS_EDIT');
    if (!isAllowed) {
        throw new Error('Unauthorized');
    }
    const groups = await prisma.permissionGroup.findMany({
        include: {
            _count: {
                select: { users: true }
            }
        },
        orderBy: { createdAt: 'asc' }
    });
    return groups.map(g => {
        let parsedPermissions = [];
        try {
            parsedPermissions = JSON.parse(g.permissions || "[]");
        } catch (e) {
            console.error("Lỗi parse JSON permissions cho group", g.name, e);
        }
        return {
            ...g,
            permissions: parsedPermissions as string[]
        };
    });
}

export type PermissionGroupData = {
    name: string;
    description?: string;
    permissions: string[];
};

export async function createPermissionGroup(data: PermissionGroupData) {
    const session = await checkAdmin();
    const cleanName = (data.name || '').trim();
    if (!cleanName) {
        throw new Error('Tên nhóm quyền không được để trống.');
    }

    const existing = await prisma.permissionGroup.findUnique({
        where: { name: cleanName }
    });
    if (existing) throw new Error('Tên nhóm quyền đã tồn tại.');

    const group = await prisma.permissionGroup.create({
        data: {
            name: cleanName,
            description: (data.description || '').trim() || null,
            permissions: JSON.stringify(data.permissions)
        }
    });

    await recordSecurityAuditLog({
        userId: (session.user as any).id,
        entityType: 'PERMISSION_GROUP',
        entityId: group.id,
        action: 'CREATE_PERMISSION_GROUP',
        details: `Tạo nhóm quyền "${group.name}" (${data.permissions.length} quyền)`,
        newData: { name: group.name, permissions: data.permissions },
    });

    // Nơi nào dùng revalidate? Thường ở danh sách
    revalidatePath('/users', 'layout');
    revalidatePath('/users/roles');
    return group;
}

export async function updatePermissionGroup(id: string, data: PermissionGroupData) {
    const session = await checkAdmin();
    const cleanName = (data.name || '').trim();

    const target = await prisma.permissionGroup.findUnique({ where: { id } });
    if (!target) throw new Error('Nhóm không tồn tại.');
    if (!target.isSystem && !cleanName) {
        throw new Error('Tên nhóm quyền không được để trống.');
    }
    if (target.isSystem && target.name !== data.name) {
        throw new Error('Không thể đổi tên nhóm hệ thống mặc định.');
    } // Vẫn cho phép cập nhật quyền của nhóm hệ thống nếu admin muốn.

    const group = await prisma.permissionGroup.update({
        where: { id },
        data: {
            name: target.isSystem ? undefined : cleanName, // Không đổi tên nếu system
            description: (data.description || '').trim() || null,
            permissions: JSON.stringify(data.permissions)
        }
    });

    await recordSecurityAuditLog({
        userId: (session.user as any).id,
        entityType: 'PERMISSION_GROUP',
        entityId: group.id,
        action: 'UPDATE_PERMISSION_GROUP',
        details: `Cập nhật ma trận quyền nhóm "${group.name}" (${data.permissions.length} quyền)`,
        oldData: { name: target.name, permissions: target.permissions },
        newData: { name: group.name, permissions: data.permissions },
    });

    revalidatePath('/users', 'layout');
    revalidatePath('/users/roles');
    return group;
}

export async function deletePermissionGroup(id: string) {
    const session = await checkAdmin();

    const target = await prisma.permissionGroup.findUnique({ where: { id } });
    if (!target) throw new Error('Nhóm không tồn tại.');
    if (target.isSystem) {
        throw new Error('Không thể xóa nhóm hệ thống mặc định.');
    }

    const affectedUsers = await prisma.user.findMany({
        where: { permissionGroupId: id },
        select: { id: true }
    });

    // Unassign users or block deletion? Let's just set users to NULL
    await prisma.user.updateMany({
        where: { permissionGroupId: id },
        data: { permissionGroupId: null }
    });

    if (affectedUsers.length > 0) {
        const nowSec = Math.floor(Date.now() / 1000) + 1;
        for (const u of affectedUsers) {
            await prisma.systemSetting.upsert({
                where: { key: `AUTH_REVOKED_BEFORE_${u.id}` },
                create: { key: `AUTH_REVOKED_BEFORE_${u.id}`, value: String(nowSec), description: 'JWT revocation timestamp on permission group delete' },
                update: { value: String(nowSec) },
            }).catch(() => {});
        }
    }

    await prisma.permissionGroup.delete({
        where: { id }
    });

    await recordSecurityAuditLog({
        userId: (session.user as any).id,
        entityType: 'PERMISSION_GROUP',
        entityId: id,
        action: 'DELETE_PERMISSION_GROUP',
        details: `Xóa nhóm quyền "${target.name}" (gỡ khỏi ${affectedUsers.length} nhân viên)`,
        oldData: { name: target.name, permissions: target.permissions },
    });

    revalidatePath('/users', 'layout');
    revalidatePath('/users/roles');
    return true;
}
