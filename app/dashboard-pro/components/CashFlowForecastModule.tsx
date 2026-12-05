'use client';

import React, { useState, useEffect } from 'react';
import {
    ComposedChart,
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
import { CalendarClock, TrendingUp } from 'lucide-react';
import styles from '../DashboardPro.module.css';
import { CashFlowPoint, DashboardTheme } from '../types';
import { formatVndCompact, formatVndFull } from '../utils';

interface CashFlowForecastModuleProps {
    cashFlow: CashFlowPoint[];
    forecast90Days: CashFlowPoint[];
    overdueDebt: number;
    theme: DashboardTheme;
}

type ChartMode = 'cashflow' | 'forecast' | 'profit';

export function CashFlowForecastModule({
    cashFlow,
    forecast90Days,
    overdueDebt,
    theme,
}: CashFlowForecastModuleProps) {
    const [mode, setMode] = useState<ChartMode>('cashflow');
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const chartData = mode === 'forecast' ? forecast90Days : cashFlow;

    const scheduledInflow90 = forecast90Days
        .filter((f) => f.isForecast)
        .reduce((s, f) => s + (f.forecast || 0), 0);
    const scheduledOutflow90 = forecast90Days
        .filter((f) => f.isForecast)
        .reduce((s, f) => s + (f.expense || 0), 0);

    const axisColor = theme === 'cyber' ? '#94a3b8' : '#64748b';
    const gridColor = theme === 'cyber' ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.22)';

    const formatYAxis = (val: number) => {
        const abs = Math.abs(val);
        if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}T`;
        if (abs >= 1_000_000) return `${Math.round(val / 1_000_000)}Tr`;
        if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
        return `${val}`;
    };

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (!active || !payload?.length) return null;
        return (
            <div
                className="rounded-2xl p-3 border shadow-xl text-xs space-y-1.5 min-w-[190px]"
                style={{
                    background: 'var(--dp-tooltip-bg)',
                    borderColor: 'var(--dp-border-strong)',
                    color: 'var(--dp-text-primary)',
                }}
            >
                <div className="font-extrabold text-[12px] pb-1 border-b" style={{ borderColor: 'var(--dp-border)' }}>
                    {label}
                </div>
                {payload.map((entry: any) => (
                    <div key={entry.dataKey} className="flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-1.5 opacity-85">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                            {entry.name}
                        </span>
                        <span className="font-bold">{formatVndFull(entry.value || 0)}</span>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className={`${styles.glassCard} p-4 sm:p-5 flex flex-col justify-between h-full`}>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className={`text-sm sm:text-base font-extrabold tracking-tight ${styles.textPrimary}`}>
                            Biến Động Dòng Tiền &amp; Kế Hoạch Thu Chi 90 Ngày
                        </h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            theme === 'cyber'
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}>
                            DỮ LIỆU THỰC ERP
                        </span>
                    </div>
                    <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                        {mode === 'cashflow' && 'Đối chiếu Thực thu, Thực chi & Dòng tiền ròng theo 12 tháng trong năm'}
                        {mode === 'forecast' && 'Dự kiến thu từ hóa đơn sắp đáo hạn (AR) và nghĩa vụ chi (AP / bình quân chi 3T gần nhất)'}
                        {mode === 'profit' && 'Diễn biến dòng tiền ròng (Thu − Chi) theo từng tháng trong năm tài chính'}
                    </p>
                </div>

                <div className={`${styles.segmentedGroup} self-start sm:self-auto`}>
                    {[
                        { id: 'cashflow' as const, label: '12 Tháng' },
                        { id: 'forecast' as const, label: 'Kế hoạch 90N' },
                        { id: 'profit' as const, label: 'Dòng tiền ròng' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setMode(tab.id)}
                            className={`${styles.segmentedItem} ${mode === tab.id ? styles.segmentedItemActive : ''}`}
                        >
                            {tab.id === 'forecast' && <CalendarClock size={12} />}
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Chart Area */}
            <div className="w-full h-[240px] sm:h-[305px]">
                {!isMounted ? (
                    <div className={`w-full h-full rounded-2xl border ${styles.subtleSurface} flex items-center justify-center text-xs ${styles.textMuted}`}>
                        Đang tải biểu đồ dòng tiền...
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                            <defs>
                                <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.42" />
                                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                                </linearGradient>
                                <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.38" />
                                    <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                                </linearGradient>
                                <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.45" />
                                    <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.02" />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                            <XAxis dataKey="month" stroke={axisColor} fontSize={10.5} tickLine={false} axisLine={false} />
                            <YAxis stroke={axisColor} fontSize={10.5} tickLine={false} axisLine={false} tickFormatter={formatYAxis} />
                            <Tooltip content={<CustomTooltip />} />
                            <ReferenceLine y={0} stroke={gridColor} />

                            {mode === 'cashflow' && (
                                <>
                                    <Area
                                        type="monotone"
                                        dataKey="income"
                                        name="Thực thu"
                                        stroke="#10b981"
                                        strokeWidth={2.4}
                                        fill="url(#incomeGrad)"
                                    />
                                    <Bar
                                        dataKey="expense"
                                        name="Chi phí & NCC"
                                        fill={theme === 'cyber' ? 'rgba(251, 113, 133, 0.55)' : 'rgba(244, 63, 94, 0.52)'}
                                        radius={[6, 6, 0, 0]}
                                        barSize={16}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="profit"
                                        name="Dòng tiền ròng"
                                        stroke="#22d3ee"
                                        strokeWidth={2.2}
                                        dot={{ r: 2.8, fill: '#22d3ee', strokeWidth: 0 }}
                                        activeDot={{ r: 5, fill: '#22d3ee' }}
                                    />
                                </>
                            )}

                            {mode === 'forecast' && (
                                <>
                                    <Area
                                        type="monotone"
                                        dataKey="forecast"
                                        name="Thu dự kiến (AR đến hạn)"
                                        stroke="#22d3ee"
                                        strokeWidth={2.5}
                                        strokeDasharray="6 4"
                                        fill="url(#forecastGrad)"
                                    />
                                    <Bar
                                        dataKey="expense"
                                        name="Chi dự kiến (AP / CP TB)"
                                        fill={theme === 'cyber' ? 'rgba(251, 191, 36, 0.45)' : 'rgba(245, 158, 11, 0.45)'}
                                        radius={[6, 6, 0, 0]}
                                        barSize={22}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="profit"
                                        name="Chênh lệch ròng"
                                        stroke="#10b981"
                                        strokeWidth={2.3}
                                        dot={{ r: 3.2, fill: '#10b981' }}
                                    />
                                </>
                            )}

                            {mode === 'profit' && (
                                <Area
                                    type="monotone"
                                    dataKey="profit"
                                    name="Dòng tiền ròng"
                                    stroke="#a78bfa"
                                    strokeWidth={2.5}
                                    fill="url(#profitGrad)"
                                />
                            )}
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>

            {/* Real Data Summary Footer (Zero simulated sliders) */}
            {mode === 'forecast' ? (
                <div className={`mt-3 p-3 rounded-xl border ${styles.subtleSurface} flex flex-wrap items-center justify-between gap-2 text-xs`}>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className={styles.textMuted}>
                            AR đến hạn 90N:{' '}
                            <strong className="text-cyan-400">{formatVndCompact(scheduledInflow90)}</strong>
                        </span>
                        <span className={styles.textMuted}>
                            Chi dự kiến 90N:{' '}
                            <strong className="text-amber-400">{formatVndCompact(scheduledOutflow90)}</strong>
                        </span>
                        <span className={styles.textMuted}>
                            Nợ quá hạn chưa tính vào lịch:{' '}
                            <strong className={overdueDebt > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                                {formatVndCompact(overdueDebt)}
                            </strong>
                        </span>
                    </div>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${styles.textMuted}`}>
                        <TrendingUp size={12} className="text-emerald-400" />
                        Số liệu tổng hợp từ ngày đáo hạn thực tế
                    </span>
                </div>
            ) : (
                <div className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--dp-border)' }}>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                        <span className={`inline-flex items-center gap-1.5 ${styles.textMuted}`}>
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Thực thu
                        </span>
                        <span className={`inline-flex items-center gap-1.5 ${styles.textMuted}`}>
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Chi phí &amp; NCC
                        </span>
                        <span className={`inline-flex items-center gap-1.5 ${styles.textMuted}`}>
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Dòng tiền ròng
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setMode('forecast')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300 bg-transparent border-0 cursor-pointer"
                    >
                        <CalendarClock size={13} /> Xem kế hoạch thu chi 90N →
                    </button>
                </div>
            )}
        </div>
    );
}
