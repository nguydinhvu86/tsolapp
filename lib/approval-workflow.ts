import { prisma } from '@/lib/prisma';

export interface CreateApprovalRequestInput {
    entityType: 'EXPENSE' | 'PURCHASE_BILL' | 'PURCHASE_PAYMENT' | 'CASH_TRANSACTION';
    entityId: string;
    title: string;
    requestedAmount: number;
    requestedById?: string;
}

export interface ProcessStepInput {
    requestId: string;
    approverId: string;
    approverRole?: string;
    action: 'APPROVE' | 'REJECT';
    notes?: string;
    note?: string;
    reason?: string;
}

/**
 * Khởi tạo cấu hình quy tắc duyệt mặc định theo hạn mức tài chính
 */
export async function seedDefaultApprovalRules() {
    const count = await prisma.approvalRule.count();
    if (count > 0) return;

    const rules = [
        // Chi tiêu / Mua hàng < 10 triệu: 1 Cấp (MANAGER)
        { entityType: 'EXPENSE', name: 'Chi tiêu định mức nhỏ (< 10tr)', minAmount: 0, maxAmount: 10000000, requiredRole: 'MANAGER', stepOrder: 1 },
        // Chi tiêu từ 10tr đến 50tr: 2 Cấp (MANAGER -> CFO)
        { entityType: 'EXPENSE', name: 'Chi tiêu trung bình (10tr - 50tr) - Cấp 1', minAmount: 10000000, maxAmount: 50000000, requiredRole: 'MANAGER', stepOrder: 1 },
        { entityType: 'EXPENSE', name: 'Chi tiêu trung bình (10tr - 50tr) - Cấp 2', minAmount: 10000000, maxAmount: 50000000, requiredRole: 'CFO', stepOrder: 2 },
        // Chi tiêu > 50 triệu: 3 Cấp (MANAGER -> CFO -> CEO)
        { entityType: 'EXPENSE', name: 'Chi tiêu lớn (> 50tr) - Cấp 1', minAmount: 50000000, maxAmount: null, requiredRole: 'MANAGER', stepOrder: 1 },
        { entityType: 'EXPENSE', name: 'Chi tiêu lớn (> 50tr) - Cấp 2', minAmount: 50000000, maxAmount: null, requiredRole: 'CFO', stepOrder: 2 },
        { entityType: 'EXPENSE', name: 'Chi tiêu lớn (> 50tr) - Cấp 3', minAmount: 50000000, maxAmount: null, requiredRole: 'CEO', stepOrder: 3 },
    ];

    for (const r of rules) {
        await prisma.approvalRule.create({
            data: {
                name: r.name,
                entityType: r.entityType,
                minAmount: r.minAmount,
                maxAmount: r.maxAmount,
                requiredRole: r.requiredRole,
                stepOrder: r.stepOrder,
                isEnabled: true
            }
        });
    }
}

/**
 * Tạo một yêu cầu phê duyệt dựa trên số tiền yêu cầu
 */
export async function createApprovalRequest(input: CreateApprovalRequestInput) {
    // Xác định số bước duyệt cần thiết dựa trên số tiền (khoảng nửa mở [minAmount, maxAmount) để tránh trùng biên 10tr/50tr)
    const matchingRules = await prisma.approvalRule.findMany({
        where: {
            entityType: input.entityType,
            isEnabled: true,
            minAmount: { lte: input.requestedAmount },
            OR: [
                { maxAmount: null },
                { maxAmount: { gt: input.requestedAmount } }
            ]
        },
        orderBy: { stepOrder: 'asc' }
    });

    const totalSteps = matchingRules.length > 0 ? matchingRules.length : 1;

    return await prisma.approvalRequest.create({
        data: {
            entityType: input.entityType,
            entityId: input.entityId,
            title: input.title,
            requestedAmount: input.requestedAmount,
            currentStep: 1,
            totalSteps,
            status: 'PENDING',
            requestedById: input.requestedById || null
        }
    });
}

/**
 * Xử lý duyệt hoặc từ chối tại bước hiện tại
 */
export async function processApprovalStep(input: ProcessStepInput) {
    return await prisma.$transaction(async (tx) => {
        const req = await tx.approvalRequest.findUnique({
            where: { id: input.requestId },
            include: { stepLogs: true }
        });

        if (!req) throw new Error('Không tìm thấy yêu cầu phê duyệt');
        if (req.status !== 'PENDING') throw new Error('Yêu cầu này đã được xử lý trước đó');

        // Chống tự phê duyệt yêu cầu của chính mình
        if (req.requestedById && req.requestedById === input.approverId) {
            throw new Error('Không thể tự phê duyệt yêu cầu của chính mình');
        }

        // Chống cùng một người phê duyệt nhiều cấp trong cùng một yêu cầu
        if (req.stepLogs.some((l) => l.approverId === input.approverId && l.status === 'APPROVED')) {
            throw new Error('Bạn đã phê duyệt một bước trước đó của yêu cầu này');
        }

        // Xác minh vai trò người phê duyệt khớp với cấp duyệt yêu cầu (trừ ADMIN)
        let effectiveRole = input.approverRole;
        if (!effectiveRole) {
            const approverUser = await tx.user.findUnique({
                where: { id: input.approverId },
                select: { role: true }
            });
            effectiveRole = approverUser?.role || '';
        }

        if (effectiveRole.toUpperCase() !== 'ADMIN') {
            const matchingRules = await tx.approvalRule.findMany({
                where: {
                    entityType: req.entityType,
                    isEnabled: true,
                    minAmount: { lte: req.requestedAmount },
                    OR: [
                        { maxAmount: null },
                        { maxAmount: { gte: req.requestedAmount } }
                    ]
                },
                orderBy: { stepOrder: 'asc' }
            });
            const stepRule = matchingRules.find((r) => r.stepOrder === req.currentStep) || matchingRules[req.currentStep - 1];
            if (stepRule && stepRule.requiredRole && effectiveRole.toUpperCase() !== stepRule.requiredRole.toUpperCase()) {
                throw new Error(`Bước duyệt cấp ${req.currentStep} yêu cầu vai trò ${stepRule.requiredRole}`);
            }
        }

        const resolvedNote = input.notes ?? input.note ?? input.reason ?? null;

        // Ghi log bước duyệt
        await tx.approvalStepLog.create({
            data: {
                requestId: req.id,
                stepOrder: req.currentStep,
                approverId: input.approverId,
                status: input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
                notes: resolvedNote,
            }
        });

        if (input.action === 'REJECT') {
            const rejected = await tx.approvalRequest.updateMany({
                where: { id: req.id, status: 'PENDING', currentStep: req.currentStep },
                data: { status: 'REJECTED' }
            });
            if (rejected.count === 0) throw new Error('Yêu cầu đã được xử lý bởi người khác');
            return await tx.approvalRequest.findUnique({ where: { id: req.id } });
        }

        if (req.currentStep >= req.totalSteps) {
            const approved = await tx.approvalRequest.updateMany({
                where: { id: req.id, status: 'PENDING', currentStep: req.currentStep },
                data: { status: 'APPROVED' }
            });
            if (approved.count === 0) throw new Error('Yêu cầu đã được xử lý bởi người khác');
            return await tx.approvalRequest.findUnique({ where: { id: req.id } });
        } else {
            const advanced = await tx.approvalRequest.updateMany({
                where: { id: req.id, status: 'PENDING', currentStep: req.currentStep },
                data: { currentStep: req.currentStep + 1 }
            });
            if (advanced.count === 0) throw new Error('Yêu cầu đã được xử lý bởi người khác');
            return await tx.approvalRequest.findUnique({ where: { id: req.id } });
        }
    });
}
