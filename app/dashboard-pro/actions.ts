'use server';

import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { hasMatchingPermission } from '@/lib/permissions-shared';
import {
    AgingBucket,
    CalendarEventItem,
    DashboardCapabilities,
    DashboardPeriod,
    DashboardProPayload,
    DashboardRoleLens,
    DashboardScope,
    DashboardWidgetId,
    DEFAULT_DASHBOARD_WIDGET_ORDER,
    ExecutiveRiskAlert,
    ExpenseCategorySlice,
    InternalSearchHit,
    TaskItem,
    UserDashboardProLayout,
} from './types';

const VALID_WIDGET_IDS = new Set<DashboardWidgetId>(DEFAULT_DASHBOARD_WIDGET_ORDER);

function toIsoDate(d: Date | string | null | undefined): string | null {
    if (!d) return null;
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return null;
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getPeriodRange(period: DashboardPeriod) {
    const now = new Date();
    let start: Date;
    let prevStart: Date;
    let prevEnd: Date;

    if (period === 'year') {
        start = new Date(now.getFullYear(), 0, 1);
        prevStart = new Date(now.getFullYear() - 1, 0, 1);
        prevEnd = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
    } else if (period === 'quarter') {
        const q = Math.floor(now.getMonth() / 3);
        start = new Date(now.getFullYear(), q * 3, 1);
        prevStart = new Date(now.getFullYear(), (q - 1) * 3, 1);
        prevEnd = new Date(now.getFullYear(), q * 3, 0, 23, 59, 59, 999);
    } else {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    }

    return { now, start, prevStart, prevEnd };
}

function formatRelativeTime(dateInput: Date | string | null | undefined): string {
    if (!dateInput) return 'Gần đây';
    const d = new Date(dateInput);
    const diffMs = Date.now() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Mới cập nhật';
    if (diffMins < 60) return `${diffMins} phút trước`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Hôm qua';
    return `${diffDays} ngày trước`;
}

function formatDueLabel(dueDate: Date | null | undefined): { label: string; isOverdue: boolean; isToday: boolean } {
    if (!dueDate) return { label: 'Chưa ấn định hạn', isOverdue: false, isToday: false };
    const now = new Date();
    const d = new Date(dueDate);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dueStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((dueStart - todayStart) / (24 * 60 * 60 * 1000));

    if (diffDays < 0) return { label: `Quá hạn ${Math.abs(diffDays)} ngày`, isOverdue: true, isToday: false };
    if (diffDays === 0) return { label: 'Hôm nay', isOverdue: false, isToday: true };
    if (diffDays === 1) return { label: 'Ngày mai', isOverdue: false, isToday: false };
    return { label: `Còn ${diffDays} ngày`, isOverdue: false, isToday: false };
}

function computeAgingBuckets(
    records: Array<{ totalAmount: number; paidAmount: number; dueDate: Date | null; status: string }>,
    todayStart: Date,
    isPayable = false
): AgingBucket[] {
    const buckets: AgingBucket[] = [
        { id: 'current', label: isPayable ? 'Chưa đến hạn' : 'Trong hạn', amount: 0, count: 0, riskTone: 'emerald' },
        { id: 'd1_30', label: isPayable ? 'Quá hạn 1–30 ngày' : 'Quá hạn 1–30 ngày', amount: 0, count: 0, riskTone: 'cyan' },
        { id: 'd31_60', label: 'Quá hạn 31–60 ngày', amount: 0, count: 0, riskTone: 'amber' },
        { id: 'd61_90', label: 'Quá hạn 61–90 ngày', amount: 0, count: 0, riskTone: 'orange' },
        { id: 'd90_plus', label: 'Quá hạn >90 ngày', amount: 0, count: 0, riskTone: 'rose' },
    ];

    const todayMs = todayStart.getTime();
    records.forEach(r => {
        if (r.status === 'PAID' || r.status === 'DRAFT' || r.status === 'CANCELLED') return;
        const remain = Math.max(0, (r.totalAmount || 0) - (r.paidAmount || 0));
        if (remain <= 0) return;

        if (!r.dueDate) {
            buckets[0].amount += remain;
            buckets[0].count += 1;
            return;
        }

        const due = new Date(r.dueDate);
        const dueDayMs = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
        const daysOverdue = Math.floor((todayMs - dueDayMs) / (24 * 60 * 60 * 1000));
        let idx = 0;
        if (daysOverdue <= 0) idx = 0;
        else if (daysOverdue <= 30) idx = 1;
        else if (daysOverdue <= 60) idx = 2;
        else if (daysOverdue <= 90) idx = 3;
        else idx = 4;

        buckets[idx].amount += remain;
        buckets[idx].count += 1;
    });

    return buckets;
}

function resolveCapabilities(role: string | undefined, permissions: string[]): DashboardCapabilities {
    const isAdmin = role === 'ADMIN' || permissions.includes('ADMIN');
    const isManager = role === 'MANAGER';
    const hasExecBi = permissions.includes('VIEW_EXECUTIVE_BI');

    const canViewCompanyScope =
        isAdmin ||
        isManager ||
        hasExecBi ||
        permissions.includes('ACCOUNTING_VIEW_ALL') ||
        permissions.includes('SALES_INVOICES_VIEW_ALL');

    const canViewSales =
        isAdmin ||
        hasMatchingPermission(permissions, role, [
            'SALES_INVOICES_VIEW',
            'SALES_ESTIMATES_VIEW',
            'SALES_ORDERS_VIEW',
            'SALES_PAYMENTS_VIEW',
            'LEADS_VIEW',
            'CUSTOMERS_VIEW',
        ]);

    const canViewFinance =
        isAdmin ||
        hasExecBi ||
        hasMatchingPermission(permissions, role, [
            'ACCOUNTING_VIEW',
            'SALES_INVOICES_VIEW',
            'SALES_PAYMENTS_VIEW',
            'SALES_EXPENSES_VIEW',
            'PURCHASE_BILLS_VIEW',
        ]);

    const canViewLiquidity =
        isAdmin ||
        isManager ||
        hasExecBi ||
        permissions.includes('ACCOUNTING_VIEW_ALL');

    const canViewInventory =
        isAdmin ||
        hasMatchingPermission(permissions, role, ['PRODUCTS_VIEW', 'INVENTORY_TX_VIEW', 'WAREHOUSES_VIEW']);

    const canViewApprovals =
        isAdmin ||
        isManager ||
        permissions.includes('ACCOUNTING_VIEW_ALL') ||
        permissions.includes('ATTENDANCE_VIEW_ALL') ||
        permissions.includes('PURCHASE_BILLS_VIEW_ALL');

    const canViewHrCompany =
        isAdmin ||
        isManager ||
        permissions.includes('ATTENDANCE_VIEW_ALL') ||
        permissions.includes('EMPLOYEES_VIEW_ALL');

    const canSearchUsers =
        isAdmin ||
        isManager ||
        permissions.includes('USERS_VIEW_ALL') ||
        permissions.includes('EMPLOYEES_VIEW_ALL');

    const canCreateTask =
        isAdmin ||
        hasMatchingPermission(permissions, role, ['TASKS_CREATE', 'TASKS_VIEW']);

    const allowedLenses: DashboardRoleLens[] = [];
    if (canViewCompanyScope || (canViewSales && canViewFinance)) allowedLenses.push('ceo');
    if (canViewSales) allowedLenses.push('sales');
    if (canViewFinance) allowedLenses.push('cfo');
    allowedLenses.push('ops');

    return {
        isAdmin,
        canViewCompanyScope,
        allowedLenses: Array.from(new Set(allowedLenses)),
        canViewSales,
        canViewFinance,
        canViewLiquidity,
        canViewInventory,
        canViewApprovals,
        canViewHrCompany,
        canSearchUsers,
        canCreateTask,
    };
}

function sanitizeLayout(raw: unknown): UserDashboardProLayout {
    const fallback: UserDashboardProLayout = {
        order: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
        hidden: [],
    };
    if (!raw || typeof raw !== 'object') return fallback;
    const obj = raw as { order?: unknown; hidden?: unknown };

    const seen = new Set<DashboardWidgetId>();
    const order: DashboardWidgetId[] = [];
    if (Array.isArray(obj.order)) {
        for (const item of obj.order) {
            if (typeof item === 'string' && VALID_WIDGET_IDS.has(item as DashboardWidgetId) && !seen.has(item as DashboardWidgetId)) {
                seen.add(item as DashboardWidgetId);
                order.push(item as DashboardWidgetId);
            }
        }
    }
    for (const defId of DEFAULT_DASHBOARD_WIDGET_ORDER) {
        if (!seen.has(defId)) order.push(defId);
    }

    const hiddenSet = new Set<DashboardWidgetId>();
    if (Array.isArray(obj.hidden)) {
        for (const item of obj.hidden) {
            if (typeof item === 'string' && VALID_WIDGET_IDS.has(item as DashboardWidgetId)) {
                hiddenSet.add(item as DashboardWidgetId);
            }
        }
    }

    return {
        order,
        hidden: Array.from(hiddenSet),
    };
}

export async function getUserDashboardProLayout(): Promise<UserDashboardProLayout> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return sanitizeLayout(null);
    }
    try {
        const key = `DASHBOARD_PRO_LAYOUT_${session.user.id}`;
        const setting = await prisma.systemSetting.findUnique({ where: { key } });
        if (!setting?.value) return sanitizeLayout(null);
        return sanitizeLayout(JSON.parse(setting.value));
    } catch {
        return sanitizeLayout(null);
    }
}

export async function saveUserDashboardProLayout(
    layout: UserDashboardProLayout
): Promise<{ success: boolean; layout?: UserDashboardProLayout; error?: string }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { success: false, error: 'Unauthorized' };
    }
    try {
        const clean = sanitizeLayout(layout);
        const key = `DASHBOARD_PRO_LAYOUT_${session.user.id}`;
        await prisma.systemSetting.upsert({
            where: { key },
            update: { value: JSON.stringify(clean) },
            create: { key, value: JSON.stringify(clean) },
        });
        return { success: true, layout: clean };
    } catch (error: any) {
        console.error('saveUserDashboardProLayout error:', error);
        return { success: false, error: 'Không thể lưu cấu hình bố cục' };
    }
}

export async function createDashboardProQuickTask(
    rawTitle: string,
    priority: TaskItem['priority'] = 'HIGH',
    dueDateIso?: string
): Promise<{ success: boolean; task?: TaskItem; error?: string }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
    }

    const title = rawTitle.trim().slice(0, 200);
    if (!title) {
        return { success: false, error: 'Vui lòng nhập tiêu đề công việc.' };
    }

    const validPriority: TaskItem['priority'] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(priority)
        ? priority
        : 'MEDIUM';

    const now = new Date();
    const dueDate = dueDateIso ? new Date(`${dueDateIso}T17:00:00`) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0);
    const safeDueDate = isNaN(dueDate.getTime()) ? now : dueDate;

    try {
        const created = await prisma.task.create({
            data: {
                title,
                priority: validPriority,
                status: 'TODO',
                dueDate: safeDueDate,
                startDate: now,
                creatorId: session.user.id,
                isPublic: false,
                assignees: {
                    create: [{ userId: session.user.id }],
                },
            },
            select: {
                id: true,
                title: true,
                priority: true,
                status: true,
                dueDate: true,
                customer: { select: { name: true } },
            },
        });

        const due = formatDueLabel(created.dueDate);
        revalidatePath('/dashboard-pro');
        revalidatePath('/tasks');

        return {
            success: true,
            task: {
                id: created.id,
                title: created.title,
                assignee: session.user.name || 'Bạn',
                customerName: created.customer?.name || undefined,
                priority: validPriority,
                status: created.status,
                dueDateIso: toIsoDate(created.dueDate) || undefined,
                dueLabel: due.label,
                isOverdue: due.isOverdue,
                isToday: due.isToday,
            },
        };
    } catch (error: any) {
        console.error('createDashboardProQuickTask error:', error);
        return { success: false, error: 'Không thể tạo công việc mới.' };
    }
}

export async function toggleDashboardProTask(
    taskId: string,
    markDone: boolean
): Promise<{ success: boolean; status?: string; error?: string }> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return { success: false, error: 'Unauthorized' };
    }

    try {
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: {
                id: true,
                creatorId: true,
                assignees: { select: { userId: true } },
                observers: { select: { userId: true } },
            },
        });
        if (!task) return { success: false, error: 'Không tìm thấy công việc.' };

        const permissions = (session.user.permissions as string[]) || [];
        const isAdmin = session.user.role === 'ADMIN' || permissions.includes('ADMIN');
        const hasEditAll = permissions.includes('TASKS_VIEW_ALL') && permissions.includes('TASKS_EDIT');
        const isInvolved =
            task.creatorId === session.user.id ||
            task.assignees.some(a => a.userId === session.user.id);

        if (!isAdmin && !hasEditAll && !isInvolved) {
            return { success: false, error: 'Bạn không có quyền cập nhật trạng thái công việc này.' };
        }

        const nextStatus = markDone ? 'DONE' : 'IN_PROGRESS';
        await prisma.task.update({
            where: { id: taskId },
            data: {
                status: nextStatus,
                completedAt: markDone ? new Date() : null,
                completedById: markDone ? session.user.id : null,
            },
        });

        revalidatePath('/dashboard-pro');
        revalidatePath('/tasks');
        return { success: true, status: nextStatus };
    } catch (error: any) {
        console.error('toggleDashboardProTask error:', error);
        return { success: false, error: 'Không thể cập nhật trạng thái công việc.' };
    }
}

export async function getDashboardProLiveData(
    period: DashboardPeriod = 'month',
    requestedScope?: DashboardScope
): Promise<DashboardProPayload | null> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return null;
    }

    const userId = session.user.id;
    const role = session.user.role;
    const permissions = (session.user.permissions as string[]) || [];
    const capabilities = resolveCapabilities(role, permissions);

    // STRICT SERVER-SIDE SCOPE ENFORCEMENT:
    // Regular users can NEVER escalate to 'company' scope.
    const defaultScope: DashboardScope = capabilities.canViewCompanyScope ? 'company' : 'personal';
    const scope: DashboardScope =
        requestedScope === 'company' && capabilities.canViewCompanyScope
            ? 'company'
            : requestedScope === 'personal'
                ? 'personal'
                : defaultScope;

    const isCompanyScope = scope === 'company' && capabilities.canViewCompanyScope;
    const scopeLabel = isCompanyScope
        ? 'Toàn doanh nghiệp (Theo quyền điều hành)'
        : `Dữ liệu của ${session.user.name || 'tôi'}`;

    // Resource-level access checks
    const canSeeAllInvoices = isCompanyScope && (capabilities.isAdmin || permissions.includes('SALES_INVOICES_VIEW_ALL') || permissions.includes('VIEW_EXECUTIVE_BI') || role === 'MANAGER');
    const canSeeOwnInvoices = capabilities.isAdmin || permissions.includes('SALES_INVOICES_VIEW_OWN') || canSeeAllInvoices;

    const canSeeAllPayments = isCompanyScope && (capabilities.isAdmin || permissions.includes('SALES_PAYMENTS_VIEW_ALL') || permissions.includes('ACCOUNTING_VIEW_ALL') || permissions.includes('VIEW_EXECUTIVE_BI') || role === 'MANAGER');
    const canSeeOwnPayments = capabilities.isAdmin || permissions.includes('SALES_PAYMENTS_VIEW_OWN') || canSeeAllPayments || canSeeOwnInvoices;

    const canSeeAllEstimates = isCompanyScope && (capabilities.isAdmin || permissions.includes('SALES_ESTIMATES_VIEW_ALL') || role === 'MANAGER');
    const canSeeOwnEstimates = capabilities.isAdmin || permissions.includes('SALES_ESTIMATES_VIEW_OWN') || canSeeAllEstimates;

    const canSeeAllLeads = isCompanyScope && (capabilities.isAdmin || permissions.includes('LEADS_VIEW_ALL') || role === 'MANAGER');
    const canSeeOwnLeads = capabilities.isAdmin || permissions.includes('LEADS_VIEW_OWN') || canSeeAllLeads;

    const canSeeAllExpenses = isCompanyScope && (capabilities.isAdmin || permissions.includes('SALES_EXPENSES_VIEW_ALL') || permissions.includes('ACCOUNTING_VIEW_ALL') || permissions.includes('VIEW_EXECUTIVE_BI') || role === 'MANAGER');
    const canSeeOwnExpenses = capabilities.isAdmin || permissions.includes('SALES_EXPENSES_VIEW_OWN') || canSeeAllExpenses;

    const canSeeAllPurchaseBills = isCompanyScope && (capabilities.isAdmin || permissions.includes('PURCHASE_BILLS_VIEW_ALL') || permissions.includes('ACCOUNTING_VIEW_ALL') || permissions.includes('VIEW_EXECUTIVE_BI') || role === 'MANAGER');
    const canSeeOwnPurchaseBills = capabilities.isAdmin || permissions.includes('PURCHASE_BILLS_VIEW_OWN') || canSeeAllPurchaseBills;

    const canSeeAllPurchasePayments = isCompanyScope && (capabilities.isAdmin || permissions.includes('PURCHASE_PAYMENTS_VIEW_ALL') || permissions.includes('ACCOUNTING_VIEW_ALL') || permissions.includes('VIEW_EXECUTIVE_BI') || role === 'MANAGER');
    const canSeeOwnPurchasePayments = capabilities.isAdmin || permissions.includes('PURCHASE_PAYMENTS_VIEW_OWN') || canSeeAllPurchasePayments;

    const canSeeAllTasks = isCompanyScope && (capabilities.isAdmin || permissions.includes('TASKS_VIEW_ALL') || role === 'MANAGER');
    const canSeeAllProjects = isCompanyScope && (capabilities.isAdmin || permissions.includes('PROJECTS_VIEW_ALL') || role === 'MANAGER');
    const canSeeAllCustomers = isCompanyScope && (capabilities.isAdmin || permissions.includes('CUSTOMERS_VIEW_ALL') || role === 'MANAGER');
    const canSeeOwnCustomers = capabilities.isAdmin || permissions.includes('CUSTOMERS_VIEW_OWN') || canSeeAllCustomers;
    const canSeeLiquidityNow = isCompanyScope && capabilities.canViewLiquidity;
    const canSeeAllApprovalsNow = isCompanyScope && capabilities.canViewApprovals;
    const canSeeHrCompanyNow = isCompanyScope && capabilities.canViewHrCompany;

    const { now, start, prevStart, prevEnd } = getPeriodRange(period);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const yearEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);

    const invoiceOwnerFilter = canSeeAllInvoices
        ? {}
        : { OR: [{ creatorId: userId }, { salespersonId: userId }] };

    const paymentOwnerFilter = canSeeAllPayments
        ? {}
        : {
              OR: [
                  { creatorId: userId },
                  {
                      allocations: {
                          some: {
                              invoice: {
                                  OR: [{ creatorId: userId }, { salespersonId: userId }],
                              },
                          },
                      },
                  },
              ],
          };

    const estimateOwnerFilter = canSeeAllEstimates
        ? {}
        : {
              OR: [
                  { creatorId: userId },
                  { salespersonId: userId },
                  { managers: { some: { id: userId } } },
              ],
          };

    const leadOwnerFilter = canSeeAllLeads
        ? {}
        : {
              OR: [
                  { creatorId: userId },
                  { assignedToId: userId },
                  { assignees: { some: { userId } } },
              ],
          };

    const taskOwnerFilter = canSeeAllTasks
        ? {}
        : {
              OR: [
                  { creatorId: userId },
                  { assignees: { some: { userId } } },
                  { observers: { some: { userId } } },
              ],
          };

    const projectOwnerFilter = canSeeAllProjects
        ? {}
        : {
              OR: [
                  { creatorId: userId },
                  { members: { some: { userId } } },
                  { tasks: { some: { assignees: { some: { userId } } } } },
              ],
          };

    const customerOwnerFilter = canSeeAllCustomers
        ? {}
        : {
              OR: [
                  { managers: { some: { id: userId } } },
                  { salesInvoices: { some: { OR: [{ creatorId: userId }, { salespersonId: userId }] } } },
                  { leads: { some: { OR: [{ creatorId: userId }, { assignedToId: userId }] } } },
              ],
          };

    const [
        allScopedInvoices,
        purchaseBills,
        estimatesRecent,
        paymentsYear,
        expensesYear,
        purchasePaymentsYear,
        leads,
        tasks,
        userTodos,
        projects,
        productsWithInv,
        approvals,
        pendingLeaves,
        approvedLeavesToday,
        financeAccounts,
        usersCount,
        onlineUsersCount,
        customersCount,
        newCustomersCount,
        todayAttendance,
        todayCalls,
        announcements,
        internalDocuments,
        brandSetting,
    ] = await Promise.all([
        canSeeOwnInvoices
            ? prisma.salesInvoice.findMany({
                  where: { status: { notIn: ['DRAFT', 'CANCELLED'] }, ...invoiceOwnerFilter },
                  select: {
                      id: true,
                      code: true,
                      date: true,
                      dueDate: true,
                      status: true,
                      subTotal: true,
                      taxAmount: true,
                      totalAmount: true,
                      paidAmount: true,
                      customerId: true,
                      customer: { select: { id: true, name: true } },
                      salespersonId: true,
                      salesperson: { select: { id: true, name: true, avatar: true } },
                      creatorId: true,
                      creator: { select: { id: true, name: true, avatar: true } },
                  },
                  orderBy: { date: 'desc' },
                  take: 2500,
              })
            : Promise.resolve([]),
        canSeeOwnPurchaseBills
            ? prisma.purchaseBill
                  .findMany({
                      where: {
                          status: { notIn: ['DRAFT', 'CANCELLED'] },
                          ...(canSeeAllPurchaseBills ? {} : { creatorId: userId }),
                      },
                      select: {
                          id: true,
                          code: true,
                          date: true,
                          dueDate: true,
                          status: true,
                          totalAmount: true,
                          paidAmount: true,
                      },
                      orderBy: { date: 'desc' },
                      take: 1500,
                  })
                  .catch(() => [])
            : Promise.resolve([]),
        canSeeOwnEstimates
            ? prisma.salesEstimate.findMany({
                  where: { status: { notIn: ['REJECTED'] }, ...estimateOwnerFilter },
                  select: {
                      id: true,
                      code: true,
                      date: true,
                      validUntil: true,
                      status: true,
                      totalAmount: true,
                      customer: { select: { name: true } },
                  },
                  orderBy: { createdAt: 'desc' },
                  take: 80,
              })
            : Promise.resolve([]),
        canSeeOwnPayments
            ? prisma.salesPayment.findMany({
                  where: {
                      status: { notIn: ['CANCELLED'] },
                      date: { gte: yearStart, lte: yearEnd },
                      ...paymentOwnerFilter,
                  },
                  select: {
                      id: true,
                      code: true,
                      amount: true,
                      date: true,
                      customer: { select: { name: true } },
                      creator: { select: { name: true } },
                  },
                  orderBy: { date: 'desc' },
                  take: 1500,
              })
            : Promise.resolve([]),
        canSeeOwnExpenses
            ? prisma.expense.findMany({
                  where: {
                      status: { notIn: ['DRAFT', 'CANCELLED'] },
                      date: { gte: yearStart, lte: yearEnd },
                      ...(canSeeAllExpenses ? {} : { creatorId: userId }),
                  },
                  select: {
                      id: true,
                      amount: true,
                      date: true,
                      category: { select: { name: true } },
                  },
                  take: 1500,
              })
            : Promise.resolve([]),
        canSeeOwnPurchasePayments
            ? prisma.purchasePayment.findMany({
                  where: {
                      status: { notIn: ['CANCELLED'] },
                      date: { gte: yearStart, lte: yearEnd },
                      ...(canSeeAllPurchasePayments ? {} : { creatorId: userId }),
                  },
                  select: { id: true, amount: true, date: true },
                  take: 1500,
              })
            : Promise.resolve([]),
        canSeeOwnLeads
            ? prisma.lead.findMany({
                  where: leadOwnerFilter,
                  select: {
                      id: true,
                      code: true,
                      name: true,
                      company: true,
                      status: true,
                      estimatedValue: true,
                      assignedToId: true,
                      creatorId: true,
                      createdAt: true,
                  },
                  orderBy: { createdAt: 'desc' },
                  take: 800,
              })
            : Promise.resolve([]),
        prisma.task.findMany({
            where: { status: { notIn: ['DONE', 'CANCELLED'] }, ...taskOwnerFilter },
            select: {
                id: true,
                title: true,
                priority: true,
                status: true,
                dueDate: true,
                customer: { select: { name: true } },
                assignees: { include: { user: { select: { name: true } } }, take: 1 },
            },
            orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
            take: 40,
        }),
        prisma.todo
            .findMany({
                where: { userId },
                orderBy: { createdAt: 'desc' },
                take: 30,
                select: { id: true, text: true, completed: true, createdAt: true },
            })
            .catch(() => []),
        prisma.project.findMany({
            where: { status: { notIn: ['CANCELLED'] }, ...projectOwnerFilter },
            select: {
                id: true,
                code: true,
                name: true,
                status: true,
                priority: true,
                dueDate: true,
                budget: true,
                estimatedValue: true,
                customer: { select: { name: true } },
                tasks: { select: { status: true } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 10,
        }),
        capabilities.canViewInventory
            ? prisma.product.findMany({
                  where: { isActive: true, type: 'PRODUCT' },
                  select: {
                      id: true,
                      sku: true,
                      name: true,
                      unit: true,
                      minStockLevel: true,
                      inventories: {
                          select: {
                              quantity: true,
                              warehouse: { select: { name: true } },
                          },
                      },
                  },
                  take: 300,
              })
            : Promise.resolve([]),
        prisma.approvalRequest.findMany({
            where: {
                status: 'PENDING',
                ...(canSeeAllApprovalsNow ? {} : { requestedById: userId }),
            },
            select: {
                id: true,
                entityType: true,
                title: true,
                requestedAmount: true,
                currentStep: true,
                totalSteps: true,
                createdAt: true,
                requestedBy: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
        }),
        prisma.leaveRequest.findMany({
            where: {
                status: 'PENDING',
                ...(canSeeAllApprovalsNow ? {} : { userId }),
            },
            select: {
                id: true,
                type: true,
                totalDays: true,
                reason: true,
                createdAt: true,
                user: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 8,
        }),
        prisma.leaveRequest.count({
            where: {
                status: 'APPROVED',
                startDate: { lte: todayEnd },
                endDate: { gte: todayStart },
                ...(canSeeHrCompanyNow ? {} : { userId }),
            },
        }),
        canSeeLiquidityNow
            ? prisma.financeAccount.findMany({
                  where: { isActive: true },
                  select: { id: true, name: true, bankName: true, type: true, currentBalance: true },
                  orderBy: { currentBalance: 'desc' },
                  take: 8,
              })
            : Promise.resolve([]),
        canSeeHrCompanyNow ? prisma.user.count() : Promise.resolve(1),
        canSeeHrCompanyNow
            ? prisma.user.count({ where: { lastActiveAt: { gte: fifteenMinsAgo } } })
            : Promise.resolve(1),
        canSeeOwnCustomers ? prisma.customer.count({ where: customerOwnerFilter }) : Promise.resolve(0),
        canSeeOwnCustomers
            ? prisma.customer.count({ where: { ...customerOwnerFilter, createdAt: { gte: start } } })
            : Promise.resolve(0),
        prisma.attendanceRecord.findMany({
            where: {
                date: { gte: todayStart, lte: todayEnd },
                ...(canSeeHrCompanyNow ? {} : { userId }),
            },
            select: { status: true },
        }),
        prisma.callLog.findMany({
            where: {
                startedAt: { gte: todayStart, lte: todayEnd },
                ...(canSeeHrCompanyNow ? {} : { userId }),
            },
            select: { duration: true, billsec: true },
            take: 500,
        }),
        prisma.companyAnnouncement.findMany({
            orderBy: [{ isUrgent: 'desc' }, { createdAt: 'desc' }],
            take: 5,
            select: { id: true, title: true, content: true, authorName: true, isUrgent: true, createdAt: true },
        }),
        prisma.document
            .findMany({
                orderBy: { updatedAt: 'desc' },
                take: 8,
                select: {
                    id: true,
                    title: true,
                    updatedAt: true,
                    category: { select: { name: true } },
                },
            })
            .catch(() => []),
        prisma.systemSetting.findUnique({ where: { key: 'COMPANY_NAME' } }).catch(() => null),
    ]);

    // -------------------------------------------------------------------------
    // 1. PERIOD FILTERING (ACCURATE ACCRUAL + CASH SEPARATION)
    // -------------------------------------------------------------------------
    const currInvoices = allScopedInvoices.filter(i => new Date(i.date) >= start);
    const prevInvoices = allScopedInvoices.filter(i => {
        const d = new Date(i.date);
        return d >= prevStart && d <= prevEnd;
    });

    const revenue = currInvoices.reduce((s, i) => s + (i.totalAmount || 0), 0);
    const revenueSubTotal = currInvoices.reduce((s, i) => s + (i.subTotal || 0), 0);
    const revenueTaxAmount = currInvoices.reduce((s, i) => s + (i.taxAmount || 0), 0);
    const revenuePrev = prevInvoices.reduce((s, i) => s + (i.totalAmount || 0), 0);

    // Cash collected in period
    const currPayments = paymentsYear.filter(p => new Date(p.date) >= start);
    const prevPayments = paymentsYear.filter(p => {
        const d = new Date(p.date);
        return d >= prevStart && d <= prevEnd;
    });
    const cashCollected = currPayments.reduce((s, p) => s + (p.amount || 0), 0);
    const cashCollectedPrev = prevPayments.reduce((s, p) => s + (p.amount || 0), 0);

    // Operating expenses in period
    const currOpexItems = expensesYear.filter(e => new Date(e.date) >= start);
    const currOpex = currOpexItems.reduce((s, e) => s + (e.amount || 0), 0);
    const prevOpex = expensesYear
        .filter(e => {
            const d = new Date(e.date);
            return d >= prevStart && d <= prevEnd;
        })
        .reduce((s, e) => s + (e.amount || 0), 0);

    // Cash outflow to suppliers in period (PurchasePayments)
    const currPurchaseCashOut = purchasePaymentsYear
        .filter(p => new Date(p.date) >= start)
        .reduce((s, p) => s + (p.amount || 0), 0);
    const prevPurchaseCashOut = purchasePaymentsYear
        .filter(p => {
            const d = new Date(p.date);
            return d >= prevStart && d <= prevEnd;
        })
        .reduce((s, p) => s + (p.amount || 0), 0);

    // Accrual purchasing / COGS in period (PurchaseBills dated in period)
    const currPurchaseBillsCost = purchaseBills
        .filter(b => new Date(b.date) >= start)
        .reduce((s, b) => s + (b.totalAmount || 0), 0);

    // Cash-basis Net Cash Flow (consistent with Thực thu & Chi thực tế)
    const cashOutflowTotal = currOpex + currPurchaseCashOut;
    const prevCashOutflowTotal = prevOpex + prevPurchaseCashOut;
    const netCashFlow = cashCollected - cashOutflowTotal;
    const netCashFlowPrev = cashCollectedPrev - prevCashOutflowTotal;
    const cashMarginPct =
        cashCollected > 0
            ? Number(((netCashFlow / cashCollected) * 100).toFixed(1))
            : cashOutflowTotal > 0
                ? -100
                : 0;

    // Accrual P&L Summary (strictly Revenue - PurchaseBills - Opex)
    const grossProfit = revenue - currPurchaseBillsCost;
    const netOperatingProfit = grossProfit - currOpex;
    const grossMarginPct = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
    const netMarginPct = revenue > 0 ? Number(((netOperatingProfit / revenue) * 100).toFixed(1)) : 0;

    // -------------------------------------------------------------------------
    // 2. AR & AP AGING + OVERDUE DEBT (CONSISTENT WITH SALES INVOICES PAGE)
    // -------------------------------------------------------------------------
    const arAging = computeAgingBuckets(allScopedInvoices, todayStart, false);
    const apAging = computeAgingBuckets(purchaseBills, todayStart, true);
    const arTotal = arAging.reduce((s, b) => s + b.amount, 0);
    const apTotal = apAging.reduce((s, b) => s + b.amount, 0);

    const overdueInvoices = allScopedInvoices.filter(i => {
        if (i.status === 'PAID' || i.status === 'DRAFT' || i.status === 'CANCELLED') return false;
        const remain = Math.max(0, (i.totalAmount || 0) - (i.paidAmount || 0));
        if (remain <= 0 || !i.dueDate) return false;
        return new Date(i.dueDate).getTime() < todayStart.getTime();
    });
    const overdueDebt = overdueInvoices.reduce(
        (s, i) => s + Math.max(0, (i.totalAmount || 0) - (i.paidAmount || 0)),
        0
    );
    // Previous-period unpaid invoices whose dueDate fell prior to current period start
    const overdueDebtPrev = allScopedInvoices
        .filter(i => {
            if (i.status === 'PAID' || i.status === 'DRAFT' || i.status === 'CANCELLED') return false;
            const remain = Math.max(0, (i.totalAmount || 0) - (i.paidAmount || 0));
            if (remain <= 0 || !i.dueDate) return false;
            const dueMs = new Date(i.dueDate).getTime();
            return dueMs < start.getTime();
        })
        .reduce((s, i) => s + Math.max(0, (i.totalAmount || 0) - (i.paidAmount || 0)), 0);

    const overdueRatioOfAr = arTotal > 0 ? Number(((overdueDebt / arTotal) * 100).toFixed(1)) : 0;

    // Accurate DSO / DPO based on period length in days
    const periodDays = Math.max(
        1,
        Math.round((now.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1
    );
    const dsoDays = revenue > 0 ? Math.min(365, Math.round((arTotal / revenue) * periodDays)) : 0;
    const dpoDays = currPurchaseBillsCost > 0 ? Math.min(365, Math.round((apTotal / currPurchaseBillsCost) * periodDays)) : 0;

    // Expense Breakdown (real operating expenses + supplier payments in period)
    const expCatMap = new Map<string, number>();
    if (currPurchaseCashOut > 0) expCatMap.set('Thanh toán NCC (Chi mua hàng)', currPurchaseCashOut);
    currOpexItems.forEach(e => {
        const name = e.category?.name || 'Chi phí vận hành khác';
        expCatMap.set(name, (expCatMap.get(name) || 0) + (e.amount || 0));
    });
    const palette = ['#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#38bdf8'];
    const totalExpForSlice = Array.from(expCatMap.values()).reduce((s, v) => s + v, 0);
    const expenseBreakdown: ExpenseCategorySlice[] = Array.from(expCatMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, amount], idx) => ({
            name,
            amount,
            percent: totalExpForSlice > 0 ? Number(((amount / totalExpForSlice) * 100).toFixed(1)) : 0,
            color: palette[idx % palette.length],
        }));

    // -------------------------------------------------------------------------
    // 3. 12-MONTH REAL CASH FLOW + REAL MONTHLY REVENUE SERIES + 90-DAY SCHEDULED FORECAST
    // -------------------------------------------------------------------------
    const cashFlow = Array.from({ length: 12 }, (_, idx) => ({
        month: `T${idx + 1}`,
        income: 0,
        expense: 0,
        profit: 0,
    }));
    const monthlyBilledRevenue = Array.from({ length: 12 }, () => 0);

    allScopedInvoices.forEach(inv => {
        const d = new Date(inv.date);
        if (d >= yearStart && d <= yearEnd) {
            const m = d.getMonth();
            if (m >= 0 && m < 12) monthlyBilledRevenue[m] += inv.totalAmount || 0;
        }
    });
    paymentsYear.forEach(p => {
        const m = new Date(p.date).getMonth();
        if (m >= 0 && m < 12) cashFlow[m].income += p.amount || 0;
    });
    expensesYear.forEach(e => {
        const m = new Date(e.date).getMonth();
        if (m >= 0 && m < 12) cashFlow[m].expense += e.amount || 0;
    });
    purchasePaymentsYear.forEach(p => {
        const m = new Date(p.date).getMonth();
        if (m >= 0 && m < 12) cashFlow[m].expense += p.amount || 0;
    });
    cashFlow.forEach(c => {
        c.profit = c.income - c.expense;
    });

    // Real 90-Day Cash Flow Projection from scheduled AR/AP due dates + real 3-month average opex
    const curMonthIdx = now.getMonth();
    const recentMonthIndices = [
        Math.max(0, curMonthIdx - 2),
        Math.max(0, curMonthIdx - 1),
        curMonthIdx,
    ];
    const recentOpexAvg = Math.round(
        recentMonthIndices.reduce((s, idx) => s + cashFlow[idx].expense, 0) / 3
    );

    const sumDueWindow = (
        records: Array<{ totalAmount: number; paidAmount: number; dueDate: Date | null; status: string }>,
        fromDays: number,
        toDays: number
    ) => {
        const winStart = todayStart.getTime() + fromDays * 86400000;
        const winEnd = todayStart.getTime() + toDays * 86400000;
        return records.reduce((sum, r) => {
            if (r.status === 'PAID' || r.status === 'DRAFT' || r.status === 'CANCELLED' || !r.dueDate) return sum;
            const remain = Math.max(0, (r.totalAmount || 0) - (r.paidAmount || 0));
            if (remain <= 0) return sum;
            const dueMs = new Date(r.dueDate).getTime();
            if (dueMs >= winStart && dueMs < winEnd) return sum + remain;
            return sum;
        }, 0);
    };

    const arDue30 = sumDueWindow(allScopedInvoices, 0, 30);
    const arDue60 = sumDueWindow(allScopedInvoices, 30, 60);
    const arDue90 = sumDueWindow(allScopedInvoices, 60, 90);
    const apDue30 = sumDueWindow(purchaseBills, 0, 30);
    const apDue60 = sumDueWindow(purchaseBills, 30, 60);
    const apDue90 = sumDueWindow(purchaseBills, 60, 90);

    const forecast90Days = [
        {
            month: cashFlow[recentMonthIndices[0]].month,
            income: cashFlow[recentMonthIndices[0]].income,
            expense: cashFlow[recentMonthIndices[0]].expense,
            profit: cashFlow[recentMonthIndices[0]].profit,
            forecast: cashFlow[recentMonthIndices[0]].income,
            isForecast: false,
        },
        {
            month: cashFlow[recentMonthIndices[1]].month,
            income: cashFlow[recentMonthIndices[1]].income,
            expense: cashFlow[recentMonthIndices[1]].expense,
            profit: cashFlow[recentMonthIndices[1]].profit,
            forecast: cashFlow[recentMonthIndices[1]].income,
            isForecast: false,
        },
        {
            month: `T${curMonthIdx + 1} (Hiện tại)`,
            income: cashFlow[curMonthIdx].income,
            expense: cashFlow[curMonthIdx].expense,
            profit: cashFlow[curMonthIdx].profit,
            forecast: cashFlow[curMonthIdx].income,
            isForecast: false,
        },
        {
            month: 'Dự kiến +30N',
            income: 0,
            expense: Math.max(apDue30, recentOpexAvg),
            profit: arDue30 - Math.max(apDue30, recentOpexAvg),
            forecast: arDue30,
            isForecast: true,
        },
        {
            month: 'Dự kiến +60N',
            income: 0,
            expense: Math.max(apDue60, recentOpexAvg),
            profit: arDue60 - Math.max(apDue60, recentOpexAvg),
            forecast: arDue60,
            isForecast: true,
        },
        {
            month: 'Dự kiến +90N',
            income: 0,
            expense: Math.max(apDue90, recentOpexAvg),
            profit: arDue90 - Math.max(apDue90, recentOpexAvg),
            forecast: arDue90,
            isForecast: true,
        },
    ];

    // -------------------------------------------------------------------------
    // 4. COMMERCIAL INTELLIGENCE (SCOPED TO SELECTED PERIOD!)
    // -------------------------------------------------------------------------
    const stageCounts: Record<string, { count: number; value: number }> = {
        NEW: { count: 0, value: 0 },
        CONTACTED: { count: 0, value: 0 },
        QUALIFIED: { count: 0, value: 0 },
        PROPOSAL: { count: 0, value: 0 },
        WON: { count: 0, value: 0 },
    };
    const leadsInPeriod = leads.filter(l => new Date(l.createdAt) >= start);
    const funnelLeads = leadsInPeriod.length > 0 ? leadsInPeriod : leads;
    funnelLeads.forEach(l => {
        if (stageCounts[l.status]) {
            stageCounts[l.status].count += 1;
            stageCounts[l.status].value += l.estimatedValue || 0;
        }
    });
    const totalFunnelLeads = funnelLeads.length;
    const topStageCount = stageCounts.NEW.count + stageCounts.CONTACTED.count;
    const funnel = [
        {
            id: 'NEW',
            label: 'Tiếp nhận & Liên hệ (NEW)',
            count: topStageCount,
            value: stageCounts.NEW.value + stageCounts.CONTACTED.value,
            conversionFromPrev: totalFunnelLeads > 0 ? 100 : 0,
            color: '#38bdf8',
        },
        {
            id: 'QUALIFIED',
            label: 'Thẩm định nhu cầu (QUALIFIED)',
            count: stageCounts.QUALIFIED.count,
            value: stageCounts.QUALIFIED.value,
            conversionFromPrev: totalFunnelLeads > 0 ? Math.round((stageCounts.QUALIFIED.count / totalFunnelLeads) * 100) : 0,
            color: '#818cf8',
        },
        {
            id: 'PROPOSAL',
            label: 'Phát hành Báo giá (PROPOSAL)',
            count: stageCounts.PROPOSAL.count,
            value: stageCounts.PROPOSAL.value,
            conversionFromPrev: totalFunnelLeads > 0 ? Math.round((stageCounts.PROPOSAL.count / totalFunnelLeads) * 100) : 0,
            color: '#a855f7',
        },
        {
            id: 'WON',
            label: 'Ký kết thành công (WON)',
            count: stageCounts.WON.count,
            value: stageCounts.WON.value,
            conversionFromPrev: totalFunnelLeads > 0 ? Math.round((stageCounts.WON.count / totalFunnelLeads) * 100) : 0,
            color: '#10b981',
        },
    ];

    // Real Top Sales in selected period (NO demo fallback, NO fake trend 12.4!)
    const prevSalesRevMap = new Map<string, number>();
    prevInvoices.forEach(inv => {
        const actor = inv.salesperson || inv.creator;
        if (!actor) return;
        prevSalesRevMap.set(actor.id, (prevSalesRevMap.get(actor.id) || 0) + (inv.totalAmount || 0));
    });

    const leadStatsByActor = new Map<string, { total: number; won: number }>();
    leads.forEach(l => {
        const actorId = l.assignedToId || l.creatorId;
        if (!actorId) return;
        const curr = leadStatsByActor.get(actorId) || { total: 0, won: 0 };
        curr.total += 1;
        if (l.status === 'WON') curr.won += 1;
        leadStatsByActor.set(actorId, curr);
    });

    const salesMap = new Map<string, { id: string; name: string; avatar?: string | null; revenue: number; dealsClosed: number }>();
    currInvoices.forEach(inv => {
        const actor = inv.salesperson || inv.creator;
        if (!actor) return;
        const curr = salesMap.get(actor.id) || {
            id: actor.id,
            name: actor.name || 'Nhân sự',
            avatar: actor.avatar,
            revenue: 0,
            dealsClosed: 0,
        };
        curr.revenue += inv.totalAmount || 0;
        curr.dealsClosed += 1;
        salesMap.set(actor.id, curr);
    });

    const topSales = Array.from(salesMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)
        .map(s => {
            const prevRev = prevSalesRevMap.get(s.id) || 0;
            const leadSt = leadStatsByActor.get(s.id);
            const conversionRate =
                leadSt && leadSt.total > 0 ? Math.round((leadSt.won / leadSt.total) * 100) : null;
            const trend =
                prevRev > 0
                    ? Number((((s.revenue - prevRev) / prevRev) * 100).toFixed(1))
                    : null;
            return {
                id: s.id,
                name: s.name,
                role: 'Phụ trách kinh doanh',
                avatar: s.avatar,
                revenue: s.revenue,
                revenuePrev: prevRev,
                sharePct: revenue > 0 ? Number(((s.revenue / revenue) * 100).toFixed(1)) : 0,
                dealsClosed: s.dealsClosed,
                conversionRate,
                trend,
            };
        });

    // Real Top Customers in selected period
    const custMap = new Map<
        string,
        { id: string; name: string; revenue: number; paid: number; debt: number; invoicesCount: number; lastDate: Date }
    >();
    currInvoices.forEach(inv => {
        if (!inv.customer) return;
        const c = custMap.get(inv.customer.id) || {
            id: inv.customer.id,
            name: inv.customer.name,
            revenue: 0,
            paid: 0,
            debt: 0,
            invoicesCount: 0,
            lastDate: new Date(inv.date),
        };
        c.revenue += inv.totalAmount || 0;
        c.paid += inv.paidAmount || 0;
        c.debt += Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
        c.invoicesCount += 1;
        if (new Date(inv.date) > c.lastDate) c.lastDate = new Date(inv.date);
        custMap.set(inv.customer.id, c);
    });
    const topCustomers = Array.from(custMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6)
        .map(c => {
            const debtRatio = c.revenue > 0 ? c.debt / c.revenue : 0;
            const health: 'excellent' | 'good' | 'warning' | 'critical' =
                debtRatio === 0 ? 'excellent' : debtRatio < 0.25 ? 'good' : debtRatio < 0.5 ? 'warning' : 'critical';
            return {
                id: c.id,
                name: c.name,
                revenue: c.revenue,
                paid: c.paid,
                debt: c.debt,
                invoicesCount: c.invoicesCount,
                health,
                lastOrderLabel: formatRelativeTime(c.lastDate),
            };
        });

    // -------------------------------------------------------------------------
    // 5. OPERATIONS, INVENTORY, APPROVALS, PROJECTS, TASKS, CALENDAR
    // -------------------------------------------------------------------------
    const lowStock = productsWithInv
        .map(p => {
            const totalQty = p.inventories.reduce((s, inv) => s + (inv.quantity || 0), 0);
            return {
                id: p.id,
                sku: p.sku,
                name: p.name,
                quantity: totalQty,
                minStockLevel: p.minStockLevel || 0,
                unit: p.unit || 'Cái',
                warehouseName: p.inventories[0]?.warehouse?.name || 'Kho chính',
            };
        })
        .filter(p => p.minStockLevel > 0 && p.quantity <= p.minStockLevel)
        .sort((a, b) => a.quantity - b.quantity)
        .slice(0, 6);

    const approvalItems = [
        ...approvals.map(a => ({
            id: a.id,
            type: (a.entityType === 'EXPENSE'
                ? 'EXPENSE'
                : a.entityType === 'PURCHASE_PAYMENT'
                    ? 'PAYMENT'
                    : 'PURCHASE') as 'EXPENSE' | 'PURCHASE' | 'PAYMENT',
            title: a.title,
            requester: a.requestedBy?.name || 'Nhân sự',
            amount: a.requestedAmount,
            meta: `Cấp duyệt ${a.currentStep}/${a.totalSteps} • Chờ phê duyệt`,
            createdAtLabel: formatRelativeTime(a.createdAt),
            urgency: (a.requestedAmount >= 100_000_000 ? 'urgent' : 'high') as 'urgent' | 'high',
            href: '/accounting/approvals',
        })),
        ...pendingLeaves.map(l => ({
            id: `leave-${l.id}`,
            type: 'LEAVE' as const,
            title: `Đơn nghỉ phép (${l.totalDays} ngày) • ${l.reason.slice(0, 48)}`,
            requester: l.user?.name || 'Nhân sự',
            meta: l.type,
            createdAtLabel: formatRelativeTime(l.createdAt),
            urgency: 'normal' as const,
            href: canSeeAllApprovalsNow ? '/hr/approvals' : '/leave-requests',
        })),
    ].slice(0, 8);

    const projectItems = projects.map(p => {
        const totalTasks = p.tasks.length;
        const doneTasks = p.tasks.filter(t => t.status === 'DONE').length;
        const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : p.status === 'DONE' ? 100 : 0;
        const due = formatDueLabel(p.dueDate);
        return {
            id: p.id,
            code: p.code,
            name: p.name,
            customerName: p.customer?.name || 'Nội bộ',
            status: p.status,
            progress,
            totalTasks,
            doneTasks,
            budget: p.budget || 0,
            estimatedValue: p.estimatedValue || 0,
            dueLabel: due.label,
            riskLevel: (due.isOverdue ? 'high' : p.priority === 'URGENT' ? 'medium' : 'low') as 'low' | 'medium' | 'high',
        };
    });

    const taskItems: TaskItem[] = tasks.slice(0, 20).map(t => {
        const due = formatDueLabel(t.dueDate);
        return {
            id: t.id,
            title: t.title,
            assignee: t.assignees[0]?.user?.name || 'Chưa phân công',
            customerName: t.customer?.name || undefined,
            priority: (['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(t.priority) ? t.priority : 'MEDIUM') as TaskItem['priority'],
            status: t.status,
            dueDateIso: toIsoDate(t.dueDate) || undefined,
            dueLabel: due.label,
            isOverdue: due.isOverdue,
            isToday: due.isToday,
        };
    });

    // Calendar Events (strictly from user-permitted entities)
    const calendarEvents: CalendarEventItem[] = [];
    tasks.forEach(t => {
        const iso = toIsoDate(t.dueDate);
        if (!iso) return;
        calendarEvents.push({
            id: `cal-task-${t.id}`,
            title: t.title,
            dateIso: iso,
            timeLabel: 'Hạn công việc',
            type: 'task',
            subtitle: [t.customer?.name, t.assignees[0]?.user?.name].filter(Boolean).join(' • ') || 'Công việc',
            priority: (['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(t.priority) ? t.priority : 'MEDIUM') as CalendarEventItem['priority'],
            href: `/tasks/${t.id}`,
        });
    });
    allScopedInvoices.slice(0, 60).forEach(inv => {
        const iso = toIsoDate(inv.dueDate || inv.date);
        if (!iso) return;
        calendarEvents.push({
            id: `cal-inv-${inv.id}`,
            title: `Hóa đơn ${inv.code}${inv.status !== 'PAID' ? ' (Đáo hạn)' : ''}`,
            dateIso: iso,
            timeLabel: inv.status === 'PAID' ? 'Đã thanh toán' : 'Đáo hạn',
            type: 'invoice',
            subtitle: inv.customer?.name || 'Khách hàng',
            amount: inv.totalAmount,
            priority: inv.status !== 'PAID' ? 'HIGH' : 'LOW',
            href: `/sales/invoices/${inv.id}`,
        });
    });
    estimatesRecent.forEach(est => {
        const iso = toIsoDate(est.validUntil || est.date);
        if (!iso) return;
        calendarEvents.push({
            id: `cal-est-${est.id}`,
            title: `Báo giá ${est.code}`,
            dateIso: iso,
            timeLabel: est.validUntil ? 'Hết hiệu lực' : 'Ngày phát hành',
            type: 'quote',
            subtitle: est.customer?.name || 'Khách hàng',
            amount: est.totalAmount,
            priority: 'MEDIUM',
            href: `/sales/estimates/${est.id}`,
        });
    });

    // Executive Risk Alerts (100% real DB conditions)
    const riskAlerts: ExecutiveRiskAlert[] = [];
    const severeArAmount = arAging[3].amount + arAging[4].amount;
    if (overdueInvoices.length > 0 && overdueDebt > 0) {
        riskAlerts.push({
            id: 'live-rk-ar',
            severity: severeArAmount > 0 || overdueRatioOfAr >= 50 ? 'critical' : 'warning',
            division: 'finance',
            category: 'Quản trị công nợ',
            title: `${overdueInvoices.length} hóa đơn phải thu đang quá hạn thanh toán`,
            impact: `Dư nợ quá hạn: ${Math.round(overdueDebt).toLocaleString('vi-VN')} ₫ (${overdueRatioOfAr}% tổng phải thu)`,
            actionLabel: 'Xem công nợ',
            href: '/sales/invoices?filter=OVERDUE',
        });
    }
    if (lowStock.length > 0) {
        riskAlerts.push({
            id: 'live-rk-stk',
            severity: lowStock.some(i => i.quantity <= 0) ? 'critical' : 'warning',
            division: 'warehouse',
            category: 'Cảnh báo tồn kho',
            title: `${lowStock.length} mã vật tư / sản phẩm chạm hoặc dưới mức tồn tối thiểu`,
            impact: `Ưu tiên nhập: ${lowStock[0].sku} (còn ${lowStock[0].quantity}/${lowStock[0].minStockLevel} ${lowStock[0].unit})`,
            actionLabel: 'Kiểm tra kho',
            href: '/inventory/products',
        });
    }
    const overdueTasksNum = taskItems.filter(t => t.isOverdue).length;
    if (overdueTasksNum > 0) {
        riskAlerts.push({
            id: 'live-rk-task',
            severity: overdueTasksNum >= 5 ? 'critical' : 'warning',
            division: 'projects',
            category: 'Tiến độ công việc',
            title: `Có ${overdueTasksNum} hạng mục công việc đã quá hạn hoàn thành`,
            impact: 'Cần rà soát mức ưu tiên và cập nhật tiến độ xử lý',
            actionLabel: 'Mở danh sách việc',
            href: '/tasks',
        });
    }

    // Activities (strictly scoped to permitted records)
    const activities = [
        ...paymentsYear.slice(0, 3).map(p => ({
            id: `pay-${p.id}`,
            category: 'finance' as const,
            title: `Ghi nhận phiếu thu ${p.code}`,
            subtitle: p.customer?.name || 'Khách hàng',
            amount: p.amount,
            timeLabel: formatRelativeTime(p.date),
            actor: p.creator?.name || 'Kế toán',
            status: 'success' as const,
        })),
        ...allScopedInvoices.slice(0, 3).map(i => ({
            id: `inv-${i.id}`,
            category: 'sales' as const,
            title: `Phát hành hóa đơn ${i.code}`,
            subtitle: i.customer?.name || 'Khách hàng',
            amount: i.totalAmount,
            timeLabel: formatRelativeTime(i.date),
            actor: i.salesperson?.name || i.creator?.name || 'Kinh doanh',
            status: 'info' as const,
        })),
        ...leads.slice(0, 2).map(l => ({
            id: `lead-${l.id}`,
            category: 'sales' as const,
            title: `Cơ hội: ${l.name}`,
            subtitle: l.company || l.code,
            amount: l.estimatedValue || undefined,
            timeLabel: formatRelativeTime(l.createdAt),
            actor: 'CRM',
            status: 'info' as const,
        })),
    ].slice(0, 8);

    // Real Liquidity & HR / PBX metrics
    const totalLiquidity = canSeeLiquidityNow
        ? financeAccounts.reduce((s, a) => s + (a.currentBalance || 0), 0)
        : 0;
    const presentToday = todayAttendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
    const lateToday = todayAttendance.filter(a => a.status === 'LATE').length;
    const answeredCalls = todayCalls.filter(c => (c.billsec || 0) > 0);
    const avgCallSec =
        answeredCalls.length > 0
            ? Math.round(answeredCalls.reduce((s, c) => s + (c.billsec || 0), 0) / answeredCalls.length)
            : 0;

    // -------------------------------------------------------------------------
    // 6. TRANSPARENT, REAL-DATA HEALTH PILLARS (0-100, NO FAKE FLOORS)
    // -------------------------------------------------------------------------
    const arHealthyRatio = arTotal > 0 ? Math.max(0, 1 - overdueDebt / arTotal) : 1;
    const cashPosFactor = netCashFlow >= 0 ? 1 : 0.4;
    const financeScore =
        arTotal === 0 && cashCollected === 0 && revenue === 0
            ? 0
            : Math.round(Math.min(100, Math.max(0, arHealthyRatio * 60 + cashPosFactor * 40)));

    const wonLeadRatio = totalFunnelLeads > 0 ? stageCounts.WON.count / totalFunnelLeads : 0;
    const revMomentum =
        revenuePrev > 0
            ? Math.min(1, revenue / revenuePrev)
            : revenue > 0
                ? 1
                : 0;
    const salesScore =
        revenue === 0 && totalFunnelLeads === 0
            ? 0
            : Math.round(Math.min(100, Math.max(0, revMomentum * 65 + wonLeadRatio * 35)));

    const taskOnTimeRatio =
        taskItems.length > 0 ? Math.max(0, 1 - overdueTasksNum / taskItems.length) : 1;
    const stockPenalty = Math.min(40, lowStock.length * 8);
    const opsScore = Math.round(Math.min(100, Math.max(0, taskOnTimeRatio * 100 - stockPenalty)));

    const peopleScore =
        usersCount > 0
            ? Math.round(Math.min(100, Math.max(0, (presentToday / usersCount) * 100)))
            : 0;

    const activePillars = [
        capabilities.canViewFinance ? financeScore : null,
        capabilities.canViewSales ? salesScore : null,
        opsScore,
        peopleScore,
    ].filter((v): v is number => v !== null);

    const healthScore =
        activePillars.length > 0
            ? Math.round(activePillars.reduce((s, v) => s + v, 0) / activePillars.length)
            : 0;

    // Real sparkline slices (last up to 6 months of current year, zero fake fallback)
    const sliceStart = Math.max(0, curMonthIdx - 5);
    const revSpark = monthlyBilledRevenue.slice(sliceStart, curMonthIdx + 1);
    const cashSpark = cashFlow.slice(sliceStart, curMonthIdx + 1).map(s => s.income);
    const profSpark = cashFlow.slice(sliceStart, curMonthIdx + 1).map(s => s.profit);
    const debtSpark = arAging.map(b => b.amount);

    const avgProjectProgress =
        projectItems.length > 0
            ? Math.round(projectItems.reduce((s, p) => s + p.progress, 0) / projectItems.length)
            : 0;

    return {
        period,
        scope,
        scopeLabel,
        generatedAt: new Date().toISOString(),
        capabilities,
        user: {
            id: userId,
            name: session.user.name || 'Người dùng',
            role: role || 'USER',
            email: session.user.email || undefined,
        },
        brandName: brandSetting?.value || 'T-SOL ERP',
        healthScore,
        healthPillars: {
            finance: financeScore,
            sales: salesScore,
            operations: opsScore,
            people: peopleScore,
        },
        kpi: {
            revenue,
            revenuePrev,
            revenueSubTotal,
            revenueTaxAmount,
            revenueSpark: revSpark,
            invoicesCount: currInvoices.length,
            invoicesPrevCount: prevInvoices.length,
            cashCollected,
            cashCollectedPrev,
            paymentsCount: currPayments.length,
            cashSpark,
            totalLiquidity,
            overdueDebt,
            overdueDebtPrev,
            overdueInvoiceCount: overdueInvoices.length,
            overdueRatioOfAr,
            debtSpark,
            netCashFlow,
            netCashFlowPrev,
            cashOutflowTotal,
            cashMarginPct,
            profitSpark: profSpark,
            activeCustomersCount: customersCount,
            newCustomersCount,
        },
        pnl: {
            grossRevenue: revenue,
            cogsAndPurchasing: currPurchaseBillsCost,
            grossProfit,
            grossMarginPct,
            operatingExpenses: currOpex,
            netOperatingProfit,
            netMarginPct,
            dsoDays,
            dpoDays,
            arTotal,
            apTotal,
        },
        arAging,
        apAging,
        expenseBreakdown,
        riskAlerts,
        cashFlow,
        forecast90Days,
        radarMetrics: [
            { axis: 'Doanh thu', current: salesScore, target: 85, fullMark: 100 },
            { axis: 'Công nợ & Tiền', current: financeScore, target: 85, fullMark: 100 },
            { axis: 'Chuyển đổi CRM', current: Math.round(wonLeadRatio * 100), target: 35, fullMark: 100 },
            { axis: 'Dự án', current: avgProjectProgress, target: 85, fullMark: 100 },
            { axis: 'Vận hành & Kho', current: opsScore, target: 90, fullMark: 100 },
            { axis: 'Chuyên cần', current: peopleScore, target: 90, fullMark: 100 },
        ],
        funnel,
        topSales,
        topCustomers,
        approvals: approvalItems,
        tasks: taskItems,
        todos: userTodos.map(td => ({
            id: td.id,
            text: td.text,
            completed: td.completed,
            createdAtIso: toIsoDate(td.createdAt) || '',
        })),
        calendarEvents,
        projects: projectItems,
        lowStock,
        financeAccounts: financeAccounts.map(a => ({
            id: a.id,
            name: a.name,
            bankName: a.bankName || undefined,
            type: a.type === 'CASH' ? 'CASH' : 'BANK',
            balance: a.currentBalance,
        })),
        activities,
        hrOps: {
            scopeLabel: canSeeHrCompanyNow ? 'Toàn công ty hôm nay' : 'Cá nhân hôm nay',
            totalStaff: usersCount,
            presentToday,
            lateToday,
            onLeaveToday: approvedLeavesToday,
            onlineNow: onlineUsersCount,
            callsToday: todayCalls.length,
            callsAnsweredRate:
                todayCalls.length > 0
                    ? Number(((answeredCalls.length / todayCalls.length) * 100).toFixed(1))
                    : null,
            avgCallDurationSec: avgCallSec,
        },
        announcements: announcements.map(a => ({
            id: a.id,
            title: a.title,
            content: a.content,
            author: a.authorName || 'Ban Giám Đốc',
            isUrgent: a.isUrgent,
            timeLabel: formatRelativeTime(a.createdAt),
        })),
        internalDocs: internalDocuments.map((d: any) => ({
            id: d.id,
            code: 'T-DRIVE',
            title: d.title,
            category: d.category?.name || 'Tài liệu nội bộ',
            updatedLabel: formatRelativeTime(d.updatedAt),
            href: '/library',
        })),
    };
}

export async function searchInternalWorkspace(
    rawQuery: string,
    requestedScope?: DashboardScope
): Promise<InternalSearchHit[]> {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        return [];
    }

    const q = rawQuery.trim().slice(0, 120);
    if (q.length < 2) return [];

    const userId = session.user.id;
    const role = session.user.role;
    const permissions = (session.user.permissions as string[]) || [];
    const capabilities = resolveCapabilities(role, permissions);

    const isCompanyScope =
        capabilities.canViewCompanyScope && requestedScope !== 'personal';

    const canSeeAllCustomers = isCompanyScope && (capabilities.isAdmin || permissions.includes('CUSTOMERS_VIEW_ALL') || role === 'MANAGER');
    const canSeeOwnCustomers = capabilities.isAdmin || permissions.includes('CUSTOMERS_VIEW_OWN') || canSeeAllCustomers;

    const canSeeAllInvoices = isCompanyScope && (capabilities.isAdmin || permissions.includes('SALES_INVOICES_VIEW_ALL') || role === 'MANAGER');
    const canSeeOwnInvoices = capabilities.isAdmin || permissions.includes('SALES_INVOICES_VIEW_OWN') || canSeeAllInvoices;

    const canSeeAllTasks = isCompanyScope && (capabilities.isAdmin || permissions.includes('TASKS_VIEW_ALL') || role === 'MANAGER');
    const canSeeAllProjects = isCompanyScope && (capabilities.isAdmin || permissions.includes('PROJECTS_VIEW_ALL') || role === 'MANAGER');
    const canSeeUsers = isCompanyScope && capabilities.canSearchUsers;

    const [customers, invoices, tasks, projects, products, users, docs] = await Promise.all([
        canSeeOwnCustomers
            ? prisma.customer.findMany({
                  where: {
                      AND: [
                          {
                              OR: [
                                  { name: { contains: q } },
                                  { phone: { contains: q } },
                                  { taxCode: { contains: q } },
                              ],
                          },
                          canSeeAllCustomers
                              ? {}
                              : {
                                    OR: [
                                        { managers: { some: { id: userId } } },
                                        { salesInvoices: { some: { OR: [{ creatorId: userId }, { salespersonId: userId }] } } },
                                        { leads: { some: { OR: [{ creatorId: userId }, { assignedToId: userId }] } } },
                                    ],
                                },
                      ],
                  },
                  select: { id: true, name: true, phone: true, taxCode: true },
                  take: 5,
              })
            : Promise.resolve([]),
        canSeeOwnInvoices
            ? prisma.salesInvoice.findMany({
                  where: {
                      AND: [
                          {
                              OR: [
                                  { code: { contains: q } },
                                  { tags: { contains: q } },
                                  { customer: { name: { contains: q } } },
                              ],
                          },
                          canSeeAllInvoices ? {} : { OR: [{ creatorId: userId }, { salespersonId: userId }] },
                      ],
                  },
                  select: { id: true, code: true, totalAmount: true, status: true, customer: { select: { name: true } } },
                  orderBy: { date: 'desc' },
                  take: 5,
              })
            : Promise.resolve([]),
        prisma.task.findMany({
            where: {
                AND: [
                    {
                        OR: [
                            { title: { contains: q } },
                            { description: { contains: q } },
                        ],
                    },
                    canSeeAllTasks
                        ? {}
                        : {
                              OR: [
                                  { creatorId: userId },
                                  { assignees: { some: { userId } } },
                                  { observers: { some: { userId } } },
                              ],
                          },
                ],
            },
            select: { id: true, title: true, status: true, priority: true, dueDate: true },
            orderBy: { updatedAt: 'desc' },
            take: 5,
        }),
        prisma.project.findMany({
            where: {
                AND: [
                    {
                        OR: [
                            { name: { contains: q } },
                            { code: { contains: q } },
                        ],
                    },
                    canSeeAllProjects
                        ? {}
                        : {
                              OR: [
                                  { creatorId: userId },
                                  { members: { some: { userId } } },
                                  { tasks: { some: { assignees: { some: { userId } } } } },
                              ],
                          },
                ],
            },
            select: { id: true, code: true, name: true, status: true, estimatedValue: true },
            take: 4,
        }),
        capabilities.canViewInventory
            ? prisma.product.findMany({
                  where: {
                      OR: [
                          { name: { contains: q } },
                          { sku: { contains: q } },
                      ],
                  },
                  select: { id: true, sku: true, name: true, salePrice: true, unit: true },
                  take: 4,
              })
            : Promise.resolve([]),
        canSeeUsers
            ? prisma.user.findMany({
                  where: {
                      OR: [
                          { name: { contains: q } },
                          { email: { contains: q } },
                      ],
                  },
                  select: { id: true, name: true, role: true },
                  take: 4,
              })
            : Promise.resolve([]),
        prisma.document
            .findMany({
                where: { title: { contains: q } },
                select: { id: true, title: true, category: { select: { name: true } } },
                take: 4,
            })
            .catch(() => []),
    ]);

    const hits: InternalSearchHit[] = [];

    tasks.forEach(t =>
        hits.push({
            id: `live-task-${t.id}`,
            category: 'task',
            categoryLabel: 'Công việc',
            title: t.title,
            subtitle: `Trạng thái: ${t.status} • Ưu tiên: ${t.priority}`,
            badge: t.priority,
            href: `/tasks/${t.id}`,
        })
    );

    customers.forEach(c =>
        hits.push({
            id: `live-cust-${c.id}`,
            category: 'customer',
            categoryLabel: 'Khách hàng',
            title: c.name,
            subtitle: [c.phone, c.taxCode ? `MST: ${c.taxCode}` : null].filter(Boolean).join(' • ') || 'Hồ sơ CRM',
            href: `/customers/${c.id}`,
        })
    );

    invoices.forEach(inv =>
        hits.push({
            id: `live-inv-${inv.id}`,
            category: 'invoice',
            categoryLabel: 'Hóa đơn',
            title: `${inv.code} — ${inv.customer?.name || 'Khách hàng'}`,
            subtitle: `Trạng thái: ${inv.status}`,
            amount: inv.totalAmount,
            badge: inv.status,
            href: `/sales/invoices/${inv.id}`,
        })
    );

    projects.forEach(p =>
        hits.push({
            id: `live-proj-${p.id}`,
            category: 'project',
            categoryLabel: 'Dự án',
            title: `${p.code} • ${p.name}`,
            subtitle: `Trạng thái: ${p.status}`,
            amount: p.estimatedValue || undefined,
            href: `/projects/${p.id}`,
        })
    );

    products.forEach(p =>
        hits.push({
            id: `live-prod-${p.id}`,
            category: 'product',
            categoryLabel: 'Kho & Vật tư',
            title: `${p.sku} — ${p.name}`,
            subtitle: `ĐVT: ${p.unit}`,
            amount: p.salePrice || undefined,
            href: '/inventory/products',
        })
    );

    users.forEach(u =>
        hits.push({
            id: `live-user-${u.id}`,
            category: 'staff',
            categoryLabel: 'Nhân sự',
            title: u.name || 'Nhân sự nội bộ',
            subtitle: `Vai trò: ${u.role}`,
            href: '/users',
        })
    );

    docs.forEach((d: any) =>
        hits.push({
            id: `live-doc-${d.id}`,
            category: 'document',
            categoryLabel: 'Tài liệu nội bộ',
            title: d.title,
            subtitle: d.category?.name || 'Kho lưu trữ T-Drive',
            href: '/library',
        })
    );

    return hits;
}
