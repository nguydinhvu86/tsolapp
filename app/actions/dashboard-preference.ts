'use server';

import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';

export type DefaultDashboardChoice = 'standard' | 'pro';

function getPreferenceKey(userId: string) {
    return `USER_DEFAULT_DASHBOARD_${userId}`;
}

export async function getUserDefaultDashboard(): Promise<DefaultDashboardChoice> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return 'standard';
    }
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: getPreferenceKey(session.user.id) },
            select: { value: true },
        });
        return setting?.value === 'pro' ? 'pro' : 'standard';
    } catch {
        return 'standard';
    }
}

export async function saveUserDefaultDashboard(
    choice: DefaultDashboardChoice
): Promise<{ success: boolean; choice?: DefaultDashboardChoice; error?: string }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
    }

    const safeChoice: DefaultDashboardChoice = choice === 'pro' ? 'pro' : 'standard';
    const key = getPreferenceKey(session.user.id);

    try {
        await prisma.systemSetting.upsert({
            where: { key },
            update: { value: safeChoice },
            create: { key, value: safeChoice },
        });

        revalidatePath('/');
        revalidatePath('/dashboard');
        revalidatePath('/dashboard-pro');

        return { success: true, choice: safeChoice };
    } catch (error) {
        console.error('saveUserDefaultDashboard error:', error);
        return { success: false, error: 'Không thể lưu thiết lập Dashboard mặc định.' };
    }
}
