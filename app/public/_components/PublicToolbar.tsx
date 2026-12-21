'use client';

import React from 'react';
import { PenTool, FileText } from 'lucide-react';
import { PrintButton } from '@/app/components/ui/PrintButton';
import PublicShareButton from '@/app/components/ui/PublicShareButton';

export type StatusTone = 'emerald' | 'blue' | 'teal' | 'indigo' | 'amber' | 'rose' | 'slate';

const STATUS_PILL_MAP: Record<StatusTone, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/90',
    blue: 'bg-sky-50 text-sky-700 border-sky-200/90',
    teal: 'bg-teal-50 text-teal-700 border-teal-200/90',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/90',
    amber: 'bg-amber-50 text-amber-700 border-amber-200/90',
    rose: 'bg-rose-50 text-rose-700 border-rose-200/90',
    slate: 'bg-slate-100 text-slate-600 border-slate-200/90',
};

const STATUS_DOT_MAP: Record<StatusTone, string> = {
    emerald: 'bg-emerald-500',
    blue: 'bg-sky-500',
    teal: 'bg-teal-500',
    indigo: 'bg-indigo-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    slate: 'bg-slate-400',
};

interface PublicToolbarProps {
    companyLogo?: string | null;
    companyName?: string;
    docTypeLabel: string;
    code: string;
    statusLabel: string;
    statusTone?: StatusTone;
    extraBadge?: string;
    extraBadgeTone?: StatusTone;
    isStaff?: boolean;
    shareTitle?: string;
    allowRevoke?: boolean;
    printLabel?: string;
    pdfFilename?: string;
    orientation?: 'portrait' | 'landscape';
    showSignShortcut?: boolean;
    signSectionId?: string;
    wide?: boolean;
}

export function PublicToolbar({
    companyLogo,
    companyName,
    docTypeLabel,
    code,
    statusLabel,
    statusTone = 'emerald',
    extraBadge,
    extraBadgeTone = 'slate',
    isStaff = false,
    shareTitle,
    allowRevoke = true,
    printLabel = 'In A4',
    pdfFilename,
    orientation = 'portrait',
    showSignShortcut = false,
    signSectionId = 'public-signature-section',
    wide = false,
}: PublicToolbarProps) {
    const maxWidthClass = orientation === 'landscape' || wide
        ? 'max-w-[1220px] 2k:max-w-[1360px] 4k:max-w-[1480px]'
        : 'max-w-[900px] 2k:max-w-[1040px] 4k:max-w-[1160px]';

    const handleScrollToSign = () => {
        const el = document.getElementById(signSectionId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    // Guard against duplicate text between statusLabel and extraBadge
    const showExtraBadge =
        Boolean(extraBadge) &&
        extraBadge!.trim().toLowerCase() !== statusLabel.trim().toLowerCase();

    return (
        <div className="no-print sticky top-0 z-30 w-full bg-white/90 backdrop-blur-md border-b border-slate-200/80">
            <div className={`w-full ${maxWidthClass} mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3`}>
                {/* Left: Clean Brand Wordmark + Doc Identity */}
                <div className="flex items-center gap-3 min-w-0">
                    {companyLogo ? (
                        <img
                            src={companyLogo}
                            alt={companyName || 'Logo'}
                            className="block h-5 sm:h-6 max-w-[78px] sm:max-w-[96px] object-contain shrink-0"
                        />
                    ) : (
                        <div className="hidden sm:flex items-center justify-center h-7 w-7 rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
                            <FileText size={15} />
                        </div>
                    )}

                    <div className="hidden sm:block h-4 w-px bg-slate-200 shrink-0" />

                    <div className="min-w-0 flex items-center gap-2 overflow-hidden">
                        <span className="text-[13px] font-semibold text-slate-900 shrink-0">
                            {docTypeLabel}
                        </span>
                        <span className="text-[12px] font-medium text-slate-500 truncate tabular-nums">
                            #{code}
                        </span>
                        <span
                            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border shrink-0 ${STATUS_PILL_MAP[statusTone]}`}
                        >
                            <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_MAP[statusTone]}`} />
                            {statusLabel}
                        </span>
                        {showExtraBadge && (
                            <span
                                className={`hidden xl:inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-medium border shrink-0 ${STATUS_PILL_MAP[extraBadgeTone]}`}
                            >
                                {extraBadge}
                            </span>
                        )}
                    </div>
                </div>

                {/* Right: Clean Actions */}
                <div className="flex items-center gap-2 shrink-0">
                    {isStaff && (
                        <PublicShareButton
                            title={shareTitle || `${docTypeLabel} #${code}`}
                            allowRevoke={allowRevoke}
                        />
                    )}

                    {showSignShortcut && (
                        <button
                            type="button"
                            onClick={handleScrollToSign}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/90 transition-colors cursor-pointer"
                            title="Cuộn xuống khu vực ký xác nhận"
                        >
                            <PenTool size={13} />
                            <span className="hidden sm:inline">Ký xác nhận</span>
                        </button>
                    )}

                    <PrintButton
                        label={printLabel}
                        inline={true}
                        orientation={orientation}
                        filename={pdfFilename || `${docTypeLabel}_${code}`}
                    />
                </div>
            </div>
        </div>
    );
}
