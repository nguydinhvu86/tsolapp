// @ts-nocheck
'use server';

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { verifyActionPermission, requireStaffSession } from "@/lib/permissions";

export async function createRequisition(data: {
    title: string;
    department: string;
    headcount: number;
    budget: number | null;
    description: string;
    requirements: string;
    approverId?: string;
}) {
    try {
        const staffUser = await verifyActionPermission('RECRUITMENT_CREATE');
        const requesterId = (staffUser as any).id as string;

        if (data.approverId && data.approverId === requesterId) {
            return { success: false, error: "Không thể tự chỉ định chính mình làm người phê duyệt yêu cầu tuyển dụng." };
        }

        let code = `REQ-${Date.now().toString().slice(-6)}`;

        const newReq = await prisma.jobRequisition.create({
            data: {
                code,
                title: data.title,
                department: data.department,
                headcount: data.headcount,
                budget: data.budget ? Number(data.budget) : null,
                description: data.description,
                requirements: data.requirements,
                requesterId,
                approverId: data.approverId || null,
                status: "PENDING"
            },
            include: {
                requester: {
                    select: { id: true, name: true, email: true, avatar: true }
                },
                approver: {
                    select: { id: true, name: true, email: true, avatar: true }
                },
                _count: {
                    select: { jobPostings: true, applications: true }
                }
            }
        });

        revalidatePath('/hr/recruitment/requisitions');
        return { success: true, data: newReq };
    } catch (e: any) {
        console.error("Create Requisition Error:", e);
        return { success: false, error: e.message || "Failed to create requisition" };
    }
}

export async function updateRequisitionStatus(id: string, status: string) {
    try {
        const staffUser = await verifyActionPermission('RECRUITMENT_EDIT');
        const actorId = (staffUser as any).id as string;

        const req = await prisma.jobRequisition.findUnique({ where: { id } });
        if (!req) return { success: false, error: "Không tìm thấy yêu cầu tuyển dụng!" };

        if (['APPROVED', 'REJECTED'].includes(status) && req.requesterId === actorId && (staffUser as any).role !== 'ADMIN') {
            return { success: false, error: "Không thể tự phê duyệt yêu cầu tuyển dụng do chính mình tạo." };
        }

        const updated = await prisma.jobRequisition.update({
            where: { id },
            data: { 
                status,
                approverId: req.approverId || actorId
            },
            include: {
                requester: {
                    select: { id: true, name: true, email: true, avatar: true }
                },
                approver: {
                    select: { id: true, name: true, email: true, avatar: true }
                },
                _count: {
                    select: { jobPostings: true, applications: true }
                }
            }
        });

        revalidatePath('/hr/recruitment/requisitions');
        return { success: true, data: updated };
    } catch (e: any) {
        console.error("Update Status Error:", e);
        return { success: false, error: e.message || "Failed to update status" };
    }
}

export async function deleteRequisition(id: string) {
    try {
        const staffUser = await requireStaffSession();

        const req = await prisma.jobRequisition.findUnique({ where: { id } });
        if (!req) return { success: false, error: "Không tìm thấy yêu cầu tuyển dụng!" };

        const perms = ((staffUser as any).permissions as string[]) || [];
        const isAdmin = staffUser.role === 'ADMIN' || perms.includes('ADMIN');
        const hasDelete = perms.includes('RECRUITMENT_DELETE');
        const isRequester = staffUser.id === req.requesterId;

        if (!isAdmin && !hasDelete && !isRequester) {
            return { success: false, error: "Bạn không có quyền xóa yêu cầu này!" };
        }

        await prisma.jobRequisition.delete({ where: { id } });
        revalidatePath('/hr/recruitment/requisitions');
        return { success: true };
    } catch (e: any) {
        console.error("Delete Requisition Error:", e);
        return { success: false, error: e.message || "Failed to delete requisition" };
    }
}
