'use client';

import { toast } from '@/app/components/providers/ToastProvider';
import { formatDate } from '@/lib/utils/formatters';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Trash2, Calendar, DollarSign, Wallet, ArrowUpDown, Upload, CheckCircle2, CreditCard, Banknote, X, FileText, FileSearch, CheckCircle, RotateCcw, Ban, AlertTriangle, BarChart3, ChevronDown, ChevronUp, TrendingUp, Building2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { PaymentQuickViewDrawer } from '@/app/components/shared/PaymentQuickViewDrawer';
import { createPurchasePayment, deletePurchasePayment, cancelPurchasePayment, restorePurchasePayment } from '@/app/purchasing/actions';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { formatMoney } from '@/lib/utils/formatters';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    AnalyticsTimeFilter,
    TimeFilterValue,
    defaultTimeFilterValue,
    matchTimeFilter,
    getTimeFilterLabel
} from '@/app/components/analytics/AnalyticsTimeFilter';

export function PurchasePaymentClient({ initialPayments, suppliers, unpaidBills }: { initialPayments: any[], suppliers: any[], unpaidBills: any[] }) {
    const router = useRouter();
    const { t } = useTranslation();
    const [payments, setPayments] = useState(initialPayments);
    const [searchQuery, setSearchQuery] = useState('');
    const [methodFilter, setMethodFilter] = useState<'ALL' | 'BANK_TRANSFER' | 'CASH'>('ALL');
    const [isChartCollapsed, setIsChartCollapsed] = useState(false);
    const [timeFilter, setTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

    // Sort logic
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'date', direction: 'desc' });

    // Modals
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [viewingPayment, setViewingPayment] = useState<any | null>(null);
    const [actionModal, setActionModal] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        type?: 'danger' | 'warning' | 'primary';
        action: () => Promise<void>;
    }>({
        isOpen: false,
        title: '',
        message: '',
        type: 'danger',
        action: async () => { }
    });
    const [isActionLoading, setIsActionLoading] = useState(false);

    // Form
    const [formData, setFormData] = useState({
        supplierId: '',
        date: new Date().toISOString().substring(0, 10),
        amount: 0,
        paymentMethod: 'BANK_TRANSFER',
        reference: '',
        notes: '',
        attachment: '',
    });

    const [isUploading, setIsUploading] = useState(false);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append('file', file);

            const res = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setFormData(prev => ({ ...prev, attachment: data.url }));
        } catch (err: any) {
            toast.error(err.message || t('purchasePayments.uploadError'));
        } finally {
            setIsUploading(false);
        }
    };

    // Allocation state
    const [allocations, setAllocations] = useState<Record<string, number>>({});

    const [isSubmitting, setIsSubmitting] = useState(false);

    const searchParams = useSearchParams();
    const hasOpenedFromUrl = React.useRef(false);

    React.useEffect(() => {
        if (hasOpenedFromUrl.current) return;

        const supplierId = searchParams.get('supplierId');
        const action = searchParams.get('action');
        if (supplierId || action === 'new') {
            if (supplierId) handleSupplierChange(supplierId);
            setIsCreateModalOpen(true);
            hasOpenedFromUrl.current = true;
            window.history.replaceState({}, '', '/purchasing/payments');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams]);

    const filteredPayments = payments.filter(p => {
        const matchesSearch = (p.code && p.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (p.reference && p.reference.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (p.supplier && p.supplier.name.toLowerCase().includes(searchQuery.toLowerCase()));
        const matchesMethod = methodFilter === 'ALL' || p.paymentMethod === methodFilter;
        return matchesSearch && matchesMethod;
    });

    const sortedPayments = React.useMemo(() => {
        let sortableItems = [...filteredPayments];
        if (sortConfig !== null) {
            sortableItems.sort((a, b) => {
                let aVal = a[sortConfig.key];
                let bVal = b[sortConfig.key];

                // Special case for nested supplier name
                if (sortConfig.key === 'supplier.name') {
                    aVal = a.supplier?.name || '';
                    bVal = b.supplier?.name || '';
                }

                if (aVal === null || aVal === undefined) aVal = '';
                if (bVal === null || bVal === undefined) bVal = '';

                if (aVal < bVal) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aVal > bVal) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [filteredPayments, sortConfig]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const { paginatedItems, paginationProps } = usePagination(sortedPayments, 15);

    // Supplier's unpaid bills
    const supplierBills = useMemo(() => {
        if (!formData.supplierId) return [];
        return unpaidBills.filter(b => b.supplierId === formData.supplierId);
    }, [formData.supplierId, unpaidBills]);

    // Total allocated so far
    const totalAllocated = useMemo(() => {
        return Object.values(allocations).reduce((sum, val) => sum + (val || 0), 0);
    }, [allocations]);

    const formatMoney = (amount: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(Math.round(amount || 0));
    };

    const supplierFormOptions = useMemo(() => [
        { value: '', label: t('purchasePayments.selectSupplierPlaceholder') },
        ...suppliers.map((s: any) => ({ value: s.id, label: `${s.name} (${t('purchasePayments.debtPrefix')} ${formatMoney(s.totalDebt)})` }))
    ], [suppliers, t]);

    const handleOpenCreate = () => {
        setFormData({ supplierId: '', date: new Date().toISOString().substring(0, 10), amount: 0, paymentMethod: 'BANK_TRANSFER', reference: '', notes: '', attachment: '' });
        setAllocations({});
        setIsCreateModalOpen(true);
    };

    const handleSupplierChange = (supplierId: string) => {
        setFormData({ ...formData, supplierId });
        setAllocations({});
        // Optional: auto-fill amount with total debt
        const supplier = suppliers.find(s => s.id === supplierId);
        if (supplier) {
            setFormData(prev => ({ ...prev, amount: supplier.totalDebt > 0 ? supplier.totalDebt : 0 }));
        }
    };

    const handleAllocationChange = (billId: string, value: number, maxAllowed: number) => {
        let val = value;
        if (val < 0) val = 0;
        if (val > maxAllowed + 0.001) val = maxAllowed;

        setAllocations(prev => ({
            ...prev,
            [billId]: val
        }));
    };

    const handleAutoAllocate = () => {
        if (formData.amount <= 0) return;

        let remainingToAllocate = formData.amount;
        const newAllocations: Record<string, number> = {};

        // Sort bills by date ascending (oldest first)
        const sortedBills = [...supplierBills].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        for (const bill of sortedBills) {
            if (remainingToAllocate <= 0) break;
            const billDebt = bill.totalAmount - bill.paidAmount;

            if (billDebt > 0) {
                const allocateToThisBill = Math.min(billDebt, remainingToAllocate);
                newAllocations[bill.id] = allocateToThisBill;
                remainingToAllocate -= allocateToThisBill;
            }
        }

        setAllocations(newAllocations);
    };

    const handleCancel = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Hủy Phiếu Thanh Toán NCC',
            message: `Bạn có chắc chắn muốn HỦY Phiếu chi ${code}? Hệ thống sẽ tự động HOÀN TRẢ số tiền này CỘNG LẠI vào công nợ của Nhà Cung Cấp và các Hóa đơn đã được cấn trừ.`,
            type: 'danger',
            action: async () => {
                setIsActionLoading(true);
                try {
                    const res = await cancelPurchasePayment(id);
                    setPayments(payments.map(p => p.id === id ? { ...p, status: 'CANCELLED' } : p));
                    setActionModal(prev => ({ ...prev, isOpen: false }));
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message || 'Lỗi khi hủy phiếu chi');
                } finally {
                    setIsActionLoading(false);
                }
            }
        });
    };

    const handleRestore = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Khôi Phục Phiếu Thanh Toán NCC',
            message: `Bạn có chắc chắn muốn KHÔI PHỤC Phiếu chi ${code}? Hệ thống sẽ tính lại trừ công nợ của Nhà Cung Cấp và áp dụng lại vào các Hóa đơn.`,
            type: 'primary',
            action: async () => {
                setIsActionLoading(true);
                try {
                    const res = await restorePurchasePayment(id);
                    setPayments(payments.map(p => p.id === id ? { ...p, status: 'COMPLETED' } : p));
                    setActionModal(prev => ({ ...prev, isOpen: false }));
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message || 'Lỗi khi khôi phục phiếu chi');
                } finally {
                    setIsActionLoading(false);
                }
            }
        });
    };

    const handleDelete = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Xóa Vĩnh Viễn Phiếu Thanh Toán',
            message: `Bạn có chắc chắn muốn XÓA VĨNH VIỄN Phiếu chi ${code}? Nếu phiếu chưa hủy, công nợ sẽ được hoàn trả trước khi xóa.`,
            type: 'danger',
            action: async () => {
                setIsActionLoading(true);
                try {
                    await deletePurchasePayment(id);
                    setPayments(payments.filter(p => p.id !== id));
                    setActionModal(prev => ({ ...prev, isOpen: false }));
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message || t('purchasePayments.deleteError'));
                } finally {
                    setIsActionLoading(false);
                }
            }
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.supplierId) {
            toast.info(t('purchasePayments.supplierRequired'));
            return;
        }

        if (formData.amount <= 0) {
            toast.info(t('purchasePayments.amountRequired'));
            return;
        }

        if (totalAllocated > formData.amount + 0.01) {
            toast.error(t('purchasePayments.allocationExceedError'));
            return;
        }

        setIsSubmitting(true);
        try {
            const allocationsArray = Object.entries(allocations)
                .filter(([_, amount]) => amount > 0)
                .map(([billId, amount]) => ({ billId, amount }));

            const submitData = {
                ...formData,
                allocations: allocationsArray
            };

            const created = await createPurchasePayment(submitData);

            const supplier = suppliers.find(s => s.id === formData.supplierId);
            const newPaymentUi = {
                ...created,
                supplier: supplier,
                allocations: allocationsArray.map(a => ({
                    ...a,
                    bill: unpaidBills.find(b => b.id === a.billId)
                }))
            };

            setPayments([newPaymentUi, ...payments]);
            setIsCreateModalOpen(false);

            router.refresh();
        } catch (error: any) {
            console.error(error);
            toast.error(error.message || t('purchasePayments.createError'));
            setIsSubmitting(false);
        }
    };

    // Calculate stats considering CANCELLED payments
    const activePayments = payments.filter(p => p.status !== 'CANCELLED');
    const cancelledPayments = payments.filter(p => p.status === 'CANCELLED');
    const bankPayments = activePayments.filter(p => p.paymentMethod === 'BANK_TRANSFER');
    const cashPayments = activePayments.filter(p => p.paymentMethod === 'CASH');
    const totalPaidAmount = activePayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const bankAmount = bankPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const cashAmount = cashPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    const purchasePaymentAnalytics = useMemo(() => {
        const filtered = activePayments.filter((p: any) => matchTimeFilter(p.paymentDate || p.createdAt, timeFilter));
        let bAmount = 0;
        let bCount = 0;
        let cAmount = 0;
        let cCount = 0;
        let total = 0;

        const supplierMap: Record<string, { name: string; amount: number; count: number }> = {};
        filtered.forEach((p: any) => {
            const amt = p.amount || 0;
            total += amt;
            if (p.paymentMethod === 'BANK_TRANSFER') {
                bAmount += amt;
                bCount++;
            } else if (p.paymentMethod === 'CASH') {
                cAmount += amt;
                cCount++;
            }
            const sName = p.supplier?.name || 'Nhà cung cấp khác';
            if (!supplierMap[sName]) {
                supplierMap[sName] = { name: sName, amount: 0, count: 0 };
            }
            supplierMap[sName].amount += amt;
            supplierMap[sName].count++;
        });

        const methodData = [
            { name: 'Chuyển khoản (Bank)', value: bAmount, count: bCount, color: '#3b82f6' },
            { name: 'Tiền mặt (Cash)', value: cAmount, count: cCount, color: '#f59e0b' }
        ].filter(d => d.value > 0);

        const topSuppliers = Object.values(supplierMap)
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        return {
            filteredTotal: total,
            methodData,
            topSuppliers
        };
    }, [activePayments, timeFilter]);

    return (
        <div className="flex flex-col gap-4">
            <PageHeader
                category="CHUỖI CUNG ỨNG & MUA HÀNG"
                categoryColor="emerald"
                title={t('purchasePayments.title')}
                description={t('purchasePayments.description')}
                itemCount={payments.length}
                itemLabel="phiếu chi"
                actions={
                    <button
                        onClick={handleOpenCreate}
                        className="btn btn-primary gap-2 h-[36px] px-3.5 text-xs font-semibold rounded-lg shadow-xs hover:shadow-sm inline-flex items-center"
                    >
                        <Plus size={16} />
                        <span>{t('purchasePayments.createPayment')}</span>
                    </button>
                }
            />

            {/* Quick KPI Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. Tổng lượt thanh toán */}
                <div
                    onClick={() => setMethodFilter('ALL')}
                    className={`rounded-xl p-3 bg-white border transition-all cursor-pointer shadow-2xs select-none ${
                        methodFilter === 'ALL'
                            ? 'border-emerald-500 bg-emerald-50/20 ring-2 ring-emerald-500/20 shadow-xs'
                            : 'border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{t('purchasePayments.totalPayments')}</span>
                        <Wallet size={14} className="text-slate-400" />
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono text-slate-900 tracking-tight">{payments.length}</div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">Phiếu chi NCC hệ thống</div>
                </div>

                {/* 2. Tổng tiền đã chi */}
                <div className="rounded-xl p-3 bg-white border border-emerald-200/90 bg-gradient-to-br from-emerald-50/30 via-white to-white shadow-2xs">
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">{t('purchasePayments.totalPaidAmount')}</span>
                        <DollarSign size={14} className="text-emerald-600" />
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono text-emerald-700 tracking-tight truncate" title={formatMoney(totalPaidAmount)}>
                        {formatMoney(totalPaidAmount)}
                    </div>
                    <div className="text-[11px] font-medium text-emerald-600 mt-0.5">Đã giải ngân cho NCC</div>
                </div>

                {/* 3. Chuyển khoản */}
                <div
                    onClick={() => setMethodFilter('BANK_TRANSFER')}
                    className={`rounded-xl p-3 bg-white border transition-all cursor-pointer shadow-2xs select-none ${
                        methodFilter === 'BANK_TRANSFER'
                            ? 'border-blue-500 bg-blue-50/30 ring-2 ring-blue-500/20 shadow-xs'
                            : 'border-slate-200/90 hover:border-blue-200 hover:bg-blue-50/20'
                    }`}
                >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">CHUYỂN KHOẢN (BANK)</span>
                        <CreditCard size={14} className="text-blue-500" />
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono text-blue-700 tracking-tight">{bankPayments.length} <span className="text-xs font-normal text-slate-400 font-sans">lượt</span></div>
                    <div className="text-[11px] font-bold font-mono text-blue-600 mt-0.5 truncate" title={formatMoney(bankAmount)}>
                        {formatMoney(bankAmount)}
                    </div>
                </div>

                {/* 4. Tiền mặt */}
                <div
                    onClick={() => setMethodFilter('CASH')}
                    className={`rounded-xl p-3 bg-white border transition-all cursor-pointer shadow-2xs select-none ${
                        methodFilter === 'CASH'
                            ? 'border-amber-500 bg-amber-50/30 ring-2 ring-amber-500/20 shadow-xs'
                            : 'border-slate-200/90 hover:border-amber-200 hover:bg-amber-50/20'
                    }`}
                >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">TIỀN MẶT (CASH)</span>
                        <Banknote size={14} className="text-amber-500" />
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono text-amber-700 tracking-tight">{cashPayments.length} <span className="text-xs font-normal text-slate-400 font-sans">lượt</span></div>
                    <div className="text-[11px] font-bold font-mono text-amber-600 mt-0.5 truncate" title={formatMoney(cashAmount)}>
                        {formatMoney(cashAmount)}
                    </div>
                </div>
            </div>

            {/* Purchase Payments Analytics Dashboard */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-2xs">
                            <BarChart3 className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                                <span>Phân Tích Dòng Tiền Chi Trả Nhà Cung Cấp</span>
                                <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                    {formatMoney(purchasePaymentAnalytics.filteredTotal)}
                                </span>
                            </h3>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Cơ cấu phương thức thanh toán và các nhà cung cấp giải ngân nhiều nhất
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <AnalyticsTimeFilter value={timeFilter} onChange={setTimeFilter} />
                        <button
                            type="button"
                            onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
                        >
                            {isChartCollapsed ? (
                                <><span>Xem Biểu Đồ</span><ChevronDown className="w-3.5 h-3.5" /></>
                            ) : (
                                <><span>Thu Gọn</span><ChevronUp className="w-3.5 h-3.5" /></>
                            )}
                        </button>
                    </div>
                </div>

                {!isChartCollapsed && (
                    <div className="p-4 sm:p-5">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* Chart 1 (5 cols): Cơ cấu phương thức thanh toán */}
                            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                                        Hình Thức Chi Trả
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">Tỷ trọng tiền mặt / bank</span>
                                </div>

                                <div className="h-[228px] w-full relative flex flex-col">
                                    {purchasePaymentAnalytics.methodData.length > 0 ? (
                                        <>
                                            <div className="flex-1 min-h-0 w-full">
                                                <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={150}>
                                                    <PieChart>
                                                        <Pie
                                                            data={purchasePaymentAnalytics.methodData}
                                                            cx="50%"
                                                            cy="50%"
                                                            innerRadius={40}
                                                            outerRadius={64}
                                                            paddingAngle={3}
                                                            dataKey="value"
                                                            isAnimationActive={false}
                                                        >
                                                            {purchasePaymentAnalytics.methodData.map((entry: any, index: number) => (
                                                                <Cell key={"method-cell-" + index} fill={entry.color} />
                                                            ))}
                                                        </Pie>
                                                        <RechartsTooltip
                                                            formatter={(value: any) => [formatMoney(value), 'Số tiền']}
                                                        />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 shrink-0">
                                                {purchasePaymentAnalytics.methodData.map((entry: any, index: number) => (
                                                    <div key={"method-legend-" + index} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                                        <span>{entry.name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">Chưa có giao dịch chi trả NCC</div>
                                    )}
                                </div>
                            </div>

                            {/* Chart 2 (7 cols): Top nhà cung cấp được thanh toán nhiều nhất */}
                            <div className="lg:col-span-7 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <Building2 className="w-3.5 h-3.5 text-blue-600" />
                                        Top Nhà Cung Cấp Giải Ngân Nhiều Nhất
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">5 đối tác lớn nhất</span>
                                </div>

                                <div className="h-52 w-full flex flex-col justify-around space-y-2">
                                    {purchasePaymentAnalytics.topSuppliers.length > 0 ? (
                                        purchasePaymentAnalytics.topSuppliers.map((sup: any, idx: number) => {
                                            const maxAmt = purchasePaymentAnalytics.topSuppliers[0]?.amount || 1;
                                            const pct = Math.min(100, Math.max(5, Math.round((sup.amount / maxAmt) * 100)));
                                            return (
                                                <div key={idx} className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="font-bold text-slate-800 truncate max-w-[260px]" title={sup.name}>
                                                            {idx + 1}. {sup.name}
                                                        </span>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <span className="text-[10px] text-slate-400">{sup.count} phiếu chi</span>
                                                            <span className="font-mono font-bold text-emerald-600">
                                                                {formatMoney(sup.amount)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                                        <div 
                                                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full transition-all"
                                                            style={{ width: pct + "%" }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                                            Chưa có nhà cung cấp phát sinh thanh toán
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Main Data Container */}
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Search & Actions Toolbar */}
                <div className="p-3 border-b border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div className="relative w-full sm:w-[320px]">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder={t('purchasePayments.searchPlaceholder')}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-[34px] pl-9 pr-8 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-2xs"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {methodFilter !== 'ALL' && (
                            <button
                                onClick={() => setMethodFilter('ALL')}
                                className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                                <span>Hình thức: {methodFilter === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt'}</span>
                                <X size={11} />
                            </button>
                        )}
                        <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs">
                            Hiển thị <span className="text-slate-900 font-bold">{sortedPayments.length}</span> / {payments.length} thanh toán
                        </span>
                    </div>
                </div>

                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                    {paginatedItems.map((payment: any) => {
                        const isCancelled = payment.status === 'CANCELLED';
                        const allocatedAmount = payment.allocations?.reduce((sum: number, a: any) => sum + (a.amount || 0), 0) || 0;
                        const allocatedCount = payment.allocations?.length || 0;
                        const isBank = payment.paymentMethod === 'BANK_TRANSFER';
                        const methodLabel = isBank
                            ? (t('purchasePayments.methodBank') || 'Chuyển khoản')
                            : (t('purchasePayments.methodCash') || 'Tiền mặt');

                        const statusLabel = isCancelled ? 'Đã hủy' : 'Hoàn thành';
                        const statusBadge = isCancelled
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 line-through'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200';

                        return (
                            <div
                                key={`m-${payment.id}`}
                                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                    isCancelled ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            onClick={() => setViewingPayment(payment)}
                                            className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                        >
                                            <FileText size={13} className="text-slate-400 shrink-0" />
                                            <span className={`truncate ${isCancelled ? 'line-through text-slate-400' : ''}`}>
                                                {payment.code}
                                            </span>
                                        </button>
                                        <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                            {payment.supplier?.name || '—'}
                                        </p>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                        {statusLabel}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                    <div className="min-w-0">
                                        <span className="text-slate-400 block">Số tiền chi</span>
                                        <span className={`font-mono font-bold block truncate ${isCancelled ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                                            {formatMoney(payment.amount || 0)}
                                        </span>
                                    </div>
                                    <div className="min-w-0">
                                        <span className="text-slate-400 block">Phương thức</span>
                                        <span className={`font-semibold block truncate ${isBank ? 'text-blue-700' : 'text-amber-700'}`}>
                                            {methodLabel}
                                        </span>
                                    </div>
                                    <div className="text-right min-w-0">
                                        <span className="text-slate-400 block">
                                            {allocatedCount > 0 ? `Đã PB (${allocatedCount} HĐ)` : 'Đã phân bổ'}
                                        </span>
                                        <span className={`font-mono font-bold block truncate ${isCancelled ? 'text-slate-400 line-through' : 'text-emerald-600'}`}>
                                            {formatMoney(allocatedAmount)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                    <span className="text-slate-400 font-mono whitespace-nowrap truncate max-w-[175px]" suppressHydrationWarning>
                                        {formatDate(payment.date)}
                                        {payment.reference && ` • ${payment.reference}`}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                        {isCancelled && (
                                            <button
                                                type="button"
                                                onClick={() => handleRestore(payment.id, payment.code)}
                                                className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                            >
                                                Khôi phục
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setViewingPayment(payment)}
                                            className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                        >
                                            Xem nhanh
                                        </button>
                                        <Link
                                            href={`/purchasing/payments/${payment.id}`}
                                            className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold"
                                        >
                                            Chi tiết
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {paginatedItems.length === 0 && (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                            <FileSearch size={24} className="mx-auto text-slate-400 mb-2" />
                            <p className="font-semibold text-slate-700 text-xs">
                                {t('purchasePayments.noPaymentsFound') || 'Không tìm thấy phiếu chi phù hợp'}
                            </p>
                        </div>
                    )}
                </div>

                {/* High Density Table */}
                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200/90 bg-slate-100/70">
                                <th onClick={() => requestSort('code')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                    <div className="flex items-center gap-1">
                                        {t('purchasePayments.colTxnCode')}
                                        <ArrowUpDown size={11} className="opacity-40" />
                                    </div>
                                </th>
                                <th onClick={() => requestSort('date')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider hover:bg-slate-200/50 transition-colors">
                                    <div className="flex items-center gap-1">
                                        {t('purchasePayments.colDateSupplier')}
                                        <ArrowUpDown size={11} className="opacity-40" />
                                    </div>
                                </th>
                                <th onClick={() => requestSort('paymentMethod')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                    <div className="flex items-center gap-1">
                                        {t('purchasePayments.colMethod')}
                                        <ArrowUpDown size={11} className="opacity-40" />
                                    </div>
                                </th>
                                <th onClick={() => requestSort('amount')} className="cursor-pointer select-none py-2.5 px-2.5 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                    <div className="flex items-center justify-end gap-1">
                                        {t('purchasePayments.colAmount')}
                                        <ArrowUpDown size={11} className="opacity-40" />
                                    </div>
                                </th>
                                <th className="sticky right-0 z-10 bg-slate-100 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)] py-2.5 px-2.5 text-right text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                                    {t('purchasePayments.colActions')}
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <Search size={16} />
                                            </div>
                                            <p className="text-xs font-semibold text-slate-600">{t('purchasePayments.noPaymentsFound')}</p>
                                            <p className="text-[11px] text-slate-400">Không có giao dịch thanh toán nào phù hợp với bộ lọc.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedItems.map((payment) => {
                                    const isCancelled = payment.status === 'CANCELLED';
                                    return (
                                        <tr
                                            key={payment.id}
                                            className={`transition-colors group ${
                                                isCancelled
                                                    ? 'opacity-70 bg-rose-50/20 hover:bg-rose-50/40'
                                                    : 'hover:bg-slate-50/80'
                                            }`}
                                        >
                                            <td className="py-2 px-3 align-middle">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingPayment(payment)}
                                                        className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border transition-colors inline-block shadow-2xs cursor-pointer ${
                                                            isCancelled
                                                                ? 'text-slate-500 bg-slate-100 border-slate-300 line-through'
                                                                : 'text-emerald-700 bg-emerald-50 border-emerald-200/80 hover:bg-emerald-100 hover:text-emerald-800'
                                                        }`}
                                                        title="Xem nhanh Phiếu chi"
                                                    >
                                                        {payment.code}
                                                    </button>
                                                    {isCancelled && (
                                                        <span className="text-[9.5px] font-bold tracking-wider text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded uppercase">
                                                            ĐÃ HỦY
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-2 px-3 align-middle">
                                                <div className="flex flex-col min-w-0">
                                                    <Link
                                                        href={`/suppliers/${payment.supplierId}`}
                                                        className={`font-semibold text-xs transition-colors block truncate max-w-[190px] xl:max-w-[280px] ${
                                                            isCancelled
                                                                ? 'text-slate-500 hover:text-slate-700'
                                                                : 'text-slate-900 hover:text-emerald-700'
                                                        }`}
                                                        title={payment.supplier?.name}
                                                    >
                                                        {payment.supplier?.name || '—'}
                                                    </Link>
                                                    <div className="flex items-center gap-2 mt-0.5 text-[10.5px] text-slate-400">
                                                        <span className="flex items-center gap-1 font-mono">
                                                            <Calendar size={10.5} className="text-slate-400" />
                                                            {formatDate(payment.date)}
                                                        </span>
                                                        {payment.allocations && payment.allocations.length > 0 && (
                                                            <span className="text-slate-500 font-medium truncate max-w-[200px]">
                                                                • Đã phân bổ {payment.allocations.length} hóa đơn
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-2 px-3 align-middle">
                                                <div className="flex flex-col">
                                                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold w-fit px-2 py-0.5 rounded-full ${
                                                        payment.paymentMethod === 'BANK_TRANSFER'
                                                            ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                                                            : 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                                    }`}>
                                                        {payment.paymentMethod === 'BANK_TRANSFER' ? <CreditCard size={11} /> : <Banknote size={11} />}
                                                        <span>{payment.paymentMethod === 'BANK_TRANSFER' ? t('purchasePayments.methodBank') : t('purchasePayments.methodCash')}</span>
                                                    </span>
                                                    {payment.reference && (
                                                        <span className="text-[10.5px] font-mono text-slate-500 mt-0.5 truncate max-w-[170px]" title={payment.reference}>
                                                            Ref: {payment.reference}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-2 px-2.5 align-middle text-right whitespace-nowrap">
                                                <div className="flex flex-col items-end">
                                                    <span className={`font-mono text-xs font-bold ${
                                                        isCancelled ? 'text-slate-400 line-through' : 'text-slate-900'
                                                    }`}>
                                                        {formatMoney(payment.amount || 0)}
                                                    </span>
                                                    <span className={`text-[10.5px] font-mono mt-0.5 ${
                                                        isCancelled ? 'text-slate-400 line-through' : 'text-emerald-600'
                                                    }`}>
                                                        Đã PB: {formatMoney(payment.allocations?.reduce((sum: number, a: any) => sum + (a.amount || 0), 0) || 0)}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="sticky right-0 z-10 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.10)] py-2 px-2.5 align-middle text-right whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-1 opacity-90 group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingPayment(payment)}
                                                        className="w-7 h-7 rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                                        title="Xem nhanh"
                                                    >
                                                        <Eye size={14} />
                                                    </button>
                                                    <Link
                                                        href={`/purchasing/payments/${payment.id}`}
                                                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                                                        title={t('purchasePayments.viewTooltip')}
                                                    >
                                                        <FileText size={14} />
                                                    </Link>
                                                    {isCancelled ? (
                                                        <button
                                                            onClick={() => handleRestore(payment.id, payment.code)}
                                                            className="w-7 h-7 rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
                                                            title="Khôi phục phiếu thanh toán (Tính lại công nợ)"
                                                        >
                                                            <RotateCcw size={13.5} />
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleCancel(payment.id, payment.code)}
                                                            className="w-7 h-7 rounded-lg flex items-center justify-center text-amber-600 hover:bg-amber-50 hover:text-amber-700 transition-colors cursor-pointer"
                                                            title="Hủy phiếu thanh toán (Hoàn trả công nợ NCC)"
                                                        >
                                                            <Ban size={13.5} />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleDelete(payment.id, payment.code)}
                                                        className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                                        title={t('purchasePayments.deleteTooltip')}
                                                    >
                                                        <Trash2 size={13.5} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="p-3 border-t border-slate-200/80 bg-slate-50/50">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>

            {/* View Payment Drawer */}
            <PaymentQuickViewDrawer
                isOpen={!!viewingPayment}
                onClose={() => setViewingPayment(null)}
                payment={viewingPayment}
                mode="PAYMENT"
            />

            {/* Create Modal */}
            <Modal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                confirmBeforeClose={Boolean(formData.supplierId) || Number(formData.amount) > 0 || Boolean(formData.notes)}
                title={
                    <span className="flex items-center gap-2">
                        <Wallet className="text-emerald-600" size={18} /> {t('purchasePayments.createModalTitle')}
                    </span>
                }
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => setIsCreateModalOpen(false)}
                            className="h-9 px-4 border border-slate-300 bg-white text-slate-700 rounded-xl hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
                        >
                            {t('purchasePayments.cancelBtn')}
                        </button>
                        <button
                            type="submit"
                            form="paymentForm"
                            disabled={isSubmitting || totalAllocated > formData.amount}
                            style={{ backgroundColor: (isSubmitting || totalAllocated > formData.amount) ? '#9ca3af' : '#16a34a', color: 'white' }}
                            className="h-9 px-5 rounded-xl font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                            {isSubmitting ? t('purchasePayments.processingBtn') : t('purchasePayments.confirmPaymentBtn')}
                        </button>
                    </div>
                }
            >
                <form id="paymentForm" onSubmit={handleSubmit} className="space-y-6">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                                        <div className="sm:col-span-2 lg:col-span-2">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.supplierReqLabel')}</label>
                                            <SearchableSelect
                                                value={formData.supplierId}
                                                onChange={(val) => handleSupplierChange(val)}
                                                options={supplierFormOptions}
                                                placeholder={t('purchasePayments.selectSupplierPlaceholder')}
                                            />
                                        </div>
                                        <div className="sm:col-span-2 lg:col-span-2">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.paymentAmountReqLabel')}</label>
                                            <input
                                                type="number" step="any" required min="0.000001"
                                                value={formData.amount}
                                                onChange={e => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                                                className="w-full rounded-lg border border-gray-300 bg-white p-2.5 font-bold text-lg text-green-600"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">{t('purchasePayments.numberFormat')} {formatMoney(formData.amount)}</p>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.dateLabel')}</label>
                                            <input type="date" required value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5" />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.methodLabel')}</label>
                                            <select value={formData.paymentMethod} onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5">
                                                <option value="BANK_TRANSFER">{t('purchasePayments.methodBank')}</option>
                                                <option value="CASH">{t('purchasePayments.methodCash')}</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-1">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.referenceLabel')}</label>
                                            <input type="text" value={formData.reference} onChange={e => setFormData({ ...formData, reference: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5" />
                                        </div>
                                        <div className="sm:col-span-1">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('purchasePayments.attachmentLabel')}</label>
                                            <div className="flex items-center gap-3 mt-1">
                                                <label className="cursor-pointer bg-white border border-gray-300 rounded-lg px-3 py-2.5 hover:bg-gray-50 flex items-center gap-2 text-sm text-gray-700 transition-colors w-full justify-center">
                                                    <Upload size={16} />
                                                    {isUploading ? t('purchasePayments.uploadingBtn') : t('purchasePayments.chooseFileBtn')}
                                                    <input type="file" accept="image/*,.pdf,.doc,.docx" className="hidden" onChange={handleFileUpload} disabled={isUploading} />
                                                </label>
                                                {formData.attachment && (
                                                    <a href={formData.attachment} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-sm flex items-center gap-1 min-w-max">
                                                        <CheckCircle2 size={16} className="text-green-500" /> {t('purchasePayments.uploadedText')}
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Allocation Section */}
                                    {formData.supplierId && supplierBills.length > 0 && (
                                        <div>
                                            <div className="flex justify-between items-end mb-3">
                                                <div>
                                                    <h3 className="font-semibold text-gray-800 text-lg flex items-center gap-2">
                                                        {t('purchasePayments.allocateBillsTitle')}
                                                    </h3>
                                                    {formData.amount > 0 && (
                                                        <div className="mt-1.5 text-sm flex items-center gap-2">
                                                            <span className="text-gray-600">{t('purchasePayments.unallocatedAmount')}</span>
                                                            <span className={`font-bold px-2 py-0.5 rounded-md ${formData.amount - totalAllocated > 0 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : formData.amount === totalAllocated ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}>
                                                                {formatMoney(formData.amount - totalAllocated)}
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleAutoAllocate}
                                                    className="text-sm font-medium bg-blue-50 text-blue-600 px-3 py-1.5 rounded hover:bg-blue-100 flex items-center gap-1.5 transition-colors"
                                                >
                                                    <CheckCircle2 size={16} /> {t('purchasePayments.autoAllocateBtn')}
                                                </button>
                                            </div>
                                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="bg-gray-100 border-b border-gray-200">
                                                            <th className="p-3 font-semibold text-gray-600 text-sm">{t('purchasePayments.colBillDate')}</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right">{t('purchasePayments.colBillValue')}</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right">{t('purchasePayments.colRemainingDebt')}</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right w-48">{t('purchasePayments.colPaymentAmountInput')}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {supplierBills.map((bill) => {
                                                            const debt = bill.totalAmount - bill.paidAmount;
                                                            return (
                                                                <tr key={bill.id} className="border-b border-gray-100 bg-white">
                                                                    <td className="p-3">
                                                                        <div className="font-medium text-gray-900">{bill.code}</div>
                                                                        <div className="text-xs text-gray-500">{formatDate(bill.date)}</div>
                                                                    </td>
                                                                    <td className="p-3 text-right text-gray-600">{formatMoney(bill.totalAmount)}</td>
                                                                    <td className="p-3 text-right font-medium text-red-600">{formatMoney(debt)}</td>
                                                                    <td className="p-3 pr-4 align-top">
                                                                        <div className="relative">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                min="0"
                                                                                max={debt}
                                                                                value={allocations[bill.id] || ''}
                                                                                onChange={(e) => handleAllocationChange(bill.id, parseFloat(e.target.value) || 0, debt)}
                                                                                className="w-full rounded-lg bg-gray-50 border border-gray-300 p-2 text-sm text-right focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-medium"
                                                                                placeholder="0"
                                                                            />
                                                                            {(() => {
                                                                                const currentVal = allocations[bill.id] || 0;
                                                                                const maxCanAdd = Math.max(0, formData.amount - totalAllocated + currentVal);
                                                                                const recommendVal = Math.min(debt, maxCanAdd);

                                                                                if (recommendVal > 0 && currentVal !== recommendVal) {
                                                                                    return (
                                                                                        <div className="flex justify-end mt-1.5">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => handleAllocationChange(bill.id, recommendVal, debt)}
                                                                                                className="text-[11px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-2 py-0.5 rounded shadow-sm transition-colors active:scale-95"
                                                                                                title={t('purchasePayments.fillMaxTooltip')}
                                                                                            >
                                                                                                {t('purchasePayments.fillBtn')} {formatMoney(recommendVal)}
                                                                                            </button>
                                                                                        </div>
                                                                                    );
                                                                                }
                                                                                return null;
                                                                            })()}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )
                                                        })}
                                                        <tr className="bg-gray-50 border-t-2 border-gray-200">
                                                            <td colSpan={2} className="p-3 text-right font-semibold text-gray-700">{t('purchasePayments.totalAllocatedLabel')}</td>
                                                            <td className="p-3 text-right font-bold text-red-600">
                                                                {formatMoney(supplierBills.reduce((s, b) => s + (b.totalAmount - b.paidAmount), 0))}
                                                            </td>
                                                            <td className={`p-3 text-right font-bold text-lg pr-4 ${totalAllocated > formData.amount ? 'text-red-600' : 'text-green-600'}`}>
                                                                {formatMoney(totalAllocated)}
                                                                <span className="block text-xs font-normal text-gray-500 mt-1">
                                                                    {t('purchasePayments.paymentLabel')} {formatMoney(formData.amount)}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                            {totalAllocated > formData.amount && (
                                                <p className="text-red-500 text-sm mt-2 text-right">{t('purchasePayments.allocationError')}</p>
                                            )}
                                        </div>
                                    )}
                                </form>
            </Modal>

            {/* Action Confirmation Modal */}
            {actionModal.isOpen && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-200 font-sans">
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 scale-100 animate-in zoom-in-95 duration-150 font-sans">
                        <div className="flex items-start gap-3.5">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                actionModal.type === 'primary' 
                                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/60' 
                                    : 'bg-rose-50 text-rose-600 border border-rose-200/60'
                            }`}>
                                {actionModal.type === 'primary' ? (
                                    <RotateCcw size={18} />
                                ) : (
                                    <AlertTriangle size={18} />
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-[15px] font-bold text-slate-900 leading-snug tracking-tight m-0">
                                    {actionModal.title}
                                </h3>
                                <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed m-0">
                                    {actionModal.message}
                                </p>
                            </div>
                        </div>
                        <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={isActionLoading}
                                onClick={() => setActionModal(prev => ({ ...prev, isOpen: false }))}
                                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            >
                                Hủy bỏ
                            </button>
                            <button
                                type="button"
                                disabled={isActionLoading}
                                onClick={actionModal.action}
                                className={`h-9 px-4 text-xs font-semibold text-white rounded-xl transition-colors shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[104px] cursor-pointer disabled:opacity-50 ${
                                    actionModal.type === 'primary'
                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                        : 'bg-rose-600 hover:bg-rose-700'
                                }`}
                            >
                                {isActionLoading ? 'Đang xử lý...' : 'Xác nhận'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    );
}
