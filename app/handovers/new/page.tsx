import { prisma } from '@/lib/prisma';
import { NewHandoverClient } from './NewHandoverClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function NewHandoverPage({ searchParams }: { searchParams: { customerId?: string } }) {
    await requirePagePermission('HANDOVERS_CREATE');
    const templates = await prisma.handoverTemplate.findMany({ orderBy: { name: 'asc' } });
    const customers = await prisma.customer.findMany({ orderBy: { name: 'asc' } });
    const products = await prisma.product.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });

    return (
        <div>
            <div className="flex justify-between">
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>Tạo Mới Biên Bản Bàn Giao</h1>
            </div>
            <NewHandoverClient templates={templates} customers={customers} products={products} preselectedCustomerId={searchParams?.customerId} />
        </div>
    );
}
