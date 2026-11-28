'use server'

import { prisma } from '@/lib/prisma';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { revalidatePath } from 'next/cache';
import { createManyNotifications } from '@/app/notifications/actions';
import { logCustomerActivity } from "@/lib/customerLogger";
import { verifyActionPermission, verifyActionOwnership } from '@/lib/permissions';

export async function createQuote(data: { title: string, content: string, variables: string, customerId: string, templateId: string, assignedToId?: string }, creatorId?: string) {
    const user = await verifyActionPermission('QUOTES_CREATE');
    const actualCreatorId = (user as any).id;
    const quote = await prisma.quote.create({ data: { ...data, creatorId: actualCreatorId } });

    // Notify Assignee or Admins
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    const targetUserIds = new Set<string>();
    admins.forEach(a => targetUserIds.add(a.id));

    if (data.assignedToId) targetUserIds.add(data.assignedToId);
    targetUserIds.delete(actualCreatorId);

    try {
        const notifications = Array.from(targetUserIds).map(userId => ({
            userId,
            title: 'Báo giá mới',
            message: `Báo giá mới đã được tạo: "${quote.title}"`,
            link: `/quotes/${quote.id}`
        }));

        if (notifications.length > 0) {
            await createManyNotifications(notifications);
        }
    } catch (error) {
        console.error("Failed to create notifications for new quote:", error);
    }

    if (actualCreatorId && data.customerId) {
        await logCustomerActivity(
            data.customerId,
            actualCreatorId,
            'TẠO_BÁO_GIÁ',
            `Đã tạo Báo Giá [${quote.title}]`
        );
    }

    revalidatePath('/quotes');
    if (data.customerId) revalidatePath(`/customers/${data.customerId}`);
    return quote;
}

export async function updateQuoteStatus(id: string, status: string, actorId?: string) {
    const existing = await prisma.quote.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Báo giá không tồn tại');
    const user = await verifyActionOwnership('QUOTES', 'EDIT', existing.creatorId || '');
    const quote = await prisma.quote.update({ where: { id }, data: { status } });

    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    const targetUserIds = new Set<string>();
    admins.forEach(a => targetUserIds.add(a.id));

    targetUserIds.delete((user as any).id);

    try {
        const notifications = Array.from(targetUserIds).map(userId => ({
            userId,
            title: 'Cập nhật Báo giá',
            message: `Báo giá "${quote.title}" đã chuyển trạng thái thành: ${status}`,
            link: `/quotes/${quote.id}`
        }));

        if (notifications.length > 0) {
            await createManyNotifications(notifications);
        }
    } catch (error) {
        console.error("Failed to create notifications for quote status update:", error);
    }

    revalidatePath('/quotes');
}

export async function deleteQuote(id: string) {
    const existing = await prisma.quote.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Báo giá không tồn tại');
    await verifyActionOwnership('QUOTES', 'DELETE', existing.creatorId || '');
    await prisma.quote.delete({ where: { id } });
    revalidatePath('/quotes');
}

export async function updateQuote(id: string, content: string) {
    const existing = await prisma.quote.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Báo giá không tồn tại');
    await verifyActionOwnership('QUOTES', 'EDIT', existing.creatorId || '');
    const quote = await prisma.quote.update({
        where: { id },
        data: { content }
    });
    revalidatePath('/quotes');
    revalidatePath(`/quotes/${id}`);
    return quote;
}
