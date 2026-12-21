import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { processTaskReminders } from '@/lib/task-reminders';

export const dynamic = 'force-dynamic';

function timingSafeSecretMatch(provided: string | null, expected: string): boolean {
    if (!provided) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

async function isAuthorizedRequest(request: Request): Promise<boolean> {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');
    const authHeader = request.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
    const cronSecret = process.env.CRON_SECRET;

    if (
        cronSecret &&
        (timingSafeSecretMatch(token, cronSecret) || timingSafeSecretMatch(bearerToken, cronSecret))
    ) {
        return true;
    }

    // Also allow authenticated ADMIN users to manually trigger/verify
    const session = await getServerSession(authOptions);
    if (session?.user?.role === 'ADMIN') {
        return true;
    }

    return false;
}

async function handleCron(request: Request) {
    const authorized = await isAuthorizedRequest(request);
    if (!authorized) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const result = await processTaskReminders();
        return NextResponse.json({
            success: true,
            timestamp: new Date().toISOString(),
            ...result,
        });
    } catch (e: any) {
        console.error('Cron task-reminders error:', e);
        return NextResponse.json(
            { success: false, error: e?.message || 'Internal server error' },
            { status: 500 }
        );
    }
}

export async function GET(request: Request) {
    return handleCron(request);
}

export async function POST(request: Request) {
    return handleCron(request);
}
