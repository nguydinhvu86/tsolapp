import { redirect } from 'next/navigation';
import { requirePagePermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export default async function NewLeadPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
    await requirePagePermission(['LEADS_CREATE', 'SALES_ESTIMATES_CREATE']);
    const customerId = typeof searchParams?.customerId === 'string' ? searchParams.customerId : undefined;
    const query = new URLSearchParams({ action: 'new' });
    if (customerId) query.set('customerId', customerId);
    redirect(`/sales/leads?${query.toString()}`);
}
