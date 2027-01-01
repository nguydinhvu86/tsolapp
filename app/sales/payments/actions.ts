'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { buildViewFilter, verifyActionPermission, verifyActionOwnership } from '@/lib/permissions';
import { verifyViewOwnership, isValidPositiveAmount, isValidNonNegativeAmount } from '@/lib/prisma-safe';
import { logCustomerActivity } from '@/lib/customerLogger';
import { sendEmailWithTracking } from '@/lib/mailer';

async function getUser() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
        throw new Error('Unauthorized');
    }
    return session.user;
}

export async function getSalesPayments() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new Error("Unauthorized");

    const viewFilter = buildViewFilter(session.user.id, session.user.permissions as string[] || [], 'SALES_PAYMENTS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') return [];

    return prisma.salesPayment.findMany({
        where: viewFilter,
        include: {
            customer: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            allocations: {
                include: { invoice: true }
            }
        },
        orderBy: { date: 'desc' }
    });
}

export async function createSalesPayment(data: any) {
    const user = await verifyActionPermission('SALES_PAYMENTS_CREATE');
    const uId = (user as any).id;

    const cleanAmount = Number(data.amount);
    if (!isValidPositiveAmount(cleanAmount)) {
        throw new Error('Số tiền thu phải là số dương hợp lệ.');
    }

    const payment = await prisma.$transaction(async (tx: any) => {
        let code = data.code;
        if (!code) {
            const { getNextDocumentCode } = await import('@/lib/document-sequence');
            code = await getNextDocumentCode(tx, 'PT', { date: data.date ? new Date(data.date) : new Date() });
        }

        const customer = await tx.customer.findUnique({ where: { id: data.customerId } });
        if (!customer) throw new Error("Khách hàng không tồn tại");

        let allocationsData = [];
        let totalAllocated = 0;

        // Ensure allocations array exists
        const providedAllocations = data.allocations || [];

        for (const alloc of providedAllocations) {
            const allocAmt = Number(alloc.amount);
            if (!isValidNonNegativeAmount(allocAmt)) {
                throw new Error('Số tiền phân bổ không hợp lệ.');
            }
            if (allocAmt > 0) {
                // Verify invoice
                const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
                if (!invoice) throw new Error(`Hóa đơn ${alloc.invoiceId} không tồn tại`);
                if (invoice.customerId !== data.customerId) {
                    throw new Error(`Hóa đơn ${invoice.code} không thuộc khách hàng này`);
                }

                const remainingOnInvoice = invoice.totalAmount - invoice.paidAmount;
                if (allocAmt > remainingOnInvoice + 0.01) { // Add small tolerance for float issues
                    throw new Error(`Số tiền phân bổ cho hóa đơn ${invoice.code} vượt quá số tiền còn lại phải thu`);
                }

                allocationsData.push({
                    invoiceId: alloc.invoiceId,
                    amount: allocAmt
                });
                totalAllocated += allocAmt;

                // Update invoice paid amount and status
                const newPaidAmount = invoice.paidAmount + allocAmt;
                const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : 'PARTIAL_PAID';

                await tx.salesInvoice.update({
                    where: { id: invoice.id },
                    data: {
                        paidAmount: newPaidAmount,
                        status: newStatus
                    }
                });
            }
        }

        if (totalAllocated > cleanAmount + 0.01) {
            throw new Error('Tổng số tiền phân bổ cho các hóa đơn không được vượt quá số tiền phiếu thu.');
        }

        // 1. Create Payment
        const payment = await tx.salesPayment.create({
            data: {
                code,
                date: data.date ? new Date(data.date) : new Date(),
                amount: cleanAmount,
                paymentMethod: data.paymentMethod || 'BANK_TRANSFER',
                reference: data.reference,
                notes: data.notes,
                attachment: data.attachment,
                customerId: data.customerId,
                creatorId: uId,
                allocations: {
                    create: allocationsData
                }
            }
        });

        if (data.attachment) {
            try {
                const { saveAttachment, parseAttachmentString } = await import('@/lib/storage-vault');
                const files = parseAttachmentString(data.attachment);
                for (const f of files) {
                    await saveAttachment({
                        fileName: f.name,
                        fileUrl: f.url,
                        entityType: 'SALES_PAYMENT',
                        entityId: payment.id,
                        uploadedById: uId
                    });
                }
            } catch (vaultErr) {
                console.error('Lỗi khi đồng bộ SystemAttachment cho SalesPayment:', vaultErr);
            }
        }

        // 2. Reduce Customer Debt
        await tx.customer.update({
            where: { id: data.customerId },
            data: { totalDebt: customer.totalDebt - cleanAmount } // totalDebt should go DOWN when we receive payment
        });

        // 3. Auto-create Accounting CashTransaction (Phiếu Thu Kế Toán)
        try {
            const invoiceCodes: string[] = [];
            for (const alloc of allocationsData) {
                const inv = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId }, select: { code: true } });
                if (inv?.code) invoiceCodes.push(inv.code);
            }

            const { createAutoReceiptFromSalesPayment } = await import('@/app/accounting/actions');
            await createAutoReceiptFromSalesPayment(tx, {
                paymentCode: code,
                customerId: data.customerId,
                amount: cleanAmount,
                date: data.date ? new Date(data.date) : new Date(),
                paymentMethod: data.paymentMethod || 'BANK_TRANSFER',
                reference: data.reference,
                notes: data.notes,
                userId: uId,
                invoiceCodes
            });
        } catch (accErr) {
            console.error('Error auto-creating accounting receipt:', accErr);
        }

        await logCustomerActivity(data.customerId, uId, 'NHẬN_THANH_TOÁN', `Thu tiền ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Math.round(cleanAmount))} (Mã PT: ${code})`, tx);

        const { postSalesPaymentToLedgerTx } = await import('@/lib/accounting-ledger');
        await postSalesPaymentToLedgerTx(tx, payment.id, uId);

        return payment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });

    revalidatePath('/sales/payments');
    revalidatePath('/sales/invoices');
    revalidatePath('/accounting/cash-book');
    return payment;
}

export async function updateSalesPayment(id: string, data: any) {
    await getUser();

    return prisma.$transaction(async (tx: any) => {
        const oldPayment = await tx.salesPayment.findUnique({
            where: { id },
            include: { allocations: true }
        });

        if (!oldPayment) throw new Error("Phiếu thu không tồn tại");
        await verifyActionOwnership('SALES_PAYMENTS', 'EDIT', oldPayment.creatorId);
        if (oldPayment.status === 'CANCELLED') throw new Error("Không thể sửa phiếu thu đã hủy");

        // 1. Hoàn tác tác động của phiếu thu cũ
        const customer = await tx.customer.findUnique({ where: { id: oldPayment.customerId } });
        if (customer) {
            await tx.customer.update({
                where: { id: oldPayment.customerId },
                data: { totalDebt: customer.totalDebt + oldPayment.amount }
            });
        }

        for (const alloc of oldPayment.allocations) {
            const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
            if (invoice) {
                const newPaidAmount = Math.max(0, invoice.paidAmount - alloc.amount);
                const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : (newPaidAmount > 0 ? 'PARTIAL_PAID' : 'ISSUED');
                await tx.salesInvoice.update({
                    where: { id: invoice.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });
            }
        }

        // Xóa allocations cũ
        await tx.salesPaymentAllocation.deleteMany({ where: { paymentId: id } });

        // 2. Áp dụng tác động của phiếu thu mới
        const newPaymentAmount = data.amount !== undefined ? Number(data.amount) : oldPayment.amount;
        if (!isValidPositiveAmount(newPaymentAmount)) {
            throw new Error('Số tiền phiếu thu phải là số dương hợp lệ.');
        }

        let allocationsData = [];
        let totalAllocated = 0;
        for (const alloc of data.allocations || []) {
            const allocAmt = Number(alloc.amount);
            if (!isValidNonNegativeAmount(allocAmt)) {
                throw new Error('Số tiền phân bổ không hợp lệ.');
            }
            if (allocAmt > 0) {
                const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
                if (!invoice) throw new Error(`Hóa đơn không tồn tại`);
                if (invoice.customerId !== oldPayment.customerId) {
                    throw new Error(`Hóa đơn ${invoice.code} không thuộc khách hàng này`);
                }

                const remainingOnInvoice = invoice.totalAmount - invoice.paidAmount;
                if (allocAmt > remainingOnInvoice + 0.01) {
                    throw new Error(`Số tiền phân bổ vượt quá số tiền còn lại`);
                }

                allocationsData.push({ invoiceId: alloc.invoiceId, amount: allocAmt });
                totalAllocated += allocAmt;

                const newPaidAmount = invoice.paidAmount + allocAmt;
                const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : 'PARTIAL_PAID';
                await tx.salesInvoice.update({
                    where: { id: invoice.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });
            }
        }

        if (totalAllocated > newPaymentAmount + 0.01) {
            throw new Error('Tổng số tiền phân bổ cho các hóa đơn không được vượt quá số tiền phiếu thu.');
        }

        // 3. Cập nhật bản ghi Phiếu Thu mới
        const newPayment = await tx.salesPayment.update({
            where: { id },
            data: {
                date: data.date ? new Date(data.date) : oldPayment.date,
                amount: newPaymentAmount,
                paymentMethod: data.paymentMethod || oldPayment.paymentMethod,
                reference: data.reference,
                notes: data.notes,
                allocations: {
                    create: allocationsData
                }
            }
        });

        // 4. Trừ lại công nợ theo số tiền mới
        const currentCustomer = await tx.customer.findUnique({ where: { id: oldPayment.customerId } });
        if (currentCustomer) {
            await tx.customer.update({
                where: { id: oldPayment.customerId },
                data: { totalDebt: currentCustomer.totalDebt - newPaymentAmount }
            });
        }

        revalidatePath('/sales/payments');
        revalidatePath(`/sales/payments/${id}`);
        return newPayment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function cancelSalesPayment(id: string) {
    await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.salesPayment.findUnique({
            where: { id },
            include: { allocations: true }
        });

        if (!payment) throw new Error("Phiếu thu không tồn tại");
        await verifyActionOwnership('SALES_PAYMENTS', 'EDIT', payment.creatorId);
        if (payment.status === 'CANCELLED') throw new Error("Phiếu thu đã bị hủy từ trước");

        // Reverse debt
        const customer = await tx.customer.findUnique({ where: { id: payment.customerId } });
        if (customer) {
            await tx.customer.update({
                where: { id: payment.customerId },
                data: { totalDebt: customer.totalDebt + payment.amount }
            });
        }

        // Reverse invoice allocations
        for (const alloc of payment.allocations) {
            const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
            if (invoice) {
                const newPaidAmount = Math.max(0, invoice.paidAmount - alloc.amount);
                const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : (newPaidAmount > 0 ? 'PARTIAL_PAID' : 'ISSUED');
                await tx.salesInvoice.update({
                    where: { id: invoice.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });
            }
        }

        // Cập nhật trạng thái phiếu thu thành CANCELLED
        const updatedPayment = await tx.salesPayment.update({
            where: { id },
            data: { status: 'CANCELLED' }
        });

        const { reverseJournalByRefTx } = await import('@/lib/accounting-ledger');
        await reverseJournalByRefTx(tx, 'SALES_PAYMENT', id, `Hủy phiếu thu ${payment.code}`);

        revalidatePath('/sales/payments');
        revalidatePath(`/sales/payments/${id}`);
        return updatedPayment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function restoreSalesPayment(id: string) {
    await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.salesPayment.findUnique({
            where: { id },
            include: { allocations: true }
        });

        if (!payment) throw new Error("Phiếu thu không tồn tại");
        await verifyActionOwnership('SALES_PAYMENTS', 'EDIT', payment.creatorId);
        if (payment.status === 'COMPLETED') throw new Error("Phiếu thu đang ở trạng thái hoàn thành, không thể khôi phục");

        // Áp dụng lại công nợ
        const customer = await tx.customer.findUnique({ where: { id: payment.customerId } });
        if (customer) {
            await tx.customer.update({
                where: { id: payment.customerId },
                data: { totalDebt: customer.totalDebt - payment.amount }
            });
        }

        // Áp dụng lại allocations
        for (const alloc of payment.allocations) {
            const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
            if (invoice) {
                const newPaidAmount = invoice.paidAmount + alloc.amount;
                const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : 'PARTIAL_PAID';
                await tx.salesInvoice.update({
                    where: { id: invoice.id },
                    data: { paidAmount: newPaidAmount, status: newStatus }
                });
            }
        }

        // Cập nhật trạng thái phiếu thu thành COMPLETED
        const updatedPayment = await tx.salesPayment.update({
            where: { id },
            data: { status: 'COMPLETED' }
        });

        const { postSalesPaymentToLedgerTx } = await import('@/lib/accounting-ledger');
        await postSalesPaymentToLedgerTx(tx, id, payment.creatorId || undefined);

        revalidatePath('/sales/payments');
        revalidatePath(`/sales/payments/${id}`);
        return updatedPayment;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function deleteSalesPayment(id: string) {
    await getUser();

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.salesPayment.findUnique({
            where: { id },
            include: { allocations: true }
        });

        if (!payment) throw new Error("Phiếu thu không tồn tại");
        await verifyActionOwnership('SALES_PAYMENTS', 'DELETE', payment.creatorId);

        if (payment.status !== 'CANCELLED') {
            // Reverse debt: Customer owes us more now
            const customer = await tx.customer.findUnique({ where: { id: payment.customerId } });
            if (customer) {
                await tx.customer.update({
                    where: { id: payment.customerId },
                    data: { totalDebt: customer.totalDebt + payment.amount }
                });
            }

            // Reverse invoice status and paid amount
            for (const alloc of payment.allocations) {
                const invoice = await tx.salesInvoice.findUnique({ where: { id: alloc.invoiceId } });
                if (invoice) {
                    const newPaidAmount = Math.max(0, invoice.paidAmount - alloc.amount);
                    const newStatus = (newPaidAmount >= invoice.totalAmount - 0.01) ? 'PAID' : (newPaidAmount > 0 ? 'PARTIAL_PAID' : 'ISSUED');
                    await tx.salesInvoice.update({
                        where: { id: invoice.id },
                        data: { paidAmount: newPaidAmount, status: newStatus }
                    });
                }
            }
        }

        // Delete allocations then payment
        await tx.salesPaymentAllocation.deleteMany({ where: { paymentId: id } });
        await tx.salesPayment.delete({ where: { id } });

        // Đồng bộ xóa giao dịch Sổ quỹ liên kết và hoàn tác số dư tài khoản quỹ
        const linkedCashTxs = await tx.cashTransaction.findMany({
            where: {
                OR: [
                    { salesPaymentId: id },
                    { notes: { contains: payment.code } },
                    { reason: { contains: payment.code } }
                ],
                type: 'RECEIPT'
            }
        });
        for (const cTx of linkedCashTxs) {
            if (cTx.financeAccountId && cTx.status === 'COMPLETED') {
                await tx.financeAccount.update({
                    where: { id: cTx.financeAccountId },
                    data: { currentBalance: { decrement: cTx.amount } }
                });
            }
            await tx.cashTransaction.delete({ where: { id: cTx.id } });
        }

        revalidatePath('/sales/payments');
        revalidatePath('/accounting');
        revalidatePath('/accounting/cash-book');
        revalidatePath('/accounting/accounts');
        return true;
    }, {
        maxWait: 15000,
        timeout: 60000
    });
}

export async function uploadSalesPaymentDocument(paymentId: string, url: string, name: string) {
    const session = await getServerSession(authOptions);
    if (!session) throw new Error("Unauthorized");

    return prisma.$transaction(async (tx: any) => {
        const payment = await tx.salesPayment.findUnique({
            where: { id: paymentId }
        });

        if (!payment) throw new Error("Không tìm thấy Phiếu Thu này");
        await verifyActionOwnership('SALES_PAYMENTS', 'EDIT', payment.creatorId);

        let existingDocs: any[] = [];
        if (payment.attachment) {
            try {
                existingDocs = JSON.parse(payment.attachment);
            } catch (e) {
                existingDocs = [{
                    url: payment.attachment,
                    name: "Chứng từ gốc",
                    uploadedAt: payment.createdAt
                }];
            }
        }

        existingDocs.push({
            url,
            name,
            uploadedAt: new Date().toISOString()
        });

        const updatedPayment = await tx.salesPayment.update({
            where: { id: paymentId },
            data: {
                attachment: JSON.stringify(existingDocs)
            },
            include: {
                customer: true,
                creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
                allocations: {
                    include: { invoice: true }
                }
            }
        });

        try {
            const { saveAttachment } = await import('@/lib/storage-vault');
            await saveAttachment({
                fileName: name,
                fileUrl: url,
                entityType: 'SALES_PAYMENT',
                entityId: paymentId,
                uploadedById: session.user.id
            });
        } catch (vaultErr) {
            console.error('Lỗi khi đồng bộ SystemAttachment cho SalesPayment:', vaultErr);
        }

        revalidatePath(`/sales/payments/${paymentId}`);
        return updatedPayment;
    });
}

export async function sendPaymentEmail(paymentId: string, to: string, subject: string, htmlBody: string) {
    try {
        const payment = await prisma.salesPayment.findUnique({
            where: { id: paymentId },
            include: { customer: true }
        });

        if (!payment || !payment.customer) {
            return { success: false, error: "Không tìm thấy phiếu thu hoặc khách hàng." };
        }

        const staffUser = await verifyViewOwnership('SALES_PAYMENTS', payment.creatorId);

        const res = await sendEmailWithTracking({
            to,
            subject,
            htmlBody,
            senderId: staffUser.id,
            customerId: payment.customerId
        });

        if (res.success) {
            await logCustomerActivity(
                payment.customerId,
                staffUser.id,
                'GỬI_EMAIL',
                `Đã gửi Email Xác nhận Thanh toán (Phiếu ${payment.code}) đến ${to}`
            );
        }

        return res;
    } catch (error: any) {
        console.error("Lỗi khi gửi email xác nhận thanh toán:", error);
        return { success: false, error: error.message };
    }
}
