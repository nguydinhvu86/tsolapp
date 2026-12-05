'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Receipt,
    Clock,
    CheckCircle2,
    ArrowRight,
    AlertTriangle,
    PieChart as PieIcon,
    AlertCircle,
    Check
} from 'lucide-react';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import {
    DashboardPeriodFilter,
    PeriodFilterState,
    getDefaultPeriodFilter,
    isItemInPeriod
} from './DashboardPeriodFilter';
import { ChartTooltipCard, ChartEmptyState } from './ChartPrimitives';

interface InvoiceStatusProps {
    invoices?: any[];
    periodFilter?: PeriodFilterState;
    onPeriodFilterChange?: (period: PeriodFilterState) => void;
}

export function InvoiceStatusDistributionWidget({
    invoices = [],
    periodFilter,
    onPeriodFilterChange
}: InvoiceStatusProps) {
    const [activeTab, setActiveTab] = useState<'OVERDUE' | 'DUE_SOON' | 'PAID'>('OVERDUE');
    const [internalPeriod, setInternalPeriod] = useState<PeriodFilterState>(getDefaultPeriodFilter);
    const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

    const activePeriod = periodFilter !== undefined ? periodFilter : internalPeriod;
    const handlePeriodChange = (newPeriod: PeriodFilterState) => {
        if (onPeriodFilterChange) {
            onPeriodFilterChange(newPeriod);
        } else {
            setInternalPeriod(newPeriod);
        }
    };

    const now = useMemo(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    }, []);

    const validInvoices = useMemo(() => {
        return invoices.filter(inv => {
            if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') return false;
            const invDate = inv.date || inv.createdAt;
            return isItemInPeriod(invDate, activePeriod);
        });
    }, [invoices, activePeriod]);

    const {
        overdueList,
        dueSoonList,
        paidList,
        totalOverdueDebt,
        totalDueSoonDebt,
        totalPaidAmount,
        totalInvoiceAmount,
    } = useMemo(() => {
        const overdue: any[] = [];
        const dueSoon: any[] = [];
        const paid: any[] = [];

        let overdueDebt = 0;
        let dueSoonDebt = 0;
        let paidAmt = 0;
        let totalAmt = 0;

        validInvoices.forEach(inv => {
            const tot = inv.totalAmount || 0;
            const pd = inv.paidAmount || 0;
            const remaining = Math.max(0, tot - pd);

            totalAmt += tot;
            paidAmt += pd;

            if (inv.status === 'PAID' || remaining === 0) {
                paid.push(inv);
            } else {
                if (inv.dueDate) {
                    const due = new Date(inv.dueDate);
                    due.setHours(0, 0, 0, 0);
                    if (due < now) {
                        overdue.push(inv);
                        overdueDebt += remaining;
                    } else {
                        dueSoon.push(inv);
                        dueSoonDebt += remaining;
                    }
                } else {
                    dueSoon.push(inv);
                    dueSoonDebt += remaining;
                }
            }
        });

        overdue.sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime());
        dueSoon.sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime());
        paid.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

        return {
            overdueList: overdue,
            dueSoonList: dueSoon,
            paidList: paid,
            totalOverdueDebt: overdueDebt,
            totalDueSoonDebt: dueSoonDebt,
            totalPaidAmount: paidAmt,
            totalInvoiceAmount: totalAmt,
        };
    }, [validInvoices, now]);

    const donutData = useMemo(() => {
        return [
            {
                key: 'OVERDUE' as const,
                name: 'Quá hạn thanh toán',
                value: totalOverdueDebt,
                count: overdueList.length,
                color: '#ef4444',
            },
            {
                key: 'DUE_SOON' as const,
                name: 'Trong hạn thanh toán',
                value: totalDueSoonDebt,
                count: dueSoonList.length,
                color: '#3b82f6',
            },
            {
                key: 'PAID' as const,
                name: 'Đã thu tiền (Tất toán)',
                value: totalPaidAmount,
                count: paidList.length,
                color: '#10b981',
            },
        ].filter(d => d.value > 0 || d.count > 0);
    }, [totalOverdueDebt, totalDueSoonDebt, totalPaidAmount, overdueList.length, dueSoonList.length, paidList.length]);

    const collectionRate = totalInvoiceAmount > 0 ? (totalPaidAmount / totalInvoiceAmount) * 100 : 0;

    const displayList = activeTab === 'OVERDUE'
        ? overdueList
        : activeTab === 'DUE_SOON'
        ? dueSoonList
        : paidList;

    const renderTooltip = ({ active, payload }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const item = payload[0]?.payload;
        if (!item) return null;
        const share = totalInvoiceAmount > 0 ? (item.value / totalInvoiceAmount) * 100 : 0;

        return (
            <ChartTooltipCard
                title={item.name}
                rows={[
                    { label: 'Giá trị', value: formatMoney(item.value), color: item.color, highlight: true },
                    { label: 'Số lượng', value: `${item.count} hóa đơn` },
                    { label: 'Tỷ trọng', value: `${share.toFixed(1)}%` },
                ]}
            />
        );
    };

    return (
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-shadow flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <Receipt size={19} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight m-0">
                                Cơ Cấu Hóa Đơn &amp; Đôn Đốc Công Nợ
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200/70 whitespace-nowrap">
                                {overdueList.length} Quá hạn
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1 m-0">
                            Tỷ lệ thu hồi công nợ &amp; danh sách cần đôn đốc ({activePeriod.label})
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                    <DashboardPeriodFilter
                        value={activePeriod}
                        onChange={handlePeriodChange}
                        align="right"
                    />

                    <Link
                        href={`/sales/invoices?filter=${activeTab}`}
                        className="text-xs text-rose-700 hover:text-rose-900 font-semibold flex items-center gap-1 group/link transition-colors py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100/70 border border-rose-200/70 whitespace-nowrap"
                    >
                        <span>Xem Hóa đơn</span>
                        <ArrowRight size={13} className="transition-transform group-hover/link:translate-x-0.5" />
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left: Interactive Donut Chart & Legend Cards */}
                <div className="lg:col-span-7 bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <PieIcon size={14} className="text-rose-600" />
                            <span>Cơ Cấu Công Nợ &amp; Thu Hồi</span>
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full whitespace-nowrap tabular-nums">
                            Thu hồi: {collectionRate.toFixed(1)}%
                        </span>
                    </div>

                    {donutData.length === 0 ? (
                        <ChartEmptyState
                            icon={<AlertCircle size={22} />}
                            title={`Chưa có hóa đơn phát hành trong ${activePeriod.label}`}
                            description="Hãy thử chọn giai đoạn khác (Quý, Năm hoặc Toàn thời gian)."
                        />
                    ) : (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-1">
                            {/* Donut Chart */}
                            <div className="relative w-full sm:w-[220px] h-[205px] shrink-0">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={donutData}
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius="62%"
                                            outerRadius="88%"
                                            paddingAngle={donutData.length > 1 ? 3 : 0}
                                            cornerRadius={donutData.length > 1 ? 6 : 0}
                                            dataKey="value"
                                            stroke="none"
                                            isAnimationActive={false}
                                            onMouseEnter={(_, idx) => setHoveredSlice(donutData[idx]?.key || null)}
                                            onMouseLeave={() => setHoveredSlice(null)}
                                            onClick={(data) => {
                                                if (data?.key) setActiveTab(data.key);
                                            }}
                                        >
                                            {donutData.map((entry, index) => (
                                                <Cell
                                                    key={`cell-${index}`}
                                                    fill={entry.color}
                                                    fillOpacity={hoveredSlice && hoveredSlice !== entry.key ? 0.35 : 1}
                                                    className="cursor-pointer transition-opacity duration-150"
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip content={renderTooltip} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4">
                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tổng xuất</span>
                                    <span
                                        className="text-xs sm:text-sm font-black text-slate-900 font-mono tabular-nums text-center leading-tight mt-0.5"
                                        title={formatMoney(totalInvoiceAmount)}
                                    >
                                        {formatMoney(totalInvoiceAmount)}
                                    </span>
                                </div>
                            </div>

                            {/* Interactive Legend Cards (click/hover syncs with Donut & Debt tab) */}
                            <div className="flex-1 space-y-2 w-full">
                                {donutData.map((d, idx) => {
                                    const share = totalInvoiceAmount > 0 ? (d.value / totalInvoiceAmount) * 100 : 0;
                                    const isActive = hoveredSlice === d.key || activeTab === d.key;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onMouseEnter={() => setHoveredSlice(d.key)}
                                            onMouseLeave={() => setHoveredSlice(null)}
                                            onClick={() => setActiveTab(d.key)}
                                            className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                                isActive
                                                    ? 'bg-white border-slate-300 shadow-xs'
                                                    : 'bg-white/80 border-slate-200/80 hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                                                <div className="min-w-0">
                                                    <span className="text-xs font-bold text-slate-800 truncate block">{d.name}</span>
                                                    <span className="text-[10.5px] text-slate-400 font-medium">{d.count} hóa đơn</span>
                                                </div>
                                            </div>

                                            <div className="text-right shrink-0">
                                                <span className="text-xs font-mono tabular-nums font-black text-slate-900 block">
                                                    {formatMoney(d.value)}
                                                </span>
                                                <span className="text-[10.5px] font-bold text-slate-500 tabular-nums">
                                                    {share.toFixed(1)}%
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right: Actionable Debt Tracker List */}
                <div className="lg:col-span-5 flex flex-col justify-between">
                    <div className="p-1 bg-slate-100/90 rounded-xl flex gap-1 mb-3 border border-slate-200/70">
                        {[
                            { id: 'OVERDUE' as const, label: 'Quá hạn', count: overdueList.length, icon: AlertTriangle, activeCls: 'text-rose-700 border-rose-200/70', badgeCls: 'bg-rose-100 text-rose-700' },
                            { id: 'DUE_SOON' as const, label: 'Trong hạn', count: dueSoonList.length, icon: Clock, activeCls: 'text-blue-700 border-blue-200/70', badgeCls: 'bg-blue-100 text-blue-700' },
                            { id: 'PAID' as const, label: 'Đã thu', count: paidList.length, icon: Check, activeCls: 'text-emerald-700 border-emerald-200/70', badgeCls: 'bg-emerald-100 text-emerald-700' },
                        ].map(tab => {
                            const Icon = tab.icon;
                            const isSelected = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap min-w-0 ${
                                        isSelected
                                            ? `bg-white shadow-xs border ${tab.activeCls}`
                                            : 'text-slate-500 hover:text-slate-800 border border-transparent'
                                    }`}
                                >
                                    <Icon size={12} className="shrink-0" />
                                    <span className="truncate">{tab.label}</span>
                                    <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold shrink-0 ${tab.badgeCls}`}>
                                        {tab.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-2" style={{ maxHeight: '245px' }}>
                        {displayList.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-slate-400 text-xs h-full rounded-xl border border-dashed border-slate-200 bg-slate-50/40">
                                <CheckCircle2 size={24} className="mb-2 text-emerald-500" />
                                <span className="font-semibold text-slate-600 text-center px-3">
                                    Không có hóa đơn mục &quot;{activeTab === 'OVERDUE' ? 'Quá hạn' : activeTab === 'DUE_SOON' ? 'Trong hạn' : 'Đã thu'}&quot;
                                </span>
                                <span className="text-[11px] text-slate-400 mt-0.5">trong giai đoạn {activePeriod.label}.</span>
                            </div>
                        ) : (
                            displayList.map(inv => {
                                const tot = inv.totalAmount || 0;
                                const pd = inv.paidAmount || 0;
                                const remaining = Math.max(0, tot - pd);
                                const isOverdue = activeTab === 'OVERDUE';
                                const isPaid = activeTab === 'PAID';

                                return (
                                    <Link
                                        key={inv.id}
                                        href={`/sales/invoices/${inv.id}`}
                                        className="p-3 bg-white rounded-xl border border-slate-200/80 hover:border-slate-300 transition-all shadow-2xs hover:shadow-xs flex items-center justify-between gap-3 group"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-mono font-bold text-xs text-slate-900 group-hover:text-emerald-700 truncate">
                                                    {inv.code}
                                                </span>
                                                {inv.customer?.name && (
                                                    <span className="text-[11px] text-slate-500 font-medium truncate max-w-[140px]" title={inv.customer.name}>
                                                        · {inv.customer.name}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                                                {inv.dueDate && (
                                                    <span className={`font-medium ${isOverdue ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>
                                                        Hạn: {formatDate(inv.dueDate)}
                                                    </span>
                                                )}
                                                {inv.date && (
                                                    <span className="text-slate-400">(Lập: {formatDate(inv.date).trim()})</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span
                                                className={`text-xs font-mono tabular-nums font-black block ${
                                                    isOverdue ? 'text-rose-600' : isPaid ? 'text-emerald-600' : 'text-blue-600'
                                                }`}
                                            >
                                                {formatMoney(isPaid ? tot : remaining)}
                                            </span>
                                            {!isPaid && pd > 0 && (
                                                <span className="text-[10px] text-slate-400 block font-medium tabular-nums">
                                                    Đã trả {formatMoney(pd)}
                                                </span>
                                            )}
                                        </div>
                                    </Link>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
