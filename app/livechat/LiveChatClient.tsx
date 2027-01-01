'use client';

import React, { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';

interface LiveChatClientProps {
    initialConfigured: boolean;
    initialBaseUrl: string;
    initialSource: 'database' | 'env' | 'none';
    initialEmbedUrl: string | null;
    initialTab: 'embed' | 'visitors' | 'config';
    initialVisitorId: number | null;
    agentName: string;
    canEditConfig: boolean;
    webhookUrl: string;
    allowedOrigin: string;
}

type VisitorFilter = 'all' | 'online' | 'hot' | 'returning';

export default function LiveChatClient({
    initialConfigured,
    initialBaseUrl,
    initialSource,
    initialEmbedUrl,
    initialTab,
    initialVisitorId,
    agentName,
    canEditConfig,
    webhookUrl,
    allowedOrigin,
}: LiveChatClientProps) {
    const [activeTab, setActiveTab] = useState<'embed' | 'visitors' | 'config'>(initialTab);
    const [configured, setConfigured] = useState(initialConfigured);
    const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
    const [configSource, setConfigSource] = useState(initialSource);
    const [embedUrl, setEmbedUrl] = useState<string | null>(initialEmbedUrl);
    const [iframeKey, setIframeKey] = useState(0);

    // Config form state
    const [formBaseUrl, setFormBaseUrl] = useState(initialBaseUrl || 'https://tsol.vn');
    const [formSecret, setFormSecret] = useState('');
    const [savingConfig, setSavingConfig] = useState(false);
    const [testingBridge, setTestingBridge] = useState(false);
    const [configMsg, setConfigMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    // Visitors Native API state (Phương án 2)
    const [visitorFilter, setVisitorFilter] = useState<VisitorFilter>('hot');
    const [visitors, setVisitors] = useState<any[]>([]);
    const [loadingVisitors, setLoadingVisitors] = useState(false);
    const [visitorsError, setVisitorsError] = useState<string | null>(null);

    // Visitor 360° Detail state
    const [selectedVisitorId, setSelectedVisitorId] = useState<number | null>(initialVisitorId);
    const [visitorDetail, setVisitorDetail] = useState<any | null>(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [proactiveMsg, setProactiveMsg] = useState('');
    const [sendingProactive, setSendingProactive] = useState(false);
    const [proactiveFeedback, setProactiveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const handleCopy = async (key: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedField(key);
            setTimeout(() => setCopiedField(null), 2000);
        } catch {
            // ignore clipboard failure
        }
    };

    const refreshEmbedUrl = useCallback(async () => {
        try {
            const res = await fetch('/api/livechat/embed', { cache: 'no-store' });
            const data = await res.json();
            if (data.ok && data.configured && data.embedUrl) {
                setConfigured(true);
                setEmbedUrl(data.embedUrl);
                setBaseUrl(data.baseUrl || formBaseUrl);
                setIframeKey((k) => k + 1);
            }
        } catch {
            // ignore
        }
    }, [formBaseUrl]);

    const loadVisitors = useCallback(async (filter: VisitorFilter) => {
        if (!configured) return;
        setLoadingVisitors(true);
        setVisitorsError(null);
        try {
            const res = await fetch(`/api/livechat/visitors?filter=${filter}&limit=50`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || data.ok === false) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }
            const list = Array.isArray(data.visitors)
                ? data.visitors
                : Array.isArray(data.data?.visitors)
                    ? data.data.visitors
                    : Array.isArray(data.data)
                        ? data.data
                        : Array.isArray(data.items)
                            ? data.items
                            : [];
            setVisitors(list);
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
            setVisitorDetail(data.data || data);
        } catch (err: any) {
            setVisitorDetail({ error: err?.message || 'Không thể tải chi tiết khách' });
        } finally {
            setLoadingDetail(false);
        }
    }, [configured]);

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
            await refreshEmbedUrl();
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
                text: `Kết nối thành công tới ${baseUrl}! API /api/bridge/livechat/inbox phản hồi bình thường.`,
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
            setProactiveFeedback({ type: 'success', text: 'Đã gửi tin nhắn chủ động tới khách trên website!' });
        } catch (err: any) {
            setProactiveFeedback({ type: 'error', text: err?.message || 'Lỗi gửi tin nhắn' });
        } finally {
            setSendingProactive(false);
        }
    };

    return (
        <div className="flex flex-col h-full min-h-[calc(100vh-80px)] gap-4 p-4 md:p-6">
            {/* Header & Tabs */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                        <Globe className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            Live Chat & Hành vi Khách hàng Website
                            {configured ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                    <CheckCircle2 className="w-3 h-3" /> Đã kết nối
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                    <AlertCircle className="w-3 h-3" /> Chưa cấu hình khóa
                                </span>
                            )}
                        </h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Đồng bộ 2 chiều Realtime với <span className="font-medium">{baseUrl}</span> • Nhân viên: <span className="font-medium">{agentName}</span>
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('embed')}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                            activeTab === 'embed'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        <MessageSquare className="w-4 h-4" />
                        Trung tâm Live Chat
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('visitors')}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                            activeTab === 'visitors'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        <Users className="w-4 h-4" />
                        Khách Online & 360°
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('config')}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                            activeTab === 'config'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        <Settings className="w-4 h-4" />
                        Kết nối ERP
                    </button>
                </div>
            </div>

            {/* TAB 1: EMBEDDED IFRAME (PHƯƠNG ÁN 1) */}
            {activeTab === 'embed' && (
                <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                    {!configured || !embedUrl ? (
                        <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                            <Plug className="w-12 h-12 text-amber-500 mb-3" />
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
                                Chưa cấu hình khóa kết nối TSOL Bridge
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-5">
                                Vui lòng dán chuỗi <code>X-TSOL-Bridge-Key</code> (64 ký tự hex) từ trang quản trị Website TSOL vào tab <b>Kết nối ERP</b> để nhúng Live Chat không cần đăng nhập lại.
                            </p>
                            <button
                                type="button"
                                onClick={() => setActiveTab('config')}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                            >
                                <Settings className="w-4 h-4" />
                                Đi tới cấu hình kết nối
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="flex items-center justify-between px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                                <span>Phiên nhúng HMAC tự động xác thực cho <b>{agentName}</b></span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setIframeKey((k) => k + 1)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" /> Tải lại
                                    </button>
                                    <a
                                        href={embedUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100"
                                    >
                                        <ExternalLink className="w-3.5 h-3.5" /> Mở tab mới
                                    </a>
                                </div>
                            </div>
                            <iframe
                                key={iframeKey}
                                src={embedUrl}
                                title="TSOL Live Chat & Visitor Intelligence"
                                className="w-full flex-1 min-h-[72vh] border-0"
                                allow="clipboard-write; microphone; camera"
                            />
                        </>
                    )}
                </div>
            )}

            {/* TAB 2: VISITOR INTELLIGENCE 360° (PHƯƠNG ÁN 2 - NATIVE API) */}
            {activeTab === 'visitors' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
                    {/* Left: Visitor List */}
                    <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex flex-wrap gap-1.5">
                                {(['hot', 'online', 'returning', 'all'] as VisitorFilter[]).map((f) => (
                                    <button
                                        key={f}
                                        type="button"
                                        onClick={() => setVisitorFilter(f)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                                            visitorFilter === f
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                        }`}
                                    >
                                        {f === 'hot' && '🔥 Khách HOT'}
                                        {f === 'online' && '🟢 Đang Online'}
                                        {f === 'returning' && '🔄 Quay lại'}
                                        {f === 'all' && 'Tất cả'}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() => loadVisitors(visitorFilter)}
                                disabled={loadingVisitors}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Làm mới danh sách"
                            >
                                <RefreshCw className={`w-4 h-4 ${loadingVisitors ? 'animate-spin' : ''}`} />
                            </button>
                        </div>

                        {!configured ? (
                            <div className="text-sm text-amber-600 py-8 text-center">
                                Vui lòng cấu hình TSOL Bridge Key trước khi xem khách truy cập.
                            </div>
                        ) : visitorsError ? (
                            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs">
                                {visitorsError}
                            </div>
                        ) : loadingVisitors ? (
                            <div className="py-10 text-center text-sm text-slate-500">Đang tải danh sách khách...</div>
                        ) : visitors.length === 0 ? (
                            <div className="py-10 text-center text-sm text-slate-500">Không có khách nào trong bộ lọc này.</div>
                        ) : (
                            <div className="space-y-2 overflow-y-auto max-h-[65vh] pr-1">
                                {visitors.map((v: any) => {
                                    const vid = Number(v.id || v.visitor_id);
                                    const score = Number(v.intent_score || 0);
                                    const isSelected = selectedVisitorId === vid;
                                    const name = v.customer_name || v.name || v.phone || `Visitor #${vid}`;
                                    return (
                                        <button
                                            key={vid || Math.random()}
                                            type="button"
                                            onClick={() => vid && loadVisitorDetail(vid)}
                                            className={`w-full text-left p-3 rounded-xl border transition ${
                                                isSelected
                                                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-900/20'
                                                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                                    {name}
                                                </span>
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                                                        score >= 60
                                                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                                                            : score >= 30
                                                                ? 'bg-amber-100 text-amber-700'
                                                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {score >= 60 && <Flame className="w-3 h-3" />}
                                                    Intent {score}
                                                </span>
                                            </div>
                                            {v.current_url && (
                                                <div className="text-xs text-slate-500 truncate mt-1 flex items-center gap-1">
                                                    <Eye className="w-3 h-3 shrink-0" /> {v.current_url}
                                                </div>
                                            )}
                                            {v.detected_needs && (
                                                <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 line-clamp-1">
                                                    Nhu cầu: {Array.isArray(v.detected_needs) ? v.detected_needs.join(', ') : String(v.detected_needs)}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right: Visitor 360° Profile & Proactive Greet */}
                    <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col">
                        {!selectedVisitorId ? (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-16">
                                <Users className="w-10 h-10 mb-2 opacity-50" />
                                <p className="text-sm">Chọn một khách bên trái để xem hồ sơ hành vi Cookie 360° & chủ động nhắn tin</p>
                            </div>
                        ) : loadingDetail ? (
                            <div className="flex-1 flex items-center justify-center py-16 text-sm text-slate-500">
                                Đang tải hồ sơ 360° của Visitor #{selectedVisitorId}...
                            </div>
                        ) : visitorDetail?.error ? (
                            <div className="p-4 rounded-lg bg-red-50 text-red-600 text-sm">{visitorDetail.error}</div>
                        ) : (
                            <div className="flex flex-col gap-4 h-full">
                                <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                                    <div>
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            Hồ sơ 360° — Visitor #{selectedVisitorId}
                                        </h3>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            {visitorDetail?.visitor?.customer_name || visitorDetail?.visitor?.name || 'Khách vãng lai'}
                                            {visitorDetail?.visitor?.phone ? ` • ${visitorDetail.visitor.phone}` : ''}
                                            {visitorDetail?.visitor?.company ? ` • ${visitorDetail.visitor.company}` : ''}
                                        </p>
                                    </div>
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                                        Intent: {visitorDetail?.visitor?.intent_score ?? visitorDetail?.intent_score ?? 0}
                                    </span>
                                </div>

                                {/* Proactive Greet Form */}
                                <form onSubmit={handleSendProactive} className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200 dark:border-slate-700">
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                                        Chủ động mở khung chat nhắn tin cho khách đang online trên website
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={proactiveMsg}
                                            onChange={(e) => setProactiveMsg(e.target.value)}
                                            placeholder="VD: Chào anh/chị, em có thể tư vấn thêm về giải pháp anh/chị đang xem không ạ?"
                                            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <button
                                            type="submit"
                                            disabled={sendingProactive || !proactiveMsg.trim()}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                                        >
                                            <Send className="w-4 h-4" />
                                            Gửi
                                        </button>
                                    </div>
                                    {proactiveFeedback && (
                                        <p className={`text-xs mt-2 ${proactiveFeedback.type === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
                                            {proactiveFeedback.text}
                                        </p>
                                    )}
                                </form>

                                {/* Timeline Events */}
                                <div className="flex-1 overflow-y-auto max-h-[45vh] space-y-2">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                        Timeline Hành Vi Website
                                    </h4>
                                    {Array.isArray(visitorDetail?.events) && visitorDetail.events.length > 0 ? (
                                        visitorDetail.events.map((ev: any, idx: number) => (
                                            <div
                                                key={ev.id || idx}
                                                className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs"
                                            >
                                                <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                                                            {ev.event_type || ev.type || 'page_view'}
                                                        </span>
                                                        <span className="text-slate-400 text-[11px]">
                                                            {ev.created_at || ev.timestamp || ''}
                                                        </span>
                                                    </div>
                                                    {(ev.page_title || ev.title) && (
                                                        <div className="text-slate-700 dark:text-slate-300 truncate">
                                                            {ev.page_title || ev.title}
                                                        </div>
                                                    )}
                                                    {(ev.page_url || ev.url) && (
                                                        <div className="text-slate-500 truncate">
                                                            {ev.page_url || ev.url}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs text-slate-500 py-4">Chưa có dữ liệu timeline hành vi cho khách này.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 3: CONFIGURATION & GUIDE */}
            {activeTab === 'config' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Left: ERP Bridge Settings Form */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
                        <div className="flex items-center gap-2 mb-4">
                            <ShieldCheck className="w-5 h-5 text-emerald-600" />
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                Cấu hình khóa kết nối TSOL Bridge (Backend ERP)
                            </h2>
                        </div>

                        <form onSubmit={handleSaveConfig} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                    URL Website TSOL (`TSOL_WEB_BASE_URL`)
                                </label>
                                <input
                                    type="url"
                                    value={formBaseUrl}
                                    onChange={(e) => setFormBaseUrl(e.target.value)}
                                    disabled={!canEditConfig}
                                    placeholder="https://tsol.vn"
                                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                                    Khóa bí mật `X-TSOL-Bridge-Key` (`TSOL_BRIDGE_SECRET`)
                                </label>
                                <input
                                    type="password"
                                    value={formSecret}
                                    onChange={(e) => setFormSecret(e.target.value)}
                                    disabled={!canEditConfig}
                                    placeholder={configured ? 'Đã lưu khóa (nhập chuỗi mới để thay đổi)' : 'Dán chuỗi 64 ký tự hex từ tsol.vn/admin/livechat'}
                                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                                />
                                <p className="text-xs text-slate-500 mt-1">
                                    Nguồn hiện tại: <b>{configSource === 'database' ? 'Cơ sở dữ liệu ERP (mã hóa AES-256-GCM)' : configSource === 'env' ? 'Biến môi trường (.env)' : 'Chưa cấu hình'}</b>. Khóa chỉ dùng Server-to-Server, không bao giờ lộ ra trình duyệt.
                                </p>
                            </div>

                            {configMsg && (
                                <div
                                    className={`p-3 rounded-lg text-xs font-medium ${
                                        configMsg.type === 'success'
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                            : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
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
                                        className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {savingConfig ? 'Đang lưu...' : 'Lưu cấu hình'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleTestConnection}
                                    disabled={testingBridge || !configured}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                                >
                                    <Plug className="w-4 h-4" />
                                    {testingBridge ? 'Đang kiểm tra...' : 'Kiểm tra kết nối sang Website'}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Right: Setup Info for tsol.vn Admin */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            Thông số khai báo trên trang quản trị Website (`tsol.vn`)
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Đăng nhập <b>https://tsol.vn/admin/livechat</b> → chọn tab <b>🔌 Kết Nối Realtime ERP / CRM</b>, sao chép 2 giá trị bên dưới vào Website và bấm <b>Lưu</b>, sau đó bấm <b>Gửi Test Ping Sang ERP</b>.
                        </p>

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
                                        title="Sao chép Webhook URL"
                                    >
                                        {copiedField === 'webhook' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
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
                                        title="Sao chép Domain ERP"
                                    >
                                        {copiedField === 'origin' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                            <p className="font-semibold">Tự động hóa khi Webhook hoạt động:</p>
                            <ul className="list-disc pl-4 space-y-0.5">
                                <li><b>chat.message.created</b>: Bắn thông báo chuông + Pusher + Web Push cho đội Sales.</li>
                                <li><b>chat.contact.identified</b>: Tự động tạo / cập nhật <b>Cơ Hội Bán Hàng (Lead)</b> trong CRM theo SĐT/Email & điểm Intent.</li>
                                <li><b>visitor.intent.hot</b>: Cảnh báo khách hàng nóng đang xem nhiều sản phẩm/giải pháp trên website.</li>
                                <li><b>bridge.ping</b>: Xác thực chữ ký HMAC-SHA256 và trả về <code>pong: true</code>.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
