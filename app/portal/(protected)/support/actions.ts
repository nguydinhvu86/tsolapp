'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { dispatchManyNotifications } from '@/lib/notifications-internal';
import {
    PortalSupportType,
    SUPPORT_TYPE_LABELS,
    DEPARTMENT_PERMISSIONS_BY_TYPE,
    generatePortalTicketCode,
    serializePortalSupportNote,
    parseUserPermissionArray,
    parsePortalSupportNote,
    isManagementUser,
} from '@/lib/portal-support';

const ALLOWED_TYPES = new Set<PortalSupportType>(['RMA', 'BILLING', 'QUOTE', 'TECHNICAL', 'OTHER']);

export async function submitPortalSupportRequestAction(input: {
    type: string;
    subject: string;
    reference?: string;
    contactPhone?: string;
    message: string;
    assignedUserId?: string;
}) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role !== 'CUSTOMER') {
            return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
        }

        const type: PortalSupportType = ALLOWED_TYPES.has(input.type as PortalSupportType)
            ? (input.type as PortalSupportType)
            : 'OTHER';
        const subject = (input.subject || '').trim().slice(0, 160);
        const reference = (input.reference || '').trim().slice(0, 100);
        const contactPhone = (input.contactPhone || '').trim().slice(0, 30);
        const message = (input.message || '').trim().slice(0, 2000);
        const requestedAssigneeId = (input.assignedUserId || '').trim();

        if (!subject || !message) {
            return { success: false, error: 'Vui lòng nhập tiêu đề và nội dung yêu cầu.' };
        }

        const [customer, allStaff] = await Promise.all([
            prisma.customer.findUnique({
                where: { id: session.user.id },
                include: {
                    managers: { select: { id: true, name: true, email: true } },
                },
            }),
            prisma.user.findMany({
                select: {
                    id: true,
                    name: true,
                    email: true,
                    role: true,
                    permissions: true,
                    permissionGroup: { select: { name: true, permissions: true } },
                },
            }),
        ]);

        if (!customer) {
            return { success: false, error: 'Không tìm thấy thông tin khách hàng.' };
        }

        const managerIdSet = new Set(customer.managers.map((m) => m.id));
        const targetPerms = DEPARTMENT_PERMISSIONS_BY_TYPE[type] || DEPARTMENT_PERMISSIONS_BY_TYPE.OTHER;

        // Identify eligible staff for this category & management CC users
        const eligibleStaff = allStaff.filter((staff) => {
            if (staff.role === 'ADMIN' || managerIdSet.has(staff.id) || isManagementUser(staff)) {
                return true;
            }
            const userPerms = new Set<string>([
                ...parseUserPermissionArray(staff.permissions),
                ...parseUserPermissionArray(staff.permissionGroup?.permissions),
            ]);
            return targetPerms.some((perm) => userPerms.has(perm));
        });

        const managementUsers = allStaff.filter(
            (staff) => isManagementUser(staff) || managerIdSet.has(staff.id)
        );

        // Validate customer-selected staff member if provided
        const selectedStaff = requestedAssigneeId
            ? eligibleStaff.find((s) => s.id === requestedAssigneeId) || null
            : null;

        // Primary Assignee(s) on the created Task
        let taskAssigneeIds: string[] = [];
        let assignedToUserId: string | null = null;
        let assignedToName: string | null = null;

        if (selectedStaff) {
            taskAssigneeIds = [selectedStaff.id];
            assignedToUserId = selectedStaff.id;
            assignedToName = selectedStaff.name || selectedStaff.email;
        } else if (customer.managers.length > 0) {
            taskAssigneeIds = customer.managers.map((m) => m.id);
            assignedToUserId = customer.managers[0].id;
            assignedToName = customer.managers[0].name || customer.managers[0].email;
        } else if (eligibleStaff.length > 0) {
            taskAssigneeIds = eligibleStaff.slice(0, 3).map((s) => s.id);
            assignedToUserId = eligibleStaff[0].id;
            assignedToName = eligibleStaff[0].name || eligibleStaff[0].email;
        } else if (allStaff.length > 0) {
            taskAssigneeIds = [allStaff[0].id];
            assignedToUserId = allStaff[0].id;
            assignedToName = allStaff[0].name || allStaff[0].email;
        }

        const assigneeIdSet = new Set(taskAssigneeIds);

        // Ban Quản Lý (CC Observers on Task & CC Notifications)
        const ccManagementList = managementUsers.filter((u) => !assigneeIdSet.has(u.id));
        const ccManagerIds = ccManagementList.map((u) => u.id);
        const ccManagerNames = ccManagementList.map((u) => u.name || u.email);

        const ownerUserId = assignedToUserId || allStaff.find((u) => u.role === 'ADMIN')?.id || allStaff[0]?.id;
        if (!ownerUserId) {
            return { success: false, error: 'Hệ thống chưa cấu hình nhân sự tiếp nhận.' };
        }

        const ticketCode = generatePortalTicketCode();
        const typeLabel = SUPPORT_TYPE_LABELS[type];
        const nowIso = new Date().toISOString();

        // Step 1: Automatically create an actionable ERP Task assigned to selected staff + CC Ban Quản Lý as observers
        let createdTaskId: string | null = null;
        try {
            const dueDate = new Date();
            dueDate.setDate(dueDate.getDate() + (type === 'RMA' ? 2 : 1));

            const taskDescription = [
                `Mã yêu cầu Portal: ${ticketCode}`,
                `Khách hàng: ${customer.name}${customer.code ? ` (${customer.code})` : ''}`,
                `Phân loại: ${typeLabel}`,
                assignedToName ? `Nhân viên được giao xử lý: ${assignedToName}` : null,
                ccManagerNames.length > 0 ? `CC Ban quản lý theo dõi: ${ccManagerNames.join(', ')}` : null,
                reference ? `Mã tham chiếu (Serial / Chứng từ): ${reference}` : null,
                `SĐT liên hệ: ${contactPhone || customer.phone || 'Chưa cập nhật'}`,
                '',
                'Nội dung khách hàng gửi:',
                message,
            ]
                .filter((line) => line !== null)
                .join('\n');

            const task = await prisma.task.create({
                data: {
                    title: `[Portal ${ticketCode} - ${typeLabel}] ${subject} (${customer.name})`,
                    description: taskDescription,
                    status: 'TODO',
                    priority: type === 'RMA' || type === 'BILLING' ? 'HIGH' : 'MEDIUM',
                    dueDate,
                    isPublic: true,
                    tags: `PORTAL,${type},${ticketCode}`,
                    customerId: customer.id,
                    creatorId: ownerUserId,
                    assignees: {
                        create: taskAssigneeIds.map((uid) => ({ userId: uid })),
                    },
                    ...(ccManagerIds.length > 0
                        ? {
                              observers: {
                                  create: ccManagerIds.map((uid) => ({ userId: uid })),
                              },
                          }
                        : {}),
                },
                select: { id: true },
            });
            createdTaskId = task.id;
        } catch (taskErr) {
            console.warn('Cảnh báo không thể tự động tạo Task cho yêu cầu Portal:', taskErr);
        }

        // Step 2: Persist structured Portal Support ticket in CustomerNote
        const createdNote = await prisma.customerNote.create({
            data: {
                customerId: customer.id,
                userId: ownerUserId,
                content: serializePortalSupportNote({
                    ticketCode,
                    type,
                    subject,
                    reference: reference || null,
                    contactPhone: contactPhone || customer.phone || null,
                    message,
                    status: 'RECEIVED',
                    taskId: createdTaskId,
                    submittedAt: nowIso,
                    updatedAt: nowIso,
                    assignedToUserId,
                    assignedToName,
                    ccManagerIds,
                    ccManagerNames,
                    replies: [],
                }),
            },
            select: { id: true },
        });

        // Step 3: Record CRM Activity Log
        await prisma.customerActivityLog
            .create({
                data: {
                    customerId: customer.id,
                    userId: ownerUserId,
                    action: 'YEU_CAU_PORTAL',
                    details: `[${ticketCode}] ${typeLabel}: ${subject} — Giao: ${assignedToName || 'Bộ phận'}${ccManagerNames.length > 0 ? ` (CC: ${ccManagerNames.join(', ')})` : ''}`,
                },
            })
            .catch(() => {});

        // Step 4: Dispatch REAL-TIME Notifications (DB + Pusher Toast/Sound + Web Push)
        const notifLink = `/customers/support?ticket=${createdNote.id}`;
        const notifications: { userId: string; title: string; message: string; type: string; link: string }[] = [];

        // 4a. Direct assignment alerts to primary assignee(s)
        for (const uid of taskAssigneeIds) {
            notifications.push({
                userId: uid,
                title: `[Giao xử lý • Portal ${ticketCode}] ${typeLabel} — ${customer.name}`,
                message: `Khách hàng chọn bạn hỗ trợ: "${subject}"${reference ? ` (${reference})` : ''}. Công việc đã được tạo tự động.`,
                type: type === 'RMA' ? 'WARNING' : 'INFO',
                link: notifLink,
            });
        }

        // 4b. CC alerts to Ban Quản Lý
        for (const uid of ccManagerIds) {
            notifications.push({
                userId: uid,
                title: `[CC Quản lý • Portal ${ticketCode}] ${typeLabel} — ${customer.name}`,
                message: `Giao xử lý: ${assignedToName || 'Bộ phận'}. Nội dung: "${subject}"${reference ? ` (${reference})` : ''}`,
                type: 'INFO',
                link: notifLink,
            });
        }

        // 4c. If auto-assign (customer didn't pick specific person), also notify remaining eligible department staff
        if (!selectedStaff) {
            const alreadyNotified = new Set([...taskAssigneeIds, ...ccManagerIds]);
            for (const staff of eligibleStaff) {
                if (!alreadyNotified.has(staff.id)) {
                    notifications.push({
                        userId: staff.id,
                        title: `[Portal ${ticketCode}] ${typeLabel} — ${customer.name}`,
                        message: `${subject}${reference ? ` (${reference})` : ''}: ${message.slice(0, 140)}`,
                        type: type === 'RMA' ? 'WARNING' : 'INFO',
                        link: notifLink,
                    });
                }
            }
        }

        await dispatchManyNotifications(notifications);

        revalidatePath('/portal/support');
        revalidatePath('/customers/support');
        revalidatePath('/tasks');
        revalidatePath(`/customers/${customer.id}`);

        return {
            success: true,
            ticketCode,
            assignedToName,
            ccCount: ccManagerIds.length,
            notifiedCount: notifications.length,
        };
    } catch (err: any) {
        console.error('Lỗi submitPortalSupportRequestAction:', err);
        return { success: false, error: 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại.' };
    }
}

export async function addCustomerSupportFollowupAction(noteId: string, replyText: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role !== 'CUSTOMER') {
            return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
        }
        const cleanReply = (replyText || '').trim().slice(0, 1500);
        if (!cleanReply) return { success: false, error: 'Vui lòng nhập nội dung phản hồi.' };

        const note = await prisma.customerNote.findFirst({
            where: { id: noteId, customerId: session.user.id },
            include: {
                customer: {
                    select: {
                        id: true,
                        name: true,
                        managers: { select: { id: true } },
                    },
                },
            },
        });

        if (!note) return { success: false, error: 'Không tìm thấy yêu cầu hỗ trợ.' };
        const parsed = parsePortalSupportNote(note.content, note.id, note.createdAt.toISOString());
        if (!parsed) return { success: false, error: 'Dữ liệu yêu cầu không hợp lệ.' };

        const nowIso = new Date().toISOString();
        const updatedPayload = {
            ...parsed,
            status: parsed.status === 'CLOSED' ? ('IN_PROGRESS' as const) : parsed.status,
            updatedAt: nowIso,
            replies: [
                ...parsed.replies,
                {
                    id: `cus-${Date.now()}`,
                    authorName: note.customer.name,
                    authorRole: 'CUSTOMER' as const,
                    message: cleanReply,
                    createdAt: nowIso,
                },
            ],
        };

        await prisma.customerNote.update({
            where: { id: note.id },
            data: { content: serializePortalSupportNote(updatedPayload) },
        });

        const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
        const targetIds = Array.from(
            new Set([
                ...(parsed.assignedToUserId ? [parsed.assignedToUserId] : []),
                ...(parsed.ccManagerIds || []),
                note.userId,
                ...note.customer.managers.map((m) => m.id),
                ...admins.map((a) => a.id),
            ])
        );

        await dispatchManyNotifications(
            targetIds.map((uid) => ({
                userId: uid,
                title: `[Portal ${parsed.ticketCode}] Khách hàng phản hồi thêm`,
                message: `${note.customer.name}: ${cleanReply.slice(0, 150)}`,
                type: 'INFO',
                link: `/customers/support?ticket=${note.id}`,
            }))
        );

        revalidatePath('/portal/support');
        revalidatePath('/customers/support');
        revalidatePath(`/customers/${note.customer.id}`);
        return { success: true };
    } catch (err: any) {
        console.error('Lỗi addCustomerSupportFollowupAction:', err);
        return { success: false, error: 'Không thể gửi phản hồi.' };
    }
}
