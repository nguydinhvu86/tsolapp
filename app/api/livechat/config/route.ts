import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { encryptSensitive } from '@/lib/crypto';
import { getTsolBridgeConfigStatus } from '@/lib/tsolBridgeClient';

function canEditSettings(session: any): boolean {
    if (!session?.user) return false;
    if (session.user.role === 'ADMIN') return true;
    const perms: string[] = Array.isArray(session.user.permissions) ? session.user.permissions : [];
    return perms.includes('SETTINGS_EDIT') || perms.includes('ADMIN');
}

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const status = await getTsolBridgeConfigStatus();
    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || req.nextUrl.origin).replace(/\/+$/, '');

    return NextResponse.json({
        ok: true,
        ...status,
        canEdit: canEditSettings(session),
        webhookUrl: `${appOrigin}/api/webhooks/tsol-livechat`,
        allowedOrigin: appOrigin,
    });
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!canEditSettings(session)) {
        return NextResponse.json({ ok: false, error: 'Forbidden: Cần quyền SETTINGS_EDIT hoặc ADMIN' }, { status: 403 });
    }

    try {
        const body = await req.json();
        const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl.trim().replace(/\/+$/, '') : '';
        const bridgeSecret = typeof body.bridgeSecret === 'string' ? body.bridgeSecret.trim() : '';

        if (baseUrl) {
            if (!/^https?:\/\/.+/i.test(baseUrl)) {
                return NextResponse.json({ ok: false, error: 'URL Website TSOL phải bắt đầu bằng https:// hoặc http://' }, { status: 400 });
            }
            await prisma.systemSetting.upsert({
                where: { key: 'TSOL_WEB_BASE_URL' },
                update: { value: baseUrl },
                create: { key: 'TSOL_WEB_BASE_URL', value: baseUrl, description: 'URL Website TSOL (Live Chat Bridge)' },
            });
        }

        if (bridgeSecret && bridgeSecret !== '********') {
            const encrypted = encryptSensitive(bridgeSecret) || bridgeSecret;
            await prisma.systemSetting.upsert({
                where: { key: 'TSOL_BRIDGE_SECRET' },
                update: { value: encrypted },
                create: { key: 'TSOL_BRIDGE_SECRET', value: encrypted, description: 'Khóa bí mật X-TSOL-Bridge-Key (đã mã hóa)' },
            });
        }

        const status = await getTsolBridgeConfigStatus();
        return NextResponse.json({ ok: true, ...status });
    } catch (error: any) {
        return NextResponse.json({ ok: false, error: error?.message || 'Lỗi lưu cấu hình' }, { status: 500 });
    }
}
