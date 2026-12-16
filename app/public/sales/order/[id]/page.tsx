import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { Check, FileText, ShieldCheck } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { formatDate, formatTaxRate } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { PublicToolbar, type StatusTone } from '@/app/public/_components/PublicToolbar';
import { PublicTechHero } from '@/app/public/_components/PublicTechHero';
import { PublicBankPaymentCard } from '@/app/public/_components/PublicBankPaymentCard';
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
    const order = await prisma.salesOrder.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });
    const allowed = order
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: order.id,
              customerId: order.customerId,
          })
        : false;

    const docTitle = allowed && order ? `Đơn Hàng #${order.code || ''} | T-SOLUTION` : 'Đơn Hàng | T-SOLUTION';
    const desc =
        allowed && order?.customer?.name
            ? `Đơn hàng bán trực tuyến dành cho khách hàng ${order.customer.name} - T-SOLUTION`
            : 'Chi tiết đơn hàng trực tuyến - T-SOLUTION';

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

export default async function PublicSalesOrderPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const order = await prisma.salesOrder.findUnique({
        where: { id: params.id },
        include: {
            customer: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            items: { include: { product: true } },
        },
    });

    if (!order) {
        notFound();
    }

    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: order.id,
        customerId: order.customerId,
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
                    ],
                },
            },
        }),
    ]);

    const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName = settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'CÔNG TY CHƯA CẬP NHẬT';
    const compAddress = settingsMap['COMPANY_ADDRESS'] || '';
    const compPhone = settingsMap['COMPANY_PHONE'] || '';
    const compEmail = settingsMap['COMPANY_EMAIL'] || '';
    const compLogo = settingsMap['COMPANY_LOGO'] || null;
    const compTax = settingsMap['COMPANY_TAX'] || settingsMap['COMPANY_TAX_CODE'] || '';
    const isCancelled = order.status === 'CANCELLED';

    const statusInfo: { label: string; tone: StatusTone } =
        order.status === 'COMPLETED'
            ? { label: 'Hoàn thành', tone: 'emerald' }
            : order.status === 'CONFIRMED'
                ? { label: 'Đã chốt đơn', tone: 'emerald' }
                : order.status === 'SENT'
                    ? { label: 'Đã gửi khách hàng', tone: 'blue' }
                    : isCancelled
                        ? { label: 'Đã hủy', tone: 'rose' }
                        : { label: 'Bản dự thảo', tone: 'slate' };

    const steps = isCancelled
        ? [
              { label: 'Dự thảo', state: 'done' as const },
              { label: 'Chốt đơn', state: 'cancelled' as const },
              { label: 'Đã hủy đơn', state: 'cancelled' as const },
          ]
        : [
              { label: 'Dự thảo', state: order.status === 'DRAFT' ? ('current' as const) : ('done' as const) },
              {
                  label: 'Chốt đơn',
                  state:
                      order.status === 'COMPLETED'
                          ? ('done' as const)
                          : order.status === 'CONFIRMED' || order.status === 'SENT'
                              ? ('current' as const)
                              : ('upcoming' as const),
              },
              { label: 'Hoàn thành', state: order.status === 'COMPLETED' ? ('done' as const) : ('upcoming' as const) },
          ];

    const amountInWords = numberToVietnameseWords(order.totalAmount || 0);
    const hasNotes = Boolean(order.notes && order.notes.trim().length > 0);
    const hasBankInfo = Boolean(settingsMap['BANK_INFO_ENABLED'] === 'true' && settingsMap['BANK_INFO_CONTENT']?.trim());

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
            <div className="web-public-view min-h-screen flex flex-col">
                <PublicToolbar
                    companyLogo={compLogo}
                    companyName={compName}
                    docTypeLabel="Đơn đặt hàng"
                    code={order.code}
                    statusLabel={statusInfo.label}
                    statusTone={statusInfo.tone}
                    isStaff={isStaff}
                    shareTitle={`Đơn Hàng #${order.code || ''}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`DonHang_${order.code}`}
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
                        eyebrowEn="Official Sales Order"
                        titleVi="ĐƠN ĐẶT HÀNG"
                        code={order.code}
                        statusLabel={statusInfo.label}
                        statusTone={statusInfo.tone}
                        recipientEyebrow="Thông tin khách hàng"
                        recipientName={order.customer?.name || '---'}
                        recipientAddress={order.customer?.address || undefined}
                        recipientPhone={order.customer?.phone || undefined}
                        recipientTaxCode={order.customer?.taxCode || undefined}
                        metaFields={[
                            { label: 'Ngày đặt hàng', value: formatDate(order.date) || '---' },
                            { label: 'Số hạng mục', value: `${order.items?.length || 0} sản phẩm` },
                        ]}
                        ownerLabel="Người lập đơn hàng"
                        ownerName={order.creator?.name || '---'}
                        ownerEmail={order.creator?.email || compEmail}
                        ownerPhone={compPhone}
                        amountEyebrow="Tổng giá trị đơn hàng"
                        amountValue={formatMoney(order.totalAmount)}
                        amountSubline={`Trước thuế: ${formatMoney(order.subTotal || 0)} • VAT: ${formatMoney(order.taxAmount || 0)}`}
                        completedBadgeText={
                            order.customerSignature
                                ? `Khách hàng đã ký xác nhận${order.customerSignedAt ? ` (${formatDate(order.customerSignedAt)})` : ''}`
                                : isCancelled
                                    ? 'Đơn hàng đã hủy'
                                    : undefined
                        }
                        primaryCta={
                            !order.customerSignature && !isCancelled
                                ? {
                                      label: 'Ký xác nhận đơn hàng',
                                      targetId: 'public-signature-section',
                                  }
                                : undefined
                        }
                    />

                    {/* Compact Order Progress Stepper */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs px-5 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                            {steps.map((step, idx) => (
                                <React.Fragment key={idx}>
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span
                                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border ${
                                                step.state === 'cancelled'
                                                    ? 'bg-rose-50 text-rose-600 border-rose-300'
                                                    : step.state === 'done'
                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                        : step.state === 'current'
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-500 ring-2 ring-emerald-100'
                                                            : 'bg-slate-50 text-slate-400 border-slate-200'
                                            }`}
                                        >
                                            {step.state === 'done' ? <Check size={13} strokeWidth={2.75} /> : idx + 1}
                                        </span>
                                        <span
                                            className={`text-xs font-bold truncate ${
                                                step.state === 'cancelled'
                                                    ? 'text-rose-700'
                                                    : step.state === 'done' || step.state === 'current'
                                                        ? 'text-slate-900'
                                                        : 'text-slate-400'
                                            }`}
                                        >
                                            {step.label}
                                        </span>
                                    </div>
                                    {idx < steps.length - 1 && (
                                        <div
                                            className={`flex-1 h-0.5 rounded-full min-w-[16px] ${
                                                step.state === 'done' ? 'bg-emerald-400' : 'bg-slate-200'
                                            }`}
                                        />
                                    )}
                                </React.Fragment>
                            ))}
                        </div>
                    </section>

                    {/* 2. CRISP FULL-GRID LINE ITEMS TABLE */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_28px_-12px_rgba(15,23,42,0.07)] overflow-hidden">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                                    Chi Tiết Đơn Đặt Hàng
                                </h3>
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                    {order.items?.length || 0} hạng mục
                                </span>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">Đơn vị tính: Việt Nam Đồng (VNĐ)</span>
                        </div>

                        <div className="p-4 sm:p-6">
                            <div className="overflow-x-auto rounded-xl border border-slate-300">
                                <table className="public-grid-table min-w-[620px] text-xs sm:text-[13px] text-slate-800">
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
                                        {order.items?.map((item: any, index: number) => (
                                            <tr
                                                key={item.id}
                                                className={`transition-colors hover:bg-emerald-50/30 ${
                                                    index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                                                }`}
                                            >
                                                <td className="py-3.5 px-3 text-center text-slate-500 tabular-nums font-bold">
                                                    {index + 1}
                                                </td>
                                                <td className="py-3.5 px-4 align-top">
                                                    <div className="font-bold text-slate-900 leading-snug">
                                                        {item.product?.name || item.customName || 'Sản phẩm tự do'}
                                                    </div>
                                                    {item.product?.sku && (
                                                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                                                            SKU: {item.product.sku}
                                                        </div>
                                                    )}
                                                    {item.description && (
                                                        <div className="text-[11px] text-slate-500 whitespace-pre-line mt-1 leading-relaxed">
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
                                                {formatMoney(order.subTotal || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/70">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                Tổng tiền thuế (VAT):
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold tabular-nums text-slate-800 whitespace-nowrap">
                                                {formatMoney(order.taxAmount || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-emerald-50/90">
                                            <td colSpan={5} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                Tổng Cộng Thanh Toán:
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                {formatMoney(order.totalAmount)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="px-5 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                                <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mr-2">
                                    Bằng chữ:
                                </span>
                                <span className="italic font-semibold text-slate-800">{amountInWords}</span>
                            </div>
                            <span className="text-[11px] text-slate-400">Bản in PDF tuân thủ mẫu A4 chuẩn</span>
                        </div>
                    </section>

                    {/* 3. NOTES & BANK INFO */}
                    {(hasNotes || hasBankInfo) && (
                        <section className={`grid grid-cols-1 ${hasNotes && hasBankInfo ? 'lg:grid-cols-2' : ''} gap-5 items-stretch`}>
                            {hasNotes && (
                                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col">
                                    <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100">
                                        <FileText size={15} className="text-emerald-600 shrink-0" />
                                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                                            Ghi Chú Đơn Hàng
                                        </h4>
                                    </div>
                                    <div className="text-xs sm:text-[13px] text-slate-600 whitespace-pre-line leading-relaxed flex-1">
                                        {order.notes}
                                    </div>
                                </div>
                            )}

                            {hasBankInfo && (
                                <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col justify-center [&>section]:m-0">
                                    <PublicBankPaymentCard bankInfoContent={settingsMap['BANK_INFO_CONTENT']} />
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
                                <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                    Xác Nhận &amp; Ký Điện Tử Trực Tuyến
                                </h4>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                                <ShieldCheck size={13} className="text-emerald-600" />
                                <span>Ghi nhận dấu thời gian &amp; địa chỉ IP xác thực</span>
                            </span>
                        </div>

                        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-8">
                            <DocumentSignatureBlock
                                entityType="SALES_ORDER"
                                entityId={order.id}
                                role="CUSTOMER"
                                title="ĐẠI DIỆN KHÁCH HÀNG"
                                subtitle="(Ký xác nhận đơn hàng)"
                                canSign={!isCancelled}
                                initialSignature={order.customerSignature}
                                initialSignedAt={order.customerSignedAt}
                                signerName={order.customer?.name}
                                metadata={{
                                    ip: order.customerSignIP,
                                    device: order.customerSignDevice,
                                    location: order.customerSignLocation,
                                }}
                            />
                            <DocumentSignatureBlock
                                entityType="SALES_ORDER"
                                entityId={order.id}
                                role="COMPANY"
                                title="NGƯỜI LẬP ĐƠN HÀNG"
                                subtitle="(Ký tên)"
                                canSign={false}
                                initialSignature={order.companySignature}
                                initialSignedAt={order.companySignedAt}
                                signerName={order.creator?.name}
                            />
                        </div>
                    </section>

                    <footer className="pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                            {compName}
                            {compTax ? ` • MST: ${compTax}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span>Đơn hàng điện tử xác thực • #{order.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Exact Image 3 Format — Times New Roman)
               ======================================================================== */}
            <ClassicA4LineDocPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType="SALES_ORDER"
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                title="ĐƠN ĐẶT HÀNG"
                code={order.code}
                dateStr={formatDate(order.date) || '---'}
                topRightStamp={isCancelled ? { text: 'ĐÃ HỦY', color: '#dc2626' } : undefined}
                leftSectionTitle="THÔNG TIN KHÁCH HÀNG"
                leftRows={[
                    { label: 'Tên khách hàng', value: order.customer?.name || '---' },
                    ...(order.customer?.address ? [{ label: 'Địa chỉ', value: order.customer.address }] : []),
                    ...(order.customer?.phone ? [{ label: 'Điện thoại', value: order.customer.phone }] : []),
                ]}
                rightSectionTitle="THÔNG TIN ĐƠN HÀNG"
                rightRows={[
                    { label: 'Người lập', value: order.creator?.name || '---' },
                    { label: 'Trạng thái', value: statusInfo.label },
                ]}
                items={(order.items || []).map((item: any) => ({
                    id: item.id,
                    name: item.product?.name || item.customName || 'Sản phẩm tự do',
                    sku: item.product?.sku,
                    description: item.description,
                    quantity: item.quantity,
                    unit: item.product?.unit || item.unit,
                    unitPrice: item.unitPrice,
                    taxRate: item.taxRate,
                    totalPrice: item.totalPrice,
                }))}
                totalRows={[
                    { label: 'Tổng tiền trước thuế:', value: formatMoney(order.subTotal || 0) },
                    { label: 'Tổng tiền thuế:', value: formatMoney(order.taxAmount || 0) },
                    { label: 'TỔNG CỘNG:', value: formatMoney(order.totalAmount), bold: true },
                ]}
                amountInWords={amountInWords}
                notes={order.notes}
                bankInfoContent={
                    settingsMap['BANK_INFO_ENABLED'] === 'true' ? settingsMap['BANK_INFO_CONTENT'] : null
                }
                signatures={[
                    {
                        title: 'ĐẠI DIỆN KHÁCH HÀNG',
                        subtitle: '(Ký tên)',
                        signatureUrl: order.customerSignature,
                        signerName: order.customer?.name,
                    },
                    {
                        title: 'NGƯỜI LẬP ĐƠN HÀNG',
                        subtitle: '(Ký tên)',
                        signatureUrl: order.companySignature,
                        signerName: order.creator?.name,
                    },
                ]}
            />
        </div>
    );
}
