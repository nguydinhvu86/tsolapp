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
    BadgeDollarSign,
    BarChart3,
    PieChart as PieChartIcon,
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

interface SalesInvoiceAnalyticsBarProps {
    invoices: any[];
    activeStatus?: string;
    onSelectStatus?: (status: string) => void;
}

const INVOICE_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
    PAID: { label: 'Đã thanh toán đủ', color: '#10b981' },
    PARTIAL_PAID: { label: 'Thanh toán 1 phần', color: '#3b82f6' },
    ISSUED: { label: 'Đã phát hành / Chưa thu', color: '#f59e0b' },
    DRAFT: { label: 'Hóa đơn nháp', color: '#64748b' },
};

export function SalesInvoiceAnalyticsBar({
    invoices,
    activeStatus,
    onSelectStatus,
}: SalesInvoiceAnalyticsBarProps) {
    const [isMounted, setIsMounted] = useState(false);
    const [timeFilter, setTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const stats = useMemo(() => {
        let totalRevenue = 0;
        let totalPaid = 0;
        let totalRemainingDebt = 0;
        let activeInvoiceCount = 0;
        let cancelledCount = 0;

        const statusMap: Record<string, { count: number; total: number }> = {
            PAID: { count: 0, total: 0 },
            PARTIAL_PAID: { count: 0, total: 0 },
            ISSUED: { count: 0, total: 0 },
            DRAFT: { count: 0, total: 0 },
        };

        const monthlyMap: Record<string, { month: string; revenue: number; paid: number; count: number; sortKey: number }> = {};

        const filteredInvoices = invoices.filter((inv) =>
            matchTimeFilter(inv.date || inv.issueDate || inv.createdAt, timeFilter)
        );

        filteredInvoices.forEach((inv) => {
            const amount = Number(inv.totalAmount) || 0;
            const paid = Number(inv.paidAmount) || 0;
            const st = inv.status || 'DRAFT';

            if (st === 'CANCELLED') {
                cancelledCount++;
                return;
            }

            if (!statusMap[st]) statusMap[st] = { count: 0, total: 0 };
            statusMap[st].count++;
            statusMap[st].total += amount;

            // Chỉ tính hóa đơn đã phát hành vào doanh thu & công nợ thực tế (loại DRAFT)
            if (st !== 'DRAFT') {
                totalRevenue += amount;
                totalPaid += paid;
                totalRemainingDebt += Math.max(0, amount - paid);
                activeInvoiceCount++;
            }

            const d = inv.date ? new Date(inv.date) : new Date(inv.createdAt);
            if (!isNaN(d.getTime())) {
                const month = `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
                const sortKey = d.getFullYear() * 100 + (d.getMonth() + 1);
                if (!monthlyMap[month]) {
                    monthlyMap[month] = { month, revenue: 0, paid: 0, count: 0, sortKey };
                }
                monthlyMap[month].revenue += amount;
                monthlyMap[month].paid += paid;
                monthlyMap[month].count++;
            }
        });

        const collectionRate = totalRevenue > 0 ? Math.round((totalPaid / totalRevenue) * 100) : 0;

        const pieData = Object.entries(statusMap)
            .filter(([_, data]) => data.count > 0)
            .map(([status, data]) => ({
                key: status,
                name: INVOICE_STATUS_CONFIG[status]?.label || status,
                value: data.count,
                amount: data.total,
                color: INVOICE_STATUS_CONFIG[status]?.color || '#94a3b8',
            }))
            .sort((a, b) => b.value - a.value);

        let monthlyData = [];
        if (timeFilter.mode === 'YEAR') {
            monthlyData = Array.from({ length: 12 }, (_, i) => {
                const m = i + 1;
                const month = `T${m}`;
                const key = `T${m}/${String(timeFilter.year).slice(-2)}`;
                const item = monthlyMap[key];
                return {
                    month,
                    revenue: item ? item.revenue : 0,
                    paid: item ? item.paid : 0,
                    count: item ? item.count : 0,
                    sortKey: timeFilter.year * 100 + m,
                };
            });
        } else {
            monthlyData = Object.values(monthlyMap).sort((a, b) => a.sortKey - b.sortKey);
        }

        return {
            totalRevenue,
            totalPaid,
            totalRemainingDebt,
            activeInvoiceCount,
            cancelledCount,
            collectionRate,
            pieData,
            monthlyData,
        };
    }, [invoices, timeFilter]);

    if (!isMounted) return null;

    return (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden animate-in fade-in duration-200">
            {/* Compact Header + Time Filter */}
            <div className="px-4 py-2.5 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <BarChart3 size={15} className="text-emerald-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-900">Phân Tích Hóa Đơn Bán Hàng &amp; Dòng Tiền</span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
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
                            Tổng Doanh Số Xuất HĐ
                        </span>
                        <div className="text-base font-extrabold font-mono text-slate-900 mt-0.5 truncate">
                            {formatMoney(stats.totalRevenue)}
                        </div>
                        <span className="text-[11px] text-slate-400">
                            <strong className="text-emerald-700 font-mono">{stats.activeInvoiceCount}</strong> hóa đơn hợp lệ
                        </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                        <BadgeDollarSign size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Thực Thu (Đã Thu Tiền)
                        </span>
                        <div className="text-base font-extrabold font-mono text-teal-700 mt-0.5 truncate">
                            {formatMoney(stats.totalPaid)}
                        </div>
                        <span className="text-[11px] text-slate-400">Tiền thực đã vào tài khoản / quỹ</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Nợ Chưa Thu (Còn Lại)
                        </span>
                        <div className="text-base font-extrabold font-mono text-rose-600 mt-0.5 truncate">
                            {formatMoney(stats.totalRemainingDebt)}
                        </div>
                        <span className="text-[11px] text-slate-400">Công nợ khách hàng cần thu hồi</span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0">
                        <Clock size={15} />
                    </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                            Tỷ Lệ Thu Hồi Nợ
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="text-base font-extrabold font-mono text-indigo-700">
                                {stats.collectionRate}%
                            </span>
                            <span className="text-[11px] text-slate-400">tiến độ dòng tiền</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-1.5">
                            <div
                                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, stats.collectionRate)}%` }}
                            />
                        </div>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                        <TrendingUp size={15} />
                    </div>
                </div>
            </div>

            {/* Compact 2-Column Interactive Charts */}
            <div className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                {/* Left (7 cols): Monthly Revenue vs Collected BarChart */}
                <div className="lg:col-span-7 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <BarChart3 size={14} className="text-emerald-600 shrink-0" />
                            <span>Xu Hướng Doanh Số Xuất HĐ &amp; Thực Thu</span>
                        </span>
                        <div className="flex items-center gap-3 text-[10px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-xs bg-emerald-600" /> Doanh số HĐ
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-xs bg-blue-500" /> Thực thu
                            </span>
                        </div>
                    </div>

                    <div className="w-full h-[168px]">
                        {stats.monthlyData.length > 0 && stats.monthlyData.some((d: any) => (d.revenue || 0) > 0 || (d.paid || 0) > 0) ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats.monthlyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                    <XAxis
                                        dataKey="month"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fill: '#475569', fontSize: 10.5, fontWeight: 600 }}
                                    />
                                    <YAxis
                                        tickLine={false}
                                        axisLine={false}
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
                                                        <span className="font-bold block text-slate-800">
                                                            Kỳ {d.month} ({d.count} HĐ)
                                                        </span>
                                                        <div className="text-emerald-700 font-mono font-bold">
                                                            Doanh số: {formatMoney(d.revenue)}
                                                        </div>
                                                        <div className="text-blue-700 font-mono font-bold">
                                                            Thực thu: {formatMoney(d.paid)}
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Bar dataKey="revenue" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                    <Bar dataKey="paid" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">
                                Chưa có dữ liệu hóa đơn trong kỳ này
                            </div>
                        )}
                    </div>
                </div>

                {/* Right (5 cols): Payment Status Donut (Valid Invoices Only + Cancelled Footnote) */}
                <div className="lg:col-span-5 rounded-xl bg-slate-50/70 border border-slate-200/70 p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <PieChartIcon size={14} className="text-amber-600 shrink-0" />
                            <span>Cơ Cấu Trạng Thái Thanh Toán</span>
                        </span>
                        <div className="flex items-center gap-2">
                            {stats.cancelledCount > 0 && (
                                <span
                                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600"
                                    title="Không tính vào doanh số hợp lệ"
                                >
                                    {stats.cancelledCount} đã hủy
                                </span>
                            )}
                            {onSelectStatus && (
                                <span className="text-[10.5px] text-indigo-600 font-semibold inline-flex items-center gap-1">
                                    <Filter size={10} /> Lọc
                                </span>
                            )}
                        </div>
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
                                            dataKey="value"
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {stats.pieData.map((entry) => (
                                                <Cell
                                                    key={entry.key}
                                                    fill={entry.color}
                                                    className={onSelectStatus ? 'cursor-pointer' : ''}
                                                    onClick={() => onSelectStatus?.(entry.key)}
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
                                                `${val} HĐ (${formatCompactVnd(item?.payload?.amount || 0)})`,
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
                                <span className="text-[9px] font-bold uppercase text-slate-400">Hợp lệ</span>
                                <span className="text-base font-black font-mono text-slate-900">
                                    {stats.activeInvoiceCount}
                                </span>
                            </div>
                        </div>

                        <div className="flex-1 space-y-1.5 min-w-0">
                            {stats.pieData.length === 0 ? (
                                <div className="text-xs text-slate-400 text-center">Chưa có hóa đơn hợp lệ</div>
                            ) : (
                                stats.pieData.map((item) => {
                                    const pct =
                                        stats.activeInvoiceCount > 0
                                            ? Math.round((item.value / stats.activeInvoiceCount) * 100)
                                            : 0;
                                    const isSelected = activeStatus === item.key;
                                    return (
                                        <button
                                            key={item.key}
                                            type="button"
                                            onClick={() => onSelectStatus?.(isSelected ? 'ALL' : item.key)}
                                            className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                                isSelected
                                                    ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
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
                                                {item.value}{' '}
                                                <span className="text-[10px] font-normal text-slate-500">
                                                    • {formatCompactVnd(item.amount)} ({pct}%)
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
