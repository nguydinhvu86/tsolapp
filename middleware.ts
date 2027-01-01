import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

const PUBLIC_FOR_ALL_AUTHENTICATED = [
    '/portal',
    '/warranty',
    '/public',
    '/careers',
    '/f',
    '/s',
    '/api/files',
    '/api/auth',
    '/api/public/track-view',
    '/api/public/vietqr',
];

export default withAuth(
    function middleware(req) {
        const pathname = req.nextUrl.pathname;
        if (pathname.startsWith('/portal/login')) {
            return NextResponse.next();
        }
        if (pathname.startsWith('/warranty') || pathname.startsWith('/public') || pathname.startsWith('/careers') || pathname.startsWith('/s/')) {
            return NextResponse.next();
        }

        const token = req.nextauth.token as any;
        const isExpired = typeof token?.sessionExpiresAt === 'number' && Math.floor(Date.now() / 1000) > token.sessionExpiresAt;
        if (!token?.id || token.invalidated || isExpired) {
            if (pathname.startsWith('/api/')) {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
            }
            return NextResponse.redirect(new URL('/login', req.url));
        }

        // Isolate CUSTOMER Portal accounts strictly from internal ERP routes and APIs
        if (token.role === 'CUSTOMER') {
            const allowedForCustomer = PUBLIC_FOR_ALL_AUTHENTICATED.some(prefix =>
                pathname === prefix || pathname.startsWith(prefix + '/')
            );
            if (!allowedForCustomer) {
                if (pathname.startsWith('/api/')) {
                    return NextResponse.json({ error: 'Forbidden: Customer access denied' }, { status: 403 });
                }
                return NextResponse.redirect(new URL('/portal/dashboard', req.url));
            }
        }

        return NextResponse.next();
    },
    {
        callbacks: {
            authorized: ({ req, token }) => {
                const pathname = req.nextUrl.pathname;
                if (pathname.startsWith('/portal/login')) return true;
                if (pathname.startsWith('/warranty') || pathname.startsWith('/public') || pathname.startsWith('/careers') || pathname.startsWith('/s/')) return true;
                const t = token as any;
                const isExpired = typeof t?.sessionExpiresAt === 'number' && Math.floor(Date.now() / 1000) > t.sessionExpiresAt;
                return Boolean(t && t.id && !t.invalidated && !isExpired);
            },
        },
    }
);

export const config = {
    matcher: [
        "/((?!api/auth|api/callcenter|api/cron|api/email/track|api/email/click|api/public/track-view|api/public/vietqr|api/leads/submit|api/webhooks/tsol-livechat|api/og-image|api/files|og-image\\.(?:png|jpg|jpeg|webp)|_next/static|_next/image|favicon\\.ico|manifest\\.json|sw\\.js|icons/|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp)$|login|forgot-password|reset-password|public|careers|warranty|uploads|portal/login|f/|s/).*)"
    ]
};
