import { getSalesInvoices, getNextInvoiceCode } from './actions';
import { getCustomers } from '@/app/customers/actions';
import { getProducts } from '@/app/inventory/actions';
import { getSalesOrders } from '@/app/sales/orders/actions';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { PUBLIC_COMPANY_SETTING_KEYS } from '@/lib/prisma-safe';
import SalesInvoiceClient from './SalesInvoiceClient';

export const metadata = { title: 'Hóa Đơn & Xuất Kho' };

export default async function SalesInvoicesPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
    const session = await getServerSession(authOptions);
    const permissions = (session?.user as any)?.permissions as string[] || [];
    const canCreate = permissions.includes('SALES_INVOICES_CREATE') || (session?.user as any)?.role === 'ADMIN';
    if (searchParams?.action === 'new' && !canCreate) {
        const { redirect } = await import('next/navigation');
        redirect('/dashboard');
    }
    const [invoices, customers, products, orders, nextCode, users, settingsRaw] = await Promise.all([
        getSalesInvoices(typeof searchParams?.employeeId === 'string' ? searchParams.employeeId : undefined),
        getCustomers(),
        getProducts(),
        getSalesOrders(),
        getNextInvoiceCode(),
        prisma.user.findMany({ select: { id: true, name: true, avatar: true }, orderBy: { name: 'asc' } }),
        prisma.systemSetting.findMany({
            where: { key: { in: [...PUBLIC_COMPANY_SETTING_KEYS, 'BANK_INFO_ENABLED', 'BANK_INFO_CONTENT'] } }
        })
    ]);

    const settingsMap: Record<string, string> = {};
    settingsRaw.forEach(s => { settingsMap[s.key] = s.value; });

    return (
        <div className="w-full">
            <SalesInvoiceClient
                initialInvoices={invoices}
                customers={customers}
                products={products.filter((p: any) => p.isActive)}
                orders={orders}
                nextCode={nextCode}
                users={users}
                currentUserId={session?.user?.id}
                initialAction={searchParams?.action}
                initialCustomerId={searchParams?.customerId}
                settings={settingsMap}
                isAdminOrManager={session?.user?.role === 'ADMIN' || session?.user?.role === 'MANAGER'}
            />
        </div>
    );
}
