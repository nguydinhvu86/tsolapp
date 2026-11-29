'use client'

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect, useMemo } from 'react';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Modal } from '@/app/components/ui/Modal';
import {
    BookOpen,
    Plus,
    RefreshCw,
    Scale,
    CheckCircle2,
    AlertCircle,
    FileSpreadsheet,
    Layers,
    Trash2,
    Search,
    Sparkles
} from 'lucide-react';
import { fetchGeneralLedgerData, createManualJournalEntry, syncLedgerFromOperations } from './actions';
import { formatMoney, formatDate, normalizeVi } from '@/lib/utils/formatters';
import { exportToExcel } from '@/lib/utils/export';

const ACCOUNT_TYPE_LABELS: Record<string, { label: string; badge: string }> = {
    ASSET: { label: 'Tài sản', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    LIABILITY: { label: 'Nợ phải trả', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
    EQUITY: { label: 'Vốn chủ sở hữu', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
    REVENUE: { label: 'Doanh thu', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
    EXPENSE: { label: 'Chi phí', badge: 'bg-slate-100 text-slate-700 border-slate-200' }
};

const REF_TYPE_LABELS: Record<string, string> = {
    SALES_INVOICE: 'Hóa đơn bán hàng',
    SALES_PAYMENT: 'Thu tiền khách hàng',
    PURCHASE_BILL: 'Hóa đơn mua hàng',
    PURCHASE_PAYMENT: 'Chi trả nhà cung cấp',
    EXPENSE: 'Phiếu chi phí',
    CASH_TRANSACTION: 'Sổ quỹ',
    MANUAL: 'Bút toán thủ công'
};

export default function GeneralLedgerClient() {
    const [entries, setEntries] = useState<any[]>([]);
    const [totalEntries, setTotalEntries] = useState<number>(0);
    const [accounts, setAccounts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [activeTab, setActiveTab] = useState<'journal' | 'coa'>('journal');

    // Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [refTypeFilter, setRefTypeFilter] = useState('ALL');
    const [accountFilter, setAccountFilter] = useState('ALL');

    // Create Entry Modal
    const [showModal, setShowModal] = useState(false);
    const [description, setDescription] = useState('');
    const [lines, setLines] = useState<Array<{ accountCode: string; debitAmount: number; creditAmount: number; description?: string }>>([
        { accountCode: '111', debitAmount: 0, creditAmount: 0, description: '' },
        { accountCode: '511', debitAmount: 0, creditAmount: 0, description: '' }
    ]);
    const [saving, setSaving] = useState(false);

    const loadData = async () => {
        setLoading(true);
        const res = await fetchGeneralLedgerData();
        if (res.success) {
            setEntries(res.entries || []);
            setTotalEntries(res.totalEntries || (res.entries?.length || 0));
            setAccounts(res.accounts || []);
        } else if (res.error) {
            toast.error(res.error);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleSyncOperations = async () => {
        setSyncing(true);
        const res = await syncLedgerFromOperations();
        setSyncing(false);
        if (res.success) {
            toast.success(
                res.postedCount && res.postedCount > 0
                    ? `Đã đồng bộ bổ sung ${res.postedCount} bút toán chứng từ vào Sổ Cái.`
                    : 'Toàn bộ chứng từ phát sinh đã được hạch toán đầy đủ.'
            );
            await loadData();
        } else {
            toast.error(res.error || 'Lỗi khi đồng bộ chứng từ');
        }
    };

    const filteredEntries = useMemo(() => {
        const kw = normalizeVi(searchQuery);
        return entries.filter((entry) => {
            if (refTypeFilter !== 'ALL' && (entry.refType || 'MANUAL') !== refTypeFilter) return false;
            if (accountFilter !== 'ALL' && !(entry.lines || []).some((l: any) => l.accountCode === accountFilter)) return false;
            if (!kw) return true;
            return (
                normalizeVi(entry.entryNumber).includes(kw) ||
                normalizeVi(entry.description).includes(kw) ||
                (entry.lines || []).some((l: any) =>
                    normalizeVi(l.accountCode).includes(kw) || normalizeVi(l.description).includes(kw)
                )
            );
        });
    }, [entries, searchQuery, refTypeFilter, accountFilter]);

    const filteredAccounts = useMemo(() => {
        const kw = normalizeVi(searchQuery);
        if (!kw) return accounts;
        return accounts.filter((a) => normalizeVi(a.code).includes(kw) || normalizeVi(a.name).includes(kw));
    }, [accounts, searchQuery]);

    const entriesPag = usePagination(filteredEntries, 15, { scrollToTop: false });
    const accountsPag = usePagination(filteredAccounts, 20, { scrollToTop: false });

    const addLineRow = () => {
        setLines([...lines, { accountCode: '111', debitAmount: 0, creditAmount: 0, description: '' }]);
    };

    const removeLineRow = (index: number) => {
        if (lines.length <= 2) {
            toast.info('Bút toán kép cần tối thiểu 2 dòng (Nợ / Có)');
            return;
        }
        setLines(lines.filter((_, i) => i !== index));
    };

    const handleLineChange = (index: number, field: string, val: any) => {
        const updated = [...lines];
        (updated[index] as any)[field] = val;
        setLines(updated);
    };

    const totalDebit = lines.reduce((s, l) => s + (Number(l.debitAmount) || 0), 0);
    const totalCredit = lines.reduce((s, l) => s + (Number(l.creditAmount) || 0), 0);
    const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;

    const handleCreateEntry = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!description.trim()) {
            toast.warning('Vui lòng nhập diễn giải bút toán');
            return;
        }
        if (!isBalanced) {
            toast.warning(`Bút toán chưa cân đối! Tổng Nợ (${formatMoney(totalDebit)}) phải bằng Tổng Có (${formatMoney(totalCredit)})`);
            return;
        }

        setSaving(true);
        const res = await createManualJournalEntry({
            description,
            lines: lines.map(l => ({
                accountCode: l.accountCode,
                debitAmount: Number(l.debitAmount) || 0,
                creditAmount: Number(l.creditAmount) || 0,
                description: l.description || description
            }))
        });
        setSaving(false);

        if (res.success) {
            toast.success('Đã ghi nhận bút toán vào Sổ Cái');
            setShowModal(false);
            setDescription('');
            setLines([
                { accountCode: '111', debitAmount: 0, creditAmount: 0, description: '' },
                { accountCode: '511', debitAmount: 0, creditAmount: 0, description: '' }
            ]);
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi tạo bút toán');
        }
    };

    const handleExportExcel = () => {
        if (activeTab === 'coa') {
            if (filteredAccounts.length === 0) {
                toast.info('Không có tài khoản để xuất');
                return;
            }
            exportToExcel(
                filteredAccounts.map((acc) => ({
                    'Số hiệu TK': acc.code,
                    'Tên tài khoản': acc.name,
                    'Phân loại': ACCOUNT_TYPE_LABELS[acc.type]?.label || acc.type,
                    'Số dư hiện tại (VNĐ)': acc.balance || 0
                })),
                'He_Thong_Tai_Khoan_VAS'
            );
            return;
        }

        if (filteredEntries.length === 0) {
            toast.info('Không có bút toán để xuất');
            return;
        }
        const flatRows: any[] = [];
        filteredEntries.forEach((entry) => {
            (entry.lines || []).forEach((line: any) => {
                flatRows.push({
                    'Số chứng từ': entry.entryNumber,
                    'Ngày ghi sổ': formatDate(entry.date),
                    'Nguồn nghiệp vụ': REF_TYPE_LABELS[entry.refType || 'MANUAL'] || entry.refType,
                    'Trạng thái': entry.status === 'POSTED' ? 'Đã ghi sổ' : 'Đã hủy',
                    'Tài khoản': `TK ${line.accountCode}`,
                    'Diễn giải': line.description || entry.description,
                    'Phát sinh Nợ': line.debitAmount || 0,
                    'Phát sinh Có': line.creditAmount || 0
                });
            });
        });
        exportToExcel(flatRows, 'So_Nhat_Ky_Chung_VAS');
    };

    const isFormDirty = Boolean(description.trim()) || lines.some((l) => l.debitAmount > 0 || l.creditAmount > 0 || Boolean(l.description?.trim()));

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2 text-emerald-600 font-bold text-xs uppercase tracking-wider mb-1">
                        <Scale className="w-4 h-4" />
                        <span>Kế Toán Chuẩn Mực (VAS TT200/133)</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                        Sổ Cái &amp; Hệ Thống Tài Khoản
                    </h1>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
                        Bút toán kép (Nợ = Có) tự động từ Bán hàng, Mua hàng, Thu/Chi &amp; hạch toán thủ công ({totalEntries} bút toán).
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={handleSyncOperations}
                        disabled={syncing}
                        className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                        title="Đồng bộ bù các Hóa đơn/Phiếu thu/Chi chưa lên Sổ Cái"
                    >
                        <Sparkles className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        <span>{syncing ? 'Đang đồng bộ...' : 'Đồng Bộ Chứng Từ'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Xuất Excel</span>
                    </button>
                    <button
                        type="button"
                        onClick={loadData}
                        className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Làm mới</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowModal(true)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Tạo Bút Toán Mới</span>
                    </button>
                </div>
            </div>

            {/* Tabs & Filters */}
            <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('journal')}
                        className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                            activeTab === 'journal'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        <BookOpen className="w-4 h-4" />
                        Sổ Nhật Ký Chung ({filteredEntries.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('coa')}
                        className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                            activeTab === 'coa'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        <Layers className="w-4 h-4" />
                        Hệ Thống Tài Khoản ({filteredAccounts.length})
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Tìm số CT, TK, diễn giải..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                        />
                    </div>
                    {activeTab === 'journal' && (
                        <>
                            <select
                                value={refTypeFilter}
                                onChange={(e) => setRefTypeFilter(e.target.value)}
                                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:border-emerald-500"
                            >
                                <option value="ALL">Tất cả nguồn</option>
                                {Object.entries(REF_TYPE_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>{v}</option>
                                ))}
                            </select>
                            <select
                                value={accountFilter}
                                onChange={(e) => setAccountFilter(e.target.value)}
                                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:border-emerald-500"
                            >
                                <option value="ALL">Tất cả Tài khoản</option>
                                {accounts.map((acc) => (
                                    <option key={acc.code} value={acc.code}>TK {acc.code} - {acc.name}</option>
                                ))}
                            </select>
                        </>
                    )}
                </div>
            </div>

            {/* Tab 1: Journal Entries */}
            {activeTab === 'journal' && (
                <div className="space-y-4">
                    {filteredEntries.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
                            <BookOpen className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                            <p className="font-semibold text-base">Chưa có bút toán nhật ký phù hợp</p>
                            <p className="text-sm mt-1">Bấm &quot;Đồng Bộ Chứng Từ&quot; hoặc &quot;Tạo Bút Toán Mới&quot; để ghi sổ hạch toán.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {entriesPag.paginatedItems.map((entry) => (
                                <div key={entry.id} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg text-xs">
                                                {entry.entryNumber}
                                            </span>
                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                                {REF_TYPE_LABELS[entry.refType || 'MANUAL'] || entry.refType}
                                            </span>
                                            <span className="font-semibold text-slate-900 text-sm">
                                                {entry.description}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 text-xs text-slate-500 shrink-0">
                                            <span>{formatDate(entry.date)}</span>
                                            <span className={`px-2.5 py-0.5 rounded-full font-semibold ${
                                                entry.status === 'POSTED'
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : 'bg-rose-100 text-rose-700'
                                            }`}>
                                                {entry.status === 'POSTED' ? 'Đã ghi sổ' : 'Đã hủy'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Lines Table */}
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm">
                                            <thead>
                                                <tr className="text-xs text-slate-400 uppercase font-medium">
                                                    <th className="py-2 px-3">Tài Khoản</th>
                                                    <th className="py-2 px-3">Diễn Giải Dòng</th>
                                                    <th className="py-2 px-3 text-right">Nợ (Debit)</th>
                                                    <th className="py-2 px-3 text-right">Có (Credit)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {entry.lines.map((line: any) => (
                                                    <tr key={line.id} className="border-t border-slate-50">
                                                        <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                                                            TK {line.accountCode}
                                                        </td>
                                                        <td className="py-2 px-3 text-slate-600">
                                                            {line.description || '-'}
                                                        </td>
                                                        <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-600 whitespace-nowrap">
                                                            {line.debitAmount > 0 ? formatMoney(line.debitAmount) : '-'}
                                                        </td>
                                                        <td className="py-2 px-3 text-right font-mono font-semibold text-blue-600 whitespace-nowrap">
                                                            {line.creditAmount > 0 ? formatMoney(line.creditAmount) : '-'}
                                                        </td>
                                                    </tr>
                                                ))}
                                                <tr className="border-t-2 border-slate-200 font-bold bg-slate-50/50">
                                                    <td colSpan={2} className="py-2 px-3 text-slate-700">Tổng Cộng Bút Toán (Cân Đối)</td>
                                                    <td className="py-2 px-3 text-right font-mono text-emerald-600 whitespace-nowrap">{formatMoney(entry.totalDebit)}</td>
                                                    <td className="py-2 px-3 text-right font-mono text-blue-600 whitespace-nowrap">{formatMoney(entry.totalCredit)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ))}
                            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                <Pagination {...entriesPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Tab 2: Chart of Accounts */}
            {activeTab === 'coa' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold">
                                    <th className="py-3 px-4">Số Hiệu TK</th>
                                    <th className="py-3 px-4">Tên Tài Khoản</th>
                                    <th className="py-3 px-4">Loại Tài Khoản</th>
                                    <th className="py-3 px-4 text-right">Số Dư Hiện Tại</th>
                                </tr>
                            </thead>
                            <tbody>
                                {accountsPag.paginatedItems.map((acc) => {
                                    const typeMeta = ACCOUNT_TYPE_LABELS[acc.type] || { label: acc.type, badge: 'bg-slate-100 text-slate-600 border-slate-200' };
                                    return (
                                        <tr key={acc.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                                            <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                                                {acc.code}
                                            </td>
                                            <td className="py-3 px-4 font-medium text-slate-800">
                                                {acc.name}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${typeMeta.badge}`}>
                                                    {typeMeta.label}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                                                {formatMoney(acc.balance)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <Pagination {...accountsPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            )}

            {/* Create Journal Entry Modal */}
            <Modal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                confirmBeforeClose={isFormDirty}
                title={
                    <span className="flex items-center gap-2">
                        <Plus className="w-4 h-4 text-emerald-600" /> Tạo Bút Toán Kép Mới (VAS)
                    </span>
                }
                maxWidth="max-w-2xl"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => setShowModal(false)}
                            className="h-9 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold text-xs cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            form="glEntryForm"
                            disabled={saving || !isBalanced}
                            className="h-9 px-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-xs shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                            {saving ? 'Đang hạch toán...' : 'Ghi Sổ Nhật Ký'}
                        </button>
                    </div>
                }
            >
                <form id="glEntryForm" onSubmit={handleCreateEntry} className="space-y-4 text-sm">
                    <div>
                        <label className="block font-medium text-slate-700 mb-1">
                            Diễn giải nghiệp vụ phát sinh <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="VD: Rút tiền gửi ngân hàng nhập quỹ tiền mặt..."
                            required
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                        />
                    </div>

                    <div className="space-y-3">
                        <div className="flex justify-between items-center">
                            <label className="font-semibold text-slate-700">Các Dòng Hạch Toán (Nợ / Có)</label>
                            <button
                                type="button"
                                onClick={addLineRow}
                                className="text-xs text-emerald-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" /> Thêm dòng
                            </button>
                        </div>

                        {lines.map((line, idx) => (
                            <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-4">
                                    <select
                                        value={line.accountCode}
                                        onChange={(e) => handleLineChange(idx, 'accountCode', e.target.value)}
                                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                                    >
                                        {accounts.map(acc => (
                                            <option key={acc.code} value={acc.code}>{acc.code} - {acc.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="sm:col-span-3">
                                    <input
                                        type="number"
                                        min="0"
                                        placeholder="Nợ (Debit)"
                                        value={line.debitAmount || ''}
                                        onChange={(e) => handleLineChange(idx, 'debitAmount', parseFloat(e.target.value) || 0)}
                                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-emerald-600"
                                    />
                                </div>

                                <div className="sm:col-span-3">
                                    <input
                                        type="number"
                                        min="0"
                                        placeholder="Có (Credit)"
                                        value={line.creditAmount || ''}
                                        onChange={(e) => handleLineChange(idx, 'creditAmount', parseFloat(e.target.value) || 0)}
                                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-blue-600"
                                    />
                                </div>

                                <div className="sm:col-span-2 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => removeLineRow(idx)}
                                        className="text-rose-500 p-1 hover:bg-rose-50 rounded cursor-pointer"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className={`p-4 rounded-xl border flex items-center justify-between ${
                        isBalanced
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}>
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            {isBalanced ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertCircle className="w-5 h-5 text-rose-600" />}
                            <span>{isBalanced ? 'Bút toán đã cân đối hoàn hảo' : 'Bút toán chưa cân đối!'}</span>
                        </div>
                        <div className="text-right text-xs font-mono">
                            <div>Tổng Nợ: <span className="font-bold">{formatMoney(totalDebit)}</span></div>
                            <div>Tổng Có: <span className="font-bold">{formatMoney(totalCredit)}</span></div>
                        </div>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
