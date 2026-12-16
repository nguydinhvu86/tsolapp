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

const PO_STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
    DRAFT: { label: 'Bản dự thảo', tone: 'slate' },
    SENT: { label: 'Đã gửi NCC', tone: 'blue' },
    ORDERED: { label: 'Đã đặt hàng', tone: 'blue' },
    CONFIRMED: { label: 'NCC đã xác nhận', tone: 'teal' },
    PARTIAL: { label: 'Đang nhập kho', tone: 'amber' },
    PARTIALLY_RECEIVED: { label: 'Đang nhập kho', tone: 'amber' },
    RECEIVED: { label: 'Đã nhập kho', tone: 'emerald' },
    COMPLETED: { label: 'Hoàn tất', tone: 'emerald' },
    CANCELLED: { label: 'Đã hủy', tone: 'rose' },
};

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const order = await prisma.purchaseOrder.findUnique({
        where: { id: params.id },
        include: { supplier: true },
    });
    const allowed = order ? await canAccessPublicDoc({ token: searchParams?.token, entityId: order.id }) : false;

    const docTitle = allowed && order ? `Đơn Đặt Hàng #${order.code || ''} | T-SOLUTION` : 'Đơn Đặt Hàng | T-SOLUTION';
    const desc =
        allowed && order?.supplier?.name
            ? `Đơn đặt hàng mua trực tuyến gửi nhà cung cấp ${order.supplier.name} - T-SOLUTION`
            : 'Chi tiết đơn đặt hàng mua trực tuyến - T-SOLUTION';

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

export default async function PublicPurchaseOrderPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const order = await prisma.purchaseOrder.findUnique({
        where: { id: params.id },
        include: {
            supplier: true,
            creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
            items: { include: { product: true } },
        },
    });

    if (!order) {
        notFound();
    }
    const allowed = await canAccessPublicDoc({ token: searchParams?.token, entityId: order.id });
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

    const items = order.items || [];
    const statusInfo = PO_STATUS_MAP[order.status || ''] || { label: 'Đơn đặt hàng', tone: 'emerald' as StatusTone };
    const amountInWords = numberToVietnameseWords(order.totalAmount || 0);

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
                    docTypeLabel="Đơn đặt hàng (PO)"
                    code={order.code}
                    statusLabel={statusInfo.label}
                    statusTone={statusInfo.tone}
                    isStaff={isStaff}
                    shareTitle={`Đơn Đặt Hàng #${order.code}`}
                    allowRevoke={true}
                    printLabel="In A4"
                    pdfFilename={`DonDatHang_${order.code}`}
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
                        eyebrowEn="Official Purchase Order"
                        titleVi="ĐƠN ĐẶT HÀNG (PO)"
                        code={order.code}
                        statusLabel={statusInfo.label}
                        statusTone={statusInfo.tone}
                        recipientEyebrow="Thông tin nhà cung cấp"
                        recipientName={order.supplier?.name || '---'}
                        recipientAddress={order.supplier?.address || undefined}
                        recipientPhone={order.supplier?.phone || undefined}
                        recipientTaxCode={order.supplier?.taxCode || undefined}
                        metaFields={[
                            { label: 'Ngày đặt hàng', value: formatDate(order.date) || '---' },
                            { label: 'Số hạng mục', value: `${items.length} mục` },
                        ]}
                        ownerLabel="Người lập đơn"
                        ownerName={order.creator?.name || '---'}
                        ownerEmail={order.creator?.email || compEmail}
                        ownerPhone={compPhone}
                        amountEyebrow="Tổng giá trị đặt hàng"
                        amountValue={formatMoney(order.totalAmount)}
                        amountSubline={`Trước thuế: ${formatMoney(order.subTotal || 0)} • VAT: ${formatMoney(order.taxAmount || 0)}`}
                        completedBadgeText={
                            order.status === 'COMPLETED' || order.status === 'RECEIVED'
                                ? 'Đơn hàng đã hoàn tất nhập kho'
                                : undefined
                        }
                    />

                    {/* 2. PRODUCT ITEMS TABLE (Crisp Full-Grid) */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-emerald-600" />
                                <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
                                    Danh Mục Sản Phẩm / Dịch Vụ Đặt Mua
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
                                            <th className="py-3 px-4 text-left font-bold text-[11px] uppercase tracking-wider">Sản Phẩm / Dịch Vụ</th>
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
                                                {formatMoney(order.subTotal || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-slate-50/70">
                                            <td colSpan={5} className="py-2.5 px-4 text-right font-semibold text-slate-600">
                                                Tổng tiền thuế (VAT):
                                            </td>
                                            <td className="py-2.5 px-4 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                                                {formatMoney(order.taxAmount || 0)}
                                            </td>
                                        </tr>
                                        <tr className="bg-emerald-50/90">
                                            <td colSpan={5} className="py-3.5 px-4 text-right font-extrabold text-sm uppercase tracking-wider text-emerald-950">
                                                Tổng Cộng Đơn Đặt Hàng:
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
                            <span className="text-[11px] text-slate-400">Đơn vị tiền tệ: VNĐ</span>
                        </div>
                    </section>

                    {/* 3. NOTES */}
                    {order.notes && (
                        <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                            <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/60">
                                <FileText size={15} className="text-emerald-600" />
                                <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                    Ghi Chú & Điều Khoản Đặt Hàng
                                </h4>
                            </div>
                            <div className="p-5 sm:p-6">
                                <div className="text-xs sm:text-[13px] text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50/80 border-l-4 border-emerald-600 rounded-r-xl p-4">
                                    {order.notes}
                                </div>
                            </div>
                        </section>
                    )}

                    {/* 4. SIGNATURES */}
                    <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/60">
                            <span className="w-1 h-4 rounded-full bg-emerald-600" />
                            <h4 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-800">
                                Xác Nhận Đơn Đặt Hàng
                            </h4>
                        </div>
                        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-8 text-center">
                            <div className="flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">ĐẠI DIỆN NHÀ CUNG CẤP</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[84px]" />
                                <span className="font-bold text-slate-800 text-xs">{order.supplier?.name || '—'}</span>
                            </div>
                            <div className="flex flex-col items-center">
                                <span className="font-bold text-xs uppercase text-slate-900">ĐẠI DIỆN BÊN MUA</span>
                                <span className="text-[11px] text-slate-500 italic mt-0.5">(Ký và ghi rõ họ tên)</span>
                                <div className="min-h-[84px]" />
                                <span className="font-bold text-slate-900 text-xs">{order.creator?.name || '—'}</span>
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
                            <span>Đơn đặt hàng điện tử xác thực • #{order.code}</span>
                        </span>
                    </footer>
                </main>
            </div>

            {/* ========================================================================
                CLASSIC A4 PRINT & PDF SHEET (Times New Roman Formal PO)
               ======================================================================== */}
            <ClassicA4LineDocPrintSheet
                watermarkSettings={settingsMap}
                watermarkDocType="PURCHASE_ORDER"
                compName={compName}
                compAddress={compAddress}
                compPhone={compPhone}
                compEmail={compEmail}
                compTax={compTax}
                compLogo={compLogo}
                title="ĐƠN ĐẶT HÀNG (PO)"
                code={order.code}
                dateStr={formatDate(order.date) || '---'}
                leftSectionTitle="THÔNG TIN NHÀ CUNG CẤP"
                leftRows={[
                    { label: 'Tên nhà cung cấp', value: order.supplier?.name || '---' },
                    ...(order.supplier?.address ? [{ label: 'Địa chỉ', value: order.supplier.address }] : []),
                    ...(order.supplier?.phone ? [{ label: 'Điện thoại', value: order.supplier.phone }] : []),
                    ...(order.supplier?.taxCode ? [{ label: 'Mã số thuế', value: order.supplier.taxCode }] : []),
                ]}
                rightSectionTitle="THÔNG TIN ĐƠN HÀNG"
                rightRows={[
                    { label: 'Ngày đặt hàng', value: formatDate(order.date) || '---' },
                    { label: 'Người lập', value: order.creator?.name || '---' },
                    { label: 'Trạng thái', value: statusInfo.label },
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
                    { label: 'Tổng tiền trước thuế:', value: formatMoney(order.subTotal || 0) },
                    { label: 'Tổng tiền thuế:', value: formatMoney(order.taxAmount || 0) },
                    { label: 'TỔNG CỘNG:', value: formatMoney(order.totalAmount), bold: true },
                ]}
                amountInWords={amountInWords}
                notesTitle="Ghi chú / Điều khoản:"
                notes={order.notes}
                signatures={[
                    { title: 'ĐẠI DIỆN NHÀ CUNG CẤP', subtitle: '(Ký và ghi rõ họ tên)' },
                    { title: 'ĐẠI DIỆN BÊN MUA', subtitle: '(Ký và ghi rõ họ tên)', signerName: order.creator?.name },
                ]}
            />
        </div>
    );
}
