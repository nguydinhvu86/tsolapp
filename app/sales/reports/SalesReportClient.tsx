'use client';

import React, { useState, useMemo } from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    Legend,
    AreaChart,
    Area,
    PieChart,
    Pie,
    Cell,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Calendar,
    TrendingUp,
    DollarSign,
    Users,
    Package,
    FileText,
    CreditCard,
    Search,
    ArrowUpRight,
    Activity,
    FileSpreadsheet,
    Printer,
    Wallet,
    AlertTriangle,
    Award,
    BarChart3,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatMoney, formatDate, getLocalDateString } from '@/lib/utils/formatters';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { exportSalesExecutiveExcel } from '@/lib/utils/executive-report-excel';
import type { ReportCompanyMeta } from '@/lib/utils/inventory-report-excel';
import { ExecutiveReportPrintModal } from '@/app/components/reports/ExecutiveReportPrintModal';

const CHART_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

export function SalesReportClient({
    invoices,
    payments,
    expenses,
    customers,
    estimates = [],
    users,
    companyInfo,
    isAdminOrManager,
}: {
    invoices: any[];
    payments: any[];
    expenses: any[];
    customers: any[];
    estimates?: any[];
    users?: any[];
    companyInfo?: ReportCompanyMeta;
    isAdminOrManager?: boolean;
}) {
    const today = new Date();
    const firstDayOfYear = new Date(today.getFullYear(), 0, 1);

    const [startDate, setStartDate] = useState(getLocalDateString(firstDayOfYear));
    const [endDate, setEndDate] = useState(getLocalDateString(today));
    const [activeTab, setActiveTab] = useState<'overview' | 'customer' | 'product' | 'estimate' | 'expense' | 'invoice' | 'payment'>('overview');
    const [isPrintOpen, setIsPrintOpen] = useState(false);

    // Filter states
    const [customerSearch, setCustomerSearch] = useState('');
    const [productSearch, setProductSearch] = useState('');
    const [invoiceSearch, setInvoiceSearch] = useState('');
    const [invoiceStatus, setInvoiceStatus] = useState('ALL');
    const [expenseSearch, setExpenseSearch] = useState('');
    const [expenseCategory, setExpenseCategory] = useState('ALL');
    const [estimateSearch, setEstimateSearch] = useState('');
    const [estimateStatus, setEstimateStatus] = useState('ALL');
    const [paymentSearch, setPaymentSearch] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('ALL');

    const applyPreset = (preset: 'MONTH' | 'PREV_MONTH' | 'QUARTER' | 'YEAR') => {
        const now = new Date();
        if (preset === 'MONTH') {
            setStartDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)));
            setEndDate(getLocalDateString(now));
        } else if (preset === 'PREV_MONTH') {
            setStartDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
            setEndDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 0)));
        } else if (preset === 'QUARTER') {
            const qStart = Math.floor(now.getMonth() / 3) * 3;
            setStartDate(getLocalDateString(new Date(now.getFullYear(), qStart, 1)));
            setEndDate(getLocalDateString(now));
        } else {
            setStartDate(getLocalDateString(new Date(now.getFullYear(), 0, 1)));
            setEndDate(getLocalDateString(now));
        }
    };

    const filterByDate = (items: any[], dateField = 'date') => {
        if (!startDate || !endDate) return items;
        const start = new Date(`${startDate}T00:00:00`);
        const end = new Date(`${endDate}T23:59:59.999`);
        return items.filter((item) => {
            const d = new Date(item[dateField]);
            return d >= start && d <= end;
        });
    };

    const filteredInvoices = useMemo(() => filterByDate(invoices), [invoices, startDate, endDate]);
    const filteredPayments = useMemo(() => filterByDate(payments), [payments, startDate, endDate]);
    const filteredExpenses = useMemo(() => filterByDate(expenses), [expenses, startDate, endDate]);
    const filteredEstimates = useMemo(() => filterByDate(estimates), [estimates, startDate, endDate]);

    // Primary Executive KPIs
    const totalSales = useMemo(() => filteredInvoices.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0), [filteredInvoices]);
    const totalPayments = useMemo(() => filteredPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0), [filteredPayments]);
    const totalExpenses = useMemo(() => filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0), [filteredExpenses]);
    const netCashflow = totalPayments - totalExpenses;
    const collectionRate = totalSales > 0 ? Math.min(100, (totalPayments / totalSales) * 100) : 0;
    const avgInvoiceValue = filteredInvoices.length > 0 ? totalSales / filteredInvoices.length : 0;

    const totalDebt = useMemo(() => {
        return customers.reduce((sum, c) => {
            const validInvoices = c.salesInvoices ? c.salesInvoices.filter((i: any) => !['CANCELLED', 'DRAFT'].includes(i.status)) : [];
            const exactSales = validInvoices.reduce((s: number, inv: any) => s + (Number(inv.totalAmount) || 0), 0);
            const exactPayments = validInvoices.reduce((s: number, inv: any) => s + (Number(inv.paidAmount) || 0), 0);
            return sum + Math.max(0, exactSales - exactPayments);
        }, 0);
    }, [customers]);

    const overdueStats = useMemo(() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        let count = 0;
        let amount = 0;
        filteredInvoices.forEach((inv) => {
            const rem = Math.max(0, (Number(inv.totalAmount) || 0) - (Number(inv.paidAmount) || 0));
            if (rem > 0 && inv.dueDate && new Date(inv.dueDate) < now) {
                count++;
                amount += rem;
            }
        });
        return { count, amount };
    }, [filteredInvoices]);

    const estimateStats = useMemo(() => {
        const total = filteredEstimates.length;
        const won = filteredEstimates.filter((e) => ['ACCEPTED', 'ORDERED', 'INVOICED'].includes(e.status)).length;
        const totalValue = filteredEstimates.reduce((s, e) => s + (Number(e.totalAmount) || 0), 0);
        const wonValue = filteredEstimates
            .filter((e) => ['ACCEPTED', 'ORDERED', 'INVOICED'].includes(e.status))
            .reduce((s, e) => s + (Number(e.totalAmount) || 0), 0);
        const winRate = total > 0 ? (won / total) * 100 : 0;
        return { total, won, totalValue, wonValue, winRate };
    }, [filteredEstimates]);

    // Timeline Data
    const timelineData = useMemo(() => {
        const start = startDate ? new Date(`${startDate}T00:00:00`) : new Date(0);
        const end = endDate ? new Date(`${endDate}T23:59:59`) : new Date();
        const rangeDays = Math.max(1, (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const byMonth = rangeDays > 45;

        const dataMap = new Map<string, { sortKey: string; displayDate: string; 'Doanh Thu': number; 'Thực Thu': number; 'Chi Phí': number }>();
        const getKeyAndLabel = (rawDate: any) => {
            const d = new Date(rawDate);
            if (isNaN(d.getTime())) return null;
            if (byMonth) {
                const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                return { sortKey: ym, displayDate: `Th${d.getMonth() + 1}/${d.getFullYear()}` };
            }
            const ymd = getLocalDateString(d);
            return { sortKey: ymd, displayDate: formatDate(d) };
        };

        filteredInvoices.forEach((b) => {
            const k = getKeyAndLabel(b.date);
            if (!k) return;
            if (!dataMap.has(k.sortKey)) dataMap.set(k.sortKey, { ...k, 'Doanh Thu': 0, 'Thực Thu': 0, 'Chi Phí': 0 });
            dataMap.get(k.sortKey)!['Doanh Thu'] += Number(b.totalAmount) || 0;
        });

        filteredPayments.forEach((p) => {
            const k = getKeyAndLabel(p.date);
            if (!k) return;
            if (!dataMap.has(k.sortKey)) dataMap.set(k.sortKey, { ...k, 'Doanh Thu': 0, 'Thực Thu': 0, 'Chi Phí': 0 });
            dataMap.get(k.sortKey)!['Thực Thu'] += Number(p.amount) || 0;
        });

        filteredExpenses.forEach((e) => {
            const k = getKeyAndLabel(e.date);
            if (!k) return;
            if (!dataMap.has(k.sortKey)) dataMap.set(k.sortKey, { ...k, 'Doanh Thu': 0, 'Thực Thu': 0, 'Chi Phí': 0 });
            dataMap.get(k.sortKey)!['Chi Phí'] += Number(e.amount) || 0;
        });

        return Array.from(dataMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    }, [filteredInvoices, filteredPayments, filteredExpenses, startDate, endDate]);

    // Customer Report Data
    const customerReportData = useMemo(() => {
        const map = new Map<string, any>();
        customers.forEach((c) => {
            const validInvoices = c.salesInvoices ? c.salesInvoices.filter((i: any) => !['CANCELLED', 'DRAFT'].includes(i.status)) : [];
            const exactSales = validInvoices.reduce((s: number, inv: any) => s + (Number(inv.totalAmount) || 0), 0);
            const exactPayments = validInvoices.reduce((s: number, inv: any) => s + (Number(inv.paidAmount) || 0), 0);
            map.set(c.id, {
                id: c.id,
                name: c.name,
                phone: c.phone,
                email: c.email,
                totalSales: 0,
                totalPaid: 0,
                invoiceCount: 0,
                currentDebt: Math.max(0, exactSales - exactPayments),
            });
        });

        filteredInvoices.forEach((inv) => {
            if (inv.customerId && map.has(inv.customerId)) {
                const entry = map.get(inv.customerId);
                entry.totalSales += Number(inv.totalAmount) || 0;
                entry.invoiceCount += 1;
            }
        });

        filteredPayments.forEach((p) => {
            if (p.customerId && map.has(p.customerId)) {
                map.get(p.customerId).totalPaid += Number(p.amount) || 0;
            }
        });

        let result = Array.from(map.values())
            .filter((c) => c.totalSales > 0 || c.totalPaid > 0 || c.currentDebt > 0)
            .sort((a, b) => b.totalSales - a.totalSales);

        if (customerSearch.trim()) {
            const q = customerSearch.toLowerCase();
            result = result.filter((c) => c.name?.toLowerCase().includes(q) || c.phone?.toLowerCase().includes(q));
        }
        return result;
    }, [customers, filteredInvoices, filteredPayments, customerSearch]);

    // Product Report Data
    const productReportData = useMemo(() => {
        const map = new Map<string, any>();
        filteredInvoices.forEach((inv) => {
            (inv.items || []).forEach((item: any) => {
                const prodId = item.productId || item.customName || 'unknown';
                if (!map.has(prodId)) {
                    map.set(prodId, {
                        id: prodId,
                        sku: item.product?.sku || '-',
                        name: item.product?.name || item.customName || 'Sản phẩm / Dịch vụ',
                        unit: item.unit || item.product?.unit || '',
                        totalQuantity: 0,
                        totalRevenue: 0,
                    });
                }
                const p = map.get(prodId);
                p.totalQuantity += Number(item.quantity) || 0;
                p.totalRevenue += Number(item.totalPrice) || 0;
            });
        });

        let result = Array.from(map.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);
        if (productSearch.trim()) {
            const q = productSearch.toLowerCase();
            result = result.filter((p) => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));
        }
        return result.map((p) => ({ ...p, avgPrice: p.totalQuantity > 0 ? p.totalRevenue / p.totalQuantity : 0 }));
    }, [filteredInvoices, productSearch]);

    const topProductsChartData = useMemo(() => {
        if (productReportData.length <= 5) return productReportData.map((p) => ({ name: p.name, value: p.totalRevenue }));
        const top5 = productReportData.slice(0, 5).map((p) => ({ name: p.name, value: p.totalRevenue }));
        const others = productReportData.slice(5).reduce((s, p) => s + p.totalRevenue, 0);
        return [...top5, { name: 'Khác', value: others }];
    }, [productReportData]);

    const expenseCategoriesList = useMemo(() => {
        const unique = new Map<string, string>();
        expenses.forEach((e) => {
            if (e.category) unique.set(e.categoryId, e.category.name);
        });
        return Array.from(unique.entries()).map(([id, name]) => ({ id, name }));
    }, [expenses]);

    const displayInvoices = useMemo(() => {
        return filteredInvoices.filter((inv) => {
            if (invoiceStatus !== 'ALL' && inv.status !== invoiceStatus) return false;
            if (invoiceSearch.trim()) {
                const q = invoiceSearch.toLowerCase();
                return inv.code?.toLowerCase().includes(q) || inv.customer?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [filteredInvoices, invoiceSearch, invoiceStatus]);

    const displayExpenses = useMemo(() => {
        return filteredExpenses.filter((e) => {
            if (expenseCategory !== 'ALL' && e.categoryId !== expenseCategory) return false;
            if (expenseSearch.trim()) {
                const q = expenseSearch.toLowerCase();
                return e.description?.toLowerCase().includes(q) || e.code?.toLowerCase().includes(q) || e.category?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [filteredExpenses, expenseSearch, expenseCategory]);

    const displayEstimates = useMemo(() => {
        return filteredEstimates.filter((e) => {
            if (estimateStatus !== 'ALL' && e.status !== estimateStatus) return false;
            if (estimateSearch.trim()) {
                const q = estimateSearch.toLowerCase();
                return e.code?.toLowerCase().includes(q) || e.customer?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [filteredEstimates, estimateSearch, estimateStatus]);

    const displayPayments = useMemo(() => {
        return filteredPayments.filter((p) => {
            if (paymentMethod !== 'ALL' && p.paymentMethod !== paymentMethod) return false;
            if (paymentSearch.trim()) {
                const q = paymentSearch.toLowerCase();
                return p.code?.toLowerCase().includes(q) || p.reference?.toLowerCase().includes(q) || p.customer?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [filteredPayments, paymentSearch, paymentMethod]);

    const customerPag = usePagination(customerReportData, 15);
    const productPag = usePagination(productReportData, 15);
    const estimatePag = usePagination(displayEstimates, 15);
    const expensePag = usePagination(displayExpenses, 15);
    const invoicePag = usePagination(displayInvoices, 15);
    const paymentPag = usePagination(displayPayments, 15);

    const handleExportExecutiveExcel = async () => {
        await exportSalesExecutiveExcel({
            company: companyInfo,
            startDate,
            endDate,
            kpis: {
                totalSales,
                totalPayments,
                totalDebt,
                totalExpenses,
                netCashflow,
                collectionRate,
                invoiceCount: filteredInvoices.length,
                paymentCount: filteredPayments.length,
                estimateWinRate: estimateStats.winRate,
            },
            customers: customerReportData,
            products: productReportData,
            invoices: displayInvoices,
        });
        toast.success('Đã xuất bộ Báo cáo Doanh Thu Excel (4 sheet) thành công!');
    };

    const formatShortVnd = (val: number) => {
        if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}T`;
        if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}M`;
        if (val >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
        return String(val);
    };

    const renderStatusBadge = (status: string) => {
        const map: Record<string, { label: string; cls: string }> = {
            PAID: { label: 'Đã thu đủ', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            PARTIAL_PAID: { label: 'Thu 1 phần', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
            ISSUED: { label: 'Chờ thu', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
            ACCEPTED: { label: 'Đã chốt', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            ORDERED: { label: 'Đã lên SO', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
            INVOICED: { label: 'Đã xuất HĐ', cls: 'bg-purple-100 text-purple-800 border-purple-200' },
            SENT: { label: 'Đã gửi KH', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
            DRAFT: { label: 'Bản nháp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
            REJECTED: { label: 'Từ chối', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
            EXPIRED: { label: 'Hết hạn', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
        };
        const m = map[status] || { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
        return (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${m.cls}`}>
                {m.label}
            </span>
        );
    };

    return (
        <div className="space-y-5 w-full">
            {/* EXECUTIVE COMMAND HEADER */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <BarChart3 size={18} />
                            </div>
                            <div>
                                <h1 className="text-lg font-extrabold text-slate-900 tracking-tight m-0">
                                    Báo Cáo Phân Tích Doanh Thu &amp; Kinh Doanh
                                </h1>
                                <p className="text-xs text-slate-500 m-0 mt-0.5">
                                    Tổng quan hiệu suất bán hàng, lưu chuyển dòng tiền, tỷ lệ thu hồi công nợ và cơ cấu sản phẩm
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {isAdminOrManager && users && users.length > 0 && (
                            <select
                                className="h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 cursor-pointer"
                                defaultValue={typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('employeeId') || '' : ''}
                                onChange={(e) => {
                                    const params = new URLSearchParams(window.location.search);
                                    if (e.target.value) params.set('employeeId', e.target.value);
                                    else params.delete('employeeId');
                                    window.location.href = `/sales/reports?${params.toString()}`;
                                }}
                            >
                                <option value="">Tất cả nhân viên</option>
                                {users.map((u: any) => (
                                    <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                            </select>
                        )}

                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                            {[
                                { key: 'MONTH', label: 'Tháng này' },
                                { key: 'PREV_MONTH', label: 'Tháng trước' },
                                { key: 'QUARTER', label: 'Quý này' },
                                { key: 'YEAR', label: 'Năm nay' },
                            ].map((p) => (
                                <button
                                    key={p.key}
                                    type="button"
                                    onClick={() => applyPreset(p.key as any)}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-emerald-700 transition-colors cursor-pointer"
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
                            <Calendar size={14} className="text-emerald-600 shrink-0" />
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                style={{ border: 'none', background: 'transparent' }}
                                className="border-0 bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer tabular-nums"
                            />
                            <span className="text-slate-400 text-xs">→</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                style={{ border: 'none', background: 'transparent' }}
                                className="border-0 bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer tabular-nums"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={handleExportExecutiveExcel}
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                        >
                            <FileSpreadsheet size={14} />
                            <span>Xuất Excel</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsPrintOpen(true)}
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                        >
                            <Printer size={14} className="text-indigo-600" />
                            <span>In / PDF</span>
                        </button>
                    </div>
                </div>

                {/* Navigation Tabs (Native Light/Dark Compatible) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100">
                    {[
                        { key: 'overview', label: 'Tổng Quan', icon: TrendingUp },
                        { key: 'customer', label: `Khách Hàng (${customerReportData.length})`, icon: Users },
                        { key: 'product', label: `Sản Phẩm (${productReportData.length})`, icon: Package },
                        { key: 'estimate', label: `Báo Giá (${displayEstimates.length})`, icon: FileText },
                        { key: 'expense', label: `Chi Phí (${displayExpenses.length})`, icon: DollarSign },
                        { key: 'invoice', label: `Hóa Đơn Xuất (${displayInvoices.length})`, icon: FileText },
                        { key: 'payment', label: `Dòng Tiền Thu (${displayPayments.length})`, icon: CreditCard },
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key as any)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                                    active
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                                <Icon size={14} />
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ==================== TAB 1: EXECUTIVE OVERVIEW ==================== */}
            {activeTab === 'overview' && (
                <div className="space-y-5">
                    {/* 4 Executive KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        {/* Total Sales */}
                        <div className="bg-white p-5 rounded-2xl border border-blue-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Tổng Doanh Thu</span>
                                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                    <TrendingUp size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-blue-700 tracking-tight truncate">
                                {formatMoney(totalSales)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                                <span>{filteredInvoices.length} hóa đơn trong kỳ</span>
                                <span className="font-mono font-semibold text-slate-700">TB: {formatShortVnd(avgInvoiceValue)}/HĐ</span>
                            </div>
                        </div>

                        {/* Collected Cash */}
                        <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Thực Thu Trong Kỳ</span>
                                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <Wallet size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-emerald-700 tracking-tight truncate">
                                {formatMoney(totalPayments)}
                            </div>
                            <div className="space-y-1 pt-1 border-t border-slate-100">
                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="text-slate-500">{filteredPayments.length} phiếu thu</span>
                                    <span className="font-bold text-emerald-600">Thu hồi {collectionRate.toFixed(1)}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${collectionRate}%` }} />
                                </div>
                            </div>
                        </div>

                        {/* Accounts Receivable */}
                        <div className="bg-white p-5 rounded-2xl border border-amber-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Công Nợ Phải Thu</span>
                                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                    <ArrowUpRight size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-amber-600 tracking-tight truncate">
                                {formatMoney(totalDebt)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                                <span className="text-slate-500">Dư nợ lũy kế KH</span>
                                {overdueStats.count > 0 ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                                        <AlertTriangle size={12} /> {overdueStats.count} HĐ quá hạn
                                    </span>
                                ) : (
                                    <span className="font-semibold text-emerald-600">Không có nợ quá hạn</span>
                                )}
                            </div>
                        </div>

                        {/* Expenses & Net Cashflow */}
                        <div className="bg-white p-5 rounded-2xl border border-rose-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Chi Phí &amp; Dòng Tiền Ròng</span>
                                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                                    <Activity size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-rose-600 tracking-tight truncate">
                                {formatMoney(totalExpenses)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                                <span className="text-slate-500">{filteredExpenses.length} khoản chi</span>
                                <span className={`font-mono font-bold ${netCashflow >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    Ròng: {formatShortVnd(netCashflow)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Main Chart + Quote Conversion & Insights */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 m-0">Lưu Chuyển Dòng Tiền Kinh Doanh</h3>
                                    <p className="text-[11px] text-slate-500 m-0 mt-0.5">So sánh Doanh thu ghi nhận, Thực thu và Chi phí theo thời gian</p>
                                </div>
                            </div>
                            {timelineData.length > 0 ? (
                                <div className="h-[320px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={timelineData} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="salesRevGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                                </linearGradient>
                                                <linearGradient id="salesPayGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                                </linearGradient>
                                                <linearGradient id="salesExpGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                                                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.35} />
                                            <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                                            <YAxis tickFormatter={formatShortVnd} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                                            <RechartsTooltip formatter={(v: any) => formatMoney(Number(v))} />
                                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                            <Area type="monotone" dataKey="Doanh Thu" stroke="#3b82f6" strokeWidth={2.5} fill="url(#salesRevGrad)" />
                                            <Area type="monotone" dataKey="Thực Thu" stroke="#10b981" strokeWidth={2.5} fill="url(#salesPayGrad)" />
                                            <Area type="monotone" dataKey="Chi Phí" stroke="#ef4444" strokeWidth={2} fill="url(#salesExpGrad)" />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
                                    Chưa có dữ liệu dòng tiền trong khoảng thời gian đã chọn.
                                </div>
                            )}
                        </div>

                        {/* Right Panel: Quote Win Rate + Top 5 Customers */}
                        <div className="xl:col-span-4 space-y-5">
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 m-0 flex items-center gap-1.5">
                                        <Award size={15} className="text-emerald-600" />
                                        <span>Hiệu Suất Báo Giá</span>
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">
                                        Chốt {estimateStats.winRate.toFixed(1)}%
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 text-xs">
                                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                                        <span className="text-[10.5px] text-slate-500 block">Tổng báo giá</span>
                                        <strong className="text-sm font-mono text-slate-900">{estimateStats.total} phiếu</strong>
                                        <span className="block text-[10.5px] font-mono text-slate-500 mt-0.5">{formatShortVnd(estimateStats.totalValue)}</span>
                                    </div>
                                    <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
                                        <span className="text-[10.5px] text-emerald-700 block">Đã chốt / Lên đơn</span>
                                        <strong className="text-sm font-mono text-emerald-700">{estimateStats.won} phiếu</strong>
                                        <span className="block text-[10.5px] font-mono text-emerald-600 mt-0.5">{formatShortVnd(estimateStats.wonValue)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 m-0">
                                        Top 5 Khách Hàng Trọng Điểm
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('customer')}
                                        className="text-[11px] font-semibold text-emerald-600 hover:underline cursor-pointer"
                                    >
                                        Xem tất cả
                                    </button>
                                </div>
                                <div className="space-y-2.5">
                                    {customerReportData.slice(0, 5).map((c, idx) => {
                                        const pct = totalSales > 0 ? Math.min(100, (c.totalSales / totalSales) * 100) : 0;
                                        return (
                                            <div key={c.id} className="space-y-1">
                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                    <span className="font-semibold text-slate-800 truncate">
                                                        {idx + 1}. {c.name}
                                                    </span>
                                                    <span className="font-mono font-bold text-emerald-700 shrink-0">
                                                        {formatMoney(c.totalSales)}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {customerReportData.length === 0 && (
                                        <p className="text-xs text-slate-400 text-center py-4 m-0">Chưa có dữ liệu khách hàng</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Top 5 Products Summary Card */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 m-0">
                                Top 5 Sản Phẩm &amp; Dịch Vụ Đóng Góp Doanh Thu Cao Nhất
                            </h3>
                            <button
                                type="button"
                                onClick={() => setActiveTab('product')}
                                className="text-xs font-semibold text-emerald-600 hover:underline cursor-pointer"
                            >
                                Xem chi tiết →
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-10 text-center">#</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600">Sản Phẩm / Dịch Vụ</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">SL Bán</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">Đơn Giá TB</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">Doanh Thu</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">Tỷ Trọng</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {productReportData.slice(0, 5).map((p, idx) => {
                                        const share = totalSales > 0 ? (p.totalRevenue / totalSales) * 100 : 0;
                                        return (
                                            <tr key={p.id} className="hover:bg-slate-50/70">
                                                <td className="px-3 py-2.5 text-center font-mono text-slate-400">{idx + 1}</td>
                                                <td className="px-3 py-2.5 font-semibold text-slate-900">
                                                    {p.name}
                                                    {p.sku && p.sku !== '-' && <span className="ml-2 text-[10.5px] font-mono text-slate-400">[{p.sku}]</span>}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-700">
                                                    {p.totalQuantity} {p.unit}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-mono text-slate-600">{formatMoney(p.avgPrice)}</td>
                                                <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">{formatMoney(p.totalRevenue)}</td>
                                                <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-600">{share.toFixed(1)}%</td>
                                            </tr>
                                        );
                                    })}
                                    {productReportData.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="text-center py-6 text-slate-400">Chưa có dữ liệu sản phẩm trong kỳ</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== TAB 2: CUSTOMERS ==================== */}
            {activeTab === 'customer' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[220px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={customerSearch}
                                onChange={(e) => setCustomerSearch(e.target.value)}
                                placeholder="Tìm khách hàng theo tên, SĐT..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <span className="text-xs font-semibold text-slate-500">Tổng: {customerReportData.length} khách hàng</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Khách Hàng</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Số HĐ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Doanh Thu Kỳ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Thực Thu Kỳ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Công Nợ Hiện Tại</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {customerPag.paginatedItems.map((c) => (
                                    <tr key={c.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5">
                                            <Link href={`/customers/${c.id}`} className="font-bold text-slate-900 hover:text-emerald-600">
                                                {c.name}
                                            </Link>
                                            {c.phone && <div className="text-[11px] text-slate-400">{c.phone}</div>}
                                        </td>
                                        <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-700">{c.invoiceCount}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-blue-700">{formatMoney(c.totalSales)}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(c.totalPaid)}</td>
                                        <td className={`px-4 py-2.5 text-right font-mono font-bold ${c.currentDebt > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                                            {formatMoney(c.currentDebt)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={2} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG:</td>
                                    <td className="px-4 py-3 text-right font-mono text-blue-700">{formatMoney(customerReportData.reduce((s, c) => s + c.totalSales, 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(customerReportData.reduce((s, c) => s + c.totalPaid, 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-amber-600">{formatMoney(customerReportData.reduce((s, c) => s + c.currentDebt, 0))}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...customerPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 3: PRODUCTS ==================== */}
            {activeTab === 'product' && (
                <div className="space-y-5">
                    {topProductsChartData.length > 0 && (
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 m-0">Cơ Cấu Doanh Thu Theo Sản Phẩm</h3>
                            <div className="h-[250px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={topProductsChartData} cx="50%" cy="50%" innerRadius={55} outerRadius={92} paddingAngle={2} dataKey="value">
                                            {topProductsChartData.map((_, idx) => (
                                                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <RechartsTooltip formatter={(v: any) => formatMoney(Number(v))} />
                                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                            <div className="relative flex-1 min-w-[220px] max-w-sm">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={productSearch}
                                    onChange={(e) => setProductSearch(e.target.value)}
                                    placeholder="Tìm sản phẩm theo SKU hoặc tên..."
                                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                                />
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 font-bold text-slate-600">Mã SKU</th>
                                        <th className="px-4 py-3 font-bold text-slate-600">Tên Sản Phẩm / Dịch Vụ</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-center">ĐVT</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">SL Bán</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">Đơn Giá TB</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Doanh Thu</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {productPag.paginatedItems.map((p) => (
                                        <tr key={p.id} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-2.5 font-mono font-bold text-slate-700">{p.sku}</td>
                                            <td className="px-4 py-2.5 font-semibold text-slate-900">{p.name}</td>
                                            <td className="px-4 py-2.5 text-center text-slate-500">{p.unit || '-'}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-800">{p.totalQuantity}</td>
                                            <td className="px-4 py-2.5 text-right font-mono text-slate-600">{formatMoney(p.avgPrice)}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">{formatMoney(p.totalRevenue)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                    <tr>
                                        <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG:</td>
                                        <td className="px-4 py-3 text-right font-mono text-slate-900">{productReportData.reduce((s, p) => s + p.totalQuantity, 0)}</td>
                                        <td />
                                        <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(productReportData.reduce((s, p) => s + p.totalRevenue, 0))}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                        <div className="p-3 border-t border-slate-100">
                            <Pagination {...productPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== TAB 4: ESTIMATES ==================== */}
            {activeTab === 'estimate' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={estimateSearch}
                                onChange={(e) => setEstimateSearch(e.target.value)}
                                placeholder="Tìm mã báo giá, khách hàng..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <select
                            value={estimateStatus}
                            onChange={(e) => setEstimateStatus(e.target.value)}
                            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold"
                        >
                            <option value="ALL">Tất cả trạng thái</option>
                            <option value="DRAFT">Bản nháp</option>
                            <option value="SENT">Đã gửi KH</option>
                            <option value="ACCEPTED">Đã chốt</option>
                            <option value="ORDERED">Đã lên SO</option>
                            <option value="INVOICED">Đã xuất HĐ</option>
                            <option value="REJECTED">Từ chối</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Mã Báo Giá</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Lập</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Khách Hàng</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Giá Trị</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Trạng Thái</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {estimatePag.paginatedItems.map((e) => (
                                    <tr key={e.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5 font-mono font-bold">
                                            <Link href={`/sales/estimates/${e.id}`} className="text-emerald-700 hover:underline">{e.code}</Link>
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-600">{formatDate(e.date)}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{e.customer?.name || '-'}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{formatMoney(e.totalAmount)}</td>
                                        <td className="px-4 py-2.5 text-center">{renderStatusBadge(e.status)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG GIÁ TRỊ BÁO GIÁ:</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(displayEstimates.reduce((s, e) => s + (Number(e.totalAmount) || 0), 0))}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...estimatePag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 5: EXPENSES ==================== */}
            {activeTab === 'expense' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={expenseSearch}
                                onChange={(e) => setExpenseSearch(e.target.value)}
                                placeholder="Tìm khoản chi..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <select
                            value={expenseCategory}
                            onChange={(e) => setExpenseCategory(e.target.value)}
                            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold"
                        >
                            <option value="ALL">Tất cả danh mục chi</option>
                            {expenseCategoriesList.map((cat) => (
                                <option key={cat.id} value={cat.id}>{cat.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Mã Phiếu</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Chi</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Danh Mục</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Nội Dung</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Số Tiền</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {expensePag.paginatedItems.map((e) => (
                                    <tr key={e.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5 font-mono font-bold text-slate-800">{e.code}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{formatDate(e.date)}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-700">{e.category?.name || '-'}</td>
                                        <td className="px-4 py-2.5 text-slate-700">{e.description || '-'}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600">{formatMoney(e.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-right text-slate-700">TỔNG CHI PHÍ:</td>
                                    <td className="px-4 py-3 text-right font-mono text-rose-600">{formatMoney(displayExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0))}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...expensePag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 6: INVOICES ==================== */}
            {activeTab === 'invoice' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={invoiceSearch}
                                onChange={(e) => setInvoiceSearch(e.target.value)}
                                placeholder="Tìm số hóa đơn, khách hàng..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <select
                            value={invoiceStatus}
                            onChange={(e) => setInvoiceStatus(e.target.value)}
                            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold"
                        >
                            <option value="ALL">Tất cả trạng thái</option>
                            <option value="ISSUED">Chờ thu</option>
                            <option value="PARTIAL_PAID">Thu 1 phần</option>
                            <option value="PAID">Đã thu đủ</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Số Hóa Đơn</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Lập</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Khách Hàng</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Tiền</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Đã Thu</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Còn Nợ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Trạng Thái</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {invoicePag.paginatedItems.map((inv) => {
                                    const rem = Math.max(0, (Number(inv.totalAmount) || 0) - (Number(inv.paidAmount) || 0));
                                    return (
                                        <tr key={inv.id} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-2.5 font-mono font-bold">
                                                <Link href={`/sales/invoices/${inv.id}`} className="text-emerald-700 hover:underline">{inv.code}</Link>
                                            </td>
                                            <td className="px-4 py-2.5 text-slate-600">{formatDate(inv.date)}</td>
                                            <td className="px-4 py-2.5 font-semibold text-slate-900">{inv.customer?.name || '-'}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{formatMoney(inv.totalAmount)}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(inv.paidAmount || 0)}</td>
                                            <td className={`px-4 py-2.5 text-right font-mono font-bold ${rem > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{formatMoney(rem)}</td>
                                            <td className="px-4 py-2.5 text-center">{renderStatusBadge(inv.status)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG ({displayInvoices.length} HĐ):</td>
                                    <td className="px-4 py-3 text-right font-mono text-slate-900">{formatMoney(displayInvoices.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(displayInvoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-amber-600">{formatMoney(displayInvoices.reduce((s, i) => s + Math.max(0, (Number(i.totalAmount) || 0) - (Number(i.paidAmount) || 0)), 0))}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...invoicePag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 7: PAYMENTS ==================== */}
            {activeTab === 'payment' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={paymentSearch}
                                onChange={(e) => setPaymentSearch(e.target.value)}
                                placeholder="Tìm phiếu thu, khách hàng..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold"
                        >
                            <option value="ALL">Tất cả phương thức</option>
                            <option value="BANK_TRANSFER">Chuyển khoản</option>
                            <option value="CASH">Tiền mặt</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Mã Phiếu Thu</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Thu</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Khách Hàng</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Phương Thức</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Số Tiền Thu</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paymentPag.paginatedItems.map((p) => (
                                    <tr key={p.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5 font-mono font-bold text-emerald-700">{p.code}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{formatDate(p.date)}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{p.customer?.name || '-'}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{p.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : p.paymentMethod === 'CASH' ? 'Tiền mặt' : p.paymentMethod || '-'}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(p.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-right text-slate-700">TỔNG THỰC THU:</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(displayPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0))}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...paymentPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* Formal A4 Print / PDF Modal */}
            <ExecutiveReportPrintModal
                isOpen={isPrintOpen}
                onClose={() => setIsPrintOpen(false)}
                title="BÁO CÁO PHÂN TÍCH DOANH THU & DÒNG TIỀN KINH DOANH"
                subtitle={`Kỳ báo cáo: Từ ngày ${formatDate(startDate)} đến ngày ${formatDate(endDate)}`}
                filename={`Bao_Cao_Doanh_Thu_${startDate}_${endDate}.pdf`}
                company={companyInfo}
                kpis={[
                    { label: 'Tổng Doanh Thu', value: formatMoney(totalSales), sub: `${filteredInvoices.length} hóa đơn`, accent: '#2563eb' },
                    { label: 'Thực Thu Trong Kỳ', value: formatMoney(totalPayments), sub: `Thu hồi ${collectionRate.toFixed(1)}%`, accent: '#059669' },
                    { label: 'Công Nợ Phải Thu', value: formatMoney(totalDebt), sub: `${overdueStats.count} HĐ quá hạn`, accent: '#d97706' },
                    { label: 'Chi Phí / Ròng', value: formatMoney(totalExpenses), sub: `Ròng: ${formatMoney(netCashflow)}`, accent: '#dc2626' },
                ]}
                sections={[
                    {
                        title: 'I. Top 10 Khách Hàng Đóng Góp Doanh Thu Cao Nhất',
                        columns: [
                            { label: 'STT', align: 'center' },
                            { label: 'Khách Hàng' },
                            { label: 'Doanh Thu', align: 'right' },
                            { label: 'Thực Thu', align: 'right' },
                            { label: 'Công Nợ', align: 'right' },
                        ],
                        rows: customerReportData.slice(0, 10).map((c, i) => [i + 1, c.name, c.totalSales, c.totalPaid, c.currentDebt]),
                    },
                    {
                        title: 'II. Top 10 Sản Phẩm / Dịch Vụ Doanh Thu Cao Nhất',
                        columns: [
                            { label: 'STT', align: 'center' },
                            { label: 'Sản Phẩm / Dịch Vụ' },
                            { label: 'SL Bán', align: 'right' },
                            { label: 'Đơn Giá TB', align: 'right' },
                            { label: 'Tổng Doanh Thu', align: 'right' },
                        ],
                        rows: productReportData.slice(0, 10).map((p, i) => [i + 1, p.name, `${p.totalQuantity} ${p.unit}`, Math.round(p.avgPrice), p.totalRevenue]),
                    },
                ]}
            />
        </div>
    );
}
