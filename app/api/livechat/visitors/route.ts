import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

const ALLOWED_FILTERS = new Set(['all', 'online', 'hot', 'returning']);

function filterVisitorsLocally(visitors: any[], filter: string, limit: number): any[] {
    let list = Array.isArray(visitors) ? [...visitors] : [];
    if (filter === 'hot') {
        list = list
            .filter((v) => Number(v?.intent_score || 0) >= 60 || String(v?.intent_level || '').toLowerCase() === 'hot')
            .sort((a, b) => Number(b?.intent_score || 0) - Number(a?.intent_score || 0));
    } else if (filter === 'returning') {
        list = list
            .filter((v) => Number(v?.visit_count || 0) >= 2)
            .sort((a, b) => Number(b?.visit_count || 0) - Number(a?.visit_count || 0));
    } else if (filter === 'online') {
        list = list.filter((v) => Boolean(v?.is_online));
    }
    return list.slice(0, limit);
}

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
        // tsol.vn currently returns HTTP 500 for filter=hot and filter=returning;
        // fallback cleanly to filter=all and apply the exact filter server-side.
        if (filter === 'hot' || filter === 'returning') {
            const allData: any = await client.getVisitors('all', 200);
            return NextResponse.json({
                ...allData,
                filter,
                visitors: filterVisitorsLocally(allData?.visitors || [], filter, limit),
            });
        }

        const data = await client.getVisitors(filter, limit);
        return NextResponse.json(data);
    } catch (primaryError: any) {
        // Secondary fallback if upstream filter endpoint fails transiently
        if (filter !== 'all') {
            try {
                const allData: any = await client.getVisitors('all', 200);
                return NextResponse.json({
                    ...allData,
                    filter,
                    visitors: filterVisitorsLocally(allData?.visitors || [], filter, limit),
                });
            } catch {
                // fall through to error response
            }
        }
        return NextResponse.json(
            { ok: false, error: primaryError?.message || 'Không thể tải danh sách khách truy cập' },
            { status: 502 }
        );
    }
}
