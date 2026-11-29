'use client';

import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/utils';
import { Receipt, ArrowUpRight, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import PortalQuickDateFilter from '../components/PortalQuickDateFilter';
import PortalExportPdfButton from '../components/PortalExportPdfButton';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';
import PortalSortableHeader, { SortConfig } from '../components/PortalSortableHeader';
import { PortalPaymentQrModal } from '../dashboard/PortalPaymentQrModal';
import type { PortalCompanyBankInfo } from '@/lib/portal-data';

export interface InvoiceItem {
    id: string;
    code: string;
    date: string;
    dueDate?: string | null;
    totalAmount: number;
    paidAmount: number;
    remainingDebt: number;
    status: string;
    statusLabel: string;
    statusColor: string;
    url: string;
}

interface InvoicesClientProps {
    initialInvoices: InvoiceItem[];
    customerName: string;
    customerCode?: string;
    companyInfo?: PortalCompanyBankInfo;
}

const UNPAID_STATUSES = ['ISSUED', 'SENT', 'PENDING_PAYMENT', 'PARTIAL_PAID', 'OVERDUE'];

export default function InvoicesClient({
    initialInvoices,
    customerName,
    customerCode = '',
    companyInfo,
}: InvoicesClientProps) {
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [search, setSearch] = useState('');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [sort, setSort] = useState<SortConfig>({ key: 'date', direction: 'desc' });

    const handleSort = (key: string) => {
        setSort((prev) =>
            prev.key === key
                ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
                : { key, direction: 'desc' }
        );
    };

    const filteredInvoices = useMemo(() => {
        const list = initialInvoices.filter((item) => {
            if (selectedStatus === 'UNPAID') {
                if (item.remainingDebt <= 0 || ['DRAFT', 'CANCELLED'].includes(item.status)) return false;
            } else if (selectedStatus !== 'ALL' && item.status !== selectedStatus) {
                return false;
            }

            if (search.trim()) {
                const q = search.toLowerCase().trim();
                if (!item.code.toLowerCase().includes(q)) return false;
            }

            if (from && item.date.split('T')[0] < from) return false;
            if (to && item.date.split('T')[0] > to) return false;

            return true;
        });

        return [...list].sort((a, b) => {
            const dir = sort.direction === 'asc' ? 1 : -1;
            switch (sort.key) {
                case 'code':
                    return a.code.localeCompare(b.code) * dir;
                case 'date':
                    return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;
                case 'dueDate':
                    return ((a.dueDate ? new Date(a.dueDate).getTime() : 0) - (b.dueDate ? new Date(b.dueDate).getTime() : 0)) * dir;
                case 'totalAmount':
                    return (a.totalAmount - b.totalAmount) * dir;
                case 'paidAmount':
                    return (a.paidAmount - b.paidAmount) * dir;
                case 'remainingDebt':
                    return (a.remainingDebt - b.remainingDebt) * dir;
                default:
                    return 0;
            }
        });
    }, [initialInvoices, selectedStatus, search, from, to, sort]);

    const pagination = usePortalPagination(filteredInvoices, 15);

    const stats = useMemo(() => {
        const validInvoices = initialInvoices.filter((i) => !['CANCELLED', 'DRAFT'].includes(i.status));
        const totalAmount = validInvoices.reduce((s, i) => s + i.totalAmount, 0);
        const totalPaid = validInvoices.reduce((s, i) => s + i.paidAmount, 0);
        const totalDebt = validInvoices.reduce((s, i) => s + i.remainingDebt, 0);

        const paidCount = initialInvoices.filter((i) => i.status === 'PAID').length;
        const partialCount = initialInvoices.filter((i) => i.status === 'PARTIAL_PAID').length;
        const unpaidCount = validInvoices.filter((i) => i.remainingDebt > 0 || UNPAID_STATUSES.includes(i.status)).length;

        return {
            totalCount: initialInvoices.length,
            totalAmount,
            totalPaid,
            totalDebt,
            paidCount,
            partialCount,
            unpaidCount,
        };
    }, [initialInvoices]);

    const tableTotals = useMemo(() => {
        return filteredInvoices.reduce(
            (acc, inv) => ({
                sumTotal: acc.sumTotal + inv.totalAmount,
                sumPaid: acc.sumPaid + inv.paidAmount,
                sumDebt: acc.sumDebt + inv.remainingDebt,
            }),
            { sumTotal: 0, sumPaid: 0, sumDebt: 0 }
        );
    }, [filteredInvoices]);

    const handleResetFilter = () => {
        setFrom('');
        setTo('');
        setSearch('');
        setSelectedStatus('ALL');
        pagination.resetPage();
    };

    return (
        <div className="space-y-6 pb-8">
            {/* Header Area */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
                        <Receipt size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Hóa Đơn Của Tôi</h1>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Tra cứu chi tiết hóa đơn xuất bán, số tiền đã thanh toán và quét mã VietQR thanh toán nhanh.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <PortalExportPdfButton
                        targetId="portal-invoices-print"
                        fileName={`Danh_sach_hoa_don_${customerName}`}
                    />
                </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                <div
                    onClick={() => { setSelectedStatus('ALL'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'ALL'
                            ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-400/30'
                            : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <Receipt size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100/60 text-emerald-700">
                            {stats.totalCount} HĐ
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Tổng Phát Sinh</p>
                    <p className="text-lg sm:text-xl font-black text-slate-800 font-mono">{formatCurrency(stats.totalAmount)}</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'PAID' ? 'ALL' : 'PAID'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'PAID'
                            ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-400/30'
                            : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <CheckCircle2 size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100/60 text-emerald-700">
                            {stats.paidCount} HĐ xong
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Đã Thanh Toán</p>
                    <p className="text-lg sm:text-xl font-black text-emerald-600 font-mono">{formatCurrency(stats.totalPaid)}</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'UNPAID' ? 'ALL' : 'UNPAID'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'UNPAID'
                            ? 'bg-rose-50/80 border-rose-300 ring-2 ring-rose-400/30'
                            : 'bg-white border-slate-200 hover:border-rose-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                            <AlertCircle size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100/60 text-rose-700">
                            {stats.unpaidCount} HĐ nợ
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Còn Phải Trả</p>
                    <p className="text-lg sm:text-xl font-black text-rose-600 font-mono">{formatCurrency(stats.totalDebt)}</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'PARTIAL_PAID' ? 'ALL' : 'PARTIAL_PAID'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'PARTIAL_PAID'
                            ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-400/30'
                            : 'bg-white border-slate-200 hover:border-amber-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                            <Clock size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100/60 text-amber-800">
                            Trả 1 phần
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Thanh Toán 1 Phần</p>
                    <p className="text-lg sm:text-xl font-black text-amber-700 font-mono">{stats.partialCount} HĐ</p>
                </div>
            </div>

            {/* Quick Filter */}
            <PortalQuickDateFilter
                from={from}
                to={to}
                search={search}
                onFromChange={(v) => { setFrom(v); pagination.resetPage(); }}
                onToChange={(v) => { setTo(v); pagination.resetPage(); }}
                onSearchChange={(v) => { setSearch(v); pagination.resetPage(); }}
                onReset={handleResetFilter}
                placeholderSearch="Tìm mã hóa đơn (INV...)..."
            />

            {/* Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm print:hidden text-xs font-semibold">
                <span className="text-slate-400 uppercase text-[11px] mr-1">Trạng thái:</span>
                {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'UNPAID', label: 'Còn nợ' },
                    { id: 'PAID', label: 'Đã thanh toán' },
                    { id: 'PARTIAL_PAID', label: 'TT 1 phần' },
                    { id: 'ISSUED', label: 'Đã xuất / Chờ TT' },
                    { id: 'OVERDUE', label: 'Quá hạn' },
                    { id: 'CANCELLED', label: 'Đã hủy' },
                ].map((st) => (
                    <button
                        key={st.id}
                        type="button"
                        onClick={() => { setSelectedStatus(st.id); pagination.resetPage(); }}
                        className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                            selectedStatus === st.id
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        {st.label}
                    </button>
                ))}
            </div>

            {/* Printable Container */}
            <div id="portal-invoices-print" className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:border-none print:shadow-none">
                <div className="hidden print:block p-6 border-b border-slate-800 text-center">
                    <h2 className="text-2xl font-black uppercase text-slate-900 mb-1">DANH SÁCH HÓA ĐƠN BÁN HÀNG</h2>
                    <p className="text-base font-bold text-slate-800">Khách hàng: {customerName}</p>
                    {(from || to) && (
                        <p className="text-xs text-slate-500 italic mt-1">
                            Thời gian: {from ? `Từ ${new Date(from).toLocaleDateString('vi-VN')}` : ''} {to ? `Đến ${new Date(to).toLocaleDateString('vi-VN')}` : ''}
                        </p>
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold print:text-slate-800">
                                <PortalSortableHeader label="Mã Hóa Đơn" sortKey="code" currentSort={sort} onSort={handleSort} className="px-5 py-3.5 w-36" />
                                <PortalSortableHeader label="Ngày Xuất" sortKey="date" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-28" />
                                <PortalSortableHeader label="Hạn TT" sortKey="dueDate" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-28" />
                                <PortalSortableHeader label="Tổng Tiền" sortKey="totalAmount" currentSort={sort} onSort={handleSort} align="right" className="px-4 py-3.5 text-right w-36" />
                                <PortalSortableHeader label="Đã Thanh Toán" sortKey="paidAmount" currentSort={sort} onSort={handleSort} align="right" className="px-4 py-3.5 text-right w-36" />
                                <PortalSortableHeader label="Còn Nợ" sortKey="remainingDebt" currentSort={sort} onSort={handleSort} align="right" className="px-4 py-3.5 text-right w-36" />
                                <th className="px-4 py-3.5 text-center w-32">Trạng Thái</th>
                                <th className="px-4 py-3.5 text-right w-36 print:hidden">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {pagination.paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-12 text-center text-slate-400 italic">
                                        Không tìm thấy hóa đơn nào phù hợp với bộ lọc.
                                    </td>
                                </tr>
                            ) : (
                                pagination.paginatedItems.map((invoice) => (
                                    <tr key={invoice.id} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="px-5 py-3.5 font-bold">
                                            <a
                                                href={invoice.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-emerald-700 hover:text-emerald-900 flex items-center gap-1 group font-semibold"
                                            >
                                                {invoice.code}
                                                <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600 print:hidden" />
                                            </a>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 font-medium font-mono text-xs">
                                            {new Date(invoice.date).toLocaleDateString('vi-VN')}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-500 font-mono text-xs">
                                            {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString('vi-VN') : '—'}
                                        </td>
                                        <td className="px-4 py-3.5 text-right font-bold font-mono text-slate-800">
                                            {formatCurrency(invoice.totalAmount)}
                                        </td>
                                        <td className="px-4 py-3.5 text-right font-bold font-mono text-emerald-600">
                                            {formatCurrency(invoice.paidAmount)}
                                        </td>
                                        <td className={`px-4 py-3.5 text-right font-bold font-mono ${invoice.remainingDebt > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                                            {invoice.remainingDebt > 0 ? formatCurrency(invoice.remainingDebt) : '0 đ'}
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            <span className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${invoice.statusColor}`}>
                                                {invoice.statusLabel}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-right print:hidden">
                                            <div className="inline-flex items-center justify-end gap-2">
                                                {invoice.remainingDebt > 0 && !['DRAFT', 'CANCELLED'].includes(invoice.status) && companyInfo && (
                                                    <PortalPaymentQrModal
                                                        debtBalance={invoice.remainingDebt}
                                                        customerCode={customerCode}
                                                        customerName={customerName}
                                                        companyName={companyInfo.companyName}
                                                        companyPhone={companyInfo.companyPhone}
                                                        bankInfoContent={companyInfo.bankInfoContent}
                                                        bankBin={companyInfo.bankBin}
                                                        bankAccount={companyInfo.bankAccount}
                                                        bankOwner={companyInfo.bankOwner}
                                                        bankName={companyInfo.bankName}
                                                        customMemo={`TT HD ${invoice.code} ${customerCode}`.trim()}
                                                        modalTitle={`Thanh toán hóa đơn ${invoice.code}`}
                                                        buttonLabel="QR"
                                                        buttonClassName="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                                                    />
                                                )}
                                                <a
                                                    href={invoice.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 whitespace-nowrap"
                                                >
                                                    Xem &rarr;
                                                </a>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>

                        {filteredInvoices.length > 0 && (
                            <tfoot>
                                <tr className="bg-slate-50/90 border-t-2 border-slate-200 font-bold text-slate-800">
                                    <td colSpan={3} className="px-5 py-3.5 uppercase text-xs">
                                        Tổng cộng ({filteredInvoices.length} hóa đơn theo bộ lọc):
                                    </td>
                                    <td className="px-4 py-3.5 text-right text-sm font-black font-mono text-slate-900">
                                        {formatCurrency(tableTotals.sumTotal)}
                                    </td>
                                    <td className="px-4 py-3.5 text-right text-sm font-black font-mono text-emerald-600">
                                        {formatCurrency(tableTotals.sumPaid)}
                                    </td>
                                    <td className="px-4 py-3.5 text-right text-sm font-black font-mono text-rose-600">
                                        {formatCurrency(tableTotals.sumDebt)}
                                    </td>
                                    <td colSpan={2} />
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>

                <PortalPagination
                    page={pagination.page}
                    totalPages={pagination.totalPages}
                    pageSize={pagination.pageSize}
                    totalItems={pagination.totalItems}
                    startIndex={pagination.startIndex}
                    endIndex={pagination.endIndex}
                    onPageChange={pagination.setPage}
                    onPageSizeChange={pagination.setPageSize}
                    itemLabel="hóa đơn"
                />

                <div className="hidden print:flex justify-between items-start mt-12 p-8 pt-12 border-t border-slate-300">
                    <div className="text-center font-serif">
                        <h3 className="font-bold text-sm uppercase mb-1">XÁC NHẬN CỦA KHÁCH HÀNG</h3>
                        <p className="italic text-xs text-slate-600">(Ký, ghi rõ họ tên và đóng dấu)</p>
                    </div>
                    <div className="text-center font-serif">
                        <h3 className="font-bold text-sm uppercase mb-1">BỘ PHẬN KẾ TOÁN</h3>
                        <p className="italic text-xs text-slate-600">(Ký và ghi rõ họ tên)</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
