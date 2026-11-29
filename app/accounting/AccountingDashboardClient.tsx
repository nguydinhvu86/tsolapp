'use client'

import React, { useState, useTransition, useMemo } from 'react';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import Link from 'next/link';
import { 
    DollarSign, TrendingUp, TrendingDown, Wallet, ArrowUpRight, ArrowDownRight, 
    CreditCard, Users, Building2, FileText, Calendar, Plus, RefreshCw, 
    ArrowRight, CheckCircle2, Clock, AlertCircle, PieChart, BarChart3, Scale,
    ArrowUpDown, ArrowUp, ArrowDown
} from 'lucide-react';
import { getFinancialOverviewData } from './actions';

interface Props {
    initialData: any;
}

type SortField = 'code' | 'transactionDate' | 'type' | 'payerReceiver' | 'reason' | 'account' | 'amount';
type SortDirection = 'asc' | 'desc';

export default function AccountingDashboardClient({ initialData }: Props) {
    const [data, setData] = useState(initialData);
    const [year, setYear] = useState<number>(initialData.year || new Date().getFullYear());
    const [isPending, startTransition] = useTransition();

    // Sorting state for recent transactions
    const [sortField, setSortField] = useState<SortField>('transactionDate');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

    const handleYearChange = (newYear: number) => {
        setYear(newYear);
        startTransition(async () => {
            const res = await getFinancialOverviewData(newYear);
            setData(res);
        });
    };

    const formatVND = (amount: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
    };

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection(field === 'amount' || field === 'transactionDate' ? 'desc' : 'asc');
        }
    };

    const sortedTransactions = useMemo(() => {
        if (!data.recentTransactions || !Array.isArray(data.recentTransactions)) return [];
        return [...data.recentTransactions].sort((a: any, b: any) => {
            let comp = 0;
            switch (sortField) {
                case 'code':
                    comp = (a.code || '').localeCompare(b.code || '', 'vi');
                    break;
                case 'transactionDate':
                    comp = new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime();
                    break;
                case 'type':
                    comp = (a.type || '').localeCompare(b.type || '', 'vi');
                    break;
                case 'payerReceiver':
                    comp = (a.payerReceiver || '').localeCompare(b.payerReceiver || '', 'vi');
                    break;
                case 'reason':
                    comp = (a.reason || '').localeCompare(b.reason || '', 'vi');
                    break;
                case 'account':
                    comp = ((a.financeAccount?.name || 'Tiền mặt')).localeCompare((b.financeAccount?.name || 'Tiền mặt'), 'vi');
                    break;
                case 'amount':
                    comp = (a.amount || 0) - (b.amount || 0);
                    break;
                default:
                    comp = 0;
            }
            return sortDirection === 'asc' ? comp : -comp;
        });
    }, [data.recentTransactions, sortField, sortDirection]);

    const { paginatedItems: paginatedTransactions, paginationProps } = usePagination(sortedTransactions, 15, { scrollToTop: false });

    const renderSortIcon = (field: SortField) => {
        if (sortField !== field) {
            return <ArrowUpDown className="w-3 h-3 text-slate-300 ml-1 inline-block" />;
        }
        return sortDirection === 'asc' ? (
            <ArrowUp className="w-3 h-3 text-emerald-600 ml-1 inline-block" />
        ) : (
            <ArrowDown className="w-3 h-3 text-emerald-600 ml-1 inline-block" />
        );
    };

    const formatShortVND = (val: number) => {
        const abs = Math.abs(val);
        if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)} Tỷ`;
        if (abs >= 1_000_000) return `${Math.round(val / 1_000_000)} Tr`;
        if (abs >= 1_000) return `${Math.round(val / 1_000)}k`;
        return `${Math.round(val)}`;
    };

    // Calculate max value for chart scaling
    const maxMonthlyVal = Math.max(
        ...data.monthlyData.map((m: any) => Math.max(m.inflow, m.outflow)),
        1000000
    );
    const yAxisTicks = [maxMonthlyVal, maxMonthlyVal * 0.75, maxMonthlyVal * 0.5, maxMonthlyVal * 0.25, 0];

    return (
        <div className="space-y-6 w-full mx-auto pb-12">
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
                            <Scale className="w-5 h-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                                Trung Tâm Tài Chính & Kế Toán
                            </h1>
                            <p className="text-xs text-slate-500">
                                Giám sát dòng tiền, doanh thu, chi phí, sổ quỹ và công nợ doanh nghiệp
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-nowrap">
                    {/* Year Selector */}
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 shrink-0">
                        {[year - 1, year, year + 1].filter((y, idx, arr) => arr.indexOf(y) === idx).map((y) => (
                            <button
                                key={y}
                                onClick={() => handleYearChange(y)}
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                                    year === y
                                        ? 'bg-white text-emerald-600 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Năm {y}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => handleYearChange(year)}
                        disabled={isPending}
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-xl transition border border-slate-200 shrink-0"
                        title="Làm mới dữ liệu"
                        aria-label="Làm mới dữ liệu"
                    >
                        <RefreshCw className={`w-4 h-4 ${isPending ? 'animate-spin text-emerald-500' : ''}`} />
                    </button>

                    <Link
                        href="/accounting/cash-book?action=receipt"
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-emerald-600/20 transition whitespace-nowrap shrink-0"
                    >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        Lập Phiếu Thu
                    </Link>

                    <Link
                        href="/accounting/cash-book?action=payment"
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-rose-600/20 transition whitespace-nowrap shrink-0"
                    >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        Lập Phiếu Chi
                    </Link>
                </div>
            </div>

            {/* 4 Core Financial KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Tổng Tồn Quỹ Tiền Mặt & Ngân Hàng */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-emerald-500/50 transition">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Tổng Quỹ Hiện Có
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Wallet className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="mt-3">
                        <div className="text-2xl font-black text-slate-900 tracking-tight">
                            {formatVND(data.totalCashBankBalance)}
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-emerald-600 mt-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{data.accounts.length} tài khoản & quỹ đang hoạt động</span>
                        </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <Link href="/accounting/accounts" className="text-emerald-600 font-semibold hover:underline inline-flex items-center gap-1">
                            Chi tiết tài khoản <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>

                {/* 2. Tổng Thu Thực Nhận Trong Năm */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-teal-500/50 transition">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Tổng Thu Thực Tế (Năm {year})
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                            <ArrowDownRight className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="mt-3">
                        <div className="text-2xl font-black text-teal-600 tracking-tight">
                            +{formatVND(data.totalInflow)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                            Thu bán hàng: <span className="font-semibold text-slate-700">{formatVND(data.totalSalesCollected)}</span>
                        </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <Link href="/accounting/cash-book?type=RECEIPT" className="text-teal-600 font-semibold hover:underline inline-flex items-center gap-1">
                            Sổ phiếu thu <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>

                {/* 3. Tổng Chi Thực Tế Trong Năm */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-rose-500/50 transition">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Tổng Chi Thực Tế (Năm {year})
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                            <ArrowUpRight className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="mt-3">
                        <div className="text-2xl font-black text-rose-600 tracking-tight">
                            -{formatVND(data.totalOutflow)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 truncate">
                            Mua hàng: {formatVND(data.totalPurchasePaid)} • Lương: {formatVND(data.totalPayrollPaid)}
                        </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <Link href="/accounting/cash-book?type=PAYMENT" className="text-rose-600 font-semibold hover:underline inline-flex items-center gap-1">
                            Sổ phiếu chi <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>

                {/* 4. Dòng Tiền Thuần (Net Cash Flow) */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-indigo-500/50 transition">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Dòng Tiền Thuần (Net Flow)
                        </span>
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                            data.netCashFlow >= 0 
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400' 
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                        }`}>
                            {data.netCashFlow >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                        </div>
                    </div>
                    <div className="mt-3">
                        <div className={`text-2xl font-black tracking-tight ${
                            data.netCashFlow >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-amber-600 dark:text-amber-400'
                        }`}>
                            {data.netCashFlow >= 0 ? '+' : ''}{formatVND(data.netCashFlow)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                            {data.netCashFlow >= 0 ? 'Dòng tiền dương thặng dư' : 'Dòng tiền chi vượt thu trong kỳ'}
                        </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <Link href="/accounting/reports" className="text-indigo-600 font-semibold hover:underline inline-flex items-center gap-1">
                            Báo cáo lưu chuyển <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>
            </div>

            {/* 2 Debt Summary Cards (AR & AP) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Công Nợ Phải Thu Khách Hàng */}
                <div className="bg-gradient-to-br from-blue-50/70 to-indigo-50/40 p-5 rounded-2xl border border-blue-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
                                    <Users className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900">
                                        Công Nợ Phải Thu (Khách Hàng - AR)
                                    </h3>
                                    <p className="text-[11px] text-slate-500">Tiền hàng khách còn nợ theo hóa đơn</p>
                                </div>
                            </div>
                            <Link href="/accounting/debts?tab=customers" className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1">
                                Đối chiếu nợ <ArrowRight className="w-3 h-3" />
                            </Link>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between">
                            <div>
                                <div className="text-2xl font-black text-blue-700">
                                    {formatVND(data.totalReceivables)}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">Tổng số dư nợ phải thu hiện tại</div>
                            </div>
                            {data.overdueReceivables > 0 && (
                                <div className="text-right">
                                    <div className="text-sm font-bold text-rose-600 flex items-center gap-1 justify-end">
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        {formatVND(data.overdueReceivables)}
                                    </div>
                                    <div className="text-[11px] text-rose-500">Nợ quá hạn cần thu hồi</div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Công Nợ Phải Trả Nhà Cung Cấp */}
                <div className="bg-gradient-to-br from-amber-50/70 to-orange-50/40 p-5 rounded-2xl border border-amber-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shadow-sm">
                                    <Building2 className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900">
                                        Công Nợ Phải Trả (Nhà Cung Cấp - AP)
                                    </h3>
                                    <p className="text-[11px] text-slate-500">Tiền mua hàng và dịch vụ chưa thanh toán</p>
                                </div>
                            </div>
                            <Link href="/accounting/debts?tab=suppliers" className="text-xs font-bold text-amber-600 hover:underline inline-flex items-center gap-1">
                                Kế hoạch trả <ArrowRight className="w-3 h-3" />
                            </Link>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between">
                            <div>
                                <div className="text-2xl font-black text-amber-700">
                                    {formatVND(data.totalPayables)}
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">Tổng số nợ cần chi trả đối tác</div>
                            </div>
                            {data.overduePayables > 0 && (
                                <div className="text-right">
                                    <div className="text-sm font-bold text-rose-600 flex items-center gap-1 justify-end">
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        {formatVND(data.overduePayables)}
                                    </div>
                                    <div className="text-[11px] text-rose-500">Đơn hàng đến hạn / quá hạn</div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Monthly Cash Flow Chart & Category Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 12-Month Cash Flow Bar Chart */}
                <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-emerald-600" />
                            <h3 className="text-sm font-bold text-slate-900">
                                Diễn Biến Dòng Tiền 12 Tháng (Năm {year})
                            </h3>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                            <div className="flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded-sm bg-teal-500"></span>
                                <span className="text-slate-600">Tiền Thu</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="w-3 h-3 rounded-sm bg-rose-500"></span>
                                <span className="text-slate-600">Tiền Chi</span>
                            </div>
                        </div>
                    </div>

                    {/* Chart Container with Y-Axis Labels & Gridlines */}
                    <div className="flex items-stretch gap-2 pt-4 pb-2 border-b border-slate-100">
                        {/* Y-Axis Scale */}
                        <div className="h-56 pb-6 flex flex-col justify-between items-end pr-1.5 text-[10px] font-mono text-slate-400 select-none shrink-0 min-w-[46px]">
                            {yAxisTicks.map((tick, idx) => (
                                <span key={idx} className="leading-none whitespace-nowrap">
                                    {formatShortVND(tick)}
                                </span>
                            ))}
                        </div>

                        {/* Plot Area */}
                        <div className="flex-1 relative h-56 pb-6">
                            {/* Subtle horizontal gridlines */}
                            <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none">
                                {yAxisTicks.map((_, idx) => (
                                    <div key={idx} className="w-full border-t border-dashed border-slate-200/80" />
                                ))}
                            </div>

                            <div className="relative z-10 h-full flex items-end justify-between gap-1.5 sm:gap-2">
                                {data.monthlyData.map((m: any) => {
                                    const inflowHeight = (m.inflow / maxMonthlyVal) * 100;
                                    const outflowHeight = (m.outflow / maxMonthlyVal) * 100;

                                    return (
                                        <div key={m.month} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                                            {/* Tooltip */}
                                            <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col bg-slate-900 text-white text-[10px] p-2 rounded-lg shadow-xl z-20 whitespace-nowrap pointer-events-none">
                                                <div className="font-bold border-b border-slate-700 pb-1 mb-1">Tháng {m.monthNum}/{year}</div>
                                                <div className="text-teal-400">Thu: {formatVND(m.inflow)}</div>
                                                <div className="text-rose-400">Chi: {formatVND(m.outflow)}</div>
                                                <div className="text-slate-300 font-semibold pt-1">Thặng dư: {formatVND(m.net)}</div>
                                            </div>

                                            {/* Bars */}
                                            <div className="w-full flex items-end justify-center gap-1 h-full">
                                                <div 
                                                    style={{ height: `${m.inflow > 0 ? Math.max(inflowHeight, 2) : 0}%` }} 
                                                    className="w-1/2 max-w-[14px] bg-teal-500 hover:bg-teal-600 rounded-t-sm transition-all duration-300"
                                                />
                                                <div 
                                                    style={{ height: `${m.outflow > 0 ? Math.max(outflowHeight, 2) : 0}%` }} 
                                                    className="w-1/2 max-w-[14px] bg-rose-500 hover:bg-rose-600 rounded-t-sm transition-all duration-300"
                                                />
                                            </div>
                                            <span className="absolute -bottom-6 text-[10px] text-slate-500 font-medium whitespace-nowrap">{m.month}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mt-2">
                        <span>Đơn vị tính: VNĐ</span>
                        <Link href="/accounting/reports" className="text-emerald-600 hover:underline font-semibold">
                            Xem báo cáo P&L đầy đủ →
                        </Link>
                    </div>
                </div>

                {/* Expense Categories Breakdown */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <PieChart className="w-4 h-4 text-indigo-600" />
                            <h3 className="text-sm font-bold text-slate-900">
                                Cơ Cấu Các Khoản Chi
                            </h3>
                        </div>

                        <div className="space-y-3.5">
                            {data.expenseCategories.slice(0, 5).map((cat: any, idx: number) => {
                                const pct = data.totalOutflow > 0 ? ((cat.amount / data.totalOutflow) * 100).toFixed(1) : 0;
                                const colors = ['bg-indigo-600', 'bg-emerald-600', 'bg-amber-500', 'bg-rose-500', 'bg-sky-500'];
                                const barColor = colors[idx % colors.length];

                                return (
                                    <div key={cat.name} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-medium text-slate-700 truncate max-w-[160px]">
                                                {cat.name}
                                            </span>
                                            <span className="font-bold text-slate-900">
                                                {formatVND(cat.amount)} <span className="text-[10px] text-slate-400 font-normal">({pct}%)</span>
                                            </span>
                                        </div>
                                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                );
                            })}

                            {data.expenseCategories.length === 0 && (
                                <div className="text-center py-8 text-xs text-slate-400">
                                    Chưa có dữ liệu phát sinh chi phí trong năm {year}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 text-xs">
                        <Link href="/sales/expenses" className="text-indigo-600 font-semibold hover:underline flex items-center justify-between">
                            <span>Quản lý chi tiết chi phí</span>
                            <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>
            </div>

            {/* Recent Cash Transactions Table */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">
                            Chứng Từ Thu - Chi Mới Phát Sinh
                        </h3>
                        <p className="text-xs text-slate-500">Các phiếu thu và phiếu chi gần nhất trong sổ quỹ (Nhấn vào tiêu đề cột để sắp xếp)</p>
                    </div>
                    <Link
                        href="/accounting/cash-book"
                        className="text-xs font-bold text-emerald-600 hover:underline inline-flex items-center gap-1"
                    >
                        Xem toàn bộ sổ quỹ <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                <div className="overflow-x-auto w-full">
                    <table className="w-full text-left text-xs min-w-[850px]">
                        <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-semibold border-y border-slate-200 select-none">
                            <tr>
                                <th 
                                    onClick={() => handleSort('code')}
                                    className="py-3 px-3.5 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Mã Phiếu</span>
                                        {renderSortIcon('code')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('transactionDate')}
                                    className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Ngày Lập</span>
                                        {renderSortIcon('transactionDate')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('type')}
                                    className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Loại Phiếu</span>
                                        {renderSortIcon('type')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('payerReceiver')}
                                    className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Người Nộp / Nhận</span>
                                        {renderSortIcon('payerReceiver')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('reason')}
                                    className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Lý Do / Nội Dung</span>
                                        {renderSortIcon('reason')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('account')}
                                    className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center">
                                        <span>Tài Khoản / Quỹ</span>
                                        {renderSortIcon('account')}
                                    </div>
                                </th>
                                <th 
                                    onClick={() => handleSort('amount')}
                                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100 transition"
                                >
                                    <div className="flex items-center justify-end">
                                        <span>Số Tiền (VNĐ)</span>
                                        {renderSortIcon('amount')}
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedTransactions.map((tx: any) => (
                                <tr key={tx.id} className="hover:bg-slate-50/80 transition">
                                    <td className="py-3 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                                        {tx.code}
                                    </td>
                                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                                        {new Date(tx.transactionDate).toLocaleDateString('vi-VN')}
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            tx.type === 'RECEIPT' 
                                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400' 
                                                : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400'
                                        }`}>
                                            {tx.type === 'RECEIPT' ? 'Phiếu Thu' : 'Phiếu Chi'}
                                        </span>
                                    </td>
                                    <td className="py-3 px-3 font-medium text-slate-800">
                                        {tx.payerReceiver}
                                    </td>
                                    <td className="py-3 px-3 text-slate-500 max-w-xs truncate">
                                        {tx.reason || '—'}
                                    </td>
                                    <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                                        {tx.financeAccount?.name || 'Tiền mặt'}
                                    </td>
                                    <td className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                                        tx.type === 'RECEIPT' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                    }`}>
                                        {tx.type === 'RECEIPT' ? '+' : '-'}{formatVND(tx.amount)}
                                    </td>
                                </tr>
                            ))}

                            {sortedTransactions.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                                        Chưa có phát sinh phiếu thu / phiếu chi trong sổ quỹ.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
            </div>
        </div>
    );
}
