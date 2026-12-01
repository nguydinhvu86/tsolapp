'use client'

import React, { useState } from 'react';
import { formatDate } from '@/lib/utils/formatters';
import {
    MailCheck,
    MailOpen,
    MailX,
    ChevronDown,
    ChevronRight,
    Search,
    MousePointerClick,
    Monitor,
    Smartphone,
    Server,
    Globe,
    Clock,
} from 'lucide-react';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { sanitizeHtml } from '@/lib/sanitize';
import { stripTrackingPixelHtml } from '@/lib/tracking';

interface EmailLogProps {
    emailLogs: any[];
}

function formatDateTime(val?: string | Date | null) {
    if (!val) return '---';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '---';
    return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

function DeviceMiniIcon({ device }: { device?: string | null }) {
    if (device === 'Mobile') return <Smartphone size={12} className="text-emerald-600 shrink-0" />;
    if (device === 'Email Proxy') return <Server size={12} className="text-amber-600 shrink-0" />;
    if (device === 'Desktop') return <Monitor size={12} className="text-blue-600 shrink-0" />;
    return <Globe size={12} className="text-slate-400 shrink-0" />;
}

export function EmailLogTable({ emailLogs }: EmailLogProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedRows, setExpandedRows] = useState<string[]>([]);

    const filteredLogs = (emailLogs || []).filter((log: any) => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (
            log.subject?.toLowerCase().includes(q) ||
            log.toEmail?.toLowerCase().includes(q) ||
            log.sender?.name?.toLowerCase().includes(q) ||
            log.lastIpAddress?.toLowerCase().includes(q) ||
            log.lastOs?.toLowerCase().includes(q)
        );
    });

    const { paginatedItems: paginatedLogs, paginationProps, setCurrentPage } = usePagination(filteredLogs, 15, { scrollToTop: false });

    React.useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, setCurrentPage]);

    if (!emailLogs || emailLogs.length === 0) {
        return (
            <div className="p-8 text-center text-gray-500 bg-white rounded-xl border border-gray-100">
                Chưa có lịch sử gửi email nào.
            </div>
        );
    }

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        );
    };

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'SENT': return { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-700 dark:text-gray-300', icon: <MailCheck size={15} />, label: 'Đã gửi' };
            case 'OPENED': return { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', icon: <MailOpen size={15} />, label: 'Khách Đã Mở' };
            case 'FAILED': return { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-400', icon: <MailX size={15} />, label: 'Lỗi' };
            default: return { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-700 dark:text-gray-300', icon: <MailCheck size={15} />, label: status };
        }
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-gray-100">
                <div className="relative max-w-md">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Tìm theo tiêu đề, email nhận, người gửi, IP hoặc OS..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-200 text-xs uppercase">
                        <tr>
                            <th className="w-10 px-3 py-3"></th>
                            <th className="px-3 py-3">Trạng thái & Lượt xem</th>
                            <th className="px-3 py-3">Tiêu đề</th>
                            <th className="px-3 py-3">Gửi đến</th>
                            <th className="px-3 py-3">Người gửi</th>
                            <th className="px-3 py-3">Gửi lúc</th>
                            <th className="px-3 py-3">Tracking (Mở / IP / OS)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {paginatedLogs.map((log: any) => {
                            const status = getStatusStyle(log.status);
                            const isExpanded = expandedRows.includes(log.id);
                            const openCount = Number(log.openCount || 0) || (log.openedAt ? 1 : 0);
                            const clickCount = Number(log.clickCount || 0);
                            const events: any[] = Array.isArray(log.trackingEvents) ? log.trackingEvents : [];

                            return (
                                <React.Fragment key={log.id}>
                                    <tr
                                        onClick={() => toggleRow(log.id)}
                                        className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
                                    >
                                        <td className="px-3 py-3 text-gray-400">
                                            {isExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex flex-col gap-1 items-start">
                                                <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${status.bg} ${status.text}`}>
                                                    {status.icon}
                                                    <span>{status.label}</span>
                                                </div>
                                                {(openCount > 0 || clickCount > 0) && (
                                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                                                        {openCount > 0 && (
                                                            <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200/70">
                                                                Mở: {openCount}x
                                                            </span>
                                                        )}
                                                        {clickCount > 0 && (
                                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/70">
                                                                <MousePointerClick size={10} /> Click: {clickCount}x
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 font-medium text-gray-900 max-w-[230px] truncate" title={log.subject}>
                                            {log.subject}
                                        </td>
                                        <td className="px-3 py-3 text-gray-600 text-xs">{log.toEmail}</td>
                                        <td className="px-3 py-3 text-gray-600 text-xs">{log.sender?.name || 'Hệ thống'}</td>
                                        <td className="px-3 py-3 text-gray-500 text-xs whitespace-nowrap" suppressHydrationWarning>
                                            {formatDateTime(log.createdAt) || formatDate(new Date(log.createdAt))}
                                        </td>
                                        <td className="px-3 py-3 text-xs">
                                            {log.openedAt || log.lastOpenedAt || log.lastClickedAt ? (
                                                <div className="space-y-0.5">
                                                    <div className="text-green-700 font-semibold whitespace-nowrap" suppressHydrationWarning>
                                                        {formatDateTime(log.lastOpenedAt || log.lastClickedAt || log.openedAt)}
                                                    </div>
                                                    {(log.lastIpAddress || log.lastOs) && (
                                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                                            {log.lastIpAddress && (
                                                                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-[10px] text-slate-700">
                                                                    {log.lastIpAddress}
                                                                </span>
                                                            )}
                                                            {log.lastOs && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <DeviceMiniIcon device={log.lastDevice} />
                                                                    <span>
                                                                        {log.lastOs}
                                                                        {log.lastBrowser ? ` • ${log.lastBrowser}` : ''}
                                                                    </span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-gray-400 italic">Chưa mở</span>
                                            )}
                                        </td>
                                    </tr>
                                    {isExpanded && (
                                        <tr className="bg-gray-50">
                                            <td colSpan={7} className="px-6 py-4 border-l-4 border-blue-400 space-y-4">
                                                {/* Detailed Open / Click Tracking History */}
                                                <div>
                                                    <div className="font-semibold text-xs uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1.5">
                                                        <Clock size={14} className="text-violet-600" />
                                                        Lịch sử chi tiết Mở Mail & Bấm Link ({events.length} lượt ghi nhận)
                                                    </div>
                                                    {events.length > 0 ? (
                                                        <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
                                                            <table className="w-full text-xs text-left">
                                                                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                                                                    <tr>
                                                                        <th className="px-3 py-2">Thời gian</th>
                                                                        <th className="px-3 py-2">Hành động</th>
                                                                        <th className="px-3 py-2">IP</th>
                                                                        <th className="px-3 py-2">OS / Trình duyệt</th>
                                                                        <th className="px-3 py-2">Thiết bị / Chi tiết</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-slate-100">
                                                                    {events.map((ev: any) => (
                                                                        <tr key={ev.id}>
                                                                            <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-700" suppressHydrationWarning>
                                                                                {formatDateTime(ev.createdAt)}
                                                                            </td>
                                                                            <td className="px-3 py-2 whitespace-nowrap">
                                                                                {ev.eventType === 'EMAIL_CLICK' ? (
                                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                                                                        <MousePointerClick size={11} /> Bấm link
                                                                                    </span>
                                                                                ) : (
                                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200">
                                                                                        <MailOpen size={11} /> Mở email
                                                                                    </span>
                                                                                )}
                                                                            </td>
                                                                            <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-slate-700">
                                                                                {ev.ipAddress || '---'}
                                                                            </td>
                                                                            <td className="px-3 py-2">
                                                                                <div className="flex items-center gap-1 text-slate-800 font-medium">
                                                                                    <DeviceMiniIcon device={ev.deviceType} />
                                                                                    <span>{ev.os || '---'}</span>
                                                                                    {ev.browser && <span className="text-slate-500 font-normal">({ev.browser})</span>}
                                                                                </div>
                                                                            </td>
                                                                            <td className="px-3 py-2 text-[11px] text-slate-500 max-w-[260px] truncate" title={ev.targetUrl || ev.userAgent || ''}>
                                                                                {ev.targetUrl ? (
                                                                                    <span className="text-sky-700 font-mono">{ev.targetUrl}</span>
                                                                                ) : (
                                                                                    <span>{ev.deviceType || '---'}</span>
                                                                                )}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    ) : (
                                                        <div className="text-xs text-slate-400 italic bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                                                            {log.openedAt
                                                                ? `Email được ghi nhận mở lúc ${formatDateTime(log.openedAt)} (trước khi bật tracking chi tiết IP/OS).`
                                                                : 'Chưa có lượt mở hoặc bấm link nào.'}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Email Content Preview (with tracking pixel stripped!) */}
                                                <div className="text-sm">
                                                    <div className="font-semibold text-xs uppercase tracking-wider text-slate-600 mb-2">
                                                        Nội dung Email đính kèm (Log):
                                                    </div>
                                                    <div className="p-4 bg-white rounded-lg border border-gray-200 max-h-[400px] overflow-y-auto">
                                                        <div
                                                            dangerouslySetInnerHTML={{
                                                                __html: sanitizeHtml(stripTrackingPixelHtml(log.body)),
                                                            }}
                                                            className="prose max-w-none text-sm"
                                                        />
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                        {filteredLogs.length === 0 && (
                            <tr>
                                <td colSpan={7} className="py-8 text-center text-gray-500">
                                    Không tìm thấy dòng nhật ký email phù hợp với tìm kiếm.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />
        </div>
    );
}
