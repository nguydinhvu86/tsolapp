import { prisma } from '@/lib/prisma';
import { QuoteTemplateClient } from './QuoteTemplateClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function QuoteTemplatesPage() {
    await requirePagePermission('TEMPLATES_VIEW');
    const templates = await prisma.quoteTemplate.findMany({
        orderBy: { createdAt: 'desc' },
    });

    return (
        <div>
            <div className="flex justify-between items-center" style={{ marginBottom: '2rem' }}>
                <h1>Quản lý Mẫu Báo Giá</h1>
            </div>
            <QuoteTemplateClient initialData={templates} />
        </div>
    );
}
