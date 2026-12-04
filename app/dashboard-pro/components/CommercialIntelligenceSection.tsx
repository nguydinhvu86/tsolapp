'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    Filter,
    Award,
    Building2,
    ArrowUpRight,
    TrendingUp,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import { DashboardTheme, FunnelStage, SalesPerformer, TopCustomerItem } from '../types';
import { formatVndCompact, formatVndFull } from '../utils';

interface CommercialIntelligenceSectionProps {
    funnel: FunnelStage[];
    topSales: SalesPerformer[];
    topCustomers: TopCustomerItem[];
    theme: DashboardTheme;
    onInspectCustomer: (customer: TopCustomerItem) => void;
}

export function CommercialIntelligenceSection({
    funnel,
    topSales,
    topCustomers,
    theme,
    onInspectCustomer,
}: CommercialIntelligenceSectionProps) {
    const [selectedStageId, setSelectedStageId] = useState<string | null>(null);

    const maxCount = Math.max(1, ...funnel.map(f => f.count));
    const totalPipelineVal = funnel.reduce((s, f) => s + f.value, 0);
    const activeStage = funnel.find(f => f.id === selectedStageId) || funnel[funnel.length - 1];

    const healthConfig = {
        excellent: { label: 'Thanh toán đúng hạn', dot: 'bg-emerald-400', badge: theme === 'cyber' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700' },
        good: { label: 'Đang theo dõi', dot: 'bg-cyan-400', badge: theme === 'cyber' ? 'bg-cyan-500/15 text-cyan-300' : 'bg-sky-50 text-sky-700' },
        warning: { label: 'Cảnh báo công nợ', dot: 'bg-amber-400', badge: theme === 'cyber' ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-50 text-amber-700' },
        critical: { label: 'Quá hạn nghiêm trọng', dot: 'bg-rose-400', badge: theme === 'cyber' ? 'bg-rose-500/15 text-rose-300' : 'bg-rose-50 text-rose-700' },
    };

    return (
        <section id="section-commercial" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 1. Sales Pipeline Funnel (4 Cols) */}
            <div className={`${styles.glassCard} lg:col-span-4 p-5 flex flex-col justify-between`}>
                <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <div>
                            <h3 className={`text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                <Filter size={16} className="text-cyan-400" />
                                Phễu Chuyển Đổi Cơ Hội
                            </h3>
                            <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                Tổng quy mô cơ hội: <strong className={styles.textPrimary}>{formatVndCompact(totalPipelineVal)}</strong>
                            </p>
                        </div>
                        <Link href="/sales/leads" className="text-xs font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                            Quản lý CRM <ArrowUpRight size={13} />
                        </Link>
                    </div>

                    <div className="space-y-2.5">
                        {funnel.map((stage, idx) => {
                            const widthPct = Math.max(24, Math.round((stage.count / maxCount) * 100));
                            const isSelected = selectedStageId === stage.id;
                            return (
                                <button
                                    key={stage.id}
                                    type="button"
                                    onClick={() => setSelectedStageId(isSelected ? null : stage.id)}
                                    className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                                        isSelected
                                            ? 'border-cyan-400/60 bg-cyan-500/10'
                                            : `${styles.subtleSurface} hover:border-cyan-400/35`
                                    }`}
                                >
                                    <div className="flex items-center justify-between text-xs mb-1.5">
                                        <span className={`font-bold flex items-center gap-1.5 ${styles.textPrimary}`}>
                                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: stage.color }} />
                                            {stage.label}
                                        </span>
                                        <span className={`font-extrabold ${styles.textPrimary}`}>
                                            {stage.count} <span className={`font-medium text-[11px] ${styles.textMuted}`}>• {formatVndCompact(stage.value)}</span>
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                            <div
                                                className="h-full rounded-full transition-all duration-700"
                                                style={{
                                                    width: `${widthPct}%`,
                                                    background: `linear-gradient(90deg, ${stage.color}, ${stage.color}bb)`,
                                                }}
                                            />
                                        </div>
                                        {idx > 0 && (
                                            <span className={`text-[10.5px] font-bold w-10 text-right ${styles.textMuted}`}>
                                                {stage.conversionFromPrev}%
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {activeStage && (
                    <div className={`mt-4 pt-3 border-t flex items-center justify-between text-xs`} style={{ borderColor: 'var(--dp-border)' }}>
                        <span className={styles.textMuted}>
                            Giai đoạn đang xem: <strong className={styles.textPrimary}>{activeStage.label}</strong>
                        </span>
                        <span className="font-bold text-emerald-400">
                            {formatVndCompact(activeStage.value)}
                        </span>
                    </div>
                )}
            </div>

            {/* 2. Sales Team Performance (4 Cols) */}
            <div className={`${styles.glassCard} lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between`}>
                <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="min-w-0">
                            <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                <Award size={16} className="text-amber-400 shrink-0" />
                                <span className="truncate">Hiệu Suất Kinh Doanh Kỳ</span>
                            </h3>
                            <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                Tỷ trọng đóng góp doanh thu và số hóa đơn phát hành trong kỳ
                            </p>
                        </div>
                        <Link href="/leaderboard" className="text-xs font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5 shrink-0">
                            Chi tiết <ArrowUpRight size={13} />
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {topSales.length === 0 ? (
                            <div className={`text-xs py-8 text-center rounded-xl border ${styles.subtleSurface} ${styles.textMuted}`}>
                                Chưa phát sinh hóa đơn bán hàng trong kỳ báo cáo.
                            </div>
                        ) : (
                        topSales.map((person, index) => {
                            const pct = Math.min(100, Math.max(0, Math.round(person.sharePct)));
                            const rankColors = [
                                'from-amber-400 to-orange-500 text-slate-950',
                                'from-slate-300 to-slate-400 text-slate-950',
                                'from-amber-600 to-amber-700 text-white',
                                'from-slate-600 to-slate-700 text-white',
                            ];
                            return (
                                <div key={person.id} className={`p-3 rounded-xl border ${styles.subtleSurface} space-y-2`}>
                                    <div className="flex items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={`w-8 h-8 rounded-xl bg-gradient-to-br ${rankColors[index] || rankColors[3]} flex items-center justify-center font-extrabold text-xs shrink-0 shadow-sm`}>
                                                #{index + 1}
                                            </div>
                                            <div className="min-w-0">
                                                <div className={`text-xs font-extrabold truncate flex items-center gap-1.5 ${styles.textPrimary}`}>
                                                    <span className="truncate">{person.name}</span>
                                                </div>
                                                <div className={`text-[11px] truncate ${styles.textMuted}`}>
                                                    {person.dealsClosed} hóa đơn{person.conversionRate !== null ? ` • Chốt Lead ${person.conversionRate}%` : ''}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className={`text-xs font-extrabold ${styles.textPrimary}`} title={formatVndFull(person.revenue)}>
                                                {formatVndCompact(person.revenue)}
                                            </div>
                                            {person.trend !== null ? (
                                                <div className={`text-[10.5px] font-bold inline-flex items-center gap-0.5 ${person.trend >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                    <TrendingUp size={10} /> {person.trend >= 0 ? '+' : ''}{person.trend}%
                                                </div>
                                            ) : (
                                                <div className={`text-[10px] font-semibold ${styles.textMuted}`}>
                                                    Kỳ trước: 0 ₫
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                            <div
                                                className="h-full rounded-full transition-all duration-700"
                                                style={{
                                                    width: `${pct}%`,
                                                    background: index === 0
                                                        ? 'linear-gradient(90deg, #10b981, #22d3ee)'
                                                        : 'linear-gradient(90deg, #6366f1, #22d3ee)',
                                                }}
                                            />
                                        </div>
                                        <span className={`text-[10.5px] font-bold w-11 text-right ${styles.textMuted}`}>
                                            {person.sharePct}%
                                        </span>
                                    </div>
                                </div>
                            );
                        })
                        )}
                    </div>
                </div>
            </div>

            {/* 3. Key Accounts & Receivables Status (4 Cols) */}
            <div className={`${styles.glassCard} lg:col-span-4 p-5 flex flex-col justify-between`}>
                <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <div>
                            <h3 className={`text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                <Building2 size={16} className="text-emerald-400" />
                                Khách Hàng Trọng Điểm
                            </h3>
                            <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                Chọn đối tác để xem báo cáo doanh số và tình trạng thanh toán
                            </p>
                        </div>
                        <Link href="/customers" className="text-xs font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                            Danh bạ KH <ArrowUpRight size={13} />
                        </Link>
                    </div>

                    <div className="space-y-2.5">
                        {topCustomers.length === 0 ? (
                            <div className={`text-xs py-8 text-center ${styles.textMuted}`}>
                                Chưa phát sinh dữ liệu khách hàng trong kỳ báo cáo.
                            </div>
                        ) : (
                            topCustomers.map((cust) => {
                                const h = healthConfig[cust.health];
                                return (
                                    <button
                                        key={cust.id}
                                        type="button"
                                        onClick={() => onInspectCustomer(cust)}
                                        className={`w-full text-left p-3 rounded-xl border ${styles.subtleSurface} hover:border-cyan-400/45 transition-all cursor-pointer group`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className={`text-xs font-extrabold truncate group-hover:text-cyan-400 transition-colors ${styles.textPrimary}`}>
                                                    {cust.name}
                                                </div>
                                                <div className={`text-[11px] mt-0.5 flex items-center gap-2 ${styles.textMuted}`}>
                                                    <span>{cust.invoicesCount} hóa đơn</span>
                                                    <span>•</span>
                                                    <span>Giao dịch: {cust.lastOrderLabel}</span>
                                                </div>
                                            </div>
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${h.badge}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${h.dot}`} />
                                                {h.label}
                                            </span>
                                        </div>

                                        <div className="mt-2 pt-2 border-t flex items-center justify-between text-[11.5px]" style={{ borderColor: 'var(--dp-border)' }}>
                                            <span className={styles.textMuted} title={formatVndFull(cust.revenue)}>
                                                Doanh số: <strong className={styles.textPrimary}>{formatVndCompact(cust.revenue)}</strong>
                                            </span>
                                            {cust.debt > 0 ? (
                                                <span className="inline-flex items-center gap-1 font-bold text-rose-400">
                                                    <AlertCircle size={12} /> Dư nợ {formatVndCompact(cust.debt)}
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                                                    <CheckCircle2 size={12} /> Thanh toán đủ
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
