'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function PublicErrorBoundary({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <div
            className="public-doc-shell min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-emerald-50/70 via-slate-50 to-slate-100 text-slate-900"
            style={{ colorScheme: 'light', color: '#0f172a' }}
        >
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center mx-auto mb-4">
                    <AlertTriangle size={24} />
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 mb-2">
                    Không thể tải chứng từ lúc này
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                    Đã xảy ra sự cố tạm thời khi hiển thị tài liệu trực tuyến. Vui lòng thử tải lại trang hoặc liên hệ người phụ trách nếu lỗi vẫn tiếp diễn.
                </p>
                {error?.digest && (
                    <p className="text-[11px] font-mono text-slate-400 mb-4">
                        Mã tham chiếu: {error.digest}
                    </p>
                )}
                <button
                    type="button"
                    onClick={() => reset()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-colors cursor-pointer"
                >
                    <RotateCcw size={15} />
                    <span>Thử tải lại trang</span>
                </button>
            </div>
        </div>
    );
}
