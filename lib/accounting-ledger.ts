import { prisma } from '@/lib/prisma';
import { isValidNonNegativeAmount } from '@/lib/prisma-safe';

export interface JournalLineInput {
    accountCode: string;
    debitAmount: number;
    creditAmount: number;
    description?: string;
    partnerType?: 'CUSTOMER' | 'SUPPLIER' | 'EMPLOYEE';
    partnerId?: string;
}

export interface CreateJournalEntryInput {
    entryNumber?: string;
    date?: Date;
    description: string;
    refType?:
        | 'SALES_INVOICE'
        | 'SALES_PAYMENT'
        | 'PURCHASE_BILL'
        | 'PURCHASE_PAYMENT'
        | 'EXPENSE'
        | 'CASH_TRANSACTION'
        | 'MANUAL';
    refId?: string;
    creatorId?: string;
    lines: JournalLineInput[];
}

/**
 * Danh mục hệ thống tài khoản chuẩn kế toán doanh nghiệp Việt Nam (VAS TT200/133)
 */
export const DEFAULT_CHART_OF_ACCOUNTS = [
    { code: '111', name: 'Tiền mặt tại quỹ', type: 'ASSET', level: 1 },
    { code: '112', name: 'Tiền gửi ngân hàng', type: 'ASSET', level: 1 },
    { code: '131', name: 'Phải thu của khách hàng', type: 'ASSET', level: 1 },
    { code: '133', name: 'Thuế GTGT được khấu trừ', type: 'ASSET', level: 1 },
    { code: '141', name: 'Tạm ứng nhân viên', type: 'ASSET', level: 1 },
    { code: '156', name: 'Hàng hóa tồn kho', type: 'ASSET', level: 1 },
    { code: '211', name: 'Tài sản cố định hữu hình', type: 'ASSET', level: 1 },
    { code: '331', name: 'Phải trả cho người bán (NCC)', type: 'LIABILITY', level: 1 },
    { code: '3331', name: 'Thuế GTGT phải nộp', type: 'LIABILITY', level: 1 },
    { code: '334', name: 'Phải trả người lao động (Lương)', type: 'LIABILITY', level: 1 },
    { code: '411', name: 'Vốn đầu tư của chủ sở hữu', type: 'EQUITY', level: 1 },
    { code: '511', name: 'Doanh thu bán hàng và cung cấp dịch vụ', type: 'REVENUE', level: 1 },
    { code: '632', name: 'Giá vốn hàng bán (COGS)', type: 'EXPENSE', level: 1 },
    { code: '642', name: 'Chi phí quản lý doanh nghiệp', type: 'EXPENSE', level: 1 },
    { code: '811', name: 'Chi phí khác', type: 'EXPENSE', level: 1 },
    { code: '911', name: 'Xác định kết quả kinh doanh', type: 'EQUITY', level: 1 },
];

const DEFAULT_COA_MAP = new Map(DEFAULT_CHART_OF_ACCOUNTS.map(a => [a.code, a]));

async function ensureAccountsExistTx(tx: any, codes: string[]) {
    const uniqueCodes = Array.from(new Set(codes.filter(Boolean)));
    if (uniqueCodes.length === 0) return;
    const existing = await tx.chartOfAccount.findMany({
        where: { code: { in: uniqueCodes } },
        select: { code: true }
    });
    const existingSet = new Set(existing.map((a: any) => a.code));
    for (const code of uniqueCodes) {
        if (!existingSet.has(code)) {
            const def = DEFAULT_COA_MAP.get(code);
            if (def) {
                await tx.chartOfAccount.create({
                    data: {
                        code: def.code,
                        name: def.name,
                        type: def.type,
                        level: def.level,
                        balance: 0,
                        isActive: true
                    }
                });
            }
        }
    }
}

/**
 * Khởi tạo danh mục tài khoản mặc định nếu chưa tồn tại
 */
export async function seedChartOfAccounts() {
    for (const acc of DEFAULT_CHART_OF_ACCOUNTS) {
        await prisma.chartOfAccount.upsert({
            where: { code: acc.code },
            update: { name: acc.name, type: acc.type },
            create: {
                code: acc.code,
                name: acc.name,
                type: acc.type,
                level: acc.level,
                balance: 0,
                isActive: true
            }
        });
    }
}

/**
 * Tạo bút toán kép bên trong transaction hiện hữu (hoặc tự tạo transaction nếu gọi qua createJournalEntry).
 * Hỗ trợ idempotency khi có refType + refId.
 */
export async function postJournalEntryTx(tx: any, input: CreateJournalEntryInput) {
    if (!input.lines || input.lines.length < 2) {
        throw new Error('Bút toán kép phải có ít nhất 2 dòng (1 Nợ, 1 Có)');
    }

    if (input.refType && input.refId) {
        const alreadyPosted = await tx.journalEntry.findFirst({
            where: {
                refType: input.refType,
                refId: input.refId,
                status: 'POSTED'
            },
            include: { lines: true }
        });
        if (alreadyPosted) return alreadyPosted;
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of input.lines) {
        const debit = Number(line.debitAmount ?? 0);
        const credit = Number(line.creditAmount ?? 0);
        if (!isValidNonNegativeAmount(debit) || !isValidNonNegativeAmount(credit)) {
            throw new Error('Số tiền Nợ/Có trên dòng bút toán không được âm hoặc không hợp lệ');
        }
        totalDebit += debit;
        totalCredit += credit;
    }

    totalDebit = Math.round(totalDebit * 100) / 100;
    totalCredit = Math.round(totalCredit * 100) / 100;

    if (totalDebit <= 0) {
        throw new Error('Tổng giá trị bút toán phải lớn hơn 0');
    }

    if (totalDebit !== totalCredit) {
        throw new Error(`Bút toán không cân đối! Tổng Nợ (${totalDebit.toLocaleString('vi-VN')} đ) khác Tổng Có (${totalCredit.toLocaleString('vi-VN')} đ)`);
    }

    await ensureAccountsExistTx(tx, input.lines.map(l => l.accountCode));

    const entryNumber =
        input.entryNumber ||
        `JE-${Date.now()}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;

    const entry = await tx.journalEntry.create({
        data: {
            entryNumber,
            date: input.date || new Date(),
            description: input.description,
            refType: input.refType || 'MANUAL',
            refId: input.refId || null,
            status: 'POSTED',
            totalDebit,
            totalCredit,
            creatorId: input.creatorId || null,
            lines: {
                create: input.lines.map(line => ({
                    accountCode: line.accountCode,
                    debitAmount: Math.round((Number(line.debitAmount) || 0) * 100) / 100,
                    creditAmount: Math.round((Number(line.creditAmount) || 0) * 100) / 100,
                    description: line.description || input.description,
                    partnerType: line.partnerType || null,
                    partnerId: line.partnerId || null,
                }))
            }
        },
        include: { lines: true }
    });

    for (const line of input.lines) {
        const delta = Math.round(((Number(line.debitAmount) || 0) - (Number(line.creditAmount) || 0)) * 100) / 100;
        if (delta !== 0) {
            await tx.chartOfAccount.update({
                where: { code: line.accountCode },
                data: { balance: { increment: delta } }
            });
        }
    }

    return entry;
}

/**
 * Tạo Bút toán Kép (Double-Entry Journal) độc lập.
 */
export async function createJournalEntry(input: CreateJournalEntryInput) {
    return prisma.$transaction(async (tx) => postJournalEntryTx(tx, input));
}

/**
 * Hủy / Hoàn tác các bút toán POSTED gắn với chứng từ nguồn khi hủy chứng từ.
 */
export async function reverseJournalByRefTx(
    tx: any,
    refType: string,
    refId: string,
    reason?: string
) {
    const entries = await tx.journalEntry.findMany({
        where: { refType, refId, status: 'POSTED' },
        include: { lines: true }
    });

    for (const entry of entries) {
        await tx.journalEntry.update({
            where: { id: entry.id },
            data: {
                status: 'CANCELLED',
                description: reason ? `${entry.description} [Đã hủy: ${reason}]` : entry.description
            }
        });
        for (const line of entry.lines) {
            const delta = Math.round(((line.debitAmount || 0) - (line.creditAmount || 0)) * 100) / 100;
            if (delta !== 0) {
                await tx.chartOfAccount.update({
                    where: { code: line.accountCode },
                    data: { balance: { decrement: delta } }
                });
            }
        }
    }
}

/**
 * Hạch toán tự động Hóa đơn Bán hàng: Nợ 131 / Có 511, Có 3331
 */
export async function postSalesInvoiceToLedgerTx(tx: any, invoiceId: string, creatorId?: string) {
    const invoice = await tx.salesInvoice.findUnique({
        where: { id: invoiceId },
        include: { customer: true }
    });
    if (!invoice || invoice.status === 'DRAFT' || invoice.status === 'CANCELLED') return null;

    const total = Math.round((Number(invoice.totalAmount) || 0) * 100) / 100;
    if (total <= 0) return null;

    const tax = Math.min(total, Math.max(0, Math.round((Number(invoice.taxAmount) || 0) * 100) / 100));
    const revenue = Math.round((total - tax) * 100) / 100;

    const lines: JournalLineInput[] = [
        {
            accountCode: '131',
            debitAmount: total,
            creditAmount: 0,
            description: `Phải thu KH ${invoice.customer?.name || ''} - HĐ ${invoice.code}`,
            partnerType: 'CUSTOMER',
            partnerId: invoice.customerId
        }
    ];

    if (revenue > 0) {
        lines.push({
            accountCode: '511',
            debitAmount: 0,
            creditAmount: revenue,
            description: `Doanh thu bán hàng HĐ ${invoice.code}`
        });
    }
    if (tax > 0) {
        lines.push({
            accountCode: '3331',
            debitAmount: 0,
            creditAmount: tax,
            description: `Thuế GTGT đầu ra HĐ ${invoice.code}`
        });
    }

    return postJournalEntryTx(tx, {
        date: invoice.date || new Date(),
        description: `Hạch toán doanh thu Hóa đơn bán ${invoice.code}`,
        refType: 'SALES_INVOICE',
        refId: invoice.id,
        creatorId: creatorId || invoice.creatorId || undefined,
        lines
    });
}

export async function postSalesInvoiceToLedger(invoiceId: string, creatorId?: string) {
    return prisma.$transaction(async (tx) => postSalesInvoiceToLedgerTx(tx, invoiceId, creatorId));
}

/**
 * Hạch toán tự động Phiếu thu từ Khách hàng: Nợ 111/112 / Có 131
 */
export async function postSalesPaymentToLedgerTx(tx: any, paymentId: string, creatorId?: string) {
    const payment = await tx.salesPayment.findUnique({
        where: { id: paymentId },
        include: { customer: true }
    });
    if (!payment || payment.status === 'CANCELLED') return null;

    const amount = Math.round((Number(payment.amount) || 0) * 100) / 100;
    if (amount <= 0) return null;

    const cashAccount = payment.paymentMethod === 'CASH' ? '111' : '112';

    return postJournalEntryTx(tx, {
        date: payment.date || new Date(),
        description: `Hạch toán phiếu thu khách hàng ${payment.code}`,
        refType: 'SALES_PAYMENT',
        refId: payment.id,
        creatorId: creatorId || payment.creatorId || undefined,
        lines: [
            {
                accountCode: cashAccount,
                debitAmount: amount,
                creditAmount: 0,
                description: `Thu tiền ${payment.customer?.name || ''} - PT ${payment.code}`
            },
            {
                accountCode: '131',
                debitAmount: 0,
                creditAmount: amount,
                description: `Giảm trừ công nợ phải thu ${payment.customer?.name || ''}`,
                partnerType: 'CUSTOMER',
                partnerId: payment.customerId
            }
        ]
    });
}

export async function postSalesPaymentToLedger(paymentId: string, creatorId?: string) {
    return prisma.$transaction(async (tx) => postSalesPaymentToLedgerTx(tx, paymentId, creatorId));
}

/**
 * Hạch toán tự động Hóa đơn Mua hàng khi duyệt: Nợ 156 (hàng hóa) / Nợ 642 (dịch vụ) + Nợ 133 / Có 331
 */
export async function postPurchaseBillToLedgerTx(tx: any, billId: string, creatorId?: string) {
    const bill = await tx.purchaseBill.findUnique({
        where: { id: billId },
        include: { supplier: true, items: { include: { product: { select: { type: true } } } } }
    });
    if (!bill || bill.status === 'DRAFT' || bill.status === 'CANCELLED') return null;

    const total = Math.round((Number(bill.totalAmount) || 0) * 100) / 100;
    if (total <= 0) return null;

    const tax = Math.min(total, Math.max(0, Math.round((Number(bill.taxAmount) || 0) * 100) / 100));
    const netAmount = Math.round((total - tax) * 100) / 100;

    // Phân loại tài khoản Nợ: mặc định 156 nếu có sản phẩm vật lý, 642 nếu toàn bộ là dịch vụ/chi phí
    const hasPhysicalProduct = (bill.items || []).some((i: any) => i.product?.type === 'PRODUCT');
    const debitAccount = hasPhysicalProduct ? '156' : '642';

    const lines: JournalLineInput[] = [];
    if (netAmount > 0) {
        lines.push({
            accountCode: debitAccount,
            debitAmount: netAmount,
            creditAmount: 0,
            description: `${hasPhysicalProduct ? 'Nhập kho hàng hóa' : 'Chi phí dịch vụ mua ngoài'} HĐ ${bill.code}`
        });
    }
    if (tax > 0) {
        lines.push({
            accountCode: '133',
            debitAmount: tax,
            creditAmount: 0,
            description: `Thuế GTGT được khấu trừ HĐ ${bill.code}`
        });
    }
    lines.push({
        accountCode: '331',
        debitAmount: 0,
        creditAmount: total,
        description: `Phải trả NCC ${bill.supplier?.name || ''} - HĐ ${bill.code}`,
        partnerType: 'SUPPLIER',
        partnerId: bill.supplierId
    });

    return postJournalEntryTx(tx, {
        date: bill.date || new Date(),
        description: `Hạch toán Hóa đơn mua hàng ${bill.code}`,
        refType: 'PURCHASE_BILL',
        refId: bill.id,
        creatorId: creatorId || bill.creatorId || undefined,
        lines
    });
}

/**
 * Hạch toán tự động Phiếu chi trả Nhà cung cấp: Nợ 331 / Có 111/112
 */
export async function postPurchasePaymentToLedgerTx(tx: any, paymentId: string, creatorId?: string) {
    const payment = await tx.purchasePayment.findUnique({
        where: { id: paymentId },
        include: { supplier: true }
    });
    if (!payment || payment.status === 'CANCELLED') return null;

    const amount = Math.round((Number(payment.amount) || 0) * 100) / 100;
    if (amount <= 0) return null;

    const cashAccount = payment.paymentMethod === 'CASH' ? '111' : '112';

    return postJournalEntryTx(tx, {
        date: payment.date || new Date(),
        description: `Hạch toán phiếu chi trả NCC ${payment.code}`,
        refType: 'PURCHASE_PAYMENT',
        refId: payment.id,
        creatorId: creatorId || payment.creatorId || undefined,
        lines: [
            {
                accountCode: '331',
                debitAmount: amount,
                creditAmount: 0,
                description: `Thanh toán công nợ NCC ${payment.supplier?.name || ''} - PC ${payment.code}`,
                partnerType: 'SUPPLIER',
                partnerId: payment.supplierId
            },
            {
                accountCode: cashAccount,
                debitAmount: 0,
                creditAmount: amount,
                description: `Chi tiền trả NCC ${payment.supplier?.name || ''}`
            }
        ]
    });
}

/**
 * Hạch toán tự động Chi phí hoạt động: Nợ 642 / Có 111/112
 */
export async function postExpenseToLedgerTx(tx: any, expenseId: string, creatorId?: string) {
    const expense = await tx.expense.findUnique({
        where: { id: expenseId },
        include: { category: true }
    });
    if (!expense || expense.status === 'CANCELLED') return null;

    const amount = Math.round((Number(expense.amount) || 0) * 100) / 100;
    if (amount <= 0) return null;

    const cashAccount = expense.paymentMethod === 'CASH' ? '111' : '112';

    return postJournalEntryTx(tx, {
        date: expense.date || new Date(),
        description: `Hạch toán chi phí ${expense.code}: ${expense.description}`,
        refType: 'EXPENSE',
        refId: expense.id,
        creatorId: creatorId || expense.creatorId || undefined,
        lines: [
            {
                accountCode: '642',
                debitAmount: amount,
                creditAmount: 0,
                description: `${expense.category?.name || 'Chi phí quản lý'}: ${expense.description}`
            },
            {
                accountCode: cashAccount,
                debitAmount: 0,
                creditAmount: amount,
                description: `Chi tiền ${expense.payee || expense.description}`
            }
        ]
    });
}

/**
 * Đồng bộ bù toàn bộ chứng từ đã phát sinh nhưng chưa có bút toán trong Sổ Cái VAS (Idempotent).
 */
export async function syncOperationalDocumentsToLedger(creatorId?: string): Promise<number> {
    await seedChartOfAccounts();

    const [invoices, salesPayments, bills, purchasePayments, expenses] = await Promise.all([
        prisma.salesInvoice.findMany({
            where: { status: { in: ['ISSUED', 'PARTIAL_PAID', 'PAID'] } },
            select: { id: true }
        }),
        prisma.salesPayment.findMany({
            where: { status: { not: 'CANCELLED' } },
            select: { id: true }
        }),
        prisma.purchaseBill.findMany({
            where: { status: { in: ['APPROVED', 'PARTIAL_PAID', 'PAID'] } },
            select: { id: true }
        }),
        prisma.purchasePayment.findMany({
            where: { status: { not: 'CANCELLED' } },
            select: { id: true }
        }),
        prisma.expense.findMany({
            where: { status: { not: 'CANCELLED' } },
            select: { id: true }
        }),
    ]);

    let postedCount = 0;

    await prisma.$transaction(async (tx) => {
        const existingEntries = await tx.journalEntry.findMany({
            where: { status: 'POSTED', refId: { not: null } },
            select: { refType: true, refId: true }
        });
        const existingSet = new Set(existingEntries.map((e: any) => `${e.refType}:${e.refId}`));

        for (const inv of invoices) {
            if (!existingSet.has(`SALES_INVOICE:${inv.id}`)) {
                const res = await postSalesInvoiceToLedgerTx(tx, inv.id, creatorId);
                if (res) postedCount++;
            }
        }
        for (const sp of salesPayments) {
            if (!existingSet.has(`SALES_PAYMENT:${sp.id}`)) {
                const res = await postSalesPaymentToLedgerTx(tx, sp.id, creatorId);
                if (res) postedCount++;
            }
        }
        for (const bill of bills) {
            if (!existingSet.has(`PURCHASE_BILL:${bill.id}`)) {
                const res = await postPurchaseBillToLedgerTx(tx, bill.id, creatorId);
                if (res) postedCount++;
            }
        }
        for (const pp of purchasePayments) {
            if (!existingSet.has(`PURCHASE_PAYMENT:${pp.id}`)) {
                const res = await postPurchasePaymentToLedgerTx(tx, pp.id, creatorId);
                if (res) postedCount++;
            }
        }
        for (const exp of expenses) {
            if (!existingSet.has(`EXPENSE:${exp.id}`)) {
                const res = await postExpenseToLedgerTx(tx, exp.id, creatorId);
                if (res) postedCount++;
            }
        }
    }, { maxWait: 15000, timeout: 60000 });

    return postedCount;
}
