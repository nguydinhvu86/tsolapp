'use client';

import React from 'react';
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';

export type SortDirection = 'asc' | 'desc';

export interface SortConfig {
    key: string;
    direction: SortDirection;
}

interface PortalSortableHeaderProps {
    label: string;
    sortKey: string;
    currentSort: SortConfig;
    onSort: (key: string) => void;
    align?: 'left' | 'center' | 'right';
    className?: string;
}

export default function PortalSortableHeader({
    label,
    sortKey,
    currentSort,
    onSort,
    align = 'left',
    className = '',
}: PortalSortableHeaderProps) {
    const isActive = currentSort.key === sortKey;

    return (
        <th
            onClick={() => onSort(sortKey)}
            className={`cursor-pointer select-none group hover:text-slate-800 transition-colors ${className}`}
        >
            <div
                className={`inline-flex items-center gap-1 ${
                    align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
                }`}
            >
                <span>{label}</span>
                <span className={`print:hidden ${isActive ? 'text-emerald-600' : 'text-slate-300 group-hover:text-slate-500'}`}>
                    {isActive ? (
                        currentSort.direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                    ) : (
                        <ArrowUpDown size={11} />
                    )}
                </span>
            </div>
        </th>
    );
}
