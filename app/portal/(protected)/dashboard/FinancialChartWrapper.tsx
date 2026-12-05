'use client';

import React, { useState, useMemo } from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { TrendingUp } from 'lucide-react';

interface ChartPoint {
    name: string;
    shortName: string;
    amount: number;
    payment: number;
}

interface FinancialChartWrapperProps {
    data: ChartPoint[];
}

const formatCurrency = (value: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

const formatCompactAxis = (value: number) => {
    if (value === 0) return '0';
    if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
    if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}M`;
    if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
    return String(value);
};

export function FinancialChartWrapper({ data }: FinancialChartWrapperProps) {
    const [range, setRange] = useState<'6M' | '12M'>('12M');

    const visibleData = useMemo(() => {
        if (!data || data.length === 0) return [];
        return range === '6M' ? data.slice(-6) : data;
    }, [data, range]);

    const periodSummary = useMemo(() => {
        const totalInvoiced = visibleData.reduce((s, d) => s + d.amount, 0);
        const totalPaid = visibleData.reduce((s, d) => s + d.payment, 0);
        return { totalInvoiced, totalPaid };
    }, [visibleData]);

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 sm:p-6 flex flex-col h-full">
            {/* Header & Single Accurate Legend */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <TrendingUp size={20} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-slate-900">
                            Biểu Đồ Doanh Số & Thanh Toán ({range === '12M' ? '12 Tháng' : '6 Tháng'})
                        </h2>
                        <p className="text-xs text-slate-500">
                            Phát sinh: <strong className="text-indigo-600">{formatCurrency(periodSummary.totalInvoiced)}</strong>
                            <span className="mx-1.5 text-slate-300">•</span>
                            Đã thanh toán: <strong className="text-emerald-600">{formatCurrency(periodSummary.totalPaid)}</strong>
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {/* Single synchronized legend */}
                    <div className="flex items-center gap-3 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" />
                            Doanh số Hóa đơn
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                            Đã thanh toán
                        </span>
                    </div>

                    {/* Range Toggle */}
                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-bold">
                        <button
                            type="button"
                            onClick={() => setRange('6M')}
                            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                range === '6M' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            6T
                        </button>
                        <button
                            type="button"
                            onClick={() => setRange('12M')}
                            className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                                range === '12M' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            12T
                        </button>
                    </div>
                </div>
            </div>

            {/* Chart Body */}
            <div className="flex-1 min-h-[290px] pt-4">
                {visibleData.length === 0 ? (
                    <div className="flex h-full min-h-[260px] items-center justify-center bg-slate-50 border border-slate-100 rounded-xl">
                        <p className="text-sm text-slate-400">Chưa có dữ liệu giao dịch để hiển thị</p>
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height={290}>
                        <BarChart
                            data={visibleData}
                            margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
                            barGap={4}
                        >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis
                                dataKey="shortName"
                                interval={0}
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }}
                                dy={8}
                            />
                            <YAxis
                                tickFormatter={formatCompactAxis}
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b', fontSize: 11 }}
                                width={52}
                            />
                            <Tooltip
                                cursor={{ fill: '#f8fafc' }}
                                content={({ active, payload }) => {
                                    if (!active || !payload || payload.length === 0) return null;
                                    const row = payload[0]?.payload as ChartPoint;
                                    return (
                                        <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-lg p-3 text-xs space-y-1.5 min-w-[200px]">
                                            <p className="font-bold text-slate-900 border-b border-slate-100 pb-1">
                                                {row.name}
                                            </p>
                                            <div className="flex items-center justify-between gap-4">
                                                <span className="flex items-center gap-1.5 text-slate-600">
                                                    <span className="w-2 h-2 rounded-sm bg-indigo-600" />
                                                    Doanh số HĐ:
                                                </span>
                                                <strong className="font-mono text-indigo-700">
                                                    {formatCurrency(row.amount)}
                                                </strong>
                                            </div>
                                            <div className="flex items-center justify-between gap-4">
                                                <span className="flex items-center gap-1.5 text-slate-600">
                                                    <span className="w-2 h-2 rounded-sm bg-emerald-500" />
                                                    Đã thanh toán:
                                                </span>
                                                <strong className="font-mono text-emerald-700">
                                                    {formatCurrency(row.payment)}
                                                </strong>
                                            </div>
                                        </div>
                                    );
                                }}
                            />
                            <Bar
                                dataKey="amount"
                                name="Doanh số Hóa đơn"
                                fill="#4f46e5"
                                radius={[5, 5, 0, 0]}
                                maxBarSize={24}
                            />
                            <Bar
                                dataKey="payment"
                                name="Đã thanh toán"
                                fill="#10b981"
                                radius={[5, 5, 0, 0]}
                                maxBarSize={24}
                            />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
}
