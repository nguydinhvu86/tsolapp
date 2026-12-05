'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    PieChart,
    Pie,
    Cell,
    Legend,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    CustomerGroupAndReferralReport,
    ReferrerReportRow,
    getCustomerGroupAndReferralReport,
    createCommissionPayout,
    deleteCommissionPayout,
} from './referral-actions';
import { REFERRER_TYPE_META } from './CustomerReferrerManagerModal';
import { Modal } from '@/app/components/ui/Modal';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { useToast } from '@/app/components/providers/ToastProvider';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import {
    Users,
    BadgeDollarSign,
    HandCoins,
    Wallet,
    Calendar,
    RefreshCw,
    Download,
    ChevronDown,
    ChevronRight,
    Landmark,
    Copy,
    CheckCircle2,
    FolderKanban,
    History,
    Trash2,
    Search,
    Filter,
    ExternalLink,
    Loader2,
    Plus,
    FileSpreadsheet,
} from 'lucide-react';

type PeriodPreset = 'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_QUARTER' | 'THIS_YEAR' | 'CUSTOM';

function toYmd(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getPresetRange(preset: PeriodPreset): { from: string; to: string } {
    const now = new Date();
    if (preset === 'THIS_MONTH') {
        return {
            from: toYmd(new Date(now.getFullYear(), now.getMonth(), 1)),
            to: toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
        };
    }
    if (preset === 'LAST_MONTH') {
        return {
            from: toYmd(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
            to: toYmd(new Date(now.getFullYear(), now.getMonth(), 0)),
        };
    }
    if (preset === 'THIS_QUARTER') {
        const qStart = Math.floor(now.getMonth() / 3) * 3;
        return {
            from: toYmd(new Date(now.getFullYear(), qStart, 1)),
            to: toYmd(new Date(now.getFullYear(), qStart + 3, 0)),
        };
    }
    if (preset === 'THIS_YEAR') {
        return {
            from: toYmd(new Date(now.getFullYear(), 0, 1)),
            to: toYmd(new Date(now.getFullYear(), 11, 31)),
        };
    }
    return { from: '', to: '' };
}

function escapeCsvCell(val: unknown): string {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
    const bom = '\uFEFF';
    const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

interface CustomerReferralReportViewProps {
    canEdit: boolean;
    canDelete: boolean;
    onJumpToListWithFilter: (filter: { groupId?: string; referrerId?: string }) => void;
    onOpenGroupManager: () => void;
    onOpenReferrerManager: () => void;
}

export function CustomerReferralReportView({
    canEdit,
    canDelete,
    onJumpToListWithFilter,
    onOpenGroupManager,
    onOpenReferrerManager,
}: CustomerReferralReportViewProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const [preset, setPreset] = useState<PeriodPreset>('ALL');
    const [dateFrom, setDateFrom] = useState<string>('');
    const [dateTo, setDateTo] = useState<string>('');
    const [subTab, setSubTab] = useState<'referrers' | 'groups' | 'payouts'>('referrers');
    const [report, setReport] = useState<CustomerGroupAndReferralReport | null>(null);
    const [loading, setLoading] = useState(true);

    // Table states
    const [searchRef, setSearchRef] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>('ALL');
    const [expandedReferrerId, setExpandedReferrerId] = useState<string | null>(null);
    const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null);
    const [payoutFilterRefId, setPayoutFilterRefId] = useState<string>('ALL');

    // Payout modal state
    const [payoutTarget, setPayoutTarget] = useState<ReferrerReportRow | null>(null);
    const [payoutAmount, setPayoutAmount] = useState('');
    const [payoutMethod, setPayoutMethod] = useState<'BANK_TRANSFER' | 'CASH'>('BANK_TRANSFER');
    const [payoutDate, setPayoutDate] = useState(toYmd(new Date()));
    const [payoutRef, setPayoutRef] = useState('');
    const [payoutNotes, setPayoutNotes] = useState('');
    const [submittingPayout, setSubmittingPayout] = useState(false);

    const loadReport = useCallback(async (fromVal: string, toVal: string) => {
        setLoading(true);
        try {
            const data = await getCustomerGroupAndReferralReport({
                dateFrom: fromVal || null,
                dateTo: toVal || null,
            });
            setReport(data);
        } catch (err: any) {
            toast.error(err.message || 'Không thể tải báo cáo nhóm & hoa hồng');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        loadReport(dateFrom, dateTo);
    }, [dateFrom, dateTo, loadReport]);

    const handleSelectPreset = (nextPreset: PeriodPreset) => {
        setPreset(nextPreset);
        if (nextPreset !== 'CUSTOM') {
            const range = getPresetRange(nextPreset);
            setDateFrom(range.from);
            setDateTo(range.to);
        }
    };

    const filteredReferrers = useMemo(() => {
        if (!report) return [];
        const q = searchRef.trim().toLowerCase();
        return report.referrerRows.filter((r) => {
            if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
            if (!q) return true;
            return (
                r.name.toLowerCase().includes(q) ||
                (r.code && r.code.toLowerCase().includes(q)) ||
                (r.phone && r.phone.toLowerCase().includes(q)) ||
                (r.company && r.company.toLowerCase().includes(q))
            );
        });
    }, [report, searchRef, typeFilter]);

    const topReferrersChartData = useMemo(() => {
        return filteredReferrers
            .filter((r) => r.totalRevenue > 0 || r.estimatedCommission > 0)
            .slice(0, 8)
            .map((r) => ({
                name: r.name.length > 16 ? r.name.slice(0, 15) + '…' : r.name,
                fullName: r.name,
                revenue: r.totalRevenue,
                paid: r.totalPaid,
                commission: r.estimatedCommission,
            }));
    }, [filteredReferrers]);

    const filteredPayouts = useMemo(() => {
        if (!report) return [];
        if (payoutFilterRefId === 'ALL') return report.payouts;
        return report.payouts.filter((p) => p.referrerId === payoutFilterRefId);
    }, [report, payoutFilterRefId]);

    const openPayoutModal = (row: ReferrerReportRow) => {
        setPayoutTarget(row);
        const suggested = row.remainingCommission > 0 ? row.remainingCommission : row.estimatedCommission;
        setPayoutAmount(suggested > 0 ? String(Math.round(suggested)) : '');
        setPayoutMethod('BANK_TRANSFER');
        setPayoutDate(toYmd(new Date()));
        setPayoutRef('');
        setPayoutNotes(
            dateFrom && dateTo
                ? `Thanh toán hoa hồng kỳ ${dateFrom} đến ${dateTo}`
                : 'Thanh toán đối soát hoa hồng giới thiệu khách hàng'
        );
    };

    const handleCreatePayout = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!payoutTarget) return;
        const amt = parseFloat(payoutAmount.replace(/,/g, '')) || 0;
        if (amt <= 0) {
            toast.error('Vui lòng nhập số tiền thanh toán hợp lệ');
            return;
        }
        setSubmittingPayout(true);
        try {
            await createCommissionPayout({
                referrerId: payoutTarget.referrerId,
                amount: amt,
                periodFrom: dateFrom || null,
                periodTo: dateTo || null,
                paymentMethod: payoutMethod,
                paidAt: payoutDate || null,
                reference: payoutRef.trim() || null,
                notes: payoutNotes.trim() || null,
            });
            toast.success(`Đã ghi nhận chi hoa hồng ${formatMoney(amt)} cho ${payoutTarget.name}`);
            setPayoutTarget(null);
            await loadReport(dateFrom, dateTo);
        } catch (err: any) {
            toast.error(err.message || 'Lỗi ghi nhận thanh toán hoa hồng');
        } finally {
            setSubmittingPayout(false);
        }
    };

    const handleDeletePayout = async (id: string, code: string) => {
        const ok = await confirm({
            title: 'Xóa phiếu chi hoa hồng?',
            message: `Bạn có chắc muốn xóa bản ghi chi trả hoa hồng ${code}? Số dư hoa hồng còn lại của CTV sẽ được tính lại tương ứng.`,
            variant: 'danger',
            confirmText: 'Xóa phiếu',
        });
        if (!ok) return;
        try {
            await deleteCommissionPayout(id);
            toast.success(`Đã xóa phiếu chi ${code}`);
            await loadReport(dateFrom, dateTo);
        } catch (err: any) {
            toast.error(err.message || 'Không thể xóa phiếu chi hoa hồng');
        }
    };

    const handleExportAllReferrersCsv = () => {
        if (!report) return;
        const periodLabel = dateFrom && dateTo ? `${dateFrom}_${dateTo}` : 'toan-thoi-gian';
        const headers = [
            'Mã CTV',
            'Tên Người Giới Thiệu / CTV',
            'Phân loại',
            'SĐT',
            'Ngân hàng',
            'Số tài khoản',
            'Chủ tài khoản',
            'Số KH giới thiệu',
            'KH có đơn',
            'Số hóa đơn',
            'Doanh số hóa đơn (VNĐ)',
            'Thực thu đã thanh toán (VNĐ)',
            'Công nợ còn lại (VNĐ)',
            'Tỷ lệ HH mặc định (%)',
            'Cơ sở tính HH',
            'Hoa hồng tạm tính (VNĐ)',
            'Đã chi trả (VNĐ)',
            'Còn phải chi (VNĐ)',
        ];
        const rows = filteredReferrers.map((r) => [
            r.code || '',
            r.name,
            REFERRER_TYPE_META[r.type]?.label || r.type,
            r.phone || '',
            r.bankName || '',
            r.bankAccount || '',
            r.bankAccountName || '',
            r.customerCount,
            r.buyingCustomerCount,
            r.invoiceCount,
            r.totalRevenue,
            r.totalPaid,
            r.totalDebt,
            r.commissionRate,
            r.commissionBasis === 'REVENUE' ? 'Doanh số hóa đơn' : 'Thực thu',
            r.estimatedCommission,
            r.totalPaidCommission,
            r.remainingCommission,
        ]);
        downloadCsvFile(`bao-cao-hoa-hong-ctv-${periodLabel}.csv`, headers, rows);
        toast.success('Đã xuất file CSV báo cáo hoa hồng CTV');
    };

    const handleExportSingleReferrerDetailCsv = (row: ReferrerReportRow) => {
        const periodLabel = dateFrom && dateTo ? `${dateFrom}_${dateTo}` : 'toan-thoi-gian';
        const headers = [
            'Người giới thiệu',
            'Mã KH',
            'Tên Khách Hàng',
            'Nhóm KH',
            'Mã Hóa Đơn',
            'Ngày Hóa Đơn',
            'Trạng thái HĐ',
            'Giá trị hóa đơn (VNĐ)',
            'Đã thanh toán (VNĐ)',
            'Cơ sở tính HH (VNĐ)',
            'Tỷ lệ HH (%)',
            'Tiền hoa hồng (VNĐ)',
        ];
        const rows: (string | number)[][] = [];
        for (const c of row.customers) {
            if (c.invoices.length === 0) {
                rows.push([
                    row.name,
                    c.code || '',
                    c.name,
                    c.groupName || 'Chưa phân nhóm',
                    '(Chưa phát sinh HĐ)',
                    '',
                    '',
                    0,
                    0,
                    0,
                    c.effectiveRate,
                    0,
                ]);
            } else {
                for (const inv of c.invoices) {
                    rows.push([
                        row.name,
                        c.code || '',
                        c.name,
                        c.groupName || 'Chưa phân nhóm',
                        inv.code,
                        formatDate(inv.date),
                        inv.status,
                        inv.totalAmount,
                        inv.paidAmount,
                        inv.commissionBase,
                        c.effectiveRate,
                        inv.commissionAmount,
                    ]);
                }
            }
        }
        const safeCode = (row.code || row.name).replace(/[^a-zA-Z0-9_-]/g, '_');
        downloadCsvFile(`doi-soat-hoa-hong-${safeCode}-${periodLabel}.csv`, headers, rows);
        toast.success(`Đã xuất bảng đối soát chi tiết cho ${row.name}`);
    };

    const handleExportGroupsCsv = () => {
        if (!report) return;
        const periodLabel = dateFrom && dateTo ? `${dateFrom}_${dateTo}` : 'toan-thoi-gian';
        const headers = [
            'Mã Nhóm',
            'Tên Nhóm Khách Hàng',
            'Số lượng KH',
            'Tỷ trọng (%)',
            'Số KH có đơn',
            'Số hóa đơn',
            'Tổng Doanh số (VNĐ)',
            'Tổng Thực thu (VNĐ)',
            'Công nợ phải thu (VNĐ)',
            'Doanh số TB / KH (VNĐ)',
        ];
        const rows = report.groupRows.map((g) => [
            g.code || '',
            g.name,
            g.customerCount,
            g.sharePercent,
            g.buyingCustomerCount,
            g.invoiceCount,
            g.totalRevenue,
            g.totalPaid,
            g.totalDebt,
            g.avgRevenuePerCustomer,
        ]);
        downloadCsvFile(`bao-cao-nhom-khach-hang-${periodLabel}.csv`, headers, rows);
        toast.success('Đã xuất file CSV báo cáo theo Nhóm khách hàng');
    };

    const summary = report?.summary;

    return (
        <div className="space-y-4">
            {/* Period Filter & Action Bar */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1 inline-flex items-center gap-1">
                        <Calendar size={13} className="text-emerald-600" /> Kỳ báo cáo:
                    </span>
                    {(
                        [
                            { id: 'ALL', label: 'Toàn thời gian' },
                            { id: 'THIS_MONTH', label: 'Tháng này' },
                            { id: 'LAST_MONTH', label: 'Tháng trước' },
                            { id: 'THIS_QUARTER', label: 'Quý này' },
                            { id: 'THIS_YEAR', label: 'Năm nay' },
                            { id: 'CUSTOM', label: 'Tùy chọn' },
                        ] as { id: PeriodPreset; label: string }[]
                    ).map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectPreset(item.id)}
                            className={`h-[30px] px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                preset === item.id
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}

                    {preset === 'CUSTOM' && (
                        <div className="flex items-center gap-1.5 ml-1">
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="h-[30px] px-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                            />
                            <span className="text-xs text-slate-400">→</span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="h-[30px] px-2 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                            />
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => loadReport(dateFrom, dateTo)}
                        disabled={loading}
                        className="h-[32px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                        <span>Làm mới</span>
                    </button>

                    {subTab === 'referrers' && (
                        <button
                            type="button"
                            onClick={handleExportAllReferrersCsv}
                            disabled={!report}
                            className="h-[32px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                            <Download size={13} />
                            <span>Xuất Excel Hoa Hồng</span>
                        </button>
                    )}

                    {subTab === 'groups' && (
                        <button
                            type="button"
                            onClick={handleExportGroupsCsv}
                            disabled={!report}
                            className="h-[32px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                            <Download size={13} />
                            <span>Xuất Excel Nhóm KH</span>
                        </button>
                    )}
                </div>
            </div>

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">KH Qua Giới Thiệu</div>
                            <div className="text-xl font-extrabold text-slate-900 font-mono mt-1">
                                {summary?.referredCustomers ?? 0}
                                <span className="text-xs font-semibold text-slate-400 ml-1">
                                    / {summary?.totalCustomers ?? 0} ({summary?.referredPercent ?? 0}%)
                                </span>
                            </div>
                            <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">
                                {summary?.activeReferrers ?? 0} CTV / người giới thiệu có KH
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Users size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Doanh Số Qua CTV</div>
                            <div className="text-xl font-extrabold text-emerald-700 font-mono mt-1">
                                {formatMoney(summary?.totalReferredRevenue ?? 0)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                                Thực thu: <span className="font-bold text-slate-700 font-mono">{formatMoney(summary?.totalReferredPaid ?? 0)}</span>
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <BadgeDollarSign size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Hoa Hồng Tạm Tính</div>
                            <div className="text-xl font-extrabold text-amber-600 font-mono mt-1">
                                {formatMoney(summary?.totalEstimatedCommission ?? 0)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                                Theo chính sách % từng CTV / KH
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <HandCoins size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Còn Phải Chi Hoa Hồng</div>
                            <div className="text-xl font-extrabold text-rose-600 font-mono mt-1">
                                {formatMoney(Math.max(0, summary?.totalRemainingCommission ?? 0))}
                            </div>
                            <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                                Đã chi: <span className="font-mono">{formatMoney(summary?.totalPaidCommission ?? 0)}</span>
                            </div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                            <Wallet size={20} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Sub-tabs */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 pt-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto">
                        <button
                            type="button"
                            onClick={() => setSubTab('referrers')}
                            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                                subTab === 'referrers'
                                    ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <HandCoins size={14} />
                            <span>Báo Cáo Người Giới Thiệu &amp; Hoa Hồng ({report?.referrerRows.length ?? 0})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setSubTab('groups')}
                            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                                subTab === 'groups'
                                    ? 'border-emerald-600 text-emerald-700 bg-white rounded-t-lg'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <FolderKanban size={14} />
                            <span>Báo Cáo Theo Nhóm Khách Hàng ({report?.groupRows.length ?? 0})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setSubTab('payouts')}
                            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                                subTab === 'payouts'
                                    ? 'border-amber-600 text-amber-700 bg-white rounded-t-lg'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <History size={14} />
                            <span>Lịch Sử Chi Trả Hoa Hồng ({report?.payouts.length ?? 0})</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-2 pb-2 sm:pb-1.5">
                        {subTab === 'referrers' && (
                            <button
                                type="button"
                                onClick={onOpenReferrerManager}
                                className="h-[28px] px-2.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                                <Plus size={12} /> Quản lý CTV
                            </button>
                        )}
                        {subTab === 'groups' && (
                            <button
                                type="button"
                                onClick={onOpenGroupManager}
                                className="h-[28px] px-2.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                                <Plus size={12} /> Quản lý Nhóm KH
                            </button>
                        )}
                    </div>
                </div>

                {loading && !report ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
                        <Loader2 size={24} className="animate-spin text-emerald-600" />
                        <span className="text-xs font-medium">Đang tổng hợp doanh số &amp; hoa hồng...</span>
                    </div>
                ) : null}

                {/* TAB 1: REFERRERS & COMMISSIONS */}
                {report && subTab === 'referrers' && (
                    <div className="p-4 space-y-4">
                        {/* Chart: Top CTV Revenue & Commission */}
                        {topReferrersChartData.length > 0 && (
                            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                                <div className="flex items-center justify-between mb-2">
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-800">
                                            Biểu Đồ Doanh Số &amp; Hoa Hồng Theo Người Giới Thiệu
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                            So sánh doanh số hóa đơn, thực thu và hoa hồng tạm tính của Top CTV
                                        </p>
                                    </div>
                                </div>
                                <div className="w-full h-[230px]">
                                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={60}>
                                        <BarChart data={topReferrersChartData} margin={{ top: 10, right: 15, left: 5, bottom: 10 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} tickLine={false} />
                                            <YAxis
                                                tick={{ fontSize: 10, fill: '#64748b' }}
                                                tickLine={false}
                                                axisLine={false}
                                                tickFormatter={(v) =>
                                                    v >= 1_000_000_000
                                                        ? `${(v / 1_000_000_000).toFixed(1)} Tỷ`
                                                        : v >= 1_000_000
                                                          ? `${Math.round(v / 1_000_000)} Tr`
                                                          : `${v}`
                                                }
                                            />
                                            <Tooltip
                                                formatter={(val: any, name: any) => [
                                                    formatMoney(val),
                                                    name === 'revenue'
                                                        ? 'Doanh số HĐ'
                                                        : name === 'paid'
                                                          ? 'Thực thu'
                                                          : 'Hoa hồng tạm tính',
                                                ]}
                                                labelFormatter={(_, items) => items?.[0]?.payload?.fullName || ''}
                                                contentStyle={{ borderRadius: 8, fontSize: 11, fontWeight: 600 }}
                                            />
                                            <Legend
                                                wrapperStyle={{ fontSize: 11 }}
                                                formatter={(v) =>
                                                    v === 'revenue' ? 'Doanh số HĐ' : v === 'paid' ? 'Thực thu' : 'Hoa hồng tạm tính'
                                                }
                                            />
                                            <Bar dataKey="revenue" fill="#4f46e5" radius={[5, 5, 0, 0]} maxBarSize={32} />
                                            <Bar dataKey="paid" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={32} />
                                            <Bar dataKey="commission" fill="#f59e0b" radius={[5, 5, 0, 0]} maxBarSize={32} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        )}

                        {/* Search & Filter */}
                        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                            <div className="flex items-center gap-2 flex-1">
                                <div className="relative w-full sm:w-[300px]">
                                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={searchRef}
                                        onChange={(e) => setSearchRef(e.target.value)}
                                        placeholder="Tìm tên CTV, mã, SĐT..."
                                        className="w-full h-[34px] pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                    />
                                </div>
                                <select
                                    value={typeFilter}
                                    onChange={(e) => setTypeFilter(e.target.value)}
                                    className="h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                >
                                    <option value="ALL">Tất cả phân loại</option>
                                    <option value="COLLABORATOR">Cộng tác viên (CTV)</option>
                                    <option value="ACQUAINTANCE">Người quen / KH cũ</option>
                                    <option value="PARTNER">Đối tác / Đại lý</option>
                                    <option value="STAFF">Nhân viên nội bộ</option>
                                </select>
                            </div>
                            <div className="text-[11px] text-slate-500">
                                Bấm vào dòng CTV để xem <strong className="text-slate-700">chi tiết từng khách hàng &amp; hóa đơn tính hoa hồng</strong>
                            </div>
                        </div>

                        {/* Referrer Commission Table */}
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full min-w-[1040px] text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                        <th className="py-2.5 px-3 w-[34px]"></th>
                                        <th className="py-2.5 px-3">Người Giới Thiệu / CTV</th>
                                        <th className="py-2.5 px-3 text-center">Số KH</th>
                                        <th className="py-2.5 px-3 text-right">Doanh Số HĐ</th>
                                        <th className="py-2.5 px-3 text-right">Thực Thu</th>
                                        <th className="py-2.5 px-3 text-center">Chính Sách HH</th>
                                        <th className="py-2.5 px-3 text-right">HH Tạm Tính</th>
                                        <th className="py-2.5 px-3 text-right">Đã Chi</th>
                                        <th className="py-2.5 px-3 text-right">Còn Phải Chi</th>
                                        <th className="py-2.5 px-3 text-right w-[190px]">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {filteredReferrers.length === 0 ? (
                                        <tr>
                                            <td colSpan={10} className="py-12 text-center text-slate-400">
                                                <p className="text-xs font-semibold text-slate-600">
                                                    Chưa có dữ liệu người giới thiệu / CTV
                                                </p>
                                                <p className="text-[11px] mt-1">
                                                    Bấm <strong>&quot;Quản lý CTV&quot;</strong> để thêm cộng tác viên hoặc người quen giới thiệu, sau đó gán vào hồ sơ khách hàng.
                                                </p>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredReferrers.map((row) => {
                                            const isExpanded = expandedReferrerId === row.referrerId;
                                            const meta = REFERRER_TYPE_META[row.type] || REFERRER_TYPE_META.COLLABORATOR;
                                            return (
                                                <React.Fragment key={row.referrerId}>
                                                    <tr
                                                        className={`transition-colors ${
                                                            isExpanded ? 'bg-indigo-50/50' : 'hover:bg-slate-50/80'
                                                        }`}
                                                    >
                                                        <td className="py-2.5 px-3 align-middle">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setExpandedReferrerId(isExpanded ? null : row.referrerId)
                                                                }
                                                                className="p-1 rounded hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                                                                title="Mở chi tiết khách hàng & hóa đơn"
                                                            >
                                                                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                            </button>
                                                        </td>
                                                        <td
                                                            className="py-2.5 px-3 align-middle cursor-pointer"
                                                            onClick={() =>
                                                                setExpandedReferrerId(isExpanded ? null : row.referrerId)
                                                            }
                                                        >
                                                            <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                                                <span>{row.name}</span>
                                                                {row.code && (
                                                                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                                                        {row.code}
                                                                    </span>
                                                                )}
                                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}>
                                                                    {meta.shortLabel}
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                                                {row.phone && <span className="font-mono">{row.phone}</span>}
                                                                {row.bankAccount && (
                                                                    <span className="inline-flex items-center gap-1 text-emerald-700 font-mono">
                                                                        <Landmark size={10} /> {row.bankName || 'NH'}: {row.bankAccount}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-center">
                                                            <span className="font-mono font-extrabold text-slate-900">{row.customerCount}</span>
                                                            <div className="text-[10px] text-slate-400">
                                                                {row.buyingCustomerCount} có đơn • {row.invoiceCount} HĐ
                                                            </div>
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-bold text-slate-800">
                                                            {formatMoney(row.totalRevenue)}
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-bold text-emerald-700">
                                                            {formatMoney(row.totalPaid)}
                                                            {row.totalDebt > 0 && (
                                                                <div className="text-[10px] font-medium text-rose-500">
                                                                    Nợ: {formatMoney(row.totalDebt)}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-center">
                                                            <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                {row.commissionRate}%
                                                            </span>
                                                            <div className="text-[10px] text-slate-500 mt-0.5">
                                                                {row.commissionBasis === 'REVENUE' ? 'Theo Doanh số' : 'Theo Thực thu'}
                                                            </div>
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-extrabold text-amber-600">
                                                            {formatMoney(row.estimatedCommission)}
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-bold text-emerald-600">
                                                            {formatMoney(row.totalPaidCommission)}
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-extrabold">
                                                            <span
                                                                className={
                                                                    row.remainingCommission > 0
                                                                        ? 'text-rose-600'
                                                                        : row.remainingCommission < 0
                                                                          ? 'text-sky-600'
                                                                          : 'text-slate-400'
                                                                }
                                                            >
                                                                {formatMoney(row.remainingCommission)}
                                                            </span>
                                                        </td>
                                                        <td className="py-2.5 px-3 align-middle text-right">
                                                            <div className="inline-flex items-center justify-end gap-1">
                                                                {canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openPayoutModal(row)}
                                                                        className="h-[28px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                                                        title="Ghi nhận thanh toán hoa hồng"
                                                                    >
                                                                        <HandCoins size={12} />
                                                                        <span>Chi HH</span>
                                                                    </button>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleExportSingleReferrerDetailCsv(row)}
                                                                    className="h-[28px] px-2 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 inline-flex items-center cursor-pointer"
                                                                    title="Xuất bảng đối soát CSV riêng cho CTV này"
                                                                >
                                                                    <FileSpreadsheet size={13} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onJumpToListWithFilter({ referrerId: row.referrerId })}
                                                                    className="h-[28px] px-2 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 inline-flex items-center cursor-pointer"
                                                                    title="Mở danh sách khách hàng của CTV này"
                                                                >
                                                                    <Filter size={13} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>

                                                    {/* EXPANDED BREAKDOWN: Customers & Invoices for this Referrer */}
                                                    {isExpanded && (
                                                        <tr className="bg-slate-50/90">
                                                            <td colSpan={10} className="p-3.5 border-t border-indigo-100">
                                                                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                                                                    <div className="px-3 py-2 bg-indigo-50/70 border-b border-indigo-100 flex items-center justify-between">
                                                                        <span className="text-[11px] font-bold text-indigo-900">
                                                                            Chi tiết {row.customers.length} khách hàng do {row.name} giới thiệu
                                                                        </span>
                                                                        <span className="text-[11px] text-indigo-700">
                                                                            Cơ sở tính: <strong>{row.commissionBasis === 'REVENUE' ? 'Tổng giá trị hóa đơn' : 'Số tiền khách đã thanh toán (Thực thu)'}</strong>
                                                                        </span>
                                                                    </div>
                                                                    {row.customers.length === 0 ? (
                                                                        <div className="p-5 text-center text-xs text-slate-400">
                                                                            Chưa có khách hàng nào được gán cho người giới thiệu này.
                                                                        </div>
                                                                    ) : (
                                                                        <table className="w-full text-left border-collapse text-xs">
                                                                            <thead>
                                                                                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                                                                                    <th className="py-2 px-3">Khách Hàng</th>
                                                                                    <th className="py-2 px-3">Nhóm</th>
                                                                                    <th className="py-2 px-3 text-center">HĐ</th>
                                                                                    <th className="py-2 px-3 text-right">Doanh Số</th>
                                                                                    <th className="py-2 px-3 text-right">Thực Thu</th>
                                                                                    <th className="py-2 px-3 text-center">% Áp Dụng</th>
                                                                                    <th className="py-2 px-3 text-right">Hoa Hồng</th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-slate-100">
                                                                                {row.customers.map((c) => {
                                                                                    const isCustOpen = expandedCustomerId === c.id;
                                                                                    return (
                                                                                        <React.Fragment key={c.id}>
                                                                                            <tr className="hover:bg-slate-50">
                                                                                                <td className="py-2 px-3">
                                                                                                    <div className="flex items-center gap-1.5">
                                                                                                        {c.invoices.length > 0 && (
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                onClick={() =>
                                                                                                                    setExpandedCustomerId(
                                                                                                                        isCustOpen ? null : c.id
                                                                                                                    )
                                                                                                                }
                                                                                                                className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                                                                                                            >
                                                                                                                {isCustOpen ? (
                                                                                                                    <ChevronDown size={13} />
                                                                                                                ) : (
                                                                                                                    <ChevronRight size={13} />
                                                                                                                )}
                                                                                                            </button>
                                                                                                        )}
                                                                                                        <Link
                                                                                                            href={`/customers/${c.id}`}
                                                                                                            className="font-bold text-slate-800 hover:text-emerald-700 inline-flex items-center gap-1"
                                                                                                        >
                                                                                                            <span>{c.name}</span>
                                                                                                            <ExternalLink size={10} className="opacity-50" />
                                                                                                        </Link>
                                                                                                        {c.code && (
                                                                                                            <span className="font-mono text-[10px] text-slate-400">
                                                                                                                ({c.code})
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    {c.referralNote && (
                                                                                                        <div className="text-[10px] text-slate-500 mt-0.5 pl-4">
                                                                                                            Ghi chú: {c.referralNote}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </td>
                                                                                                <td className="py-2 px-3">
                                                                                                    {c.groupName ? (
                                                                                                        <span
                                                                                                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full text-white"
                                                                                                            style={{ backgroundColor: c.groupColor || '#059669' }}
                                                                                                        >
                                                                                                            {c.groupName}
                                                                                                        </span>
                                                                                                    ) : (
                                                                                                        <span className="text-[10px] text-slate-400">--</span>
                                                                                                    )}
                                                                                                </td>
                                                                                                <td className="py-2 px-3 text-center font-mono text-slate-700">
                                                                                                    {c.invoiceCount}
                                                                                                </td>
                                                                                                <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">
                                                                                                    {formatMoney(c.revenue)}
                                                                                                </td>
                                                                                                <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">
                                                                                                    {formatMoney(c.paidAmount)}
                                                                                                </td>
                                                                                                <td className="py-2 px-3 text-center font-mono">
                                                                                                    <span
                                                                                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                                                            c.isCustomRate
                                                                                                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                                                                                                : 'bg-slate-100 text-slate-700'
                                                                                                        }`}
                                                                                                        title={
                                                                                                            c.isCustomRate
                                                                                                                ? 'Mức % riêng cho khách hàng này'
                                                                                                                : 'Mức % mặc định của CTV'
                                                                                                        }
                                                                                                    >
                                                                                                        {c.effectiveRate}%{c.isCustomRate ? ' *' : ''}
                                                                                                    </span>
                                                                                                </td>
                                                                                                <td className="py-2 px-3 text-right font-mono font-bold text-amber-600">
                                                                                                    {formatMoney(c.commissionAmount)}
                                                                                                </td>
                                                                                            </tr>

                                                                                            {isCustOpen && c.invoices.length > 0 && (
                                                                                                <tr className="bg-amber-50/40">
                                                                                                    <td colSpan={7} className="px-6 py-2">
                                                                                                        <div className="space-y-1">
                                                                                                            {c.invoices.map((inv) => (
                                                                                                                <div
                                                                                                                    key={inv.id}
                                                                                                                    className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded border border-amber-200/70"
                                                                                                                >
                                                                                                                    <div className="flex items-center gap-2">
                                                                                                                        <Link
                                                                                                                            href={`/sales/invoices/${inv.id}`}
                                                                                                                            className="font-mono font-bold text-indigo-700 hover:underline"
                                                                                                                        >
                                                                                                                            {inv.code}
                                                                                                                        </Link>
                                                                                                                        <span className="text-slate-400">
                                                                                                                            {formatDate(inv.date)}
                                                                                                                        </span>
                                                                                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                                                                                                            {inv.status}
                                                                                                                        </span>
                                                                                                                    </div>
                                                                                                                    <div className="flex items-center gap-4 font-mono">
                                                                                                                        <span className="text-slate-600">
                                                                                                                            HĐ: <strong>{formatMoney(inv.totalAmount)}</strong>
                                                                                                                        </span>
                                                                                                                        <span className="text-emerald-700">
                                                                                                                            Thu: <strong>{formatMoney(inv.paidAmount)}</strong>
                                                                                                                        </span>
                                                                                                                        <span className="text-amber-700 font-bold">
                                                                                                                            HH: {formatMoney(inv.commissionAmount)}
                                                                                                                        </span>
                                                                                                                    </div>
                                                                                                                </div>
                                                                                                            ))}
                                                                                                        </div>
                                                                                                    </td>
                                                                                                </tr>
                                                                                            )}
                                                                                        </React.Fragment>
                                                                                    );
                                                                                })}
                                                                            </tbody>
                                                                        </table>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </React.Fragment>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 2: CUSTOMER GROUPS REPORT */}
                {report && subTab === 'groups' && (
                    <div className="p-4 space-y-4">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* Donut: Customer Count Share */}
                            <div className="lg:col-span-5 bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                                <h4 className="text-xs font-bold text-slate-800 mb-1">Cơ Cấu Số Lượng Khách Hàng Theo Nhóm</h4>
                                <p className="text-[11px] text-slate-500 mb-2">Phân bổ tỷ trọng khách hàng trên toàn CRM</p>
                                <div className="h-[220px]">
                                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={60}>
                                        <PieChart>
                                            <Pie
                                                data={report.groupRows.filter((g) => g.customerCount > 0)}
                                                dataKey="customerCount"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={48}
                                                outerRadius={78}
                                                paddingAngle={3}
                                            >
                                                {report.groupRows
                                                    .filter((g) => g.customerCount > 0)
                                                    .map((entry) => (
                                                        <Cell key={entry.groupId} fill={entry.color} />
                                                    ))}
                                            </Pie>
                                            <Tooltip
                                                formatter={(val: any, name: any, item: any) => [
                                                    `${val} KH (${item?.payload?.sharePercent ?? 0}%)`,
                                                    name,
                                                ]}
                                                contentStyle={{ borderRadius: 8, fontSize: 11, fontWeight: 600 }}
                                            />
                                            <Legend wrapperStyle={{ fontSize: 11 }} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            {/* Bar: Revenue by Group */}
                            <div className="lg:col-span-7 bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                                <h4 className="text-xs font-bold text-slate-800 mb-1">Tổng Doanh Số &amp; Thực Thu Theo Nhóm Khách Hàng</h4>
                                <p className="text-[11px] text-slate-500 mb-2">So sánh đóng góp doanh số thực tế của từng phân khúc</p>
                                <div className="h-[220px]">
                                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={60}>
                                        <BarChart data={report.groupRows} margin={{ top: 10, right: 15, left: 5, bottom: 10 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} tickLine={false} />
                                            <YAxis
                                                tick={{ fontSize: 10, fill: '#64748b' }}
                                                tickLine={false}
                                                axisLine={false}
                                                tickFormatter={(v) =>
                                                    v >= 1_000_000_000
                                                        ? `${(v / 1_000_000_000).toFixed(1)} Tỷ`
                                                        : v >= 1_000_000
                                                          ? `${Math.round(v / 1_000_000)} Tr`
                                                          : `${v}`
                                                }
                                            />
                                            <Tooltip
                                                formatter={(val: any, name: any) => [
                                                    formatMoney(val),
                                                    name === 'totalRevenue' ? 'Doanh số HĐ' : 'Thực thu',
                                                ]}
                                                contentStyle={{ borderRadius: 8, fontSize: 11, fontWeight: 600 }}
                                            />
                                            <Legend
                                                wrapperStyle={{ fontSize: 11 }}
                                                formatter={(v) => (v === 'totalRevenue' ? 'Doanh số HĐ' : 'Thực thu')}
                                            />
                                            <Bar dataKey="totalRevenue" fill="#059669" radius={[5, 5, 0, 0]} maxBarSize={36} />
                                            <Bar dataKey="totalPaid" fill="#3b82f6" radius={[5, 5, 0, 0]} maxBarSize={36} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* Group Breakdown Table */}
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full min-w-[860px] text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                                        <th className="py-2.5 px-3.5">Nhóm Khách Hàng</th>
                                        <th className="py-2.5 px-3 text-center">Số KH</th>
                                        <th className="py-2.5 px-3 text-center">Tỷ Trọng</th>
                                        <th className="py-2.5 px-3 text-center">KH Có Đơn</th>
                                        <th className="py-2.5 px-3 text-right">Tổng Doanh Số</th>
                                        <th className="py-2.5 px-3 text-right">Thực Thu</th>
                                        <th className="py-2.5 px-3 text-right">Công Nợ</th>
                                        <th className="py-2.5 px-3 text-right">TB / KH</th>
                                        <th className="py-2.5 px-3 text-right">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {report.groupRows.map((g) => (
                                        <tr key={g.groupId} className="hover:bg-slate-50/80">
                                            <td className="py-2.5 px-3.5">
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className="w-3 h-3 rounded-full shrink-0"
                                                        style={{ backgroundColor: g.color }}
                                                    />
                                                    <div>
                                                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                                            <span>{g.name}</span>
                                                            {g.code && (
                                                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                                                                    {g.code}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {g.description && (
                                                            <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                                                                {g.description}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-mono font-extrabold text-slate-900">
                                                {g.customerCount}
                                            </td>
                                            <td className="py-2.5 px-3 text-center">
                                                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                                    {g.sharePercent}%
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                                                {g.buyingCustomerCount} <span className="text-slate-400">({g.invoiceCount} HĐ)</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                                {formatMoney(g.totalRevenue)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                                {formatMoney(g.totalPaid)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-600">
                                                {formatMoney(g.totalDebt)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                                                {formatMoney(g.avgRevenuePerCustomer)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => onJumpToListWithFilter({ groupId: g.groupId })}
                                                    className="h-[28px] px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                                >
                                                    <Filter size={11} /> Xem DS KH
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 3: PAYOUT HISTORY */}
                {report && subTab === 'payouts' && (
                    <div className="p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-700">Lọc theo CTV:</span>
                                <select
                                    value={payoutFilterRefId}
                                    onChange={(e) => setPayoutFilterRefId(e.target.value)}
                                    className="h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                                >
                                    <option value="ALL">Tất cả người nhận ({report.payouts.length} phiếu)</option>
                                    {report.referrerRows.map((r) => (
                                        <option key={r.referrerId} value={r.referrerId}>
                                            {r.name} {r.code ? `(${r.code})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="text-xs font-semibold text-slate-600">
                                Tổng đã chi:{' '}
                                <span className="font-mono font-extrabold text-emerald-700">
                                    {formatMoney(filteredPayouts.reduce((s, p) => s + p.amount, 0))}
                                </span>
                            </div>
                        </div>

                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                                        <th className="py-2.5 px-3">Mã Phiếu</th>
                                        <th className="py-2.5 px-3">Ngày Chi</th>
                                        <th className="py-2.5 px-3">Người Nhận (CTV)</th>
                                        <th className="py-2.5 px-3">Kỳ Đối Soát</th>
                                        <th className="py-2.5 px-3">Phương Thức &amp; Mã GD</th>
                                        <th className="py-2.5 px-3 text-right">Số Tiền</th>
                                        <th className="py-2.5 px-3">Ghi Chú / Người Lập</th>
                                        {canDelete && <th className="py-2.5 px-3 text-right w-[60px]">Xóa</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredPayouts.length === 0 ? (
                                        <tr>
                                            <td colSpan={canDelete ? 8 : 7} className="py-10 text-center text-slate-400">
                                                Chưa có lịch sử chi trả hoa hồng nào trong kỳ này.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredPayouts.map((p) => (
                                            <tr key={p.id} className="hover:bg-slate-50/80">
                                                <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{p.code}</td>
                                                <td className="py-2.5 px-3 font-mono text-slate-600">{formatDate(p.paidAt)}</td>
                                                <td className="py-2.5 px-3">
                                                    <div className="font-bold text-slate-900">{p.referrerName}</div>
                                                    {p.referrerCode && (
                                                        <span className="text-[10px] font-mono text-slate-400">{p.referrerCode}</span>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3 text-[11px] text-slate-600">
                                                    {p.periodFrom && p.periodTo
                                                        ? `${formatDate(p.periodFrom)} → ${formatDate(p.periodTo)}`
                                                        : 'Đối soát chung'}
                                                </td>
                                                <td className="py-2.5 px-3">
                                                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        {p.paymentMethod === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}
                                                    </span>
                                                    {p.reference && (
                                                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                                            Ref: {p.reference}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">
                                                    {formatMoney(p.amount)}
                                                </td>
                                                <td className="py-2.5 px-3 text-[11px] text-slate-600">
                                                    <div>{p.notes || '--'}</div>
                                                    {p.creatorName && (
                                                        <div className="text-[10px] text-slate-400">Lập bởi: {p.creatorName}</div>
                                                    )}
                                                </td>
                                                {canDelete && (
                                                    <td className="py-2.5 px-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeletePayout(p.id, p.code)}
                                                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                                            title="Xóa phiếu chi hoa hồng"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* MODAL: RECORD COMMISSION PAYOUT */}
            <Modal
                isOpen={!!payoutTarget}
                onClose={() => setPayoutTarget(null)}
                title={
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                            <HandCoins size={16} />
                        </div>
                        <div>
                            <div className="text-sm font-bold text-slate-900">Ghi Nhận Chi Trả Hoa Hồng</div>
                            <p className="text-[11px] font-normal text-slate-500 m-0">
                                Đối soát &amp; xác nhận thanh toán hoa hồng cho {payoutTarget?.name}
                            </p>
                        </div>
                    </div>
                }
                maxWidth="540px"
            >
                {payoutTarget && (
                    <form onSubmit={handleCreatePayout} className="space-y-3.5">
                        {/* Quick balance summary */}
                        <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                            <div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase">HH Tạm Tính</div>
                                <div className="text-xs font-extrabold font-mono text-amber-600 mt-0.5">
                                    {formatMoney(payoutTarget.estimatedCommission)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase">Đã Chi</div>
                                <div className="text-xs font-extrabold font-mono text-emerald-600 mt-0.5">
                                    {formatMoney(payoutTarget.totalPaidCommission)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase">Còn Lại</div>
                                <div className="text-xs font-extrabold font-mono text-rose-600 mt-0.5">
                                    {formatMoney(payoutTarget.remainingCommission)}
                                </div>
                            </div>
                        </div>

                        {/* Bank transfer box */}
                        {(payoutTarget.bankAccount || payoutTarget.bankName) && (
                            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2">
                                <div className="text-xs">
                                    <div className="text-[10px] font-bold text-emerald-700 uppercase flex items-center gap-1">
                                        <Landmark size={11} /> Thông tin tài khoản nhận hoa hồng
                                    </div>
                                    <div className="font-bold text-slate-900 mt-0.5">
                                        {payoutTarget.bankName || 'Ngân hàng'} —{' '}
                                        <span className="font-mono text-emerald-800">{payoutTarget.bankAccount}</span>
                                    </div>
                                    {payoutTarget.bankAccountName && (
                                        <div className="text-[11px] text-slate-600 uppercase">{payoutTarget.bankAccountName}</div>
                                    )}
                                </div>
                                {payoutTarget.bankAccount && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard.writeText(payoutTarget.bankAccount || '');
                                            toast.success('Đã sao chép STK', payoutTarget.bankAccount || '');
                                        }}
                                        className="h-[30px] px-2.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                    >
                                        <Copy size={12} /> Copy STK
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Số tiền chi trả (VNĐ) <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    required
                                    min={1}
                                    value={payoutAmount}
                                    onChange={(e) => setPayoutAmount(e.target.value)}
                                    className="w-full h-[36px] px-3 text-xs font-mono font-bold text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Ngày thanh toán</label>
                                <input
                                    type="date"
                                    value={payoutDate}
                                    onChange={(e) => setPayoutDate(e.target.value)}
                                    className="w-full h-[36px] px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Phương thức</label>
                                <select
                                    value={payoutMethod}
                                    onChange={(e) => setPayoutMethod(e.target.value as 'BANK_TRANSFER' | 'CASH')}
                                    className="w-full h-[36px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                                >
                                    <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                                    <option value="CASH">Tiền mặt</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mã giao dịch / UNC</label>
                                <input
                                    type="text"
                                    value={payoutRef}
                                    onChange={(e) => setPayoutRef(e.target.value)}
                                    placeholder="VD: FT26335..."
                                    className="w-full h-[36px] px-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung / Ghi chú đối soát</label>
                            <textarea
                                rows={2}
                                value={payoutNotes}
                                onChange={(e) => setPayoutNotes(e.target.value)}
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600 resize-none"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                            <button
                                type="button"
                                onClick={() => setPayoutTarget(null)}
                                className="h-[34px] px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                                Hủy
                            </button>
                            <button
                                type="submit"
                                disabled={submittingPayout}
                                className="h-[34px] px-4 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                {submittingPayout ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                <span>Xác nhận đã chi hoa hồng</span>
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
}
