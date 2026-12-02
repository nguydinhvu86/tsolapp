'use client';

import React, { useState } from 'react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Activity, Clock, User as UserIcon, CheckCircle2, FileEdit, PlusCircle, ArrowRightLeft, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { Modal } from '@/app/components/ui/Modal';

interface ActivityLogProps {
    logs: any[];
}

export function SalesEstimateActivityLog({ logs }: ActivityLogProps) {
    const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
    const [isModalOpen, setIsModalOpen] = useState(false);

    const displayLogs = logs?.slice(0, 5) || [];

    const toggleLogDetails = (id: string) => {
        setExpandedLogs(prev => ({ ...prev, [id]: !prev[id] }));
    };

    if (!logs || logs.length === 0) {
        return (
            <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-2xs flex flex-col items-center justify-center gap-2 text-slate-400 font-sans">
                <Activity size={20} />
                <p className="m-0 text-sm">Chưa có lịch sử làm việc nào.</p>
            </div>
        );
    }

    const getIconForAction = (action: string) => {
        switch (action) {
            case 'CREATED': return <PlusCircle size={16} color="#3b82f6" />;
            case 'UPDATED': return <FileEdit size={16} color="#f59e0b" />;
            case 'STATUS_CHANGED': return <ArrowRightLeft size={16} color="#8b5cf6" />;
            case 'CONVERTED': return <CheckCircle2 size={16} color="#10b981" />;
            case 'DELETED': return <XCircle size={16} color="#ef4444" />;
            default: return <Activity size={16} color="#64748b" />;
        }
    };

    const renderActionText = (action: string, details?: string, logId?: string) => {
        if (action === 'STATUS_CHANGED' && details) {
            try {
                const parsed = JSON.parse(details);
                const statusMap: Record<string, string> = {
                    'DRAFT': 'Bản Dự Thảo',
                    'SENT': 'Đã Gửi KH',
                    'ACCEPTED': 'Khách Chốt',
                    'ORDERED': 'Đã Lên Đơn',
                    'INVOICED': 'Đã Lên Hóa Đơn',
                    'REJECTED': 'Từ Chối'
                };
                return <span>Chuyển trạng thái sang: <strong>{statusMap[parsed.to] || parsed.to}</strong></span>;
            } catch (e) {
                return <span>{details}</span>;
            }
        }

        if (action === 'UPDATED' && details) {
            try {
                const parsed = JSON.parse(details);
                if (parsed.diffs && Array.isArray(parsed.diffs)) {
                    const isExpanded = logId ? expandedLogs[logId] : false;
                    return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                <span>Cập nhật nội dung Báo giá</span>
                                <button
                                    onClick={() => logId && toggleLogDetails(logId)}
                                    style={{
                                        display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem',
                                        fontSize: '0.75rem', color: '#4f46e5', backgroundColor: '#e0e7ff', borderRadius: '0.375rem',
                                        border: 'none', cursor: 'pointer', fontWeight: 500, transition: 'all 0.2s'
                                    }}
                                >
                                    {isExpanded ? (
                                        <><ChevronUp size={14} /> Ẩn bớt</>
                                    ) : (
                                        <><ChevronDown size={14} /> Chi tiết</>
                                    )}
                                </button>
                            </div>

                            {isExpanded && (
                                <div style={{
                                    marginTop: '0.5rem', padding: '0.75rem', backgroundColor: 'white',
                                    border: '1px solid #e2e8f0', borderRadius: '0.5rem', fontSize: '0.8125rem', color: '#475569'
                                }}>
                                    <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                                        {parsed.diffs.map((diff: string, i: number) => (
                                            <li key={i} dangerouslySetInnerHTML={{
                                                // Thay thế Markdown-style **bold** text thành <strong> HTML nội bộ list
                                                __html: diff.replace(/\*\*(.*?)\*\*/g, '<strong style="color: #0f172a; font-weight: 600;">$1</strong>')
                                            }} />
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    );
                }
            } catch (e) {
                // Ignore parse errors, fallback to default behavior
            }
        }

        if (action === 'CONVERTED') return <span>{details}</span>;
        if (details && !details.startsWith('{')) return <span>{details}</span>;

        switch (action) {
            case 'CREATED': return <span>Tạo Báo giá mới</span>;
            case 'UPDATED': return <span>Cập nhật nội dung Báo giá</span>;
            default: return <span>{action}</span>;
        }
    };

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden font-sans">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Activity size={15} className="text-emerald-600 shrink-0" />
                    <h3 className="m-0 text-sm font-bold text-slate-900">Lịch sử làm việc</h3>
                </div>
                <span className="text-xs font-semibold text-slate-400 tabular-nums">{logs.length}</span>
            </div>
            <div className="p-4">
                <div className="flex flex-col gap-3 relative">
                    <div className="absolute top-3 bottom-3 left-3.5 w-px bg-slate-200 z-0" />

                    {displayLogs.map((log: any) => (
                        <div key={log.id} className="flex gap-3 relative z-10 items-start">
                            <div className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                                {getIconForAction(log.action)}
                            </div>
                            <div className="flex-1 min-w-0 bg-slate-50/80 px-3 py-2.5 rounded-xl border border-slate-100">
                                <div className="text-sm font-medium text-slate-800 leading-snug">
                                    {renderActionText(log.action, log.details, log.id)}
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-1.5 text-xs text-slate-500">
                                    <span className="inline-flex items-center gap-1 truncate">
                                        <UserIcon size={12} className="shrink-0 text-slate-400" />
                                        <span className="truncate font-medium">{log.user?.name || 'Hệ thống'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 shrink-0 tabular-nums text-slate-400">
                                        <Clock size={11} />
                                        {format(new Date(log.createdAt), 'HH:mm dd/MM/yyyy', { locale: vi })}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {(logs && logs.length > 5) && (
                <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 text-center">
                    <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer bg-transparent border-0"
                    >
                        Xem toàn bộ lịch sử xung quanh ({logs.length} thao tác)
                    </button>
                </div>
            )}

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Lịch Sử Báo Giá Bán Hàng">
                <div style={{ padding: '1.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', position: 'relative' }}>
                        {/* Vertical line for timeline */}
                        <div style={{ position: 'absolute', top: '1rem', bottom: '1rem', left: '1.125rem', width: '2px', backgroundColor: '#e2e8f0', zIndex: 0 }}></div>

                        {logs?.map((log: any, index: number) => (
                            <div key={log.id} style={{ display: 'flex', gap: '1rem', position: 'relative', zIndex: 1, alignItems: 'flex-start' }}>
                                <div style={{ width: '2.25rem', height: '2.25rem', borderRadius: '50%', backgroundColor: 'white', border: '2px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, zIndex: 2 }}>
                                    {getIconForAction(log.action)}
                                </div>
                                <div style={{ flex: 1, backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #f1f5f9' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.25rem', gap: '1rem' }}>
                                        <div style={{ margin: 0, fontWeight: 500, color: '#1e293b', fontSize: '0.9rem', flex: 1 }}>
                                            {renderActionText(log.action, log.details, log.id)}
                                        </div>
                                        <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', flexShrink: 0, gap: '0.25rem' }}>
                                            <Clock size={12} />
                                            {format(new Date(log.createdAt), 'HH:mm - dd/MM/yyyy', { locale: vi })}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8rem', color: '#64748b', marginTop: '0.5rem' }}>
                                        <UserIcon size={14} />
                                        <span>{log.user?.name || 'Ai đó'}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </Modal>
        </div>
    );
}
