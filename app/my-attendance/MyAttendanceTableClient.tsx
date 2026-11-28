'use client';

import React from 'react';
import { Calendar, MapPin } from 'lucide-react';
import VerificationImageLink from './VerificationImageLink';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';

export function MyAttendanceTableClient({
    records,
    month,
    year,
}: {
    records: any[];
    month: number;
    year: number;
}) {
    const { paginatedItems, paginationProps } = usePagination(records, 15, { scrollToTop: false });

    return (
        <>
            <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse min-w-[880px]">
                    <thead>
                        <tr className="bg-slate-100/70 border-b border-slate-200/90 text-slate-700 text-xs font-bold uppercase tracking-wider">
                            <th className="px-4 py-3 text-left">Ngày</th>
                            <th className="px-4 py-3 text-left">Trạng Thái</th>
                            <th className="px-4 py-3 text-center">Giờ Vào (In)</th>
                            <th className="px-4 py-3 text-center">Giờ Ra (Out)</th>
                            <th className="px-4 py-3 text-left">Vị Trí (Location)</th>
                            <th className="px-4 py-3 text-center">Ảnh Xác Minh</th>
                            <th className="px-4 py-3 text-left">Ghi Chú</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                        {paginatedItems.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="py-16 text-center text-slate-500 bg-slate-50/30">
                                    <div className="flex flex-col items-center justify-center">
                                        <Calendar className="w-10 h-10 text-slate-300 mb-2.5" strokeWidth={1.5} />
                                        <h3 className="text-xs sm:text-sm font-bold text-slate-700">Không có dữ liệu điểm danh tháng này</h3>
                                        <p className="text-xs text-slate-400 mt-1">Các lượt chấm công trong tháng {month}/{year} sẽ được tổng hợp tự động tại đây.</p>
                                    </div>
                                </td>
                            </tr>
                        ) : paginatedItems.map((r: any) => {
                            const d = new Date(r.date);
                            const checkIn = r.checkInTime ? new Date(r.checkInTime) : null;
                            const checkOut = r.checkOutTime ? new Date(r.checkOutTime) : null;
                            return (
                                <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="px-4 py-3.5">
                                        <div className="font-bold text-slate-900 text-xs">{d.toLocaleDateString('vi-VN')}</div>
                                        <div className="text-[11px] text-slate-400 font-medium capitalize mt-0.5">{d.toLocaleDateString('vi-VN', { weekday: 'long' })}</div>
                                    </td>
                                    <td className="px-4 py-3.5">
                                        {r.status === 'PRESENT' && <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Đúng Giờ</span>}
                                        {r.status === 'LATE' && <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Đi Muộn</span>}
                                        {r.status === 'HALF_DAY' && <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">Nửa Buổi</span>}
                                        {r.status === 'ABSENT' && <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">Vắng Mặt</span>}
                                    </td>
                                    <td className="px-4 py-3.5 text-center">
                                        <span className="font-mono text-xs font-bold px-2.5 py-1 bg-slate-100 rounded-lg text-slate-800 border border-slate-200/60">
                                            {checkIn ? checkIn.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-center">
                                        <span className="font-mono text-xs font-bold px-2.5 py-1 bg-slate-100 rounded-lg text-slate-800 border border-slate-200/60">
                                            {checkOut ? checkOut.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-600">
                                        {(r.checkInLocation || r.checkOutLocation) ? (
                                            <div className="flex flex-col gap-1 text-xs">
                                                {r.checkInLocation && <div className="flex items-center gap-1.5 text-slate-700"><MapPin size={13} className="text-emerald-600 shrink-0" /><span className="truncate max-w-[220px]">{r.checkInLocation}</span></div>}
                                                {r.checkOutLocation && <div className="flex items-center gap-1.5 text-slate-500"><MapPin size={13} className="text-rose-500 shrink-0" /><span className="truncate max-w-[220px]">{r.checkOutLocation}</span></div>}
                                            </div>
                                        ) : <span className="text-slate-400">-</span>}
                                    </td>
                                    <td className="px-4 py-3.5 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            {r.checkInPhotoUrl && (
                                                <VerificationImageLink url={r.checkInPhotoUrl} type="IN" />
                                            )}
                                            {r.checkOutPhotoUrl && (
                                                <VerificationImageLink url={r.checkOutPhotoUrl} type="OUT" />
                                            )}
                                            {(!r.checkInPhotoUrl && !r.checkOutPhotoUrl) && <span className="text-slate-300">-</span>}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-600 text-xs">
                                        {r.notes || '-'}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
        </>
    );
}
