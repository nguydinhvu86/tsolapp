import { prisma } from '@/lib/prisma';
import { AppendixTemplateClient } from './AppendixTemplateClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function AppendixTemplatesPage() {
    await requirePagePermission('TEMPLATES_VIEW');
    const templates = await prisma.contractAppendixTemplate.findMany({
        orderBy: { createdAt: 'desc' }
    });

    return (
        <div>
            <AppendixTemplateClient initialData={templates} />
        </div>
    );
}
