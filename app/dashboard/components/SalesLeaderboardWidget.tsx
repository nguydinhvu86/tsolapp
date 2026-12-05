'use client';

import React, { useState, useMemo } from 'react';
import {
    ComposedChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    Cell,
    CartesianGrid,
    LabelList,
    ReferenceLine,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Trophy,
    Award,
    TrendingUp,
    Calendar,
    ArrowRightLeft,
    ArrowUpRight,
    ArrowDownRight,
    Sparkles
} from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import { ChartTooltipCard, ChartEmptyState, formatCompactVND } from './ChartPrimitives';

interface SalesLeaderboardProps {
    invoices?: any[];
    quotes?: any[];
    leads?: any[];
    users?: any[];
}

function getPeriodRange(key: string, now: Date) {
    const year = now.getFullYear();
    const month = now.getMonth();

    if (key.startsWith('MONTH_')) {
        const parts = key.split('_');
        const y = parseInt(parts[1], 10);
        const m = parseInt(parts[2], 10);
        return {
            start: new Date(y, m, 1, 0, 0, 0, 0),
            end: new Date(y, m + 1, 0, 23, 59, 59, 999),
            label: `Tháng ${m + 1}/${y}`
        };
    }

    switch (key) {
        case 'THIS_MONTH':
            return {
                start: new Date(year, month, 1, 0, 0, 0, 0),
                end: new Date(year, month + 1, 0, 23, 59, 59, 999),
                label: `Tháng ${month + 1}/${year}`
            };
        case 'LAST_MONTH': {
            const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
            const end = new Date(year, month, 0, 23, 59, 59, 999);
            return {
                start,
                end,
                label: `Tháng ${start.getMonth() + 1}/${start.getFullYear()}`
            };
        }
        case 'THIS_QUARTER': {
            const q = Math.floor(month / 3);
            return {
                start: new Date(year, q * 3, 1, 0, 0, 0, 0),
                end: new Date(year, (q + 1) * 3, 0, 23, 59, 59, 999),
                label: `Quý ${q + 1}/${year}`
            };
        }
        case 'LAST_QUARTER': {
            const q = Math.floor(month / 3);
            const prevQ = ((q - 1 + 4) % 4) + 1;
            const prevY = q === 0 ? year - 1 : year;
            return {
                start: new Date(year, (q - 1) * 3, 1, 0, 0, 0, 0),
                end: new Date(year, q * 3, 0, 23, 59, 59, 999),
                label: `Quý ${prevQ}/${prevY}`
            };
        }
        case 'THIS_YEAR':
            return {
                start: new Date(year, 0, 1, 0, 0, 0, 0),
                end: new Date(year, 11, 31, 23, 59, 59, 999),
                label: `Năm ${year}`
            };
        case 'ALL':
            return {
                start: new Date(2000, 0, 1),
                end: new Date(2100, 11, 31),
                label: 'Toàn thời gian'
            };
        default:
            return {
                start: new Date(year, month, 1, 0, 0, 0, 0),
                end: new Date(year, month + 1, 0, 23, 59, 59, 999),
                label: `Tháng ${month + 1}/${year}`
            };
    }
}

function getComparisonRange(
    compKey: string,
    currentRangeKey: string,
    currentRange: { start: Date; end: Date; label: string },
    now: Date
) {
    if (compKey === 'NONE' || currentRangeKey === 'ALL') return null;

    if (compKey === 'PREVIOUS') {
        const start = currentRange.start;
        if (
            currentRangeKey === 'THIS_MONTH' ||
            currentRangeKey.startsWith('MONTH_') ||
            currentRangeKey === 'LAST_MONTH'
        ) {
            const prevStart = new Date(start.getFullYear(), start.getMonth() - 1, 1, 0, 0, 0, 0);
            const prevEnd = new Date(start.getFullYear(), start.getMonth(), 0, 23, 59, 59, 999);
            return {
                start: prevStart,
                end: prevEnd,
                label: `Tháng ${prevStart.getMonth() + 1}/${prevStart.getFullYear()}`
            };
        }
        if (currentRangeKey === 'THIS_QUARTER') {
            const y = now.getFullYear();
            const q = Math.floor(now.getMonth() / 3);
            const prevStart = new Date(y, (q - 1) * 3, 1, 0, 0, 0, 0);
            const prevEnd = new Date(y, q * 3, 0, 23, 59, 59, 999);
            const prevQ = ((q - 1 + 4) % 4) + 1;
            const prevY = q === 0 ? y - 1 : y;
            return { start: prevStart, end: prevEnd, label: `Quý ${prevQ}/${prevY}` };
        }
        if (currentRangeKey === 'THIS_YEAR') {
            const y = now.getFullYear();
            return {
                start: new Date(y - 1, 0, 1, 0, 0, 0, 0),
                end: new Date(y - 1, 11, 31, 23, 59, 59, 999),
                label: `Năm ${y - 1}`
            };
        }
        const diff = currentRange.end.getTime() - currentRange.start.getTime();
        const prevEnd = new Date(currentRange.start.getTime() - 1);
        const prevStart = new Date(prevEnd.getTime() - diff);
        return { start: prevStart, end: prevEnd, label: 'Kỳ trước' };
    }

    if (compKey === 'SAME_LAST_YEAR') {
        const start = currentRange.start;
        const end = currentRange.end;
        const prevStart = new Date(start.getFullYear() - 1, start.getMonth(), start.getDate(), 0, 0, 0, 0);
        const prevEnd = new Date(end.getFullYear() - 1, end.getMonth(), end.getDate(), 23, 59, 59, 999);
        return {
            start: prevStart,
            end: prevEnd,
            label: `Cùng kỳ ${prevStart.getFullYear()}`
        };
    }

    if (compKey.startsWith('MONTH_')) {
        return getPeriodRange(compKey, now);
    }

    return null;
}

function tallyPeriod(
    invoices: any[],
    quotes: any[],
    leads: any[],
    users: any[],
    start: Date,
    end: Date
) {
    const repMap = new Map<
        string,
        {
            id: string;
            name: string;
            avatar?: string | null;
            revenue: number;
            wonQuotes: number;
            totalLeads: number;
        }
    >();

    users.forEach((u) => {
        if (u && u.id) {
            repMap.set(u.id, {
                id: u.id,
                name: u.name || 'Nhân viên',
                avatar: u.avatar,
                revenue: 0,
                wonQuotes: 0,
                totalLeads: 0
            });
        }
    });

    const isInRange = (rawDate: any) => {
        if (!rawDate) return false;
        const t = new Date(rawDate).getTime();
        return !isNaN(t) && t >= start.getTime() && t <= end.getTime();
    };

    let totalRevenue = 0;

    invoices.forEach((inv) => {
        if (inv.status !== 'DRAFT' && inv.status !== 'CANCELLED') {
            const invDate = inv.date || inv.createdAt;
            if (isInRange(invDate)) {
                const rep = inv.salesperson || inv.creator;
                const repId = rep?.id || inv.salespersonId || inv.creatorId;
                const repName = rep?.name || 'Nhân viên';

                if (repId) {
                    if (!repMap.has(repId)) {
                        repMap.set(repId, {
                            id: repId,
                            name: repName,
                            avatar: rep?.avatar,
                            revenue: 0,
                            wonQuotes: 0,
                            totalLeads: 0
                        });
                    }
                    const entry = repMap.get(repId)!;
                    const amount = Number(inv.totalAmount) || 0;
                    entry.revenue += amount;
                    totalRevenue += amount;
                }
            }
        }
    });

    quotes.forEach((q) => {
        if (q.status === 'ACCEPTED') {
            const qDate = q.date || q.createdAt;
            if (isInRange(qDate)) {
                const rep = q.salesperson || q.creator;
                const repId = rep?.id || q.salespersonId || q.creatorId;
                if (repId && repMap.has(repId)) {
                    repMap.get(repId)!.wonQuotes += 1;
                }
            }
        }
    });

    leads.forEach((l) => {
        if (isInRange(l.createdAt)) {
            const repId = l.assignedToId || l.creatorId;
            if (repId && repMap.has(repId)) {
                repMap.get(repId)!.totalLeads += 1;
            }
        }
    });

    return { repMap, totalRevenue };
}

export function SalesLeaderboardWidget({
    invoices = [],
    quotes = [],
    leads = [],
    users = []
}: SalesLeaderboardProps) {
    const [periodKey, setPeriodKey] = useState<string>('THIS_MONTH');
    const [compareKey, setCompareKey] = useState<string>('PREVIOUS');
    const [hoveredRepId, setHoveredRepId] = useState<string | null>(null);

    const now = useMemo(() => new Date(), []);

    const monthOptions = useMemo(() => {
        const list = [];
        for (let i = 0; i < 12; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const y = d.getFullYear();
            const m = d.getMonth();
            list.push({
                key: `MONTH_${y}_${m}`,
                label: `Tháng ${m + 1}/${y}${i === 0 ? ' (Hiện tại)' : ''}`
            });
        }
        return list;
    }, [now]);

    const currentRange = useMemo(() => getPeriodRange(periodKey, now), [periodKey, now]);
    const compareRange = useMemo(
        () => getComparisonRange(compareKey, periodKey, currentRange, now),
        [compareKey, periodKey, currentRange, now]
    );

    const isComparing = !!compareRange;

    const leaderboard = useMemo(() => {
        const { repMap: currentMap, totalRevenue: currentTotal } = tallyPeriod(
            invoices,
            quotes,
            leads,
            users,
            currentRange.start,
            currentRange.end
        );

        let prevMap: Map<string, any> | null = null;
        let prevTotal = 0;
        if (compareRange) {
            const res = tallyPeriod(
                invoices,
                quotes,
                leads,
                users,
                compareRange.start,
                compareRange.end
            );
            prevMap = res.repMap;
            prevTotal = res.totalRevenue;
        }

        const allRepIds = new Set<string>();
        currentMap.forEach((_, id) => allRepIds.add(id));
        if (prevMap) {
            prevMap.forEach((_, id) => allRepIds.add(id));
        }

        const sorted = Array.from(allRepIds)
            .map((id) => {
                const curr = currentMap.get(id) || {
                    id,
                    name: 'Nhân viên',
                    avatar: null,
                    revenue: 0,
                    wonQuotes: 0,
                    totalLeads: 0
                };
                const prev = prevMap?.get(id) || {
                    id,
                    name: curr.name,
                    avatar: curr.avatar,
                    revenue: 0,
                    wonQuotes: 0,
                    totalLeads: 0
                };

                const revenueDiff = curr.revenue - prev.revenue;
                let growthRate: number | null = null;
                if (prev.revenue > 0) {
                    growthRate = ((curr.revenue - prev.revenue) / prev.revenue) * 100;
                } else if (curr.revenue > 0) {
                    growthRate = 100;
                }

                return {
                    id,
                    name: curr.name || prev.name,
                    avatar: curr.avatar || prev.avatar,
                    revenue: curr.revenue,
                    wonQuotes: curr.wonQuotes,
                    totalLeads: curr.totalLeads,
                    prevRevenue: prev.revenue,
                    prevWonQuotes: prev.wonQuotes,
                    prevTotalLeads: prev.totalLeads,
                    revenueDiff,
                    growthRate,
                    isNewInPeriod: prev.revenue === 0 && curr.revenue > 0
                };
            })
            .filter((r) => r.revenue > 0 || r.prevRevenue > 0 || r.wonQuotes > 0 || r.totalLeads > 0)
            .sort((a, b) => {
                if (b.revenue !== a.revenue) return b.revenue - a.revenue;
                return b.prevRevenue - a.prevRevenue;
            })
            .slice(0, 5);

        const totalRevenueDiff = currentTotal - prevTotal;
        let totalGrowthRate: number | null = null;
        if (prevTotal > 0) {
            totalGrowthRate = ((currentTotal - prevTotal) / prevTotal) * 100;
        } else if (currentTotal > 0) {
            totalGrowthRate = 100;
        }

        return {
            ranks: sorted,
            currentTotal,
            prevTotal,
            totalRevenueDiff,
            totalGrowthRate
        };
    }, [invoices, quotes, leads, users, currentRange, compareRange]);

    const REP_COLORS = [
        { start: '#f59e0b', end: '#d97706' },
        { start: '#3b82f6', end: '#2563eb' },
        { start: '#8b5cf6', end: '#7c3aed' },
        { start: '#10b981', end: '#059669' },
        { start: '#64748b', end: '#475569' }
    ];

    const chartItems = leaderboard.ranks.map((rep, idx) => {
        const share =
            leaderboard.currentTotal > 0
                ? (rep.revenue / leaderboard.currentTotal) * 100
                : 0;
        const color = REP_COLORS[idx] || REP_COLORS[0];
        return {
            ...rep,
            shortName:
                rep.name.length > 15 ? rep.name.substring(0, 14) + '...' : rep.name,
            share: share.toFixed(1),
            colorStart: color.start,
            colorEnd: color.end,
            gradientId: `repGrad_${idx}`
        };
    });

    const renderTooltip = ({ active, payload }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const rep = payload[0]?.payload;
        if (!rep) return null;

        const rows = [
            {
                label: currentRange.label,
                value: formatMoney(rep.revenue),
                color: rep.colorStart,
                highlight: true
            }
        ];

        if (isComparing && compareRange) {
            rows.push({
                label: compareRange.label,
                value: formatMoney(rep.prevRevenue),
                color: '#94a3b8',
                highlight: false
            });
        }

        rows.push({
            label: 'Tỷ trọng đội ngũ',
            value: `${rep.share}%`,
            color: undefined,
            highlight: false
        });

        return (
            <ChartTooltipCard
                title={rep.name}
                subtitle={`${rep.wonQuotes} báo giá chốt · ${rep.totalLeads} cơ hội`}
                rows={rows}
                footer={
                    isComparing && (
                        <span className={rep.revenueDiff >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                            Chênh lệch: {rep.revenueDiff >= 0 ? '+' : ''}
                            {formatMoney(rep.revenueDiff)}
                            {rep.growthRate !== null ? ` (${rep.growthRate > 0 ? '+' : ''}${rep.growthRate.toFixed(1)}%)` : ''}
                        </span>
                    )
                }
            />
        );
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:shadow-md transition-shadow flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <Trophy size={19} strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight m-0">
                                Bảng Xếp Hạng Hiệu Suất Bán Hàng
                            </h3>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200/70 whitespace-nowrap">
                                Leaderboard
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                {currentRange.label}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 font-medium mt-1 m-0">
                            Xếp hạng nhân viên kinh doanh dẫn đầu doanh số &amp; chốt báo giá
                        </p>
                    </div>
                </div>

                {/* Total Revenue & Comparison Summary Pill */}
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    <div className="px-3.5 py-1.5 rounded-xl bg-amber-50/70 text-amber-900 border border-amber-200/70 text-xs font-bold flex flex-col items-start sm:items-end shadow-2xs">
                        <div className="flex items-center gap-1.5">
                            <Trophy size={13} className="text-amber-600 shrink-0" />
                            <span className="text-[11px] text-amber-800 font-medium">Tổng Doanh số:</span>
                            <span className="font-mono tabular-nums text-sm font-black text-amber-950">
                                {formatMoney(leaderboard.currentTotal)}
                            </span>
                        </div>
                        {isComparing && (
                            <div className="flex items-center gap-1 text-[10.5px] font-semibold mt-0.5">
                                <span className="text-slate-500 font-normal">vs {compareRange.label}:</span>
                                {leaderboard.totalRevenueDiff > 0 ? (
                                    <span className="text-emerald-700 inline-flex items-center gap-0.5">
                                        <ArrowUpRight size={12} strokeWidth={2.5} />
                                        +{leaderboard.totalGrowthRate?.toFixed(1)}% (+{formatMoney(leaderboard.totalRevenueDiff)})
                                    </span>
                                ) : leaderboard.totalRevenueDiff < 0 ? (
                                    <span className="text-rose-600 inline-flex items-center gap-0.5">
                                        <ArrowDownRight size={12} strokeWidth={2.5} />
                                        {leaderboard.totalGrowthRate?.toFixed(1)}% ({formatMoney(leaderboard.totalRevenueDiff)})
                                    </span>
                                ) : (
                                    <span className="text-slate-500">0% (Bằng nhau)</span>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Period Selection & Comparison Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 py-2.5 px-3 bg-slate-50/90 rounded-xl border border-slate-200/80 my-3.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1 mr-1">
                        <Calendar size={13} className="text-amber-600" />
                        Giai đoạn:
                    </span>

                    {[
                        { k: 'THIS_MONTH', lbl: 'Tháng này' },
                        { k: 'LAST_MONTH', lbl: 'Tháng trước' },
                        { k: 'THIS_QUARTER', lbl: 'Quý này' },
                        { k: 'THIS_YEAR', lbl: 'Năm nay' },
                    ].map(btn => (
                        <button
                            key={btn.k}
                            type="button"
                            onClick={() => setPeriodKey(btn.k)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                periodKey === btn.k
                                    ? 'bg-amber-500 text-white shadow-2xs'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                            {btn.lbl}
                        </button>
                    ))}

                    <select
                        value={periodKey}
                        onChange={(e) => setPeriodKey(e.target.value)}
                        className="px-2 py-1 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 focus:outline-none focus:border-amber-500 cursor-pointer shadow-2xs"
                        title="Chọn tháng cụ thể"
                    >
                        <optgroup label="Kỳ thống kê">
                            <option value="THIS_MONTH">Tháng này (Hiện tại)</option>
                            <option value="LAST_MONTH">Tháng trước</option>
                            <option value="THIS_QUARTER">Quý này</option>
                            <option value="LAST_QUARTER">Quý trước</option>
                            <option value="THIS_YEAR">Năm nay</option>
                            <option value="ALL">Toàn thời gian</option>
                        </optgroup>
                        <optgroup label="Từng tháng cụ thể">
                            {monthOptions.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                    {opt.label}
                                </option>
                            ))}
                        </optgroup>
                    </select>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                        <ArrowRightLeft size={13} className="text-indigo-600" />
                        So sánh:
                    </span>
                    <select
                        value={compareKey}
                        onChange={(e) => setCompareKey(e.target.value)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 focus:outline-none focus:border-indigo-500 cursor-pointer shadow-2xs"
                    >
                        <option value="PREVIOUS">Kỳ trước liền kề</option>
                        <option value="SAME_LAST_YEAR">Cùng kỳ năm ngoái</option>
                        <optgroup label="So sánh với tháng">
                            {monthOptions.map((opt) => (
                                <option key={`comp_${opt.key}`} value={opt.key}>
                                    {opt.label}
                                </option>
                            ))}
                        </optgroup>
                        <option value="NONE">Không so sánh</option>
                    </select>
                </div>
            </div>

            {leaderboard.ranks.length === 0 ? (
                <ChartEmptyState
                    icon={<Award size={22} />}
                    title={`Chưa có dữ liệu doanh số trong ${currentRange.label}`}
                    description="Hãy thử chọn kỳ thống kê khác hoặc kiểm tra trạng thái hóa đơn."
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    {/* Left: Vertical Telemetry Column Chart + Team Avg Reference Line */}
                    {(() => {
                        const hasCompareData = isComparing && chartItems.some((item) => (item.prevRevenue || 0) > 0);
                        const teamAvg = chartItems.length > 1
                            ? chartItems.reduce((s, r) => s + (r.revenue || 0), 0) / chartItems.length
                            : 0;
                        return (
                            <div className="lg:col-span-7 bg-gradient-to-b from-slate-50/90 to-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                                    <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-950 text-amber-300 text-[10px] font-mono font-bold tracking-wider">
                                            PERF
                                        </span>
                                        <span>Biểu Đồ Doanh Số Theo Nhân Viên</span>
                                    </span>

                                    {isComparing ? (
                                        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium">
                                            <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold whitespace-nowrap">
                                                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                                                <span>{currentRange.label}</span>
                                            </span>
                                            {hasCompareData ? (
                                                <span className="inline-flex items-center gap-1.5 text-slate-500 whitespace-nowrap">
                                                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
                                                    <span>{compareRange.label}</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold whitespace-nowrap">
                                                    {compareRange.label}: 0 ₫
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-[11px] font-mono font-semibold text-slate-400">Đơn vị: VNĐ</span>
                                    )}
                                </div>

                                <div className="w-full h-[245px] shrink-0">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart
                                            data={chartItems}
                                            margin={{ top: 24, right: 16, left: 4, bottom: 6 }}
                                            barGap={6}
                                        >
                                            <defs>
                                                {chartItems.map((item) => (
                                                    <linearGradient
                                                        key={item.gradientId}
                                                        id={item.gradientId}
                                                        x1="0"
                                                        y1="0"
                                                        x2="0"
                                                        y2="1"
                                                    >
                                                        <stop offset="0%" stopColor={item.colorEnd} stopOpacity={1} />
                                                        <stop offset="100%" stopColor={item.colorStart} stopOpacity={0.82} />
                                                    </linearGradient>
                                                ))}
                                                <linearGradient id="compGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#64748b" stopOpacity={0.9} />
                                                    <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.7} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis
                                                dataKey="shortName"
                                                axisLine={{ stroke: '#cbd5e1' }}
                                                tickLine={false}
                                                tick={{ fill: '#1e293b', fontSize: 11.5, fontWeight: 700 }}
                                            />
                                            <YAxis
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fill: '#64748b', fontSize: 11 }}
                                                tickFormatter={formatCompactVND}
                                                width={56}
                                            />
                                            <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
                                            {teamAvg > 0 && (
                                                <ReferenceLine
                                                    y={teamAvg}
                                                    stroke="#059669"
                                                    strokeDasharray="4 4"
                                                    label={{
                                                        value: `TB: ${formatCompactVND(teamAvg)}`,
                                                        position: 'insideTopRight',
                                                        fill: '#059669',
                                                        fontSize: 10,
                                                        fontWeight: 700
                                                    }}
                                                />
                                            )}
                                            {hasCompareData && (
                                                <Bar
                                                    dataKey="prevRevenue"
                                                    name={compareRange.label}
                                                    fill="url(#compGrad)"
                                                    radius={[8, 8, 0, 0]}
                                                    maxBarSize={34}
                                                    isAnimationActive={false}
                                                />
                                            )}
                                            <Bar
                                                dataKey="revenue"
                                                name={currentRange.label}
                                                radius={[10, 10, 0, 0]}
                                                maxBarSize={hasCompareData ? 34 : 54}
                                                isAnimationActive={false}
                                            >
                                                {chartItems.map((entry) => (
                                                    <Cell
                                                        key={`cell-${entry.id}`}
                                                        fill={`url(#${entry.gradientId})`}
                                                        fillOpacity={hoveredRepId && hoveredRepId !== entry.id ? 0.35 : 1}
                                                    />
                                                ))}
                                                <LabelList
                                                    dataKey="revenue"
                                                    position="top"
                                                    formatter={(v: any) => formatCompactVND(Number(v) || 0)}
                                                    style={{ fill: '#0f172a', fontSize: '11px', fontWeight: 800, fontFamily: 'ui-monospace, monospace' }}
                                                />
                                            </Bar>
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="mt-2 pt-2.5 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] text-slate-500 flex-wrap">
                                    <span>
                                        Dẫn đầu: <strong className="text-slate-800">{chartItems[0]?.name}</strong> ({chartItems[0]?.share}%)
                                    </span>
                                    <span className="font-mono font-semibold text-slate-600">
                                        {leaderboard.ranks.length} nhân sự phát sinh doanh số
                                    </span>
                                </div>
                            </div>
                        );
                    })()}

                    {/* Right: Rep Cards synced with chart */}
                    <div className="lg:col-span-5 flex flex-col justify-between gap-2">
                        {chartItems.map((rep, idx) => {
                            const isTop1 = idx === 0;
                            const isHovered = hoveredRepId === rep.id;

                            return (
                                <div
                                    key={rep.id}
                                    onMouseEnter={() => setHoveredRepId(rep.id)}
                                    onMouseLeave={() => setHoveredRepId(null)}
                                    className={`p-3 rounded-xl border transition-all duration-150 ${
                                        isTop1
                                            ? 'bg-gradient-to-r from-amber-50/80 to-white border-amber-200 ring-1 ring-amber-200/50'
                                            : 'bg-white border-slate-200/80 hover:border-slate-300'
                                    } ${isHovered ? 'shadow-sm -translate-x-0.5' : 'hover:shadow-2xs'}`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-1">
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
                                                <h4 className="text-xs font-bold text-slate-900 truncate m-0">{rep.name}</h4>
                                                <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 mt-0.5">
                                                    <span>{rep.wonQuotes} BG chốt</span>
                                                    <span>·</span>
                                                    <span>{rep.totalLeads} cơ hội</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span className="text-xs font-mono tabular-nums font-black text-emerald-700 block">
                                                {formatMoney(rep.revenue)}
                                            </span>
                                            <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800">
                                                {rep.share}%
                                            </span>
                                        </div>
                                    </div>

                                    {isComparing && (
                                        <div className="pt-1.5 mt-1.5 border-t border-slate-100 flex items-center justify-between text-[10.5px] gap-2 flex-wrap">
                                            <span className="text-slate-400 truncate">
                                                {compareRange.label}:{' '}
                                                <strong className="text-slate-600 font-mono tabular-nums">
                                                    {formatMoney(rep.prevRevenue)}
                                                </strong>
                                            </span>

                                            {rep.prevRevenue === 0 && rep.revenue > 0 ? (
                                                <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 border border-emerald-200/60">
                                                    <Sparkles size={10} className="text-emerald-500" />
                                                    Mới phát sinh
                                                </span>
                                            ) : rep.revenueDiff > 0 ? (
                                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded text-[10px] shrink-0 border border-emerald-200/60">
                                                    <ArrowUpRight size={11} strokeWidth={2.5} className="text-emerald-600" />
                                                    +{rep.growthRate?.toFixed(1)}%
                                                </span>
                                            ) : rep.revenueDiff < 0 ? (
                                                <span className="inline-flex items-center gap-0.5 text-rose-700 font-bold bg-rose-50 px-1.5 py-0.5 rounded text-[10px] shrink-0 border border-rose-200/60">
                                                    <ArrowDownRight size={11} strokeWidth={2.5} className="text-rose-600" />
                                                    {rep.growthRate?.toFixed(1)}%
                                                </span>
                                            ) : (
                                                <span className="text-slate-400 text-[10px] shrink-0">0%</span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
