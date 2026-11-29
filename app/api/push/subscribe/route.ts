import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';

const MAX_SUBSCRIPTIONS_PER_USER = 10;

const ALLOWED_PUSH_HOSTS = new Set([
    'fcm.googleapis.com',
    'updates.push.services.mozilla.com',
    'web.push.apple.com',
    'android.googleapis.com',
]);

function isAllowedPushEndpoint(rawEndpoint: unknown): rawEndpoint is string {
    if (typeof rawEndpoint !== 'string' || rawEndpoint.length > 2048) return false;
    try {
        const parsed = new URL(rawEndpoint);
        if (parsed.protocol !== 'https:') return false;
        const host = parsed.hostname.toLowerCase();
        if (ALLOWED_PUSH_HOSTS.has(host)) return true;
        if (host.endsWith('.notify.windows.com') && host.length > '.notify.windows.com'.length) {
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const rl = checkRateLimit(`push:subscribe:${session.user.id}`, 30, 60 * 60 * 1000);
        if (!rl.allowed) {
            return NextResponse.json({ error: 'Too many subscription requests' }, { status: 429 });
        }

        const body = await req.json();
        const { endpoint, keys, userAgent } = body;

        if (!endpoint || !keys?.p256dh || !keys?.auth) {
            return NextResponse.json({ error: 'Missing subscription details' }, { status: 400 });
        }

        if (!isAllowedPushEndpoint(endpoint)) {
            return NextResponse.json({ error: 'Invalid push subscription endpoint' }, { status: 400 });
        }

        // Check if subscription already exists for this endpoint
        // @ts-ignore
        const existingSub = await prisma.pushSubscription.findFirst({
            where: { endpoint }
        });

        if (existingSub) {
            if (existingSub.userId !== session.user.id) {
                return NextResponse.json(
                    { error: 'Endpoint is already registered to another user' },
                    { status: 403 }
                );
            }
            // Refresh keys/userAgent for current user's own endpoint
            // @ts-ignore
            await prisma.pushSubscription.update({
                where: { id: existingSub.id },
                data: {
                    p256dh: String(keys.p256dh),
                    auth: String(keys.auth),
                    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 255) : existingSub.userAgent
                }
            });
            return NextResponse.json({ message: 'Subscription already active' });
        }

        // Enforce maximum 10 subscriptions per user (evict oldest beyond cap)
        // @ts-ignore
        const userSubs: { id: string }[] = await prisma.pushSubscription.findMany({
            where: { userId: session.user.id },
            orderBy: { createdAt: 'asc' },
            select: { id: true }
        });
        if (userSubs.length >= MAX_SUBSCRIPTIONS_PER_USER) {
            const toDeleteIds = userSubs
                .slice(0, userSubs.length - MAX_SUBSCRIPTIONS_PER_USER + 1)
                .map((s) => s.id);
            // @ts-ignore
            await prisma.pushSubscription.deleteMany({
                where: { id: { in: toDeleteIds }, userId: session.user.id }
            });
        }

        // Create new subscription
        // @ts-ignore
        await prisma.pushSubscription.create({
            data: {
                userId: session.user.id,
                endpoint,
                p256dh: String(keys.p256dh),
                auth: String(keys.auth),
                userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 255) : ''
            }
        });

        return NextResponse.json({ message: 'Subscription added successfully' }, { status: 201 });
    } catch (error) {
        console.error('Error saving push subscription:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
