'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Modal } from '@/app/components/ui/Modal';
import { 
    CheckSquare, 
    Clock, 
    CheckCircle2, 
    XCircle, 
    AlertTriangle, 
    Layers, 
    User, 
    DollarSign, 
    RefreshCw,
    Plus,
    X,
    Shield,
    ExternalLink
} from 'lucide-react';
import { fetchApprovalCenterData, handleApproveReject, submitNewApprovalRequest } from './actions';

type ApprovalEntityType = 'EXPENSE' | 'PURCHASE_BILL' | 'PURCHASE_PAYMENT' | 'CASH_TRANSACTION';

const ENTITY_TYPE_LABELS: Record<string, string> = {
    EXPENSE: 'Phiếu Chi Phí',
    PURCHASE_BILL: 'Hóa Đơn Mua Hàng',
    PURCHASE_PAYMENT: 'Ủy Nhiệm Chi NCC',
    CASH_TRANSACTION: 'Giao Dịch Sổ Quỹ',
    SALES_ESTIMATE: 'Báo Giá Bán Hàng',
    SALES_ORDER: 'Đơn Đặt Hàng Bán',
    SALES_INVOICE: 'Hóa Đơn Bán Hàng',
    PURCHASE_ORDER: 'Đơn Đặt Hàng Mua',
    PAYROLL: 'Bảng Lương',
    PAYMENT_REQUEST: 'Đề Nghị Thanh Toán',
};

const ROLE_LABELS: Record<string, string> = {
    MANAGER: 'Trưởng Bộ Phận / Manager',
    CFO: 'Giám Đốc Tài Chính / CFO',
    CEO: 'Tổng Giám Đốc / CEO',
    DIRECTOR: 'Ban Giám Đốc',
    ADMIN: 'Quản Trị Hệ Thống / Admin',
    ACCOUNTANT: 'Kế Toán Trưởng',
};

const getEntityTypeLabel = (entityType: string) => {
    return ENTITY_TYPE_LABELS[(entityType || '').toUpperCase()] || entityType;
};

const getRoleLabel = (role: string) => {
    return ROLE_LABELS[(role || '').toUpperCase()] || role;
};

const getEntityLink = (entityType: string, entityId: string) => {
    if (!entityId || entityId.startsWith('REQ-')) return null;
    if (entityType === 'EXPENSE') return `/sales/expenses/${entityId}`;
    if (entityType === 'PURCHASE_BILL') return `/purchasing/bills/${entityId}`;
    if (entityType === 'PURCHASE_PAYMENT') return `/purchasing/payments/${entityId}`;
    if (entityType === 'CASH_TRANSACTION') return `/accounting/cash-book`;
    if (entityType === 'SALES_ESTIMATE') return `/sales/estimates/${entityId}`;
    if (entityType === 'SALES_ORDER') return `/sales/orders/${entityId}`;
    if (entityType === 'SALES_INVOICE') return `/sales/invoices/${entityId}`;
    if (entityType === 'PURCHASE_ORDER') return `/purchasing/orders/${entityId}`;
    return null;
};

export default function ApprovalCenterClient() {
    const [requests, setRequests] = useState<any[]>([]);
    const [rules, setRules] = useState<any[]>([]);
    const [candidateDocs, setCandidateDocs] = useState<Record<ApprovalEntityType, Array<{ id: string; label: string; amount: number }>>>({
        EXPENSE: [],
        PURCHASE_BILL: [],
        PURCHASE_PAYMENT: [],
        CASH_TRANSACTION: [],
    });
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

    // Create Request Modal
    const [showModal, setShowModal] = useState(false);
    const [entityType, setEntityType] = useState<ApprovalEntityType>('EXPENSE');
    const [selectedEntityId, setSelectedEntityId] = useState('');
    const [title, setTitle] = useState('');
    const [amount, setAmount] = useState<number>(0);
    const [saving, setSaving] = useState(false);

    // Reject Reason Modal
    const [rejectTarget, setRejectTarget] = useState<any | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectSubmitting, setRejectSubmitting] = useState(false);

    const loadData = async () => {
        setLoading(true);
        const res = await fetchApprovalCenterData();
        if (res.success) {
            setRequests(res.requests || []);
            setRules(res.rules || []);
            if (res.candidateDocs) setCandidateDocs(res.candidateDocs);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
    };

    const handleApprove = async (requestId: string) => {
        if (!await confirmModal('Xác nhận DUYỆT yêu cầu này?')) return;

        setActionLoadingId(requestId);
        const res = await handleApproveReject({ requestId, decision: 'APPROVED' });
        setActionLoadingId(null);

        if (res.success) {
            toast.success('Đã phê duyệt yêu cầu thành công');
            loadData();
            window.dispatchEvent(new Event('approvals:updated'));
        } else {
            toast.error(res.error || 'Lỗi xử lý phê duyệt');
        }
    };

    const handleOpenRejectModal = (req: any) => {
        setRejectTarget(req);
        setRejectReason('');
    };

    const handleConfirmReject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!rejectTarget) return;
        if (!rejectReason.trim()) {
            toast.warning('Vui lòng nhập lý do từ chối yêu cầu');
            return;
        }

        setRejectSubmitting(true);
        setActionLoadingId(rejectTarget.id);
        const res = await handleApproveReject({
            requestId: rejectTarget.id,
            decision: 'REJECTED',
            notes: rejectReason.trim(),
        });
        setRejectSubmitting(false);
        setActionLoadingId(null);

        if (res.success) {
            toast.success('Đã từ chối yêu cầu phê duyệt');
            setRejectTarget(null);
            setRejectReason('');
            loadData();
            window.dispatchEvent(new Event('approvals:updated'));
        } else {
            toast.error(res.error || 'Lỗi xử lý từ chối');
        }
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || amount <= 0) {
            toast.warning('Vui lòng nhập đầy đủ tiêu đề và số tiền hợp lệ');
            return;
        }

        setSaving(true);
        const res = await submitNewApprovalRequest({
            entityType,
            entityId: selectedEntityId || `REQ-${Date.now()}`,
            title,
            amount: Number(amount)
        });
        setSaving(false);

        if (res.success) {
            setShowModal(false);
            setSelectedEntityId('');
            setTitle('');
            setAmount(0);
            loadData();
            window.dispatchEvent(new Event('approvals:updated'));
        } else {
            toast.error(res.error || 'Lỗi khi gửi yêu cầu');
        }
    };

    const filteredRequests = requests.filter(r => statusFilter === 'ALL' || r.status === statusFilter);
    const { paginatedItems: paginatedRequests, paginationProps, setCurrentPage } = usePagination(filteredRequests, 15, { scrollToTop: false });
    useEffect(() => { setCurrentPage(1); }, [statusFilter, setCurrentPage]);

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'PENDING':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Chờ phê duyệt</span>;
            case 'APPROVED':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Đã duyệt hoàn tất</span>;
            case 'REJECTED':
                return <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 flex items-center gap-1"><XCircle className="w-3.5 h-3.5" /> Bị từ chối</span>;
            default:
                return <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">{status}</span>;
        }
    };

    const activeRules = rules.filter((r) => r.isEnabled !== false);
    const displayRules = activeRules.reduce((acc: any[], rule: any) => {
        const key = `${rule.stepOrder}-${rule.requiredRole}-${rule.minAmount}-${rule.maxAmount ?? 'MAX'}`;
        if (!acc.some((item) => item._key === key)) {
            acc.push({ ...rule, _key: key, entityTypes: [rule.entityType] });
        } else {
            const existing = acc.find((item) => item._key === key);
            if (existing && !existing.entityTypes.includes(rule.entityType)) {
                existing.entityTypes.push(rule.entityType);
            }
        }
        return acc;
    }, []).sort((a, b) => (a.stepOrder || 0) - (b.stepOrder || 0) || (a.minAmount || 0) - (b.minAmount || 0));

    return (
        <div className="max-w-[1600px] mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div>
                    <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm">
                        <Shield className="w-5 h-5" /> Kiểm Soát Tài Chính &amp; Quản Trị Doanh Nghiệp
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">Trung Tâm Phê Duyệt Chi Tiêu Đa Cấp</h1>
                    <p className="text-slate-500 text-xs sm:text-sm mt-1">
                        Quy trình phê duyệt chi tiêu tự động theo ma trận hạn mức được cấu hình trong hệ thống
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setShowModal(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" /> Tạo Yêu Cầu Duyệt Chi
                    </button>
                </div>
            </div>

            {/* Approval Rules Overview Banner (Driven by DB ApprovalRule records) */}
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-emerald-600" /> Ma Trận Hạn Mức Phê Duyệt Hiện Hành (Approval Matrix)
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500">
                        {activeRules.length > 0 ? `${displayRules.length} mức duyệt đang áp dụng` : 'Chưa có quy tắc tùy chỉnh'}
                    </span>
                </div>
                {displayRules.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                        {displayRules.map((rule: any, idx: number) => {
                            const minAmt = Number(rule.minAmount || 0);
                            const maxAmt = rule.maxAmount !== null && rule.maxAmount !== undefined ? Number(rule.maxAmount) : null;
                            const rangeText = maxAmt !== null
                                ? minAmt > 0
                                    ? `${formatCurrency(minAmt)} – ${formatCurrency(maxAmt)}`
                                    : `Dưới ${formatCurrency(maxAmt)}`
                                : minAmt > 0
                                ? `Từ ${formatCurrency(minAmt)} trở lên`
                                : 'Mọi giá trị';

                            return (
                                <div key={rule.id || idx} className="p-3.5 bg-white rounded-xl border border-slate-200 text-xs flex flex-col justify-between gap-1.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-slate-900">
                                                Cấp {rule.stepOrder || idx + 1}: {getRoleLabel(rule.requiredRole)}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                                                {rule.requiredRole}
                                            </span>
                                        </div>
                                        <p className="text-slate-500 mt-1">
                                            Hạn mức duyệt: <strong className="text-slate-800 font-mono">{rangeText}</strong>
                                        </p>
                                    </div>
                                    {rule.entityTypes?.length > 0 && (
                                        <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                                            {rule.entityTypes.map((et: string) => (
                                                <span key={et} className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                                    {getEntityTypeLabel(et)}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="p-4 bg-white rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                        Chưa có quy tắc hạn mức phê duyệt nào được kích hoạt trong hệ thống.
                    </div>
                )}
            </div>

            {/* Filter */}
            <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap gap-2">
                    {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                        <button
                            key={st}
                            onClick={() => setStatusFilter(st)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                statusFilter === st
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {st === 'ALL' ? 'Tất cả' : st === 'PENDING' ? 'Chờ duyệt' : st === 'APPROVED' ? 'Đã duyệt' : 'Từ chối'}
                        </button>
                    ))}
                </div>
                <button onClick={loadData} className="p-2 text-slate-500 hover:bg-slate-100 rounded-xl cursor-pointer" title="Làm mới danh sách">
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
                </button>
            </div>

            {/* Request List */}
            <div className="space-y-4">
                {filteredRequests.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
                        <CheckSquare className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="font-semibold text-base">Chưa có yêu cầu phê duyệt nào</p>
                    </div>
                ) : (
                    paginatedRequests.map((req) => (
                        <div key={req.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-md">
                                            {getEntityTypeLabel(req.entityType)}
                                        </span>
                                        <h3 className="font-bold text-slate-900 text-base">{req.title}</h3>
                                        {(() => {
                                            const docUrl = getEntityLink(req.entityType, req.entityId);
                                            return docUrl ? (
                                                <Link
                                                    href={docUrl}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 no-underline"
                                                >
                                                    <ExternalLink size={11} /> Xem chứng từ gốc
                                                </Link>
                                            ) : null;
                                        })()}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Người tạo: <strong>{req.requestedBy?.name || 'Hệ thống'}</strong> • Tạo lúc: {new Date(req.createdAt).toLocaleString('vi-VN')}
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-xl font-bold text-rose-600 font-mono">
                                        {formatCurrency(req.requestedAmount)}
                                    </span>
                                    {getStatusBadge(req.status)}
                                </div>
                            </div>

                            {/* Approval Steps Progression & Rejection Note */}
                            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                                <div className="flex items-center gap-3">
                                    <span className="font-semibold">Tiến trình phê duyệt:</span>
                                    <span className="bg-slate-100 px-3 py-1 rounded-full font-bold text-slate-700">
                                        Bước {req.currentStep} / {req.totalSteps}
                                    </span>
                                </div>
                                {req.status === 'REJECTED' && (() => {
                                    const rejectedLog = (req.stepLogs || []).find((l: any) => l.action === 'REJECT' && l.notes);
                                    return rejectedLog ? (
                                        <span className="text-xs text-rose-700 bg-rose-50 border border-rose-200/70 px-3 py-1 rounded-lg">
                                            Lý do từ chối: <strong>{rejectedLog.notes}</strong>
                                        </span>
                                    ) : null;
                                })()}
                            </div>

                            {/* Actions if PENDING */}
                            {req.status === 'PENDING' && (
                                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                                    <button
                                        onClick={() => handleOpenRejectModal(req)}
                                        disabled={actionLoadingId === req.id}
                                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                                    >
                                        <XCircle className="w-4 h-4" /> Từ Chối
                                    </button>
                                    <button
                                        onClick={() => handleApprove(req.id)}
                                        disabled={actionLoadingId === req.id}
                                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                                    >
                                        <CheckCircle2 className="w-4 h-4" /> Duyệt Bước Này
                                    </button>
                                </div>
                            )}
                        </div>
                    ))
                )}
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>

            {/* Reject Reason Modal */}
            <Modal
                isOpen={!!rejectTarget}
                onClose={() => !rejectSubmitting && setRejectTarget(null)}
                title="Từ Chối Yêu Cầu Phê Duyệt"
                maxWidth="480px"
            >
                <form onSubmit={handleConfirmReject} className="space-y-4 text-xs font-sans">
                    {rejectTarget && (
                        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1">
                            <div className="font-bold text-slate-900">{rejectTarget.title}</div>
                            <div className="flex items-center justify-between text-slate-600">
                                <span>{getEntityTypeLabel(rejectTarget.entityType)}</span>
                                <span className="font-mono font-bold text-rose-600">{formatCurrency(rejectTarget.requestedAmount)}</span>
                            </div>
                        </div>
                    )}
                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">
                            Lý do từ chối <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                            rows={3}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Nhập lý do từ chối để người đề nghị nắm rõ và bổ sung/điều chỉnh..."
                            required
                            className="w-full p-3 bg-white border border-slate-300 rounded-xl outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 text-slate-900 resize-y"
                        />
                    </div>
                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                        <button
                            type="button"
                            disabled={rejectSubmitting}
                            onClick={() => setRejectTarget(null)}
                            className="h-9 px-4 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="submit"
                            disabled={rejectSubmitting}
                            className="h-9 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                        >
                            {rejectSubmitting ? 'Đang xử lý...' : 'Xác Nhận Từ Chối'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Create Modal */}
            <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Tạo Yêu Cầu Duyệt Chi" maxWidth="520px">
                <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs font-sans">
                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Loại chứng từ</label>
                        <select
                            value={entityType}
                            onChange={(e) => {
                                setEntityType(e.target.value as ApprovalEntityType);
                                setSelectedEntityId('');
                            }}
                            className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-emerald-500"
                        >
                            <option value="EXPENSE">Phiếu Chi Phí (Expense)</option>
                            <option value="PURCHASE_BILL">Hóa Đơn Mua Hàng (Purchase Bill)</option>
                            <option value="PURCHASE_PAYMENT">Ủy Nhiệm Chi Mua Hàng</option>
                            <option value="CASH_TRANSACTION">Giao Dịch Sổ Quỹ</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Chọn chứng từ liên kết thực tế (Tùy chọn)</label>
                        <select
                            value={selectedEntityId}
                            onChange={(e) => {
                                const docId = e.target.value;
                                setSelectedEntityId(docId);
                                const found = (candidateDocs[entityType] || []).find((d) => d.id === docId);
                                if (found) {
                                    setTitle(`Duyệt ${found.label}`);
                                    if (found.amount > 0) setAmount(found.amount);
                                }
                            }}
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-medium text-slate-800 outline-none focus:border-emerald-500"
                        >
                            <option value="">-- Nhập tự do hoặc chọn chứng từ có sẵn --</option>
                            {(candidateDocs[entityType] || []).map((doc) => (
                                <option key={doc.id} value={doc.id}>
                                    {doc.label} ({formatCurrency(doc.amount)})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">
                            Tiêu đề yêu cầu <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="VD: Duyệt thanh toán hóa đơn mua hàng..."
                            required
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl outline-none focus:border-emerald-500 text-slate-900"
                        />
                    </div>

                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">
                            Số tiền đề nghị (VNĐ) <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="number"
                            min="1000"
                            value={amount || ''}
                            onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                            placeholder="VD: 15000000"
                            required
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl outline-none focus:border-emerald-500 font-bold font-mono text-rose-600"
                        />
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setShowModal(false)}
                            className="h-9 px-4 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                        >
                            {saving ? 'Đang gửi...' : 'Gửi Yêu Cầu Duyệt'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
