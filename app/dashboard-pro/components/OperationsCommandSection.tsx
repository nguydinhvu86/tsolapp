'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    CheckCircle2,
    Package,
    PhoneCall,
    Users,
    Activity,
    ArrowUpRight,
    AlertTriangle,
    Radio,
    BookOpen,
    BellRing,
    Lock,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import {
    ActivityFeedItem,
    ApprovalItem,
    DashboardTheme,
    HrOpsPulse,
    InternalDocumentItem,
    LowStockItem,
    UrgentAnnouncement,
} from '../types';
import { formatVndCompact } from '../utils';

interface OperationsCommandSectionProps {
    approvals: ApprovalItem[];
    canViewInventory: boolean;
    lowStock: LowStockItem[];
    hrOps: HrOpsPulse;
    activities: ActivityFeedItem[];
    internalDocs: InternalDocumentItem[];
    announcements: UrgentAnnouncement[];
    theme: DashboardTheme;
}

export function OperationsCommandSection({
    approvals,
    canViewInventory,
    lowStock,
    hrOps,
    activities,
    internalDocs,
    announcements,
    theme,
}: OperationsCommandSectionProps) {
    const [feedFilter, setFeedFilter] = useState<'all' | 'finance' | 'sales' | 'ops'>('all');

    const filteredActivities = feedFilter === 'all'
        ? activities
        : activities.filter(a => a.category === feedFilter);

    const formatDuration = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m}p ${s < 10 ? '0' : ''}${s}s`;
    };

    return (
        <section id="section-ops" className="space-y-4">
            {/* Row A: Approval Queue + Internal Knowledge/Bulletin + Inventory/HR/PBX */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* 1. Real Executive Approval Queue (Links to Real Audit-Logged Approval Center) */}
                <div className={`${styles.glassCard} lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-3`}>
                    <div>
                        <div className="flex items-start justify-between gap-2 mb-4">
                            <div className="min-w-0">
                                <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                                    <span className="truncate">Hồ Sơ Chờ Phê Duyệt</span>
                                </h3>
                                <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                    {approvals.length > 0
                                        ? `${approvals.length} hồ sơ đang chờ xử lý trong phạm vi quyền`
                                        : 'Không có hồ sơ chờ phê duyệt tồn đọng'}
                                </p>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-400 border border-amber-400/30 shrink-0">
                                {approvals.length} chờ duyệt
                            </span>
                        </div>

                        <div className={`space-y-2.5 max-h-[340px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                            {approvals.length === 0 ? (
                                <div className={`py-8 text-center rounded-2xl border ${styles.subtleSurface}`}>
                                    <CheckCircle2 size={28} className="mx-auto text-emerald-400 mb-2" />
                                    <div className={`text-sm font-bold ${styles.textPrimary}`}>Hoàn tất hàng đợi phê duyệt</div>
                                    <div className={`text-xs mt-1 ${styles.textMuted}`}>Không còn hồ sơ tồn đọng cần xử lý.</div>
                                </div>
                            ) : (
                                approvals.map((item) => (
                                    <div key={item.id} className={`p-3 rounded-xl border ${styles.subtleSurface} space-y-2`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                                    <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                                                        item.urgency === 'urgent'
                                                            ? 'bg-rose-500/20 text-rose-400'
                                                            : item.urgency === 'high'
                                                                ? 'bg-amber-500/20 text-amber-400'
                                                                : 'bg-cyan-500/15 text-cyan-400'
                                                    }`}>
                                                        {item.type}
                                                    </span>
                                                    <span className={`text-[10.5px] ${styles.textMuted}`}>{item.createdAtLabel}</span>
                                                </div>
                                                <div className={`text-xs font-bold leading-snug ${styles.textPrimary}`}>
                                                    {item.title}
                                                </div>
                                                <div className={`text-[11px] mt-0.5 ${styles.textMuted}`}>
                                                    {item.requester} • {item.meta}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--dp-border)' }}>
                                            <span className={`text-xs font-extrabold ${item.amount ? 'text-cyan-400' : styles.textMuted}`}>
                                                {item.amount ? formatVndCompact(item.amount) : 'Hồ sơ nhân sự'}
                                            </span>
                                            <Link
                                                href={item.href}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 transition-all shrink-0"
                                            >
                                                Mở duyệt <ArrowUpRight size={12} />
                                            </Link>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>

                {/* 2. Internal Knowledge Hub & Executive Bulletin */}
                <div className={`${styles.glassCard} lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-3.5`}>
                    <div>
                        <div className="flex items-start justify-between gap-2 mb-3.5">
                            <div className="min-w-0">
                                <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                    <BookOpen size={16} className="text-cyan-400 shrink-0" />
                                    <span className="truncate">Văn Bản &amp; Bảng Tin</span>
                                </h3>
                                <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                    Tài liệu quy trình (SOP) và thông báo nội bộ mới nhất
                                </p>
                            </div>
                            <Link href="/library" className="text-xs font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5 shrink-0">
                                T-Drive <ArrowUpRight size={13} />
                            </Link>
                        </div>

                        <div className={`space-y-2 max-h-[340px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                            {announcements.length === 0 && internalDocs.length === 0 ? (
                                <div className={`py-8 text-center rounded-xl border text-xs ${styles.subtleSurface} ${styles.textMuted}`}>
                                    Chưa có thông báo hoặc tài liệu nội bộ mới.
                                </div>
                            ) : (
                                <>
                                    {announcements.slice(0, 2).map((an) => (
                                        <div key={an.id} className={`p-3 rounded-xl border ${
                                            an.isUrgent
                                                ? theme === 'cyber' ? 'bg-amber-500/10 border-amber-400/30' : 'bg-amber-50 border-amber-200'
                                                : styles.subtleSurface
                                        }`}>
                                            <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-amber-400 mb-1 flex-wrap">
                                                <BellRing size={12} />
                                                <span>{an.isUrgent ? 'THÔNG BÁO TRỌNG TÂM' : 'BẢNG TIN NỘI BỘ'}</span>
                                                <span className={`font-normal ${styles.textMuted}`}>• {an.timeLabel}</span>
                                            </div>
                                            <div className={`text-xs font-bold leading-snug ${styles.textPrimary}`}>{an.title}</div>
                                            <div className={`text-[11px] mt-1 line-clamp-2 ${styles.textMuted}`}>{an.content}</div>
                                        </div>
                                    ))}

                                    {internalDocs.map((doc) => (
                                        <Link
                                            key={doc.id}
                                            href={doc.href}
                                            className={`p-2.5 rounded-xl border ${styles.subtleSurface} hover:border-cyan-400/45 transition-all flex items-center justify-between gap-2.5 group`}
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[10px] font-extrabold text-cyan-400 shrink-0">{doc.code}</span>
                                                    <span className={`text-[10.5px] truncate ${styles.textMuted}`}>• {doc.category}</span>
                                                </div>
                                                <div className={`text-xs font-bold truncate mt-0.5 group-hover:text-cyan-400 ${styles.textPrimary}`}>
                                                    {doc.title}
                                                </div>
                                            </div>
                                            <ArrowUpRight size={14} className="text-cyan-400 shrink-0 opacity-70 group-hover:opacity-100" />
                                        </Link>
                                    ))}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* 3. Warehouse Min-Stock Monitor + HR & PBX Telemetry */}
                <div className={`${styles.glassCard} lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className={`p-3 rounded-xl border ${styles.subtleSurface}`}>
                            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                                <span className={`inline-flex items-center gap-1 ${styles.textMuted}`}>
                                    <Users size={13} className="text-emerald-400 shrink-0" /> Chấm công
                                </span>
                                <span className={styles.pulseDot} />
                            </div>
                            <div className={`text-lg font-extrabold ${styles.textPrimary}`}>
                                {hrOps.presentToday}/{hrOps.totalStaff}
                            </div>
                            <div className={`text-[10.5px] mt-0.5 ${styles.textMuted}`}>
                                {hrOps.scopeLabel} • {hrOps.onlineNow} trực tuyến • {hrOps.lateToday} muộn • {hrOps.onLeaveToday} nghỉ
                            </div>
                        </div>

                        <div className={`p-3 rounded-xl border ${styles.subtleSurface}`}>
                            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                                <span className={`inline-flex items-center gap-1 ${styles.textMuted}`}>
                                    <PhoneCall size={13} className="text-cyan-400 shrink-0" /> Tổng đài PBX
                                </span>
                                <span className="text-[10px] font-extrabold text-emerald-400">
                                    {hrOps.callsAnsweredRate !== null ? `${hrOps.callsAnsweredRate}%` : '—'}
                                </span>
                            </div>
                            <div className={`text-lg font-extrabold ${styles.textPrimary}`}>
                                {hrOps.callsToday} <span className={`text-xs font-semibold ${styles.textMuted}`}>cuộc gọi</span>
                            </div>
                            <div className={`text-[10.5px] mt-0.5 ${styles.textMuted}`}>
                                {hrOps.callsToday > 0 ? `Thời lượng TB: ${formatDuration(hrOps.avgCallDurationSec)}` : 'Chưa phát sinh hôm nay'}
                            </div>
                        </div>
                    </div>

                    <div className="flex-1">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className={`text-xs font-extrabold flex items-center gap-1.5 min-w-0 ${styles.textPrimary}`}>
                                <Package size={15} className="text-amber-400 shrink-0" />
                                <span className="truncate">Cảnh Báo Vật Tư Dưới Định Mức</span>
                            </div>
                            {canViewInventory && (
                                <Link href="/inventory/reports" className="text-[11px] font-bold text-cyan-400 hover:underline shrink-0">
                                    Báo cáo kho →
                                </Link>
                            )}
                        </div>

                        {!canViewInventory ? (
                            <div className={`p-4 rounded-xl border text-center text-xs ${styles.subtleSurface} ${styles.textMuted} flex flex-col items-center gap-1.5`}>
                                <Lock size={15} className="opacity-60" />
                                <span>Tài khoản không được cấp quyền xem tồn kho vật tư.</span>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {lowStock.length === 0 ? (
                                    <div className={`p-4 rounded-xl border text-center text-xs ${styles.subtleSurface} ${styles.textMuted}`}>
                                        Toàn bộ danh mục kho đều đáp ứng ngưỡng tồn kho an toàn.
                                    </div>
                                ) : (
                                    lowStock.slice(0, 3).map((item) => {
                                        const ratio = Math.min(100, Math.round((item.quantity / Math.max(1, item.minStockLevel)) * 100));
                                        return (
                                            <div key={item.id} className={`p-2.5 rounded-xl border ${styles.subtleSurface} space-y-1.5`}>
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className={`text-xs font-bold truncate ${styles.textPrimary}`}>{item.name}</div>
                                                        <div className={`text-[10.5px] truncate ${styles.textMuted}`}>
                                                            {item.sku} • {item.warehouseName}
                                                        </div>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-rose-500/15 text-rose-400 shrink-0">
                                                        <AlertTriangle size={10} /> {item.quantity}/{item.minStockLevel} {item.unit}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                                    <div
                                                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400"
                                                        style={{ width: `${Math.max(8, ratio)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Row B: Real-Time Enterprise Activity Stream */}
            <div className={`${styles.glassCard} p-4 sm:p-5`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-400/25 flex items-center justify-center shrink-0">
                            <Radio size={16} />
                        </div>
                        <div className="min-w-0">
                            <h3 className={`text-sm sm:text-base font-extrabold tracking-tight ${styles.textPrimary}`}>
                                Nhật Ký Nghiệp Vụ Gần Nhất
                            </h3>
                            <p className={`text-xs ${styles.textMuted}`}>
                                Các giao dịch và chứng từ mới nhất trong phạm vi quyền truy cập của bạn
                            </p>
                        </div>
                    </div>

                    <div className={`${styles.segmentedGroup} self-start sm:self-auto overflow-x-auto max-w-full`}>
                        {[
                            { id: 'all' as const, label: 'Tất cả' },
                            { id: 'finance' as const, label: 'Tài chính' },
                            { id: 'sales' as const, label: 'Kinh doanh' },
                            { id: 'ops' as const, label: 'Vận hành' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFeedFilter(tab.id)}
                                className={`${styles.segmentedItem} ${feedFilter === tab.id ? styles.segmentedItemActive : ''}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {filteredActivities.length === 0 ? (
                        <div className={`col-span-full py-6 text-center text-xs ${styles.textMuted}`}>
                            Chưa ghi nhận phát sinh trong danh mục này.
                        </div>
                    ) : (
                        filteredActivities.map((act) => (
                            <div key={act.id} className={`p-3 rounded-xl border ${styles.subtleSurface} flex items-start justify-between gap-2.5`}>
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                        act.status === 'success'
                                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                                            : act.status === 'warning'
                                                ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                                                : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.7)]'
                                    }`} />
                                    <div className="min-w-0">
                                        <div className={`text-xs font-bold truncate ${styles.textPrimary}`}>{act.title}</div>
                                        <div className={`text-[11px] truncate mt-0.5 ${styles.textMuted}`}>{act.subtitle}</div>
                                        <div className={`text-[10.5px] mt-1 flex items-center gap-1.5 flex-wrap ${styles.textMuted}`}>
                                            <Activity size={10} />
                                            <span>{act.actor}</span>
                                            <span>•</span>
                                            <span>{act.timeLabel}</span>
                                        </div>
                                    </div>
                                </div>
                                {act.amount && (
                                    <span className="text-xs font-extrabold text-emerald-400 shrink-0">
                                        +{formatVndCompact(act.amount)}
                                    </span>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>
        </section>
    );
}
