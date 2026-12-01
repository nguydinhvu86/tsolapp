'use server';

import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from "@/lib/authOptions";
import { buildViewFilter, verifyActionPermission, verifyActionOwnership, requireStaffSession } from '@/lib/permissions';
import { SAFE_USER_SELECT } from '@/lib/prisma-safe';
import { escapeHtml } from '@/lib/sanitize';
import { sendEmailWithTracking } from '@/lib/mailer';
import { sendWebPushNotification } from '@/lib/notifications/webPush';

async function verifyLeadAccess(leadId: string) {
    const staffUser = await requireStaffSession();
    const lead = await prisma.lead.findUnique({
        where: { id: leadId },
        include: {
            customer: true,
            assignedTo: { select: SAFE_USER_SELECT },
            assignees: { select: { userId: true } }
        }
    });
    if (!lead) throw new Error('Không tìm thấy cơ hội bán hàng');

    const perms = ((staffUser as any).permissions as string[]) || [];
    const canViewAll =
        staffUser.role === 'ADMIN' ||
        staffUser.role === 'MANAGER' ||
        perms.includes('ADMIN') ||
        perms.includes('LEADS_VIEW_ALL') ||
        perms.includes('CUSTOMERS_VIEW_ALL');

    if (!canViewAll) {
        const isRelated =
            lead.creatorId === staffUser.id ||
            lead.assignedToId === staffUser.id ||
            lead.assignees.some((a) => a.userId === staffUser.id);
        if (!isRelated) {
            throw new Error('Forbidden: Bạn không có quyền truy cập cơ hội bán hàng này');
        }
    }

    return { staffUser, lead };
}

// 1. Get List of Leads
export async function getLeads(employeeId?: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error('Unauthorized');

    const permissions = session.user.permissions as string[] || [];
    const viewAll = permissions.includes('CUSTOMERS_VIEW_ALL');
    const isAdminOrManager = session.user.role === 'ADMIN' || session.user.role === 'MANAGER' || viewAll;
    let effectiveEmployeeId: string | undefined = undefined;

    if (!isAdminOrManager) {
        effectiveEmployeeId = session.user.id;
    } else if (employeeId) {
        effectiveEmployeeId = employeeId;
    }

    const whereClause = effectiveEmployeeId ? {
        OR: [
            { creatorId: effectiveEmployeeId },
            { assignedToId: effectiveEmployeeId },
            { assignees: { some: { userId: effectiveEmployeeId } } }
        ]
    } : {};

    try {
        const leads = await prisma.lead.findMany({
            where: whereClause,
            include: {
                assignedTo: { select: { id: true, name: true, avatar: true } },
                assignees: { include: { user: { select: { name: true, avatar: true } } } } as any,
                customer: { select: { id: true, name: true, email: true, phone: true } }
            },
            orderBy: {
                updatedAt: 'desc'
            }
        });
        return leads;
    } catch (error) {
        console.error('Error fetching leads:', error);
        throw new Error('Không thể tải dữ liệu Cơ hội bán hàng');
    }
}

// 2. Get Single Lead by ID
export async function getLeadById(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');

    const permissions = session.user.permissions as string[] || [];
    const viewAll = permissions.includes('CUSTOMERS_VIEW_ALL');
    const isAdminOrManager = session.user.role === 'ADMIN' || session.user.role === 'MANAGER' || viewAll;
    const authFilter = !isAdminOrManager ? {
        OR: [
            { creatorId: session.user.id },
            { assignedToId: session.user.id },
            { assignees: { some: { userId: session.user.id } } }
        ]
    } : {};

    try {
        const lead = await prisma.lead.findFirst({
            where: { id, ...authFilter },
            include: {
                assignedTo: { select: { id: true, name: true, avatar: true } },
                assignees: { include: { user: { select: { name: true, avatar: true } } } } as any,
                customer: { select: { id: true, name: true, phone: true, email: true } },
                activityLogs: {
                    include: {
                        user: { select: { id: true, name: true, avatar: true } }
                    },
                    orderBy: { createdAt: 'desc' }
                },
                leadNotes: {
                    include: {
                        user: { select: { id: true, name: true, avatar: true } }
                    },
                    orderBy: { createdAt: 'desc' }
                },
                tasks: {
                    include: {
                        assignees: {
                            include: { user: { select: { name: true, avatar: true } } }
                        },
                        observers: {
                            include: { user: { select: { name: true, avatar: true } } }
                        }
                    },
                    orderBy: {
                        createdAt: 'desc'
                    }
                },
                salesEstimates: {
                    include: {
                        creator: { select: { name: true, avatar: true } }
                    },
                    orderBy: {
                        createdAt: 'desc'
                    }
                },
                comments: {
                    include: {
                        user: { select: { id: true, name: true, avatar: true, email: true } },
                        reactions: { include: { user: { select: { id: true, name: true, email: true } } } }
                    },
                    orderBy: { createdAt: 'desc' }
                },
                EmailLog: {
                    include: {
                        sender: { select: { name: true } },
                        trackingEvents: {
                            orderBy: { createdAt: 'desc' },
                            take: 30
                        }
                    },
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!lead) throw new Error('Lead not found');

        return lead;
    } catch (error: any) {
        console.error('Error fetching lead details:', error);
        throw new Error(error.message || 'Không thể tải chi tiết Cơ hội bán hàng');
    }
}

// 3. Create Lead
export async function createLead(data: {
    // ... args
    name: string;
    company?: string | null;
    contactName?: string | null;
    email?: string | null;
    phone?: string | null;
    customerId?: string | null;
    source?: string | null;
    status: string;
    estimatedValue?: number | null;
    expectedCloseDate?: Date | null;
    notes?: string | null;
    assignedToId?: string | null;
}) {
    const user = await verifyActionPermission('CUSTOMERS_CREATE');
    const uId = user ? (user as any).id : 'system';

    if (data.email) data.email = data.email.trim();
    if (!data.email) data.email = null;

    try {
        // Generate a code LEAD-YYYYMM-001
        const date = new Date();
        const yy = String(date.getFullYear()).slice(2);
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const prefix = `LEAD-${yy}${mm}-`;

        // Run in transaction to get safe code
        const result = await prisma.$transaction(async (tx) => {
            const lastLead = await tx.lead.findFirst({
                where: { code: { startsWith: prefix } },
                orderBy: { code: 'desc' }
            });

            let nextSequence = '0001';
            if (lastLead && lastLead.code) {
                const parts = lastLead.code.split('-');
                if (parts.length === 3) {
                    const lastNumber = parseInt(parts[2], 10);
                    if (!isNaN(lastNumber)) {
                        nextSequence = String(lastNumber + 1).padStart(4, '0');
                    }
                }
            }
            const finalCode = `${prefix}${nextSequence}`;

            let sourceId: string | null = null;
            if (data.source && data.source.trim() !== '') {
                const sourceName = data.source.trim();
                const leadSource = await tx.leadSource.upsert({
                    where: { name: sourceName },
                    update: {},
                    create: { name: sourceName }
                });
                sourceId = leadSource.id;
            }

            const newLead = await tx.lead.create({
                data: {
                    code: finalCode,
                    name: data.name,
                    company: data.company,
                    contactName: data.contactName,
                    email: data.email,
                    phone: data.phone,
                    customerId: data.customerId,
                    source: data.source, // Keep text version for backward compatibility
                    sourceId: sourceId,
                    status: data.status,
                    estimatedValue: data.estimatedValue,
                    expectedCloseDate: data.expectedCloseDate,
                    notes: data.notes,
                    assignedToId: data.assignedToId || uId,
                    creatorId: uId,
                }
            });

            // Tao LeadAssignee ban dau
            if (newLead.assignedToId) {
                await tx.leadAssignee.create({
                    data: {
                        leadId: newLead.id,
                        userId: newLead.assignedToId
                    }
                });
            }

            // Tao Activity Log
            await tx.leadActivityLog.create({
                data: {
                    leadId: newLead.id,
                    userId: uId,
                    action: "TẠO_MỚI",
                    details: `Tạo cơ hội bán hàng mới: ${newLead.code}`
                }
            });

            return newLead;
        });

        // Tự động tính điểm tiềm năng cho Lead mới
        try {
            const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
            await calculateLeadScore(result.id);
        } catch (e) {
            console.error('Lỗi tính điểm lead sau khi tạo:', e);
        }

        // Send push notification to assigned user
        if (result.assignedToId && result.assignedToId !== uId) {
            sendWebPushNotification(result.assignedToId, {
                title: 'Cơ hội bán hàng mới được giao',
                body: `Bạn vừa được giao quản lý cơ hội: ${result.name}`,
                url: `/sales/leads/${result.id}`
            });
        }

        return result;
    } catch (error: any) {
        if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
            throw new Error(`Cảnh báo: Email "${data.email}" đã tồn tại trong hệ thống.`);
        }
        console.error('Error creating lead:', error);
        throw new Error('Không thể tạo Cơ hội bán hàng');
    }
}

// 4. Update Lead
export async function updateLead(id: string, data: any) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error('Unauthorized');

    const oldLead = await prisma.lead.findUnique({ where: { id }, include: { assignees: true } });
    if (!oldLead) throw new Error("Not found");
    const managers = [];
    if (oldLead.assignedToId) managers.push(oldLead.assignedToId);
    if (oldLead.assignees) oldLead.assignees.forEach(a => managers.push(a.userId));
    
    await verifyActionOwnership('CUSTOMERS', 'EDIT', oldLead.creatorId || '', managers);

    if (data.email) data.email = data.email.trim();
    if (!data.email) data.email = null;

    try {
        let sourceId: string | null = null;
        if (data.source && data.source.trim() !== '') {
            const sourceName = data.source.trim();
            const leadSource = await prisma.leadSource.upsert({
                where: { name: sourceName },
                update: {},
                create: { name: sourceName }
            });
            sourceId = leadSource.id;
        }

        const lead = await prisma.lead.update({
            where: { id },
            data: {
                name: data.name,
                company: data.company,
                contactName: data.contactName,
                email: data.email,
                phone: data.phone,
                customerId: data.customerId,
                source: data.source, // Keep text version
                sourceId: sourceId,
                estimatedValue: data.estimatedValue,
                expectedCloseDate: data.expectedCloseDate,
                notes: data.notes,
                assignedToId: data.assignedToId,
            }
        });

        // Log
        try {
            const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
            await calculateLeadScore(id);
        } catch (e) {}

        await prisma.leadActivityLog.create({
            data: {
                leadId: id,
                userId: session.user.id,
                action: "CẬP_NHẬT_THÔNG_TIN",
                details: "Cập nhật thông tin chung của Cơ hội bán hàng."
            }
        });

        return lead;
    } catch (error: any) {
        if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
            throw new Error(`Cảnh báo: Email "${data.email}" đã tồn tại trong hệ thống.`);
        }
        console.error('Error updating lead:', error);
        throw new Error('Không thể cập nhật Cơ hội bán hàng');
    }
}

// 5. Update Status (Kanban Drop)
export async function updateLeadStatus(id: string, status: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');
    const userId = session.user.id;

    try {
        const oldLead = await prisma.lead.findUnique({
            where: { id },
            include: { assignees: true, assignedTo: true }
        });
        if (!oldLead) throw new Error("Not found");

        const managers = [];
        if (oldLead.assignedToId) managers.push(oldLead.assignedToId);
        if (oldLead.assignees) oldLead.assignees.forEach(a => managers.push(a.userId));
        await verifyActionOwnership('CUSTOMERS', 'EDIT', oldLead.creatorId || '', managers);

        const lead = await prisma.lead.update({
            where: { id },
            data: { status }
        });

        await prisma.leadActivityLog.create({
            data: {
                leadId: id,
                userId: session.user.id,
                action: "CHUYỂN_TRẠNG_THÁI",
                details: `Đổi trạng thái từ ${oldLead?.status} sang ${status}`
            }
        });

        // --- NOTIFICATION & EMAIL LOGIC ---
        if (oldLead && oldLead.status !== status) {
            const statusMap: Record<string, string> = {
                'NEW': 'Mới',
                'CONTACTING': 'Đang liên hệ',
                'EVALUATION': 'Đang đánh giá',
                'NEGOTIATION': 'Đang đàm phán',
                'CLOSED_WON': 'Thành công',
                'CLOSED_LOST': 'Thất bại'
            };
            const statusText = statusMap[status] || status;
            const oldStatusText = statusMap[oldLead.status] || oldLead.status;

            const creator = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

            // Identify people to notify: assignedTo and all assignees
            const usersToNotify = new Set<string>();
            if (oldLead.assignedToId && oldLead.assignedToId !== userId) {
                usersToNotify.add(oldLead.assignedToId);
            }
            if (oldLead.assignees) {
                oldLead.assignees.forEach((a: any) => { if (a.userId !== userId) usersToNotify.add(a.userId); });
            }

            if (usersToNotify.size > 0) {
                const { createManyNotifications } = await import('@/app/notifications/actions');

                // 1. Create In-App Notifications
                const notifications = Array.from(usersToNotify).map(uId => ({
                    userId: uId,
                    title: 'Trạng thái cơ hội bán hàng thay đổi',
                    message: `${creator?.name || 'Ai đó'} đã chuyển trạng thái cơ hội "${oldLead.name}" từ [${oldStatusText}] sang [${statusText}].`,
                    type: 'INFO',
                    link: `/sales/leads/${id}`
                }));
                await createManyNotifications(notifications);

                // Send Push Notifications
                usersToNotify.forEach(uId => {
                    sendWebPushNotification(uId, {
                        title: 'Tình trạng Lead thay đổi',
                        body: `Lead "${oldLead.name}" đã sang trạng thái: ${statusText}`,
                        url: `/sales/leads/${id}`
                    });
                });

                // 2. Send Emails
                const { getTemplatesByModule } = await import('@/app/email-templates/actions');
                const templates = await getTemplatesByModule('LEAD');
                const template = templates.find(t => t.name.toLowerCase().includes('trạng thái') || t.subject.toLowerCase().includes('trạng thái'));
                const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

                const users = await prisma.user.findMany({ where: { id: { in: Array.from(usersToNotify) } } });

                for (const u of users) {
                    if (!u.email) continue;
                    let subject = `[TRỊNH GIA] Cập nhật trạng thái Cơ hội bán hàng: ${oldLead.name} - [${statusText}]`;
                    let htmlBody = `
                        <div style="max-width: 620px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                          <div style="background-color: #0f172a; background: #0f172a; padding: 24px 30px; border-bottom: 3px solid #3b82f6; border-top-left-radius: 14px; border-top-right-radius: 14px;">
                            <h2 style="margin: 0; color: #ffffff !important; font-size: 18px; font-weight: 800; letter-spacing: -0.02em;">CTY GIẢI PHÁP ĐÀO TẠO TRỊNH GIA</h2>
                            <p style="margin: 4px 0 0 0; color: #94a3b8 !important; font-size: 12px; font-weight: 500;">Hệ Thống Quản Trị Khách Hàng & Cơ Hội Bán Hàng</p>
                          </div>
                          <div style="padding: 28px 30px 20px 30px; color: #334155; line-height: 1.6; font-size: 14px;">
                            <p style="font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 0;">
                              Chào <span style="color: #2563eb;">${u.name || u.email || 'Bạn'}</span>,
                            </p>
                            <p style="margin: 12px 0;">
                              Cơ hội bán hàng <strong>${oldLead.name}</strong> vừa được <strong>${creator?.name || 'Hệ thống'}</strong> chuyển trạng thái từ [<strong>${oldLead.status}</strong>] sang <strong style="color: #2563eb;">[${statusText}]</strong>.
                            </p>
                            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
                              <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                                <tr>
                                  <td style="padding: 6px 0; color: #64748b; width: 35%;">Tên cơ hội / KH:</td>
                                  <td style="padding: 6px 0; font-weight: 700; color: #0f172a;">${oldLead.name}</td>
                                </tr>
                                <tr>
                                  <td style="padding: 6px 0; color: #64748b;">Trạng thái mới:</td>
                                  <td style="padding: 6px 0; font-weight: 800; color: #2563eb; font-size: 14px;">${statusText}</td>
                                </tr>
                                <tr>
                                  <td style="padding: 6px 0; color: #64748b;">Công ty / Tổ chức:</td>
                                  <td style="padding: 6px 0; font-weight: 600; color: #0f172a;">${oldLead.company || 'Không có'}</td>
                                </tr>
                                <tr>
                                  <td style="padding: 6px 0; color: #64748b;">Giá trị dự kiến:</td>
                                  <td style="padding: 6px 0; font-weight: 700; color: #059669;">${oldLead.estimatedValue ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(oldLead.estimatedValue) : '0 ₫'}</td>
                                </tr>
                              </table>
                            </div>
                            <div style="text-align: center; margin: 24px 0;">
                              <a href="${baseUrl}/sales/leads/${id}" target="_blank" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);">
                                XEM CHI TIẾT CƠ HỘI &rarr;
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
                            '{{leadName}}': oldLead.name,
                            '{{customerName}}': oldLead.name,
                            '{{leadCode}}': oldLead.code,
                            '{{status}}': statusText,
                            '{{oldStatus}}': oldLead.status,
                            '{{company}}': oldLead.company || 'Không có',
                            '{{estimatedValue}}': oldLead.estimatedValue ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(oldLead.estimatedValue) : '0 ₫',
                            '{{expectedCloseDate}}': oldLead.expectedCloseDate ? new Date(oldLead.expectedCloseDate).toLocaleDateString('vi-VN') : 'Không có',
                            '{{assignerName}}': creator?.name || 'Hệ thống',
                            '{{updatedBy}}': creator?.name || 'Hệ thống',
                            '{{assigneeName}}': u.name || u.email || 'Bạn',
                            '{{link}}': `${baseUrl}/sales/leads/${id}`
                        };

                        for (const [key, value] of Object.entries(variables)) {
                            const regexKey = key.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                            subject = subject.replace(new RegExp(regexKey, 'g'), value);
                            htmlBody = htmlBody.replace(new RegExp(regexKey, 'g'), value);
                        }
                    }

                    await sendEmailWithTracking({
                        to: u.email, subject, htmlBody, senderId: userId
                    });
                }
            }
        }
        // ----------------------------------

        try {
            const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
            await calculateLeadScore(id);
        } catch (e) {}

        return lead;
    } catch (error) {
        console.error('Error updating lead status:', error);
        throw new Error('Không thể cập nhật trạng thái Cơ hội bán hàng');
    }
}

// 5.5 Update Assignees
export async function updateLeadAssignees(id: string, assigneeIds: string[]) {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');

    try {
        const oldLead = await prisma.lead.findUnique({ where: { id }, include: { assignees: true } });
        if (!oldLead) throw new Error("Not found");
        const managers = [];
        if (oldLead.assignedToId) managers.push(oldLead.assignedToId);
        if (oldLead.assignees) oldLead.assignees.forEach(a => managers.push(a.userId));
        await verifyActionOwnership('CUSTOMERS', 'EDIT', oldLead.creatorId || '', managers);

        const result = await prisma.$transaction(async (tx) => {
            // Xóa hết assignees cũ
            await tx.leadAssignee.deleteMany({
                where: { leadId: id }
            });

            // Thêm mới list assignees
            if (assigneeIds && assigneeIds.length > 0) {
                await tx.leadAssignee.createMany({
                    data: assigneeIds.map(userId => ({
                        leadId: id,
                        userId
                    }))
                });
            }

            // Lấy id của người đầu tiên làm assignedToId chính (để backwards compat và hiển thị chính)
            const mainAssignedToId = assigneeIds.length > 0 ? assigneeIds[0] : null;

            const updatedLead = await tx.lead.update({
                where: { id },
                data: { assignedToId: mainAssignedToId },
                include: { assignees: { include: { user: { select: { name: true } } } } } as any
            });

            const assigneeNames = (updatedLead as any).assignees.map((a: any) => a.user.name).join(', ');

            await tx.leadActivityLog.create({
                data: {
                    leadId: id,
                    userId: session.user.id,
                    action: "CẬP_NHẬT_PHỤ_TRÁCH",
                    details: assigneeIds.length > 0
                        ? `Đã cập nhật người phụ trách: ${assigneeNames}`
                        : "Đã xóa toàn bộ người phụ trách"
                }
            });

            return updatedLead;
        });

        if (assigneeIds && assigneeIds.length > 0) {
            await notifyLeadStakeholders(id, session.user.id, 'đã thay đổi người phụ trách', session.user.name || 'Ai đó');
        }

        return result;
    } catch (error) {
        console.error('Error updating lead assignees:', error);
        throw new Error('Không thể cập nhật người phụ trách');
    }
}

// 6. Delete Lead
export async function deleteLead(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error('Unauthorized');

    try {
        const lead = await prisma.lead.findUnique({ where: { id } });
        if (!lead) throw new Error("Not found");
        await verifyActionOwnership('CUSTOMERS', 'DELETE', lead.creatorId || '');

        await prisma.lead.delete({
            where: { id }
        });
        return { success: true };
    } catch (error) {
        console.error('Error deleting lead:', error);
        throw new Error('Không thể xóa Cơ hội bán hàng');
    }
}

// 7. Convert Lead to Customer
export async function convertLeadToCustomer(id: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');

    try {
        const lead = await prisma.lead.findUnique({
            where: { id },
            include: { assignees: true }
        });

        if (!lead) throw new Error('Lead not found');

        // Check if already connected to a customer
        if (lead.customerId) {
            throw new Error('Cơ hội này đã được liên kết với một Khách Hàng hiện tại.');
        }

        const managers = [];
        if (lead.assignedToId) managers.push(lead.assignedToId);
        if (lead.assignees) lead.assignees.forEach(a => managers.push(a.userId));
        await verifyActionOwnership('CUSTOMERS', 'EDIT', lead.creatorId || '', managers);
        await verifyActionPermission('CUSTOMERS_CREATE');

        // DUPLICATE CHECK
        const existingCustomer = await prisma.customer.findFirst({
            where: {
                OR: [
                    { phone: lead.phone && lead.phone !== '' ? lead.phone : undefined },
                    { email: lead.email && lead.email !== '' ? lead.email : undefined }
                ].filter(Boolean) as any
            }
        });

        if (existingCustomer) {
            return {
                success: false,
                duplicate: true,
                existingCustomer: existingCustomer,
                message: `Đã tồn tại khách hàng ${existingCustomer.name} có số điện thoại/email này.`
            };
        }

        // CREATE NEW CUSTOMER
        const result = await prisma.$transaction(async (tx) => {
            const managerIds = [{ id: session.user.id }];
            if (lead.assignedToId && lead.assignedToId !== session.user.id) {
                managerIds.push({ id: lead.assignedToId });
            }
            if ((lead as any).creatorId && (lead as any).creatorId !== session.user.id && !managerIds.find(m => m.id === (lead as any).creatorId)) {
                managerIds.push({ id: (lead as any).creatorId });
            }
            if (lead.assignees) {
                lead.assignees.forEach((a: any) => {
                    if (!managerIds.find(m => m.id === a.userId)) managerIds.push({ id: a.userId });
                });
            }

            const rawName = lead.company || lead.contactName || lead.name || "";
            const newCustomer = await tx.customer.create({
                data: {
                    name: rawName.normalize('NFC'),
                    email: lead.email ? lead.email.normalize('NFC') : null,
                    phone: lead.phone,
                    managers: { connect: managerIds }
                }
            });

            // Update lead with new customer id
            const updatedLead = await tx.lead.update({
                where: { id },
                data: {
                    customerId: newCustomer.id,
                    status: 'WON'
                }
            });

            // Chuyen toan bo Bao gia cua co hoi nay ve khach hang moi
            await tx.salesEstimate.updateMany({
                where: { leadId: id },
                data: { customerId: newCustomer.id }
            });

            // Chuyen toan bo Cuoc goi va Nhiem vu ve khach hang moi neu chua co customerId
            await tx.callLog.updateMany({
                where: { leadId: id, customerId: null },
                data: { customerId: newCustomer.id }
            });
            await tx.task.updateMany({
                where: { leadId: id, customerId: null },
                data: { customerId: newCustomer.id }
            });

            // Add logs
            await tx.leadActivityLog.create({
                data: {
                    leadId: id,
                    userId: session.user.id,
                    action: "CHUYỂN_ĐỔI",
                    details: `Đã chuyển đổi thành Khách Hàng mới: ${newCustomer.name}`
                }
            });

            // Create mandatory Customer Activity Log for Intrinsic Ownership
            await tx.customerActivityLog.create({
                data: {
                    customerId: newCustomer.id,
                    userId: session.user.id,
                    action: "TẠO_MỚI_TỪ_LEAD",
                    details: `Hồ sơ khách hàng được chuyển đổi từ Cơ hội bán hàng: ${lead.code}`
                }
            });

            return { success: true, customer: newCustomer, lead: updatedLead };
        });

        return result;

    } catch (error: any) {
        console.error('Error converting lead:', error);
        throw new Error(error.message || 'Không thể chuyển đổi Khách Hàng');
    }
}

// 8. Connect Lead to Existing Customer
export async function connectLeadToExistingCustomer(leadId: string, customerId: string) {
    const staffUser = await requireStaffSession();

    const existingLead = await prisma.lead.findUnique({
        where: { id: leadId },
        include: { assignees: { select: { userId: true } } }
    });
    if (!existingLead) throw new Error('Cơ hội bán hàng không tồn tại');

    const allowedIds = [
        ...(existingLead.assignedToId ? [existingLead.assignedToId] : []),
        ...existingLead.assignees.map((a) => a.userId)
    ];
    await verifyActionOwnership('LEADS', 'EDIT', existingLead.creatorId || '', allowedIds);

    try {
        const customer = await prisma.customer.findUnique({ where: { id: customerId } });
        if (!customer) throw new Error("Khách hàng không tồn tại");

        const lead = await prisma.$transaction(async (tx) => {
            const updatedLead = await tx.lead.update({
                where: { id: leadId },
                data: {
                    customerId: customerId,
                    status: 'WON'
                }
            });

            // Chuyen toan bo Bao gia cua co hoi nay ve khach hang cu
            await tx.salesEstimate.updateMany({
                where: { leadId: leadId },
                data: { customerId: customerId }
            });

            await tx.callLog.updateMany({
                where: { leadId: leadId, customerId: null },
                data: { customerId: customerId }
            });
            await tx.task.updateMany({
                where: { leadId: leadId, customerId: null },
                data: { customerId: customerId }
            });

            await tx.leadActivityLog.create({
                data: {
                    leadId: leadId,
                    userId: staffUser.id,
                    action: "LIÊN_KẾT",
                    details: `Đã liên kết cơ hội này vào khách hàng cũ: ${customer.name}`
                }
            });

            return updatedLead;
        });

        return { success: true, lead, customer };
    } catch (err: any) {
        console.error('Error connecting lead:', err);
        throw new Error(err?.message || 'Không thể liên kết Khách Hàng');
    }
}

// 9. Add Note or Link to Activity Log
export async function addLeadActivityLog(leadId: string, action: string, details: string) {
    try {
        const { staffUser } = await verifyLeadAccess(leadId);
        const log = await prisma.leadActivityLog.create({
            data: {
                leadId,
                userId: staffUser.id,
                action,
                details
            },
            include: { user: { select: { name: true, avatar: true } } }
        });
        return { success: true, log };
    } catch (error: any) {
        console.error('Error adding lead activity log:', error);
        return { success: false, error: error?.message || 'Không thể thêm hoạt động' };
    }
}

export async function sendLeadEmail(leadId: string, to: string, subject: string, htmlBody: string) {
    try {
        const { staffUser, lead } = await verifyLeadAccess(leadId);

        const res = await sendEmailWithTracking({
            to,
            subject,
            htmlBody,
            senderId: staffUser.id,
            customerId: lead.customerId ?? undefined
        });

        if (res.success) {
            await prisma.leadActivityLog.create({
                data: {
                    leadId,
                    userId: staffUser.id,
                    action: "GỬI_EMAIL",
                    details: `Đã gửi Email cho Lead hoặc Assignee tới ${to}`
                }
            });
        }

        return res;
    } catch (error: any) {
        console.error("Lỗi khi gửi email cơ hội bán hàng:", error);
        return { success: false, error: error.message };
    }
}

export async function notifyLeadStakeholders(
    leadId: string,
    _actionUserId: string,
    actionName: string,
    actionUserName: string
) {
    const { staffUser, lead } = await verifyLeadAccess(leadId);
    const actorId = staffUser.id;
    const actorDisplayName = actionUserName || staffUser.name || 'Ai đó';

    const usersToNotify = new Set<string>();
    if (lead.assignedToId && lead.assignedToId !== actorId) usersToNotify.add(lead.assignedToId);
    if (lead.creatorId && lead.creatorId !== actorId) usersToNotify.add(lead.creatorId);
    if (lead.assignees) {
        lead.assignees.forEach(a => { if (a.userId !== actorId) usersToNotify.add(a.userId); });
    }

    if (usersToNotify.size > 0) {
        const title = 'Cập nhật Cơ hội bán hàng';
        const message = `${actorDisplayName} ${actionName} trong cơ hội "${lead.name}".`;
        const url = `/sales/leads/${leadId}`;

        const { createManyNotifications } = await import('@/app/notifications/actions');
        const notifications = Array.from(usersToNotify).map(uId => ({
            userId: uId,
            title,
            message,
            type: 'INFO',
            link: url
        }));
        await createManyNotifications(notifications);

        const { sendWebPushNotification } = await import('@/lib/notifications/webPush');
        Array.from(usersToNotify).forEach(uId => {
            sendWebPushNotification(uId, {
                title,
                body: message,
                url
            });
        });

        // 3. Send Email Notifications
        const { sendEmailWithTracking } = await import('@/lib/mailer');
        const users = await prisma.user.findMany({
            where: { id: { in: Array.from(usersToNotify) } },
            select: { id: true, email: true, name: true }
        });

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://inside.tsol.vn';
        const absoluteUrl = `${appUrl}/sales/leads/${encodeURIComponent(leadId)}`;
        const safeMessage = escapeHtml(message);

        const htmlBody = `
        <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px;">
            <h2 style="color: #4f46e5; margin-bottom: 20px;">Thông báo từ hệ thống ERP</h2>
            <p style="font-size: 16px;">Chào bạn,</p>
            <p style="font-size: 16px;">${safeMessage}</p>
            <div style="text-align: center; margin: 30px 0;">
                <a href="${absoluteUrl}" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                    Xem chi tiết Cơ hội bán hàng
                </a>
            </div>
            <hr style="border: 0; border-top: 1px solid #eaeaea; margin: 30px 0;">
            <p style="font-size: 13px; color: #888;">Đây là email tự động, vui lòng không trả lời.</p>
        </div>
        `;

        Promise.allSettled(users.map(user => {
            if (user.email) {
                return sendEmailWithTracking({
                    to: user.email,
                    subject: 'ERP Notification: ' + title,
                    htmlBody,
                    senderId: actorId,
                    leadId: leadId
                });
            }
            return Promise.resolve();
        })).catch(err => console.error("Error dispatching Lead Notification emails:", err));
    }
}

export async function createLeadNote(leadId: string, content: string, attachment?: string) {
    try {
        const { staffUser } = await verifyLeadAccess(leadId);
        const userId = staffUser.id;

        const note = await prisma.leadNote.create({
            data: {
                leadId,
                userId,
                content,
                attachment
            },
            include: {
                user: { select: { name: true, avatar: true } }
            }
        });

        const hasText = content.trim().length > 0;
        const hasFiles = attachment ? true : false;
        let actionText = 'NOTE_ADDED';
        if (hasFiles && !hasText) actionText = 'FILE_UPLOADED';
        if (hasFiles && hasText) actionText = 'NOTE_AND_FILE_ADDED';

        let finalDetails = hasText ? (hasFiles ? `${content.trim()}\n\nĐính kèm: ${attachment}` : content.trim()) : `Đã tải lên tệp: ${attachment}`;

        await prisma.leadActivityLog.create({
            data: {
                leadId,
                userId,
                action: actionText,
                details: finalDetails
            }
        });

        let actionMsg = 'đã thêm ghi chú mới';
        if (hasFiles && !hasText) actionMsg = 'đã tải lên tài liệu mới';
        if (hasFiles && hasText) actionMsg = 'đã thêm ghi chú và tài liệu mới';
        await notifyLeadStakeholders(leadId, userId, actionMsg, staffUser.name || 'Ai đó');

        // revalidatePath in Next14 to refresh the lead detail page
        const { revalidatePath } = require('next/cache');
        revalidatePath(`/sales/leads/${leadId}`);
        return { success: true, data: note };
    } catch (error: any) {
        console.error("Lỗi khi thêm ghi chú cơ hội:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteLeadNote(noteId: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        const userId = session.user.id;

        const note = await prisma.leadNote.findUnique({ where: { id: noteId } });
        if (!note) return { success: false, error: "Không tìm thấy ghi chú" };

        if (note.userId !== userId) {
            const user = await prisma.user.findUnique({ where: { id: userId } });
            if (user?.role !== 'ADMIN') {
                return { success: false, error: "Bạn không có quyền xóa ghi chú này" };
            }
        }

        await prisma.leadNote.delete({ where: { id: noteId } });

        const { revalidatePath } = require('next/cache');
        revalidatePath(`/sales/leads/${note.leadId}`);
        return { success: true };
    } catch (error: any) {
        console.error("Lỗi khi xóa ghi chú cơ hội:", error);
        return { success: false, error: error.message };
    }
}


// 12. Recalculate all lead scores
export async function recalculateAllLeadScoresAction() {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');
    const { recalculateAllLeadScores } = await import('@/lib/omnichannel-crm');
    const res = await recalculateAllLeadScores();
    revalidatePath('/sales/leads');
    return res;
}

// 13. Recalculate single lead score
export async function recalculateSingleLeadScoreAction(leadId: string) {
    const session = await getServerSession(authOptions);
    if (!session?.user) throw new Error('Unauthorized');
    const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
    const res = await calculateLeadScore(leadId);
    revalidatePath(`/sales/leads/${leadId}`);
    revalidatePath('/sales/leads');
    return res;
}
