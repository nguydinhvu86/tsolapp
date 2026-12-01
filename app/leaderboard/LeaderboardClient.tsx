'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
    Trophy,
    Flame,
    Target,
    Users,
    DollarSign,
    FileText,
    TrendingUp,
    Sparkles,
    MessageSquare,
    RefreshCw,
    PlusCircle,
    Shield,
    Loader2,
    ChevronRight,
    Hash,
    Search,
    Megaphone,
    BarChart3,
    Lightbulb,
    AtSign,
    Home,
    X,
    Pin,
    Award,
} from 'lucide-react';
import {
    CriteriaKey,
    TimeRangeKey,
    LeaderboardMode,
    getLeaderboardData,
    getGroupLeaderboardData,
    getSocialFeed,
    getCompetitionGroups,
} from './actions';
import { LeaderboardPodium } from './components/LeaderboardPodium';
import { RankListTable } from './components/RankListTable';
import { CreatePostBox } from './components/CreatePostBox';
import { SocialFeedCard } from './components/SocialFeedCard';
import { UserProfileModal } from './components/UserProfileModal';
import { CompetitionGroupModal } from './components/CompetitionGroupModal';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

interface Props {
    initialLeaderboard: any;
    initialFeed: any;
    initialGroups?: any[];
    initialCommunity?: {
        colleagues: any[];
        onlineCount: number;
        announcements: any[];
        myStats: {
            postsCount: number;
            reactionsReceived: number;
            weeklyPostsCount: number;
        };
    };
    currentUser: any;
}

type HubSection = 'FEED' | 'LEADERBOARD';
type FeedChannel = 'ALL' | 'ANNOUNCEMENTS' | 'DISCUSSION' | 'HONOR' | 'POLL' | 'QUESTION' | 'MENTIONS';

const CRITERIA_TABS: { key: CriteriaKey; label: string; icon: any }[] = [
    { key: 'REVENUE', label: 'Doanh thu', icon: DollarSign },
    { key: 'CUSTOMERS', label: 'Khách hàng mới', icon: Users },
    { key: 'LEADS', label: 'Cơ hội bán', icon: Target },
    { key: 'ESTIMATES', label: 'Báo giá lập', icon: FileText },
    { key: 'CONVERSION_RATE', label: 'Tỷ lệ chốt', icon: TrendingUp },
];

const TIME_TABS: { key: TimeRangeKey; label: string }[] = [
    { key: 'TODAY', label: 'Hôm nay' },
    { key: 'THIS_WEEK', label: 'Tuần này' },
    { key: 'THIS_MONTH', label: 'Tháng này' },
    { key: 'THIS_QUARTER', label: 'Quý này' },
    { key: 'THIS_YEAR', label: 'Năm nay' },
    { key: 'CUSTOM', label: 'Tùy chỉnh' },
];

export default function LeaderboardClient({
    initialLeaderboard,
    initialFeed,
    initialGroups = [],
    initialCommunity,
    currentUser,
}: Props) {
    // Default to the unified Company Feed so users immediately land in the interactive hub
    const searchParams = useSearchParams();
    const [activeSection, setActiveSection] = useState<HubSection>(() => {
        const tab = searchParams?.get('tab');
        if (tab === 'team' || tab === 'leaderboard') return 'LEADERBOARD';
        return 'FEED';
    });

    // Feed filtering state
    const [activeChannel, setActiveChannel] = useState<FeedChannel>('ALL');
    const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedHashtag, setSelectedHashtag] = useState('');
    const [showAnnouncements, setShowAnnouncements] = useState(true);

    // Leaderboard state
    const [mode, setMode] = useState<LeaderboardMode>(() =>
        searchParams?.get('tab') === 'team' ? 'TEAM' : 'INDIVIDUAL'
    );

    // Sync section/mode when navigating via notification deep links (?postId=..., ?commentId=..., ?tab=team)
    useEffect(() => {
        const tab = searchParams?.get('tab');
        const postId = searchParams?.get('postId');
        const commentId = searchParams?.get('commentId');

        if (postId || commentId) {
            setActiveSection('FEED');
            setActiveChannel('ALL');
            setSelectedGroupFilter('');
            setSelectedHashtag('');
            setSearchQuery('');
        } else if (tab === 'team') {
            setActiveSection('LEADERBOARD');
            setMode('TEAM');
        } else if (tab === 'leaderboard') {
            setActiveSection('LEADERBOARD');
        }
    }, [searchParams]);
    const [criteria, setCriteria] = useState<CriteriaKey>(initialLeaderboard?.criteria || 'REVENUE');
    const [timeRange, setTimeRange] = useState<TimeRangeKey>(initialLeaderboard?.timeRange || 'THIS_MONTH');
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');

    // Datasets
    const [individualData, setIndividualData] = useState<any>(initialLeaderboard);
    const [teamData, setTeamData] = useState<any>(null);
    const [feedPosts, setFeedPosts] = useState<any[]>(initialFeed?.posts || []);
    const [feedPagination, setFeedPagination] = useState<any>(initialFeed?.pagination || { page: 1, totalPages: 1, total: 0 });
    const [competitionGroups, setCompetitionGroups] = useState<any[]>(initialGroups);

    const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
    const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);

    // Mention trigger & Modals
    const [activeMention, setActiveMention] = useState<{ name: string; id: string; type?: 'USER' | 'TEAM' } | null>(null);
    const [selectedUserIdForProfile, setSelectedUserIdForProfile] = useState<string | null>(null);
    const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
    const [selectedGroupForEdit, setSelectedGroupForEdit] = useState<any | null>(null);

    const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER';
    const colleagues = initialCommunity?.colleagues || [];
    const onlineCount = initialCommunity?.onlineCount || 0;
    const companyAnnouncements = initialCommunity?.announcements || [];
    const myStats = initialCommunity?.myStats || { postsCount: 0, reactionsReceived: 0, weeklyPostsCount: 0 };

    const activeData =
        mode === 'INDIVIDUAL'
            ? individualData
            : teamData || { criteria, timeRange, topThree: [], fullList: [], summary: {} };

    // Fetch Leaderboard when filters change
    const fetchLeaderboard = async () => {
        setIsLoadingLeaderboard(true);
        try {
            if (mode === 'INDIVIDUAL') {
                const data = await getLeaderboardData({
                    criteria,
                    timeRange,
                    customStart: customStart || undefined,
                    customEnd: customEnd || undefined,
                });
                setIndividualData(data);
            } else {
                const data = await getGroupLeaderboardData({
                    criteria,
                    timeRange,
                    customStart: customStart || undefined,
                    customEnd: customEnd || undefined,
                });
                setTeamData(data);
            }
        } catch (err) {
            console.error('Error fetching leaderboard:', err);
        } finally {
            setIsLoadingLeaderboard(false);
        }
    };

    useEffect(() => {
        fetchLeaderboard();
    }, [mode, criteria, timeRange, customStart, customEnd]);

    const refreshFeed = async () => {
        setIsRefreshingFeed(true);
        try {
            const data = await getSocialFeed({ page: 1, limit: 25 });
            setFeedPosts(data.posts || []);
            setFeedPagination(data.pagination);
        } catch (err) {
            console.error('Error refreshing feed:', err);
        } finally {
            setIsRefreshingFeed(false);
        }
    };

    const handleLoadMore = async () => {
        if (isLoadingMore || (feedPagination?.page || 1) >= (feedPagination?.totalPages || 1)) return;
        setIsLoadingMore(true);
        try {
            const nextPage = (feedPagination?.page || 1) + 1;
            const data = await getSocialFeed({ page: nextPage, limit: 25 });
            setFeedPosts((prev) => {
                const existingIds = new Set(prev.map((p) => p.id));
                const appended = (data.posts || []).filter((p: any) => !existingIds.has(p.id));
                return [...prev, ...appended];
            });
            setFeedPagination(data.pagination);
        } catch (err) {
            console.error('Error loading more posts:', err);
        } finally {
            setIsLoadingMore(false);
        }
    };

    const handleCheerUser = (userName: string, userId: string) => {
        setActiveMention({ name: userName, id: userId, type: 'USER' });
        setActiveSection('FEED');
        setActiveChannel('ALL');
        setSelectedGroupFilter('');
        setTimeout(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 60);
    };

    const handleCheerTeam = (groupName: string, groupId: string) => {
        setActiveMention({ name: groupName, id: groupId, type: 'TEAM' });
        setActiveSection('FEED');
        setActiveChannel('ALL');
        setSelectedGroupFilter('');
        setTimeout(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 60);
    };

    const handleOpenGroupModal = (groupToEdit?: any) => {
        setSelectedGroupForEdit(groupToEdit || null);
        setIsGroupModalOpen(true);
    };

    const handleGroupSaved = async () => {
        const groups = await getCompetitionGroups();
        setCompetitionGroups(groups);
        fetchLeaderboard();
        refreshFeed();
    };

    const formatVND = (amount: number) =>
        new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(
            amount || 0
        );

    const formatScoreValue = (score: number) => {
        if (criteria === 'REVENUE') return formatVND(score || 0);
        if (criteria === 'CUSTOMERS') return `${score || 0} Khách hàng`;
        if (criteria === 'LEADS') return `${score || 0} Cơ hội`;
        if (criteria === 'ESTIMATES') return `${score || 0} Báo giá`;
        if (criteria === 'CONVERSION_RATE') return `${score || 0}%`;
        return `${score || 0}`;
    };

    // Current user's rank in individual leaderboard
    const myRankEntry = useMemo(() => {
        const list = individualData?.fullList || [];
        return list.find((item: any) => item.user?.id === currentUser?.id) || null;
    }, [individualData, currentUser?.id]);

    // Extract trending hashtags dynamically from posts
    const trendingHashtags = useMemo(() => {
        const counts = new Map<string, number>();
        feedPosts.forEach((p) => {
            const matches = (p.content || '').match(/#[A-Za-zÀ-ỹ0-9_]+/g) || [];
            matches.forEach((tag: string) => {
                counts.set(tag, (counts.get(tag) || 0) + 1);
            });
        });
        const sorted = Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([tag, count]) => ({ tag, count }));

        if (sorted.length > 0) return sorted;
        return [
            { tag: '#VinhDanhTSOL', count: 0 },
            { tag: '#TinVuiChotSale', count: 0 },
            { tag: '#ChiaSeKinhNghiem', count: 0 },
            { tag: '#HoiDapNoiBo', count: 0 },
            { tag: '#DeXuatCaiTien', count: 0 },
        ];
    }, [feedPosts]);

    // Channel counters
    const channelCounts = useMemo(() => {
        const counts: Record<FeedChannel, number> = {
            ALL: feedPosts.length,
            ANNOUNCEMENTS: 0,
            DISCUSSION: 0,
            HONOR: 0,
            POLL: 0,
            QUESTION: 0,
            MENTIONS: 0,
        };
        feedPosts.forEach((p) => {
            const cat = p.metadata?.category;
            const hasPoll = Boolean(p.metadata?.poll);
            if (p.isPinned || cat === 'ANNOUNCEMENT' || p.type === 'SYSTEM_MILESTONE') counts.ANNOUNCEMENTS += 1;
            if (hasPoll || cat === 'POLL') counts.POLL += 1;
            if (cat === 'QUESTION') counts.QUESTION += 1;
            if (cat === 'HONOR' || p.type === 'ACHIEVEMENT_ANNOUNCEMENT') counts.HONOR += 1;
            if (
                (!cat && p.type === 'USER_POST' && !hasPoll) ||
                cat === 'DISCUSSION'
            ) {
                counts.DISCUSSION += 1;
            }
            const mentionedMe =
                (p.mentions || []).some((m: any) => m.mentionedUserId === currentUser?.id || m.mentionedUser?.id === currentUser?.id) ||
                (currentUser?.name && (p.content || '').includes(`@${currentUser.name}`));
            if (mentionedMe) counts.MENTIONS += 1;
        });
        return counts;
    }, [feedPosts, currentUser?.id, currentUser?.name]);

    // Filtered posts based on Channel + Team + Hashtag + Search
    const filteredPosts = useMemo(() => {
        return feedPosts.filter((p) => {
            if (selectedGroupFilter && p.groupId !== selectedGroupFilter) return false;

            const cat = p.metadata?.category;
            const hasPoll = Boolean(p.metadata?.poll);

            if (activeChannel === 'ANNOUNCEMENTS' && !(p.isPinned || cat === 'ANNOUNCEMENT' || p.type === 'SYSTEM_MILESTONE')) {
                return false;
            }
            if (activeChannel === 'HONOR' && !(cat === 'HONOR' || p.type === 'ACHIEVEMENT_ANNOUNCEMENT')) {
                return false;
            }
            if (activeChannel === 'POLL' && !(hasPoll || cat === 'POLL')) {
                return false;
            }
            if (activeChannel === 'QUESTION' && cat !== 'QUESTION') {
                return false;
            }
            if (activeChannel === 'DISCUSSION' && !((!cat && p.type === 'USER_POST' && !hasPoll) || cat === 'DISCUSSION')) {
                return false;
            }
            if (activeChannel === 'MENTIONS') {
                const mentionedMe =
                    (p.mentions || []).some(
                        (m: any) => m.mentionedUserId === currentUser?.id || m.mentionedUser?.id === currentUser?.id
                    ) || (currentUser?.name && (p.content || '').includes(`@${currentUser.name}`));
                if (!mentionedMe) return false;
            }

            if (selectedHashtag) {
                if (!(p.content || '').toLowerCase().includes(selectedHashtag.toLowerCase())) return false;
            }

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const inContent = (p.content || '').toLowerCase().includes(q);
                const inAuthor = (p.author?.name || '').toLowerCase().includes(q);
                const inPoll = (p.metadata?.poll?.question || '').toLowerCase().includes(q);
                const inGroup = (p.group?.name || '').toLowerCase().includes(q);
                if (!inContent && !inAuthor && !inPoll && !inGroup) return false;
            }

            return true;
        });
    }, [feedPosts, activeChannel, selectedGroupFilter, selectedHashtag, searchQuery, currentUser?.id, currentUser?.name]);

    // Derived competition analytics for Leaderboard Tab
    const competitionStats = useMemo(() => {
        const list = activeData.fullList || [];
        if (list.length === 0) return null;

        let highestDeltaItem: any = null;
        let maxDelta = 0;
        let highestRateItem: any = null;
        let maxRate = -1;

        list.forEach((item: any) => {
            if ((item.delta || 0) > maxDelta) {
                maxDelta = item.delta;
                highestDeltaItem = item;
            }
            const rate = mode === 'TEAM' ? item.stats?.targetProgress || 0 : item.stats?.conversionRate || 0;
            if (rate > maxRate) {
                maxRate = rate;
                highestRateItem = item;
            }
        });

        const top1 = activeData.topThree?.[0];
        const top2 = activeData.topThree?.[1];
        const leadMargin = top1 && top2 && (top1.score || 0) > (top2.score || 0) ? (top1.score || 0) - (top2.score || 0) : 0;

        return { highestDeltaItem, maxDelta, highestRateItem, maxRate, leadMargin };
    }, [activeData, mode]);

    const selectedGroupObj = competitionGroups.find((g) => g.id === selectedGroupFilter);
    const hasActiveFeedFilters = activeChannel !== 'ALL' || Boolean(selectedGroupFilter) || Boolean(selectedHashtag) || Boolean(searchQuery.trim());

    const CHANNEL_ITEMS: { id: FeedChannel; label: string; icon: any; accent: string }[] = [
        { id: 'ALL', label: 'Tất cả bảng tin', icon: Home, accent: 'text-emerald-600' },
        { id: 'ANNOUNCEMENTS', label: 'Thông báo & Ghim', icon: Megaphone, accent: 'text-rose-500' },
        { id: 'DISCUSSION', label: 'Thảo luận & Chia sẻ', icon: MessageSquare, accent: 'text-slate-600' },
        { id: 'HONOR', label: 'Vinh danh & Khen thưởng', icon: Trophy, accent: 'text-amber-500' },
        { id: 'POLL', label: 'Bình chọn nhanh', icon: BarChart3, accent: 'text-indigo-500' },
        { id: 'QUESTION', label: 'Hỏi đáp & Đề xuất', icon: Lightbulb, accent: 'text-sky-500' },
        { id: 'MENTIONS', label: 'Nhắc đến tôi (@)', icon: AtSign, accent: 'text-emerald-600' },
    ];

    return (
        <div className="min-h-screen bg-slate-50/70 p-3 sm:p-5 lg:p-6 font-sans max-w-[1520px] mx-auto space-y-5">
            {/* Compact Single-Row Top Company Hub Header */}
            <header className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Brand & Live Status */}
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-xs shrink-0">
                        <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base font-extrabold tracking-tight text-slate-900 m-0 truncate">
                                Mạng Nội Bộ &amp; Vinh Danh
                            </h1>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                {onlineCount > 0 ? `${onlineCount} đang hoạt động` : `${colleagues.length} thành viên`}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-500 m-0 truncate">
                            Không gian trao đổi chung, chia sẻ kinh nghiệm, bình chọn và tôn vinh đồng đội
                        </p>
                    </div>
                </div>

                {/* Center Primary 2-Tab Navigation */}
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/70 self-start lg:self-auto shrink-0">
                    <button
                        type="button"
                        onClick={() => setActiveSection('FEED')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            activeSection === 'FEED'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Bảng Tin Công Ty</span>
                        {feedPosts.length > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 text-[10px]">
                                {feedPagination?.total || feedPosts.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveSection('LEADERBOARD')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            activeSection === 'LEADERBOARD'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                        <span>Bảng Xếp Hạng Thi Đua</span>
                    </button>
                </div>

                {/* Right Search & Actions */}
                <div className="flex items-center gap-2 w-full lg:w-auto">
                    {activeSection === 'FEED' && (
                        <div className="relative flex-1 lg:w-60">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Tìm bài viết, #tag, đồng nghiệp..."
                                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={activeSection === 'FEED' ? refreshFeed : fetchLeaderboard}
                        disabled={isRefreshingFeed || isLoadingLeaderboard}
                        className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
                        title="Làm mới dữ liệu"
                    >
                        <RefreshCw
                            className={`w-3.5 h-3.5 ${isRefreshingFeed || isLoadingLeaderboard ? 'animate-spin' : ''}`}
                        />
                    </button>

                    {isAdmin && (
                        <button
                            type="button"
                            onClick={() => handleOpenGroupModal()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                        >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Tạo Nhóm</span>
                        </button>
                    )}
                </div>
            </header>

            {/* ================================================================= */}
            {/* TAB 1: COMPANY SOCIAL NETWORK HUB (3-Column Workplace Layout)      */}
            {/* ================================================================= */}
            {activeSection === 'FEED' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT SIDEBAR (3 Cols): My Profile + Channels + Teams */}
                    <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-4">
                        {/* 1. My Mini Profile Card */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
                            <div
                                onClick={() => currentUser?.id && setSelectedUserIdForProfile(currentUser.id)}
                                className="flex items-center gap-3 cursor-pointer group"
                            >
                                <img
                                    src={
                                        currentUser?.avatar ||
                                        `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser?.name || 'U')}&background=059669&color=fff&size=80`
                                    }
                                    alt={currentUser?.name || 'User'}
                                    className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0 group-hover:ring-2 group-hover:ring-emerald-500/40 transition-all"
                                />
                                <div className="min-w-0">
                                    <div className="font-bold text-sm text-slate-900 group-hover:text-emerald-700 truncate">
                                        {currentUser?.name || 'Thành viên'}
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                        {currentUser?.employeeProfile?.position ||
                                            currentUser?.employeeProfile?.department ||
                                            currentUser?.role ||
                                            'Thành viên công ty'}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 text-center">
                                <div className="bg-slate-50/80 rounded-lg py-1.5 px-1">
                                    <div className="text-xs font-extrabold text-slate-900">{myStats.postsCount}</div>
                                    <div className="text-[10px] text-slate-500">Bài viết</div>
                                </div>
                                <div className="bg-slate-50/80 rounded-lg py-1.5 px-1">
                                    <div className="text-xs font-extrabold text-rose-600">{myStats.reactionsReceived}</div>
                                    <div className="text-[10px] text-slate-500">Cổ vũ</div>
                                </div>
                                <div
                                    onClick={() => setActiveSection('LEADERBOARD')}
                                    className="bg-amber-50/80 rounded-lg py-1.5 px-1 cursor-pointer hover:bg-amber-100/70 transition-colors"
                                >
                                    <div className="text-xs font-extrabold text-amber-700">
                                        {myRankEntry?.rank ? `#${myRankEntry.rank}` : '—'}
                                    </div>
                                    <div className="text-[10px] text-amber-700/80">Hạng</div>
                                </div>
                            </div>
                        </div>

                        {/* 2. Communication Channels */}
                        <nav className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-2.5 space-y-0.5">
                            <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Kênh trao đổi
                            </div>
                            {CHANNEL_ITEMS.map((ch) => {
                                const Icon = ch.icon;
                                const isActive = activeChannel === ch.id && !selectedGroupFilter;
                                const count = channelCounts[ch.id] || 0;
                                return (
                                    <button
                                        key={ch.id}
                                        type="button"
                                        onClick={() => {
                                            setActiveChannel(ch.id);
                                            setSelectedGroupFilter('');
                                        }}
                                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                            isActive
                                                ? 'bg-emerald-50 text-emerald-800 font-bold'
                                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-600' : ch.accent}`} />
                                            <span className="truncate">{ch.label}</span>
                                        </span>
                                        {count > 0 && (
                                            <span
                                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                                                    isActive
                                                        ? 'bg-emerald-200/70 text-emerald-900'
                                                        : 'bg-slate-100 text-slate-500'
                                                }`}
                                            >
                                                {count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </nav>

                        {/* 3. Teams / Competition Groups */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-2.5 space-y-1">
                            <div className="flex items-center justify-between px-2.5 py-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    Nhóm &amp; Đội thi đua ({competitionGroups.length})
                                </span>
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => handleOpenGroupModal()}
                                        className="text-[10px] font-bold text-emerald-600 hover:underline cursor-pointer"
                                    >
                                        + Tạo
                                    </button>
                                )}
                            </div>
                            {competitionGroups.length > 0 ? (
                                <div className="space-y-0.5">
                                    {competitionGroups.map((g: any) => {
                                        const isSelected = selectedGroupFilter === g.id;
                                        return (
                                            <button
                                                key={g.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedGroupFilter(isSelected ? '' : g.id);
                                                    setActiveChannel('ALL');
                                                }}
                                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-emerald-50 text-emerald-800 font-bold'
                                                        : 'text-slate-600 hover:bg-slate-50'
                                                }`}
                                            >
                                                <span className="flex items-center gap-2 min-w-0">
                                                    <span className="text-sm shrink-0">{g.avatar || '🛡️'}</span>
                                                    <span className="truncate">{g.name}</span>
                                                </span>
                                                <span className="text-[10px] text-slate-400 shrink-0">
                                                    {g.members?.length || 0} TV
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="px-2.5 py-2 text-[11px] text-slate-400">
                                    Chưa có nhóm nào. {isAdmin ? 'Bấm "+ Tạo" để lập nhóm theo phòng ban.' : ''}
                                </div>
                            )}
                        </div>
                    </aside>

                    {/* CENTER STREAM (6 Cols): Announcements + Composer + Feed */}
                    <main className="lg:col-span-6 space-y-4">
                        {/* Company Official Announcements Banner (if any) */}
                        {companyAnnouncements.length > 0 && showAnnouncements && (
                            <div className="bg-gradient-to-r from-emerald-50/90 to-teal-50/70 rounded-2xl border border-emerald-200/80 p-3.5 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                                        <Megaphone className="w-4 h-4 text-emerald-600" />
                                        <span>Thông Báo Chính Thức Từ Công Ty</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowAnnouncements(false)}
                                        className="text-emerald-700/60 hover:text-emerald-900 cursor-pointer"
                                        title="Ẩn thông báo"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div className="space-y-1.5">
                                    {companyAnnouncements.map((ann: any) => (
                                        <div
                                            key={ann.id}
                                            className="bg-white/90 rounded-xl px-3 py-2 border border-emerald-200/60 text-xs"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-slate-900 flex items-center gap-1">
                                                    {ann.isPinned && <Pin className="w-3 h-3 text-amber-500" />}
                                                    {ann.title}
                                                </span>
                                                <span className="text-[10px] text-slate-400 shrink-0" suppressHydrationWarning>
                                                    {formatDistanceToNow(new Date(ann.createdAt), {
                                                        addSuffix: true,
                                                        locale: vi,
                                                    })}
                                                </span>
                                            </div>
                                            {ann.content && (
                                                <p className="text-[11px] text-slate-600 mt-0.5 mb-0 line-clamp-2">
                                                    {ann.content}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Smart Composer */}
                        <CreatePostBox
                            currentUser={currentUser}
                            competitionGroups={competitionGroups}
                            onPostCreated={refreshFeed}
                            initialMention={activeMention}
                            onClearInitialMention={() => setActiveMention(null)}
                            defaultGroupId={selectedGroupFilter}
                        />

                        {/* Active Filter Chips */}
                        {hasActiveFeedFilters && (
                            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-slate-500 font-medium">Đang lọc:</span>
                                    {activeChannel !== 'ALL' && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                                            {CHANNEL_ITEMS.find((c) => c.id === activeChannel)?.label}
                                            <X
                                                className="w-3 h-3 cursor-pointer"
                                                onClick={() => setActiveChannel('ALL')}
                                            />
                                        </span>
                                    )}
                                    {selectedGroupObj && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200">
                                            {selectedGroupObj.avatar || '🛡️'} {selectedGroupObj.name}
                                            <X
                                                className="w-3 h-3 cursor-pointer"
                                                onClick={() => setSelectedGroupFilter('')}
                                            />
                                        </span>
                                    )}
                                    {selectedHashtag && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                                            {selectedHashtag}
                                            <X
                                                className="w-3 h-3 cursor-pointer"
                                                onClick={() => setSelectedHashtag('')}
                                            />
                                        </span>
                                    )}
                                    {searchQuery.trim() && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                            &ldquo;{searchQuery.trim()}&rdquo;
                                            <X className="w-3 h-3 cursor-pointer" onClick={() => setSearchQuery('')} />
                                        </span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveChannel('ALL');
                                        setSelectedGroupFilter('');
                                        setSelectedHashtag('');
                                        setSearchQuery('');
                                    }}
                                    className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                                >
                                    Xóa lọc
                                </button>
                            </div>
                        )}

                        {/* Feed Stream (Natural Full-Page Scroll, Zero Nested Scroll Trap) */}
                        <div className="space-y-4">
                            {filteredPosts.length > 0 ? (
                                filteredPosts.map((post: any) => (
                                    <SocialFeedCard
                                        key={post.id}
                                        post={post}
                                        currentUserId={currentUser?.id}
                                        currentUserRole={currentUser?.role}
                                        onPostUpdated={refreshFeed}
                                        onViewProfile={(id) => setSelectedUserIdForProfile(id)}
                                        onSelectHashtag={(tag) => setSelectedHashtag(tag)}
                                    />
                                ))
                            ) : (
                                <div className="p-10 text-center bg-white rounded-2xl border border-slate-200/90 space-y-2">
                                    <Sparkles className="w-8 h-8 mx-auto text-emerald-400 opacity-70" />
                                    <p className="font-bold text-sm text-slate-700 m-0">
                                        {hasActiveFeedFilters
                                            ? 'Chưa có bài viết nào phù hợp với bộ lọc này.'
                                            : 'Bảng tin công ty chưa có bài viết nào.'}
                                    </p>
                                    <p className="text-xs text-slate-400 m-0">
                                        {hasActiveFeedFilters
                                            ? 'Thử xóa bộ lọc hoặc trở thành người đầu tiên đăng bài trong kênh này!'
                                            : 'Hãy đăng bài chia sẻ tin vui, đặt câu hỏi hoặc tạo một bình chọn nhanh để khuấy động không khí!'}
                                    </p>
                                </div>
                            )}

                            {/* Load More Button */}
                            {(feedPagination?.page || 1) < (feedPagination?.totalPages || 1) && (
                                <div className="text-center pt-1">
                                    <button
                                        type="button"
                                        onClick={handleLoadMore}
                                        disabled={isLoadingMore}
                                        className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                        <span>{isLoadingMore ? 'Đang tải thêm...' : 'Xem thêm bài viết cũ hơn'}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </main>

                    {/* RIGHT SIDEBAR (3 Cols): Online Colleagues + Top 3 Spotlight + Trending Tags */}
                    <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-4">
                        {/* 1. Top 3 Vinh Danh Nhanh */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center">
                                        <Trophy className="w-3.5 h-3.5" />
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-bold text-slate-900 m-0">Top 3 Tháng Này</h3>
                                        <p className="text-[10px] text-slate-400 m-0">Theo doanh thu kỳ</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveSection('LEADERBOARD')}
                                    className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                    <span>Chi tiết</span>
                                    <ChevronRight className="w-3 h-3" />
                                </button>
                            </div>

                            <div className="space-y-2">
                                {(individualData?.topThree || []).slice(0, 3).map((champ: any, idx: number) => {
                                    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
                                    return (
                                        <div
                                            key={champ.user?.id || idx}
                                            className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                                                idx === 0
                                                    ? 'bg-amber-50/60 border-amber-200/80'
                                                    : 'bg-slate-50/70 border-slate-100'
                                            }`}
                                        >
                                            <div
                                                onClick={() => champ.user?.id && setSelectedUserIdForProfile(champ.user.id)}
                                                className="flex items-center gap-2 min-w-0 cursor-pointer group"
                                            >
                                                <span className="text-sm shrink-0">{medal}</span>
                                                <img
                                                    src={
                                                        champ.user?.avatar ||
                                                        `https://ui-avatars.com/api/?name=${encodeURIComponent(champ.user?.name || 'U')}&background=059669&color=fff&size=60`
                                                    }
                                                    alt={champ.user?.name || 'User'}
                                                    className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                                                />
                                                <div className="min-w-0">
                                                    <div className="font-bold text-xs text-slate-900 group-hover:text-emerald-700 truncate">
                                                        {champ.user?.name || 'Thành viên'}
                                                    </div>
                                                    <div className="text-[10px] text-slate-500 font-mono truncate">
                                                        {formatVND(champ.score || 0)}
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    champ.user && handleCheerUser(champ.user.name, champ.user.id)
                                                }
                                                className="px-2 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-[10px] font-bold shrink-0 cursor-pointer transition-colors"
                                                title="Gửi lời chúc mừng lên bảng tin"
                                            >
                                                Cổ vũ
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* 2. Colleagues Online / Directory */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center">
                                        <Users className="w-3.5 h-3.5" />
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-bold text-slate-900 m-0">Đồng Nghiệp</h3>
                                        <p className="text-[10px] text-slate-400 m-0">
                                            {onlineCount} online • {colleagues.length} nhân sự
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                                {colleagues.slice(0, 12).map((col: any) => (
                                    <div
                                        key={col.id}
                                        className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-50 transition-colors group"
                                    >
                                        <div
                                            onClick={() => setSelectedUserIdForProfile(col.id)}
                                            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                                        >
                                            <div className="relative shrink-0">
                                                <img
                                                    src={
                                                        col.avatar ||
                                                        `https://ui-avatars.com/api/?name=${encodeURIComponent(col.name || 'U')}&background=059669&color=fff&size=60`
                                                    }
                                                    alt={col.name}
                                                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                                                />
                                                <span
                                                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                                                        col.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                                                    }`}
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-slate-800 group-hover:text-emerald-700 truncate">
                                                    {col.name}
                                                </div>
                                                <div className="text-[10px] text-slate-400 truncate">{col.department}</div>
                                            </div>
                                        </div>

                                        {col.id !== currentUser?.id && (
                                            <button
                                                type="button"
                                                onClick={() => handleCheerUser(col.name, col.id)}
                                                className="opacity-0 group-hover:opacity-100 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-bold transition-all cursor-pointer shrink-0"
                                                title={`Khen ngợi / tag ${col.name}`}
                                            >
                                                Tag
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* 3. Trending Hashtags */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-2.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                <Hash className="w-3.5 h-3.5 text-blue-600" />
                                <span>Chủ Đề Nổi Bật</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {trendingHashtags.map((item) => (
                                    <button
                                        key={item.tag}
                                        type="button"
                                        onClick={() =>
                                            setSelectedHashtag(selectedHashtag === item.tag ? '' : item.tag)
                                        }
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                            selectedHashtag === item.tag
                                                ? 'bg-blue-600 text-white border-blue-600'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
                                        }`}
                                    >
                                        {item.tag}
                                        {item.count > 0 && <span className="ml-1 opacity-70">({item.count})</span>}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* 4. Compact Company Pulse */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-2.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                                <Flame className="w-3.5 h-3.5 text-amber-500" />
                                <span>Nhịp Đập Công Ty</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-center">
                                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <div className="text-xs font-extrabold text-emerald-700 truncate">
                                        {formatVND(individualData?.summary?.totalRevenue || 0)}
                                    </div>
                                    <div className="text-[10px] text-slate-400">Doanh thu tháng</div>
                                </div>
                                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                                    <div className="text-xs font-extrabold text-blue-600">
                                        {myStats.weeklyPostsCount}
                                    </div>
                                    <div className="text-[10px] text-slate-400">Bài viết 7 ngày</div>
                                </div>
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* ================================================================= */}
            {/* TAB 2: DEDICATED LEADERBOARD & COMPETITION ARENA                   */}
            {/* ================================================================= */}
            {activeSection === 'LEADERBOARD' && (
                <div className="space-y-5">
                    {/* Single Compact Filter Toolbar */}
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {/* Individual / Team Toggle */}
                            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/70">
                                <button
                                    type="button"
                                    onClick={() => setMode('INDIVIDUAL')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        mode === 'INDIVIDUAL'
                                            ? 'bg-emerald-600 text-white shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <Users className="w-3.5 h-3.5" />
                                    <span>Cá nhân</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('TEAM')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                        mode === 'TEAM'
                                            ? 'bg-emerald-600 text-white shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <Shield className="w-3.5 h-3.5" />
                                    <span>Đội nhóm</span>
                                </button>
                            </div>

                            {/* Criteria Selector */}
                            <select
                                value={criteria}
                                onChange={(e) => setCriteria(e.target.value as CriteriaKey)}
                                className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                            >
                                {CRITERIA_TABS.map((t) => (
                                    <option key={t.key} value={t.key}>
                                        Tiêu chí: {t.label}
                                    </option>
                                ))}
                            </select>

                            {/* Time Range Selector */}
                            <select
                                value={timeRange}
                                onChange={(e) => setTimeRange(e.target.value as TimeRangeKey)}
                                className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                            >
                                {TIME_TABS.map((t) => (
                                    <option key={t.key} value={t.key}>
                                        Kỳ: {t.label}
                                    </option>
                                ))}
                            </select>

                            {timeRange === 'CUSTOM' && (
                                <div className="flex items-center gap-1.5 text-xs">
                                    <input
                                        type="date"
                                        value={customStart}
                                        onChange={(e) => setCustomStart(e.target.value)}
                                        className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                                    />
                                    <span className="text-slate-400">→</span>
                                    <input
                                        type="date"
                                        value={customEnd}
                                        onChange={(e) => setCustomEnd(e.target.value)}
                                        className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Compact Inline KPI Summary */}
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                            <div>
                                <span className="text-slate-400 mr-1">Doanh thu kỳ:</span>
                                <strong className="font-mono text-emerald-700">
                                    {formatVND(activeData.summary?.totalRevenue || 0)}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 mr-1">KH mới:</span>
                                <strong className="font-mono text-slate-800">
                                    {activeData.summary?.totalCustomers || 0}
                                </strong>
                            </div>
                            <div>
                                <span className="text-slate-400 mr-1">Cơ hội:</span>
                                <strong className="font-mono text-blue-600">{activeData.summary?.totalLeads || 0}</strong>
                            </div>
                        </div>
                    </div>

                    {/* Podium + Insights Row */}
                    {isLoadingLeaderboard && mode === 'TEAM' && !teamData ? (
                        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
                            <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto mb-2" />
                            <p className="font-semibold text-sm text-slate-600">Đang tải dữ liệu đội nhóm...</p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                                <div className="lg:col-span-8 flex flex-col justify-center">
                                    <LeaderboardPodium
                                        mode={mode}
                                        topThree={activeData.topThree || []}
                                        criteria={criteria}
                                        onCheerUser={handleCheerUser}
                                        onCheerTeam={handleCheerTeam}
                                        onViewProfile={(id) => setSelectedUserIdForProfile(id)}
                                        onCreateGroup={() => handleOpenGroupModal()}
                                        isAdmin={isAdmin}
                                    />
                                </div>

                                <div className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200/90 shadow-2xs flex flex-col justify-between space-y-4">
                                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                        <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center">
                                                <Award className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-900 m-0">
                                                    Tiêu Điểm Kỳ Này
                                                </h4>
                                                <p className="text-[10px] text-slate-400 m-0">
                                                    Tổng hợp diễn biến thi đua
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                            <div className="flex items-center justify-between text-[11px] mb-1">
                                                <span className="font-bold text-slate-500">Bứt phá mạnh nhất</span>
                                                {competitionStats?.maxDelta ? (
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold text-[10px]">
                                                        +{competitionStats.maxDelta} hạng
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div className="text-xs font-bold text-slate-800 truncate">
                                                {competitionStats?.highestDeltaItem
                                                    ? mode === 'INDIVIDUAL'
                                                        ? competitionStats.highestDeltaItem.user?.name
                                                        : competitionStats.highestDeltaItem.group?.name
                                                    : 'Chưa có biến động thứ hạng'}
                                            </div>
                                        </div>

                                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                            <div className="flex items-center justify-between text-[11px] mb-1">
                                                <span className="font-bold text-slate-500">
                                                    {mode === 'TEAM' ? 'Tiến độ KPI cao nhất' : 'Tỷ lệ chốt cao nhất'}
                                                </span>
                                                <span className="font-bold text-blue-600">
                                                    {competitionStats?.maxRate && competitionStats.maxRate > 0
                                                        ? `${competitionStats.maxRate}%`
                                                        : '—'}
                                                </span>
                                            </div>
                                            <div className="text-xs font-semibold text-slate-700 truncate">
                                                {competitionStats?.highestRateItem
                                                    ? mode === 'INDIVIDUAL'
                                                        ? competitionStats.highestRateItem.user?.name
                                                        : competitionStats.highestRateItem.group?.name
                                                    : 'Đang cập nhật'}
                                            </div>
                                        </div>

                                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/70">
                                            <div className="flex items-center justify-between text-[11px] mb-1">
                                                <span className="font-bold text-amber-800">Khoảng cách Top 1</span>
                                                <span className="font-bold text-amber-700 font-mono">
                                                    {competitionStats?.leadMargin && competitionStats.leadMargin > 0
                                                        ? `+${formatScoreValue(competitionStats.leadMargin)}`
                                                        : 'Sít sao'}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-amber-800/80 m-0">
                                                Bấm nút Cổ vũ để gửi lời chúc mừng trực tiếp lên Bảng tin công ty.
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setActiveSection('FEED')}
                                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <MessageSquare className="w-3.5 h-3.5" />
                                        <span>Sang Bảng Tin Giao Lưu</span>
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>

                            <RankListTable
                                mode={mode}
                                leaderboard={activeData.fullList || []}
                                criteria={criteria}
                                currentUserId={currentUser?.id}
                                currentUserRole={currentUser?.role}
                                onCheerUser={handleCheerUser}
                                onCheerTeam={handleCheerTeam}
                                onViewProfile={(id) => setSelectedUserIdForProfile(id)}
                                onEditGroup={handleOpenGroupModal}
                                onCreateGroup={() => handleOpenGroupModal()}
                            />
                        </>
                    )}
                </div>
            )}

            {/* User Profile Modal */}
            <UserProfileModal
                userId={selectedUserIdForProfile}
                onClose={() => setSelectedUserIdForProfile(null)}
                onCheerUser={handleCheerUser}
            />

            {/* Competition Group Modal */}
            <CompetitionGroupModal
                group={selectedGroupForEdit}
                isOpen={isGroupModalOpen}
                onClose={() => {
                    setIsGroupModalOpen(false);
                    setSelectedGroupForEdit(null);
                }}
                onSuccess={handleGroupSaved}
            />
        </div>
    );
}
