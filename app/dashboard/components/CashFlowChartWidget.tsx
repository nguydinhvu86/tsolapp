'use client';

import React, { useState, useMemo } from 'react';
import {
    ComposedChart,
    AreaChart,
    Area,
    Bar,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ReferenceLine,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { TrendingUp, BarChart2, Layers } from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import { ChartTooltipCard, formatCompactVND } from './ChartPrimitives';

interface CashFlowPoint {
    name: string;
    income: number;
    expense: number;
    supplierPayment: number;
}

interface CashFlowChartProps {
    cashFlow?: CashFlowPoint[];
}

export function CashFlowChartWidget({ cashFlow = [] }: CashFlowChartProps) {
    const currentYear = new Date().getFullYear();
    const [chartStyle, setChartStyle] = useState<'COMPOSED' | 'AREA'>('COMPOSED');
    const [visibleSeries, setVisibleSeries] = useState({
        income: true,
        outflow: true,
        net: true,
    });

    const chartData = useMemo(() => {
        return cashFlow.map(d => {
            const income = d.income || 0;
            const expense = d.expense || 0;
            const supplierPayment = d.supplierPayment || 0;
            const totalOutflow = expense + supplierPayment;
            return {
                ...d,
                income,
                expense,
                supplierPayment,
                totalOutflow,
                net: income - totalOutflow,
            };
        });
    }, [cashFlow]);

    const totalIncome = chartData.reduce((acc, c) => acc + c.income, 0);
    const totalExpense = chartData.reduce((acc, c) => acc + c.expense, 0);
    const totalSupplier = chartData.reduce((acc, c) => acc + c.supplierPayment, 0);
    const totalOutflow = totalExpense + totalSupplier;
    const netCashFlow = totalIncome - totalOutflow;

    const toggleSeries = (key: 'income' | 'outflow' | 'net') => {
        setVisibleSeries(prev => {
            const next = { ...prev, [key]: !prev[key] };
            if (!next.income && !next.outflow && !next.net) return prev;
            return next;
        });
    };

    const renderTooltip = ({ active, payload, label }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const point = payload[0]?.payload;
        if (!point) return null;

        return (
            <ChartTooltipCard
                title={`Tháng ${label?.replace(/^T/i, '')}/${currentYear}`}
                subtitle="Đối soát dòng tiền thực tế"
                rows={[
                    { label: 'Thực thu bán hàng', value: formatMoney(point.income), color: '#10b981' },
                    { label: 'Chi phí nội bộ', value: formatMoney(point.expense), color: '#f59e0b' },
                    { label: 'Thanh toán NCC', value: formatMoney(point.supplierPayment), color: '#ef4444' },
                    { label: 'Dòng tiền ròng', value: formatMoney(point.net), color: '#4f46e5', highlight: true },
                ]}
                footer={
                    <span className={point.net >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                        {point.net >= 0 ? 'Thặng dư dòng tiền trong tháng' : 'Âm dòng tiền trong tháng'}
                    </span>
                }
            />
        );
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-3.5 border-b border-slate-100 gap-3 mb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <TrendingUp size={20} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight m-0">
                                Biểu Đồ Dòng Tiền &amp; Cân Đối Tài Chính Năm {currentYear}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70 whitespace-nowrap">
                                12 Tháng
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1 m-0">
                            Đối soát thực thu bán hàng, chi phí vận hành và thanh toán nhà cung cấp
                        </p>
                    </div>
                </div>

                {/* Metric Summary Pills + View Switcher */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-xs">
                        <span className="text-[10px] text-emerald-700 font-semibold block leading-tight">Tổng thực thu</span>
                        <span className="font-mono tabular-nums font-bold text-emerald-900">{formatMoney(totalIncome)}</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-xl bg-rose-50/70 border border-rose-200/70 text-xs">
                        <span className="text-[10px] text-rose-700 font-semibold block leading-tight">Tổng chi &amp; NCC</span>
                        <span className="font-mono tabular-nums font-bold text-rose-900">{formatMoney(totalOutflow)}</span>
                    </div>
                    <div
                        className={`px-2.5 py-1.5 rounded-xl border text-xs ${
                            netCashFlow >= 0
                                ? 'bg-indigo-50/70 border-indigo-200/70 text-indigo-900'
                                : 'bg-amber-50/80 border-amber-200/70 text-amber-900'
                        }`}
                    >
                        <span className="text-[10px] font-semibold block leading-tight text-slate-600">Dòng tiền ròng</span>
                        <span className="font-mono tabular-nums font-bold">{formatMoney(netCashFlow)}</span>
                    </div>
                </div>
            </div>

            {/* Interactive Controls & Legend Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    {chartStyle === 'COMPOSED' ? (
                        <>
                            <button
                                type="button"
                                onClick={() => toggleSeries('income')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                                    visibleSeries.income
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
                                }`}
                            >
                                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                                <span>Thực thu</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => toggleSeries('outflow')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                                    visibleSeries.outflow
                                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
                                }`}
                            >
                                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                                <span>Tổng chi &amp; NCC</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => toggleSeries('net')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                                    visibleSeries.net
                                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
                                }`}
                            >
                                <span className="w-3 h-0.5 rounded-full bg-indigo-600" />
                                <span>Dòng tiền ròng</span>
                            </button>
                        </>
                    ) : (
                        <>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Thực thu bán hàng
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Chi phí hoạt động
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Trả NCC
                            </span>
                        </>
                    )}
                </div>

                {/* Mode Switcher */}
                <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200/80 text-[11px] font-bold">
                    <button
                        type="button"
                        onClick={() => setChartStyle('COMPOSED')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            chartStyle === 'COMPOSED'
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        <BarChart2 size={12} />
                        <span>Cột &amp; Ròng</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setChartStyle('AREA')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            chartStyle === 'AREA'
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        <Layers size={12} />
                        <span>Xu hướng vùng</span>
                    </button>
                </div>
            </div>

            {/* Explicit-height container (never flex-1 so ResponsiveContainer never collapses to 0x0) */}
            <div className="w-full h-[300px] sm:h-[340px] shrink-0 bg-slate-50/40 rounded-xl border border-slate-100 p-2 sm:p-3">
                <ResponsiveContainer width="100%" height="100%">
                    {chartStyle === 'COMPOSED' ? (
                        <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }} barGap={4}>
                            <defs>
                                <linearGradient id="cfBarIncome" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.95} />
                                    <stop offset="100%" stopColor="#059669" stopOpacity={0.75} />
                                </linearGradient>
                                <linearGradient id="cfBarOutflow" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.9} />
                                    <stop offset="100%" stopColor="#e11d48" stopOpacity={0.7} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                dy={6}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11 }}
                                width={54}
                                tickFormatter={formatCompactVND}
                            />
                            <ReferenceLine y={0} stroke="#cbd5e1" strokeDasharray="4 4" />
                            <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(226, 232, 240, 0.35)' }} />
                            {visibleSeries.income && (
                                <Bar
                                    dataKey="income"
                                    name="Thực thu"
                                    fill="url(#cfBarIncome)"
                                    radius={[6, 6, 0, 0]}
                                    maxBarSize={22}
                                />
                            )}
                            {visibleSeries.outflow && (
                                <Bar
                                    dataKey="totalOutflow"
                                    name="Tổng chi & NCC"
                                    fill="url(#cfBarOutflow)"
                                    radius={[6, 6, 0, 0]}
                                    maxBarSize={22}
                                />
                            )}
                            {visibleSeries.net && (
                                <Line
                                    type="monotone"
                                    dataKey="net"
                                    name="Dòng tiền ròng"
                                    stroke="#4f46e5"
                                    strokeWidth={2.5}
                                    dot={{ r: 3.5, fill: '#ffffff', stroke: '#4f46e5', strokeWidth: 2 }}
                                    activeDot={{ r: 5.5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                                />
                            )}
                        </ComposedChart>
                    ) : (
                        <AreaChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                            <defs>
                                <linearGradient id="gradientIncome" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="gradientExpense" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.32} />
                                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="gradientSupplier" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.32} />
                                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                dy={6}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11 }}
                                width={54}
                                tickFormatter={formatCompactVND}
                            />
                            <Tooltip content={renderTooltip} />
                            <Area
                                type="monotone"
                                dataKey="income"
                                name="income"
                                stroke="#10b981"
                                strokeWidth={2.5}
                                fillOpacity={1}
                                fill="url(#gradientIncome)"
                            />
                            <Area
                                type="monotone"
                                dataKey="expense"
                                name="expense"
                                stroke="#f59e0b"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#gradientExpense)"
                            />
                            <Area
                                type="monotone"
                                dataKey="supplierPayment"
                                name="supplierPayment"
                                stroke="#ef4444"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#gradientSupplier)"
                            />
                        </AreaChart>
                    )}
                </ResponsiveContainer>
            </div>
        </div>
    );
}
