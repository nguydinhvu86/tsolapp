'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    PieChart,
    Pie,
    Cell,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Target,
    TrendingUp,
    Sparkles,
    BarChart3,
    PieChart as PieChartIcon,
    Award,
    Filter,
} from 'lucide-react';
import { formatCompactVnd } from '../components/SalesStatusStrip';

interface Props {
    leads: any[];
    activeStage?: string;
    onSelectStage?: (stage: string) => void;
}

const STAGE_CONFIG: Record<string, { label: string; shortLabel: string; color: string; order: number }> = {
    NEW: { label: 'Tiếp nhận mới', shortLabel: 'Tiếp nhận mới', color: '#3b82f6', order: 1 },
    CONTACTED: { label: 'Đã liên hệ', shortLabel: 'Đã liên hệ', color: '#0ea5e9', order: 2 },
    QUALIFIED: { label: 'Đang tư vấn', shortLabel: 'Đang tư vấn', color: '#f59e0b', order: 3 },
    PROPOSAL: { label: 'Gửi báo giá', shortLabel: 'Gửi báo giá', color: '#8b5cf6', order: 4 },
    WON: { label: 'Chốt thành công', shortLabel: 'Chốt thắng', color: '#10b981', order: 5 },
    LOST: { label: 'Thất bại', shortLabel: 'Thất bại', color: '#f43f5e', order: 6 },
};

const SOURCE_COLORS = ['#059669', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#64748b'];

export function LeadAnalyticsBar({ leads = [], activeStage, onSelectStage }: Props) {
    const [isMounted, setIsMounted] = useState(false);
    const [donutMode, setDonutMode] = useState<'SCORE' | 'SOURCE'>('SCORE');

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const formatVND = (num: number) =>
        new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(
            num || 0
        );

    const stats = useMemo(() => {
        const totalLeads = leads.length;
        let activeCount = 0;
        let activePipelineValue = 0;
        let wonValue = 0;
        let totalWonCount = 0;
        let totalLostCount = 0;
        let totalScore = 0;
        let scoredCount = 0;

        const stageMap: Record<
            string,
            { stage: string; label: string; shortLabel: string; count: number; value: number; color: string; order: number }
        > = {};
        Object.entries(STAGE_CONFIG).forEach(([k, v]) => {
            stageMap[k] = { stage: k, ...v, count: 0, value: 0 };
        });

        const sourceMap: Record<string, { name: string; count: number; value: number }> = {};
        let hotScoreCount = 0;
        let warmScoreCount = 0;
        let coldScoreCount = 0;

        leads.forEach((l) => {
            const val = Number(l.estimatedValue) || 0;
            const st = l.status || 'NEW';
            const score = Number(l.score) || 0;

            if (score > 0) {
                totalScore += score;
                scoredCount++;
            }
            if (score >= 80) hotScoreCount++;
            else if (score >= 50) warmScoreCount++;
            else coldScoreCount++;

            if (stageMap[st]) {
                stageMap[st].count++;
                stageMap[st].value += val;
            }

            if (['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL'].includes(st)) {
                activeCount++;
                activePipelineValue += val;
            } else if (st === 'WON') {
                wonValue += val;
                totalWonCount++;
            } else if (st === 'LOST') {
                totalLostCount++;
            }

            const src = l.source || 'Trực tiếp / Chưa gán';
            if (!sourceMap[src]) sourceMap[src] = { name: src, count: 0, value: 0 };
            sourceMap[src].count++;
            sourceMap[src].value += val;
        });

        const funnelData = Object.values(stageMap).sort((a, b) => a.order - b.order);

        const sourceData = Object.values(sourceMap)
            .sort((a, b) => b.count - a.count)
            .slice(0, 5)
            .map((s, idx) => ({
                ...s,
                color: SOURCE_COLORS[idx % SOURCE_COLORS.length],
            }));

        const scoreTierData = [
            { name: 'Cơ hội Vàng (≥ 80)', count: hotScoreCount, color: '#10b981' },
            { name: 'Tiềm năng (50 – 79)', count: warmScoreCount, color: '#f59e0b' },
            { name: 'Cần nuôi dưỡng (< 50)', count: coldScoreCount, color: '#64748b' },
        ].filter((item) => item.count > 0);

        const closedDeals = totalWonCount + totalLostCount;
        const winRate = closedDeals > 0 ? Math.round((totalWonCount / closedDeals) * 100) : 0;
        const avgScore = scoredCount > 0 ? Math.round(totalScore / scoredCount) : 0;

        return {
            totalLeads,
            activeCount,
            activePipelineValue,
            wonValue,
            totalWonCount,
            totalLostCount,
            winRate,
            avgScore,
            funnelData,
            sourceData,
            scoreTierData,
        };
    }, [leads]);

    if (!isMounted) return null;

    const activeDonutData = donutMode === 'SCORE' ? stats.scoreTierData : stats.sourceData;

    return (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden animate-in fade-in duration-200">
            {/* Compact 4-Column Executive Metric Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 bg-slate-50/50 border-b border-slate-200/80">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Pipeline Đang Mở
                        </span>
                        <div className="text-base font-extrabold font-mono text-indigo-700 mt-0.5 truncate">
                            {formatVND(stats.activePipelineValue)}
                        </div>
                        <span className="text-[11px] text-slate-400">{stats.activeCount} cơ hội đang theo dõi</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                        <Target size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Doanh Thu Đã Chốt
                        </span>
                        <div className="text-base font-extrabold font-mono text-emerald-700 mt-0.5 truncate">
                            {formatVND(stats.wonValue)}
                        </div>
                        <span className="text-[11px] text-emerald-600/90 font-medium">
                            {stats.totalWonCount} cơ hội chốt thắng
                        </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <Award size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Tỷ Lệ Thắng (Win Rate)
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-base font-extrabold font-mono text-slate-900">{stats.winRate}%</span>
                            <span className="text-[11px] text-slate-400">
                                ({stats.totalWonCount} Thắng / {stats.totalLostCount} Thua)
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-1.5">
                            <div
                                className="h-full bg-emerald-500 rounded-full transition-all"
                                style={{ width: `${Math.min(100, stats.winRate)}%` }}
                            />
                        </div>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
                        <TrendingUp size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Điểm Tiềm Năng AI TB
                        </span>
                        <div className="flex items-baseline gap-1 mt-0.5">
                            <span className="text-base font-extrabold font-mono text-slate-900">{stats.avgScore}</span>
                            <span className="text-[11px] text-slate-400">/ 100 điểm</span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                            Tổng {stats.totalLeads} cơ hội CRM
                        </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-amber-500 border border-slate-200/80 flex items-center justify-center shrink-0">
                        <Sparkles size={15} />
                    </div>
                </div>
            </div>

            {/* Compact 2-Column Interactive Charts */}
            <div className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                {/* Left (7 cols): Pipeline Funnel */}
                <div className="lg:col-span-7 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <BarChart3 size={14} className="text-emerald-600 shrink-0" />
                            <span>Phân Bổ Cơ Hội Theo Giai Đoạn (Pipeline)</span>
                        </span>
                        {onSelectStage && (
                            <span className="text-[10.5px] text-indigo-600 font-semibold inline-flex items-center gap-1">
                                <Filter size={10} /> Click cột để lọc
                            </span>
                        )}
                    </div>

                    <div className="w-full h-[168px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={stats.funnelData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                <XAxis
                                    dataKey="shortLabel"
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#475569', fontSize: 10.5, fontWeight: 600 }}
                                />
                                <YAxis
                                    allowDecimals={false}
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#64748b', fontSize: 10 }}
                                />
                                <Tooltip
                                    cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                                    contentStyle={{
                                        borderRadius: '8px',
                                        border: '1px solid #e2e8f0',
                                        boxShadow: '0 4px 10px -2px rgb(0 0 0 / 0.08)',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        padding: '6px 10px',
                                    }}
                                    formatter={(val: any, _n: any, item: any) => [
                                        `${val} cơ hội (${formatCompactVnd(item?.payload?.value || 0)})`,
                                        item?.payload?.label || '',
                                    ]}
                                />
                                <Bar
                                    dataKey="count"
                                    radius={[5, 5, 0, 0]}
                                    maxBarSize={36}
                                    className={onSelectStage ? 'cursor-pointer' : ''}
                                    onClick={(entry: any) => entry?.stage && onSelectStage?.(entry.stage)}
                                >
                                    {stats.funnelData.map((entry) => (
                                        <Cell
                                            key={entry.stage}
                                            fill={entry.color}
                                            fillOpacity={activeStage && activeStage !== 'ACTIVE' && activeStage !== 'ALL' && activeStage !== entry.stage ? 0.35 : 1}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Right (5 cols): Score Tier / Source Donut */}
                <div className="lg:col-span-5 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <PieChartIcon size={14} className="text-indigo-600 shrink-0" />
                            <span>{donutMode === 'SCORE' ? 'Phân Tầng Điểm AI' : 'Phân Bổ Nguồn Dẫn'}</span>
                        </span>
                        <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200 text-[10.5px] font-bold">
                            <button
                                type="button"
                                onClick={() => setDonutMode('SCORE')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    donutMode === 'SCORE' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Điểm AI
                            </button>
                            <button
                                type="button"
                                onClick={() => setDonutMode('SOURCE')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    donutMode === 'SOURCE' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Nguồn dẫn
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 pt-1 flex-1">
                        <div className="relative w-[132px] h-[132px] shrink-0">
                            {activeDonutData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={activeDonutData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius="62%"
                                            outerRadius="88%"
                                            paddingAngle={activeDonutData.length > 1 ? 2 : 0}
                                            dataKey="count"
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {activeDonutData.map((entry, idx) => (
                                                <Cell key={idx} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            contentStyle={{
                                                borderRadius: '8px',
                                                border: '1px solid #e2e8f0',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                padding: '6px 10px',
                                            }}
                                            formatter={(val: any, _n: any, item: any) => [
                                                `${val} cơ hội`,
                                                item?.payload?.name || '',
                                            ]}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="w-full h-full rounded-full border-8 border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                                    Trống
                                </div>
                            )}
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[9px] font-bold uppercase text-slate-400">Tổng</span>
                                <span className="text-base font-black font-mono text-slate-900">{stats.totalLeads}</span>
                            </div>
                        </div>

                        <div className="flex-1 space-y-1.5 min-w-0">
                            {activeDonutData.length === 0 ? (
                                <div className="text-xs text-slate-400 text-center">Chưa có dữ liệu</div>
                            ) : (
                                activeDonutData.map((item, idx) => {
                                    const pct = stats.totalLeads > 0 ? Math.round((item.count / stats.totalLeads) * 100) : 0;
                                    return (
                                        <div
                                            key={idx}
                                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/70 flex items-center justify-between gap-2 text-xs"
                                        >
                                            <span className="flex items-center gap-1.5 min-w-0">
                                                <span
                                                    className="w-2 h-2 rounded-full shrink-0"
                                                    style={{ backgroundColor: item.color }}
                                                />
                                                <span className="text-[11px] font-semibold text-slate-700 truncate">
                                                    {item.name}
                                                </span>
                                            </span>
                                            <span className="font-mono text-[11px] font-bold text-slate-900 shrink-0">
                                                {item.count}{' '}
                                                <span className="text-[10px] font-normal text-slate-400">({pct}%)</span>
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
