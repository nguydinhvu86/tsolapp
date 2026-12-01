'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { ChevronDown, MoreHorizontal } from 'lucide-react';

export interface ActionMenuItem {
    id: string;
    label: string;
    description?: string;
    icon?: React.ReactNode;
    onClick?: () => void;
    href?: string;
    target?: string;
    variant?: 'default' | 'danger' | 'success' | 'warning';
    disabled?: boolean;
}

export interface ActionMenuSection {
    label?: string;
    items: ActionMenuItem[];
}

interface ActionMenuDropdownProps {
    label?: string;
    icon?: React.ReactNode;
    title?: string;
    variant?: 'outline' | 'primary' | 'soft' | 'icon';
    align?: 'left' | 'right';
    sections: ActionMenuSection[];
    widthClass?: string;
}

export function ActionMenuDropdown({
    label,
    icon,
    title,
    variant = 'outline',
    align = 'right',
    sections,
    widthClass = 'w-60',
}: ActionMenuDropdownProps) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    const visibleSections = sections
        .map((sec) => ({
            ...sec,
            items: sec.items.filter(Boolean),
        }))
        .filter((sec) => sec.items.length > 0);

    if (visibleSections.length === 0) return null;

    const triggerClasses = (() => {
        if (variant === 'primary') {
            return 'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 shadow-xs transition-all cursor-pointer whitespace-nowrap';
        }
        if (variant === 'soft') {
            return 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/90 shadow-2xs transition-all cursor-pointer whitespace-nowrap';
        }
        if (variant === 'icon') {
            return 'inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 shadow-2xs transition-all cursor-pointer shrink-0';
        }
        return 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition-all cursor-pointer whitespace-nowrap';
    })();

    const getItemClasses = (itemVariant?: ActionMenuItem['variant'], disabled?: boolean) => {
        if (disabled) {
            return 'opacity-50 cursor-not-allowed text-slate-400';
        }
        switch (itemVariant) {
            case 'danger':
                return 'text-rose-600 hover:bg-rose-50 hover:text-rose-700';
            case 'success':
                return 'text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800';
            case 'warning':
                return 'text-amber-700 hover:bg-amber-50 hover:text-amber-800';
            default:
                return 'text-slate-700 hover:bg-slate-50 hover:text-slate-900';
        }
    };

    return (
        <div ref={containerRef} className="relative inline-block">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={`${triggerClasses} ${open ? 'ring-2 ring-slate-200/80' : ''}`}
                title={title || label || 'Thao tác khác'}
                aria-expanded={open}
                aria-haspopup="menu"
            >
                {variant === 'icon' ? (
                    icon || <MoreHorizontal size={16} />
                ) : (
                    <>
                        {icon}
                        {label && <span>{label}</span>}
                        <ChevronDown
                            size={13}
                            className={`transition-transform duration-150 ${open ? 'rotate-180' : ''} opacity-75`}
                        />
                    </>
                )}
            </button>

            {open && (
                <div
                    role="menu"
                    className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-1.5 ${widthClass} bg-white rounded-xl border border-slate-200/90 shadow-lg shadow-slate-900/10 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100`}
                >
                    {visibleSections.map((section, sIdx) => (
                        <div
                            key={section.label || sIdx}
                            className={sIdx > 0 ? 'mt-1 pt-1 border-t border-slate-100' : ''}
                        >
                            {section.label && (
                                <div className="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 select-none">
                                    {section.label}
                                </div>
                            )}
                            {section.items.map((item) => {
                                const baseClass = `w-full flex items-start gap-2.5 px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer no-underline ${getItemClasses(
                                    item.variant,
                                    item.disabled
                                )}`;

                                const inner = (
                                    <>
                                        {item.icon && <span className="mt-0.5 shrink-0 opacity-85">{item.icon}</span>}
                                        <span className="flex-1 min-w-0">
                                            <span className="block font-semibold leading-snug">{item.label}</span>
                                            {item.description && (
                                                <span className="block text-[10px] text-slate-400 font-normal mt-0.5 leading-tight">
                                                    {item.description}
                                                </span>
                                            )}
                                        </span>
                                    </>
                                );

                                if (item.href && !item.disabled) {
                                    return (
                                        <Link
                                            key={item.id}
                                            href={item.href}
                                            target={item.target}
                                            role="menuitem"
                                            onClick={() => setOpen(false)}
                                            className={baseClass}
                                        >
                                            {inner}
                                        </Link>
                                    );
                                }

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="menuitem"
                                        disabled={item.disabled}
                                        onClick={() => {
                                            if (item.disabled) return;
                                            setOpen(false);
                                            item.onClick?.();
                                        }}
                                        className={baseClass}
                                    >
                                        {inner}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
