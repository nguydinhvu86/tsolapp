import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import PayrollClient from "./PayrollClient";
import { Calculator } from "lucide-react";
import { getCompanyInfo } from "@/lib/companyInfo";
import { requirePagePermission } from "@/lib/permissions";

export const metadata = { title: "Quản lý Lương (Payroll)" };

export default async function PayrollPage({
    searchParams,
}: {
    searchParams: { month?: string, year?: string }
}) {
    const session = await requirePagePermission();
    const perms = (session.user.permissions as string[]) || [];
    const canViewAll =
        ['ADMIN', 'HR'].includes(session.user.role) ||
        perms.includes('ADMIN') ||
        perms.includes('PAYROLL_VIEW_ALL');
    const canViewOwn = perms.includes('PAYROLL_VIEW_OWN');
    if (!canViewAll && !canViewOwn) return <div>Unauthorized</div>;

    const now = new Date();
    const month = searchParams.month ? parseInt(searchParams.month) : now.getMonth() + 1;
    const year = searchParams.year ? parseInt(searchParams.year) : now.getFullYear();

    const [payrolls, allDepartments, companyInfo] = await Promise.all([
        prisma.payroll.findMany({
            where: canViewAll ? { month, year } : { month, year, userId: session.user.id },
            include: {
                user: {
                    select: { 
                        id: true,
                        name: true, 
                        email: true, 
                        role: true,
                        employeeProfile: {
                            select: {
                                id: true,
                                department: true,
                                position: true,
                                bankAccount: true,
                                bankName: true,
                                taxCode: true,
                                identityNumber: true,
                                phoneNumber: true,
                                baseSalary: true,
                                hourlyRate: true,
                                startDate: true,
                            }
                        } 
                    }
                }
            },
            orderBy: [
                { user: { employeeProfile: { department: 'asc' } } },
                { user: { name: 'asc' } }
            ]
        }),
        prisma.employeeProfile.findMany({
            where: { department: { not: null } },
            select: { department: true },
            distinct: ['department']
        }),
        getCompanyInfo()
    ]);

    const departments = allDepartments.map(d => d.department).filter(Boolean) as string[];

    return (
        <div className="space-y-6 w-full">
            <PayrollClient 
                initialData={payrolls} 
                currentMonth={month} 
                currentYear={year} 
                departments={departments}
                companyInfo={companyInfo}
            />
        </div>
    );
}
