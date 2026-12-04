'use client';

import React from 'react';
import {
    TrendingUp,
    TrendingDown,
    DollarSign,
    Wallet,
    ShieldAlert,
    LineChart as LineChartIcon,
    ArrowUpRight,
    Minus,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import { DashboardTheme, KpiSummary } from '../types';
import { calcGrowthPct, formatVndCompact, formatVndFull } from '../utils';

interface TelemetryKpiGridProps {
    kpi: KpiSummary;
    canViewLiquidity: boolean;
    theme: DashboardTheme;
    onInspectKpi: (kpiKey: 'revenue' | 'cash' | 'debt' | 'profit') => void;
}

function MiniSparkline({ points, color, id }: { points: number[]; color: string; id: string }) {
    const safe = points.length >= 2 ? points : [0, points[0] ?? 0];
    const min = Math.min(...safe);
    const max = Math.max(...safe);
    const isFlat = max === min;
    const range = max - min || 1;
    const width = 88;
    const height = 32;

    const coords = safe.map((val, idx) => {
        const x = (idx / (safe.length - 1)) * width;
        const y = isFlat ? height / 2 : height - 4 - ((val - min) / range) * (height - 8);
        return { x, y };
    });

    const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
    const last = coords[coords.length - 1];

    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0 hidden xs:block">
            <defs>
                <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={color} stopOpacity="0.0" />
                </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#spark-${id})`} />
            <path d={linePath} fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={last.x} cy={last.y} r="3" fill={color} />
            <circle cx={last.x} cy={last.y} r="6" fill={color} opacity="0.2" />
        </svg>
    );
}

export function TelemetryKpiGrid({ kpi, canViewLiquidity, theme, onInspectKpi }: TelemetryKpiGridProps) {
    const revGrowth = calcGrowthPct(kpi.revenue, kpi.revenuePrev);
    const cashGrowth = calcGrowthPct(kpi.cashCollected, kpi.cashCollectedPrev);
    const netCashGrowth = calcGrowthPct(kpi.netCashFlow, kpi.netCashFlowPrev);

    const collectionRatio =
        kpi.revenue > 0 ? Math.min(100, Math.round((kpi.cashCollected / kpi.revenue) * 100)) : null;

    const cards = [
        {
            key: 'revenue' as const,
            title: 'Doanh Thu Ghi Nhận',
            value: formatVndCompact(kpi.revenue),
            fullValue: formatVndFull(kpi.revenue),
            badgeText:
                revGrowth === null
                    ? 'Mới phát sinh'
                    : `${revGrowth >= 0 ? '+' : ''}${revGrowth}%`,
            badgeGood: revGrowth === null ? true : revGrowth >= 0,
            badgeNeutral: revGrowth === 0,
            subLabel: `Kỳ trước: ${formatVndCompact(kpi.revenuePrev)}`,
            spark: kpi.revenueSpark,
            color: '#10b981',
            accentClass: styles.accentBarEmerald,
            icon: DollarSign,
            iconStyle:
                theme === 'cyber'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200',
            footerLeft: `${kpi.invoicesCount} hóa đơn kỳ này`,
            footerRight: `Trước thuế: ${formatVndCompact(kpi.revenueSubTotal)}`,
            progressPct:
                kpi.revenuePrev > 0
                    ? Math.min(100, Math.round((kpi.revenue / kpi.revenuePrev) * 100))
                    : kpi.revenue > 0
                        ? 100
                        : 0,
        },
        {
            key: 'cash' as const,
            title: 'Dòng Tiền Thực Thu',
            value: formatVndCompact(kpi.cashCollected),
            fullValue: formatVndFull(kpi.cashCollected),
            badgeText:
                cashGrowth === null
                    ? 'Mới phát sinh'
                    : `${cashGrowth >= 0 ? '+' : ''}${cashGrowth}%`,
            badgeGood: cashGrowth === null ? true : cashGrowth >= 0,
            badgeNeutral: cashGrowth === 0,
            subLabel: `Kỳ trước: ${formatVndCompact(kpi.cashCollectedPrev)}`,
            spark: kpi.cashSpark,
            color: '#22d3ee',
            accentClass: styles.accentBarCyan,
            icon: Wallet,
            iconStyle:
                theme === 'cyber'
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25'
                    : 'bg-sky-50 text-sky-700 border-sky-200',
            footerLeft: `${kpi.paymentsCount} phiếu thu kỳ này`,
            footerRight: canViewLiquidity
                ? `Thanh khoản: ${formatVndCompact(kpi.totalLiquidity)}`
                : collectionRatio !== null
                    ? `Thu / HĐ kỳ: ${collectionRatio}%`
                    : 'Thu công nợ tồn kỳ',
            progressPct: collectionRatio ?? (kpi.cashCollected > 0 ? 100 : 0),
        },
        {
            key: 'debt' as const,
            title: 'Công Nợ Phải Thu Quá Hạn',
            value: formatVndCompact(kpi.overdueDebt),
            fullValue: formatVndFull(kpi.overdueDebt),
            badgeText: `${kpi.overdueRatioOfAr}% tổng AR`,
            badgeGood: kpi.overdueDebt === 0 || kpi.overdueRatioOfAr < 25,
            badgeNeutral: kpi.overdueDebt === 0,
            subLabel: `${kpi.overdueInvoiceCount} hóa đơn quá hạn thanh toán`,
            spark: kpi.debtSpark,
            color: '#fb7185',
            accentClass: styles.accentBarRose,
            icon: ShieldAlert,
            iconStyle:
                theme === 'cyber'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/25'
                    : 'bg-rose-50 text-rose-700 border-rose-200',
            footerLeft: `Tồn trước kỳ: ${formatVndCompact(kpi.overdueDebtPrev)}`,
            footerRight: kpi.overdueDebt === 0 ? 'An toàn' : 'Cần đôn đốc thu hồi',
            progressPct: Math.min(100, Math.round(kpi.overdueRatioOfAr)),
        },
        {
            key: 'profit' as const,
            title: 'Dòng Tiền Ròng (Thu − Chi)',
            value: formatVndCompact(kpi.netCashFlow),
            fullValue: formatVndFull(kpi.netCashFlow),
            badgeText:
                netCashGrowth === null
                    ? kpi.netCashFlow >= 0
                        ? 'Dương kỳ'
                        : 'Âm kỳ'
                    : `${netCashGrowth >= 0 ? '+' : ''}${netCashGrowth}%`,
            badgeGood: kpi.netCashFlow >= 0,
            badgeNeutral: kpi.netCashFlow === 0,
            subLabel: `Kỳ trước: ${formatVndCompact(kpi.netCashFlowPrev)}`,
            spark: kpi.profitSpark,
            color: '#a78bfa',
            accentClass: styles.accentBarViolet,
            icon: LineChartIcon,
            iconStyle:
                theme === 'cyber'
                    ? 'bg-violet-500/15 text-violet-300 border-violet-400/25'
                    : 'bg-violet-50 text-violet-700 border-violet-200',
            footerLeft: `Chi thực tế: ${formatVndCompact(kpi.cashOutflowTotal)}`,
            footerRight: `Biên dòng tiền: ${kpi.cashMarginPct}%`,
            progressPct: Math.min(100, Math.max(0, Math.round(kpi.cashMarginPct))),
        },
    ];

    return (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {cards.map((card) => {
                const Icon = card.icon;
                const badgeClass = card.badgeNeutral
                    ? theme === 'cyber'
                        ? 'bg-slate-500/15 text-slate-300 border-slate-400/30'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    : card.badgeGood
                        ? theme === 'cyber'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : theme === 'cyber'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                            : 'bg-rose-50 text-rose-700 border-rose-200';

                return (
                    <button
                        key={card.key}
                        type="button"
                        onClick={() => onInspectKpi(card.key)}
                        className={`${styles.glassCard} ${styles.glassCardInteractive} text-left p-3.5 sm:p-5 w-full group`}
                        title={`${card.fullValue} — Nhấn để xem phân tích chi tiết`}
                    >
                        <div className={card.accentClass} />

                        <div className="flex items-start justify-between gap-2 mb-2.5 sm:mb-3">
                            <div className="min-w-0 flex-1">
                                <div className={`text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 ${styles.textMuted}`}>
                                    <span className="truncate">{card.title}</span>
                                    <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-cyan-400 shrink-0" />
                                </div>
                                <div className={`text-xl sm:text-[26px] font-extrabold tracking-tight mt-1 truncate ${styles.textPrimary}`}>
                                    {card.value}
                                </div>
                            </div>
                            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconStyle}`}>
                                <Icon size={18} strokeWidth={2.2} />
                            </div>
                        </div>

                        <div className="flex items-end justify-between gap-2 mb-3">
                            <div className="space-y-1 min-w-0">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${badgeClass}`}>
                                    {card.badgeNeutral ? (
                                        <Minus size={10} />
                                    ) : card.badgeGood ? (
                                        <TrendingUp size={10} />
                                    ) : (
                                        <TrendingDown size={10} />
                                    )}
                                    {card.badgeText}
                                </span>
                                <div className={`text-[10.5px] sm:text-[11px] font-medium truncate ${styles.textMuted}`}>
                                    {card.subLabel}
                                </div>
                            </div>
                            <MiniSparkline points={card.spark} color={card.color} id={card.key} />
                        </div>

                        <div className="space-y-1.5">
                            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                <div
                                    className="h-full rounded-full transition-all duration-700"
                                    style={{
                                        width: `${Math.min(100, Math.max(0, card.progressPct))}%`,
                                        backgroundColor: card.color,
                                    }}
                                />
                            </div>
                            <div className={`flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-medium ${styles.textMuted}`}>
                                <span className="truncate">{card.footerLeft}</span>
                                <span className={`font-bold shrink-0 ${styles.textSecondary}`}>{card.footerRight}</span>
                            </div>
                        </div>
                    </button>
                );
            })}
        </section>
    );
}
