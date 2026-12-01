'use client';

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useRef, useEffect } from 'react';
import {
    Send,
    Image as ImageIcon,
    AtSign,
    X,
    Loader2,
    Shield,
    ChevronLeft,
    ChevronRight,
    MessageSquare,
    Trophy,
    BarChart3,
    Lightbulb,
    Megaphone,
    Plus,
    Hash,
} from 'lucide-react';
import { createSocialPost, searchMentionUsers, fetchLinkPreview } from '../actions';
import { LinkPreviewCard } from './LinkPreviewCard';
import type { LinkPreviewData } from '@/lib/link-preview';

const CLIENT_URL_REGEX = /https?:\/\/[^\s<>"'`]+/i;
function extractClientFirstUrl(text: string): string | null {
    const m = text.match(CLIENT_URL_REGEX);
    return m ? m[0].replace(/[.,;!?)\]]+$/, '') : null;
}

export type ComposerCategory = 'DISCUSSION' | 'HONOR' | 'POLL' | 'QUESTION' | 'ANNOUNCEMENT';

interface Props {
    currentUser: {
        id: string;
        name?: string | null;
        avatar?: string | null;
        role?: string | null;
    };
    competitionGroups?: any[];
    onPostCreated: () => void;
    initialMention?: { name: string; id: string; type?: 'USER' | 'TEAM' } | null;
    onClearInitialMention?: () => void;
    defaultGroupId?: string;
}

const CELEBRATION_BADGES = [
    '👑 Quán Quân Tuần',
    '🎯 Chốt Hợp Đồng Khủng',
    '💎 Vượt Chỉ Tiêu',
    '🔥 Chiến Binh Bứt Phá',
    '🌟 Tinh Thần Đồng Đội',
    '🤝 Hỗ Trợ Xuất Sắc',
];

const QUICK_HASHTAGS = ['#ChiaSeKinhNghiem', '#TinVuiChotSale', '#VinhDanhTSOL', '#HoiDapNoiBo', '#DeXuatCaiTien'];

export function CreatePostBox({
    currentUser,
    competitionGroups = [],
    onPostCreated,
    initialMention,
    onClearInitialMention,
    defaultGroupId = '',
}: Props) {
    const isAdminOrManager = currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER';

    const [category, setCategory] = useState<ComposerCategory>('DISCUSSION');
    const [honorTarget, setHonorTarget] = useState<'INDIVIDUAL' | 'TEAM'>('INDIVIDUAL');
    const [isExpanded, setIsExpanded] = useState(false);

    const [content, setContent] = useState('');
    const [images, setImages] = useState<string[]>([]);
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [taggedUsers, setTaggedUsers] = useState<{ id: string; name: string }[]>([]);
    const [selectedGroupId, setSelectedGroupId] = useState<string>(defaultGroupId);
    const [selectedBadge, setSelectedBadge] = useState<string>('');

    // Interactive Poll builder state
    const [pollQuestion, setPollQuestion] = useState('');
    const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
    const [pollAllowMultiple, setPollAllowMultiple] = useState(false);

    // Mention Autocomplete state
    const [showMentionDropdown, setShowMentionDropdown] = useState(false);
    const [mentionUsers, setMentionUsers] = useState<any[]>([]);
    const [isLoadingMentions, setIsLoadingMentions] = useState(false);

    // Live Link Preview state
    const [linkPreview, setLinkPreview] = useState<LinkPreviewData | null>(null);
    const [isLoadingPreview, setIsLoadingPreview] = useState(false);
    const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Automatically detect pasted/typed URLs and fetch rich preview
    useEffect(() => {
        const foundUrl = extractClientFirstUrl(content);
        if (!foundUrl) {
            setLinkPreview(null);
            setIsLoadingPreview(false);
            return;
        }
        if (dismissedPreviewUrl === foundUrl) {
            setLinkPreview(null);
            return;
        }
        if (linkPreview?.url === foundUrl) {
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setIsLoadingPreview(true);
            try {
                const data = await fetchLinkPreview(foundUrl);
                if (!cancelled) {
                    setLinkPreview(data);
                }
            } catch {
                if (!cancelled) setLinkPreview(null);
            } finally {
                if (!cancelled) setIsLoadingPreview(false);
            }
        }, 450);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [content, dismissedPreviewUrl, linkPreview?.url]);

    useEffect(() => {
        if (defaultGroupId) {
            setSelectedGroupId(defaultGroupId);
        }
    }, [defaultGroupId]);

    // Handle initial mention from Podium, Table, or Online Colleagues sidebar
    useEffect(() => {
        if (initialMention) {
            setIsExpanded(true);
            setCategory('HONOR');
            if (initialMention.type === 'TEAM') {
                setHonorTarget('TEAM');
                setSelectedGroupId(initialMention.id);
                setContent(
                    `Chúc mừng đội "${initialMention.name}" đã đạt thành tích nổi bật! Cùng giữ vững tinh thần đồng đội nhé! 🔥🚀`
                );
            } else {
                setHonorTarget('INDIVIDUAL');
                setContent((prev) => {
                    if (prev && initialMention.name && prev.includes(`@${initialMention.name}`)) return prev;
                    return `Gửi lời khen ngợi đến @${initialMention.name} vì đóng góp xuất sắc vừa qua! 🎉👏 `;
                });
                setTaggedUsers((prev) => {
                    if (prev.some((u) => u.id === initialMention.id)) return prev;
                    return [...prev, { id: initialMention.id, name: initialMention.name }];
                });
            }
            setTimeout(() => textareaRef.current?.focus(), 60);
            if (onClearInitialMention) onClearInitialMention();
        }
    }, [initialMention, onClearInitialMention]);

    const handleTextChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        setContent(val);

        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = val.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf('@');

        if (lastAtIndex !== -1 && (lastAtIndex === 0 || /\s/.test(textBeforeCursor[lastAtIndex - 1]))) {
            const query = textBeforeCursor.slice(lastAtIndex + 1);
            if (!query.includes('\n') && query.split(' ').length <= 3 && query.length <= 30) {
                setShowMentionDropdown(true);
                setIsLoadingMentions(true);
                const results = await searchMentionUsers(query.trim());
                setMentionUsers(results);
                setIsLoadingMentions(false);
                return;
            }
        }
        setShowMentionDropdown(false);
    };

    const triggerMentionButton = async () => {
        setIsExpanded(true);
        const el = textareaRef.current;
        const newContent = content.endsWith(' ') || content.length === 0 ? `${content}@` : `${content} @`;
        setContent(newContent);
        setShowMentionDropdown(true);
        setIsLoadingMentions(true);
        setTimeout(() => el?.focus(), 30);
        const results = await searchMentionUsers('');
        setMentionUsers(results);
        setIsLoadingMentions(false);
    };

    const insertHashtag = (tag: string) => {
        setIsExpanded(true);
        if (content.includes(tag)) return;
        setContent((prev) => (prev.trim().length > 0 ? `${prev.trim()} ${tag} ` : `${tag} `));
        textareaRef.current?.focus();
    };

    const selectMentionUser = (user: any) => {
        const cursorPos = textareaRef.current?.selectionStart || content.length;
        const textBeforeCursor = content.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf('@');
        const textAfterCursor = content.slice(cursorPos);

        const newText =
            lastAtIndex !== -1
                ? textBeforeCursor.slice(0, lastAtIndex) + `@${user.name} ` + textAfterCursor
                : content + `@${user.name} `;
        setContent(newText);
        setTaggedUsers((prev) => {
            if (prev.some((u) => u.id === user.id)) return prev;
            return [...prev, { id: user.id, name: user.name }];
        });
        setShowMentionDropdown(false);
        textareaRef.current?.focus();
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        setIsExpanded(true);
        setIsUploading(true);
        try {
            const uploadedUrls: string[] = [];
            for (let i = 0; i < files.length; i++) {
                const formData = new FormData();
                formData.append('file', files[i]);
                const res = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData,
                });
                const data = await res.json();
                if (data.url) {
                    uploadedUrls.push(data.url);
                }
            }
            setImages((prev) => [...prev, ...uploadedUrls]);
        } catch {
            toast.error('Lỗi tải ảnh lên. Vui lòng thử lại.');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const removeImage = (index: number) => {
        setImages((prev) => prev.filter((_, i) => i !== index));
        if (previewIndex !== null) setPreviewIndex(null);
    };

    const validPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const canSubmit =
        category === 'POLL'
            ? Boolean(pollQuestion.trim() && validPollOptions.length >= 2)
            : Boolean(content.trim() || images.length > 0);

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!canSubmit || isSubmitting) return;

        setIsSubmitting(true);
        try {
            const mentionedIds = taggedUsers.filter((u) => content.includes(`@${u.name}`)).map((u) => u.id);
            const metadata: any = { category };
            if (selectedBadge && category === 'HONOR') {
                metadata.badge = selectedBadge;
            }
            if (linkPreview) {
                metadata.linkPreview = linkPreview;
            } else if (dismissedPreviewUrl) {
                metadata.disableLinkPreview = true;
            }
            if (category === 'POLL') {
                metadata.poll = {
                    question: pollQuestion.trim(),
                    allowMultiple: pollAllowMultiple,
                    options: validPollOptions.map((text, idx) => ({
                        id: `opt_${Date.now()}_${idx}`,
                        text,
                        voterIds: [],
                    })),
                };
            }

            const finalContent =
                content.trim() || (category === 'POLL' ? `📊 Bình chọn: ${pollQuestion.trim()}` : '');

            const postType =
                category === 'HONOR'
                    ? 'ACHIEVEMENT_ANNOUNCEMENT'
                    : category === 'ANNOUNCEMENT'
                    ? 'SYSTEM_MILESTONE'
                    : 'USER_POST';

            await createSocialPost({
                content: finalContent,
                images,
                type: postType,
                groupId: (category === 'HONOR' && honorTarget === 'TEAM' && selectedGroupId) || defaultGroupId || undefined,
                mentionedUserIds: mentionedIds,
                metadata,
            });

            setContent('');
            setImages([]);
            setTaggedUsers([]);
            setSelectedBadge('');
            setPollQuestion('');
            setPollOptions(['', '']);
            setPollAllowMultiple(false);
            setLinkPreview(null);
            setDismissedPreviewUrl(null);
            setCategory('DISCUSSION');
            setIsExpanded(false);
            toast.success('Đã đăng bài lên bảng tin công ty!');
            onPostCreated();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi đăng bài.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const categoryButtons: {
        id: ComposerCategory;
        label: string;
        icon: any;
        activeClass: string;
    }[] = [
        {
            id: 'DISCUSSION',
            label: 'Thảo luận',
            icon: MessageSquare,
            activeClass: 'bg-slate-900 text-white border-slate-900',
        },
        {
            id: 'HONOR',
            label: 'Vinh danh',
            icon: Trophy,
            activeClass: 'bg-amber-500 text-white border-amber-500',
        },
        {
            id: 'POLL',
            label: 'Bình chọn',
            icon: BarChart3,
            activeClass: 'bg-indigo-600 text-white border-indigo-600',
        },
        {
            id: 'QUESTION',
            label: 'Hỏi đáp / Ý tưởng',
            icon: Lightbulb,
            activeClass: 'bg-sky-600 text-white border-sky-600',
        },
        ...(isAdminOrManager
            ? [
                  {
                      id: 'ANNOUNCEMENT' as ComposerCategory,
                      label: 'Thông báo',
                      icon: Megaphone,
                      activeClass: 'bg-emerald-600 text-white border-emerald-600',
                  },
              ]
            : []),
    ];

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
            {/* Compact Top Input Row */}
            <div className="flex items-start gap-3">
                <img
                    src={
                        currentUser.avatar ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.name || 'U')}&background=059669&color=fff&size=80`
                    }
                    alt={currentUser.name || 'User'}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                />

                <div className="flex-1 min-w-0 space-y-2.5">
                    {!isExpanded ? (
                        <button
                            type="button"
                            onClick={() => {
                                setIsExpanded(true);
                                setTimeout(() => textareaRef.current?.focus(), 40);
                            }}
                            className="w-full text-left px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/90 border border-slate-200/80 text-xs sm:text-sm text-slate-500 transition-colors cursor-pointer"
                        >
                            {currentUser.name?.split(' ').pop() || 'Bạn'} ơi, hôm nay có tin vui, kinh nghiệm hay chủ đề gì muốn trao đổi cùng công ty?
                        </button>
                    ) : (
                        <>
                            {/* Category Selector */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                {categoryButtons.map((btn) => {
                                    const Icon = btn.icon;
                                    const active = category === btn.id;
                                    return (
                                        <button
                                            key={btn.id}
                                            type="button"
                                            onClick={() => setCategory(btn.id)}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                                active
                                                    ? btn.activeClass
                                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                        >
                                            <Icon className="w-3.5 h-3.5" />
                                            <span>{btn.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Honor Sub-options */}
                            {category === 'HONOR' && (
                                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[11px] font-bold text-amber-900">Đối tượng:</span>
                                        <button
                                            type="button"
                                            onClick={() => setHonorTarget('INDIVIDUAL')}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                                honorTarget === 'INDIVIDUAL'
                                                    ? 'bg-amber-500 text-white'
                                                    : 'bg-white text-slate-600 border border-amber-200'
                                            }`}
                                        >
                                            Cá nhân (gõ @tên)
                                        </button>
                                        {competitionGroups.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setHonorTarget('TEAM')}
                                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                                    honorTarget === 'TEAM'
                                                        ? 'bg-emerald-600 text-white'
                                                        : 'bg-white text-slate-600 border border-amber-200'
                                                }`}
                                            >
                                                Đội / Nhóm
                                            </button>
                                        )}
                                    </div>

                                    {honorTarget === 'TEAM' && competitionGroups.length > 0 && (
                                        <div className="flex items-center gap-2">
                                            <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
                                            <select
                                                value={selectedGroupId}
                                                onChange={(e) => setSelectedGroupId(e.target.value)}
                                                className="flex-1 bg-white text-xs font-semibold text-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none"
                                            >
                                                <option value="">-- Chọn đội nhóm muốn vinh danh --</option>
                                                {competitionGroups.map((g) => (
                                                    <option key={g.id} value={g.id}>
                                                        {g.avatar || '🛡️'} {g.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] font-semibold text-amber-800 mr-0.5">Danh hiệu:</span>
                                        {CELEBRATION_BADGES.map((badge) => (
                                            <button
                                                key={badge}
                                                type="button"
                                                onClick={() => setSelectedBadge(selectedBadge === badge ? '' : badge)}
                                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-all cursor-pointer ${
                                                    selectedBadge === badge
                                                        ? 'bg-amber-500 text-white border-amber-500'
                                                        : 'bg-white text-slate-600 border-amber-200/80 hover:bg-amber-100/60'
                                                }`}
                                            >
                                                {badge}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Interactive Poll Builder */}
                            {category === 'POLL' && (
                                <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                                            <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                                            Tạo Bình Chọn Nhanh
                                        </span>
                                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-800 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={pollAllowMultiple}
                                                onChange={(e) => setPollAllowMultiple(e.target.checked)}
                                                className="rounded accent-indigo-600"
                                            />
                                            Cho chọn nhiều đáp án
                                        </label>
                                    </div>
                                    <input
                                        type="text"
                                        value={pollQuestion}
                                        onChange={(e) => setPollQuestion(e.target.value)}
                                        placeholder="Nhập câu hỏi bình chọn (VD: Thứ 6 này team mình đi ăn trưa ở đâu?)"
                                        className="w-full px-3 py-2 rounded-lg bg-white border border-indigo-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    />
                                    <div className="space-y-1.5">
                                        {pollOptions.map((opt, idx) => (
                                            <div key={idx} className="flex items-center gap-1.5">
                                                <input
                                                    type="text"
                                                    value={opt}
                                                    onChange={(e) =>
                                                        setPollOptions((prev) =>
                                                            prev.map((item, i) => (i === idx ? e.target.value : item))
                                                        )
                                                    }
                                                    placeholder={`Lựa chọn ${idx + 1}...`}
                                                    className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                                />
                                                {pollOptions.length > 2 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                                                        }
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    {pollOptions.length < 6 && (
                                        <button
                                            type="button"
                                            onClick={() => setPollOptions((prev) => [...prev, ''])}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" /> Thêm lựa chọn
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Main Textarea */}
                            <div className="relative">
                                <textarea
                                    ref={textareaRef}
                                    rows={3}
                                    value={content}
                                    onChange={handleTextChange}
                                    onKeyDown={(e) => {
                                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                            handleSubmit();
                                        }
                                    }}
                                    placeholder={
                                        category === 'HONOR'
                                            ? 'Viết lời khen ngợi, ghi nhận đóng góp của đồng nghiệp... (Gõ @ để tag tên)'
                                            : category === 'POLL'
                                            ? 'Thêm mô tả bối cảnh cho cuộc bình chọn (không bắt buộc)...'
                                            : category === 'QUESTION'
                                            ? 'Đặt câu hỏi cần hỗ trợ hoặc đề xuất ý tưởng cải tiến cho công ty...'
                                            : category === 'ANNOUNCEMENT'
                                            ? 'Nội dung thông báo gửi đến toàn thể thành viên...'
                                            : 'Chia sẻ tin vui công việc, kinh nghiệm hay câu chuyện hôm nay... (Gõ @ để tag đồng nghiệp, # để gắn chủ đề)'
                                    }
                                    className="w-full p-3 rounded-xl bg-slate-50/80 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-400 resize-none transition-all"
                                />

                                {/* Mention Autocomplete Dropdown */}
                                {showMentionDropdown && (
                                    <div className="absolute left-0 top-full mt-1 w-72 max-h-56 overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200 z-30 p-1.5 space-y-0.5">
                                        <div className="flex items-center justify-between px-2 py-1">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                                Tag đồng nghiệp ({mentionUsers.length})
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setShowMentionDropdown(false)}
                                                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        {isLoadingMentions ? (
                                            <div className="text-center py-3 text-slate-400 text-xs">Đang tìm...</div>
                                        ) : mentionUsers.length > 0 ? (
                                            mentionUsers.map((user) => (
                                                <div
                                                    key={user.id}
                                                    onClick={() => selectMentionUser(user)}
                                                    className="p-2 rounded-lg flex items-center gap-2 hover:bg-emerald-50 cursor-pointer transition-colors"
                                                >
                                                    <img
                                                        src={
                                                            user.avatar ||
                                                            `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'U')}&background=059669&color=fff&size=64`
                                                        }
                                                        alt={user.name}
                                                        className="w-7 h-7 rounded-full object-cover"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-xs text-slate-900 truncate">
                                                            {user.name}
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 truncate">
                                                            {user.employeeProfile?.department || user.email}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-center py-2 text-slate-400 text-xs">
                                                Không tìm thấy đồng nghiệp phù hợp.
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Live Link Preview in Composer */}
                            {isLoadingPreview && !linkPreview && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                                    <span>Đang tải thông tin xem trước liên kết...</span>
                                </div>
                            )}
                            {linkPreview && (
                                <LinkPreviewCard
                                    preview={linkPreview}
                                    compact
                                    onDismiss={() => {
                                        setDismissedPreviewUrl(linkPreview.url);
                                        setLinkPreview(null);
                                    }}
                                />
                            )}

                            {/* Quick Hashtag Suggestions */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                <Hash className="w-3 h-3 text-slate-400" />
                                {QUICK_HASHTAGS.map((tag) => (
                                    <button
                                        key={tag}
                                        type="button"
                                        onClick={() => insertHashtag(tag)}
                                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-[10px] font-semibold text-slate-500 transition-colors cursor-pointer"
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>

                            {/* Tagged users pills */}
                            {taggedUsers.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold text-slate-400">Đã tag:</span>
                                    {taggedUsers.map((u) => (
                                        <span
                                            key={u.id}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200"
                                        >
                                            <span>@{u.name}</span>
                                            <X
                                                className="w-3 h-3 hover:text-rose-500 cursor-pointer"
                                                onClick={() =>
                                                    setTaggedUsers((prev) => prev.filter((item) => item.id !== u.id))
                                                }
                                            />
                                        </span>
                                    ))}
                                </div>
                            )}

                            {/* Image Preview Strip */}
                            {images.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {images.map((img, idx) => (
                                        <div
                                            key={idx}
                                            className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 w-20 h-20"
                                        >
                                            <img
                                                src={img}
                                                alt={`Upload ${idx + 1}`}
                                                onClick={() => setPreviewIndex(idx)}
                                                className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => removeImage(idx)}
                                                className="absolute top-1 right-1 p-1 rounded-full bg-black/65 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                                                title="Xóa ảnh"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Bottom Action Bar (Always accessible — quick triggers even when collapsed!) */}
            <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                <div className="flex items-center gap-1 flex-wrap">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImageUpload}
                        className="hidden"
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        {isUploading ? (
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        ) : (
                            <ImageIcon className="w-4 h-4 text-emerald-600" />
                        )}
                        <span>Ảnh</span>
                    </button>

                    <button
                        type="button"
                        onClick={triggerMentionButton}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        <AtSign className="w-4 h-4 text-blue-600" />
                        <span>Tag đồng nghiệp</span>
                    </button>

                    {!isExpanded && (
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    setCategory('HONOR');
                                    setIsExpanded(true);
                                    setTimeout(() => textareaRef.current?.focus(), 40);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-amber-50 hover:text-amber-700 transition-colors cursor-pointer"
                            >
                                <Trophy className="w-4 h-4 text-amber-500" />
                                <span className="hidden sm:inline">Vinh danh</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setCategory('POLL');
                                    setIsExpanded(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                            >
                                <BarChart3 className="w-4 h-4 text-indigo-500" />
                                <span className="hidden sm:inline">Bình chọn</span>
                            </button>
                        </>
                    )}
                </div>

                {isExpanded && (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setIsExpanded(false);
                                setShowMentionDropdown(false);
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                            Thu gọn
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSubmit()}
                            disabled={isSubmitting || !canSubmit}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-all disabled:opacity-40 cursor-pointer"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Đang đăng...</span>
                                </>
                            ) : (
                                <>
                                    <Send className="w-3.5 h-3.5" />
                                    <span>Đăng bài</span>
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>

            {/* Lightbox for previewing uploaded images */}
            {previewIndex !== null && images[previewIndex] && (
                <div
                    onClick={() => setPreviewIndex(null)}
                    className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative flex items-center justify-center max-w-[90vw] max-h-[82vh]"
                    >
                        {images.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setPreviewIndex((previewIndex - 1 + images.length) % images.length)}
                                className="absolute left-2 sm:-left-12 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white transition-all cursor-pointer z-10"
                            >
                                <ChevronLeft className="w-6 h-6" />
                            </button>
                        )}
                        <img
                            src={images[previewIndex]}
                            alt="Preview"
                            className="max-w-full max-h-[80vh] rounded-2xl shadow-2xl object-contain"
                        />
                        {images.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setPreviewIndex((previewIndex + 1) % images.length)}
                                className="absolute right-2 sm:-right-12 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white transition-all cursor-pointer z-10"
                            >
                                <ChevronRight className="w-6 h-6" />
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
