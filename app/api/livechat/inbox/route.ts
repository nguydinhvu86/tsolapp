import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    try {
        const data = await client.getInbox();
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Không thể kết nối TSOL Live Chat Inbox' },
            { status: 502 }
        );
    }
}
