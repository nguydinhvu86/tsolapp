import { prisma } from '@/lib/prisma';
import { ContractDashboardClient } from './ContractDashboardClient';
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { buildViewFilter } from '@/lib/permissions';

export const metadata = { title: 'Quản Lý Hợp Đồng' };

export default async function ContractsPage() {
    const session = await getServerSession(authOptions);
    if (!session?.user) return <div>Unauthorized</div>;
    const permissions = session.user.permissions || [];

    const viewFilter = buildViewFilter(session.user.id, permissions, 'CONTRACTS', 'creatorId');
    if (viewFilter.id === 'UNAUTHORIZED_NO_ACCESS') {
        return <div className="p-8 text-center text-red-500 font-bold">Bạn không có quyền truy cập trang này.</div>;
    }

    // Chỉ lấy các trường hiển thị danh sách (bỏ cột HTML content/template.content nặng để tăng tốc tải trang)
    const contracts = await prisma.contract.findMany({
        where: viewFilter,
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            customerId: true,
            templateId: true,
            creatorId: true,
            customer: { select: { id: true, name: true, code: true, phone: true, email: true } },
            template: { select: { id: true, name: true } }
        }
    });

    return (
        <div>
            <ContractDashboardClient initialData={contracts as any} />
        </div>
    );
}
