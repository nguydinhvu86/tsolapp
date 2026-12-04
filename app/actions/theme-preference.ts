'use server';

import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';

export type AppTheme = 'light' | 'dark';

function getThemeKey(userId: string) {
    return `USER_APP_THEME_${userId}`;
}

export async function getUserTheme(): Promise<AppTheme> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return 'light';
    }
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: getThemeKey(session.user.id) },
            select: { value: true },
        });
        return setting?.value === 'dark' ? 'dark' : 'light';
    } catch {
        return 'light';
    }
}

export async function saveUserTheme(
    theme: AppTheme
): Promise<{ success: boolean; theme?: AppTheme; error?: string }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
    }

    const safeTheme: AppTheme = theme === 'dark' ? 'dark' : 'light';
    const key = getThemeKey(session.user.id);

    try {
        await prisma.systemSetting.upsert({
            where: { key },
            update: { value: safeTheme },
            create: { key, value: safeTheme },
        });

        revalidatePath('/', 'layout');
        return { success: true, theme: safeTheme };
    } catch (error) {
        console.error('saveUserTheme error:', error);
        return { success: false, error: 'Không thể lưu thiết lập giao diện.' };
    }
}
