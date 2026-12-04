'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAppTheme } from '@/app/components/providers/ThemeProvider';

interface ThemeSwitcherProps {
    compact?: boolean;
    variant?: 'header' | 'sidebar';
}

export function ThemeSwitcher({ compact = false, variant = 'header' }: ThemeSwitcherProps) {
    const { isDark, setTheme } = useAppTheme();

    if (compact) {
        return (
            <button
                type="button"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-all cursor-pointer ${
                    variant === 'sidebar'
                        ? isDark
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30 hover:bg-cyan-500/25'
                            : 'bg-slate-800 text-amber-300 border-slate-700 hover:bg-slate-700'
                        : isDark
                            ? 'bg-slate-800/90 text-cyan-300 border-cyan-400/30 hover:bg-slate-700'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
                title={isDark ? 'Đang dùng Giao diện Tối — Nhấn để chuyển Sáng' : 'Đang dùng Giao diện Sáng — Nhấn để chuyển Tối'}
                aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            >
                {isDark ? <Moon size={14} /> : <Sun size={14} className="text-amber-500" />}
            </button>
        );
    }

    return (
        <div
            className={`inline-flex items-center p-0.5 rounded-lg border transition-colors ${
                isDark
                    ? 'bg-[#0b1224] border-slate-700/80'
                    : 'bg-slate-100 border-slate-200/90'
            }`}
            role="group"
            aria-label="Chọn giao diện sáng hoặc tối"
        >
            <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    !isDark
                        ? 'bg-white text-amber-600 shadow-2xs'
                        : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Giao diện Sáng"
            >
                <Sun size={12} />
                <span className="hidden xl:inline">Sáng</span>
            </button>
            <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    isDark
                        ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Giao diện Tối (Obsidian Cyber)"
            >
                <Moon size={12} />
                <span className="hidden xl:inline">Tối</span>
            </button>
        </div>
    );
}
