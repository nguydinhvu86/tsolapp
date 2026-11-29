import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { PORTAL_SUPPORT_PREFIX, parsePortalSupportNote, isManagementUser } from '@/lib/portal-support';
import PortalSupportInboxClient, { StaffSupportTicketItem, ManagerCcOption } from './PortalSupportInboxClient';

export const metadata = {
    title: 'Yêu Cầu Từ Cổng Khách Hàng (Portal) - ERP',
};

export default async function CustomerPortalSupportInboxPage({
    searchParams,
}: {
    searchParams: { ticket?: string };
}) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        redirect('/login');
    }

    const [rawNotes, allStaff] = await Promise.all([
        prisma.customerNote.findMany({
            where: {
                content: { startsWith: PORTAL_SUPPORT_PREFIX },
            },
            include: {
                customer: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        phone: true,
                        email: true,
                        managers: { select: { id: true, name: true, email: true } },
                    },
                },
                user: {
                    select: { id: true, name: true, email: true },
                },
            },
            orderBy: { createdAt: 'desc' },
            take: 300,
        }),
        prisma.user.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                permissionGroup: { select: { name: true } },
            },
            orderBy: { name: 'asc' },
        }),
    ]);

    const managementUsers: ManagerCcOption[] = allStaff
        .filter((u) => u.email && isManagementUser(u))
        .map((u) => ({
            id: u.id,
            name: u.name || u.email,
            email: u.email,
            roleLabel: u.role === 'ADMIN' ? 'Admin' : u.permissionGroup?.name || 'Quản lý',
        }));

    const tickets: StaffSupportTicketItem[] = rawNotes
        .map((n) => {
            const parsed = parsePortalSupportNote(n.content, n.id, n.createdAt.toISOString());
            if (!parsed) return null;
            return {
                id: n.id,
                ...parsed,
                createdAt: n.createdAt.toISOString(),
                customer: {
                    id: n.customer.id,
                    code: n.customer.code,
                    name: n.customer.name,
                    phone: n.customer.phone,
                    email: n.customer.email,
                    managers: n.customer.managers.map((m) => ({
                        id: m.id,
                        name: m.name || m.email,
                        email: m.email,
                    })),
                },
                ownerName: parsed.assignedToName || n.user?.name || n.user?.email || 'Chưa phân công',
            };
        })
        .filter((x): x is StaffSupportTicketItem => x !== null);

    return (
        <PortalSupportInboxClient
            initialTickets={tickets}
            initialSelectedId={searchParams.ticket || null}
            managementUsers={managementUsers}
        />
    );
}
