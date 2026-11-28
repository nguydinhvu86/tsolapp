'use client';

import React from 'react';
import { BarChart3 } from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';

/**
 * Formats large VND amounts compactly for chart axis ticks and inline bar labels.
 */
export function formatCompactVND(val: number): string {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1_000_000_000) {
        const num = abs / 1_000_000_000;
        return `${sign}${Number.isInteger(num) ? num : num.toFixed(1)} Tỷ`;
    }
    if (abs >= 1_000_000) {
        const num = abs / 1_000_000;
        return `${sign}${num >= 10 || Number.isInteger(num) ? Math.round(num) : num.toFixed(1)} Tr`;
    }
    if (abs >= 1_000) {
        return `${sign}${Math.round(abs / 1_000)} K`;
    }
    return `${val}`;
}

export interface TooltipMetricRow {
    label: string;
    value: string;
    color?: string;
    highlight?: boolean;
    subtext?: string;
}

interface ChartTooltipCardProps {
    title: string;
    subtitle?: string;
    rows: TooltipMetricRow[];
    footer?: React.ReactNode;
}

/**
 * Reusable glassmorphic Recharts tooltip panel with crisp alignment and tabular numerals.
 */
export function ChartTooltipCard({ title, subtitle, rows, footer }: ChartTooltipCardProps) {
    return (
        <div className="bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] px-3.5 py-2.5 min-w-[205px] max-w-[290px] font-sans">
            <div className="pb-1.5 mb-1.5 border-b border-slate-100">
                <div className="text-xs font-bold text-slate-900 leading-snug">{title}</div>
                {subtitle && (
                    <div className="text-[10.5px] font-medium text-slate-500 mt-0.5 leading-snug">{subtitle}</div>
                )}
            </div>
            <div className="space-y-1.5">
                {rows.map((r, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 text-[11.5px]">
                        <span className="flex items-center gap-1.5 text-slate-600 font-medium min-w-0">
                            {r.color && (
                                <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: r.color }}
                                />
                            )}
                            <span className="truncate">{r.label}</span>
                        </span>
                        <span
                            className={`font-mono tabular-nums shrink-0 ${
                                r.highlight ? 'font-extrabold text-slate-950' : 'font-bold text-slate-800'
                            }`}
                        >
                            {r.value}
                        </span>
                    </div>
                ))}
            </div>
            {footer && (
                <div className="pt-1.5 mt-1.5 border-t border-slate-100 text-[11px] font-semibold">
                    {footer}
                </div>
            )}
        </div>
    );
}

interface ChartEmptyStateProps {
    icon?: React.ReactNode;
    title: string;
    description?: string;
}

export function ChartEmptyState({ icon, title, description }: ChartEmptyStateProps) {
    return (
        <div className="flex-1 flex flex-col items-center justify-center py-12 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-400 mb-2.5">
                {icon || <BarChart3 size={20} />}
            </div>
            <span className="text-xs font-bold text-slate-700">{title}</span>
            {description && (
                <span className="text-[11px] text-slate-400 mt-1 max-w-xs leading-relaxed">{description}</span>
            )}
        </div>
    );
}

export function formatMoneyTooltip(val: unknown): string {
    return formatMoney(Number(val) || 0);
}
