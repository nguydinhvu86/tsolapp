import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import PortalShell from "./PortalShell";
import { getPortalCompanyBankInfo, getSmartCompanyInitials } from "@/lib/portal-data";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "CUSTOMER") {
        redirect("/portal/login");
    }

    const customerId = session.user.id;

    const [customer, invoiceAgg, paymentAgg, unpaidInvoicesCount, rmaCount, projectsCount, companyInfo] =
        await Promise.all([
            prisma.customer.findUnique({
                where: { id: customerId },
                select: {
                    name: true,
                    code: true,
                    managers: {
                        take: 1,
                        select: { name: true, email: true },
                    },
                },
            }),
            prisma.salesInvoice.aggregate({
                where: { customerId, status: { notIn: ["DRAFT", "CANCELLED"] } },
                _sum: { totalAmount: true, paidAmount: true },
            }),
            prisma.salesPayment.aggregate({
                where: { customerId, status: { notIn: ["CANCELLED", "FAILED"] } },
                _sum: { amount: true },
            }),
            prisma.salesInvoice.count({
                where: {
                    customerId,
                    status: { in: ["ISSUED", "SENT", "PENDING_PAYMENT", "PARTIAL_PAID", "OVERDUE"] },
                },
            }),
            prisma.productSerial.count({
                where: { customerId, status: "UNDER_WARRANTY" },
            }),
            prisma.project.count({
                where: { customerId },
            }),
            getPortalCompanyBankInfo(),
        ]);

    const totalPurchased = invoiceAgg._sum.totalAmount || 0;
    const totalPaid = Math.max(invoiceAgg._sum.paidAmount || 0, paymentAgg._sum.amount || 0);
    const currentDebt = Math.max(0, totalPurchased - totalPaid);

    const displayName = customer?.name || session.user.name || "Khách hàng";
    const primaryManager = customer?.managers?.[0] || null;

    return (
        <PortalShell
            customerName={displayName}
            customerCode={customer?.code}
            customerInitials={getSmartCompanyInitials(displayName)}
            avatar={session.user.avatar}
            currentDebt={currentDebt}
            projectsCount={projectsCount}
            rmaCount={rmaCount}
            unpaidInvoicesCount={unpaidInvoicesCount}
            companyInfo={companyInfo}
            manager={primaryManager ? { name: primaryManager.name || primaryManager.email, email: primaryManager.email } : null}
        >
            {children}
        </PortalShell>
    );
}
