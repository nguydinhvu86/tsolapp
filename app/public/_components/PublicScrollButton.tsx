'use client';

import React from 'react';
import { PenTool, ArrowRight } from 'lucide-react';

export function PublicScrollButton({
    targetId,
    label,
    className = '',
    style,
}: {
    targetId: string;
    label: string;
    className?: string;
    style?: React.CSSProperties;
}) {
    const handleClick = () => {
        const el = document.getElementById(targetId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    return (
        <button
            type="button"
            onClick={handleClick}
            style={style}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer active:scale-[0.98] ${className}`}
        >
            <PenTool size={14} />
            <span>{label}</span>
            <ArrowRight size={14} className="opacity-85" />
        </button>
    );
}
