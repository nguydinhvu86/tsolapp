'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { AlertTriangle, AlertCircle, HelpCircle } from 'lucide-react';

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
}

type ConfirmContextType = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

// Standalone global confirm trigger support
let globalConfirmHandler: ((opts: ConfirmOptions | string) => Promise<boolean>) | null = null;

export const confirmModal = (opts: ConfirmOptions | string): Promise<boolean> => {
    if (globalConfirmHandler) {
        return globalConfirmHandler(opts);
    }
    const msg = typeof opts === 'string' ? opts : `${opts.title ? opts.title + '\n\n' : ''}${opts.message}`;
    return Promise.resolve(typeof window !== 'undefined' ? window.confirm(msg) : false);
};

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
    const [isOpen, setIsOpen] = useState(false);
    const [options, setOptions] = useState<ConfirmOptions>({ message: '' });
    const resolverRef = useRef<((value: boolean) => void) | null>(null);

    const confirm = useCallback((opts: ConfirmOptions | string): Promise<boolean> => {
        const normalizedOpts: ConfirmOptions = typeof opts === 'string' ? { message: opts } : opts;
        setOptions(normalizedOpts);
        setIsOpen(true);

        return new Promise<boolean>((resolve) => {
            resolverRef.current = resolve;
        });
    }, []);

    useEffect(() => {
        globalConfirmHandler = confirm;
        return () => {
            globalConfirmHandler = null;
        };
    }, [confirm]);

    const handleConfirm = () => {
        setIsOpen(false);
        resolverRef.current?.(true);
        resolverRef.current = null;
    };

    const handleCancel = useCallback(() => {
        setIsOpen(false);
        resolverRef.current?.(false);
        resolverRef.current = null;
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') handleCancel();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, handleCancel]);

    const msgLower = `${options.title || ''} ${options.message || ''}`.toLowerCase();
    const isDestructiveMsg = /\b(xóa|hủy|thu hồi|gỡ bỏ|từ chối|cảnh báo|delete|remove|cancel)\b/.test(msgLower) || msgLower.includes('xóa') || msgLower.includes('hủy');
    const variant = options.variant || (isDestructiveMsg ? 'danger' : 'primary');
    const isDanger = variant === 'danger';
    const isWarning = variant === 'warning';

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            {isOpen && (
                <div
                    className="font-sans"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 999999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(4px)',
                    }}
                    onClick={handleCancel}
                >
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        className="bg-white rounded-2xl border border-slate-200/80 shadow-2xl p-5 sm:p-6 max-w-md w-full animate-in fade-in zoom-in-95 duration-200 font-sans"
                        style={{
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start gap-3.5">
                            <div
                                className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
                                    isDanger
                                        ? 'bg-rose-50 text-rose-600 border border-rose-200/60'
                                        : isWarning
                                        ? 'bg-amber-50 text-amber-600 border border-amber-200/60'
                                        : 'bg-emerald-50 text-emerald-600 border border-emerald-200/60'
                                }`}
                            >
                                {isDanger && <AlertCircle className="w-5 h-5" />}
                                {isWarning && <AlertTriangle className="w-5 h-5" />}
                                {!isDanger && !isWarning && <HelpCircle className="w-5 h-5" />}
                            </div>

                            <div className="flex-1 min-w-0">
                                <h3 className="text-[15px] font-bold text-slate-900 leading-snug tracking-tight m-0">
                                    {options.title || (isDanger ? 'Xác nhận xóa dữ liệu' : 'Xác nhận hành động')}
                                </h3>
                                <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed break-words whitespace-pre-line m-0">
                                    {options.message}
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 flex items-center justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={handleCancel}
                                autoFocus={isDanger}
                                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            >
                                {options.cancelText || 'Hủy bỏ'}
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirm}
                                autoFocus={!isDanger}
                                className={`h-9 px-4 text-xs font-semibold rounded-xl text-white transition-all shadow-xs cursor-pointer min-w-[96px] inline-flex items-center justify-center ${
                                    isDanger
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : isWarning
                                        ? 'bg-amber-600 hover:bg-amber-700'
                                        : 'bg-emerald-600 hover:bg-emerald-700'
                                }`}
                            >
                                {options.confirmText || (isDanger ? 'Đồng ý xóa' : 'Xác nhận')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ConfirmContext.Provider>
    );
}

export function useConfirm() {
    const context = useContext(ConfirmContext);
    if (!context) {
        return confirmModal;
    }
    return context;
}
