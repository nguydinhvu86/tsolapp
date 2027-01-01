'use client'

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { 
    Activity, 
    TrendingUp, 
    TrendingDown, 
    DollarSign, 
    AlertTriangle, 
    CheckCircle2, 
    Clock, 
    BarChart3, 
    PieChart, 
    Layers, 
    ShieldCheck, 
    RefreshCw,
    Calendar,
    Briefcase,
    Building2,
    ArrowUpRight,
    ArrowDownRight,
    Scale,
    Wallet,
    Download,
    Phone
} from 'lucide-react';
import {
    ComposedChart,
    Bar,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    Legend,
    ReferenceLine,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { fetchExecutiveBiData } from './actions';
import { exportToExcel } from '@/lib/utils/export';

interface ExecutiveBiClientProps {
    initialData?: any;
    initialError?: string | null;
}

export default function ExecutiveBiClient({ initialData = null, initialError = null }: ExecutiveBiClientProps) {
    const [loading, setLoading] = useState(!initialData && !initialError);
    const [refreshing, setRefreshing] = useState(false);
    const [data, setData] = useState<any>(initialData);
    const [error, setError] = useState<string | null>(initialError);
    const [activeTab, setActiveTab] = useState<'overview' | 'aging' | 'projects'>('overview');
    const [agingSide, setAgingSide] = useState<'receivables' | 'payables'>('receivables');
    const [agingBucketFilter, setAgingBucketFilter] = useState<'ALL' | 'CURRENT' | '1_30' | '31_60' | '61_90' | '90_PLUS'>('ALL');

    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError(null);
        try {
            const res = await fetchExecutiveBiData();
            if (res?.success && res.data) {
                setData(res.data);
            } else {
                setError(res?.error || 'Không thể tải dữ liệu điều hành BI.');
            }
        } catch (err: any) {
            setError(err?.message || 'Đã xảy ra lỗi khi tổng hợp dữ liệu Điều Hành BI.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (!initialData && !initialError) {
            loadData(false);
        }
    }, [initialData, initialError, loadData]);

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
    };

    const formatShortAxis = (val: number) => {
        const abs = Math.abs(val);
        if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)} Tỷ`;
        if (abs >= 1_000_000) return `${Math.round(val / 1_000_000)} Tr`;
        if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
        return `${Math.round(val)}`;
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <RefreshCw className="w-10 h-10 animate-spin text-emerald-600" />
                <p className="text-slate-600 font-medium text-sm">Đang tải và tổng hợp dữ liệu Điều Hành BI...</p>
            </div>
        );
    }

    if (error && !data) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4 bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <AlertTriangle className="w-10 h-10 text-rose-500" />
                <div>
                    <p className="text-slate-800 font-bold text-base">Không thể tải dữ liệu Executive BI</p>
                    <p className="text-slate-500 text-xs mt-1">{error}</p>
                </div>
                <button
                    type="button"
                    onClick={() => loadData(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" /> Thử tải lại
                </button>
            </div>
        );
    }

    const { cashFlow, agingDebts, projectProfitability, executiveMetrics } = data || {};
    const startingCash = cashFlow?.startingCash ?? cashFlow?.currentCashBalance ?? 0;
    const d30 = cashFlow?.d30 || cashFlow?.forecastResults?.find((f: any) => f.period === 'DAY_1_30') || cashFlow?.forecastResults?.[0];
    const d60 = cashFlow?.d60 || cashFlow?.forecastResults?.find((f: any) => f.period === 'DAY_31_60') || cashFlow?.forecastResults?.[1];
    const d90 = cashFlow?.d90 || cashFlow?.forecastResults?.find((f: any) => f.period === 'DAY_61_90') || cashFlow?.forecastResults?.[2];

    return (
        <div className="w-full space-y-5 sm:space-y-6">
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
                        <Activity className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-[11px] tracking-wider uppercase">
                            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            TSOL Executive Business Intelligence
                        </div>
                        <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                            Bảng Điều Hành BI & Dự Báo Dòng Tiền Động
                        </h1>
                        <p className="text-xs text-slate-500">
                            Phân tích chuyên sâu tài chính, tuổi nợ 5 nhóm, hiệu quả dự án & cảnh báo an toàn dòng tiền
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <button 
                        onClick={() => loadData(true)}
                        disabled={refreshing}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all border border-slate-200 cursor-pointer shadow-2xs disabled:opacity-60 whitespace-nowrap"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
                        {refreshing ? 'Đang cập nhật...' : 'Làm mới số liệu'}
                    </button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Runway Card */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Khả năng hoạt động (Runway)
                            </span>
                            <div className={`p-2 rounded-xl ${
                                (executiveMetrics?.runwayMonths || 0) >= 6 
                                    ? 'bg-emerald-50 text-emerald-600' 
                                    : (executiveMetrics?.runwayMonths || 0) > 0
                                    ? 'bg-amber-50 text-amber-600'
                                    : 'bg-rose-50 text-rose-600'
                            }`}>
                                <Clock className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="mt-3 flex items-baseline gap-2">
                            <span className={`text-2xl sm:text-3xl font-bold ${
                                executiveMetrics?.isNegativeCash ? 'text-rose-600' : 'text-slate-900'
                            }`}>
                                {executiveMetrics?.isNegativeCash
                                    ? 'Quỹ âm'
                                    : executiveMetrics?.runwayMonths !== undefined && executiveMetrics?.runwayMonths !== null
                                        ? `${executiveMetrics.runwayMonths} tháng`
                                        : 'N/A'}
                            </span>
                        </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">
                        {executiveMetrics?.isNegativeCash
                            ? 'Cảnh báo: Quỹ tiền mặt đang âm, cần bổ sung vốn'
                            : 'Dựa trên chi phí bình quân 3 tháng gần nhất'}
                    </p>
                </div>

                {/* Net Working Capital */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Vốn Lưu Động Ròng (NWC)
                            </span>
                            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                                <DollarSign className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="mt-3">
                            <span className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                                {formatCurrency(executiveMetrics?.netWorkingCapital || 0)}
                            </span>
                        </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">(Tiền mặt + Phải thu + Tồn kho) - Phải trả</p>
                </div>

                {/* DSO */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Kỳ Thu Tiền Bình Quân (DSO)
                            </span>
                            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                                <BarChart3 className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="mt-3 flex items-baseline gap-2">
                            <span className="text-2xl sm:text-3xl font-bold text-slate-900">
                                {executiveMetrics?.dsoDays || 0} ngày
                            </span>
                        </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">Thời gian trung bình thu hồi nợ KH</p>
                </div>

                {/* DPO */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Kỳ Trả Nợ Bình Quân (DPO)
                            </span>
                            <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
                                <Layers className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="mt-3 flex items-baseline gap-2">
                            <span className="text-2xl sm:text-3xl font-bold text-slate-900">
                                {executiveMetrics?.dpoDays || 0} ngày
                            </span>
                        </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">Thời gian trung bình thanh toán cho NCC</p>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 gap-4 sm:gap-6 overflow-x-auto hide-scrollbar">
                {[
                    { key: 'overview', label: 'Tổng Quan Dòng Tiền 30-60-90 Ngày', icon: TrendingUp },
                    { key: 'aging', label: 'Báo Cáo Tuổi Nợ (Aging Report)', icon: AlertTriangle },
                    { key: 'projects', label: 'Hiệu Quả Lãi Lỗ Dự Án (P&L)', icon: Briefcase }
                ].map(t => {
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.key}
                            onClick={() => setActiveTab(t.key as any)}
                            className={`flex items-center gap-2 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                activeTab === t.key 
                                    ? 'border-emerald-600 text-emerald-600 font-bold' 
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <Icon className="w-4 h-4" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {/* Tab 1: Cash Flow Forecast */}
            {activeTab === 'overview' && (
                <div className="space-y-6">
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                <TrendingUp className="w-5 h-5 text-emerald-600" />
                                Dự Báo Dòng Tiền Cuốn Chiếu (Rolling Cash Flow Forecast)
                            </h2>
                            <span className="text-xs text-slate-400">Dự phóng dựa trên thời hạn công nợ và chi phí</span>
                        </div>

                        {/* Rolling Cash Flow Recharts Visualization */}
                        <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                            <div className="w-full h-[270px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart
                                        data={[
                                            {
                                                name: 'Hiện tại',
                                                inflow: 0,
                                                outflow: 0,
                                                balance: startingCash,
                                            },
                                            {
                                                name: '30 ngày tới',
                                                inflow: d30?.expectedInflow || 0,
                                                outflow: d30?.expectedOutflow || 0,
                                                balance: d30?.projectedCash ?? d30?.projectedBalance ?? startingCash,
                                            },
                                            {
                                                name: '60 ngày tới',
                                                inflow: d60?.expectedInflow || 0,
                                                outflow: d60?.expectedOutflow || 0,
                                                balance: d60?.projectedCash ?? d60?.projectedBalance ?? startingCash,
                                            },
                                            {
                                                name: '90 ngày tới',
                                                inflow: d90?.expectedInflow || 0,
                                                outflow: d90?.expectedOutflow || 0,
                                                balance: d90?.projectedCash ?? d90?.projectedBalance ?? startingCash,
                                            },
                                        ]}
                                        margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                                        <YAxis tickFormatter={formatShortAxis} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={60} />
                                        <RechartsTooltip
                                            formatter={(value: any, name: any) => [formatCurrency(Number(value || 0)), name]}
                                            contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                                        <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Ngưỡng âm quỹ (0đ)', position: 'insideBottomRight', fill: '#ef4444', fontSize: 10 }} />
                                        <Bar dataKey="inflow" name="Phải thu dự kiến" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false} />
                                        <Bar dataKey="outflow" name="Phải chi dự kiến" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false} />
                                        <Line type="monotone" dataKey="balance" name="Số dư quỹ dự phóng" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 4, fill: '#2563eb' }} isAnimationActive={false} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            {/* Current Cash */}
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                                <div>
                                    <span className="text-xs font-bold text-slate-600 uppercase">Tiền mặt hiện tại</span>
                                    <p className="text-xl font-bold text-slate-900 mt-1.5 font-mono">
                                        {formatCurrency(startingCash)}
                                    </p>
                                </div>
                                <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600 mt-3">
                                    ✓ Số dư thực tế sổ quỹ
                                </span>
                            </div>

                            {/* 30 Days Forecast */}
                            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-col justify-between">
                                <div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-emerald-800 uppercase">Kỳ 30 Ngày tới</span>
                                        <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">30D</span>
                                    </div>
                                    <p className="text-xl font-bold text-emerald-900 mt-1.5 font-mono">
                                        {formatCurrency(d30?.projectedCash ?? d30?.projectedBalance ?? 0)}
                                    </p>
                                </div>
                                <div className="text-xs text-slate-600 mt-3 pt-2 border-t border-emerald-200/60 space-y-1">
                                    <div className="flex justify-between"><span>Thu dự kiến:</span> <span className="text-emerald-700 font-bold">+{formatCurrency(d30?.expectedInflow || 0)}</span></div>
                                    <div className="flex justify-between"><span>Chi dự kiến:</span> <span className="text-rose-600 font-bold">-{formatCurrency(d30?.expectedOutflow || 0)}</span></div>
                                </div>
                            </div>

                            {/* 60 Days Forecast */}
                            <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200 flex flex-col justify-between">
                                <div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-teal-800 uppercase">Kỳ 60 Ngày tới</span>
                                        <span className="text-[10px] bg-teal-100 text-teal-800 px-2 py-0.5 rounded-full font-bold">60D</span>
                                    </div>
                                    <p className="text-xl font-bold text-teal-900 mt-1.5 font-mono">
                                        {formatCurrency(d60?.projectedCash ?? d60?.projectedBalance ?? 0)}
                                    </p>
                                </div>
                                <div className="text-xs text-slate-600 mt-3 pt-2 border-t border-teal-200/60 space-y-1">
                                    <div className="flex justify-between"><span>Thu dự kiến:</span> <span className="text-emerald-700 font-bold">+{formatCurrency(d60?.expectedInflow || 0)}</span></div>
                                    <div className="flex justify-between"><span>Chi dự kiến:</span> <span className="text-rose-600 font-bold">-{formatCurrency(d60?.expectedOutflow || 0)}</span></div>
                                </div>
                            </div>

                            {/* 90 Days Forecast */}
                            <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200 flex flex-col justify-between">
                                <div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold text-cyan-800 uppercase">Kỳ 90 Ngày tới</span>
                                        <span className="text-[10px] bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded-full font-bold">90D</span>
                                    </div>
                                    <p className="text-xl font-bold text-cyan-900 mt-1.5 font-mono">
                                        {formatCurrency(d90?.projectedCash ?? d90?.projectedBalance ?? 0)}
                                    </p>
                                </div>
                                <div className="text-xs text-slate-600 mt-3 pt-2 border-t border-cyan-200/60 space-y-1">
                                    <div className="flex justify-between"><span>Thu dự kiến:</span> <span className="text-emerald-700 font-bold">+{formatCurrency(d90?.expectedInflow || 0)}</span></div>
                                    <div className="flex justify-between"><span>Chi dự kiến:</span> <span className="text-rose-600 font-bold">-{formatCurrency(d90?.expectedOutflow || 0)}</span></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab 2: Aging Debt Report */}
            {activeTab === 'aging' && (() => {
                const activeAging = agingSide === 'receivables' ? agingDebts?.receivables : agingDebts?.payables;
                const rawPartners: any[] = activeAging?.items || activeAging?.partners || [];
                const filteredPartners = rawPartners
                    .filter((item) => {
                        if (agingBucketFilter === 'ALL') return true;
                        if (agingBucketFilter === 'CURRENT') return (item.currentAmount || 0) > 0;
                        if (agingBucketFilter === '1_30') return (item.overdue1To30 || 0) > 0;
                        if (agingBucketFilter === '31_60') return (item.overdue31To60 || 0) > 0;
                        if (agingBucketFilter === '61_90') return (item.overdue61To90 || 0) > 0;
                        if (agingBucketFilter === '90_PLUS') return (item.overdue90Plus || 0) > 0;
                        return true;
                    })
                    .sort((a, b) => {
                        const sevA = (a.overdue90Plus || 0) * 4 + (a.overdue61To90 || 0) * 3 + (a.overdue31To60 || 0) * 2 + (a.overdue1To30 || 0);
                        const sevB = (b.overdue90Plus || 0) * 4 + (b.overdue61To90 || 0) * 3 + (b.overdue31To60 || 0) * 2 + (b.overdue1To30 || 0);
                        if (sevB !== sevA) return sevB - sevA;
                        return (b.totalDebt || 0) - (a.totalDebt || 0);
                    });

                const handleExportAging = () => {
                    const rows = filteredPartners.map((p) => ({
                        'Đối tác': p.partnerName,
                        'Điện thoại': p.partnerPhone || '',
                        'Tổng nợ': p.totalDebt || 0,
                        'Trong hạn': p.currentAmount || 0,
                        'Quá hạn 1-30 ngày': p.overdue1To30 || 0,
                        'Quá hạn 31-60 ngày': p.overdue31To60 || 0,
                        'Quá hạn 61-90 ngày': p.overdue61To90 || 0,
                        'Quá hạn >90 ngày': p.overdue90Plus || 0,
                    }));
                    exportToExcel(rows, `Bao_cao_tuoi_no_${agingSide === 'receivables' ? 'PhaiThu' : 'PhaiTra'}`);
                };

                return (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Phải thu khách hàng */}
                            <div
                                onClick={() => setAgingSide('receivables')}
                                className={`bg-white p-4 sm:p-6 rounded-2xl border shadow-sm space-y-4 cursor-pointer transition-all ${
                                    agingSide === 'receivables' ? 'border-emerald-400 ring-2 ring-emerald-500/15' : 'border-slate-200/80 hover:border-slate-300'
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                                    <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
                                        <TrendingUp className="w-5 h-5 text-emerald-600" />
                                        Tuổi Nợ Phải Thu Khách Hàng (Receivables)
                                    </h3>
                                    <span className="text-sm font-bold text-slate-900 font-mono">
                                        Tổng: {formatCurrency(agingDebts?.receivables?.totalDebt || 0)}
                                    </span>
                                </div>
                                <div className="space-y-2">
                                    {[
                                        { key: 'CURRENT' as const, label: 'Trong hạn', val: agingDebts?.receivables?.totalCurrent, color: 'bg-emerald-500' },
                                        { key: '1_30' as const, label: 'Quá hạn 1 - 30 ngày', val: agingDebts?.receivables?.totalOverdue1To30, color: 'bg-blue-500' },
                                        { key: '31_60' as const, label: 'Quá hạn 31 - 60 ngày', val: agingDebts?.receivables?.totalOverdue31To60, color: 'bg-amber-500' },
                                        { key: '61_90' as const, label: 'Quá hạn 61 - 90 ngày', val: agingDebts?.receivables?.totalOverdue61To90, color: 'bg-orange-500' },
                                        { key: '90_PLUS' as const, label: 'Quá hạn > 90 ngày (Khó đòi)', val: agingDebts?.receivables?.totalOverdue90Plus, color: 'bg-rose-500' }
                                    ].map((item) => {
                                        const isSelected = agingSide === 'receivables' && agingBucketFilter === item.key;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setAgingSide('receivables');
                                                    setAgingBucketFilter(isSelected ? 'ALL' : item.key);
                                                }}
                                                className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-emerald-50 border-emerald-300'
                                                        : 'bg-slate-50 border-slate-100 hover:bg-slate-100/80'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <span className={`w-3 h-3 rounded-full ${item.color} shrink-0`} />
                                                    <span className="text-xs sm:text-sm font-medium text-slate-700">{item.label}</span>
                                                </div>
                                                <span className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                                                    {formatCurrency(item.val || 0)}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Phải trả nhà cung cấp */}
                            <div
                                onClick={() => setAgingSide('payables')}
                                className={`bg-white p-4 sm:p-6 rounded-2xl border shadow-sm space-y-4 cursor-pointer transition-all ${
                                    agingSide === 'payables' ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200/80 hover:border-slate-300'
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                                    <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
                                        <TrendingDown className="w-5 h-5 text-rose-600" />
                                        Tuổi Nợ Phải Trả Nhà Cung Cấp (Payables)
                                    </h3>
                                    <span className="text-sm font-bold text-slate-900 font-mono">
                                        Tổng: {formatCurrency(agingDebts?.payables?.totalDebt || 0)}
                                    </span>
                                </div>
                                <div className="space-y-2">
                                    {[
                                        { key: 'CURRENT' as const, label: 'Trong hạn', val: agingDebts?.payables?.totalCurrent, color: 'bg-emerald-500' },
                                        { key: '1_30' as const, label: 'Quá hạn 1 - 30 ngày', val: agingDebts?.payables?.totalOverdue1To30, color: 'bg-blue-500' },
                                        { key: '31_60' as const, label: 'Quá hạn 31 - 60 ngày', val: agingDebts?.payables?.totalOverdue31To60, color: 'bg-amber-500' },
                                        { key: '61_90' as const, label: 'Quá hạn 61 - 90 ngày', val: agingDebts?.payables?.totalOverdue61To90, color: 'bg-orange-500' },
                                        { key: '90_PLUS' as const, label: 'Quá hạn > 90 ngày', val: agingDebts?.payables?.totalOverdue90Plus, color: 'bg-rose-500' }
                                    ].map((item) => {
                                        const isSelected = agingSide === 'payables' && agingBucketFilter === item.key;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setAgingSide('payables');
                                                    setAgingBucketFilter(isSelected ? 'ALL' : item.key);
                                                }}
                                                className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-rose-50 border-rose-300'
                                                        : 'bg-slate-50 border-slate-100 hover:bg-slate-100/80'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <span className={`w-3 h-3 rounded-full ${item.color} shrink-0`} />
                                                    <span className="text-xs sm:text-sm font-medium text-slate-700">{item.label}</span>
                                                </div>
                                                <span className="text-xs sm:text-sm font-bold text-slate-900 font-mono">
                                                    {formatCurrency(item.val || 0)}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Drill-down Partner Delinquency Table */}
                        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                                        Danh sách đối tác cần theo dõi / thu hồi công nợ ({agingSide === 'receivables' ? 'Khách hàng' : 'Nhà cung cấp'})
                                    </h3>
                                    <p className="text-xs text-slate-500">Bấm vào từng nhóm tuổi nợ phía trên để lọc nhanh danh sách đối tác</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {agingBucketFilter !== 'ALL' && (
                                        <button
                                            type="button"
                                            onClick={() => setAgingBucketFilter('ALL')}
                                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                        >
                                            Hiện tất cả ({rawPartners.length})
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleExportAging}
                                        disabled={filteredPartners.length === 0}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        Xuất Excel Tuổi Nợ
                                    </button>
                                </div>
                            </div>

                            {filteredPartners.length === 0 ? (
                                <p className="text-sm text-slate-500 py-8 text-center">Không có đối tác nào có số dư công nợ trong nhóm đã chọn.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[780px] text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase font-semibold">
                                                <th className="py-2.5 px-3">Đối tác</th>
                                                <th className="py-2.5 px-3 text-right">Tổng nợ</th>
                                                <th className="py-2.5 px-3 text-right">1–30 ngày</th>
                                                <th className="py-2.5 px-3 text-right">31–60 ngày</th>
                                                <th className="py-2.5 px-3 text-right">61–90 ngày</th>
                                                <th className="py-2.5 px-3 text-right">&gt; 90 ngày</th>
                                                <th className="py-2.5 px-3 text-right">Hành động</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {filteredPartners.map((item) => (
                                                <tr key={item.partnerId} className="hover:bg-slate-50/70">
                                                    <td className="py-2.5 px-3">
                                                        <Link
                                                            href={agingSide === 'receivables' ? `/customers/${item.partnerId}` : `/suppliers/${item.partnerId}`}
                                                            className="font-bold text-slate-900 hover:text-emerald-700 hover:underline block"
                                                        >
                                                            {item.partnerName}
                                                        </Link>
                                                        {item.partnerPhone && (
                                                            <a href={`tel:${item.partnerPhone}`} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-emerald-600 mt-0.5">
                                                                <Phone className="w-3 h-3" /> {item.partnerPhone}
                                                            </a>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{formatCurrency(item.totalDebt || 0)}</td>
                                                    <td className="py-2.5 px-3 text-right font-mono text-blue-700">{item.overdue1To30 > 0 ? formatCurrency(item.overdue1To30) : '—'}</td>
                                                    <td className="py-2.5 px-3 text-right font-mono text-amber-700 font-semibold">{item.overdue31To60 > 0 ? formatCurrency(item.overdue31To60) : '—'}</td>
                                                    <td className="py-2.5 px-3 text-right font-mono text-orange-700 font-semibold">{item.overdue61To90 > 0 ? formatCurrency(item.overdue61To90) : '—'}</td>
                                                    <td className="py-2.5 px-3 text-right font-mono text-rose-600 font-bold">{item.overdue90Plus > 0 ? formatCurrency(item.overdue90Plus) : '—'}</td>
                                                    <td className="py-2.5 px-3 text-right">
                                                        <Link
                                                            href={agingSide === 'receivables' ? `/customers/${item.partnerId}` : `/suppliers/${item.partnerId}`}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-semibold transition"
                                                        >
                                                            Đối chiếu
                                                        </Link>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* Tab 3: Project P&L Analysis */}
            {activeTab === 'projects' && (
                <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-slate-900 text-base">Phân Tích Lợi Nhuận Gộp Theo Dự Án (Project P&L)</h3>
                        <button
                            type="button"
                            onClick={() => {
                                const rows = (projectProfitability || []).map((p: any) => ({
                                    'Mã dự án': p.projectCode,
                                    'Tên dự án': p.projectName,
                                    'Khách hàng': p.customerName,
                                    'Doanh thu': p.totalRevenue || p.revenue || 0,
                                    'Tổng chi phí': p.totalCost || p.cost || 0,
                                    'Lợi nhuận gộp': p.grossProfit || 0,
                                    'Biên lợi nhuận (%)': Number(p.marginPercent || 0).toFixed(1),
                                }));
                                exportToExcel(rows, 'Bao_cao_lai_lo_du_an_PnL');
                            }}
                            disabled={!projectProfitability || projectProfitability.length === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Xuất Excel P&amp;L
                        </button>
                    </div>
                    {(!projectProfitability || projectProfitability.length === 0) ? (
                        <p className="text-sm text-slate-500 py-8 text-center">Chưa có dự án nào có dữ liệu chi phí và hóa đơn.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
                                        <th className="py-3 px-4">Mã & Tên Dự Án</th>
                                        <th className="py-3 px-4">Khách Hàng</th>
                                        <th className="py-3 px-4 text-right">Doanh Thu</th>
                                        <th className="py-3 px-4 text-right">Tổng Chi Phí</th>
                                        <th className="py-3 px-4 text-right">Lợi Nhuận Gộp</th>
                                        <th className="py-3 px-4 text-right">Biên Lợi Nhuận</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {projectProfitability.map((p: any) => {
                                        const projId = p.projectId || p.id;
                                        const margin = Number(p.marginPercent || 0);
                                        const grossProfit = Number(p.grossProfit || 0);
                                        return (
                                            <tr key={projId} className="border-b border-slate-100 hover:bg-slate-50/60">
                                                <td className="py-3 px-4">
                                                    <Link
                                                        href={`/projects/${projId}`}
                                                        className="font-bold font-mono text-emerald-600 hover:text-emerald-700 hover:underline inline-flex items-center gap-1"
                                                    >
                                                        {p.projectCode}
                                                    </Link>
                                                    <p className="text-slate-800 font-semibold">{p.projectName}</p>
                                                </td>
                                                <td className="py-3 px-4 text-slate-600">{p.customerName}</td>
                                                <td className="py-3 px-4 text-right font-semibold text-slate-900 font-mono">{formatCurrency(p.totalRevenue || p.revenue || 0)}</td>
                                                <td className="py-3 px-4 text-right text-rose-600 font-semibold font-mono">{formatCurrency(p.totalCost || p.cost || 0)}</td>
                                                <td className={`py-3 px-4 text-right font-bold font-mono ${grossProfit < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                    {formatCurrency(grossProfit)}
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                                        margin < 0
                                                            ? 'bg-rose-100 text-rose-800'
                                                            : margin >= 20
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}>
                                                        {margin.toFixed(1)}%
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
            )}
        </div>
    );
}
