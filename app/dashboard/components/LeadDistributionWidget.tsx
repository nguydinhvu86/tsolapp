'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { Target, Users, ArrowRight } from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';
import { ChartTooltipCard, ChartEmptyState } from './ChartPrimitives';

interface LeadDistributionProps {
    leads?: any[];
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; text: string; border: string }> = {
    'NEW': { label: 'Mới tạo', color: '#3b82f6', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
    'CONTACTED': { label: 'Đã liên hệ', color: '#8b5cf6', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
    'QUALIFIED': { label: 'Tiềm năng cao', color: '#f59e0b', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
    'PROPOSAL': { label: 'Đang báo giá', color: '#ec4899', bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200' },
    'WON': { label: 'Thành công (Won)', color: '#10b981', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    'LOST': { label: 'Thất bại (Lost)', color: '#ef4444', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
};

export function LeadDistributionWidget({ leads = [] }: LeadDistributionProps) {
    const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);
    const activeLeads = leads.filter(l => l.status !== 'WON' && l.status !== 'LOST');

    const statusStats: Record<string, { count: number; totalValue: number }> = {};
    leads.forEach(l => {
        if (!statusStats[l.status]) statusStats[l.status] = { count: 0, totalValue: 0 };
        statusStats[l.status].count += 1;
        statusStats[l.status].totalValue += Number(l.estimatedValue) || 0;
    });

    const chartData = Object.entries(statusStats)
        .map(([status, stat]) => {
            const conf = STATUS_CONFIG[status] || { label: status, color: '#94a3b8' };
            return {
                name: conf.label,
                statusKey: status,
                value: stat.count,
                estimatedValue: stat.totalValue,
                color: conf.color,
                percentage: leads.length > 0 ? ((stat.count / leads.length) * 100).toFixed(0) : '0',
            };
        })
        .sort((a, b) => b.value - a.value);

    const renderTooltip = ({ active, payload }: any) => {
        if (!active || !payload || payload.length === 0) return null;
        const item = payload[0]?.payload;
        if (!item) return null;

        return (
            <ChartTooltipCard
                title={item.name}
                rows={[
                    { label: 'Số lượng cơ hội', value: `${item.value} Leads (${item.percentage}%)`, color: item.color, highlight: true },
                    { label: 'Tổng giá trị dự kiến', value: formatMoney(item.estimatedValue) },
                ]}
            />
        );
    };

    return (
        <div className="flex flex-col xl:flex-row gap-4 w-full mb-2 items-stretch">
            {/* Left: Active Leads Table */}
            <div className="w-full xl:w-[65%] flex flex-col">
                <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-shadow flex flex-col h-full">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3 flex-wrap">
                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center shrink-0">
                                <Users size={16} />
                            </div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                Cơ Hội Bán Hàng Cần Chăm Sóc ({activeLeads.length})
                            </h3>
                        </div>

                        <Link
                            href="/sales/leads"
                            className="text-xs text-primary hover:text-emerald-700 font-semibold flex items-center gap-1 group/link transition-colors py-1 px-2.5 rounded-lg hover:bg-emerald-50/70"
                        >
                            <span>Xem tất cả Leads</span>
                            <ArrowRight size={13} className="transition-transform group-hover/link:translate-x-0.5" />
                        </Link>
                    </div>

                    {activeLeads.length === 0 ? (
                        <ChartEmptyState
                            icon={<Users size={22} />}
                            title="Không có cơ hội bán hàng nào đang mở"
                            description="Tất cả cơ hội đã được chốt hoặc chưa phát sinh lead mới."
                        />
                    ) : (
                        <div className="table-wrapper custom-scrollbar" style={{ flex: 1, maxHeight: '280px', overflowY: 'auto' }}>
                            <table style={{ minWidth: '100%' }}>
                                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                    <tr>
                                        <th className="text-left py-2 px-3 border-b border-slate-100">Mã Lead</th>
                                        <th className="text-left py-2 px-3 border-b border-slate-100">Tên cơ hội / Khách hàng</th>
                                        <th className="text-right py-2 px-3 border-b border-slate-100">Giá trị dự kiến</th>
                                        <th className="text-center py-2 px-3 border-b border-slate-100">Trạng thái</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {activeLeads.slice(0, 30).map(lead => {
                                        const conf = STATUS_CONFIG[lead.status] || STATUS_CONFIG['NEW'];
                                        return (
                                            <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors group">
                                                <td className="py-2.5 px-3 border-b border-slate-100">
                                                    <Link href={`/sales/leads/${lead.id}`} className="text-xs font-mono font-bold text-blue-600 group-hover:underline">
                                                        {lead.code}
                                                    </Link>
                                                </td>
                                                <td className="py-2.5 px-3 border-b border-slate-100">
                                                    <div className="text-xs font-semibold text-slate-800 line-clamp-1" title={lead.name}>
                                                        {lead.name}
                                                    </div>
                                                    {lead.company && (
                                                        <div className="text-[11px] text-slate-400 truncate">
                                                            {lead.company}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-3 border-b border-slate-100 text-right">
                                                    <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
                                                        {formatMoney(lead.estimatedValue || 0)}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-3 border-b border-slate-100 text-center">
                                                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border whitespace-nowrap ${conf.bg} ${conf.text} ${conf.border}`}>
                                                        {conf.label}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Right: Interactive Donut Chart + Legend */}
            <div className="w-full xl:w-[35%] flex flex-col">
                <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-shadow flex flex-col h-full min-h-[300px]">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 border border-purple-200/70 flex items-center justify-center shrink-0">
                                <Target size={16} />
                            </div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                Phân Bổ Giai Đoạn Lead
                            </h3>
                        </div>
                        <span className="text-xs font-bold text-slate-600 font-mono tabular-nums">
                            {leads.length} Tổng
                        </span>
                    </div>

                    {leads.length === 0 ? (
                        <ChartEmptyState
                            icon={<Target size={22} />}
                            title="Chưa có dữ liệu cơ hội bán hàng"
                            description="Tạo Lead mới để theo dõi phân bổ giai đoạn."
                        />
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center">
                            <div className="relative w-full h-[185px] shrink-0">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={chartData}
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius="62%"
                                            outerRadius="88%"
                                            paddingAngle={chartData.length > 1 ? 3 : 0}
                                            cornerRadius={chartData.length > 1 ? 6 : 0}
                                            dataKey="value"
                                            stroke="none"
                                            isAnimationActive={false}
                                            onMouseEnter={(_, idx) => setHoveredStatus(chartData[idx]?.statusKey || null)}
                                            onMouseLeave={() => setHoveredStatus(null)}
                                        >
                                            {chartData.map((entry, index) => (
                                                <Cell
                                                    key={`cell-${index}`}
                                                    fill={entry.color}
                                                    fillOpacity={hoveredStatus && hoveredStatus !== entry.statusKey ? 0.35 : 1}
                                                    className="cursor-pointer transition-opacity duration-150"
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip content={renderTooltip} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tổng Leads</span>
                                    <span className="text-xl font-black text-slate-800 font-mono tabular-nums">{leads.length}</span>
                                </div>
                            </div>

                            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1.5 mt-3 pt-3 border-t border-slate-100">
                                {chartData.map((item, idx) => (
                                    <div
                                        key={idx}
                                        onMouseEnter={() => setHoveredStatus(item.statusKey)}
                                        onMouseLeave={() => setHoveredStatus(null)}
                                        className={`flex items-center justify-between text-[11px] p-1.5 rounded-lg transition-colors cursor-default ${
                                            hoveredStatus === item.statusKey ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                            <span className="truncate text-slate-700 font-medium">{item.name}</span>
                                        </div>
                                        <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0 ml-1">
                                            {item.value} <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
