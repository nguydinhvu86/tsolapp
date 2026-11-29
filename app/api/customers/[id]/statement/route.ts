import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { hasMatchingPermission, buildViewFilter } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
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
            hasMatchingPermission(perms, role, ['CUSTOMERS_VIEW', 'ACCOUNTING_VIEW', 'SALES_INVOICES_VIEW', 'SALES_PAYMENTS_VIEW']);

        if (!isAllowedCustomer && !isAllowedStaff) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Horizontal IDOR protection for non-global staff
        if (role !== 'CUSTOMER') {
            const hasGlobalAccess =
                role === 'ADMIN' ||
                perms.includes('ADMIN') ||
                perms.includes('ACCOUNTING_VIEW_ALL') ||
                perms.includes('CUSTOMERS_VIEW_ALL');

            if (!hasGlobalAccess) {
                const viewFilter = buildViewFilter(session.user.id, perms, 'CUSTOMERS', 'creatorId', true, role);
                const hasOwnScope = viewFilter?.id !== 'UNAUTHORIZED_NO_ACCESS' ||
                    hasMatchingPermission(perms, role, ['ACCOUNTING_VIEW_OWN', 'SALES_INVOICES_VIEW_OWN', 'SALES_PAYMENTS_VIEW_OWN']);
                if (!hasOwnScope) {
                    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
                }
                const userId = session.user.id;
                const canAccessRecord = await prisma.customer.findFirst({
                    where: {
                        id: customerId,
                        OR: [
                            { managers: { some: { id: userId } } },
                            { salesInvoices: { some: { OR: [{ creatorId: userId }, { salespersonId: userId }] } } },
                            { salesPayments: { some: { creatorId: userId } } },
                            { salesOrders: { some: { creatorId: userId } } },
                            { salesEstimates: { some: { OR: [{ creatorId: userId }, { salespersonId: userId }] } } },
                            { quotes: { some: { creatorId: userId } } },
                            { contracts: { some: { creatorId: userId } } },
                            { leads: { some: { creatorId: userId } } },
                        ],
                    },
                    select: { id: true },
                });
                if (!canAccessRecord) {
                    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
                }
            }
        }

        const { searchParams } = new URL(request.url);
        const startDate = searchParams.get('startDate') || format(startOfMonth(new Date()), 'yyyy-MM-dd');
        const endDate = searchParams.get('endDate') || format(endOfMonth(new Date()), 'yyyy-MM-dd');

        const res = await getCustomerStatement(customerId, startDate, endDate);
        if (!res.success) {
            const errMsg = res.error || '';
            if (errMsg.startsWith('Forbidden')) {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
            if (errMsg.startsWith('Unauthorized')) {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
            }
            return NextResponse.json({ error: 'Failed to fetch statement' }, { status: 500 });
        }

        return NextResponse.json(res);
    } catch (e: any) {
        console.error('Customer statement API error:', e);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
