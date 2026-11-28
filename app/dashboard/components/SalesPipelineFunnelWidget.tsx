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
    Filter,
    ArrowRight,
    Target,
    Award,
    Users,
    TrendingUp,
    Receipt,
    CreditCard,
    BarChart3,
    Wallet
} from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import {
    DashboardPeriodFilter,
    PeriodFilterState,
    getDefaultPeriodFilter,
    isItemInPeriod
} from './DashboardPeriodFilter';
import { ChartTooltipCard, formatCompactVND } from './ChartPrimitives';

interface SalesPipelineFunnelProps {
    leads?: any[];
    quotes?: any[];
    invoices?: any[];
    paymentsThisMonth?: number;
    periodFilter?: PeriodFilterState;
    onPeriodFilterChange?: (period: PeriodFilterState) => void;
}

export function SalesPipelineFunnelWidget({
    leads = [],
    quotes = [],
    invoices = [],
    periodFilter,
    onPeriodFilterChange
}: SalesPipelineFunnelProps) {
    const [internalPeriod, setInternalPeriod] = useState<PeriodFilterState>(getDefaultPeriodFilter);
    const [hoveredStage, setHoveredStage] = useState<string | null>(null);

    const activePeriod = periodFilter !== undefined ? periodFilter : internalPeriod;
    const handlePeriodChange = (newPeriod: PeriodFilterState) => {
        if (onPeriodFilterChange) {
            onPeriodFilterChange(newPeriod);
        } else {
            setInternalPeriod(newPeriod);
        }
    };

    const filteredLeads = useMemo(() => {
        return leads.filter(l => isItemInPeriod(l.createdAt, activePeriod));
    }, [leads, activePeriod]);

    const filteredQuotes = useMemo(() => {
        return quotes.filter(q => isItemInPeriod(q.date || q.createdAt, activePeriod));
    }, [quotes, activePeriod]);

    const filteredInvoices = useMemo(() => {
        return invoices.filter(inv => isItemInPeriod(inv.date || inv.createdAt, activePeriod));
    }, [invoices, activePeriod]);

    // 1. Leads metrics
    const totalLeadsCount = filteredLeads.length;
    const totalLeadsValue = filteredLeads.reduce((sum, l) => sum + (l.estimatedValue || 0), 0);
    const wonLeadsCount = filteredLeads.filter(l => l.status === 'WON').length;

    // 2. Quotes metrics
    const totalQuotesCount = filteredQuotes.length;
    const totalQuotesValue = filteredQuotes.reduce((sum, q) => sum + (q.totalAmount || 0), 0);
    const acceptedQuotesCount = filteredQuotes.filter(q => q.status === 'ACCEPTED').length;

    // 3. Invoices metrics
    const issuedInvoices = filteredInvoices.filter(inv => inv.status !== 'DRAFT' && inv.status !== 'CANCELLED');
    const totalInvoicesCount = issuedInvoices.length;
    const totalInvoicesValue = issuedInvoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
    const totalCollected = issuedInvoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);

    // Conversion metrics
    const quoteWinRate = totalQuotesCount > 0 ? (acceptedQuotesCount / totalQuotesCount) * 100 : 0;
    const collectionRate = totalInvoicesValue > 0 ? (totalCollected / totalInvoicesValue) * 100 : 0;
    const avgInvoiceSize = totalInvoicesCount > 0 ? totalInvoicesValue / totalInvoicesCount : 0;

    const leadToQuoteRatio = totalLeadsCount > 0 ? Math.min(999, (totalQuotesCount / totalLeadsCount) * 100) : null;
    const quoteToInvRatio = totalQuotesCount > 0 ? Math.min(999, (totalInvoicesCount / totalQuotesCount) * 100) : null;

    const chartData = [
        {
            stage: '1. Leads',
            fullName: 'Khách tiềm năng (Leads)',
            value: totalLeadsValue,
            count: totalLeadsCount,
            unit: 'cơ hội',
            colorStart: '#3b82f6',
            colorEnd: '#2563eb',
            gradientId: 'gradFunnelLead',
            rateNote: `${wonLeadsCount} chốt thành công`,
            stepConv: leadToQuoteRatio !== null ? `→ Báo giá (${leadToQuoteRatio.toFixed(0)}%)` : null,
            icon: Users,
            bgLight: 'bg-blue-50/60',
            borderLight: 'border-blue-200/80',
            badgeBg: 'bg-blue-100 text-blue-800',
            link: '/sales/leads',
        },
        {
            stage: '2. Báo giá',
            fullName: 'Báo giá chào hàng (Quotes)',
            value: totalQuotesValue,
            count: totalQuotesCount,
            unit: 'báo giá',
            colorStart: '#8b5cf6',
            colorEnd: '#7c3aed',
            gradientId: 'gradFunnelQuote',
            rateNote: `${acceptedQuotesCount} đồng ý (${quoteWinRate.toFixed(1)}%)`,
            stepConv: quoteToInvRatio !== null ? `→ Hóa đơn (${quoteToInvRatio.toFixed(0)}%)` : null,
            icon: Target,
            bgLight: 'bg-violet-50/60',
            borderLight: 'border-violet-200/80',
            badgeBg: 'bg-violet-100 text-violet-800',
            link: '/sales/estimates',
        },
        {
            stage: '3. Hóa đơn',
            fullName: 'Hóa đơn phát hành (Invoices)',
            value: totalInvoicesValue,
            count: totalInvoicesCount,
            unit: 'hóa đơn',
            colorStart: '#ec4899',
            colorEnd: '#db2777',
            gradientId: 'gradFunnelInvoice',
            rateNote: 'Doanh số ghi nhận',
            stepConv: totalInvoicesValue > 0 ? `→ Thu hồi (${collectionRate.toFixed(1)}%)` : null,
            icon: Receipt,
            bgLight: 'bg-pink-50/60',
            borderLight: 'border-pink-200/80',
            badgeBg: 'bg-pink-100 text-pink-800',
            link: '/sales/invoices',
        },
        {
            stage: '4. Thực thu',
            fullName: 'Dòng tiền thực thu (Cash)',
            value: totalCollected,
            count: issuedInvoices.filter(i => i.status === 'PAID').length,
            unit: 'HĐ tất toán',
            colorStart: '#10b981',
            colorEnd: '#059669',
            gradientId: 'gradFunnelCash',
            rateNote: `Thu hồi ${collectionRate.toFixed(1)}%`,
            stepConv: null,
            icon: CreditCard,
            bgLight: 'bg-emerald-50/60',
            borderLight: 'border-emerald-200/80',
            badgeBg: 'bg-emerald-100 text-emerald-800',
            link: '/sales/invoices?filter=PAID',
        },
    ];

    const renderTooltip = ({ active, payload }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const item = payload[0]?.payload;
        if (!item) return null;

        return (
            <ChartTooltipCard
                title={item.fullName}
                subtitle={item.rateNote}
                rows={[
                    { label: 'Tổng giá trị', value: formatMoney(item.value), color: item.colorStart, highlight: true },
                    { label: 'Số lượng', value: `${item.count} ${item.unit}` },
                ]}
            />
        );
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:shadow-md transition-shadow">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 border border-violet-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <Filter size={19} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight m-0">
                                Phễu Chuyển Đổi &amp; Doanh Số Bán Hàng
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200/70 whitespace-nowrap">
                                Sales Funnel
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1 m-0">
                            Dòng chảy giá trị theo {activePeriod.label}: Leads → Báo giá → Hóa đơn → Thực thu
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
                        href="/sales/estimates"
                        className="text-xs text-violet-700 hover:text-violet-900 font-semibold flex items-center gap-1 group/link transition-colors py-1.5 px-3 rounded-lg bg-violet-50 hover:bg-violet-100/70 border border-violet-200/70 whitespace-nowrap"
                    >
                        <span>Quản lý Báo giá</span>
                        <ArrowRight size={13} className="transition-transform group-hover/link:translate-x-0.5" />
                    </Link>
                </div>
            </div>

            {/* 3 Highlight Metric Cards (Icon-consistent, no emojis) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <div className="p-3.5 rounded-xl bg-gradient-to-br from-violet-50/70 to-white border border-violet-200/70 flex items-center justify-between shadow-2xs">
                    <div>
                        <span className="text-[11px] font-bold text-violet-700 uppercase tracking-wider block">
                            Tỷ lệ chốt Báo giá
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-xl font-black text-violet-950 font-mono tabular-nums">
                                {quoteWinRate.toFixed(1)}%
                            </span>
                            <span className="text-[10.5px] text-violet-600 font-semibold">
                                ({acceptedQuotesCount}/{totalQuotesCount} báo giá)
                            </span>
                        </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-violet-100/80 text-violet-700 flex items-center justify-center shrink-0">
                        <Award size={18} />
                    </div>
                </div>

                <div className="p-3.5 rounded-xl bg-gradient-to-br from-blue-50/70 to-white border border-blue-200/70 flex items-center justify-between shadow-2xs">
                    <div className="min-w-0">
                        <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider block">
                            Quy mô đơn TB (Avg Deal)
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span
                                className="text-xl font-black text-blue-950 font-mono tabular-nums truncate block max-w-[180px]"
                                title={formatMoney(avgInvoiceSize)}
                            >
                                {formatMoney(avgInvoiceSize)}
                            </span>
                        </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-100/80 text-blue-700 flex items-center justify-center shrink-0">
                        <BarChart3 size={18} />
                    </div>
                </div>

                <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-50/70 to-white border border-emerald-200/70 flex items-center justify-between shadow-2xs">
                    <div>
                        <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
                            Tỷ lệ thu hồi tiền
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-xl font-black text-emerald-950 font-mono tabular-nums">
                                {collectionRate.toFixed(1)}%
                            </span>
                            <span className="text-[10.5px] text-emerald-600 font-semibold">doanh số xuất</span>
                        </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
                        <Wallet size={18} />
                    </div>
                </div>
            </div>

            {/* Split View */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left: Horizontal Bar Chart with Background Tracks & Inline Labels */}
                <div className="lg:col-span-7 bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <TrendingUp size={14} className="text-violet-600" />
                            <span>Giá Trị Phễu Bán Hàng Theo Từng Tầng</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">Đơn vị: VNĐ</span>
                    </div>

                    <div className="w-full h-[265px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                layout="vertical"
                                data={chartData}
                                margin={{ top: 8, right: 52, left: 6, bottom: 4 }}
                            >
                                <defs>
                                    {chartData.map((d) => (
                                        <linearGradient key={d.gradientId} id={d.gradientId} x1="0" y1="0" x2="1" y2="0">
                                            <stop offset="0%" stopColor={d.colorStart} stopOpacity={0.88} />
                                            <stop offset="100%" stopColor={d.colorEnd} stopOpacity={1} />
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
                                    dataKey="stage"
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#1e293b', fontSize: 12, fontWeight: 600 }}
                                    width={86}
                                />
                                <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(226, 232, 240, 0.35)' }} />
                                <Bar
                                    dataKey="value"
                                    radius={[0, 8, 8, 0]}
                                    maxBarSize={30}
                                    background={{ fill: '#e2e8f0', fillOpacity: 0.45, radius: 8 }}
                                >
                                    {chartData.map((entry) => (
                                        <Cell
                                            key={`cell-${entry.stage}`}
                                            fill={`url(#${entry.gradientId})`}
                                            fillOpacity={hoveredStage && hoveredStage !== entry.stage ? 0.35 : 1}
                                        />
                                    ))}
                                    <LabelList
                                        dataKey="value"
                                        position="right"
                                        formatter={(v: any) => formatCompactVND(Number(v) || 0)}
                                        style={{ fill: '#334155', fontSize: '11px', fontWeight: 700, fontFamily: 'ui-monospace, monospace' }}
                                    />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Right: Interactive Funnel Step Cards synced with chart */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
                    {chartData.map((step, idx) => {
                        const Icon = step.icon;
                        const isActive = hoveredStage === step.stage;
                        return (
                            <Link
                                key={idx}
                                href={step.link}
                                onMouseEnter={() => setHoveredStage(step.stage)}
                                onMouseLeave={() => setHoveredStage(null)}
                                className={`p-3 rounded-xl border transition-all duration-150 block group ${step.bgLight} ${step.borderLight} ${
                                    isActive ? 'shadow-sm ring-1 ring-slate-300 -translate-x-0.5' : 'hover:shadow-xs'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div
                                            className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-2xs"
                                            style={{ backgroundColor: step.colorStart }}
                                        >
                                            <Icon size={15} />
                                        </div>
                                        <div className="min-w-0">
                                            <span className="text-xs font-bold text-slate-900 truncate block group-hover:text-violet-700 transition-colors">
                                                {idx + 1}. {step.fullName}
                                            </span>
                                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                                <span className="text-[10.5px] text-slate-500 font-medium">{step.rateNote}</span>
                                                {step.stepConv && (
                                                    <span className="text-[10px] font-bold text-slate-600 bg-white/80 px-1.5 py-0.2 rounded border border-slate-200/70">
                                                        {step.stepConv}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-right shrink-0">
                                        <span className="text-xs font-mono tabular-nums font-black text-slate-900 block">
                                            {formatMoney(step.value)}
                                        </span>
                                        <span className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded-md ${step.badgeBg}`}>
                                            {step.count} {step.unit}
                                        </span>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
