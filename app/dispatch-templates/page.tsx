import { prisma } from '@/lib/prisma';
import { DispatchTemplateClient } from './DispatchTemplateClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function DispatchTemplatesPage() {
    await requirePagePermission('TEMPLATES_VIEW');
    const templates = await prisma.dispatchTemplate.findMany({
        orderBy: { createdAt: 'desc' }
    });

    return (
        <div>
            <DispatchTemplateClient initialData={templates} />
        </div>
    );
}
