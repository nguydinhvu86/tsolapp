'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    TrendingUp,
    CheckCircle2,
    Clock,
    BarChart3,
    PieChart as PieChartIcon,
    Target,
    Filter,
} from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import {
    AnalyticsTimeFilter,
    defaultTimeFilterValue,
    matchTimeFilter,
    getTimeFilterLabel,
    TimeFilterValue,
} from '@/app/components/analytics/AnalyticsTimeFilter';
import { formatCompactVnd } from '../components/SalesStatusStrip';

interface SalesEstimateAnalyticsBarProps {
    estimates: any[];
    activeStatus?: string;
    onSelectStatus?: (status: string) => void;
}

const ESTIMATE_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
    ACCEPTED: { label: 'Khách đã chốt', color: '#10b981' },
    ORDERED: { label: 'Đã lên Đơn hàng', color: '#6366f1' },
    INVOICED: { label: 'Đã xuất Hóa đơn', color: '#059669' },
    SENT: { label: 'Đã gửi / Đang theo dõi', color: '#3b82f6' },
    DRAFT: { label: 'Bản dự thảo', color: '#f59e0b' },
    EXPIRED: { label: 'Hết hiệu lực', color: '#64748b' },
    REJECTED: { label: 'Từ chối / Hủy', color: '#ef4444' },
};

export function SalesEstimateAnalyticsBar({
    estimates,
    activeStatus,
    onSelectStatus,
}: SalesEstimateAnalyticsBarProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [timeFilter, setTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const stats = useMemo(() => {
        let totalPipeline = 0;
        let wonValue = 0;
        let inProgressValue = 0;
        let activeCount = 0;
        let wonCount = 0;
        let sentOrDecidedCount = 0;

        const statusMap: Record<string, { count: number; total: number }> = {
            ACCEPTED: { count: 0, total: 0 },
            ORDERED: { count: 0, total: 0 },
            INVOICED: { count: 0, total: 0 },
            SENT: { count: 0, total: 0 },
            DRAFT: { count: 0, total: 0 },
            EXPIRED: { count: 0, total: 0 },
            REJECTED: { count: 0, total: 0 },
        };

        const monthlyMap: Record<string, { month: string; value: number; wonValue: number; count: number; sortKey: number }> = {};

        const filteredEstimates = estimates.filter((est) =>
            matchTimeFilter(est.date || est.createdAt, timeFilter)
        );

        filteredEstimates.forEach((est) => {
            const amount = Number(est.totalAmount) || 0;
            const st = est.status || 'DRAFT';

            if (!statusMap[st]) statusMap[st] = { count: 0, total: 0 };
            statusMap[st].count++;
            statusMap[st].total += amount;

            const isWon = st === 'ACCEPTED' || st === 'ORDERED' || st === 'INVOICED';
            if (st !== 'DRAFT') {
                sentOrDecidedCount++;
            }
            if (isWon) {
                wonValue += amount;
                wonCount++;
            }
            if (st === 'SENT') {
                inProgressValue += amount;
            }

            if (st !== 'REJECTED') {
                totalPipeline += amount;
                activeCount++;

                const d = est.date ? new Date(est.date) : new Date(est.createdAt);
                if (!isNaN(d.getTime())) {
                    const month = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
                    const sortKey = d.getFullYear() * 100 + (d.getMonth() + 1);
                    if (!monthlyMap[month]) {
                        monthlyMap[month] = { month, value: 0, wonValue: 0, count: 0, sortKey };
                    }
                    monthlyMap[month].value += amount;
                    if (isWon) monthlyMap[month].wonValue += amount;
                    monthlyMap[month].count++;
                }
            }
        });

        const winRate =
            sentOrDecidedCount > 0 ? Math.round((wonCount / sentOrDecidedCount) * 100) : 0;

        const pieData = Object.entries(statusMap)
            .filter(([_, data]) => data.count > 0)
            .map(([status, data]) => ({
                status,
                name: ESTIMATE_STATUS_CONFIG[status]?.label || status,
                count: data.count,
                value: data.total,
                color: ESTIMATE_STATUS_CONFIG[status]?.color || '#94a3b8',
            }))
            .sort((a, b) => b.count - a.count || b.value - a.value);

        let barData = [];
        if (timeFilter.mode === 'YEAR') {
            barData = Array.from({ length: 12 }, (_, i) => {
                const m = i + 1;
                const month = `T${m}`;
                const key = `T${m}/${String(timeFilter.year).slice(-2)}`;
                const item = monthlyMap[key];
                return {
                    month,
                    value: item ? item.value : 0,
                    wonValue: item ? item.wonValue : 0,
                    count: item ? item.count : 0,
                    sortKey: timeFilter.year * 100 + m,
                };
            });
        } else {
            barData = Object.values(monthlyMap).sort((a, b) => a.sortKey - b.sortKey);
        }

        return {
            totalFiltered: filteredEstimates.length,
            totalPipeline,
            wonValue,
            wonCount,
            sentOrDecidedCount,
            inProgressValue,
            activeCount,
            winRate,
            pieData,
            barData,
        };
    }, [estimates, timeFilter]);

    if (!isMounted) return null;

    return (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden animate-in fade-in duration-200">
            {/* Compact Header + Time Filter */}
            <div className="px-4 py-2.5 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <BarChart3 size={15} className="text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-900">Phân Tích Cơ Hội &amp; Báo Giá ERP</span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                        {getTimeFilterLabel(timeFilter)}
                    </span>
                </div>
                <AnalyticsTimeFilter value={timeFilter} onChange={setTimeFilter} />
            </div>

            {/* Unified 4-Column Metric Divider Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 bg-slate-50/50 border-b border-slate-200/80">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Tổng Giá Trị Chào Giá
                        </span>
                        <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5 truncate">
                            {formatMoney(stats.totalPipeline)}
                        </div>
                        <span className="text-[11px] text-slate-400">{stats.activeCount} báo giá hợp lệ</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                        <TrendingUp size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Đã Chốt / Chuyển Đổi
                        </span>
                        <div className="text-base font-extrabold font-mono text-emerald-700 mt-0.5 truncate">
                            {formatMoney(stats.wonValue)}
                        </div>
                        <span className="text-[11px] text-emerald-600 font-medium">
                            {stats.wonCount} BG chốt / lên SO / HĐ
                        </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Đang Đàm Phán / Đã Gửi
                        </span>
                        <div className="text-base font-extrabold font-mono text-blue-700 mt-0.5 truncate">
                            {formatMoney(stats.inProgressValue)}
                        </div>
                        <span className="text-[11px] text-slate-400">Chờ khách hàng phản hồi</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                        <Clock size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Tỷ Lệ Chốt (Trên BG Đã Gửi)
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-base font-extrabold font-mono text-violet-700">
                                {stats.winRate}%
                            </span>
                            <span className="text-[11px] text-slate-400">
                                ({stats.wonCount}/{stats.sentOrDecidedCount} đã gửi)
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-1.5">
                            <div
                                className="h-full bg-violet-600 rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, stats.winRate)}%` }}
                            />
                        </div>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 border border-violet-100 flex items-center justify-center shrink-0">
                        <Target size={15} />
                    </div>
                </div>
            </div>

            {/* Compact 2-Column Interactive Charts */}
            <div className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                {/* Left (7 cols): Monthly Estimate Trend */}
                <div className="lg:col-span-7 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <BarChart3 size={14} className="text-indigo-600 shrink-0" />
                            <span>Doanh Số Báo Giá Theo Tháng</span>
                        </span>
                        <div className="flex items-center gap-3 text-[10px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-xs bg-indigo-500" /> Chào giá
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Đã chốt
                            </span>
                        </div>
                    </div>

                    <div className="w-full h-[168px]">
                        {stats.barData.length > 0 && stats.barData.some((d: any) => (d.value || 0) > 0 || (d.wonValue || 0) > 0) ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats.barData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                    <XAxis
                                        dataKey="month"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#475569', fontSize: 10.5, fontWeight: 600 }}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 10 }}
                                        tickFormatter={(v) => (v === 0 ? '0' : formatCompactVnd(v))}
                                    />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length) {
                                                const d = payload[0].payload;
                                                return (
                                                    <div className="bg-white border border-slate-200 px-3 py-2 rounded-lg shadow-lg text-xs space-y-1">
                                                        <span className="font-bold block text-slate-800">{d.month} ({d.count} BG)</span>
                                                        <div className="text-indigo-700 font-mono font-bold">
                                                            Chào giá: {formatMoney(d.value)}
                                                        </div>
                                                        <div className="text-emerald-700 font-mono font-bold">
                                                            Đã chốt: {formatMoney(d.wonValue)}
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                    <Bar dataKey="wonValue" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">
                                Chưa có dữ liệu báo giá trong kỳ này
                            </div>
                        )}
                    </div>
                </div>

                {/* Right (5 cols): Status Breakdown Donut + Snug Interactive Legend */}
                <div className="lg:col-span-5 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <PieChartIcon size={14} className="text-emerald-600 shrink-0" />
                            <span>Phân Bổ Trạng Thái Báo Giá</span>
                        </span>
                        {onSelectStatus && (
                            <span className="text-[10.5px] text-indigo-600 font-semibold inline-flex items-center gap-1">
                                <Filter size={10} /> Click để lọc
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-4 pt-1 flex-1">
                        <div className="relative w-[132px] h-[132px] shrink-0">
                            {stats.pieData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={stats.pieData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius="62%"
                                            outerRadius="88%"
                                            paddingAngle={stats.pieData.length > 1 ? 2 : 0}
                                            dataKey="count"
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {stats.pieData.map((entry) => (
                                                <Cell
                                                    key={entry.status}
                                                    fill={entry.color}
                                                    className={onSelectStatus ? 'cursor-pointer' : ''}
                                                    onClick={() => onSelectStatus?.(entry.status)}
                                                />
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
                                                `${val} BG (${formatCompactVnd(item?.payload?.value || 0)})`,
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
                                <span className="text-base font-black font-mono text-slate-900">
                                    {stats.totalFiltered}
                                </span>
                            </div>
                        </div>

                        <div className="flex-1 space-y-1.5 min-w-0">
                            {stats.pieData.length === 0 ? (
                                <div className="text-xs text-slate-400 text-center">Chưa có báo giá</div>
                            ) : (
                                stats.pieData.map((item) => {
                                    const pct =
                                        stats.totalFiltered > 0
                                            ? Math.round((item.count / stats.totalFiltered) * 100)
                                            : 0;
                                    const isSelected = activeStatus === item.status;
                                    return (
                                        <button
                                            key={item.status}
                                            type="button"
                                            onClick={() => onSelectStatus?.(isSelected ? 'ALL' : item.status)}
                                            className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                                isSelected
                                                    ? 'bg-indigo-50 border-indigo-400 shadow-2xs'
                                                    : 'bg-white border-slate-200/70 hover:border-slate-300'
                                            }`}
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
                                                <span className="text-[10px] font-normal text-slate-500">
                                                    • {formatCompactVnd(item.value)} ({pct}%)
                                                </span>
                                            </span>
                                        </button>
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
