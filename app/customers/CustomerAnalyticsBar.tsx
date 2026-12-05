'use client'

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
    PieChart as PieChartIcon,
    BarChart3,
    MousePointerClick
} from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';

export type CustomerDebtSegmentFilter = 'ALL' | 'NO_DEBT' | 'HAS_DEBT' | 'OVER_LIMIT';

interface CustomerAnalyticsBarProps {
    customers: any[];
    activeDebtFilter?: CustomerDebtSegmentFilter;
    onSelectDebtFilter?: (filter: CustomerDebtSegmentFilter) => void;
    onSelectCustomer?: (customer: any) => void;
}

/**
 * Strip repetitive Vietnamese corporate legal prefixes so X-axis labels
 * immediately show the actual recognizable brand/company name instead of
 * 4 identical "CÔNG TY TNHH..." labels.
 */
function formatChartCompanyLabel(customer: any): string {
    const raw = (customer.shortName || customer.name || 'KH').trim();
    const cleaned = raw
        .replace(/^(CHI\s+NHÁNH\s+)?(CÔNG\s+TY|CTY)\s+/gi, '')
        .replace(/^(TNHH|CỔ\s+PHẦN|CP|MTV|MỘT\s+THÀNH\s+VIÊN)\s+/gi, '')
        .replace(/^(TNHH|MTV|TM\s*&\s*DV|TM\s*-\s*DV|TM\s+DV|TMDV|DV\s+TM|DV|TM|SX\s*-\s*TM|SX\s+TM|ĐẦU\s+TƯ|TƯ\s+VẤN|CÔNG\s+NGHỆ|GIẢI\s+PHÁP|KỸ\s+THUẬT)\s+/gi, '')
        .replace(/^(VIỆT\s+NAM\s+)/gi, '')
        .trim();

    const candidate = cleaned.length >= 3 ? cleaned : raw;
    return candidate.length > 15 ? `${candidate.slice(0, 14)}…` : candidate;
}

export function CustomerAnalyticsBar({
    customers,
    activeDebtFilter = 'ALL',
    onSelectDebtFilter,
    onSelectCustomer,
}: CustomerAnalyticsBarProps) {
    const [isMounted, setIsMounted] = useState(false);

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const stats = useMemo(() => {
        const totalCustomers = customers.length;
        let totalRevenue = 0;
        let totalPaid = 0;
        let totalDebt = 0;
        let noDebtCount = 0;
        let normalDebtCount = 0;
        let normalDebtTotal = 0;
        let overLimitCount = 0;
        let overLimitTotal = 0;

        customers.forEach(c => {
            const rev = Number(c.revenue) || 0;
            const paid = Number(c.paidAmount) || 0;
            const debt = Number(c.totalDebt) || 0;
            const limit = Number(c.creditLimit) || 0;

            totalRevenue += rev;
            totalPaid += paid;

            if (debt <= 0) {
                noDebtCount++;
            } else {
                totalDebt += debt;
                if (limit > 0 && debt > limit) {
                    overLimitCount++;
                    overLimitTotal += debt;
                } else {
                    normalDebtCount++;
                    normalDebtTotal += debt;
                }
            }
        });

        const collectionRate = totalRevenue > 0 ? Math.min(100, Math.round((totalPaid / totalRevenue) * 100)) : 0;

        const topByRevenue = [...customers]
            .sort((a, b) => (Number(b.revenue) || 0) - (Number(a.revenue) || 0))
            .filter(c => (Number(c.revenue) || 0) > 0)
            .slice(0, 6)
            .map(c => ({
                id: c.id,
                name: formatChartCompanyLabel(c),
                fullName: c.name,
                revenue: Number(c.revenue) || 0,
                debt: Number(c.totalDebt) || 0,
                rawCustomer: c,
            }));

        const debtSegments = ([
            { key: 'NO_DEBT' as CustomerDebtSegmentFilter, name: 'Không công nợ', value: noDebtCount, color: '#10b981', amount: 0 },
            { key: 'HAS_DEBT' as CustomerDebtSegmentFilter, name: 'Nợ trong hạn', value: normalDebtCount, color: '#f59e0b', amount: normalDebtTotal },
            { key: 'OVER_LIMIT' as CustomerDebtSegmentFilter, name: 'Vượt hạn mức', value: overLimitCount, color: '#ef4444', amount: overLimitTotal },
        ]).filter(s => s.value > 0);

        return {
            totalCustomers,
            totalRevenue,
            totalDebt,
            collectionRate,
            topByRevenue,
            debtSegments,
        };
    }, [customers]);

    const handleToggleSegment = (segKey: CustomerDebtSegmentFilter) => {
        if (!onSelectDebtFilter) return;
        onSelectDebtFilter(activeDebtFilter === segKey ? 'ALL' : segKey);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 transition-all">
            {/* 1. BarChart: Top Khách Hàng Doanh Thu (7 Cols) */}
            <div className="lg:col-span-7 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
                            <BarChart3 size={14} />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-800 truncate m-0">Top Khách Hàng Doanh Thu Cao Nhất</h4>
                            <p className="text-[10.5px] text-slate-400 m-0 flex items-center gap-1">
                                <MousePointerClick size={10} />
                                <span>Nhấn vào cột để xem nhanh hồ sơ</span>
                            </p>
                        </div>
                    </div>
                    <div className="text-right shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Tổng doanh thu CRM</span>
                        <span className="text-xs sm:text-sm font-extrabold text-emerald-700 font-mono">
                            {formatMoney(stats.totalRevenue)}
                        </span>
                    </div>
                </div>

                <div className="w-full h-[175px] pt-2">
                    {isMounted && stats.topByRevenue.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%" minHeight={50} minWidth={50}>
                            <BarChart
                                data={stats.topByRevenue}
                                margin={{ top: 10, right: 12, left: 4, bottom: 8 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis
                                    dataKey="name"
                                    tickLine={false}
                                    axisLine={{ stroke: '#e2e8f0' }}
                                    tick={{ fill: '#334155', fontSize: 10.5, fontWeight: 600 }}
                                    interval={0}
                                />
                                <YAxis
                                    tickLine={false}
                                    axisLine={false}
                                    width={48}
                                    tick={{ fill: '#64748b', fontSize: 10 }}
                                    tickFormatter={(val) => {
                                        if (val >= 1000000000) return `${(val / 1000000000).toFixed(1)} Tỷ`;
                                        if (val >= 1000000) return `${Math.round(val / 1000000)} Tr`;
                                        return `${val}`;
                                    }}
                                />
                                <Tooltip
                                    cursor={{ fill: '#f1f5f9', opacity: 0.7 }}
                                    formatter={(val: any) => [formatMoney(val), 'Doanh thu']}
                                    labelFormatter={(_, items) => items?.[0]?.payload?.fullName || ''}
                                    contentStyle={{
                                        borderRadius: '10px',
                                        border: '1px solid #e2e8f0',
                                        boxShadow: '0 8px 16px -4px rgb(0 0 0 / 0.1)',
                                        fontSize: '11px',
                                        fontWeight: 600
                                    }}
                                />
                                <Bar
                                    dataKey="revenue"
                                    fill="#059669"
                                    radius={[6, 6, 0, 0]}
                                    maxBarSize={42}
                                    className="cursor-pointer"
                                    onClick={(data: any) => {
                                        if (onSelectCustomer && data?.rawCustomer) {
                                            onSelectCustomer(data.rawCustomer);
                                        }
                                    }}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-full flex items-center justify-center text-xs text-slate-400">
                            Chưa có khách hàng nào phát sinh doanh thu
                        </div>
                    )}
                </div>
            </div>

            {/* 2. Donut Chart: Cơ cấu công nợ có tương tác lọc chéo (5 Cols) */}
            <div className="lg:col-span-5 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                            <PieChartIcon size={14} />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-800 truncate m-0">Cơ Cấu Công Nợ &amp; Thu Hồi</h4>
                            <p className="text-[10.5px] text-slate-400 m-0 flex items-center gap-1.5">
                                <span>Thu hồi <strong className="text-emerald-600 font-mono">{stats.collectionRate}%</strong></span>
                                <span>•</span>
                                <span>Nhấn mục để lọc bảng</span>
                            </p>
                        </div>
                    </div>
                    <div className="text-right shrink-0">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Công nợ phải thu</span>
                        <span className="text-xs sm:text-sm font-extrabold text-rose-600 font-mono">
                            {formatMoney(stats.totalDebt)}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 pt-2">
                    <div className="sm:col-span-5 h-[155px] relative flex items-center justify-center">
                        {isMounted && stats.debtSegments.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%" minHeight={50} minWidth={50}>
                                <PieChart>
                                    <Pie
                                        data={stats.debtSegments}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={42}
                                        outerRadius={62}
                                        paddingAngle={3}
                                        dataKey="value"
                                        stroke="none"
                                        className="cursor-pointer"
                                        onClick={(entry: any) => {
                                            if (entry?.key) handleToggleSegment(entry.key);
                                        }}
                                    >
                                        {stats.debtSegments.map((entry, index) => (
                                            <Cell
                                                key={`cell-${index}`}
                                                fill={entry.color}
                                                opacity={activeDebtFilter === 'ALL' || activeDebtFilter === entry.key ? 1 : 0.35}
                                            />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        formatter={(val: any, name: any, item: any) => [
                                            `${val} khách (${item?.payload?.amount ? formatMoney(item.payload.amount) : '0 ₫'})`,
                                            name
                                        ]}
                                        contentStyle={{
                                            borderRadius: '10px',
                                            border: '1px solid #e2e8f0',
                                            boxShadow: '0 8px 16px -4px rgb(0 0 0 / 0.1)',
                                            fontSize: '11px',
                                            fontWeight: 600
                                        }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="text-xs text-slate-400">Không có dữ liệu</div>
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">Khách hàng</span>
                            <span className="text-base font-extrabold text-slate-800 font-mono">{stats.totalCustomers}</span>
                        </div>
                    </div>

                    <div className="sm:col-span-7 flex flex-col gap-1.5">
                        {stats.debtSegments.map(item => {
                            const isSelected = activeDebtFilter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => handleToggleSegment(item.key)}
                                    className={`w-full text-left p-2 rounded-lg border flex items-center justify-between text-xs transition-all cursor-pointer ${
                                        isSelected
                                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                            : 'bg-slate-50/90 hover:bg-slate-100 border-slate-100 text-slate-700'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                        <span className={`font-semibold truncate ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                                            {item.name}
                                        </span>
                                    </div>
                                    <div className="text-right shrink-0 font-mono">
                                        <span className={`font-bold ${isSelected ? 'text-white' : 'text-slate-900'}`}>{item.value}</span>
                                        {item.amount > 0 && (
                                            <span className={`text-[10px] block ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                                                {item.amount >= 1000000000
                                                    ? `${(item.amount / 1000000000).toFixed(1)} Tỷ`
                                                    : `${Math.round(item.amount / 1000000)} Tr`}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
