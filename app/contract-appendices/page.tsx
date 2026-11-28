import { prisma } from '@/lib/prisma';
import { AppendixListClient } from './AppendixListClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function AppendicesPage() {
    await requirePagePermission('CONTRACTS_VIEW');
    const appendices = await prisma.contractAppendix.findMany({
        include: { contract: { include: { customer: true } }, template: true },
        orderBy: { createdAt: 'desc' }
    });

    return (
        <div>
            <AppendixListClient initialData={appendices} />
        </div>
    );
}
