import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const sessionId = parseInt(params.id, 10);
    if (isNaN(sessionId) || sessionId <= 0) {
        return NextResponse.json({ ok: false, error: 'Invalid session ID' }, { status: 400 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    const afterIdParam = req.nextUrl.searchParams.get('after_id');
    const afterId = afterIdParam ? parseInt(afterIdParam, 10) : 0;
    const markRead = req.nextUrl.searchParams.get('mark_read') === '1';

    try {
        const data = await client.getSession(sessionId, {
            afterId: !isNaN(afterId) && afterId > 0 ? afterId : undefined,
            markRead,
        });
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Không thể lấy chi tiết phiên chat' },
            { status: 502 }
        );
    }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const sessionId = parseInt(params.id, 10);
    if (isNaN(sessionId) || sessionId <= 0) {
        return NextResponse.json({ ok: false, error: 'Invalid session ID' }, { status: 400 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    try {
        const body = await req.json();
        const action = String(body.action || 'reply');
        const agentName = session.user.name || session.user.email || 'ERP Agent';

        if (action === 'reply') {
            const message = typeof body.message === 'string' ? body.message.trim() : '';
            const productSku = typeof body.productSku === 'string' ? body.productSku.trim() : '';
            if (!message && !productSku) {
                return NextResponse.json({ ok: false, error: 'Vui lòng nhập nội dung tin nhắn hoặc mã SKU' }, { status: 400 });
            }
            const data = await client.replySession(sessionId, { agentName, message, productSku });
            return NextResponse.json(data);
        }

        if (action === 'sync-crm') {
            const data = await client.syncSessionToCrm(sessionId);
            return NextResponse.json(data);
        }

        if (action === 'close') {
            const data = await client.closeSession(sessionId);
            return NextResponse.json(data);
        }

        return NextResponse.json({ ok: false, error: `Unsupported action: ${action}` }, { status: 400 });
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Thao tác phiên chat thất bại' },
            { status: 502 }
        );
    }
}
