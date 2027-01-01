import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createTsolBridgeClient } from '@/lib/tsolBridgeClient';

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role === 'CUSTOMER') {
        return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const client = await createTsolBridgeClient();
    if (!client) {
        return NextResponse.json({
            ok: true,
            configured: false,
            embedUrl: null,
        });
    }

    const sessionIdParam = req.nextUrl.searchParams.get('session');
    const sessionId = sessionIdParam ? parseInt(sessionIdParam, 10) : 0;
    const agentName = session.user.name || session.user.email || 'ERP Agent';

    const embedUrl = client.buildEmbedUrl({
        agentName,
        sessionId: !isNaN(sessionId) && sessionId > 0 ? sessionId : undefined,
    });

    return NextResponse.json({
        ok: true,
        configured: true,
        embedUrl,
        baseUrl: client.getBaseUrl(),
        agentName,
    });
}
