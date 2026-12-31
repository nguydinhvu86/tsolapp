import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import {
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Mail,
    MapPin,
    Phone,
    ShieldCheck,
    FileText,
    User,
    Hash,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { BANK_QR_SETTING_KEYS, buildDocumentBankQr } from '@/lib/bank-qr';
import { formatDate, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { PublicViewTracker } from '@/app/components/ui/PublicViewTracker';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { PublicToolbar, type StatusTone } from '@/app/public/_components/PublicToolbar';
import { PublicBankPaymentCard } from '@/app/public/_components/PublicBankPaymentCard';
import { PublicScrollButton } from '@/app/public/_components/PublicScrollButton';
import { PublicMobileCompanyCard } from '@/app/public/_components/PublicMobileCompanyCard';
import { EstimateClassicPrintSheet } from './EstimateClassicPrintSheet';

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
    const estimate = await prisma.salesEstimate.findUnique({
        where: { id: params.id },
        include: { customer: true, lead: true },
    });
    const allowed = estimate
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: estimate.id,
              customerId: estimate.customerId,
          })
        : false;

    const recipientName = estimate?.customer?.name || estimate?.lead?.company || estimate?.lead?.name || 'T-SOLUTION';
    const docTitle =
        allowed && estimate
            ? `Báo Giá #${estimate.code || ''} - ${(estimate as any).title || recipientName}`
            : 'Báo Giá | T-SOLUTION';
    const desc =
        allowed && recipientName
            ? `Báo giá trực tuyến dành cho khách hàng ${recipientName} - T-SOLUTION`
            : 'Chi tiết báo giá trực tuyến - T-SOLUTION';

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

export default async function PublicSalesEstimatePage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const estimate = await prisma.salesEstimate.findUnique({
        where: { id: params.id },
        include: {
            customer: true,
            lead: { select: { name: true, company: true, phone: true, email: true } },
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            salesperson: { select: { id: true, name: true, email: true, avatar: true } },
            items: { include: { product: true } },
        },
    });

    if (!estimate) {
        notFound();
    }

    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: estimate.id,
        customerId: estimate.customerId,
    });
    if (!allowed) {
        notFound();
    }

    const session = await getServerSession(authOptions);
    const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');

    // Lazy evaluate EXPIRED status
    const todayAtMidnight = new Date();
    todayAtMidnight.setHours(0, 0, 0, 0);

    if (
        estimate.status === 'SENT' &&
        estimate.validUntil &&
        new Date(estimate.validUntil).setHours(0, 0, 0, 0) < todayAtMidnight.getTime()
    ) {
        await prisma.salesEstimate.update({
            where: { id: estimate.id },
            data: { status: 'EXPIRED' },
        });
        estimate.status = 'EXPIRED';
    }

    const settings = await prisma.systemSetting.findMany({
        where: {
            key: {
                in: [
                    'COMPANY_FULL_NAME',
                    'COMPANY_NAME',
                    'COMPANY_ADDRESS',
                    'COMPANY_LOGO',
                    'COMPANY_PHONE',
                    'COMPANY_EMAIL',
                    'COMPANY_TAX',
                    'COMPANY_TAX_CODE',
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
    });

    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName = settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'CÔNG TY CHƯA CẬP NHẬT';
    const compAddress = settingsMap['COMPANY_ADDRESS'] || '';
    const compPhone = settingsMap['COMPANY_PHONE'] || '';
    const compEmail = settingsMap['COMPANY_EMAIL'] || '';
    const compLogo = settingsMap['COMPANY_LOGO'] || null;
    const compTax = settingsMap['COMPANY_TAX'] || settingsMap['COMPANY_TAX_CODE'] || '';

    const isLandscape = estimate.templateType === 'PROJECT_BREAKDOWN';
    const recipientName = estimate.customer?.name || estimate.lead?.company || estimate.lead?.name || '---';
    const recipientAddress = estimate.customer?.address || '';
    const recipientPhone = estimate.customer?.phone || estimate.lead?.phone || '';
    const recipientEmail = estimate.customer?.email || estimate.lead?.email || '';
    const ownerName = estimate.salesperson?.name || estimate.creator?.name || '---';
    const ownerEmail = estimate.salesperson?.email || estimate.creator?.email || compEmail;

    // Validity countdown calculation
    let daysRemaining: number | null = null;
    if (estimate.validUntil) {
        const validDate = new Date(estimate.validUntil);
        validDate.setHours(0, 0, 0, 0);
        daysRemaining = Math.ceil((validDate.getTime() - todayAtMidnight.getTime()) / (1000 * 60 * 60 * 24));
    }

    const statusInfo: { label: string; tone: StatusTone; heroBadgeClass: string } =
        estimate.status === 'ACCEPTED'
            ? {
                  label: 'Đã phê duyệt',
                  tone: 'emerald',
                  heroBadgeClass: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
              }
            : estimate.status === 'REJECTED'
                ? {
                      label: 'Từ chối',
                      tone: 'rose',
                      heroBadgeClass: 'bg-rose-400/20 text-rose-100 border-rose-300/40',
                  }
                : estimate.status === 'EXPIRED' || (daysRemaining !== null && daysRemaining < 0)
                    ? {
                          label: 'Hết hiệu lực',
                          tone: 'amber',
                          heroBadgeClass: 'bg-amber-400/20 text-amber-100 border-amber-300/40',
                      }
                    : estimate.status === 'SENT'
                        ? {
                              label:
                                  daysRemaining === 0
                                      ? 'Hết hạn hôm nay'
                                      : daysRemaining !== null && daysRemaining > 0
                                          ? `Còn hiệu lực ${daysRemaining} ngày`
                                          : 'Đã gửi khách hàng',
                              tone: daysRemaining !== null && daysRemaining <= 3 ? 'amber' : 'emerald',
                              heroBadgeClass:
                                  daysRemaining !== null && daysRemaining <= 3
                                      ? 'bg-amber-400/20 text-amber-100 border-amber-300/40'
                                      : 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
                          }
                        : {
                              label: 'Bản dự thảo',
                              tone: 'slate',
                              heroBadgeClass: 'bg-white/10 text-emerald-100 border-white/20',
                          };

    // Pre-calculate project breakdown totals if needed
    let sumVatTu = 0;
    let sumNhanCong = 0;
    if (isLandscape) {
        estimate.items?.forEach((item: any) => {
            sumVatTu += (item.quantity || 0) * (item.unitPrice || 0);
            sumNhanCong += (item.quantity || 0) * (item.laborPrice || 0);
        });
    }

    const amountInWords = numberToVietnameseWords(estimate.totalAmount || 0);
    const mainItemNumbers = computeMainItemNumbers(estimate.items);
    const hasNotes = Boolean(estimate.notes && estimate.notes.trim().length > 0);
    const bankInfoContent =
        settingsMap['BANK_INFO_ENABLED'] === 'true' && settingsMap['BANK_INFO_CONTENT']?.trim()
            ? settingsMap['BANK_INFO_CONTENT']
            : null;
    const companyBankQr = buildDocumentBankQr(settingsMap, {
        memo: estimate.code,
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
                            @page {
                                size: A4 ${isLandscape ? 'landscape' : 'portrait'};
                                margin: 14mm;
                            }
                        }
                    `,
                }}
            />

            {!isStaff && (
                <PublicViewTracker
                    entityType="SALES_ESTIMATE"
                    entityId={estimate.id}
                    token={searchParams?.token}
                />
            )}

            {/* ========================================================================
                WEB SHOWCASE VIEW (Modern Tech TSOL Portal — hidden when printing A4)
               ======================================================================== */}
            <div className="web-public-view min-h-screen flex flex-col">
                {/* Minimal Sticky Top Navigation */}
                <PublicToolbar
                    companyLogo={compLogo}
                    companyName={compName}
                    docTypeLabel="Báo giá"
                    code={estimate.code}
                    statusLabel={statusInfo.label}
                    statusTone={statusInfo.tone}
                    isStaff={isStaff}
                    shareTitle={`Báo Giá #${estimate.code || ''}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`BaoGia_${estimate.code}`}
                    orientation={isLandscape ? 'landscape' : 'portrait'}
                    showSignShortcut={false}
                    wide={true}
                />

                {/* Main Tech Container */}
                <main className="w-full max-w-[1180px] 2k:max-w-[1320px] 4k:max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-4 sm:space-y-5 flex-1">
                    {/* 1. TSOL TECH ARCHITECTURAL HERO BANNER */}
                    <section
                        className="relative rounded-2xl overflow-hidden shadow-[0_14px_40px_-14px_rgba(4,120,87,0.38)] border border-emerald-900/20 text-white"
                        style={{
                            background: 'linear-gradient(135deg, #022C22 0%, #064E3B 52%, #047857 100%)',
                        }}
                    >
                        {/* Precision Tech Grid Overlay */}
                        <div
                            className="absolute inset-0 pointer-events-none opacity-60"
                            style={{
                                backgroundImage:
                                    'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
                                backgroundSize: '32px 32px',
                            }}
                        />
                        <div
                            className="absolute -right-24 -top-24 w-80 h-80 rounded-full pointer-events-none"
                            style={{
                                background: 'radial-gradient(circle, rgba(16,185,129,0.28) 0%, transparent 70%)',
                            }}
                        />

                        <div className="relative z-10">
                            {/* Top Brand + Title Row (Logo always visible on mobile; full company info moved below form) */}
                            <div className="px-4 sm:px-6 md:px-7 pt-4 sm:pt-5 pb-4 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
                                    {compLogo && (
                                        <div className="inline-flex items-center justify-center bg-white rounded-xl px-3 py-1.5 shadow-sm shrink-0 self-start">
                                            <img
                                                src={compLogo}
                                                alt={compName}
                                                className="h-7 sm:h-8 max-w-[130px] object-contain"
                                            />
                                        </div>
                                    )}
                                    <div className="hidden md:block min-w-0">
                                        <h2
                                            className="text-[14.5px] sm:text-[15.5px] font-bold uppercase tracking-tight text-white leading-snug"
                                            style={{ color: '#ffffff' }}
                                        >
                                            {compName}
                                        </h2>
                                        <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[12px] text-emerald-100/85">
                                            {compTax && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Hash size={11} className="text-emerald-300" />
                                                    <span>MST: {compTax}</span>
                                                </span>
                                            )}
                                            {compPhone && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Phone size={11} className="text-emerald-300" />
                                                    <span>{compPhone}</span>
                                                </span>
                                            )}
                                            {compEmail && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Mail size={11} className="text-emerald-300" />
                                                    <span>{compEmail}</span>
                                                </span>
                                            )}
                                        </div>
                                        {compAddress && (
                                            <div className="mt-0.5 flex items-start gap-1 text-[12px] text-emerald-100/75">
                                                <MapPin size={11} className="text-emerald-300 shrink-0 mt-0.5" />
                                                <span>{compAddress}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="md:text-right shrink-0 space-y-1">
                                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                                        Official Digital Quotation
                                    </div>
                                    <h1
                                        className="text-[21px] sm:text-[24px] font-bold tracking-tight text-white leading-tight"
                                        style={{ color: '#ffffff' }}
                                    >
                                        BẢNG BÁO GIÁ
                                    </h1>
                                    <div className="flex flex-wrap md:justify-end items-center gap-2 pt-0.5">
                                        <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-md bg-white/10 border border-white/20 text-white tabular-nums">
                                            #{estimate.code}
                                        </span>
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${statusInfo.heroBadgeClass}`}
                                        >
                                            {statusInfo.tone === 'emerald' ? (
                                                <CheckCircle2 size={12} />
                                            ) : statusInfo.tone === 'amber' || statusInfo.tone === 'rose' ? (
                                                <AlertTriangle size={12} />
                                            ) : (
                                                <Clock size={12} />
                                            )}
                                            <span>{statusInfo.label}</span>
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Bottom 3-Column Executive Strip */}
                            <div className="px-4 sm:px-6 md:px-7 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-black/10 divide-y divide-white/10 md:divide-y-0">
                                {/* Col 1: Customer */}
                                <div className="md:col-span-4 min-w-0 space-y-1">
                                    <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                                        <Building2 size={12} />
                                        <span>Kính gửi khách hàng</span>
                                    </div>
                                    <div className="text-[14.5px] font-bold text-white leading-snug">
                                        {recipientName}
                                    </div>
                                    {recipientAddress && (
                                        <div className="text-[12.5px] text-emerald-100/80 leading-relaxed line-clamp-2">
                                            {recipientAddress}
                                        </div>
                                    )}
                                    {(recipientPhone || estimate.customer?.taxCode) && (
                                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-emerald-100/85 pt-0.5">
                                            {recipientPhone && <span>ĐT: {recipientPhone}</span>}
                                            {estimate.customer?.taxCode && (
                                                <span className="tabular-nums">MST: {estimate.customer.taxCode}</span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Col 2: Schedule & Specialist */}
                                <div className="pt-3.5 md:pt-0 md:col-span-4 md:border-l md:border-white/10 md:pl-5 space-y-2 text-[12.5px]">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                                                Ngày lập
                                            </div>
                                            <div className="font-semibold text-[13px] text-white tabular-nums mt-0.5 flex items-center gap-1.5">
                                                <Calendar size={12} className="text-emerald-300" />
                                                <span>{formatDate(estimate.date)}</span>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                                                Hiệu lực đến
                                            </div>
                                            <div className="font-semibold text-[13px] text-white tabular-nums mt-0.5">
                                                {formatDate(estimate.validUntil) || 'Theo thỏa thuận'}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                                                Chuyên viên phụ trách
                                            </div>
                                            <div className="font-semibold text-[13px] text-white truncate flex items-center gap-1.5 mt-0.5">
                                                <User size={12} className="text-emerald-300 shrink-0" />
                                                <span className="truncate">{ownerName}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {compPhone && (
                                                <a
                                                    href={`tel:${compPhone.replace(/[^0-9+]/g, '')}`}
                                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 transition-colors"
                                                    title={`Gọi ${compPhone}`}
                                                >
                                                    <Phone size={13} />
                                                </a>
                                            )}
                                            {ownerEmail && (
                                                <a
                                                    href={`mailto:${ownerEmail}`}
                                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 transition-colors"
                                                    title={`Gửi email ${ownerEmail}`}
                                                >
                                                    <Mail size={13} />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Col 3: Grand Total + Primary CTA */}
                                <div className="pt-3.5 md:pt-0 md:col-span-4 md:border-l md:border-white/10 md:pl-5 flex flex-col md:items-end justify-center gap-2.5">
                                    <div className="md:text-right">
                                        <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                                            Tổng giá trị thanh toán
                                        </div>
                                        <div className="text-[23px] sm:text-[26px] font-bold tracking-tight text-white tabular-nums leading-tight mt-0.5">
                                            {formatMoney(estimate.totalAmount)}
                                        </div>
                                        <div className="text-[12px] text-emerald-100/80 tabular-nums mt-0.5">
                                            Trước thuế: {formatMoney(estimate.subTotal || 0)} • VAT: {formatMoney(estimate.taxAmount || 0)}
                                        </div>
                                    </div>

                                    {estimate.customerSignature ? (
                                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400/20 border border-emerald-300/40 text-[12.5px] font-semibold text-emerald-100">
                                            <CheckCircle2 size={14} className="text-emerald-300 shrink-0" />
                                            <span>
                                                Đã ký xác nhận
                                                {estimate.customerSignedAt ? ` (${formatDate(estimate.customerSignedAt)})` : ''}
                                            </span>
                                        </div>
                                    ) : estimate.status !== 'REJECTED' ? (
                                        <PublicScrollButton
                                            targetId="public-signature-section"
                                            label="Ký xác nhận báo giá"
                                            className="w-full md:w-auto justify-center bg-white hover:bg-emerald-50 text-emerald-900 shadow-md shadow-black/15 text-[12.5px]"
                                            style={{ backgroundColor: '#ffffff', color: '#064e3b' }}
                                        />
                                    ) : null}
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* 2. MAIN PRODUCT TABLE CARD (EXPLICIT CRISP GRIDLINES LIKE IMAGE 2!) */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_28px_-12px_rgba(15,23,42,0.07)] overflow-hidden">
                        {/* Section Header */}
                        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-[14.5px] font-bold text-slate-900 tracking-tight">
                                    Chi Tiết Sản Phẩm &amp; Dịch Vụ
                                </h3>
                                <span className="px-2 py-0.5 rounded-full text-[11.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                    {estimate.items?.length || 0} hạng mục
                                </span>
                            </div>
                            <span className="text-[12px] text-slate-400 font-medium">
                                {isLandscape
                                    ? 'Mẫu Dự toán Dự án • Đơn vị: VNĐ'
                                    : 'Đơn vị tính: Việt Nam Đồng (VNĐ)'}
                            </span>
                        </div>

                        {/* MOBILE CARD LIST VIEW (< 768px — Zero horizontal scroll!) */}
                        <div className="md:hidden p-3.5 space-y-3 bg-slate-50/40">
                            {estimate.items?.map((item: any, idx: number) => {
                                const tienVatTu = (item.quantity || 0) * (item.unitPrice || 0);
                                const tienNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
                                const itemName = item.customName || item.product?.name || 'Sản phẩm tự do';
                                const unitLabel = item.unit || item.product?.unit || '';

                                return (
                                    <div
                                        key={`m-${item.id}`}
                                        className={`rounded-xl border p-3.5 shadow-2xs transition-colors ${
                                            item.isSubItem
                                                ? 'ml-3 bg-slate-50/95 border-slate-200/90 border-l-[3px] border-l-emerald-500/60'
                                                : 'bg-white border-slate-200/90'
                                        }`}
                                    >
                                        {/* Top Row: Image + Index + Name + Meta pills */}
                                        <div className="flex items-start gap-3">
                                            {(estimate.templateType === 'PROJECT_BREAKDOWN' || estimate.templateType === 'WITH_IMAGES') && item.imageUrl && (
                                                <img
                                                    src={item.imageUrl}
                                                    alt={itemName}
                                                    className="w-14 h-14 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                                                />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0 flex items-start gap-1.5">
                                                        <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold tabular-nums shrink-0 mt-0.5">
                                                            {item.isSubItem ? '↳' : mainItemNumbers[idx]}
                                                        </span>
                                                        <div className={`text-[13.5px] font-bold leading-snug break-words ${item.isSubItem ? 'text-slate-700' : 'text-slate-900'}`}>
                                                            {itemName}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Metadata Pills */}
                                                {(item.product?.sku || item.manufacture || item.origin || item.warranty) && (
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                                        {item.product?.sku && (
                                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                                                SKU: {item.product.sku}
                                                            </span>
                                                        )}
                                                        {item.manufacture && (
                                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                                                Hãng: {item.manufacture}
                                                            </span>
                                                        )}
                                                        {item.origin && (
                                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                                                XX: {item.origin}
                                                            </span>
                                                        )}
                                                        {item.warranty && (
                                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                                                                BH: {item.warranty}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                {item.description && (
                                                    <div className="mt-1.5 text-[12px] text-slate-500 whitespace-pre-line leading-relaxed break-words">
                                                        {item.description}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Bottom Row: Pricing Details */}
                                        {estimate.templateType === 'PROJECT_BREAKDOWN' ? (
                                            <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                                                <div className="grid grid-cols-2 gap-2 text-[12px]">
                                                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                                                        <div className="text-[10.5px] text-slate-500">Số lượng</div>
                                                        <div className="font-bold text-slate-800 tabular-nums">
                                                            {item.quantity} {unitLabel}
                                                        </div>
                                                    </div>
                                                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                                                        <div className="text-[10.5px] text-slate-500">Đ.Giá Vật tư / N.Công</div>
                                                        <div className="font-semibold text-slate-700 tabular-nums text-[11.5px]">
                                                            {formatMoney(item.unitPrice)} / {formatMoney(item.laborPrice || 0)}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2 text-[12px]">
                                                    <div className="rounded-lg bg-emerald-50/60 border border-emerald-100 px-2.5 py-1.5 flex items-center justify-between gap-1">
                                                        <span className="text-[11px] text-emerald-900/75 font-medium">Tiền V.Tư</span>
                                                        <span className="font-bold text-slate-900 tabular-nums">{formatMoney(tienVatTu)}</span>
                                                    </div>
                                                    <div className="rounded-lg bg-emerald-50/60 border border-emerald-100 px-2.5 py-1.5 flex items-center justify-between gap-1">
                                                        <span className="text-[11px] text-emerald-900/75 font-medium">Tiền N.Công</span>
                                                        <span className="font-bold text-slate-900 tabular-nums">{formatMoney(tienNhanCong)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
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
                                        )}
                                    </div>
                                );
                            })}

                            {/* Mobile Totals Summary Card */}
                            <div className="rounded-xl bg-white border border-emerald-200/90 overflow-hidden shadow-xs">
                                <div className="px-3.5 py-2.5 space-y-1.5 text-[12.5px] divide-y divide-slate-100">
                                    {estimate.templateType === 'PROJECT_BREAKDOWN' ? (
                                        <>
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <span className="text-slate-600 font-medium">Tổng Cộng Vật Tư</span>
                                                <span className="font-bold text-slate-800 tabular-nums">{formatMoney(sumVatTu)}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <span className="text-slate-600 font-medium">Tổng Cộng Nhân Công</span>
                                                <span className="font-bold text-slate-800 tabular-nums">{formatMoney(sumNhanCong)}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <span className="text-slate-600 font-medium">Thuế GTGT (VAT)</span>
                                                <span className="font-bold text-slate-800 tabular-nums">{formatMoney(estimate.taxAmount || 0)}</span>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <span className="text-slate-600 font-medium">Tổng tiền trước thuế</span>
                                                <span className="font-bold text-slate-800 tabular-nums">{formatMoney(estimate.subTotal || 0)}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 py-1">
                                                <span className="text-slate-600 font-medium">Tổng tiền thuế (VAT)</span>
                                                <span className="font-bold text-slate-800 tabular-nums">{formatMoney(estimate.taxAmount || 0)}</span>
                                            </div>
                                        </>
                                    )}
                                </div>
                                <div className="px-3.5 py-3 bg-emerald-50/90 border-t border-emerald-200/80 flex items-center justify-between gap-2">
                                    <span className="text-[12.5px] font-bold uppercase tracking-wider text-emerald-950">
                                        Tổng Cộng Thanh Toán
                                    </span>
                                    <span className="text-[17px] font-bold text-emerald-700 tabular-nums">
                                        {formatMoney(estimate.totalAmount)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* TABLET (iPad) & DESKTOP FULL-BORDERED CRISP DATA GRID (>= 768px) */}
                        <div className="hidden md:block p-4 sm:p-6">
                            <div className="overflow-x-auto rounded-xl border border-slate-300">
                                {estimate.templateType === 'PROJECT_BREAKDOWN' ? (
                                    <table className="public-grid-table md:min-w-[760px] lg:min-w-[860px] text-xs lg:text-[13px] text-slate-800">
                                        <thead>
                                            <tr className="bg-emerald-50/90 text-emerald-950">
                                                <th className="py-3 px-2.5 text-center font-bold w-14 text-[11px] uppercase tracking-wider">Ảnh</th>
                                                <th className="py-3 px-3.5 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm / Hạng Mục</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Hãng SX</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Bảo Hành</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">SL</th>
                                                <th className="py-3 px-3 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Đ.Giá V.Tư</th>
                                                <th className="py-3 px-3 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Đ.Giá N.Công</th>
                                                <th className="py-3 px-3 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Tiền V.Tư</th>
                                                <th className="py-3 px-3.5 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Tiền N.Công</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {estimate.items?.map((item: any, idx: number) => {
                                                const tienVatTu = (item.quantity || 0) * (item.unitPrice || 0);
                                                const tienNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
                                                return (
                                                    <tr
                                                        key={item.id}
                                                        className={`transition-colors hover:bg-emerald-50/30 ${
                                                            item.isSubItem
                                                                ? 'bg-slate-50/90'
                                                                : idx % 2 === 1
                                                                    ? 'bg-slate-50/40'
                                                                    : 'bg-white'
                                                        }`}
                                                    >
                                                        <td className="py-3 px-2.5 text-center align-middle">
                                                            {item.imageUrl ? (
                                                                <img
                                                                    src={item.imageUrl}
                                                                    alt="img"
                                                                    className="w-10 h-10 object-contain mx-auto rounded border border-slate-200 bg-white p-0.5"
                                                                />
                                                            ) : (
                                                                <span className="text-slate-300">—</span>
                                                            )}
                                                        </td>
                                                        <td className={`py-3 px-3.5 align-top ${item.isSubItem ? 'pl-8' : ''}`}>
                                                            <div className="flex items-start gap-1.5">
                                                                {item.isSubItem && <span className="text-slate-400 shrink-0">↳</span>}
                                                                <div>
                                                                    <div className={`font-bold leading-snug ${item.isSubItem ? 'text-slate-600' : 'text-slate-900'}`}>
                                                                        {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                    </div>
                                                                    {item.description && (
                                                                        <div className="text-[12px] text-slate-500 whitespace-pre-line mt-1 leading-relaxed">
                                                                            {item.description}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-2.5 text-center text-slate-600">{item.manufacture || '—'}</td>
                                                        <td className="py-3 px-2.5 text-center text-slate-600">{item.warranty || '—'}</td>
                                                        <td className="py-3 px-2.5 text-center whitespace-nowrap tabular-nums font-semibold">
                                                            {item.quantity} {item.unit || item.product?.unit || ''}
                                                        </td>
                                                        <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-slate-700">
                                                            {formatMoney(item.unitPrice)}
                                                        </td>
                                                        <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-slate-700">
                                                            {formatMoney(item.laborPrice || 0)}
                                                        </td>
                                                        <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums font-bold text-slate-900">
                                                            {formatMoney(tienVatTu)}
                                                        </td>
                                                        <td className="py-3 px-3.5 text-right whitespace-nowrap tabular-nums font-bold text-slate-900">
                                                            {formatMoney(tienNhanCong)}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={7} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng Cộng Vật Tư:
                                                </td>
                                                <td colSpan={2} className="py-2.5 px-3.5 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(sumVatTu)}
                                                </td>
                                            </tr>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={7} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng Cộng Nhân Công:
                                                </td>
                                                <td colSpan={2} className="py-2.5 px-3.5 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(sumNhanCong)}
                                                </td>
                                            </tr>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={7} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Thuế GTGT (VAT):
                                                </td>
                                                <td colSpan={2} className="py-2.5 px-3.5 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(estimate.taxAmount || 0)}
                                                </td>
                                            </tr>
                                            <tr className="bg-emerald-50/90">
                                                <td colSpan={7} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                    Tổng Cộng Thanh Toán:
                                                </td>
                                                <td colSpan={2} className="py-3.5 px-3.5 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                    {formatMoney(estimate.totalAmount)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                ) : estimate.templateType === 'WITH_IMAGES' ? (
                                    <table className="public-grid-table md:min-w-[680px] lg:min-w-[740px] text-xs lg:text-[13px] text-slate-800">
                                        <thead>
                                            <tr className="bg-emerald-50/90 text-emerald-950">
                                                <th className="py-3 px-2.5 text-center font-bold w-16 text-[11px] uppercase tracking-wider">Ảnh</th>
                                                <th className="py-3 px-3.5 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm / Dịch Vụ</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Xuất Xứ</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Bảo Hành</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">SL</th>
                                                <th className="py-3 px-3 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Đơn Giá</th>
                                                <th className="py-3 px-2.5 text-center font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Thuế</th>
                                                <th className="py-3 px-4 text-right font-bold whitespace-nowrap text-[11px] uppercase tracking-wider">Thành Tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {estimate.items?.map((item: any, idx: number) => (
                                                <tr
                                                    key={item.id}
                                                    className={`transition-colors hover:bg-emerald-50/30 ${
                                                        item.isSubItem
                                                            ? 'bg-slate-50/90'
                                                            : idx % 2 === 1
                                                                ? 'bg-slate-50/40'
                                                                : 'bg-white'
                                                    }`}
                                                >
                                                    <td className="py-3 px-2.5 text-center align-middle">
                                                        {item.imageUrl ? (
                                                            <img
                                                                src={item.imageUrl}
                                                                alt="img"
                                                                className="w-11 h-11 object-contain mx-auto rounded border border-slate-200 bg-white p-0.5"
                                                            />
                                                        ) : (
                                                            <span className="text-slate-300">—</span>
                                                        )}
                                                    </td>
                                                    <td className={`py-3 px-3.5 align-top ${item.isSubItem ? 'pl-8' : ''}`}>
                                                        <div className="flex items-start gap-1.5">
                                                            {item.isSubItem && <span className="text-slate-400 shrink-0">↳</span>}
                                                            <div>
                                                                <div className={`font-bold leading-snug ${item.isSubItem ? 'text-slate-600' : 'text-slate-900'}`}>
                                                                    {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                </div>
                                                                {item.product?.sku && (
                                                                    <div className="text-[12px] text-slate-500 mt-0.5">
                                                                        SKU: {item.product.sku}
                                                                    </div>
                                                                )}
                                                                {item.manufacture && (
                                                                    <div className="text-[11px] text-slate-500">Hãng: {item.manufacture}</div>
                                                                )}
                                                                {item.description && (
                                                                    <div className="text-[12px] text-slate-500 whitespace-pre-line mt-1 leading-relaxed">
                                                                        {item.description}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-2.5 text-center text-slate-600">{item.origin || '—'}</td>
                                                    <td className="py-3 px-2.5 text-center text-slate-600">{item.warranty || '—'}</td>
                                                    <td className="py-3 px-2.5 text-center whitespace-nowrap tabular-nums font-semibold">
                                                        {item.quantity} {item.unit || item.product?.unit || ''}
                                                    </td>
                                                    <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums text-slate-700">
                                                        {formatMoney(item.unitPrice)}
                                                    </td>
                                                    <td className="py-3 px-2.5 text-center whitespace-nowrap">
                                                        {renderTaxCell(item.taxRate)}
                                                    </td>
                                                    <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums font-extrabold text-slate-900">
                                                        {formatMoney(item.totalPrice)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={7} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng tiền trước thuế:
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(estimate.subTotal || 0)}
                                                </td>
                                            </tr>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={7} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng tiền thuế (VAT):
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(estimate.taxAmount || 0)}
                                                </td>
                                            </tr>
                                            <tr className="bg-emerald-50/90">
                                                <td colSpan={7} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                    Tổng Cộng Thanh Toán:
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                    {formatMoney(estimate.totalAmount)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                ) : (
                                    <table className="public-grid-table w-full text-xs lg:text-[13px] text-slate-800">
                                        <thead>
                                            <tr className="bg-emerald-50/90 text-emerald-950">
                                                <th className="py-3 px-3 text-center font-bold w-14 text-[11px] uppercase tracking-wider">STT</th>
                                                <th className="py-3 px-4 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm / Dịch Vụ</th>
                                                {estimate.templateType === 'DETAILED' && (
                                                    <>
                                                        <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-28 text-[11px] uppercase tracking-wider">Bảo Hành</th>
                                                        <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-28 text-[11px] uppercase tracking-wider">Hãng SX</th>
                                                    </>
                                                )}
                                                <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-24 text-[11px] uppercase tracking-wider">SL</th>
                                                <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-36 text-[11px] uppercase tracking-wider">Đơn Giá</th>
                                                <th className="py-3 px-3 text-center font-bold whitespace-nowrap w-20 text-[11px] uppercase tracking-wider">Thuế</th>
                                                <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-40 text-[11px] uppercase tracking-wider">Thành Tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {estimate.items?.map((item: any, index: number) => (
                                                <tr
                                                    key={item.id}
                                                    className={`transition-colors hover:bg-emerald-50/30 ${
                                                        item.isSubItem
                                                            ? 'bg-slate-50/90'
                                                            : index % 2 === 1
                                                                ? 'bg-slate-50/40'
                                                                : 'bg-white'
                                                    }`}
                                                >
                                                    <td className="py-3.5 px-3 text-center text-slate-500 tabular-nums font-bold">
                                                        {item.isSubItem ? '—' : mainItemNumbers[index]}
                                                    </td>
                                                    <td className={`py-3.5 px-4 align-top ${item.isSubItem ? 'pl-8' : ''}`}>
                                                        <div className="flex items-start gap-1.5">
                                                            {item.isSubItem && <span className="text-slate-400 shrink-0">↳</span>}
                                                            <div>
                                                                <div className={`font-bold leading-snug ${item.isSubItem ? 'text-slate-600' : 'text-slate-900'}`}>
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
                                                            </div>
                                                        </div>
                                                    </td>
                                                    {estimate.templateType === 'DETAILED' && (
                                                        <>
                                                            <td className="py-3.5 px-3 text-center text-slate-600">{item.warranty || ''}</td>
                                                            <td className="py-3.5 px-3 text-center text-slate-600">{item.manufacture || ''}</td>
                                                        </>
                                                    )}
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
                                                <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng tiền trước thuế:
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(estimate.subTotal || 0)}
                                                </td>
                                            </tr>
                                            <tr className="bg-slate-50/70">
                                                <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                    Tổng tiền thuế (VAT):
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                    {formatMoney(estimate.taxAmount || 0)}
                                                </td>
                                            </tr>
                                            <tr className="bg-emerald-50/90">
                                                <td colSpan={estimate.templateType === 'DETAILED' ? 7 : 5} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                    Tổng Cộng Thanh Toán:
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                    {formatMoney(estimate.totalAmount)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                )}
                            </div>
                        </div>

                        {/* Amount In Words Footer Strip */}
                        <div className="px-5 sm:px-6 py-3 bg-slate-50/80 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                            <div>
                                <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11.5px] mr-2">
                                    Bằng chữ:
                                </span>
                                <span className="italic font-medium text-slate-800">{amountInWords}</span>
                            </div>
                            <span className="text-[12px] text-slate-400">
                                Bản in PDF tuân thủ mẫu chứng từ A4 chuẩn
                            </span>
                        </div>
                    </section>

                    {/* 3. NOTES & BANK PAYMENT GRID */}
                    {(hasNotes || hasBankInfo) && (
                        <section
                            className={`grid grid-cols-1 ${hasNotes && hasBankInfo ? 'lg:grid-cols-2' : ''} gap-5 items-stretch`}
                        >
                            {hasNotes && (
                                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col">
                                    <div className="flex items-center gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
                                        <FileText size={14} className="text-emerald-600 shrink-0" />
                                        <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
                                            Ghi Chú &amp; Điều Khoản Thương Mại
                                        </h4>
                                    </div>
                                    <div className="text-[13px] text-slate-700 whitespace-pre-line leading-[1.68] flex-1">
                                        {estimate.notes}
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
                                entityType="SALES_ESTIMATE"
                                entityId={estimate.id}
                                role="CUSTOMER"
                                title="ĐẠI DIỆN KHÁCH HÀNG"
                                subtitle="(Ký xác nhận đồng ý báo giá)"
                                canSign={estimate.status !== 'REJECTED'}
                                initialSignature={estimate.customerSignature}
                                initialSignedAt={estimate.customerSignedAt}
                                signerName={recipientName !== '---' ? recipientName : undefined}
                                metadata={{
                                    ip: estimate.customerSignIP,
                                    device: estimate.customerSignDevice,
                                    location: estimate.customerSignLocation,
                                }}
                            />
                            <DocumentSignatureBlock
                                entityType="SALES_ESTIMATE"
                                entityId={estimate.id}
                                role="COMPANY"
                                title="ĐẠI DIỆN NHÀ CUNG CẤP"
                                subtitle="(Người lập báo giá)"
                                canSign={false}
                                initialSignature={estimate.companySignature}
                                initialSignedAt={estimate.companySignedAt}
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

                    {/* Footer */}
                    <footer className="pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                            {compName}
                            {compTax ? ` • MST: ${compTax}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span>Chứng từ điện tử xác thực • #{estimate.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Exact Image 3 Format — Times New Roman)
               ======================================================================== */}
            <EstimateClassicPrintSheet
                estimate={estimate}
                settingsMap={settingsMap}
                compName={compName}
                compAddress={compAddress}
                compLogo={compLogo}
                compTax={compTax}
                recipientName={recipientName}
                recipientAddress={recipientAddress}
                recipientPhone={recipientPhone}
                ownerName={ownerName}
            />
        </div>
    );
}
