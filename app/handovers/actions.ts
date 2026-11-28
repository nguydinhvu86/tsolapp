'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission, verifyActionOwnership } from '@/lib/permissions';

export async function createHandover(data: { title: string, content: string, variables: string, customerId: string, templateId: string }) {
    const user = await verifyActionPermission('HANDOVERS_CREATE');
    const handover = await prisma.handover.create({ data: { ...data, creatorId: (user as any).id } });
    revalidatePath('/handovers');
    return handover;
}

export async function updateHandoverStatus(id: string, status: string) {
    const existing = await prisma.handover.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Biên bản bàn giao không tồn tại');
    await verifyActionOwnership('HANDOVERS', 'EDIT', existing.creatorId || '');
    await prisma.handover.update({ where: { id }, data: { status } });
    revalidatePath('/handovers');
}

export async function deleteHandover(id: string) {
    const existing = await prisma.handover.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Biên bản bàn giao không tồn tại');
    await verifyActionOwnership('HANDOVERS', 'DELETE', existing.creatorId || '');
    await prisma.handover.delete({ where: { id } });
    revalidatePath('/handovers');
}

export async function updateHandover(id: string, content: string) {
    const existing = await prisma.handover.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) throw new Error('Biên bản bàn giao không tồn tại');
    await verifyActionOwnership('HANDOVERS', 'EDIT', existing.creatorId || '');
    const handover = await prisma.handover.update({
        where: { id },
        data: { content }
    });
    revalidatePath('/handovers');
    revalidatePath(`/handovers/${id}`);
    return handover;
}
