import { getSalesReportData } from './actions';
import { SalesReportClient } from './SalesReportClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getCompanyInfo } from '@/lib/companyInfo';
import { prisma } from '@/lib/prisma';

export const metadata = { title: 'Báo Cáo Doanh Thu' };

export default async function SalesReportsPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
    const session = await getServerSession(authOptions);
    const [data, users, companyInfo] = await Promise.all([
        getSalesReportData(typeof searchParams?.employeeId === 'string' ? searchParams.employeeId : undefined),
        prisma.user.findMany({ select: { id: true, name: true, avatar: true }, orderBy: { name: 'asc' } }),
        getCompanyInfo(),
    ]);

    return (
        <div className="w-full pb-12">
            <SalesReportClient
                customers={data.customers}
                invoices={data.invoices}
                payments={data.payments}
                expenses={data.expenses}
                estimates={data.estimates}
                users={users}
                companyInfo={companyInfo}
                isAdminOrManager={session?.user?.role === 'ADMIN' || session?.user?.role === 'MANAGER'}
            />
        </div>
    );
}
