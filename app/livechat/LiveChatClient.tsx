'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    MessageSquare,
    Users,
    Settings,
    RefreshCw,
    ExternalLink,
    Flame,
    Globe,
    Send,
    CheckCircle2,
    AlertCircle,
    Copy,
    Check,
    Plug,
    Eye,
    Clock,
    ShieldCheck,
    Search,
    Sparkles,
    XCircle,
    UserPlus,
    Monitor,
    Smartphone,
    Package,
    Activity,
} from 'lucide-react';

interface LiveChatClientProps {
    initialConfigured: boolean;
    initialBaseUrl: string;
    initialSource: 'database' | 'env' | 'none';
    initialEmbedUrl: string | null;
    initialTab: 'chat' | 'visitors' | 'config';
    initialSessionId: number | null;
    initialVisitorId: number | null;
    agentName: string;
    canEditConfig: boolean;
    webhookUrl: string;
    allowedOrigin: string;
}

type VisitorFilter = 'online' | 'hot' | 'returning' | 'all';

function formatShortTime(ts?: string | null): string {
    if (!ts) return '';
    try {
        const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T');
        const d = new Date(normalized);
        if (isNaN(d.getTime())) return ts.slice(11, 16) || ts;
        return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch {
        return ts;
    }
}

function getDisplayName(item: any, prefix = 'Khách'): string {
    return (
        item?.customer_name ||
        item?.crm_contact_name ||
        item?.name ||
        item?.customer_phone ||
        item?.crm_contact_phone ||
        `${prefix} #${item?.visitor_id || item?.id || ''}`
    );
}

function getNeedsList(item: any): string[] {
    if (Array.isArray(item?.detected_needs)) return item.detected_needs;
    if (typeof item?.detected_needs_json === 'string') {
        try {
            const parsed = JSON.parse(item.detected_needs_json);
            if (Array.isArray(parsed)) return parsed;
        } catch {
            // ignore
        }
    }
    return [];
}

function formatEventLabel(type?: string): string {
    switch (type) {
        case 'page_view': return 'Xem trang';
        case 'product_view': return 'Xem sản phẩm';
        case 'search': return 'Tìm kiếm';
        case 'chat_start': return 'Bắt đầu chat';
        case 'rfq_add': return 'Thêm báo giá';
        default: return type || 'Hoạt động';
    }
}

export default function LiveChatClient({
    initialConfigured,
    initialBaseUrl,
    initialSource,
    initialEmbedUrl,
    initialTab,
    initialSessionId,
    initialVisitorId,
    agentName,
    canEditConfig,
    webhookUrl,
    allowedOrigin,
}: LiveChatClientProps) {
    const [activeTab, setActiveTab] = useState<'chat' | 'visitors' | 'config'>(initialTab);
    const [configured, setConfigured] = useState(initialConfigured);
    const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
    const [configSource, setConfigSource] = useState(initialSource);
    const [embedUrl, setEmbedUrl] = useState<string | null>(initialEmbedUrl);

    // ===== NATIVE INBOX & CHAT STATE =====
    const [inbox, setInbox] = useState<any[]>([]);
    const [analytics, setAnalytics] = useState<any>(null);
    const [totalUnread, setTotalUnread] = useState<number>(0);
    const [loadingInbox, setLoadingInbox] = useState(false);
    const [inboxError, setInboxError] = useState<string | null>(null);
    const [chatSearch, setChatSearch] = useState('');

    const [selectedSessionId, setSelectedSessionId] = useState<number | null>(initialSessionId);
    const [sessionData, setSessionData] = useState<any | null>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [visitorEvents, setVisitorEvents] = useState<any[]>([]);
    const [loadingSession, setLoadingSession] = useState(false);

    const [replyText, setReplyText] = useState('');
    const [replySku, setReplySku] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    // ===== VISITORS 360 STATE =====
    const [visitorFilter, setVisitorFilter] = useState<VisitorFilter>('online');
    const [visitors, setVisitors] = useState<any[]>([]);
    const [loadingVisitors, setLoadingVisitors] = useState(false);
    const [visitorsError, setVisitorsError] = useState<string | null>(null);

    const [selectedVisitorId, setSelectedVisitorId] = useState<number | null>(initialVisitorId);
    const [visitorDetail, setVisitorDetail] = useState<any | null>(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [proactiveMsg, setProactiveMsg] = useState('');
    const [sendingProactive, setSendingProactive] = useState(false);
    const [proactiveFeedback, setProactiveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // ===== CONFIG STATE =====
    const [formBaseUrl, setFormBaseUrl] = useState(initialBaseUrl || 'https://tsol.vn');
    const [formSecret, setFormSecret] = useState('');
    const [savingConfig, setSavingConfig] = useState(false);
    const [testingBridge, setTestingBridge] = useState(false);
    const [configMsg, setConfigMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    const handleCopy = async (key: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedField(key);
            setTimeout(() => setCopiedField(null), 2000);
        } catch {
            // ignore
        }
    };

    const loadInbox = useCallback(async (silent = false) => {
        if (!configured) return;
        if (!silent) setLoadingInbox(true);
        try {
            const res = await fetch('/api/livechat/inbox', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            const list = Array.isArray(data.inbox) ? data.inbox : [];
            setInbox(list);
            setAnalytics(data.analytics || null);
            setTotalUnread(Number(data.total_unread || 0));
            setInboxError(null);

            setSelectedSessionId((prev) => {
                if (prev && list.some((s: any) => Number(s.id) === prev)) return prev;
                return list.length > 0 ? Number(list[0].id) : prev;
            });
        } catch (err: any) {
            if (!silent) setInboxError(err?.message || 'Không thể kết nối hộp thư Live Chat');
        } finally {
            if (!silent) setLoadingInbox(false);
        }
    }, [configured]);

    const loadSession = useCallback(async (sessionId: number, silent = false) => {
        if (!configured) return;
        if (!silent) {
            setLoadingSession(true);
            setActionFeedback(null);
        }
        try {
            const res = await fetch(`/api/livechat/session/${sessionId}?mark_read=1`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            setSessionData(data.session || null);
            setMessages(Array.isArray(data.messages) ? data.messages : []);
            setVisitorEvents(Array.isArray(data.visitor_events) ? data.visitor_events : []);
        } catch (err: any) {
            if (!silent) {
                setActionFeedback({ type: 'error', text: err?.message || 'Không thể tải phiên chat' });
            }
        } finally {
            if (!silent) setLoadingSession(false);
        }
    }, [configured]);

    const loadVisitors = useCallback(async (filter: VisitorFilter) => {
        if (!configured) return;
        setLoadingVisitors(true);
        setVisitorsError(null);
        try {
            const res = await fetch(`/api/livechat/visitors?filter=${filter}&limit=60`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            const list = Array.isArray(data.visitors) ? data.visitors : [];
            setVisitors(list);
            if (data.analytics) setAnalytics(data.analytics);
        } catch (err: any) {
            setVisitorsError(err?.message || 'Không thể tải danh sách khách truy cập');
            setVisitors([]);
        } finally {
            setLoadingVisitors(false);
        }
    }, [configured]);

    const loadVisitorDetail = useCallback(async (visitorId: number) => {
        if (!configured) return;
        setSelectedVisitorId(visitorId);
        setLoadingDetail(true);
        setProactiveFeedback(null);
        try {
            const res = await fetch(`/api/livechat/visitors/${visitorId}?events_limit=50`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            setVisitorDetail(data);
        } catch (err: any) {
            setVisitorDetail({ error: err?.message || 'Không thể tải hồ sơ 360°' });
        } finally {
            setLoadingDetail(false);
        }
    }, [configured]);

    // Initial load & live polling for chat tab
    useEffect(() => {
        if (!configured) return;
        if (activeTab === 'chat') {
            loadInbox(false);
            const timer = setInterval(() => {
                if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                    loadInbox(true);
                }
            }, 5000);
            return () => clearInterval(timer);
        }
    }, [activeTab, configured, loadInbox]);

    useEffect(() => {
        if (!configured || activeTab !== 'chat' || !selectedSessionId) return;
        loadSession(selectedSessionId, false);
        const timer = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                loadSession(selectedSessionId, true);
            }
        }, 4000);
        return () => clearInterval(timer);
    }, [activeTab, configured, selectedSessionId, loadSession]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages.length, selectedSessionId]);

    useEffect(() => {
        if (activeTab === 'visitors' && configured) {
            loadVisitors(visitorFilter);
        }
    }, [activeTab, visitorFilter, configured, loadVisitors]);

    useEffect(() => {
        if (initialVisitorId && configured) {
            loadVisitorDetail(initialVisitorId);
        }
    }, [initialVisitorId, configured, loadVisitorDetail]);

    const handleSendReply = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!selectedSessionId || (!replyText.trim() && !replySku.trim()) || sendingReply) return;
        setSendingReply(true);
        setActionFeedback(null);
        try {
            const res = await fetch(`/api/livechat/session/${selectedSessionId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'reply',
                    message: replyText.trim(),
                    productSku: replySku.trim(),
                }),
            });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || 'Gửi tin nhắn thất bại');
            }
            setReplyText('');
            setReplySku('');
            await loadSession(selectedSessionId, true);
            await loadInbox(true);
        } catch (err: any) {
            setActionFeedback({ type: 'error', text: err?.message || 'Lỗi gửi tin nhắn' });
        } finally {
            setSendingReply(false);
        }
    };

    const handleSessionAction = async (action: 'sync-crm' | 'close') => {
        if (!selectedSessionId) return;
        setActionFeedback(null);
        try {
            const res = await fetch(`/api/livechat/session/${selectedSessionId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
            });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || 'Thao tác thất bại');
            }
            setActionFeedback({
                type: 'success',
                text: action === 'sync-crm' ? 'Đã đồng bộ phiên chat thành Lead sang CRM!' : 'Đã đóng phiên chat.',
            });
            await loadSession(selectedSessionId, true);
            await loadInbox(true);
        } catch (err: any) {
            setActionFeedback({ type: 'error', text: err?.message || 'Thao tác thất bại' });
        }
    };

    const handleSendProactive = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedVisitorId || !proactiveMsg.trim()) return;
        setSendingProactive(true);
        setProactiveFeedback(null);
        try {
            const res = await fetch(`/api/livechat/visitors/${selectedVisitorId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: proactiveMsg.trim() }),
            });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || 'Gửi lời chào thất bại');
            }
            setProactiveMsg('');
            setProactiveFeedback({ type: 'success', text: 'Đã mở khung chat & gửi tin nhắn tới khách trên website!' });
        } catch (err: any) {
            setProactiveFeedback({ type: 'error', text: err?.message || 'Lỗi gửi tin nhắn' });
        } finally {
            setSendingProactive(false);
        }
    };

    const handleSaveConfig = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingConfig(true);
        setConfigMsg(null);
        try {
            const res = await fetch('/api/livechat/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    baseUrl: formBaseUrl.trim(),
                    bridgeSecret: formSecret.trim(),
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                throw new Error(data.error || 'Lưu cấu hình thất bại');
            }
            setConfigured(Boolean(data.configured));
            setBaseUrl(data.baseUrl || formBaseUrl);
            setConfigSource(data.source || 'database');
            setFormSecret('');
            setConfigMsg({ type: 'success', text: 'Đã lưu cấu hình TSOL Bridge (mã hóa AES-256-GCM).' });
            const emb = await fetch('/api/livechat/embed', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
            if (emb?.embedUrl) setEmbedUrl(emb.embedUrl);
        } catch (err: any) {
            setConfigMsg({ type: 'error', text: err?.message || 'Lỗi lưu cấu hình' });
        } finally {
            setSavingConfig(false);
        }
    };

    const handleTestConnection = async () => {
        setTestingBridge(true);
        setConfigMsg(null);
        try {
            const res = await fetch('/api/livechat/inbox', { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            setConfigMsg({
                type: 'success',
                text: `Kết nối thành công tới ${baseUrl}! (${data.analytics?.online_now ?? 0} khách đang online, ${data.analytics?.hot_visitors ?? 0} khách HOT).`,
            });
        } catch (err: any) {
            setConfigMsg({
                type: 'error',
                text: `Kiểm tra thất bại: ${err?.message || 'Không thể kết nối tới TSOL Website'}`,
            });
        } finally {
            setTestingBridge(false);
        }
    };

    const filteredInbox = inbox.filter((s) => {
        if (!chatSearch.trim()) return true;
        const q = chatSearch.toLowerCase();
        return (
            getDisplayName(s).toLowerCase().includes(q) ||
            String(s.last_message_preview || '').toLowerCase().includes(q) ||
            String(s.customer_phone || '').toLowerCase().includes(q)
        );
    });

    const activeNeeds = getNeedsList(sessionData);
    const topProducts: any[] = Array.isArray(analytics?.top_products) ? analytics.top_products : [];

    return (
        <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden p-3 md:p-4 gap-3">
            {/* Compact Single Top Bar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl px-4 py-2.5 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-sm md:text-base font-bold text-slate-900 dark:text-white truncate">
                                Live Chat Website
                            </h1>
                            {configured ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    Live
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                    Chưa cấu hình
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Compact Inline KPI Pills */}
                    {analytics && (
                        <div className="hidden xl:flex items-center gap-2 pl-3 ml-1 border-l border-slate-200 dark:border-slate-800 text-xs">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Online: <b>{analytics.online_now ?? 0}</b>
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500/10 text-orange-700 dark:text-orange-300 font-medium">
                                <Flame className="w-3.5 h-3.5" />
                                HOT: <b>{analytics.hot_visitors ?? 0}</b>
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                Quay lại: <b>{analytics.returning_visitors ?? 0}</b>
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                Hồ sơ: <b>{Number(analytics.total_visitors || 0).toLocaleString('vi-VN')}</b>
                            </span>
                        </div>
                    )}
                </div>

                {/* Segmented Navigation + External Embed Shortcut */}
                <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/60">
                        <button
                            type="button"
                            onClick={() => setActiveTab('chat')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                                activeTab === 'chat'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Hộp thư ({inbox.length})
                            {totalUnread > 0 && (
                                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px]">
                                    {totalUnread}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('visitors')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                                activeTab === 'visitors'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            <Users className="w-3.5 h-3.5" />
                            Khách Online & 360°
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('config')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                                activeTab === 'config'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            <Settings className="w-3.5 h-3.5" />
                            Kết nối
                        </button>
                    </div>

                    {configured && embedUrl && (
                        <a
                            href={embedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Mở giao diện gốc trên tsol.vn"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
                        >
                            <ExternalLink className="w-4 h-4" />
                        </a>
                    )}
                </div>
            </div>

            {/* ===================================================================== */}
            {/* TAB 1: NATIVE 3-COLUMN LIVE CHAT WORKSPACE                            */}
            {/* ===================================================================== */}
            {activeTab === 'chat' && (
                !configured ? (
                    <div className="flex-1 flex flex-col items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
                        <Plug className="w-11 h-11 text-amber-500 mb-3" />
                        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                            Chưa cấu hình khóa kết nối TSOL Bridge
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mb-4">
                            Dán chuỗi <code>X-TSOL-Bridge-Key</code> từ trang quản trị Website TSOL vào tab <b>Kết nối</b> để bắt đầu nhận & trả lời tin nhắn ngay trên CRM.
                        </p>
                        <button
                            type="button"
                            onClick={() => setActiveTab('config')}
                            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                            Mở cấu hình kết nối
                        </button>
                    </div>
                ) : (
                    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                        {/* COLUMN 1: INBOX LIST */}
                        <div className="lg:col-span-3 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                            <div className="p-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={chatSearch}
                                        onChange={(e) => setChatSearch(e.target.value)}
                                        placeholder="Tìm khách, SĐT, tin nhắn..."
                                        className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => loadInbox(false)}
                                    disabled={loadingInbox}
                                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                                    title="Làm mới hộp thư"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                                {inboxError ? (
                                    <div className="p-4 text-xs text-red-500">{inboxError}</div>
                                ) : loadingInbox && inbox.length === 0 ? (
                                    <div className="p-6 text-center text-xs text-slate-400">Đang tải hộp thư...</div>
                                ) : filteredInbox.length === 0 ? (
                                    <div className="p-6 text-center text-xs text-slate-400">Chưa có phiên chat nào.</div>
                                ) : (
                                    filteredInbox.map((s) => {
                                        const sid = Number(s.id);
                                        const isSelected = selectedSessionId === sid;
                                        const score = Number(s.intent_score || 0);
                                        const unread = Number(s.unread_admin || 0);
                                        return (
                                            <button
                                                key={sid}
                                                type="button"
                                                onClick={() => setSelectedSessionId(sid)}
                                                className={`w-full text-left px-3 py-2.5 transition flex flex-col gap-1 ${
                                                    isSelected
                                                        ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border-l-2 border-l-emerald-500'
                                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-2 border-l-transparent'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span
                                                            className={`w-2 h-2 rounded-full shrink-0 ${
                                                                s.is_online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                                                            }`}
                                                        />
                                                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                                            {getDisplayName(s)}
                                                        </span>
                                                        {score >= 60 && (
                                                            <Flame className="w-3 h-3 text-orange-500 shrink-0" />
                                                        )}
                                                    </div>
                                                    <span className="text-[10px] text-slate-400 shrink-0">
                                                        {formatShortTime(s.last_message_at)}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                        {s.last_message_preview || 'Bắt đầu cuộc trò chuyện'}
                                                    </p>
                                                    {unread > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                                                            {unread}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                                    <span>Ghé #{s.visit_count || 1}</span>
                                                    <span>•</span>
                                                    <span>{s.customer_phone || 'Chưa có SĐT'}</span>
                                                    {s.status === 'closed' && (
                                                        <span className="ml-auto px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                                            Đã đóng
                                                        </span>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* COLUMN 2: CONVERSATION STREAM & COMPOSER */}
                        <div className="lg:col-span-6 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                            {!selectedSessionId ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
                                    <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
                                    <p className="text-xs">Chọn một phiên chat bên trái để bắt đầu hỗ trợ khách hàng</p>
                                </div>
                            ) : (
                                <>
                                    {/* Conversation Header */}
                                    <div className="shrink-0 px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                                    {getDisplayName(sessionData || { id: selectedSessionId })}
                                                </h2>
                                                {sessionData?.intent_score >= 60 && (
                                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-semibold">
                                                        <Flame className="w-3 h-3" /> HOT {sessionData.intent_score}đ
                                                    </span>
                                                )}
                                            </div>
                                            {sessionData?.current_url && (
                                                <a
                                                    href={`${baseUrl}${sessionData.current_url.startsWith('/') ? '' : '/'}${sessionData.current_url}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center gap-1 truncate"
                                                >
                                                    <Eye className="w-3 h-3 shrink-0" />
                                                    Đang xem: {sessionData.current_url}
                                                </a>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleSessionAction('sync-crm')}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold transition"
                                                title="Đẩy phiên chat thành Lead sang CRM"
                                            >
                                                <UserPlus className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Đẩy CRM</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSessionAction('close')}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-500/15 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold transition"
                                                title="Đóng phiên chat"
                                            >
                                                <XCircle className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Đóng phiên</span>
                                            </button>
                                        </div>
                                    </div>

                                    {actionFeedback && (
                                        <div
                                            className={`shrink-0 px-4 py-1.5 text-xs font-medium border-b ${
                                                actionFeedback.type === 'success'
                                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                                            }`}
                                        >
                                            {actionFeedback.text}
                                        </div>
                                    )}

                                    {/* Message List */}
                                    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 bg-slate-50/40 dark:bg-slate-950/40">
                                        {loadingSession && messages.length === 0 ? (
                                            <div className="py-12 text-center text-xs text-slate-400">Đang tải nội dung hội thoại...</div>
                                        ) : messages.length === 0 ? (
                                            <div className="py-12 text-center text-xs text-slate-400">Chưa có tin nhắn trong phiên này.</div>
                                        ) : (
                                            messages.map((m: any) => {
                                                const isAgent = m.sender_type === 'agent' || m.sender_type === 'admin';
                                                const isSystem = m.sender_type === 'system';
                                                if (isSystem) {
                                                    return (
                                                        <div key={m.id} className="text-center">
                                                            <span className="inline-block px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                                                                {m.message}
                                                            </span>
                                                        </div>
                                                    );
                                                }
                                                return (
                                                    <div key={m.id} className={`flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}>
                                                        <span className="text-[10px] text-slate-400 mb-1 px-1">
                                                            {m.sender_name || (isAgent ? agentName : 'Khách truy cập')} • {formatShortTime(m.created_at)}
                                                        </span>
                                                        <div
                                                            className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs md:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                                                                isAgent
                                                                    ? 'bg-emerald-600 text-white rounded-br-sm'
                                                                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 rounded-bl-sm'
                                                            }`}
                                                        >
                                                            {m.message}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                        <div ref={messagesEndRef} />
                                    </div>

                                    {/* Bottom Composer */}
                                    <form
                                        onSubmit={handleSendReply}
                                        className="shrink-0 p-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                                    >
                                        {/* Quick Product SKU selector */}
                                        <div className="flex items-center gap-2">
                                            <div className="relative flex-1">
                                                <Package className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    type="text"
                                                    list="tsol-top-products-sku"
                                                    value={replySku}
                                                    onChange={(e) => setReplySku(e.target.value)}
                                                    placeholder="Đính kèm thẻ sản phẩm theo SKU (tùy chọn, VD: P570)..."
                                                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                />
                                                <datalist id="tsol-top-products-sku">
                                                    {topProducts.map((p: any) => (
                                                        <option key={p.entity_sku} value={p.entity_sku}>
                                                            {p.entity_title}
                                                        </option>
                                                    ))}
                                                </datalist>
                                            </div>
                                        </div>

                                        <div className="flex items-end gap-2">
                                            <textarea
                                                rows={2}
                                                value={replyText}
                                                onChange={(e) => setReplyText(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleSendReply();
                                                    }
                                                }}
                                                placeholder={`Nhập tin nhắn trả lời với tư cách ${agentName}... (Enter để gửi)`}
                                                className="flex-1 resize-none px-3 py-2 text-xs md:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                            />
                                            <button
                                                type="submit"
                                                disabled={sendingReply || (!replyText.trim() && !replySku.trim())}
                                                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition shrink-0"
                                            >
                                                <Send className="w-3.5 h-3.5" />
                                                Gửi
                                            </button>
                                        </div>
                                    </form>
                                </>
                            )}
                        </div>

                        {/* COLUMN 3: VISITOR 360° INTELLIGENCE SIDEBAR */}
                        <div className="lg:col-span-3 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                            <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-emerald-500" />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                    Hồ sơ Cookie 360°
                                </h3>
                            </div>

                            {!sessionData ? (
                                <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-400">
                                    Chọn phiên chat để xem hồ sơ hành vi khách hàng
                                </div>
                            ) : (
                                <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                                    {/* Intent & Visit Stats */}
                                    <div className="rounded-xl p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Điểm Intent</span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                    Number(sessionData.intent_score || 0) >= 60
                                                        ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                                }`}
                                            >
                                                {sessionData.intent_score || 0} / 100
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                                            <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60">
                                                <div className="text-slate-400">Số lần ghé</div>
                                                <div className="font-bold text-slate-900 dark:text-white">#{sessionData.visit_count || 1}</div>
                                            </div>
                                            <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60">
                                                <div className="text-slate-400">Trang đã xem</div>
                                                <div className="font-bold text-slate-900 dark:text-white">{sessionData.total_pageviews || 0}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                                            <span className="inline-flex items-center gap-1 uppercase">
                                                {sessionData.device_type === 'mobile' ? <Smartphone className="w-3 h-3" /> : <Monitor className="w-3 h-3" />}
                                                {sessionData.device_type || 'desktop'}
                                            </span>
                                            <span>{sessionData.crm_synced ? '✅ Đã đẩy CRM' : 'Chưa đẩy CRM'}</span>
                                        </div>
                                    </div>

                                    {/* Detected Needs */}
                                    {activeNeeds.length > 0 && (
                                        <div>
                                            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                                Nhu cầu phát hiện
                                            </h4>
                                            <div className="flex flex-wrap gap-1.5">
                                                {activeNeeds.map((need, idx) => (
                                                    <span
                                                        key={idx}
                                                        className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-medium"
                                                    >
                                                        {need}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Contact Info */}
                                    <div>
                                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                            Thông tin liên hệ
                                        </h4>
                                        <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 border border-slate-200/60 dark:border-slate-800">
                                            <div className="flex justify-between gap-2">
                                                <span className="text-slate-400">Họ tên:</span>
                                                <span className="font-medium text-right">{sessionData.customer_name || sessionData.crm_contact_name || '—'}</span>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <span className="text-slate-400">SĐT:</span>
                                                <span className="font-medium text-right">{sessionData.customer_phone || sessionData.crm_contact_phone || '—'}</span>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <span className="text-slate-400">Email:</span>
                                                <span className="font-medium text-right truncate">{sessionData.customer_email || sessionData.crm_contact_email || '—'}</span>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <span className="text-slate-400">Công ty:</span>
                                                <span className="font-medium text-right truncate">{sessionData.customer_company || sessionData.crm_contact_company || '—'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Recent Behavior Timeline */}
                                    <div>
                                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
                                            <Activity className="w-3.5 h-3.5" /> Hành vi gần đây ({visitorEvents.length})
                                        </h4>
                                        <div className="space-y-1.5">
                                            {visitorEvents.slice(0, 15).map((ev: any, idx: number) => (
                                                <div
                                                    key={ev.id || idx}
                                                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-[11px]"
                                                >
                                                    <div className="flex items-center justify-between gap-1">
                                                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                            {formatEventLabel(ev.event_type)}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400">
                                                            {formatShortTime(ev.created_at)}
                                                        </span>
                                                    </div>
                                                    {ev.entity_title && (
                                                        <div className="text-slate-700 dark:text-slate-200 truncate mt-0.5">
                                                            {ev.entity_title}
                                                        </div>
                                                    )}
                                                    {ev.page_url && (
                                                        <div className="text-slate-400 truncate text-[10px]">
                                                            {ev.page_url}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                            {visitorEvents.length === 0 && (
                                                <p className="text-[11px] text-slate-400">Chưa có sự kiện nào được ghi nhận.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )
            )}

            {/* ===================================================================== */}
            {/* TAB 2: VISITORS ONLINE & 360° INTELLIGENCE (ZERO HTTP 500)            */}
            {/* ===================================================================== */}
            {activeTab === 'visitors' && (
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                    {/* Left: Visitor List */}
                    <div className="lg:col-span-5 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 shadow-sm flex flex-col">
                        <div className="shrink-0 flex items-center justify-between gap-2 mb-3">
                            <div className="flex flex-wrap gap-1.5">
                                {(['online', 'hot', 'returning', 'all'] as VisitorFilter[]).map((f) => (
                                    <button
                                        key={f}
                                        type="button"
                                        onClick={() => setVisitorFilter(f)}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                                            visitorFilter === f
                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                        }`}
                                    >
                                        {f === 'online' && '🟢 Đang Online'}
                                        {f === 'hot' && '🔥 Khách HOT'}
                                        {f === 'returning' && '🔄 Quay lại'}
                                        {f === 'all' && 'Tất cả'}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() => loadVisitors(visitorFilter)}
                                disabled={loadingVisitors}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                                title="Làm mới danh sách"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${loadingVisitors ? 'animate-spin' : ''}`} />
                            </button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                            {!configured ? (
                                <div className="text-xs text-amber-500 py-8 text-center">
                                    Vui lòng cấu hình TSOL Bridge Key trước khi xem khách truy cập.
                                </div>
                            ) : visitorsError ? (
                                <div className="p-3 rounded-lg bg-red-500/10 text-red-500 text-xs">{visitorsError}</div>
                            ) : loadingVisitors ? (
                                <div className="py-12 text-center text-xs text-slate-400">Đang tải danh sách khách...</div>
                            ) : visitors.length === 0 ? (
                                <div className="py-12 text-center text-xs text-slate-400">Không có khách nào trong bộ lọc này.</div>
                            ) : (
                                visitors.map((v: any) => {
                                    const vid = Number(v.id || v.visitor_id);
                                    const score = Number(v.intent_score || 0);
                                    const isSelected = selectedVisitorId === vid;
                                    const needs = getNeedsList(v);
                                    return (
                                        <button
                                            key={vid || Math.random()}
                                            type="button"
                                            onClick={() => vid && loadVisitorDetail(vid)}
                                            className={`w-full text-left p-3 rounded-xl border transition ${
                                                isSelected
                                                    ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/15'
                                                    : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className={`w-2 h-2 rounded-full shrink-0 ${v.is_online ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                                    <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                                        {getDisplayName(v, 'Visitor')}
                                                    </span>
                                                </div>
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                                                        score >= 60
                                                            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                                                            : score >= 30
                                                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {score >= 60 && <Flame className="w-3 h-3" />}
                                                    {score}đ
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                                <span>Ghé #{v.visit_count || 1}</span>
                                                <span>•</span>
                                                <span>{v.total_pageviews || 0} trang</span>
                                                {v.current_url && (
                                                    <>
                                                        <span>•</span>
                                                        <span className="truncate">{v.current_url}</span>
                                                    </>
                                                )}
                                            </div>
                                            {needs.length > 0 && (
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {needs.slice(0, 3).map((n, i) => (
                                                        <span key={i} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px]">
                                                            {n}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Right: Visitor 360° Profile & Proactive Greet */}
                    <div className="lg:col-span-7 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col">
                        {!selectedVisitorId ? (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                                <Users className="w-10 h-10 mb-2 opacity-40" />
                                <p className="text-xs">Chọn một khách bên trái để xem hồ sơ hành vi 360° & chủ động nhắn tin</p>
                            </div>
                        ) : loadingDetail ? (
                            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                                Đang tải hồ sơ 360° của Visitor #{selectedVisitorId}...
                            </div>
                        ) : visitorDetail?.error ? (
                            <div className="p-4 rounded-lg bg-red-500/10 text-red-500 text-xs">{visitorDetail.error}</div>
                        ) : (
                            <div className="flex flex-col gap-3.5 h-full min-h-0">
                                <div className="shrink-0 flex items-start justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3">
                                    <div>
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                            {getDisplayName(visitorDetail?.visitor || { id: selectedVisitorId }, 'Visitor')}
                                            <span className="text-xs font-normal text-slate-400">
                                                • Ghé #{visitorDetail?.visitor?.visit_count || 1} ({visitorDetail?.visitor?.total_pageviews || 0} trang)
                                            </span>
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {visitorDetail?.visitor?.current_title || visitorDetail?.visitor?.current_url || 'Đang truy cập website'}
                                        </p>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-bold shrink-0">
                                        Intent: {visitorDetail?.visitor?.intent_score ?? 0}đ
                                    </span>
                                </div>

                                {/* Proactive Greet Form */}
                                <form onSubmit={handleSendProactive} className="shrink-0 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200/80 dark:border-slate-700/80">
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                        Chủ động mở khung chat nhắn tin cho khách trên website
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={proactiveMsg}
                                            onChange={(e) => setProactiveMsg(e.target.value)}
                                            placeholder="VD: Chào anh/chị, em có thể tư vấn thêm về giải pháp anh/chị đang xem không ạ?"
                                            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <button
                                            type="submit"
                                            disabled={sendingProactive || !proactiveMsg.trim()}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                                        >
                                            <Send className="w-3.5 h-3.5" />
                                            Gửi
                                        </button>
                                    </div>
                                    {proactiveFeedback && (
                                        <p className={`text-xs mt-1.5 ${proactiveFeedback.type === 'success' ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {proactiveFeedback.text}
                                        </p>
                                    )}
                                </form>

                                {/* Timeline Events */}
                                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Timeline Hành Vi Website ({Array.isArray(visitorDetail?.events) ? visitorDetail.events.length : 0})
                                    </h4>
                                    {Array.isArray(visitorDetail?.events) && visitorDetail.events.length > 0 ? (
                                        visitorDetail.events.map((ev: any, idx: number) => (
                                            <div
                                                key={ev.id || idx}
                                                className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-xs"
                                            >
                                                <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                                            {formatEventLabel(ev.event_type || ev.type)}
                                                        </span>
                                                        <span className="text-slate-400 text-[11px]">
                                                            {ev.created_at || ev.timestamp || ''}
                                                        </span>
                                                    </div>
                                                    {(ev.entity_title || ev.page_title || ev.title) && (
                                                        <div className="text-slate-700 dark:text-slate-200 truncate">
                                                            {ev.entity_title || ev.page_title || ev.title}
                                                        </div>
                                                    )}
                                                    {(ev.page_url || ev.url) && (
                                                        <div className="text-slate-400 truncate text-[11px]">
                                                            {ev.page_url || ev.url}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs text-slate-400 py-4">Chưa có dữ liệu timeline hành vi cho khách này.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* TAB 3: CONFIGURATION & GUIDE                                          */}
            {/* ===================================================================== */}
            {activeTab === 'config' && (
                <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-4 content-start">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm">
                        <div className="flex items-center gap-2 mb-4">
                            <ShieldCheck className="w-5 h-5 text-emerald-500" />
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                Cấu hình khóa kết nối TSOL Bridge (Backend ERP)
                            </h2>
                        </div>

                        <form onSubmit={handleSaveConfig} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    URL Website TSOL (TSOL_WEB_BASE_URL)
                                </label>
                                <input
                                    type="url"
                                    value={formBaseUrl}
                                    onChange={(e) => setFormBaseUrl(e.target.value)}
                                    disabled={!canEditConfig}
                                    placeholder="https://tsol.vn"
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    Khóa bí mật X-TSOL-Bridge-Key (TSOL_BRIDGE_SECRET)
                                </label>
                                <input
                                    type="password"
                                    value={formSecret}
                                    onChange={(e) => setFormSecret(e.target.value)}
                                    disabled={!canEditConfig}
                                    placeholder={configured ? 'Đã lưu khóa (nhập chuỗi mới để thay đổi)' : 'Dán chuỗi 64 ký tự hex từ tsol.vn/admin/livechat'}
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                                />
                                <p className="text-[11px] text-slate-500 mt-1">
                                    Nguồn hiện tại: <b>{configSource === 'database' ? 'Cơ sở dữ liệu ERP (mã hóa AES-256-GCM)' : configSource === 'env' ? 'Biến môi trường (.env)' : 'Chưa cấu hình'}</b>.
                                </p>
                            </div>

                            {configMsg && (
                                <div
                                    className={`p-3 rounded-lg text-xs font-medium ${
                                        configMsg.type === 'success'
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    }`}
                                >
                                    {configMsg.text}
                                </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                {canEditConfig && (
                                    <button
                                        type="submit"
                                        disabled={savingConfig}
                                        className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {savingConfig ? 'Đang lưu...' : 'Lưu cấu hình'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleTestConnection}
                                    disabled={testingBridge || !configured}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                                >
                                    <Plug className="w-3.5 h-3.5" />
                                    {testingBridge ? 'Đang kiểm tra...' : 'Kiểm tra kết nối sang Website'}
                                </button>
                            </div>
                        </form>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Thông số khai báo trên trang quản trị Website (tsol.vn)
                        </h2>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    ERP Realtime Webhook URL
                                </label>
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 break-all">
                                        {webhookUrl}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => handleCopy('webhook', webhookUrl)}
                                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                        {copiedField === 'webhook' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Tên miền ERP được phép (CORS + Iframe)
                                </label>
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 break-all">
                                        {allowedOrigin}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() => handleCopy('origin', allowedOrigin)}
                                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                        {copiedField === 'origin' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                            <p className="font-semibold">Tự động hóa khi Webhook hoạt động:</p>
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                                <li><b>chat.message.created</b>: Bắn thông báo chuông + Pusher + Web Push cho đội Sales.</li>
                                <li><b>chat.contact.identified</b>: Tự động tạo / cập nhật <b>Cơ Hội Bán Hàng (Lead)</b> theo SĐT/Email & điểm Intent.</li>
                                <li><b>visitor.intent.hot</b>: Cảnh báo khách hàng nóng đang xem nhiều sản phẩm trên website.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
