import { prisma } from './prisma';
import { signLocalFileUrl } from './crypto';

export interface PortalCompanyBankInfo {
    companyName: string;
    companyLogo: string | null;
    companyPhone?: string;
    companyEmail?: string;
    companyAddress?: string;
    bankInfoContent?: string;
    bankBin?: string;
    bankAccount?: string;
    bankOwner?: string;
    bankName?: string;
}

export async function getPortalCompanyBankInfo(): Promise<PortalCompanyBankInfo> {
    const settings = await prisma.systemSetting.findMany({
        where: {
            key: {
                in: [
                    'COMPANY_NAME',
                    'COMPANY_DISPLAY_NAME',
                    'COMPANY_LOGO',
                    'COMPANY_PHONE',
                    'COMPANY_EMAIL',
                    'COMPANY_ADDRESS',
                    'BANK_INFO_ENABLED',
                    'BANK_INFO_CONTENT',
                    'COMPANY_BANK_INFO',
                    'COMPANY_BANK_NAME',
                    'COMPANY_BANK_ACCOUNT',
                    'COMPANY_BANK_OWNER',
                    'COMPANY_BANK_BIN',
                    'BANK_NAME',
                    'BANK_ACCOUNT',
                    'BANK_ACCOUNT_NAME',
                    'BANK_BIN',
                ],
            },
        },
    });

    const map: Record<string, string> = {};
    settings.forEach((s) => {
        map[s.key] = s.value;
    });

    const companyName = map.COMPANY_DISPLAY_NAME || map.COMPANY_NAME || 'Doanh nghiệp';
    const bankInfoContent =
        map.BANK_INFO_ENABLED === 'false'
            ? undefined
            : map.BANK_INFO_CONTENT || map.COMPANY_BANK_INFO || undefined;

    return {
        companyName,
        companyLogo: map.COMPANY_LOGO ? signLocalFileUrl(map.COMPANY_LOGO, 7200) : null,
        companyPhone: map.COMPANY_PHONE || undefined,
        companyEmail: map.COMPANY_EMAIL || undefined,
        companyAddress: map.COMPANY_ADDRESS || undefined,
        bankInfoContent,
        bankBin: map.COMPANY_BANK_BIN || map.BANK_BIN || undefined,
        bankAccount: map.COMPANY_BANK_ACCOUNT || map.BANK_ACCOUNT || undefined,
        bankOwner: map.COMPANY_BANK_OWNER || map.BANK_ACCOUNT_NAME || undefined,
        bankName: map.COMPANY_BANK_NAME || map.BANK_NAME || undefined,
    };
}

export function getSmartCompanyInitials(name: string): string {
    if (!name) return 'KH';
    const cleaned = name
        .replace(/^(CÔNG TY|CTY)\s+(TNHH|CỔ PHẦN|CP|MTV|TNHH MTV|TNHH TM|TNHH SX|TNHH DV|TNHH ỨNG DỤNG|TM|DV)\s*/i, '')
        .replace(/^(TNHH|CỔ PHẦN|CP|MTV)\s*/i, '')
        .trim();
    const words = (cleaned || name).split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
        return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
    }
    return (words[0] || 'KH').substring(0, 2).toUpperCase();
}
