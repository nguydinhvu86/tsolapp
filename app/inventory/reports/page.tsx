import { getStockValuation } from '../report-actions';
import { getProducts, getWarehouses } from '../actions';
import { getCompanyInfo } from '@/lib/companyInfo';
import { prisma } from '@/lib/prisma';
import ReportsClient from './ReportsClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Báo Cáo Tồn Kho' };

export default async function ReportsPage(props: { searchParams: Promise<any> }) {
    const session = await getServerSession(authOptions);
    const permissions = (session?.user as any)?.permissions as string[] || [];
    const canView = permissions.includes('INVENTORY_TX_VIEW_ALL') || permissions.includes('INVENTORY_TX_VIEW_OWN') || (session?.user as any)?.role === 'ADMIN';
    if (!canView) {
        redirect('/dashboard');
    }

    const searchParams = await props.searchParams;
    const warehouseId = searchParams?.warehouseId || undefined;
    const groupId = searchParams?.groupId || undefined;
    const initialSearch = (searchParams?.search as string) || '';

    const [valuationData, products, warehouses, productGroups, companyInfo] = await Promise.all([
        getStockValuation(warehouseId, undefined, groupId),
        getProducts('PRODUCT'),
        getWarehouses(),
        (prisma as any).productGroup.findMany({ orderBy: { name: 'asc' } }),
        getCompanyInfo(),
    ]);

    return (
        <div className="space-y-6 w-full">
            <ReportsClient
                initialValuation={valuationData}
                products={products}
                warehouses={warehouses}
                productGroups={productGroups}
                initialSearch={initialSearch}
                initialWarehouseId={warehouseId || ''}
                initialGroupId={groupId || ''}
                companyInfo={companyInfo}
            />
        </div>
    );
}
