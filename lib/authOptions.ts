import { PermissionHelper } from '@/lib/permissions';
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { authenticator } from "@otplib/preset-default";
import { triggerPusherEvent } from "@/lib/pusher-server";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";
import { decryptSensitive } from "@/lib/crypto";
import {
    DEFAULT_SESSION_MAX_AGE,
    TRUSTED_DEVICE_COOKIE,
    TRUSTED_SESSION_MAX_AGE,
    extractCookieFromHeader,
    isTrustedDeviceActive,
    parseUserAgentDevice,
    verifyTrustedDeviceToken,
} from "@/lib/trusted-device";

const INVALID_CREDENTIALS_ERROR = "Email hoặc mật khẩu không chính xác";

function isManagementLevelUser(role?: string | null): boolean {
    const upperRole = (role || '').toUpperCase().trim();
    return ['ADMIN', 'MANAGER', 'DIRECTOR', 'CEO', 'CFO', 'LEADER'].includes(upperRole);
}

function buildMergedUserPermissions(user: {
    role: string;
    permissions?: string | null;
    permissionGroup?: { permissions?: string | null } | null;
}): string[] {
    const userPerms = JSON.parse(user.permissions || "[]");
    const groupPerms = user.permissionGroup ? JSON.parse(user.permissionGroup.permissions || "[]") : [];
    const rawPerms = Array.from(new Set([...userPerms, ...groupPerms]));
    const mergedPerms = new Set<string>();

    for (const p of rawPerms) {
        if (p.endsWith('_VIEW')) {
            const base = p.replace('_VIEW', '');
            if (!rawPerms.includes(`${base}_VIEW_ALL`) && !rawPerms.includes(`${base}_VIEW_OWN`)) {
                mergedPerms.add(`${base}_VIEW_ALL`);
                mergedPerms.add(`${base}_VIEW_OWN`);
            }
        } else {
            mergedPerms.add(p);
        }
    }

    if (user.role === 'ADMIN') {
        PermissionHelper.getAllPermissions().forEach(p => mergedPerms.add(p));
        mergedPerms.add('ADMIN');
    }

    if (isManagementLevelUser(user.role)) {
        mergedPerms.add('VIEW_EXECUTIVE_BI');
    }

    return Array.from(mergedPerms);
}

async function recordInternalUserLogin(userId: string, req: any): Promise<void> {
    const userAgent = (req?.headers as any)?.['user-agent'] || 'Bị ẩn/Không xác định';
    const { deviceName: deviceStr } = parseUserAgentDevice(userAgent);
    const ipAddress = String((req?.headers as any)?.['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim();

    try {
        await prisma.user.update({
            where: { id: userId },
            data: {
                lastLoginAt: new Date(),
                currentPlatform: deviceStr
            }
        });

        await (prisma as any).loginLog.create({
            data: {
                userId,
                ipAddress,
                userAgent,
                platform: deviceStr
            }
        });
    } catch (e) {
        console.error("Lỗi ghi log đăng nhập", e);
    }
}

function getNextAuthSecret(): string {
    const configured = process.env.NEXTAUTH_SECRET;
    if (configured) return configured;
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
        throw new Error('NEXTAUTH_SECRET environment variable must be configured in production');
    }
    return 'dev-local-only-nextauth-secret';
}

export const authOptions: NextAuthOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email", placeholder: "admin@example.com" },
                password: { label: "Mật khẩu", type: "password" },
                token: { label: "Mã 2FA (nếu có)", type: "text" },
                trustDevice: { label: "Tin cậy thiết bị", type: "text" },
                trustedDeviceLogin: { label: "Đăng nhập tự động thiết bị tin cậy", type: "text" }
            },
            async authorize(credentials, req) {
                const reqIp = String((req?.headers as any)?.['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim();
                const cookieHeader = (req?.headers as any)?.cookie as string | undefined;
                const trustedCookieVal = extractCookieFromHeader(cookieHeader, TRUSTED_DEVICE_COOKIE);

                // Seamless auto-login via HttpOnly trusted device cookie
                if (credentials?.trustedDeviceLogin === 'true') {
                    const rlTrustedIp = checkRateLimit(`login:trusted:ip:${reqIp}`, 30, 15 * 60 * 1000);
                    if (!rlTrustedIp.allowed) {
                        throw new Error('TRUSTED_DEVICE_RATE_LIMITED');
                    }
                    const verified = await verifyTrustedDeviceToken(trustedCookieVal, {
                        touchLastUsed: true,
                        ipAddress: reqIp,
                    });
                    if (!verified.valid) {
                        throw new Error('TRUSTED_DEVICE_INVALID');
                    }

                    const trustedUser = await prisma.user.findUnique({
                        where: { id: verified.userId },
                        include: { permissionGroup: true }
                    });
                    if (!trustedUser || !trustedUser.isActive) {
                        throw new Error('TRUSTED_DEVICE_INVALID');
                    }

                    await recordInternalUserLogin(trustedUser.id, req);

                    return {
                        id: trustedUser.id,
                        email: trustedUser.email,
                        name: trustedUser.name,
                        role: trustedUser.role,
                        avatar: trustedUser.avatar,
                        twoFactorEnabled: trustedUser.twoFactorEnabled,
                        trustedDevice: true,
                        trustedDeviceId: verified.device.id,
                        permissions: buildMergedUserPermissions(trustedUser),
                    };
                }

                if (!credentials?.email || !credentials?.password) {
                    throw new Error("Vui lòng nhập đầy đủ email và mật khẩu");
                }

                const rawEmail = credentials.email.trim().toLowerCase();
                const rlEmail = checkRateLimit(`login:email:${rawEmail}`, 12, 15 * 60 * 1000);
                const rlIp = checkRateLimit(`login:ip:${reqIp}`, 30, 15 * 60 * 1000);
                if (!rlEmail.allowed || !rlIp.allowed) {
                    throw new Error(`Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau ${Math.max(rlEmail.retryAfterSeconds, rlIp.retryAfterSeconds)} giây.`);
                }

                const user = await prisma.user.findUnique({
                    where: { email: rawEmail },
                    include: { permissionGroup: true }
                });

                if (!user || !user.password) {
                    // Cố gắng tìm và chứng thực quyền truy cập Customer
                    const customer = await prisma.customer.findUnique({
                        where: { email: rawEmail },
                    });
                    if (customer && customer.password) {
                        const isCustomerValid = await bcrypt.compare(credentials.password, customer.password);
                        if (!isCustomerValid) throw new Error(INVALID_CREDENTIALS_ERROR);
                        
                        await prisma.customer.update({
                            where: { id: customer.id },
                            data: { lastLoginAt: new Date() }
                        });

                        // Thông báo cho admin theo yêu cầu
                        try {
                            const managers = await prisma.user.findMany({
                                where: {
                                    OR: [
                                        { role: 'ADMIN' },
                                        { managedCustomers: { some: { id: customer.id } } }
                                    ]
                                },
                                select: { id: true }
                            });
                            
                            const notifs = managers.map(m => ({
                                userId: m.id,
                                title: "Khách hàng đăng nhập",
                                message: `Khách hàng ${customer.name} vừa đăng nhập vào hệ thống khách hàng.`,
                                type: "INFO",
                                link: `/customers/${customer.id}`
                            }));
                            if (notifs.length > 0) {
                                await prisma.notification.createMany({ data: notifs });
                            }
                            await triggerPusherEvent('admin-channel', 'customer-login', {
                                customerId: customer.id,
                                customerName: customer.name,
                                message: `Khách hàng ${customer.name} vừa đăng nhập.`
                            });
                        } catch (e) { console.error("Notification Error:", e) }

                        return {
                            id: customer.id,
                            email: customer.email,
                            name: customer.name,
                            role: "CUSTOMER",
                            avatar: null,
                            twoFactorEnabled: false,
                            permissions: []
                        };
                    }
                    throw new Error(INVALID_CREDENTIALS_ERROR);
                }

                if (!user.isActive) {
                    throw new Error(INVALID_CREDENTIALS_ERROR);
                }

                const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

                if (!isPasswordValid) {
                    throw new Error(INVALID_CREDENTIALS_ERROR);
                }

                // Check if current browser already carries a valid trusted-device cookie for this user
                let verifiedDeviceId: string | undefined;
                if (trustedCookieVal) {
                    const existingTrust = await verifyTrustedDeviceToken(trustedCookieVal, {
                        touchLastUsed: true,
                        ipAddress: reqIp,
                    });
                    if (existingTrust.valid && existingTrust.userId === user.id) {
                        verifiedDeviceId = existingTrust.device.id;
                    }
                }

                // Check 2FA if enabled (skip if this device is already trusted for this user)
                if (user.twoFactorEnabled && !verifiedDeviceId) {
                    const providedToken = credentials.token?.trim() === "undefined" || !credentials.token?.trim() ? "" : credentials.token.trim();
                    if (!providedToken) {
                        throw new Error("2FA_REQUIRED");
                    }
                    // Tight clock-skew tolerance (+/- 60 seconds)
                    authenticator.options = { window: 2 };

                    const decryptedTwoFactorSecret = decryptSensitive(user.twoFactorSecret);
                    const isValidToken = Boolean(
                        decryptedTwoFactorSecret &&
                        authenticator.verify({
                            token: providedToken,
                            secret: decryptedTwoFactorSecret
                        })
                    );

                    if (!isValidToken) {
                        throw new Error("Mã 2FA không hợp lệ");
                    }
                }

                resetRateLimit(`login:email:${rawEmail}`);
                await recordInternalUserLogin(user.id, req);

                const isTrusted = credentials.trustDevice === 'true' || Boolean(verifiedDeviceId);

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role,
                    avatar: user.avatar,
                    twoFactorEnabled: user.twoFactorEnabled,
                    trustedDevice: isTrusted,
                    trustedDeviceId: verifiedDeviceId,
                    permissions: buildMergedUserPermissions(user),
                };
            }
        })
    ],
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            const nowSec = Math.floor(Date.now() / 1000);

            // Initial sign in
            if (user) {
                token.id = user.id;
                token.role = user.role;
                token.avatar = user.avatar;
                token.twoFactorEnabled = user.twoFactorEnabled;
                token.permissions = user.permissions;
                token.trustedDevice = Boolean(user.trustedDevice);
                token.trustedDeviceId = user.trustedDeviceId || undefined;
                token.sessionExpiresAt = nowSec + (user.trustedDevice ? TRUSTED_SESSION_MAX_AGE : DEFAULT_SESSION_MAX_AGE);
                token.invalidated = false;
            }

            // Enforce per-session expiry (24h for normal sessions, 90d for trusted devices)
            if (typeof token.sessionExpiresAt === 'number' && nowSec > token.sessionExpiresAt) {
                token.id = "";
                token.role = "";
                token.permissions = [];
                token.invalidated = true;
                return token;
            }

            // Client-side UI preference updates only (never allow permissions/role elevation)
            if (trigger === "update" && session) {
                if (session.avatar !== undefined) token.avatar = session.avatar;
                if (session.trustedDeviceId && typeof session.trustedDeviceId === 'string' && token.id) {
                    const active = await isTrustedDeviceActive(token.id as string, session.trustedDeviceId).catch(() => false);
                    if (active) {
                        token.trustedDevice = true;
                        token.trustedDeviceId = session.trustedDeviceId;
                        token.sessionExpiresAt = nowSec + TRUSTED_SESSION_MAX_AGE;
                    }
                }
            }

            // LIVE SYNC: On every session check, query DB to ensure role/permissions are still valid
            if (token?.id && !token.invalidated) {
                try {
                    if (token.role === 'CUSTOMER') {
                        const dbCustomer = await prisma.customer.findUnique({
                            where: { id: token.id as string },
                            select: { id: true, name: true, email: true }
                        });
                        if (!dbCustomer) {
                            token.id = "";
                            token.role = "";
                            token.permissions = [];
                            token.invalidated = true;
                            return token;
                        }
                        const revokedSetting = await prisma.systemSetting.findUnique({
                            where: { key: `AUTH_REVOKED_BEFORE_${dbCustomer.id}` },
                            select: { value: true }
                        }).catch(() => null);
                        const revokedBeforeSec = revokedSetting?.value ? Number(revokedSetting.value) : 0;
                        const tokenIatSec = typeof token.iat === 'number' ? token.iat : 0;
                        if (revokedBeforeSec > 0 && tokenIatSec > 0 && tokenIatSec < revokedBeforeSec) {
                            token.id = "";
                            token.role = "";
                            token.permissions = [];
                            token.invalidated = true;
                            return token;
                        }
                        token.permissions = [];
                        return token;
                    }

                    const dbUser = await prisma.user.findUnique({
                        where: { id: token.id as string },
                        include: { permissionGroup: true }
                    });
                    if (dbUser && dbUser.isActive) {
                        const revokedSetting = await prisma.systemSetting.findUnique({
                            where: { key: `AUTH_REVOKED_BEFORE_${dbUser.id}` },
                            select: { value: true }
                        }).catch(() => null);
                        const revokedBeforeSec = revokedSetting?.value ? Number(revokedSetting.value) : 0;
                        const tokenIatSec = typeof token.iat === 'number' ? token.iat : 0;
                        if (revokedBeforeSec > 0 && tokenIatSec > 0 && tokenIatSec < revokedBeforeSec) {
                            token.id = "";
                            token.role = "";
                            token.permissions = [];
                            token.invalidated = true;
                            return token;
                        }

                        // If this session is bound to a specific trusted device, ensure it hasn't been revoked
                        if (token.trustedDevice && token.trustedDeviceId) {
                            const deviceActive = await isTrustedDeviceActive(dbUser.id, token.trustedDeviceId as string);
                            if (!deviceActive) {
                                token.id = "";
                                token.role = "";
                                token.permissions = [];
                                token.invalidated = true;
                                return token;
                            }
                        }

                        token.role = dbUser.role;
                        token.name = dbUser.name;
                        token.avatar = dbUser.avatar;
                        token.twoFactorEnabled = dbUser.twoFactorEnabled;
                        if (dbUser.role === 'ADMIN') {
                            const adminPerms = new Set(PermissionHelper.getAllPermissions());
                            adminPerms.add('ADMIN');
                            token.permissions = Array.from(adminPerms);
                        } else {
                            const userPerms = JSON.parse(dbUser.permissions || "[]");
                            const groupPerms = dbUser.permissionGroup ? JSON.parse(dbUser.permissionGroup.permissions || "[]") : [];
                            const rawPerms = Array.from(new Set([...userPerms, ...groupPerms]));

                            const upgradedPerms = new Set<string>();
                            for (const p of rawPerms) {
                                if (p.endsWith('_VIEW')) {
                                    const base = p.replace('_VIEW', '');
                                    // Only grant legacy VIEW_ALL access if the role hasn't been reconfigured with granular controls yet
                                    if (!rawPerms.includes(`${base}_VIEW_ALL`) && !rawPerms.includes(`${base}_VIEW_OWN`)) {
                                        upgradedPerms.add(`${base}_VIEW_ALL`);
                                        upgradedPerms.add(`${base}_VIEW_OWN`);
                                    }
                                } else {
                                    upgradedPerms.add(p);
                                }
                            }
                            if (isManagementLevelUser(dbUser.role)) {
                                upgradedPerms.add('VIEW_EXECUTIVE_BI');
                            }
                            token.permissions = Array.from(upgradedPerms);
                        }
                    } else {
                        // User deleted, inactive, or DB reset: invalidate session token
                        token.id = "";
                        token.role = "";
                        token.permissions = [];
                        token.invalidated = true;
                    }
                } catch (error) {
                    console.error("JWT live DB sync failed", error);
                }
            }

            return token;
        },
        async session({ session, token }) {
            if (token && session.user) {
                if (!token.id || token.invalidated) {
                    session.user.id = "";
                    session.user.role = "";
                    session.user.permissions = [];
                    return session;
                }
                session.user.id = token.id as string;
                session.user.role = token.role as string;
                session.user.name = token.name as string | null | undefined;
                session.user.avatar = token.avatar as string | null | undefined;
                session.user.twoFactorEnabled = token.twoFactorEnabled as boolean | undefined;
                session.user.trustedDevice = Boolean(token.trustedDevice);
                session.user.permissions = (token.permissions as string[]) || [];
            }
            return session;
        }
    },
    pages: {
        signIn: '/login', // Định tuyến trang đăng nhập tùy chỉnh
    },
    session: {
        strategy: "jwt",
        maxAge: TRUSTED_SESSION_MAX_AGE,
    },
    jwt: {
        maxAge: TRUSTED_SESSION_MAX_AGE,
    },
    secret: getNextAuthSecret(),
};
