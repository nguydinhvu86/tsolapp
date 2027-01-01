import React from 'react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { getDebtOverviewData } from '../actions';
import { getCompanyInfo } from '@/lib/companyInfo';
import DebtClient from './DebtClient';

export const metadata = { title: 'Quản Lý Công Nợ' };

export default async function DebtPage({
    searchParams
}: {
    searchParams?: { [key: string]: string | undefined };
}) {
    const session = await getServerSession(authOptions);
    if (!session) redirect('/login');

    const permissions = (session.user as any)?.permissions as string[] || [];
    const role = (session.user as any)?.role;
    const canView = permissions.includes('ACCOUNTING_VIEW') || permissions.includes('ACCOUNTING_VIEW_ALL') || role === 'ADMIN';
    if (!canView) redirect('/dashboard');

    // Công nợ là số dư tại thời điểm hiện tại — mặc định không khóa theo năm hiện tại
    const startDate = searchParams?.startDate || '';
    const endDate = searchParams?.endDate || '';

    const [data, companyInfo] = await Promise.all([
        getDebtOverviewData(startDate || endDate ? { startDate, endDate } : undefined),
        getCompanyInfo()
    ]);

    return (
        <div className="w-full mx-auto space-y-6">
            <DebtClient 
                initialData={data} 
                initialTab={(searchParams?.tab as any) || 'customers'}
                companyInfo={companyInfo}
                initialStartDate={startDate}
                initialEndDate={endDate}
            />
        </div>
    );
}
