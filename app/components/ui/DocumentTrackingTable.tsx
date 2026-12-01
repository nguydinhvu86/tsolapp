'use client';

import React, { useMemo, useState } from 'react';
import {
    Eye,
    MailOpen,
    MousePointerClick,
    Globe,
    Monitor,
    Smartphone,
    Tablet,
    Server,
    Clock,
    Search,
    ChevronDown,
    ChevronRight,
    Info,
} from 'lucide-react';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';

export interface TrackingEventItem {
    id: string;
    eventType: string; // 'LINK_VIEW' | 'EMAIL_OPEN' | 'EMAIL_CLICK'
    entityType?: string | null;
    entityId?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    os?: string | null;
    browser?: string | null;
    deviceType?: string | null;
    referer?: string | null;
    targetUrl?: string | null;
    isProxy?: boolean;
    createdAt: string | Date;
    emailLog?: {
        subject?: string | null;
        toEmail?: string | null;
    } | null;
}

interface DocumentTrackingTableProps {
    events: TrackingEventItem[];
    compact?: boolean;
}

function formatDateTimeFull(val: string | Date) {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '---';
    return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

function getEventBadge(eventType: string) {
    switch (eventType) {
        case 'LINK_VIEW':
            return {
                label: 'Mở Link Báo Giá',
                shortLabel: 'Mở Link',
                icon: <Eye size={13} />,
                className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            };
        case 'EMAIL_OPEN':
            return {
                label: 'Mở Email',
                shortLabel: 'Mở Mail',
                icon: <MailOpen size={13} />,
                className: 'bg-violet-50 text-violet-700 border-violet-200',
            };
        case 'EMAIL_CLICK':
            return {
                label: 'Bấm Link Trong Mail',
                shortLabel: 'Click Mail',
                icon: <MousePointerClick size={13} />,
                className: 'bg-sky-50 text-sky-700 border-sky-200',
            };
        default:
            return {
                label: eventType,
                shortLabel: eventType,
                icon: <Eye size={13} />,
                className: 'bg-slate-100 text-slate-700 border-slate-200',
            };
    }
}

function getDeviceIcon(deviceType?: string | null) {
    switch (deviceType) {
        case 'Mobile':
            return <Smartphone size={14} className="text-emerald-600 shrink-0" />;
        case 'Tablet':
            return <Tablet size={14} className="text-indigo-600 shrink-0" />;
        case 'Email Proxy':
            return <Server size={14} className="text-amber-600 shrink-0" />;
        case 'Desktop':
            return <Monitor size={14} className="text-blue-600 shrink-0" />;
        default:
            return <Globe size={14} className="text-slate-400 shrink-0" />;
    }
}

export function DocumentTrackingTable({ events, compact = false }: DocumentTrackingTableProps) {
    const [filterType, setFilterType] = useState<'ALL' | 'LINK_VIEW' | 'EMAIL_OPEN' | 'EMAIL_CLICK'>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedIds, setExpandedIds] = useState<string[]>([]);

    const stats = useMemo(() => {
        const list = events || [];
        const linkViews = list.filter((e) => e.eventType === 'LINK_VIEW').length;
        const emailOpens = list.filter((e) => e.eventType === 'EMAIL_OPEN').length;
        const emailClicks = list.filter((e) => e.eventType === 'EMAIL_CLICK').length;
        const uniqueIps = new Set(
            list.map((e) => e.ipAddress).filter((ip): ip is string => Boolean(ip && ip !== 'Không xác định'))
        ).size;
        return { total: list.length, linkViews, emailOpens, emailClicks, uniqueIps };
    }, [events]);

    const filteredEvents = useMemo(() => {
        return (events || []).filter((ev) => {
            if (filterType !== 'ALL' && ev.eventType !== filterType) return false;
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                ev.ipAddress?.toLowerCase().includes(q) ||
                ev.os?.toLowerCase().includes(q) ||
                ev.browser?.toLowerCase().includes(q) ||
                ev.deviceType?.toLowerCase().includes(q) ||
                ev.userAgent?.toLowerCase().includes(q) ||
                ev.emailLog?.toEmail?.toLowerCase().includes(q) ||
                ev.emailLog?.subject?.toLowerCase().includes(q) ||
                ev.referer?.toLowerCase().includes(q)
            );
        });
    }, [events, filterType, searchQuery]);

    const { paginatedItems, paginationProps, setCurrentPage } = usePagination(filteredEvents, compact ? 8 : 15, {
        scrollToTop: false,
    });

    React.useEffect(() => {
        setCurrentPage(1);
    }, [filterType, searchQuery, setCurrentPage]);

    const toggleExpand = (id: string) => {
        setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    if (!events || events.length === 0) {
        return (
            <div className="p-8 text-center text-slate-500 bg-white rounded-xl border border-slate-200/80">
                <Eye size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-700 m-0">Chưa ghi nhận lượt khách hàng mở báo giá nào.</p>
                <p className="text-xs text-slate-400 mt-1 mb-0">
                    Khi khách mở email, bấm link trong email hoặc mở link báo giá chia sẻ, hệ thống sẽ tự động lưu Thời gian, IP, Hệ điều hành và Thiết bị tại đây.
                </p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            {/* Summary Strip */}
            <div className={`grid ${compact ? 'grid-cols-2 gap-2 p-3' : 'grid-cols-2 sm:grid-cols-5 gap-2.5 p-4'} bg-slate-50/80 border-b border-slate-200`}>
                <div className="bg-white rounded-lg border border-slate-200/80 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Tổng tương tác</span>
                    <span className="text-base font-extrabold text-slate-900">{stats.total}</span>
                </div>
                <div className="bg-white rounded-lg border border-emerald-200/70 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">Mở Link</span>
                    <span className="text-base font-extrabold text-emerald-700">{stats.linkViews}</span>
                </div>
                <div className="bg-white rounded-lg border border-violet-200/70 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 block">Mở Email</span>
                    <span className="text-base font-extrabold text-violet-700">{stats.emailOpens}</span>
                </div>
                <div className="bg-white rounded-lg border border-sky-200/70 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 block">Click Email</span>
                    <span className="text-base font-extrabold text-sky-700">{stats.emailClicks}</span>
                </div>
                {!compact && (
                    <div className="bg-white rounded-lg border border-slate-200/80 px-3 py-2 col-span-2 sm:col-span-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">IP duy nhất</span>
                        <span className="text-base font-extrabold text-slate-800">{stats.uniqueIps}</span>
                    </div>
                )}
            </div>

            {/* Filter & Search Bar */}
            <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: 'ALL', label: `Tất cả (${stats.total})` },
                            { id: 'LINK_VIEW', label: `Mở Link (${stats.linkViews})` },
                            { id: 'EMAIL_OPEN', label: `Mở Mail (${stats.emailOpens})` },
                            { id: 'EMAIL_CLICK', label: `Click Mail (${stats.emailClicks})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setFilterType(tab.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                filterType === tab.id
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Lọc theo IP, OS, trình duyệt..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                </div>
            </div>

            {/* Events Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                        <tr>
                            <th className="w-8 px-2.5 py-2.5"></th>
                            <th className="px-3 py-2.5">Thời gian</th>
                            <th className="px-3 py-2.5">Kênh / Hành động</th>
                            <th className="px-3 py-2.5">Địa chỉ IP</th>
                            <th className="px-3 py-2.5">Hệ điều hành (OS)</th>
                            {!compact && <th className="px-3 py-2.5">Trình duyệt / Thiết bị</th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {paginatedItems.map((ev) => {
                            const badge = getEventBadge(ev.eventType);
                            const isExpanded = expandedIds.includes(ev.id);

                            return (
                                <React.Fragment key={ev.id}>
                                    <tr
                                        onClick={() => toggleExpand(ev.id)}
                                        className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/40' : ''}`}
                                    >
                                        <td className="px-2.5 py-2.5 text-slate-400">
                                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                        </td>
                                        <td className="px-3 py-2.5 whitespace-nowrap font-medium text-slate-800" suppressHydrationWarning>
                                            <div className="flex items-center gap-1.5">
                                                <Clock size={12} className="text-slate-400 shrink-0" />
                                                <span>{formatDateTimeFull(ev.createdAt)}</span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 whitespace-nowrap">
                                            <div className="flex flex-col gap-0.5 items-start">
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.className}`}
                                                >
                                                    {badge.icon}
                                                    <span>{compact ? badge.shortLabel : badge.label}</span>
                                                </span>
                                                {ev.isProxy && (
                                                    <span
                                                        className="inline-flex items-center gap-1 text-[10px] text-amber-600 font-medium"
                                                        title="Gmail hoặc Apple Mail tải ảnh qua máy chủ trung gian nên IP/OS có thể là của máy chủ Email"
                                                    >
                                                        <Info size={10} /> Qua máy chủ Proxy Email
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 whitespace-nowrap">
                                            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/80">
                                                {ev.ipAddress || 'Không xác định'}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                                                {getDeviceIcon(ev.deviceType)}
                                                <span>{ev.os || 'Không xác định'}</span>
                                            </div>
                                            {compact && (
                                                <div className="text-[10px] text-slate-500 mt-0.5">
                                                    {ev.browser || '---'} • {ev.deviceType || '---'}
                                                </div>
                                            )}
                                        </td>
                                        {!compact && (
                                            <td className="px-3 py-2.5">
                                                <div className="text-slate-800 font-medium">{ev.browser || 'Không xác định'}</div>
                                                <div className="text-[10px] text-slate-500">{ev.deviceType || 'Unknown'}</div>
                                            </td>
                                        )}
                                    </tr>
                                    {isExpanded && (
                                        <tr className="bg-slate-50/90">
                                            <td colSpan={compact ? 5 : 6} className="px-5 py-3 border-l-4 border-emerald-400">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] text-slate-700">
                                                    {ev.emailLog?.toEmail && (
                                                        <div>
                                                            <span className="font-bold text-slate-500">Email nhận: </span>
                                                            <span className="font-mono">{ev.emailLog.toEmail}</span>
                                                            {ev.emailLog.subject && (
                                                                <span className="text-slate-500"> ({ev.emailLog.subject})</span>
                                                            )}
                                                        </div>
                                                    )}
                                                    {ev.targetUrl && (
                                                        <div className="truncate">
                                                            <span className="font-bold text-slate-500">Đường dẫn: </span>
                                                            <span className="font-mono text-sky-700" title={ev.targetUrl}>
                                                                {ev.targetUrl}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {ev.referer && (
                                                        <div className="truncate">
                                                            <span className="font-bold text-slate-500">Nguồn mở (Referer): </span>
                                                            <span className="font-mono text-slate-600" title={ev.referer}>
                                                                {ev.referer}
                                                            </span>
                                                        </div>
                                                    )}
                                                    <div className="md:col-span-2">
                                                        <span className="font-bold text-slate-500 block mb-0.5">User-Agent đầy đủ:</span>
                                                        <code className="block p-2 rounded bg-white border border-slate-200 text-[10px] text-slate-600 break-all">
                                                            {ev.userAgent || 'Không có thông tin User-Agent'}
                                                        </code>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            );
                        })}
                        {filteredEvents.length === 0 && (
                            <tr>
                                <td colSpan={compact ? 5 : 6} className="py-6 text-center text-slate-400">
                                    Không có lượt truy cập nào khớp với bộ lọc.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            {filteredEvents.length > (compact ? 8 : 15) && (
                <Pagination {...paginationProps} pageSizeOptions={compact ? [8, 15, 30] : [15, 25, 50]} />
            )}
        </div>
    );
}
