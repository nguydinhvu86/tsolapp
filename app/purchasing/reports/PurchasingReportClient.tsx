'use client';

import React, { useState, useMemo } from 'react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    Legend,
    PieChart,
    Pie,
    Cell,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    Calendar,
    TrendingUp,
    Users,
    Package,
    FileText,
    CreditCard,
    Search,
    ArrowUpRight,
    FileSpreadsheet,
    Printer,
    ShoppingBag,
    Wallet,
    AlertTriangle,
    ClipboardList,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatDate, formatMoney, getLocalDateString } from '@/lib/utils/formatters';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { exportPurchasingExecutiveExcel } from '@/lib/utils/executive-report-excel';
import type { ReportCompanyMeta } from '@/lib/utils/inventory-report-excel';
import { ExecutiveReportPrintModal } from '@/app/components/reports/ExecutiveReportPrintModal';

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

export function PurchasingReportClient({
    bills,
    payments,
    orders,
    suppliers,
    companyInfo,
}: {
    bills: any[];
    payments: any[];
    orders: any[];
    suppliers: any[];
    companyInfo?: ReportCompanyMeta;
}) {
    const today = new Date();
    const firstDayOfYear = new Date(today.getFullYear(), 0, 1);

    const [startDate, setStartDate] = useState(getLocalDateString(firstDayOfYear));
    const [endDate, setEndDate] = useState(getLocalDateString(today));
    const [activeTab, setActiveTab] = useState<'overview' | 'supplier' | 'product' | 'bill' | 'order' | 'payment'>('overview');
    const [isPrintOpen, setIsPrintOpen] = useState(false);

    // Filter states
    const [supplierSearch, setSupplierSearch] = useState('');
    const [productSearch, setProductSearch] = useState('');
    const [billSearch, setBillSearch] = useState('');
    const [orderSearch, setOrderSearch] = useState('');
    const [orderStatus, setOrderStatus] = useState('ALL');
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

    const filteredBills = useMemo(() => filterByDate(bills), [bills, startDate, endDate]);
    const filteredPayments = useMemo(() => filterByDate(payments), [payments, startDate, endDate]);
    const filteredOrders = useMemo(() => filterByDate(orders), [orders, startDate, endDate]);

    const validFilteredBills = useMemo(() => filteredBills.filter((b) => !['DRAFT', 'CANCELLED'].includes(b.status)), [filteredBills]);
    const validFilteredPayments = useMemo(() => filteredPayments.filter((p) => p.status !== 'CANCELLED'), [filteredPayments]);

    const totalPurchases = useMemo(() => validFilteredBills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0), [validFilteredBills]);
    const totalPayments = useMemo(() => validFilteredPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0), [validFilteredPayments]);
    const totalOrdersValue = useMemo(() => filteredOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0), [filteredOrders]);
    const paymentRate = totalPurchases > 0 ? Math.min(100, (totalPayments / totalPurchases) * 100) : 0;
    const avgBillValue = validFilteredBills.length > 0 ? totalPurchases / validFilteredBills.length : 0;

    const totalDebt = useMemo(() => {
        return suppliers.reduce((sum, s) => {
            if (s.computedDebt !== undefined) return sum + Math.max(0, s.computedDebt);
            const validSupplierBills = s.bills ? s.bills.filter((b: any) => !['DRAFT', 'CANCELLED'].includes(b.status)) : [];
            const exactPurchases = validSupplierBills.reduce((acc: number, bill: any) => acc + (Number(bill.totalAmount) || 0), 0);
            const validSupplierPayments = s.payments ? s.payments.filter((p: any) => p.status !== 'CANCELLED') : [];
            const exactPayments =
                validSupplierPayments.length > 0
                    ? validSupplierPayments.reduce((acc: number, pay: any) => acc + (Number(pay.amount) || 0), 0)
                    : validSupplierBills.reduce((acc: number, bill: any) => acc + (Number(bill.paidAmount) || 0), 0);
            return sum + Math.max(0, exactPurchases - exactPayments);
        }, 0);
    }, [suppliers]);

    const overdueBills = useMemo(() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        return validFilteredBills.filter((b) => {
            const rem = Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0));
            return rem > 0 && b.dueDate && new Date(b.dueDate) < now;
        });
    }, [validFilteredBills]);

    const timelineData = useMemo(() => {
        const start = startDate ? new Date(`${startDate}T00:00:00`) : new Date(0);
        const end = endDate ? new Date(`${endDate}T23:59:59`) : new Date();
        const rangeDays = Math.max(1, (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const byMonth = rangeDays > 45;

        const dataMap = new Map<string, { sortKey: string; displayDate: string; 'Mua Hàng': number; 'Thanh Toán': number }>();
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

        validFilteredBills.forEach((b) => {
            const k = getKeyAndLabel(b.date);
            if (!k) return;
            if (!dataMap.has(k.sortKey)) dataMap.set(k.sortKey, { ...k, 'Mua Hàng': 0, 'Thanh Toán': 0 });
            dataMap.get(k.sortKey)!['Mua Hàng'] += Number(b.totalAmount) || 0;
        });

        validFilteredPayments.forEach((p) => {
            const k = getKeyAndLabel(p.date);
            if (!k) return;
            if (!dataMap.has(k.sortKey)) dataMap.set(k.sortKey, { ...k, 'Mua Hàng': 0, 'Thanh Toán': 0 });
            dataMap.get(k.sortKey)!['Thanh Toán'] += Number(p.amount) || 0;
        });

        return Array.from(dataMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    }, [validFilteredBills, validFilteredPayments, startDate, endDate]);

    const supplierReportData = useMemo(() => {
        const map = new Map<string, any>();
        suppliers.forEach((s) => {
            const validSupplierBills = s.bills ? s.bills.filter((b: any) => !['DRAFT', 'CANCELLED'].includes(b.status)) : [];
            const exactPurchases = validSupplierBills.reduce((acc: number, bill: any) => acc + (Number(bill.totalAmount) || 0), 0);
            const validSupplierPayments = s.payments ? s.payments.filter((p: any) => p.status !== 'CANCELLED') : [];
            const exactPayments =
                validSupplierPayments.length > 0
                    ? validSupplierPayments.reduce((acc: number, pay: any) => acc + (Number(pay.amount) || 0), 0)
                    : validSupplierBills.reduce((acc: number, bill: any) => acc + (Number(bill.paidAmount) || 0), 0);

            map.set(s.id, {
                id: s.id,
                code: s.code,
                name: s.name,
                billCount: 0,
                totalPurchased: 0,
                totalPaid: 0,
                currentDebt: s.computedDebt !== undefined ? Math.max(0, s.computedDebt) : Math.max(0, exactPurchases - exactPayments),
            });
        });

        validFilteredBills.forEach((b) => {
            if (b.supplierId && map.has(b.supplierId)) {
                const entry = map.get(b.supplierId);
                entry.totalPurchased += Number(b.totalAmount) || 0;
                entry.billCount += 1;
            }
        });

        validFilteredPayments.forEach((p) => {
            if (p.supplierId && map.has(p.supplierId)) {
                map.get(p.supplierId).totalPaid += Number(p.amount) || 0;
            }
        });

        let result = Array.from(map.values())
            .filter((s) => s.totalPurchased > 0 || s.totalPaid > 0 || s.currentDebt > 0)
            .sort((a, b) => b.totalPurchased - a.totalPurchased);

        if (supplierSearch.trim()) {
            const q = supplierSearch.toLowerCase();
            result = result.filter((s) => s.name?.toLowerCase().includes(q) || s.code?.toLowerCase().includes(q));
        }
        return result;
    }, [suppliers, validFilteredBills, validFilteredPayments, supplierSearch]);

    const productReportData = useMemo(() => {
        const map = new Map<string, any>();
        validFilteredBills.forEach((bill) => {
            (bill.items || []).forEach((item: any) => {
                const prodId = item.productId || item.productName || 'unknown';
                if (!map.has(prodId)) {
                    map.set(prodId, {
                        id: prodId,
                        sku: item.product?.sku || '-',
                        name: item.product?.name || item.productName || 'Sản phẩm không xác định',
                        unit: item.product?.unit || '',
                        totalQuantity: 0,
                        totalValue: 0,
                    });
                }
                const p = map.get(prodId);
                p.totalQuantity += Number(item.quantity) || 0;
                p.totalValue += Number(item.totalPrice) || 0;
            });
        });

        let result = Array.from(map.values()).sort((a, b) => b.totalValue - a.totalValue);
        if (productSearch.trim()) {
            const q = productSearch.toLowerCase();
            result = result.filter((p) => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));
        }
        return result.map((p) => ({ ...p, avgPrice: p.totalQuantity > 0 ? p.totalValue / p.totalQuantity : 0 }));
    }, [validFilteredBills, productSearch]);

    const topProductsChartData = useMemo(() => {
        if (productReportData.length <= 5) return productReportData.map((p) => ({ name: p.name, value: p.totalValue }));
        const top5 = productReportData.slice(0, 5).map((p) => ({ name: p.name, value: p.totalValue }));
        const others = productReportData.slice(5).reduce((s, p) => s + p.totalValue, 0);
        return [...top5, { name: 'Khác', value: others }];
    }, [productReportData]);

    const displayBills = useMemo(() => {
        if (!billSearch.trim()) return validFilteredBills;
        const q = billSearch.toLowerCase();
        return validFilteredBills.filter((b) => b.code?.toLowerCase().includes(q) || b.supplier?.name?.toLowerCase().includes(q));
    }, [validFilteredBills, billSearch]);

    const displayOrders = useMemo(() => {
        return filteredOrders.filter((o) => {
            if (orderStatus !== 'ALL' && o.status !== orderStatus) return false;
            if (orderSearch.trim()) {
                const q = orderSearch.toLowerCase();
                return o.code?.toLowerCase().includes(q) || o.supplier?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [filteredOrders, orderSearch, orderStatus]);

    const displayPayments = useMemo(() => {
        return validFilteredPayments.filter((p) => {
            if (paymentMethod !== 'ALL' && p.paymentMethod !== paymentMethod) return false;
            if (paymentSearch.trim()) {
                const q = paymentSearch.toLowerCase();
                return p.code?.toLowerCase().includes(q) || p.supplier?.name?.toLowerCase().includes(q);
            }
            return true;
        });
    }, [validFilteredPayments, paymentSearch, paymentMethod]);

    const supplierPag = usePagination(supplierReportData, 15);
    const productPag = usePagination(productReportData, 15);
    const billPag = usePagination(displayBills, 15);
    const orderPag = usePagination(displayOrders, 15);
    const paymentPag = usePagination(displayPayments, 15);

    const handleExportExecutiveExcel = async () => {
        await exportPurchasingExecutiveExcel({
            company: companyInfo,
            startDate,
            endDate,
            kpis: {
                totalPurchases,
                totalPayments,
                totalDebt,
                paymentRate,
                billCount: validFilteredBills.length,
                paymentCount: validFilteredPayments.length,
                orderCount: filteredOrders.length,
                totalOrdersValue,
            },
            suppliers: supplierReportData,
            products: productReportData,
            bills: displayBills,
        });
        toast.success('Đã xuất bộ Báo cáo Mua Hàng Excel (4 sheet) thành công!');
    };

    const formatShortVnd = (val: number) => {
        if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}T`;
        if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}M`;
        if (val >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
        return String(val);
    };

    const renderStatusBadge = (status: string) => {
        const map: Record<string, { label: string; cls: string }> = {
            PAID: { label: 'Đã trả đủ', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            PARTIAL_PAID: { label: 'Trả 1 phần', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
            APPROVED: { label: 'Đã duyệt', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
            RECEIVED: { label: 'Đã nhập kho', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            COMPLETED: { label: 'Hoàn tất', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
            SENT: { label: 'Đã gửi NCC', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
            DRAFT: { label: 'Bản nháp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
            CANCELLED: { label: 'Đã hủy', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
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
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                            <ShoppingBag size={18} />
                        </div>
                        <div>
                            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight m-0">
                                Báo Cáo Phân Tích Mua Hàng &amp; Nhà Cung Cấp
                            </h1>
                            <p className="text-xs text-slate-500 m-0 mt-0.5">
                                Kiểm soát chi phí nhập hàng, tiến độ thanh toán, công nợ phải trả và hiệu quả nhà cung cấp
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-white hover:text-blue-700 transition-colors cursor-pointer"
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
                            <Calendar size={14} className="text-blue-600 shrink-0" />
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

                {/* Navigation Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-slate-100">
                    {[
                        { key: 'overview', label: 'Tổng Quan', icon: TrendingUp },
                        { key: 'supplier', label: `Nhà Cung Cấp (${supplierReportData.length})`, icon: Users },
                        { key: 'product', label: `Sản Phẩm Nhập (${productReportData.length})`, icon: Package },
                        { key: 'bill', label: `Hóa Đơn Mua (${displayBills.length})`, icon: FileText },
                        { key: 'order', label: `Đơn Đặt Hàng PO (${displayOrders.length})`, icon: ClipboardList },
                        { key: 'payment', label: `Lịch Sử Chi Tiền (${displayPayments.length})`, icon: CreditCard },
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
                                        ? 'bg-blue-600 text-white shadow-xs'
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

            {/* ==================== TAB 1: OVERVIEW ==================== */}
            {activeTab === 'overview' && (
                <div className="space-y-5">
                    {/* 4 Executive KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-blue-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Tổng Giá Trị Mua Hàng</span>
                                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                    <ShoppingBag size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-blue-700 tracking-tight truncate">
                                {formatMoney(totalPurchases)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                                <span>{validFilteredBills.length} hóa đơn mua</span>
                                <span className="font-mono font-semibold text-slate-700">TB: {formatShortVnd(avgBillValue)}/HĐ</span>
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Đã Thanh Toán NCC</span>
                                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <Wallet size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-emerald-700 tracking-tight truncate">
                                {formatMoney(totalPayments)}
                            </div>
                            <div className="space-y-1 pt-1 border-t border-slate-100">
                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="text-slate-500">{validFilteredPayments.length} phiếu chi</span>
                                    <span className="font-bold text-emerald-600">Đạt {paymentRate.toFixed(1)}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${paymentRate}%` }} />
                                </div>
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-amber-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Công Nợ Phải Trả NCC</span>
                                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                    <ArrowUpRight size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-amber-600 tracking-tight truncate">
                                {formatMoney(totalDebt)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                                <span className="text-slate-500">Dư nợ lũy kế NCC</span>
                                {overdueBills.length > 0 ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                                        <AlertTriangle size={12} /> {overdueBills.length} HĐ quá hạn
                                    </span>
                                ) : (
                                    <span className="font-semibold text-emerald-600">Đúng hạn thanh toán</span>
                                )}
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-indigo-200/80 shadow-xs space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Đơn Đặt Hàng (PO)</span>
                                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                    <ClipboardList size={18} />
                                </div>
                            </div>
                            <div className="text-2xl font-black font-mono text-indigo-700 tracking-tight truncate">
                                {formatMoney(totalOrdersValue)}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                                <span>{filteredOrders.length} đơn PO trong kỳ</span>
                                <span className="font-semibold text-indigo-600">{supplierReportData.length} NCC hoạt động</span>
                            </div>
                        </div>
                    </div>

                    {/* Timeline Chart + Top 5 Suppliers */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-8 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <div className="mb-4">
                                <h3 className="text-sm font-bold text-slate-900 m-0">Xu Hướng Nhập Hàng &amp; Thanh Toán NCC</h3>
                                <p className="text-[11px] text-slate-500 m-0 mt-0.5">Đối chiếu giá trị hóa đơn đầu vào và dòng tiền chi trả theo thời gian</p>
                            </div>
                            {timelineData.length > 0 ? (
                                <div className="h-[310px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={timelineData} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="buyAmtGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                                </linearGradient>
                                                <linearGradient id="buyPayGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.35} />
                                            <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                                            <YAxis tickFormatter={formatShortVnd} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                                            <RechartsTooltip formatter={(v: any) => formatMoney(Number(v))} />
                                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                            <Area type="monotone" dataKey="Mua Hàng" stroke="#3b82f6" strokeWidth={2.5} fill="url(#buyAmtGrad)" />
                                            <Area type="monotone" dataKey="Thanh Toán" stroke="#10b981" strokeWidth={2.5} fill="url(#buyPayGrad)" />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
                                    Chưa có dữ liệu mua hàng trong khoảng thời gian đã chọn.
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-4 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3.5">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 m-0">
                                    Top 5 Nhà Cung Cấp Chiến Lược
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('supplier')}
                                    className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                                >
                                    Xem tất cả
                                </button>
                            </div>
                            <div className="space-y-3">
                                {supplierReportData.slice(0, 5).map((s, idx) => {
                                    const pct = totalPurchases > 0 ? Math.min(100, (s.totalPurchased / totalPurchases) * 100) : 0;
                                    return (
                                        <div key={s.id} className="space-y-1">
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                                <span className="font-semibold text-slate-800 truncate">
                                                    {idx + 1}. {s.name}
                                                </span>
                                                <span className="font-mono font-bold text-blue-700 shrink-0">
                                                    {formatMoney(s.totalPurchased)}
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                                            </div>
                                            <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                                                <span>Tỷ trọng: {pct.toFixed(1)}%</span>
                                                <span>Nợ: {formatShortVnd(s.currentDebt)}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                                {supplierReportData.length === 0 && (
                                    <p className="text-xs text-slate-400 text-center py-8 m-0">Chưa có dữ liệu nhà cung cấp</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Top 5 Purchased Products */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 m-0">
                                Top 5 Mặt Hàng Nhập Mua Giá Trị Cao Nhất
                            </h3>
                            <button
                                type="button"
                                onClick={() => setActiveTab('product')}
                                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                            >
                                Xem chi tiết →
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-10 text-center">#</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600">Mặt Hàng / Vật Tư</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">SL Nhập</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">Giá Nhập TB</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right">Tổng Giá Trị</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {productReportData.slice(0, 5).map((p, idx) => (
                                        <tr key={p.id} className="hover:bg-slate-50/70">
                                            <td className="px-3 py-2.5 text-center font-mono text-slate-400">{idx + 1}</td>
                                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                                                {p.name}
                                                {p.sku && p.sku !== '-' && <span className="ml-2 text-[10.5px] font-mono text-slate-400">[{p.sku}]</span>}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-700">{p.totalQuantity} {p.unit}</td>
                                            <td className="px-3 py-2.5 text-right font-mono text-slate-600">{formatMoney(p.avgPrice)}</td>
                                            <td className="px-3 py-2.5 text-right font-mono font-bold text-blue-700">{formatMoney(p.totalValue)}</td>
                                        </tr>
                                    ))}
                                    {productReportData.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="text-center py-6 text-slate-400">Chưa có dữ liệu hàng nhập trong kỳ</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== TAB 2: SUPPLIERS ==================== */}
            {activeTab === 'supplier' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={supplierSearch}
                                onChange={(e) => setSupplierSearch(e.target.value)}
                                placeholder="Tìm nhà cung cấp theo mã hoặc tên..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <span className="text-xs font-semibold text-slate-500">Tổng: {supplierReportData.length} nhà cung cấp</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Nhà Cung Cấp</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Số HĐ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Mua Trong Kỳ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Đã Thanh Toán</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Công Nợ Phải Trả</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {supplierPag.paginatedItems.map((s) => (
                                    <tr key={s.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5">
                                            <Link href={`/suppliers/${s.id}`} className="font-bold text-slate-900 hover:text-blue-600">{s.name}</Link>
                                            {s.code && <div className="text-[10.5px] font-mono text-slate-400">{s.code}</div>}
                                        </td>
                                        <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-700">{s.billCount}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-blue-700">{formatMoney(s.totalPurchased)}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(s.totalPaid)}</td>
                                        <td className={`px-4 py-2.5 text-right font-mono font-bold ${s.currentDebt > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{formatMoney(s.currentDebt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={2} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG:</td>
                                    <td className="px-4 py-3 text-right font-mono text-blue-700">{formatMoney(supplierReportData.reduce((acc, s) => acc + s.totalPurchased, 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(supplierReportData.reduce((acc, s) => acc + s.totalPaid, 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-amber-600">{formatMoney(supplierReportData.reduce((acc, s) => acc + s.currentDebt, 0))}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...supplierPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 3: PRODUCTS ==================== */}
            {activeTab === 'product' && (
                <div className="space-y-5">
                    {topProductsChartData.length > 0 && (
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 m-0">Cơ Cấu Giá Trị Nhập Theo Sản Phẩm</h3>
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
                        <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                            <div className="relative max-w-sm">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={productSearch}
                                    onChange={(e) => setProductSearch(e.target.value)}
                                    placeholder="Tìm sản phẩm nhập..."
                                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                                />
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 font-bold text-slate-600">Mã SKU</th>
                                        <th className="px-4 py-3 font-bold text-slate-600">Tên Mặt Hàng</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-center">ĐVT</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">SL Nhập</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">Giá Nhập TB</th>
                                        <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Giá Trị</th>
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
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-blue-700">{formatMoney(p.totalValue)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                    <tr>
                                        <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG:</td>
                                        <td className="px-4 py-3 text-right font-mono text-slate-900">{productReportData.reduce((s, p) => s + p.totalQuantity, 0)}</td>
                                        <td />
                                        <td className="px-4 py-3 text-right font-mono text-blue-700">{formatMoney(productReportData.reduce((s, p) => s + p.totalValue, 0))}</td>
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

            {/* ==================== TAB 4: PURCHASE BILLS ==================== */}
            {activeTab === 'bill' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                        <div className="relative max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={billSearch}
                                onChange={(e) => setBillSearch(e.target.value)}
                                placeholder="Tìm số chứng từ, nhà cung cấp..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Số Hóa Đơn</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Lập</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Nhà Cung Cấp</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Tiền</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Đã Trả</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Còn Nợ</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Trạng Thái</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {billPag.paginatedItems.map((b) => {
                                    const rem = Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0));
                                    return (
                                        <tr key={b.id} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-2.5 font-mono font-bold">
                                                <Link href={`/purchasing/bills/${b.id}`} className="text-blue-700 hover:underline">{b.code}</Link>
                                            </td>
                                            <td className="px-4 py-2.5 text-slate-600">{formatDate(b.date)}</td>
                                            <td className="px-4 py-2.5 font-semibold text-slate-900">{b.supplier?.name || '-'}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{formatMoney(b.totalAmount)}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(b.paidAmount || 0)}</td>
                                            <td className={`px-4 py-2.5 text-right font-mono font-bold ${rem > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{formatMoney(rem)}</td>
                                            <td className="px-4 py-2.5 text-center">{renderStatusBadge(b.status)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG CỘNG ({displayBills.length} HĐ):</td>
                                    <td className="px-4 py-3 text-right font-mono text-slate-900">{formatMoney(displayBills.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatMoney(displayBills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0))}</td>
                                    <td className="px-4 py-3 text-right font-mono text-amber-600">{formatMoney(displayBills.reduce((s, b) => s + Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0)), 0))}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...billPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 5: PURCHASE ORDERS ==================== */}
            {activeTab === 'order' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={orderSearch}
                                onChange={(e) => setOrderSearch(e.target.value)}
                                placeholder="Tìm mã PO, nhà cung cấp..."
                                className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
                            />
                        </div>
                        <select
                            value={orderStatus}
                            onChange={(e) => setOrderStatus(e.target.value)}
                            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold"
                        >
                            <option value="ALL">Tất cả trạng thái</option>
                            <option value="DRAFT">Bản nháp</option>
                            <option value="SENT">Đã gửi NCC</option>
                            <option value="RECEIVED">Đã nhập kho</option>
                            <option value="COMPLETED">Hoàn tất</option>
                            <option value="CANCELLED">Đã hủy</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 font-bold text-slate-600">Mã Đơn PO</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Đặt</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Nhà Cung Cấp</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Tổng Giá Trị</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-center">Trạng Thái</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {orderPag.paginatedItems.map((o) => (
                                    <tr key={o.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5 font-mono font-bold">
                                            <Link href={`/purchasing/orders/${o.id}`} className="text-blue-700 hover:underline">{o.code}</Link>
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-600">{formatDate(o.date)}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{o.supplier?.name || '-'}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{formatMoney(o.totalAmount)}</td>
                                        <td className="px-4 py-2.5 text-center">{renderStatusBadge(o.status)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={3} className="px-4 py-3 text-right text-slate-700">TỔNG GIÁ TRỊ PO:</td>
                                    <td className="px-4 py-3 text-right font-mono text-blue-700">{formatMoney(displayOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0))}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    <div className="p-3 border-t border-slate-100">
                        <Pagination {...orderPag.paginationProps} pageSizeOptions={[15, 25, 50]} />
                    </div>
                </div>
            )}

            {/* ==================== TAB 6: PAYMENTS ==================== */}
            {activeTab === 'payment' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={paymentSearch}
                                onChange={(e) => setPaymentSearch(e.target.value)}
                                placeholder="Tìm phiếu chi, nhà cung cấp..."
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
                                    <th className="px-4 py-3 font-bold text-slate-600">Mã Phiếu Chi</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Ngày Chi</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Nhà Cung Cấp</th>
                                    <th className="px-4 py-3 font-bold text-slate-600">Phương Thức</th>
                                    <th className="px-4 py-3 font-bold text-slate-600 text-right">Số Tiền Chi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paymentPag.paginatedItems.map((p) => (
                                    <tr key={p.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-2.5 font-mono font-bold text-blue-700">{p.code}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{formatDate(p.date)}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{p.supplier?.name || '-'}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{p.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : p.paymentMethod === 'CASH' ? 'Tiền mặt' : p.paymentMethod || '-'}</td>
                                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatMoney(p.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-right text-slate-700">TỔNG CHI TRẢ NCC:</td>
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
                title="BÁO CÁO PHÂN TÍCH MUA HÀNG & CÔNG NỢ NHÀ CUNG CẤP"
                subtitle={`Kỳ báo cáo: Từ ngày ${formatDate(startDate)} đến ngày ${formatDate(endDate)}`}
                filename={`Bao_Cao_Mua_Hang_${startDate}_${endDate}.pdf`}
                company={companyInfo}
                kpis={[
                    { label: 'Tổng Mua Hàng', value: formatMoney(totalPurchases), sub: `${validFilteredBills.length} hóa đơn`, accent: '#2563eb' },
                    { label: 'Đã Thanh Toán', value: formatMoney(totalPayments), sub: `Đạt ${paymentRate.toFixed(1)}%`, accent: '#059669' },
                    { label: 'Công Nợ Phải Trả', value: formatMoney(totalDebt), sub: `${overdueBills.length} HĐ quá hạn`, accent: '#d97706' },
                    { label: 'Đơn Đặt Hàng PO', value: formatMoney(totalOrdersValue), sub: `${filteredOrders.length} đơn PO`, accent: '#4f46e5' },
                ]}
                sections={[
                    {
                        title: 'I. Top 10 Nhà Cung Cấp Chiến Lược',
                        columns: [
                            { label: 'STT', align: 'center' },
                            { label: 'Nhà Cung Cấp' },
                            { label: 'Mua Trong Kỳ', align: 'right' },
                            { label: 'Đã Trả', align: 'right' },
                            { label: 'Công Nợ', align: 'right' },
                        ],
                        rows: supplierReportData.slice(0, 10).map((s, i) => [i + 1, s.name, s.totalPurchased, s.totalPaid, s.currentDebt]),
                    },
                    {
                        title: 'II. Top 10 Mặt Hàng Nhập Mua Giá Trị Cao Nhất',
                        columns: [
                            { label: 'STT', align: 'center' },
                            { label: 'Mặt Hàng' },
                            { label: 'SL Nhập', align: 'right' },
                            { label: 'Giá Nhập TB', align: 'right' },
                            { label: 'Tổng Giá Trị', align: 'right' },
                        ],
                        rows: productReportData.slice(0, 10).map((p, i) => [i + 1, p.name, `${p.totalQuantity} ${p.unit}`, Math.round(p.avgPrice), p.totalValue]),
                    },
                ]}
            />
        </div>
    );
}
