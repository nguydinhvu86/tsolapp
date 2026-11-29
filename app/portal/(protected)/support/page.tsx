import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import SupportClient, { SupportHistoryItem, EligibleStaffOption } from "./SupportClient";
import { getPortalCompanyBankInfo } from "@/lib/portal-data";
import {
    PORTAL_SUPPORT_PREFIX,
    PortalSupportType,
    DEPARTMENT_PERMISSIONS_BY_TYPE,
    parsePortalSupportNote,
    parseUserPermissionArray,
    isManagementUser,
} from "@/lib/portal-support";

export const metadata = {
    title: "Trung tâm hỗ trợ & Yêu cầu bảo hành - Customer Portal",
};

const ALL_TYPES: PortalSupportType[] = ["RMA", "BILLING", "QUOTE", "TECHNICAL", "OTHER"];

export default async function PortalSupportPage({
    searchParams,
}: {
    searchParams: { type?: string; serial?: string; product?: string; ref?: string };
}) {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "CUSTOMER") redirect("/portal/login");

    const customerId = session.user.id;

    const [customer, rawNotes, serials, allStaff, companyInfo] = await Promise.all([
        prisma.customer.findUnique({
            where: { id: customerId },
            select: {
                id: true,
                name: true,
                phone: true,
                managers: {
                    select: { id: true, name: true, email: true },
                },
            },
        }),
        prisma.customerNote.findMany({
            where: {
                customerId,
                content: { startsWith: PORTAL_SUPPORT_PREFIX },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
        }),
        prisma.productSerial.findMany({
            where: { customerId },
            select: {
                serialNumber: true,
                product: { select: { name: true } },
            },
            take: 200,
            orderBy: { updatedAt: "desc" },
        }),
        prisma.user.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                permissions: true,
                permissionGroup: { select: { name: true, permissions: true } },
            },
            orderBy: { name: "asc" },
        }),
        getPortalCompanyBankInfo(),
    ]);

    const managerIdSet = new Set((customer?.managers || []).map((m) => m.id));

    // Build privacy-safe list of eligible support staff per request category
    const staffOptions: EligibleStaffOption[] = allStaff
        .map((staff) => {
            const isAccountManager = managerIdSet.has(staff.id);
            const isMgmt = isManagementUser(staff);
            const userPerms = new Set<string>([
                ...parseUserPermissionArray(staff.permissions),
                ...parseUserPermissionArray(staff.permissionGroup?.permissions),
            ]);

            const eligibleTypes =
                isAccountManager || isMgmt
                    ? ALL_TYPES
                    : ALL_TYPES.filter((t) =>
                          DEPARTMENT_PERMISSIONS_BY_TYPE[t].some((perm) => userPerms.has(perm))
                      );

            if (eligibleTypes.length === 0) return null;

            const groupName = staff.permissionGroup?.name;
            const roleLabel = isAccountManager
                ? "Phụ trách tài khoản"
                : staff.role === "ADMIN"
                ? "Ban Quản Lý"
                : groupName && !groupName.toLowerCase().includes("không cho") && !groupName.toLowerCase().includes("test")
                ? groupName
                : "Chuyên viên hỗ trợ";

            return {
                id: staff.id,
                name: staff.name || staff.email,
                roleLabel,
                isAccountManager,
                isManagement: isMgmt,
                eligibleTypes,
            };
        })
        .filter((x): x is EligibleStaffOption => x !== null)
        .sort((a, b) => {
            if (a.isAccountManager !== b.isAccountManager) return a.isAccountManager ? -1 : 1;
            if (a.isManagement !== b.isManagement) return a.isManagement ? 1 : -1;
            return a.name.localeCompare(b.name);
        });

    const managementCcNames = allStaff
        .filter((s) => isManagementUser(s) || managerIdSet.has(s.id))
        .map((s) => s.name || s.email);

    const history: SupportHistoryItem[] = rawNotes
        .map((n) => {
            const parsed = parsePortalSupportNote(n.content, n.id, n.createdAt.toISOString());
            if (!parsed) return null;
            return {
                id: n.id,
                ...parsed,
                createdAt: n.createdAt.toISOString(),
            };
        })
        .filter((x): x is SupportHistoryItem => x !== null);

    return (
        <SupportClient
            defaultType={searchParams.type || "RMA"}
            defaultReference={searchParams.serial || searchParams.ref || ""}
            defaultProduct={searchParams.product || ""}
            defaultPhone={customer?.phone || ""}
            serialOptions={serials.map((s) => ({
                serialNumber: s.serialNumber,
                productName: s.product.name,
            }))}
            staffOptions={staffOptions}
            managementCcNames={managementCcNames}
            history={history}
            companyPhone={companyInfo.companyPhone}
            companyEmail={companyInfo.companyEmail}
            companyName={companyInfo.companyName}
            managers={(customer?.managers || []).map((m) => ({
                id: m.id,
                name: m.name || m.email,
                email: m.email,
            }))}
        />
    );
}
