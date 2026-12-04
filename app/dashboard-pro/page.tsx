import React from 'react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { getDashboardProLiveData, getUserDashboardProLayout } from './actions';
import { getUserDefaultDashboard } from '@/app/actions/dashboard-preference';
import { DashboardProClient } from './DashboardProClient';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Trung Tâm Điều Hành Doanh Nghiệp (Executive Suite)',
    description: 'Hệ thống điều hành doanh nghiệp theo phân quyền người dùng và dữ liệu ERP thời gian thực',
};

export default async function DashboardProPage() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        redirect('/login');
    }
    if (session.user.role === 'CUSTOMER') {
        redirect('/portal/dashboard');
    }

    const [initialData, initialLayout, initialDefaultDashboard] = await Promise.all([
        getDashboardProLiveData('month'),
        getUserDashboardProLayout(),
        getUserDefaultDashboard(),
    ]);

    if (!initialData) {
        redirect('/login');
    }

    return (
        <DashboardProClient
            initialData={initialData}
            initialLayout={initialLayout}
            initialDefaultDashboard={initialDefaultDashboard}
        />
    );
}
