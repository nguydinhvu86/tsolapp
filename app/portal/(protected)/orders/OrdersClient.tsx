'use client';

import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/utils';
import { ShoppingCart, FileText, Receipt, CreditCard, ArrowUpRight } from 'lucide-react';
import PortalQuickDateFilter from '../components/PortalQuickDateFilter';
import PortalExportPdfButton from '../components/PortalExportPdfButton';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';
import PortalSortableHeader, { SortConfig } from '../components/PortalSortableHeader';

export interface UnifiedTransaction {
    id: string;
    type: 'ORDER' | 'INVOICE' | 'PAYMENT' | 'ESTIMATE';
    typeLabel: string;
    code: string;
    date: string;
    amount: number;
    paidAmount?: number;
    status: string;
    statusLabel: string;
    statusColor: string;
    description: string;
    url: string;
    iconType: string;
}

interface OrdersClientProps {
    initialTransactions: UnifiedTransaction[];
    customerName: string;
    customerEmail?: string | null;
    customerPhone?: string | null;
}

export default function OrdersClient({ initialTransactions, customerName }: OrdersClientProps) {
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [search, setSearch] = useState('');
    const [selectedType, setSelectedType] = useState<string>('ALL');
    const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
    const [sort, setSort] = useState<SortConfig>({ key: 'date', direction: 'desc' });

    const handleSort = (key: string) => {
        setSort((prev) =>
            prev.key === key
                ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
                : { key, direction: 'desc' }
        );
    };

    const filteredTransactions = useMemo(() => {
        const list = initialTransactions.filter((item) => {
            if (selectedType !== 'ALL' && item.type !== selectedType) return false;
            if (selectedStatus !== 'ALL' && item.status !== selectedStatus) return false;

            if (search.trim()) {
                const q = search.toLowerCase().trim();
                const matchCode = item.code.toLowerCase().includes(q);
                const matchDesc = item.description?.toLowerCase().includes(q) || false;
                const matchType = item.typeLabel.toLowerCase().includes(q);
                if (!matchCode && !matchDesc && !matchType) return false;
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
                case 'amount':
                    return (a.amount - b.amount) * dir;
                default:
                    return 0;
            }
        });
    }, [initialTransactions, selectedType, selectedStatus, search, from, to, sort]);

    const pagination = usePortalPagination(filteredTransactions, 15);

    const categoryStats = useMemo(() => {
        const relevant = initialTransactions.filter((item) => {
            if (from && item.date.split('T')[0] < from) return false;
            if (to && item.date.split('T')[0] > to) return false;
            if (search.trim()) {
                const q = search.toLowerCase().trim();
                const matchCode = item.code.toLowerCase().includes(q);
                const matchDesc = item.description?.toLowerCase().includes(q) || false;
                if (!matchCode && !matchDesc) return false;
            }
            return true;
        });

        const estimates = relevant.filter((t) => t.type === 'ESTIMATE');
        const orders = relevant.filter((t) => t.type === 'ORDER');
        const invoices = relevant.filter((t) => t.type === 'INVOICE');
        const payments = relevant.filter((t) => t.type === 'PAYMENT');

        return {
            estimates: { count: estimates.length, total: estimates.reduce((s, t) => s + t.amount, 0) },
            orders: { count: orders.length, total: orders.reduce((s, t) => s + t.amount, 0) },
            invoices: { count: invoices.length, total: invoices.reduce((s, t) => s + t.amount, 0) },
            payments: { count: payments.length, total: payments.reduce((s, t) => s + t.amount, 0) },
        };
    }, [initialTransactions, from, to, search]);

    const tableTotals = useMemo(() => {
        let totalOrders = 0;
        let totalInvoices = 0;
        let totalPayments = 0;

        filteredTransactions.forEach((t) => {
            if (t.type === 'ORDER') totalOrders += t.amount;
            if (t.type === 'INVOICE') totalInvoices += t.amount;
            if (t.type === 'PAYMENT') totalPayments += t.amount;
        });

        return {
            totalOrders,
            totalInvoices,
            totalPayments,
            netBalance: totalInvoices - totalPayments,
        };
    }, [filteredTransactions]);

    const handleResetFilter = () => {
        setFrom('');
        setTo('');
        setSearch('');
        setSelectedType('ALL');
        setSelectedStatus('ALL');
        pagination.resetPage();
    };

    return (
        <div className="space-y-6 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
                        <ShoppingCart size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Lịch Sử Giao Dịch</h1>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Tổng hợp tất cả đơn hàng, hóa đơn, báo giá và lịch sử thanh toán của bạn.
                        </p>
                    </div>
                </div>

                <PortalExportPdfButton
                    targetId="portal-transaction-history-print"
                    fileName={`Lich_su_giao_dich_${customerName}`}
                />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                <div
                    onClick={() => { setSelectedType(selectedType === 'ORDER' ? 'ALL' : 'ORDER'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedType === 'ORDER' ? 'bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-400/30' : 'bg-white border-slate-200 hover:border-indigo-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                            <ShoppingCart size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-100/60 text-indigo-700">
                            {categoryStats.orders.count} đơn
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Tổng Đơn Hàng</p>
                    <p className="text-lg sm:text-xl font-black text-slate-800 font-mono">{formatCurrency(categoryStats.orders.total)}</p>
                </div>

                <div
                    onClick={() => { setSelectedType(selectedType === 'INVOICE' ? 'ALL' : 'INVOICE'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedType === 'INVOICE' ? 'bg-rose-50/80 border-rose-300 ring-2 ring-rose-400/30' : 'bg-white border-slate-200 hover:border-rose-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                            <Receipt size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100/60 text-rose-700">
                            {categoryStats.invoices.count} HĐ
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Tổng Hóa Đơn</p>
                    <p className="text-lg sm:text-xl font-black text-rose-600 font-mono">{formatCurrency(categoryStats.invoices.total)}</p>
                </div>

                <div
                    onClick={() => { setSelectedType(selectedType === 'PAYMENT' ? 'ALL' : 'PAYMENT'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedType === 'PAYMENT' ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-400/30' : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <CreditCard size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100/60 text-emerald-700">
                            {categoryStats.payments.count} phiếu
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Đã Thanh Toán</p>
                    <p className="text-lg sm:text-xl font-black text-emerald-600 font-mono">{formatCurrency(categoryStats.payments.total)}</p>
                </div>

                <div
                    onClick={() => { setSelectedType(selectedType === 'ESTIMATE' ? 'ALL' : 'ESTIMATE'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedType === 'ESTIMATE' ? 'bg-sky-50/80 border-sky-300 ring-2 ring-sky-400/30' : 'bg-white border-slate-200 hover:border-sky-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                            <FileText size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100/60 text-sky-700">
                            {categoryStats.estimates.count} báo giá
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Tổng Báo Giá</p>
                    <p className="text-lg sm:text-xl font-black text-slate-800 font-mono">{formatCurrency(categoryStats.estimates.total)}</p>
                </div>
            </div>

            <PortalQuickDateFilter
                from={from}
                to={to}
                search={search}
                onFromChange={(v) => { setFrom(v); pagination.resetPage(); }}
                onToChange={(v) => { setTo(v); pagination.resetPage(); }}
                onSearchChange={(v) => { setSearch(v); pagination.resetPage(); }}
                onReset={handleResetFilter}
                placeholderSearch="Tìm mã giao dịch, phân loại, nội dung..."
            />

            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm print:hidden">
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 text-xs font-semibold">
                    <span className="text-slate-400 uppercase text-[11px] mr-1 hidden sm:inline">Phân loại:</span>
                    {[
                        { id: 'ALL', label: 'Tất cả' },
                        { id: 'ORDER', label: 'Đơn hàng' },
                        { id: 'INVOICE', label: 'Hóa đơn' },
                        { id: 'PAYMENT', label: 'Thanh toán' },
                        { id: 'ESTIMATE', label: 'Báo giá' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => { setSelectedType(tab.id); pagination.resetPage(); }}
                            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                                selectedType === tab.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400 uppercase text-[11px]">Trạng thái:</span>
                    <select
                        value={selectedStatus}
                        onChange={(e) => { setSelectedStatus(e.target.value); pagination.resetPage(); }}
                        className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                        <option value="ALL">Tất cả trạng thái</option>
                        <option value="COMPLETED">Hoàn thành / Đã TT</option>
                        <option value="PAID">Đã thanh toán</option>
                        <option value="ISSUED">Đã xuất / Chờ TT</option>
                        <option value="CONFIRMED">Đã chốt</option>
                        <option value="ACCEPTED">Đã chấp nhận</option>
                        <option value="SENT">Đã gửi</option>
                        <option value="PARTIAL_PAID">Thanh toán 1 phần</option>
                        <option value="PENDING_PAYMENT">Chờ thanh toán</option>
                        <option value="DRAFT">Bản nháp</option>
                        <option value="CANCELLED">Đã hủy</option>
                    </select>
                </div>
            </div>

            <div id="portal-transaction-history-print" className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:border-none print:shadow-none">
                <div className="hidden print:block p-6 border-b border-slate-800 text-center">
                    <h2 className="text-2xl font-black uppercase text-slate-900 mb-1">LỊCH SỬ GIAO DỊCH KHÁCH HÀNG</h2>
                    <p className="text-base font-bold text-slate-800">Khách hàng: {customerName}</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold print:text-slate-800">
                                <PortalSortableHeader label="Mã Giao Dịch" sortKey="code" currentSort={sort} onSort={handleSort} className="px-5 py-3.5 w-36" />
                                <th className="px-4 py-3.5 w-28">Phân Loại</th>
                                <PortalSortableHeader label="Ngày CT" sortKey="date" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-28" />
                                <th className="px-4 py-3.5">Diễn Giải / Nội Dung</th>
                                <PortalSortableHeader label="Giá Trị" sortKey="amount" currentSort={sort} onSort={handleSort} align="right" className="px-5 py-3.5 text-right w-36" />
                                <th className="px-4 py-3.5 text-center w-32">Trạng Thái</th>
                                <th className="px-4 py-3.5 text-right w-24 print:hidden">Xem</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {pagination.paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400 italic">
                                        Không tìm thấy giao dịch nào phù hợp với bộ lọc.
                                    </td>
                                </tr>
                            ) : (
                                pagination.paginatedItems.map((tx) => {
                                    const isPayment = tx.type === 'PAYMENT';
                                    const isInvoice = tx.type === 'INVOICE';
                                    return (
                                        <tr key={tx.id + tx.type} className="hover:bg-slate-50/80 transition-colors">
                                            <td className="px-5 py-3.5 font-bold">
                                                <a
                                                    href={tx.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-slate-800 hover:text-emerald-600 flex items-center gap-1 group font-semibold"
                                                >
                                                    {tx.code}
                                                    <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600 print:hidden" />
                                                </a>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <span
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                                        tx.type === 'ORDER'
                                                            ? 'bg-indigo-100 text-indigo-700'
                                                            : tx.type === 'INVOICE'
                                                            ? 'bg-rose-100 text-rose-700'
                                                            : tx.type === 'PAYMENT'
                                                            ? 'bg-emerald-100 text-emerald-700'
                                                            : 'bg-sky-100 text-sky-700'
                                                    }`}
                                                >
                                                    {tx.typeLabel}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-slate-600 font-medium font-mono text-xs">
                                                {new Date(tx.date).toLocaleDateString('vi-VN')}
                                            </td>
                                            <td className="px-4 py-3.5 text-slate-700">
                                                <p className="line-clamp-1">{tx.description}</p>
                                            </td>
                                            <td
                                                className={`px-5 py-3.5 text-right font-bold font-mono ${
                                                    isPayment ? 'text-emerald-600' : isInvoice ? 'text-rose-600' : 'text-slate-800'
                                                }`}
                                            >
                                                {isPayment ? '-' : isInvoice ? '+' : ''} {formatCurrency(tx.amount)}
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                <span className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${tx.statusColor}`}>
                                                    {tx.statusLabel}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-right print:hidden">
                                                <a
                                                    href={tx.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 whitespace-nowrap"
                                                >
                                                    Chi tiết &rarr;
                                                </a>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>

                        {filteredTransactions.length > 0 && (
                            <tfoot>
                                <tr className="bg-slate-50/90 border-t-2 border-slate-200 font-bold text-slate-800">
                                    <td colSpan={3} className="px-5 py-3.5 uppercase text-xs">
                                        Tổng cộng ({filteredTransactions.length} giao dịch):
                                    </td>
                                    <td className="px-4 py-3.5 text-xs text-slate-500 font-medium">
                                        {tableTotals.totalInvoices > 0 && <span>HĐ: <strong>{formatCurrency(tableTotals.totalInvoices)}</strong> | </span>}
                                        {tableTotals.totalPayments > 0 && <span>Đã TT: <strong>{formatCurrency(tableTotals.totalPayments)}</strong></span>}
                                    </td>
                                    <td className="px-5 py-3.5 text-right text-sm font-black font-mono text-slate-900">
                                        {selectedType === 'PAYMENT'
                                            ? formatCurrency(tableTotals.totalPayments)
                                            : selectedType === 'INVOICE'
                                            ? formatCurrency(tableTotals.totalInvoices)
                                            : selectedType === 'ORDER'
                                            ? formatCurrency(tableTotals.totalOrders)
                                            : formatCurrency(tableTotals.totalInvoices + tableTotals.totalOrders)}
                                    </td>
                                    <td colSpan={2} className="px-4 py-3.5 text-center text-xs text-slate-400">
                                        {selectedType === 'ALL' && tableTotals.netBalance !== 0 && (
                                            <span className={tableTotals.netBalance > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600 font-bold'}>
                                                Dư nợ: {formatCurrency(tableTotals.netBalance)}
                                            </span>
                                        )}
                                    </td>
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
                    itemLabel="giao dịch"
                />
            </div>
        </div>
    );
}
