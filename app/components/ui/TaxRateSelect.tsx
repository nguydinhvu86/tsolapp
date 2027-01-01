'use client';

import React from 'react';
import { formatTaxRate } from '@/lib/utils/formatters';

interface TaxRateSelectProps {
    value: number | string;
    onChange: (rate: number) => void;
    disabled?: boolean;
    className?: string;
}

export function TaxRateSelect({
    value,
    onChange,
    disabled = false,
    className = ''
}: TaxRateSelectProps) {
    const numValue = typeof value === 'string' ? parseFloat(value) : value;

    // Check if value is one of standard options: -2 (KKKNT), -1 (KCT), 0, 5, 8, 10
    const isStandard = [-2, -1, 0, 5, 8, 10].includes(numValue);
    const [isCustom, setIsCustom] = React.useState(!isStandard && numValue !== undefined && !isNaN(numValue));

    const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const val = e.target.value;
        if (val === 'custom') {
            setIsCustom(true);
        } else {
            setIsCustom(false);
            onChange(parseFloat(val));
        }
    };

    if (disabled) {
        return (
            <div className={`flex items-center justify-center p-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-slate-50 dark:bg-gray-800 text-center font-medium ${className}`}>
                <TaxBadge rate={numValue} />
            </div>
        );
    }

    if (isCustom) {
        return (
            <div className="flex items-center gap-1 w-full">
                <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="%"
                    value={numValue >= 0 ? numValue : 0}
                    onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
                    className={`w-full h-[34px] border border-slate-200 dark:border-gray-600 rounded-lg px-2 py-1 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-xs text-slate-800 dark:text-gray-100 bg-white dark:bg-gray-700 ${className}`}
                />
                <button
                    type="button"
                    onClick={() => {
                        setIsCustom(false);
                        onChange(10);
                    }}
                    title="Chọn từ danh sách"
                    className="h-[34px] px-2 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-slate-200 shrink-0"
                >
                    ✕
                </button>
            </div>
        );
    }

    return (
        <select
            value={numValue}
            onChange={handleSelectChange}
            className={`w-full h-[34px] border border-slate-200 dark:border-gray-600 rounded-lg px-2 py-1 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-xs text-slate-800 dark:text-gray-100 bg-white dark:bg-gray-700 font-medium ${className}`}
        >
            <option value="-1">KCT (Không chịu thuế)</option>
            <option value="-2">KKKNT (Không kê khai)</option>
            <option value="0">0%</option>
            <option value="5">5%</option>
            <option value="8">8%</option>
            <option value="10">10%</option>
            <option value="custom">Khác...</option>
        </select>
    );
}

export function TaxBadge({ rate, className = '' }: { rate: number | string | null | undefined, className?: string }) {
    const formatted = formatTaxRate(rate);

    if (formatted === 'KCT' || formatted === 'KKKNT') {
        return (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shadow-2xs ${className}`} style={{ fontFamily: "var(--font-sans), 'Inter', sans-serif" }}>
                {formatted}
            </span>
        );
    }

    if (formatted === '0%') {
        return (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-2xs ${className}`} style={{ fontFamily: "var(--font-sans), 'Inter', sans-serif" }}>
                0%
            </span>
        );
    }

    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shadow-2xs ${className}`} style={{ fontFamily: "var(--font-sans), 'Inter', sans-serif" }}>
            {formatted}
        </span>
    );
}
