import { prisma } from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { getCustomers } from '@/app/customers/actions';
import { getProducts } from '@/app/inventory/actions';
import { getTemplatesByModule } from '@/app/email-templates/actions';
import SalesInvoiceDetailClient from './SalesInvoiceDetailClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { buildViewFilter, SAFE_USER_SELECT } from '@/lib/permissions';
import { PUBLIC_COMPANY_SETTING_KEYS } from '@/lib/prisma-safe';

export default async function SalesInvoiceDetailPage({ params }: { params: { id: string } }) {
    const { id } = params;

    const session = await getServerSession(authOptions);
    if (!session || !session.user) return notFound();

    const perms = (session.user.permissions as string[]) || [];

    const viewFilter = buildViewFilter(
        session.user.id,
        perms,
        'SALES_INVOICES',
        'creatorId',
        true
    );

    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') {
        return notFound();
    }

    const invoice = await prisma.salesInvoice.findFirst({
        where: { id, ...viewFilter },
        include: {
            customer: true,
            order: true,
            allocations: {
                include: {
                    payment: true
                }
            },
            creator: { select: { id: true, name: true, email: true } },
            items: {
                include: {
                    product: true
                }
            },
            tasks: {
                include: {
                    assignees: { include: { user: { select: SAFE_USER_SELECT } } },
                    checklists: { include: { completedBy: { select: SAFE_USER_SELECT } } },
                    comments: { include: { user: { select: SAFE_USER_SELECT } } },
                    creator: { select: SAFE_USER_SELECT },
                    observers: { include: { user: { select: SAFE_USER_SELECT } } }
                },
                orderBy: { createdAt: 'desc' }
            },
            invoiceNotes: {
                include: { user: { select: SAFE_USER_SELECT } },
                orderBy: { createdAt: 'desc' }
            },
            activityLogs: {
                include: { user: { select: SAFE_USER_SELECT } },
                orderBy: { createdAt: 'desc' }
            },
            emailLogs: {
                include: {
                    sender: { select: { name: true } },
                    trackingEvents: {
                        orderBy: { createdAt: 'desc' },
                        take: 30
                    }
                },
                orderBy: { createdAt: 'desc' }
            },
            managers: { select: SAFE_USER_SELECT }
        }
    });

    if (!invoice) {
        notFound();
    }

    const [customers, products, users, templates] = await Promise.all([
        getCustomers(),
        getProducts(),
        prisma.user.findMany({
            select: { id: true, name: true, email: true, role: true },
            orderBy: { name: 'asc' }
        }),
        getTemplatesByModule('INVOICE')
    ]);

    const generalTemplates = await getTemplatesByModule('GENERAL');
    const allTemplates = [...templates, ...generalTemplates];

    const settingsRaw = await prisma.systemSetting.findMany({
        where: { key: { in: [...PUBLIC_COMPANY_SETTING_KEYS] } }
    });
    const settingsMap: Record<string, string> = {};
    settingsRaw.forEach(s => settingsMap[s.key] = s.value);

    return (
        <SalesInvoiceDetailClient
            initialData={invoice}
            customers={customers}
            products={products.filter((p: any) => p.isActive)}
            users={users.filter((u: any) => u.role !== 'SYSTEM')}
            emailTemplates={allTemplates}
            settings={settingsMap}
        />
    );
}
