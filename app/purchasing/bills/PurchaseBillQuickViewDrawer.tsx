'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Drawer } from '@/app/components/ui/Drawer';
import { Modal } from '@/app/components/ui/Modal';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { toast } from '@/app/components/providers/ToastProvider';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { copySignedPublicUrl } from '@/lib/copy-public-link';
import {
    getPurchaseBill,
    payPurchaseBill,
    cancelPurchaseBill,
    deletePurchaseBill
} from '@/app/purchasing/actions';
import {
    Receipt,
    Calendar,
    Building2,
    Phone,
    Mail,
    MapPin,
    ExternalLink,
    Edit2,
    CheckCircle,
    ShoppingCart,
    CheckCircle2,
    Clock,
    XCircle,
    Wallet,
    Printer,
    Copy,
    Check,
    Trash2,
    CreditCard
} from 'lucide-react';

interface PurchaseBillQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    bill: any | null;
    onEdit?: (bill: any) => void;
    onApprove?: (bill: any) => void;
    onBillUpdated?: (updatedBill: any) => void;
    onBillDeleted?: (billId: string) => void;
}

const BILL_STEPS = [
    { key: 'DRAFT', label: '1. Nháp' },
    { key: 'APPROVED', label: '2. Đã duyệt' },
    { key: 'PAID', label: '3. Đã TT' },
];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    BANK_TRANSFER: 'Chuyển khoản',
    CASH: 'Tiền mặt',
    CREDIT_CARD: 'Thẻ / POS',
};

export function PurchaseBillQuickViewDrawer({
    isOpen,
    onClose,
    bill,
    onEdit,
    onApprove,
    onBillUpdated,
    onBillDeleted,
}: PurchaseBillQuickViewDrawerProps) {
    const router = useRouter();
    const confirm = useConfirm();

    const [activeTab, setActiveTab] = useState<'items' | 'payments' | 'supplier' | 'notes'>('items');
    const [drawerBill, setDrawerBill] = useState<any>(bill);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);

    // Quick Payment Modal State
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [isSavingPayment, setIsSavingPayment] = useState(false);
    const [paymentData, setPaymentData] = useState({
        amount: 0,
        method: 'BANK_TRANSFER',
        reference: '',
        notes: ''
    });

    useEffect(() => {
        setDrawerBill(bill);
        setActiveTab('items');
        setIsPaymentModalOpen(false);
        if (isOpen && bill?.id && (!bill.items || !bill.allocations)) {
            setIsLoadingDetails(true);
            getPurchaseBill(bill.id)
                .then((res) => {
                    if (res) setDrawerBill(res);
                })
                .catch((err) => console.error('Error loading bill details:', err))
                .finally(() => setIsLoadingDetails(false));
        }
    }, [isOpen, bill?.id]);

    const currentBill = drawerBill || bill;
    if (!currentBill) return null;

    const items = currentBill.items || [];
    const allocations = currentBill.allocations || [];
    const total = Number(currentBill.totalAmount || 0);
    const paid = Number(currentBill.paidAmount || 0);
    const remaining = Math.max(0, total - paid);

    const isCancelled = currentBill.status === 'CANCELLED';
    const isDraft = currentBill.status === 'DRAFT';
    const canPay = !isDraft && !isCancelled && remaining > 0;
    const canCancel = currentBill.status === 'APPROVED';

    const stepIndex =
        currentBill.status === 'PAID'
            ? 2
            : currentBill.status === 'APPROVED' || currentBill.status === 'PARTIAL_PAID'
                ? 1
                : currentBill.status === 'DRAFT'
                    ? 0
                    : -1;

    const handleOpenPaymentModal = () => {
        setPaymentData({
            amount: Math.round(remaining),
            method: 'BANK_TRANSFER',
            reference: '',
            notes: `Chi tiền thanh toán hóa đơn ${currentBill.code}`
        });
        setIsPaymentModalOpen(true);
    };

    const handleSubmitPayment = async () => {
        if (!paymentData.amount || paymentData.amount <= 0) {
            toast.warning('Vui lòng nhập số tiền thanh toán lớn hơn 0.');
            return;
        }
        if (paymentData.amount > remaining + 0.001) {
            toast.warning('Số tiền chi không được vượt quá công nợ còn lại.');
            return;
        }
        setIsSavingPayment(true);
        try {
            const res = await payPurchaseBill(
                currentBill.id,
                paymentData.amount,
                paymentData.method,
                paymentData.reference.trim(),
                paymentData.notes.trim()
            );
            if (res.success) {
                toast.success('Đã chi tiền và tạo Phiếu Chi thành công!');
                setIsPaymentModalOpen(false);
                const freshBill = await getPurchaseBill(currentBill.id).catch(() => null);
                if (freshBill) {
                    setDrawerBill(freshBill);
                    onBillUpdated?.(freshBill);
                } else {
                    const nextPaid = paid + paymentData.amount;
                    const nextStatus = nextPaid >= total - 0.0001 ? 'PAID' : 'PARTIAL_PAID';
                    const optimistic = { ...currentBill, paidAmount: nextPaid, status: nextStatus };
                    setDrawerBill(optimistic);
                    onBillUpdated?.(optimistic);
                }
                router.refresh();
            } else {
                toast.error(res.error || 'Không thể ghi nhận thanh toán.');
            }
        } catch (error: any) {
            toast.error(error?.message || 'Có lỗi xảy ra khi thanh toán.');
        } finally {
            setIsSavingPayment(false);
        }
    };

    const handleCancelBill = async () => {
        const ok = await confirm({
            title: `Hủy Hóa Đơn ${currentBill.code}`,
            message: `Bạn có chắc chắn muốn HỦY Hóa Đơn ${currentBill.code}?\n\nHành động này sẽ:\n- Hủy phiếu Nhập Kho tương ứng và hoàn tác tồn kho\n- Giảm trừ lại công nợ Nhà Cung Cấp.\n\nLưu ý: Không thể hủy nếu hóa đơn đã có phiếu chi thanh toán.`,
            confirmText: 'Xác nhận hủy',
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (!ok) return;

        setIsSubmitting(true);
        try {
            const updated = await cancelPurchaseBill(currentBill.id);
            const freshBill = await getPurchaseBill(currentBill.id).catch(() => null);
            const merged = freshBill || { ...currentBill, status: updated.status, notes: updated.notes };
            setDrawerBill(merged);
            onBillUpdated?.(merged);
            toast.success(`Đã hủy hóa đơn ${currentBill.code}!`);
            router.refresh();
        } catch (error: any) {
            toast.error(error?.message || 'Hủy hóa đơn thất bại. Hóa đơn có thể đã có thanh toán.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteBill = async () => {
        const ok = await confirm({
            title: `Xóa Hóa Đơn Nháp ${currentBill.code}`,
            message: `Bạn có chắc chắn muốn xóa vĩnh viễn hóa đơn nháp ${currentBill.code}? Hành động này không thể hoàn tác.`,
            confirmText: 'Xóa hóa đơn',
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (!ok) return;

        setIsSubmitting(true);
        try {
            await deletePurchaseBill(currentBill.id);
            toast.success(`Đã xóa hóa đơn nháp ${currentBill.code}.`);
            onBillDeleted?.(currentBill.id);
            onClose();
            router.refresh();
        } catch (error: any) {
            toast.error(error?.message || 'Không thể xóa hóa đơn.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCopyPublicLink = async () => {
        try {
            await copySignedPublicUrl(`/public/purchasing/bills/${currentBill.id}`, currentBill.id, 'PURCHASE_BILL');
            setCopiedLink(true);
            toast.success('Đã sao chép liên kết bản in hóa đơn!');
            setTimeout(() => setCopiedLink(false), 2000);
        } catch (error: any) {
            toast.error(error?.message || 'Không thể sao chép liên kết.');
        }
    };

    return (
        <>
            <Drawer
                isOpen={isOpen}
                onClose={() => {
                    if (isPaymentModalOpen) {
                        if (!isSavingPayment) setIsPaymentModalOpen(false);
                        return;
                    }
                    onClose();
                }}
                title={`Hóa Đơn Mua Hàng ${currentBill.code || ''}`}
                width="2xl"
                footer={
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {isDraft && onApprove && (
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={() => onApprove(currentBill)}
                                    className="h-[34px] px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <CheckCircle size={14} />
                                    <span>Duyệt & Nhập kho</span>
                                </button>
                            )}

                            {canPay && (
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={handleOpenPaymentModal}
                                    className="h-[34px] px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Wallet size={14} />
                                    <span>Thanh toán</span>
                                </button>
                            )}

                            {canCancel && (
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={handleCancelBill}
                                    className="h-[34px] px-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <XCircle size={14} />
                                    <span>{isSubmitting ? 'Đang xử lý...' : 'Hủy hóa đơn'}</span>
                                </button>
                            )}

                            {isDraft && (
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={handleDeleteBill}
                                    className="h-[34px] px-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Trash2 size={13.5} />
                                    <span>Xóa nháp</span>
                                </button>
                            )}

                            {!isCancelled && (
                                onEdit ? (
                                    <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() => onEdit(currentBill)}
                                        className="h-[34px] px-3 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        <Edit2 size={13.5} />
                                        <span>{isDraft ? 'Chỉnh sửa' : 'Điều chỉnh'}</span>
                                    </button>
                                ) : (
                                    <Link
                                        href={`/purchasing/bills?edit=${currentBill.id}`}
                                        className="h-[34px] px-3 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors no-underline"
                                    >
                                        <Edit2 size={13.5} />
                                        <span>{isDraft ? 'Chỉnh sửa' : 'Điều chỉnh'}</span>
                                    </Link>
                                )
                            )}

                            <Link
                                href={`/public/purchasing/bills/${currentBill.id}`}
                                target="_blank"
                                className="h-[34px] px-3 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors no-underline"
                            >
                                <Printer size={13.5} />
                                <span>Xem bản in</span>
                            </Link>

                            <button
                                type="button"
                                onClick={handleCopyPublicLink}
                                className="h-[34px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                {copiedLink ? <Check size={13.5} className="text-emerald-600" /> : <Copy size={13.5} />}
                                <span>{copiedLink ? 'Đã chép link' : 'Copy link'}</span>
                            </button>
                        </div>

                        <Link
                            href={`/purchasing/bills/${currentBill.id}`}
                            className="h-[34px] px-3.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-2xs inline-flex items-center gap-1.5 transition-colors no-underline"
                        >
                            <ExternalLink size={14} />
                            <span>Xem chi tiết đầy đủ</span>
                        </Link>
                    </div>
                }
            >
                <div className="space-y-5 font-sans">
                    {/* Summary Banner */}
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                    <Receipt size={16} />
                                </span>
                                <div>
                                    <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                                        <span>{currentBill.code}</span>
                                        {currentBill.supplierInvoice && (
                                            <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10.5px] font-mono text-slate-600">
                                                VAT: {currentBill.supplierInvoice}
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                                        <span className="flex items-center gap-1">
                                            <Calendar size={11} /> Ngày HĐ: {currentBill.date ? formatDate(currentBill.date) : '--'}
                                        </span>
                                        {currentBill.dueDate && (
                                            <span>Hạn TT: {formatDate(currentBill.dueDate)}</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <StatusBadge status={currentBill.status} />
                        </div>

                        {isCancelled ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                                <XCircle size={12} /> Hóa đơn đã bị hủy
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                                {BILL_STEPS.map((step, idx) => {
                                    const done = stepIndex >= idx;
                                    return (
                                        <div
                                            key={step.key}
                                            className={`px-1.5 sm:px-2 py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-semibold flex items-center justify-center sm:justify-start gap-1 ${
                                                done
                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                    : 'bg-white border-slate-200 text-slate-400'
                                            }`}
                                        >
                                            {done ? <CheckCircle2 size={11} className="shrink-0 text-emerald-600" /> : <Clock size={11} className="shrink-0" />}
                                            <span className="truncate">{step.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Linked Purchase Order */}
                    {currentBill.order && (
                        <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 text-blue-900 font-semibold">
                                <ShoppingCart size={15} className="text-blue-600 shrink-0" />
                                <span>Từ Đơn Đặt Hàng (PO):</span>
                            </div>
                            <Link
                                href={`/purchasing/orders/${currentBill.order.id}`}
                                className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition-colors no-underline"
                            >
                                {currentBill.order.code}
                            </Link>
                        </div>
                    )}

                    {/* Tabs */}
                    <div className="flex border-b border-slate-200 gap-4 overflow-x-auto">
                        {[
                            { id: 'items', label: `Sản phẩm (${items.length})` },
                            { id: 'payments', label: `Thanh toán (${allocations.length})` },
                            { id: 'supplier', label: 'Nhà cung cấp' },
                            { id: 'notes', label: 'Ghi chú' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`pb-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                                    activeTab === tab.id
                                        ? 'border-emerald-600 text-emerald-700'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {activeTab === 'items' && (
                        <div className="space-y-3">
                            {isLoadingDetails ? (
                                <div className="py-8 text-center text-xs text-slate-500 animate-pulse">
                                    Đang tải chi tiết sản phẩm...
                                </div>
                            ) : items.length === 0 ? (
                                <div className="py-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-slate-200/70">
                                    Hóa đơn chưa có chi tiết sản phẩm.
                                </div>
                            ) : (
                                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                                    <table className="w-full text-xs text-left bg-white">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <tr>
                                                <th className="py-2.5 px-3 font-bold text-[11px] uppercase">Sản phẩm</th>
                                                <th className="py-2.5 px-2 font-bold text-[11px] uppercase text-center">SL</th>
                                                <th className="py-2.5 px-2 font-bold text-[11px] uppercase text-right">Đơn giá</th>
                                                <th className="py-2.5 px-2 font-bold text-[11px] uppercase text-center w-16">VAT</th>
                                                <th className="py-2.5 px-3 font-bold text-[11px] uppercase text-right">Thành tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {items.map((item: any, idx: number) => (
                                                <tr key={item.id || idx} className="hover:bg-slate-50/70">
                                                    <td className="py-2.5 px-3">
                                                        <div className="font-semibold text-slate-900">
                                                            {item.product?.name || item.customName || 'Sản phẩm'}
                                                        </div>
                                                        {item.product?.sku && (
                                                            <div className="text-[10.5px] font-mono text-slate-400">{item.product.sku}</div>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                                                        {item.quantity} <span className="text-[10.5px] text-slate-400">{item.product?.unit || item.unit || ''}</span>
                                                    </td>
                                                    <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                                                        {formatMoney(item.unitPrice || 0)}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center">
                                                        <TaxBadge rate={item.taxRate} />
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                                        {formatMoney(item.totalPrice || 0)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 space-y-1.5 text-xs">
                                <div className="flex justify-between text-slate-600">
                                    <span>Tổng giá trị hóa đơn:</span>
                                    <span className="font-mono font-bold text-slate-900">{formatMoney(total)}</span>
                                </div>
                                <div className="flex justify-between text-emerald-700">
                                    <span>Đã thanh toán NCC:</span>
                                    <span className="font-mono font-semibold">{formatMoney(paid)}</span>
                                </div>
                                <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-slate-900 font-bold">
                                    <span>Công nợ còn lại:</span>
                                    <span className={`text-base font-mono ${remaining > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                        {formatMoney(remaining)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'payments' && (
                        <div className="space-y-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                    Lịch sử phiếu chi cho hóa đơn {currentBill.code}
                                </span>
                                <div className="flex items-center gap-2">
                                    {currentBill.supplierId && (
                                        <Link
                                            href={`/purchasing/payments?supplierId=${currentBill.supplierId}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors no-underline"
                                        >
                                            <ExternalLink size={11.5} />
                                            <span>DS Phiếu Chi</span>
                                        </Link>
                                    )}
                                    {canPay && (
                                        <button
                                            type="button"
                                            onClick={handleOpenPaymentModal}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                                        >
                                            <Wallet size={11.5} />
                                            <span>Chi tiền thanh toán</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {isLoadingDetails ? (
                                <div className="py-8 text-center text-xs text-slate-500 animate-pulse">
                                    Đang tải lịch sử thanh toán...
                                </div>
                            ) : allocations.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 px-4 text-center space-y-2">
                                    <CreditCard size={24} className="mx-auto text-slate-300" />
                                    <p className="text-slate-500 text-xs">
                                        Chưa có phiếu chi thanh toán nào cho hóa đơn này.
                                    </p>
                                    {canPay && (
                                        <button
                                            type="button"
                                            onClick={handleOpenPaymentModal}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer"
                                        >
                                            <Wallet size={13} />
                                            <span>Thanh toán ngay ({formatMoney(remaining)})</span>
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <tr>
                                                <th className="py-2.5 px-3 font-bold text-[11px] uppercase">Phiếu chi</th>
                                                <th className="py-2.5 px-2 font-bold text-[11px] uppercase">Ngày chi</th>
                                                <th className="py-2.5 px-2 font-bold text-[11px] uppercase">Hình thức</th>
                                                <th className="py-2.5 px-3 font-bold text-[11px] uppercase text-right">Số tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {allocations.map((alloc: any, idx: number) => (
                                                <tr key={alloc.id || idx} className="hover:bg-slate-50/70">
                                                    <td className="py-2.5 px-3">
                                                        <div className="font-mono font-bold text-emerald-700">
                                                            {alloc.payment?.code || '--'}
                                                        </div>
                                                        {alloc.payment?.notes && (
                                                            <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                                                {alloc.payment.notes}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-2 font-mono text-slate-600">
                                                        {alloc.payment?.date ? formatDate(alloc.payment.date) : '--'}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-slate-600">
                                                        {PAYMENT_METHOD_LABELS[alloc.payment?.paymentMethod] || alloc.payment?.paymentMethod || '--'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                                        {formatMoney(alloc.amount || 0)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'supplier' && (
                        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                            {currentBill.supplier ? (
                                <>
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                                            <Building2 size={17} />
                                        </div>
                                        <div>
                                            <Link href={`/suppliers/${currentBill.supplier.id}`} className="font-bold text-sm text-slate-900 hover:text-emerald-700 hover:underline">
                                                {currentBill.supplier.name}
                                            </Link>
                                            {currentBill.supplier.taxCode && (
                                                <div className="text-[11px] text-slate-500 font-mono">MST: {currentBill.supplier.taxCode}</div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-slate-600">
                                        <div className="flex items-center gap-2">
                                            <Phone size={13} className="text-slate-400 shrink-0" />
                                            <span>{currentBill.supplier.phone || 'Chưa cập nhật'}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Mail size={13} className="text-slate-400 shrink-0" />
                                            <span className="truncate">{currentBill.supplier.email || 'Chưa cập nhật'}</span>
                                        </div>
                                        <div className="flex items-start gap-2 sm:col-span-2">
                                            <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                                            <span>{currentBill.supplier.address || 'Chưa cập nhật'}</span>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="text-slate-400 italic">Không có thông tin nhà cung cấp</div>
                            )}
                        </div>
                    )}

                    {activeTab === 'notes' && (
                        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[100px]">
                            {currentBill.notes ? currentBill.notes : <span className="text-slate-400 italic">Không có ghi chú nào cho hóa đơn này.</span>}
                        </div>
                    )}
                </div>
            </Drawer>

            {/* Quick Payment Modal (Chi tiền thanh toán NCC) */}
            <Modal
                isOpen={isPaymentModalOpen}
                onClose={() => !isSavingPayment && setIsPaymentModalOpen(false)}
                title={`Chi Tiền Thanh Toán NCC — ${currentBill.code}`}
                maxWidth="520px"
            >
                <div className="space-y-4">
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <div className="flex justify-between text-slate-600">
                            <span>Nhà cung cấp:</span>
                            <span className="font-bold text-slate-900 truncate max-w-[260px]">{currentBill.supplier?.name || '--'}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>Tổng giá trị hóa đơn:</span>
                            <span className="font-mono font-bold text-slate-900">{formatMoney(total)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>Đã chi trước đó:</span>
                            <span className="font-mono font-bold text-emerald-700">{formatMoney(paid)}</span>
                        </div>
                        <div className="h-px bg-slate-200 my-1" />
                        <div className="flex justify-between text-slate-900 font-bold items-center">
                            <span className="uppercase tracking-wider text-[11px]">Công nợ còn lại:</span>
                            <span className="font-mono text-base font-black text-rose-600">{formatMoney(remaining)}</span>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                            <label className="block text-xs font-bold text-slate-700">
                                Số tiền thực chi (VNĐ) <span className="text-rose-500">*</span>
                            </label>
                            <button
                                type="button"
                                onClick={() => setPaymentData({ ...paymentData, amount: Math.round(remaining) })}
                                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                            >
                                Điền hết nợ ({formatMoney(remaining)})
                            </button>
                        </div>
                        <input
                            type="number"
                            step="any"
                            min="1"
                            max={remaining}
                            value={paymentData.amount || ''}
                            onChange={(e) => setPaymentData({ ...paymentData, amount: Number(e.target.value) })}
                            className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                            placeholder="Nhập số tiền chi..."
                            autoFocus
                        />
                        {paymentData.amount > 0 && (
                            <p className="text-[11px] text-slate-500 font-mono">
                                Hiển thị: <strong className="text-emerald-700">{formatMoney(paymentData.amount)}</strong>
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <label className="block text-xs font-bold text-slate-700">Hình thức thanh toán</label>
                            <select
                                value={paymentData.method}
                                onChange={(e) => setPaymentData({ ...paymentData, method: e.target.value })}
                                className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                            >
                                <option value="BANK_TRANSFER">Chuyển khoản Ngân hàng</option>
                                <option value="CASH">Tiền mặt</option>
                                <option value="CREDIT_CARD">Thẻ tín dụng / POS</option>
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="block text-xs font-bold text-slate-700">Số chứng từ / Tham chiếu</label>
                            <input
                                type="text"
                                value={paymentData.reference}
                                onChange={(e) => setPaymentData({ ...paymentData, reference: e.target.value })}
                                placeholder="VD: UNC / Mã GD..."
                                className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-500 shadow-2xs"
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-700">Ghi chú phiếu chi</label>
                        <textarea
                            rows={2}
                            value={paymentData.notes}
                            onChange={(e) => setPaymentData({ ...paymentData, notes: e.target.value })}
                            placeholder="Nhập ghi chú thanh toán..."
                            className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-500 shadow-2xs"
                        />
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsPaymentModalOpen(false)}
                            disabled={isSavingPayment}
                            className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmitPayment}
                            disabled={isSavingPayment || !paymentData.amount || paymentData.amount <= 0}
                            className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSavingPayment ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                                    <span>Đang xử lý...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={14} />
                                    <span>Xác Nhận & Tạo Phiếu Chi</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
