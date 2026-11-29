import React from 'react';
import { Loader2 } from 'lucide-react';

export default function Loading() {
    return (
        <div className="min-h-[60vh] w-full flex flex-col items-center justify-center p-6 font-sans" role="status" aria-live="polite">
            <div className="flex flex-col items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shadow-xs">
                    <Loader2 size={24} className="animate-spin" />
                </div>
                <div className="text-center">
                    <p className="text-sm font-semibold text-slate-800 m-0">Đang tải dữ liệu...</p>
                    <p className="text-xs text-slate-500 mt-1 m-0">Vui lòng đợi trong giây lát</p>
                </div>
            </div>
        </div>
    );
}
