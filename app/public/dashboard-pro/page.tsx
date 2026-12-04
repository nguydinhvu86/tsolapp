import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * Security hardening: Public unauthenticated preview with simulated data has been removed.
 * Always redirect to the authenticated executive dashboard (which redirects to /login if unauthenticated).
 */
export default function PublicDashboardProRedirectPage() {
    redirect('/dashboard-pro');
}
