'use client';

import React, { useState, useEffect } from 'react';
import {
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    Radar,
    Tooltip,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { Landmark, Wallet, ShieldCheck, Lock } from 'lucide-react';
import styles from '../DashboardPro.module.css';
import { DashboardTheme, FinanceAccountItem, RadarMetric } from '../types';
import { formatVndCompact, formatVndFull } from '../utils';

interface EnterpriseRadarLiquidityProps {
    radarMetrics: RadarMetric[];
    financeAccounts: FinanceAccountItem[];
    totalLiquidity: number;
    canViewLiquidity: boolean;
    theme: DashboardTheme;
}

export function EnterpriseRadarLiquidity({
    radarMetrics,
    financeAccounts,
    totalLiquidity,
    canViewLiquidity,
    theme,
}: EnterpriseRadarLiquidityProps) {
    const [isMounted, setIsMounted] = useState(false);
    useEffect(() => {
        setIsMounted(true);
    }, []);

    const gridStroke = theme === 'cyber' ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.12)';
    const labelFill = theme === 'cyber' ? '#cbd5e1' : '#334155';
    const avgScore =
        radarMetrics.length > 0
            ? Math.round(radarMetrics.reduce((s, r) => s + r.current, 0) / radarMetrics.length)
            : 0;

    const statusBadge =
        avgScore >= 75
            ? { label: 'Hiệu suất tốt', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/25' }
            : avgScore >= 50
                ? { label: 'Cần theo dõi', cls: 'bg-amber-500/15 text-amber-400 border-amber-400/25' }
                : { label: 'Cần cải thiện', cls: 'bg-rose-500/15 text-rose-400 border-rose-400/25' };

    return (
        <div className={`${styles.glassCard} p-4 sm:p-5 flex flex-col justify-between h-full gap-4`}>
            {/* Top: Radar */}
            <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="min-w-0">
                        <h3 className={`text-sm sm:text-base font-extrabold tracking-tight ${styles.textPrimary}`}>
                            Đánh Giá Hiệu Suất 6 Trụ Cột
                        </h3>
                        <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                            Tính trực tiếp từ dữ liệu thực trong phạm vi được phân quyền
                        </p>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border shrink-0 ${statusBadge.cls}`}>
                        <ShieldCheck size={12} /> {statusBadge.label} ({avgScore}%)
                    </span>
                </div>

                <div className="w-full h-[205px] sm:h-[215px]">
                    {!isMounted ? (
                        <div className={`w-full h-full rounded-2xl border ${styles.subtleSurface} flex items-center justify-center text-xs ${styles.textMuted}`}>
                            Đang khởi tạo biểu đồ Radar...
                        </div>
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <RadarChart cx="50%" cy="52%" outerRadius="62%" data={radarMetrics}>
                                <PolarGrid stroke={gridStroke} />
                                <PolarAngleAxis
                                    dataKey="axis"
                                    tick={{ fill: labelFill, fontSize: 10.5, fontWeight: 600 }}
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: 'var(--dp-tooltip-bg)',
                                        borderColor: 'var(--dp-border-strong)',
                                        borderRadius: 12,
                                        fontSize: 12,
                                        color: 'var(--dp-text-primary)',
                                    }}
                                />
                                <Radar
                                    name="Chuẩn tham chiếu"
                                    dataKey="target"
                                    stroke="#818cf8"
                                    strokeDasharray="4 4"
                                    strokeWidth={1.6}
                                    fill="#818cf8"
                                    fillOpacity={0.1}
                                />
                                <Radar
                                    name="Thực tế"
                                    dataKey="current"
                                    stroke="#22d3ee"
                                    strokeWidth={2.4}
                                    fill="#10b981"
                                    fillOpacity={0.28}
                                />
                            </RadarChart>
                        </ResponsiveContainer>
                    )}
                </div>
            </div>

            {/* Bottom: Liquidity Vault (strictly gated by RBAC) */}
            <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--dp-border)' }}>
                <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold uppercase tracking-wider ${styles.textMuted}`}>
                        Thanh Khoản &amp; Tài Khoản
                    </span>
                    {canViewLiquidity ? (
                        <span
                            className={`text-sm font-extrabold ${totalLiquidity >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                            title={formatVndFull(totalLiquidity)}
                        >
                            {formatVndCompact(totalLiquidity)}
                        </span>
                    ) : (
                        <span className={`inline-flex items-center gap-1 text-[10.5px] font-semibold ${styles.textMuted}`}>
                            <Lock size={11} /> Bảo mật tài chính
                        </span>
                    )}
                </div>

                {!canViewLiquidity ? (
                    <div className={`p-3 rounded-xl border text-xs text-center ${styles.subtleSurface} ${styles.textMuted}`}>
                        Số dư ngân hàng và quỹ tiền mặt chỉ hiển thị ở phạm vi Toàn doanh nghiệp với tài khoản có quyền Kế toán / Ban Giám Đốc.
                    </div>
                ) : (
                    <div className="space-y-2">
                        {financeAccounts.length === 0 ? (
                            <div className={`text-xs py-2 text-center ${styles.textMuted}`}>
                                Chưa cấu hình tài khoản ngân hàng / quỹ tiền mặt
                            </div>
                        ) : (
                            financeAccounts.slice(0, 4).map((acc) => {
                                const absTotal = financeAccounts.reduce((s, a) => s + Math.abs(a.balance), 0);
                                const share = absTotal > 0 ? Math.round((Math.abs(acc.balance) / absTotal) * 100) : 0;
                                return (
                                    <div key={acc.id} className={`p-2.5 rounded-xl border ${styles.subtleSurface}`}>
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                    acc.type === 'BANK'
                                                        ? 'bg-cyan-500/15 text-cyan-400'
                                                        : 'bg-amber-500/15 text-amber-400'
                                                }`}>
                                                    {acc.type === 'BANK' ? <Landmark size={14} /> : <Wallet size={14} />}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className={`font-bold truncate ${styles.textPrimary}`}>{acc.name}</div>
                                                    <div className={`text-[10.5px] truncate ${styles.textMuted}`}>
                                                        {acc.bankName || (acc.type === 'BANK' ? 'Ngân hàng' : 'Tiền mặt')}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className={`font-extrabold ${acc.balance < 0 ? 'text-rose-400' : styles.textPrimary}`} title={formatVndFull(acc.balance)}>
                                                    {formatVndCompact(acc.balance)}
                                                </div>
                                                <div className={`text-[10px] font-semibold ${styles.textMuted}`}>{share}% tỷ trọng</div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
