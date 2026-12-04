'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    Scale,
    PieChart,
    ShieldAlert,
    ArrowUpRight,
    AlertTriangle,
    Clock,
    TrendingUp,
    CheckCircle2,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import {
    AgingBucket,
    DashboardDivision,
    DashboardTheme,
    ExecutiveRiskAlert,
    ExpenseCategorySlice,
    PnlSummary,
} from '../types';
import { formatVndCompact, formatVndFull } from '../utils';

interface ExecutiveFinanceModuleProps {
    pnl: PnlSummary;
    arAging: AgingBucket[];
    apAging: AgingBucket[];
    expenseBreakdown: ExpenseCategorySlice[];
    riskAlerts: ExecutiveRiskAlert[];
    division: DashboardDivision;
    theme: DashboardTheme;
}

const TONE_COLOR_MAP: Record<AgingBucket['riskTone'], { bar: string; text: string; bg: string }> = {
    emerald: { bar: '#10b981', text: 'text-emerald-400', bg: 'bg-emerald-500/15' },
    cyan: { bar: '#06b6d4', text: 'text-cyan-400', bg: 'bg-cyan-500/15' },
    amber: { bar: '#f59e0b', text: 'text-amber-400', bg: 'bg-amber-500/15' },
    orange: { bar: '#f97316', text: 'text-orange-400', bg: 'bg-orange-500/15' },
    rose: { bar: '#f43f5e', text: 'text-rose-400', bg: 'bg-rose-500/15' },
};

export function ExecutiveFinanceModule({
    pnl,
    arAging,
    apAging,
    expenseBreakdown,
    riskAlerts,
    division,
    theme,
}: ExecutiveFinanceModuleProps) {
    const [agingTab, setAgingTab] = useState<'ar' | 'ap'>('ar');

    const activeBuckets = agingTab === 'ar' ? arAging : apAging;
    const totalAging = activeBuckets.reduce((s, b) => s + b.amount, 0);
    const overdueBucketsAmount = activeBuckets
        .filter((b) => b.id !== 'current')
        .reduce((s, b) => s + b.amount, 0);

    const filteredRisks = division === 'all'
        ? riskAlerts
        : riskAlerts.filter((r) => r.division === division);

    return (
        <section id="section-executive-finance" className="space-y-4">
            {/* 1. Executive Risk & Governance Strip (Compact, High-Signal) */}
            {filteredRisks.length > 0 && (
                <div className={`${styles.glassCard} p-4 sm:p-5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                            <ShieldAlert size={16} className="text-rose-400" />
                            <h3 className={`text-sm font-extrabold tracking-tight uppercase ${styles.textPrimary}`}>
                                Cảnh Báo Rủi Ro & Ngoại Lệ Trọng Yếu
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-500/15 text-rose-400 border border-rose-400/30">
                                {filteredRisks.length} hạng mục cần giám sát
                            </span>
                        </div>
                        <span className={`text-[11px] font-medium ${styles.textMuted}`}>
                            Tự động rà soát theo chính sách kiểm soát nội bộ
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {filteredRisks.map((rk) => {
                            const isCritical = rk.severity === 'critical';
                            return (
                                <div
                                    key={rk.id}
                                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                                        isCritical
                                            ? theme === 'cyber'
                                                ? 'bg-rose-500/10 border-rose-400/35'
                                                : 'bg-rose-50/90 border-rose-200'
                                            : theme === 'cyber'
                                                ? 'bg-amber-500/10 border-amber-400/30'
                                                : 'bg-amber-50/90 border-amber-200'
                                    }`}
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider ${
                                                isCritical ? 'text-rose-400' : 'text-amber-400'
                                            }`}>
                                                <AlertTriangle size={11} />
                                                {rk.category}
                                            </span>
                                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                                                isCritical
                                                    ? 'bg-rose-500/20 text-rose-400'
                                                    : 'bg-amber-500/20 text-amber-400'
                                            }`}>
                                                {isCritical ? 'Mức độ cao' : 'Cần lưu ý'}
                                            </span>
                                        </div>
                                        <div className={`text-xs font-bold leading-snug ${styles.textPrimary}`}>
                                            {rk.title}
                                        </div>
                                        <div className={`text-[11px] leading-relaxed ${styles.textMuted}`}>
                                            {rk.impact}
                                        </div>
                                    </div>
                                    <div className="flex justify-end">
                                        <Link
                                            href={rk.href}
                                            className="inline-flex items-center gap-1 text-[11.5px] font-bold text-cyan-400 hover:underline"
                                        >
                                            {rk.actionLabel} <ArrowUpRight size={13} />
                                        </Link>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* 2. CFO Core Bento: AR/AP Aging Matrix (6 Cols) + P&L & Expense Structure (6 Cols) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                {/* LEFT 6 COLS: PHÂN TÍCH TUỔI NỢ PHẢI THU / PHẢI TRẢ */}
                <div className={`${styles.glassCard} xl:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div>
                                <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                    <Scale size={17} className="text-cyan-400 shrink-0" />
                                    Phân Tích Tuổi Nợ (AR / AP Aging)
                                </h3>
                                <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                    Phân loại công nợ theo kỳ hạn thanh toán và chỉ số vòng quay vốn lưu động
                                </p>
                            </div>

                            <div className={`${styles.segmentedGroup} self-start sm:self-auto`}>
                                <button
                                    type="button"
                                    onClick={() => setAgingTab('ar')}
                                    className={`${styles.segmentedItem} ${agingTab === 'ar' ? styles.segmentedItemActive : ''}`}
                                >
                                    Phải thu (AR)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAgingTab('ap')}
                                    className={`${styles.segmentedItem} ${agingTab === 'ap' ? styles.segmentedItemActive : ''}`}
                                >
                                    Phải trả (AP)
                                </button>
                            </div>
                        </div>

                        {/* CFO Working Capital Metrics Strip */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className={`p-3 rounded-xl border ${styles.subtleSurface}`}>
                                <div className={`text-[10.5px] font-semibold ${styles.textMuted}`}>
                                    {agingTab === 'ar' ? 'Tổng dư nợ phải thu' : 'Tổng dư nợ phải trả'}
                                </div>
                                <div className={`text-base font-extrabold mt-0.5 ${styles.textPrimary}`} title={formatVndFull(totalAging)}>
                                    {formatVndCompact(totalAging)}
                                </div>
                            </div>
                            <div className={`p-3 rounded-xl border ${styles.subtleSurface}`}>
                                <div className={`text-[10.5px] font-semibold ${styles.textMuted}`}>
                                    {agingTab === 'ar' ? 'Nợ quá hạn thanh toán' : 'Khoản đến/quá hạn'}
                                </div>
                                <div className={`text-base font-extrabold mt-0.5 ${overdueBucketsAmount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                                    {formatVndCompact(overdueBucketsAmount)}
                                </div>
                            </div>
                            <div className={`p-3 rounded-xl border ${styles.subtleSurface}`}>
                                <div className={`text-[10.5px] font-semibold flex items-center gap-1 ${styles.textMuted}`}>
                                    <Clock size={11} className="text-cyan-400" />
                                    {agingTab === 'ar' ? 'Kỳ thu tiền BQ (DSO)' : 'Kỳ trả tiền BQ (DPO)'}
                                </div>
                                <div className="text-base font-extrabold mt-0.5 text-cyan-400">
                                    {agingTab === 'ar' ? `${pnl.dsoDays} ngày` : `${pnl.dpoDays} ngày`}
                                </div>
                            </div>
                        </div>

                        {/* Stacked Proportional Risk Bar */}
                        <div className="space-y-1.5">
                            <div className="h-3 w-full rounded-full overflow-hidden flex gap-0.5" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                {activeBuckets.map((b) => {
                                    const pct = totalAging > 0 ? (b.amount / totalAging) * 100 : 0;
                                    if (pct <= 0) return null;
                                    return (
                                        <div
                                            key={b.id}
                                            style={{ width: `${pct}%`, backgroundColor: TONE_COLOR_MAP[b.riskTone].bar }}
                                            title={`${b.label}: ${formatVndFull(b.amount)} (${pct.toFixed(1)}%)`}
                                            className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                                        />
                                    );
                                })}
                            </div>
                        </div>

                        {/* Detailed Aging Rows */}
                        <div className="space-y-2">
                            {activeBuckets.map((b) => {
                                const share = totalAging > 0 ? Math.round((b.amount / totalAging) * 100) : 0;
                                const tone = TONE_COLOR_MAP[b.riskTone];
                                return (
                                    <div key={b.id} className={`px-3 py-2.5 rounded-xl border ${styles.subtleSurface} flex items-center justify-between gap-3`}>
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tone.bar }} />
                                            <div className="min-w-0">
                                                <div className={`text-xs font-bold ${styles.textPrimary}`}>{b.label}</div>
                                                <div className={`text-[10.5px] ${styles.textMuted}`}>{b.count} chứng từ • Tỷ trọng {share}%</div>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className={`text-xs font-extrabold ${b.amount > 0 ? styles.textPrimary : styles.textMuted}`} title={formatVndFull(b.amount)}>
                                                {formatVndCompact(b.amount)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-2 border-t flex items-center justify-between text-xs" style={{ borderColor: 'var(--dp-border)' }}>
                        <span className={styles.textMuted}>
                            Chuẩn kiểm soát:{' '}
                            <strong className={styles.textSecondary}>
                                {agingTab === 'ar' ? 'DSO ≤ 35 ngày' : 'DPO ≤ 45 ngày'}
                            </strong>
                        </span>
                        <Link href="/accounting/debts" className="font-bold text-cyan-400 hover:underline inline-flex items-center gap-1">
                            Chi tiết Sổ Công nợ <ArrowUpRight size={13} />
                        </Link>
                    </div>
                </div>

                {/* RIGHT 6 COLS: BÁO CÁO P&L TÓM TẮT & CƠ CẤU CHI PHÍ */}
                <div className={`${styles.glassCard} xl:col-span-6 p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h3 className={`text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                    <PieChart size={17} className="text-emerald-400" />
                                    Báo Cáo P&amp;L Tóm Tắt &amp; Cơ Cấu Chi Phí
                                </h3>
                                <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                    Tổng hợp kết quả kinh doanh và phân bổ chi phí hoạt động theo danh mục
                                </p>
                            </div>
                            <Link href="/executive-bi" className="text-xs font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5 shrink-0">
                                Báo cáo BI <ArrowUpRight size={13} />
                            </Link>
                        </div>

                        {/* Compact Executive P&L Statement */}
                        <div className={`p-3.5 rounded-2xl border ${styles.subtleSurface} space-y-2.5`}>
                            <div className="flex items-center justify-between text-xs">
                                <span className={`font-semibold ${styles.textSecondary}`}>1. Doanh thu thuần ghi nhận</span>
                                <span className={`font-extrabold ${styles.textPrimary}`} title={formatVndFull(pnl.grossRevenue)}>
                                    {formatVndCompact(pnl.grossRevenue)}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                                <span className={styles.textMuted}>2. Giá vốn hàng bán &amp; Chi phí mua hàng NCC</span>
                                <span className="font-bold text-rose-400">-{formatVndCompact(pnl.cogsAndPurchasing)}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: 'var(--dp-border)' }}>
                                <span className={`font-bold ${styles.textPrimary}`}>3. Lợi nhuận gộp (Gross Profit)</span>
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400">
                                        Biên gộp {pnl.grossMarginPct}%
                                    </span>
                                    <span className="font-extrabold text-emerald-400">{formatVndCompact(pnl.grossProfit)}</span>
                                </div>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                                <span className={styles.textMuted}>4. Chi phí bán hàng, quản lý &amp; vận hành (OPEX)</span>
                                <span className="font-bold text-amber-400">-{formatVndCompact(pnl.operatingExpenses)}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm pt-2.5 border-t" style={{ borderColor: 'var(--dp-border)' }}>
                                <span className={`font-extrabold flex items-center gap-1.5 ${styles.textPrimary}`}>
                                    <TrendingUp size={15} className="text-cyan-400" />
                                    Lợi nhuận thuần từ HĐKD
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-400/25">
                                        Biên ròng {pnl.netMarginPct}%
                                    </span>
                                    <span className="font-extrabold text-cyan-400">{formatVndCompact(pnl.netOperatingProfit)}</span>
                                </div>
                            </div>
                        </div>

                        {/* Expense Category Breakdown */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className={`text-xs font-bold uppercase tracking-wider ${styles.textMuted}`}>
                                    Phân bổ cơ cấu chi phí kỳ
                                </span>
                                <span className={`text-xs font-bold ${styles.textSecondary}`}>
                                    Tổng chi: {formatVndCompact(pnl.cogsAndPurchasing + pnl.operatingExpenses)}
                                </span>
                            </div>

                            {expenseBreakdown.length === 0 ? (
                                <div className={`py-6 text-center text-xs rounded-xl border ${styles.subtleSurface} ${styles.textMuted}`}>
                                    Chưa phát sinh dữ liệu chi phí trong kỳ kế toán hiện tại.
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {expenseBreakdown.map((item) => (
                                        <div key={item.name} className="space-y-1">
                                            <div className="flex items-center justify-between text-xs gap-2">
                                                <span className={`font-semibold truncate flex items-center gap-2 ${styles.textSecondary}`}>
                                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                                    {item.name}
                                                </span>
                                                <span className="shrink-0 font-bold">
                                                    <span className={styles.textPrimary}>{formatVndCompact(item.amount)}</span>
                                                    <span className={`ml-1.5 text-[11px] font-semibold ${styles.textMuted}`}>({item.percent}%)</span>
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                                <div
                                                    className="h-full rounded-full transition-all duration-700"
                                                    style={{ width: `${Math.max(4, item.percent)}%`, backgroundColor: item.color }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-2 border-t flex items-center justify-between text-xs" style={{ borderColor: 'var(--dp-border)' }}>
                        <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                            <CheckCircle2 size={13} /> Biên lợi nhuận duy trì trong ngưỡng mục tiêu
                        </span>
                        <Link href="/sales/reports" className="font-bold text-cyan-400 hover:underline inline-flex items-center gap-1">
                            Báo cáo Tài chính <ArrowUpRight size={13} />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
