'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState } from 'react';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Plus, Search, Eye, Trash2, FileSpreadsheet, FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { deleteTransaction } from '../transaction-actions';
import { exportToExcel } from '@/lib/utils/export';
import { normalizeVi } from '@/lib/utils/formatters';
import { useTranslation } from '@/app/i18n/LanguageContext';

export default function TransactionsClient({ initialTransactions }: { initialTransactions: any[] }) {
    const router = useRouter();
    const { t } = useTranslation();
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    const filtered = initialTransactions.filter(tx => {
        const kw = normalizeVi(searchTerm);
        const matchSearch = !kw ||
            normalizeVi(tx.code).includes(kw) ||
            normalizeVi(tx.notes).includes(kw) ||
            normalizeVi(tx.fromWarehouse?.name).includes(kw) ||
            normalizeVi(tx.toWarehouse?.name).includes(kw) ||
            normalizeVi(tx.creator?.name).includes(kw);
        const matchType = typeFilter ? tx.type === typeFilter : true;
        const matchStatus = statusFilter ? tx.status === statusFilter : true;
        return matchSearch && matchType && matchStatus;
    });

    const { paginatedItems, paginationProps } = usePagination(filtered, 15);

    const formatDate = (d: string | Date) => {
        return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));
    };

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'IN': return { bg: '#dcfce7', text: '#16a34a', label: t('transactions.typeIn') };
            case 'OUT': return { bg: '#fee2e2', text: '#ef4444', label: t('transactions.typeOut') };
            case 'TRANSFER': return { bg: '#fef3c7', text: '#d97706', label: t('transactions.typeTransfer') };
            case 'ADJUSTMENT': return { bg: '#e0f2fe', text: '#0369a1', label: 'Điều chỉnh / Kiểm kê' };
            default: return { bg: '#f3f4f6', text: '#4b5563', label: type };
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'COMPLETED': return { bg: '#dcfce7', text: '#16a34a', label: t('transactions.statusCompleted') };
            case 'DRAFT': return { bg: '#f3f4f6', text: '#4b5563', label: t('transactions.statusDraft') };
            case 'CANCELLED': return { bg: '#fee2e2', text: '#ef4444', label: t('transactions.statusCancelled') };
            default: return { bg: '#f3f4f6', text: '#4b5563', label: status };
        }
    };

    const handleDelete = async (id: string, code: string) => {
        if (await confirmModal(t('transactions.deletePrompt').replace('{{code}}', code))) {
            try {
                await deleteTransaction(id);
                router.refresh();
            } catch (error: any) {
                toast.error(error.message || t('transactions.genericError'));
            }
        }
    };

    const handleExportExcel = () => {
        if (filtered.length === 0) {
            toast.info(t('transactions.exportNoData'));
            return;
        }
        const wsData = filtered.map((tItem: any) => ({
            [t('transactions.exportColCode')]: tItem.code,
            [t('transactions.exportColType')]: getTypeColor(tItem.type).label,
            [t('transactions.exportColStatus')]: getStatusColor(tItem.status).label,
            [t('transactions.exportColFromWarehouse')]: tItem.fromWarehouse?.name || '-',
            [t('transactions.exportColToWarehouse')]: tItem.toWarehouse?.name || '-',
            [t('transactions.exportColDate')]: formatDate(tItem.date),
            [t('transactions.exportColCreator')]: tItem.creator?.name || '-',
            [t('transactions.exportColNotes')]: tItem.notes || ''
        }));
        exportToExcel(wsData, 'Danh_Sach_Phieu_Kho');
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-4 ring-emerald-50"></span>
                        Lịch Sử Lệnh Kho
                    </h1>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                        Theo dõi và quản lý các phiếu nhập, xuất và điều chuyển kho nội bộ ({filtered.length} phiếu)
                    </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <Button 
                        variant="secondary" 
                        onClick={handleExportExcel} 
                        className="px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 shadow-none transition-all"
                    >
                        <FileSpreadsheet size={15} className="text-emerald-600" /> {t('transactions.btnExport')}
                    </Button>
                    <Button 
                        onClick={() => router.push('/inventory/transactions/new')} 
                        className="px-4 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all"
                    >
                        <Plus size={15} /> {t('transactions.btnCreate')}
                    </Button>
                </div>
            </div>

            {/* Table & Filters Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                    <div className="relative w-full sm:flex-1 sm:min-w-[240px] sm:max-w-sm">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Tìm mã phiếu, tên kho, ghi chú, người tạo..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-800 placeholder:text-slate-400 font-medium"
                        />
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="w-full sm:w-auto px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-700 font-medium"
                        >
                            <option value="">{t('transactions.filterTypeAll')}</option>
                            <option value="IN">{t('transactions.filterTypeIn')}</option>
                            <option value="OUT">{t('transactions.filterTypeOut')}</option>
                            <option value="TRANSFER">{t('transactions.filterTypeTransfer')}</option>
                            <option value="ADJUSTMENT">Điều chỉnh / Kiểm kê</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full sm:w-auto px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-700 font-medium"
                        >
                            <option value="">{t('transactions.filterStatusAll')}</option>
                            <option value="DRAFT">{t('transactions.filterStatusDraft')}</option>
                            <option value="COMPLETED">{t('transactions.filterStatusCompleted')}</option>
                            <option value="CANCELLED">Đã hủy</option>
                        </select>
                    </div>
                </div>

                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                    {paginatedItems.map((tx) => {
                        const typeObj = getTypeColor(tx.type);
                        const statusObj = getStatusColor(tx.status);
                        const isCancelled = tx.status === 'CANCELLED';

                        let statusBadge = 'bg-slate-100 text-slate-700 border border-slate-200';
                        if (tx.status === 'COMPLETED') {
                            statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                        } else if (tx.status === 'DRAFT') {
                            statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                        } else if (tx.status === 'CANCELLED') {
                            statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                        }

                        return (
                            <div
                                key={`m-${tx.id}`}
                                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                    isCancelled ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            onClick={() => router.push(`/inventory/transactions/${tx.id}`)}
                                            className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                        >
                                            <FileText size={13} className="text-slate-400 shrink-0" />
                                            <span className="truncate">{tx.code}</span>
                                        </button>
                                        <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                            {tx.notes || (tx.creator?.name ? `Người tạo: ${tx.creator.name}` : typeObj.label)}
                                        </p>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                        {statusObj.label}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                    <div className="min-w-0">
                                        <span className="text-slate-400 block">Loại phiếu</span>
                                        <span className="font-bold block truncate" style={{ color: typeObj.text }}>
                                            {typeObj.label}
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <span className="text-slate-400 block">Kho xuất</span>
                                        <span className="font-semibold text-slate-800 block truncate">
                                            {tx.fromWarehouse?.name || '-'}
                                        </span>
                                    </div>
                                    <div className="text-right min-w-0">
                                        <span className="text-slate-400 block">Kho nhập</span>
                                        <span className="font-semibold text-slate-800 block truncate">
                                            {tx.toWarehouse?.name || '-'}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                    <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                        {formatDate(tx.date)}
                                        {tx.creator?.name ? ` • ${tx.creator.name}` : ''}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                        <button
                                            type="button"
                                            onClick={() => router.push(`/inventory/transactions/${tx.id}`)}
                                            className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                        >
                                            Chi tiết
                                        </button>
                                        {tx.status !== 'COMPLETED' && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(tx.id, tx.code)}
                                                className="px-2 py-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 font-semibold cursor-pointer inline-flex items-center"
                                                title={t('transactions.tooltipDelete')}
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {paginatedItems.length === 0 && (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                            <FileText size={24} className="mx-auto text-slate-400 mb-2" />
                            <p className="font-semibold text-slate-700 text-xs">{t('transactions.noTransactions')}</p>
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                    <Table>
                        <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colCode')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colType')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colStatus')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colFromWarehouse')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colToWarehouse')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colDate')}</th>
                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">{t('transactions.colCreator')}</th>
                                <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[100px]">{t('transactions.colActions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.length > 0 ? paginatedItems.map((tx) => {
                                const typeObj = getTypeColor(tx.type);
                                const statusObj = getStatusColor(tx.status);

                                return (
                                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                                        <td className="px-4 py-3 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer" onClick={() => router.push(`/inventory/transactions/${tx.id}`)}>
                                            {tx.code}
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold" style={{ backgroundColor: typeObj.bg, color: typeObj.text }}>
                                                {typeObj.label}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold" style={{ backgroundColor: statusObj.bg, color: statusObj.text }}>
                                                {statusObj.label}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-xs font-medium text-slate-700">{tx.fromWarehouse?.name || '-'}</td>
                                        <td className="px-4 py-3 text-xs font-medium text-slate-700">{tx.toWarehouse?.name || '-'}</td>
                                        <td className="px-4 py-3 text-xs text-slate-500 font-medium">{formatDate(tx.date)}</td>
                                        <td className="px-4 py-3 text-xs font-medium text-slate-700">{tx.creator?.name || '-'}</td>
                                        <td className="px-4 py-3 text-xs text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button 
                                                    onClick={() => router.push(`/inventory/transactions/${tx.id}`)} 
                                                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" 
                                                    title={t('transactions.tooltipView')}
                                                >
                                                    <Eye size={16} />
                                                </button>
                                                <button 
                                                    onClick={() => handleDelete(tx.id, tx.code)} 
                                                    disabled={tx.status === 'COMPLETED'} 
                                                    className={`p-1.5 rounded-lg transition-colors ${tx.status === 'COMPLETED' ? 'text-slate-200 cursor-not-allowed' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'}`}
                                                    title={t('transactions.tooltipDelete')}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr>
                                    <td colSpan={8} className="text-center py-12 text-xs font-medium text-slate-400">
                                        {t('transactions.noTransactions')}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </Table>
                </div>
                <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>
        </div>
    );
}
