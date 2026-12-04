'use client';
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { lockScroll, unlockScroll } from '@/lib/utils/scrollLock';

export function Modal({
    isOpen,
    onClose,
    title,
    children,
    footer,
    maxWidth = '500px',
    closeOnBackdropClick = false,
    confirmBeforeClose = false,
    confirmCloseMessage = 'Bạn có dữ liệu chưa lưu. Bạn chắc chắn muốn đóng hộp thoại này?'
}: {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    maxWidth?: string;
    closeOnBackdropClick?: boolean;
    confirmBeforeClose?: boolean;
    confirmCloseMessage?: string;
}) {
    const [mounted, setMounted] = useState(false);
    const [showCloseConfirm, setShowCloseConfirm] = useState(false);
    const onCloseRef = useRef(onClose);
    const confirmBeforeCloseRef = useRef(confirmBeforeClose);
    const titleId = useId();

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        confirmBeforeCloseRef.current = confirmBeforeClose;
    }, [confirmBeforeClose]);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) {
            setShowCloseConfirm(false);
            return;
        }
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (confirmBeforeCloseRef.current) {
                    setShowCloseConfirm(true);
                } else {
                    onCloseRef.current();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        lockScroll();
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            unlockScroll();
        };
    }, [isOpen]);

    const requestClose = () => {
        if (confirmBeforeClose) {
            setShowCloseConfirm(true);
        } else {
            onClose();
        }
    };

    if (!isOpen || !mounted) return null;

    const isTailwindMaxW = maxWidth.startsWith('max-w-');
    const maxWidthStyle = isTailwindMaxW ? undefined : maxWidth;
    const maxWidthClass = isTailwindMaxW ? maxWidth : '';

    const modalContent = (
        <div
            className="modal-backdrop font-sans"
            style={{ position: 'fixed', inset: 0, padding: '1rem', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)' }}
            onClick={(e) => {
                if (closeOnBackdropClick && e.target === e.currentTarget) {
                    requestClose();
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={`modal-container font-sans ${maxWidthClass}`}
                style={{ width: '100%', maxWidth: maxWidthStyle, maxHeight: '92vh', background: 'var(--surface, #ffffff)', borderRadius: '16px', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid var(--border, #e2e8f0)' }}
            >
                <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200 bg-white shrink-0">
                    <h3 id={titleId} className="text-[15px] font-bold m-0 text-slate-900 tracking-tight leading-snug">{title}</h3>
                    <button
                        type="button"
                        onClick={requestClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                        aria-label="Đóng"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                </div>
                {showCloseConfirm && (
                    <div className="px-4 sm:px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <span className="text-xs font-semibold text-amber-900">
                            {confirmCloseMessage}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                autoFocus
                                onClick={() => setShowCloseConfirm(false)}
                                className="px-3 py-1 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 cursor-pointer"
                            >
                                Tiếp tục chỉnh sửa
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowCloseConfirm(false);
                                    onClose();
                                }}
                                className="px-3 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                            >
                                Đóng &amp; bỏ thay đổi
                            </button>
                        </div>
                    </div>
                )}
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
