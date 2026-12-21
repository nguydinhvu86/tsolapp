'use server';
import { formatDate } from '@/lib/utils/formatters';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendEmailWithTracking } from '@/lib/mailer';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { createManyNotifications } from '@/app/notifications/actions';
import { sendWebPushNotification } from '@/lib/notifications/webPush';
import { buildViewFilter, verifyActionPermission, verifyActionOwnership, requireStaffSession, type ResourceId } from '@/lib/permissions';
import { SAFE_USER_SELECT, verifyViewOwnership } from '@/lib/prisma-safe';
import { escapeHtml } from '@/lib/sanitize';
import { saveAttachment, deleteAttachmentByUrl } from '@/lib/storage-vault';
import { z } from 'zod';

const recurrenceSchema = z.object({
    isRecurring: z.boolean(),
    frequency: z.string().nullable().optional(),
    count: z.number().optional()
}).nullable().optional();

const taskBaseSchema = z.object({
    title: z.string().min(1, 'Tiêu đề không được để trống'),
    description: z.string().nullable().optional(),
    status: z.string().optional(),
    priority: z.string().optional(),
    dueDate: z.union([z.string(), z.date()]).nullable().optional(),
    startDate: z.union([z.string(), z.date()]).nullable().optional(),
    isPublic: z.boolean().optional(),
    isProject: z.boolean().optional(),
    estimatedValue: z.number().nullable().optional(),
    estimatedDuration: z.string().nullable().optional(),
    tags: z.string().nullable().optional(),
    parentTaskId: z.string().nullable().optional(),
    assignees: z.array(z.string()).optional(),
    observers: z.array(z.string()).optional(),
    dependencies: z.array(z.string()).optional(),
    recurrence: recurrenceSchema,
    projectId: z.string().nullable().optional(),
    milestoneId: z.string().nullable().optional(),
    customerId: z.string().nullable().optional(),
    contractId: z.string().nullable().optional(),
    quoteId: z.string().nullable().optional(),
    appendixId: z.string().nullable().optional(),
    handoverId: z.string().nullable().optional(),
    paymentReqId: z.string().nullable().optional(),
    dispatchId: z.string().nullable().optional(),
    supplierId: z.string().nullable().optional(),
    expenseId: z.string().nullable().optional(),
    purchaseOrderId: z.string().nullable().optional(),
    purchaseBillId: z.string().nullable().optional(),
    purchasePaymentId: z.string().nullable().optional(),
    salesEstimateId: z.string().nullable().optional(),
    salesOrderId: z.string().nullable().optional(),
    salesInvoiceId: z.string().nullable().optional(),
    salesPaymentId: z.string().nullable().optional(),
    leadId: z.string().nullable().optional()
}).passthrough();

export async function getTasks(filters?: any) {
    const staffUser = await requireStaffSession(false);
    if (!staffUser) {
        return [];
    }

    const userId = staffUser.id;
    const role = staffUser.role;
    const permissions = ((staffUser as any).permissions as string[]) || [];
    const isAdmin = role === 'ADMIN' || permissions.includes('ADMIN');

    let whereClause: any = {};

    const viewFilter = buildViewFilter(userId, permissions, 'TASKS', 'creatorId', false, role);

    // Base Privacy Filter — always enforced even when filters.userId is supplied
    if (!isAdmin) {
        if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') {
            return [];
        } else if (Object.keys(viewFilter).length > 0) {
            // For tasks, VIEW_OWN means you can see if you created it OR are assigned OR observing
            whereClause = {
                OR: [
                    { creatorId: userId },
                    { assignees: { some: { userId } } },
                    { observers: { some: { userId } } }
                ]
            };
        }
        // If viewFilter is empty {}, user has TASKS_VIEW_ALL
    }

    if (filters?.userId && typeof filters.userId === 'string') {
        const targetFilter = {
            OR: [
                { creatorId: filters.userId },
                { assignees: { some: { userId: filters.userId } } },
                { observers: { some: { userId: filters.userId } } }
            ]
        };
        whereClause = Object.keys(whereClause).length > 0
            ? { AND: [whereClause, targetFilter] }
            : targetFilter;
    }

    const tasks = await (prisma.task as any).findMany({
        where: whereClause,
        include: {
            creator: { select: SAFE_USER_SELECT },
            assignees: { include: { user: { select: SAFE_USER_SELECT } } },
            observers: { include: { user: { select: SAFE_USER_SELECT } } },
            checklists: { include: { completedBy: { select: SAFE_USER_SELECT } } },
            comments: { include: { user: { select: SAFE_USER_SELECT } } },
            customer: true,
            contract: true,
            quote: true,
            handover: true,
            paymentReq: true,
            dispatch: true,
            appendix: true,
            supplier: true,
            expense: true,
            purchaseOrder: true,
            purchaseBill: true,
            purchasePayment: true,
            lead: true,
            salesOrder: true,
            salesInvoice: true,
            salesEstimate: true,
            salesPayment: true,
            activityLogs: { include: { user: { select: SAFE_USER_SELECT } } },
            parentTask: { select: { id: true, title: true } }
        },
        orderBy: { createdAt: 'desc' }
    });
    return tasks;
}

// Helper to add frequency to date
const addFrequency = (date: Date, freq: string, step: number) => {
    const d = new Date(date);
    switch (freq) {
        case 'DAILY': d.setDate(d.getDate() + step); break;
        case 'MONTHLY': d.setMonth(d.getMonth() + step); break;
        case 'QUARTERLY': d.setMonth(d.getMonth() + 3 * step); break; // 3 months
        case 'BIANNUALLY': d.setMonth(d.getMonth() + 6 * step); break; // 6 months
        case 'YEARLY': d.setFullYear(d.getFullYear() + step); break; // 1 year
    }
    return d;
};

// Helper to auto-resolve customerId or supplierId from related entities
async function resolveParentEntityIds(data: any) {
    if (!data.customerId) {
        if (data.contractId) { const doc = await prisma.contract.findUnique({ where: { id: data.contractId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.quoteId) { const doc = await prisma.quote.findUnique({ where: { id: data.quoteId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.handoverId) { const doc = await prisma.handover.findUnique({ where: { id: data.handoverId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.paymentReqId) { const doc = await prisma.paymentRequest.findUnique({ where: { id: data.paymentReqId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.dispatchId) { const doc = await prisma.dispatch.findUnique({ where: { id: data.dispatchId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.salesOrderId) { const doc = await prisma.salesOrder.findUnique({ where: { id: data.salesOrderId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.salesInvoiceId) { const doc = await prisma.salesInvoice.findUnique({ where: { id: data.salesInvoiceId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.salesEstimateId) { const doc = await prisma.salesEstimate.findUnique({ where: { id: data.salesEstimateId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.salesPaymentId) { const doc = await prisma.salesPayment.findUnique({ where: { id: data.salesPaymentId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.leadId) { const doc = await prisma.lead.findUnique({ where: { id: data.leadId }, select: { customerId: true } }); if (doc?.customerId) data.customerId = doc.customerId; }
        else if (data.appendixId) {
            const doc = await prisma.contractAppendix.findUnique({ where: { id: data.appendixId }, select: { contract: { select: { customerId: true } } } });
            if (doc?.contract?.customerId) data.customerId = doc.contract.customerId;
        }
        else if (data.expenseId) {
            const doc = await prisma.expense.findUnique({ where: { id: data.expenseId }, select: { customerId: true } });
            if (doc?.customerId) data.customerId = doc.customerId;
        }
    }

    if (!data.supplierId) {
        if (data.purchaseOrderId) { const doc = await prisma.purchaseOrder.findUnique({ where: { id: data.purchaseOrderId }, select: { supplierId: true } }); if (doc?.supplierId) data.supplierId = doc.supplierId; }
        else if (data.purchaseBillId) { const doc = await prisma.purchaseBill.findUnique({ where: { id: data.purchaseBillId }, select: { supplierId: true } }); if (doc?.supplierId) data.supplierId = doc.supplierId; }
        else if (data.purchasePaymentId) { const doc = await prisma.purchasePayment.findUnique({ where: { id: data.purchasePaymentId }, select: { supplierId: true } }); if (doc?.supplierId) data.supplierId = doc.supplierId; }
        else if (data.expenseId) { const doc = await prisma.expense.findUnique({ where: { id: data.expenseId }, select: { supplierId: true } }); if (doc?.supplierId) data.supplierId = doc.supplierId; }
    }

    return data;
}

export async function createTask(data: any, creatorId: string) {
    const user = await verifyActionPermission('TASKS_CREATE');
    const uId = user ? (user as any).id : creatorId;

    const validatedData = taskBaseSchema.parse(data);
    const { assignees, observers, recurrence, dependencies, ...restDataUnresolved } = validatedData;
    const restData = await resolveParentEntityIds(restDataUnresolved);

    // Sanitize empty string ID fields to null to prevent foreign key violations
    for (const key of Object.keys(restData)) {
        if (restData[key] === "") {
            restData[key] = null;
        }
    }

    const isRecurringMode = recurrence && recurrence.isRecurring && (recurrence.count || 1) > 1;
    const taskCount = isRecurringMode ? (recurrence.count || 1) : 1;
    const frequency = isRecurringMode ? (recurrence.frequency as string) : null;
    let baseDueDate = restData.dueDate ? new Date(restData.dueDate) : null;
    let baseStartDate = restData.startDate ? new Date(restData.startDate) : new Date();

    const createdTasks: any[] = [];
    let firstTaskId: string | null = null;

    for (let i = 0; i < taskCount; i++) {
        let currentDueDate = baseDueDate;
        let currentStartDate = baseStartDate;

        if (isRecurringMode && i > 0 && frequency) {
            if (baseDueDate) currentDueDate = addFrequency(baseDueDate, frequency, i);
            if (baseStartDate) currentStartDate = addFrequency(baseStartDate, frequency, i);
        }

        // Add suffix to title if recurring
        const titleSuffix = isRecurringMode ? ` (Lần ${i + 1}/${taskCount})` : '';

        // Create base task
        const newTask: any = await (prisma.task as any).create({
            data: {
                ...restData,
                title: restData.title + titleSuffix,
                dueDate: currentDueDate,
                startDate: currentStartDate,
                isRecurring: isRecurringMode,
                recurrenceRule: frequency,
                creatorId: uId,
                parentTaskId: isRecurringMode ? (i > 0 ? firstTaskId : null) : (restData.parentTaskId || null)
            }
        });

        if (i === 0) {
            firstTaskId = newTask.id;
        }

        // Handle Assignees
        if (assignees && assignees.length > 0) {
            await prisma.taskAssignee.createMany({
                data: assignees.map((userId: string) => ({ taskId: newTask.id, userId }))
            });
        }

        // Handle Dependencies
        if (dependencies && dependencies.length > 0) {
            await prisma.taskDependency.createMany({
                data: dependencies.map((depId: string) => ({ taskId: newTask.id, dependsOnId: depId }))
            });
        }

        // Handle Observers (including the creator by default)
        const observerSet = new Set<string>();
        observerSet.add(uId);
        if (observers) observers.forEach((id: string) => observerSet.add(id));

        await prisma.taskObserver.createMany({
            data: Array.from(observerSet).map((userId: string) => ({ taskId: newTask.id, userId }))
        });

        logActivity(newTask.id, uId, 'CREATED_TASK', isRecurringMode ? 'Tạo tự động theo chu kỳ' : undefined);

        createdTasks.push(newTask);
    }

    // Notify Assignees (only once per assignee, for the first task or in general)
    if (assignees && assignees.length > 0 && createdTasks.length > 0) {
        const firstTask = createdTasks[0];
        const creator = await prisma.user.findUnique({ where: { id: uId }, select: { name: true } });

        const assigneeIdsToNotify = assignees.filter((userId: string) => userId !== uId);
        const notifications = assigneeIdsToNotify.map((userId: string) => ({
            userId,
            title: 'Công việc mới được giao',
            message: `${creator?.name || 'Ai đó'} đã giao cho bạn ${isRecurringMode ? taskCount + ' công việc định kỳ' : 'một công việc'}: "${firstTask.title}".`,
            type: 'INFO',
            link: `/tasks/${firstTask.id}`
        }));

        if (notifications.length > 0) {
            await createManyNotifications(notifications);

            // Send Push
            assigneeIdsToNotify.forEach((userId: string) => {
                sendWebPushNotification(userId, {
                    title: 'Công việc mới',
                    body: `Bạn vừa được giao việc định kỳ: "${firstTask.title}".` && !isRecurringMode ? `Bạn vừa được giao công việc: "${firstTask.title}".` : `Tự động tạo: "${firstTask.title}".`,
                    url: `/tasks/${firstTask.id}`
                });
            });
        }

        // Auto send emails (fire and forget)
        triggerAutoTaskEmail(firstTask.id, assigneeIdsToNotify, uId).catch(console.error);
    }

    revalidatePath('/tasks');
    return createdTasks[0]; // Return the first created task
}

export async function triggerAutoTaskEmail(taskId: string, newAssigneeIds: string[], _creatorId?: string) {
    const staffUser = await requireStaffSession();
    const senderId = staffUser.id;
    if (!newAssigneeIds || newAssigneeIds.length === 0) return;

    try {
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            include: { creator: { select: SAFE_USER_SELECT } }
        });
        if (!task) return;

        const assigneesUsers = await prisma.user.findMany({
            where: { id: { in: newAssigneeIds } },
            select: { id: true, name: true, email: true }
        });

        // Import inside to avoid circular deps if any
        const { getTemplatesByModule } = await import('@/app/email-templates/actions');
        const templates = await getTemplatesByModule('TASK');
        
        // Find assignment-specific template (avoid picking status update template)
        const template = templates.find(t => 
            t.name.toLowerCase().includes('phân công') || 
            t.name.toLowerCase().includes('giao việc') || 
            t.subject.toLowerCase().includes('phân công') || 
            t.subject.toLowerCase().includes('nhiệm vụ mới') ||
            t.name.toLowerCase().includes('assign')
        ) || templates.find(t => !t.name.toLowerCase().includes('trạng thái') && !t.subject.toLowerCase().includes('trạng thái') && !t.name.toLowerCase().includes('tiến độ'));

        const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        const priorityText = task.priority === 'URGENT' ? 'Khẩn cấp' : task.priority === 'HIGH' ? 'Cao' : task.priority === 'MEDIUM' ? 'Trung bình' : 'Thấp';

        await Promise.all(assigneesUsers.map(async (assignee) => {
            if (!assignee.email) return;

            const safeAssigneeName = escapeHtml(assignee.name || assignee.email || 'Bạn');
            const safeTaskTitle = escapeHtml(task.title);
            const safeCreatorName = escapeHtml(task.creator?.name || task.creator?.email || 'Hệ thống');
            const safeDueDate = escapeHtml(task.dueDate ? formatDate(new Date(task.dueDate)) : 'Không có hạn chót');
            const safePriority = escapeHtml(priorityText);
            const safeDescription = escapeHtml(task.description || 'Không có mô tả');

            let subject = `[TRỊNH GIA] Bạn Được Phân Công Nhiệm Vụ Mới: ${task.title}`;
            let htmlBody = `
                <div style="max-width: 620px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                  <div style="background-color: #1e1b4b; background: #1e1b4b; padding: 24px 30px; border-bottom: 3px solid #6366f1; border-top-left-radius: 14px; border-top-right-radius: 14px;">
                    <h2 style="margin: 0; color: #ffffff !important; font-size: 18px; font-weight: 800; letter-spacing: -0.02em;">CTY GIẢI PHÁP ĐÀO TẠO TRỊNH GIA</h2>
                    <p style="margin: 4px 0 0 0; color: #c7d2fe !important; font-size: 12px; font-weight: 500;">Hệ Thống Quản Trị Doanh Nghiệp ERP - inside.trinhgiatelecom.vn</p>
                  </div>
                  <div style="padding: 28px 30px 20px 30px; color: #334155; line-height: 1.6; font-size: 14px;">
                    <p style="font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 0;">
                      Chào <span style="color: #4f46e5;">${safeAssigneeName}</span>,
                    </p>
                    <p style="margin: 12px 0;">
                      Bạn vừa được phân công một nhiệm vụ mới trên hệ thống Quản trị Trịnh Gia. Dưới đây là thông tin chi tiết:
                    </p>
                    <div style="background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
                      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                        <tr>
                          <td style="padding: 6px 0; color: #6b7280; width: 35%;">Tiêu đề việc:</td>
                          <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${safeTaskTitle}</td>
                        </tr>
                        <tr>
                          <td style="padding: 6px 0; color: #6b7280;">Người giao việc:</td>
                          <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${safeCreatorName}</td>
                        </tr>
                        <tr>
                          <td style="padding: 6px 0; color: #6b7280;">Hạn chót:</td>
                          <td style="padding: 6px 0; font-weight: 700; color: #dc2626;">${safeDueDate}</td>
                        </tr>
                        <tr>
                          <td style="padding: 6px 0; color: #6b7280;">Mức độ ưu tiên:</td>
                          <td style="padding: 6px 0; font-weight: 700; color: #4f46e5;">${safePriority}</td>
                        </tr>
                        <tr>
                          <td style="padding: 6px 0; color: #6b7280; vertical-align: top;">Nội dung mô tả:</td>
                          <td style="padding: 6px 0; color: #475569;">${safeDescription}</td>
                        </tr>
                      </table>
                    </div>
                    <div style="text-align: center; margin: 24px 0;">
                      <a href="${baseUrl}/tasks/${encodeURIComponent(task.id)}" target="_blank" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.25);">
                        TRUY CẬP VÀ XỬ LÝ NHIỆM VỤ &rarr;
                      </a>
                    </div>
                  </div>
                  <div style="background: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.5;">
                    <p style="margin: 0 0 4px 0; font-weight: 700; color: #334155;">CTY GIẢI PHÁP ĐÀO TẠO TRỊNH GIA</p>
                    <p style="margin: 0;">MST: 3703185173 | Địa chỉ: Số 147/80, Đường NTMK, Phường Phú Lợi, Tp. Hồ Chí Minh</p>
                    <p style="margin: 2px 0 0 0;">Tel: (0274) 999 2222 - HP: 090 1232255 | Email: <a href="mailto:vutg@trinhgiatelecom.vn" style="color: #4f46e5; text-decoration: none;">vutg@trinhgiatelecom.vn</a></p>
                  </div>
                </div>
            `;

            if (template) {
                subject = template.subject || subject;
                htmlBody = template.body || htmlBody;

                const subjectVariables: Record<string, string> = {
                    '{{taskTitle}}': task.title,
                    '{{taskDescription}}': task.description || 'Không có mô tả',
                    '{{dueDate}}': task.dueDate ? formatDate(new Date(task.dueDate)) : 'Không có hạn chót',
                    '{{priority}}': priorityText,
                    '{{assignerName}}': task.creator?.name || task.creator?.email || 'Hệ thống',
                    '{{assigneeName}}': assignee.name || assignee.email || 'Bạn',
                    '{{link}}': `${baseUrl}/tasks/${task.id}`
                };

                const htmlVariables: Record<string, string> = {
                    '{{taskTitle}}': safeTaskTitle,
                    '{{taskDescription}}': safeDescription,
                    '{{dueDate}}': safeDueDate,
                    '{{priority}}': safePriority,
                    '{{assignerName}}': safeCreatorName,
                    '{{assigneeName}}': safeAssigneeName,
                    '{{link}}': `${baseUrl}/tasks/${encodeURIComponent(task.id)}`
                };

                for (const key of Object.keys(subjectVariables)) {
                    const regexKey = key.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                    subject = subject.replace(new RegExp(regexKey, 'g'), subjectVariables[key]);
                    htmlBody = htmlBody.replace(new RegExp(regexKey, 'g'), htmlVariables[key]);
                }
            }

            await sendEmailWithTracking({
                to: assignee.email,
                subject,
                htmlBody,
                senderId,
                taskId
            });
        }));
    } catch (err: any) {
        console.error("Auto email error:", err);
    }
}


export async function updateTask(id: string, data: any, _userId?: string) {
    const validatedData = taskBaseSchema.parse(data);
    const { assignees, observers, recurrence, dependencies, ...restDataUnresolved } = validatedData;
    const restData = await resolveParentEntityIds(restDataUnresolved);

    // Sanitize empty string ID fields to null to prevent foreign key violations
    for (const key of Object.keys(restData)) {
        if (restData[key] === "") {
            restData[key] = null;
        }
    }

    const oldTask = await prisma.task.findUnique({
        where: { id },
        include: { assignees: true, observers: true }
    });
    
    if (!oldTask) throw new Error("Thẻ công việc không tồn tại");
    const allowedUserIds = [...oldTask.assignees.map((a: any) => a.userId), ...oldTask.observers.map((o: any) => o.userId)];
    const actor = await verifyActionOwnership('TASKS', 'EDIT', oldTask.creatorId, allowedUserIds);
    const userId = (actor as any).id as string;

    const changes = [];
    if (oldTask) {
        if (restData.title && oldTask.title !== restData.title) changes.push(`Tên: "${oldTask.title}" -> "${restData.title}"`);
        if ('description' in restData && oldTask.description !== restData.description) changes.push(`Mô tả bị thay đổi`);
        if (restData.priority && oldTask.priority !== restData.priority) changes.push(`Mức độ: ${oldTask.priority} -> ${restData.priority}`);
        if ('dueDate' in restData) {
            const oldDate = oldTask.dueDate ? oldTask.dueDate.toISOString().split('T')[0] : 'None';
            const newDate = restData.dueDate ? new Date(restData.dueDate).toISOString().split('T')[0] : 'None';
            if (oldDate !== newDate) changes.push(`Hạn chót: ${oldDate} -> ${newDate}`);
        }
        if ('startDate' in restData) {
            const oldDate = oldTask.startDate ? oldTask.startDate.toISOString().split('T')[0] : 'None';
            const newDate = restData.startDate ? new Date(restData.startDate).toISOString().split('T')[0] : 'None';
            if (oldDate !== newDate) changes.push(`Ngày bắt đầu: ${oldDate} -> ${newDate}`);
        }
        if (assignees) {
            const oldAssignedIds = oldTask.assignees.map((a: any) => a.userId).sort().join(',');
            const newAssignedIds = [...assignees].sort().join(',');
            if (oldAssignedIds !== newAssignedIds) changes.push('Cập nhật Người phụ trách');
        }
        if (observers) {
            const oldObserverIds = oldTask.observers.map((o: any) => o.userId).sort().join(',');
            const newObserverIds = [...observers].sort().join(',');
            if (oldObserverIds !== newObserverIds) changes.push('Cập nhật Người theo dõi');
        }

        // Recurrence changes
        if (recurrence && recurrence.isRecurring && !oldTask.isRecurring) {
            changes.push('Bật lặp lại định kỳ');
        } else if (recurrence && !recurrence.isRecurring && oldTask.isRecurring) {
            changes.push('Tắt lặp lại định kỳ');
        }
    }

    // Process Recurrence Toggle Off
    if (oldTask && oldTask.isRecurring && recurrence && !recurrence.isRecurring) {
        if (!oldTask.parentTaskId) {
            // Find and delete future incomplete child tasks generated from this parent
            await (prisma.task as any).deleteMany({
                where: {
                    parentTaskId: id,
                    status: { notIn: ['DONE', 'CANCELLED'] }
                }
            });

            // Detach remaining completed child tasks so they become independent
            await (prisma.task as any).updateMany({
                where: { parentTaskId: id },
                data: { parentTaskId: null, isRecurring: false, recurrenceRule: null }
            });
        }

        // Remove tracking fields on the current task
        restData.isRecurring = false;
        restData.recurrenceRule = null;
        restData.parentTaskId = null; // Unlink if it was a child itself
    }
    // Process Recurrence Toggle On
    else if (oldTask && !oldTask.isRecurring && recurrence && recurrence.isRecurring) {
        restData.isRecurring = true;
        restData.recurrenceRule = recurrence.frequency;
    }

    // Update base fields
    const updated = await prisma.task.update({
        where: { id },
        data: restData
    });

    let newAssigneesToNotify: string[] = [];
    if (assignees && oldTask) {
        const oldAssignedIds = oldTask.assignees.map((a: any) => a.userId);
        newAssigneesToNotify = assignees.filter((aId: string) => !oldAssignedIds.includes(aId) && aId !== userId);
    }

    // Re-sync Assignees if provided
    if (assignees) {
        await prisma.taskAssignee.deleteMany({ where: { taskId: id } });
        await prisma.taskAssignee.createMany({
            data: assignees.map((uId: string) => ({ taskId: id, userId: uId }))
        });
    }

    // Re-sync Dependencies if provided
    if (dependencies) {
        await prisma.taskDependency.deleteMany({ where: { taskId: id } });
        await prisma.taskDependency.createMany({
            data: dependencies.map((depId: string) => ({ taskId: id, dependsOnId: depId }))
        });
    }

    // Re-sync Observers if provided
    if (observers) {
        await prisma.taskObserver.deleteMany({ where: { taskId: id } });
        await prisma.taskObserver.createMany({
            data: observers.map((uId: string) => ({ taskId: id, userId: uId }))
        });
    }

    // Process Recurrence Toggle On -> generate child tasks (only after update succeeds)
    if (oldTask && !oldTask.isRecurring && recurrence && recurrence.isRecurring) {
        const taskCount = recurrence.count || 1;
        const frequency = recurrence.frequency as string;
        const baseDueDate = restData.dueDate ? new Date(restData.dueDate) : (oldTask.dueDate || new Date());
        const baseStartDate = restData.startDate ? new Date(restData.startDate) : (oldTask.startDate || null);

        const childTasksData = [];
        for (let i = 1; i < taskCount; i++) {
            let nextDueDate = baseDueDate && frequency ? addFrequency(baseDueDate, frequency, i) : null;
            let nextStartDate = baseStartDate && frequency ? addFrequency(baseStartDate, frequency, i) : null;
            childTasksData.push({
                ...restData,
                title: restData.title + ` (Lần ${i + 1}/${taskCount})`,
                dueDate: nextDueDate,
                startDate: nextStartDate,
                isRecurring: true,
                recurrenceRule: frequency,
                creatorId: oldTask.creatorId,
                parentTaskId: id, // Linking to current task as parent
                status: 'TODO'
            });
        }

        for (const childData of childTasksData) {
            const childTask: any = await prisma.task.create({ data: childData });
            // Copy relations for children
            if (assignees && assignees.length > 0) {
                await prisma.taskAssignee.createMany({
                    data: assignees.map((userId: string) => ({ taskId: childTask.id, userId }))
                });
            }
            if (observers && observers.length > 0) {
                await prisma.taskObserver.createMany({
                    data: observers.map((userId: string) => ({ taskId: childTask.id, userId }))
                });
            }
        }
    }

    if (changes.length > 0) {
        logActivity(id, userId, 'UPDATED_TASK', JSON.stringify({ summary: changes.join(' | ') }));
    }

    if (newAssigneesToNotify.length > 0) {
        // Create notifications
        const creator = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
        const notifications = newAssigneesToNotify.map((uId: string) => ({
            userId: uId,
            title: 'Bạn được gán vào 1 công việc',
            message: `${creator?.name || 'Ai đó'} đã gán bạn vào công việc: "${restData.title || oldTask?.title}".`,
            type: 'INFO',
            link: `/tasks/${id}`
        }));
        await createManyNotifications(notifications);

        // Send push
        newAssigneesToNotify.forEach((uId: string) => {
            sendWebPushNotification(uId, {
                title: 'Công việc mới',
                body: `Bạn được gán vào việc: "${restData.title || oldTask?.title}".`,
                url: `/tasks/${id}`
            });
        });

        // Auto send emails (fire and forget)
        triggerAutoTaskEmail(id, newAssigneesToNotify, userId).catch(console.error);
    }

    revalidatePath('/tasks');
    revalidatePath(`/tasks/${id}`);
    return updated;
}

export async function updateTaskStatus(id: string, status: string, _userId?: string) {
    const oldTask = await prisma.task.findUnique({
        where: { id },
        include: { assignees: true, observers: true }
    });
    
    if (!oldTask) throw new Error("Thẻ công việc không tồn tại");
    const allowedUserIds = [...oldTask.assignees.map((a: any) => a.userId), ...oldTask.observers.map((o: any) => o.userId)];
    const actor = await verifyActionOwnership('TASKS', 'EDIT', oldTask.creatorId, allowedUserIds);
    const userId = (actor as any).id as string;

    await prisma.task.update({ where: { id }, data: { status } });
    logActivity(id, userId, 'STATUS_CHANGED', JSON.stringify({ to: status }));

    // Stop any running timers on this task if status becomes CANCELLED or DONE
    if (status === 'CANCELLED' || status === 'DONE') {
        const activeLogs = await prisma.taskTimeLog.findMany({
            where: { taskId: id, endTime: null }
        });
        const now = new Date();
        for (const log of activeLogs) {
            const durationSec = Math.floor((now.getTime() - new Date(log.startTime).getTime()) / 1000);
            await prisma.taskTimeLog.update({
                where: { id: log.id },
                data: { endTime: now, durationSec }
            });
        }
    }

    // --- NOTIFICATION & EMAIL LOGIC ---
    if (oldTask && oldTask.status !== status) {
        const statusMap: Record<string, string> = {
            'TODO': 'Cần làm',
            'IN_PROGRESS': 'Đang làm',
            'REVIEW': 'Chờ duyệt',
            'DONE': 'Hoàn thành',
            'CANCELLED': 'Đã hủy'
        };
        const statusText = statusMap[status] || status;
        const oldStatusText = statusMap[oldTask.status] || oldTask.status;

        const creator = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

        // Identify people to notify: Assignees and Observers (exclude the person making the change)
        const usersToNotify = new Set<string>();
        if (oldTask.creatorId !== userId) usersToNotify.add(oldTask.creatorId);
        oldTask.assignees.forEach(a => { if (a.userId !== userId) usersToNotify.add(a.userId); });
        oldTask.observers.forEach(o => { if (o.userId !== userId) usersToNotify.add(o.userId); });

        if (usersToNotify.size > 0) {
            // 1. Create In-App Notifications
            const notifications = Array.from(usersToNotify).map(uId => ({
                userId: uId,
                title: 'Trạng thái công việc thay đổi',
                message: `${creator?.name || 'Ai đó'} đã chuyển trạng thái công việc "${oldTask.title}" từ [${oldStatusText}] sang [${statusText}].`,
                type: 'INFO',
                link: `/tasks/${id}`
            }));
            await createManyNotifications(notifications);

            // Send Push
            Array.from(usersToNotify).forEach((uId: string) => {
                sendWebPushNotification(uId, {
                    title: 'Trạng thái công việc',
                    body: `Việc "${oldTask.title}" đổi trạng thái thành ${statusText}`,
                    url: `/tasks/${id}`
                });
            });

            // 2. Send Emails
            const { getTemplatesByModule } = await import('@/app/email-templates/actions');
            const templates = await getTemplatesByModule('TASK');
            // Find status-specific template if user created one
            const template = templates.find(t => 
                t.name.toLowerCase().includes('trạng thái') || 
                t.name.toLowerCase().includes('tiến độ') || 
                t.name.toLowerCase().includes('status') ||
                t.subject.toLowerCase().includes('trạng thái')
            );
            const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
            const users = await prisma.user.findMany({ where: { id: { in: Array.from(usersToNotify) } } });
            const priorityText = oldTask.priority === 'URGENT' ? 'Khẩn cấp' : oldTask.priority === 'HIGH' ? 'Cao' : oldTask.priority === 'MEDIUM' ? 'Trung bình' : 'Thấp';
            const statusColor = status === 'DONE' ? '#10b981' : status === 'CANCELLED' ? '#ef4444' : status === 'IN_PROGRESS' ? '#3b82f6' : status === 'REVIEW' ? '#f59e0b' : '#64748b';

            // Fire all emails in parallel (fire and forget pattern so we do not block returning status to client)
            Promise.all(users.map(async (u) => {
                if (!u.email) return;
                let subject = `[TRỊNH GIA] Cập Nhật Trạng Thái: ${oldTask.title} - [${statusText}]`;
                let htmlBody = `
                    <div style="max-width: 620px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                      <div style="background-color: #0f172a; background: #0f172a; padding: 24px 30px; border-bottom: 3px solid ${statusColor}; border-top-left-radius: 14px; border-top-right-radius: 14px;">
                        <h2 style="margin: 0; color: #ffffff !important; font-size: 18px; font-weight: 800; letter-spacing: -0.02em;">CTY GIẢI PHÁP ĐÀO TẠO TRỊNH GIA</h2>
                        <p style="margin: 4px 0 0 0; color: #94a3b8 !important; font-size: 12px; font-weight: 500;">Hệ Thống Quản Trị Doanh Nghiệp ERP - inside.trinhgiatelecom.vn</p>
                      </div>
                      <div style="padding: 28px 30px 20px 30px; color: #334155; line-height: 1.6; font-size: 14px;">
                        <p style="font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 0;">
                          Chào <span style="color: #2563eb;">${u.name || u.email || 'Bạn'}</span>,
                        </p>
                        <p style="margin: 12px 0;">
                          Công việc <strong>${oldTask.title}</strong> vừa được <strong>${creator?.name || 'Hệ thống'}</strong> chuyển trạng thái từ [<strong>${oldStatusText}</strong>] sang <strong style="color: ${statusColor};">[${statusText}]</strong>.
                        </p>
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
                          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <tr>
                              <td style="padding: 6px 0; color: #64748b; width: 35%;">Tiêu đề việc:</td>
                              <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${oldTask.title}</td>
                            </tr>
                            <tr>
                              <td style="padding: 6px 0; color: #64748b;">Trạng thái mới:</td>
                              <td style="padding: 6px 0; font-weight: 800; color: ${statusColor}; font-size: 14px;">${statusText}</td>
                            </tr>
                            <tr>
                              <td style="padding: 6px 0; color: #64748b;">Trạng thái cũ:</td>
                              <td style="padding: 6px 0; font-weight: 600; color: #64748b;">${oldStatusText}</td>
                            </tr>
                            <tr>
                              <td style="padding: 6px 0; color: #64748b;">Người thực hiện:</td>
                              <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${creator?.name || 'Hệ thống'}</td>
                            </tr>
                            <tr>
                              <td style="padding: 6px 0; color: #64748b;">Hạn chót:</td>
                              <td style="padding: 6px 0; font-weight: 600; color: #dc2626;">${oldTask.dueDate ? formatDate(new Date(oldTask.dueDate)) : 'Không có hạn chót'}</td>
                            </tr>
                            <tr>
                              <td style="padding: 6px 0; color: #64748b;">Mức độ ưu tiên:</td>
                              <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${priorityText}</td>
                            </tr>
                          </table>
                        </div>
                        <div style="text-align: center; margin: 24px 0;">
                          <a href="${baseUrl}/tasks/${id}" target="_blank" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);">
                            XEM CHI TIẾT CÔNG VIỆC &rarr;
                          </a>
                        </div>
                      </div>
                      <div style="background: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.5;">
                        <p style="margin: 0 0 4px 0; font-weight: 700; color: #334155;">CTY GIẢI PHÁP ĐÀO TẠO TRỊNH GIA</p>
                        <p style="margin: 0;">MST: 3703185173 | Địa chỉ: Số 147/80, Đường NTMK, Phường Phú Lợi, Tp. Hồ Chí Minh</p>
                        <p style="margin: 2px 0 0 0;">Tel: (0274) 999 2222 - HP: 090 1232255 | Email: <a href="mailto:vutg@trinhgiatelecom.vn" style="color: #2563eb; text-decoration: none;">vutg@trinhgiatelecom.vn</a></p>
                      </div>
                    </div>
                `;

                if (template) {
                    subject = template.subject || subject;
                    htmlBody = template.body || htmlBody;

                    const variables: Record<string, string> = {
                        '{{taskTitle}}': oldTask.title,
                        '{{taskDescription}}': oldTask.description || 'Không có mô tả',
                        '{{status}}': statusText,
                        '{{taskStatus}}': statusText,
                        '{{oldStatus}}': oldStatusText,
                        '{{dueDate}}': oldTask.dueDate ? formatDate(new Date(oldTask.dueDate)) : 'Không có hạn chót',
                        '{{priority}}': priorityText,
                        '{{assignerName}}': creator?.name || 'Hệ thống',
                        '{{updatedBy}}': creator?.name || 'Hệ thống',
                        '{{assigneeName}}': u.name || u.email || 'Bạn',
                        '{{link}}': `${baseUrl}/tasks/${id}`
                    };

                    for (const [key, value] of Object.entries(variables)) {
                        const regexKey = key.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                        subject = subject.replace(new RegExp(regexKey, 'g'), value);
                        htmlBody = htmlBody.replace(new RegExp(regexKey, 'g'), value);
                    }
                }

                await sendEmailWithTracking({
                    to: u.email, subject, htmlBody, senderId: userId, taskId: id
                });
            })).catch(console.error);
        }
    }
    // ----------------------------------

    revalidatePath('/tasks');
    revalidatePath(`/tasks/${id}`);
}

export async function deleteTask(id: string) {
    const task = await prisma.task.findUnique({ where: { id }, include: { childTasks: true } });
    if (!task) throw new Error("Thẻ công việc không tồn tại");
    await verifyActionOwnership('TASKS', 'DELETE', task.creatorId);

    if (task && task.childTasks && task.childTasks.length > 0) {
        // Xóa các task con chưa hoàn thành để dọn dẹp
        await prisma.task.deleteMany({
            where: {
                parentTaskId: id,
                status: { notIn: ['DONE', 'CANCELLED'] }
            }
        });

        // Hủy liên kết các task con đã hoàn thành (giữ lại lịch sử)
        await prisma.task.updateMany({
            where: { parentTaskId: id },
            data: { parentTaskId: null, isRecurring: false, recurrenceRule: null }
        });
    }

    await prisma.task.delete({ where: { id } });
    revalidatePath('/tasks');
}

// Sub-features
export async function addChecklist(taskId: string, title: string, _userId?: string) {
    const taskData = await prisma.task.findUnique({ where: {id: taskId}, include: { assignees: true, observers: true } });
    if (!taskData) throw new Error("Not found");
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a:any)=>a.userId), ...taskData.observers.map((o:any)=>o.userId)]);
    const userId = (actor as any).id as string;

    const cl = await prisma.taskChecklist.create({
        data: { taskId, title }
    });
    logActivity(taskId, userId, 'CHECKLIST_ADDED', JSON.stringify({ item: title }));
    revalidatePath(`/tasks/${taskId}`);
    return cl;
}

export async function toggleChecklist(checklistId: string, isCompleted: boolean, _userId?: string) {
    const existingCl = await prisma.taskChecklist.findUnique({ where: { id: checklistId } });
    if (!existingCl) throw new Error("Not found");
    const taskData = await prisma.task.findUnique({ where: { id: existingCl.taskId }, include: { assignees: true, observers: true } });
    if (!taskData) throw new Error("Not found");
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a: any) => a.userId), ...taskData.observers.map((o: any) => o.userId)]);
    const actorId = (actor as any).id;

    const cl = await prisma.taskChecklist.update({
        where: { id: checklistId },
        data: {
            isCompleted,
            completedById: isCompleted ? actorId : null,
            completedAt: isCompleted ? new Date() : null
        }
    });
    await prisma.taskActivityLog.create({
        data: {
            taskId: cl.taskId,
            userId: actorId,
            action: isCompleted ? 'CHECKLIST_COMPLETED' : 'CHECKLIST_UNCHECKED',
            details: JSON.stringify({ item: cl.title })
        }
    });
    revalidatePath(`/tasks/${cl.taskId}`);
}

export async function editChecklist(checklistId: string, title: string, _userId?: string) {
    const oldCl = await prisma.taskChecklist.findUnique({ where: { id: checklistId } });
    if (!oldCl) throw new Error("Not found");
    const taskData = await prisma.task.findUnique({ where: { id: oldCl.taskId }, include: { assignees: true, observers: true } });
    if (!taskData) throw new Error("Not found");
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a: any) => a.userId), ...taskData.observers.map((o: any) => o.userId)]);
    const actorId = (actor as any).id;

    const cl = await prisma.taskChecklist.update({
        where: { id: checklistId },
        data: { title }
    });
    if (oldCl.title !== title) {
        await prisma.taskActivityLog.create({
            data: {
                taskId: cl.taskId,
                userId: actorId,
                action: 'CHECKLIST_EDITED',
                details: JSON.stringify({ old: oldCl.title, new: title })
            }
        });
    }
    revalidatePath(`/tasks/${cl.taskId}`);
}

export async function deleteChecklist(checklistId: string, _userId?: string) {
    const oldCl = await prisma.taskChecklist.findUnique({ where: { id: checklistId } });
    if (!oldCl) throw new Error("Not found");
    const taskData = await prisma.task.findUnique({ where: { id: oldCl.taskId }, include: { assignees: true, observers: true } });
    if (!taskData) throw new Error("Not found");
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a: any) => a.userId), ...taskData.observers.map((o: any) => o.userId)]);
    const actorId = (actor as any).id;

    const cl = await prisma.taskChecklist.delete({
        where: { id: checklistId }
    });
    await prisma.taskActivityLog.create({
        data: {
            taskId: cl.taskId,
            userId: actorId,
            action: 'CHECKLIST_DELETED',
            details: JSON.stringify({ item: oldCl.title })
        }
    });
    revalidatePath(`/tasks/${cl.taskId}`);
}

export async function addComment(taskId: string, content: string, _userId?: string, parentId?: string) {
    const taskData = await prisma.task.findUnique({
        where: { id: taskId },
        include: { assignees: true, observers: true }
    });
    if (!taskData) throw new Error("Not found");
    const allowedUsers = [...taskData.assignees.map((a:any)=>a.userId), ...taskData.observers.map((o:any)=>o.userId)];
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, allowedUsers);
    const userId = (actor as any).id as string;

    const comment = await prisma.taskComment.create({
        data: { taskId, content, userId, parentId }
    });

    // Parse Mentions
    const allUsers = await prisma.user.findMany({ select: { id: true, name: true } });
    const mentionedUsers = allUsers.filter(u => u.name && content.includes(`@${u.name}`));
    const sender = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

    // Identify people to notify: Assginees, Observers, Mentioned
    // taskData is already fetched above

    const usersToNotify = new Set<string>();

    if (taskData) {
        // Add creator, assignees, observers
        usersToNotify.add(taskData.creatorId);
        taskData.assignees.forEach(a => usersToNotify.add(a.userId));
        taskData.observers.forEach(o => usersToNotify.add(o.userId));
    }

    // Add mentioned
    mentionedUsers.forEach(u => usersToNotify.add(u.id));

    // Remove the sender from notifications (don't notify self)
    usersToNotify.delete(userId);

    if (usersToNotify.size > 0 && taskData) {
        const notifications = Array.from(usersToNotify).map(uId => {
            const isMentioned = mentionedUsers.some(u => u.id === uId);
            return {
                userId: uId,
                title: isMentioned ? 'Bạn được nhắc đến' : 'Bình luận mới',
                message: isMentioned
                    ? `${sender?.name || 'Ai đó'} đã nhắc đến bạn trong bình luận công việc: "${taskData.title}"`
                    : `${sender?.name || 'Ai đó'} đã bình luận vào công việc: "${taskData.title}"`,
                type: 'INFO',
                link: `/tasks/${taskId}`
            };
        });

        await createManyNotifications(notifications);

        // --- Bổ sung: Gửi Push và Email ---
        const emailUsers = await prisma.user.findMany({ where: { id: { in: Array.from(usersToNotify) } }, select: { id: true, email: true, name: true } });
        const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

        emailUsers.forEach(user => {
            const notif = notifications.find((n: any) => n.userId === user.id);
            if (notif) {
                // Web Push
                sendWebPushNotification(user.id, {
                    title: notif.title,
                    body: notif.message,
                    url: notif.link as string
                }).catch((e: any) => console.error("Web Push Error:", e));

                // Email
                if (user.email) {
                    sendEmailWithTracking({
                        to: user.email,
                        subject: `[Thông báo] ${notif.title} - ${taskData.title}`,
                        htmlBody: `
                            <div style="font-family: sans-serif; line-height: 1.5;">
                                <p>Chào <strong>${user.name || 'bạn'}</strong>,</p>
                                <p>${notif.message}</p>
                                <br/>
                                <p><a href="${baseUrl}${notif.link}" style="display:inline-block;padding:8px 16px;background:#0d6efd;color:#fff;text-decoration:none;border-radius:4px;font-weight:bold;">Xem chi tiết công việc</a></p>
                            </div>
                        `,
                        senderId: userId,
                        taskId
                    }).catch((e: any) => console.error("Email Error:", e));
                }
            }
        });
        // ------------------------------------
    }

    logActivity(taskId, userId, 'COMMENT_ADDED', JSON.stringify({ summary: parentId ? 'Đã trả lời một bình luận' : 'Đã thêm bình luận mới' }));

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath(`/tasks/${taskId}`);
}

export async function uploadTaskAttachment(taskId: string, fileName: string, fileUrl: string, fileType: string, _userId?: string) {
    const taskData = await prisma.task.findUnique({ where: { id: taskId }, include: { assignees: true, observers: true } });
    if (!taskData) throw new Error("Thẻ công việc không tồn tại");
    
    const actor = await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a:any)=>a.userId), ...taskData.observers.map((o:any)=>o.userId)]);
    const userId = (actor as any).id as string;

    await prisma.taskAttachment.create({
        data: {
            fileName,
            fileUrl,
            fileType,
            taskId,
            uploadedById: userId
        }
    });

    try {
        await saveAttachment({
            fileName,
            fileUrl,
            fileType,
            entityType: 'TASK',
            entityId: taskId,
            uploadedById: userId
        });
    } catch (vaultErr) {
        console.error('Lỗi khi đồng bộ SystemAttachment cho Task:', vaultErr);
    }

    const uploader = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    const usersToNotify = new Set<string>();

    // Add creator, assignees, observers
    usersToNotify.add(taskData.creatorId);
    const assignees = await prisma.taskAssignee.findMany({ where: { taskId } });
    const observers = await prisma.taskObserver.findMany({ where: { taskId } });
    assignees.forEach(a => usersToNotify.add(a.userId));
    observers.forEach(o => usersToNotify.add(o.userId));

    usersToNotify.delete(userId);

    if (usersToNotify.size > 0) {
        const notifications = Array.from(usersToNotify).map(uId => ({
            userId: uId,
            title: 'Tài liệu đính kèm mới',
            message: `${uploader?.name || 'Ai đó'} đã tải lên tài liệu mới "${fileName}" vào công việc: "${taskData.title}"`,
            type: 'INFO',
            link: `/tasks/${taskId}`
        }));
        await createManyNotifications(notifications);

        const emailUsers = await prisma.user.findMany({ where: { id: { in: Array.from(usersToNotify) } }, select: { id: true, email: true, name: true } });
        const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

        emailUsers.forEach(user => {
            const notif = notifications.find((n: any) => n.userId === user.id);
            if (notif) {
                sendWebPushNotification(user.id, {
                    title: notif.title,
                    body: notif.message,
                    url: notif.link as string
                }).catch((e: any) => console.error("Web Push error:", e));

                if (user.email) {
                    sendEmailWithTracking({
                        to: user.email,
                        subject: `[Thông báo] ${notif.title} - ${taskData.title}`,
                        htmlBody: `
                            <div style="font-family: sans-serif; line-height: 1.5;">
                                <p>Chào <strong>${user.name || 'bạn'}</strong>,</p>
                                <p>${notif.message}</p>
                                <br/>
                                <p><a href="${baseUrl}${notif.link}" style="display:inline-block;padding:8px 16px;background:#0d6efd;color:#fff;text-decoration:none;border-radius:4px;font-weight:bold;">Xem chi tiết công việc</a></p>
                            </div>
                        `,
                        senderId: userId,
                        taskId
                    }).catch((e: any) => console.error("Email Error:", e));
                }
            }
        });
    }

    logActivity(taskId, userId, 'ATTACHMENT_ADDED', JSON.stringify({ summary: `Đã tải lên tài liệu: ${fileName}` }));
    revalidatePath(`/tasks/${taskId}`);
}

export async function deleteTaskAttachment(attachmentId: string, _userId?: string) {
    const staffUser = await requireStaffSession();
    const actorId = staffUser.id;

    const attachment = await prisma.taskAttachment.findUnique({ where: { id: attachmentId } });
    if (!attachment) return;

    const taskData = await prisma.task.findUnique({ where: { id: attachment.taskId }, include: { assignees: true, observers: true } });
    if (attachment.uploadedById !== actorId) {
        if (!taskData) throw new Error("Forbidden: Không thể xác minh quyền xóa tài liệu");
        await verifyActionOwnership('TASKS', 'EDIT', taskData.creatorId, [...taskData.assignees.map((a:any)=>a.userId), ...taskData.observers.map((o:any)=>o.userId)]);
    }

    await prisma.taskAttachment.delete({ where: { id: attachmentId } });

    try {
        await deleteAttachmentByUrl('TASK', attachment.taskId, attachment.fileUrl);
    } catch (vaultErr) {
        console.error('Lỗi khi xóa SystemAttachment cho Task:', vaultErr);
    }

    logActivity(attachment.taskId, actorId, 'ATTACHMENT_DELETED', JSON.stringify({ summary: `Đã xóa tài liệu: ${attachment.fileName}` }));
    revalidatePath(`/tasks/${attachment.taskId}`);
}

export async function toggleReaction(commentId: string, emoji: string, _userId?: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        throw new Error("Unauthorized");
    }
    const userId = session.user.id;

    const existing = await prisma.taskCommentReaction.findUnique({
        where: {
            commentId_userId_emoji: { commentId, userId, emoji }
        }
    });

    if (existing) {
        await prisma.taskCommentReaction.delete({ where: { id: existing.id } });
    } else {
        await prisma.taskCommentReaction.create({
            data: { commentId, userId, emoji }
        });
    }

    // We need to revalidate the task page, but we only have commentId. 
    // Find the taskId:
    const comment = await prisma.taskComment.findUnique({
        where: { id: commentId },
        select: { taskId: true, userId: true, user: { select: { name: true } }, task: { select: { title: true } } }
    });
    if (comment) {
        logActivity(comment.taskId, userId, existing ? 'REACTION_REMOVED' : 'REACTION_ADDED', JSON.stringify({ item: emoji }));

        // Notifications
        if (!existing && comment.userId !== userId) {
            const reactor = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
            const message = `${reactor?.name || 'Ai đó'} đã bày tỏ cảm xúc ${emoji} về bình luận của bạn trong công việc: "${comment.task?.title}".`;

            await createManyNotifications([{
                userId: comment.userId,
                title: 'Có người tương tác bình luận',
                message,
                type: 'INFO',
                link: `/tasks/${comment.taskId}`
            }]);

            sendWebPushNotification(comment.userId, {
                title: 'Tương tác mới',
                body: message,
                url: `/tasks/${comment.taskId}`
            }).catch((e: any) => console.error("Web Push Error:", e));

            // Email
            const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
            const commentedUser = await prisma.user.findUnique({ where: { id: comment.userId }, select: { email: true, name: true } });
            if (commentedUser?.email) {
                sendEmailWithTracking({
                    to: commentedUser.email,
                    subject: `[Thông báo] Tương tác mới - ${comment.task?.title}`,
                    htmlBody: `
                        <div style="font-family: sans-serif; line-height: 1.5;">
                            <p>Chào <strong>${commentedUser.name || 'bạn'}</strong>,</p>
                            <p>${message}</p>
                            <br/>
                            <p><a href="${baseUrl}/tasks/${comment.taskId}" style="display:inline-block;padding:8px 16px;background:#0d6efd;color:#fff;text-decoration:none;border-radius:4px;font-weight:bold;">Xem chi tiết</a></p>
                        </div>
                    `,
                    senderId: userId,
                    taskId: comment.taskId
                }).catch((e: any) => console.error("Email Error:", e));
            }
        }

        revalidatePath(`/tasks/${comment.taskId}`);
    }
}

export async function getTaskComments(taskId: string) {
    const staffUser = await requireStaffSession(false);
    if (!staffUser) {
        return [];
    }
    const taskData = await prisma.task.findUnique({
        where: { id: taskId },
        include: { assignees: true, observers: true }
    });
    if (!taskData) return [];

    try {
        await verifyViewOwnership(
            'TASKS',
            taskData.creatorId,
            [...taskData.assignees.map((a: any) => a.userId), ...taskData.observers.map((o: any) => o.userId)]
        );
    } catch {
        return [];
    }

    const comments = await prisma.taskComment.findMany({
        where: { taskId },
        orderBy: { createdAt: 'asc' },
        include: {
            user: { select: { id: true, name: true, email: true } },
            reactions: { include: { user: { select: { id: true, name: true, email: true } } } }
        }
    });
    return comments;
}

export async function updateTaskLinks(
    taskId: string, 
    linkData: { 
        customerId?: string | null, 
        contractId?: string | null, 
        appendixId?: string | null,
        quoteId?: string | null, 
        handoverId?: string | null, 
        paymentReqId?: string | null, 
        dispatchId?: string | null, 
        salesOrderId?: string | null, 
        salesInvoiceId?: string | null, 
        salesEstimateId?: string | null, 
        salesPaymentId?: string | null, 
        leadId?: string | null,
        projectId?: string | null,
        supplierId?: string | null, 
        purchaseOrderId?: string | null, 
        purchaseBillId?: string | null, 
        purchasePaymentId?: string | null,
        expenseId?: string | null
    }, 
    _userId?: string
) {
    const oldTask = await prisma.task.findUnique({ 
        where: { id: taskId },
        include: { assignees: true, observers: true }
    });

    if (!oldTask) throw new Error("Thẻ công việc không tồn tại");
    const allowedUserIds = [...oldTask.assignees.map((a:any)=>a.userId), ...oldTask.observers.map((o:any)=>o.userId)];
    const actor = await verifyActionOwnership('TASKS', 'EDIT', oldTask.creatorId, allowedUserIds);
    const userId = (actor as any).id as string;

    const resolvedLinkData = await resolveParentEntityIds({ ...linkData });

    await prisma.task.update({
        where: { id: taskId },
        data: resolvedLinkData
    });

    if (oldTask) {
        const changes: string[] = [];
        const keysMap: any = { 
            customerId: 'Khách hàng', 
            contractId: 'Hợp đồng', 
            appendixId: 'Phụ lục hợp đồng',
            quoteId: 'Báo giá', 
            handoverId: 'Biên bản bàn giao', 
            paymentReqId: 'Đề nghị thanh toán', 
            dispatchId: 'Công văn', 
            salesOrderId: 'Đơn hàng (Sales)', 
            salesInvoiceId: 'Hóa đơn', 
            salesEstimateId: 'Báo giá (Sales)', 
            salesPaymentId: 'Phiếu thu', 
            leadId: 'Cơ hội bán hàng',
            projectId: 'Dự án',
            supplierId: 'Nhà cung cấp',
            purchaseOrderId: 'Đơn mua hàng',
            purchaseBillId: 'Hóa đơn mua',
            purchasePaymentId: 'Phiếu chi mua hàng',
            expenseId: 'Chi phí'
        };

        for (const key of Object.keys(resolvedLinkData)) {
            const oldVal = (oldTask as any)[key];
            const newVal = (resolvedLinkData as any)[key] ?? null;
            if (oldVal !== newVal) {
                if (newVal) changes.push(`Gắn liên kết ${keysMap[key] || key}`);
                else changes.push(`Gỡ liên kết ${keysMap[key] || key}`);
            }
        }

        if (changes.length > 0) {
            logActivity(taskId, userId, 'UPDATED_TASK', JSON.stringify({ summary: changes.join(' | ') }));
        }
    }

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath('/tasks');
}

export async function searchEntities(type: string, query: string = '') {
    const staffUser = await requireStaffSession(false);
    if (!staffUser) return [];

    const perms = ((staffUser as any).permissions as string[]) || [];
    const userId = staffUser.id;
    const role = staffUser.role;

    const q = query.toLowerCase();

    const getRes = (resName: ResourceId) => {
        const filter = buildViewFilter(userId, perms, resName, 'creatorId', false, role);
        return filter.id === 'UNAUTHORIZED_NO_ACCESS' ? null : filter;
    };

    switch (type) {
        case 'CUSTOMER': {
            const f = getRes('CUSTOMERS');
            if (!f) return [];
            const customerScope = Object.keys(f).length === 0 ? {} : { managers: { some: { id: userId } } };
            return prisma.customer.findMany({ where: { AND: [customerScope as any, { name: { contains: q } }] }, take: 10, select: { id: true, name: true, code: true } });
        }
        case 'PROJECT': {
            const f = getRes('PROJECTS');
            return f ? (prisma as any).project.findMany({ where: { AND: [f as any, { OR: [{ name: { contains: q } }, { code: { contains: q } }] }] }, take: 10, select: { id: true, name: true, code: true } }) : [];
        }
        case 'CONTRACT': {
            const f = getRes('CONTRACTS');
            return f ? prisma.contract.findMany({ where: { AND: [f as any, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'QUOTE': {
            const f = getRes('QUOTES');
            return f ? prisma.quote.findMany({ where: { AND: [f as any, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'HANDOVER': {
            const f = getRes('HANDOVERS');
            return f ? prisma.handover.findMany({ where: { AND: [f as any, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'PAYMENT_REQ': {
            const f = getRes('PAYMENTS');
            return f ? prisma.paymentRequest.findMany({ where: { AND: [f as any, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'DISPATCH': {
            const f = getRes('DISPATCHES');
            return f ? prisma.dispatch.findMany({ where: { AND: [f as any, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'SALES_ORDER': {
            const f = getRes('SALES_ORDERS');
            return f ? prisma.salesOrder.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        case 'SALES_INVOICE': {
            const f = getRes('SALES_INVOICES');
            return f ? prisma.salesInvoice.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        case 'SALES_ESTIMATE': {
            const f = getRes('SALES_ESTIMATES');
            return f ? prisma.salesEstimate.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        case 'SALES_PAYMENT': {
            const f = getRes('SALES_PAYMENTS');
            return f ? prisma.salesPayment.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        case 'LEAD': {
            const f = getRes('LEADS');
            if (!f) return [];
            const leadScope = Object.keys(f).length === 0 ? {} : {
                OR: [
                    { creatorId: userId },
                    { assignedToId: userId },
                    { assignees: { some: { userId } } }
                ]
            };
            return prisma.lead.findMany({ where: { AND: [leadScope as any, { OR: [{ code: { contains: q } }, { name: { contains: q } }] }] }, take: 10, select: { id: true, name: true, code: true } });
        }
        case 'APPENDIX': {
            const f = getRes('CONTRACTS');
            return f ? prisma.contractAppendix.findMany({ where: { AND: [{ contract: f as any }, { title: { contains: q } }] }, take: 10, select: { id: true, title: true } }) : [];
        }
        case 'SUPPLIER': {
            const f = getRes('SUPPLIERS');
            if (!f) return [];
            const supplierScope = Object.keys(f).length === 0 ? {} : {
                OR: [
                    { orders: { some: { creatorId: userId } } },
                    { bills: { some: { creatorId: userId } } },
                    { payments: { some: { creatorId: userId } } }
                ]
            };
            return prisma.supplier.findMany({ where: { AND: [supplierScope as any, { OR: [{ code: { contains: q } }, { name: { contains: q } }, { shortName: { contains: q } }] }] }, take: 10, select: { id: true, name: true, code: true } });
        }
        case 'EXPENSE': {
            const f = getRes('SALES_EXPENSES');
            return f ? prisma.expense.findMany({ where: { AND: [f as any, { OR: [{ code: { contains: q } }, { description: { contains: q } }] }] }, take: 10, select: { id: true, description: true, code: true } }) : [];
        }
        case 'PURCHASE_ORDER': {
            const f = getRes('PURCHASE_ORDERS');
            return f ? prisma.purchaseOrder.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        case 'PURCHASE_BILL': {
            const f = getRes('PURCHASE_BILLS');
            return f ? prisma.purchaseBill.findMany({ where: { AND: [f as any, { OR: [{ code: { contains: q } }, { supplierInvoice: { contains: q } }] }] }, take: 10, select: { id: true, code: true, supplierInvoice: true } }) : [];
        }
        case 'PURCHASE_PAYMENT': {
            const f = getRes('PURCHASE_PAYMENTS');
            return f ? prisma.purchasePayment.findMany({ where: { AND: [f as any, { code: { contains: q } }] }, take: 10, select: { id: true, code: true } }) : [];
        }
        default:
            return [];
    }
}

// KPI Logging Server Utility
export async function logActivity(taskId: string, _userId: string, action: string, details?: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') return;
    await prisma.taskActivityLog.create({
        data: {
            taskId,
            userId: session.user.id,
            action,
            details
        }
    });
}

// Clone Task Utility
export async function cloneTask(taskId: string, _userId?: string, keepAssignees: boolean = true) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') {
        throw new Error("Unauthorized");
    }
    const actorId = session.user.id;

    const original = await prisma.task.findUnique({
        where: { id: taskId },
        include: {
            assignees: true,
            observers: true,
            checklists: true,
        }
    });

    if (!original) throw new Error("Task not found");
    await verifyActionOwnership('TASKS', 'EDIT', original.creatorId, [...original.assignees.map((a: any) => a.userId), ...original.observers.map((o: any) => o.userId)]);

    const { id, createdAt, updatedAt, status, completedById, completedAt, ...baseData } = original;

    const cloned = await prisma.task.create({
        data: {
            ...baseData,
            title: baseData.title + ' (Copy)',
            creatorId: actorId, // The authenticated user cloning becomes the new creator
            status: 'TODO',
            assignees: keepAssignees ? {
                create: original.assignees.map(a => ({ userId: a.userId }))
            } : undefined,
            observers: keepAssignees ? {
                create: original.observers.map(o => ({ userId: o.userId }))
            } : {
                create: [{ userId: actorId }] // Default to the person cloning as observer
            },
            checklists: {
                create: original.checklists.map(c => ({
                    title: c.title,
                    isCompleted: false
                }))
            }
        }
    });

    await prisma.taskActivityLog.create({
        data: { taskId: cloned.id, userId: actorId, action: 'CREATED_TASK', details: JSON.stringify({ summary: 'Cloned from an existing task' }) }
    });
    await prisma.taskActivityLog.create({
        data: { taskId: original.id, userId: actorId, action: 'CLONED_TASK', details: JSON.stringify({ cloneId: cloned.id }) }
    });

    revalidatePath('/tasks');
    return cloned;
}

export async function sendTaskEmail(taskId: string, to: string, subject: string, htmlBody: string) {
    try {
        const staffUser = await requireStaffSession(false);
        if (!staffUser) {
            return { success: false, error: "Unauthorized" };
        }

        const task = await prisma.task.findUnique({
            where: { id: taskId },
            include: { customer: true, assignees: { include: { user: { select: SAFE_USER_SELECT } } }, observers: true }
        });

        if (!task) {
            return { success: false, error: "Không tìm thấy công việc." };
        }

        await verifyViewOwnership(
            'TASKS',
            task.creatorId,
            [...task.assignees.map((a: any) => a.userId), ...task.observers.map((o: any) => o.userId)]
        );

        const res = await sendEmailWithTracking({
            to,
            subject,
            htmlBody,
            senderId: staffUser.id,
            customerId: task.customerId || undefined,
            taskId
        });

        if (res.success) {
            await logActivity(
                taskId,
                staffUser.id,
                'GỬI_EMAIL',
                JSON.stringify({ summary: `Đã gửi Email thông báo Công việc đến ${to}` })
            );
        }

        return res;
    } catch (error: any) {
        console.error("Lỗi khi gửi email công việc:", error);
        return { success: false, error: error.message };
    }
}

// ------ TIMESHEET ENGINE ACTIONS ------

export async function startTaskTimer(taskId: string) {
    const staffUser = await requireStaffSession();
    const userId = staffUser.id;

    const task = await prisma.task.findUnique({
        where: { id: taskId },
        include: { assignees: true, observers: true }
    });
    if (!task) throw new Error("Thẻ công việc không tồn tại");

    await verifyViewOwnership(
        'TASKS',
        task.creatorId,
        [...task.assignees.map((a: any) => a.userId), ...task.observers.map((o: any) => o.userId)]
    );

    if (task.status === 'CANCELLED') {
        throw new Error("Không thể đếm giờ cho công việc đã bị hủy.");
    }
    if (task.status === 'DONE') {
        throw new Error("Không thể đếm giờ cho công việc đã hoàn thành.");
    }

    // Check if user has any active timer globally
    const activeLog = await prisma.taskTimeLog.findFirst({
        where: { userId, endTime: null }
    });
    if (activeLog) {
        throw new Error("Bạn đang có một công việc khác đang đếm giờ. Vui lòng dừng công việc cũ trước.");
    }

    const log = await prisma.taskTimeLog.create({
        data: {
            taskId,
            userId,
            startTime: new Date()
        }
    });

    // Auto update task to IN_PROGRESS if it's currently TODO
    if (task.status === 'TODO') {
        await prisma.task.update({
            where: { id: taskId },
            data: { status: 'IN_PROGRESS' }
        });
    }

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath('/tasks');
    return log;
}

export async function stopTaskTimer(taskId: string) {
    const staffUser = await requireStaffSession();
    const userId = staffUser.id;

    const activeLog = await prisma.taskTimeLog.findFirst({
        where: { taskId, userId, endTime: null }
    });

    if (!activeLog) {
        throw new Error("Không có phiên đếm giờ nào cho công việc này đang chạy trên hệ thống.");
    }

    const endTime = new Date();
    const durationSec = Math.floor((endTime.getTime() - activeLog.startTime.getTime()) / 1000);

    const log = await prisma.taskTimeLog.update({
        where: { id: activeLog.id },
        data: {
            endTime,
            durationSec
        }
    });

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath('/tasks');
    return log;
}

export async function toggleTaskReminders(taskId: string, mute: boolean) {
    const staffUser = await requireStaffSession();
    const userId = staffUser.id;
    const role = staffUser.role;
    const permissions = ((staffUser as any).permissions as string[]) || [];

    const task = await prisma.task.findUnique({
        where: { id: taskId },
        include: {
            assignees: { select: { userId: true } },
        },
    });

    if (!task) {
        throw new Error('Không tìm thấy công việc.');
    }

    const isAdmin = role === 'ADMIN' || permissions.includes('ADMIN');
    const isAssignee = task.assignees.some((a) => a.userId === userId);
    const isCreator = task.creatorId === userId;
    const hasEditPerm = permissions.includes('TASKS_EDIT');

    if (!isAdmin && !isAssignee && !isCreator && !hasEditPerm) {
        throw new Error('Chỉ người phụ trách, người quản lý công việc hoặc quản trị viên mới có thể thay đổi cài đặt nhắc nhở.');
    }

    const updated = await (prisma.task as any).update({
        where: { id: taskId },
        data: { muteReminders: Boolean(mute) },
    });

    await logActivity(
        taskId,
        userId,
        mute ? 'REMINDERS_MUTED' : 'REMINDERS_UNMUTED',
        mute ? 'Đã chọn ngừng nhắc nhở tự động cho công việc này' : 'Đã bật lại nhắc nhở tự động cho công việc này'
    );

    revalidatePath(`/tasks/${taskId}`);
    revalidatePath('/tasks');
    return { success: true, muteReminders: updated.muteReminders };
}
