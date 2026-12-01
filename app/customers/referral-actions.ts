'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import { requireStaffSession, verifyActionPermission } from '@/lib/permissions';
import { logCustomerActivity } from '@/lib/customerLogger';

export type ReferrerType = 'COLLABORATOR' | 'ACQUAINTANCE' | 'PARTNER' | 'STAFF';
export type CommissionBasis = 'PAID' | 'REVENUE';

export interface CustomerGroupDTO {
    id: string;
    code: string | null;
    name: string;
    color: string;
    description: string | null;
    defaultDiscount: number;
    defaultCommissionRate: number;
    isActive: boolean;
    customerCount: number;
}

export interface CustomerReferrerDTO {
    id: string;
    code: string | null;
    name: string;
    type: ReferrerType;
    phone: string | null;
    email: string | null;
    company: string | null;
    bankName: string | null;
    bankAccount: string | null;
    bankAccountName: string | null;
    commissionRate: number;
    commissionBasis: CommissionBasis;
    linkedUserId: string | null;
    linkedUserName: string | null;
    notes: string | null;
    isActive: boolean;
    customerCount: number;
}

export interface ReferrerInvoiceDetail {
    id: string;
    code: string;
    date: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    debt: number;
    commissionBase: number;
    commissionAmount: number;
}

export interface ReferrerCustomerBreakdown {
    id: string;
    code: string | null;
    name: string;
    shortName: string | null;
    phone: string | null;
    groupName: string | null;
    groupColor: string | null;
    referredAt: string | null;
    referralNote: string | null;
    effectiveRate: number;
    isCustomRate: boolean;
    invoiceCount: number;
    revenue: number;
    paidAmount: number;
    debt: number;
    commissionBase: number;
    commissionAmount: number;
    invoices: ReferrerInvoiceDetail[];
}

export interface ReferrerReportRow {
    referrerId: string;
    code: string | null;
    name: string;
    type: ReferrerType;
    phone: string | null;
    email: string | null;
    company: string | null;
    bankName: string | null;
    bankAccount: string | null;
    bankAccountName: string | null;
    commissionRate: number;
    commissionBasis: CommissionBasis;
    isActive: boolean;
    customerCount: number;
    buyingCustomerCount: number;
    invoiceCount: number;
    totalRevenue: number;
    totalPaid: number;
    totalDebt: number;
    commissionBaseTotal: number;
    estimatedCommission: number;
    totalPaidCommission: number;
    remainingCommission: number;
    customers: ReferrerCustomerBreakdown[];
}

export interface GroupReportRow {
    groupId: string; // '__UNGROUPED__' for ungrouped
    code: string | null;
    name: string;
    color: string;
    description: string | null;
    customerCount: number;
    buyingCustomerCount: number;
    sharePercent: number;
    invoiceCount: number;
    totalRevenue: number;
    totalPaid: number;
    totalDebt: number;
    avgRevenuePerCustomer: number;
}

export interface CommissionPayoutDTO {
    id: string;
    code: string;
    referrerId: string;
    referrerName: string;
    referrerCode: string | null;
    referrerType: string;
    amount: number;
    periodFrom: string | null;
    periodTo: string | null;
    status: string;
    paymentMethod: string;
    paidAt: string;
    reference: string | null;
    notes: string | null;
    creatorName: string | null;
}

export interface CustomerGroupAndReferralReport {
    summary: {
        totalCustomers: number;
        referredCustomers: number;
        referredPercent: number;
        groupedCustomers: number;
        activeReferrers: number;
        totalRevenueAll: number;
        totalReferredRevenue: number;
        totalReferredPaid: number;
        totalEstimatedCommission: number;
        totalPaidCommission: number;
        totalRemainingCommission: number;
    };
    referrerRows: ReferrerReportRow[];
    groupRows: GroupReportRow[];
    payouts: CommissionPayoutDTO[];
}

// ---------------------------------------------------------------------------
// 1. CUSTOMER GROUPS CRUD
// ---------------------------------------------------------------------------

export async function getCustomerGroups(): Promise<CustomerGroupDTO[]> {
    await requireStaffSession();
    const groups = await prisma.customerGroup.findMany({
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        include: {
            _count: { select: { customers: true } },
        },
    });

    return groups.map((g) => ({
        id: g.id,
        code: g.code,
        name: g.name,
        color: g.color,
        description: g.description,
        defaultDiscount: g.defaultDiscount,
        defaultCommissionRate: g.defaultCommissionRate,
        isActive: g.isActive,
        customerCount: g._count.customers,
    }));
}

export async function createCustomerGroup(data: {
    code?: string | null;
    name: string;
    color?: string;
    description?: string | null;
    defaultDiscount?: number;
    defaultCommissionRate?: number;
}) {
    await verifyActionPermission('CUSTOMERS_CREATE');
    const name = data.name?.trim();
    if (!name) throw new Error('Tên nhóm khách hàng không được để trống.');

    let code = data.code?.trim()?.toUpperCase() || null;
    if (!code) {
        const count = await prisma.customerGroup.count();
        code = `NKH-${(count + 1).toString().padStart(3, '0')}`;
    }

    try {
        const created = await prisma.customerGroup.create({
            data: {
                code,
                name,
                color: data.color?.trim() || '#059669',
                description: data.description?.trim() || null,
                defaultDiscount: Math.max(0, Math.min(100, Number(data.defaultDiscount) || 0)),
                defaultCommissionRate: Math.max(0, Math.min(100, Number(data.defaultCommissionRate) || 0)),
            },
        });
        revalidatePath('/customers');
        return {
            id: created.id,
            code: created.code,
            name: created.name,
            color: created.color,
            description: created.description,
            defaultDiscount: created.defaultDiscount,
            defaultCommissionRate: created.defaultCommissionRate,
            isActive: created.isActive,
            customerCount: 0,
        } as CustomerGroupDTO;
    } catch (error: any) {
        if (error.code === 'P2002') {
            throw new Error(`Tên nhóm "${name}" hoặc mã "${code}" đã tồn tại.`);
        }
        throw new Error(error.message || 'Không thể tạo nhóm khách hàng.');
    }
}

export async function updateCustomerGroup(
    id: string,
    data: {
        code?: string | null;
        name: string;
        color?: string;
        description?: string | null;
        defaultDiscount?: number;
        defaultCommissionRate?: number;
        isActive?: boolean;
    }
) {
    await verifyActionPermission('CUSTOMERS_EDIT');
    const name = data.name?.trim();
    if (!name) throw new Error('Tên nhóm khách hàng không được để trống.');

    try {
        const updated = await prisma.customerGroup.update({
            where: { id },
            data: {
                code: data.code?.trim()?.toUpperCase() || null,
                name,
                color: data.color?.trim() || '#059669',
                description: data.description?.trim() || null,
                defaultDiscount: Math.max(0, Math.min(100, Number(data.defaultDiscount) || 0)),
                defaultCommissionRate: Math.max(0, Math.min(100, Number(data.defaultCommissionRate) || 0)),
                ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            },
            include: { _count: { select: { customers: true } } },
        });
        revalidatePath('/customers');
        return {
            id: updated.id,
            code: updated.code,
            name: updated.name,
            color: updated.color,
            description: updated.description,
            defaultDiscount: updated.defaultDiscount,
            defaultCommissionRate: updated.defaultCommissionRate,
            isActive: updated.isActive,
            customerCount: updated._count.customers,
        } as CustomerGroupDTO;
    } catch (error: any) {
        if (error.code === 'P2002') {
            throw new Error(`Tên nhóm "${name}" hoặc mã đã tồn tại.`);
        }
        throw new Error(error.message || 'Không thể cập nhật nhóm khách hàng.');
    }
}

export async function deleteCustomerGroup(id: string) {
    await verifyActionPermission('CUSTOMERS_DELETE');
    await prisma.customerGroup.delete({ where: { id } });
    revalidatePath('/customers');
    return { success: true };
}

// ---------------------------------------------------------------------------
// 2. CUSTOMER REFERRERS / COLLABORATORS (CTV) CRUD
// ---------------------------------------------------------------------------

export async function getCustomerReferrers(): Promise<CustomerReferrerDTO[]> {
    await requireStaffSession();
    const referrers = await prisma.customerReferrer.findMany({
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        include: {
            linkedUser: { select: { id: true, name: true } },
            _count: { select: { customers: true } },
        },
    });

    return referrers.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        type: (r.type as ReferrerType) || 'COLLABORATOR',
        phone: r.phone,
        email: r.email,
        company: r.company,
        bankName: r.bankName,
        bankAccount: r.bankAccount,
        bankAccountName: r.bankAccountName,
        commissionRate: r.commissionRate,
        commissionBasis: (r.commissionBasis as CommissionBasis) || 'PAID',
        linkedUserId: r.linkedUserId,
        linkedUserName: r.linkedUser?.name || null,
        notes: r.notes,
        isActive: r.isActive,
        customerCount: r._count.customers,
    }));
}

export async function createCustomerReferrer(data: {
    code?: string | null;
    name: string;
    type?: ReferrerType;
    phone?: string | null;
    email?: string | null;
    company?: string | null;
    bankName?: string | null;
    bankAccount?: string | null;
    bankAccountName?: string | null;
    commissionRate?: number;
    commissionBasis?: CommissionBasis;
    linkedUserId?: string | null;
    notes?: string | null;
}) {
    await verifyActionPermission('CUSTOMERS_CREATE');
    const name = data.name?.trim();
    if (!name) throw new Error('Tên người giới thiệu / CTV không được để trống.');

    const type: ReferrerType = data.type || 'COLLABORATOR';
    let code = data.code?.trim()?.toUpperCase() || null;
    if (!code) {
        const count = await prisma.customerReferrer.count();
        const prefix =
            type === 'PARTNER' ? 'DT' : type === 'ACQUAINTANCE' ? 'NQ' : type === 'STAFF' ? 'NV' : 'CTV';
        code = `${prefix}-${(count + 1).toString().padStart(3, '0')}`;
    }

    try {
        const created = await prisma.customerReferrer.create({
            data: {
                code,
                name,
                type,
                phone: data.phone?.trim() || null,
                email: data.email?.trim() || null,
                company: data.company?.trim() || null,
                bankName: data.bankName?.trim() || null,
                bankAccount: data.bankAccount?.trim() || null,
                bankAccountName: data.bankAccountName?.trim() || null,
                commissionRate: Math.max(0, Math.min(100, Number(data.commissionRate) || 0)),
                commissionBasis: data.commissionBasis === 'REVENUE' ? 'REVENUE' : 'PAID',
                linkedUserId: data.linkedUserId?.trim() || null,
                notes: data.notes?.trim() || null,
            },
            include: {
                linkedUser: { select: { id: true, name: true } },
            },
        });
        revalidatePath('/customers');
        return {
            id: created.id,
            code: created.code,
            name: created.name,
            type: created.type as ReferrerType,
            phone: created.phone,
            email: created.email,
            company: created.company,
            bankName: created.bankName,
            bankAccount: created.bankAccount,
            bankAccountName: created.bankAccountName,
            commissionRate: created.commissionRate,
            commissionBasis: created.commissionBasis as CommissionBasis,
            linkedUserId: created.linkedUserId,
            linkedUserName: created.linkedUser?.name || null,
            notes: created.notes,
            isActive: created.isActive,
            customerCount: 0,
        } as CustomerReferrerDTO;
    } catch (error: any) {
        if (error.code === 'P2002') {
            throw new Error(`Mã người giới thiệu "${code}" đã tồn tại.`);
        }
        throw new Error(error.message || 'Không thể tạo người giới thiệu / CTV.');
    }
}

export async function updateCustomerReferrer(
    id: string,
    data: {
        code?: string | null;
        name: string;
        type?: ReferrerType;
        phone?: string | null;
        email?: string | null;
        company?: string | null;
        bankName?: string | null;
        bankAccount?: string | null;
        bankAccountName?: string | null;
        commissionRate?: number;
        commissionBasis?: CommissionBasis;
        linkedUserId?: string | null;
        notes?: string | null;
        isActive?: boolean;
    }
) {
    await verifyActionPermission('CUSTOMERS_EDIT');
    const name = data.name?.trim();
    if (!name) throw new Error('Tên người giới thiệu / CTV không được để trống.');

    try {
        const updated = await prisma.customerReferrer.update({
            where: { id },
            data: {
                code: data.code?.trim()?.toUpperCase() || null,
                name,
                type: data.type || 'COLLABORATOR',
                phone: data.phone?.trim() || null,
                email: data.email?.trim() || null,
                company: data.company?.trim() || null,
                bankName: data.bankName?.trim() || null,
                bankAccount: data.bankAccount?.trim() || null,
                bankAccountName: data.bankAccountName?.trim() || null,
                commissionRate: Math.max(0, Math.min(100, Number(data.commissionRate) || 0)),
                commissionBasis: data.commissionBasis === 'REVENUE' ? 'REVENUE' : 'PAID',
                linkedUserId: data.linkedUserId?.trim() || null,
                notes: data.notes?.trim() || null,
                ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            },
            include: {
                linkedUser: { select: { id: true, name: true } },
                _count: { select: { customers: true } },
            },
        });
        revalidatePath('/customers');
        return {
            id: updated.id,
            code: updated.code,
            name: updated.name,
            type: updated.type as ReferrerType,
            phone: updated.phone,
            email: updated.email,
            company: updated.company,
            bankName: updated.bankName,
            bankAccount: updated.bankAccount,
            bankAccountName: updated.bankAccountName,
            commissionRate: updated.commissionRate,
            commissionBasis: updated.commissionBasis as CommissionBasis,
            linkedUserId: updated.linkedUserId,
            linkedUserName: updated.linkedUser?.name || null,
            notes: updated.notes,
            isActive: updated.isActive,
            customerCount: updated._count.customers,
        } as CustomerReferrerDTO;
    } catch (error: any) {
        if (error.code === 'P2002') {
            throw new Error(`Mã người giới thiệu đã tồn tại.`);
        }
        throw new Error(error.message || 'Không thể cập nhật thông tin người giới thiệu.');
    }
}

export async function deleteCustomerReferrer(id: string) {
    await verifyActionPermission('CUSTOMERS_DELETE');
    await prisma.customerReferrer.delete({ where: { id } });
    revalidatePath('/customers');
    return { success: true };
}

// ---------------------------------------------------------------------------
// 3. BULK ASSIGN GROUP / REFERRER TO EXISTING CUSTOMERS
// ---------------------------------------------------------------------------

export async function bulkAssignCustomersMetadata(params: {
    customerIds: string[];
    groupId?: string | null; // undefined = don't touch; '' or null = clear
    referrerId?: string | null; // undefined = don't touch; '' or null = clear
    referralCommissionRate?: number | null; // undefined = don't touch
}) {
    await verifyActionPermission('CUSTOMERS_EDIT');
    const session = await getServerSession(authOptions);
    if (!params.customerIds || params.customerIds.length === 0) {
        throw new Error('Vui lòng chọn ít nhất một khách hàng.');
    }

    const updateData: any = {};
    if (params.groupId !== undefined) {
        updateData.groupId = params.groupId?.trim() || null;
    }
    if (params.referrerId !== undefined) {
        const refId = params.referrerId?.trim() || null;
        updateData.referrerId = refId;
        if (refId) {
            updateData.referredAt = new Date();
        }
    }
    if (params.referralCommissionRate !== undefined) {
        updateData.referralCommissionRate =
            params.referralCommissionRate === null || Number.isNaN(params.referralCommissionRate)
                ? null
                : Math.max(0, Math.min(100, Number(params.referralCommissionRate)));
    }

    if (Object.keys(updateData).length === 0) {
        throw new Error('Chưa chọn thông tin Nhóm khách hàng hoặc Người giới thiệu để gán.');
    }

    const result = await prisma.customer.updateMany({
        where: { id: { in: params.customerIds } },
        data: updateData,
    });

    if (session?.user?.id && params.customerIds.length <= 50) {
        const detailsParts: string[] = [];
        if (params.groupId !== undefined) {
            detailsParts.push(params.groupId ? 'cập nhật Nhóm khách hàng' : 'gỡ Nhóm khách hàng');
        }
        if (params.referrerId !== undefined) {
            detailsParts.push(params.referrerId ? 'cập nhật Người giới thiệu / CTV' : 'gỡ Người giới thiệu');
        }
        await Promise.all(
            params.customerIds.map((cid) =>
                logCustomerActivity(
                    cid,
                    session.user.id,
                    'PHÂN_LOẠI_HÀNG_LOẠT',
                    `Gán hàng loạt: ${detailsParts.join(' & ')}`
                ).catch(() => {})
            )
        );
    }

    revalidatePath('/customers');
    return { updatedCount: result.count };
}

// ---------------------------------------------------------------------------
// 4. GROUP & REFERRAL COMMISSION REPORT
// ---------------------------------------------------------------------------

export async function getCustomerGroupAndReferralReport(params?: {
    dateFrom?: string | null;
    dateTo?: string | null;
}): Promise<CustomerGroupAndReferralReport> {
    const currentUser = await requireStaffSession();
    const permissions = (currentUser.permissions as string[]) || [];
    const isAdminOrManager =
        currentUser.role === 'ADMIN' ||
        currentUser.role === 'MANAGER' ||
        permissions.includes('CUSTOMERS_VIEW_ALL');

    const dateFrom = params?.dateFrom ? new Date(`${params.dateFrom}T00:00:00.000Z`) : null;
    const dateTo = params?.dateTo ? new Date(`${params.dateTo}T23:59:59.999Z`) : null;

    const invoiceWhere: any = {
        status: { notIn: ['DRAFT', 'CANCELLED'] },
    };
    if (dateFrom || dateTo) {
        invoiceWhere.date = {};
        if (dateFrom) invoiceWhere.date.gte = dateFrom;
        if (dateTo) invoiceWhere.date.lte = dateTo;
    }

    const customerScopeWhere: any = !isAdminOrManager
        ? {
              OR: [
                  { activityLogs: { some: { userId: currentUser.id } } },
                  { managers: { some: { id: currentUser.id } } },
                  { quotes: { some: { creatorId: currentUser.id } } },
                  { contracts: { some: { creatorId: currentUser.id } } },
                  { leads: { some: { creatorId: currentUser.id } } },
                  {
                      salesInvoices: {
                          some: {
                              OR: [{ creatorId: currentUser.id }, { salespersonId: currentUser.id }],
                          },
                      },
                  },
              ],
          }
        : {};

    const payoutWhere: any = {};
    if (dateFrom || dateTo) {
        payoutWhere.paidAt = {};
        if (dateFrom) payoutWhere.paidAt.gte = dateFrom;
        if (dateTo) payoutWhere.paidAt.lte = dateTo;
    }

    const [customers, groups, referrers, payouts] = await Promise.all([
        prisma.customer.findMany({
            where: customerScopeWhere,
            select: {
                id: true,
                code: true,
                name: true,
                shortName: true,
                phone: true,
                groupId: true,
                referrerId: true,
                referralCommissionRate: true,
                referralNote: true,
                referredAt: true,
                group: { select: { id: true, code: true, name: true, color: true } },
                salesInvoices: {
                    where: invoiceWhere,
                    select: {
                        id: true,
                        code: true,
                        date: true,
                        status: true,
                        totalAmount: true,
                        paidAmount: true,
                    },
                    orderBy: { date: 'desc' },
                },
            },
        }),
        prisma.customerGroup.findMany({
            orderBy: { name: 'asc' },
        }),
        prisma.customerReferrer.findMany({
            orderBy: { name: 'asc' },
        }),
        prisma.referralCommissionPayout.findMany({
            where: payoutWhere,
            include: {
                referrer: { select: { id: true, code: true, name: true, type: true } },
                creator: { select: { id: true, name: true } },
            },
            orderBy: { paidAt: 'desc' },
        }),
    ]);

    // Map paid commission by referrerId
    const paidCommissionByReferrer = new Map<string, number>();
    for (const p of payouts) {
        if (p.status !== 'CANCELLED') {
            paidCommissionByReferrer.set(
                p.referrerId,
                (paidCommissionByReferrer.get(p.referrerId) || 0) + (Number(p.amount) || 0)
            );
        }
    }

    // Build Referrer Map
    const referrerMap = new Map<string, ReferrerReportRow>();
    for (const r of referrers) {
        referrerMap.set(r.id, {
            referrerId: r.id,
            code: r.code,
            name: r.name,
            type: (r.type as ReferrerType) || 'COLLABORATOR',
            phone: r.phone,
            email: r.email,
            company: r.company,
            bankName: r.bankName,
            bankAccount: r.bankAccount,
            bankAccountName: r.bankAccountName,
            commissionRate: r.commissionRate,
            commissionBasis: (r.commissionBasis as CommissionBasis) || 'PAID',
            isActive: r.isActive,
            customerCount: 0,
            buyingCustomerCount: 0,
            invoiceCount: 0,
            totalRevenue: 0,
            totalPaid: 0,
            totalDebt: 0,
            commissionBaseTotal: 0,
            estimatedCommission: 0,
            totalPaidCommission: paidCommissionByReferrer.get(r.id) || 0,
            remainingCommission: 0,
            customers: [],
        });
    }

    // Build Group Map
    const groupMap = new Map<string, GroupReportRow>();
    for (const g of groups) {
        groupMap.set(g.id, {
            groupId: g.id,
            code: g.code,
            name: g.name,
            color: g.color,
            description: g.description,
            customerCount: 0,
            buyingCustomerCount: 0,
            sharePercent: 0,
            invoiceCount: 0,
            totalRevenue: 0,
            totalPaid: 0,
            totalDebt: 0,
            avgRevenuePerCustomer: 0,
        });
    }
    const ungroupedRow: GroupReportRow = {
        groupId: '__UNGROUPED__',
        code: null,
        name: 'Chưa phân nhóm',
        color: '#94a3b8',
        description: 'Khách hàng chưa được gán vào nhóm phân loại',
        customerCount: 0,
        buyingCustomerCount: 0,
        sharePercent: 0,
        invoiceCount: 0,
        totalRevenue: 0,
        totalPaid: 0,
        totalDebt: 0,
        avgRevenuePerCustomer: 0,
    };

    let totalRevenueAll = 0;
    let referredCustomersCount = 0;
    let groupedCustomersCount = 0;

    for (const c of customers) {
        const invoices = c.salesInvoices || [];
        const cRevenue = invoices.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0);
        const cPaid = invoices.reduce((sum, inv) => sum + (Number(inv.paidAmount) || 0), 0);
        const cDebt = Math.max(0, cRevenue - cPaid);
        const hasBought = cRevenue > 0;
        totalRevenueAll += cRevenue;

        // Group aggregation
        const gRow = c.groupId && groupMap.has(c.groupId) ? groupMap.get(c.groupId)! : ungroupedRow;
        if (c.groupId && groupMap.has(c.groupId)) {
            groupedCustomersCount++;
        }
        gRow.customerCount++;
        if (hasBought) gRow.buyingCustomerCount++;
        gRow.invoiceCount += invoices.length;
        gRow.totalRevenue += cRevenue;
        gRow.totalPaid += cPaid;
        gRow.totalDebt += cDebt;

        // Referrer aggregation
        if (c.referrerId && referrerMap.has(c.referrerId)) {
            referredCustomersCount++;
            const rRow = referrerMap.get(c.referrerId)!;
            const isCustomRate = c.referralCommissionRate !== null && c.referralCommissionRate !== undefined;
            const effectiveRate = isCustomRate ? Number(c.referralCommissionRate) : Number(rRow.commissionRate) || 0;
            const basis = rRow.commissionBasis;

            const invoiceDetails: ReferrerInvoiceDetail[] = invoices.map((inv) => {
                const invRev = Number(inv.totalAmount) || 0;
                const invPaid = Number(inv.paidAmount) || 0;
                const invBase = basis === 'REVENUE' ? invRev : invPaid;
                const invComm = Math.round((invBase * effectiveRate) / 100);
                return {
                    id: inv.id,
                    code: inv.code,
                    date: inv.date.toISOString(),
                    status: inv.status,
                    totalAmount: invRev,
                    paidAmount: invPaid,
                    debt: Math.max(0, invRev - invPaid),
                    commissionBase: invBase,
                    commissionAmount: invComm,
                };
            });

            const cCommBase = basis === 'REVENUE' ? cRevenue : cPaid;
            const cCommAmount = Math.round((cCommBase * effectiveRate) / 100);

            rRow.customerCount++;
            if (hasBought) rRow.buyingCustomerCount++;
            rRow.invoiceCount += invoices.length;
            rRow.totalRevenue += cRevenue;
            rRow.totalPaid += cPaid;
            rRow.totalDebt += cDebt;
            rRow.commissionBaseTotal += cCommBase;
            rRow.estimatedCommission += cCommAmount;

            rRow.customers.push({
                id: c.id,
                code: c.code,
                name: c.name,
                shortName: c.shortName,
                phone: c.phone,
                groupName: c.group?.name || null,
                groupColor: c.group?.color || null,
                referredAt: c.referredAt ? c.referredAt.toISOString() : null,
                referralNote: c.referralNote,
                effectiveRate,
                isCustomRate,
                invoiceCount: invoices.length,
                revenue: cRevenue,
                paidAmount: cPaid,
                debt: cDebt,
                commissionBase: cCommBase,
                commissionAmount: cCommAmount,
                invoices: invoiceDetails,
            });
        }
    }

    const totalCustomers = customers.length;

    const referrerRows = Array.from(referrerMap.values())
        .map((r) => {
            r.remainingCommission = r.estimatedCommission - r.totalPaidCommission;
            r.customers.sort((a, b) => b.revenue - a.revenue);
            return r;
        })
        .sort((a, b) => b.totalRevenue - a.totalRevenue || b.customerCount - a.customerCount);

    const groupRows = [
        ...Array.from(groupMap.values()),
        ...(ungroupedRow.customerCount > 0 ? [ungroupedRow] : []),
    ]
        .map((g) => ({
            ...g,
            sharePercent: totalCustomers > 0 ? Math.round((g.customerCount / totalCustomers) * 1000) / 10 : 0,
            avgRevenuePerCustomer: g.customerCount > 0 ? Math.round(g.totalRevenue / g.customerCount) : 0,
        }))
        .sort((a, b) => b.totalRevenue - a.totalRevenue || b.customerCount - a.customerCount);

    const totalReferredRevenue = referrerRows.reduce((s, r) => s + r.totalRevenue, 0);
    const totalReferredPaid = referrerRows.reduce((s, r) => s + r.totalPaid, 0);
    const totalEstimatedCommission = referrerRows.reduce((s, r) => s + r.estimatedCommission, 0);
    const totalPaidCommission = referrerRows.reduce((s, r) => s + r.totalPaidCommission, 0);

    return {
        summary: {
            totalCustomers,
            referredCustomers: referredCustomersCount,
            referredPercent: totalCustomers > 0 ? Math.round((referredCustomersCount / totalCustomers) * 1000) / 10 : 0,
            groupedCustomers: groupedCustomersCount,
            activeReferrers: referrerRows.filter((r) => r.customerCount > 0).length,
            totalRevenueAll,
            totalReferredRevenue,
            totalReferredPaid,
            totalEstimatedCommission,
            totalPaidCommission,
            totalRemainingCommission: totalEstimatedCommission - totalPaidCommission,
        },
        referrerRows,
        groupRows,
        payouts: payouts.map((p) => ({
            id: p.id,
            code: p.code,
            referrerId: p.referrerId,
            referrerName: p.referrer.name,
            referrerCode: p.referrer.code,
            referrerType: p.referrer.type,
            amount: p.amount,
            periodFrom: p.periodFrom ? p.periodFrom.toISOString() : null,
            periodTo: p.periodTo ? p.periodTo.toISOString() : null,
            status: p.status,
            paymentMethod: p.paymentMethod,
            paidAt: p.paidAt.toISOString(),
            reference: p.reference,
            notes: p.notes,
            creatorName: p.creator?.name || null,
        })),
    };
}

// ---------------------------------------------------------------------------
// 5. COMMISSION PAYOUTS
// ---------------------------------------------------------------------------

export async function createCommissionPayout(data: {
    referrerId: string;
    amount: number;
    periodFrom?: string | null;
    periodTo?: string | null;
    paymentMethod?: 'BANK_TRANSFER' | 'CASH';
    paidAt?: string | null;
    reference?: string | null;
    notes?: string | null;
}) {
    await verifyActionPermission('CUSTOMERS_EDIT');
    const session = await getServerSession(authOptions);
    if (!data.referrerId) throw new Error('Thiếu thông tin người nhận hoa hồng.');
    const amount = Number(data.amount) || 0;
    if (amount <= 0) throw new Error('Số tiền chi hoa hồng phải lớn hơn 0.');

    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const count = await prisma.referralCommissionPayout.count();
    const code = `HH-${ym}-${String(count + 1).padStart(4, '0')}`;

    const created = await prisma.referralCommissionPayout.create({
        data: {
            code,
            referrerId: data.referrerId,
            amount,
            periodFrom: data.periodFrom ? new Date(`${data.periodFrom}T00:00:00.000Z`) : null,
            periodTo: data.periodTo ? new Date(`${data.periodTo}T23:59:59.999Z`) : null,
            status: 'PAID',
            paymentMethod: data.paymentMethod === 'CASH' ? 'CASH' : 'BANK_TRANSFER',
            paidAt: data.paidAt ? new Date(data.paidAt) : now,
            reference: data.reference?.trim() || null,
            notes: data.notes?.trim() || null,
            creatorId: session?.user?.id || null,
        },
        include: {
            referrer: { select: { id: true, code: true, name: true, type: true } },
            creator: { select: { id: true, name: true } },
        },
    });

    revalidatePath('/customers');
    return {
        id: created.id,
        code: created.code,
        referrerId: created.referrerId,
        referrerName: created.referrer.name,
        referrerCode: created.referrer.code,
        referrerType: created.referrer.type,
        amount: created.amount,
        periodFrom: created.periodFrom ? created.periodFrom.toISOString() : null,
        periodTo: created.periodTo ? created.periodTo.toISOString() : null,
        status: created.status,
        paymentMethod: created.paymentMethod,
        paidAt: created.paidAt.toISOString(),
        reference: created.reference,
        notes: created.notes,
        creatorName: created.creator?.name || null,
    } as CommissionPayoutDTO;
}

export async function deleteCommissionPayout(id: string) {
    await verifyActionPermission('CUSTOMERS_DELETE');
    await prisma.referralCommissionPayout.delete({ where: { id } });
    revalidatePath('/customers');
    return { success: true };
}
