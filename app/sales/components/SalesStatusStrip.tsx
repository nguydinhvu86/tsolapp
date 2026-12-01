'use client';

import React from 'react';

export function formatCompactVnd(value: number): string {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) {
        const v = value / 1_000_000_000;
        return `${v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)} Tỷ`;
    }
    if (abs >= 1_000_000) {
        const v = value / 1_000_000;
        return `${v >= 100 || v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)} Tr`;
    }
    if (abs >= 1_000) {
        return `${Math.round(value / 1_000)}k`;
    }
    return `${Math.round(value)} đ`;
}

export interface SalesStatusTabItem {
    id: string;
    label: string;
    count: number;
    amount?: number;
    dotColor: string; // Tailwind bg-* class or hex
    activeClass?: string;
    alert?: boolean;
}

interface SalesStatusStripProps {
    tabs: SalesStatusTabItem[];
    activeId: string;
    onChange: (id: string) => void;
    rightSlot?: React.ReactNode;
}

export function SalesStatusStrip({
    tabs,
    activeId,
    onChange,
    rightSlot,
}: SalesStatusStripProps) {
    return (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs px-2 py-1.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
                {tabs.map((tab) => {
                    const isActive = activeId === tab.id;
                    const isHex = tab.dotColor.startsWith('#');
                    const showAmount = typeof tab.amount === 'number' && tab.amount > 0;
                    const isHotAlert = tab.alert && tab.count > 0 && !isActive;

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => onChange(tab.id)}
                            className={`h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                                isActive
                                    ? tab.activeClass ||
                                      'bg-slate-900 text-white border-slate-900 shadow-xs'
                                    : isHotAlert
                                      ? 'bg-rose-50/80 text-rose-700 border-rose-200 hover:bg-rose-100/80'
                                      : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-100/80 hover:text-slate-900'
                            }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isActive ? 'bg-white' : isHex ? '' : tab.dotColor
                                }`}
                                style={!isActive && isHex ? { backgroundColor: tab.dotColor } : undefined}
                            />
                            <span className={isActive ? 'font-bold' : 'font-semibold'}>{tab.label}</span>
                            <span
                                className={`font-mono text-[11px] font-extrabold px-1.5 py-0.2 rounded-md ${
                                    isActive
                                        ? 'bg-white/20 text-white'
                                        : isHotAlert
                                          ? 'bg-rose-100 text-rose-700'
                                          : 'bg-slate-100 text-slate-700'
                                }`}
                            >
                                {tab.count}
                            </span>
                            {showAmount && (
                                <span
                                    className={`font-mono text-[10.5px] font-semibold pl-0.5 ${
                                        isActive
                                            ? 'text-white/85'
                                            : isHotAlert
                                              ? 'text-rose-600'
                                              : 'text-slate-400'
                                    }`}
                                >
                                    • {formatCompactVnd(tab.amount!)}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {rightSlot && (
                <div className="flex items-center gap-2.5 px-2 xl:border-l xl:border-slate-200 xl:pl-3 shrink-0">
                    {rightSlot}
                </div>
            )}
        </div>
    );
}
