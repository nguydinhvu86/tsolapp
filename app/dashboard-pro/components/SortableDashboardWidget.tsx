'use client';

import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ArrowUp, ArrowDown, EyeOff } from 'lucide-react';
import { DashboardTheme, DashboardWidgetId } from '../types';

interface SortableDashboardWidgetProps {
    id: DashboardWidgetId;
    title: string;
    isCustomizing: boolean;
    canMoveUp: boolean;
    canMoveDown: boolean;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onHide: () => void;
    theme: DashboardTheme;
    children: React.ReactNode;
}

export function SortableDashboardWidget({
    id,
    title,
    isCustomizing,
    canMoveUp,
    canMoveDown,
    onMoveUp,
    onMoveDown,
    onHide,
    theme,
    children,
}: SortableDashboardWidgetProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id, disabled: !isCustomizing });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 40 : undefined,
        opacity: isDragging ? 0.88 : 1,
    };

    const barTone =
        theme === 'cyber'
            ? 'bg-slate-900/90 border-cyan-400/40 text-cyan-200'
            : 'bg-white/95 border-emerald-400/50 text-slate-800 shadow-sm';

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`relative rounded-[22px] transition-all ${
                isCustomizing
                    ? isDragging
                        ? 'ring-2 ring-cyan-400 shadow-2xl scale-[1.005]'
                        : 'ring-1 ring-dashed ring-cyan-400/50 p-1.5 sm:p-2 bg-cyan-500/[0.03]'
                    : ''
            }`}
        >
            {isCustomizing && (
                <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl border text-xs font-bold ${barTone}`}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        <button
                            type="button"
                            {...attributes}
                            {...listeners}
                            className="p-1 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 cursor-grab active:cursor-grabbing touch-none shrink-0"
                            title="Kéo thả để thay đổi vị trí khung"
                            aria-label={`Kéo thả khung ${title}`}
                        >
                            <GripVertical size={15} />
                        </button>
                        <span className="truncate">{title}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={onMoveUp}
                            disabled={!canMoveUp}
                            className="p-1.5 rounded-lg border border-slate-500/25 hover:border-cyan-400/60 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Di chuyển lên"
                            aria-label={`Đưa ${title} lên trên`}
                        >
                            <ArrowUp size={13} />
                        </button>
                        <button
                            type="button"
                            onClick={onMoveDown}
                            disabled={!canMoveDown}
                            className="p-1.5 rounded-lg border border-slate-500/25 hover:border-cyan-400/60 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            title="Di chuyển xuống"
                            aria-label={`Đưa ${title} xuống dưới`}
                        >
                            <ArrowDown size={13} />
                        </button>
                        <button
                            type="button"
                            onClick={onHide}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-400/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-[11px] font-bold cursor-pointer ml-1"
                            title="Ẩn khung này khỏi bố cục cá nhân"
                        >
                            <EyeOff size={12} />
                            <span className="hidden sm:inline">Ẩn</span>
                        </button>
                    </div>
                </div>
            )}

            {children}
        </div>
    );
}
