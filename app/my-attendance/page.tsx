import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getMyAttendanceHistory } from "@/app/hr/attendance/actions";
import { Clock, CheckCircle, AlertCircle, Calendar, Filter } from "lucide-react";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { MyAttendanceTableClient } from "./MyAttendanceTableClient";
import { requirePagePermission } from "@/lib/permissions";

export const metadata = { title: "Bảng Công Của Tôi" };

export default async function MyAttendancePage({
    searchParams,
}: {
    searchParams: { month?: string, year?: string }
}) {
    await requirePagePermission();
    const session = await getServerSession(authOptions);
    if (!session?.user) return <div className="p-8 text-center text-slate-500">Unauthorized</div>;

    const now = new Date();
    const month = searchParams.month ? parseInt(searchParams.month) : now.getMonth() + 1;
    const year = searchParams.year ? parseInt(searchParams.year) : now.getFullYear();

    const records = await getMyAttendanceHistory(month, year);

    // Calculate sum logic
    const totalPresent = records.filter(r => r.status === 'PRESENT').length;
    const totalLate = records.filter(r => r.status === 'LATE').length;
    const totalHalfDay = records.filter(r => r.status === 'HALF_DAY').length;

    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const years = [year - 1, year, year + 1];

    return (
        <div className="space-y-5 w-full max-w-full">
            {/* Thông báo Bảo vệ Dữ liệu cá nhân (H11) */}
            <div className="bg-sky-50/80 border border-sky-200/80 text-sky-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                    <strong>Thông báo bảo vệ dữ liệu cá nhân:</strong> Ảnh xác minh và tọa độ GPS chấm công chỉ dùng cho mục đích quản lý ngày công &amp; tính lương nội bộ, được lưu giữ tối đa 180 ngày theo chính sách bảo mật dữ liệu của doanh nghiệp.
                </span>
            </div>
            {/* Standard Page Header */}
            <PageHeader
                category="NHÂN SỰ & CHẤM CÔNG"
                categoryColor="emerald"
                title="Bảng Công Của Tôi"
                description={`Theo dõi chi tiết dữ liệu điểm danh, ngày công thực tế và thời gian ra vào tháng ${month}/${year}`}
                actions={
                    <form className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80 shadow-2xs">
                            <div className="flex items-center pl-2 text-slate-400">
                                <Calendar size={14} />
                            </div>
                            <select 
                                name="month" 
                                defaultValue={month} 
                                className="h-[34px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none cursor-pointer shadow-2xs hover:border-slate-300 transition-colors"
                            >
                                {months.map(m => (
                                    <option key={m} value={m}>Tháng {m}</option>
                                ))}
                            </select>
                            <select 
                                name="year" 
                                defaultValue={year} 
                                className="h-[34px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none cursor-pointer shadow-2xs hover:border-slate-300 transition-colors"
                            >
                                {years.map(y => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                            <button 
                                type="submit" 
                                className="btn btn-primary h-[34px] px-4 text-xs font-bold rounded-xl shadow-xs hover:shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <Filter size={13} />
                                <span>Tra Cứu</span>
                            </button>
                        </div>
                    </form>
                }
            />

            {/* Statistics Cards - Standardized Typography & Proportions */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between hover:border-emerald-300 transition-all hover:shadow-xs">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Ngày Công Chuẩn</div>
                        <div className="flex items-baseline gap-2 my-1">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-600 tabular-nums">{totalPresent}</span>
                            <span className="text-xs font-bold text-slate-600">công</span>
                        </div>
                        <div className="text-xs text-slate-500 font-medium">Đã chấm đủ &amp; đúng giờ</div>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shadow-2xs shrink-0">
                        <CheckCircle size={22} className="stroke-[2.2]" />
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between hover:border-rose-300 transition-all hover:shadow-xs">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Số Lần Đi Muộn</div>
                        <div className="flex items-baseline gap-2 my-1">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-rose-600 tabular-nums">{totalLate}</span>
                            <span className="text-xs font-bold text-slate-600">lần</span>
                        </div>
                        <div className="text-xs text-slate-500 font-medium">Vào sau giờ quy định</div>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200/80 flex items-center justify-center text-rose-600 shadow-2xs shrink-0">
                        <AlertCircle size={22} className="stroke-[2.2]" />
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between hover:border-amber-300 transition-all hover:shadow-xs">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Nửa Buổi / Vắng</div>
                        <div className="flex items-baseline gap-2 my-1">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-amber-600 tabular-nums">{totalHalfDay}</span>
                            <span className="text-xs font-bold text-slate-600">buổi</span>
                        </div>
                        <div className="text-xs text-slate-500 font-medium">Có phép hoặc vắng mặt</div>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shadow-2xs shrink-0">
                        <Clock size={22} className="stroke-[2.2]" />
                    </div>
                </div>
            </div>

            {/* Attendance Table - Standardized Typography & Responsive Scrolling */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                        <span>Chi Tiết Điểm Danh</span>
                        <span className="text-slate-400 text-[11px] font-normal lowercase">(Tháng {month}/{year})</span>
                    </h2>
                    <span className="text-xs font-bold text-slate-700 bg-slate-200/70 px-2.5 py-0.5 rounded-full font-mono">
                        {records.length} bản ghi
                    </span>
                </div>

                <MyAttendanceTableClient
                    records={JSON.parse(JSON.stringify(records))}
                    month={month}
                    year={year}
                />
            </div>
        </div>
    );
}
