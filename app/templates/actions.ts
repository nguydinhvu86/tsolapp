'use server'

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { verifyActionPermission } from '@/lib/permissions';

export async function createTemplate(data: { name: string, description?: string, content: string, editorType?: string }) {
    await verifyActionPermission('TEMPLATES_CREATE');
    await prisma.contractTemplate.create({ data });
    revalidatePath('/templates');
}

export async function updateTemplate(id: string, data: { name: string, description?: string, content: string, editorType?: string }) {
    await verifyActionPermission('TEMPLATES_EDIT');
    await prisma.contractTemplate.update({ where: { id }, data });
    revalidatePath('/templates');
}

export async function deleteTemplate(id: string) {
    await verifyActionPermission('TEMPLATES_DELETE');
    // Should check if any contracts use this template before deleting in real app
    await prisma.contractTemplate.delete({ where: { id } });
    revalidatePath('/templates');
}
