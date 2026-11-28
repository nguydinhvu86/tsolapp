import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getLeaderboardData, getSocialFeed, getCompetitionGroups } from './actions';
import LeaderboardClient from './LeaderboardClient';
import { requirePagePermission } from '@/lib/permissions';

export const metadata: Metadata = {
    title: 'Bảng Vinh Danh & Thi Đua Nội Bộ | T-SOLUTION',
    description: 'Nơi vinh danh các chiến binh xuất sắc, xếp hạng thi đua doanh số, khách hàng và không gian chia sẻ nội bộ.',
};

export default async function LeaderboardPage() {
    const session = await requirePagePermission('VIEW_DASHBOARD');

    const currentUser = await prisma.user.findUnique({
        where: { email: session.user.email || '' },
        select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
            role: true,
            employeeProfile: {
                select: {
                    department: true,
                    position: true
                }
            }
        }
    });

    if (!currentUser) {
        redirect('/login');
    }

    const [initialLeaderboard, initialFeed, initialGroups] = await Promise.all([
        getLeaderboardData({ criteria: 'REVENUE', timeRange: 'THIS_MONTH' }),
        getSocialFeed({ page: 1, limit: 20 }),
        getCompetitionGroups()
    ]);

    return (
        <Suspense fallback={<div className="p-12 text-center text-sm font-semibold text-slate-500">Đang tải Bảng Vinh Danh...</div>}>
            <LeaderboardClient
                initialLeaderboard={initialLeaderboard}
                initialFeed={initialFeed}
                initialGroups={initialGroups}
                currentUser={currentUser}
            />
        </Suspense>
    );
}
