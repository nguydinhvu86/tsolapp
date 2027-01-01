'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { createManyNotifications } from '@/app/notifications/actions';
import { verifyActionPermission, verifyActionOwnership } from '@/lib/permissions';

export async function createPaymentRequest(data: { title: string, content: string, variables: string, customerId: string, templateId: string, assignedToId?: string }, creatorId?: string) {
    const user = await verifyActionPermission('PAYMENTS_CREATE');
    const actorId = (user as any).id;
    const paymentRequest = await prisma.paymentRequest.create({ data: { ...data, creatorId: actorId } });

    // Notify Assignee or Admins
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    const targetUserIds = new Set<string>();
    admins.forEach(a => targetUserIds.add(a.id));

    if (data.assignedToId) targetUserIds.add(data.assignedToId);
    targetUserIds.delete(actorId);

    try {
        const notifications = Array.from(targetUserIds).map(userId => ({
            userId,
            title: 'Hồ sơ thanh toán mới',
            message: `Yêu cầu thanh toán mới đã được tạo: "${paymentRequest.title}"`,
            type: 'INFO',
            link: `/payment-requests/${paymentRequest.id}`
        }));

        if (notifications.length > 0) {
            await createManyNotifications(notifications);
        }
    } catch (error) {
        console.error("Failed to create notifications for new payment request:", error);
    }

    revalidatePath('/payment-requests');
    return paymentRequest;
}

export async function updatePaymentRequestStatus(id: string, status: string, actorId?: string) {
    const existing = await prisma.paymentRequest.findUnique({ where: { id }, select: { creatorId: true, status: true, title: true } });
    if (!existing) throw new Error('Hồ sơ thanh toán không tồn tại');
    const user = await verifyActionOwnership('PAYMENTS', 'EDIT', existing.creatorId || '');
    const currentUserId = (user as any).id;

    // Chặn người đề xuất tự phê duyệt/từ chối yêu cầu thanh toán của chính mình
    if (['APPROVED', 'REJECTED'].includes(status) && existing.creatorId && existing.creatorId === currentUserId) {
        throw new Error('Không thể tự phê duyệt hoặc từ chối đề nghị thanh toán do chính mình tạo.');
    }

    const paymentRequest = await prisma.paymentRequest.update({ where: { id }, data: { status } });
    const { logUnifiedActivity } = await import('@/lib/audit-logger');
    await logUnifiedActivity({
        entityType: 'EXPENSE',
        entityId: id,
        userId: currentUserId,
        action: status === 'APPROVED' ? 'APPROVE' : status === 'REJECTED' ? 'REJECT' : 'UPDATE',
        details: `Cập nhật trạng thái đề nghị thanh toán "${existing.title}": ${existing.status} → ${status}`,
        oldData: { status: existing.status },
        newData: { status },
    });

    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    const targetUserIds = new Set<string>();
    admins.forEach(a => targetUserIds.add(a.id));

    targetUserIds.delete((user as any).id);

    try {
        const typeClass = status === 'APPROVED' ? 'SUCCESS' : (status === 'REJECTED' ? 'ERROR' : 'INFO');
        const notifications = Array.from(targetUserIds).map(userId => ({
            userId,
            title: 'Cập nhật trạng thái thanh toán',
            message: `Yêu cầu thanh toán "${paymentRequest.title}" đã chuyển trạng thái thành: ${status}`,
            type: typeClass,
            link: `/payment-requests/${paymentRequest.id}`
        }));

        if (notifications.length > 0) {
            await createManyNotifications(notifications);
        }
    } catch (error) {
        console.error("Failed to create notifications for payment request status update:", error);
    }

    revalidatePath('/payment-requests');
}

export async function deletePaymentRequest(id: string) {
    const existing = await prisma.paymentRequest.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Hồ sơ thanh toán không tồn tại');
    await verifyActionOwnership('PAYMENTS', 'DELETE', existing.creatorId || '');
    await prisma.paymentRequest.delete({ where: { id } });
    revalidatePath('/payment-requests');
}

export async function updatePaymentRequest(id: string, content: string) {
    const existing = await prisma.paymentRequest.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Hồ sơ thanh toán không tồn tại');
    await verifyActionOwnership('PAYMENTS', 'EDIT', existing.creatorId || '');
    const paymentRequest = await prisma.paymentRequest.update({
        where: { id },
        data: { content }
    });
    revalidatePath('/payment-requests');
    revalidatePath(`/payment-requests/${id}`);
    return paymentRequest;
}
