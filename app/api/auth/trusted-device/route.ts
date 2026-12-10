import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import {
    TRUSTED_DEVICE_COOKIE,
    TRUSTED_SESSION_MAX_AGE,
    createOrRefreshTrustedDevice,
    listTrustedDevices,
    parseTrustedDeviceCookieValue,
    revokeAllTrustedDevices,
    revokeTrustedDevice,
    shouldUseSecureCookie,
    toPublicTrustedDevice,
    verifyTrustedDeviceToken,
} from '@/lib/trusted-device';

export async function GET(req: NextRequest) {
    try {
        const cookieVal = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value || null;
        const session = await getServerSession(authOptions);

        // Authenticated user requesting their trusted devices list
        if (session?.user?.id && session.user.role !== 'CUSTOMER') {
            const devices = await listTrustedDevices(session.user.id);
            const parsedCookie = parseTrustedDeviceCookieValue(cookieVal);
            let currentDeviceId: string | null = null;

            if (parsedCookie && parsedCookie.userId === session.user.id) {
                const check = await verifyTrustedDeviceToken(cookieVal);
                if (check.valid) {
                    currentDeviceId = check.device.id;
                }
            }

            return NextResponse.json({
                authenticated: true,
                currentDeviceTrusted: Boolean(currentDeviceId),
                currentDeviceId,
                devices,
            });
        }

        // Unauthenticated check (used on /login to see if seamless trusted auto-login is available)
        if (!cookieVal) {
            return NextResponse.json({ authenticated: false, canAutoLogin: false });
        }

        const verified = await verifyTrustedDeviceToken(cookieVal);
        if (!verified.valid) {
            const res = NextResponse.json({ authenticated: false, canAutoLogin: false });
            res.cookies.set(TRUSTED_DEVICE_COOKIE, '', {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: shouldUseSecureCookie(req.headers),
                maxAge: 0,
            });
            return res;
        }

        return NextResponse.json({
            authenticated: false,
            canAutoLogin: true,
            deviceName: verified.device.deviceName,
        });
    } catch (error) {
        console.error('GET /api/auth/trusted-device error:', error);
        return NextResponse.json({ authenticated: false, canAutoLogin: false }, { status: 200 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const cookieVal = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value || null;
        const parsedCookie = parseTrustedDeviceCookieValue(cookieVal);
        const existingDeviceId =
            parsedCookie && parsedCookie.userId === session.user.id ? parsedCookie.deviceId : null;

        const userAgent = req.headers.get('user-agent');
        const ipAddress = req.headers.get('x-forwarded-for') || '127.0.0.1';

        const { record, cookieValue } = await createOrRefreshTrustedDevice(session.user.id, {
            userAgent,
            ipAddress,
            existingDeviceId,
        });

        const res = NextResponse.json({
            success: true,
            device: toPublicTrustedDevice(record),
        });

        res.cookies.set(TRUSTED_DEVICE_COOKIE, cookieValue, {
            httpOnly: true,
            sameSite: 'lax',
            path: '/',
            secure: shouldUseSecureCookie(req.headers),
            maxAge: TRUSTED_SESSION_MAX_AGE,
        });

        return res;
    } catch (error: any) {
        console.error('POST /api/auth/trusted-device error:', error);
        return NextResponse.json(
            { error: error?.message || 'Không thể lưu thiết bị tin cậy' },
            { status: 500 }
        );
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const targetDeviceId = searchParams.get('deviceId');
        const revokeAll = searchParams.get('all') === 'true';

        const cookieVal = req.cookies.get(TRUSTED_DEVICE_COOKIE)?.value || null;
        const parsedCookie = parseTrustedDeviceCookieValue(cookieVal);
        const session = await getServerSession(authOptions);

        let clearCookie = false;

        if (revokeAll) {
            if (!session?.user?.id || session.user.role === 'CUSTOMER') {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
            }
            await revokeAllTrustedDevices(session.user.id);
            const nowSec = Math.floor(Date.now() / 1000) + 1;
            await prisma.systemSetting.upsert({
                where: { key: `AUTH_REVOKED_BEFORE_${session.user.id}` },
                create: {
                    key: `AUTH_REVOKED_BEFORE_${session.user.id}`,
                    value: String(nowSec),
                    description: 'Revoked all trusted devices and sessions by user',
                },
                update: { value: String(nowSec) },
            }).catch(() => {});
            clearCookie = true;
        } else if (targetDeviceId) {
            if (!session?.user?.id || session.user.role === 'CUSTOMER') {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
            }
            await revokeTrustedDevice(session.user.id, targetDeviceId);
            if (parsedCookie && parsedCookie.userId === session.user.id && parsedCookie.deviceId === targetDeviceId) {
                clearCookie = true;
            }
        } else {
            // Current device logout cleanup
            if (parsedCookie) {
                const verified = await verifyTrustedDeviceToken(cookieVal);
                if (verified.valid) {
                    await revokeTrustedDevice(verified.userId, verified.device.id);
                }
            }
            clearCookie = true;
        }

        const res = NextResponse.json({ success: true });
        if (clearCookie) {
            res.cookies.set(TRUSTED_DEVICE_COOKIE, '', {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: shouldUseSecureCookie(req.headers),
                maxAge: 0,
            });
        }
        return res;
    } catch (error: any) {
        console.error('DELETE /api/auth/trusted-device error:', error);
        return NextResponse.json(
            { error: error?.message || 'Không thể thu hồi thiết bị tin cậy' },
            { status: 500 }
        );
    }
}
