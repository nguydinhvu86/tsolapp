import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const trackingId = searchParams.get('id');
    const redirectUrl = searchParams.get('url');

    if (trackingId) {
        try {
            // Find the email log by tracking ID
            const emailLog = await prisma.emailLog.findUnique({
                where: { trackingId }
            });

            // If it exists, mark it as OPENED (clicking implies opening)
            if (emailLog && emailLog.status !== 'OPENED') {
                await prisma.emailLog.update({
                    where: { trackingId },
                    data: {
                        status: 'OPENED',
                        openedAt: new Date(),
                    }
                });
            }
        } catch (error) {
            console.error('Error tracking email click:', error);
            // Even if tracking fails, we still want to redirect the user
        }
    }

    // Validate redirect URL against allowlisted app host (prevents Open Redirect phishing)
    if (redirectUrl) {
        try {
            const normalized = redirectUrl.startsWith('/') ? new URL(redirectUrl, request.url) : new URL(redirectUrl);
            const appHost = new URL(process.env.NEXTAUTH_URL || request.url).hostname;
            const reqHost = new URL(request.url).hostname;
            const isAllowedProtocol = normalized.protocol === 'http:' || normalized.protocol === 'https:';
            const isAllowedHost = normalized.hostname === appHost || normalized.hostname === reqHost || normalized.hostname.endsWith('.' + appHost);

            if (isAllowedProtocol && isAllowedHost) {
                return NextResponse.redirect(normalized.toString());
            }
        } catch {
            // Malformed redirect URL falls back safely to home
        }
    }
    return NextResponse.redirect(new URL('/', request.url));
}
