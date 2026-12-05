'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    PieChart,
    Pie,
    Tooltip,
    Cell,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Users,
    ArrowRight,
    Building2,
    TrendingUp,
    AlertTriangle,
    Award
} from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import {
    DashboardPeriodFilter,
    PeriodFilterState,
    getDefaultPeriodFilter,
    isItemInPeriod
} from './DashboardPeriodFilter';
import { ChartTooltipCard, ChartEmptyState, formatCompactVND } from './ChartPrimitives';

interface TopCustomersProps {
    invoices?: any[];
    periodFilter?: PeriodFilterState;
    onPeriodFilterChange?: (period: PeriodFilterState) => void;
}

export function TopCustomersWidget({
    invoices = [],
    periodFilter,
    onPeriodFilterChange
}: TopCustomersProps) {
    const [activeTab, setActiveTab] = useState<'REVENUE' | 'DEBT'>('REVENUE');
    const [internalPeriod, setInternalPeriod] = useState<PeriodFilterState>(getDefaultPeriodFilter);
    const [hoveredId, setHoveredId] = useState<string | null>(null);

    const activePeriod = periodFilter !== undefined ? periodFilter : internalPeriod;
    const handlePeriodChange = (newPeriod: PeriodFilterState) => {
        if (onPeriodFilterChange) {
            onPeriodFilterChange(newPeriod);
        } else {
            setInternalPeriod(newPeriod);
        }
    };

    const filteredInvoices = useMemo(() => {
        return invoices.filter(inv => {
            if (inv.status === 'DRAFT' || inv.status === 'CANCELLED') return false;
            const invDate = inv.date || inv.createdAt;
            return isItemInPeriod(invDate, activePeriod);
        });
    }, [invoices, activePeriod]);

    const { topRevenue, topDebt, totalRevenueAll, totalDebtAll } = useMemo(() => {
        const customerMap = new Map<string, {
            id: string;
            realId: string | null;
            name: string;
            shortName: string;
            totalRevenue: number;
            totalDebt: number;
            invoiceCount: number;
        }>();

        let totalRev = 0;
        let totalDbt = 0;

        filteredInvoices.forEach(inv => {
            const custName = inv.customer?.name || 'Khách lẻ / Khác';
            const realId = inv.customerId || inv.customer?.id || null;
            const custId = realId || custName;

            let shortName = custName.replace(/^CÔNG TY (TNHH (MTV )?|CỔ PHẦN |CP )?/i, '').trim();
            if (shortName.length > 18) {
                shortName = shortName.substring(0, 16) + '...';
            }

            if (!customerMap.has(custId)) {
                customerMap.set(custId, {
                    id: custId,
                    realId,
                    name: custName,
                    shortName: shortName || custName,
                    totalRevenue: 0,
                    totalDebt: 0,
                    invoiceCount: 0,
                });
            }

            const entry = customerMap.get(custId)!;
            const rev = inv.totalAmount || 0;
            const paid = inv.paidAmount || 0;
            const debt = Math.max(0, rev - paid);

            entry.totalRevenue += rev;
            entry.totalDebt += debt;
            entry.invoiceCount += 1;

            totalRev += rev;
            totalDbt += debt;
        });

        const list = Array.from(customerMap.values());
        const sortedRevenue = [...list].sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5);
        const sortedDebt = [...list].filter(c => c.totalDebt > 0).sort((a, b) => b.totalDebt - a.totalDebt).slice(0, 5);

        return {
            topRevenue: sortedRevenue,
            topDebt: sortedDebt,
            totalRevenueAll: totalRev,
            totalDebtAll: totalDbt,
        };
    }, [filteredInvoices]);

    const displayList = activeTab === 'REVENUE' ? topRevenue : topDebt;
    const totalBase = activeTab === 'REVENUE' ? totalRevenueAll : totalDebtAll;

    const REVENUE_COLORS = [
        { start: '#2563eb', end: '#1d4ed8' },
        { start: '#3b82f6', end: '#2563eb' },
        { start: '#6366f1', end: '#4f46e5' },
        { start: '#8b5cf6', end: '#7c3aed' },
        { start: '#a855f7', end: '#9333ea' },
    ];

    const DEBT_COLORS = [
        { start: '#dc2626', end: '#b91c1c' },
        { start: '#ea580c', end: '#c2410c' },
        { start: '#f97316', end: '#ea580c' },
        { start: '#f59e0b', end: '#d97706' },
        { start: '#eab308', end: '#ca8a04' },
    ];

    const currentPalette = activeTab === 'REVENUE' ? REVENUE_COLORS : DEBT_COLORS;

    const chartItems = displayList.map((item, idx) => {
        const val = activeTab === 'REVENUE' ? item.totalRevenue : item.totalDebt;
        const share = totalBase > 0 ? (val / totalBase) * 100 : 0;
        const color = currentPalette[idx] || currentPalette[0];
        return {
            ...item,
            chartValue: val,
            share: share.toFixed(1),
            colorStart: color.start,
            colorEnd: color.end,
            gradientId: `custGrad_${activeTab}_${idx}`,
        };
    });

    const renderTooltip = ({ active, payload }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const item = payload[0]?.payload;
        if (!item) return null;

        return (
            <ChartTooltipCard
                title={item.name}
                subtitle={`${item.invoiceCount} hóa đơn phát hành`}
                rows={[
                    {
                        label: activeTab === 'REVENUE' ? 'Doanh số' : 'Dư nợ phải thu',
                        value: formatMoney(item.chartValue),
                        color: item.colorStart,
                        highlight: true,
                    },
                    {
                        label: 'Tỷ trọng tổng thể',
                        value: `${item.share}%`,
                    },
                ]}
            />
        );
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <Building2 size={19} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight m-0">
                                Top Khách Hàng Trọng Điểm &amp; Công Nợ
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/70 whitespace-nowrap">
                                Top 5
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1 m-0">
                            Đóng góp doanh thu &amp; dư nợ ưu tiên thu hồi ({activePeriod.label})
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
                        href="/customers"
                        className="text-xs text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-1 group/link transition-colors py-1.5 px-3 rounded-lg bg-blue-50 hover:bg-blue-100/70 border border-blue-200/70 whitespace-nowrap"
                    >
                        <span>Danh bạ KH</span>
                        <ArrowRight size={13} className="transition-transform group-hover/link:translate-x-0.5" />
                    </Link>
                </div>
            </div>

            {/* Segmented Switch Tabs (mobile-safe single-line) */}
            <div className="p-1 bg-slate-100/90 rounded-xl flex gap-1.5 mb-4 border border-slate-200/70">
                <button
                    type="button"
                    onClick={() => setActiveTab('REVENUE')}
                    className={`flex-1 py-2 px-2.5 sm:px-3 rounded-lg font-bold text-[11.5px] sm:text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap min-w-0 ${
                        activeTab === 'REVENUE'
                            ? 'bg-white text-blue-800 shadow-xs border border-blue-200/70'
                            : 'text-slate-500 hover:text-slate-800 border border-transparent'
                    }`}
                >
                    <Award size={13} className={activeTab === 'REVENUE' ? 'text-blue-600 shrink-0' : 'text-slate-400 shrink-0'} />
                    <span className="truncate">Top Doanh Thu</span>
                    <span className="px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold bg-blue-100 text-blue-800 shrink-0">
                        {topRevenue.length}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('DEBT')}
                    className={`flex-1 py-2 px-2.5 sm:px-3 rounded-lg font-bold text-[11.5px] sm:text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap min-w-0 ${
                        activeTab === 'DEBT'
                            ? 'bg-white text-rose-700 shadow-xs border border-rose-200/70'
                            : 'text-slate-500 hover:text-slate-800 border border-transparent'
                    }`}
                >
                    <AlertTriangle size={13} className={activeTab === 'DEBT' ? 'text-rose-600 shrink-0' : 'text-slate-400 shrink-0'} />
                    <span className="truncate">Top Dư Nợ Cần Thu</span>
                    <span className="px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold bg-rose-100 text-rose-700 shrink-0">
                        {topDebt.length}
                    </span>
                </button>
            </div>

            {displayList.length === 0 ? (
                <ChartEmptyState
                    icon={<Users size={22} />}
                    title={`Chưa có khách hàng thỏa mãn tiêu chí trong ${activePeriod.label}`}
                    description="Hãy thử chuyển bộ lọc thời gian sang Quý, Năm hoặc Toàn thời gian."
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    {/* Left: Executive Concentration Donut Ring + Telemetry Bars */}
                    <div className="lg:col-span-7 bg-gradient-to-b from-slate-50/90 to-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider ${
                                    activeTab === 'REVENUE' ? 'bg-blue-950 text-sky-300' : 'bg-rose-950 text-rose-300'
                                }`}>
                                    SHARE %
                                </span>
                                <span>Giá Trị {activeTab === 'REVENUE' ? 'Doanh Thu' : 'Công Nợ'} Theo Khách Hàng</span>
                            </span>
                            <span className="text-[11px] font-mono font-semibold text-slate-400 whitespace-nowrap">Đơn vị: VNĐ</span>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-4 my-auto py-1">
                            {/* Center-Readout Donut Ring */}
                            <div className="relative w-[190px] h-[190px] shrink-0">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={chartItems}
                                            dataKey="chartValue"
                                            nameKey="shortName"
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius="64%"
                                            outerRadius="90%"
                                            paddingAngle={chartItems.length > 1 ? 3 : 0}
                                            cornerRadius={5}
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {chartItems.map((entry) => (
                                                <Cell
                                                    key={`pie-${entry.id}`}
                                                    fill={entry.colorStart}
                                                    fillOpacity={hoveredId && hoveredId !== entry.id ? 0.35 : 1}
                                                    onMouseEnter={() => setHoveredId(entry.id)}
                                                    onMouseLeave={() => setHoveredId(null)}
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip content={renderTooltip} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                                        {activeTab === 'REVENUE' ? 'Tổng Doanh Thu' : 'Tổng Dư Nợ'}
                                    </span>
                                    <span className={`text-sm font-black font-mono tabular-nums mt-0.5 ${
                                        activeTab === 'REVENUE' ? 'text-slate-900' : 'text-rose-600'
                                    }`}>
                                        {formatCompactVND(totalBase)}
                                    </span>
                                    <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
                                        Top {chartItems.length} KH
                                    </span>
                                </div>
                            </div>

                            {/* Precision Proportional Progress Telemetry */}
                            <div className="flex-1 w-full space-y-2.5 min-w-0">
                                {chartItems.map((cust, idx) => {
                                    const shareNum = Math.min(100, Math.max(0, Number(cust.share) || 0));
                                    const isHovered = hoveredId === cust.id;
                                    return (
                                        <div
                                            key={`bar-${cust.id}`}
                                            onMouseEnter={() => setHoveredId(cust.id)}
                                            onMouseLeave={() => setHoveredId(null)}
                                            className={`p-2 rounded-xl border transition-all ${
                                                isHovered
                                                    ? 'bg-white border-slate-300 shadow-xs'
                                                    : 'bg-white/80 border-slate-200/70'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 text-xs mb-1">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: cust.colorStart }}
                                                    />
                                                    <span className="font-bold text-slate-800 truncate" title={cust.name}>
                                                        {idx + 1}. {cust.shortName}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0 font-mono">
                                                    <span className="text-[11px] font-bold text-slate-900">
                                                        {formatCompactVND(cust.chartValue)}
                                                    </span>
                                                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                                        activeTab === 'REVENUE' ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'
                                                    }`}>
                                                        {cust.share}%
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all duration-300"
                                                    style={{
                                                        width: `${Math.max(4, shareNum)}%`,
                                                        background: `linear-gradient(90deg, ${cust.colorStart}, ${cust.colorEnd})`
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Concentration Insight Footer */}
                        {chartItems.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] text-slate-500 flex-wrap">
                                <span>
                                    Tập trung Top 1: <strong className="text-slate-800 font-mono">{chartItems[0].shortName}</strong> ({chartItems[0].share}%)
                                </span>
                                <span className="font-mono text-slate-600 font-semibold">
                                    Tổng kỳ: {formatMoney(totalBase)}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Right: Customer Rank Cards synced with chart */}
                    <div className="lg:col-span-5 flex flex-col justify-between gap-2">
                        {chartItems.map((cust, idx) => {
                            const isTop1 = idx === 0;
                            const isHovered = hoveredId === cust.id;
                            const href = cust.realId ? `/customers/${cust.realId}` : '/customers';

                            return (
                                <Link
                                    key={cust.id}
                                    href={href}
                                    onMouseEnter={() => setHoveredId(cust.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    className={`p-3 rounded-xl border transition-all duration-150 block ${
                                        isTop1
                                            ? activeTab === 'REVENUE'
                                                ? 'bg-gradient-to-r from-blue-50/80 to-white border-blue-200 ring-1 ring-blue-200/50'
                                                : 'bg-gradient-to-r from-rose-50/80 to-white border-rose-200 ring-1 ring-rose-200/50'
                                            : 'bg-white border-slate-200/80 hover:border-slate-300'
                                    } ${isHovered ? 'shadow-sm -translate-x-0.5' : 'hover:shadow-2xs'}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div
                                                className={`w-7 h-7 rounded-lg font-mono font-black text-[11px] flex items-center justify-center shrink-0 ${
                                                    idx === 0
                                                        ? 'bg-amber-400 text-amber-950 shadow-2xs'
                                                        : idx === 1
                                                        ? 'bg-slate-200 text-slate-700'
                                                        : idx === 2
                                                        ? 'bg-orange-100 text-orange-800'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                #{idx + 1}
                                            </div>

                                            <div className="min-w-0">
                                                <h4 className="text-xs font-bold text-slate-900 truncate m-0" title={cust.name}>
                                                    {cust.name}
                                                </h4>
                                                <span className="text-[10.5px] text-slate-500 font-medium">
                                                    {cust.invoiceCount} hóa đơn phát hành
                                                </span>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span
                                                className={`text-xs font-mono tabular-nums font-black block ${
                                                    activeTab === 'REVENUE' ? 'text-blue-900' : 'text-rose-700'
                                                }`}
                                            >
                                                {formatMoney(cust.chartValue)}
                                            </span>
                                            <span
                                                className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                                                    activeTab === 'REVENUE' ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800'
                                                }`}
                                            >
                                                {cust.share}%
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
