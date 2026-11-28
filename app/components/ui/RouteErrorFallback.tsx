'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

export function RouteErrorFallback({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error('Route boundary error:', error);
    }, [error]);

    return (
        <div className="p-6 sm:p-10 flex items-center justify-center min-h-[60vh] font-sans">
            <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/90 shadow-lg p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/70 flex items-center justify-center mx-auto">
                    <AlertTriangle size={22} />
                </div>
                <div className="space-y-1.5">
                    <h2 className="text-[16px] font-bold text-slate-900 m-0">
                        Không thể tải trang này
                    </h2>
                    <p className="text-[13px] text-slate-600 leading-relaxed m-0">
                        Đã xảy ra sự cố tạm thời khi tải dữ liệu. Bạn có thể thử tải lại trang hoặc quay về Bảng điều khiển.
                    </p>
                    {error?.message && (
                        <p className="text-[11px] text-slate-400 font-mono bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1.5 break-words m-0 mt-2">
                            {error.message}
                        </p>
                    )}
                </div>
                <div className="flex items-center justify-center gap-2.5 pt-2">
                    <button
                        type="button"
                        onClick={() => reset()}
                        className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                        <RotateCcw size={14} />
                        Thử tải lại
                    </button>
                    <Link
                        href="/dashboard"
                        className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                    >
                        <Home size={14} />
                        Bảng điều khiển
                    </Link>
                </div>
            </div>
        </div>
    );
}
