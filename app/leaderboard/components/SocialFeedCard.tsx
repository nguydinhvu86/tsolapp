'use client';
import { confirmModal } from '@/app/components/providers/ConfirmProvider';
import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    Heart,
    Sparkles,
    MessageCircle,
    Pin,
    MoreHorizontal,
    Trash2,
    Send,
    CornerDownRight,
    X,
    AtSign,
    ChevronLeft,
    ChevronRight,
    ZoomIn,
    Edit3,
    Link2,
    Check,
    BarChart3,
    CheckCircle2,
    Lightbulb,
    Megaphone,
    Trophy,
} from 'lucide-react';
import {
    ReactionEmoji,
    togglePostReaction,
    addPostComment,
    deleteSocialPost,
    pinSocialPost,
    updateSocialPost,
    votePostPoll,
    searchMentionUsers,
    fetchLinkPreview,
} from '../actions';
import { LinkPreviewCard } from './LinkPreviewCard';
import type { LinkPreviewData } from '@/lib/link-preview';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

const FEED_LINK_PREVIEW_CACHE = new Map<string, LinkPreviewData | null>();
const FEED_URL_REGEX = /https?:\/\/[^\s<>"'`]+/i;
function extractFeedFirstUrl(text?: string | null): string | null {
    if (!text) return null;
    const m = text.match(FEED_URL_REGEX);
    return m ? m[0].replace(/[.,;!?)\]]+$/, '') : null;
}

interface Props {
    post: any;
    currentUserId?: string;
    currentUserRole?: string;
    onPostUpdated: () => void;
    onViewProfile?: (userId: string) => void;
    onSelectHashtag?: (hashtag: string) => void;
}

const EMOJI_MAP: Record<ReactionEmoji, { icon: string; label: string }> = {
    HEART: { icon: '❤️', label: 'Thích' },
    FIRE: { icon: '🔥', label: 'Nhiệt huyết' },
    CLAP: { icon: '👏', label: 'Vỗ tay' },
    CELEBRATE: { icon: '🎉', label: 'Chúc mừng' },
    ROCKET: { icon: '🚀', label: 'Bứt phá' },
    TROPHY: { icon: '🏆', label: 'Xuất sắc' },
};

export function SocialFeedCard({
    post,
    currentUserId,
    currentUserRole,
    onPostUpdated,
    onViewProfile,
    onSelectHashtag,
}: Props) {
    const [showComments, setShowComments] = useState(post.commentsCount > 0 && post.commentsCount <= 3);
    const [showAllComments, setShowAllComments] = useState(false);
    const [commentText, setCommentText] = useState('');
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);
    const [showOptionsMenu, setShowOptionsMenu] = useState(false);
    const [showReactionPicker, setShowReactionPicker] = useState(false);

    // Inline Edit state
    const [isEditing, setIsEditing] = useState(false);
    const [editText, setEditText] = useState(post.content || '');
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    // Optimistic local Poll state
    const [localPoll, setLocalPoll] = useState<any>(post.metadata?.poll || null);
    const [isVoting, setIsVoting] = useState(false);

    // Rich Link Preview (stored in metadata OR lazily hydrated for legacy posts containing a URL)
    const [resolvedLinkPreview, setResolvedLinkPreview] = useState<LinkPreviewData | null>(
        post.metadata?.linkPreview || null
    );

    useEffect(() => {
        setLocalPoll(post.metadata?.poll || null);
    }, [post.metadata?.poll]);

    useEffect(() => {
        if (post.metadata?.linkPreview) {
            setResolvedLinkPreview(post.metadata.linkPreview);
            return;
        }
        const firstUrl = extractFeedFirstUrl(post.content);
        if (!firstUrl) {
            setResolvedLinkPreview(null);
            return;
        }
        if (FEED_LINK_PREVIEW_CACHE.has(firstUrl)) {
            setResolvedLinkPreview(FEED_LINK_PREVIEW_CACHE.get(firstUrl) || null);
            return;
        }

        let cancelled = false;
        fetchLinkPreview(firstUrl)
            .then((data) => {
                FEED_LINK_PREVIEW_CACHE.set(firstUrl, data || null);
                if (!cancelled) setResolvedLinkPreview(data || null);
            })
            .catch(() => {
                FEED_LINK_PREVIEW_CACHE.set(firstUrl, null);
            });

        return () => {
            cancelled = true;
        };
    }, [post.content, post.metadata?.linkPreview]);

    // Lightbox Carousel state
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const touchStartXRef = useRef<number | null>(null);

    // Comment Reply & @Mention state
    const [replyingTo, setReplyingTo] = useState<{
        parentId: string;
        targetCommentId: string;
        authorId?: string;
        authorName: string;
    } | null>(null);
    const [commentTaggedUsers, setCommentTaggedUsers] = useState<{ id: string; name: string }[]>([]);
    const [showCommentMentionDropdown, setShowCommentMentionDropdown] = useState(false);
    const [commentMentionUsers, setCommentMentionUsers] = useState<any[]>([]);
    const [isLoadingCommentMentions, setIsLoadingCommentMentions] = useState(false);

    // Deep-link highlight state when arriving from a notification (?postId=...&commentId=...)
    const [isPostHighlighted, setIsPostHighlighted] = useState(false);
    const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

    const commentInputRef = useRef<HTMLInputElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const isAuthor = currentUserId === post.authorId;
    const isAdmin = currentUserRole === 'ADMIN';
    const postImages: string[] = Array.isArray(post.images) ? post.images : [];

    // Close options menu on outside click
    useEffect(() => {
        if (!showOptionsMenu) return;
        const onClick = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setShowOptionsMenu(false);
            }
        };
        document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, [showOptionsMenu]);

    // Auto expand, smoothly scroll into view, and temporarily highlight when deep-linked via notification URL
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const targetPostId = params.get('postId');
        const targetCommentId = params.get('commentId');
        const hasTargetComment = Boolean(
            targetCommentId && post.comments?.some((c: any) => c.id === targetCommentId)
        );

        if (targetPostId === post.id || hasTargetComment) {
            setShowComments(true);
            setShowAllComments(true);

            if (hasTargetComment && targetCommentId) {
                setHighlightedCommentId(targetCommentId);
            } else {
                setIsPostHighlighted(true);
            }

            const scrollTimer = setTimeout(() => {
                const targetEl = hasTargetComment && targetCommentId
                    ? document.getElementById(`comment-${targetCommentId}`)
                    : document.getElementById(`post-${post.id}`);
                targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 180);

            const clearTimer = setTimeout(() => {
                setIsPostHighlighted(false);
                setHighlightedCommentId(null);
            }, 4500);

            return () => {
                clearTimeout(scrollTimer);
                clearTimeout(clearTimer);
            };
        }
    }, [post.id, post.comments]);

    // Lightbox keyboard navigation
    useEffect(() => {
        if (lightboxIndex === null) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightboxIndex(null);
            else if (e.key === 'ArrowLeft' && postImages.length > 1) {
                setLightboxIndex((prev) => (prev !== null ? (prev - 1 + postImages.length) % postImages.length : null));
            } else if (e.key === 'ArrowRight' && postImages.length > 1) {
                setLightboxIndex((prev) => (prev !== null ? (prev + 1) % postImages.length : null));
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxIndex, postImages.length]);

    const handlePrevImage = (e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (postImages.length <= 1) return;
        setLightboxIndex((prev) => (prev !== null ? (prev - 1 + postImages.length) % postImages.length : 0));
    };

    const handleNextImage = (e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (postImages.length <= 1) return;
        setLightboxIndex((prev) => (prev !== null ? (prev + 1) % postImages.length : 0));
    };

    // Format @mentions and #hashtags
    const renderFormattedContent = (content: string, mentionsList?: any[]) => {
        if (!content) return null;

        const knownMentions: { id?: string; name: string }[] = [];
        const addMention = (u: any) => {
            if (u?.name && !knownMentions.some((k) => k.name === u.name)) {
                knownMentions.push({ id: u.id, name: u.name });
            }
        };
        if (Array.isArray(mentionsList)) mentionsList.forEach((m) => addMention(m?.mentionedUser || m));
        if (Array.isArray(post.mentions)) post.mentions.forEach((m: any) => addMention(m?.mentionedUser));
        if (Array.isArray(post.comments)) post.comments.forEach((c: any) => addMention(c?.author));
        knownMentions.sort((a, b) => b.name.length - a.name.length);

        const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const knownPatterns = knownMentions.map((k) => `@${escapeRegex(k.name)}`);
        const urlPattern = `https?:\\/\\/[^\\s<>"'\`]+`;
        const boldPattern = `\\*\\*[^*\\n]+\\*\\*`;
        const italicPattern = `\\*[^*\\n]+\\*`;
        const codePattern = `\`[^\`\\n]+\``;
        const fallbackMention = `@[A-ZÀ-Ỹa-zà-ỹ0-9_]+(?:\\s+[A-ZÀ-Ỹ][a-zà-ỹ0-9_]*){0,4}`;
        const hashtagPattern = `#[A-Za-zÀ-ỹ0-9_]+`;
        const combinedRegex = new RegExp(`(${[urlPattern, boldPattern, italicPattern, codePattern, ...knownPatterns, fallbackMention, hashtagPattern].join('|')})`, 'g');

        const parts = content.split(combinedRegex);
        return parts.map((part, index) => {
            if (/^\*\*[^*\n]+\*\*$/.test(part)) {
                return <strong key={index} className="font-bold text-slate-900">{part.slice(2, -2)}</strong>;
            }
            if (/^\*[^*\n]+\*$/.test(part)) {
                return <em key={index} className="italic">{part.slice(1, -1)}</em>;
            }
            if (/^`[^`\n]+`$/.test(part)) {
                return <code key={index} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[0.9em] font-mono">{part.slice(1, -1)}</code>;
            }
            if (/^https?:\/\//i.test(part)) {
                const cleanUrl = part.replace(/[.,;!?)\]]+$/, '');
                const trailing = part.slice(cleanUrl.length);
                return (
                    <React.Fragment key={index}>
                        <a
                            href={cleanUrl}
                            target={resolvedLinkPreview?.isInternal ? undefined : '_blank'}
                            rel={resolvedLinkPreview?.isInternal ? undefined : 'noopener noreferrer'}
                            className="text-blue-600 hover:text-blue-800 underline decoration-blue-300 underline-offset-2 break-all font-medium"
                        >
                            {cleanUrl}
                        </a>
                        {trailing}
                    </React.Fragment>
                );
            }
            if (part.startsWith('@') && part.length > 1) {
                const rawName = part.slice(1).trim();
                const matchedUser = knownMentions.find((k) => k.name.toLowerCase() === rawName.toLowerCase());
                return (
                    <span
                        key={index}
                        onClick={() => matchedUser?.id && onViewProfile && onViewProfile(matchedUser.id)}
                        className="font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md mx-0.5 inline-block cursor-pointer hover:bg-emerald-100 transition-colors"
                    >
                        {part}
                    </span>
                );
            }
            if (part.startsWith('#') && part.length > 1) {
                return (
                    <button
                        key={index}
                        type="button"
                        onClick={() => onSelectHashtag && onSelectHashtag(part)}
                        className="font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer inline"
                    >
                        {part}
                    </button>
                );
            }
            return part;
        });
    };

    // Organize threaded comments
    const { rootComments, repliesMap } = useMemo(() => {
        const allComments: any[] = Array.isArray(post.comments) ? post.comments : [];
        const commentIdSet = new Set(allComments.map((c) => c.id));
        const roots: any[] = [];
        const map: Record<string, any[]> = {};

        allComments.forEach((c) => {
            if (c.parentId && commentIdSet.has(c.parentId)) {
                if (!map[c.parentId]) map[c.parentId] = [];
                map[c.parentId].push(c);
            } else {
                roots.push(c);
            }
        });

        return { rootComments: roots, repliesMap: map };
    }, [post.comments]);

    const visibleRootComments = showAllComments ? rootComments : rootComments.slice(-2);

    const handleReaction = async (emoji: ReactionEmoji) => {
        try {
            setShowReactionPicker(false);
            await togglePostReaction(post.id, emoji);
            onPostUpdated();
        } catch (err) {
            console.error('Reaction error:', err);
        }
    };

    const handleVotePoll = async (optionId: string) => {
        if (isVoting || !localPoll) return;
        setIsVoting(true);
        try {
            const res = await votePostPoll(post.id, optionId);
            if (res?.poll) {
                setLocalPoll(res.poll);
            }
            onPostUpdated();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi bình chọn.');
        } finally {
            setIsVoting(false);
        }
    };

    const handleSaveEdit = async () => {
        if (!editText.trim()) return;
        setIsSavingEdit(true);
        try {
            await updateSocialPost(post.id, editText);
            setIsEditing(false);
            toast.success('Đã cập nhật bài viết.');
            onPostUpdated();
        } catch (err: any) {
            toast.error(err.message || 'Không thể chỉnh sửa bài viết.');
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleCopyPostLink = async () => {
        const url = `${window.location.origin}/leaderboard?postId=${post.id}`;
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Đã sao chép liên kết bài viết!');
        } catch {
            toast.error('Không thể sao chép liên kết.');
        }
    };

    const handleReplyToComment = (comment: any) => {
        const rootParentId = comment.parentId || comment.id;
        const authorName = comment.author?.name || 'Đồng nghiệp';
        const authorId = comment.author?.id || comment.authorId;

        setShowComments(true);
        setShowAllComments(true);
        setReplyingTo({ parentId: rootParentId, targetCommentId: comment.id, authorId, authorName });

        if (authorId && authorName) {
            setCommentTaggedUsers((prev) =>
                prev.some((u) => u.id === authorId) ? prev : [...prev, { id: authorId, name: authorName }]
            );
        }

        const mentionPrefix = `@${authorName} `;
        setCommentText((prev) => (prev.includes(`@${authorName}`) ? prev : mentionPrefix + prev));

        setTimeout(() => {
            if (commentInputRef.current) {
                commentInputRef.current.focus();
                const len = commentInputRef.current.value.length;
                commentInputRef.current.setSelectionRange(len, len);
            }
        }, 50);
    };

    const handleCommentInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setCommentText(val);

        const cursorPos = e.target.selectionStart || val.length;
        const textBeforeCursor = val.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf('@');

        if (lastAtIndex !== -1 && (lastAtIndex === 0 || /\s/.test(textBeforeCursor[lastAtIndex - 1]))) {
            const query = textBeforeCursor.slice(lastAtIndex + 1);
            if (!query.includes('\n') && query.split(' ').length <= 3 && query.length <= 30) {
                setShowCommentMentionDropdown(true);
                setIsLoadingCommentMentions(true);
                try {
                    const results = await searchMentionUsers(query.trim());
                    setCommentMentionUsers(results);
                } finally {
                    setIsLoadingCommentMentions(false);
                }
                return;
            }
        }
        setShowCommentMentionDropdown(false);
    };

    const triggerCommentMentionDropdown = async () => {
        setShowComments(true);
        const nextText =
            commentText.length === 0 || commentText.endsWith(' ') ? `${commentText}@` : `${commentText} @`;
        setCommentText(nextText);
        setShowCommentMentionDropdown(true);
        setIsLoadingCommentMentions(true);
        setTimeout(() => commentInputRef.current?.focus(), 30);
        try {
            const results = await searchMentionUsers('');
            setCommentMentionUsers(results);
        } finally {
            setIsLoadingCommentMentions(false);
        }
    };

    const selectCommentMentionUser = (user: any) => {
        const inputEl = commentInputRef.current;
        const cursorPos = inputEl?.selectionStart || commentText.length;
        const textBeforeCursor = commentText.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf('@');
        const textAfterCursor = commentText.slice(cursorPos);

        const newText =
            lastAtIndex !== -1
                ? textBeforeCursor.slice(0, lastAtIndex) + `@${user.name} ` + textAfterCursor
                : `${commentText}@${user.name} `;

        setCommentText(newText);
        setCommentTaggedUsers((prev) =>
            prev.some((u) => u.id === user.id) ? prev : [...prev, { id: user.id, name: user.name }]
        );
        setShowCommentMentionDropdown(false);
        setTimeout(() => inputEl?.focus(), 30);
    };

    const handleCommentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!commentText.trim()) return;

        setIsSubmittingComment(true);
        try {
            const activeMentionIds = commentTaggedUsers
                .filter((u) => commentText.includes(`@${u.name}`))
                .map((u) => u.id);

            await addPostComment({
                postId: post.id,
                content: commentText.trim(),
                parentId: replyingTo?.parentId || undefined,
                mentionedUserIds: activeMentionIds,
            });
            setCommentText('');
            setReplyingTo(null);
            setCommentTaggedUsers([]);
            setShowCommentMentionDropdown(false);
            setShowComments(true);
            setShowAllComments(true);
            onPostUpdated();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi gửi bình luận.');
        } finally {
            setIsSubmittingComment(false);
        }
    };

    const handleDelete = async () => {
        if (!(await confirmModal('Bạn có chắc muốn xóa bài viết này?'))) return;
        try {
            await deleteSocialPost(post.id);
            onPostUpdated();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi xóa bài viết.');
        }
    };

    const handlePin = async () => {
        try {
            await pinSocialPost(post.id, !post.isPinned);
            onPostUpdated();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi ghim bài viết.');
        }
    };

    const myReactionEmoji = useMemo(() => {
        if (!currentUserId || !post.reactions) return null;
        const found = post.reactions.find((r: any) => r.userId === currentUserId);
        return found ? found.emoji : null;
    }, [currentUserId, post.reactions]);

    // Category tag badge
    const categoryBadge = useMemo(() => {
        const cat = post.metadata?.category;
        if (cat === 'POLL' || localPoll) {
            return {
                label: 'Bình chọn',
                icon: <BarChart3 className="w-3 h-3" />,
                className: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
            };
        }
        if (cat === 'QUESTION') {
            return {
                label: 'Hỏi đáp / Đề xuất',
                icon: <Lightbulb className="w-3 h-3" />,
                className: 'bg-sky-50 text-sky-700 border-sky-200/80',
            };
        }
        if (cat === 'ANNOUNCEMENT' || post.type === 'SYSTEM_MILESTONE') {
            return {
                label: 'Thông báo',
                icon: <Megaphone className="w-3 h-3" />,
                className: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
            };
        }
        if (cat === 'HONOR' || post.type === 'ACHIEVEMENT_ANNOUNCEMENT') {
            return {
                label: 'Vinh danh',
                icon: <Trophy className="w-3 h-3" />,
                className: 'bg-amber-50 text-amber-800 border-amber-200/80',
            };
        }
        return null;
    }, [post.metadata?.category, post.type, localPoll]);

    // Total unique voters for poll
    const pollStats = useMemo(() => {
        if (!localPoll?.options) return { totalVotes: 0, uniqueVoters: 0 };
        const uniqueSet = new Set<string>();
        let totalVotes = 0;
        localPoll.options.forEach((o: any) => {
            const voters: string[] = Array.isArray(o.voterIds) ? o.voterIds : [];
            totalVotes += voters.length;
            voters.forEach((v) => uniqueSet.add(v));
        });
        return { totalVotes, uniqueVoters: uniqueSet.size };
    }, [localPoll]);

    const totalReactionsCount = useMemo(() => {
        if (!post.reactionCounts) return 0;
        return Object.values(post.reactionCounts).reduce((sum: number, item: any) => sum + (item?.count || 0), 0);
    }, [post.reactionCounts]);

    return (
        <article
            id={`post-${post.id}`}
            className={`rounded-2xl border transition-all duration-300 shadow-2xs hover:shadow-sm ${
                isPostHighlighted
                    ? 'bg-emerald-50/40 border-emerald-400 ring-2 ring-emerald-400/50 shadow-md'
                    : post.isPinned
                    ? 'bg-amber-50/25 border-amber-200/90'
                    : 'bg-white border-slate-200/90'
            }`}
        >
            {/* Pinned Ribbon */}
            {post.isPinned && (
                <div className="flex items-center gap-1.5 px-4 py-2 text-[11px] font-bold text-amber-800 bg-amber-50/80 border-b border-amber-200/60 rounded-t-2xl">
                    <Pin className="w-3 h-3 rotate-45 text-amber-600 fill-amber-500" />
                    <span>Tin ghim nổi bật của công ty</span>
                </div>
            )}

            <div className="p-4 sm:p-5 space-y-3">
                {/* Author & Options Header */}
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <img
                            src={
                                post.author?.avatar ||
                                `https://ui-avatars.com/api/?name=${encodeURIComponent(post.author?.name || 'U')}&background=059669&color=fff&size=80`
                            }
                            alt={post.author?.name || 'User'}
                            onError={(e: any) => {
                                e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(post.author?.name || 'U')}&background=059669&color=fff&size=80`;
                            }}
                            onClick={() => post.author?.id && onViewProfile && onViewProfile(post.author.id)}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-500/40 transition-all"
                        />
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                    onClick={() => post.author?.id && onViewProfile && onViewProfile(post.author.id)}
                                    className="font-bold text-sm text-slate-900 hover:text-emerald-700 cursor-pointer truncate"
                                >
                                    {post.author?.name || 'Thành viên'}
                                </span>
                                {categoryBadge && (
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${categoryBadge.className}`}
                                    >
                                        {categoryBadge.icon}
                                        <span>{categoryBadge.label}</span>
                                    </span>
                                )}
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <span>{post.author?.employeeProfile?.department || post.author?.role || 'Thành viên'}</span>
                                <span>•</span>
                                <span suppressHydrationWarning>
                                    {formatDistanceToNow(new Date(post.createdAt), { addSuffix: true, locale: vi })}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Options Dropdown */}
                    <div ref={menuRef} className="relative shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowOptionsMenu((prev) => !prev)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Tùy chọn bài viết"
                        >
                            <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {showOptionsMenu && (
                            <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-20 text-xs font-medium">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowOptionsMenu(false);
                                        handleCopyPostLink();
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                                >
                                    <Link2 className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Sao chép liên kết</span>
                                </button>
                                {(isAdmin || isAuthor) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowOptionsMenu(false);
                                            setEditText(post.content || '');
                                            setIsEditing(true);
                                        }}
                                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                                        <span>Chỉnh sửa bài viết</span>
                                    </button>
                                )}
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowOptionsMenu(false);
                                            handlePin();
                                        }}
                                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                                    >
                                        <Pin className="w-3.5 h-3.5 text-amber-500" />
                                        <span>{post.isPinned ? 'Bỏ ghim bài viết' : 'Ghim lên đầu bảng tin'}</span>
                                    </button>
                                )}
                                {(isAdmin || isAuthor) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowOptionsMenu(false);
                                            handleDelete();
                                        }}
                                        className="w-full px-3 py-2 text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Xóa bài viết</span>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Team Honor Banner */}
                {post.group && (
                    <div
                        className="p-2.5 rounded-xl border flex items-center gap-2.5 text-xs"
                        style={{
                            backgroundColor: `${post.group.color || '#059669'}10`,
                            borderColor: `${post.group.color || '#059669'}35`,
                        }}
                    >
                        <div className="text-lg shrink-0">{post.group.avatar || '🛡️'}</div>
                        <div className="min-w-0">
                            <div className="font-bold text-slate-900">Đội nhóm: {post.group.name}</div>
                            {post.group.slogan && (
                                <div className="text-[11px] text-slate-500 italic truncate">&ldquo;{post.group.slogan}&rdquo;</div>
                            )}
                        </div>
                    </div>
                )}

                {/* Honorary Badge */}
                {post.metadata?.badge && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <span>{post.metadata.badge}</span>
                    </div>
                )}

                {/* Post Content OR Inline Editor */}
                {isEditing ? (
                    <div className="space-y-2">
                        <textarea
                            rows={3}
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="w-full p-3 rounded-xl bg-slate-50 border border-emerald-300 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsEditing(false)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveEdit}
                                disabled={isSavingEdit || !editText.trim()}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isSavingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    post.content && (
                        <div className="text-[13.5px] sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {renderFormattedContent(post.content, post.mentions)}
                        </div>
                    )
                )}

                {/* Rich Link Preview Card (External OG or Internal ERP Link) */}
                {!isEditing && resolvedLinkPreview && (
                    <div className="pt-0.5">
                        <LinkPreviewCard preview={resolvedLinkPreview} />
                    </div>
                )}

                {/* Interactive Live Poll Widget */}
                {localPoll && Array.isArray(localPoll.options) && localPoll.options.length > 0 && (
                    <div className="rounded-xl bg-slate-50/90 border border-slate-200/90 p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5">
                                <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
                                <span>{localPoll.question}</span>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                                {localPoll.allowMultiple ? 'Chọn nhiều' : 'Chọn 1'}
                            </span>
                        </div>

                        <div className="space-y-2">
                            {localPoll.options.map((opt: any) => {
                                const voters: string[] = Array.isArray(opt.voterIds) ? opt.voterIds : [];
                                const votedByMe = Boolean(currentUserId && voters.includes(currentUserId));
                                const pct =
                                    pollStats.totalVotes > 0
                                        ? Math.round((voters.length / pollStats.totalVotes) * 100)
                                        : 0;

                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        disabled={isVoting}
                                        onClick={() => handleVotePoll(opt.id)}
                                        className={`w-full relative overflow-hidden rounded-xl border text-left px-3 py-2.5 transition-all cursor-pointer ${
                                            votedByMe
                                                ? 'border-indigo-400 bg-white ring-1 ring-indigo-500/20'
                                                : 'border-slate-200 bg-white hover:border-indigo-300'
                                        }`}
                                    >
                                        <div
                                            className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                                votedByMe ? 'bg-indigo-100/80' : 'bg-slate-100/90'
                                            }`}
                                            style={{ width: `${pct}%` }}
                                        />
                                        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <CheckCircle2
                                                    className={`w-4 h-4 shrink-0 ${
                                                        votedByMe ? 'text-indigo-600 fill-indigo-50' : 'text-slate-300'
                                                    }`}
                                                />
                                                <span
                                                    className={`font-semibold truncate ${
                                                        votedByMe ? 'text-indigo-950' : 'text-slate-800'
                                                    }`}
                                                >
                                                    {opt.text}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                                                <span className="font-bold text-slate-700">{pct}%</span>
                                                <span className="text-slate-400">({voters.length})</span>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="text-[11px] text-slate-400 font-medium pt-0.5">
                            {pollStats.uniqueVoters > 0
                                ? `${pollStats.uniqueVoters} người đã tham gia bình chọn • Bấm vào đáp án để thay đổi`
                                : 'Hãy là người đầu tiên bình chọn!'}
                        </div>
                    </div>
                )}

                {/* Modern Responsive Photo Grid */}
                {postImages.length > 0 && (
                    <div className="pt-0.5">
                        {postImages.length === 1 ? (
                            <div
                                onClick={() => setLightboxIndex(0)}
                                className="relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 cursor-pointer group max-h-[420px] flex items-center justify-center"
                            >
                                <img
                                    src={postImages[0]}
                                    alt="Hình ảnh bài viết"
                                    className="w-full max-h-[420px] object-cover group-hover:scale-[1.01] transition-transform duration-300"
                                />
                                <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-2.5 right-2.5 bg-black/60 text-white px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1">
                                    <ZoomIn className="w-3.5 h-3.5" /> Phóng to
                                </span>
                            </div>
                        ) : (
                            <div
                                className={`grid gap-1.5 ${
                                    postImages.length === 2 ? 'grid-cols-2' : 'grid-cols-2'
                                }`}
                            >
                                {postImages.slice(0, 4).map((img: string, idx: number) => {
                                    const extraCount = postImages.length - 4;
                                    const showMoreOverlay = idx === 3 && extraCount > 0;
                                    const isHeroOfThree = postImages.length === 3 && idx === 0;

                                    return (
                                        <div
                                            key={idx}
                                            onClick={() => setLightboxIndex(idx)}
                                            className={`relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 cursor-pointer group ${
                                                isHeroOfThree ? 'col-span-2 h-60' : 'h-44 sm:h-52'
                                            }`}
                                        >
                                            <img
                                                src={img}
                                                alt={`Hình ${idx + 1}`}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                            {showMoreOverlay && (
                                                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] flex flex-col items-center justify-center text-white font-bold">
                                                    <span className="text-xl leading-none">+{extraCount}</span>
                                                    <span className="text-[11px] opacity-90 mt-1">ảnh khác</span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Reaction Summary & Comment Count Row */}
                {(totalReactionsCount > 0 || post.commentsCount > 0) && (
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                        <div className="flex items-center gap-1 flex-wrap">
                            {post.reactionCounts &&
                                Object.entries(post.reactionCounts).map(([emoji, data]: any) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => handleReaction(emoji as ReactionEmoji)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-[11px] font-semibold transition-colors cursor-pointer"
                                        title={(data?.users || []).map((u: any) => u.name).join(', ')}
                                    >
                                        <span>{EMOJI_MAP[emoji as ReactionEmoji]?.icon || '❤️'}</span>
                                        <span className="text-slate-700">{data?.count || 0}</span>
                                    </button>
                                ))}
                        </div>

                        {post.commentsCount > 0 && (
                            <button
                                type="button"
                                onClick={() => setShowComments((prev) => !prev)}
                                className="hover:underline text-[11px] text-slate-500 font-semibold cursor-pointer"
                            >
                                {post.commentsCount} bình luận
                            </button>
                        )}
                    </div>
                )}

                {/* Action Bar */}
                <div className="flex items-center gap-1 pt-2 border-t border-slate-100 relative">
                    {/* Reactions Picker Flyout */}
                    {showReactionPicker && (
                        <div
                            onMouseLeave={() => setShowReactionPicker(false)}
                            className="absolute bottom-full left-0 mb-1.5 p-1 bg-white rounded-full shadow-xl border border-slate-200 flex items-center gap-0.5 z-30"
                        >
                            {(Object.keys(EMOJI_MAP) as ReactionEmoji[]).map((emoji) => (
                                <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => handleReaction(emoji)}
                                    className="w-8 h-8 text-lg hover:scale-125 transition-transform flex items-center justify-center rounded-full hover:bg-slate-100 cursor-pointer"
                                    title={EMOJI_MAP[emoji].label}
                                >
                                    {EMOJI_MAP[emoji].icon}
                                </button>
                            ))}
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={() => handleReaction(myReactionEmoji || 'HEART')}
                        onMouseEnter={() => setShowReactionPicker(true)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            myReactionEmoji
                                ? 'bg-rose-50 text-rose-600'
                                : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                        {myReactionEmoji ? (
                            <span>{EMOJI_MAP[myReactionEmoji as ReactionEmoji]?.icon || '❤️'}</span>
                        ) : (
                            <Heart className="w-4 h-4 text-slate-400" />
                        )}
                        <span>{myReactionEmoji ? EMOJI_MAP[myReactionEmoji as ReactionEmoji]?.label : 'Cổ vũ'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setShowComments(true);
                            setTimeout(() => commentInputRef.current?.focus(), 50);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        <MessageCircle className="w-4 h-4 text-slate-400" />
                        <span>Bình luận</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleCopyPostLink}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Sao chép link bài viết để gửi đồng nghiệp"
                    >
                        <Link2 className="w-3.5 h-3.5 text-slate-400" />
                        <span className="hidden sm:inline">Chia sẻ</span>
                    </button>
                </div>

                {/* Comments Thread Section */}
                {showComments && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-3">
                        {rootComments.length > 2 && !showAllComments && (
                            <button
                                type="button"
                                onClick={() => setShowAllComments(true)}
                                className="text-[11px] font-bold text-slate-500 hover:text-emerald-700 cursor-pointer"
                            >
                                Xem thêm {rootComments.length - 2} bình luận trước...
                            </button>
                        )}

                        {visibleRootComments.length > 0 && (
                            <div className="space-y-2.5">
                                {visibleRootComments.map((comment: any) => {
                                    const replies = repliesMap[comment.id] || [];
                                    return (
                                        <div key={comment.id} id={`comment-${comment.id}`} className="space-y-2">
                                            {/* Root Comment */}
                                            <div className="flex items-start gap-2 text-xs">
                                                <img
                                                    src={
                                                        comment.author?.avatar ||
                                                        `https://ui-avatars.com/api/?name=${encodeURIComponent(comment.author?.name || 'U')}&background=059669&color=fff&size=64`
                                                    }
                                                    alt={comment.author?.name || 'User'}
                                                    onClick={() =>
                                                        comment.author?.id && onViewProfile && onViewProfile(comment.author.id)
                                                    }
                                                    className="w-7 h-7 rounded-full object-cover shrink-0 cursor-pointer mt-0.5"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <div
                                                        className={`rounded-2xl px-3 py-2 border inline-block max-w-full transition-all duration-300 ${
                                                            highlightedCommentId === comment.id
                                                                ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/40'
                                                                : 'bg-slate-50 border-slate-200/70'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                onClick={() =>
                                                                    comment.author?.id &&
                                                                    onViewProfile &&
                                                                    onViewProfile(comment.author.id)
                                                                }
                                                                className="font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                                                            >
                                                                {comment.author?.name || 'Đồng nghiệp'}
                                                            </span>
                                                            <span className="text-[10px] text-slate-400" suppressHydrationWarning>
                                                                {formatDistanceToNow(new Date(comment.createdAt), {
                                                                    addSuffix: true,
                                                                    locale: vi,
                                                                })}
                                                            </span>
                                                        </div>
                                                        <p className="text-slate-700 mt-0.5 mb-0 whitespace-pre-wrap leading-relaxed">
                                                            {renderFormattedContent(comment.content, comment.mentions)}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-3 mt-1 pl-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleReplyToComment(comment)}
                                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 cursor-pointer"
                                                        >
                                                            <CornerDownRight className="w-3 h-3" />
                                                            <span>Trả lời</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Nested Replies */}
                                            {replies.length > 0 && (
                                                <div className="ml-8 pl-3 border-l-2 border-slate-200 space-y-2">
                                                    {replies.map((reply: any) => (
                                                        <div
                                                            key={reply.id}
                                                            id={`comment-${reply.id}`}
                                                            className="flex items-start gap-2 text-xs"
                                                        >
                                                            <img
                                                                src={
                                                                    reply.author?.avatar ||
                                                                    `https://ui-avatars.com/api/?name=${encodeURIComponent(reply.author?.name || 'U')}&background=059669&color=fff&size=64`
                                                                }
                                                                alt={reply.author?.name || 'User'}
                                                                onClick={() =>
                                                                    reply.author?.id &&
                                                                    onViewProfile &&
                                                                    onViewProfile(reply.author.id)
                                                                }
                                                                className="w-6 h-6 rounded-full object-cover shrink-0 cursor-pointer mt-0.5"
                                                            />
                                                            <div className="flex-1 min-w-0">
                                                                <div
                                                                    className={`rounded-2xl px-3 py-2 border inline-block max-w-full transition-all duration-300 ${
                                                                        highlightedCommentId === reply.id
                                                                            ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/40'
                                                                            : 'bg-slate-50 border-slate-200/70'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2">
                                                                        <span
                                                                            onClick={() =>
                                                                                reply.author?.id &&
                                                                                onViewProfile &&
                                                                                onViewProfile(reply.author.id)
                                                                            }
                                                                            className="font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                                                                        >
                                                                            {reply.author?.name || 'Đồng nghiệp'}
                                                                        </span>
                                                                        <span
                                                                            className="text-[10px] text-slate-400"
                                                                            suppressHydrationWarning
                                                                        >
                                                                            {formatDistanceToNow(new Date(reply.createdAt), {
                                                                                addSuffix: true,
                                                                                locale: vi,
                                                                            })}
                                                                        </span>
                                                                    </div>
                                                                    <p className="text-slate-700 mt-0.5 mb-0 whitespace-pre-wrap leading-relaxed">
                                                                        {renderFormattedContent(reply.content, reply.mentions)}
                                                                    </p>
                                                                </div>
                                                                <div className="flex items-center gap-3 mt-1 pl-2">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleReplyToComment(reply)}
                                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 cursor-pointer"
                                                                    >
                                                                        <CornerDownRight className="w-3 h-3" />
                                                                        <span>Trả lời</span>
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Replying Banner */}
                        {replyingTo && (
                            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px]">
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                                    <CornerDownRight className="w-3.5 h-3.5 text-emerald-600" />
                                    Đang trả lời <strong>@{replyingTo.authorName}</strong>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setReplyingTo(null)}
                                    className="text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                                >
                                    Hủy
                                </button>
                            </div>
                        )}

                        {/* Comment Input Form */}
                        <form onSubmit={handleCommentSubmit} className="relative flex items-center gap-2">
                            <div className="relative flex-1">
                                <input
                                    ref={commentInputRef}
                                    type="text"
                                    value={commentText}
                                    onChange={handleCommentInputChange}
                                    placeholder="Viết bình luận trao đổi... (Gõ @ để tag đồng nghiệp)"
                                    className="w-full pl-3.5 pr-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
                                />
                                <button
                                    type="button"
                                    onClick={triggerCommentMentionDropdown}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-600 cursor-pointer"
                                    title="Tag đồng nghiệp"
                                >
                                    <AtSign className="w-3.5 h-3.5" />
                                </button>

                                {showCommentMentionDropdown && (
                                    <div className="absolute left-0 bottom-full mb-1 w-64 max-h-48 overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200 z-30 p-1">
                                        {isLoadingCommentMentions ? (
                                            <div className="text-center py-2 text-xs text-slate-400">Đang tìm...</div>
                                        ) : commentMentionUsers.length > 0 ? (
                                            commentMentionUsers.map((u) => (
                                                <button
                                                    key={u.id}
                                                    type="button"
                                                    onClick={() => selectCommentMentionUser(u)}
                                                    className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-emerald-50 text-left cursor-pointer"
                                                >
                                                    <img
                                                        src={
                                                            u.avatar ||
                                                            `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'U')}&background=059669&color=fff&size=48`
                                                        }
                                                        alt={u.name}
                                                        className="w-6 h-6 rounded-full object-cover"
                                                    />
                                                    <span className="text-xs font-semibold text-slate-800 truncate">
                                                        {u.name}
                                                    </span>
                                                </button>
                                            ))
                                        ) : (
                                            <div className="text-center py-2 text-xs text-slate-400">Không có kết quả</div>
                                        )}
                                    </div>
                                )}
                            </div>
                            <button
                                type="submit"
                                disabled={isSubmittingComment || !commentText.trim()}
                                className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                            >
                                <Send className="w-3.5 h-3.5" />
                            </button>
                        </form>
                    </div>
                )}
            </div>

            {/* Lightbox Carousel */}
            {lightboxIndex !== null && postImages[lightboxIndex] && (
                <div
                    onClick={() => setLightboxIndex(null)}
                    onTouchStart={(e) => {
                        touchStartXRef.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(e) => {
                        if (touchStartXRef.current === null || postImages.length <= 1) return;
                        const diff = touchStartXRef.current - (e.changedTouches[0]?.clientX ?? touchStartXRef.current);
                        if (Math.abs(diff) > 40) {
                            if (diff > 0) handleNextImage();
                            else handlePrevImage();
                        }
                        touchStartXRef.current = null;
                    }}
                    className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
                >
                    <button
                        type="button"
                        onClick={() => setLightboxIndex(null)}
                        className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative flex items-center justify-center max-w-[92vw] max-h-[84vh]"
                    >
                        {postImages.length > 1 && (
                            <button
                                type="button"
                                onClick={handlePrevImage}
                                className="absolute left-2 sm:-left-12 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer z-10"
                            >
                                <ChevronLeft className="w-6 h-6" />
                            </button>
                        )}
                        <img
                            src={postImages[lightboxIndex]}
                            alt="Xem ảnh"
                            className="max-w-full max-h-[82vh] rounded-2xl shadow-2xl object-contain"
                        />
                        {postImages.length > 1 && (
                            <button
                                type="button"
                                onClick={handleNextImage}
                                className="absolute right-2 sm:-right-12 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer z-10"
                            >
                                <ChevronRight className="w-6 h-6" />
                            </button>
                        )}
                    </div>
                    {postImages.length > 1 && (
                        <div className="mt-3 text-xs font-semibold text-white/80">
                            {lightboxIndex + 1} / {postImages.length}
                        </div>
                    )}
                </div>
            )}
        </article>
    );
}
