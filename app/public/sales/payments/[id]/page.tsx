import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ShieldCheck, Receipt } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { formatDate } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { PublicToolbar } from '@/app/public/_components/PublicToolbar';
import { PublicTechHero } from '@/app/public/_components/PublicTechHero';
import { ClassicA4VoucherPrintSheet } from '@/app/public/_components/ClassicA4VoucherPrintSheet';

export const dynamic = 'force-dynamic';

const formatMoney = (amount: number) =>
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
    const payment = await prisma.salesPayment.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });
    const allowed = payment
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: payment.id,
              customerId: payment.customerId,
          })
        : false;

    const docTitle = allowed && payment ? `Phiếu Thu #${payment.code || ''} | T-SOLUTION` : 'Phiếu Thu | T-SOLUTION';
    const desc =
        allowed && payment?.customer?.name
            ? `Phiếu xác nhận thanh toán dành cho khách hàng ${payment.customer.name} - T-SOLUTION`
            : 'Chi tiết phiếu xác nhận thanh toán - T-SOLUTION';

    return {
        title: docTitle,
        description: desc,
        openGraph: { title: docTitle, description: desc },
        twitter: { card: 'summary_large_image', title: docTitle, description: desc },
    };
}

export default async function PublicSalesPaymentPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const payment = await prisma.salesPayment.findUnique({
        where: { id: params.id },
        include: {
            customer: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            allocations: { include: { invoice: true } },
        },
    });

    if (!payment) {
        notFound();
    }

    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: payment.id,
        customerId: payment.customerId,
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

    const isCancelled = payment.status === 'CANCELLED';
    const paymentMethodLabel = payment.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt';
    const paymentDateObj = new Date(payment.date);
    const amountInWords = numberToVietnameseWords(payment.amount || 0);
    const dateFooterLine = `${cityName}, ngày ${paymentDateObj.getDate()} tháng ${
        paymentDateObj.getMonth() + 1
    } năm ${paymentDateObj.getFullYear()}`;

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
                    docTypeLabel="Phiếu thu"
                    code={payment.code}
                    statusLabel={isCancelled ? 'Đã hủy' : 'Đã thu tiền'}
                    statusTone={isCancelled ? 'rose' : 'emerald'}
                    isStaff={isStaff}
                    shareTitle={`Phiếu Thu #${payment.code}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`PhieuThu_${payment.code}`}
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
                        eyebrowEn="Official Receipt Voucher"
                        titleVi="PHIẾU THU TIỀN"
                        code={payment.code}
                        statusLabel={isCancelled ? 'Đã hủy phiếu' : 'Đã thu tiền'}
                        statusTone={isCancelled ? 'rose' : 'emerald'}
                        recipientEyebrow="Thông tin người nộp tiền"
                        recipientName={payment.customer?.name || '---'}
                        recipientAddress={payment.customer?.address || undefined}
                        recipientPhone={payment.customer?.phone || undefined}
                        metaFields={[
                            { label: 'Ngày lập phiếu', value: formatDate(payment.date) || '---' },
                            { label: 'Hình thức', value: paymentMethodLabel },
                        ]}
                        ownerLabel="Người lập phiếu"
                        ownerName={payment.creator?.name || '---'}
                        ownerEmail={payment.creator?.email || compEmail}
                        ownerPhone={compPhone}
                        amountEyebrow="Số tiền đã thu thực tế"
                        amountValue={formatMoney(payment.amount)}
                        amountSubline={`Tham chiếu: ${payment.reference || 'Không có'}`}
                        completedBadgeText={
                            payment.customerSignature
                                ? 'Người nộp tiền đã ký xác nhận'
                                : isCancelled
                                    ? 'Phiếu thu đã hủy'
                                    : undefined
                        }
                        primaryCta={
                            !payment.customerSignature && !isCancelled
                                ? {
                                      label: 'Ký xác nhận phiếu thu',
                                      targetId: 'public-signature-section',
                                  }
                                : undefined
                        }
                    />

                    {/* 2. VOUCHER DETAILS & ALLOCATIONS */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                                    Chi Tiết Chứng Từ Thu Tiền
                                </h3>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                <Receipt size={13} />
                                <span>{paymentMethodLabel}</span>
                            </span>
                        </div>

                        <div className="p-5 sm:p-6 space-y-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-[13px]">
                                <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500">Đơn vị / Người nộp</span>
                                        <strong className="text-slate-900 text-right">{payment.customer?.name || '---'}</strong>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500">Lý do nộp tiền</span>
                                        <span className="font-medium text-slate-800 text-right">
                                            {payment.notes || 'Thanh toán công nợ mua hàng'}
                                        </span>
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500">Số tiền thu</span>
                                        <strong className="text-emerald-700 font-black tabular-nums text-base">
                                            {formatMoney(payment.amount)}
                                        </strong>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-500">Mã tham chiếu</span>
                                        <strong className="font-mono text-slate-900">{payment.reference || '---'}</strong>
                                    </div>
                                </div>
                            </div>

                            {payment.allocations && payment.allocations.length > 0 && (
                                <div className="overflow-x-auto rounded-xl border border-slate-300">
                                    <table className="public-grid-table min-w-[460px] text-xs sm:text-[13px] text-slate-800">
                                        <thead>
                                            <tr className="bg-emerald-50/90 text-emerald-950">
                                                <th className="py-3 px-3 text-center font-bold w-16 text-[11px] uppercase tracking-wider">STT</th>
                                                <th className="py-3 px-4 text-left font-bold text-[11px] uppercase tracking-wider">Cấn Trừ Hóa Đơn Số</th>
                                                <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-48 text-[11px] uppercase tracking-wider">Số Tiền Phân Bổ (VNĐ)</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {payment.allocations.map((alloc: any, index: number) => (
                                                <tr key={alloc.id} className={index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'}>
                                                    <td className="py-3 px-3 text-center text-slate-500 tabular-nums font-bold">
                                                        {index + 1}
                                                    </td>
                                                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                                                        {alloc.invoice?.code || '---'}
                                                    </td>
                                                    <td className="py-3 px-4 text-right font-extrabold tabular-nums text-slate-900 whitespace-nowrap">
                                                        {formatMoney(alloc.amount)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr className="bg-emerald-50/90">
                                                <td colSpan={2} className="py-3 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                    Tổng Phân Bổ Tiền:
                                                </td>
                                                <td className="py-3 px-4 text-right font-black text-base tabular-nums text-emerald-700 whitespace-nowrap">
                                                    {formatMoney(
                                                        payment.allocations.reduce(
                                                            (acc: number, cur: any) => acc + (cur.amount || 0),
                                                            0
                                                        )
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
                        </div>

                        <div className="px-5 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                                <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mr-2">
                                    Bằng chữ:
                                </span>
                                <span className="italic font-semibold text-slate-800">{amountInWords}</span>
                            </div>
                            <span className="text-[11px] text-slate-400">{dateFooterLine}</span>
                        </div>
                    </section>

                    {/* 3. 3-COLUMN RECEIPT SIGNATURES */}
                    <section
                        id="public-signature-section"
                        className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden"
                    >
                        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                            <div className="flex items-center gap-2">
                                <span className="w-1 h-4 rounded-full bg-emerald-600" />
                                <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                    Ký Xác Nhận Phiếu Thu
                                </h4>
                            </div>
                            <span className="text-xs italic text-slate-500">{dateFooterLine}</span>
                        </div>

                        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center items-start">
                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">THỦ QUỸ / KẾ TOÁN TRƯỞNG</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[85px]" />
                            </div>

                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">NGƯỜI LẬP PHIẾU</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[85px]" />
                                <span className="font-bold text-slate-900 text-xs">{payment.creator?.name || '—'}</span>
                            </div>

                            <div className="min-w-0 flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">NGƯỜI NỘP TIỀN</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[85px] flex flex-col items-center justify-center w-full py-1">
                                    <DocumentSignatureBlock
                                        entityType="SALES_PAYMENT"
                                        entityId={payment.id}
                                        role="CUSTOMER"
                                        initialSignature={payment.customerSignature}
                                        initialSignedAt={payment.customerSignedAt}
                                        title="NGƯỜI NỘP TIỀN"
                                        signerName={payment.customer?.name}
                                        canSign={!isCancelled}
                                        variant="inline"
                                        metadata={{
                                            ip: payment.customerSignIP,
                                            device: payment.customerSignDevice,
                                            location: payment.customerSignLocation,
                                        }}
                                    />
                                </div>
                                <span className="font-bold text-slate-900 text-xs">{payment.customer?.name || '—'}</span>
                            </div>
                        </div>
                    </section>

                    <footer className="pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                            {compName}
                            {compTax ? ` • MST: ${compTax}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span>Phiếu thu điện tử xác thực • #{payment.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Times New Roman Formal Receipt Voucher)
               ======================================================================== */}
            <ClassicA4VoucherPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType="SALES_PAYMENT"
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                title="PHIẾU THU (RECEIPT VOUCHER)"
                code={payment.code}
                dateStr={formatDate(payment.date) || '---'}
                statusStamp={isCancelled ? { text: 'ĐÃ HỦY PHIẾU', color: '#dc2626' } : undefined}
                detailLines={[
                    { label: 'Họ tên / Đơn vị nộp tiền', value: payment.customer?.name || '---', bold: true },
                    ...(payment.customer?.address ? [{ label: 'Địa chỉ', value: payment.customer.address }] : []),
                    { label: 'Lý do nộp tiền', value: payment.notes || 'Thanh toán công nợ mua hàng' },
                    { label: 'Hình thức thanh toán', value: paymentMethodLabel },
                    { label: 'Số tham chiếu', value: payment.reference || '---' },
                ]}
                amountLabel="Số tiền thu"
                amount={payment.amount}
                amountInWords={amountInWords}
                attachmentNote="Chứng từ gốc / biên lai đính kèm (nếu có)."
                allocations={(payment.allocations || []).map((a: any) => ({
                    id: a.id,
                    docCode: a.invoice?.code || '---',
                    amount: a.amount,
                }))}
                dateFooterLine={dateFooterLine}
                signatures={[
                    { title: 'THỦ QUỸ / KẾ TOÁN TRƯỞNG', subtitle: '(Ký và ghi rõ họ tên)' },
                    { title: 'NGƯỜI LẬP PHIẾU', subtitle: '(Ký và ghi rõ họ tên)', signerName: payment.creator?.name },
                    {
                        title: 'NGƯỜI NỘP TIỀN',
                        subtitle: '(Ký và ghi rõ họ tên)',
                        signatureUrl: payment.customerSignature,
                        signerName: payment.customer?.name,
                    },
                ]}
            />
        </div>
    );
}
