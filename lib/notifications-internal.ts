import { prisma } from '@/lib/prisma';
import { triggerPusherEvent } from '@/lib/pusher-server';
import { sendWebPushNotification } from '@/lib/notifications/webPush';

/**
 * Trusted server-only notification dispatcher (not exposed as a public Next.js Server Action RPC).
 */
export async function dispatchNotification(
    userId: string,
    title: string,
    message: string,
    type: string = 'INFO',
    link: string | null = null
) {
    try {
        const notif = await prisma.notification.create({
            data: { userId, title, message, type, link }
        });

        await triggerPusherEvent(`user-${userId}`, 'new-notification', {
            title,
            message,
            link,
            type
        });

        sendWebPushNotification(userId, {
            title,
            body: message,
            url: link || '/'
        }).catch(err => {
            console.warn('Web push notification dispatch warning:', err?.message || err);
        });

        return { success: true, data: notif };
    } catch (error: any) {
        console.error('Error creating notification:', error);
        return { success: false, error: error.message };
    }
}

export async function dispatchManyNotifications(
    notifications: { userId: string; title: string; message: string; type?: string; link?: string }[]
) {
    try {
        if (!notifications || notifications.length === 0) return { success: true };

        const sanitized = notifications.map(n => ({
            ...n,
            type: n.type || 'INFO'
        }));

        await prisma.notification.createMany({ data: sanitized });

        for (const notif of sanitized) {
            await triggerPusherEvent(`user-${notif.userId}`, 'new-notification', {
                title: notif.title,
                message: notif.message,
                link: notif.link,
                type: notif.type
            });

            sendWebPushNotification(notif.userId, {
                title: notif.title,
                body: notif.message,
                url: notif.link || '/'
            }).catch(err => console.warn('Web push notification dispatch warning:', err?.message || err));
        }

        return { success: true };
    } catch (error: any) {
        console.error('Error creating many notifications:', error);
        return { success: false, error: error.message };
    }
}
