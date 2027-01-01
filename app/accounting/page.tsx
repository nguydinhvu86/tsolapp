import React from 'react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { getFinancialOverviewData } from './actions';
import AccountingDashboardClient from './AccountingDashboardClient';

export const metadata = { title: 'Tổng Quan Tài Chính' };

export default async function AccountingPage() {
    const session = await getServerSession(authOptions);
    if (!session) {
        redirect('/login');
    }

    const permissions = (session.user as any)?.permissions as string[] || [];
    const role = (session.user as any)?.role;
    const canView = permissions.includes('ACCOUNTING_VIEW') || permissions.includes('ACCOUNTING_VIEW_ALL') || role === 'ADMIN';

    if (!canView) {
        redirect('/dashboard');
    }

    const currentYear = new Date().getFullYear();
    const data = await getFinancialOverviewData(currentYear);

    return (
        <div className="w-full mx-auto space-y-6">
            <AccountingDashboardClient initialData={data} />
        </div>
    );
}
