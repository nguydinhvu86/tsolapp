import React from 'react';
import Link from 'next/link';
import { FileSearch, LayoutDashboard, Home } from 'lucide-react';

export default function NotFound() {
    return (
        <div className="min-h-[75vh] w-full flex items-center justify-center p-4 sm:p-8 font-sans">
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-lg p-6 sm:p-8 text-center">
                <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shadow-xs">
                    <FileSearch size={28} strokeWidth={1.8} />
                </div>

                <div className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-xs font-bold tracking-wider uppercase mb-3">
                    Lỗi 404
                </div>

                <h1 className="text-xl font-bold text-slate-900 tracking-tight mb-2">
                    Không tìm thấy trang yêu cầu
                </h1>

                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                    Đường dẫn bạn truy cập không tồn tại, đã được di chuyển hoặc bạn không có quyền xem nội dung này.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                    <Link
                        href="/dashboard"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                        <LayoutDashboard size={16} />
                        <span>Về Bảng Điều Khiển</span>
                    </Link>
                    <Link
                        href="/"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-sm font-semibold transition-colors"
                    >
                        <Home size={16} />
                        <span>Trang chủ</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}
