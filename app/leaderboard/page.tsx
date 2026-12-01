import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getLeaderboardData, getSocialFeed, getCompetitionGroups, getCompanyCommunityData } from './actions';
import LeaderboardClient from './LeaderboardClient';
import { requirePagePermission } from '@/lib/permissions';

export const metadata: Metadata = {
    title: 'Không Gian Nội Bộ & Vinh Danh | T-SOLUTION',
    description: 'Mạng xã hội nội bộ công ty: trao đổi công việc, thông báo, bình chọn, tôn vinh đồng đội và bảng xếp hạng thi đua.',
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

    const [initialLeaderboard, initialFeed, initialGroups, initialCommunity] = await Promise.all([
        getLeaderboardData({ criteria: 'REVENUE', timeRange: 'THIS_MONTH' }),
        getSocialFeed({ page: 1, limit: 25 }),
        getCompetitionGroups(),
        getCompanyCommunityData(currentUser.id)
    ]);

    return (
        <Suspense fallback={<div className="p-12 text-center text-sm font-semibold text-slate-500">Đang tải Không Gian Nội Bộ...</div>}>
            <LeaderboardClient
                initialLeaderboard={initialLeaderboard}
                initialFeed={initialFeed}
                initialGroups={initialGroups}
                initialCommunity={initialCommunity}
                currentUser={currentUser}
            />
        </Suspense>
    );
}
