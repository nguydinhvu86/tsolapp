'use client';
import { confirmModal } from '@/app/components/providers/ConfirmProvider';

import { toast } from '@/app/components/providers/ToastProvider';
import { formatDate } from '@/lib/utils/formatters';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft, Building, Phone, Mail, FileText,
    ShoppingCart, FileDown, Wallet, DollarSign,
    CheckSquare, MapPin, Search, Edit2, FileSpreadsheet, Users, AlertCircle, ArrowUpDown, ArrowUp, ArrowDown, CheckCircle, XCircle,
    Sparkles, Loader2, Building2, CreditCard, CheckCircle2, Globe, Plus, ShieldCheck, Truck, Receipt, TrendingUp, StickyNote, Eye, Scale, AlertTriangle
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { TaskPanel } from '@/app/components/tasks/TaskPanel';
import { updateSupplier, approvePurchaseBill, cancelPurchaseBill, updatePurchaseBillTags, lookupSupplierTaxCode, checkSupplierDuplicate, createSupplierRefund } from '@/app/purchasing/actions';
import { SupplierStatementPanel } from '@/app/components/suppliers/SupplierStatementPanel';
import { SupplierContactsPanel } from '@/app/components/suppliers/SupplierContactsPanel';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { CustomerCallLogsPanel } from '@/app/components/customers/CustomerCallLogsPanel';
import { Modal } from '@/app/components/ui/Modal';
import { PurchaseOrderQuickViewDrawer } from '@/app/purchasing/orders/PurchaseOrderQuickViewDrawer';
import { PurchaseBillQuickViewDrawer } from '@/app/purchasing/bills/PurchaseBillQuickViewDrawer';
import { PaymentQuickViewDrawer } from '@/app/components/shared/PaymentQuickViewDrawer';

import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';

export function SupplierDetailClient({ supplier: initialSupplier, users, tasks, warehouses }: { supplier: any, users: any[], tasks: any[], warehouses?: any[] }) {
    const router = useRouter();
    const [supplier, setSupplier] = useState(initialSupplier);
    const [activeTab, setActiveTab] = useState('orders');
    const [tabSearchQuery, setTabSearchQuery] = useState('');
    const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
    const [refundAmount, setRefundAmount] = useState('');
    const [refundMethod, setRefundMethod] = useState<'BANK_TRANSFER' | 'CASH'>('BANK_TRANSFER');
    const [refundReason, setRefundReason] = useState('');
    const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'date', direction: 'desc' });
    const [activeEditTab, setActiveEditTab] = useState<'general' | 'contact' | 'financial' | 'notes'>('general');
    const [isLookingUpTax, setIsLookingUpTax] = useState(false);
    const [taxLookupMessage, setTaxLookupMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [duplicateWarnings, setDuplicateWarnings] = useState<{ field: string; message: string; duplicateEntity?: any }[]>([]);

    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
    const [selectedBill, setSelectedBill] = useState<any | null>(null);
    const [quickViewOrder, setQuickViewOrder] = useState<any | null>(null);
    const [quickViewBill, setQuickViewBill] = useState<any | null>(null);
    const [quickViewPayment, setQuickViewPayment] = useState<any | null>(null);
    const [approveWarehouseId, setApproveWarehouseId] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editingTagsBillId, setEditingTagsBillId] = useState<string | null>(null);
    const [editingTagsValue, setEditingTagsValue] = useState<string>('');
    const [formData, setFormData] = useState({
        code: supplier?.code || '',
        name: supplier?.name || '',
        shortName: supplier?.shortName || '',
        internationalName: supplier?.internationalName || '',
        contactName: supplier?.contactName || '',
        email: supplier?.email || '',
        phone: supplier?.phone || '',
        address: supplier?.address || '',
        billingAddress: supplier?.billingAddress || '',
        shippingAddress: supplier?.shippingAddress || '',
        taxCode: supplier?.taxCode || '',
        taxStatus: supplier?.taxStatus || '',
        website: supplier?.website || '',
        businessType: supplier?.businessType || '',
        bankAccount: supplier?.bankAccount || '',
        bankName: supplier?.bankName || '',
        bankBranch: supplier?.bankBranch || '',
        paymentTerms: supplier?.paymentTerms || '',
        creditLimit: supplier?.creditLimit || 0,
        notes: supplier?.notes || ''
    });

    React.useEffect(() => {
        if (!isEditModalOpen) {
            setDuplicateWarnings([]);
            return;
        }
        const timer = setTimeout(async () => {
            if (!formData.taxCode?.trim() && !formData.email?.trim() && !formData.phone?.trim() && !formData.code?.trim()) {
                setDuplicateWarnings([]);
                return;
            }
            try {
                const res = await checkSupplierDuplicate({
                    code: formData.code,
                    taxCode: formData.taxCode,
                    email: formData.email,
                    phone: formData.phone
                }, supplier?.id);
                if (res.hasDuplicate) {
                    setDuplicateWarnings(res.duplicates);
                } else {
                    setDuplicateWarnings([]);
                }
            } catch (e) {
                // ignore
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [formData.taxCode, formData.email, formData.phone, formData.code, isEditModalOpen, supplier?.id]);

    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'desc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setSortConfig({ key, direction });
    };

    const validBills = React.useMemo(() => supplier?.bills ? supplier.bills.filter((b: any) => !['DRAFT', 'CANCELLED'].includes(b.status)) : [], [supplier?.bills]);
    
    const sortedBills = React.useMemo(() => {
        let sortableBills = [...(supplier?.bills || [])];
        if (sortConfig !== null) {
            sortableBills.sort((a: any, b: any) => {
                if (sortConfig.key === 'status') {
                    const valA = a.status || '';
                    const valB = b.status || '';
                    if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
                    if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
                    return 0;
                } else if (sortConfig.key === 'date') {
                    const dateA = new Date(a.date || a.createdAt).getTime();
                    const dateB = new Date(b.date || b.createdAt).getTime();
                    if (dateA < dateB) return sortConfig.direction === 'asc' ? -1 : 1;
                    if (dateA > dateB) return sortConfig.direction === 'asc' ? 1 : -1;
                    return 0;
                }
                return 0;
            });
        }
        return sortableBills;
    }, [supplier?.bills, sortConfig]);
    const exactPurchases = React.useMemo(() => validBills.reduce((acc: number, bill: any) => acc + (bill.totalAmount || 0), 0), [validBills]);
    const exactPayments = React.useMemo(() => (supplier?.payments || []).filter((pay: any) => pay?.status !== 'CANCELLED').reduce((acc: number, pay: any) => acc + (pay.amount || 0), 0), [supplier?.payments]);
    const exactRefunds = React.useMemo(() => (supplier?.cashTransactions || []).reduce((acc: number, c: any) => acc + (c?.amount || 0), 0), [supplier?.cashTransactions]);
    const rawComputedDebt = Math.round((exactPurchases - exactPayments + exactRefunds) * 100) / 100;
    const computedDebt = Math.abs(rawComputedDebt) < 0.01 ? 0 : rawComputedDebt;

    const handleOpenRefundModal = () => {
        setRefundAmount(String(Math.abs(computedDebt)));
        setRefundMethod('BANK_TRANSFER');
        setRefundReason(`Thu hồi tiền trả thừa / hoàn tiền từ NCC ${supplier.name}`);
        setIsRefundModalOpen(true);
    };

    const handleSubmitRefund = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = parseFloat(refundAmount);
        if (!amt || isNaN(amt) || amt <= 0) {
            toast.error('Vui lòng nhập số tiền thu lại hợp lệ (> 0)');
            return;
        }
        setIsSubmittingRefund(true);
        try {
            const res = await createSupplierRefund({
                supplierId: supplier.id,
                amount: amt,
                paymentMethod: refundMethod,
                reason: refundReason,
            });
            if (res?.success && res.data) {
                setSupplier((prev: any) => ({
                    ...prev,
                    cashTransactions: [res.data, ...(prev.cashTransactions || [])],
                }));
                toast.success(`Đã lập phiếu thu ${res.data.code} (${formatMoney(amt)}) từ nhà cung cấp!`);
                setIsRefundModalOpen(false);
                router.refresh();
            }
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi lập phiếu thu lại từ nhà cung cấp');
        } finally {
            setIsSubmittingRefund(false);
        }
    };
    const unpaidBillsCount = React.useMemo(() => validBills.filter((b: any) => !['PAID', 'CANCELLED', 'DRAFT'].includes(b.status)).length, [validBills]);

    const filteredOrders = React.useMemo(() => {
        const list = supplier?.orders || [];
        if (!tabSearchQuery.trim()) return list;
        const q = tabSearchQuery.toLowerCase();
        return list.filter((o: any) => o.code?.toLowerCase().includes(q) || o.status?.toLowerCase().includes(q) || o.notes?.toLowerCase().includes(q));
    }, [supplier?.orders, tabSearchQuery]);

    const filteredBills = React.useMemo(() => {
        if (!tabSearchQuery.trim()) return sortedBills;
        const q = tabSearchQuery.toLowerCase();
        return sortedBills.filter((b: any) => b.code?.toLowerCase().includes(q) || b.supplierInvoice?.toLowerCase().includes(q) || b.tags?.toLowerCase().includes(q) || b.status?.toLowerCase().includes(q));
    }, [sortedBills, tabSearchQuery]);

    const filteredInvoices = React.useMemo(() => {
        const list = supplier?.invoices || [];
        if (!tabSearchQuery.trim()) return list;
        const q = tabSearchQuery.toLowerCase();
        return list.filter((inv: any) => inv.invoiceNumber?.toLowerCase().includes(q) || inv.status?.toLowerCase().includes(q));
    }, [supplier?.invoices, tabSearchQuery]);

    const filteredPayments = React.useMemo(() => {
        const list = supplier?.payments || [];
        if (!tabSearchQuery.trim()) return list;
        const q = tabSearchQuery.toLowerCase();
        return list.filter((p: any) => p.code?.toLowerCase().includes(q) || p.reference?.toLowerCase().includes(q) || p.status?.toLowerCase().includes(q));
    }, [supplier?.payments, tabSearchQuery]);

    const ordersPag = usePagination(filteredOrders, 15, { scrollToTop: false });
    const billsPag = usePagination(filteredBills, 15, { scrollToTop: false });
    const invoicesPag = usePagination(filteredInvoices, 15, { scrollToTop: false });
    const paymentsPag = usePagination(filteredPayments, 15, { scrollToTop: false });

    React.useEffect(() => {
        ordersPag.setCurrentPage(1);
        billsPag.setCurrentPage(1);
        invoicesPag.setCurrentPage(1);
        paymentsPag.setCurrentPage(1);
    }, [tabSearchQuery, activeTab]);

    const handleTaxLookup = async () => {
        if (!formData.taxCode?.trim()) {
            setTaxLookupMessage({ type: 'error', text: 'Vui lòng nhập Mã số thuế để tra cứu.' });
            return;
        }

        setIsLookingUpTax(true);
        setTaxLookupMessage(null);

        try {
            const res = await lookupSupplierTaxCode(formData.taxCode.trim());
            if (res.success && res.data) {
                const { name, shortName, internationalName, address, status, id } = res.data;
                setFormData(prev => ({
                    ...prev,
                    taxCode: id || prev.taxCode,
                    name: name || prev.name,
                    shortName: shortName || prev.shortName,
                    internationalName: internationalName || prev.internationalName,
                    address: address || prev.address,
                    billingAddress: prev.billingAddress || address || '',
                    taxStatus: status || 'NNT đang hoạt động'
                }));
                setTaxLookupMessage({
                    type: 'success',
                    text: `Đã tìm thấy: ${name}${status ? ` (${status})` : ''}`
                });
            } else {
                setTaxLookupMessage({
                    type: 'error',
                    text: res.message || 'Không tìm thấy thông tin doanh nghiệp với MST này.'
                });
            }
        } catch (error: any) {
            setTaxLookupMessage({
                type: 'error',
                text: error.message || 'Lỗi khi tra cứu mã số thuế.'
            });
        } finally {
            setIsLookingUpTax(false);
        }
    };

    const handleOpenEdit = () => {
        setTaxLookupMessage(null);
        setActiveEditTab('general');
        setFormData({
            code: supplier.code || '',
            name: supplier.name || '',
            shortName: supplier.shortName || '',
            internationalName: supplier.internationalName || '',
            contactName: supplier.contactName || '',
            email: supplier.email || '',
            phone: supplier.phone || '',
            address: supplier.address || '',
            billingAddress: supplier.billingAddress || '',
            shippingAddress: supplier.shippingAddress || '',
            taxCode: supplier.taxCode || '',
            taxStatus: supplier.taxStatus || '',
            website: supplier.website || '',
            businessType: supplier.businessType || '',
            bankAccount: supplier.bankAccount || '',
            bankName: supplier.bankName || '',
            bankBranch: supplier.bankBranch || '',
            paymentTerms: supplier.paymentTerms || '',
            creditLimit: supplier.creditLimit || 0,
            notes: supplier.notes || ''
        });
        setIsEditModalOpen(true);
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (duplicateWarnings.length > 0) {
            toast.error(`CẢNH BÁO TRÙNG LẶP DỮ LIỆU:\n\n${duplicateWarnings.map(w => `• ${w.message}`).join('\n')}\n\nVui lòng kiểm tra lại trước khi lưu.`);
            return;
        }
        setIsSubmitting(true);
        try {
            const updated = await updateSupplier(supplier.id, formData);
            setSupplier({ ...supplier, ...updated });
            setIsEditModalOpen(false);
        } catch (error: any) {
            console.error(error);
            toast.error(error?.message || "Có lỗi xảy ra khi cập nhật!");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleApprove = async () => {
        if (!approveWarehouseId) {
            toast.warning('Vui lòng chọn kho để nhập hàng hóa!');
            return;
        }
        setIsSubmitting(true);
        try {
            const updated = await approvePurchaseBill(selectedBill.id, approveWarehouseId);
            const updatedBills = supplier.bills.map((b: any) => b.id === updated.id ? { ...b, status: updated.status } : b);
            setSupplier({ ...supplier, bills: updatedBills });
            setIsApproveModalOpen(false);
            toast.success('Duyệt hóa đơn thành công!');
        } catch (error: any) {
            console.error(error);
            toast.error(error.message || 'Lỗi khi duyệt hóa đơn!');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = async (id: string, code: string) => {
        if (await confirmModal(`Bạn có chắc muốn hủy hóa đơn ${code} không?`)) {
            setIsSubmitting(true);
            try {
                const updated = await cancelPurchaseBill(id);
                const updatedBills = supplier.bills.map((b: any) => b.id === updated.id ? { ...b, status: updated.status, notes: updated.notes } : b);
                setSupplier({ ...supplier, bills: updatedBills });
            } catch (error: any) {
                toast.error(error.message || 'Lỗi khi hủy hóa đơn!');
            } finally {
                setIsSubmitting(false);
            }
        }
    };

    const handleUpdateTags = async (billId: string) => {
        setIsSubmitting(true);
        try {
            const updated = await updatePurchaseBillTags(billId, editingTagsValue);
            const updatedBills = supplier.bills.map((b: any) => b.id === updated.id ? { ...b, tags: updated.tags } : b);
            setSupplier({ ...supplier, bills: updatedBills });
            setEditingTagsBillId(null);
        } catch (error: any) {
            toast.error(error.message || 'Lỗi khi cập nhật thẻ quản lý!');
        } finally {
            setIsSubmitting(false);
        }
    };

    const formatMoney = (amount: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(Math.round(amount || 0));
    };

    const tabs = [
        { id: 'orders', label: 'Đơn Đặt Hàng', count: supplier.orders?.length || 0, icon: <ShoppingCart size={15} /> },
        { id: 'bills', label: 'Hóa Đơn Mua', count: supplier.bills?.filter((b: any) => ['DRAFT', 'APPROVED', 'PARTIAL_PAID'].includes(b.status)).length || 0, icon: <FileDown size={15} /> },
        { id: 'invoices', label: 'Hóa Đơn VAT', count: supplier.invoices?.length || 0, icon: <FileText size={15} /> },
        { id: 'payments', label: 'Thanh Toán', count: supplier.payments?.length || 0, icon: <Wallet size={15} /> },
        { id: 'contacts', label: 'Người Liên Hệ', count: supplier.contacts?.length || 0, icon: <Users size={15} /> },
        { id: 'debt', label: 'Tổng Công Nợ', count: null, icon: <DollarSign size={15} /> },
        { id: 'statement', label: 'Sao Kê Công Nợ', count: '-', icon: <FileSpreadsheet size={15} /> },
        { id: 'calllogs', label: 'Gọi Điện (PBX)', count: supplier.callLogs?.length || 0, icon: <Phone size={15} /> },
    ];

    return (
        <div className="p-4 md:p-6 max-w-full mx-auto bg-slate-50 min-h-[calc(100vh-64px)]">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-3">
                    <button onClick={() => router.push('/suppliers')} className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all flex items-center justify-center shadow-xs cursor-pointer">
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                        <h1 className="text-lg font-bold m-0 text-slate-900 tracking-tight leading-tight">Chi tiết Nhà cung cấp</h1>
                        <p className="text-slate-500 mt-0.5 text-xs">Quản lý hồ sơ NCC, công nợ và chuỗi hóa đơn mua.</p>
                    </div>
                </div>
                <button onClick={handleOpenEdit} className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold text-xs shadow-xs cursor-pointer sm:w-auto w-full h-[34px]">
                    <Edit2 size={14} /> Chỉnh sửa
                </button>
            </div>

            <div className="flex flex-col xl:flex-row gap-6 items-start w-full">
                {/* Left Column */}
                <div className="flex flex-col gap-6 flex-1 min-w-0 w-full">
                    {/* Top Info Card (Executive Supplier Profile) */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                        {/* Identity Banner */}
                        <div className="p-4 sm:px-6 sm:py-5 bg-gradient-to-r from-slate-50/90 via-white to-indigo-50/30 border-b border-slate-200/80">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                        <Building2 size={24} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                            <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-md border border-indigo-200/90">
                                                {supplier.code}
                                            </span>
                                            {supplier.taxStatus && (
                                                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                                                    supplier.taxStatus.toLowerCase().includes('hoạt động')
                                                        ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80'
                                                        : 'bg-amber-50 text-amber-700 border-amber-200/80'
                                                }`}>
                                                    <ShieldCheck size={12} />
                                                    {supplier.taxStatus}
                                                </span>
                                            )}
                                            {supplier.businessType && (
                                                <span className="text-[11px] font-medium px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-md border border-slate-200/80">
                                                    {supplier.businessType}
                                                </span>
                                            )}
                                        </div>

                                        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight break-words leading-snug m-0" title={supplier.name}>
                                            {supplier.name}
                                        </h2>

                                        {(supplier.shortName || supplier.internationalName || supplier.website) && (
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                                                {supplier.shortName && (
                                                    <span>
                                                        Tên viết tắt: <strong className="text-slate-700 font-semibold">{supplier.shortName}</strong>
                                                    </span>
                                                )}
                                                {supplier.internationalName && (
                                                    <span>
                                                        Tên quốc tế: <strong className="text-slate-700 font-medium">{supplier.internationalName}</strong>
                                                    </span>
                                                )}
                                                {supplier.website && (
                                                    <a
                                                        href={supplier.website.startsWith('http') ? supplier.website : `https://${supplier.website}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 hover:underline font-medium"
                                                    >
                                                        <Globe size={12} />
                                                        <span>{supplier.website}</span>
                                                    </a>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Body: 4 Financial KPI Cards + 3 Balanced Profile Columns */}
                        <div className="p-4 sm:px-6 sm:py-5 space-y-4">
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="m-0 text-[10px] font-bold uppercase tracking-wider text-slate-500">Tổng Giá Trị Mua</p>
                                        <p className="m-0 text-sm sm:text-base font-bold font-mono text-slate-900 mt-0.5 truncate">{formatMoney(exactPurchases)}</p>
                                        <p className="m-0 text-[11px] text-slate-500 mt-0.5">{validBills.length} hóa đơn hợp lệ</p>
                                    </div>
                                    <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-indigo-600 shrink-0 shadow-2xs">
                                        <TrendingUp size={16} />
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-emerald-50/40 border border-emerald-200/70 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="m-0 text-[10px] font-bold uppercase tracking-wider text-emerald-700">Đã Thanh Toán</p>
                                        <p className="m-0 text-sm sm:text-base font-bold font-mono text-emerald-700 mt-0.5 truncate">{formatMoney(exactPayments)}</p>
                                        <p className="m-0 text-[11px] text-emerald-600 mt-0.5">
                                            {exactPurchases > 0 ? `Đạt ${Math.min(100, Math.round((exactPayments / exactPurchases) * 100))}% giá trị` : 'Chưa phát sinh HĐ'}
                                        </p>
                                    </div>
                                    <div className="w-9 h-9 rounded-xl bg-white border border-emerald-200/80 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs">
                                        <CheckCircle2 size={16} />
                                    </div>
                                </div>

                                <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                    computedDebt > 0
                                        ? 'bg-rose-50/60 border-rose-200/90'
                                        : computedDebt < 0
                                            ? 'bg-blue-50/70 border-blue-200/90'
                                            : 'bg-emerald-50/40 border-emerald-200/70'
                                }`}>
                                    <div className="min-w-0 flex-1">
                                        <p className={`m-0 text-[10px] font-bold uppercase tracking-wider ${
                                            computedDebt > 0 ? 'text-rose-600' : computedDebt < 0 ? 'text-blue-700' : 'text-emerald-700'
                                        }`}>
                                            {computedDebt > 0 ? 'Mình Nợ NCC' : computedDebt < 0 ? 'NCC Đang Nợ Mình' : 'Công Nợ Hiện Tại'}
                                        </p>
                                        <p className={`m-0 text-sm sm:text-base font-bold font-mono mt-0.5 truncate ${
                                            computedDebt > 0 ? 'text-rose-600' : computedDebt < 0 ? 'text-blue-700' : 'text-emerald-700'
                                        }`}>
                                            {formatMoney(Math.abs(computedDebt))}
                                        </p>
                                        {computedDebt < 0 ? (
                                            <button
                                                type="button"
                                                onClick={handleOpenRefundModal}
                                                className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                            >
                                                <DollarSign size={11} /> Thu lại để về 0 ₫
                                            </button>
                                        ) : (
                                            <p className={`m-0 text-[11px] mt-0.5 truncate ${
                                                Number(supplier.creditLimit) > 0 && computedDebt > Number(supplier.creditLimit)
                                                    ? 'text-rose-700 font-semibold'
                                                    : 'text-slate-500'
                                            }`}>
                                                {computedDebt === 0
                                                    ? 'Đã tất toán công nợ'
                                                    : Number(supplier.creditLimit) > 0
                                                        ? `Hạn mức: ${formatMoney(supplier.creditLimit)}`
                                                        : `${unpaidBillsCount} HĐ chưa tất toán`}
                                            </p>
                                        )}
                                    </div>
                                    <div className={`w-9 h-9 rounded-xl bg-white border flex items-center justify-center shrink-0 shadow-2xs ${
                                        computedDebt > 0 ? 'border-rose-200 text-rose-600' : computedDebt < 0 ? 'border-blue-200 text-blue-600' : 'border-emerald-200 text-emerald-600'
                                    }`}>
                                        <Receipt size={16} />
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-blue-50/40 border border-blue-200/70 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="m-0 text-[10px] font-bold uppercase tracking-wider text-blue-700">Chuỗi Chứng Từ</p>
                                        <p className="m-0 text-sm sm:text-base font-bold font-mono text-blue-800 mt-0.5 truncate">
                                            {supplier.orders?.length || 0} ĐH • {supplier.invoices?.length || 0} VAT
                                        </p>
                                        <p className="m-0 text-[11px] text-blue-600 mt-0.5">{supplier.payments?.length || 0} phiếu chi thanh toán</p>
                                    </div>
                                    <div className="w-9 h-9 rounded-xl bg-white border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                                        <ShoppingCart size={16} />
                                    </div>
                                </div>
                            </div>

                            {/* 3-Column Balanced Profile Info */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                                {/* Col 1: Pháp lý & Liên hệ */}
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                        <Building2 size={14} className="text-indigo-600 shrink-0" />
                                        <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Pháp Lý &amp; Liên Hệ</h3>
                                    </div>
                                    <div className="space-y-2 text-xs">
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Mã số thuế</span>
                                            <span className="font-mono font-semibold text-slate-800 text-right break-all">{supplier.taxCode || 'Chưa cập nhật'}</span>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Người đại diện</span>
                                            <span className="font-semibold text-slate-800 text-right break-words">{supplier.contactName || 'Chưa cập nhật'}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Số điện thoại</span>
                                            <div className="flex items-center gap-1.5 justify-end">
                                                <span className="font-mono font-semibold text-slate-800">{supplier.phone || 'Chưa cập nhật'}</span>
                                                {supplier.phone && <ClickToCallButton phoneNumber={supplier.phone} />}
                                            </div>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Email</span>
                                            {supplier.email ? (
                                                <a href={`mailto:${supplier.email}`} className="font-semibold text-blue-600 hover:underline text-right break-all">
                                                    {supplier.email}
                                                </a>
                                            ) : (
                                                <span className="text-slate-400 italic text-right">Chưa cập nhật</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Col 2: Địa chỉ giao dịch */}
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                        <MapPin size={14} className="text-blue-600 shrink-0" />
                                        <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Địa Chỉ Giao Dịch</h3>
                                    </div>
                                    <div className="space-y-2.5 text-xs">
                                        <div>
                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Trụ sở chính</span>
                                            <p className="m-0 mt-0.5 font-medium text-slate-800 leading-relaxed break-words">
                                                {supplier.address || <span className="text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-200/50">
                                            <div>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Địa chỉ hóa đơn</span>
                                                <p className="m-0 mt-0.5 font-medium text-slate-700 break-words">
                                                    {supplier.billingAddress || <span className="text-slate-400 italic font-normal">Theo trụ sở</span>}
                                                </p>
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                                    <Truck size={11} className="text-slate-400" /> Kho / Giao hàng
                                                </span>
                                                <p className="m-0 mt-0.5 font-medium text-slate-700 break-words">
                                                    {supplier.shippingAddress || <span className="text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Col 3: Ngân hàng & Điều khoản */}
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                        <CreditCard size={14} className="text-emerald-600 shrink-0" />
                                        <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Ngân Hàng &amp; Điều Khoản</h3>
                                    </div>
                                    <div className="space-y-2 text-xs">
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Số tài khoản</span>
                                            <span className="font-mono font-semibold text-slate-800 text-right break-all">
                                                {supplier.bankAccount || <span className="font-sans text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                            </span>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Ngân hàng</span>
                                            <span className="font-medium text-slate-800 text-right break-words">
                                                {supplier.bankName
                                                    ? `${supplier.bankName}${supplier.bankBranch ? ` - ${supplier.bankBranch}` : ''}`
                                                    : <span className="text-slate-400 italic">Chưa cập nhật</span>}
                                            </span>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Điều khoản TT</span>
                                            <span className="font-medium text-slate-800 text-right break-words">
                                                {supplier.paymentTerms || <span className="text-slate-400 italic">Chưa thiết lập</span>}
                                            </span>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-slate-500 shrink-0">Hạn mức nợ</span>
                                            <span className="font-mono font-semibold text-slate-800 text-right">
                                                {Number(supplier.creditLimit) > 0 ? formatMoney(supplier.creditLimit) : <span className="font-sans text-slate-400 italic font-normal">Không giới hạn</span>}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {supplier.notes && (
                                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900">
                                    <StickyNote size={15} className="text-amber-600 shrink-0 mt-0.5" />
                                    <div className="min-w-0 flex-1">
                                        <span className="font-bold mr-1.5">Ghi chú nội bộ:</span>
                                        <span className="whitespace-pre-wrap break-words">{supplier.notes}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Tabs area */}
                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden w-full shadow-xs">
                        <div className="flex border-b border-slate-200 overflow-x-auto px-2 hide-scrollbar bg-slate-50/50">
                            {tabs.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`flex gap-2 items-center px-4 py-3 border-none bg-transparent cursor-pointer text-xs sm:text-sm whitespace-nowrap transition-all relative font-medium
                                            ${isActive ? 'font-semibold text-emerald-700 border-b-2 border-emerald-600 bg-white' : 'text-slate-600 border-b-2 border-transparent hover:text-slate-900'}`}
                                    >
                                        <span className={isActive ? 'text-emerald-600' : 'text-slate-400'}>{tab.icon}</span>
                                        {tab.label}
                                        {tab.count !== null && (
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold
                                                ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Tab Content Header */}
                        <div className="p-4 md:p-5 flex flex-col sm:flex-row sm:justify-between items-start sm:items-center gap-3 border-b border-slate-100 bg-white">
                            <div>
                                <h3 className="text-sm font-bold text-slate-800 m-0">{activeTab === 'statement' ? 'Sao Kê Công Nợ Nhà Cung Cấp' : 'Danh sách hồ sơ'}</h3>
                                <p className="text-xs text-slate-500 m-0 mt-0.5">{activeTab === 'statement' ? 'Bảng đối chiếu công nợ chi tiết, hóa đơn mua hàng và phiếu chi theo kỳ.' : 'Lịch sử đơn hàng, hóa đơn và phiếu chi nhà cung cấp.'}</p>
                            </div>
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                {activeTab === 'orders' && (
                                    <Link href={`/purchasing/orders?supplierId=${supplier.id}`}>
                                        <button type="button" className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap w-full sm:w-auto">
                                            <Plus size={14} strokeWidth={2.5} /> <span>Tạo Đơn Hàng</span>
                                        </button>
                                    </Link>
                                )}
                                {activeTab === 'bills' && (
                                    <Link href={`/purchasing/bills?supplierId=${supplier.id}`}>
                                        <button type="button" className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap w-full sm:w-auto">
                                            <Plus size={14} strokeWidth={2.5} /> <span>Tạo Hóa Đơn</span>
                                        </button>
                                    </Link>
                                )}
                                {activeTab === 'payments' && (
                                    <Link href={`/purchasing/payments?supplierId=${supplier.id}`}>
                                        <button type="button" className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap w-full sm:w-auto">
                                            <Plus size={14} strokeWidth={2.5} /> <span>Tạo Phiếu Chi</span>
                                        </button>
                                    </Link>
                                )}
                            </div>
                        </div>

                        {/* Tab Search Bar for Document Tabs */}
                        {['orders', 'bills', 'invoices', 'payments'].includes(activeTab) && (
                            <div className="px-4 md:px-5 pt-3.5 pb-1 bg-white">
                                <div className="relative max-w-md">
                                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        placeholder="Tìm kiếm theo mã, số hóa đơn, trạng thái hoặc thẻ..."
                                        value={tabSearchQuery}
                                        onChange={(e) => setTabSearchQuery(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 bg-slate-50/70 rounded-xl border border-slate-200/90 outline-none text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                                    />
                                </div>
                            </div>
                        )}

                        {/* Tab Content Grid */}
                        <div className="p-4 md:p-5 overflow-x-auto w-full">
                            {activeTab === 'orders' && (<>
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
                                    <thead style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                                        <tr>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Mã HS</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Tiêu đề</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Trạng thái</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Ngày tạo</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {ordersPag.paginatedItems.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>Không có dữ liệu.</td></tr>}
                                        {ordersPag.paginatedItems.map((order: any) => (
                                            <tr key={order.id} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100">
                                                <td className="py-3 font-semibold">
                                                    <button type="button" onClick={() => setQuickViewOrder({ ...order, supplier })} className="hover:text-emerald-600 font-mono transition-colors text-slate-700 cursor-pointer text-left">
                                                        {order.code}
                                                    </button>
                                                </td>
                                                <td className="py-3 font-medium">
                                                    <button type="button" onClick={() => setQuickViewOrder({ ...order, supplier })} className="hover:text-emerald-600 transition-colors text-slate-900 cursor-pointer text-left">
                                                        Đơn hàng {order.code} - <span className="font-semibold">{formatMoney(order.totalAmount)}</span>
                                                    </button>
                                                </td>
                                                <td className="py-3"><StatusBadge status={order.status} /></td>
                                                <td className="py-3 text-slate-500">{formatDate(order.date)}</td>
                                                <td className="py-3 text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setQuickViewOrder({ ...order, supplier })}
                                                            className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-all inline-flex items-center justify-center border border-emerald-200 cursor-pointer"
                                                            title="Xem nhanh"
                                                        >
                                                            <Eye size={14} />
                                                        </button>
                                                        <Link href={`/purchasing/orders/${order.id}`} className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all inline-flex items-center justify-center border border-slate-200" title="Chi tiết">
                                                            <FileText size={14} />
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="mt-3"><Pagination {...ordersPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} /></div>
                                </>
                            )}

                            {activeTab === 'bills' && (<>
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8125rem' }}>
                                    <thead style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                                        <tr>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Mã HS</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Tiêu đề</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600, cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort('status')}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                    Trạng thái
                                                    {sortConfig?.key === 'status' ? (sortConfig.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowUpDown size={13} className="text-slate-300" />}
                                                </div>
                                            </th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Thẻ Quản Lý</th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600, cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort('date')}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                    Ngày tạo
                                                    {sortConfig?.key === 'date' ? (sortConfig.direction === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowUpDown size={13} className="text-slate-300" />}
                                                </div>
                                            </th>
                                            <th style={{ padding: '0.75rem 0', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {billsPag.paginatedItems.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>Không có dữ liệu.</td></tr>}
                                        {billsPag.paginatedItems.map((bill: any) => (
                                            <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors" style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                <td style={{ padding: '0.875rem 0', fontWeight: 600 }}>
                                                    <button type="button" onClick={() => setQuickViewBill({ ...bill, supplier })} className="hover:text-emerald-600 font-mono transition-colors text-slate-700 cursor-pointer text-left">{bill.code}</button>
                                                </td>
                                                <td style={{ padding: '0.875rem 0', fontWeight: 500 }}>
                                                    <button type="button" onClick={() => setQuickViewBill({ ...bill, supplier })} className="hover:text-emerald-600 transition-colors text-slate-900 cursor-pointer text-left">Hóa đơn {bill.supplierInvoice || bill.code} - <span className="font-semibold">{formatMoney(bill.totalAmount)}</span></button>
                                                </td>
                                                <td style={{ padding: '0.875rem 0' }}><StatusBadge status={bill.status} /></td>
                                                <td style={{ padding: '1rem 0' }}>
                                                    {editingTagsBillId === bill.id ? (
                                                        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                                                            <input
                                                                type="text"
                                                                className="input"
                                                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', height: 'auto', minHeight: 'unset', width: '140px' }}
                                                                value={editingTagsValue}
                                                                onChange={(e) => setEditingTagsValue(e.target.value)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') handleUpdateTags(bill.id);
                                                                    if (e.key === 'Escape') setEditingTagsBillId(null);
                                                                }}
                                                                autoFocus
                                                                placeholder="Thẻ 1, Thẻ 2..."
                                                            />
                                                            <button onClick={() => handleUpdateTags(bill.id)} style={{ border: 'none', background: '#dcfce7', color: '#16a34a', padding: '0.25rem', borderRadius: '0.25rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title="Lưu"><CheckCircle size={14} /></button>
                                                            <button onClick={() => setEditingTagsBillId(null)} style={{ border: 'none', background: '#fee2e2', color: '#dc2626', padding: '0.25rem', borderRadius: '0.25rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title="Hủy"><XCircle size={14} /></button>
                                                        </div>
                                                    ) : (
                                                        <div 
                                                            style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', cursor: 'pointer', minHeight: '24px', alignItems: 'center' }}
                                                            onClick={() => { setEditingTagsBillId(bill.id); setEditingTagsValue(bill.tags || ''); }}
                                                            title="Nhấn để sửa thẻ quản lý"
                                                        >
                                                            {bill.tags ? (
                                                                <TagDisplay tagsString={bill.tags} />
                                                            ) : (
                                                                <span style={{ color: '#9ca3af', fontSize: '0.75rem', border: '1px dashed #d1d5db', padding: '0.125rem 0.5rem', borderRadius: '0.25rem', transition: 'all 0.2s' }} className="hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50">+ Thêm thẻ</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '1rem 0', color: '#4b5563' }}>{formatDate(bill.date)}</td>
                                                <td style={{ padding: '1rem 0', textAlign: 'right' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setQuickViewBill({ ...bill, supplier })}
                                                            className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                                                            title="Xem nhanh Hóa đơn mua"
                                                        >
                                                            <Eye size={15} />
                                                        </button>
                                                        <Link href={`/purchasing/bills/${bill.id}`} style={{ display: 'inline-flex', border: 'none', background: '#e0e7ff', color: '#4f46e5', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer' }} title="Xem chi tiết">
                                                            <FileText size={16} />
                                                        </Link>
                                                        {bill.status === 'DRAFT' && (
                                                            <button
                                                                onClick={() => { setSelectedBill(bill); setIsApproveModalOpen(true); }}
                                                                style={{ display: 'inline-flex', border: 'none', background: '#dcfce7', color: '#16a34a', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', fontWeight: 600 }}
                                                                title="Duyệt Nợ"
                                                            >
                                                                <CheckCircle size={16} /> Duyệt Nợ
                                                            </button>
                                                        )}
                                                        {bill.status === 'APPROVED' && (
                                                            <button
                                                                onClick={() => handleCancel(bill.id, bill.supplierInvoice || bill.code)}
                                                                style={{ display: 'inline-flex', border: 'none', background: '#ffedd5', color: '#ea580c', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer' }}
                                                                title="Hủy Hóa Đơn"
                                                            >
                                                                <XCircle size={16} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="mt-3"><Pagination {...billsPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} /></div>
                                </>
                            )}

                            {activeTab === 'invoices' && (<>
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
                                    <thead style={{ borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                                        <tr>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Ngày Xuất</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Số Hóa Đơn</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Tổng Tiền</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Trạng Thái</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {invoicesPag.paginatedItems.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '2rem', color: '#9ca3af' }}>Chưa có hóa đơn điện tử nào được đồng bộ.</td></tr>}
                                        {invoicesPag.paginatedItems.map((inv: any) => (
                                            <tr key={inv.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                                <td style={{ padding: '1rem 0', color: '#4b5563' }}>{inv.issueDate ? formatDate(inv.issueDate) : 'N/A'}</td>
                                                <td style={{ padding: '1rem 0', fontWeight: 500, color: '#4f46e5' }}>{inv.invoiceNumber}</td>
                                                <td style={{ padding: '1rem 0', fontWeight: 600 }}>
                                                    <div style={{ marginBottom: '0.25rem' }}>{formatMoney(inv.totalAmount)}</div>
                                                    {inv.items?.some((i: any) => i.unitPriceDiscrepancy > 0) && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: '#fef2f2', color: '#dc2626', padding: '0.125rem 0.375rem', borderRadius: '0.25rem', fontSize: '0.7rem', fontWeight: 500 }} title="Cảnh báo: Giá trên hóa đơn điện tử cao hơn so với Đơn đặt hàng đã duyệt!">
                                                            <AlertCircle size={10} /> Chênh Giá ({inv.items.filter((i:any) => i.unitPriceDiscrepancy > 0).length} SP)
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '1rem 0' }}>
                                                    {inv.status === 'INVENTORY_IMPORTED' ? (
                                                        <span style={{ background: '#dcfce7', color: '#15803d', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontSize: '0.75rem' }}>Đã Nhập Kho</span>
                                                    ) : (
                                                        <span style={{ background: '#dbeafe', color: '#1d4ed8', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontSize: '0.75rem' }}>Mới Tải Về</span>
                                                    )}
                                                </td>
                                                <td style={{ padding: '1rem 0', textAlign: 'right', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                                    {inv.status !== 'INVENTORY_IMPORTED' && (
                                                        <button 
                                                            style={{ display: 'inline-block', border: 'none', background: '#e0e7ff', color: '#4f46e5', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                                                            onClick={() => toast.info('Chức năng nhập kho đang cập nhật (Local)')}
                                                        >
                                                            Nhập Kho
                                                        </button>
                                                    )}
                                                    {inv.xmlUrl && (
                                                        <a href={inv.xmlUrl} download style={{ display: 'inline-block', border: 'none', background: '#f1f5f9', color: '#475569', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer', fontSize: '0.75rem', textDecoration: 'none' }}>
                                                            XML
                                                        </a>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className="mt-3"><Pagination {...invoicesPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} /></div>
                                </>
                            )}

                            {activeTab === 'payments' && (<>
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
                                    <thead style={{ borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                                        <tr>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Mã HS</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Tiêu đề</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Trạng Thái</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Thanh Toán</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600 }}>Ngày tạo</th>
                                            <th style={{ padding: '1rem 0', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paymentsPag.paginatedItems.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#9ca3af' }}>Không có dữ liệu.</td></tr>}
                                        {paymentsPag.paginatedItems.map((payment: any) => {
                                            const isCancelled = payment.status === 'CANCELLED';
                                            return (
                                                <tr key={payment.id} style={{ borderBottom: '1px solid #f3f4f6', opacity: isCancelled ? 0.75 : 1 }}>
                                                    <td style={{ padding: '1rem 0', fontWeight: 500 }}>
                                                        <button type="button" onClick={() => setQuickViewPayment({ ...payment, supplier })} className="hover:text-emerald-600 transition-colors text-gray-700 font-mono cursor-pointer text-left">{payment.code}</button>
                                                    </td>
                                                    <td style={{ padding: '1rem 0', fontWeight: 500 }}>
                                                        <button type="button" onClick={() => setQuickViewPayment({ ...payment, supplier })} className="hover:text-emerald-600 transition-colors text-gray-900 cursor-pointer text-left">Phiếu chi {payment.code}</button>
                                                    </td>
                                                    <td style={{ padding: '1rem 0' }}>
                                                        {isCancelled ? (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                                ĐÃ HỦY
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                HOÀN THÀNH
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '1rem 0', fontWeight: 600, color: isCancelled ? '#94a3b8' : '#16a34a', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                                                        {formatMoney(payment.amount)}
                                                    </td>
                                                    <td style={{ padding: '1rem 0', color: '#4b5563' }}>{formatDate(payment.date)}</td>
                                                    <td style={{ padding: '1rem 0', textAlign: 'right' }}>
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setQuickViewPayment({ ...payment, supplier })}
                                                                className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                                                                title="Xem nhanh Phiếu chi"
                                                            >
                                                                <Eye size={15} />
                                                            </button>
                                                            <Link href={`/purchasing/payments/${payment.id}`} style={{ display: 'inline-flex', border: 'none', background: '#e0e7ff', color: '#4f46e5', padding: '0.4rem 0.6rem', borderRadius: '0.25rem', cursor: 'pointer' }} title="Xem chi tiết">
                                                                <FileText size={16} />
                                                            </Link>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                <div className="mt-3"><Pagination {...paymentsPag.paginationProps} pageSizeOptions={[15, 25, 50, 100]} /></div>
                                </>
                            )}

                            {activeTab === 'debt' && (() => {
                                const poTotal = (supplier.orders || []).filter((o: any) => o.status !== 'CANCELLED').reduce((s: number, o: any) => s + (o.totalAmount || 0), 0);
                                const billTotal = validBills.reduce((sum: number, bill: any) => sum + (bill.totalAmount || 0), 0);
                                const vatTotal = (supplier.invoices || []).filter((inv: any) => inv.status !== 'REJECTED').reduce((s: number, inv: any) => s + (inv.totalAmount || 0), 0);
                                const paidTotal = (supplier.payments || []).filter((pay: any) => pay?.status !== 'CANCELLED').reduce((sum: number, pay: any) => sum + (pay.amount || 0), 0);
                                const draftBillsCount = (supplier.bills || []).filter((b: any) => b.status === 'DRAFT').length;
                                const vatDiff = billTotal - vatTotal;
                                const isThreeWayBalanced = Math.abs(vatDiff) <= 1000 && draftBillsCount === 0;
                                return (
                                    <div className="space-y-5 py-2 font-sans">
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl">
                                                <div className="flex items-center gap-2 text-slate-500 mb-1.5 text-xs font-semibold">
                                                    <FileDown size={16} /> <span>Tổng Giá Trị Hóa Đơn</span>
                                                </div>
                                                <span className="block text-xl font-bold font-mono text-slate-900">
                                                    {formatMoney(billTotal)}
                                                </span>
                                            </div>
                                            <div className="p-5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                                                <div className="flex items-center gap-2 text-emerald-700 mb-1.5 text-xs font-semibold">
                                                    <Wallet size={16} /> <span>Tổng Đã Thanh Toán</span>
                                                </div>
                                                <span className="block text-xl font-bold font-mono text-emerald-700">
                                                    {formatMoney(paidTotal)}
                                                </span>
                                            </div>
                                            <div className="p-5 bg-rose-50/70 border border-rose-200 rounded-xl">
                                                <div className="flex items-center gap-2 text-rose-700 mb-1.5 text-xs font-semibold">
                                                    <DollarSign size={16} /> <span>Công Nợ Hiện Tại</span>
                                                </div>
                                                <span className="block text-xl font-bold font-mono text-rose-700">
                                                    {formatMoney(computedDebt)}
                                                </span>
                                            </div>
                                        </div>

                                        {/* 3-Way Matching Panel */}
                                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <Scale size={16} className="text-indigo-600" />
                                                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider m-0">
                                                        Đối chiếu 3 bên Mua hàng (PO ⇄ Hóa đơn mua ⇄ Hóa đơn VAT)
                                                    </h4>
                                                </div>
                                                {isThreeWayBalanced ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                        <CheckCircle2 size={12} /> Khớp đối chiếu VAT
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                                        <AlertTriangle size={12} /> Cần rà soát chênh lệch
                                                    </span>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                                <div className="bg-white rounded-lg border border-slate-200 p-3">
                                                    <div className="text-[11px] text-slate-500">1. Tổng Đơn Mua (PO)</div>
                                                    <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">{formatMoney(poTotal)}</div>
                                                </div>
                                                <div className="bg-white rounded-lg border border-slate-200 p-3">
                                                    <div className="text-[11px] text-slate-500">2. HĐ Mua (Đã duyệt)</div>
                                                    <div className="font-mono font-bold text-emerald-700 text-sm mt-0.5">{formatMoney(billTotal)}</div>
                                                </div>
                                                <div className="bg-white rounded-lg border border-slate-200 p-3">
                                                    <div className="text-[11px] text-slate-500">3. Tổng Hóa Đơn VAT</div>
                                                    <div className="font-mono font-bold text-blue-700 text-sm mt-0.5">{formatMoney(vatTotal)}</div>
                                                </div>
                                                <div className="bg-white rounded-lg border border-slate-200 p-3">
                                                    <div className="text-[11px] text-slate-500">Chênh lệch (HĐ Mua − VAT)</div>
                                                    <div className={`font-mono font-bold text-sm mt-0.5 ${Math.abs(vatDiff) > 1000 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                                        {vatDiff > 0 ? `+${formatMoney(vatDiff)}` : formatMoney(vatDiff)}
                                                    </div>
                                                </div>
                                            </div>

                                            {(draftBillsCount > 0 || Math.abs(vatDiff) > 1000) && (
                                                <div className="text-[11.5px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                                                    {draftBillsCount > 0 && (
                                                        <span>• Hiện có <strong>{draftBillsCount} hóa đơn mua nháp</strong> chưa duyệt nhập kho/công nợ.</span>
                                                    )}
                                                    {Math.abs(vatDiff) > 1000 && (
                                                        <span>• Tổng giá trị Hóa đơn mua ({formatMoney(billTotal)}) đang lệch <strong>{formatMoney(Math.abs(vatDiff))}</strong> so với tổng Hóa đơn VAT đã đồng bộ ({formatMoney(vatTotal)}).</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {activeTab === 'statement' && (
                                <div style={{ paddingTop: '1rem' }}>
                                    <SupplierStatementPanel supplierId={supplier.id} supplierName={supplier.name} />
                                </div>
                            )}

                            {activeTab === 'calllogs' && (
                                <div style={{ paddingTop: '1rem' }}>
                                    <CustomerCallLogsPanel logs={supplier.callLogs || []} pageSizeOptions={[15, 25, 50, 100]} />
                                </div>
                            )}

                            {activeTab === 'contacts' && (
                                <div style={{ paddingTop: '1rem' }}>
                                    <SupplierContactsPanel supplierId={supplier.id} initialContacts={supplier.contacts || []} />
                                </div>
                            )}


                        </div>
                    </div>
                </div>

                {/* Right Column: Tasks Box */}
                <div className="w-full xl:w-[340px] shrink-0 xl:sticky xl:top-4">
                    <TaskPanel initialTasks={tasks} users={users} entityType="SUPPLIER" entityId={supplier.id} />
                </div>
            </div>

            {/* Edit Modal */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                title={
                    <div>
                        <span>Cập Nhật Nhà Cung Cấp</span>
                        <p className="text-[11px] font-normal text-slate-500 mt-0.5 m-0">
                            Tra cứu tự động qua MST hoặc chỉnh sửa các trường chi tiết
                        </p>
                    </div>
                }
                maxWidth="850px"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <button type="button" onClick={() => setIsEditModalOpen(false)} className="h-9 px-4 border border-slate-300 rounded-xl bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors cursor-pointer">Hủy</button>
                        <button type="submit" form="supplierEditForm" disabled={isSubmitting} className="h-9 px-5 rounded-xl bg-primary text-white hover:bg-primary/90 disabled:opacity-70 text-xs font-semibold shadow-xs transition-colors cursor-pointer">
                            {isSubmitting ? 'Đang lưu...' : 'Cập nhật'}
                        </button>
                    </div>
                }
            >

                        {/* Tax Lookup Quick Bar */}
                        <div className="bg-indigo-50/70 border-b border-indigo-100 p-4 sm:px-6">
                            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                                <div className="flex-1 flex items-center bg-white rounded-lg border border-indigo-200 px-3 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400">
                                    <Sparkles className="text-indigo-500 mr-2 shrink-0" size={18} />
                                    <input
                                        type="text"
                                        placeholder="Nhập Mã số thuế để tự động tra cứu..."
                                        value={formData.taxCode || ''}
                                        onChange={e => setFormData({ ...formData, taxCode: e.target.value })}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleTaxLookup(); } }}
                                        className="w-full bg-transparent border-none outline-none text-sm font-medium text-slate-800 placeholder-slate-400"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleTaxLookup}
                                    disabled={isLookingUpTax || !formData.taxCode?.trim()}
                                    className="btn bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 shadow-sm shrink-0 transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isLookingUpTax ? (
                                        <>
                                            <Loader2 className="animate-spin" size={16} />
                                            <span>Đang tra cứu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Search size={16} />
                                            <span>Tra cứu</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {taxLookupMessage && (
                                <div className={`mt-2.5 p-2.5 rounded-lg text-xs font-medium flex items-center gap-2 ${
                                    taxLookupMessage.type === 'success' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                                }`}>
                                    {taxLookupMessage.type === 'success' ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                                    <span>{taxLookupMessage.text}</span>
                                </div>
                            )}

                            {duplicateWarnings.length > 0 && (
                                <div className="mt-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col gap-1.5 shadow-2xs animate-pulse">
                                    <div className="font-bold flex items-center gap-1.5 text-rose-900">
                                        <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                        <span>PHÁT HIỆN TRÙNG LẶP DỮ LIỆU ({duplicateWarnings.length})</span>
                                    </div>
                                    {duplicateWarnings.map((w, idx) => (
                                        <div key={idx} className="text-rose-700 font-medium pl-5">
                                            • {w.message}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Tabs Header */}
                        <div className="flex border-b border-gray-200 px-6 bg-slate-50 gap-2 overflow-x-auto hide-scrollbar">
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('general')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'general' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <Building2 size={16} /> Thông Tin Chung & Thuế
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('contact')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'contact' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <Phone size={16} /> Liên Hệ & Địa Chỉ
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('financial')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'financial' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <CreditCard size={16} /> Tài Chính & Ngân Hàng
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('notes')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'notes' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <FileText size={16} /> Ghi Chú
                            </button>
                        </div>

                        {/* Form Body */}
                        <form id="supplierEditForm" onSubmit={handleEditSubmit} style={{ padding: '1.5rem', overflowY: 'auto', maxHeight: 'calc(92vh - 240px)' }}>
                            {activeEditTab === 'general' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Mã NCC
                                                {duplicateWarnings.some(w => w.field === 'code') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.code}
                                                onChange={e => setFormData({ ...formData, code: e.target.value })}
                                                className={`input w-full font-mono text-sm ${duplicateWarnings.some(w => w.field === 'code') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Mã Số Thuế
                                                {duplicateWarnings.some(w => w.field === 'taxCode') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.taxCode}
                                                onChange={e => setFormData({ ...formData, taxCode: e.target.value })}
                                                className={`input w-full font-mono text-sm ${duplicateWarnings.some(w => w.field === 'taxCode') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Trạng Thái MST</label>
                                            <input
                                                type="text"
                                                value={formData.taxStatus || ''}
                                                onChange={e => setFormData({ ...formData, taxStatus: e.target.value })}
                                                placeholder="NNT đang hoạt động"
                                                className="input w-full text-sm bg-gray-50"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                            Tên Nhà Cung Cấp <span style={{ color: 'var(--danger)' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.name}
                                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                                            className="input w-full font-medium"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Tên Viết Tắt</label>
                                            <input
                                                type="text"
                                                value={formData.shortName || ''}
                                                onChange={e => setFormData({ ...formData, shortName: e.target.value })}
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Tên Quốc Tế</label>
                                            <input
                                                type="text"
                                                value={formData.internationalName || ''}
                                                onChange={e => setFormData({ ...formData, internationalName: e.target.value })}
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Loại Hình Kinh Doanh</label>
                                        <input
                                            type="text"
                                            value={formData.businessType}
                                            onChange={e => setFormData({ ...formData, businessType: e.target.value })}
                                            className="input w-full text-sm"
                                        />
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'contact' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Người Liên Hệ</label>
                                            <input
                                                type="text"
                                                value={formData.contactName}
                                                onChange={e => setFormData({ ...formData, contactName: e.target.value })}
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Số Điện Thoại
                                                {duplicateWarnings.some(w => w.field === 'phone') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.phone}
                                                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                                className={`input w-full text-sm ${duplicateWarnings.some(w => w.field === 'phone') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Email
                                                {duplicateWarnings.some(w => w.field === 'email') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="email"
                                                value={formData.email}
                                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                className={`input w-full text-sm ${duplicateWarnings.some(w => w.field === 'email') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Hồ Sơ Năng Lực / Website</label>
                                            <input
                                                type="text"
                                                value={formData.website}
                                                onChange={e => setFormData({ ...formData, website: e.target.value })}
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Trụ Sở</label>
                                        <input
                                            type="text"
                                            value={formData.address}
                                            onChange={e => setFormData({ ...formData, address: e.target.value })}
                                            className="input w-full text-sm"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Xuất Hóa Đơn</label>
                                            <input
                                                type="text"
                                                value={formData.billingAddress || ''}
                                                onChange={e => setFormData({ ...formData, billingAddress: e.target.value })}
                                                placeholder="Địa chỉ xuất hóa đơn..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Kho / Giao Nhận Hàng</label>
                                            <input
                                                type="text"
                                                value={formData.shippingAddress || ''}
                                                onChange={e => setFormData({ ...formData, shippingAddress: e.target.value })}
                                                placeholder="Địa chỉ kho xuất hàng..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'financial' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Ngân Hàng</label>
                                            <input
                                                type="text"
                                                value={formData.bankName}
                                                onChange={e => setFormData({ ...formData, bankName: e.target.value })}
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Số Tài Khoản</label>
                                            <input
                                                type="text"
                                                value={formData.bankAccount}
                                                onChange={e => setFormData({ ...formData, bankAccount: e.target.value })}
                                                className="input w-full font-mono text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Chi Nhánh Ngân Hàng</label>
                                        <input
                                            type="text"
                                            value={formData.bankBranch || ''}
                                            onChange={e => setFormData({ ...formData, bankBranch: e.target.value })}
                                            placeholder="Ví dụ: Chi nhánh TP.HCM..."
                                            className="input w-full text-sm"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Điều Khoản Thanh Toán</label>
                                            <input
                                                type="text"
                                                value={formData.paymentTerms || ''}
                                                onChange={e => setFormData({ ...formData, paymentTerms: e.target.value })}
                                                placeholder="Thanh toán ngay, gối đầu 30 ngày..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Hạn Mức Công Nợ (VNĐ)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1000"
                                                value={formData.creditLimit || ''}
                                                onChange={e => setFormData({ ...formData, creditLimit: parseFloat(e.target.value) || 0 })}
                                                className="input w-full font-mono text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'notes' && (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Ghi Chú Nội Bộ</label>
                                        <textarea
                                            rows={5}
                                            value={formData.notes}
                                            onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                            className="input w-full text-sm"
                                            style={{ resize: 'vertical' }}
                                        />
                                    </div>
                                </div>
                            )}
                        </form>
            </Modal>

            {/* Approve Modal */}
            <Modal
                isOpen={isApproveModalOpen && !!selectedBill}
                onClose={() => !isSubmitting && setIsApproveModalOpen(false)}
                title={`Duyệt hóa đơn ${selectedBill?.supplierInvoice || selectedBill?.code || ''}`}
                maxWidth="460px"
            >
                <div className="space-y-4 font-sans">
                    <p className="text-[13px] text-slate-600 leading-relaxed m-0">
                        Hành động này sẽ chốt tồn kho (nếu có hàng hóa) và chuyển hóa đơn sang trạng thái công nợ. Vui lòng chọn kho để nhập hàng hóa cho hóa đơn này từ <strong className="text-slate-900">{supplier.name}</strong>.
                    </p>
                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Chọn Kho Nhập Hàng</label>
                        <select
                            className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-emerald-500"
                            value={approveWarehouseId}
                            onChange={(e) => setApproveWarehouseId(e.target.value)}
                        >
                            <option value="">Lựa chọn kho...</option>
                            {(warehouses || []).map((w: any) => (
                                <option key={w.id} value={w.id}>{w.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsApproveModalOpen(false)}
                            disabled={isSubmitting}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={handleApprove}
                            disabled={isSubmitting || !approveWarehouseId}
                            className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <CheckCircle size={14} />
                            {isSubmitting ? 'Đang duyệt...' : 'Xác Nhận Duyệt'}
                        </button>
                    </div>
                </div>
            </Modal>

            <PurchaseOrderQuickViewDrawer
                isOpen={!!quickViewOrder}
                onClose={() => setQuickViewOrder(null)}
                order={quickViewOrder}
            />
            <PurchaseBillQuickViewDrawer
                isOpen={!!quickViewBill}
                onClose={() => setQuickViewBill(null)}
                bill={quickViewBill}
                onApprove={(b) => {
                    setQuickViewBill(null);
                    setSelectedBill(b);
                    setIsApproveModalOpen(true);
                }}
                onBillUpdated={(updated) => {
                    setSupplier((prev: any) => ({
                        ...prev,
                        totalDebt: updated.supplier?.totalDebt !== undefined ? updated.supplier.totalDebt : prev.totalDebt,
                        bills: (prev.bills || []).map((b: any) => b.id === updated.id ? { ...b, ...updated } : b),
                    }));
                    setQuickViewBill(updated);
                }}
                onBillDeleted={(deletedId) => {
                    setSupplier((prev: any) => ({
                        ...prev,
                        bills: (prev.bills || []).filter((b: any) => b.id !== deletedId),
                    }));
                    setQuickViewBill(null);
                }}
            />
            <PaymentQuickViewDrawer
                isOpen={!!quickViewPayment}
                onClose={() => setQuickViewPayment(null)}
                payment={quickViewPayment}
                mode="PAYMENT"
            />

            {/* Modal Thu lại tiền từ NCC (khi NCC đang nợ ngược lại mình) */}
            <Modal
                isOpen={isRefundModalOpen}
                onClose={() => setIsRefundModalOpen(false)}
                title="Thu hồi công nợ / Hoàn tiền từ Nhà cung cấp"
            >
                <form onSubmit={handleSubmitRefund} className="space-y-4">
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                        Nhà cung cấp <strong>{supplier.name}</strong> hiện đang nợ lại công ty{' '}
                        <strong className="font-mono">{formatMoney(Math.abs(computedDebt))}</strong>. Lập phiếu thu này sẽ ghi tăng Sổ Quỹ và đưa công nợ NCC về đúng <strong>0 ₫</strong> mà không làm lệch hóa đơn mua hàng hay sao kê đã thanh toán.
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền thu lại (VNĐ) *</label>
                        <input
                            type="number"
                            step="any"
                            min="0.01"
                            required
                            value={refundAmount}
                            onChange={(e) => setRefundAmount(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Phương thức nhận tiền</label>
                        <select
                            value={refundMethod}
                            onChange={(e) => setRefundMethod(e.target.value as any)}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        >
                            <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                            <option value="CASH">Tiền mặt tại quỹ</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Lý do thu hồi</label>
                        <input
                            type="text"
                            value={refundReason}
                            onChange={(e) => setRefundReason(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={() => setIsRefundModalOpen(false)}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmittingRefund}
                            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                            {isSubmittingRefund ? 'Đang lưu...' : 'Xác nhận thu lại'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}

