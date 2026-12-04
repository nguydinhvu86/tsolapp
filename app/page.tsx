import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserDefaultDashboard } from '@/app/actions/dashboard-preference';

export const dynamic = 'force-dynamic';

export default async function Home() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        redirect('/login');
    }
    if (session.user.role === 'CUSTOMER') {
        redirect('/portal/dashboard');
    }

    const defaultDashboard = await getUserDefaultDashboard();
    redirect(defaultDashboard === 'pro' ? '/dashboard-pro' : '/dashboard');
}
