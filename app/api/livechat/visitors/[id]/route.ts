import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const visitorId = parseInt(params.id, 10);
    if (isNaN(visitorId) || visitorId <= 0) {
        return NextResponse.json({ ok: false, error: 'Invalid visitor ID' }, { status: 400 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    const rawLimit = parseInt(req.nextUrl.searchParams.get('events_limit') || '50', 10);
    const eventsLimit = !isNaN(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

    try {
        const data = await client.getVisitorDetail(visitorId, eventsLimit);
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Không thể tải hồ sơ 360° của khách hàng' },
            { status: 502 }
        );
    }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const visitorId = parseInt(params.id, 10);
    if (isNaN(visitorId) || visitorId <= 0) {
        return NextResponse.json({ ok: false, error: 'Invalid visitor ID' }, { status: 400 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    try {
        const body = await req.json();
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (!message) {
            return NextResponse.json({ ok: false, error: 'Vui lòng nhập lời chào gửi tới khách' }, { status: 400 });
        }

        const agentName = session.user.name || session.user.email || 'ERP Agent';
        const data = await client.proactiveGreet(visitorId, { agentName, message });
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Không thể chủ động nhắn tin cho khách' },
            { status: 502 }
        );
    }
}
