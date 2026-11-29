'use client';

import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/utils';
import { Search, X, FileSpreadsheet, ArrowUpRight } from 'lucide-react';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';

export interface StatementRow {
    id: string;
    date: string;
    code: string;
    description: string;
    incurred: number;
    paid: number;
    balance: number;
    url?: string;
    badge: 'HĐ' | 'TT';
    badgeColor: string;
}

interface StatementClientProps {
    customerName: string;
    from: string;
    to: string;
    openingBalance: number;
    totalIncurred: number;
    totalPaid: number;
    closingBalance: number;
    ledger: StatementRow[];
}

export default function StatementClient({
    customerName,
    from,
    to,
    openingBalance,
    totalIncurred,
    totalPaid,
    closingBalance,
    ledger,
}: StatementClientProps) {
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState<'ALL' | 'HĐ' | 'TT'>('ALL');

    const filteredLedger = useMemo(() => {
        return ledger.filter((tx) => {
            if (typeFilter !== 'ALL' && tx.badge !== typeFilter) return false;
            if (search.trim()) {
                const q = search.toLowerCase().trim();
                const matchCode = tx.code.toLowerCase().includes(q);
                const matchDesc = tx.description.toLowerCase().includes(q);
                if (!matchCode && !matchDesc) return false;
            }
            return true;
        });
    }, [ledger, typeFilter, search]);

    const pagination = usePortalPagination(filteredLedger, 20);

    const handleExportCSV = () => {
        const headers = ['Ngày CT,Số CT,Loại,Diễn Giải,Phát Sinh (Nợ),Thanh Toán (Có),Số Dư Nợ'];
        const rows = [
            `"","","","SỐ DƯ ĐẦU KỲ","","","${openingBalance}"`,
            ...filteredLedger.map((tx) =>
                `"${new Date(tx.date).toLocaleDateString('vi-VN')}","${tx.code}","${tx.badge}","${tx.description.replace(/"/g, '""')}","${tx.incurred}","${tx.paid}","${tx.balance}"`
            ),
            `"","","","TỔNG CỘNG PHÁT SINH & DƯ NỢ CUỐI KỲ","${totalIncurred}","${totalPaid}","${closingBalance}"`,
        ];
        const csv = '\uFEFF' + [headers, ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Sao_Ke_Cong_No_${customerName.replace(/\s+/g, '_')}_${from}_${to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div id="portal-statement-print-area" className="space-y-5 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm print:border-none print:shadow-none print:p-0">
            {/* Single Clean Print Header (Fixed duplicate header bug!) */}
            <div className="hidden print:block text-center mb-6">
                <h1 className="font-bold uppercase tracking-wide text-slate-900 mb-2" style={{ fontSize: '20pt', color: '#0f172a' }}>
                    SAO KÊ CÔNG NỢ KHÁCH HÀNG
                </h1>
                <p className="font-bold text-slate-900 mb-1" style={{ fontSize: '13pt' }}>
                    Tên khách hàng: {customerName.toUpperCase()}
                </p>
                <p className="italic text-slate-600" style={{ fontSize: '11pt' }}>
                    Từ {new Date(from).toLocaleDateString('vi-VN')} đến {new Date(to).toLocaleDateString('vi-VN')}
                </p>
            </div>

            {/* Print Only Summary Table */}
            <table className="hidden print:table w-full border-collapse border border-slate-800 text-sm mb-6" style={{ fontSize: '10.5pt' }}>
                <thead>
                    <tr className="bg-slate-50">
                        <th className="border border-slate-800 p-3 text-left uppercase font-bold w-1/4">Số dư đầu kỳ</th>
                        <th className="border border-slate-800 p-3 text-left uppercase font-bold w-1/4">Phát sinh nợ (HĐ)</th>
                        <th className="border border-slate-800 p-3 text-left uppercase font-bold w-1/4">Thanh toán (Có)</th>
                        <th className="border border-slate-800 p-3 text-left uppercase font-bold w-1/4 bg-slate-50">Dư nợ cuối kỳ</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="border border-slate-800 p-3 font-bold text-slate-900">{formatCurrency(openingBalance)}</td>
                        <td className="border border-slate-800 p-3 font-bold text-slate-900">+{formatCurrency(totalIncurred)}</td>
                        <td className="border border-slate-800 p-3 font-bold text-slate-900">-{formatCurrency(totalPaid)}</td>
                        <td className="border border-slate-800 p-3 font-bold text-slate-900 bg-slate-50">{formatCurrency(closingBalance)}</td>
                    </tr>
                </tbody>
            </table>

            {/* Interactive Toolbar (Screen Only) */}
            <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[220px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); pagination.resetPage(); }}
                            placeholder="Tìm số chứng từ, diễn giải..."
                            className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => { setSearch(''); pagination.resetPage(); }}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-bold">
                        {[
                            { id: 'ALL' as const, label: 'Tất cả' },
                            { id: 'HĐ' as const, label: 'Hóa đơn (Nợ)' },
                            { id: 'TT' as const, label: 'Thanh toán (Có)' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => { setTypeFilter(tab.id); pagination.resetPage(); }}
                                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                    typeFilter === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <button
                    type="button"
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                    <FileSpreadsheet size={14} className="text-emerald-600" />
                    <span>Xuất Excel (CSV)</span>
                </button>
            </div>

            {/* Ledger Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden print:border-none print:rounded-none">
                <div className="overflow-x-auto print:overflow-visible">
                    <table
                        className="w-full text-left border-collapse min-w-[780px] print:min-w-0 print:w-full print:border print:border-slate-800"
                        style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                    >
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
                                <th className="px-5 py-3.5 w-28 print:border print:border-slate-800 print:p-2.5 print:text-center">Ngày CT</th>
                                <th className="px-4 py-3.5 w-40 print:border print:border-slate-800 print:p-2.5 print:text-center">Số CT</th>
                                <th className="px-4 py-3.5 print:border print:border-slate-800 print:p-2.5">Diễn giải</th>
                                <th className="px-4 py-3.5 text-right w-36 print:border print:border-slate-800 print:p-2.5">Phát sinh (Nợ)</th>
                                <th className="px-4 py-3.5 text-right w-36 print:border print:border-slate-800 print:p-2.5">Thanh toán (Có)</th>
                                <th className="px-5 py-3.5 text-right w-40 print:border print:border-slate-800 print:p-2.5">Số dư nợ</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm print:divide-y-0">
                            {/* Opening Balance Row */}
                            <tr className="bg-slate-50/70 print:bg-white">
                                <td colSpan={3} className="px-5 py-3.5 text-right font-bold text-slate-700 uppercase text-xs print:border print:border-slate-800 print:p-2.5">
                                    SỐ DƯ ĐẦU KỲ:
                                </td>
                                <td className="px-4 py-3.5 text-right text-slate-400 print:border print:border-slate-800 print:p-2.5">-</td>
                                <td className="px-4 py-3.5 text-right text-slate-400 print:border print:border-slate-800 print:p-2.5">-</td>
                                <td className="px-5 py-3.5 text-right font-bold font-mono text-slate-800 print:border print:border-slate-800 print:p-2.5">
                                    {formatCurrency(openingBalance)}
                                </td>
                            </tr>

                            {pagination.paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400 italic print:border print:border-slate-800">
                                        Không có giao dịch phát sinh phù hợp trong kỳ báo cáo.
                                    </td>
                                </tr>
                            ) : (
                                pagination.paginatedItems.map((tx) => (
                                    <tr key={tx.badge + '-' + tx.id} className="hover:bg-blue-50/40 transition-colors">
                                        <td className="px-5 py-3.5 text-slate-700 font-medium font-mono text-xs print:border print:border-slate-800 print:p-2.5 print:text-center">
                                            {new Date(tx.date).toLocaleDateString('vi-VN')}
                                        </td>
                                        <td className="px-4 py-3.5 print:border print:border-slate-800 print:p-2.5 print:text-center">
                                            <div className="flex items-center gap-2 print:hidden">
                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${tx.badgeColor}`}>
                                                    {tx.badge}
                                                </span>
                                                {tx.url ? (
                                                    <a
                                                        href={tx.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-blue-600 hover:text-blue-800 font-semibold inline-flex items-center gap-1 text-xs"
                                                    >
                                                        {tx.code}
                                                        <ArrowUpRight size={12} />
                                                    </a>
                                                ) : (
                                                    <span className="font-semibold text-slate-700 text-xs">{tx.code}</span>
                                                )}
                                            </div>
                                            <div className="hidden print:block font-bold text-xs">
                                                [{tx.badge}] {tx.code}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-700 text-xs sm:text-sm print:border print:border-slate-800 print:p-2.5">
                                            {tx.description}
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-rose-600 font-semibold font-mono text-xs sm:text-sm print:border print:border-slate-800 print:p-2.5">
                                            {tx.incurred > 0 ? formatCurrency(tx.incurred) : '-'}
                                        </td>
                                        <td className="px-4 py-3.5 text-right text-emerald-600 font-semibold font-mono text-xs sm:text-sm print:border print:border-slate-800 print:p-2.5">
                                            {tx.paid > 0 ? formatCurrency(tx.paid) : '-'}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-bold font-mono text-slate-800 text-xs sm:text-sm print:border print:border-slate-800 print:p-2.5">
                                            {formatCurrency(tx.balance)}
                                        </td>
                                    </tr>
                                ))
                            )}

                            {/* Closing Row */}
                            <tr className="bg-slate-50/90 border-t-2 border-slate-200 print:bg-white">
                                <td colSpan={3} className="px-5 py-4 text-right font-bold text-slate-800 uppercase text-xs print:border print:border-slate-800 print:p-2.5">
                                    TỔNG CỘNG PHÁT SINH & DƯ NỢ CUỐI KỲ:
                                </td>
                                <td className="px-4 py-4 text-right font-bold font-mono text-rose-600 print:border print:border-slate-800 print:p-2.5">
                                    {formatCurrency(totalIncurred)}
                                </td>
                                <td className="px-4 py-4 text-right font-bold font-mono text-emerald-600 print:border print:border-slate-800 print:p-2.5">
                                    {formatCurrency(totalPaid)}
                                </td>
                                <td className="px-5 py-4 text-right font-black font-mono text-blue-700 text-base print:border print:border-slate-800 print:p-2.5">
                                    {formatCurrency(closingBalance)}
                                </td>
                            </tr>
                        </tbody>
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
                    itemLabel="bút toán"
                    pageSizeOptions={[15, 20, 50, 100]}
                />
            </div>

            {/* Print Signatures */}
            <div className="hidden print:flex justify-between items-start mt-14 px-12">
                <div className="text-center font-serif">
                    <h3 className="font-bold text-[12pt] uppercase mb-1">XÁC NHẬN CỦA KHÁCH HÀNG</h3>
                    <p className="italic text-[10pt] text-slate-800">(Ký, đóng dấu và ghi rõ họ tên)</p>
                </div>
                <div className="text-center font-serif">
                    <h3 className="font-bold text-[12pt] uppercase mb-1">NGƯỜI LẬP SAO KÊ</h3>
                    <p className="italic text-[10pt] text-slate-800">(Ký và ghi rõ họ tên)</p>
                </div>
            </div>
        </div>
    );
}
