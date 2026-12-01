import { prisma } from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { getCustomers } from '@/app/customers/actions';
import { getProducts } from '@/app/inventory/actions';
import { getTemplatesByModule } from '@/app/email-templates/actions';
import SalesEstimateDetailClient from './SalesEstimateDetailClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { buildViewFilter, SAFE_USER_SELECT } from '@/lib/permissions';
import { PUBLIC_COMPANY_SETTING_KEYS } from '@/lib/prisma-safe';

export default async function SalesEstimateDetailPage({ params }: { params: { id: string } }) {
    const { id } = params;

    const session = await getServerSession(authOptions);
    if (!session || !session.user) return notFound();

    const perms = (session.user.permissions as string[]) || [];
    const viewFilter = buildViewFilter(session.user.id, perms, 'SALES_ESTIMATES', 'creatorId', true);
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return notFound();

    const estimate = await prisma.salesEstimate.findFirst({
        where: { id, ...viewFilter },
        include: {
                        lead: {
                select: {
                    id: true,
                    code: true,
                    name: true,
                    company: true,
                    contactName: true,
                    phone: true,
                    email: true
                }
            },
customer: {
                include: {
                    contacts: true
                }
            },
            creator: { select: { id: true, name: true, email: true } },
            salesperson: { select: { id: true, name: true, email: true } },
            items: {
                include: {
                    product: true
                }
            },
            activityLogs: {
                include: { user: { select: { name: true, email: true } } },
                orderBy: { createdAt: 'desc' }
            },
            estimateNotes: {
                include: { user: { select: { id: true, name: true, avatar: true, email: true } } },
                orderBy: { createdAt: 'desc' }
            },
            EmailLog: {
                include: {
                    sender: { select: { name: true } },
                    trackingEvents: {
                        orderBy: { createdAt: 'desc' },
                        take: 50
                    }
                },
                orderBy: { createdAt: 'desc' }
            },
            trackingEvents: {
                include: {
                    emailLog: { select: { subject: true, toEmail: true } }
                },
                orderBy: { createdAt: 'desc' },
                take: 200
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
            managers: { select: SAFE_USER_SELECT }
        }
    });

    if (!estimate) {
        notFound();
    }

    // Lazy evaluate EXPIRED status
    const todayAtMidnight = new Date();
    todayAtMidnight.setHours(0, 0, 0, 0);

    if (estimate.status === 'SENT' && estimate.validUntil && new Date(estimate.validUntil).setHours(0, 0, 0, 0) < todayAtMidnight.getTime()) {
        await prisma.salesEstimate.update({
            where: { id: estimate.id },
            data: { status: 'EXPIRED' }
        });
        estimate.status = 'EXPIRED';
    }

    const [customers, products, users, templates] = await Promise.all([
        getCustomers(),
        getProducts(),
        prisma.user.findMany({
            select: { id: true, name: true, email: true, role: true },
            orderBy: { name: 'asc' }
        }),
        getTemplatesByModule('ESTIMATE')
    ]);

    const generalTemplates = await getTemplatesByModule('GENERAL');
    const allTemplates = [...templates, ...generalTemplates];

    // Map EmailLog to emailLogs for standardized Client usage
    const mappedEstimate = {
        ...estimate,
        emailLogs: estimate.EmailLog || []
    };

    const settingsRaw = await prisma.systemSetting.findMany({
        where: { key: { in: [...PUBLIC_COMPANY_SETTING_KEYS] } }
    });
    const settingsMap: Record<string, string> = {};
    settingsRaw.forEach(s => settingsMap[s.key] = s.value);

    return (
        <SalesEstimateDetailClient
            initialData={mappedEstimate}
            customers={customers}
            products={products.filter((p: any) => p.isActive)}
            users={users.filter((u: any) => u.role !== 'SYSTEM')}
            emailTemplates={allTemplates}
            settings={settingsMap}
        />
    );
}
