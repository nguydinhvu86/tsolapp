'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaffSession } from '@/lib/permissions';
import {
    PortalSupportStatus,
    SUPPORT_STATUS_META,
    parsePortalSupportNote,
    serializePortalSupportNote,
    isManagementUser,
} from '@/lib/portal-support';
import { sendEmailWithTracking } from '@/lib/mailer';

const ALLOWED_STATUSES = new Set<PortalSupportStatus>(['RECEIVED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);

export async function updatePortalSupportTicketAction(input: {
    noteId: string;
    status: PortalSupportStatus;
    replyMessage?: string;
    notifyByEmail?: boolean;
    ccManagers?: boolean;
    customCcEmails?: string[];
}) {
    try {
        await requireStaffSession();
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
        }

        const status: PortalSupportStatus = ALLOWED_STATUSES.has(input.status) ? input.status : 'IN_PROGRESS';
        const replyMessage = (input.replyMessage || '').trim().slice(0, 2000);

        const note = await prisma.customerNote.findUnique({
            where: { id: input.noteId },
            include: {
                customer: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        managers: { select: { id: true, name: true, email: true } },
                    },
                },
            },
        });

        if (!note) {
            return { success: false, error: 'Không tìm thấy yêu cầu này.' };
        }

        const parsed = parsePortalSupportNote(note.content, note.id, note.createdAt.toISOString());
        if (!parsed) {
            return { success: false, error: 'Dữ liệu yêu cầu không hợp lệ.' };
        }

        const staffName = session.user.name || session.user.email || 'Nhân viên hỗ trợ';
        const nowIso = new Date().toISOString();

        const nextReplies = [...parsed.replies];
        if (replyMessage) {
            nextReplies.push({
                id: `staff-${Date.now()}`,
                authorName: staffName,
                authorRole: 'STAFF',
                message: replyMessage,
                createdAt: nowIso,
            });
        }

        const updatedPayload = {
            ...parsed,
            status,
            updatedAt: nowIso,
            assignedToUserId: parsed.assignedToUserId || session.user.id,
            assignedToName: parsed.assignedToName || staffName,
            replies: nextReplies,
        };

        await prisma.customerNote.update({
            where: { id: note.id },
            data: {
                content: serializePortalSupportNote(updatedPayload),
            },
        });

        // Sync linked ERP Task status automatically
        if (parsed.taskId) {
            const mappedTaskStatus =
                status === 'RECEIVED' ? 'TODO' : status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'DONE';
            await prisma.task
                .update({
                    where: { id: parsed.taskId },
                    data: {
                        status: mappedTaskStatus,
                        ...(mappedTaskStatus === 'DONE' ? { completedById: session.user.id } : {}),
                    },
                })
                .catch(() => {});
        }

        // Resolve CC manager emails if requested
        let ccEmailList: string[] = [];
        if (input.notifyByEmail && input.ccManagers !== false) {
            if (Array.isArray(input.customCcEmails) && input.customCcEmails.length > 0) {
                ccEmailList = input.customCcEmails.map((e) => e.trim()).filter(Boolean);
            } else {
                const allStaff = await prisma.user.findMany({
                    select: {
                        id: true,
                        email: true,
                        role: true,
                        permissionGroup: { select: { name: true } },
                    },
                });
                const ccSet = new Set<string>();
                note.customer.managers.forEach((m) => {
                    if (m.email) ccSet.add(m.email);
                });
                allStaff.forEach((u) => {
                    if (u.email && isManagementUser(u)) {
                        ccSet.add(u.email);
                    }
                });
                // Exclude customer's own email from CC if identical
                if (note.customer.email) {
                    ccSet.delete(note.customer.email);
                }
                ccEmailList = Array.from(ccSet);
            }
        }

        // Best-effort email notification to customer + CC managers
        let emailSent = false;
        if (input.notifyByEmail && note.customer.email && replyMessage) {
            try {
                const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || ''}/portal/support`;
                const html = `
                    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a; max-width: 600px;">
                        <h2 style="color: #059669; margin-bottom: 8px;">Phản hồi yêu cầu hỗ trợ [${parsed.ticketCode}]</h2>
                        <p>Kính gửi <strong>${note.customer.name}</strong>,</p>
                        <p>Yêu cầu <strong>"${parsed.subject}"</strong> của Quý khách đã được cập nhật trạng thái: <strong>${SUPPORT_STATUS_META[status].label}</strong>.</p>
                        <div style="background: #f8fafc; border-left: 4px solid #059669; padding: 12px 16px; margin: 16px 0; border-radius: 6px;">
                            <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748b;"><strong>${staffName}</strong> phản hồi:</p>
                            <p style="margin: 0; white-space: pre-line;">${replyMessage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
                        </div>
                        <p style="font-size: 13px; color: #475569;">Quý khách có thể theo dõi và phản hồi trực tiếp trên <a href="${portalUrl}" style="color: #059669; font-weight: bold;">Cổng Khách Hàng (Client Portal)</a>.</p>
                    </div>
                `;
                await sendEmailWithTracking({
                    to: note.customer.email,
                    cc: ccEmailList.length > 0 ? ccEmailList : undefined,
                    subject: `[${parsed.ticketCode}] Phản hồi yêu cầu: ${parsed.subject}`,
                    htmlBody: html,
                    senderId: session.user.id,
                    customerId: note.customer.id,
                    taskId: parsed.taskId || undefined,
                });
                emailSent = true;
            } catch (mailErr) {
                console.warn('Cảnh báo không gửi được email phản hồi hỗ trợ:', mailErr);
            }
        }

        // Record CRM Activity Log
        await prisma.customerActivityLog
            .create({
                data: {
                    customerId: note.customer.id,
                    userId: session.user.id,
                    action: 'XU_LY_YEU_CAU_PORTAL',
                    details: `[${parsed.ticketCode}] Trạng thái: ${SUPPORT_STATUS_META[status].label}${replyMessage ? ` — Phản hồi: ${replyMessage.slice(0, 120)}` : ''}${emailSent ? ` (Email KH${ccEmailList.length ? ` + CC ${ccEmailList.length} QL` : ''})` : ''}`,
                },
            })
            .catch(() => {});

        revalidatePath('/customers/support');
        revalidatePath('/portal/support');
        revalidatePath('/tasks');
        revalidatePath(`/customers/${note.customer.id}`);

        return { success: true, emailSent, ccCount: emailSent ? ccEmailList.length : 0 };
    } catch (err: any) {
        console.error('Lỗi updatePortalSupportTicketAction:', err);
        return { success: false, error: err?.message || 'Không thể cập nhật yêu cầu.' };
    }
}
