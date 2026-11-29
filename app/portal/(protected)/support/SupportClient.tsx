'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
    LifeBuoy,
    Send,
    Wrench,
    Receipt,
    FileSignature,
    HelpCircle,
    CheckCircle2,
    AlertCircle,
    Phone,
    Mail,
    Clock,
    MessageSquare,
    ChevronDown,
    ChevronUp,
    UserCheck,
    Users,
} from 'lucide-react';
import { submitPortalSupportRequestAction, addCustomerSupportFollowupAction } from './actions';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';
import {
    PortalSupportPayload,
    PortalSupportType,
    SUPPORT_STATUS_META,
    SUPPORT_TYPE_LABELS,
} from '@/lib/portal-support';

export interface SupportHistoryItem extends PortalSupportPayload {
    id: string;
    createdAt: string;
}

export interface EligibleStaffOption {
    id: string;
    name: string;
    roleLabel: string;
    isAccountManager: boolean;
    isManagement: boolean;
    eligibleTypes: PortalSupportType[];
}

interface SupportClientProps {
    defaultType?: string;
    defaultReference?: string;
    defaultProduct?: string;
    defaultPhone?: string;
    serialOptions: { serialNumber: string; productName: string }[];
    staffOptions: EligibleStaffOption[];
    managementCcNames: string[];
    history: SupportHistoryItem[];
    companyName: string;
    companyPhone?: string;
    companyEmail?: string;
    managers: { id: string; name: string; email: string }[];
}

const CATEGORIES = [
    { id: 'RMA' as const, label: 'Bảo hành / RMA', icon: Wrench, color: 'text-amber-700 bg-amber-50 border-amber-200' },
    { id: 'BILLING' as const, label: 'Công nợ / Hóa đơn', icon: Receipt, color: 'text-rose-700 bg-rose-50 border-rose-200' },
    { id: 'QUOTE' as const, label: 'Báo giá / Đặt hàng', icon: FileSignature, color: 'text-sky-700 bg-sky-50 border-sky-200' },
    { id: 'TECHNICAL' as const, label: 'Hỗ trợ Kỹ thuật', icon: HelpCircle, color: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
];

const TYPE_BADGE: Record<string, string> = {
    RMA: 'bg-amber-100 text-amber-800',
    BILLING: 'bg-rose-100 text-rose-700',
    QUOTE: 'bg-sky-100 text-sky-700',
    TECHNICAL: 'bg-indigo-100 text-indigo-700',
    OTHER: 'bg-slate-100 text-slate-700',
};

export default function SupportClient({
    defaultType = 'RMA',
    defaultReference = '',
    defaultProduct = '',
    defaultPhone = '',
    serialOptions,
    staffOptions,
    managementCcNames,
    history,
    companyName,
    companyPhone,
    companyEmail,
    managers,
}: SupportClientProps) {
    const router = useRouter();
    const validInitType: PortalSupportType = CATEGORIES.some((c) => c.id === defaultType)
        ? (defaultType as PortalSupportType)
        : 'RMA';

    const [type, setType] = useState<PortalSupportType>(validInitType);
    const [assignedUserId, setAssignedUserId] = useState<string>(
        staffOptions.find((s) => s.isAccountManager)?.id || ''
    );
    const [reference, setReference] = useState(defaultReference);
    const [subject, setSubject] = useState(
        defaultReference
            ? validInitType === 'RMA'
                ? `Yêu cầu bảo hành thiết bị ${defaultProduct ? defaultProduct + ' - ' : ''}${defaultReference}`
                : validInitType === 'QUOTE'
                ? `Phản hồi báo giá ${defaultReference}`
                : ''
            : ''
    );
    const [contactPhone, setContactPhone] = useState(defaultPhone);
    const [message, setMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [expandedTicketId, setExpandedTicketId] = useState<string | null>(history[0]?.id || null);
    const [followupText, setFollowupText] = useState<Record<string, string>>({});
    const [sendingFollowup, setSendingFollowup] = useState<string | null>(null);

    // Filter eligible staff dynamically for the currently selected category
    const filteredStaffOptions = useMemo(() => {
        return staffOptions.filter((s) => s.eligibleTypes.includes(type));
    }, [staffOptions, type]);

    // If previously selected staff is not eligible for newly picked category, reset to auto
    useEffect(() => {
        if (assignedUserId && !filteredStaffOptions.some((s) => s.id === assignedUserId)) {
            setAssignedUserId('');
        }
    }, [assignedUserId, filteredStaffOptions]);

    const pagination = usePortalPagination(history, 6);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setFeedback(null);
        const res = await submitPortalSupportRequestAction({
            type,
            subject,
            reference,
            contactPhone,
            message,
            assignedUserId: assignedUserId || undefined,
        });
        if (res.success) {
            setFeedback({
                type: 'success',
                text: `Đã tạo yêu cầu ${res.ticketCode || ''} & giao công việc cho ${res.assignedToName || 'bộ phận phụ trách'}${res.ccCount ? ` (đã CC ${res.ccCount} quản lý theo dõi)` : ''}!`,
            });
            setSubject('');
            setReference('');
            setMessage('');
            router.refresh();
        } else {
            setFeedback({ type: 'error', text: res.error || 'Có lỗi xảy ra.' });
        }
        setSubmitting(false);
    };

    const handleSendFollowup = async (noteId: string) => {
        const text = (followupText[noteId] || '').trim();
        if (!text) return;
        setSendingFollowup(noteId);
        const res = await addCustomerSupportFollowupAction(noteId, text);
        if (res.success) {
            setFollowupText((prev) => ({ ...prev, [noteId]: '' }));
            router.refresh();
        }
        setSendingFollowup(null);
    };

    return (
        <div className="space-y-6 pb-8">
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
                    <LifeBuoy size={22} />
                </div>
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Trung Tâm Hỗ Trợ & Yêu Cầu Bảo Hành</h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Chọn nhân viên hỗ trợ trực tiếp — hệ thống tự động tạo công việc giao xử lý, CC Ban quản lý và cập nhật phản hồi 2 chiều.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Left: Support Request Form */}
                <form
                    onSubmit={handleSubmit}
                    className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5 h-fit"
                >
                    <div className="pb-3 border-b border-slate-100">
                        <h2 className="text-base font-bold text-slate-900">Tạo Yêu Cầu Mới</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Lựa chọn loại yêu cầu và nhân viên hỗ trợ phù hợp. Ban quản lý luôn được CC giám sát tiến độ.
                        </p>
                    </div>

                    {feedback && (
                        <div
                            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                                feedback.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-rose-50 border-rose-200 text-rose-800'
                            }`}
                        >
                            {feedback.type === 'success' ? (
                                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                            ) : (
                                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                            )}
                            <span>{feedback.text}</span>
                        </div>
                    )}

                    {/* Category Selector */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-2">1. Chọn loại yêu cầu</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {CATEGORIES.map((cat) => {
                                const Icon = cat.icon;
                                const active = type === cat.id;
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => setType(cat.id)}
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                            active
                                                ? `${cat.color} ring-2 ring-emerald-500/20 font-bold`
                                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold'
                                        }`}
                                    >
                                        <Icon size={16} className="mb-1.5" />
                                        <span className="text-xs block leading-tight">{cat.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Eligible Staff Picker */}
                    <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-700">
                            2. Chọn nhân viên tiếp nhận hỗ trợ ({filteredStaffOptions.length} nhân sự phù hợp)
                        </label>
                        <select
                            value={assignedUserId}
                            onChange={(e) => setAssignedUserId(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                        >
                            <option value="">Tự động phân công bộ phận phụ trách ({SUPPORT_TYPE_LABELS[type]})</option>
                            {filteredStaffOptions.map((staff) => (
                                <option key={staff.id} value={staff.id}>
                                    {staff.name} — {staff.roleLabel}
                                </option>
                            ))}
                        </select>
                        {managementCcNames.length > 0 && (
                            <p className="text-[11px] text-slate-500 flex items-center gap-1.5 px-1">
                                <Users size={12} className="text-emerald-600 shrink-0" />
                                <span>
                                    Tự động tạo công việc giao xử lý &amp; <strong>CC Ban quản lý</strong> ({managementCcNames.slice(0, 3).join(', ')}{managementCcNames.length > 3 ? ` +${managementCcNames.length - 3}` : ''})
                                </span>
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                {type === 'RMA' ? 'Số Serial / IMEI thiết bị' : 'Mã chứng từ liên quan (nếu có)'}
                            </label>
                            <input
                                type="text"
                                list={type === 'RMA' ? 'portal-serial-list' : undefined}
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                placeholder={type === 'RMA' ? 'Chọn hoặc nhập Serial...' : 'VD: INV-2026..., BG-...'}
                                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                            {type === 'RMA' && serialOptions.length > 0 && (
                                <datalist id="portal-serial-list">
                                    {serialOptions.map((s) => (
                                        <option key={s.serialNumber} value={s.serialNumber}>
                                            {s.productName}
                                        </option>
                                    ))}
                                </datalist>
                            )}
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">SĐT liên hệ phản hồi</label>
                            <input
                                type="text"
                                value={contactPhone}
                                onChange={(e) => setContactPhone(e.target.value)}
                                placeholder="09xx xxx xxx"
                                className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Tiêu đề yêu cầu *</label>
                        <input
                            type="text"
                            required
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Tóm tắt ngắn gọn vấn đề cần hỗ trợ..."
                            className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            {type === 'RMA' ? 'Mô tả hiện tượng lỗi & phụ kiện gửi kèm *' : 'Nội dung chi tiết *'}
                        </label>
                        <textarea
                            required
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder={
                                type === 'RMA'
                                    ? 'VD: Thiết bị không lên nguồn / mất kết nối. Phụ kiện dự kiến gửi kèm: Adapter nguồn, hộp...'
                                    : 'Mô tả chi tiết nội dung cần hỗ trợ để đội ngũ xử lý nhanh nhất...'
                            }
                            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer transition-colors"
                        >
                            <Send size={15} />
                            <span>{submitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu ngay'}</span>
                        </button>
                    </div>
                </form>

                {/* Right: Direct Contact Info + Two-way Ticket History */}
                <div className="xl:col-span-6 space-y-6">
                    <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-5 shadow-md space-y-3">
                        <h3 className="!text-white text-sm font-bold">Kênh Liên Hệ Trực Tiếp — {companyName}</h3>
                        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-300">
                            {companyPhone && (
                                <a
                                    href={`tel:${companyPhone.replace(/\s+/g, '')}`}
                                    className="flex items-center gap-2 text-emerald-400 font-bold hover:text-emerald-300"
                                >
                                    <Phone size={14} />
                                    <span>Hotline: {companyPhone}</span>
                                </a>
                            )}
                            {companyEmail && (
                                <p className="flex items-center gap-2">
                                    <Mail size={14} className="text-slate-400" />
                                    <span>{companyEmail}</span>
                                </p>
                            )}
                        </div>
                        {managers.length > 0 && (
                            <div className="pt-2.5 border-t border-slate-700/80 space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    Chuyên viên phụ trách tài khoản
                                </p>
                                {managers.map((m) => (
                                    <div key={m.id} className="text-xs">
                                        <strong className="text-white">{m.name}</strong>
                                        <span className="text-slate-400 ml-1.5">({m.email})</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Submitted Requests with Live Status & Staff Replies */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-900">
                                Lịch Sử Yêu Cầu & Phản Hồi ({history.length})
                            </h2>
                        </div>

                        {pagination.paginatedItems.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-400 italic">
                                Bạn chưa gửi yêu cầu hỗ trợ nào trên Portal.
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {pagination.paginatedItems.map((item) => {
                                    const stMeta = SUPPORT_STATUS_META[item.status] || SUPPORT_STATUS_META.RECEIVED;
                                    const isExpanded = expandedTicketId === item.id;
                                    return (
                                        <div key={item.id} className="p-4 space-y-2 hover:bg-slate-50/50 transition-colors">
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                                        {item.ticketCode}
                                                    </span>
                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TYPE_BADGE[item.type] || TYPE_BADGE.OTHER}`}>
                                                        {SUPPORT_TYPE_LABELS[item.type]}
                                                    </span>
                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${stMeta.color}`}>
                                                        {stMeta.label}
                                                    </span>
                                                </div>
                                                <span className="text-[10px] text-slate-400 font-mono inline-flex items-center gap-1">
                                                    <Clock size={10} />
                                                    {new Date(item.createdAt).toLocaleString('vi-VN')}
                                                </span>
                                            </div>

                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-bold text-slate-900">{item.subject}</p>
                                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[11px]">
                                                        {item.assignedToName && (
                                                            <span className="text-indigo-700 font-semibold inline-flex items-center gap-1">
                                                                <UserCheck size={11} />
                                                                Xử lý: {item.assignedToName}
                                                            </span>
                                                        )}
                                                        {item.reference && (
                                                            <span className="font-mono text-emerald-700 font-semibold">
                                                                Mã: {item.reference}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-600 whitespace-pre-line mt-1">
                                                        {item.message}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedTicketId(isExpanded ? null : item.id)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold shrink-0 cursor-pointer"
                                                >
                                                    <MessageSquare size={12} />
                                                    <span>{item.replies.length}</span>
                                                    {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                </button>
                                            </div>

                                            {isExpanded && (
                                                <div className="pt-2.5 mt-2 border-t border-slate-100 space-y-2.5">
                                                    {item.replies.length === 0 ? (
                                                        <p className="text-[11px] text-slate-400 italic">
                                                            Đang chờ nhân viên phụ trách phản hồi...
                                                        </p>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            {item.replies.map((r) => {
                                                                const isStaff = r.authorRole === 'STAFF';
                                                                return (
                                                                    <div
                                                                        key={r.id}
                                                                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                                                                            isStaff
                                                                                ? 'bg-emerald-50/70 border-emerald-200'
                                                                                : 'bg-slate-50 border-slate-200 ml-4'
                                                                        }`}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-2">
                                                                            <strong className={isStaff ? 'text-emerald-800' : 'text-slate-700'}>
                                                                                {r.authorName} {isStaff ? '(Bộ phận hỗ trợ)' : '(Bạn)'}
                                                                            </strong>
                                                                            <span className="text-[10px] font-mono text-slate-400">
                                                                                {new Date(r.createdAt).toLocaleString('vi-VN')}
                                                                            </span>
                                                                        </div>
                                                                        <p className="text-slate-700 whitespace-pre-line">{r.message}</p>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    {item.status !== 'CLOSED' && (
                                                        <div className="flex gap-2">
                                                            <input
                                                                type="text"
                                                                value={followupText[item.id] || ''}
                                                                onChange={(e) =>
                                                                    setFollowupText((prev) => ({ ...prev, [item.id]: e.target.value }))
                                                                }
                                                                placeholder="Nhắn bổ sung thêm thông tin cho nhân viên..."
                                                                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
                                                            />
                                                            <button
                                                                type="button"
                                                                disabled={sendingFollowup === item.id || !(followupText[item.id] || '').trim()}
                                                                onClick={() => handleSendFollowup(item.id)}
                                                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                                                            >
                                                                {sendingFollowup === item.id ? 'Đang gửi...' : 'Gửi'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <PortalPagination
                            page={pagination.page}
                            totalPages={pagination.totalPages}
                            pageSize={pagination.pageSize}
                            totalItems={pagination.totalItems}
                            startIndex={pagination.startIndex}
                            endIndex={pagination.endIndex}
                            onPageChange={pagination.setPage}
                            onPageSizeChange={pagination.setPageSize}
                            itemLabel="yêu cầu"
                            pageSizeOptions={[6, 12, 25]}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
