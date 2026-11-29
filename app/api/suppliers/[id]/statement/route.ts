import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { hasMatchingPermission, buildViewFilter } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { getSupplierStatement } from '@/app/suppliers/[id]/statement/actions';
import { format, startOfMonth, endOfMonth } from 'date-fns';

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const role = session.user.role;
        const perms = (session.user.permissions as string[]) || [];
        if (!hasMatchingPermission(perms, role, ['SUPPLIERS_VIEW', 'ACCOUNTING_VIEW', 'PURCHASE_BILLS_VIEW', 'PURCHASE_PAYMENTS_VIEW'])) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const supplierId = params.id;
        if (!supplierId) {
            return NextResponse.json({ error: 'Supplier ID is required' }, { status: 400 });
        }

        // Horizontal IDOR protection for non-global staff
        const hasGlobalAccess =
            role === 'ADMIN' ||
            perms.includes('ADMIN') ||
            perms.includes('ACCOUNTING_VIEW_ALL') ||
            perms.includes('SUPPLIERS_VIEW_ALL');

        if (!hasGlobalAccess) {
            const viewFilter = buildViewFilter(session.user.id, perms, 'SUPPLIERS', 'creatorId', false, role);
            const hasOwnScope = viewFilter?.id !== 'UNAUTHORIZED_NO_ACCESS' ||
                hasMatchingPermission(perms, role, ['ACCOUNTING_VIEW_OWN', 'PURCHASE_BILLS_VIEW_OWN', 'PURCHASE_PAYMENTS_VIEW_OWN']);
            if (!hasOwnScope) {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
            const userId = session.user.id;
            const canAccessRecord = await prisma.supplier.findFirst({
                where: {
                    id: supplierId,
                    OR: [
                        { bills: { some: { creatorId: userId } } },
                        { orders: { some: { creatorId: userId } } },
                        { payments: { some: { creatorId: userId } } },
                        { expenses: { some: { creatorId: userId } } },
                        { inventoryTx: { some: { creatorId: userId } } },
                        { tasks: { some: { creatorId: userId } } },
                    ],
                },
                select: { id: true },
            });
            if (!canAccessRecord) {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
        }

        const { searchParams } = new URL(request.url);
        const startDate = searchParams.get('startDate') || format(startOfMonth(new Date()), 'yyyy-MM-dd');
        const endDate = searchParams.get('endDate') || format(endOfMonth(new Date()), 'yyyy-MM-dd');

        const res = await getSupplierStatement(supplierId, startDate, endDate);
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
        console.error('Supplier statement API error:', e);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
