'use server'

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import { createApprovalRequest, processApprovalStep, seedDefaultApprovalRules } from '@/lib/approval-workflow';
import { verifyActionPermission, requireStaffSession } from '@/lib/permissions';

export async function fetchApprovalCenterData() {
    try {
        await verifyActionPermission(['ACCOUNTING_VIEW', 'PURCHASE_BILLS_VIEW', 'PURCHASE_PAYMENTS_VIEW', 'SALES_EXPENSES_VIEW']);
        await seedDefaultApprovalRules();

        const [requests, rules, expenses, purchaseBills, purchasePayments, cashTransactions] = await Promise.all([
            prisma.approvalRequest.findMany({
                include: {
                    requestedBy: { select: { id: true, name: true, email: true } },
                    stepLogs: {
                        include: {
                            approver: { select: { id: true, name: true } }
                        },
                        orderBy: { stepOrder: 'asc' }
                    }
                },
                orderBy: { createdAt: 'desc' }
            }),
            prisma.approvalRule.findMany({
                orderBy: [{ entityType: 'asc' }, { stepOrder: 'asc' }]
            }),
            prisma.expense.findMany({
                orderBy: { date: 'desc' },
                take: 30,
                select: { id: true, code: true, description: true, payee: true, amount: true, date: true }
            }),
            prisma.purchaseBill.findMany({
                where: { status: { in: ['DRAFT', 'APPROVED'] } },
                orderBy: { date: 'desc' },
                take: 30,
                select: { id: true, code: true, supplierInvoice: true, totalAmount: true, status: true, supplier: { select: { name: true } } }
            }),
            prisma.purchasePayment.findMany({
                where: { status: { not: 'CANCELLED' } },
                orderBy: { date: 'desc' },
                take: 30,
                select: { id: true, code: true, amount: true, supplier: { select: { name: true } } }
            }),
            prisma.cashTransaction.findMany({
                orderBy: { transactionDate: 'desc' },
                take: 30,
                select: { id: true, code: true, reason: true, payerReceiver: true, amount: true, type: true }
            }),
        ]);

        const candidateDocs = {
            EXPENSE: expenses.map((e) => ({
                id: e.id,
                label: `${e.code} - ${e.payee || e.description || 'Khoản chi'}`,
                amount: Number(e.amount || 0),
            })),
            PURCHASE_BILL: purchaseBills.map((b) => ({
                id: b.id,
                label: `${b.code}${b.supplierInvoice ? ` (${b.supplierInvoice})` : ''} - ${b.supplier?.name || 'NCC'}`,
                amount: Number(b.totalAmount || 0),
            })),
            PURCHASE_PAYMENT: purchasePayments.map((p) => ({
                id: p.id,
                label: `${p.code} - ${p.supplier?.name || 'Thanh toán NCC'}`,
                amount: Number(p.amount || 0),
            })),
            CASH_TRANSACTION: cashTransactions.map((c) => ({
                id: c.id,
                label: `${c.code} - ${c.reason || c.payerReceiver || 'Giao dịch sổ quỹ'}`,
                amount: Number(c.amount || 0),
            })),
        };

        return { success: true, requests, rules, candidateDocs };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}

export async function getPendingApprovalCount() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') return 0;
        const count = await prisma.approvalRequest.count({
            where: { status: 'PENDING' }
        });
        return count;
    } catch {
        return 0;
    }
}

export async function submitNewApprovalRequest(data: {
    entityType: 'EXPENSE' | 'PURCHASE_BILL' | 'PURCHASE_PAYMENT' | 'CASH_TRANSACTION';
    entityId: string;
    title: string;
    amount: number;
    userId?: string;
}) {
    try {
        const user = await requireStaffSession();
        const result = await createApprovalRequest({
            entityType: data.entityType,
            entityId: data.entityId,
            title: data.title,
            requestedAmount: data.amount,
            requestedById: (user as any).id
        });
        return { success: true, result };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}

export async function handleApproveReject(data: {
    requestId: string;
    approverId?: string;
    decision: 'APPROVED' | 'REJECTED';
    notes?: string;
    note?: string;
    reason?: string;
}) {
    try {
        const user = await verifyActionPermission(['ACCOUNTING_EDIT', 'PURCHASE_BILLS_EDIT', 'PURCHASE_PAYMENTS_EDIT', 'SALES_EXPENSES_EDIT']);
        const approverId = (user as any).id;
        if (!approverId) {
            return { success: false, error: 'Chưa xác định người phê duyệt' };
        }
        const result = await processApprovalStep({
            requestId: data.requestId,
            approverId,
            approverRole: (user as any).role,
            action: data.decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
            notes: data.notes ?? data.note ?? data.reason
        });
        return { success: true, result };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}
