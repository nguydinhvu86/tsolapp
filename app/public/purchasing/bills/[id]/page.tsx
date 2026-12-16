import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ShieldCheck, FileText, PackageCheck } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { formatDate, formatTaxRate } from '@/lib/utils/formatters';
import { numberToVietnameseWords } from '@/lib/utils/vietnamese-number';
import { PublicToolbar, type StatusTone } from '@/app/public/_components/PublicToolbar';
import { PublicTechHero } from '@/app/public/_components/PublicTechHero';
import { ClassicA4LineDocPrintSheet } from '@/app/public/_components/ClassicA4PrintSheet';

export const dynamic = 'force-dynamic';

const formatMoney = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

const BILL_STATUS_MAP: Record<string, { label: string; tone: StatusTone; stampColor: string }> = {
    PAID: { label: 'Đã thanh toán', tone: 'emerald', stampColor: '#059669' },
    PARTIAL_PAID: { label: 'Thanh toán một phần', tone: 'amber', stampColor: '#d97706' },
    APPROVED: { label: 'Đã chốt sổ', tone: 'blue', stampColor: '#0284c7' },
    CANCELLED: { label: 'Đã hủy', tone: 'rose', stampColor: '#dc2626' },
    DRAFT: { label: 'Bản nháp', tone: 'slate', stampColor: '#64748b' },
};

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const bill = await prisma.purchaseBill.findUnique({
        where: { id: params.id },
        include: { supplier: true },
    });
    const allowed = bill ? await canAccessPublicDoc({ token: searchParams?.token, entityId: bill.id }) : false;

    const docTitle = allowed && bill ? `Hóa Đơn Mua Hàng #${bill.code || ''} | T-SOLUTION` : 'Hóa Đơn Mua Hàng | T-SOLUTION';
    const desc =
        allowed && bill?.supplier?.name
            ? `Hóa đơn mua hàng trực tuyến từ nhà cung cấp ${bill.supplier.name} - T-SOLUTION`
            : 'Chi tiết hóa đơn mua hàng trực tuyến - T-SOLUTION';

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

export default async function PublicPurchaseBillPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const bill = await prisma.purchaseBill.findUnique({
        where: { id: params.id },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            order: true,
            items: { include: { product: true } },
        },
    });

    if (!bill) {
        notFound();
    }
    const allowed = await canAccessPublicDoc({ token: searchParams?.token, entityId: bill.id });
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
                    ],
                },
            },
        }),
    ]);

    const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName = settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'CÔNG TY CỔ PHẦN CÔNG NGHỆ DEMO';
    const compAddress = settingsMap['COMPANY_ADDRESS'] || 'Tầng 12, Tòa nhà Center, TP. Hà Nội';
    const compPhone = settingsMap['COMPANY_PHONE'] || '';
    const compEmail = settingsMap['COMPANY_EMAIL'] || '';
    const compLogo = settingsMap['COMPANY_LOGO'] || null;
    const compTax = settingsMap['COMPANY_TAX'] || settingsMap['COMPANY_TAX_CODE'] || '';

    const items = bill.items || [];
    const totalAmount = bill.totalAmount || 0;
    const paidAmount = bill.paidAmount || 0;
    const remainingAmount = Math.max(0, totalAmount - paidAmount);
    const paidPercent = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
    const statusInfo = BILL_STATUS_MAP[bill.status || 'DRAFT'] || BILL_STATUS_MAP.DRAFT;
    const amountInWords = numberToVietnameseWords(totalAmount);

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
                    docTypeLabel="Hóa đơn nhập kho"
                    code={bill.code}
                    statusLabel={statusInfo.label}
                    statusTone={statusInfo.tone}
                    isStaff={isStaff}
                    shareTitle={`Hóa Đơn Nhập Kho #${bill.code}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`HoaDonNhap_${bill.code}`}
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
                        eyebrowEn="Official Purchase Bill"
                        titleVi="HÓA ĐƠN NHẬP KHO"
                        code={bill.code}
                        statusLabel={statusInfo.label}
                        statusTone={statusInfo.tone}
                        recipientEyebrow="Thông tin nhà cung cấp"
                        recipientName={bill.supplier?.name || '---'}
                        recipientAddress={bill.supplier?.address || undefined}
                        recipientPhone={bill.supplier?.phone || undefined}
                        recipientTaxCode={bill.supplier?.taxCode || undefined}
                        metaFields={[
                            { label: 'Ngày lập', value: formatDate(bill.date) || '---' },
                            { label: 'Tham chiếu PO', value: bill.order?.code || 'Không có' },
                            { label: 'Số HĐ (NCC)', value: bill.supplierInvoice || 'Không có' },
                            { label: 'Số hạng mục', value: `${items.length} mục` },
                        ]}
                        ownerLabel="Người lập"
                        ownerName={bill.creator?.name || '---'}
                        ownerEmail={bill.creator?.email || compEmail}
                        ownerPhone={compPhone}
                        amountEyebrow={remainingAmount > 0 ? 'Dư nợ còn phải trả NCC' : 'Tổng giá trị hóa đơn'}
                        amountValue={formatMoney(remainingAmount > 0 ? remainingAmount : totalAmount)}
                        amountSubline={`Tổng HĐ: ${formatMoney(totalAmount)} • Đã chi: ${formatMoney(paidAmount)}`}
                        progressBar={{
                            percent: paidPercent,
                            label: 'Tiến độ thanh toán NCC',
                            detail: `${paidPercent}%`,
                        }}
                        completedBadgeText={bill.status === 'PAID' ? 'Đã thanh toán đầy đủ' : undefined}
                    />

                    {/* 2. PURCHASED ITEMS TABLE (Crisp Full-Grid) */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                                    Danh Mục Hàng Hóa Nhập Kho
                                </h3>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                <PackageCheck size={13} />
                                <span>{items.length} hạng mục</span>
                            </span>
                        </div>

                        <div className="p-4 sm:p-5">
                            <div className="overflow-x-auto rounded-xl border border-slate-300">
                                <table className="public-grid-table min-w-[660px] text-xs sm:text-[13px] text-slate-800">
                                    <thead>
                                        <tr className="bg-emerald-50/90 text-emerald-950">
                                            <th className="py-3 px-3 text-center font-bold w-14 text-[11px] uppercase tracking-wider">STT</th>
                                            <th className="py-3 px-4 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm Nhập</th>
                                            <th className="py-3 px-3 text-center font-bold w-24 text-[11px] uppercase tracking-wider">SL</th>
                                            <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-36 text-[11px] uppercase tracking-wider">Đơn Giá (VNĐ)</th>
                                            <th className="py-3 px-3 text-center font-bold w-20 text-[11px] uppercase tracking-wider">Thuế</th>
                                            <th className="py-3 px-4 text-right font-bold whitespace-nowrap w-40 text-[11px] uppercase tracking-wider">Thành Tiền (VNĐ)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item: any, index: number) => (
                                            <tr key={item.id} className={index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'}>
                                                <td className="py-3.5 px-3 text-center text-slate-500 tabular-nums font-bold">
                                                    {index + 1}
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="font-bold text-slate-900 leading-snug">
                                                        {item.product?.name || item.productName}
                                                    </div>
                                                    {item.product?.sku && (
                                                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                                            SKU: {item.product.sku}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-3 text-center font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                                                    {item.quantity} {item.product?.unit || ''}
                                                </td>
                                                <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                                                    {formatMoney(item.unitPrice)}
                                                </td>
                                                <td className="py-3.5 px-3 text-center text-slate-600 tabular-nums">
                                                    <span className={item.taxRate === -1 ? 'font-bold text-slate-900' : ''}>
                                                        {formatTaxRate(item.taxRate)}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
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
                                            <td className="py-2.5 px-4 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                                                {formatMoney(bill.subTotal || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/70">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                Tổng tiền thuế (VAT):
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                                                {formatMoney(bill.taxAmount || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-emerald-50/90">
                                            <td colSpan={5} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                Tổng Cộng Hóa Đơn:
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-black text-base sm:text-lg tabular-nums text-emerald-700 whitespace-nowrap">
                                                {formatMoney(totalAmount)}
                                            </td>
                                        </tr>
                                        <tr className="bg-white">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-emerald-700">
                                                Đã Thanh Toán:
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                                {formatMoney(paidAmount)}
                                            </td>
                                        </tr>
                                        <tr className="bg-white">
                                            <td
                                                colSpan={5}
                                                className={`py-2.5 px-4 text-right font-bold ${
                                                    remainingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'
                                                }`}
                                            >
                                                Dư Nợ Còn Lại:
                                            </td>
                                            <td
                                                className={`py-2.5 px-4 text-right font-extrabold tabular-nums whitespace-nowrap ${
                                                    remainingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'
                                                }`}
                                            >
                                                {formatMoney(remainingAmount)}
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
                            <span className="text-[11px] text-slate-400">Đơn vị tiền tệ: VNĐ</span>
                        </div>
                    </section>

                    {/* 3. NOTES */}
                    {bill.notes && (
                        <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                            <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/60">
                                <FileText size={15} className="text-emerald-600" />
                                <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                    Ghi Chú Nhập Kho
                                </h4>
                            </div>
                            <div className="p-5 sm:p-6">
                                <div className="text-xs sm:text-[13px] text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50/80 border-l-4 border-emerald-600 rounded-r-xl p-4">
                                    {bill.notes}
                                </div>
                            </div>
                        </section>
                    )}

                    {/* 4. SIGNATURES */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/60">
                            <span className="w-1 h-4 rounded-full bg-emerald-600" />
                            <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                Xác Nhận Nhập Kho & Kế Toán
                            </h4>
                        </div>
                        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-8 text-center">
                            <div className="flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">NGƯỜI GIAO HÀNG / BÊN BÁN</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[84px]" />
                                <span className="font-bold text-slate-800 text-xs">{bill.supplier?.name || '—'}</span>
                            </div>
                            <div className="flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">NGƯỜI NHẬN / KẾ TOÁN</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[84px]" />
                                <span className="font-bold text-slate-900 text-xs">{bill.creator?.name || '—'}</span>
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
                            <span>Hóa đơn nhập kho điện tử xác thực • #{bill.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Times New Roman Formal Purchase Bill)
               ======================================================================== */}
            <ClassicA4LineDocPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType="PURCHASE_BILL"
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                title="HÓA ĐƠN NHẬP KHO (BILL)"
                code={bill.code}
                dateStr={formatDate(bill.date) || '---'}
                topRightStamp={{ text: statusInfo.label, color: statusInfo.stampColor }}
                leftSectionTitle="THÔNG TIN NHÀ CUNG CẤP"
                leftRows={[
                    { label: 'Tên nhà cung cấp', value: bill.supplier?.name || '---' },
                    ...(bill.supplier?.address ? [{ label: 'Địa chỉ', value: bill.supplier.address }] : []),
                    ...(bill.supplier?.phone ? [{ label: 'Điện thoại', value: bill.supplier.phone }] : []),
                    ...(bill.supplier?.taxCode ? [{ label: 'Mã số thuế', value: bill.supplier.taxCode }] : []),
                ]}
                rightSectionTitle="THÔNG TIN GIAO DỊCH"
                rightRows={[
                    { label: 'Ngày lập', value: formatDate(bill.date) || '---' },
                    { label: 'Tham chiếu PO', value: bill.order?.code || 'Không có' },
                    { label: 'Số HĐ (Của NCC)', value: bill.supplierInvoice || 'Không có' },
                    { label: 'Người lập', value: bill.creator?.name || '---' },
                ]}
                items={items.map((item: any) => ({
                    id: item.id,
                    name: item.product?.name || item.productName || 'Sản phẩm',
                    sku: item.product?.sku,
                    quantity: item.quantity,
                    unit: item.product?.unit,
                    unitPrice: item.unitPrice,
                    taxRate: item.taxRate,
                    totalPrice: item.totalPrice,
                }))}
                totalRows={[
                    { label: 'Tổng tiền trước thuế:', value: formatMoney(bill.subTotal || 0) },
                    { label: 'Tổng tiền thuế:', value: formatMoney(bill.taxAmount || 0) },
                    { label: 'TỔNG CỘNG HÓA ĐƠN:', value: formatMoney(totalAmount), bold: true },
                    { label: 'Đã Thanh Toán:', value: formatMoney(paidAmount), highlightColor: '#059669' },
                    {
                        label: 'Dư Nợ Còn Lại:',
                        value: formatMoney(remainingAmount),
                        highlightColor: remainingAmount > 0 ? '#dc2626' : '#059669',
                    },
                ]}
                amountInWords={amountInWords}
                notesTitle="Ghi chú:"
                notes={bill.notes}
                signatures={[
                    { title: 'NGƯỜI GIAO HÀNG / BÊN BÁN', subtitle: '(Ký và ghi rõ họ tên)' },
                    { title: 'NGƯỜI NHẬN / KẾ TOÁN', subtitle: '(Ký và ghi rõ họ tên)', signerName: bill.creator?.name },
                ]}
            />
        </div>
    );
}
