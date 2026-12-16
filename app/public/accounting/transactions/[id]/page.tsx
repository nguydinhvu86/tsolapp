import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ShieldCheck, Receipt, BookOpen } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { PublicToolbar } from '@/app/public/_components/PublicToolbar';
import { PublicTechHero } from '@/app/public/_components/PublicTechHero';
import { ClassicA4VoucherPrintSheet } from '@/app/public/_components/ClassicA4VoucherPrintSheet';

export const dynamic = 'force-dynamic';

const formatVND = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const tx = await prisma.cashTransaction.findUnique({
        where: { id: params.id },
        include: { customer: true, supplier: true },
    });
    const allowed = tx
        ? await canAccessPublicDoc({ token: searchParams?.token, entityId: tx.id, customerId: tx.customerId })
        : false;

    const isReceipt = tx?.type === 'RECEIPT';
    const docTitle =
        allowed && tx
            ? `${isReceipt ? 'Phiếu Thu' : 'Phiếu Chi'} #${tx.code} | T-SOLUTION`
            : 'Phiếu Thu / Chi | T-SOLUTION';
    const desc =
        allowed && tx
            ? `Chứng từ ${isReceipt ? 'thu tiền' : 'chi tiền'} dành cho ${tx.payerReceiver} - T-SOLUTION`
            : 'Chi tiết phiếu thu/chi - T-SOLUTION';

    return {
        title: docTitle,
        description: desc,
        openGraph: { title: docTitle, description: desc },
    };
}

export default async function PublicCashTransactionPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const transaction = await prisma.cashTransaction.findUnique({
        where: { id: params.id },
        include: {
            customer: true,
            supplier: true,
            project: true,
            financeAccount: true,
            createdBy: true,
        },
    });

    if (!transaction) {
        notFound();
    }
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: transaction.id,
        customerId: transaction.customerId,
    });
    if (!allowed) {
        notFound();
    }

    const [session, settings] = await Promise.all([
        getServerSession(authOptions),
        prisma.systemSetting.findMany({
            where: {
                key: {
                    in: [
                        'COMPANY_FULL_NAME',
                        'COMPANY_NAME',
                        'COMPANY_DISPLAY_NAME',
                        'COMPANY_ADDRESS',
                        'COMPANY_LOGO',
                        'COMPANY_PHONE',
                        'COMPANY_EMAIL',
                        'COMPANY_TAX',
                        'COMPANY_TAX_CODE',
                        'COMPANY_CITY',
                        'WATERMARK_ENABLED',
                        'WATERMARK_TYPE',
                        'WATERMARK_TEXT',
                        'WATERMARK_IMAGE_URL',
                        'WATERMARK_OPACITY',
                        'WATERMARK_ROTATION',
                        'WATERMARK_COLOR',
                        'WATERMARK_SIZE',
                        'WATERMARK_DOCUMENTS',
                    ],
                },
            },
        }),
    ]);

    const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName =
        settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'CÔNG TY TNHH GIẢI PHÁP CÔNG NGHỆ TSOL';
    const compAddress = settingsMap['COMPANY_ADDRESS'] || 'TP. Hồ Chí Minh, Việt Nam';
    const compPhone = settingsMap['COMPANY_PHONE'] || '';
    const compEmail = settingsMap['COMPANY_EMAIL'] || '';
    const compLogo = settingsMap['COMPANY_LOGO'] || null;
    const compTax = settingsMap['COMPANY_TAX'] || settingsMap['COMPANY_TAX_CODE'] || '';
    const cityName = settingsMap['COMPANY_CITY'] || 'TP. Hồ Chí Minh';

    const isReceipt = transaction.type === 'RECEIPT';
    const formCode = isReceipt ? 'Mẫu số 01 - TT' : 'Mẫu số 02 - TT';
    const titleText = isReceipt ? 'PHIẾU THU' : 'PHIẾU CHI';

    const date = new Date(transaction.transactionDate);
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const dateFormatted = `${pad(day)}/${pad(month)}/${year}`;
    const dateFooterLine = `${cityName}, ngày ${pad(day)} tháng ${pad(month)} năm ${year}`;

    const debitAccount = isReceipt
        ? transaction.paymentMethod === 'BANK_TRANSFER'
            ? '1121'
            : '1111'
        : transaction.supplierId
            ? '331'
            : transaction.customerId
                ? '131'
                : '642';

    const creditAccount = isReceipt
        ? transaction.customerId
            ? '131'
            : '511'
        : transaction.paymentMethod === 'BANK_TRANSFER'
            ? '1121'
            : '1111';

    const paymentMethodLabel =
        transaction.paymentMethod === 'CASH'
            ? 'Tiền mặt'
            : transaction.paymentMethod === 'BANK_TRANSFER'
                ? 'Chuyển khoản'
                : transaction.paymentMethod;
    const paymentMethodWithAccount = `${paymentMethodLabel}${
        transaction.financeAccount ? ` (${transaction.financeAccount.name})` : ''
    }`;
    const resolvedAddress =
        transaction.address || transaction.customer?.address || transaction.supplier?.address || '';
    const resolvedPhone =
        transaction.phone || transaction.customer?.phone || transaction.supplier?.phone || '';
    const resolvedReason =
        transaction.reason || (isReceipt ? 'Thu tiền theo chứng từ' : 'Chi tiền theo chứng từ');
    const amountInWords = numberToVietnameseWords(transaction.amount || 0);

    return (
        <div
            className="public-doc-shell print-wrapper min-h-screen w-full text-slate-900 font-sans antialiased bg-[#F2F6F4]"
            style={{ colorScheme: 'light', color: '#0f172a' }}
        >
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                        @media print {
                            @page { size: A4 portrait; margin: 12mm; }
                        }
                    `,
                }}
            />

            {/* ========================================================================
                WEB SHOWCASE VIEW (Unified TSOL Tech Portal)
               ======================================================================== */}
            <div className="web-public-view min-h-screen flex flex-col">
                <PublicToolbar
                    companyLogo={compLogo}
                    companyName={compName}
                    docTypeLabel={isReceipt ? 'Phiếu thu quỹ' : 'Phiếu chi quỹ'}
                    code={transaction.code}
                    statusLabel={transaction.payerSignature ? 'Đã ký xác nhận' : 'Chờ ký xác nhận'}
                    statusTone={transaction.payerSignature ? 'emerald' : 'amber'}
                    extraBadge={formCode}
                    extraBadgeTone="slate"
                    isStaff={isStaff}
                    shareTitle={`Phiếu ${isReceipt ? 'Thu' : 'Chi'} #${transaction.code}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`${isReceipt ? 'PhieuThu' : 'PhieuChi'}_${transaction.code}`}
                    showSignShortcut={false}
                    wide={true}
                />

                <main className="w-full max-w-[1180px] mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5 flex-1">
                    {/* 1. TSOL TECH HERO BANNER */}
                    <PublicTechHero
                        compName={compName}
                        compAddress={compAddress}
                        compPhone={compPhone}
                        compEmail={compEmail}
                        compTax={compTax}
                        compLogo={compLogo}
                        eyebrowEn={
                            isReceipt
                                ? 'Official Cash Receipt • TT200'
                                : 'Official Cash Payment • TT200'
                        }
                        titleVi={titleText}
                        code={transaction.code}
                        statusLabel={transaction.payerSignature ? 'Đã ký xác nhận' : 'Chờ ký xác nhận'}
                        statusTone={transaction.payerSignature ? 'emerald' : 'amber'}
                        recipientEyebrow={
                            isReceipt ? 'Thông tin người nộp tiền' : 'Thông tin người nhận tiền'
                        }
                        recipientName={transaction.payerReceiver || '---'}
                        recipientAddress={resolvedAddress || undefined}
                        recipientPhone={resolvedPhone || undefined}
                        metaFields={[
                            { label: 'Ngày chứng từ', value: dateFormatted },
                            { label: 'Hạch toán', value: `Nợ ${debitAccount} • Có ${creditAccount}` },
                            { label: 'Mẫu biểu', value: formCode },
                            { label: 'Hình thức', value: paymentMethodLabel },
                        ]}
                        ownerLabel="Người lập phiếu"
                        ownerName={transaction.createdBy?.name || 'Sys Admin'}
                        ownerEmail={transaction.createdBy?.email || compEmail}
                        ownerPhone={compPhone}
                        amountEyebrow={isReceipt ? 'Tổng số tiền thu' : 'Tổng số tiền chi'}
                        amountValue={formatVND(transaction.amount)}
                        amountSubline={
                            transaction.financeAccount
                                ? `Quỹ / TK: ${transaction.financeAccount.name}`
                                : 'Ban hành theo TT 200/2014/TT-BTC'
                        }
                        completedBadgeText={
                            transaction.payerSignature ? 'Đã ký xác nhận điện tử' : undefined
                        }
                        primaryCta={
                            !transaction.payerSignature
                                ? {
                                      label: 'Ký xác nhận chứng từ',
                                      targetId: 'public-signature-section',
                                  }
                                : undefined
                        }
                    />

                    {/* 2. ACCOUNTING VOUCHER DETAILS */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                                    Nội Dung Chứng Từ Kế Toán ({formCode})
                                </h3>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                                    <BookOpen size={12} className="text-emerald-600" />
                                    Nợ {debitAccount} / Có {creditAccount}
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                    <Receipt size={12} />
                                    {paymentMethodLabel}
                                </span>
                            </div>
                        </div>

                        <div className="p-5 sm:p-6">
                            <div className="overflow-x-auto rounded-xl border border-slate-300">
                                <table className="public-grid-table w-full text-xs sm:text-[13px] text-slate-800">
                                    <tbody>
                                        <tr className="bg-white">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50 w-56 sm:w-64">
                                                {isReceipt ? 'Họ và tên người nộp tiền' : 'Họ và tên người nhận tiền'}
                                            </td>
                                            <td className="py-3 px-4 font-extrabold text-slate-900 text-sm">
                                                {transaction.payerReceiver || '—'}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/40">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                Địa chỉ / Đơn vị
                                            </td>
                                            <td className="py-3 px-4 text-slate-800">
                                                {resolvedAddress || '—'}
                                            </td>
                                        </tr>
                                        <tr className="bg-white">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                Số điện thoại liên hệ
                                            </td>
                                            <td className="py-3 px-4 font-mono text-slate-800">
                                                {resolvedPhone || '—'}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/40">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                {isReceipt ? 'Lý do thu tiền' : 'Lý do chi tiền'}
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-slate-900">
                                                {resolvedReason}
                                            </td>
                                        </tr>
                                        <tr className="bg-white">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                Hình thức & Tài khoản quỹ
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-slate-900">
                                                {paymentMethodWithAccount}
                                            </td>
                                        </tr>
                                        {transaction.project && (
                                            <tr className="bg-slate-50/40">
                                                <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                    Dự án liên quan
                                                </td>
                                                <td className="py-3 px-4 font-semibold text-slate-900">
                                                    {transaction.project.name}
                                                </td>
                                            </tr>
                                        )}
                                        <tr className="bg-emerald-50/80">
                                            <td className="py-3.5 px-4 font-extrabold uppercase tracking-wider text-emerald-950">
                                                {isReceipt ? 'Tổng Số Tiền Thu' : 'Tổng Số Tiền Chi'}
                                            </td>
                                            <td className="py-3.5 px-4 font-black text-lg text-emerald-700 tabular-nums">
                                                {formatVND(transaction.amount)}
                                            </td>
                                        </tr>
                                        <tr className="bg-white">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                Viết bằng chữ
                                            </td>
                                            <td className="py-3 px-4 italic font-semibold text-slate-900">
                                                {amountInWords}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/40">
                                            <td className="py-3 px-4 font-bold text-slate-600 bg-emerald-50/50">
                                                Chứng từ kèm theo
                                            </td>
                                            <td className="py-3 px-4 italic text-slate-700">
                                                01 chứng từ gốc •{' '}
                                                {isReceipt
                                                    ? 'Liên 1: Lưu tại quỹ - Liên 2: Giao người nộp'
                                                    : 'Liên 1: Lưu tại quỹ - Liên 2: Giao người nhận'}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </section>

                    {/* 3. 5-COLUMN TT200 SIGNATURES */}
                    <section
                        id="public-signature-section"
                        className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden"
                    >
                        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                            <div className="flex items-center gap-2">
                                <span className="w-1 h-4 rounded-full bg-emerald-600" />
                                <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                    Ký Xác Nhận Chứng Từ ({titleText})
                                </h4>
                            </div>
                            <span className="text-xs italic text-slate-500">{dateFooterLine}</span>
                        </div>

                        <div className="p-5 sm:p-7 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center items-start">
                            {/* 1. Giám Đốc */}
                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-[11px] sm:text-xs uppercase text-slate-900">
                                    Giám Đốc
                                </span>
                                <span className="text-[10px] text-slate-500 italic mt-0.5">(Ký, đóng dấu)</span>
                                <div className="min-h-[82px]" />
                            </div>

                            {/* 2. Kế Toán Trưởng */}
                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-[11px] sm:text-xs uppercase text-slate-900">
                                    Kế Toán Trưởng
                                </span>
                                <span className="text-[10px] text-slate-500 italic mt-0.5">(Ký, họ tên)</span>
                                <div className="min-h-[82px]" />
                            </div>

                            {/* 3. Thủ Quỹ */}
                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-[11px] sm:text-xs uppercase text-slate-900">
                                    Thủ Quỹ
                                </span>
                                <span className="text-[10px] text-slate-500 italic mt-0.5">(Ký, họ tên)</span>
                                <div className="min-h-[82px]" />
                            </div>

                            {/* 4. Người Lập Phiếu */}
                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-[11px] sm:text-xs uppercase text-slate-900">
                                    Người Lập Phiếu
                                </span>
                                <span className="text-[10px] text-slate-500 italic mt-0.5">(Ký, họ tên)</span>
                                <div className="min-h-[82px]" />
                                <span className="font-bold text-slate-900 text-xs leading-snug">
                                    {transaction.createdBy?.name || 'Sys Admin'}
                                </span>
                            </div>

                            {/* 5. Người Nộp / Nhận Tiền (Online Interactive) */}
                            <div className="col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center">
                                <span className="font-bold text-[11px] sm:text-xs uppercase text-slate-900">
                                    {isReceipt ? 'Người Nộp Tiền' : 'Người Nhận Tiền'}
                                </span>
                                <span className="text-[10px] text-slate-500 italic mt-0.5">(Ký, ghi rõ họ tên)</span>
                                <div className="min-h-[82px] flex flex-col items-center justify-center w-full py-1">
                                    <DocumentSignatureBlock
                                        entityType="CASH_TRANSACTION"
                                        entityId={transaction.id}
                                        role="PAYER_RECEIVER"
                                        initialSignature={transaction.payerSignature}
                                        initialSignedAt={transaction.payerSignedAt}
                                        title={isReceipt ? 'Người Nộp Tiền' : 'Người Nhận Tiền'}
                                        signerName={transaction.payerReceiver}
                                        canSign={true}
                                        variant="inline"
                                        metadata={{
                                            ip: transaction.payerSignIP,
                                            device: transaction.payerSignDevice,
                                            location: transaction.payerSignLocation,
                                        }}
                                    />
                                </div>
                                <span className="font-bold text-slate-900 text-xs leading-snug">
                                    {transaction.payerReceiver || '—'}
                                </span>
                            </div>
                        </div>

                        <div className="px-5 sm:px-6 py-3 bg-slate-50/80 border-t border-slate-200/80 text-xs text-slate-600 italic">
                            Đã nhận đủ số tiền (viết bằng chữ):{' '}
                            <span className="font-semibold not-italic text-slate-900">{amountInWords}</span>
                        </div>
                    </section>

                    <footer className="pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                            {compName}
                            {compTax ? ` • MST: ${compTax}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span>Chứng từ quỹ điện tử xác thực • #{transaction.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (TT200 Formal Vietnamese Cash Voucher)
               ======================================================================== */}
            <ClassicA4VoucherPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType={isReceipt ? 'SALES_PAYMENT' : 'PURCHASE_PAYMENT'}
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                formCodeRight={{
                    formCode,
                    circularNote: '(Ban hành theo TT số 200/2014/TT-BTC)',
                    debitAccount,
                    creditAccount,
                }}
                title={titleText}
                subtitle={
                    isReceipt
                        ? '(Liên 1: Lưu tại quỹ - Liên 2: Giao người nộp)'
                        : '(Liên 1: Lưu tại quỹ - Liên 2: Giao người nhận)'
                }
                code={transaction.code}
                dateStr={dateFormatted}
                detailLines={[
                    {
                        label: isReceipt ? 'Họ và tên người nộp tiền' : 'Họ và tên người nhận tiền',
                        value: transaction.payerReceiver || '—',
                        bold: true,
                    },
                    { label: 'Địa chỉ / Đơn vị', value: resolvedAddress || '—' },
                    { label: 'Số điện thoại liên hệ', value: resolvedPhone || '—' },
                    { label: isReceipt ? 'Lý do thu tiền' : 'Lý do chi tiền', value: resolvedReason },
                    { label: 'Hình thức / Quỹ', value: paymentMethodWithAccount },
                    ...(transaction.project
                        ? [{ label: 'Dự án', value: transaction.project.name }]
                        : []),
                ]}
                amountLabel="Số tiền"
                amount={transaction.amount}
                amountInWords={amountInWords}
                attachmentNote="01 chứng từ gốc."
                dateFooterLine={dateFooterLine}
                signatures={[
                    { title: 'GIÁM ĐỐC', subtitle: '(Ký, đóng dấu)' },
                    { title: 'KẾ TOÁN TRƯỞNG', subtitle: '(Ký, họ tên)' },
                    { title: 'THỦ QUỸ', subtitle: '(Ký, họ tên)' },
                    {
                        title: 'NGƯỜI LẬP PHIẾU',
                        subtitle: '(Ký, họ tên)',
                        signerName: transaction.createdBy?.name || 'Sys Admin',
                    },
                    {
                        title: isReceipt ? 'NGƯỜI NỘP TIỀN' : 'NGƯỜI NHẬN TIỀN',
                        subtitle: '(Ký, ghi rõ họ tên)',
                        signatureUrl: transaction.payerSignature,
                        signerName: transaction.payerReceiver || '—',
                    },
                ]}
            />
        </div>
    );
}
