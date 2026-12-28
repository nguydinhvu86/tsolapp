'use client'

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Button } from '@/app/components/ui/Button';
import {
    Package,
    Search,
    History,
    FileSpreadsheet,
    Printer,
    Calendar,
    ArrowDownCircle,
    ArrowUpCircle,
    Boxes,
    AlertTriangle,
    CheckCircle2,
    RefreshCw,
} from 'lucide-react';
import {
    getStockValuation,
    getStockLedger,
    getTransactionReport,
    getInOutBalanceReport,
} from '../report-actions';
import {
    exportStockValuationExcel,
    exportInOutBalanceExcel,
    exportStockLedgerExcel,
    exportInventoryTransactionsExcel,
    type ReportCompanyMeta,
} from '@/lib/utils/inventory-report-excel';
import {
    InventoryReportPrintModal,
    type InventoryPrintReportType,
} from './InventoryReportPrintModal';
import { getLocalDateString, normalizeVi, formatMoney as sharedFormatMoney } from '@/lib/utils/formatters';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';

const getFirstDayOfMonth = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
};

interface ReportsClientProps {
    initialValuation: any[];
    products: any[];
    warehouses: any[];
    productGroups?: any[];
    initialSearch?: string;
    initialWarehouseId?: string;
    initialGroupId?: string;
    companyInfo?: ReportCompanyMeta;
}

export default function ReportsClient({
    initialValuation,
    products,
    warehouses,
    productGroups = [],
    initialSearch = '',
    initialWarehouseId = '',
    initialGroupId = '',
    companyInfo,
}: ReportsClientProps) {
    const [activeTab, setActiveTab] = useState<'VALUATION' | 'LEDGER' | 'TRANSACTIONS' | 'IN_OUT_BALANCE'>('VALUATION');

    // Global Date Filter
    const [startDate, setStartDate] = useState(getLocalDateString(getFirstDayOfMonth()));
    const [endDate, setEndDate] = useState(getLocalDateString(new Date()));

    // Valuation State (instant async filtering, initialized from server)
    const [valuationData, setValuationData] = useState<any[]>(initialValuation);
    const [isLoadingValuation, setIsLoadingValuation] = useState(false);
    const [warehouseFilter, setWarehouseFilter] = useState(initialWarehouseId || '');
    const [groupFilter, setGroupFilter] = useState(initialGroupId || '');
    const [searchTerm, setSearchTerm] = useState(initialSearch || '');

    useEffect(() => {
        if (initialSearch) setSearchTerm(initialSearch);
    }, [initialSearch]);

    // Ledger State
    const [ledgerProduct, setLedgerProduct] = useState('');
    const [ledgerWarehouse, setLedgerWarehouse] = useState('');
    const [ledgerData, setLedgerData] = useState<any[]>([]);
    const [ledgerOpeningBalance, setLedgerOpeningBalance] = useState(0);
    const [isLoadingLedger, setIsLoadingLedger] = useState(false);
    const [hasLoadedLedger, setHasLoadedLedger] = useState(false);

    // Transactions State
    const [txnType, setTxnType] = useState('ALL');
    const [txnWarehouse, setTxnWarehouse] = useState('');
    const [txnProduct, setTxnProduct] = useState('');
    const [txnGroup, setTxnGroup] = useState('');
    const [txnData, setTxnData] = useState<any[]>([]);
    const [isLoadingTxn, setIsLoadingTxn] = useState(false);
    const [hasLoadedTxn, setHasLoadedTxn] = useState(false);

    // In/Out/Balance (XNT) State
    const [iobWarehouse, setIobWarehouse] = useState('');
    const [iobProduct, setIobProduct] = useState('');
    const [iobGroup, setIobGroup] = useState('');
    const [iobSearch, setIobSearch] = useState('');
    const [showZeroIob, setShowZeroIob] = useState(false);
    const [iobRawData, setIobRawData] = useState<any[]>([]);
    const [isLoadingIob, setIsLoadingIob] = useState(false);
    const [hasLoadedIob, setHasLoadedIob] = useState(false);

    // Print / PDF Modal State
    const [printModalType, setPrintModalType] = useState<InventoryPrintReportType | null>(null);

    const formatMoney = (v: number) => sharedFormatMoney(v || 0);
    const formatDateTime = (d: string | Date) =>
        new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));

    const getWarehouseName = (id: string) => warehouses.find((w) => w.id === id)?.name || 'Tất cả kho';
    const getGroupName = (id: string) => productGroups.find((g) => g.id === id)?.name || 'Tất cả nhóm';

    // Reload valuation when warehouse/group changes
    const handleValuationFilterChange = async (nextWarehouse: string, nextGroup: string) => {
        setWarehouseFilter(nextWarehouse);
        setGroupFilter(nextGroup);
        try {
            setIsLoadingValuation(true);
            const data = await getStockValuation(nextWarehouse || undefined, undefined, nextGroup || undefined);
            setValuationData(data);
        } catch (err) {
            console.error(err);
            toast.error('Lỗi tải dữ liệu tồn kho.');
        } finally {
            setIsLoadingValuation(false);
        }
    };

    // Filtered Valuation
    const filteredValuation = useMemo(() => {
        if (!searchTerm.trim()) return valuationData;
        const kw = normalizeVi(searchTerm);
        return valuationData.filter(
            (v) => normalizeVi(v.name).includes(kw) || normalizeVi(v.sku).includes(kw)
        );
    }, [valuationData, searchTerm]);

    const valuationStats = useMemo(() => {
        let totalValue = 0;
        let totalQty = 0;
        let lowCount = 0;
        let safeCount = 0;
        filteredValuation.forEach((v) => {
            const qty = Number(v.qty) || 0;
            totalQty += qty;
            totalValue += Number(v.totalValue) || 0;
            if (qty <= (Number(v.minStockLevel) || 0)) lowCount++;
            else safeCount++;
        });
        return { totalValue, totalQty, lowCount, safeCount };
    }, [filteredValuation]);

    const valuationChartData = useMemo(() => {
        const grouped = filteredValuation.reduce((acc, curr) => {
            const group = curr.groupName || 'Chưa phân nhóm';
            acc[group] = (acc[group] || 0) + (curr.totalValue || 0);
            return acc;
        }, {} as Record<string, number>);

        return Object.entries(grouped)
            .map(([name, value]) => ({ name, value: value as number }))
            .filter((d) => d.value > 0)
            .sort((a, b) => b.value - a.value);
    }, [filteredValuation]);

    // XNT Filtered Data & Totals
    const iobDisplayData = useMemo(() => {
        return iobRawData.filter((r: any) => {
            if (!showZeroIob && r.openingBalance === 0 && r.totalIn === 0 && r.totalOut === 0 && r.closingBalance === 0) {
                return false;
            }
            if (iobSearch.trim()) {
                const kw = normalizeVi(iobSearch);
                return normalizeVi(r.name).includes(kw) || normalizeVi(r.sku).includes(kw);
            }
            return true;
        });
    }, [iobRawData, showZeroIob, iobSearch]);

    const iobTotals = useMemo(() => {
        return iobDisplayData.reduce(
            (acc, r) => ({
                openQty: acc.openQty + (Number(r.openingBalance) || 0),
                openVal: acc.openVal + (Number(r.openingValue) || 0),
                inQty: acc.inQty + (Number(r.totalIn) || 0),
                inVal: acc.inVal + (Number(r.inValue) || 0),
                outQty: acc.outQty + (Number(r.totalOut) || 0),
                outVal: acc.outVal + (Number(r.outValue) || 0),
                closeQty: acc.closeQty + (Number(r.closingBalance) || 0),
                closeVal: acc.closeVal + (Number(r.closingValue) || 0),
            }),
            { openQty: 0, openVal: 0, inQty: 0, inVal: 0, outQty: 0, outVal: 0, closeQty: 0, closeVal: 0 }
        );
    }, [iobDisplayData]);

    const iobChartData = useMemo(() => {
        const sorted = [...iobDisplayData].sort((a, b) => b.totalIn + b.totalOut - (a.totalIn + a.totalOut));
        return sorted.slice(0, 10).map((item) => ({
            name: item.name.length > 16 ? item.name.substring(0, 16) + '...' : item.name,
            Nhập: item.totalIn,
            Xuất: item.totalOut,
            sku: item.sku,
        }));
    }, [iobDisplayData]);

    // Fixed chronological Transaction Chart Data
    const txnChartData = useMemo(() => {
        const grouped: Record<string, { isoKey: string; date: string; Nhập: number; Xuất: number }> = {};
        txnData.forEach((txn) => {
            const isoKey = getLocalDateString(txn.date);
            const displayDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(
                new Date(txn.date)
            );
            if (!grouped[isoKey]) {
                grouped[isoKey] = { isoKey, date: displayDate, Nhập: 0, Xuất: 0 };
            }
            const qty = (txn.items || []).reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
            if (txn.type === 'IN') grouped[isoKey].Nhập += qty;
            else if (txn.type === 'OUT') grouped[isoKey].Xuất += qty;
        });
        return Object.values(grouped).sort((a, b) => a.isoKey.localeCompare(b.isoKey));
    }, [txnData]);

    // Ledger Summary
    const ledgerSummary = useMemo(() => {
        let totalIn = 0;
        let totalOut = 0;
        ledgerData.forEach((r) => {
            if (r.change > 0) totalIn += r.change;
            else if (r.change < 0) totalOut += Math.abs(r.change);
        });
        const closing = ledgerData.length > 0 ? ledgerData[ledgerData.length - 1].runningBalance : ledgerOpeningBalance;
        return { opening: ledgerOpeningBalance, totalIn, totalOut, closing };
    }, [ledgerData, ledgerOpeningBalance]);

    const { paginatedItems: paginatedValuation, paginationProps: valuationProps } = usePagination(filteredValuation, 15);
    const { paginatedItems: paginatedLedger, paginationProps: ledgerProps } = usePagination(ledgerData, 15);
    const { paginatedItems: paginatedTxn, paginationProps: txnProps } = usePagination(txnData, 15);
    const { paginatedItems: paginatedIob, paginationProps: iobProps } = usePagination(iobDisplayData, 15);

    const loadLedger = async () => {
        if (!ledgerProduct) {
            toast.warning('Vui lòng chọn một mặt hàng để xem Thẻ Kho!');
            return;
        }
        try {
            setIsLoadingLedger(true);
            const allRows = await getStockLedger(ledgerProduct, ledgerWarehouse || undefined);
            // Compute exact opening balance from the last transaction strictly before startDate
            let opening = 0;
            const inRange: any[] = [];
            for (const r of allRows) {
                const rowDateStr = getLocalDateString(r.date);
                if (rowDateStr < startDate) {
                    opening = r.runningBalance;
                } else if (rowDateStr >= startDate && rowDateStr <= endDate) {
                    inRange.push(r);
                }
            }
            setLedgerOpeningBalance(opening);
            setLedgerData(inRange);
            setHasLoadedLedger(true);
        } catch (error) {
            console.error(error);
            toast.error('Lỗi tải Thẻ kho.');
        } finally {
            setIsLoadingLedger(false);
        }
    };

    const loadTransactions = useCallback(async () => {
        try {
            setIsLoadingTxn(true);
            const data = await getTransactionReport(
                txnType,
                startDate,
                endDate,
                txnWarehouse || undefined,
                txnProduct || undefined,
                txnGroup || undefined
            );
            setTxnData(data);
            setHasLoadedTxn(true);
        } catch (error) {
            console.error(error);
            toast.error('Lỗi tải báo cáo giao dịch.');
        } finally {
            setIsLoadingTxn(false);
        }
    }, [txnType, startDate, endDate, txnWarehouse, txnProduct, txnGroup]);

    const loadInOutBalance = useCallback(async () => {
        try {
            setIsLoadingIob(true);
            const data = await getInOutBalanceReport(
                startDate,
                endDate,
                iobWarehouse || undefined,
                iobProduct || undefined,
                iobGroup || undefined
            );
            if (!data) throw new Error('Server returned undefined data.');
            setIobRawData(data);
            setHasLoadedIob(true);
        } catch (error) {
            console.error(error);
            toast.error('Lỗi tải báo cáo Xuất-Nhập-Tồn.');
        } finally {
            setIsLoadingIob(false);
        }
    }, [startDate, endDate, iobWarehouse, iobProduct, iobGroup]);

    // Auto-load XNT & Transactions on first visit to those tabs
    useEffect(() => {
        if (activeTab === 'IN_OUT_BALANCE' && !hasLoadedIob && !isLoadingIob) {
            loadInOutBalance();
        } else if (activeTab === 'TRANSACTIONS' && !hasLoadedTxn && !isLoadingTxn) {
            loadTransactions();
        }
    }, [activeTab, hasLoadedIob, isLoadingIob, hasLoadedTxn, isLoadingTxn, loadInOutBalance, loadTransactions]);

    // Professional Excel Export Handlers
    const handleExportValuation = async () => {
        if (filteredValuation.length === 0) return toast.info('Không có dữ liệu tồn kho để xuất.');
        await exportStockValuationExcel({
            rows: filteredValuation,
            company: companyInfo,
            warehouseName: getWarehouseName(warehouseFilter),
            groupName: getGroupName(groupFilter),
        });
        toast.success('Đã xuất file Excel Báo cáo Tồn kho & Giá trị!');
    };

    const handleExportIob = async () => {
        if (iobDisplayData.length === 0) return toast.info('Không có dữ liệu Xuất-Nhập-Tồn để xuất.');
        await exportInOutBalanceExcel({
            rows: iobDisplayData,
            startDate,
            endDate,
            company: companyInfo,
            warehouseName: getWarehouseName(iobWarehouse),
            groupName: getGroupName(iobGroup),
        });
        toast.success('Đã xuất file Excel Báo cáo Xuất - Nhập - Tồn kho (đủ SL & Giá trị)!');
    };

    const handleExportLedger = async () => {
        if (!hasLoadedLedger) return toast.info('Vui lòng xem Thẻ kho trước khi xuất.');
        const prod = products.find((p) => p.id === ledgerProduct);
        await exportStockLedgerExcel({
            rows: ledgerData,
            productLabel: prod ? `[${prod.sku}] ${prod.name}` : ledgerProduct,
            openingBalance: ledgerOpeningBalance,
            startDate,
            endDate,
            company: companyInfo,
            warehouseName: getWarehouseName(ledgerWarehouse),
        });
        toast.success('Đã xuất file Excel Sổ Chi Tiết Vật Tư (Thẻ Kho)!');
    };

    const handleExportTxn = async () => {
        if (txnData.length === 0) return toast.info('Không có dữ liệu giao dịch để xuất.');
        const typeLabel =
            txnType === 'IN' ? 'Phiếu Nhập Kho' :
            txnType === 'OUT' ? 'Phiếu Xuất Kho' :
            txnType === 'TRANSFER' ? 'Phiếu Chuyển Kho' :
            txnType === 'ADJUSTMENT' ? 'Kiểm Kê / Điều Chỉnh' : 'Tất cả loại';
        await exportInventoryTransactionsExcel({
            rows: txnData,
            startDate,
            endDate,
            company: companyInfo,
            warehouseName: getWarehouseName(txnWarehouse),
            typeLabel,
        });
        toast.success('Đã xuất file Excel Báo cáo Lịch sử Giao dịch kho!');
    };

    const selectedLedgerProductObj = products.find((p) => p.id === ledgerProduct);

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2.5 m-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 ring-4 ring-indigo-50" />
                        <span>Báo Cáo &amp; Thống Kê Kho</span>
                    </h1>
                    <p className="text-xs text-slate-500 mt-1 mb-0 font-medium">
                        Tổng hợp giá trị tồn kho, thẻ kho chi tiết, lịch sử giao dịch và báo cáo Xuất - Nhập - Tồn (S12-DN)
                    </p>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap gap-1.5">
                {[
                    { key: 'VALUATION', label: 'TỔNG HỢP TỒN KHO & GIÁ TRỊ' },
                    { key: 'IN_OUT_BALANCE', label: 'BÁO CÁO XUẤT NHẬP TỒN (XNT)' },
                    { key: 'LEDGER', label: 'SỔ CHI TIẾT (THẺ KHO)' },
                    { key: 'TRANSACTIONS', label: 'LỊCH SỬ GIAO DỊCH' },
                ].map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key as any)}
                        className={`flex-1 min-w-[165px] py-2.5 px-3 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
                            activeTab === tab.key
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Global Date Filter for Period Reports */}
            {activeTab !== 'VALUATION' && (
                <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 flex-wrap">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <Calendar size={14} className="text-emerald-600" />
                            <span>Kỳ báo cáo:</span>
                        </span>
                        <div className="flex items-center gap-1.5 bg-slate-50/90 px-2.5 py-1 rounded-xl border border-slate-200 flex-wrap">
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                style={{ border: 'none', background: 'transparent' }}
                                className="border-0 bg-transparent px-1.5 py-1 rounded-lg text-xs font-semibold text-slate-800 outline-none cursor-pointer tabular-nums"
                            />
                            <span className="text-slate-400 text-xs font-semibold">→</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                style={{ border: 'none', background: 'transparent' }}
                                className="border-0 bg-transparent px-1.5 py-1 rounded-lg text-xs font-semibold text-slate-800 outline-none cursor-pointer tabular-nums"
                            />
                        </div>
                    </div>

                    {/* Quick Date Presets */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                            {
                                label: 'Tháng này',
                                onClick: () => {
                                    const now = new Date();
                                    setStartDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)));
                                    setEndDate(getLocalDateString(now));
                                },
                            },
                            {
                                label: 'Tháng trước',
                                onClick: () => {
                                    const now = new Date();
                                    setStartDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
                                    setEndDate(getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 0)));
                                },
                            },
                            {
                                label: 'Quý này',
                                onClick: () => {
                                    const now = new Date();
                                    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
                                    setStartDate(getLocalDateString(new Date(now.getFullYear(), qStartMonth, 1)));
                                    setEndDate(getLocalDateString(now));
                                },
                            },
                            {
                                label: 'Năm nay',
                                onClick: () => {
                                    const now = new Date();
                                    setStartDate(getLocalDateString(new Date(now.getFullYear(), 0, 1)));
                                    setEndDate(getLocalDateString(now));
                                },
                            },
                        ].map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                onClick={preset.onClick}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200/80 transition-colors cursor-pointer"
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* ==================== TAB 1: TỔNG HỢP TỒN KHO & GIÁ TRỊ ==================== */}
            {activeTab === 'VALUATION' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 flex items-center justify-between">
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 m-0">Tổng Giá Trị Tồn Kho</p>
                                <p className="text-xl font-black text-indigo-900 mt-1 mb-0 font-mono truncate">{formatMoney(valuationStats.totalValue)}</p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 flex items-center justify-center text-indigo-600 shrink-0">
                                <Package size={20} />
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 m-0">Tổng Số Lượng Tồn</p>
                                <p className="text-xl font-black text-slate-900 mt-1 mb-0 font-mono">
                                    {valuationStats.totalQty.toLocaleString('vi-VN')} <span className="text-xs font-medium text-slate-500">SP</span>
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
                                <Boxes size={20} />
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 m-0">Đạt Chuẩn Tồn Kho</p>
                                <p className="text-xl font-black text-emerald-700 mt-1 mb-0 font-mono">
                                    {valuationStats.safeCount} <span className="text-xs font-medium text-emerald-600">mặt hàng</span>
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-emerald-600/10 flex items-center justify-center text-emerald-600 shrink-0">
                                <CheckCircle2 size={20} />
                            </div>
                        </div>
                        <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200/80 flex items-center justify-between">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 m-0">Dưới Mức Tối Thiểu</p>
                                <p className="text-xl font-black text-rose-600 mt-1 mb-0 font-mono">
                                    {valuationStats.lowCount} <span className="text-xs font-medium text-rose-500">cần nhập</span>
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-rose-600/10 flex items-center justify-center text-rose-600 shrink-0">
                                <AlertTriangle size={20} />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-4 m-0">
                            Cơ Cấu Giá Trị Theo Nhóm Sản Phẩm
                        </h3>
                        {valuationChartData.length > 0 ? (
                            <div className="h-[260px] w-full">
                                <ResponsiveContainer width="100%" height={260} minWidth={200} minHeight={200}>
                                    <PieChart>
                                        <Pie data={valuationChartData} cx="50%" cy="50%" innerRadius={58} outerRadius={96} paddingAngle={2} dataKey="value">
                                            {valuationChartData.map((_, index) => (
                                                <Cell key={`cell-${index}`} fill={['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#14b8a6', '#f97316'][index % 8]} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(value: any) => formatMoney(Number(value))} />
                                        <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <div className="h-[110px] flex flex-col items-center justify-center text-slate-400 text-xs bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                                <Package size={22} className="mb-1 text-slate-300" />
                                <span>Chưa có giá trị tồn kho dương để phân bổ theo nhóm sản phẩm</span>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                            <div className="relative flex-1 min-w-[220px] max-w-sm">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Tìm theo tên hoặc mã SKU..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800 placeholder:text-slate-400 font-medium"
                                />
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <select
                                    value={groupFilter}
                                    onChange={(e) => handleValuationFilterChange(warehouseFilter, e.target.value)}
                                    className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold cursor-pointer"
                                >
                                    <option value="">Tất cả Nhóm</option>
                                    {productGroups.map((g) => (
                                        <option key={g.id} value={g.id}>{g.name}</option>
                                    ))}
                                </select>
                                <select
                                    value={warehouseFilter}
                                    onChange={(e) => handleValuationFilterChange(e.target.value, groupFilter)}
                                    className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-semibold cursor-pointer"
                                >
                                    <option value="">Tất cả kho</option>
                                    {warehouses.map((w) => (
                                        <option key={w.id} value={w.id}>{w.name}</option>
                                    ))}
                                </select>

                                <Button onClick={handleExportValuation} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                    <FileSpreadsheet size={14} className="text-emerald-600" />
                                    <span>Xuất Excel</span>
                                </Button>
                                <Button onClick={() => setPrintModalType('VALUATION')} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                    <Printer size={14} className="text-indigo-600" />
                                    <span>In / Xuất PDF</span>
                                </Button>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <Table>
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">Mã SKU</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">Tên Sản Phẩm</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase tracking-wider">Nhóm</th>
                                        <th className="px-4 py-3 text-center text-[11px] font-bold text-slate-600 uppercase tracking-wider">ĐVT</th>
                                        <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider">Giá Vốn</th>
                                        <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider">Tổng Tồn</th>
                                        <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider">Thành Tiền</th>
                                        <th className="px-4 py-3 text-center text-[11px] font-bold text-slate-600 uppercase tracking-wider">Trạng Thái</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoadingValuation ? (
                                        <tr>
                                            <td colSpan={8} className="text-center py-10 text-xs text-slate-400">
                                                Đang tải dữ liệu tồn kho...
                                            </td>
                                        </tr>
                                    ) : paginatedValuation.map((v) => {
                                        const isLow = (Number(v.qty) || 0) <= (Number(v.minStockLevel) || 0);
                                        return (
                                            <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                                                <td className="px-4 py-2.5 text-xs font-mono font-bold text-slate-800">{v.sku}</td>
                                                <td className="px-4 py-2.5 text-xs font-medium text-slate-900">{v.name}</td>
                                                <td className="px-4 py-2.5 text-xs text-slate-600">{v.groupName || '-'}</td>
                                                <td className="px-4 py-2.5 text-xs text-center text-slate-500">{v.unit}</td>
                                                <td className="px-4 py-2.5 text-xs text-right font-mono font-medium text-slate-700">{formatMoney(v.price)}</td>
                                                <td className={`px-4 py-2.5 text-xs text-right font-mono font-bold ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>{v.qty}</td>
                                                <td className="px-4 py-2.5 text-xs text-right font-mono font-bold text-indigo-600">{formatMoney(v.totalValue)}</td>
                                                <td className="px-4 py-2.5 text-xs text-center">
                                                    {isLow ? (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">CẦN NHẬP</span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">ĐẠT CHUẨN</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {!isLoadingValuation && filteredValuation.length === 0 && (
                                        <tr>
                                            <td colSpan={8} className="text-center py-12 text-xs font-medium text-slate-400">
                                                Không có dữ liệu sản phẩm vật lý phù hợp
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                                {filteredValuation.length > 0 && (
                                    <tfoot className="bg-slate-50/90 border-t-2 border-slate-200">
                                        <tr>
                                            <td colSpan={5} className="px-4 py-3 text-right text-xs font-bold text-slate-700">
                                                TỔNG CỘNG ({filteredValuation.length} MẶT HÀNG):
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-xs font-extrabold text-indigo-600">
                                                {valuationStats.totalQty.toLocaleString('vi-VN')}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-xs font-extrabold text-emerald-600">
                                                {formatMoney(valuationStats.totalValue)}
                                            </td>
                                            <td />
                                        </tr>
                                    </tfoot>
                                )}
                            </Table>
                        </div>
                        <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                            <Pagination {...valuationProps} pageSizeOptions={[15, 25, 50, 100]} />
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== TAB 4: BÁO CÁO XUẤT - NHẬP - TỒN (XNT) ==================== */}
            {activeTab === 'IN_OUT_BALANCE' && (
                <div className="space-y-5">
                    {/* Filter Bar */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
                        <div className="flex flex-wrap gap-3 items-end">
                            <div className="flex-1 min-w-[170px]">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Mặt Hàng</label>
                                <select value={iobProduct} onChange={(e) => setIobProduct(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                    <option value="">Tất cả mặt hàng</option>
                                    {products.map((p) => (
                                        <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex-1 min-w-[150px]">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Nhóm SP</label>
                                <select value={iobGroup} onChange={(e) => setIobGroup(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                    <option value="">Tất cả nhóm</option>
                                    {productGroups.map((g) => (
                                        <option key={g.id} value={g.id}>{g.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex-1 min-w-[150px]">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Kho Hàng</label>
                                <select value={iobWarehouse} onChange={(e) => setIobWarehouse(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                    <option value="">Tất cả kho</option>
                                    {warehouses.map((w) => (
                                        <option key={w.id} value={w.id}>{w.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <Button onClick={loadInOutBalance} disabled={isLoadingIob} className="h-9 px-4 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5">
                                    <RefreshCw size={14} className={isLoadingIob ? 'animate-spin' : ''} />
                                    <span>{isLoadingIob ? 'Đang tính...' : 'Xem Báo Cáo XNT'}</span>
                                </Button>
                                <Button onClick={handleExportIob} disabled={iobDisplayData.length === 0} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                    <FileSpreadsheet size={14} className="text-emerald-600" />
                                    <span>Xuất Excel</span>
                                </Button>
                                <Button onClick={() => setPrintModalType('IN_OUT_BALANCE')} disabled={iobDisplayData.length === 0} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                    <Printer size={14} className="text-indigo-600" />
                                    <span>In / Xuất PDF</span>
                                </Button>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                            <div className="relative min-w-[200px] max-w-xs flex-1">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={iobSearch}
                                    onChange={(e) => setIobSearch(e.target.value)}
                                    placeholder="Lọc nhanh theo SKU hoặc tên..."
                                    className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400"
                                />
                            </div>
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={showZeroIob}
                                    onChange={(e) => setShowZeroIob(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                                />
                                <span>Hiển thị cả mặt hàng không phát sinh (SL = 0)</span>
                            </label>
                        </div>
                    </div>

                    {/* 4 XNT Summary KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Tồn Đầu Kỳ</span>
                            <div className="text-lg font-black font-mono text-slate-900 mt-1">{iobTotals.openQty.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-500">SP</span></div>
                            <div className="text-xs font-mono font-bold text-slate-600 mt-0.5">{formatMoney(iobTotals.openVal)}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                            <div className="flex items-center justify-between">
                                <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">Nhập Trong Kỳ</span>
                                <ArrowDownCircle size={16} className="text-emerald-600" />
                            </div>
                            <div className="text-lg font-black font-mono text-emerald-700 mt-1">+{iobTotals.inQty.toLocaleString('vi-VN')} <span className="text-xs font-normal">SP</span></div>
                            <div className="text-xs font-mono font-bold text-emerald-600 mt-0.5">{formatMoney(iobTotals.inVal)}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200">
                            <div className="flex items-center justify-between">
                                <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-700">Xuất Trong Kỳ</span>
                                <ArrowUpCircle size={16} className="text-rose-600" />
                            </div>
                            <div className="text-lg font-black font-mono text-rose-600 mt-1">-{iobTotals.outQty.toLocaleString('vi-VN')} <span className="text-xs font-normal">SP</span></div>
                            <div className="text-xs font-mono font-bold text-rose-500 mt-0.5">{formatMoney(iobTotals.outVal)}</div>
                        </div>
                        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                            <span className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-700">Tồn Cuối Kỳ</span>
                            <div className="text-lg font-black font-mono text-indigo-800 mt-1">{iobTotals.closeQty.toLocaleString('vi-VN')} <span className="text-xs font-normal">SP</span></div>
                            <div className="text-xs font-mono font-bold text-indigo-600 mt-0.5">{formatMoney(iobTotals.closeVal)}</div>
                        </div>
                    </div>

                    {/* XNT Chart */}
                    {iobChartData.length > 0 && (
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-4 m-0">
                                Top 10 Sản Phẩm Biến Động Nhập / Xuất Nhiều Nhất Trong Kỳ
                            </h3>
                            <div className="overflow-x-auto">
                                <div className="h-[270px] w-full min-w-[420px] sm:min-w-0">
                                    <ResponsiveContainer width="100%" height="100%" minHeight={50} minWidth={50}>
                                        <BarChart data={iobChartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                            <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px' }} />
                                            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                                            <Bar dataKey="Nhập" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={38} />
                                            <Bar dataKey="Xuất" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={38} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* XNT S12-DN Full Table (Qty + Value) */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <Table>
                                <thead>
                                    <tr className="bg-slate-100/90 border-b border-slate-200">
                                        <th rowSpan={2} className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-600 uppercase">Mã SKU</th>
                                        <th rowSpan={2} className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-600 uppercase">Tên Sản Phẩm</th>
                                        <th rowSpan={2} className="px-2 py-2.5 text-center text-[11px] font-bold text-slate-600 uppercase">ĐVT</th>
                                        <th colSpan={2} className="px-2 py-1.5 text-center text-[10.5px] font-extrabold text-slate-700 uppercase border-l border-slate-200">Tồn Đầu Kỳ</th>
                                        <th colSpan={2} className="px-2 py-1.5 text-center text-[10.5px] font-extrabold text-emerald-700 uppercase border-l border-slate-200">Nhập Trong Kỳ</th>
                                        <th colSpan={2} className="px-2 py-1.5 text-center text-[10.5px] font-extrabold text-rose-700 uppercase border-l border-slate-200">Xuất Trong Kỳ</th>
                                        <th colSpan={2} className="px-2 py-1.5 text-center text-[10.5px] font-extrabold text-indigo-700 uppercase border-l border-slate-200">Tồn Cuối Kỳ</th>
                                    </tr>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                                        <th className="px-2.5 py-1.5 text-right border-l border-slate-200">SL</th>
                                        <th className="px-2.5 py-1.5 text-right">Giá trị</th>
                                        <th className="px-2.5 py-1.5 text-right border-l border-slate-200 text-emerald-600">SL</th>
                                        <th className="px-2.5 py-1.5 text-right">Giá trị</th>
                                        <th className="px-2.5 py-1.5 text-right border-l border-slate-200 text-rose-600">SL</th>
                                        <th className="px-2.5 py-1.5 text-right">Giá trị</th>
                                        <th className="px-2.5 py-1.5 text-right border-l border-slate-200 text-indigo-600">SL</th>
                                        <th className="px-2.5 py-1.5 text-right text-indigo-600">Giá trị</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoadingIob ? (
                                        <tr>
                                            <td colSpan={11} className="text-center py-12 text-xs text-slate-400">
                                                Đang tổng hợp số liệu Xuất - Nhập - Tồn...
                                            </td>
                                        </tr>
                                    ) : paginatedIob.map((row: any) => (
                                        <tr key={row.productId} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="px-3 py-2.5 text-xs font-mono font-bold text-slate-900 whitespace-nowrap">{row.sku}</td>
                                            <td className="px-3 py-2.5 text-xs font-semibold text-slate-800 min-w-[180px]">
                                                <div>{row.name}</div>
                                                {row.groupName && <span className="text-[10px] text-slate-400">{row.groupName}</span>}
                                            </td>
                                            <td className="px-2 py-2.5 text-xs text-center text-slate-600">{row.unit}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono font-semibold text-slate-700 border-l border-slate-100">{row.openingBalance}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono text-slate-600">{formatMoney(row.openingValue)}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono font-bold text-emerald-600 border-l border-slate-100">{row.totalIn > 0 ? `+${row.totalIn}` : 0}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono text-slate-600">{formatMoney(row.inValue)}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono font-bold text-rose-600 border-l border-slate-100">{row.totalOut > 0 ? `-${row.totalOut}` : 0}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono text-slate-600">{formatMoney(row.outValue)}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono font-black text-indigo-700 border-l border-slate-100">{row.closingBalance}</td>
                                            <td className="px-2.5 py-2.5 text-xs text-right font-mono font-bold text-emerald-700">{formatMoney(row.closingValue)}</td>
                                        </tr>
                                    ))}
                                    {!isLoadingIob && iobDisplayData.length === 0 && (
                                        <tr>
                                            <td colSpan={11} className="text-center py-12 text-xs text-slate-400">
                                                Không có phát sinh Xuất - Nhập - Tồn nào trong kỳ đã chọn. (Bật &ldquo;Hiển thị cả mặt hàng không phát sinh&rdquo; để xem toàn bộ danh mục)
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                                {iobDisplayData.length > 0 && (
                                    <tfoot className="bg-slate-50/90 border-t-2 border-slate-200 font-bold text-xs">
                                        <tr>
                                            <td colSpan={3} className="px-3 py-3 text-right text-slate-700">
                                                TỔNG CỘNG ({iobDisplayData.length} SP):
                                            </td>
                                            <td className="px-2.5 py-3 text-right font-mono text-slate-800 border-l border-slate-200">{iobTotals.openQty}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-slate-700">{formatMoney(iobTotals.openVal)}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-emerald-600 border-l border-slate-200">+{iobTotals.inQty}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-emerald-700">{formatMoney(iobTotals.inVal)}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-rose-600 border-l border-slate-200">-{iobTotals.outQty}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-rose-700">{formatMoney(iobTotals.outVal)}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-indigo-700 border-l border-slate-200">{iobTotals.closeQty}</td>
                                            <td className="px-2.5 py-3 text-right font-mono text-emerald-700">{formatMoney(iobTotals.closeVal)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </Table>
                        </div>
                        <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                            <Pagination {...iobProps} pageSizeOptions={[15, 25, 50, 100]} />
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== TAB 2: SỔ CHI TIẾT (THẺ KHO) ==================== */}
            {activeTab === 'LEDGER' && (
                <div className="space-y-5">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap gap-3 items-end">
                        <div className="flex-1 min-w-[220px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Mặt Hàng Cần Xem *</label>
                            <select
                                value={ledgerProduct}
                                onChange={(e) => setLedgerProduct(e.target.value)}
                                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium"
                            >
                                <option value="">-- Chọn Sản Phẩm --</option>
                                {products.map((p) => (
                                    <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Lọc Theo Kho (Tùy chọn)</label>
                            <select
                                value={ledgerWarehouse}
                                onChange={(e) => setLedgerWarehouse(e.target.value)}
                                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium"
                            >
                                <option value="">-- Tất cả kho --</option>
                                {warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>{w.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button onClick={loadLedger} disabled={isLoadingLedger} className="h-9 px-4 text-xs font-bold rounded-xl flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white">
                                <History size={14} />
                                <span>{isLoadingLedger ? 'Đang tải...' : 'Xem Thẻ Kho'}</span>
                            </Button>
                            {hasLoadedLedger && (
                                <>
                                    <Button onClick={handleExportLedger} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                        <FileSpreadsheet size={14} className="text-emerald-600" />
                                        <span>Xuất Excel</span>
                                    </Button>
                                    <Button onClick={() => setPrintModalType('LEDGER')} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                        <Printer size={14} className="text-indigo-600" />
                                        <span>In / Xuất PDF</span>
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>

                    {hasLoadedLedger && (
                        <>
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <span className="text-[10.5px] font-bold uppercase text-slate-500">Tồn Đầu Kỳ</span>
                                    <div className="text-lg font-black font-mono text-slate-900 mt-0.5">{ledgerSummary.opening}</div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                                    <span className="text-[10.5px] font-bold uppercase text-emerald-700">Tổng Nhập Trong Kỳ</span>
                                    <div className="text-lg font-black font-mono text-emerald-700 mt-0.5">+{ledgerSummary.totalIn}</div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
                                    <span className="text-[10.5px] font-bold uppercase text-rose-700">Tổng Xuất Trong Kỳ</span>
                                    <div className="text-lg font-black font-mono text-rose-600 mt-0.5">-{ledgerSummary.totalOut}</div>
                                </div>
                                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
                                    <span className="text-[10.5px] font-bold uppercase text-indigo-700">Tồn Cuối Kỳ</span>
                                    <div className="text-lg font-black font-mono text-indigo-800 mt-0.5">{ledgerSummary.closing}</div>
                                </div>
                            </div>

                            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                                <div className="overflow-x-auto">
                                    <Table>
                                        <thead className="bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Ngày/Giờ</th>
                                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Mã Phiếu</th>
                                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Diễn Giải Lệnh</th>
                                                <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Ghi Chú</th>
                                                <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase">Biến Động</th>
                                                <th className="px-4 py-3 text-right text-[11px] font-bold text-slate-600 uppercase">Tồn Sau GD</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            <tr className="bg-slate-50/80 font-bold italic">
                                                <td colSpan={5} className="px-4 py-2.5 text-xs text-slate-600">SỐ DƯ TỒN ĐẦU KỲ</td>
                                                <td className="px-4 py-2.5 text-xs text-right font-mono text-slate-900">{ledgerOpeningBalance}</td>
                                            </tr>
                                            {paginatedLedger.map((row, idx) => (
                                                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(row.date)}</td>
                                                    <td className="px-4 py-2.5 text-xs font-mono font-bold text-indigo-600">
                                                        <a href={`/inventory/transactions/${row.documentId}`} target="_blank" rel="noreferrer" className="hover:underline">
                                                            {row.code}
                                                        </a>
                                                    </td>
                                                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">{row.type}</td>
                                                    <td className="px-4 py-2.5 text-xs text-slate-500">{row.notes || '-'}</td>
                                                    <td className={`px-4 py-2.5 text-xs text-right font-mono font-bold ${row.change > 0 ? 'text-emerald-600' : row.change < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                                                        {row.change > 0 ? `+${row.change}` : row.change}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-xs text-right font-mono font-bold text-slate-900">{row.runningBalance}</td>
                                                </tr>
                                            ))}
                                            {ledgerData.length === 0 && (
                                                <tr>
                                                    <td colSpan={6} className="text-center py-8 text-xs text-slate-400">
                                                        Không có phát sinh giao dịch nào trong khoảng thời gian đã chọn.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </Table>
                                </div>
                                {ledgerData.length > 0 && (
                                    <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                                        <Pagination {...ledgerProps} pageSizeOptions={[15, 25, 50, 100]} />
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* ==================== TAB 3: LỊCH SỬ GIAO DỊCH ==================== */}
            {activeTab === 'TRANSACTIONS' && (
                <div className="space-y-5">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap gap-3 items-end">
                        <div className="flex-1 min-w-[140px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Loại Phiếu</label>
                            <select value={txnType} onChange={(e) => setTxnType(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                <option value="ALL">Tất cả loại</option>
                                <option value="IN">Phiếu Nhập Kho</option>
                                <option value="OUT">Phiếu Xuất Kho</option>
                                <option value="TRANSFER">Phiếu Chuyển Kho</option>
                                <option value="ADJUSTMENT">Kiểm Kê / Điều Chỉnh</option>
                            </select>
                        </div>
                        <div className="flex-1 min-w-[150px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Mặt Hàng</label>
                            <select value={txnProduct} onChange={(e) => setTxnProduct(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                <option value="">Tất cả</option>
                                {products.map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex-1 min-w-[140px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Nhóm SP</label>
                            <select value={txnGroup} onChange={(e) => setTxnGroup(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                <option value="">Tất cả</option>
                                {productGroups.map((g) => (
                                    <option key={g.id} value={g.id}>{g.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex-1 min-w-[140px]">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Kho Hàng</label>
                            <select value={txnWarehouse} onChange={(e) => setTxnWarehouse(e.target.value)} className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                                <option value="">Tất cả kho</option>
                                {warehouses.map((w) => (
                                    <option key={w.id} value={w.id}>{w.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <Button onClick={loadTransactions} disabled={isLoadingTxn} className="h-9 px-4 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white">
                                {isLoadingTxn ? 'Đang tải...' : 'Xem Báo Cáo'}
                            </Button>
                            {txnData.length > 0 && (
                                <>
                                    <Button onClick={handleExportTxn} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                        <FileSpreadsheet size={14} className="text-emerald-600" />
                                        <span>Xuất Excel</span>
                                    </Button>
                                    <Button onClick={() => setPrintModalType('TRANSACTIONS')} variant="secondary" className="h-9 px-3 text-xs font-semibold rounded-xl flex items-center gap-1.5 border-slate-200">
                                        <Printer size={14} className="text-indigo-600" />
                                        <span>In / Xuất PDF</span>
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>

                    {txnChartData.length > 0 && (
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-4 m-0">
                                Biểu Đồ Lưu Lượng Nhập / Xuất Theo Ngày
                            </h3>
                            <div className="overflow-x-auto">
                                <div className="h-[260px] w-full min-w-[420px] sm:min-w-0">
                                    <ResponsiveContainer width="100%" height="100%" minHeight={50} minWidth={50}>
                                        <BarChart data={txnChartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                            <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px' }} />
                                            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                                            <Bar dataKey="Nhập" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                                            <Bar dataKey="Xuất" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={32} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <Table>
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Ngày</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Mã Phiếu</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Loại</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Từ Kho</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Đến Kho</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Chi Tiết Sản Phẩm</th>
                                        <th className="px-4 py-3 text-left text-[11px] font-bold text-slate-600 uppercase">Người Lập</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoadingTxn ? (
                                        <tr>
                                            <td colSpan={7} className="text-center py-10 text-xs text-slate-400">
                                                Đang tải lịch sử giao dịch...
                                            </td>
                                        </tr>
                                    ) : paginatedTxn.map((t) => (
                                        <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                                            <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(t.date)}</td>
                                            <td className="px-4 py-2.5 text-xs font-mono font-bold text-indigo-600">
                                                <a href={`/inventory/transactions/${t.id}`} target="_blank" rel="noreferrer" className="hover:underline">
                                                    {t.code}
                                                </a>
                                            </td>
                                            <td className="px-4 py-2.5 text-xs font-semibold text-slate-800">
                                                {t.type === 'IN' ? 'NHẬP' : t.type === 'OUT' ? 'XUẤT' : t.type === 'TRANSFER' ? 'CHUYỂN KHO' : 'ĐIỀU CHỈNH'}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs text-slate-700">{t.fromWarehouse?.name || '-'}</td>
                                            <td className="px-4 py-2.5 text-xs text-slate-700">{t.toWarehouse?.name || '-'}</td>
                                            <td className="px-4 py-2.5 text-xs text-slate-700">
                                                {(t.items || []).map((i: any) => (
                                                    <div key={i.id}>
                                                        {i.product?.name} <span className="font-mono font-bold text-indigo-600">(x{i.quantity})</span>
                                                    </div>
                                                ))}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs font-medium text-slate-700">{t.creator?.name || '-'}</td>
                                        </tr>
                                    ))}
                                    {!isLoadingTxn && txnData.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="text-center py-12 text-xs text-slate-400">
                                                Không có giao dịch kho nào trong khoảng thời gian đã chọn.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </Table>
                        </div>
                        {txnData.length > 0 && (
                            <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                                <Pagination {...txnProps} pageSizeOptions={[15, 25, 50, 100]} />
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Formal A4 Print / PDF Preview Modal */}
            {printModalType && (
                <InventoryReportPrintModal
                    isOpen={!!printModalType}
                    onClose={() => setPrintModalType(null)}
                    reportType={printModalType}
                    company={companyInfo}
                    startDate={startDate}
                    endDate={endDate}
                    warehouseName={
                        printModalType === 'VALUATION' ? getWarehouseName(warehouseFilter) :
                        printModalType === 'IN_OUT_BALANCE' ? getWarehouseName(iobWarehouse) :
                        printModalType === 'LEDGER' ? getWarehouseName(ledgerWarehouse) :
                        getWarehouseName(txnWarehouse)
                    }
                    groupName={
                        printModalType === 'VALUATION' ? getGroupName(groupFilter) :
                        printModalType === 'IN_OUT_BALANCE' ? getGroupName(iobGroup) :
                        printModalType === 'TRANSACTIONS' ? getGroupName(txnGroup) :
                        undefined
                    }
                    productLabel={
                        selectedLedgerProductObj
                            ? `[${selectedLedgerProductObj.sku}] ${selectedLedgerProductObj.name}`
                            : undefined
                    }
                    openingBalance={ledgerOpeningBalance}
                    rows={
                        printModalType === 'VALUATION' ? filteredValuation :
                        printModalType === 'IN_OUT_BALANCE' ? iobDisplayData :
                        printModalType === 'LEDGER' ? ledgerData :
                        txnData
                    }
                />
            )}
        </div>
    );
}
