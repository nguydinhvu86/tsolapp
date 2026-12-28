import { getSalesEstimates, getNextEstimateCode } from './actions';
import { getCustomers } from '@/app/customers/actions';
import { getProducts } from '@/app/inventory/actions';
import { getLeads } from '@/app/sales/leads/actions';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import SalesEstimateClient from './SalesEstimateClient';
import { PUBLIC_COMPANY_SETTING_KEYS } from '@/lib/prisma-safe';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Báo Giá Kinh Doanh',
};

export const dynamic = 'force-dynamic';

export default async function SalesEstimatesPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
    const session = await getServerSession(authOptions);

    // Accept URL parameter for filtering
    const employeeId = typeof searchParams?.employeeId === 'string' ? searchParams.employeeId : undefined;

    const initialProjectId = typeof searchParams?.projectId === 'string' ? searchParams.projectId : undefined;

    const [estimates, customers, products, leads, nextCode, users, projects, settingsRaw] = await Promise.all([
        getSalesEstimates(employeeId),
        getCustomers(),
        getProducts(),
        getLeads(employeeId),
        getNextEstimateCode(),
        prisma.user.findMany({ select: { id: true, name: true, avatar: true }, orderBy: { name: 'asc' } }),
        prisma.project.findMany({ select: { id: true, name: true, code: true }, orderBy: { createdAt: 'desc' } }),
        prisma.systemSetting.findMany({
            where: { key: { in: [...PUBLIC_COMPANY_SETTING_KEYS, 'BANK_INFO_ENABLED', 'BANK_INFO_CONTENT'] } }
        })
    ]);

    const settingsMap: Record<string, string> = {};
    settingsRaw.forEach(s => { settingsMap[s.key] = s.value; });

    return (
        <div className="w-full">
            <SalesEstimateClient
                initialEstimates={estimates}
                customers={customers}
                products={products.filter((p: any) => p.isActive)}
                leads={leads}
                users={users}
                currentUserId={session?.user?.id}
                nextCode={nextCode}
                initialAction={typeof searchParams?.action === 'string' ? searchParams.action : undefined}
                initialCustomerId={typeof searchParams?.customerId === 'string' ? searchParams.customerId : undefined}
                initialLeadId={typeof searchParams?.leadId === 'string' ? searchParams.leadId : undefined}
                initialProjectId={initialProjectId}
                projects={projects}
                settings={settingsMap}
                isAdminOrManager={session?.user?.role === 'ADMIN' || session?.user?.role === 'MANAGER'}
            />
        </div>
    );
}
