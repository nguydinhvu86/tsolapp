'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, Check, ChevronDown } from 'lucide-react';

interface Option {
    value: string;
    label: string;
}

interface SearchableSelectProps {
    options: Option[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
}

function normalizeVi(str: string): string {
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

export function SearchableSelect({
    options = [],
    value,
    onChange,
    placeholder = "Chọn một mục",
    className = "",
    disabled = false
}: SearchableSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Close on outside click
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const safeOptions = useMemo(() => (Array.isArray(options) ? options : []), [options]);
    const normalizedSearch = normalizeVi((searchTerm || '').trim());

    const filteredOptions = useMemo(() => {
        return safeOptions.filter(opt => {
            if (!opt) return false;
            if (!normalizedSearch) return true;
            const labelStr = String(opt.label ?? '');
            return normalizeVi(labelStr).includes(normalizedSearch);
        });
    }, [safeOptions, normalizedSearch]);

    const selectedOption = safeOptions.find(opt => opt && opt.value === value);

    // Reset highlighted index when search changes or menu opens
    useEffect(() => {
        if (!isOpen) return;
        const selectedIdx = filteredOptions.findIndex(opt => opt.value === value);
        setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    }, [isOpen, searchTerm, filteredOptions, value]);

    // Scroll highlighted item into view
    useEffect(() => {
        if (!isOpen || !listRef.current) return;
        const itemEl = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
        if (itemEl && typeof itemEl.scrollIntoView === 'function') {
            itemEl.scrollIntoView({ block: 'nearest' });
        }
    }, [highlightedIndex, isOpen]);

    const selectOption = (opt: Option) => {
        onChange(opt.value);
        setIsOpen(false);
        setSearchTerm('');
        triggerRef.current?.focus();
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
            e.preventDefault();
            setIsOpen(true);
        } else if (e.key === 'Escape') {
            setIsOpen(false);
        }
    };

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (filteredOptions.length > 0) {
                setHighlightedIndex(prev => (prev + 1) % filteredOptions.length);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (filteredOptions.length > 0) {
                setHighlightedIndex(prev => (prev - 1 + filteredOptions.length) % filteredOptions.length);
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const target = filteredOptions[highlightedIndex];
            if (target) {
                selectOption(target);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setIsOpen(false);
            triggerRef.current?.focus();
        }
    };

    return (
        <div ref={wrapperRef} style={{ position: 'relative', width: '100%' }} className={className}>
            <div
                ref={triggerRef}
                role="combobox"
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-disabled={disabled}
                tabIndex={disabled ? -1 : 0}
                onClick={() => !disabled && setIsOpen(!isOpen)}
                onKeyDown={handleTriggerKeyDown}
                style={{
                    padding: '0.35rem 0.65rem',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    backgroundColor: disabled ? 'var(--background)' : 'var(--surface)',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: '34px',
                    transition: 'border-color 0.2s, box-shadow 0.2s',
                    boxShadow: isOpen ? '0 0 0 2px rgba(5, 150, 105, 0.15)' : 'none',
                    borderColor: isOpen ? 'var(--primary)' : 'var(--border)',
                    outline: 'none'
                }}
            >
                <div style={{
                    color: selectedOption ? 'var(--text-main)' : 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflowX: 'auto',
                    fontSize: '0.75rem',
                    fontWeight: selectedOption ? 500 : 400,
                    flex: 1,
                    minWidth: 0,
                    marginRight: '6px',
                    scrollbarWidth: 'thin',
                    paddingBottom: '1px'
                }}
                    className="custom-scrollbar"
                >
                    {selectedOption ? (selectedOption.label ?? placeholder) : placeholder}
                </div>
                <ChevronDown size={16} color="var(--text-muted)" style={{ flexShrink: 0, marginLeft: '0.5rem', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </div>

            {isOpen && !disabled && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    right: 0,
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 50,
                    maxHeight: '300px',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}>
                    <div style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'sticky', top: 0, backgroundColor: 'var(--surface)' }}>
                        <Search size={16} color="var(--text-muted)" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            placeholder="Tìm kiếm..."
                            aria-label="Tìm kiếm mục"
                            style={{ backgroundColor: 'transparent', color: 'var(--text-main)', border: 'none', outline: 'none', width: '100%', fontSize: '0.875rem' }}
                            autoFocus
                        />
                    </div>

                    <div ref={listRef} role="listbox" style={{ overflowY: 'auto', flex: 1, padding: '0.25rem' }}>
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((opt, idx) => {
                                const isSelected = value === opt.value;
                                const isHighlighted = idx === highlightedIndex;
                                return (
                                    <div
                                        key={`${opt.value || 'item'}-${idx}`}
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => selectOption(opt)}
                                        onMouseEnter={() => setHighlightedIndex(idx)}
                                        style={{
                                            padding: '0.5rem 0.75rem',
                                            cursor: 'pointer',
                                            borderRadius: '6px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            fontSize: '0.875rem',
                                            fontWeight: isSelected ? 600 : 400,
                                            backgroundColor: isSelected
                                                ? 'var(--primary-light)'
                                                : isHighlighted
                                                ? 'var(--surface-hover, #f1f5f9)'
                                                : 'transparent',
                                            color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                                            transition: 'background-color 0.12s'
                                        }}
                                    >
                                        <span>{opt.label ?? ''}</span>
                                        {isSelected && <Check size={16} color="#059669" />}
                                    </div>
                                );
                            })
                        ) : (
                            <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                                Không tìm thấy kết quả
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
