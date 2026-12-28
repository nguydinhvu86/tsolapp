export interface VietnamBank {
    bin: string;
    shortName: string;
    name: string;
}

export const VIETNAM_BANKS: VietnamBank[] = [
    { bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại thương Việt Nam (VCB)' },
    { bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam (ICB)' },
    { bin: '970418', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
    { bin: '970405', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn' },
    { bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam (TCB)' },
    { bin: '970422', shortName: 'MBBank', name: 'Ngân hàng TMCP Quân đội (MB)' },
    { bin: '970416', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
    { bin: '970432', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
    { bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín (STB)' },
    { bin: '970423', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong' },
    { bin: '970441', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam' },
    { bin: '970437', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM' },
    { bin: '970443', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
    { bin: '970448', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông' },
    { bin: '970426', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
    { bin: '970440', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á' },
    { bin: '970431', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam' },
    { bin: '970449', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam' },
    { bin: '970428', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á' },
    { bin: '970425', shortName: 'ABBank', name: 'Ngân hàng TMCP An Bình' },
    { bin: '970409', shortName: 'Bac A Bank', name: 'Ngân hàng TMCP Bắc Á' },
    { bin: '970454', shortName: 'BVBank', name: 'Ngân hàng TMCP Bản Việt (VietCapital)' },
    { bin: '970412', shortName: 'PVcomBank', name: 'Ngân hàng TMCP Đại Chúng Việt Nam' },
    { bin: '970419', shortName: 'NCB', name: 'Ngân hàng TMCP Quốc Dân' },
    { bin: '970452', shortName: 'KienlongBank', name: 'Ngân hàng TMCP Kiên Long' },
    { bin: '970433', shortName: 'VietBank', name: 'Ngân hàng TMCP Việt Nam Thương Tín' },
    { bin: '970400', shortName: 'Saigonbank', name: 'Ngân hàng TMCP Sài Gòn Công Thương' },
    { bin: '970430', shortName: 'PGBank', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển' },
    { bin: '970427', shortName: 'VietABank', name: 'Ngân hàng TMCP Việt Á' },
    { bin: '970438', shortName: 'BaoVietBank', name: 'Ngân hàng TMCP Bảo Việt' },
    { bin: '970414', shortName: 'OceanBank', name: 'Ngân hàng TM TNHH MTV Đại Dương' },
    { bin: '970408', shortName: 'GPBank', name: 'Ngân hàng TM TNHH MTV Dầu Khí Toàn Cầu' },
    { bin: '970444', shortName: 'CBBank', name: 'Ngân hàng TM TNHH MTV Xây dựng Việt Nam' },
    { bin: '970424', shortName: 'Shinhan Bank', name: 'Ngân hàng TNHH MTV Shinhan Việt Nam' },
    { bin: '970457', shortName: 'Woori Bank', name: 'Ngân hàng TNHH MTV Woori Việt Nam' },
    { bin: '970439', shortName: 'Public Bank', name: 'Ngân hàng TNHH MTV Public Việt Nam' },
    { bin: '458761', shortName: 'HSBC', name: 'Ngân hàng TNHH MTV HSBC Việt Nam' },
    { bin: '970410', shortName: 'Standard Chartered', name: 'Ngân hàng TNHH MTV Standard Chartered VN' },
    { bin: '970458', shortName: 'UOB', name: 'Ngân hàng TNHH MTV United Overseas Bank' },
    { bin: '422589', shortName: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam' },
    { bin: '546034', shortName: 'CAKE by VPBank', name: 'Ngân hàng số CAKE by VPBank' },
    { bin: '546035', shortName: 'Ubank by VPBank', name: 'Ngân hàng số Ubank by VPBank' },
    { bin: '963388', shortName: 'Timo', name: 'Ngân hàng số Timo by Bản Việt' },
];

export const BANK_QR_SETTING_KEYS = [
    'BANK_QR_ENABLED',
    'BANK_BIN',
    'BANK_NAME',
    'BANK_ACCOUNT_NUMBER',
    'BANK_ACCOUNT_NAME',
] as const;

export interface BankQrConfig {
    enabled: boolean;
    bankBin: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
}

export interface DocumentBankQr {
    qrUrl: string;
    bankBin: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    amount?: number;
    memo?: string;
}

export function findVietnamBankByBin(bin?: string | null): VietnamBank | undefined {
    if (!bin) return undefined;
    const normalized = bin.trim().toLowerCase();
    return VIETNAM_BANKS.find(
        (b) => b.bin.toLowerCase() === normalized || b.shortName.toLowerCase() === normalized
    );
}

export function getBankQrConfigFromSettings(
    settings?: Record<string, string | undefined> | null
): BankQrConfig | null {
    if (!settings) return null;
    const enabled = settings['BANK_QR_ENABLED'] === 'true';
    const bankBin = (settings['BANK_BIN'] || '').trim();
    const accountNumber = (settings['BANK_ACCOUNT_NUMBER'] || '').trim();

    if (!enabled || !bankBin || !accountNumber) {
        return null;
    }

    const matchedBank = findVietnamBankByBin(bankBin);
    const bankName = (settings['BANK_NAME'] || matchedBank?.shortName || bankBin).trim();
    const accountName = (
        settings['BANK_ACCOUNT_NAME'] ||
        settings['COMPANY_FULL_NAME'] ||
        settings['COMPANY_NAME'] ||
        ''
    ).trim();

    return {
        enabled: true,
        bankBin,
        bankName,
        accountNumber,
        accountName,
    };
}

export function buildVietQrImageUrl(params: {
    bankBin: string;
    accountNumber: string;
    accountName?: string;
    amount?: number;
    addInfo?: string;
    template?: 'qr_only' | 'compact' | 'compact2' | 'print';
}): string {
    const bankBin = params.bankBin.trim();
    const accountNumber = params.accountNumber.trim().replace(/\s+/g, '');
    const template = params.template || 'qr_only';

    if (!bankBin || !accountNumber) return '';

    const searchParams = new URLSearchParams();
    searchParams.set('bin', bankBin);
    searchParams.set('account', accountNumber);
    searchParams.set('template', template);
    if (params.amount && Number.isFinite(params.amount) && params.amount > 0) {
        searchParams.set('amount', String(Math.round(params.amount)));
    }
    if (params.addInfo && params.addInfo.trim()) {
        searchParams.set('addInfo', params.addInfo.trim().slice(0, 50));
    }
    if (params.accountName && params.accountName.trim()) {
        searchParams.set('accountName', params.accountName.trim());
    }

    return `/api/public/vietqr?${searchParams.toString()}`;
}

export function buildDocumentBankQr(
    settings?: Record<string, string | undefined> | null,
    options?: {
        amount?: number;
        memo?: string;
        template?: 'qr_only' | 'compact' | 'compact2' | 'print';
    }
): DocumentBankQr | null {
    const config = getBankQrConfigFromSettings(settings);
    if (!config) return null;

    const qrUrl = buildVietQrImageUrl({
        bankBin: config.bankBin,
        accountNumber: config.accountNumber,
        accountName: config.accountName,
        amount: options?.amount,
        addInfo: options?.memo,
        template: options?.template || 'qr_only',
    });

    if (!qrUrl) return null;

    return {
        qrUrl,
        bankBin: config.bankBin,
        bankName: config.bankName,
        accountNumber: config.accountNumber,
        accountName: config.accountName,
        amount: options?.amount && options.amount > 0 ? Math.round(options.amount) : undefined,
        memo: options?.memo?.trim() || undefined,
    };
}
