'use client'

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState } from 'react';
import { Share2, Check, RefreshCw } from 'lucide-react';
import { getSignedPublicLink, revokeAndRegeneratePublicLink } from '@/app/actions/public-links';
import { copyTextWithFallback } from '@/lib/copy-public-link';

export default function PublicShareButton({
    title,
    allowRevoke = false,
}: {
    title?: string;
    allowRevoke?: boolean;
}) {
    const [copied, setCopied] = useState(false);
    const [revoking, setRevoking] = useState(false);

    const handleShare = async () => {
        let url = window.location.href;
        try {
            const parsed = new URL(url);
            if (parsed.pathname.startsWith('/public/')) {
                const parts = parsed.pathname.split('/').filter(Boolean);
                const docId = parts[parts.length - 1];
                if (docId) {
                    const signedPath = await getSignedPublicLink(
                        parsed.pathname,
                        docId,
                        parts.slice(1, -1).join('_').toUpperCase() || 'DOC'
                    );
                    url = `${parsed.origin}${signedPath}`;
                }
            }
        } catch {
            // Fall back to current URL if caller lacks staff session
        }

        if (navigator.share) {
            try {
                await navigator.share({
                    title: title || 'Chứng từ trực tuyến',
                    url,
                });
                return;
            } catch {
                // fallback to clipboard
            }
        }

        const copiedOk = await copyTextWithFallback(url);
        if (copiedOk) {
            setCopied(true);
            toast.success('Đã sao chép liên kết bảo mật (hiệu lực 30 ngày)');
            setTimeout(() => setCopied(false), 2500);
        } else {
            toast.info(`Liên kết: ${url}`);
        }
    };

    const handleRevoke = async () => {
        try {
            setRevoking(true);
            const parsed = new URL(window.location.href);
            const parts = parsed.pathname.split('/').filter(Boolean);
            const docId = parts[parts.length - 1];
            if (!docId) return;
            const signedPath = await revokeAndRegeneratePublicLink(
                parsed.pathname,
                docId,
                parts.slice(1, -1).join('_').toUpperCase() || 'DOC'
            );
            const fullUrl = `${parsed.origin}${signedPath}`;
            await copyTextWithFallback(fullUrl);
            toast.success('Đã thu hồi toàn bộ link cũ và sao chép link bảo mật mới!');
        } catch (err: any) {
            toast.error(err?.message || 'Không thể thu hồi liên kết');
        } finally {
            setRevoking(false);
        }
    };

    return (
        <div className="inline-flex items-center gap-1.5">
            <button
                type="button"
                onClick={handleShare}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
                    copied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
                title="Sao chép liên kết bảo mật gửi cho khách hàng"
            >
                {copied ? (
                    <>
                        <Check size={14} strokeWidth={2.5} />
                        <span>Đã sao chép link!</span>
                    </>
                ) : (
                    <>
                        <Share2 size={14} />
                        <span>Gửi link khách hàng</span>
                    </>
                )}
            </button>
            {allowRevoke && (
                <button
                    type="button"
                    onClick={handleRevoke}
                    disabled={revoking}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-all cursor-pointer disabled:opacity-60"
                    title="Vô hiệu hóa tất cả link đã gửi trước đó và tạo link mới"
                >
                    <RefreshCw size={13} className={revoking ? 'animate-spin' : ''} />
                    <span className="hidden sm:inline">Thu hồi link cũ</span>
                </button>
            )}
        </div>
    );
}
