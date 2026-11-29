import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { FinancialChartWrapper } from "./FinancialChartWrapper";
import { DashboardRecentTabs } from "./DashboardRecentTabs";
import { PortalPaymentQrModal } from "./PortalPaymentQrModal";
import { getPortalCompanyBankInfo } from "@/lib/portal-data";
import { formatCurrency } from "@/lib/utils";
import {
    FileText,
    ShoppingCart,
    Receipt,
    Wallet,
    ShieldCheck,
    ArrowUpRight,
    Mail,
    Phone,
    Building2,
    MapPin,
    FileSpreadsheet,
    LifeBuoy,
    Wrench,
    CheckCircle2,
    AlertTriangle,
    UserCheck,
} from "lucide-react";
import Link from "next/link";

export const metadata = {
    title: "Tổng quan - Customer Portal",
};

const STATUS_MAP: Record<string, { label: string; color: string }> = {
    DRAFT: { label: "Bản nháp", color: "bg-slate-100 text-slate-700" },
    SENT: { label: "Đã gửi", color: "bg-blue-100 text-blue-700" },
    ISSUED: { label: "Chờ thanh toán", color: "bg-amber-100 text-amber-800" },
    PARTIAL_SHIPPED: { label: "Giao 1 phần", color: "bg-amber-100 text-amber-800" },
    PARTIAL_PAID: { label: "TT 1 phần", color: "bg-amber-100 text-amber-800" },
    PAID: { label: "Đã thanh toán", color: "bg-emerald-100 text-emerald-700" },
    PENDING_PAYMENT: { label: "Chờ thanh toán", color: "bg-orange-100 text-orange-700" },
    OVERDUE: { label: "Quá hạn", color: "bg-rose-100 text-rose-700" },
    CONFIRMED: { label: "Đã chốt", color: "bg-emerald-100 text-emerald-700" },
    ACCEPTED: { label: "Đã chấp nhận", color: "bg-emerald-100 text-emerald-700" },
    COMPLETED: { label: "Hoàn thành", color: "bg-emerald-100 text-emerald-700" },
    REJECTED: { label: "Từ chối", color: "bg-rose-100 text-rose-700" },
    CANCELLED: { label: "Đã hủy", color: "bg-rose-100 text-rose-700" },
};

export default async function CustomerDashboardPage() {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") {
        redirect("/portal/login");
    }

    const customerId = session.user.id;

    const customer = await prisma.customer.findUnique({
        where: { id: customerId },
        include: {
            contacts: true,
            managers: {
                take: 2,
                select: { id: true, name: true, email: true, avatar: true },
            },
        },
    });

    if (!customer) {
        return <div className="p-4 text-rose-600">Tài khoản khách hàng không hợp lệ.</div>;
    }

    const now = new Date();
    const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [
        invoiceAgg,
        paymentAgg,
        ordersCount,
        ordersSum,
        invoicesCount,
        estimatesCount,
        estimatesSum,
        recentOrders,
        recentInvoices,
        recentQuotes,
        unpaidInvoices,
        serialsSummary,
        invoices12M,
        payments12M,
        companyInfo,
    ] = await Promise.all([
        prisma.salesInvoice.aggregate({
            where: { customerId, status: { notIn: ["DRAFT", "CANCELLED"] } },
            _sum: { totalAmount: true, paidAmount: true },
        }),
        prisma.salesPayment.aggregate({
            where: { customerId, status: { notIn: ["CANCELLED", "FAILED"] } },
            _sum: { amount: true },
        }),
        prisma.salesOrder.count({ where: { customerId } }),
        prisma.salesOrder.aggregate({
            where: { customerId, status: { notIn: ["DRAFT", "CANCELLED"] } },
            _sum: { totalAmount: true },
        }),
        prisma.salesInvoice.count({ where: { customerId } }),
        prisma.salesEstimate.count({ where: { customerId } }),
        prisma.salesEstimate.aggregate({
            where: { customerId, status: { notIn: ["DRAFT", "REJECTED", "CANCELLED"] } },
            _sum: { totalAmount: true },
        }),
        prisma.salesOrder.findMany({
            where: { customerId },
            orderBy: { date: "desc" },
            take: 5,
            select: { id: true, code: true, date: true, totalAmount: true, status: true },
        }),
        prisma.salesInvoice.findMany({
            where: { customerId },
            orderBy: { date: "desc" },
            take: 5,
            select: { id: true, code: true, date: true, totalAmount: true, paidAmount: true, status: true },
        }),
        prisma.salesEstimate.findMany({
            where: { customerId },
            orderBy: { date: "desc" },
            take: 5,
            select: { id: true, code: true, date: true, totalAmount: true, status: true },
        }),
        prisma.salesInvoice.findMany({
            where: {
                customerId,
                status: { in: ["ISSUED", "SENT", "PENDING_PAYMENT", "PARTIAL_PAID", "OVERDUE"] },
            },
            orderBy: { date: "desc" },
            take: 4,
            select: { id: true, code: true, date: true, dueDate: true, totalAmount: true, paidAmount: true, status: true },
        }),
        prisma.productSerial.findMany({
            where: { customerId },
            select: { status: true, warrantyEndDate: true },
        }),
        prisma.salesInvoice.findMany({
            where: {
                customerId,
                date: { gte: twelveMonthsAgo },
                status: { notIn: ["CANCELLED", "DRAFT"] },
            },
            select: { date: true, totalAmount: true, paidAmount: true },
        }),
        prisma.salesPayment.findMany({
            where: {
                customerId,
                date: { gte: twelveMonthsAgo },
                status: { notIn: ["CANCELLED", "FAILED"] },
            },
            select: { date: true, amount: true },
        }),
        getPortalCompanyBankInfo(),
    ]);

    const totalPurchased = invoiceAgg._sum.totalAmount || 0;
    const totalPaidOnInvoices = invoiceAgg._sum.paidAmount || 0;
    const totalPaidDirect = paymentAgg._sum.amount || 0;
    const totalPaid = Math.max(totalPaidOnInvoices, totalPaidDirect);
    const currentDebt = Math.max(0, totalPurchased - totalPaid);
    const paidRatio = totalPurchased > 0 ? Math.min(100, Math.round((totalPaid / totalPurchased) * 100)) : 100;

    if (customer.totalDebt !== currentDebt) {
        try {
            await prisma.customer.update({
                where: { id: customerId },
                data: { totalDebt: currentDebt },
            });
        } catch (e) {
            console.error("Lỗi đồng bộ totalDebt trên Dashboard:", e);
        }
    }

    // Build accurate 12-month series (summing multiple payments in the same month properly)
    const monthlyMap = new Map<string, { name: string; shortName: string; amount: number; invPaid: number; directPaid: number }>();
    for (let i = 0; i < 12; i++) {
        const d = new Date(twelveMonthsAgo.getFullYear(), twelveMonthsAgo.getMonth() + i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        monthlyMap.set(key, {
            name: `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`,
            shortName: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`,
            amount: 0,
            invPaid: 0,
            directPaid: 0,
        });
    }

    invoices12M.forEach((inv) => {
        const d = new Date(inv.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const bucket = monthlyMap.get(key);
        if (bucket) {
            bucket.amount += inv.totalAmount || 0;
            bucket.invPaid += inv.paidAmount || 0;
        }
    });

    payments12M.forEach((pay) => {
        const d = new Date(pay.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const bucket = monthlyMap.get(key);
        if (bucket) {
            bucket.directPaid += pay.amount || 0;
        }
    });

    const chartData = Array.from(monthlyMap.values()).map((m) => ({
        name: m.name,
        shortName: m.shortName,
        amount: m.amount,
        payment: Math.max(m.invPaid, m.directPaid),
    }));

    // Warranty summary stats
    const totalSerials = serialsSummary.length;
    const rmaSerials = serialsSummary.filter((s) => s.status === "UNDER_WARRANTY").length;
    const validSerials = serialsSummary.filter((s) => s.warrantyEndDate && new Date(s.warrantyEndDate) >= now).length;
    const expiringSoonSerials = serialsSummary.filter(
        (s) => s.warrantyEndDate && new Date(s.warrantyEndDate) >= now && new Date(s.warrantyEndDate) <= in30Days
    ).length;

    const primaryPhone =
        customer.phone || (customer.contacts && customer.contacts.length > 0 ? customer.contacts[0].phone : null) || "—";

    const formattedRecentInvoices = recentInvoices.map((inv) => ({
        id: inv.id,
        code: inv.code,
        date: inv.date.toISOString(),
        totalAmount: inv.totalAmount,
        statusLabel: STATUS_MAP[inv.status]?.label || inv.status,
        statusColor: STATUS_MAP[inv.status]?.color || "bg-slate-100 text-slate-600",
    }));

    const formattedRecentOrders = recentOrders.map((o) => ({
        id: o.id,
        code: o.code,
        date: o.date.toISOString(),
        totalAmount: o.totalAmount,
        statusLabel: STATUS_MAP[o.status]?.label || o.status,
        statusColor: STATUS_MAP[o.status]?.color || "bg-slate-100 text-slate-600",
    }));

    const formattedRecentQuotes = recentQuotes.map((q) => ({
        id: q.id,
        code: q.code,
        date: q.date.toISOString(),
        totalAmount: q.totalAmount,
        statusLabel: STATUS_MAP[q.status]?.label || q.status,
        statusColor: STATUS_MAP[q.status]?.color || "bg-slate-100 text-slate-600",
    }));

    return (
        <div className="space-y-6 pb-8 w-full font-sans">
            {/* Hero Welcome Banner — High-contrast !text-white overrides globals.css h1 rule */}
            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 px-6 py-6 sm:px-8 sm:py-7 shadow-lg border border-emerald-600/40">
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-2 max-w-3xl">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-[11px] font-bold uppercase tracking-wider text-white">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                                Cổng Khách Hàng Trực Tuyến
                            </span>
                            {customer.code && (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-950/25 border border-white/15 text-[11px] font-mono font-semibold text-emerald-100">
                                    Mã KH: {customer.code}
                                </span>
                            )}
                            {customer.taxCode && (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-950/25 border border-white/15 text-[11px] font-mono font-semibold text-emerald-100">
                                    MST: {customer.taxCode}
                                </span>
                            )}
                        </div>
                        <h1 className="!text-white text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight leading-snug">
                            Xin chào, {customer.name}!
                        </h1>
                        <p className="text-emerald-50/90 text-xs sm:text-sm font-medium">
                            Theo dõi minh bạch công nợ, chứng từ mua hàng, tiến độ dự án và bảo hành thiết bị 24/7.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {currentDebt > 0 && (
                            <PortalPaymentQrModal
                                debtBalance={currentDebt}
                                customerCode={customer.code || ""}
                                customerName={customer.name}
                                companyName={companyInfo.companyName}
                                companyPhone={companyInfo.companyPhone}
                                bankInfoContent={companyInfo.bankInfoContent}
                                bankBin={companyInfo.bankBin}
                                bankAccount={companyInfo.bankAccount}
                                bankOwner={companyInfo.bankOwner}
                                bankName={companyInfo.bankName}
                                buttonLabel="Thanh toán VietQR"
                                buttonClassName="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer"
                            />
                        )}
                        <Link
                            href="/portal/statement"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs sm:text-sm font-bold backdrop-blur-sm transition-all"
                        >
                            <FileSpreadsheet size={16} />
                            <span>Sao kê công nợ</span>
                        </Link>
                    </div>
                </div>

                {/* Subtle decorative glow */}
                <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 right-24 w-56 h-56 rounded-full bg-teal-300/20 blur-2xl pointer-events-none" />
            </section>

            {/* Compact Customer Info Strip */}
            <section className="bg-white rounded-2xl shadow-sm border border-slate-200/90 px-5 py-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                        <span className="w-1.5 h-4 bg-emerald-500 rounded-full" />
                        <h2 className="text-sm font-bold text-slate-800">Thông Tin Tài Khoản Doanh Nghiệp</h2>
                    </div>
                    <Link
                        href="/portal/profile"
                        className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-0.5"
                    >
                        Hồ sơ & Đổi mật khẩu &rarr;
                    </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                        <Mail size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Email đăng nhập</p>
                            <p className="text-xs font-semibold text-slate-800 truncate" title={customer.email || ""}>
                                {customer.email || "—"}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                        <Phone size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Điện thoại</p>
                            <p className="text-xs font-semibold text-slate-800 font-mono">{primaryPhone}</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                        <Building2 size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mã số thuế</p>
                            <p className="text-xs font-semibold text-slate-800 font-mono">{customer.taxCode || "—"}</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50/80 border border-slate-100">
                        <MapPin size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Địa chỉ</p>
                            <p className="text-xs font-medium text-slate-800 line-clamp-1" title={customer.address || ""}>
                                {customer.address || "—"}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4 Balanced Equal-Height KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {/* 1. Công nợ hiện tại */}
                <Link
                    href="/portal/statement"
                    className="group bg-white rounded-2xl shadow-sm hover:shadow-md border border-slate-200/90 hover:border-rose-300 p-5 flex flex-col justify-between transition-all"
                >
                    <div>
                        <div className="flex items-center justify-between mb-3.5">
                            <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                                    currentDebt > 0
                                        ? "bg-rose-50 text-rose-600 border-rose-100"
                                        : "bg-emerald-50 text-emerald-600 border-emerald-100"
                                }`}
                            >
                                <Wallet size={20} />
                            </div>
                            <span
                                className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                                    currentDebt > 0 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                                }`}
                            >
                                {currentDebt > 0 ? "Còn phải trả" : "Đã tất toán"}
                            </span>
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Công nợ hiện tại</p>
                        <p
                            className={`text-2xl font-black tracking-tight font-mono mt-1 ${
                                currentDebt > 0 ? "text-rose-600" : "text-slate-900"
                            }`}
                        >
                            {formatCurrency(currentDebt)}
                        </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>Tổng mua: <strong className="text-slate-700">{formatCurrency(totalPurchased)}</strong></span>
                            <span className="font-bold text-emerald-600">{paidRatio}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${paidRatio}%` }}
                            />
                        </div>
                    </div>
                </Link>

                {/* 2. Tổng hóa đơn */}
                <Link
                    href="/portal/invoices"
                    className="group bg-white rounded-2xl shadow-sm hover:shadow-md border border-slate-200/90 hover:border-emerald-300 p-5 flex flex-col justify-between transition-all"
                >
                    <div>
                        <div className="flex items-center justify-between mb-3.5">
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center">
                                <Receipt size={20} />
                            </div>
                            <ArrowUpRight size={16} className="text-slate-300 group-hover:text-emerald-600 transition-colors" />
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng hóa đơn</p>
                        <div className="flex items-baseline gap-1.5 mt-1">
                            <span className="text-2xl font-black text-slate-900 font-mono">{invoicesCount}</span>
                            <span className="text-xs font-semibold text-slate-400">hóa đơn</span>
                        </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span>Đã thanh toán</span>
                        <strong className="text-emerald-600 font-mono">{formatCurrency(totalPaid)}</strong>
                    </div>
                </Link>

                {/* 3. Tổng đơn hàng */}
                <Link
                    href="/portal/sales-orders"
                    className="group bg-white rounded-2xl shadow-sm hover:shadow-md border border-slate-200/90 hover:border-indigo-300 p-5 flex flex-col justify-between transition-all"
                >
                    <div>
                        <div className="flex items-center justify-between mb-3.5">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
                                <ShoppingCart size={20} />
                            </div>
                            <ArrowUpRight size={16} className="text-slate-300 group-hover:text-indigo-600 transition-colors" />
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng đơn hàng</p>
                        <div className="flex items-baseline gap-1.5 mt-1">
                            <span className="text-2xl font-black text-slate-900 font-mono">{ordersCount}</span>
                            <span className="text-xs font-semibold text-slate-400">đơn hàng</span>
                        </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span>Giá trị đơn</span>
                        <strong className="text-slate-800 font-mono">{formatCurrency(ordersSum._sum.totalAmount || 0)}</strong>
                    </div>
                </Link>

                {/* 4. Tổng báo giá */}
                <Link
                    href="/portal/quotes"
                    className="group bg-white rounded-2xl shadow-sm hover:shadow-md border border-slate-200/90 hover:border-sky-300 p-5 flex flex-col justify-between transition-all"
                >
                    <div>
                        <div className="flex items-center justify-between mb-3.5">
                            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center">
                                <FileText size={20} />
                            </div>
                            <ArrowUpRight size={16} className="text-slate-300 group-hover:text-sky-600 transition-colors" />
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng báo giá</p>
                        <div className="flex items-baseline gap-1.5 mt-1">
                            <span className="text-2xl font-black text-slate-900 font-mono">{estimatesCount}</span>
                            <span className="text-xs font-semibold text-slate-400">báo giá</span>
                        </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span>Giá trị khả dụng</span>
                        <strong className="text-slate-800 font-mono">{formatCurrency(estimatesSum._sum.totalAmount || 0)}</strong>
                    </div>
                </Link>
            </section>

            {/* Balanced 12-Col Main Row: Chart (8) + Tabbed Recent Activity (4) */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-8">
                    <FinancialChartWrapper data={chartData} />
                </div>
                <div className="xl:col-span-4">
                    <DashboardRecentTabs
                        invoices={formattedRecentInvoices}
                        orders={formattedRecentOrders}
                        quotes={formattedRecentQuotes}
                    />
                </div>
            </section>

            {/* Balanced 3-Col Actionable Bottom Row */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Hóa đơn cần thanh toán */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <AlertTriangle size={15} className="text-amber-500" />
                                Hóa Đơn Chờ Thanh Toán
                            </h3>
                            <Link href="/portal/invoices" className="text-xs font-semibold text-emerald-600 hover:underline">
                                Tất cả &rarr;
                            </Link>
                        </div>

                        {unpaidInvoices.length === 0 ? (
                            <div className="py-6 text-center">
                                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-1.5" />
                                <p className="text-xs font-semibold text-slate-700">Không có hóa đơn tồn đọng!</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Tất cả hóa đơn đã được thanh toán đầy đủ.</p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {unpaidInvoices.map((inv) => {
                                    const debt = Math.max(0, inv.totalAmount - (inv.paidAmount || 0));
                                    return (
                                        <div
                                            key={inv.id}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"
                                        >
                                            <div className="min-w-0">
                                                <a
                                                    href={`/public/sales/invoice/${inv.id}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-xs font-bold text-slate-800 hover:text-emerald-600 truncate block"
                                                >
                                                    {inv.code}
                                                </a>
                                                <span className="text-[11px] text-rose-600 font-mono font-bold">
                                                    Còn nợ: {formatCurrency(debt)}
                                                </span>
                                            </div>
                                            {debt > 0 && (
                                                <PortalPaymentQrModal
                                                    debtBalance={debt}
                                                    customerCode={customer.code || ""}
                                                    customerName={customer.name}
                                                    companyName={companyInfo.companyName}
                                                    companyPhone={companyInfo.companyPhone}
                                                    bankInfoContent={companyInfo.bankInfoContent}
                                                    bankBin={companyInfo.bankBin}
                                                    bankAccount={companyInfo.bankAccount}
                                                    bankOwner={companyInfo.bankOwner}
                                                    bankName={companyInfo.bankName}
                                                    customMemo={`TT HD ${inv.code} ${customer.code || ""}`.trim()}
                                                    modalTitle={`Thanh toán hóa đơn ${inv.code}`}
                                                    buttonLabel="QR"
                                                    buttonClassName="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                                                />
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* 2. Tổng quan Thiết bị & Bảo hành */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <ShieldCheck size={15} className="text-emerald-600" />
                                Thiết Bị & Bảo Hành Serial
                            </h3>
                            <Link href="/portal/warranty" className="text-xs font-semibold text-emerald-600 hover:underline">
                                Tra cứu &rarr;
                            </Link>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400">Tổng thiết bị</span>
                                <p className="text-xl font-black text-slate-900 font-mono mt-0.5">{totalSerials}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                                <span className="text-[10px] font-bold uppercase text-emerald-700">Còn hạn BH</span>
                                <p className="text-xl font-black text-emerald-700 font-mono mt-0.5">{validSerials}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
                                <span className="text-[10px] font-bold uppercase text-amber-700 flex items-center gap-1">
                                    <Wrench size={11} /> Đang RMA
                                </span>
                                <p className="text-xl font-black text-amber-700 font-mono mt-0.5">{rmaSerials}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
                                <span className="text-[10px] font-bold uppercase text-rose-700">Sắp hết hạn (30d)</span>
                                <p className="text-xl font-black text-rose-700 font-mono mt-0.5">{expiringSoonSerials}</p>
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/portal/warranty"
                        className="mt-4 w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold text-center transition-colors"
                    >
                        Quản lý Serial & In Phiếu Bảo Hành &rarr;
                    </Link>
                </div>

                {/* 3. Chuyên viên phụ trách & Trung tâm hỗ trợ */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <UserCheck size={15} className="text-indigo-600" />
                                Hỗ Trợ & Chuyên Viên Phụ Trách
                            </h3>
                        </div>

                        <div className="space-y-3">
                            {customer.managers && customer.managers.length > 0 ? (
                                customer.managers.map((m) => (
                                    <div key={m.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                        <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                                            {(m.name || m.email || "NV").substring(0, 2).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-900 truncate">{m.name || m.email}</p>
                                            <p className="text-[11px] text-slate-500 truncate">{m.email}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600">
                                    Đội ngũ CSKH <strong>{companyInfo.companyName}</strong> luôn sẵn sàng hỗ trợ quý khách.
                                </div>
                            )}

                            <div className="text-xs text-slate-600 space-y-1 px-1">
                                {companyInfo.companyPhone && (
                                    <p className="flex items-center gap-2">
                                        <Phone size={13} className="text-emerald-600 shrink-0" />
                                        <span>Hotline: </span>
                                        <a href={`tel:${companyInfo.companyPhone.replace(/\s+/g, "")}`} className="font-bold text-slate-900 hover:text-emerald-600">
                                            {companyInfo.companyPhone}
                                        </a>
                                    </p>
                                )}
                                {companyInfo.companyEmail && (
                                    <p className="flex items-center gap-2">
                                        <Mail size={13} className="text-emerald-600 shrink-0" />
                                        <span className="truncate">{companyInfo.companyEmail}</span>
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/portal/support"
                        className="mt-4 w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                        <LifeBuoy size={14} />
                        Gửi Yêu Cầu Hỗ Trợ / Bảo Hành
                    </Link>
                </div>
            </section>
        </div>
    );
}
