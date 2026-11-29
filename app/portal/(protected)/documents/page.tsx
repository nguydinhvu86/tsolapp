import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import DocumentsClient, { DocumentItem } from "./DocumentsClient";

export const metadata = {
    title: "Kho tài liệu - Customer Portal",
};

export default async function PortalDocumentsPage() {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") redirect("/portal/login");

    const customerId = session.user.id;

    const [contracts, appendices, handovers, paymentRequests, dispatches, customer] = await Promise.all([
        prisma.contract.findMany({
            where: { customerId },
            orderBy: { createdAt: "desc" },
        }),
        prisma.contractAppendix.findMany({
            where: { contract: { customerId } },
            orderBy: { createdAt: "desc" },
        }),
        prisma.handover.findMany({
            where: { customerId },
            orderBy: { createdAt: "desc" },
        }),
        prisma.paymentRequest.findMany({
            where: { customerId },
            orderBy: { createdAt: "desc" },
        }),
        prisma.dispatch.findMany({
            where: { customerId },
            orderBy: { createdAt: "desc" },
        }),
        prisma.customer.findUnique({
            where: { id: customerId },
            select: { id: true, name: true },
        }),
    ]);

    const statusMap: Record<string, { label: string; color: string }> = {
        DRAFT: { label: "Bản nháp", color: "bg-slate-100 text-slate-700" },
        SENT: { label: "Đã gửi", color: "bg-blue-100 text-blue-700" },
        SIGNED: { label: "Đã ký", color: "bg-emerald-100 text-emerald-700" },
        PAID: { label: "Đã thanh toán", color: "bg-emerald-100 text-emerald-700" },
        CANCELLED: { label: "Đã hủy", color: "bg-red-100 text-red-700" },
        COMPLETED: { label: "Hoàn thành", color: "bg-emerald-100 text-emerald-700" },
    };

    const mapStatus = (status: string) => ({
        statusLabel: statusMap[status]?.label || status,
        statusColor: statusMap[status]?.color || "bg-slate-100 text-slate-600",
    });

    const formattedDocs: DocumentItem[] = [
        ...contracts.map((c) => ({
            id: c.id,
            title: c.title,
            date: c.createdAt.toISOString(),
            type: "CONTRACT" as const,
            typeLabel: "Hợp đồng",
            status: c.status,
            ...mapStatus(c.status),
            url: `/public/contracts/${c.id}`,
        })),
        ...appendices.map((a) => ({
            id: a.id,
            title: a.title,
            date: a.createdAt.toISOString(),
            type: "APPENDIX" as const,
            typeLabel: "Phụ lục HĐ",
            status: a.status,
            ...mapStatus(a.status),
            url: `/public/contract-appendices/${a.id}`,
        })),
        ...handovers.map((h) => ({
            id: h.id,
            title: h.title,
            date: h.createdAt.toISOString(),
            type: "HANDOVER" as const,
            typeLabel: "Biên bản bàn giao",
            status: h.status,
            ...mapStatus(h.status),
            url: `/public/handovers/${h.id}`,
        })),
        ...paymentRequests.map((pr) => ({
            id: pr.id,
            title: pr.title,
            date: pr.createdAt.toISOString(),
            type: "PAYMENT_REQUEST" as const,
            typeLabel: "Đề nghị thanh toán",
            status: pr.status,
            ...mapStatus(pr.status),
            url: `/public/payment-requests/${pr.id}`,
        })),
        ...dispatches.map((d) => ({
            id: d.id,
            title: d.title,
            date: d.createdAt.toISOString(),
            type: "DISPATCH" as const,
            typeLabel: "Công văn",
            status: d.status,
            ...mapStatus(d.status),
            url: `/public/dispatches/${d.id}`,
        })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return (
        <DocumentsClient
            initialDocuments={formattedDocs}
            customerName={customer?.name || session.user.name || "Khách hàng"}
        />
    );
}
