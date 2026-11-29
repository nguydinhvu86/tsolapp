import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasMatchingPermission } from '@/lib/permissions';

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const perms = (session.user.permissions as string[]) || [];
    const canLogCall = hasMatchingPermission(perms, session.user.role, [
        'USE_SOFTPHONE',
        'CALL_CENTER_VIEW',
        'CALL_CENTER_CREATE',
        'CALL_CENTER_EDIT',
    ]);
    if (!canLogCall) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const body = await req.json();
        const { phone, type, duration, status } = body;

        const parsedDuration = Number(duration ?? 0);
        if (!Number.isFinite(parsedDuration) || parsedDuration < 0 || parsedDuration > 86400) {
            return NextResponse.json({ error: "Invalid duration" }, { status: 400 });
        }
        const safeDuration = Math.floor(parsedDuration);

        const callId = 'webrtc-' + Date.now();

        const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-9);
        let customer = null, lead = null;
        if (cleanPhone) {
            customer = await prisma.customer.findFirst({ where: { phone: { endsWith: cleanPhone } } });
            if (!customer) lead = await prisma.lead.findFirst({ where: { phone: { endsWith: cleanPhone } } });
        }

        const user = await prisma.user.findUnique({ where: { id: session.user.id } });

        await (prisma as any).callLog.create({
            data: {
                callId,
                type: type || 'UNKNOWN',
                phone: String(phone || '').slice(0, 64),
                extension: user?.extension || '',
                userId: user?.id,
                customerId: customer?.id,
                leadId: lead?.id,
                startedAt: new Date(Date.now() - (safeDuration * 1000)),
                duration: safeDuration,
                billsec: safeDuration,
                status: status || 'ANSWER',
            }
        });
        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('WebRTC Logging Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
