'use client';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lockScroll, unlockScroll } from '@/lib/utils/scrollLock';

export function Modal({
    isOpen,
    onClose,
    title,
    children,
    footer,
    maxWidth = '500px'
}: {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    maxWidth?: string;
}) {
    const [mounted, setMounted] = useState(false);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCloseRef.current();
        };
        window.addEventListener('keydown', handleKeyDown);
        lockScroll();
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            unlockScroll();
        };
    }, [isOpen]);

    if (!isOpen || !mounted) return null;

    const isTailwindMaxW = maxWidth.startsWith('max-w-');
    const maxWidthStyle = isTailwindMaxW ? undefined : maxWidth;
    const maxWidthClass = isTailwindMaxW ? maxWidth : '';

    const modalContent = (
        <div className="modal-backdrop font-sans" style={{ position: 'fixed', inset: 0, padding: '1rem', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)' }}>
            <div
                className={`modal-container font-sans ${maxWidthClass}`}
                style={{ width: '100%', maxWidth: maxWidthStyle, maxHeight: '92vh', background: 'var(--surface, #ffffff)', borderRadius: '16px', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid #e2e8f0' }}
            >
                <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200 bg-white shrink-0">
                    <h3 className="text-[15px] font-bold m-0 text-slate-900 tracking-tight leading-snug">{title}</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                        aria-label="Close"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                </div>
                <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-white text-[13px] text-slate-700">
                    {children}
                </div>
                {footer && (
                    <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50/80 shrink-0">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );

    if (typeof document === 'undefined') return null;

    return createPortal(modalContent, document.body);
}
