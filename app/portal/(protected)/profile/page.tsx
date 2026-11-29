import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";

export const metadata = {
    title: "Hồ sơ & Bảo mật - Customer Portal",
};

export default async function PortalProfilePage() {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") redirect("/portal/login");

    const customer = await prisma.customer.findUnique({
        where: { id: session.user.id },
        select: {
            id: true,
            code: true,
            name: true,
            shortName: true,
            email: true,
            phone: true,
            address: true,
            billingAddress: true,
            shippingAddress: true,
            taxCode: true,
            contactName: true,
            website: true,
            bankAccount: true,
            bankName: true,
            bankBranch: true,
            paymentTerms: true,
            creditLimit: true,
            lastLoginAt: true,
            contacts: {
                select: {
                    id: true,
                    name: true,
                    position: true,
                    phone: true,
                    email: true,
                },
            },
            managers: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                },
            },
        },
    });

    if (!customer) {
        return <div className="p-6 text-rose-600">Không tìm thấy hồ sơ khách hàng.</div>;
    }

    return (
        <ProfileClient
            customer={{
                ...customer,
                lastLoginAt: customer.lastLoginAt ? customer.lastLoginAt.toISOString() : null,
                managers: customer.managers.map((m) => ({
                    id: m.id,
                    name: m.name || m.email,
                    email: m.email,
                })),
            }}
        />
    );
}
