import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getMyLeaveRequests, getColleaguesForHandover } from "@/app/hr/attendance/actions";
import { getAnnualLeaveBalance } from "@/app/hr/payroll/actions";
import LeaveRequestClient from "./LeaveRequestClient";
import { requirePagePermission } from "@/lib/permissions";

export const metadata = { title: "Xin Nghỉ Phép & Đơn Từ" };

export default async function LeaveRequestsPage() {
    await requirePagePermission();
    const session = await getServerSession(authOptions);
    if (!session?.user) return <div>Unauthorized</div>;

    const [requests, colleagues, leaveBalance] = await Promise.all([
        getMyLeaveRequests(),
        getColleaguesForHandover(),
        getAnnualLeaveBalance((session.user as any).id)
    ]);

    return (
        <div className="space-y-6 w-full">
            {/* Quỹ phép năm còn lại theo Bộ luật Lao động */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Quỹ phép năm {leaveBalance.year}</div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">{leaveBalance.annualQuota} ngày</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Chuẩn 12 ngày/năm + thâm niên</div>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Đã sử dụng (Đã duyệt)</div>
                    <div className="text-2xl font-extrabold text-amber-600 mt-1">{leaveBalance.usedDays} ngày</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Tính từ đầu năm đến hiện tại</div>
                </div>
                <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200/80 shadow-xs">
                    <div className="text-xs font-semibold text-emerald-700 uppercase">Số ngày phép còn lại</div>
                    <div className="text-2xl font-extrabold text-emerald-700 mt-1">{leaveBalance.remainingDays} ngày</div>
                    <div className="text-[11px] text-emerald-600/80 mt-0.5">Hưởng nguyên lương khi đăng ký phép năm</div>
                </div>
            </div>

            <LeaveRequestClient 
                initialData={requests} 
                colleagues={colleagues} 
                currentUser={session.user} 
            />
        </div>
    );
}
