import { getLeads } from './actions';
import { getCustomers } from '@/app/customers/actions';
import { LeadsClient } from './LeadsClient';
import { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { requirePagePermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Cơ Hội Bán Hàng (Leads) | ContractMgr',
};

export default async function LeadsPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
    const session = await requirePagePermission(['LEADS_VIEW', 'SALES_ESTIMATES_VIEW']);
    const isAdminOrManager = session?.user?.role === 'ADMIN' || session?.user?.role === 'MANAGER';

    const employeeId = typeof searchParams?.employeeId === 'string' ? searchParams.employeeId : undefined;
    const leads = await getLeads(employeeId);

    const customers = await getCustomers();
    const { prisma } = await import('@/lib/prisma');
    const users = await prisma.user.findMany({ 
        select: { id: true, name: true, avatar: true },
        orderBy: { name: 'asc' }
    });

    const leadSources = await prisma.leadSource.findMany({
        where: { isActive: true },
        select: { name: true },
        orderBy: { name: 'asc' }
    });
    const sources = leadSources.map(s => s.name);

    return (
        <LeadsClient 
            leads={leads} 
            customers={customers} 
            users={users} 
            isAdminOrManager={isAdminOrManager}
            sources={sources}
            currentUserId={session?.user?.id}
            initialAction={typeof searchParams?.action === 'string' ? searchParams.action : undefined}
            initialCustomerId={typeof searchParams?.customerId === 'string' ? searchParams.customerId : undefined}
        />
    );
}
