import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { hasMatchingPermission } from '@/lib/permissions';
import { getCustomerStatement } from '@/app/customers/[id]/statement/actions';
import { format, startOfMonth, endOfMonth } from 'date-fns';

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const customerId = params.id;
        if (!customerId) {
            return NextResponse.json({ error: 'Customer ID is required' }, { status: 400 });
        }

        const role = session.user.role;
        const perms = (session.user.permissions as string[]) || [];
        const isAllowedCustomer = role === 'CUSTOMER' && session.user.id === customerId;
        const isAllowedStaff =
            role !== 'CUSTOMER' &&
            (hasMatchingPermission(perms, role, ['CUSTOMERS_VIEW', 'ACCOUNTING_VIEW', 'SALES_INVOICES_VIEW', 'SALES_PAYMENTS_VIEW']));

        if (!isAllowedCustomer && !isAllowedStaff) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const startDate = searchParams.get('startDate') || format(startOfMonth(new Date()), 'yyyy-MM-dd');
        const endDate = searchParams.get('endDate') || format(endOfMonth(new Date()), 'yyyy-MM-dd');

        const res = await getCustomerStatement(customerId, startDate, endDate);
        if (!res.success) {
            return NextResponse.json({ error: res.error || 'Failed to fetch statement' }, { status: 500 });
        }

        return NextResponse.json(res);
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Internal server error' }, { status: 500 });
    }
}
