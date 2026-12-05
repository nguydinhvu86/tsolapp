'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    BarChart3,
    CheckCircle2,
    TrendingUp,
    Clock,
    ShoppingBag,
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

interface SalesOrderAnalyticsBarProps {
    orders: any[];
    activeStatus?: string;
    onSelectStatus?: (status: string) => void;
}

const ORDER_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
    COMPLETED: { label: 'Hoàn thành', color: '#10b981' },
    CONFIRMED: { label: 'Chốt đơn / Đang giao', color: '#3b82f6' },
    DRAFT: { label: 'Bản dự thảo', color: '#f59e0b' },
    CANCELLED: { label: 'Đã hủy', color: '#ef4444' },
};

export function SalesOrderAnalyticsBar({
    orders = [],
    activeStatus,
    onSelectStatus,
}: SalesOrderAnalyticsBarProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [timeFilter, setTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const analytics = useMemo(() => {
        const filtered = orders.filter((o: any) => matchTimeFilter(o.date || o.createdAt, timeFilter));
        let validTotalAmount = 0;
        let validCount = 0;
        let completedAmount = 0;
        let completedCount = 0;
        let confirmedAmount = 0;
        let confirmedCount = 0;

        const statusCounts: Record<string, { count: number; amount: number }> = {
            COMPLETED: { count: 0, amount: 0 },
            CONFIRMED: { count: 0, amount: 0 },
            DRAFT: { count: 0, amount: 0 },
            CANCELLED: { count: 0, amount: 0 },
        };

        const customerMap = new Map<string, { name: string; count: number; amount: number }>();

        filtered.forEach((o: any) => {
            const st = o.status || 'DRAFT';
            const amt = Number(o.totalAmount) || 0;
            if (!statusCounts[st]) statusCounts[st] = { count: 0, amount: 0 };
            statusCounts[st].count++;
            statusCounts[st].amount += amt;

            if (st !== 'CANCELLED') {
                validTotalAmount += amt;
                validCount++;
                if (st === 'COMPLETED') {
                    completedAmount += amt;
                    completedCount++;
                } else if (st === 'CONFIRMED') {
                    confirmedAmount += amt;
                    confirmedCount++;
                }

                const cKey = o.customerId || o.customer?.id || o.customer?.name || 'unknown';
                const cName = o.customer?.name || 'Khách lẻ';
                const prev = customerMap.get(cKey) || { name: cName, count: 0, amount: 0 };
                prev.count++;
                prev.amount += amt;
                customerMap.set(cKey, prev);
            }
        });

        const statusChartData = Object.entries(statusCounts)
            .filter(([_, d]) => d.count > 0)
            .map(([status, d]) => ({
                status,
                name: ORDER_STATUS_CONFIG[status]?.label || status,
                count: d.count,
                amount: d.amount,
                color: ORDER_STATUS_CONFIG[status]?.color || '#94a3b8',
            }));

        const topCustomers = Array.from(customerMap.values())
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        const completionRate = validCount > 0 ? Math.round((completedCount / validCount) * 100) : 0;

        return {
            totalCount: filtered.length,
            validCount,
            validTotalAmount,
            completedAmount,
            completedCount,
            confirmedAmount,
            confirmedCount,
            completionRate,
            statusChartData,
            topCustomers,
        };
    }, [orders, timeFilter]);

    if (!isMounted) return null;

    return (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden animate-in fade-in duration-200">
            {/* Compact Header + Time Filter */}
            <div className="px-4 py-2.5 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <BarChart3 size={15} className="text-blue-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-900">Phân Tích Tiến Trình Đơn Đặt Hàng Bán (SO)</span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80">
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
                            Tổng Giá Trị Đơn Hàng
                        </span>
                        <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5 truncate">
                            {formatMoney(analytics.validTotalAmount)}
                        </div>
                        <span className="text-[11px] text-slate-400">{analytics.validCount} đơn hàng hợp lệ</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                        <ShoppingBag size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Đơn Đã Hoàn Thành
                        </span>
                        <div className="text-base font-extrabold font-mono text-emerald-700 mt-0.5 truncate">
                            {formatMoney(analytics.completedAmount)}
                        </div>
                        <span className="text-[11px] text-emerald-600 font-medium">
                            {analytics.completedCount} đơn hoàn tất
                        </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Chốt Đơn / Đang Xử Lý
                        </span>
                        <div className="text-base font-extrabold font-mono text-blue-700 mt-0.5 truncate">
                            {formatMoney(analytics.confirmedAmount)}
                        </div>
                        <span className="text-[11px] text-slate-400">{analytics.confirmedCount} đơn chờ xuất/giao</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                        <Clock size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Tỷ Lệ Hoàn Tất Đơn
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-base font-extrabold font-mono text-emerald-700">
                                {analytics.completionRate}%
                            </span>
                            <span className="text-[11px] text-slate-400">
                                ({analytics.completedCount}/{analytics.validCount} đơn)
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-1.5">
                            <div
                                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, analytics.completionRate)}%` }}
                            />
                        </div>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <Target size={15} />
                    </div>
                </div>
            </div>

            {/* Compact 2-Column Interactive Charts */}
            <div className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                {/* Left (5 cols): Status Donut */}
                <div className="lg:col-span-5 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                            <span>Cơ Cấu Trạng Thái Đơn Hàng</span>
                        </span>
                        {onSelectStatus && (
                            <span className="text-[10.5px] text-indigo-600 font-semibold inline-flex items-center gap-1">
                                <Filter size={10} /> Click để lọc
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-4 pt-1 flex-1 min-h-[148px]">
                        {analytics.statusChartData.length > 0 ? (
                            <>
                                <div className="relative w-[132px] h-[132px] shrink-0">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={analytics.statusChartData}
                                                cx="50%"
                                                cy="50%"
                                                startAngle={90}
                                                endAngle={-270}
                                                innerRadius="62%"
                                                outerRadius="88%"
                                                paddingAngle={analytics.statusChartData.length > 1 ? 2 : 0}
                                                dataKey="count"
                                                stroke="none"
                                                isAnimationActive={false}
                                            >
                                                {analytics.statusChartData.map((entry) => (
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
                                                    `${val} đơn (${formatCompactVnd(item?.payload?.amount || 0)})`,
                                                    item?.payload?.name || '',
                                                ]}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <span className="text-[9px] font-bold uppercase text-slate-400">Hoàn tất</span>
                                        <span className="text-base font-black font-mono text-emerald-600">
                                            {analytics.completionRate}%
                                        </span>
                                    </div>
                                </div>

                                <div className="flex-1 space-y-1.5 min-w-0">
                                    {analytics.statusChartData.map((entry) => {
                                        const pct =
                                            analytics.totalCount > 0
                                                ? Math.round((entry.count / analytics.totalCount) * 100)
                                                : 0;
                                        const isSelected = activeStatus === entry.status;
                                        return (
                                            <button
                                                key={entry.status}
                                                type="button"
                                                onClick={() =>
                                                    onSelectStatus?.(isSelected ? 'ALL' : entry.status)
                                                }
                                                className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-indigo-50 border-indigo-400 shadow-2xs'
                                                        : 'bg-white border-slate-200/70 hover:border-slate-300'
                                                }`}
                                            >
                                                <span className="flex items-center gap-1.5 min-w-0">
                                                    <span
                                                        className="w-2 h-2 rounded-full shrink-0"
                                                        style={{ backgroundColor: entry.color }}
                                                    />
                                                    <span className="text-[11px] font-semibold text-slate-700 truncate">
                                                        {entry.name}
                                                    </span>
                                                </span>
                                                <span className="font-mono text-[11px] font-bold text-slate-900 shrink-0">
                                                    {entry.count}{' '}
                                                    <span className="text-[10px] font-normal text-slate-500">
                                                        • {formatCompactVnd(entry.amount)} ({pct}%)
                                                    </span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <div className="w-full text-center text-xs text-slate-400 py-6">
                                Chưa có dữ liệu đơn hàng trong kỳ này
                            </div>
                        )}
                    </div>
                </div>

                {/* Right (7 cols): Top Customers Ranking (Top-aligned, clean!) */}
                <div className="lg:col-span-7 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <TrendingUp size={14} className="text-emerald-600 shrink-0" />
                            <span>Top Khách Hàng Đặt Mua Giá Trị Cao Nhất</span>
                        </span>
                        <span className="text-[10.5px] font-semibold text-slate-400">Top 5 đối tác</span>
                    </div>

                    <div className="flex-1 flex flex-col justify-start space-y-2.5 min-h-[140px]">
                        {analytics.topCustomers.length > 0 ? (
                            analytics.topCustomers.map((cust, idx) => {
                                const maxAmt = analytics.topCustomers[0]?.amount || 1;
                                const pct = Math.min(100, Math.max(8, Math.round((cust.amount / maxAmt) * 100)));
                                return (
                                    <div key={idx} className="bg-white rounded-lg border border-slate-200/70 px-3 py-2 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`w-5 h-5 rounded-md font-mono text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                                                        idx === 0
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-slate-100 text-slate-600'
                                                    }`}
                                                >
                                                    #{idx + 1}
                                                </span>
                                                <span className="font-bold text-slate-800 truncate" title={cust.name}>
                                                    {cust.name}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                                    {cust.count} đơn
                                                </span>
                                                <span className="font-mono text-xs font-extrabold text-indigo-700">
                                                    {formatMoney(cust.amount)}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-emerald-500 to-indigo-600 rounded-full transition-all"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                                Chưa có dữ liệu đặt hàng trong kỳ này
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
