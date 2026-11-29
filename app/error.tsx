'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, LayoutDashboard } from 'lucide-react';

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error('Application error boundary caught:', error);
    }, [error]);

    return (
        <div className="min-h-[75vh] w-full flex items-center justify-center p-4 sm:p-8 font-sans">
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-lg p-6 sm:p-8 text-center">
                <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200/70 flex items-center justify-center text-rose-600 shadow-xs">
                    <AlertTriangle size={28} strokeWidth={1.8} />
                </div>

                <h1 className="text-xl font-bold text-slate-900 tracking-tight mb-2">
                    Đã xảy ra sự cố không mong muốn
                </h1>

                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                    Hệ thống gặp lỗi khi tải dữ liệu cho trang này. Bạn có thể thử tải lại hoặc quay về Bảng Điều Khiển để tiếp tục làm việc.
                </p>

                {error?.digest && (
                    <div className="mb-6 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-mono text-slate-500">
                        Mã sự cố: {error.digest}
                    </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => reset()}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                    >
                        <RefreshCw size={16} />
                        <span>Thử lại</span>
                    </button>
                    <Link
                        href="/dashboard"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-semibold transition-colors"
                    >
                        <LayoutDashboard size={16} />
                        <span>Về Bảng Điều Khiển</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}
