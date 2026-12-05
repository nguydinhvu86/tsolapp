'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useMemo, useEffect } from 'react';
import { forceUnlockScroll } from '@/lib/utils/scrollLock';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Search, Filter, Wallet, Calendar, ArrowUpDown, Receipt, MoreVertical, Trash2, CheckCircle2, Upload, FileText, FileSearch, Eye, X, XCircle, RefreshCw, BarChart3, ChevronDown, ChevronUp, CreditCard, Banknote, DollarSign, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { PaymentQuickViewDrawer } from '@/app/components/shared/PaymentQuickViewDrawer';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { createSalesPayment, deleteSalesPayment, cancelSalesPayment, restoreSalesPayment } from './actions';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    AnalyticsTimeFilter,
    TimeFilterValue,
    defaultTimeFilterValue,
    matchTimeFilter,
    getTimeFilterLabel
} from '@/app/components/analytics/AnalyticsTimeFilter';

export function SalesPaymentClient({ initialPayments, customers, unpaidInvoices, initialAction, initialCustomerId }: any) {
    const router = useRouter();
    const [payments, setPayments] = useState(initialPayments);

    // Filter states
    const [search, setSearch] = useState('');
    const [dateRange, setDateRange] = useState({ start: '', end: '' });
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: 'date', direction: 'desc' });
    const [isChartCollapsed, setIsChartCollapsed] = useState(false);
    const [timeFilter, setTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

    // Modal state
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(initialAction === 'new');
    const [viewingPayment, setViewingPayment] = useState<any>(null);

    // Generic Action Modal State
    const [actionModal, setActionModal] = useState<{ isOpen: boolean, title: string, message: React.ReactNode, action: () => Promise<void> } | null>(null);
    const [isActioning, setIsActioning] = useState(false);

    const cleanUrlActionParams = () => {
        if (typeof window === 'undefined') return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('action') || url.searchParams.has('customerId')) {
                url.searchParams.delete('action');
                url.searchParams.delete('customerId');
                const newSearch = url.searchParams.toString();
                window.history.replaceState({}, '', url.pathname + (newSearch ? '?' + newSearch : ''));
            }
        } catch (e) {
            console.error('Failed to clean URL params:', e);
        }
    };

    // Strip ?action=new immediately on mount so browser reload (F5) doesn't re-trigger modal
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new') {
                cleanUrlActionParams();
            }
        }
    }, []);

    // Failsafe scroll lock release
    useEffect(() => {
        if (!isCreateModalOpen && !actionModal && !viewingPayment) {
            forceUnlockScroll();
        }
    }, [isCreateModalOpen, actionModal, viewingPayment]);

    useEffect(() => {
        return () => {
            forceUnlockScroll();
        };
    }, []);

    // Handle timezone offset to get correct local date string (YYYY-MM-DD)
    const getLocalDateStr = (d: Date) => {
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split('T')[0];
    };

    // Create form state
    const [formData, setFormData] = useState({
        code: `PT-${Date.now().toString().slice(-6)}`,
        customerId: initialCustomerId || '',
        date: getLocalDateStr(new Date()),
        amount: 0,
        paymentMethod: 'BANK_TRANSFER',
        reference: '',
        notes: '',
        attachment: ''
    });

    const [allocations, setAllocations] = useState<{ [key: string]: number }>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

    // Derived Data
    const customerInvoices = useMemo(() => {
        if (!formData.customerId) return [];
        return unpaidInvoices
            .filter((inv: any) => inv.customerId === formData.customerId)
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [formData.customerId, unpaidInvoices]);

    const totalAllocated = useMemo(() => {
        return Object.values(allocations).reduce((sum, val) => sum + (val || 0), 0);
    }, [allocations]);

    const paymentAnalytics = useMemo(() => {
        const active = payments.filter((p: any) => p.status !== 'CANCELLED' && matchTimeFilter(p.paymentDate || p.createdAt, timeFilter));
        const totalAmount = active.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
        
        let bankAmount = 0;
        let bankCount = 0;
        let cashAmount = 0;
        let cashCount = 0;
        let otherAmount = 0;
        let otherCount = 0;

        const customerMap: Record<string, { name: string; amount: number; count: number }> = {};

        active.forEach((p: any) => {
            const amt = p.amount || 0;
            if (p.paymentMethod === 'BANK_TRANSFER') {
                bankAmount += amt;
                bankCount++;
            } else if (p.paymentMethod === 'CASH') {
                cashAmount += amt;
                cashCount++;
            } else {
                otherAmount += amt;
                otherCount++;
            }

            const cName = p.customer?.name || 'Khách vãng lai';
            if (!customerMap[cName]) {
                customerMap[cName] = { name: cName, amount: 0, count: 0 };
            }
            customerMap[cName].amount += amt;
            customerMap[cName].count++;
        });

        const methodData = [
            { name: 'Chuyển khoản (Bank)', value: bankAmount, count: bankCount, color: '#3b82f6' },
            { name: 'Tiền mặt (Cash)', value: cashAmount, count: cashCount, color: '#10b981' },
            { name: 'Khác', value: otherAmount, count: otherCount, color: '#f59e0b' }
        ].filter(d => d.value > 0);

        const topCustomers = Object.values(customerMap)
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        return {
            totalCount: active.length,
            totalAmount,
            bankAmount,
            bankCount,
            cashAmount,
            cashCount,
            methodData,
            topCustomers
        };
    }, [payments, timeFilter]);

    const totalStats = useMemo(() => ({
        count: paymentAnalytics.totalCount,
        totalAmount: paymentAnalytics.totalAmount
    }), [paymentAnalytics]);

    // Filtering & Sorting
    const filteredPayments = useMemo(() => {
        return payments.filter((payment: any) => {
            const matchSearch =
                payment.code.toLowerCase().includes(search.toLowerCase()) ||
                payment.customer?.name.toLowerCase().includes(search.toLowerCase()) ||
                payment.reference?.toLowerCase().includes(search.toLowerCase());

            let matchDate = true;
            if (dateRange.start) matchDate = matchDate && new Date(payment.date) >= new Date(dateRange.start);
            if (dateRange.end) matchDate = matchDate && new Date(payment.date) <= new Date(dateRange.end);

            return matchSearch && matchDate;
        });
    }, [payments, search, dateRange]);

    const sortedPayments = useMemo(() => {
        return [...filteredPayments].sort((a: any, b: any) => {
            let aValue = a[sortConfig.key];
            let bValue = b[sortConfig.key];

            if (sortConfig.key === 'customer') {
                aValue = a.customer?.name || '';
                bValue = b.customer?.name || '';
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }, [filteredPayments, sortConfig]);

    const { paginatedItems: paginatedPayments, paginationProps, setCurrentPage } = usePagination(sortedPayments, 15);

    useEffect(() => {
        setCurrentPage(1);
    }, [search, dateRange.start, dateRange.end, setCurrentPage]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    // Form Handlers
    const handleCustomerChange = (customerId: string) => {
        setFormData(prev => ({ ...prev, customerId }));
        setAllocations({});
    };

    const handleAutoAllocate = () => {
        if (formData.amount <= 0) {
            toast.warning("Vui lòng nhập số tiền thu trước khi phân bổ tự động");
            return;
        }

        let remainingAmount = formData.amount;
        const newAllocations: { [key: string]: number } = {};

        for (const invoice of customerInvoices) {
            if (remainingAmount <= 0) break;
            const debt = invoice.totalAmount - invoice.paidAmount;
            if (debt > 0) {
                const allocated = Math.min(debt, remainingAmount);
                newAllocations[invoice.id] = allocated;
                remainingAmount -= allocated;
            }
        }

        setAllocations(newAllocations);
    };

    const handleAllocationChange = (invoiceId: string, value: number, maxDebt: number) => {
        if (value < 0) value = 0;
        if (value > maxDebt) value = maxDebt;

        setAllocations(prev => {
            const newAlloc = { ...prev, [invoiceId]: value };
            if (value === 0) delete newAlloc[invoiceId];
            return newAlloc;
        });
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        if (!event.target.files || event.target.files.length === 0) return;
        const file = event.target.files[0];

        setIsUploading(true);
        const fbFormData = new FormData();
        fbFormData.append('file', file);

        try {
            const res = await fetch('/api/upload', {
                method: 'POST',
                body: fbFormData
            });
            const data = await res.json();
            if (data.url) {
                setFormData(prev => ({ ...prev, attachment: data.url }));
            }
        } catch (error) {
            console.error("Lỗi upload:", error);
            toast.info("Không thể tải file lên.");
        } finally {
            setIsUploading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.customerId || formData.amount <= 0) return;

        if (totalAllocated > formData.amount + 0.001) {
            toast.info("Số tiền phân bổ không được vượt quá tổng tiền thu!");
            return;
        }

        setIsSubmitting(true);
        try {
            const payload = {
                ...formData,
                allocations: Object.entries(allocations).map(([invoiceId, amount]) => ({
                    invoiceId,
                    amount
                }))
            };

            await createSalesPayment(payload);
            setFormData({
                code: `PT-${Date.now().toString().slice(-6)}`,
                customerId: '',
                date: getLocalDateStr(new Date()),
                amount: 0,
                paymentMethod: 'BANK_TRANSFER',
                reference: '',
                notes: '',
                attachment: ''
            });
            setAllocations({});
            cleanUrlActionParams();
            forceUnlockScroll();
            setIsCreateModalOpen(false);
            router.refresh();
        } catch (error: any) {
            toast.error(error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Hủy Phiếu Thu',
            message: `Bạn có chắc chắn muốn HỦY Phiếu Thu ${code}? Hệ thống sẽ hoàn trả công nợ cho Khách hàng.`,
            action: async () => {
                try {
                    await cancelSalesPayment(id);
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message);
                }
            }
        });
    };

    const handleRestore = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Khôi Phục Phiếu Thu',
            message: `Bạn có chắc KHÔI PHỤC Phiếu Thu ${code}? Hệ thống sẽ tính lại công nợ cho Khách hàng.`,
            action: async () => {
                try {
                    await restoreSalesPayment(id);
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message);
                }
            }
        });
    };

    const handleDelete = async (id: string, code: string) => {
        setActionModal({
            isOpen: true,
            title: 'Xóa Phiếu Thu',
            message: `Bạn có chắc chắn muốn xóa vĩnh viễn Phiếu Thu ${code}? Hệ thống sẽ hoàn tác công nợ và trạng thái hóa đơn (nếu phiếu chưa hủy).`,
            action: async () => {
                try {
                    await deleteSalesPayment(id);
                    router.refresh();
                } catch (error: any) {
                    toast.error(error.message);
                }
            }
        });
    };

    const customerFormOptions = useMemo(() => {
        return customers.map((c: any) => {
            // Find all valid unpaid invoices for this customer
            const customerUnpaidVars = unpaidInvoices.filter((inv: any) =>
                inv.customerId === c.id &&
                inv.status !== 'DRAFT' &&
                inv.status !== 'CANCELLED'
            );

            // Calculate exact debt from these invoices: SUM(totalAmount - paidAmount)
            const exactDebt = customerUnpaidVars.reduce((sum: number, inv: any) => {
                return sum + (inv.totalAmount - inv.paidAmount);
            }, 0);

            return {
                value: c.id,
                label: `${c.code ? c.code + ' - ' : ''}${c.name} ${exactDebt > 0 ? `(Nợ: ${formatMoney(exactDebt)})` : '(Không nợ)'}`
            };
        });
    }, [customers, unpaidInvoices]);

    return (
        <div className="space-y-5">
            <PageHeader
                category="BÁN HÀNG & CÔNG NỢ"
                categoryColor="emerald"
                title="Thanh Toán Bán Hàng"
                description="Ghi nhận các khoản thu tiền công nợ từ khách hàng"
                itemCount={payments.length}
                itemLabel="phiếu thu"
                actions={
                    <button
                        onClick={() => setIsCreateModalOpen(true)}
                        className="btn btn-primary h-[36px] px-3.5 text-xs font-semibold shadow-xs hover:shadow-sm inline-flex items-center gap-1.5"
                    >
                        <Plus size={16} />
                        <span>Tạo Phiếu Thu</span>
                    </button>
                }
            />

            {/* Sales Payments Analytics Dashboard */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden mb-6">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-2xs">
                            <BarChart3 className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                                <span>Phân Tích Dòng Tiền Thu Bán Hàng</span>
                                <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                    {paymentAnalytics.totalCount} phiếu thu
                                </span>
                            </h3>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Theo dõi cơ cấu hình thức thanh toán và khách hàng đóng góp dòng tiền lớn nhất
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
                    <div className="p-4 sm:p-5 space-y-4">
                        {/* KPI 4 Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="rounded-xl p-3 bg-white border border-emerald-200/90 bg-gradient-to-br from-emerald-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Tổng Thực Thu</span>
                                    <DollarSign size={14} className="text-emerald-600" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-emerald-700 truncate" title={formatMoney(paymentAnalytics.totalAmount)}>
                                    {formatMoney(paymentAnalytics.totalAmount)}
                                </div>
                                <div className="text-[11px] text-emerald-600 mt-0.5">Tiền đã vào quỹ/tài khoản</div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-blue-200/90 bg-gradient-to-br from-blue-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Chuyển Khoản (Bank)</span>
                                    <CreditCard size={14} className="text-blue-600" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-blue-700 truncate" title={formatMoney(paymentAnalytics.bankAmount)}>
                                    {formatMoney(paymentAnalytics.bankAmount)}
                                </div>
                                <div className="text-[11px] text-blue-600 mt-0.5">{paymentAnalytics.bankCount} lượt chuyển khoản</div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-teal-200/90 bg-gradient-to-br from-teal-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider">Tiền Mặt (Cash)</span>
                                    <Banknote size={14} className="text-teal-600" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-teal-700 truncate" title={formatMoney(paymentAnalytics.cashAmount)}>
                                    {formatMoney(paymentAnalytics.cashAmount)}
                                </div>
                                <div className="text-[11px] text-teal-600 mt-0.5">{paymentAnalytics.cashCount} lượt tiền mặt</div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-slate-200/90 shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tổng Số Giao Dịch</span>
                                    <Receipt size={14} className="text-slate-400" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-slate-900">
                                    {paymentAnalytics.totalCount} <span className="text-xs font-normal text-slate-400">phiếu thu</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">Đã khớp trừ công nợ</div>
                            </div>
                        </div>

                        {/* 2 Balanced Charts */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* Chart 1 (5 cols): Cơ cấu phương thức thanh toán */}
                            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <Wallet className="w-3.5 h-3.5 text-blue-600" />
                                        Hình Thức Thu Tiền
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">Tỷ trọng doanh số</span>
                                </div>

                                <div className="h-[228px] w-full relative flex flex-col">
                                    {paymentAnalytics.methodData.length > 0 ? (
                                        <>
                                            <div className="flex-1 min-h-0 w-full">
                                                <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={150}>
                                                    <PieChart>
                                                        <Pie
                                                            data={paymentAnalytics.methodData}
                                                            cx="50%"
                                                            cy="50%"
                                                            innerRadius={40}
                                                            outerRadius={64}
                                                            paddingAngle={3}
                                                            dataKey="value"
                                                            isAnimationActive={false}
                                                        >
                                                            {paymentAnalytics.methodData.map((entry: any, index: number) => (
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
                                                {paymentAnalytics.methodData.map((entry: any, index: number) => (
                                                    <div key={"method-legend-" + index} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                                        <span>{entry.name}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">Chưa có giao dịch thu tiền</div>
                                    )}
                                </div>
                            </div>

                            {/* Chart 2 (7 cols): Top khách hàng đóng góp tiền thu lớn nhất */}
                            <div className="lg:col-span-7 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                                        Top Khách Hàng Đã Thanh Toán
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">5 khách hàng lớn nhất</span>
                                </div>

                                <div className="h-52 w-full flex flex-col justify-around space-y-2">
                                    {paymentAnalytics.topCustomers.length > 0 ? (
                                        paymentAnalytics.topCustomers.map((cust: any, idx: number) => {
                                            const maxAmt = paymentAnalytics.topCustomers[0]?.amount || 1;
                                            const pct = Math.min(100, Math.max(5, Math.round((cust.amount / maxAmt) * 100)));
                                            return (
                                                <div key={idx} className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="font-bold text-slate-800 truncate max-w-[260px]" title={cust.name}>
                                                            {idx + 1}. {cust.name}
                                                        </span>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <span className="text-[10px] text-slate-400">{cust.count} lần thu</span>
                                                            <span className="font-mono font-bold text-emerald-600">
                                                                {formatMoney(cust.amount)}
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
                                            Chưa có khách hàng phát sinh thanh toán
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="card search-card flex flex-col md:flex-row justify-between gap-3 md:gap-4 md:items-center mb-6">
                <div className="search-input-wrapper w-full md:flex-1">
                    <Search className="search-icon" size={20} />
                    <input
                        type="text"
                        placeholder="Tìm theo mã PT, KH, tham chiếu..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="input w-full"
                    />
                </div>
                <div className="flex flex-wrap gap-3 w-full md:w-auto text-sm">
                    <div className="stat-card stat-card-blue flex-1 min-w-[140px] sm:min-w-[160px]">
                        <div className="stat-info">
                            <span className="stat-title">Tổng Lượt Thu Mới</span>
                            <span className="stat-value">{totalStats.count}</span>
                        </div>
                    </div>
                    <div className="stat-card stat-card-green flex-1 min-w-[140px] sm:min-w-[160px]">
                        <div className="stat-info">
                            <span className="stat-title">Tổng Tiền Đã Thu</span>
                            <span className="stat-value">{formatMoney(totalStats.totalAmount)}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Mobile Card View (< 768px) */}
            <div className="md:hidden space-y-2.5 pb-2">
                {paginatedPayments.map((payment: any) => {
                    const allocated = payment.allocations?.reduce((sum: number, a: any) => sum + a.amount, 0) || 0;
                    const unallocated = Math.max(0, (payment.amount || 0) - allocated);
                    const isCancelled = payment.status === 'CANCELLED';
                    const hasRemaining = !isCancelled && unallocated > 0.01;

                    let statusLabel = 'Đã phân bổ';
                    let statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                    if (isCancelled) {
                        statusLabel = 'Đã Hủy';
                        statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                    } else if (hasRemaining) {
                        statusLabel = 'Chờ phân bổ';
                        statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                    }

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
                                        <Receipt size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{payment.code}</span>
                                    </button>
                                    <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                        {payment.customer?.name || 'Khách lẻ'}
                                    </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                    {statusLabel}
                                </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                <div className="min-w-0">
                                    <span className="text-slate-400 block">Số tiền thu</span>
                                    <span className={`font-mono font-bold block truncate ${isCancelled ? 'text-rose-600 line-through' : 'text-emerald-700'}`}>
                                        {formatMoney(payment.amount)}
                                    </span>
                                </div>
                                <div className="min-w-0">
                                    <span className="text-slate-400 block">Phương thức</span>
                                    <span className="font-semibold text-slate-700 block truncate">
                                        {payment.paymentMethod === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}
                                    </span>
                                </div>
                                <div className="text-right min-w-0">
                                    <span className="text-slate-400 block">{hasRemaining ? 'Còn dư' : 'Đã phân bổ'}</span>
                                    <span className={`font-mono font-bold block truncate ${hasRemaining ? 'text-amber-600' : 'text-slate-700'}`}>
                                        {hasRemaining ? formatMoney(unallocated) : formatMoney(allocated)}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                    {formatDate(payment.date)}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                    {hasRemaining && (
                                        <Link
                                            href={`/sales/payments/${payment.id}?openAllocate=true`}
                                            className="px-2 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold"
                                        >
                                            Phân bổ
                                        </Link>
                                    )}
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
                                        href={`/sales/payments/${payment.id}`}
                                        className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold"
                                    >
                                        Chi tiết
                                    </Link>
                                </div>
                            </div>
                        </div>
                    );
                })}
                {paginatedPayments.length === 0 && (
                    <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                        <FileSearch size={24} className="mx-auto text-slate-400 mb-2" />
                        <p className="font-semibold text-slate-700 text-xs">Không tìm thấy phiếu thu nào</p>
                    </div>
                )}
            </div>

            <div className="hidden md:block table-wrapper overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse min-w-[860px]">
                    <thead className="whitespace-nowrap">
                        <tr>
                            <th onClick={() => requestSort('code')} className="cursor-pointer hover:bg-gray-100">
                                <div className="flex items-center gap-1">Mã Phiếu <ArrowUpDown size={14} className="text-gray-400" /></div>
                            </th>
                            <th onClick={() => requestSort('date')} className="cursor-pointer hover:bg-gray-100">
                                <div className="flex items-center gap-1">Ngày / Khách Hàng <ArrowUpDown size={14} className="text-gray-400" /></div>
                            </th>
                            <th onClick={() => requestSort('paymentMethod')} className="cursor-pointer hover:bg-gray-100">
                                <div className="flex items-center gap-1">Phương Thức <ArrowUpDown size={14} className="text-gray-400" /></div>
                            </th>
                            <th onClick={() => requestSort('amount')} className="cursor-pointer hover:bg-gray-100 text-right">
                                <div className="flex items-center justify-end gap-1">Số Tiền <ArrowUpDown size={14} className="text-gray-400" /></div>
                            </th>
                            <th className="text-center">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {paginatedPayments.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="p-8 text-center text-gray-500">
                                    Không tìm thấy phiếu thu nào
                                </td>
                            </tr>
                        ) : (
                            paginatedPayments.map((payment: any) => (
                                <tr key={payment.id} className={`border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 ${payment.status === 'CANCELLED' ? 'opacity-60 bg-red-50/20' : ''}`}>
                                    <td className="p-4 text-sm font-bold text-gray-900">
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setViewingPayment(payment)}
                                                className="hover:text-emerald-700 hover:underline cursor-pointer text-left font-bold"
                                                title="Xem nhanh Phiếu thu"
                                            >
                                                {payment.code}
                                            </button>
                                            {payment.status === 'CANCELLED' && (
                                                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-700">Đã Hủy</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
                                            <Calendar size={13} /> {formatDate(payment.date)}
                                        </div>
                                        <Link href={`/customers/${payment.customerId}`} className="font-semibold text-primary hover:text-blue-700 hover:underline">
                                            {payment.customer?.name}
                                        </Link>
                                    </td>
                                    <td className="p-4 text-sm text-gray-600">
                                        {payment.paymentMethod === 'CASH' ? 'Tiền Mặt' : 'Chuyển Khoản'}
                                        {payment.reference && <div className="text-xs text-gray-500 mt-1">Ref: {payment.reference}</div>}
                                    </td>
                                    <td className="p-4 text-right">
                                        {(() => {
                                            const allocated = payment.allocations?.reduce((sum: number, a: any) => sum + a.amount, 0) || 0;
                                            const unallocated = Math.max(0, payment.amount - allocated);
                                            const isCancelled = payment.status === 'CANCELLED';
                                            const hasRemaining = !isCancelled && unallocated > 0.01;

                                            return (
                                                <div>
                                                    <span className={`font-semibold text-base ${isCancelled ? 'text-gray-500 line-through' : 'text-green-600 dark:text-green-400'}`}>
                                                        {formatMoney(payment.amount)}
                                                    </span>
                                                    <div className="text-xs text-gray-500 mt-0.5 font-mono">
                                                        Đã PB: {formatMoney(allocated)}
                                                    </div>
                                                    {hasRemaining ? (
                                                        <div className="mt-1 flex justify-end">
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                                                Dư {formatMoney(unallocated)}
                                                            </span>
                                                        </div>
                                                    ) : !isCancelled ? (
                                                        <div className="text-[10px] text-gray-400 mt-0.5">
                                                            Đã phân bổ 100%
                                                        </div>
                                                    ) : null}
                                                </div>
                                            );
                                        })()}
                                    </td>
                                    <td className="p-4 text-center">
                                        <div className="flex items-center justify-center gap-1.5">
                                            {payment.status !== 'CANCELLED' && (payment.amount - (payment.allocations?.reduce((sum: number, a: any) => sum + a.amount, 0) || 0)) > 0.01 && (
                                                <Link
                                                    href={`/sales/payments/${payment.id}?openAllocate=true`}
                                                    className="px-2 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded inline-flex items-center gap-1 transition-colors"
                                                    title="Phân bổ số tiền còn dư cho hóa đơn"
                                                >
                                                    <Plus size={13} strokeWidth={2.5} /> Phân bổ
                                                </Link>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setViewingPayment(payment)}
                                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded inline-block cursor-pointer"
                                                title="Xem nhanh"
                                            >
                                                <Eye size={18} />
                                            </button>
                                            <Link
                                                href={`/sales/payments/${payment.id}`}
                                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded inline-block"
                                                title="Xem chi tiết"
                                            >
                                                <FileText size={18} />
                                            </Link>
                                            {payment.status === 'CANCELLED' ? (
                                                <button
                                                    onClick={() => handleRestore(payment.id, payment.code)}
                                                    className="p-1.5 text-green-600 hover:bg-green-50 rounded inline-block"
                                                    title="Khôi phục phiếu thu"
                                                >
                                                    <RefreshCw size={18} />
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => handleCancel(payment.id, payment.code)}
                                                    className="p-1.5 text-orange-600 hover:bg-orange-50 rounded inline-block"
                                                    title="Hủy phiếu thu"
                                                >
                                                    <XCircle size={18} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />

            {/* Create Modal */}
            <Modal
                isOpen={isCreateModalOpen}
                onClose={() => { setIsCreateModalOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }}
                confirmBeforeClose={Boolean(formData.customerId) || Number(formData.amount) > 0 || Boolean(formData.notes)}
                title={
                    <span className="flex items-center gap-2">
                        <Wallet className="text-emerald-600" size={18} /> Tạo Phiếu Thu Khách Hàng
                    </span>
                }
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => { setIsCreateModalOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }}
                            className="h-9 px-4 border border-slate-300 bg-white text-slate-700 rounded-xl hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            form="paymentForm"
                            disabled={isSubmitting || totalAllocated > formData.amount}
                            style={{ backgroundColor: (isSubmitting || totalAllocated > formData.amount) ? '#9ca3af' : '#16a34a', color: 'white' }}
                            className="h-9 px-5 rounded-xl font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                            {isSubmitting ? 'Đang xử lý...' : 'Xác Nhận Có Tiền'}
                        </button>
                    </div>
                }
            >
                <form id="paymentForm" onSubmit={handleSubmit} className="space-y-6">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                                        <div className="sm:col-span-2 lg:col-span-2">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Khách Hàng *</label>
                                            <SearchableSelect
                                                value={formData.customerId}
                                                onChange={(val) => handleCustomerChange(val)}
                                                options={customerFormOptions}
                                                placeholder="-- Chọn Khách Hàng --"
                                            />
                                        </div>
                                        <div className="sm:col-span-2 lg:col-span-2">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Số Tiền Thu Vào *</label>
                                            <input
                                                type="number" step="any" required min="0.000001"
                                                value={formData.amount}
                                                onChange={e => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                                                className="w-full rounded-lg border border-gray-300 bg-white p-2.5 font-bold text-lg text-green-600"
                                            />
                                            <p className="text-xs text-gray-500 mt-1">Định dạng số: {formatMoney(formData.amount)}</p>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Ngày Thu</label>
                                            <input type="date" required value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5" />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Hình Thức</label>
                                            <select value={formData.paymentMethod} onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5">
                                                <option value="BANK_TRANSFER">Chuyển Khoản</option>
                                                <option value="CASH">Tiền Mặt</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-1">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Tham Chiếu (UNC)</label>
                                            <input type="text" value={formData.reference} onChange={e => setFormData({ ...formData, reference: e.target.value })} className="w-full rounded-lg border border-gray-300 bg-white p-2.5" />
                                        </div>
                                        <div className="sm:col-span-1">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Hình ảnh/Tài liệu</label>
                                            <div className="flex items-center gap-3 mt-1">
                                                <label className="cursor-pointer bg-white border border-gray-300 rounded-lg px-3 py-2.5 hover:bg-gray-50 flex items-center gap-2 text-sm text-gray-700 transition-colors w-full justify-center">
                                                    <Upload size={16} />
                                                    {isUploading ? 'Đang tải lên...' : 'Chọn file'}
                                                    <input type="file" accept="image/*,.pdf,.doc,.docx" className="hidden" onChange={handleFileUpload} disabled={isUploading} />
                                                </label>
                                                {formData.attachment && (
                                                    <a href={formData.attachment} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-sm flex items-center gap-1 min-w-max">
                                                        <CheckCircle2 size={16} className="text-green-500" /> Đã tải lên
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Allocation Section */}
                                    {formData.customerId && customerInvoices.length > 0 && (
                                        <div>
                                            <div className="flex justify-between items-end mb-3">
                                                <div>
                                                    <h3 className="font-semibold text-gray-800 text-lg flex items-center gap-2">
                                                        Phân Bổ Cấn Trừ Hóa Đơn Nợ
                                                    </h3>
                                                    {formData.amount > 0 && (
                                                        <div className="mt-1.5 text-sm flex items-center gap-2">
                                                            <span className="text-gray-600">Số tiền chưa phân bổ:</span>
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
                                                    <CheckCircle2 size={16} /> Phân bổ tự động
                                                </button>
                                            </div>
                                            <div className="border border-gray-200 rounded-xl overflow-hidden overflow-x-auto">
                                                <table className="w-full text-left border-collapse min-w-[600px]">
                                                    <thead className="whitespace-nowrap">
                                                        <tr className="bg-gray-100 border-b border-gray-200">
                                                            <th className="p-3 font-semibold text-gray-600 text-sm">Hóa Đơn / Ngày</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right">Giá Trị HĐ</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right">Còn Nợ</th>
                                                            <th className="p-3 font-semibold text-gray-600 text-sm text-right w-48">Số Tiền Thu</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {customerInvoices.map((inv: any) => {
                                                            const debt = inv.totalAmount - inv.paidAmount;
                                                            return (
                                                                <tr key={inv.id} className="border-b border-gray-100 bg-white">
                                                                    <td className="p-3">
                                                                        <div className="font-medium text-gray-900">{inv.code}</div>
                                                                        <div className="text-xs text-gray-500">{formatDate(inv.date)}</div>
                                                                    </td>
                                                                    <td className="p-3 text-right text-gray-600">{formatMoney(inv.totalAmount)}</td>
                                                                    <td className="p-3 text-right font-medium text-red-600">{formatMoney(debt)}</td>
                                                                    <td className="p-3 pr-4 align-top">
                                                                        <div className="relative">
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                min="0"
                                                                                max={debt}
                                                                                value={allocations[inv.id] || ''}
                                                                                onChange={(e) => handleAllocationChange(inv.id, parseFloat(e.target.value) || 0, debt)}
                                                                                className="w-full rounded-lg bg-gray-50 border border-gray-300 p-2 text-sm text-right focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-medium"
                                                                                placeholder="0"
                                                                            />
                                                                            {(() => {
                                                                                const currentVal = allocations[inv.id] || 0;
                                                                                const maxCanAdd = Math.max(0, formData.amount - totalAllocated + currentVal);
                                                                                const recommendVal = Math.min(debt, maxCanAdd);

                                                                                if (recommendVal > 0 && currentVal !== recommendVal) {
                                                                                    return (
                                                                                        <div className="flex justify-end mt-1.5">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => handleAllocationChange(inv.id, recommendVal, debt)}
                                                                                                className="text-[11px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-2 py-0.5 rounded shadow-sm transition-colors active:scale-95"
                                                                                                title="Điền tối đa số tiền còn lại có thể phân bổ"
                                                                                            >
                                                                                                Điền {formatMoney(recommendVal)}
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
                                                            <td colSpan={2} className="p-3 text-right font-semibold text-gray-700">Tổng Phân Bổ:</td>
                                                            <td className="p-3 text-right font-bold text-red-600">
                                                                {formatMoney(customerInvoices.reduce((s: number, b: any) => s + (b.totalAmount - b.paidAmount), 0))}
                                                            </td>
                                                            <td className={`p-3 text-right font-bold text-lg pr-4 ${totalAllocated > formData.amount ? 'text-red-600' : 'text-green-600'}`}>
                                                                {formatMoney(totalAllocated)}
                                                                <span className="block text-xs font-normal text-gray-500 mt-1">
                                                                    / Tiền thu: {formatMoney(formData.amount)}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                            {totalAllocated > formData.amount && (
                                                <p className="text-red-500 text-sm mt-2 text-right">Lỗi: Tiền phân bổ đang lớn hơn Tổng tiền nhận được.</p>
                                            )}
                                        </div>
                                    )}
                                </form>
            </Modal>

            {/* Generic Action Modal */}
            <Modal
                isOpen={!!actionModal?.isOpen}
                onClose={() => !isActioning && setActionModal(null)}
                title={actionModal?.title || 'Xác nhận'}
                maxWidth="max-w-md"
                footer={
                    actionModal && (
                        <div className="flex justify-end gap-2.5">
                            <button type="button" onClick={() => setActionModal(null)} disabled={isActioning} className="h-9 px-4 text-xs font-semibold border border-slate-300 text-slate-700 bg-white rounded-xl hover:bg-slate-50 transition-colors cursor-pointer">Hủy bỏ</button>
                            <button
                                type="button"
                                className={`h-9 px-4 text-xs font-semibold text-white min-w-[104px] rounded-xl shadow-xs inline-flex justify-center items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                                    actionModal.title?.toLowerCase().includes('hủy') || actionModal.title?.toLowerCase().includes('xóa')
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : 'bg-emerald-600 hover:bg-emerald-700'
                                }`}
                                onClick={async () => {
                                    setIsActioning(true);
                                    try {
                                        await actionModal.action();
                                        setActionModal(null);
                                    } finally {
                                        setIsActioning(false);
                                    }
                                }}
                                disabled={isActioning}
                            >
                                {isActioning ? (
                                    <>
                                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        <span>Đang xử lý...</span>
                                    </>
                                ) : 'Xác nhận'}
                            </button>
                        </div>
                    )
                }
            >
                {actionModal && (
                    <div className="text-[13px] text-slate-600 leading-relaxed">
                        {actionModal.message}
                    </div>
                )}
            </Modal>
            <PaymentQuickViewDrawer
                isOpen={!!viewingPayment}
                onClose={() => setViewingPayment(null)}
                payment={viewingPayment}
                mode="RECEIPT"
            />
        </div >
    );
}

export default SalesPaymentClient;
