'use client'

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Drawer } from '@/app/components/ui/Drawer';
import { Modal } from '@/app/components/ui/Modal';
import { UserMultiSelect } from '@/app/components/ui/UserMultiSelect';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { toast } from '@/app/components/providers/ToastProvider';
import { getSalesInvoiceById, getDefaultCompanyBankAccount, paySalesInvoice } from './actions';
import { createTask } from '@/app/tasks/actions';
import { copySignedPublicUrl, openSignedPublicUrl } from '@/lib/copy-public-link';
import { exportSalesInvoiceExcel } from '@/lib/utils/export-invoice-excel';
import { SerialsHandoverPdfModal } from '@/app/components/sales/SerialsHandoverPdfModal';
import {
    Receipt,
    Printer,
    ExternalLink,
    Copy,
    Link2,
    Globe,
    Building2,
    User,
    Calendar,
    CheckCircle2,
    ArrowRight,
    Edit,
    XCircle,
    QrCode,
    Wallet,
    CheckSquare,
    Plus,
    CreditCard,
    Download,
    Check,
    FileSpreadsheet,
    Barcode
} from 'lucide-react';

interface SalesInvoiceQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    invoice: any | null;
    settings?: Record<string, string>;
    onStatusChange: (id: string, newStatus: string) => void;
    onApprove: (id: string) => void;
    onEdit: (invoice: any) => void;
    onCopy: (invoice: any) => void;
    onInvoiceUpdated?: (updatedInvoice: any) => void;
    users?: any[];
    canEdit?: boolean;
}

const INVOICE_STEPS = [
    { key: 'DRAFT', label: '1. Khởi tạo nháp' },
    { key: 'ISSUED', label: '2. Đã phát hành / Ghi nợ' },
    { key: 'PARTIAL_PAID', label: '3. Thu nợ 1 phần' },
    { key: 'PAID', label: '4. Đã thu đủ 100%' }
];

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    BANK_TRANSFER: 'Chuyển khoản',
    CASH: 'Tiền mặt',
    CREDIT_CARD: 'Thẻ / POS'
};

const TASK_STATUS_META: Record<string, { label: string; className: string }> = {
    TODO: { label: 'Cần làm', className: 'bg-slate-100 text-slate-700 border-slate-200' },
    IN_PROGRESS: { label: 'Đang xử lý', className: 'bg-blue-50 text-blue-700 border-blue-200' },
    REVIEW: { label: 'Chờ duyệt', className: 'bg-amber-50 text-amber-700 border-amber-200' },
    DONE: { label: 'Hoàn thành', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    CANCELLED: { label: 'Đã hủy', className: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const TASK_PRIORITY_META: Record<string, { label: string; className: string }> = {
    URGENT: { label: 'Khẩn cấp', className: 'bg-rose-100 text-rose-700' },
    HIGH: { label: 'Cao', className: 'bg-amber-100 text-amber-700' },
    MEDIUM: { label: 'Trung bình', className: 'bg-sky-50 text-sky-700' },
    LOW: { label: 'Thấp', className: 'bg-slate-100 text-slate-600' }
};

export function SalesInvoiceQuickViewDrawer({
    isOpen,
    onClose,
    invoice: rawInvoice,
    settings,
    onStatusChange,
    onApprove,
    onEdit,
    onCopy,
    onInvoiceUpdated,
    users = [],
    canEdit = true
}: SalesInvoiceQuickViewDrawerProps) {
    const router = useRouter();
    const { data: session } = useSession();

    const [activeTab, setActiveTab] = useState<'items' | 'tasks' | 'payments' | 'customer' | 'notes'>('items');
    const [drawerInvoice, setDrawerInvoice] = useState<any>(rawInvoice);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [showQrPanel, setShowQrPanel] = useState(false);
    const [qrTemplate, setQrTemplate] = useState<'qr_only' | 'compact2'>('qr_only');
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [copiedShareLink, setCopiedShareLink] = useState(false);
    const [isExportingExcel, setIsExportingExcel] = useState(false);
    const [showHandoverModal, setShowHandoverModal] = useState(false);
    const [bankInfo, setBankInfo] = useState<{ bankBin: string; bankName: string; accountNumber: string; accountName: string } | null>(null);

    // Payment Modal State
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [isSavingPayment, setIsSavingPayment] = useState(false);
    const [paymentData, setPaymentData] = useState({
        amount: 0,
        method: 'BANK_TRANSFER',
        reference: '',
        notes: ''
    });

    // Create Related Task Modal State
    const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
    const [isSavingTask, setIsSavingTask] = useState(false);
    const [taskTitle, setTaskTitle] = useState('');
    const [taskDescription, setTaskDescription] = useState('');
    const [taskPriority, setTaskPriority] = useState('MEDIUM');
    const [taskStartDate, setTaskStartDate] = useState('');
    const [taskDueDate, setTaskDueDate] = useState('');
    const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
    const [selectedObservers, setSelectedObservers] = useState<string[]>([]);
    const [isRecurring, setIsRecurring] = useState(false);
    const [recurrenceFreq, setRecurrenceFreq] = useState('MONTHLY');
    const [recurrenceCount, setRecurrenceCount] = useState(2);

    const refreshInvoiceDetails = async (invoiceId: string) => {
        setIsLoadingDetails(true);
        try {
            const res = await getSalesInvoiceById(invoiceId);
            if (res?.success && res.data) {
                setDrawerInvoice(res.data);
                return res.data;
            }
        } finally {
            setIsLoadingDetails(false);
        }
        return null;
    };

    useEffect(() => {
        setDrawerInvoice(rawInvoice);
        setShowQrPanel(false);
        setActiveTab('items');
        setIsPaymentModalOpen(false);
        setIsTaskModalOpen(false);
        if (rawInvoice?.id) {
            refreshInvoiceDetails(rawInvoice.id);
        }
    }, [rawInvoice?.id]);

    // Sync key fields when parent updates status or paidAmount in-place
    useEffect(() => {
        if (!rawInvoice?.id) return;
        setDrawerInvoice((prev: any) => {
            if (!prev || prev.id !== rawInvoice.id) return rawInvoice;
            return {
                ...prev,
                status: rawInvoice.status ?? prev.status,
                paidAmount: rawInvoice.paidAmount ?? prev.paidAmount,
                totalAmount: rawInvoice.totalAmount ?? prev.totalAmount,
                tags: rawInvoice.tags ?? prev.tags
            };
        });
    }, [rawInvoice?.status, rawInvoice?.paidAmount, rawInvoice?.totalAmount, rawInvoice?.tags]);

    useEffect(() => {
        if (showQrPanel && !bankInfo) {
            getDefaultCompanyBankAccount().then((info) => {
                if (info) setBankInfo(info);
            });
        }
    }, [showQrPanel, bankInfo]);

    const previewDates = useMemo(() => {
        if (!isRecurring || (!taskDueDate && !taskStartDate) || recurrenceCount < 2) return [];
        const dates: Date[] = [];
        const base = new Date(taskStartDate || taskDueDate);
        for (let i = 0; i < recurrenceCount; i++) {
            const d = new Date(base);
            switch (recurrenceFreq) {
                case 'DAILY': d.setDate(d.getDate() + i); break;
                case 'MONTHLY': d.setMonth(d.getMonth() + i); break;
                case 'QUARTERLY': d.setMonth(d.getMonth() + 3 * i); break;
                case 'BIANNUALLY': d.setMonth(d.getMonth() + 6 * i); break;
                case 'YEARLY': d.setFullYear(d.getFullYear() + i); break;
            }
            dates.push(d);
        }
        return dates;
    }, [isRecurring, taskDueDate, taskStartDate, recurrenceFreq, recurrenceCount]);

    const invoice = drawerInvoice || rawInvoice;
    if (!invoice) return null;

    const remainingDebt = Math.max(0, (Number(invoice.totalAmount) || 0) - (Number(invoice.paidAmount) || 0));
    const isCancelled = invoice.status === 'CANCELLED';
    const canPay = !isCancelled && invoice.status !== 'DRAFT' && remainingDebt > 0;
    const relatedTasks = invoice.tasks || [];
    const paymentAllocations = invoice.allocations || [];

    // Calculate step progress
    let currentStepIndex = 0;
    if (invoice.status === 'ISSUED') currentStepIndex = 1;
    if (invoice.status === 'PARTIAL_PAID') currentStepIndex = 2;
    if (invoice.status === 'PAID') currentStepIndex = 3;

    // Check overdue
    const isOverdue = invoice.dueDate && new Date(invoice.dueDate).getTime() < new Date().getTime() && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED';

    const handleOpenPaymentModal = () => {
        setPaymentData({
            amount: remainingDebt,
            method: 'BANK_TRANSFER',
            reference: '',
            notes: `Thu tiền hóa đơn ${invoice.code}`
        });
        setIsPaymentModalOpen(true);
    };

    const handleCopyPublicUrl = async () => {
        if (!invoice?.id) return;
        await copySignedPublicUrl(`/public/sales/invoice/${invoice.id}`, invoice.id, 'SALES_INVOICE');
        setCopiedShareLink(true);
        toast.success('Đã sao chép link hóa đơn gửi khách hàng!');
        setTimeout(() => setCopiedShareLink(false), 2000);
    };

    const handleOpenPublicUrl = async () => {
        if (!invoice?.id) return;
        await openSignedPublicUrl(`/public/sales/invoice/${invoice.id}`, invoice.id, 'SALES_INVOICE');
    };

    const handleSubmitPayment = async () => {
        const cleanAmount = Number(paymentData.amount);
        if (!cleanAmount || cleanAmount <= 0 || cleanAmount > remainingDebt + 0.001) {
            toast.warning('Số tiền không hợp lệ. Phải lớn hơn 0 và không vượt quá số còn nợ.');
            return;
        }
        setIsSavingPayment(true);
        try {
            const res = await paySalesInvoice(
                invoice.id,
                cleanAmount,
                paymentData.method,
                paymentData.reference.trim(),
                paymentData.notes.trim()
            );
            if (res.success) {
                toast.success('Đã ghi nhận thanh toán và tạo Phiếu Thu thành công!');
                setIsPaymentModalOpen(false);
                const fresh = await refreshInvoiceDetails(invoice.id);
                if (fresh && onInvoiceUpdated) {
                    onInvoiceUpdated(fresh);
                }
                router.refresh();
            } else {
                toast.error('Lỗi: ' + (res.error || 'Không thể ghi nhận thanh toán'));
            }
        } catch (err: any) {
            toast.error('Lỗi: ' + (err?.message || 'Không thể ghi nhận thanh toán'));
        } finally {
            setIsSavingPayment(false);
        }
    };

    const handleOpenTaskModal = () => {
        setTaskTitle('');
        setTaskDescription('');
        setTaskPriority('MEDIUM');
        setTaskStartDate('');
        setTaskDueDate('');
        setSelectedAssignees([]);
        setSelectedObservers([]);
        setIsRecurring(false);
        setRecurrenceFreq('MONTHLY');
        setRecurrenceCount(2);
        setIsTaskModalOpen(true);
    };

    const handleCreateRelatedTask = async () => {
        if (!taskTitle.trim()) {
            toast.warning('Vui lòng nhập tên công việc.');
            return;
        }
        if (!session?.user?.id) {
            toast.error('Không xác định được tài khoản đang đăng nhập.');
            return;
        }
        setIsSavingTask(true);
        try {
            const payload: any = {
                title: taskTitle.trim(),
                description: taskDescription.trim() || null,
                priority: taskPriority,
                dueDate: taskDueDate ? new Date(taskDueDate) : null,
                startDate: taskStartDate ? new Date(taskStartDate) : null,
                status: 'TODO',
                assignees: selectedAssignees,
                observers: selectedObservers,
                salesInvoiceId: invoice.id,
                customerId: invoice.customerId || invoice.customer?.id || null
            };
            if (isRecurring) {
                payload.recurrence = {
                    isRecurring: true,
                    frequency: recurrenceFreq,
                    count: parseInt(recurrenceCount as any, 10) || 1
                };
            }

            await createTask(payload, session.user.id);
            toast.success('Đã tạo công việc liên quan thành công!');
            setIsTaskModalOpen(false);
            await refreshInvoiceDetails(invoice.id);
            setActiveTab('tasks');
            router.refresh();
        } catch (err: any) {
            toast.error('Lỗi khi tạo công việc: ' + (err?.message || 'Vui lòng thử lại'));
        } finally {
            setIsSavingTask(false);
        }
    };

    const ensureFullInvoiceLoaded = async () => {
        let targetInv = invoice;
        if (!targetInv.items || (targetInv.items.length === 0 && (targetInv.totalAmount > 0 || targetInv.subTotal > 0))) {
            const res = await getSalesInvoiceById(invoice.id);
            if (res?.success && res.data) {
                targetInv = res.data;
                setDrawerInvoice(res.data);
                if (onInvoiceUpdated) onInvoiceUpdated(res.data);
            }
        }
        return targetInv;
    };

    const handleExportExcel = async () => {
        try {
            setIsExportingExcel(true);
            const targetInv = await ensureFullInvoiceLoaded();
            await exportSalesInvoiceExcel(targetInv, settings);
            toast.success(`Đã xuất file Excel hóa đơn ${targetInv.code}!`);
        } catch (err) {
            console.error('Lỗi xuất Excel hóa đơn:', err);
            toast.error('Không thể xuất file Excel. Vui lòng thử lại.');
        } finally {
            setIsExportingExcel(false);
        }
    };

    const handleOpenHandoverModal = async () => {
        try {
            await ensureFullInvoiceLoaded();
            setShowHandoverModal(true);
        } catch (err) {
            console.error('Lỗi mở biên bản bàn giao:', err);
            toast.error('Không thể tải dữ liệu biên bản bàn giao.');
        }
    };

    return (
        <>
            <Drawer
                isOpen={isOpen}
                onClose={() => {
                    if (isPaymentModalOpen || isTaskModalOpen || showQrPanel || showHandoverModal) return;
                    onClose();
                }}
                title={
                    <span className="flex items-center gap-2">
                        <span className="font-mono text-emerald-700">{invoice.code}</span>
                        <span className="text-slate-400 font-normal">|</span>
                        <span className="truncate">{invoice.customer?.name || 'Khách hàng'}</span>
                    </span>
                }
                subtitle={
                    <span className="flex items-center gap-2 text-xs">
                        <span>Ngày lập: {formatDate(invoice.date)}</span>
                        {invoice.dueDate && (
                            <>
                                <span>•</span>
                                <span className={isOverdue ? 'text-rose-600 font-semibold' : ''}>
                                    Hạn thanh toán: {formatDate(invoice.dueDate)} {isOverdue && '(Quá hạn)'}
                                </span>
                            </>
                        )}
                    </span>
                }
                icon={Receipt}
                width="xl"
                badge={
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        invoice.status === 'PAID' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                        invoice.status === 'PARTIAL_PAID' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                        invoice.status === 'ISSUED' ? (isOverdue ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-amber-100 text-amber-800 border border-amber-300') :
                        invoice.status === 'CANCELLED' ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                        'bg-slate-100 text-slate-700 border border-slate-300'
                    }`}>
                        {invoice.status === 'PAID' ? 'Đã thanh toán đủ' :
                         invoice.status === 'PARTIAL_PAID' ? 'Thu nợ một phần' :
                         invoice.status === 'ISSUED' ? (isOverdue ? 'Quá hạn thu' : 'Đã phát hành') :
                         invoice.status === 'CANCELLED' ? 'Đã hủy' : 'Bản nháp'}
                    </span>
                }
                footer={
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {invoice.status === 'DRAFT' && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onApprove(invoice.id);
                                        onClose();
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <CheckCircle2 size={14} />
                                    <span>Duyệt & Xuất Kho</span>
                                </button>
                            )}
                            {canPay && (
                                <button
                                    type="button"
                                    onClick={handleOpenPaymentModal}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Wallet size={13} />
                                    <span>Thanh toán</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleOpenTaskModal}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 hover:bg-violet-100 transition-colors shadow-2xs cursor-pointer"
                            >
                                <CheckSquare size={13} />
                                <span>Tạo việc liên quan</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    onCopy(invoice);
                                    onClose();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                            >
                                <Copy size={13} />
                                <span>Sao chép</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleCopyPublicUrl}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition-colors shadow-2xs cursor-pointer"
                                title="Sao chép link trang web hóa đơn gửi cho khách hàng"
                            >
                                {copiedShareLink ? <Check size={13} className="text-emerald-600" /> : <Link2 size={13} />}
                                <span>{copiedShareLink ? 'Đã chép link' : 'Copy link khách'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenPublicUrl}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                                title="Mở trang web hóa đơn gửi khách"
                            >
                                <Globe size={13} className="text-teal-600" />
                                <span>Trang web</span>
                            </button>
                            <Link
                                href={`/print/sales/invoice/${invoice.id}`}
                                target="_blank"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 transition-colors shadow-2xs"
                            >
                                <Printer size={13} />
                                <span>In phiếu / PDF</span>
                            </Link>
                            {!isCancelled && remainingDebt > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowQrPanel((prev) => !prev)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors shadow-2xs cursor-pointer ${
                                        showQrPanel
                                            ? 'bg-indigo-600 text-white border-indigo-600'
                                            : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                    }`}
                                >
                                    <QrCode size={13} />
                                    <span>VietQR</span>
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={isExportingExcel}
                                onClick={handleExportExcel}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer"
                                title="Xuất hóa đơn ra file Excel (.xlsx)"
                            >
                                <FileSpreadsheet size={13} />
                                <span>{isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenHandoverModal}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition-colors shadow-2xs cursor-pointer"
                                title="Xem & xuất Biên bản bàn giao sản phẩm / dịch vụ & bảng kê Serial / IMEI"
                            >
                                <Barcode size={13} />
                                <span>Xuất BBBG</span>
                            </button>
                        </div>

                        <div className="flex items-center gap-2">
                            {invoice.status !== 'CANCELLED' && canEdit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onEdit(invoice);
                                        onClose();
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Edit size={13} />
                                    <span>{invoice.status === 'DRAFT' ? 'Chỉnh sửa' : 'Điều chỉnh'}</span>
                                </button>
                            )}
                            <Link
                                href={`/sales/invoices/${invoice.id}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors shadow-2xs"
                            >
                                <ExternalLink size={14} />
                                <span>Xem chi tiết hồ sơ</span>
                            </Link>
                        </div>
                    </div>
                }
            >
                {/* Stepper Process */}
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                            Tiến trình Hóa Đơn & Thu Nợ
                        </span>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">Chuyển trạng thái:</span>
                            <select
                                value={invoice.status}
                                onChange={(e) => onStatusChange(invoice.id, e.target.value)}
                                disabled={!canEdit || invoice.status === 'CANCELLED'}
                                className="text-xs font-bold bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 focus:outline-none focus:border-emerald-600 shadow-2xs cursor-pointer"
                            >
                                <option value="DRAFT">Bản nháp</option>
                                <option value="ISSUED">Đã phát hành / Ghi nợ</option>
                                <option value="PARTIAL_PAID">Thanh toán 1 phần</option>
                                <option value="PAID">Đã thanh toán đủ</option>
                                {invoice.status === 'CANCELLED' && <option value="CANCELLED">Đã hủy</option>}
                            </select>
                        </div>
                    </div>

                    {!isCancelled ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            {INVOICE_STEPS.map((step, idx) => {
                                const isDone = idx <= currentStepIndex;
                                const isCurrent = idx === currentStepIndex;
                                return (
                                    <div key={step.key} className="flex flex-col gap-1">
                                        <div className="h-1.5 w-full rounded-full overflow-hidden bg-slate-200">
                                            <div
                                                className={`h-full transition-all duration-300 ${
                                                    isDone
                                                        ? (idx === 3 ? 'bg-emerald-500' : 'bg-indigo-600')
                                                        : 'bg-transparent'
                                                }`}
                                            />
                                        </div>
                                        <span className={`text-[10px] truncate ${isCurrent ? 'font-bold text-slate-900' : isDone ? 'text-slate-700' : 'text-slate-400'}`}>
                                            {step.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-semibold flex items-center gap-2">
                            <XCircle size={14} />
                            <span>Hóa đơn này đã bị hủy bỏ (không phát sinh công nợ).</span>
                        </div>
                    )}
                </div>

                {/* Financial Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Tiền hàng trước thuế
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-slate-800 font-mono mt-0.5 block">
                            {formatMoney(invoice.subTotal)}
                        </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Tiền thuế VAT
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-slate-800 font-mono mt-0.5 block">
                            {formatMoney(invoice.taxAmount)}
                        </span>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 shadow-2xs">
                        <span className="text-[10px] font-bold text-indigo-800 uppercase tracking-wider block">
                            Tổng thanh toán
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-indigo-700 font-mono mt-0.5 block">
                            {formatMoney(invoice.totalAmount)}
                        </span>
                    </div>
                    <div className={`p-3 rounded-xl border shadow-2xs ${remainingDebt > 0 ? 'bg-rose-50/80 border-rose-200' : 'bg-emerald-50/80 border-emerald-200'}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${remainingDebt > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {remainingDebt > 0 ? 'Còn nợ lại' : 'Đã thu đủ 100%'}
                        </span>
                        <span className={`text-sm sm:text-base font-extrabold font-mono mt-0.5 block ${remainingDebt > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {formatMoney(remainingDebt)}
                        </span>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
                    <button
                        type="button"
                        onClick={() => setActiveTab('items')}
                        className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                            activeTab === 'items'
                                ? 'border-emerald-600 text-emerald-700'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Chi tiết Hàng hóa ({invoice.items?.length || 0})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('tasks')}
                        className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                            activeTab === 'tasks'
                                ? 'border-emerald-600 text-emerald-700'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Công việc ({relatedTasks.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('payments')}
                        className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                            activeTab === 'payments'
                                ? 'border-emerald-600 text-emerald-700'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Thanh toán ({paymentAllocations.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('customer')}
                        className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                            activeTab === 'customer'
                                ? 'border-emerald-600 text-emerald-700'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Khách hàng & Người lập
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('notes')}
                        className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                            activeTab === 'notes'
                                ? 'border-emerald-600 text-emerald-700'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Ghi chú & Thẻ Tags
                    </button>
                </div>

                {/* Tab 1: Line Items Table */}
                {activeTab === 'items' && (
                    <div className="space-y-3">
                        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                                        <th className="py-2.5 px-3 w-10 text-center">#</th>
                                        <th className="py-2.5 px-3">Tên sản phẩm / Dịch vụ</th>
                                        <th className="py-2.5 px-2 text-center w-16">ĐVT</th>
                                        <th className="py-2.5 px-2 text-center w-16">SL</th>
                                        <th className="py-2.5 px-3 text-right w-24">Đơn giá</th>
                                        <th className="py-2.5 px-2 text-center w-16">VAT</th>
                                        <th className="py-2.5 px-3 text-right w-28">Thành tiền</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(!invoice.items || invoice.items.length === 0) ? (
                                        <tr>
                                            <td colSpan={7} className="py-8 text-center text-slate-400">
                                                {isLoadingDetails ? 'Đang tải danh sách hàng hóa...' : 'Không có danh sách hàng hóa'}
                                            </td>
                                        </tr>
                                    ) : (
                                        invoice.items.map((item: any, idx: number) => {
                                            const prodName = item.product?.name || item.customName || item.productName || 'Sản phẩm';
                                            return (
                                                <tr key={item.id || idx} className="hover:bg-slate-50/80 transition-colors">
                                                    <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                                                    <td className="py-2.5 px-3">
                                                        <span className="font-semibold text-slate-900 block">{prodName}</span>
                                                        {item.description && (
                                                            <span className="text-[11px] text-slate-500 block">{item.description}</span>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center text-slate-600">{item.product?.unit || item.unit || '--'}</td>
                                                    <td className="py-2.5 px-2 text-center font-bold text-slate-800 font-mono">{item.quantity}</td>
                                                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatMoney(item.unitPrice)}</td>
                                                    <td className="py-2.5 px-2 text-center">
                                                        <TaxBadge rate={item.taxRate} />
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{formatMoney(item.totalPrice)}</td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Tab 2: Related Tasks */}
                {activeTab === 'tasks' && (
                    <div className="space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Công việc liên kết với hóa đơn {invoice.code}
                            </span>
                            <button
                                type="button"
                                onClick={handleOpenTaskModal}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-violet-700 bg-violet-50 border border-violet-200 hover:bg-violet-100 transition-colors cursor-pointer"
                            >
                                <Plus size={12} strokeWidth={2.5} />
                                <span>Tạo việc liên quan</span>
                            </button>
                        </div>

                        {relatedTasks.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 px-4 text-center space-y-2">
                                <CheckSquare size={26} className="mx-auto text-slate-300" />
                                <p className="text-slate-500 text-xs">
                                    {isLoadingDetails ? 'Đang tải công việc liên quan...' : 'Chưa có công việc nào gắn với hóa đơn này.'}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {relatedTasks.map((task: any) => {
                                    const statusMeta = TASK_STATUS_META[task.status] || { label: task.status, className: 'bg-slate-100 text-slate-700 border-slate-200' };
                                    const priorityMeta = TASK_PRIORITY_META[task.priority] || TASK_PRIORITY_META.MEDIUM;
                                    const assigneeNames = task.assignees?.map((a: any) => a.user?.name || a.user?.email).filter(Boolean).join(', ');
                                    const taskOverdue = task.dueDate && task.status !== 'DONE' && task.status !== 'CANCELLED' && new Date(task.dueDate).setHours(0, 0, 0, 0) < new Date().setHours(0, 0, 0, 0);

                                    return (
                                        <div key={task.id} className="p-3 rounded-xl bg-white border border-slate-200 hover:border-violet-300 transition-colors shadow-2xs flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1 space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Link
                                                        href={`/tasks/${task.id}`}
                                                        className={`font-bold text-slate-900 hover:text-emerald-700 hover:underline truncate ${task.status === 'DONE' ? 'line-through text-slate-400' : ''}`}
                                                    >
                                                        {task.title}
                                                    </Link>
                                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.className}`}>
                                                        {statusMeta.label}
                                                    </span>
                                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${priorityMeta.className}`}>
                                                        {priorityMeta.label}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                                    <span className="inline-flex items-center gap-1">
                                                        <User size={11} />
                                                        {assigneeNames || 'Chưa phân công'}
                                                    </span>
                                                    {task.dueDate && (
                                                        <span className={`inline-flex items-center gap-1 font-mono ${taskOverdue ? 'text-rose-600 font-semibold' : ''}`}>
                                                            <Calendar size={11} />
                                                            Hạn: {formatDate(task.dueDate)} {taskOverdue && '(Quá hạn)'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <Link
                                                href={`/tasks/${task.id}`}
                                                className="shrink-0 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-0.5 mt-0.5"
                                            >
                                                <span>Mở</span>
                                                <ArrowRight size={11} />
                                            </Link>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Tab 3: Payment History */}
                {activeTab === 'payments' && (
                    <div className="space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                Lịch sử thanh toán ({formatMoney(invoice.paidAmount || 0)} / {formatMoney(invoice.totalAmount)})
                            </span>
                            {canPay && (
                                <button
                                    type="button"
                                    onClick={handleOpenPaymentModal}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer"
                                >
                                    <Wallet size={12} />
                                    <span>Ghi nhận thanh toán</span>
                                </button>
                            )}
                        </div>

                        {paymentAllocations.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 px-4 text-center space-y-2">
                                <CreditCard size={26} className="mx-auto text-slate-300" />
                                <p className="text-slate-500 text-xs">
                                    {isLoadingDetails ? 'Đang tải lịch sử thanh toán...' : 'Chưa có phiếu thu nào cho hóa đơn này.'}
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                                            <th className="py-2 px-3">Mã phiếu thu</th>
                                            <th className="py-2 px-3">Ngày thu</th>
                                            <th className="py-2 px-3">Hình thức</th>
                                            <th className="py-2 px-3">Ghi chú</th>
                                            <th className="py-2 px-3 text-right">Số tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {paymentAllocations.map((alloc: any) => {
                                            const pay = alloc.payment;
                                            return (
                                                <tr key={alloc.id} className="hover:bg-slate-50/80 transition-colors">
                                                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                                                        {pay?.id ? (
                                                            <Link href={`/sales/payments/${pay.id}`} className="hover:underline">
                                                                {pay.code}
                                                            </Link>
                                                        ) : (pay?.code || '--')}
                                                    </td>
                                                    <td className="py-2.5 px-3 font-mono text-slate-600">
                                                        {pay?.date ? formatDate(pay.date) : formatDate(alloc.createdAt)}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-slate-700">
                                                        {PAYMENT_METHOD_LABELS[pay?.paymentMethod] || pay?.paymentMethod || '--'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-slate-500 max-w-[200px] truncate" title={pay?.notes || ''}>
                                                        {pay?.notes || '--'}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                                        {formatMoney(alloc.amount)}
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

                {/* Tab 4: Customer & Info */}
                {activeTab === 'customer' && (
                    <div className="space-y-3 text-xs">
                        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                                <div className="flex items-center gap-2">
                                    <Building2 size={16} className="text-emerald-600" />
                                    <h4 className="text-xs font-bold text-slate-900">Thông tin Khách hàng</h4>
                                </div>
                                {invoice.customer?.id && (
                                    <Link
                                        href={`/customers/${invoice.customer.id}`}
                                        className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
                                    >
                                        <span>Hồ sơ khách 360°</span>
                                        <ArrowRight size={12} />
                                    </Link>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <span className="text-slate-400 block text-[11px]">Tên khách hàng:</span>
                                    <span className="font-bold text-slate-800 block">{invoice.customer?.name || '--'}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block text-[11px]">Mã số thuế:</span>
                                    <span className="font-mono font-bold text-slate-800">{invoice.customer?.taxCode || '--'}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block text-[11px]">Số điện thoại:</span>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="font-mono font-semibold text-slate-800">{invoice.customer?.phone || '--'}</span>
                                        {invoice.customer?.phone && (
                                            <ClickToCallButton phoneNumber={invoice.customer.phone} size="xs" />
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <span className="text-slate-400 block text-[11px]">Email:</span>
                                    <span className="font-mono text-slate-800 truncate block">{invoice.customer?.email || '--'}</span>
                                </div>
                                <div className="sm:col-span-2">
                                    <span className="text-slate-400 block text-[11px]">Địa chỉ:</span>
                                    <span className="text-slate-700 block">{invoice.customer?.address || '--'}</span>
                                </div>
                            </div>
                        </div>

                        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Đơn hàng gốc (Sales Order):</span>
                                {invoice.order?.code ? (
                                    <Link
                                        href={`/sales/orders/${invoice.orderId}`}
                                        className="font-mono font-bold text-indigo-600 hover:underline"
                                    >
                                        {invoice.order.code}
                                    </Link>
                                ) : (
                                    <span className="text-slate-400">Không liên kết đơn hàng</span>
                                )}
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Nhân viên phụ trách:</span>
                                <span className="font-semibold text-slate-800">{invoice.salesperson?.name || invoice.creator?.name || 'Hệ thống'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Người tạo:</span>
                                <span className="font-semibold text-slate-800">{invoice.creator?.name || 'Hệ thống'}</span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Tab 5: Notes & Tags */}
                {activeTab === 'notes' && (
                    <div className="space-y-3 text-xs">
                        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                            <div>
                                <span className="text-slate-400 block text-[11px]">Ghi chú hóa đơn:</span>
                                <p className="mt-1 p-3 rounded-lg bg-slate-50 border border-slate-100 text-slate-700 whitespace-pre-wrap min-h-[60px]">
                                    {invoice.notes || 'Không có ghi chú.'}
                                </p>
                            </div>
                            {invoice.tags && (
                                <div>
                                    <span className="text-slate-400 block text-[11px] mb-1">Thẻ phân loại (Tags):</span>
                                    <TagDisplay tagsString={invoice.tags} />
                                </div>
                            )}
                            <div className="pt-2 border-t border-slate-100 flex justify-between text-slate-500">
                                <span>Ngày tạo: <strong className="font-mono text-slate-700">{formatDate(invoice.createdAt)}</strong></span>
                                <span>Cập nhật: <strong className="font-mono text-slate-700">{formatDate(invoice.updatedAt)}</strong></span>
                            </div>
                        </div>
                    </div>
                )}
            </Drawer>

            {/* Quick Payment Modal */}
            <Modal
                isOpen={isPaymentModalOpen}
                onClose={() => !isSavingPayment && setIsPaymentModalOpen(false)}
                title={`Ghi Nhận Thanh Toán — ${invoice.code}`}
                maxWidth="520px"
            >
                <div className="space-y-4">
                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <div className="flex justify-between text-slate-600">
                            <span>Khách hàng:</span>
                            <span className="font-bold text-slate-900 truncate max-w-[260px]">{invoice.customer?.name || '--'}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>Tổng hóa đơn:</span>
                            <span className="font-mono font-bold text-slate-900">{formatMoney(invoice.totalAmount)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>Đã thu trước đó:</span>
                            <span className="font-mono font-bold text-emerald-700">{formatMoney(invoice.paidAmount || 0)}</span>
                        </div>
                        <div className="h-px bg-slate-200 my-1" />
                        <div className="flex justify-between text-slate-900 font-bold items-center">
                            <span className="uppercase tracking-wider text-[11px]">Còn phải thu:</span>
                            <span className="font-mono text-base font-black text-rose-600">{formatMoney(remainingDebt)}</span>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                            <label className="block text-xs font-bold text-slate-700">
                                Số tiền thực thu (VNĐ) <span className="text-rose-500">*</span>
                            </label>
                            <button
                                type="button"
                                onClick={() => setPaymentData({ ...paymentData, amount: remainingDebt })}
                                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                            >
                                Điền hết nợ ({formatMoney(remainingDebt)})
                            </button>
                        </div>
                        <input
                            type="number"
                            step="any"
                            min="1"
                            max={remainingDebt}
                            value={paymentData.amount || ''}
                            onChange={(e) => setPaymentData({ ...paymentData, amount: Number(e.target.value) })}
                            className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                            placeholder="Nhập số tiền..."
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
                        <label className="block text-xs font-bold text-slate-700">Ghi chú phiếu thu</label>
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
                                    <span>Xác Nhận & Lưu Phiếu Thu</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Quick Create Related Task Modal */}
            <Modal
                isOpen={isTaskModalOpen}
                onClose={() => !isSavingTask && setIsTaskModalOpen(false)}
                title="Tạo Việc Liên Quan"
                maxWidth="600px"
            >
                <div className="flex flex-col gap-3.5 text-slate-800">
                    {/* Linked Invoice Context */}
                    <div className="px-3 py-2 rounded-lg bg-violet-50 border border-violet-200/80 flex items-center justify-between gap-2 text-xs">
                        <span className="text-violet-900 font-medium truncate">
                            Liên kết hóa đơn: <strong className="font-mono text-violet-700">{invoice.code}</strong>
                            {invoice.customer?.name ? ` • ${invoice.customer.name}` : ''}
                        </span>
                    </div>

                    {/* Task Title */}
                    <div>
                        <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                            <span>Tên công việc <span className="text-rose-500 font-bold">*</span></span>
                        </label>
                        <input
                            type="text"
                            value={taskTitle}
                            onChange={(e) => setTaskTitle(e.target.value)}
                            autoFocus
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 shadow-2xs"
                            placeholder="VD: Giao hàng / Xuất hóa đơn VAT / Thu hồi công nợ..."
                        />
                    </div>

                    {/* Task Description */}
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Mô tả chi tiết
                        </label>
                        <textarea
                            value={taskDescription}
                            onChange={(e) => setTaskDescription(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 resize-y shadow-2xs leading-relaxed"
                            placeholder="Ghi chú thêm thông tin, hướng dẫn thực hiện..."
                        />
                    </div>

                    {/* Assignees & Observers */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người phụ trách
                            </label>
                            <UserMultiSelect
                                users={users}
                                selectedUserIds={selectedAssignees}
                                onChange={setSelectedAssignees}
                                placeholder="Chọn người phụ trách..."
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người theo dõi
                            </label>
                            <UserMultiSelect
                                users={users}
                                selectedUserIds={selectedObservers}
                                onChange={setSelectedObservers}
                                placeholder="Chọn người theo dõi..."
                            />
                        </div>
                    </div>

                    {/* Priority, Start Date, Deadline */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Mức độ ưu tiên
                            </label>
                            <select
                                value={taskPriority}
                                onChange={(e) => setTaskPriority(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs cursor-pointer text-slate-700"
                            >
                                <option value="LOW">🟢 Thấp (Low)</option>
                                <option value="MEDIUM">🔵 Trung Bình (Medium)</option>
                                <option value="HIGH">🟠 Cao (High)</option>
                                <option value="URGENT">🔴 Khẩn Cấp (Urgent)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Ngày bắt đầu
                            </label>
                            <input
                                type="date"
                                value={taskStartDate}
                                onChange={(e) => setTaskStartDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Deadline
                            </label>
                            <input
                                type="date"
                                value={taskDueDate}
                                onChange={(e) => setTaskDueDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                    </div>

                    {/* Recurrence Section */}
                    <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 transition-all">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={isRecurring}
                                onChange={(e) => setIsRecurring(e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                            />
                            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                <span>Lặp lại định kỳ</span>
                                {isRecurring && (
                                    <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded-full">
                                        Đang bật
                                    </span>
                                )}
                            </span>
                        </label>

                        {isRecurring && (
                            <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-col gap-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                            Tần suất lặp
                                        </label>
                                        <select
                                            value={recurrenceFreq}
                                            onChange={(e) => setRecurrenceFreq(e.target.value)}
                                            className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                        >
                                            <option value="DAILY">Hàng ngày</option>
                                            <option value="MONTHLY">Hàng tháng</option>
                                            <option value="QUARTERLY">Mỗi 3 tháng (Quý)</option>
                                            <option value="BIANNUALLY">Mỗi 6 tháng (Nửa năm)</option>
                                            <option value="YEARLY">Hàng năm</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                            Số lần lặp thêm
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            value={recurrenceCount}
                                            onChange={(e) => setRecurrenceCount(parseInt(e.target.value, 10) || 1)}
                                            className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                        />
                                    </div>
                                </div>
                                <p className="text-[11px] text-slate-500 italic">
                                    * Hệ thống sẽ tự động tạo 1 công việc gốc và <strong>{recurrenceCount || 0}</strong> công việc định kỳ tiếp theo.
                                </p>

                                {previewDates.length > 0 && (
                                    <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                                        <div className="text-[11px] font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                                            <span>Lịch trình dự kiến:</span>
                                            <span className="text-[10px] text-emerald-600 font-mono font-semibold">{previewDates.length} mốc thời gian</span>
                                        </div>
                                        <div className="flex flex-col gap-1 max-h-[100px] overflow-y-auto pr-1 custom-scrollbar">
                                            {previewDates.map((d, index) => (
                                                <div
                                                    key={index}
                                                    className="flex items-center justify-between text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-100 text-slate-600"
                                                >
                                                    <span className={index === 0 ? 'font-bold text-emerald-700' : 'text-slate-600'}>
                                                        {index === 0 ? 'Lần 1 (Gốc):' : `Lần ${index + 1}:`}
                                                    </span>
                                                    <span className="font-mono font-medium">{formatDate(d)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-end gap-2.5 pt-2.5 border-t border-slate-200/80 mt-1">
                        <button
                            type="button"
                            onClick={() => setIsTaskModalOpen(false)}
                            disabled={isSavingTask}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Hủy
                        </button>
                        <button
                            type="button"
                            onClick={handleCreateRelatedTask}
                            disabled={isSavingTask || !taskTitle.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                            {isSavingTask ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                                    <span>Đang tạo...</span>
                                </>
                            ) : (
                                <>
                                    <Plus size={14} strokeWidth={2.5} />
                                    <span>Tạo Việc</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* VietQR Large Scannable Modal */}
            <Modal
                isOpen={showQrPanel && !isCancelled && remainingDebt > 0}
                onClose={() => setShowQrPanel(false)}
                title={
                    <span className="flex items-center gap-2">
                        <QrCode size={17} className="text-indigo-600" />
                        <span>Mã VietQR Thanh Toán — {invoice.code}</span>
                    </span>
                }
                maxWidth="520px"
                closeOnBackdropClick
            >
                {bankInfo?.accountNumber ? (() => {
                    const qrMemo = `TT ${invoice.code}`;
                    const qrAmount = Math.round(remainingDebt);
                    const qrOnlyUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankInfo.bankBin)}-${encodeURIComponent(bankInfo.accountNumber)}-qr_only.png?amount=${qrAmount}&addInfo=${encodeURIComponent(qrMemo)}&accountName=${encodeURIComponent(bankInfo.accountName || '')}`;
                    const compactCardUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankInfo.bankBin)}-${encodeURIComponent(bankInfo.accountNumber)}-compact2.png?amount=${qrAmount}&addInfo=${encodeURIComponent(qrMemo)}&accountName=${encodeURIComponent(bankInfo.accountName || '')}`;
                    const activeQrUrl = qrTemplate === 'qr_only' ? qrOnlyUrl : compactCardUrl;

                    const copyValue = (key: string, text: string, label: string) => {
                        navigator.clipboard.writeText(text);
                        setCopiedField(key);
                        toast.success(`Đã sao chép ${label}`);
                        setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1800);
                    };

                    return (
                        <div className="space-y-4">
                            {/* Template Switcher */}
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-500">Chế độ hiển thị QR:</span>
                                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                                    <button
                                        type="button"
                                        onClick={() => setQrTemplate('qr_only')}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            qrTemplate === 'qr_only'
                                                ? 'bg-white text-indigo-700 shadow-2xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        QR Lớn (Dễ quét)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQrTemplate('compact2')}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            qrTemplate === 'compact2'
                                                ? 'bg-white text-indigo-700 shadow-2xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Thẻ VietQR (Gửi khách)
                                    </button>
                                </div>
                            </div>

                            {/* Large QR Display */}
                            <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                <div className="bg-white p-3.5 rounded-2xl border border-indigo-200 shadow-sm flex items-center justify-center">
                                    <img
                                        src={activeQrUrl}
                                        alt={`VietQR ${invoice.code}`}
                                        className={
                                            qrTemplate === 'qr_only'
                                                ? 'w-64 h-64 sm:w-72 sm:h-72 object-contain'
                                                : 'w-72 sm:w-80 h-auto object-contain'
                                        }
                                    />
                                </div>
                                <p className="text-[11px] text-slate-500 mt-2.5 text-center">
                                    Quét mã bằng ứng dụng Ngân hàng để điền sẵn số tiền và nội dung chuyển khoản.
                                </p>
                            </div>

                            {/* Bank Info Details */}
                            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Ngân hàng</span>
                                    <strong className="text-slate-900">{bankInfo.bankName || bankInfo.bankBin}</strong>
                                </div>
                                {bankInfo.accountName && (
                                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                        <span className="text-slate-500">Chủ tài khoản</span>
                                        <strong className="text-slate-900 text-right">{bankInfo.accountName}</strong>
                                    </div>
                                )}
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Số tài khoản</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-slate-900 text-[13px]">{bankInfo.accountNumber}</strong>
                                        <button
                                            type="button"
                                            onClick={() => copyValue('account', bankInfo.accountNumber, 'số tài khoản')}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer"
                                        >
                                            {copiedField === 'account' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'account' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Số tiền còn thu</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-rose-600 text-sm font-black">{formatMoney(remainingDebt)}</strong>
                                        <button
                                            type="button"
                                            onClick={() => copyValue('amount', String(qrAmount), 'số tiền')}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer"
                                        >
                                            {copiedField === 'amount' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'amount' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between py-1">
                                    <span className="text-slate-500">Nội dung CK</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-emerald-700">{qrMemo}</strong>
                                        <button
                                            type="button"
                                            onClick={() => copyValue('memo', qrMemo, 'nội dung chuyển khoản')}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer"
                                        >
                                            {copiedField === 'memo' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'memo' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() =>
                                        copyValue(
                                            'all',
                                            `STK: ${bankInfo.accountNumber} (${bankInfo.bankName || bankInfo.bankBin})${bankInfo.accountName ? ` - ${bankInfo.accountName}` : ''} - So tien: ${qrAmount} VND - Noi dung: ${qrMemo}`,
                                            'thông tin chuyển khoản'
                                        )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                                >
                                    <Copy size={13} />
                                    <span>Chép thông tin CK</span>
                                </button>
                                <div className="flex items-center gap-2">
                                    <a
                                        href={compactCardUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                                    >
                                        <Download size={13} />
                                        <span>Mở ảnh gửi khách</span>
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setShowQrPanel(false)}
                                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-colors cursor-pointer"
                                    >
                                        Đóng
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })() : (
                    <div className="text-xs text-slate-600 py-4 text-center">
                        Chưa cấu hình Tài khoản Ngân hàng công ty trong mục Kế toán / Tài khoản &amp; Quỹ (<code>FinanceAccount</code>) hoặc Thiết lập chung (<code>BANK_ACCOUNT_NUMBER</code>).
                    </div>
                )}
            </Modal>

            {/* Biên Bản Bàn Giao Sản Phẩm / Dịch Vụ & Bảng Kê Serial / IMEI */}
            <SerialsHandoverPdfModal
                isOpen={showHandoverModal}
                onClose={() => setShowHandoverModal(false)}
                invoice={invoice}
                settings={settings}
            />
        </>
    );
}
