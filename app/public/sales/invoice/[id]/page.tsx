import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { FileText, ShieldCheck } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { BANK_QR_SETTING_KEYS, buildDocumentBankQr } from '@/lib/bank-qr';
import { formatDate, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { PublicViewTracker } from '@/app/components/ui/PublicViewTracker';
import { PublicToolbar, type StatusTone } from '@/app/public/_components/PublicToolbar';
import { PublicTechHero } from '@/app/public/_components/PublicTechHero';
import { PublicBankPaymentCard } from '@/app/public/_components/PublicBankPaymentCard';
import { PublicMobileCompanyCard } from '@/app/public/_components/PublicMobileCompanyCard';
import { ClassicA4LineDocPrintSheet } from '@/app/public/_components/ClassicA4PrintSheet';

export const dynamic = 'force-dynamic';

const formatMoney = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

function renderTaxCell(taxRate?: number | null) {
    if (taxRate === -1) {
        return (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[10px] font-bold text-slate-700">
                KCT
            </span>
        );
    }
    return <span className="tabular-nums font-medium text-slate-700">{formatTaxRate(taxRate)}</span>;
}

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const invoice = await prisma.salesInvoice.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });
    const allowed = invoice
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: invoice.id,
              customerId: invoice.customerId,
          })
        : false;

    const docTitle = allowed && invoice ? `Hóa Đơn #${invoice.code || ''} | T-SOLUTION` : 'Hóa Đơn | T-SOLUTION';
    const desc =
        allowed && invoice?.customer?.name
            ? `Hóa đơn bán hàng trực tuyến dành cho khách hàng ${invoice.customer.name} - T-SOLUTION`
            : 'Chi tiết hóa đơn bán hàng trực tuyến - T-SOLUTION';

    return {
        title: docTitle,
        description: desc,
        openGraph: {
            title: docTitle,
            description: desc,
            images: [
                {
                    url: 'https://inside.tsol.vn/og-image.jpg',
                    secureUrl: 'https://inside.tsol.vn/og-image.jpg',
                    width: 1200,
                    height: 630,
                    type: 'image/jpeg',
                    alt: 'T-SOLUTION Business Software',
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title: docTitle,
            description: desc,
            images: ['https://inside.tsol.vn/og-image.jpg'],
        },
    };
}

export default async function PublicSalesInvoicePage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const invoice = await prisma.salesInvoice.findUnique({
        where: { id: params.id },
        include: {
            customer: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            salesperson: { select: { id: true, name: true, email: true, avatar: true } },
            items: { include: { product: true } },
        },
    });

    if (!invoice) {
        notFound();
    }

    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: invoice.id,
        customerId: invoice.customerId,
    });
    if (!allowed) {
        notFound();
    }

    const paidAmount = Math.max(0, invoice.paidAmount || 0);
    const remainingAmount = Math.max(0, (invoice.totalAmount || 0) - paidAmount);
    const isPaidFull = invoice.status === 'PAID' || (invoice.totalAmount > 0 && remainingAmount <= 0);
    const isCancelled = invoice.status === 'CANCELLED';

    const [settings, staffSession] = await Promise.all([
        prisma.systemSetting.findMany({
            where: {
                key: {
                    in: [
                        'COMPANY_FULL_NAME',
                        'COMPANY_NAME',
                        'COMPANY_ADDRESS',
                        'COMPANY_LOGO',
                        'COMPANY_PHONE',
                        'COMPANY_EMAIL',
                        'COMPANY_TAX_CODE',
                        'COMPANY_TAX',
                        'WATERMARK_ENABLED',
                        'WATERMARK_TYPE',
                        'WATERMARK_TEXT',
                        'WATERMARK_IMAGE_URL',
                        'WATERMARK_OPACITY',
                        'WATERMARK_ROTATION',
                        'WATERMARK_COLOR',
                        'WATERMARK_SIZE',
                        'WATERMARK_DOCUMENTS',
                        'BANK_INFO_ENABLED',
                        'BANK_INFO_CONTENT',
                        ...BANK_QR_SETTING_KEYS,
                    ],
                },
            },
        }),
        getServerSession(authOptions),
    ]);

    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName = settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'CÔNG TY CHƯA CẬP NHẬT';
    const compAddress = settingsMap['COMPANY_ADDRESS'] || '';
    const compPhone = settingsMap['COMPANY_PHONE'] || '';
    const compEmail = settingsMap['COMPANY_EMAIL'] || '';
    const compLogo = settingsMap['COMPANY_LOGO'] || null;
    const compTax = settingsMap['COMPANY_TAX_CODE'] || settingsMap['COMPANY_TAX'] || '';
    const isStaff = Boolean(staffSession?.user?.id && staffSession.user.role !== 'CUSTOMER');
    const ownerName = invoice.salesperson?.name || invoice.creator?.name || '---';
    const ownerEmail = invoice.salesperson?.email || invoice.creator?.email || compEmail;

    // Due date status calculation
    const todayAtMidnight = new Date();
    todayAtMidnight.setHours(0, 0, 0, 0);
    let dueDaysDelta: number | null = null;
    if (invoice.dueDate) {
        const due = new Date(invoice.dueDate);
        due.setHours(0, 0, 0, 0);
        dueDaysDelta = Math.ceil((due.getTime() - todayAtMidnight.getTime()) / (1000 * 60 * 60 * 24));
    }
    const isOverdue = !isPaidFull && !isCancelled && dueDaysDelta !== null && dueDaysDelta < 0;
    const isDueSoon = !isPaidFull && !isCancelled && dueDaysDelta !== null && dueDaysDelta >= 0 && dueDaysDelta <= 3;

    const statusInfo: { label: string; tone: StatusTone } = isCancelled
        ? { label: 'Đã hủy', tone: 'rose' }
        : isPaidFull
            ? { label: 'Đã thu đủ tiền', tone: 'emerald' }
            : isOverdue
                ? { label: `Quá hạn ${Math.abs(dueDaysDelta!)} ngày`, tone: 'rose' }
                : isDueSoon
                    ? {
                          label: dueDaysDelta === 0 ? 'Đến hạn hôm nay' : `Sắp đến hạn (${dueDaysDelta} ngày)`,
                          tone: 'amber',
                      }
                    : invoice.status === 'PARTIAL_PAID'
                        ? { label: 'Đã thu một phần', tone: 'blue' }
                        : invoice.status === 'DRAFT'
                            ? { label: 'Bản dự thảo', tone: 'slate' }
                            : { label: 'Chờ thanh toán', tone: 'blue' };

    const amountInWords = numberToVietnameseWords(invoice.totalAmount || 0);
    const mainItemNumbers = computeMainItemNumbers(invoice.items);
    const trimmedNotes = invoice.notes?.trim() || '';
    const hasNotes = trimmedNotes.length > 0;
    const bankInfoContent =
        settingsMap['BANK_INFO_ENABLED'] === 'true' && settingsMap['BANK_INFO_CONTENT']?.trim()
            ? settingsMap['BANK_INFO_CONTENT']
            : null;
    const companyBankQr = buildDocumentBankQr(settingsMap, {
        amount: remainingAmount > 0 ? remainingAmount : invoice.totalAmount,
        memo: `TT ${invoice.code}`,
        template: 'qr_only',
    });
    const hasBankInfo = Boolean(bankInfoContent || companyBankQr);

    return (
        <div
            className="public-doc-shell print-wrapper min-h-screen w-full text-slate-900 font-sans antialiased bg-[#F2F6F4]"
            style={{ colorScheme: 'light', color: '#0f172a' }}
        >
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                        @media print {
                            @page { size: A4 portrait; margin: 14mm; }
                        }
                    `,
                }}
            />

            {/* ========================================================================
                WEB SHOWCASE VIEW (Unified TSOL Tech Portal)
               ======================================================================== */}
            {!isStaff && (
                <PublicViewTracker
                    entityType="SALES_INVOICE"
                    entityId={invoice.id}
                    token={searchParams?.token}
                />
            )}
            <div className="web-public-view min-h-screen flex flex-col">
                <PublicToolbar
                    companyLogo={compLogo}
                    companyName={compName}
                    docTypeLabel="Hóa đơn"
                    code={invoice.code}
                    statusLabel={statusInfo.label}
                    statusTone={statusInfo.tone}
                    isStaff={isStaff}
                    shareTitle={`Hóa Đơn #${invoice.code || ''}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`HoaDon_${invoice.code}`}
                    showSignShortcut={false}
                    wide={true}
                />

                <main className="w-full max-w-[1180px] 2k:max-w-[1320px] 4k:max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-4 sm:space-y-5 flex-1">
                    {/* 1. TSOL TECH HERO BANNER */}
                    <PublicTechHero
                        hideCompanyOnMobile={true}
                        compName={compName}
                        compAddress={compAddress}
                        compPhone={compPhone}
                        compEmail={compEmail}
                        compTax={compTax}
                        compLogo={compLogo}
                        eyebrowEn="Official Commercial Invoice"
                        titleVi="HÓA ĐƠN BÁN HÀNG"
                        code={invoice.code}
                        statusLabel={statusInfo.label}
                        statusTone={statusInfo.tone}
                        recipientEyebrow="Thông tin khách hàng"
                        recipientName={invoice.customer?.name || '---'}
                        recipientAddress={invoice.customer?.address || undefined}
                        recipientPhone={invoice.customer?.phone || undefined}
                        recipientTaxCode={invoice.customer?.taxCode || undefined}
                        metaFields={[
                            { label: 'Ngày phát hành', value: formatDate(invoice.date) || '---' },
                            { label: 'Hạn thanh toán', value: formatDate(invoice.dueDate) || 'Theo thỏa thuận' },
                        ]}
                        ownerLabel="Chuyên viên phụ trách"
                        ownerName={ownerName}
                        ownerEmail={ownerEmail}
                        ownerPhone={compPhone}
                        amountEyebrow={paidAmount > 0 && !isPaidFull ? 'Còn phải thanh toán' : 'Tổng giá trị hóa đơn'}
                        amountValue={formatMoney(paidAmount > 0 && !isPaidFull ? remainingAmount : invoice.totalAmount)}
                        amountSubline={
                            paidAmount > 0 && !isPaidFull
                                ? `Tổng HĐ: ${formatMoney(invoice.totalAmount)} • Đã thu: ${formatMoney(paidAmount)}`
                                : `Trước thuế: ${formatMoney(invoice.subTotal || 0)} • VAT: ${formatMoney(invoice.taxAmount || 0)}`
                        }
                        progressBar={
                            paidAmount > 0 && invoice.totalAmount > 0
                                ? {
                                      percent: Math.round((paidAmount / invoice.totalAmount) * 100),
                                      label: isPaidFull ? 'Hoàn tất thanh toán' : 'Tiến độ thanh toán',
                                      detail: `${Math.min(100, Math.round((paidAmount / invoice.totalAmount) * 100))}%`,
                                  }
                                : undefined
                        }
                        completedBadgeText={
                            invoice.customerSignature
                                ? `Đã ký xác nhận${invoice.customerSignedAt ? ` (${formatDate(invoice.customerSignedAt)})` : ''}`
                                : isCancelled
                                    ? 'Hóa đơn đã hủy'
                                    : undefined
                        }
                        primaryCta={
                            !invoice.customerSignature && !isCancelled
                                ? {
                                      label: 'Ký xác nhận hóa đơn',
                                      targetId: 'public-signature-section',
                                  }
                                : undefined
                        }
                    />

                    {/* 2. CRISP FULL-GRID LINE ITEMS TABLE CARD */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_28px_-12px_rgba(15,23,42,0.07)] overflow-hidden">
                        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-[14.5px] font-bold text-slate-900 tracking-tight">
                                    Chi Tiết Sản Phẩm &amp; Dịch Vụ
                                </h3>
                                <span className="px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                    {invoice.items?.length || 0} hạng mục
                                </span>
                            </div>
                            <span className="text-[12px] text-slate-400 font-medium">Đơn vị tính: Việt Nam Đồng (VNĐ)</span>
                        </div>

                        {/* MOBILE CARD LIST VIEW (< 768px — Zero horizontal scroll!) */}
                        <div className="md:hidden p-3.5 space-y-3 bg-slate-50/40">
                            {invoice.items?.map((item: any, index: number) => {
                                const itemName = item.customName || item.product?.name || 'Sản phẩm tự do';
                                const unitLabel = item.product?.unit || item.unit || '';

                                return (
                                    <div
                                        key={`m-${item.id}`}
                                        className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs"
                                    >
                                        <div className="flex items-start gap-2">
                                            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold tabular-nums shrink-0 mt-0.5">
                                                {item.isSubItem ? '↳' : mainItemNumbers[index]}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-[13.5px] font-bold text-slate-900 leading-snug break-words">
                                                    {itemName}
                                                </div>
                                                {item.product?.sku && (
                                                    <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600 font-medium">
                                                        SKU: {item.product.sku}
                                                    </div>
                                                )}
                                                {item.description && (
                                                    <div className="mt-1.5 text-[12px] text-slate-500 whitespace-pre-line leading-relaxed break-words">
                                                        {item.description}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-600 tabular-nums">
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 font-semibold text-slate-800">
                                                    {item.quantity} {unitLabel}
                                                </span>
                                                <span>×</span>
                                                <span className="font-medium text-slate-700">{formatMoney(item.unitPrice)}</span>
                                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                                    • Thuế: {renderTaxCell(item.taxRate)}
                                                </span>
                                            </div>
                                            <div className="text-right ml-auto">
                                                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-medium">Thành tiền</div>
                                                <div className="text-[14.5px] font-bold text-emerald-700 tabular-nums">
                                                    {formatMoney(item.totalPrice)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Mobile Financial & Debt Summary Card */}
                            <div className="rounded-xl bg-white border border-emerald-200/90 overflow-hidden shadow-xs">
                                <div className="px-3.5 py-2.5 space-y-1.5 text-[12.5px] divide-y divide-slate-100">
                                    <div className="flex items-center justify-between gap-2 py-1">
                                        <span className="text-slate-600 font-medium">Tổng tiền trước thuế</span>
                                        <span className="font-bold text-slate-800 tabular-nums">{formatMoney(invoice.subTotal || 0)}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 py-1">
                                        <span className="text-slate-600 font-medium">Tổng tiền thuế (VAT)</span>
                                        <span className="font-bold text-slate-800 tabular-nums">{formatMoney(invoice.taxAmount || 0)}</span>
                                    </div>
                                    {paidAmount > 0 && (
                                        <div className="flex items-center justify-between gap-2 py-1">
                                            <span className="text-emerald-700 font-medium">Đã thanh toán</span>
                                            <span className="font-bold text-emerald-700 tabular-nums">-{formatMoney(paidAmount)}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="px-3.5 py-3 bg-emerald-50/90 border-t border-emerald-200/80 flex items-center justify-between gap-2">
                                    <span className="text-[12.5px] font-bold uppercase tracking-wider text-emerald-950">
                                        {paidAmount > 0 && !isPaidFull ? 'Còn Phải Thanh Toán' : 'Tổng Cộng Thanh Toán'}
                                    </span>
                                    <span className="text-[17px] font-bold text-emerald-700 tabular-nums">
                                        {formatMoney(paidAmount > 0 && !isPaidFull ? remainingAmount : invoice.totalAmount)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* TABLET (iPad) & DESKTOP FULL-BORDERED CRISP DATA GRID (>= 768px) */}
                        <div className="hidden md:block p-4 sm:p-6">
                            <div className="overflow-x-auto rounded-xl border border-slate-300">
                                <table className="public-grid-table w-full text-xs lg:text-[13px] text-slate-800">
                                    <thead>
                                        <tr className="bg-emerald-50/90 text-emerald-950">
                                            <th className="py-3 px-3 text-center font-bold w-14 text-[11px] uppercase tracking-wider">STT</th>
                                            <th className="py-3 px-4 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm / Dịch Vụ</th>
                                            <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-24 text-[11px] uppercase tracking-wider">SL</th>
                                            <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-36 text-[11px] uppercase tracking-wider">Đơn Giá</th>
                                            <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-20 text-[11px] uppercase tracking-wider">Thuế</th>
                                            <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-40 text-[11px] uppercase tracking-wider">Thành Tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {invoice.items?.map((item: any, index: number) => (
                                            <tr
                                                key={item.id}
                                                className={`transition-colors hover:bg-emerald-50/30 ${
                                                    index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                                                }`}
                                            >
                                                <td className="py-3.5 px-3 text-center text-slate-500 tabular-nums font-bold">
                                                    {item.isSubItem ? '—' : mainItemNumbers[index]}
                                                </td>
                                                <td className="py-3.5 px-4 align-top">
                                                    <div className="font-bold text-slate-900 leading-snug">
                                                        {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                    </div>
                                                    {item.product?.sku && (
                                                        <div className="text-[12px] text-slate-500 mt-0.5">
                                                            SKU: {item.product.sku}
                                                        </div>
                                                    )}
                                                    {item.description && (
                                                        <div className="text-[12px] text-slate-500 whitespace-pre-line mt-1 leading-relaxed">
                                                            {item.description}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-3 text-center whitespace-nowrap tabular-nums font-semibold text-slate-800">
                                                    {item.quantity} {item.product?.unit || item.unit || ''}
                                                </td>
                                                <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums text-slate-700">
                                                    {formatMoney(item.unitPrice)}
                                                </td>
                                                <td className="py-3.5 px-3 text-center whitespace-nowrap">
                                                    {renderTaxCell(item.taxRate)}
                                                </td>
                                                <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums font-extrabold text-slate-900">
                                                    {formatMoney(item.totalPrice)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="bg-slate-50/70">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                Tổng tiền trước thuế:
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                {formatMoney(invoice.subTotal || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/70">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                Tổng tiền thuế (VAT):
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                {formatMoney(invoice.taxAmount || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-emerald-50/90">
                                            <td colSpan={5} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                Tổng Cộng Thanh Toán:
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                {formatMoney(invoice.totalAmount)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="px-5 sm:px-6 py-3 bg-slate-50/80 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                            <div>
                                <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11.5px] mr-2">
                                    Bằng chữ:
                                </span>
                                <span className="italic font-medium text-slate-800">{amountInWords}</span>
                            </div>
                            <span className="text-[12px] text-slate-400">Bản in PDF tuân thủ mẫu chứng từ A4 chuẩn</span>
                        </div>
                    </section>

                    {/* 3. NOTES & BANK TRANSFER INFO (Clean Text Only — Matching Báo Giá ERP) */}
                    {(hasNotes || hasBankInfo) && (
                        <section
                            className={`grid grid-cols-1 ${hasNotes && hasBankInfo ? 'lg:grid-cols-2' : ''} gap-5 items-stretch`}
                        >
                            {hasNotes && (
                                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col">
                                    <div className="flex items-center gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
                                        <FileText size={14} className="text-emerald-600 shrink-0" />
                                        <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
                                            Ghi Chú Hóa Đơn
                                        </h4>
                                    </div>
                                    <div className="text-[13px] text-slate-700 whitespace-pre-line leading-[1.68] flex-1">
                                        {trimmedNotes}
                                    </div>
                                </div>
                            )}

                            {hasBankInfo && (
                                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col justify-center [&>section]:m-0">
                                    <PublicBankPaymentCard
                                        bankInfoContent={bankInfoContent}
                                        companyQr={companyBankQr}
                                    />
                                </div>
                            )}
                        </section>
                    )}

                    {/* 4. DIGITAL E-SIGNATURE SECTION */}
                    <section
                        id="public-signature-section"
                        className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden"
                    >
                        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                            <div className="flex items-center gap-2">
                                <span className="w-1 h-4 rounded-full bg-emerald-600" />
                                <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
                                    Xác Nhận &amp; Ký Điện Tử Trực Tuyến
                                </h4>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-500">
                                <ShieldCheck size={13} className="text-emerald-600" />
                                <span>Ghi nhận dấu thời gian &amp; địa chỉ IP xác thực</span>
                            </span>
                        </div>

                        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-8">
                            <DocumentSignatureBlock
                                entityType="SALES_INVOICE"
                                entityId={invoice.id}
                                role="CUSTOMER"
                                title="NGƯỜI MUA HÀNG"
                                subtitle="(Ký xác nhận hóa đơn)"
                                canSign={!isCancelled}
                                initialSignature={invoice.customerSignature}
                                initialSignedAt={invoice.customerSignedAt}
                                signerName={invoice.customer?.name}
                                metadata={{
                                    ip: invoice.customerSignIP,
                                    device: invoice.customerSignDevice,
                                    location: invoice.customerSignLocation,
                                }}
                            />
                            <DocumentSignatureBlock
                                entityType="SALES_INVOICE"
                                entityId={invoice.id}
                                role="COMPANY"
                                title="NGƯỜI LẬP BIỂU"
                                subtitle="(Ký tên)"
                                canSign={false}
                                initialSignature={invoice.companySignature}
                                initialSignedAt={invoice.companySignedAt}
                                signerName={ownerName !== '---' ? ownerName : undefined}
                            />
                        </div>
                    </section>

                    {/* 5. MOBILE ONLY: SUPPLIER COMPANY INFO BELOW FORM */}
                    <PublicMobileCompanyCard
                        compName={compName}
                        compLogo={compLogo}
                        compTax={compTax}
                        compPhone={compPhone}
                        compEmail={compEmail}
                        compAddress={compAddress}
                    />

                    <footer className="pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                            {compName}
                            {compTax ? ` • MST: ${compTax}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span>Hóa đơn điện tử xác thực • #{invoice.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Exact Formal Vietnamese A4 Times New Roman)
               ======================================================================== */}
            <ClassicA4LineDocPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType="SALES_INVOICE"
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                title="HÓA ĐƠN BÁN HÀNG"
                code={invoice.code}
                dateStr={formatDate(invoice.date) || '---'}
                topRightStamp={
                    isPaidFull
                        ? { text: 'ĐÃ THANH TOÁN ĐỦ', color: '#059669' }
                        : isCancelled
                            ? { text: 'ĐÃ HỦY', color: '#dc2626' }
                            : undefined
                }
                leftSectionTitle="THÔNG TIN KHÁCH HÀNG"
                leftRows={[
                    { label: 'Tên khách hàng', value: invoice.customer?.name || '---' },
                    ...(invoice.customer?.address ? [{ label: 'Địa chỉ', value: invoice.customer.address }] : []),
                    ...(invoice.customer?.phone ? [{ label: 'Điện thoại', value: invoice.customer.phone }] : []),
                ]}
                rightSectionTitle="ĐIỀU KIỆN & THANH TOÁN"
                rightRows={[
                    { label: 'Hạn thanh toán', value: formatDate(invoice.dueDate) || '---' },
                    { label: 'Người lập', value: ownerName },
                    { label: 'Trạng thái', value: statusInfo.label },
                ]}
                items={(invoice.items || []).map((item: any) => ({
                    id: item.id,
                    name: item.customName || item.product?.name || 'Sản phẩm tự do',
                    sku: item.product?.sku,
                    description: item.description,
                    quantity: item.quantity,
                    unit: item.product?.unit || item.unit,
                    unitPrice: item.unitPrice,
                    taxRate: item.taxRate,
                    totalPrice: item.totalPrice,
                    isSubItem: Boolean(item.isSubItem),
                }))}
                totalRows={[
                    { label: 'Tổng tiền trước thuế:', value: formatMoney(invoice.subTotal || 0) },
                    { label: 'Tổng tiền thuế:', value: formatMoney(invoice.taxAmount || 0) },
                    { label: 'TỔNG CỘNG:', value: formatMoney(invoice.totalAmount), bold: true },
                ]}
                amountInWords={amountInWords}
                notes={trimmedNotes || null}
                vietQr={null}
                bankInfoContent={bankInfoContent}
                bankQr={companyBankQr}
                signatures={[
                    {
                        title: 'NGƯỜI MUA HÀNG',
                        subtitle: '(Ký tên)',
                        signatureUrl: invoice.customerSignature,
                        signerName: invoice.customer?.name,
                    },
                    {
                        title: 'NGƯỜI LẬP BIỂU',
                        subtitle: '(Ký tên)',
                        signatureUrl: invoice.companySignature,
                        signerName: ownerName !== '---' ? ownerName : undefined,
                    },
                ]}
            />
        </div>
    );
}
