'use server'

import { prisma } from '@/lib/prisma';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { revalidatePath } from "next/cache";
import { logCustomerActivity } from "@/lib/customerLogger";
import { verifyActionOwnership } from '@/lib/permissions';

export async function getCustomerWithRelations(id: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) return null;

        const permissions = (session.user.permissions as string[]) || [];
        const viewAll = permissions.includes('CUSTOMERS_VIEW_ALL');
        const viewOwn = permissions.includes('CUSTOMERS_VIEW_OWN');

        if (!viewAll && !viewOwn) return null;

        let authFilter: any = {};
        if (!viewAll && viewOwn) {
            authFilter = {
                OR: [
                    { activityLogs: { some: { userId: session.user.id } } },
                    { managers: { some: { id: session.user.id } } },
                    { quotes: { some: { creatorId: session.user.id } } },
                    { contracts: { some: { creatorId: session.user.id } } },
                    { salesOrders: { some: { creatorId: session.user.id } } },
                    { leads: { some: { creatorId: session.user.id } } },
                    { salesEstimates: { some: { OR: [{ creatorId: session.user.id }, { salespersonId: session.user.id }] } } },
                    { salesInvoices: { some: { OR: [{ creatorId: session.user.id }, { salespersonId: session.user.id }] } } }
                ]
            };
        }

        const customer = await prisma.customer.findFirst({
            where: { id, ...authFilter },
            include: {
                group: { select: { id: true, code: true, name: true, color: true, description: true } },
                referrer: {
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        type: true,
                        phone: true,
                        email: true,
                        company: true,
                        commissionRate: true,
                        commissionBasis: true,
                        bankName: true,
                        bankAccount: true,
                        bankAccountName: true,
                    },
                },
                managers: { select: { id: true, name: true, avatar: true } },
                contacts: true,
                quotes: {
                    orderBy: { createdAt: 'desc' }
                },
                contracts: {
                    orderBy: { createdAt: 'desc' },
                    include: { template: true, appendices: true }
                },
                handovers: {
                    orderBy: { createdAt: 'desc' }
                },
                paymentRequests: {
                    orderBy: { createdAt: 'desc' }
                },
                dispatches: {
                    orderBy: { createdAt: 'desc' },
                    include: { template: true }
                },
                salesEstimates: { orderBy: { createdAt: 'desc' } },
                salesOrders: { orderBy: { createdAt: 'desc' } },
                salesInvoices: { orderBy: { createdAt: 'desc' } },
                salesPayments: {
                    include: {
                        allocations: {
                            include: {
                                invoice: { select: { id: true, code: true, totalAmount: true, paidAmount: true, status: true } }
                            }
                        }
                    },
                    orderBy: { date: 'desc' }
                },
                leads: { orderBy: { createdAt: 'desc' } },
                callLogs: {
                    include: { user: { select: { name: true, extension: true } } },
                    orderBy: { startedAt: 'desc' }
                },
                notes: {
                    include: { user: { select: { name: true, avatar: true } } },
                    orderBy: { createdAt: 'desc' }
                },
                activityLogs: {
                    include: { user: { select: { name: true, avatar: true } } },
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
                }
            }
        });
        return customer;
    } catch (e) {
        console.error("Failed to fetch customer relations", e);
        return null;
    }
}

export async function updateCustomerPassword(customerId: string, newPassword: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        
        const cust = await prisma.customer.findUnique({ where: { id: customerId }, include: { managers: { select: { id: true, name: true, email: true, avatar: true, role: true } } } });
        if (!cust) return { success: false, error: "Khách hàng không tồn tại" };
        
        const managers = cust.managers ? cust.managers.map((m: any) => m.id) : [];
        await verifyActionOwnership('CUSTOMERS', 'EDIT', '', managers);

        const bcrypt = require('bcryptjs');
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await prisma.customer.update({
            where: { id: customerId },
            data: { password: hashedPassword } as any
        });

        await logCustomerActivity(
            customerId,
            session.user.id,
            'CẬP_NHẬT_MẬT_KHẨU_PORTAL',
            `Đã cấp mới/thay đổi mật khẩu truy cập Customer Portal`
        );

        revalidatePath(`/customers/${customerId}`);
        return { success: true };
    } catch (error: any) {
        console.error("Failed to update password:", error);
        return { success: false, error: error.message };
    }
}

// --- CUSTOMER NOTE ACTIONS ---

export async function createCustomerNote(customerId: string, content: string, attachment?: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        const userId = session.user.id;

        const cust = await prisma.customer.findUnique({ where: { id: customerId }, include: { managers: { select: { id: true, name: true, email: true, avatar: true, role: true } } } });
        if (!cust) return { success: false, error: "Không tìm thấy khách hàng" };
        const managers = cust.managers ? cust.managers.map((m: any) => m.id) : [];
        await verifyActionOwnership('CUSTOMERS', 'EDIT', '', managers);

        const note = await prisma.customerNote.create({
            data: {
                customerId,
                userId,
                content,
                attachment
            },
            include: {
                user: { select: { name: true, avatar: true } }
            }
        });

        await logCustomerActivity(
            customerId,
            userId,
            'THÊM_GHI_CHÚ',
            `Thêm ghi chú mới: "${content.substring(0, 50)}${content.length > 50 ? '...' : ''}"`
        );

        revalidatePath(`/customers/${customerId}`);
        return { success: true, data: note };
    } catch (error: any) {
        console.error("Lỗi khi thêm ghi chú:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteCustomerNote(noteId: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        const userId = session.user.id;

        const note = await prisma.customerNote.findUnique({ where: { id: noteId }, include: { customer: { include: { managers: { select: { id: true, name: true, email: true, avatar: true, role: true } } } } } });
        if (!note) return { success: false, error: "Không tìm thấy ghi chú" };

        if (note.userId !== userId) {
            const managers = note.customer?.managers ? note.customer.managers.map((m: any) => m.id) : [];
            await verifyActionOwnership('CUSTOMERS', 'EDIT', '', managers);
        }

        await prisma.customerNote.delete({ where: { id: noteId } });

        await logCustomerActivity(
            note.customerId,
            userId,
            'XÓA_GHI_CHÚ',
            `Đã xóa một ghi chú`
        );

        revalidatePath(`/customers/${note.customerId}`);
        return { success: true };
    } catch (error: any) {
        console.error("Lỗi khi xóa ghi chú:", error);
        return { success: false, error: error.message };
    }
}
