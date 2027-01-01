import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

const ALLOWED_FILTERS = new Set(['all', 'online', 'hot', 'returning']);

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({ ok: false, error: 'Chưa cấu hình TSOL_BRIDGE_SECRET' }, { status: 503 });
    }

    const rawFilter = req.nextUrl.searchParams.get('filter') || 'all';
    const filter = (ALLOWED_FILTERS.has(rawFilter) ? rawFilter : 'all') as 'all' | 'online' | 'hot' | 'returning';
    const rawLimit = parseInt(req.nextUrl.searchParams.get('limit') || '50', 10);
    const limit = !isNaN(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

    try {
        const data = await client.getVisitors(filter, limit);
        return NextResponse.json(data);
    } catch (error: any) {
        return NextResponse.json(
            { ok: false, error: error?.message || 'Không thể tải danh sách khách truy cập' },
            { status: 502 }
        );
    }
}
