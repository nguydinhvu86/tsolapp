'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    LifeBuoy,
    Search,
    CheckCircle2,
    Clock,
    AlertCircle,
    Send,
    Building2,
    ExternalLink,
    CheckSquare,
    MessageSquare,
    UserCheck,
    Users,
    Mail,
} from 'lucide-react';
import {
    PortalSupportPayload,
    PortalSupportStatus,
    SUPPORT_STATUS_META,
    SUPPORT_TYPE_LABELS,
} from '@/lib/portal-support';
import { updatePortalSupportTicketAction } from './actions';
import PortalPagination, { usePortalPagination } from '@/app/portal/(protected)/components/PortalPagination';

export interface ManagerCcOption {
    id: string;
    name: string;
    email: string;
    roleLabel: string;
}

export interface StaffSupportTicketItem extends PortalSupportPayload {
    id: string;
    createdAt: string;
    customer: {
        id: string;
        code: string | null;
        name: string;
        phone: string | null;
        email: string | null;
        managers: { id: string; name: string; email: string }[];
    };
    ownerName: string;
}

const TYPE_STYLE: Record<string, string> = {
    RMA: 'bg-amber-100 text-amber-800',
    BILLING: 'bg-rose-100 text-rose-700',
    QUOTE: 'bg-sky-100 text-sky-700',
    TECHNICAL: 'bg-indigo-100 text-indigo-700',
    OTHER: 'bg-slate-100 text-slate-700',
};

export default function PortalSupportInboxClient({
    initialTickets,
    initialSelectedId,
    managementUsers,
}: {
    initialTickets: StaffSupportTicketItem[];
    initialSelectedId: string | null;
    managementUsers: ManagerCcOption[];
}) {
    const [tickets, setTickets] = useState<StaffSupportTicketItem[]>(initialTickets);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [typeFilter, setTypeFilter] = useState<string>('ALL');

    const defaultSelected =
        initialTickets.find((t) => t.id === initialSelectedId)?.id || initialTickets[0]?.id || null;
    const [selectedId, setSelectedId] = useState<string | null>(defaultSelected);

    const [replyStatus, setReplyStatus] = useState<PortalSupportStatus>('IN_PROGRESS');
    const [replyMessage, setReplyMessage] = useState('');
    const [notifyByEmail, setNotifyByEmail] = useState(true);
    const [ccManagers, setCcManagers] = useState(true);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const selectedTicket = useMemo(
        () => tickets.find((t) => t.id === selectedId) || null,
        [tickets, selectedId]
    );

    const activeCcList = useMemo(() => {
        if (!selectedTicket) return managementUsers;
        const map = new Map<string, ManagerCcOption>();
        selectedTicket.customer.managers.forEach((m) => {
            if (m.email && m.email !== selectedTicket.customer.email) {
                map.set(m.email, { id: m.id, name: m.name, email: m.email, roleLabel: 'Phụ trách KH' });
            }
        });
        managementUsers.forEach((m) => {
            if (m.email && m.email !== selectedTicket.customer.email && !map.has(m.email)) {
                map.set(m.email, m);
            }
        });
        return Array.from(map.values());
    }, [selectedTicket, managementUsers]);

    const handleSelectTicket = (ticket: StaffSupportTicketItem) => {
        setSelectedId(ticket.id);
        setReplyStatus(ticket.status === 'RECEIVED' ? 'IN_PROGRESS' : ticket.status);
        setReplyMessage('');
        setFeedback(null);
    };

    const filtered = useMemo(() => {
        return tickets.filter((t) => {
            if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
            if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
            if (search.trim()) {
                const q = search.toLowerCase().trim();
                const hay = [
                    t.ticketCode,
                    t.subject,
                    t.message,
                    t.reference || '',
                    t.customer.name,
                    t.customer.code || '',
                    t.ownerName,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [tickets, statusFilter, typeFilter, search]);

    const pagination = usePortalPagination(filtered, 12);

    const stats = useMemo(() => {
        return {
            total: tickets.length,
            received: tickets.filter((t) => t.status === 'RECEIVED').length,
            inProgress: tickets.filter((t) => t.status === 'IN_PROGRESS').length,
            resolved: tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length,
        };
    }, [tickets]);

    const handleUpdateTicket = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTicket) return;
        setSaving(true);
        setFeedback(null);

        const res = await updatePortalSupportTicketAction({
            noteId: selectedTicket.id,
            status: replyStatus,
            replyMessage,
            notifyByEmail: notifyByEmail && Boolean(selectedTicket.customer.email),
            ccManagers,
            customCcEmails: ccManagers ? activeCcList.map((m) => m.email) : [],
        });

        if (res.success) {
            const nowIso = new Date().toISOString();
            setTickets((prev) =>
                prev.map((t) => {
                    if (t.id !== selectedTicket.id) return t;
                    return {
                        ...t,
                        status: replyStatus,
                        updatedAt: nowIso,
                        replies: replyMessage.trim()
                            ? [
                                  ...t.replies,
                                  {
                                      id: `local-${Date.now()}`,
                                      authorName: 'Bạn (Nhân viên)',
                                      authorRole: 'STAFF',
                                      message: replyMessage.trim(),
                                      createdAt: nowIso,
                                  },
                              ]
                            : t.replies,
                    };
                })
            );
            setReplyMessage('');
            setFeedback({
                type: 'success',
                text: res.emailSent
                    ? `Đã cập nhật trạng thái, đồng bộ về Portal khách hàng và gửi Email${res.ccCount ? ` (CC ${res.ccCount} Ban quản lý)` : ''}!`
                    : 'Đã cập nhật trạng thái và gửi phản hồi trực tiếp về Portal khách hàng!',
            });
        } else {
            setFeedback({ type: 'error', text: res.error || 'Có lỗi xảy ra.' });
        }
        setSaving(false);
    };

    return (
        <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto font-sans">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
                        <LifeBuoy size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                            Yêu Cầu Hỗ Trợ & CSKH Từ Portal
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500">
                            Tiếp nhận, xử lý công việc được giao và phản hồi 2 chiều qua Portal + Email (kèm CC Ban quản lý).
                        </p>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                    type="button"
                    onClick={() => { setStatusFilter('ALL'); pagination.resetPage(); }}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                        statusFilter === 'ALL' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                >
                    <span className={`text-[11px] font-bold uppercase ${statusFilter === 'ALL' ? 'text-slate-300' : 'text-slate-400'}`}>
                        Tổng yêu cầu
                    </span>
                    <p className={`text-2xl font-black font-mono mt-1 ${statusFilter === 'ALL' ? 'text-white' : 'text-slate-900'}`}>
                        {stats.total}
                    </p>
                </button>
                <button
                    type="button"
                    onClick={() => { setStatusFilter('RECEIVED'); pagination.resetPage(); }}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                        statusFilter === 'RECEIVED' ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/20' : 'bg-white border-slate-200 hover:border-amber-300'
                    }`}
                >
                    <span className="text-[11px] font-bold uppercase text-amber-700">Mới tiếp nhận</span>
                    <p className="text-2xl font-black font-mono text-amber-700 mt-1">{stats.received}</p>
                </button>
                <button
                    type="button"
                    onClick={() => { setStatusFilter('IN_PROGRESS'); pagination.resetPage(); }}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                        statusFilter === 'IN_PROGRESS' ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-400/20' : 'bg-white border-slate-200 hover:border-blue-300'
                    }`}
                >
                    <span className="text-[11px] font-bold uppercase text-blue-700">Đang xử lý</span>
                    <p className="text-2xl font-black font-mono text-blue-700 mt-1">{stats.inProgress}</p>
                </button>
                <button
                    type="button"
                    onClick={() => { setStatusFilter('RESOLVED'); pagination.resetPage(); }}
                    className={`text-left p-4 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                        statusFilter === 'RESOLVED' ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/20' : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                >
                    <span className="text-[11px] font-bold uppercase text-emerald-700">Đã giải quyết</span>
                    <p className="text-2xl font-black font-mono text-emerald-700 mt-1">{stats.resolved}</p>
                </button>
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); pagination.resetPage(); }}
                        placeholder="Tìm mã YC, khách hàng, nhân viên xử lý, tiêu đề..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    {[
                        { id: 'ALL', label: 'Tất cả loại' },
                        { id: 'RMA', label: 'Bảo hành / RMA' },
                        { id: 'BILLING', label: 'Công nợ / HĐ' },
                        { id: 'QUOTE', label: 'Báo giá' },
                        { id: 'TECHNICAL', label: 'Kỹ thuật' },
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => { setTypeFilter(t.id); pagination.resetPage(); }}
                            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                                typeFilter === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Master-Detail Split Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left: Ticket List */}
                <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 uppercase">
                            Danh sách yêu cầu ({filtered.length})
                        </span>
                    </div>

                    {pagination.paginatedItems.length === 0 ? (
                        <div className="py-16 text-center text-xs text-slate-400 italic">
                            Không có yêu cầu hỗ trợ nào phù hợp bộ lọc.
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {pagination.paginatedItems.map((ticket) => {
                                const active = ticket.id === selectedId;
                                const stMeta = SUPPORT_STATUS_META[ticket.status];
                                return (
                                    <button
                                        key={ticket.id}
                                        type="button"
                                        onClick={() => handleSelectTicket(ticket)}
                                        className={`w-full text-left p-4 transition-all cursor-pointer space-y-1.5 ${
                                            active ? 'bg-emerald-50/70 border-l-4 border-l-emerald-600' : 'hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="font-mono text-[11px] font-bold text-slate-700">
                                                    {ticket.ticketCode}
                                                </span>
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TYPE_STYLE[ticket.type] || TYPE_STYLE.OTHER}`}>
                                                    {SUPPORT_TYPE_LABELS[ticket.type]}
                                                </span>
                                            </div>
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${stMeta.color}`}>
                                                {stMeta.label}
                                            </span>
                                        </div>
                                        <p className="text-sm font-bold text-slate-900 line-clamp-1">{ticket.subject}</p>
                                        <div className="flex items-center justify-between text-[11px] text-slate-500 gap-2">
                                            <span className="font-semibold text-slate-700 truncate">
                                                {ticket.customer.name}
                                            </span>
                                            <span className="text-indigo-700 font-semibold shrink-0 truncate max-w-[120px]">
                                                {ticket.ownerName}
                                            </span>
                                        </div>
                                    </button>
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
                        pageSizeOptions={[10, 12, 25, 50]}
                    />
                </div>

                {/* Right: Detail & Reply Workspace */}
                <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    {!selectedTicket ? (
                        <div className="py-24 text-center text-sm text-slate-400">
                            Chọn một yêu cầu ở danh sách bên trái để xem chi tiết và phản hồi khách hàng.
                        </div>
                    ) : (
                        <div className="p-5 sm:p-6 space-y-5">
                            {/* Ticket Header */}
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-800">
                                            {selectedTicket.ticketCode}
                                        </span>
                                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${TYPE_STYLE[selectedTicket.type]}`}>
                                            {SUPPORT_TYPE_LABELS[selectedTicket.type]}
                                        </span>
                                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${SUPPORT_STATUS_META[selectedTicket.status].color}`}>
                                            {SUPPORT_STATUS_META[selectedTicket.status].label}
                                        </span>
                                    </div>
                                    <h2 className="text-lg font-extrabold text-slate-900">{selectedTicket.subject}</h2>
                                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                                        <Clock size={12} />
                                        Gửi lúc {new Date(selectedTicket.createdAt).toLocaleString('vi-VN')}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {selectedTicket.taskId && (
                                        <Link
                                            href={`/tasks/${selectedTicket.taskId}`}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold"
                                        >
                                            <CheckSquare size={14} />
                                            Xem Công Việc
                                        </Link>
                                    )}
                                    <Link
                                        href={`/customers/${selectedTicket.customer.id}`}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                                    >
                                        <ExternalLink size={13} />
                                        Hồ Sơ KH
                                    </Link>
                                </div>
                            </div>

                            {/* Customer & Assignment Meta */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                                <div>
                                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Khách hàng</span>
                                    <span className="font-bold text-slate-900 flex items-center gap-1 mt-0.5">
                                        <Building2 size={12} className="text-emerald-600 shrink-0" />
                                        <span className="truncate">{selectedTicket.customer.name}</span>
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase text-slate-400 block">SĐT / Email KH</span>
                                    <span className="font-mono font-semibold text-slate-800 block mt-0.5">
                                        {selectedTicket.contactPhone || selectedTicket.customer.phone || '—'}
                                    </span>
                                    {selectedTicket.customer.email && (
                                        <span className="text-[11px] text-slate-500 block truncate">{selectedTicket.customer.email}</span>
                                    )}
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Giao xử lý</span>
                                    <span className="font-bold text-indigo-700 flex items-center gap-1 mt-0.5">
                                        <UserCheck size={12} className="shrink-0" />
                                        <span className="truncate">{selectedTicket.ownerName}</span>
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase text-slate-400 block">CC Ban Quản Lý</span>
                                    <span className="font-medium text-slate-700 flex items-center gap-1 mt-0.5">
                                        <Users size={12} className="text-emerald-600 shrink-0" />
                                        <span className="truncate" title={selectedTicket.ccManagerNames?.join(', ') || ''}>
                                            {selectedTicket.ccManagerNames && selectedTicket.ccManagerNames.length > 0
                                                ? selectedTicket.ccManagerNames.join(', ')
                                                : 'Ban Quản Lý'}
                                        </span>
                                    </span>
                                </div>
                            </div>

                            {/* Initial Customer Message */}
                            <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/70 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase text-amber-800">
                                        Nội dung yêu cầu ban đầu từ khách hàng
                                    </span>
                                    {selectedTicket.reference && (
                                        <span className="font-mono text-[11px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-200">
                                            Mã: {selectedTicket.reference}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                                    {selectedTicket.message}
                                </p>
                            </div>

                            {/* Conversation Thread */}
                            <div className="space-y-3">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                    <MessageSquare size={14} />
                                    Lịch sử trao đổi ({selectedTicket.replies.length})
                                </h3>
                                {selectedTicket.replies.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic py-2">
                                        Chưa có phản hồi nào. Hãy cập nhật trạng thái và gửi phản hồi bên dưới để khách hàng nắm thông tin trên Portal.
                                    </p>
                                ) : (
                                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                                        {selectedTicket.replies.map((r) => {
                                            const isStaff = r.authorRole === 'STAFF';
                                            return (
                                                <div
                                                    key={r.id}
                                                    className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                                                        isStaff
                                                            ? 'bg-emerald-50/70 border-emerald-200 ml-6'
                                                            : 'bg-slate-50 border-slate-200 mr-6'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <strong className={isStaff ? 'text-emerald-800' : 'text-slate-800'}>
                                                            {r.authorName} {isStaff ? '(Nhân viên)' : '(Khách hàng)'}
                                                        </strong>
                                                        <span className="text-[10px] font-mono text-slate-400">
                                                            {new Date(r.createdAt).toLocaleString('vi-VN')}
                                                        </span>
                                                    </div>
                                                    <p className="text-slate-700 whitespace-pre-line leading-relaxed">{r.message}</p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Staff Response Form with Email + CC Ban Quản Lý */}
                            <form onSubmit={handleUpdateTicket} className="pt-4 border-t border-slate-200 space-y-4">
                                {feedback && (
                                    <div
                                        className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                                            feedback.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : 'bg-rose-50 border-rose-200 text-rose-800'
                                        }`}
                                    >
                                        {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                                        <span>{feedback.text}</span>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Cập nhật trạng thái xử lý</label>
                                        <select
                                            value={replyStatus}
                                            onChange={(e) => setReplyStatus(e.target.value as PortalSupportStatus)}
                                            className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
                                        >
                                            <option value="RECEIVED">Mới tiếp nhận</option>
                                            <option value="IN_PROGRESS">Đang xử lý</option>
                                            <option value="RESOLVED">Đã giải quyết</option>
                                            <option value="CLOSED">Đóng yêu cầu</option>
                                        </select>
                                    </div>

                                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={notifyByEmail && Boolean(selectedTicket.customer.email)}
                                                disabled={!selectedTicket.customer.email}
                                                onChange={(e) => setNotifyByEmail(e.target.checked)}
                                                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                            />
                                            <Mail size={14} className="text-emerald-600 shrink-0" />
                                            <span className="truncate">
                                                Gửi Email cho KH{' '}
                                                {selectedTicket.customer.email ? `(${selectedTicket.customer.email})` : '(KH chưa có email)'}
                                            </span>
                                        </label>

                                        {notifyByEmail && selectedTicket.customer.email && (
                                            <div className="pl-5 space-y-1">
                                                <label className="flex items-center gap-2 text-xs font-semibold text-indigo-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={ccManagers}
                                                        onChange={(e) => setCcManagers(e.target.checked)}
                                                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                                    />
                                                    <span>Đồng thời CC cho người quản lý ({activeCcList.length})</span>
                                                </label>
                                                {ccManagers && activeCcList.length > 0 && (
                                                    <p className="text-[11px] text-slate-500 pl-5 leading-snug">
                                                        CC: {activeCcList.map((m) => `${m.name} <${m.email}>`).join(', ')}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        Nội dung phản hồi hiển thị trực tiếp trên Portal của khách hàng
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={replyMessage}
                                        onChange={(e) => setReplyMessage(e.target.value)}
                                        placeholder="Nhập kết quả đối chiếu công nợ, hướng dẫn gửi máy bảo hành hoặc câu trả lời cho khách hàng..."
                                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                    />
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
                                    >
                                        <Send size={14} />
                                        <span>{saving ? 'Đang cập nhật...' : 'Cập nhật & Phản hồi khách hàng'}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
