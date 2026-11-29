'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    LifeBuoy,
    Clock,
    CheckSquare,
    Send,
    CheckCircle2,
    AlertCircle,
    MessageSquare,
    ExternalLink,
    UserCheck,
    Users,
    Mail,
} from 'lucide-react';
import {
    PortalSupportStatus,
    SUPPORT_STATUS_META,
    SUPPORT_TYPE_LABELS,
    parsePortalSupportNote,
} from '@/lib/portal-support';
import { updatePortalSupportTicketAction } from '@/app/customers/support/actions';

interface CustomerPortalSupportPanelProps {
    customerId: string;
    customerEmail?: string | null;
    notes: any[];
    ccManagerEmails: string[];
}

export function CustomerPortalSupportPanel({
    customerId,
    customerEmail,
    notes,
    ccManagerEmails,
}: CustomerPortalSupportPanelProps) {
    const router = useRouter();
    const tickets = notes
        .map((n) => {
            const parsed = parsePortalSupportNote(n.content, n.id, n.createdAt);
            if (!parsed) return null;
            return {
                id: n.id,
                createdAt: n.createdAt,
                ...parsed,
            };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

    const [activeReplyId, setActiveReplyId] = useState<string | null>(tickets[0]?.id || null);
    const [statusMap, setStatusMap] = useState<Record<string, PortalSupportStatus>>({});
    const [replyMap, setReplyMap] = useState<Record<string, string>>({});
    const [emailMap, setEmailMap] = useState<Record<string, boolean>>({});
    const [ccMap, setCcMap] = useState<Record<string, boolean>>({});
    const [savingId, setSavingId] = useState<string | null>(null);
    const [feedback, setFeedback] = useState<Record<string, { type: 'success' | 'error'; text: string }>>({});

    const handleReplySubmit = async (ticketId: string, currentStatus: PortalSupportStatus) => {
        setSavingId(ticketId);
        const nextStatus = statusMap[ticketId] || (currentStatus === 'RECEIVED' ? 'IN_PROGRESS' : currentStatus);
        const replyMessage = (replyMap[ticketId] || '').trim();
        const notifyByEmail = emailMap[ticketId] ?? Boolean(customerEmail);
        const ccManagers = ccMap[ticketId] ?? true;

        const res = await updatePortalSupportTicketAction({
            noteId: ticketId,
            status: nextStatus,
            replyMessage,
            notifyByEmail,
            ccManagers,
        });

        if (res.success) {
            setReplyMap((prev) => ({ ...prev, [ticketId]: '' }));
            setFeedback((prev) => ({
                ...prev,
                [ticketId]: {
                    type: 'success',
                    text: res.emailSent
                        ? `Đã phản hồi về Portal và gửi Email${res.ccCount ? ` (CC ${res.ccCount} quản lý)` : ''}!`
                        : 'Đã cập nhật trạng thái và phản hồi về Portal khách hàng!',
                },
            }));
            router.refresh();
        } else {
            setFeedback((prev) => ({
                ...prev,
                [ticketId]: { type: 'error', text: res.error || 'Có lỗi xảy ra.' },
            }));
        }
        setSavingId(null);
    };

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden font-sans">
            <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <LifeBuoy size={18} />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">
                            Yêu Cầu Hỗ Trợ & CSKH Từ Cổng Khách Hàng ({tickets.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                            Phản hồi trực tiếp tại đây sẽ đồng bộ tức thì lên Portal của khách hàng và tùy chọn gửi Email + CC Ban quản lý.
                        </p>
                    </div>
                </div>
                <Link
                    href="/customers/support"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 shrink-0"
                >
                    <span>Mở Hộp Thư Tổng</span>
                    <ExternalLink size={12} />
                </Link>
            </div>

            {tickets.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                    <LifeBuoy className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-semibold text-slate-600">
                        Khách hàng chưa gửi yêu cầu hỗ trợ nào từ Portal.
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-slate-100">
                    {tickets.map((ticket) => {
                        const stMeta = SUPPORT_STATUS_META[ticket.status];
                        const isOpen = activeReplyId === ticket.id;
                        const sendMailChecked = emailMap[ticket.id] ?? Boolean(customerEmail);
                        const ccChecked = ccMap[ticket.id] ?? true;
                        const currentSelectedStatus =
                            statusMap[ticket.id] || (ticket.status === 'RECEIVED' ? 'IN_PROGRESS' : ticket.status);
                        const fb = feedback[ticket.id];

                        return (
                            <div key={ticket.id} className="p-5 space-y-3 hover:bg-slate-50/40 transition-colors">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                                            {ticket.ticketCode}
                                        </span>
                                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                            {SUPPORT_TYPE_LABELS[ticket.type]}
                                        </span>
                                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${stMeta.color}`}>
                                            {stMeta.label}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-2 text-xs text-slate-500">
                                        <span className="font-mono inline-flex items-center gap-1">
                                            <Clock size={12} />
                                            {new Date(ticket.createdAt).toLocaleString('vi-VN')}
                                        </span>
                                        {ticket.taskId && (
                                            <Link
                                                href={`/tasks/${ticket.taskId}`}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold"
                                            >
                                                <CheckSquare size={12} />
                                                Công việc
                                            </Link>
                                        )}
                                    </div>
                                </div>

                                <div>
                                    <h4 className="text-sm font-bold text-slate-900">{ticket.subject}</h4>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                                        {ticket.assignedToName && (
                                            <span className="inline-flex items-center gap-1 text-indigo-700 font-semibold">
                                                <UserCheck size={12} />
                                                Giao xử lý: {ticket.assignedToName}
                                            </span>
                                        )}
                                        {ticket.ccManagerNames && ticket.ccManagerNames.length > 0 && (
                                            <span className="inline-flex items-center gap-1 text-slate-600">
                                                <Users size={12} />
                                                CC Quản lý: {ticket.ccManagerNames.join(', ')}
                                            </span>
                                        )}
                                        {ticket.reference && (
                                            <span className="font-mono text-emerald-700 font-semibold">
                                                Mã tham chiếu: {ticket.reference}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-sm text-slate-700 whitespace-pre-line mt-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        {ticket.message}
                                    </p>
                                </div>

                                {/* Replies preview */}
                                {ticket.replies.length > 0 && (
                                    <div className="space-y-2 pl-3 border-l-2 border-emerald-200">
                                        {ticket.replies.map((r) => (
                                            <div key={r.id} className="text-xs bg-emerald-50/40 p-2.5 rounded-lg border border-emerald-100">
                                                <div className="flex items-center justify-between gap-2">
                                                    <strong className={r.authorRole === 'STAFF' ? 'text-emerald-800' : 'text-slate-800'}>
                                                        {r.authorName} ({r.authorRole === 'STAFF' ? 'Nhân viên' : 'Khách hàng'})
                                                    </strong>
                                                    <span className="text-[10px] font-mono text-slate-400">
                                                        {new Date(r.createdAt).toLocaleString('vi-VN')}
                                                    </span>
                                                </div>
                                                <p className="text-slate-700 whitespace-pre-line mt-1">{r.message}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex items-center justify-between pt-1">
                                    <button
                                        type="button"
                                        onClick={() => setActiveReplyId(isOpen ? null : ticket.id)}
                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                                    >
                                        <MessageSquare size={13} />
                                        <span>{isOpen ? 'Thu gọn khung phản hồi' : 'Phản hồi & Cập nhật trạng thái'}</span>
                                    </button>
                                </div>

                                {isOpen && (
                                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                                        {fb && (
                                            <div
                                                className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
                                                    fb.type === 'success'
                                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                                }`}
                                            >
                                                {fb.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                                                <span>{fb.text}</span>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Trạng thái xử lý</label>
                                                <select
                                                    value={currentSelectedStatus}
                                                    onChange={(e) =>
                                                        setStatusMap((prev) => ({
                                                            ...prev,
                                                            [ticket.id]: e.target.value as PortalSupportStatus,
                                                        }))
                                                    }
                                                    className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                                                >
                                                    <option value="RECEIVED">Mới tiếp nhận</option>
                                                    <option value="IN_PROGRESS">Đang xử lý</option>
                                                    <option value="RESOLVED">Đã giải quyết</option>
                                                    <option value="CLOSED">Đóng yêu cầu</option>
                                                </select>
                                            </div>

                                            <div className="space-y-1.5 pt-1">
                                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={sendMailChecked}
                                                        disabled={!customerEmail}
                                                        onChange={(e) =>
                                                            setEmailMap((prev) => ({ ...prev, [ticket.id]: e.target.checked }))
                                                        }
                                                    />
                                                    <Mail size={13} className="text-emerald-600" />
                                                    <span>
                                                        Gửi Email cho KH {customerEmail ? `(${customerEmail})` : '(Chưa có email)'}
                                                    </span>
                                                </label>
                                                {sendMailChecked && customerEmail && (
                                                    <label className="flex items-center gap-2 text-xs font-semibold text-indigo-700 cursor-pointer pl-5">
                                                        <input
                                                            type="checkbox"
                                                            checked={ccChecked}
                                                            onChange={(e) =>
                                                                setCcMap((prev) => ({ ...prev, [ticket.id]: e.target.checked }))
                                                            }
                                                        />
                                                        <span>
                                                            Đồng thời CC Ban quản lý ({ccManagerEmails.length} email)
                                                        </span>
                                                    </label>
                                                )}
                                            </div>
                                        </div>

                                        <textarea
                                            rows={3}
                                            value={replyMap[ticket.id] || ''}
                                            onChange={(e) =>
                                                setReplyMap((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                                            }
                                            placeholder="Nhập nội dung phản hồi gửi khách hàng..."
                                            className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                                        />

                                        <div className="flex justify-end">
                                            <button
                                                type="button"
                                                disabled={savingId === ticket.id}
                                                onClick={() => handleReplySubmit(ticket.id, ticket.status)}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                                            >
                                                <Send size={13} />
                                                <span>{savingId === ticket.id ? 'Đang gửi...' : 'Cập nhật & Phản hồi'}</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
