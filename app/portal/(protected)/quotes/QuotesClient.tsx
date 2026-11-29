'use client';

import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/utils';
import { FileSignature, ArrowUpRight, CheckCircle2, Clock, XCircle, FileText, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import PortalQuickDateFilter from '../components/PortalQuickDateFilter';
import PortalExportPdfButton from '../components/PortalExportPdfButton';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';
import PortalSortableHeader, { SortConfig } from '../components/PortalSortableHeader';

export interface QuoteItem {
    id: string;
    code: string;
    title: string;
    date: string;
    validUntil?: string | null;
    status: string;
    statusLabel: string;
    statusColor: string;
    amount: number | null;
    type: string;
    url: string;
}

interface QuotesClientProps {
    initialQuotes: QuoteItem[];
    customerName: string;
}

export default function QuotesClient({ initialQuotes, customerName }: QuotesClientProps) {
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

    const filteredQuotes = useMemo(() => {
        const list = initialQuotes.filter((item) => {
            if (selectedStatus !== 'ALL' && item.status !== selectedStatus) return false;

            if (search.trim()) {
                const q = search.toLowerCase().trim();
                const matchCode = item.code?.toLowerCase().includes(q) || false;
                const matchTitle = item.title?.toLowerCase().includes(q) || false;
                if (!matchCode && !matchTitle) return false;
            }

            if (from && item.date.split('T')[0] < from) return false;
            if (to && item.date.split('T')[0] > to) return false;

            return true;
        });

        return [...list].sort((a, b) => {
            const dir = sort.direction === 'asc' ? 1 : -1;
            switch (sort.key) {
                case 'code':
                    return (a.code || '').localeCompare(b.code || '') * dir;
                case 'date':
                    return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;
                case 'validUntil':
                    return ((a.validUntil ? new Date(a.validUntil).getTime() : 0) - (b.validUntil ? new Date(b.validUntil).getTime() : 0)) * dir;
                case 'amount':
                    return ((a.amount || 0) - (b.amount || 0)) * dir;
                default:
                    return 0;
            }
        });
    }, [initialQuotes, selectedStatus, search, from, to, sort]);

    const pagination = usePortalPagination(filteredQuotes, 15);

    const stats = useMemo(() => {
        const totalCount = initialQuotes.length;
        const totalAmount = initialQuotes.reduce((s, q) => s + (q.amount || 0), 0);
        const accepted = initialQuotes.filter((q) => q.status === 'ACCEPTED');
        const sent = initialQuotes.filter((q) => q.status === 'SENT');
        const rejected = initialQuotes.filter((q) => q.status === 'REJECTED');
        const draft = initialQuotes.filter((q) => q.status === 'DRAFT');

        return {
            totalCount,
            totalAmount,
            acceptedCount: accepted.length,
            acceptedAmount: accepted.reduce((s, q) => s + (q.amount || 0), 0),
            sentCount: sent.length,
            rejectedCount: rejected.length,
            draftCount: draft.length,
        };
    }, [initialQuotes]);

    const currentTableTotal = useMemo(() => {
        return filteredQuotes.reduce((sum, q) => sum + (q.amount || 0), 0);
    }, [filteredQuotes]);

    const handleResetFilter = () => {
        setFrom('');
        setTo('');
        setSearch('');
        setSelectedStatus('ALL');
        pagination.resetPage();
    };

    return (
        <div className="space-y-6 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-sky-100 text-sky-600 rounded-2xl flex items-center justify-center shadow-sm">
                        <FileSignature size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Báo Giá Của Tôi</h1>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Danh sách các bản báo giá giải pháp, sản phẩm và dịch vụ dành cho bạn.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <PortalExportPdfButton
                        targetId="portal-quotes-print"
                        fileName={`Danh_sach_bao_gia_${customerName}`}
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                <div
                    onClick={() => { setSelectedStatus('ALL'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'ALL' ? 'bg-sky-50/80 border-sky-300 ring-2 ring-sky-400/30' : 'bg-white border-slate-200 hover:border-sky-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                            <FileText size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100/60 text-sky-700">
                            {stats.totalCount} báo giá
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Tổng Giá Trị</p>
                    <p className="text-lg sm:text-xl font-black text-slate-800 font-mono">{formatCurrency(stats.totalAmount)}</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'ACCEPTED' ? 'ALL' : 'ACCEPTED'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'ACCEPTED' ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-400/30' : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <CheckCircle2 size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100/60 text-emerald-700">
                            {stats.acceptedCount} báo giá
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Đã Chấp Nhận</p>
                    <p className="text-lg sm:text-xl font-black text-emerald-600 font-mono">{formatCurrency(stats.acceptedAmount)}</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'SENT' ? 'ALL' : 'SENT'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'SENT' ? 'bg-blue-50/80 border-blue-300 ring-2 ring-blue-400/30' : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                            <Clock size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100/60 text-blue-700">
                            Đang xử lý
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Đã Gửi</p>
                    <p className="text-lg sm:text-xl font-black text-blue-600 font-mono">{stats.sentCount} bản</p>
                </div>

                <div
                    onClick={() => { setSelectedStatus(selectedStatus === 'REJECTED' ? 'ALL' : 'REJECTED'); pagination.resetPage(); }}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                        selectedStatus === 'REJECTED' ? 'bg-red-50/80 border-red-300 ring-2 ring-red-400/30' : 'bg-white border-slate-200 hover:border-red-300'
                    }`}
                >
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                            <XCircle size={18} />
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100/60 text-red-700">
                            Từ chối / Nháp
                        </span>
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">Từ Chối / Nháp</p>
                    <p className="text-lg sm:text-xl font-black text-slate-700 font-mono">{stats.rejectedCount + stats.draftCount} bản</p>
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
                placeholderSearch="Tìm mã báo giá, tiêu đề báo giá..."
            />

            <div className="flex flex-wrap items-center gap-1.5 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm print:hidden text-xs font-semibold">
                <span className="text-slate-400 uppercase text-[11px] mr-1">Trạng thái:</span>
                {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'ACCEPTED', label: 'Đã chấp nhận' },
                    { id: 'SENT', label: 'Đã gửi' },
                    { id: 'DRAFT', label: 'Bản nháp' },
                    { id: 'REJECTED', label: 'Từ chối' },
                ].map((st) => (
                    <button
                        key={st.id}
                        type="button"
                        onClick={() => { setSelectedStatus(st.id); pagination.resetPage(); }}
                        className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                            selectedStatus === st.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        {st.label}
                    </button>
                ))}
            </div>

            <div id="portal-quotes-print" className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:border-none print:shadow-none">
                <div className="hidden print:block p-6 border-b border-slate-800 text-center">
                    <h2 className="text-2xl font-black uppercase text-slate-900 mb-1">DANH SÁCH BÁO GIÁ KHÁCH HÀNG</h2>
                    <p className="text-base font-bold text-slate-800">Khách hàng: {customerName}</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold print:text-slate-800">
                                <PortalSortableHeader label="Mã Báo Giá" sortKey="code" currentSort={sort} onSort={handleSort} className="px-5 py-3.5 w-36" />
                                <th className="px-4 py-3.5">Tiêu Đề / Nội Dung</th>
                                <PortalSortableHeader label="Ngày Lập" sortKey="date" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-28" />
                                <PortalSortableHeader label="Hiệu Lực Đến" sortKey="validUntil" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-28" />
                                <PortalSortableHeader label="Tổng Tiền" sortKey="amount" currentSort={sort} onSort={handleSort} align="right" className="px-5 py-3.5 text-right w-36" />
                                <th className="px-4 py-3.5 text-center w-32">Trạng Thái</th>
                                <th className="px-4 py-3.5 text-right w-40 print:hidden">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {pagination.paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400 italic">
                                        Không tìm thấy báo giá nào phù hợp với bộ lọc.
                                    </td>
                                </tr>
                            ) : (
                                pagination.paginatedItems.map((quote) => (
                                    <tr key={quote.id + quote.type} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="px-5 py-3.5 font-bold">
                                            <a
                                                href={quote.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-emerald-700 hover:text-emerald-900 flex items-center gap-1 group font-semibold"
                                            >
                                                {quote.code || quote.title}
                                                <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600 print:hidden" />
                                            </a>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-800 font-medium">
                                            <p className="line-clamp-1">{quote.title}</p>
                                            <span className="text-[10px] text-slate-400 font-normal">{quote.type}</span>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 font-medium font-mono text-xs">
                                            {new Date(quote.date).toLocaleDateString('vi-VN')}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-500 font-mono text-xs">
                                            {quote.validUntil ? new Date(quote.validUntil).toLocaleDateString('vi-VN') : '—'}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-bold font-mono text-slate-800">
                                            {quote.amount !== null ? formatCurrency(quote.amount) : '—'}
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            <span className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${quote.statusColor}`}>
                                                {quote.statusLabel}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-right print:hidden">
                                            <div className="inline-flex items-center justify-end gap-2">
                                                {quote.status === 'SENT' && (
                                                    <Link
                                                        href={`/portal/support?type=QUOTE&ref=${encodeURIComponent(quote.code)}`}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold"
                                                        title="Xác nhận hoặc yêu cầu điều chỉnh báo giá"
                                                    >
                                                        <MessageSquare size={11} />
                                                        Phản hồi
                                                    </Link>
                                                )}
                                                <a
                                                    href={quote.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 whitespace-nowrap"
                                                >
                                                    Xem PDF &rarr;
                                                </a>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>

                        {filteredQuotes.length > 0 && (
                            <tfoot>
                                <tr className="bg-slate-50/90 border-t-2 border-slate-200 font-bold text-slate-800">
                                    <td colSpan={4} className="px-5 py-3.5 uppercase text-xs">
                                        Tổng cộng ({filteredQuotes.length} báo giá trong kỳ lọc):
                                    </td>
                                    <td className="px-5 py-3.5 text-right text-sm font-black font-mono text-slate-900">
                                        {formatCurrency(currentTableTotal)}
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
                    itemLabel="báo giá"
                />

                <div className="hidden print:flex justify-between items-start mt-12 p-8 pt-12 border-t border-slate-300">
                    <div className="text-center font-serif">
                        <h3 className="font-bold text-sm uppercase mb-1">XÁC NHẬN CỦA KHÁCH HÀNG</h3>
                        <p className="italic text-xs text-slate-600">(Ký, ghi rõ họ tên và đóng dấu)</p>
                    </div>
                    <div className="text-center font-serif">
                        <h3 className="font-bold text-sm uppercase mb-1">ĐẠI DIỆN BÁN HÀNG</h3>
                        <p className="italic text-xs text-slate-600">(Ký và ghi rõ họ tên)</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
