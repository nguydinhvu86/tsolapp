import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import PortalExportPdfButton from "../components/PortalExportPdfButton";
import StatementClient, { StatementRow } from "./StatementClient";

export const metadata = {
    title: "Sao kê công nợ - Customer Portal",
};

export default async function PortalStatementPage({
    searchParams,
}: {
    searchParams: { from?: string; to?: string };
}) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") redirect("/portal/login");

    const now = new Date();
    const todayString = now.toISOString().split("T")[0];
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split("T")[0];

    const from = searchParams.from || firstDayOfMonth;
    const to = searchParams.to || lastDayOfMonth;

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    const [openingInvoices, openingPayments, invoices, payments, customer] = await Promise.all([
        prisma.salesInvoice.aggregate({
            where: {
                customerId: session.user.id,
                date: { lt: fromDate },
                status: { notIn: ["DRAFT", "CANCELLED"] },
            },
            _sum: { totalAmount: true },
        }),
        prisma.salesPayment.aggregate({
            where: {
                customerId: session.user.id,
                date: { lt: fromDate },
                status: { notIn: ["CANCELLED", "FAILED"] },
            },
            _sum: { amount: true },
        }),
        prisma.salesInvoice.findMany({
            where: {
                customerId: session.user.id,
                date: { gte: fromDate, lte: toDate },
                status: { notIn: ["DRAFT", "CANCELLED"] },
            },
            orderBy: { date: "asc" },
        }),
        prisma.salesPayment.findMany({
            where: {
                customerId: session.user.id,
                date: { gte: fromDate, lte: toDate },
                status: { notIn: ["CANCELLED", "FAILED"] },
            },
            orderBy: { date: "asc" },
        }),
        prisma.customer.findUnique({
            where: { id: session.user.id },
            select: { name: true },
        }),
    ]);

    const openingBalance = (openingInvoices._sum.totalAmount || 0) - (openingPayments._sum.amount || 0);

    const rawTransactions = [
        ...invoices.map((i) => ({
            id: i.id,
            date: i.date,
            code: i.code,
            description: `Ghi nhận hóa đơn xuất bán ${i.code}`,
            incurred: i.totalAmount,
            paid: 0,
            url: `/public/sales/invoice/${i.id}`,
            badge: "HĐ" as const,
            badgeColor: "bg-rose-100 text-rose-700",
        })),
        ...payments.map((p) => ({
            id: p.id,
            date: p.date,
            code: p.code || "TT",
            description: p.reference
                ? `Thanh toán: ${p.reference}`
                : `Thanh toán ${p.paymentMethod === "BANK_TRANSFER" ? "Chuyển khoản" : "Tiền mặt"}`,
            incurred: 0,
            paid: p.amount,
            url: `/public/sales/payments/${p.id}`,
            badge: "TT" as const,
            badgeColor: "bg-emerald-100 text-emerald-700",
        })),
    ].sort((a, b) => a.date.getTime() - b.date.getTime());

    let runningBalance = openingBalance;
    const ledger: StatementRow[] = rawTransactions.map((tx) => {
        runningBalance = runningBalance + tx.incurred - tx.paid;
        return {
            ...tx,
            date: tx.date.toISOString(),
            balance: runningBalance,
        };
    });

    const totalIncurred = rawTransactions.reduce((sum, tx) => sum + tx.incurred, 0);
    const totalPaid = rawTransactions.reduce((sum, tx) => sum + tx.paid, 0);
    const closingBalance = openingBalance + totalIncurred - totalPaid;

    const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split("T")[0];
    const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split("T")[0];
    const firstDayThisYear = new Date(now.getFullYear(), 0, 1).toISOString().split("T")[0];

    const customerName = customer?.name || session.user.name || "Khách hàng";

    return (
        <div className="space-y-6 pb-8 print:space-y-6 print:pb-0 print:font-serif print-classic-table">
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                @media print {
                    body, .print-classic-table, .print-classic-table * {
                        font-family: "Times New Roman", Times, serif !important;
                    }
                    .print-classic-table table {
                        border-collapse: collapse !important;
                        width: 100% !important;
                    }
                    .print-classic-table th, .print-classic-table td {
                        border: 1px solid #000 !important;
                    }
                    .print-classic-table .text-rose-600 { color: #dc2626 !important; }
                    .print-classic-table .text-emerald-600 { color: #059669 !important; }
                    .print-classic-table .text-blue-700, .print-classic-table .text-slate-900 { color: #0f172a !important; }
                }
            `,
                }}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center shadow-sm">
                        <FileSpreadsheet size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Sao Kê Công Nợ</h1>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Bảng theo dõi số dư công nợ phát sinh và thanh toán chi tiết theo kỳ.
                        </p>
                    </div>
                </div>
                <PortalExportPdfButton
                    targetId="portal-statement-print-area"
                    fileName={`Sao_ke_cong_no_${customerName}`}
                />
            </div>

            {/* Period Filter Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 print:hidden">
                <form className="flex flex-col lg:flex-row lg:items-end gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">Từ ngày</label>
                            <input
                                type="date"
                                name="from"
                                defaultValue={from}
                                className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">Đến ngày</label>
                            <input
                                type="date"
                                name="to"
                                defaultValue={to}
                                className="w-full text-sm px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                            />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                            href={`?from=${firstDayOfMonth}&to=${lastDayOfMonth}`}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                        >
                            Tháng này
                        </Link>
                        <Link
                            href={`?from=${firstDayLastMonth}&to=${lastDayLastMonth}`}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                        >
                            Tháng trước
                        </Link>
                        <Link
                            href={`?from=${firstDayThisYear}&to=${todayString}`}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                        >
                            Năm nay
                        </Link>
                        <button
                            type="submit"
                            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                        >
                            <FileSpreadsheet size={15} />
                            Xem báo cáo
                        </button>
                    </div>
                </form>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
                <div className="bg-white p-5 rounded-2xl border-l-4 border-l-slate-400 border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Số dư đầu kỳ</p>
                    <p className="text-xl font-black font-mono text-slate-800">{formatCurrency(openingBalance)}</p>
                </div>
                <div className="bg-white p-5 rounded-2xl border-l-4 border-l-rose-500 border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold text-rose-500 uppercase tracking-wider mb-1">Phát sinh nợ (Hóa đơn)</p>
                    <p className="text-xl font-black font-mono text-rose-600">+{formatCurrency(totalIncurred)}</p>
                </div>
                <div className="bg-white p-5 rounded-2xl border-l-4 border-l-emerald-500 border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider mb-1">Thanh toán (Có)</p>
                    <p className="text-xl font-black font-mono text-emerald-600">-{formatCurrency(totalPaid)}</p>
                </div>
                <div className="bg-blue-50/70 p-5 rounded-2xl border-l-4 border-l-blue-600 border border-blue-200 shadow-sm">
                    <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider mb-1">Dư nợ cuối kỳ</p>
                    <p className="text-xl font-black font-mono text-blue-700">{formatCurrency(closingBalance)}</p>
                </div>
            </div>

            <StatementClient
                customerName={customerName}
                from={from}
                to={to}
                openingBalance={openingBalance}
                totalIncurred={totalIncurred}
                totalPaid={totalPaid}
                closingBalance={closingBalance}
                ledger={ledger}
            />
        </div>
    );
}
