'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
    Search,
    ArrowUpRight,
    AlertTriangle,
    TrendingUp,
    Wallet,
    ShieldCheck,
    Users,
    X,
    BellRing,
    Command,
    Calendar,
    CheckSquare,
    Building2,
    Package,
    FileText,
    FolderKanban,
    Loader2,
    CornerDownLeft,
    BookOpen,
    Briefcase,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import {
    CalendarEventItem,
    DashboardProPayload,
    DashboardTheme,
    InternalSearchHit,
    TaskItem,
} from '../types';
import {
    answerInternalQuestion,
    formatVndCompact,
    getTimeGreeting,
    InternalQaSummary,
    searchLocalWorkspaceData,
} from '../utils';
import { searchInternalWorkspace } from '../actions';

interface AiCommandHeroProps {
    data: DashboardProPayload;
    extraTasks: TaskItem[];
    extraEvents: CalendarEventItem[];
    theme: DashboardTheme;
    pendingApprovalsCount: number;
    todayEventsCount: number;
    overdueTasksCount: number;
    onQuickScroll: (sectionId: string) => void;
}

const INTERNAL_QUICK_QUERIES = [
    { label: 'Lịch công tác hôm nay', query: 'lịch hôm nay có gì', need: 'always' as const },
    { label: 'Công việc quá hạn', query: 'công việc quá hạn cần gấp', need: 'always' as const },
    { label: 'Báo cáo P&L kỳ', query: 'báo cáo p&l lợi nhuận chi phí', need: 'finance' as const },
    { label: 'Phân tích tuổi nợ', query: 'phân tích tuổi nợ công nợ quá hạn', need: 'finance' as const },
    { label: 'Hồ sơ chờ phê duyệt', query: 'hồ sơ chờ phê duyệt', need: 'always' as const },
    { label: 'Cảnh báo tồn kho', query: 'tồn kho dưới định mức', need: 'inventory' as const },
    { label: 'Quy trình & Tài liệu nội bộ', query: 'tài liệu quy trình nội bộ', need: 'always' as const },
];

export function AiCommandHero({
    data,
    extraTasks,
    extraEvents,
    theme,
    pendingApprovalsCount,
    todayEventsCount,
    overdueTasksCount,
    onQuickScroll,
}: AiCommandHeroProps) {
    const [query, setQuery] = useState('');
    const [liveHits, setLiveHits] = useState<InternalSearchHit[]>([]);
    const [isSearchingLive, setIsSearchingLive] = useState(false);
    const [qaResult, setQaResult] = useState<InternalQaSummary | null>(null);
    const [activeCategory, setActiveCategory] = useState<string>('ALL');
    const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const greeting = getTimeGreeting();
    const visibleQuickQueries = useMemo(
        () =>
            INTERNAL_QUICK_QUERIES.filter((qItem) => {
                if (qItem.need === 'finance') return data.capabilities.canViewFinance;
                if (qItem.need === 'inventory') return data.capabilities.canViewInventory;
                return true;
            }),
        [data.capabilities.canViewFinance, data.capabilities.canViewInventory]
    );

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                inputRef.current?.focus();
            } else if (e.key === 'Escape') {
                setQaResult(null);
                setQuery('');
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const instantLocalHits = useMemo(() => {
        if (query.trim().length < 2) return [];
        return searchLocalWorkspaceData(query, data, extraTasks, extraEvents);
    }, [query, data, extraTasks, extraEvents]);

    useEffect(() => {
        if (query.trim().length < 2) {
            setLiveHits([]);
            setIsSearchingLive(false);
            return;
        }
        let cancelled = false;
        setIsSearchingLive(true);
        const timer = setTimeout(async () => {
            try {
                const res = await searchInternalWorkspace(query.trim(), data.scope);
                if (!cancelled) setLiveHits(res);
            } catch {
                if (!cancelled) setLiveHits([]);
            } finally {
                if (!cancelled) setIsSearchingLive(false);
            }
        }, 220);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, data.scope]);

    const mergedLiveResults = useMemo(() => {
        const map = new Map<string, InternalSearchHit>();
        [...liveHits, ...instantLocalHits].forEach(h => {
            const key = `${h.category}-${h.title.toLowerCase()}`;
            if (!map.has(key)) map.set(key, h);
        });
        return Array.from(map.values());
    }, [liveHits, instantLocalHits]);

    const runInternalLookup = async (text: string) => {
        const clean = text.trim();
        if (!clean) return;
        setQuery(clean);
        setActiveCategory('ALL');

        let fetchedLive: InternalSearchHit[] = liveHits;
        if (clean.length >= 2) {
            setIsSearchingLive(true);
            try {
                fetchedLive = await searchInternalWorkspace(clean, data.scope);
                setLiveHits(fetchedLive);
            } catch {
                fetchedLive = [];
            } finally {
                setIsSearchingLive(false);
            }
        }

        const result = answerInternalQuestion(clean, data, extraTasks, extraEvents, fetchedLive);
        setQaResult(result);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        runInternalLookup(query || 'lịch hôm nay có gì');
    };

    const handleClearSearch = () => {
        setQuery('');
        setQaResult(null);
        setLiveHits([]);
        setActiveCategory('ALL');
        inputRef.current?.focus();
    };

    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const strokeOffset = circumference - (Math.min(100, Math.max(0, data.healthScore)) / 100) * circumference;

    const urgentNotice = data.announcements.find(a => a.isUrgent);

    const toneBadge = (tone: 'emerald' | 'cyan' | 'amber' | 'rose') => {
        if (theme === 'daylight') {
            return {
                emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                cyan: 'bg-sky-50 text-sky-700 border-sky-200',
                amber: 'bg-amber-50 text-amber-700 border-amber-200',
                rose: 'bg-rose-50 text-rose-700 border-rose-200',
            }[tone];
        }
        return {
            emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
            cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
            amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
            rose: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
        }[tone];
    };

    const getHitIcon = (cat: InternalSearchHit['category']) => {
        switch (cat) {
            case 'task': return <CheckSquare size={14} className="text-emerald-400 shrink-0" />;
            case 'calendar': return <Calendar size={14} className="text-violet-400 shrink-0" />;
            case 'customer': return <Building2 size={14} className="text-cyan-400 shrink-0" />;
            case 'project': return <FolderKanban size={14} className="text-indigo-400 shrink-0" />;
            case 'product': return <Package size={14} className="text-amber-400 shrink-0" />;
            case 'document': return <BookOpen size={14} className="text-sky-400 shrink-0" />;
            case 'staff': return <Users size={14} className="text-emerald-400 shrink-0" />;
            default: return <FileText size={14} className="text-rose-400 shrink-0" />;
        }
    };

    const showLiveDropdown = !qaResult && query.trim().length >= 2;
    const displayedHits = qaResult ? qaResult.matchedHits : mergedLiveResults;
    const availableCategories = useMemo(() => {
        const cats = Array.from(new Set(displayedHits.map(h => h.categoryLabel)));
        return ['ALL', ...cats];
    }, [displayedHits]);

    const filteredHits = activeCategory === 'ALL'
        ? displayedHits
        : displayedHits.filter(h => h.categoryLabel === activeCategory);

    return (
        <section className={`${styles.aiHeroCard} p-4 sm:p-6`}>
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
                {/* Left 8 Cols: Executive Briefing + Internal Knowledge & Data Search */}
                <div className="xl:col-span-8 space-y-3.5 sm:space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold tracking-wide border ${
                            theme === 'cyber'
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                            <Briefcase size={12} />
                            TRA CỨU DỮ LIỆU NỘI BỘ
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${styles.subtleSurface} ${styles.textSecondary}`}>
                            {data.scopeLabel}
                        </span>
                    </div>

                    <div>
                        <h2 className={`text-lg sm:text-2xl font-extrabold tracking-tight leading-snug ${styles.textPrimary}`}>
                            {greeting.text} —{' '}
                            <span className="bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400 bg-clip-text text-transparent">
                                {data.user.name}
                            </span>
                        </h2>
                        <p className={`text-xs sm:text-sm mt-1.5 leading-relaxed ${styles.textSecondary}`}>
                            {data.capabilities.canViewSales || data.capabilities.canViewFinance ? (
                                <>
                                    Doanh thu ghi nhận kỳ đạt{' '}
                                    <strong className={styles.textPrimary}>{formatVndCompact(data.kpi.revenue)}</strong>{' '}
                                    ({data.kpi.invoicesCount} HĐ), thực thu{' '}
                                    <strong className="text-emerald-400">{formatVndCompact(data.kpi.cashCollected)}</strong>.{' '}
                                </>
                            ) : null}
                            Hệ thống ghi nhận{' '}
                            <button
                                type="button"
                                onClick={() => onQuickScroll('section-core-work')}
                                className="font-bold text-cyan-400 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                            >
                                {todayEventsCount} lịch công tác hôm nay
                            </button>
                            ,{' '}
                            <button
                                type="button"
                                onClick={() => onQuickScroll('section-core-work')}
                                className="font-bold text-rose-400 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                            >
                                {overdueTasksCount} việc quá hạn
                            </button>{' '}
                            và{' '}
                            <button
                                type="button"
                                onClick={() => onQuickScroll('section-ops')}
                                className="font-bold text-amber-400 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                            >
                                {pendingApprovalsCount} hồ sơ chờ duyệt
                            </button>
                            .
                        </p>
                    </div>

                    {/* Urgent Executive Announcement */}
                    {urgentNotice && !dismissedAnnouncement && (
                        <div className={`flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
                            theme === 'cyber'
                                ? 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}>
                            <div className="flex items-start gap-2.5 min-w-0">
                                <BellRing size={15} className="shrink-0 mt-0.5 text-amber-400" />
                                <div className="min-w-0">
                                    <span className="font-bold">{urgentNotice.title}</span>
                                    <span className="opacity-85 ml-1.5 hidden sm:inline">— {urgentNotice.content}</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDismissedAnnouncement(true)}
                                className="opacity-70 hover:opacity-100 bg-transparent border-0 cursor-pointer text-current shrink-0"
                                aria-label="Ẩn thông báo"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    )}

                    {/* LIVE INTERNAL SEARCH & Q&A INPUT */}
                    <form onSubmit={handleSubmit} className="space-y-2.5">
                        <div className={styles.aiPromptInputWrap}>
                            {isSearchingLive ? (
                                <Loader2 size={17} className="text-cyan-400 animate-spin shrink-0" />
                            ) : (
                                <Search size={17} className="text-cyan-400 shrink-0" />
                            )}
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setQaResult(null);
                                    setActiveCategory('ALL');
                                }}
                                placeholder="Tra cứu dữ liệu nội bộ: tên đối tác, mã dự án, hóa đơn, SKU, nhân sự hoặc đặt câu hỏi điều hành..."
                                className={styles.aiPromptInput}
                            />
                            {query && (
                                <button
                                    type="button"
                                    onClick={handleClearSearch}
                                    className={`p-1 rounded-lg bg-transparent border-0 cursor-pointer ${styles.textMuted} hover:opacity-100`}
                                    aria-label="Xóa từ khóa"
                                >
                                    <X size={14} />
                                </button>
                            )}
                            <span className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${styles.subtleSurface} ${styles.textMuted}`}>
                                <Command size={10} /> K
                            </span>
                            <button
                                type="submit"
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 border-0 cursor-pointer transition-all shadow-sm shrink-0"
                            >
                                <CornerDownLeft size={13} />
                                <span>Tra cứu</span>
                            </button>
                        </div>

                        {/* Executive Quick Lookup Chips */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                            <span className={`text-[11px] font-semibold mr-1 shrink-0 ${styles.textMuted}`}>Tra cứu nhanh:</span>
                            {visibleQuickQueries.map((chip) => (
                                <button
                                    key={chip.label}
                                    type="button"
                                    onClick={() => runInternalLookup(chip.query)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                                        theme === 'cyber'
                                            ? 'bg-slate-800/75 hover:bg-cyan-500/20 text-slate-200 hover:text-cyan-200 border-slate-700/80 hover:border-cyan-400/40'
                                            : 'bg-white/95 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border-slate-200 hover:border-emerald-300'
                                    }`}
                                >
                                    {chip.label}
                                </button>
                            ))}
                        </div>
                    </form>

                    {/* LIVE AS-YOU-TYPE INSTANT SEARCH RESULTS */}
                    {showLiveDropdown && (
                        <div className={`p-4 rounded-2xl border space-y-3 ${
                            theme === 'cyber'
                                ? 'bg-slate-900/90 border-cyan-400/35'
                                : 'bg-white/95 border-emerald-200 shadow-sm'
                        }`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className={`text-xs font-bold flex items-center gap-2 ${styles.textPrimary}`}>
                                    <Search size={14} className="text-cyan-400" />
                                    Tìm thấy <span className="text-cyan-400">{mergedLiveResults.length}</span> bản ghi nội bộ cho &ldquo;{query.trim()}&rdquo;
                                </div>
                                <button
                                    type="button"
                                    onClick={() => runInternalLookup(query)}
                                    className="text-[11px] font-bold text-emerald-400 hover:underline bg-transparent border-0 cursor-pointer"
                                >
                                    Tổng hợp báo cáo nhanh (Enter) →
                                </button>
                            </div>

                            {availableCategories.length > 2 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {availableCategories.map(cat => (
                                        <button
                                            key={cat}
                                            type="button"
                                            onClick={() => setActiveCategory(cat)}
                                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border cursor-pointer transition-all ${
                                                activeCategory === cat
                                                    ? 'bg-cyan-500 text-white border-cyan-400'
                                                    : `${styles.subtleSurface} ${styles.textMuted}`
                                            }`}
                                        >
                                            {cat === 'ALL' ? `Tất cả (${mergedLiveResults.length})` : cat}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {filteredHits.length === 0 ? (
                                <div className={`text-xs py-3 ${styles.textMuted}`}>
                                    Chưa có bản ghi khớp trực tiếp — nhấn <strong>Tra cứu (Enter)</strong> để tổng hợp báo cáo hoặc thử từ khóa khác (VD: <em>tên khách hàng, mã hóa đơn, mã dự án, công việc</em>).
                                </div>
                            ) : (
                                <div className={`grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[240px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                                    {filteredHits.slice(0, 8).map(hit => (
                                        <Link
                                            key={hit.id}
                                            href={hit.href || '/dashboard-pro'}
                                            className={`p-2.5 rounded-xl border ${styles.subtleSurface} hover:border-cyan-400/50 transition-all flex items-start justify-between gap-2 group`}
                                        >
                                            <div className="flex items-start gap-2 min-w-0">
                                                <div className="mt-0.5">{getHitIcon(hit.category)}</div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-extrabold uppercase text-cyan-400">{hit.categoryLabel}</span>
                                                        {hit.badge && (
                                                            <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold ${styles.subtleSurface} ${styles.textSecondary}`}>
                                                                {hit.badge}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className={`text-xs font-bold truncate group-hover:text-cyan-400 transition-colors ${styles.textPrimary}`}>
                                                        {hit.title}
                                                    </div>
                                                    <div className={`text-[11px] truncate ${styles.textMuted}`}>{hit.subtitle}</div>
                                                </div>
                                            </div>
                                            {hit.amount ? (
                                                <span className="text-[11px] font-extrabold text-emerald-400 shrink-0">
                                                    {formatVndCompact(hit.amount)}
                                                </span>
                                            ) : (
                                                <ArrowUpRight size={13} className="text-cyan-400 opacity-60 group-hover:opacity-100 shrink-0 mt-1" />
                                            )}
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* STRUCTURED INTERNAL Q&A PANEL */}
                    {qaResult && (
                        <div className={`p-4 rounded-2xl border space-y-3 transition-all ${
                            theme === 'cyber'
                                ? 'bg-slate-900/90 border-cyan-400/35'
                                : 'bg-white/95 border-emerald-200 shadow-sm'
                        }`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Search size={15} className="text-emerald-400 shrink-0" />
                                    <h3 className={`text-sm font-extrabold ${styles.textPrimary}`}>{qaResult.title}</h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleClearSearch}
                                    className={`p-1 rounded-lg bg-transparent border-0 cursor-pointer ${styles.textMuted} hover:opacity-100`}
                                    aria-label="Đóng kết quả tra cứu"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            <p className={`text-xs leading-relaxed ${styles.textSecondary}`}>{qaResult.answer}</p>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {qaResult.metrics.map((m) => (
                                    <div key={m.label} className={`px-3 py-2 rounded-xl border ${toneBadge(m.tone)}`}>
                                        <div className="text-[10.5px] opacity-80 font-semibold">{m.label}</div>
                                        <div className="text-sm font-extrabold mt-0.5">{m.value}</div>
                                    </div>
                                ))}
                            </div>

                            {qaResult.matchedHits.length > 0 && (
                                <div className={`grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                                    {qaResult.matchedHits.map(hit => (
                                        <Link
                                            key={hit.id}
                                            href={hit.href || '/dashboard-pro'}
                                            className={`p-2.5 rounded-xl border ${styles.subtleSurface} hover:border-cyan-400/50 transition-all flex items-start justify-between gap-2 group`}
                                        >
                                            <div className="flex items-start gap-2 min-w-0">
                                                <div className="mt-0.5">{getHitIcon(hit.category)}</div>
                                                <div className="min-w-0">
                                                    <div className={`text-xs font-bold truncate group-hover:text-cyan-400 ${styles.textPrimary}`}>
                                                        {hit.title}
                                                    </div>
                                                    <div className={`text-[11px] truncate ${styles.textMuted}`}>{hit.subtitle}</div>
                                                </div>
                                            </div>
                                            {hit.amount ? (
                                                <span className="text-[11px] font-extrabold text-emerald-400 shrink-0">
                                                    {formatVndCompact(hit.amount)}
                                                </span>
                                            ) : (
                                                <ArrowUpRight size={13} className="text-cyan-400 shrink-0 mt-0.5" />
                                            )}
                                        </Link>
                                    ))}
                                </div>
                            )}

                            <div className="flex items-center justify-end pt-1">
                                <Link
                                    href={qaResult.actionHref}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300"
                                >
                                    {qaResult.actionLabel}
                                    <ArrowUpRight size={13} />
                                </Link>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right 4 Cols: Overall Enterprise Performance Index */}
                <div className={`xl:col-span-4 rounded-2xl p-4 sm:p-5 border ${styles.subtleSurface}`}>
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <div className={`text-[11px] font-bold uppercase tracking-wider ${styles.textMuted}`}>
                                Chỉ số Hiệu quả Vận hành
                            </div>
                            <div className={`text-xs font-semibold mt-0.5 ${styles.textSecondary}`}>
                                Đánh giá tổng hợp 4 trụ cột quản trị
                            </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-400/30">
                            {data.healthScore >= 85 ? 'Đạt chuẩn tốt' : data.healthScore >= 70 ? 'Ổn định' : 'Cần kiểm soát'}
                        </span>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="relative w-[108px] h-[108px] shrink-0 flex items-center justify-center">
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                                <defs>
                                    <linearGradient id="pulseGaugeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#10b981" />
                                        <stop offset="55%" stopColor="#22d3ee" />
                                        <stop offset="100%" stopColor="#818cf8" />
                                    </linearGradient>
                                </defs>
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={radius}
                                    fill="none"
                                    stroke={theme === 'cyber' ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)'}
                                    strokeWidth="8"
                                />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={radius}
                                    fill="none"
                                    stroke="url(#pulseGaugeGrad)"
                                    strokeWidth="8"
                                    strokeLinecap="round"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeOffset}
                                    style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.16, 1, 0.3, 1)' }}
                                />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className={`text-2xl font-extrabold leading-none ${styles.textPrimary}`}>
                                    {data.healthScore}
                                </span>
                                <span className={`text-[10px] font-bold mt-0.5 ${styles.textMuted}`}>/ 100</span>
                            </div>
                        </div>

                        <div className="flex-1 min-w-0 space-y-2.5">
                            {[
                                { label: 'Tài chính', val: data.healthPillars.finance, icon: Wallet, color: '#10b981' },
                                { label: 'Kinh doanh', val: data.healthPillars.sales, icon: TrendingUp, color: '#22d3ee' },
                                { label: 'Vận hành', val: data.healthPillars.operations, icon: ShieldCheck, color: '#a78bfa' },
                                { label: 'Nhân sự', val: data.healthPillars.people, icon: Users, color: '#f59e0b' },
                            ].map((p) => {
                                const Icon = p.icon;
                                return (
                                    <div key={p.label} className="space-y-1">
                                        <div className="flex items-center justify-between text-[11.5px]">
                                            <span className={`inline-flex items-center gap-1.5 font-semibold ${styles.textSecondary}`}>
                                                <Icon size={12} style={{ color: p.color }} />
                                                {p.label}
                                            </span>
                                            <span className={`font-bold ${styles.textPrimary}`}>{p.val}%</span>
                                        </div>
                                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                            <div
                                                className="h-full rounded-full transition-all duration-700"
                                                style={{ width: `${p.val}%`, backgroundColor: p.color }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className={`mt-3.5 pt-3 border-t flex items-center justify-between text-[11px]`} style={{ borderColor: 'var(--dp-border)' }}>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                            <AlertTriangle size={13} />
                            {overdueTasksCount} việc quá hạn • {data.kpi.overdueInvoiceCount} HĐ trễ hạn
                        </span>
                        <button
                            type="button"
                            onClick={() => runInternalLookup('phân tích tuổi nợ công nợ quá hạn')}
                            className="font-bold text-cyan-400 hover:underline bg-transparent border-0 cursor-pointer p-0"
                        >
                            Rà soát →
                        </button>
                    </div>
                </div>
            </div>
        </section>
    );
}
