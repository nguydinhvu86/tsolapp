import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { fetchUnreadInvoices } from '@/lib/email-scanner';

function timingSafeSecretMatch(provided: string | null, expected: string): boolean {
    if (!provided) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    // Secure the cron endpoint with timing-safe secret token check
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
    const cronSecret = process.env.CRON_SECRET;
    const isAuthorized = Boolean(
        cronSecret &&
        (timingSafeSecretMatch(token, cronSecret) || timingSafeSecretMatch(bearerToken, cronSecret))
    );

    if (!isAuthorized) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const result = await fetchUnreadInvoices();
        if (result.success) {
            return NextResponse.json({ message: 'Sync complete', count: result.processedCount });
        } else {
            console.error('Cron invoice sync returned failure:', result.error);
            return NextResponse.json({ error: 'Invoice sync failed' }, { status: 500 });
        }
    } catch (e: any) {
        console.error('Cron invoice sync error:', e);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
