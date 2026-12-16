import { prisma } from '@/lib/prisma';

export interface PublicBankAccountInfo {
    bankBin: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
}

/**
 * Fetches the default company bank account for public invoice VietQR display.
 * Must ONLY be called from server components after `canAccessPublicDoc()` passes.
 */
export async function getPublicCompanyBankAccount(): Promise<PublicBankAccountInfo | null> {
    try {
        const [bankAcc, settings] = await Promise.all([
            prisma.financeAccount.findFirst({
                where: { type: 'BANK', isActive: true, accountNumber: { not: null } },
                orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
                select: { name: true, bankName: true, accountNumber: true, branch: true },
            }),
            prisma.systemSetting.findMany({
                where: {
                    key: {
                        in: ['BANK_BIN', 'BANK_NAME', 'BANK_ACCOUNT_NUMBER', 'BANK_ACCOUNT_NAME', 'COMPANY_NAME', 'COMPANY_FULL_NAME'],
                    },
                },
            }),
        ]);

        const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
        const accountNumber = (bankAcc?.accountNumber || map['BANK_ACCOUNT_NUMBER'] || '').trim();
        if (!accountNumber) return null;

        return {
            bankBin: (map['BANK_BIN'] || bankAcc?.bankName || 'MB').trim(),
            bankName: (bankAcc?.bankName || map['BANK_NAME'] || '').trim(),
            accountNumber,
            accountName: (map['BANK_ACCOUNT_NAME'] || map['COMPANY_FULL_NAME'] || map['COMPANY_NAME'] || bankAcc?.name || '').trim(),
        };
    } catch {
        return null;
    }
}
