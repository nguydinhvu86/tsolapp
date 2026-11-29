'use server'

import { prisma } from '@/lib/prisma';
import { createJournalEntry, seedChartOfAccounts, syncOperationalDocumentsToLedger } from '@/lib/accounting-ledger';
import { verifyActionPermission } from '@/lib/permissions';
import { revalidatePath } from 'next/cache';

export async function fetchGeneralLedgerData() {
    try {
        const user = await verifyActionPermission('ACCOUNTING_VIEW');
        await seedChartOfAccounts();

        // Nếu Sổ Cái chưa từng có bút toán chứng từ tự động, tự đồng bộ bù 1 lần để số liệu khớp với nghiệp vụ phát sinh
        const autoPostedCount = await prisma.journalEntry.count({
            where: { refType: { in: ['SALES_INVOICE', 'SALES_PAYMENT', 'PURCHASE_BILL', 'PURCHASE_PAYMENT', 'EXPENSE'] }, status: 'POSTED' }
        });
        if (autoPostedCount === 0) {
            await syncOperationalDocumentsToLedger((user as any)?.id);
        }

        const [entries, totalEntries, accounts] = await Promise.all([
            prisma.journalEntry.findMany({
                include: {
                    lines: {
                        orderBy: { createdAt: 'asc' }
                    }
                },
                orderBy: { date: 'desc' },
                take: 250
            }),
            prisma.journalEntry.count(),
            prisma.chartOfAccount.findMany({
                orderBy: { code: 'asc' }
            })
        ]);

        return { success: true, entries, totalEntries, accounts };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}

export async function syncLedgerFromOperations() {
    try {
        const user = await verifyActionPermission('ACCOUNTING_CREATE');
        const postedCount = await syncOperationalDocumentsToLedger((user as any)?.id);
        revalidatePath('/accounting/general-ledger');
        return { success: true, postedCount };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}

export async function createManualJournalEntry(input: {
    description: string;
    lines: Array<{
        accountCode: string;
        debitAmount: number;
        creditAmount: number;
        description?: string;
    }>;
}) {
    try {
        const user = await verifyActionPermission('ACCOUNTING_CREATE');
        const result = await createJournalEntry({
            description: input.description,
            refType: 'MANUAL',
            creatorId: (user as any)?.id,
            lines: input.lines
        });
        revalidatePath('/accounting/general-ledger');
        return { success: true, result };
    } catch (err: any) {
        return { success: false, error: err.message };
    }
}
