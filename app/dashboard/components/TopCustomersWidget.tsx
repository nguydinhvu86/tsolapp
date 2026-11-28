'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    Cell,
    CartesianGrid,
    LabelList
} from 'recharts';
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
                    {/* Left: Horizontal BarChart */}
                    <div className="lg:col-span-7 bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <TrendingUp size={14} className={activeTab === 'REVENUE' ? 'text-blue-600' : 'text-rose-600'} />
                                <span>Giá Trị {activeTab === 'REVENUE' ? 'Doanh Thu' : 'Công Nợ'} Theo Khách Hàng</span>
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">Đơn vị: VNĐ</span>
                        </div>

                        <div className="w-full h-[260px] shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    layout="vertical"
                                    data={chartItems}
                                    margin={{ top: 8, right: 52, left: 6, bottom: 4 }}
                                >
                                    <defs>
                                        {chartItems.map((item) => (
                                            <linearGradient key={item.gradientId} id={item.gradientId} x1="0" y1="0" x2="1" y2="0">
                                                <stop offset="0%" stopColor={item.colorStart} stopOpacity={0.88} />
                                                <stop offset="100%" stopColor={item.colorEnd} stopOpacity={1} />
                                            </linearGradient>
                                        ))}
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                                    <XAxis
                                        type="number"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        tickFormatter={formatCompactVND}
                                    />
                                    <YAxis
                                        type="category"
                                        dataKey="shortName"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#1e293b', fontSize: 11, fontWeight: 600 }}
                                        width={106}
                                    />
                                    <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(226, 232, 240, 0.35)' }} />
                                    <Bar
                                        dataKey="chartValue"
                                        radius={[0, 8, 8, 0]}
                                        maxBarSize={28}
                                        background={{ fill: '#e2e8f0', fillOpacity: 0.45, radius: 8 }}
                                    >
                                        {chartItems.map((entry) => (
                                            <Cell
                                                key={`cell-${entry.id}`}
                                                fill={`url(#${entry.gradientId})`}
                                                fillOpacity={hoveredId && hoveredId !== entry.id ? 0.35 : 1}
                                            />
                                        ))}
                                        <LabelList
                                            dataKey="chartValue"
                                            position="right"
                                            formatter={(v: any) => formatCompactVND(Number(v) || 0)}
                                            style={{ fill: '#334155', fontSize: '11px', fontWeight: 700, fontFamily: 'ui-monospace, monospace' }}
                                        />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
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
