'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { requireStaffSession } from '@/lib/permissions';
import { dispatchNotification, dispatchManyNotifications } from '@/lib/notifications-internal';

export async function getUnreadNotifications(userId: string) {
    if (!userId) return [];
    const session = await getServerSession(authOptions);
    if (!session || session.user.id !== userId) throw new Error("Unauthorized");
    return prisma.notification.findMany({
        where: { userId, isRead: false },
        orderBy: { createdAt: 'desc' },
        take: 20
    });
}

export async function markAsRead(notificationId: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");
    await prisma.notification.updateMany({
        where: { id: notificationId, userId: session.user.id },
        data: { isRead: true }
    });
}

export async function markAllAsRead(userId: string) {
    if (!userId) return;
    const session = await getServerSession(authOptions);
    if (!session || session.user.id !== userId) throw new Error("Unauthorized");
    await prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true }
    });
}

export async function createNotification(userId: string, title: string, message: string, type: string = "INFO", link: string | null = null) {
    await requireStaffSession();
    return dispatchNotification(userId, title, message, type, link);
}

export async function getAllNotifications(userId: string) {
    if (!userId) return [];
    const session = await getServerSession(authOptions);
    if (!session || session.user.id !== userId) throw new Error("Unauthorized");
    return prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50
    });
}

export async function getUnreadCount(userId: string) {
    if (!userId) return 0;
    const session = await getServerSession(authOptions);
    if (!session || session.user.id !== userId) return 0;
    return prisma.notification.count({
        where: { userId, isRead: false }
    });
}

export async function createManyNotifications(notifications: { userId: string, title: string, message: string, type?: string, link?: string }[]) {
    await requireStaffSession();
    return dispatchManyNotifications(notifications);
}

export async function getPusherClientConfig() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { key: '', cluster: '' };
    }
    const settings = await prisma.systemSetting.findMany({
        where: {
            key: { in: ['PUSHER_KEY', 'PUSHER_CLUSTER'] }
        }
    });
    const config = { key: '', cluster: '' };
    settings.forEach(s => {
        if (s.key === 'PUSHER_KEY') config.key = s.value;
        if (s.key === 'PUSHER_CLUSTER') config.cluster = s.value;
    });
    return config;
}
