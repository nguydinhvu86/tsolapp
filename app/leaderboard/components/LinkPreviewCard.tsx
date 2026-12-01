'use client';

import React, { useState } from 'react';
import { ExternalLink, Globe, Link2, Sparkles, X } from 'lucide-react';
import type { LinkPreviewData } from '@/lib/link-preview';

interface LinkPreviewCardProps {
    preview: LinkPreviewData;
    compact?: boolean;
    onDismiss?: () => void;
}

export function LinkPreviewCard({ preview, compact = false, onDismiss }: LinkPreviewCardProps) {
    const [imgFailed, setImgFailed] = useState(false);

    if (!preview || !preview.url) return null;

    const hasImage = Boolean(preview.image && !imgFailed);
    const isInternal = Boolean(preview.isInternal);

    const cardInner = compact ? (
        <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-slate-50/90 hover:bg-slate-100/70 transition-colors">
            {hasImage ? (
                <div className="w-24 sm:w-28 shrink-0 bg-slate-200 overflow-hidden">
                    <img
                        src={preview.image!}
                        alt={preview.title}
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-cover"
                    />
                </div>
            ) : (
                <div className="w-16 shrink-0 bg-gradient-to-br from-emerald-50 to-teal-100/70 flex items-center justify-center border-r border-slate-200/80">
                    {isInternal ? (
                        <Sparkles className="w-5 h-5 text-emerald-600" />
                    ) : (
                        <Globe className="w-5 h-5 text-blue-600" />
                    )}
                </div>
            )}
            <div className="flex-1 min-w-0 p-2.5 pr-8">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {preview.badge && (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 normal-case">
                            {preview.badge}
                        </span>
                    )}
                    <span className="truncate">{preview.siteName || preview.domain}</span>
                </div>
                <div className="font-bold text-xs text-slate-900 line-clamp-1 mt-0.5">
                    {preview.title}
                </div>
                {preview.description && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 mb-0 leading-snug">
                        {preview.description}
                    </p>
                )}
            </div>
        </div>
    ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white hover:border-slate-300 shadow-2xs transition-all group">
            {hasImage && (
                <div className="w-full max-h-72 bg-slate-100 overflow-hidden border-b border-slate-200/80">
                    <img
                        src={preview.image!}
                        alt={preview.title}
                        onError={() => setImgFailed(true)}
                        className="w-full max-h-72 object-cover group-hover:scale-[1.015] transition-transform duration-300"
                    />
                </div>
            )}
            <div className="p-3.5 bg-slate-50/80 group-hover:bg-slate-100/70 transition-colors flex items-start gap-3">
                {!hasImage && (
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-100/80 border border-emerald-200/70 flex items-center justify-center shrink-0 mt-0.5">
                        {isInternal ? (
                            <Link2 className="w-5 h-5 text-emerald-600" />
                        ) : (
                            <Globe className="w-5 h-5 text-blue-600" />
                        )}
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {preview.badge && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 normal-case shrink-0">
                                    {preview.badge}
                                </span>
                            )}
                            <span className="truncate">{preview.siteName || preview.domain}</span>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" />
                    </div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-2 mt-1 leading-snug">
                        {preview.title}
                    </div>
                    {preview.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1 mb-0 leading-relaxed">
                            {preview.description}
                        </p>
                    )}
                    <div className="text-[10px] text-slate-400 font-mono truncate mt-1.5">
                        {preview.domain}
                    </div>
                </div>
            </div>
        </div>
    );

    if (onDismiss) {
        return (
            <div className="relative">
                <a
                    href={preview.url}
                    target={isInternal ? undefined : '_blank'}
                    rel={isInternal ? undefined : 'noopener noreferrer'}
                    className="block no-underline"
                >
                    {cardInner}
                </a>
                <button
                    type="button"
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onDismiss();
                    }}
                    className="absolute top-2 right-2 p-1 rounded-full bg-white/90 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 shadow-2xs transition-colors cursor-pointer z-10"
                    title="Ẩn thẻ xem trước liên kết"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>
        );
    }

    return (
        <a
            href={preview.url}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            className="block no-underline"
        >
            {cardInner}
        </a>
    );
}
