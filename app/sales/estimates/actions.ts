'use server';
import { formatDate } from '@/lib/utils/formatters';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { logCustomerActivity } from '@/lib/customerLogger';
import { buildViewFilter, verifyActionPermission, verifyActionOwnership, requireStaffSession } from '@/lib/permissions';
import { verifyViewOwnership } from '@/lib/prisma-safe';
import { getNextInvoiceCode } from '../invoices/actions';
import { createNotification } from '@/app/notifications/actions';

const itemSchema = z.object({
    id: z.string().optional(),
    productId: z.string().optional(),
    customName: z.string().optional(),
    description: z.string().optional(),
    unit: z.string().optional(),
    quantity: z.number().min(1, "Quantity must be at least 1"),
    unitPrice: z.number().min(0, "Unit price must be >= 0"),
    taxRate: z.number().min(0, "Tax rate must be >= 0"),
    totalPrice: z.number().min(0, "Total price must be >= 0")
});

const estimateSchema = z.object({
    code: z.string().min(1, "Code is required"),
    date: z.string().transform((str) => new Date(str)),
    validUntil: z.string().optional().transform((str) => str ? new Date(str) : null),
    status: z.string().default("DRAFT"),
    notes: z.string().optional(),
    tags: z.string().optional(),
    customerId: z.string().optional().nullable(),
    subTotal: z.number().min(0, "Subtotal must be >= 0"),
    taxAmount: z.number().min(0, "Tax amount must be >= 0"),
    totalAmount: z.number().min(0, "Total amount must be >= 0"),
    items: z.array(itemSchema).min(1, "At least one item is required") // Custom validator
});

const estimateDetailedInclude = {
    customer: true,
    lead: { select: { id: true, code: true, name: true, company: true, contactName: true, phone: true, email: true } },
    creator: { select: { id: true, name: true, email: true, avatar: true, role: true } },
    salesperson: { select: { id: true, name: true, email: true, avatar: true, role: true } },
    projects: true,
    items: {
        include: { product: true }
    },
    EmailLog: {
        select: { id: true, status: true, openedAt: true, createdAt: true },
        orderBy: { createdAt: 'desc' as const },
        take: 5
    }
};

export async function getSalesEstimateById(id: string) {
    try {
        const estimate = await prisma.salesEstimate.findUnique({
            where: { id },
            include: {
                ...estimateDetailedInclude,
                managers: { select: { id: true } }
            }
        });

        if (!estimate) {
            return { success: false, error: 'Không tìm thấy báo giá.' };
        }

        await verifyViewOwnership(
            'SALES_ESTIMATES',
            estimate.creatorId,
            estimate.managers.map((m) => m.id)
        );

        return { success: true, data: estimate };
    } catch (error: any) {
        console.error('Lỗi khi lấy chi tiết báo giá:', error);
        return { success: false, error: error.message };
    }
}

export async function logSalesEstimateActivity(estimateId: string, _userId: string, action: string, details?: string) {
    try {
        const staffUser = await requireStaffSession(false);
        if (!staffUser) return;
        await prisma.salesEstimateActivityLog.create({
            data: { estimateId, userId: staffUser.id, action, details }
        });
    } catch (e) {
        console.error("Failed to log activity:", e);
    }
}

import { sendEmailWithTracking } from '@/lib/mailer';

export async function sendEstimateEmail(
    estimateId: string,
    toEmail: string,
    subject: string,
    htmlBody: string,
    attachmentName?: string,
    attachmentBase64?: string
) {
    try {
        const estimate = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { customer: true, managers: { select: { id: true } } }
        });

        if (!estimate) {
            return { success: false, error: "Báo giá không tồn tại." };
        }

        const staffUser = await verifyViewOwnership(
            'SALES_ESTIMATES',
            estimate.creatorId,
            estimate.managers.map((m) => m.id)
        );
        const senderId = staffUser.id;

        const res = await sendEmailWithTracking({
            to: toEmail,
            subject,
            htmlBody,
            senderId,
            customerId: estimate.customerId || undefined,
            estimateId: estimate.id,
            attachmentName,
            attachmentBase64
        });

        if (res.success) {
            await logSalesEstimateActivity(estimate.id, senderId, 'EMAIL_SENT', `Đã gửi email báo giá tới ${toEmail} với tiêu đề "${subject}"`);
            // Automatically mark SENT if DRAFT
            if (estimate.status === 'DRAFT') {
                await updateSalesEstimateStatus(estimate.id, 'SENT');
            }
            revalidatePath(`/sales/estimates/${estimateId}`);
            return { success: true };
        } else {
            return { success: false, error: res.error };
        }
    } catch (error: any) {
        console.error("sendEstimateEmail error:", error);
        return { success: false, error: "Lỗi hệ thống khi gửi email." };
    }
}

async function ensureCustomProductsExist(tx: any, items: any[], context: 'PURCHASE' | 'SALES') {
    if (!items || items.length === 0) return;

    for (const item of items) {
        // Nếu người dùng chọn KHÔNG lưu vào kho (sản phẩm dùng 1 lần)
        if (item.saveToInventory === false || item.isOneTime === true) {
            item.productId = null;
            continue;
        }

        const customName = (item.customName || item.productName || '').trim();
        const isExternalOrCustom = (!item.productId || item.productId === 'EXTERNAL') && customName.length > 0;

        if (isExternalOrCustom) {
            let product = await tx.product.findFirst({
                where: { name: customName }
            });

            if (product) {
                item.productId = product.id;
                if (!item.unit && product.unit) item.unit = product.unit;

                if (context === 'SALES' && product.salePrice === 0 && item.unitPrice > 0) {
                    await tx.product.update({
                        where: { id: product.id },
                        data: { salePrice: item.unitPrice }
                    });
                } else if (context === 'PURCHASE' && product.importPrice === 0 && item.unitPrice > 0) {
                    await tx.product.update({
                        where: { id: product.id },
                        data: { importPrice: item.unitPrice }
                    });
                }
            } else {
                const count = await tx.product.count();
                let sku = `SP-${(count + 1).toString().padStart(6, '0')}`;
                let duplicateSku = await tx.product.findUnique({ where: { sku } });
                let step = 1;
                while (duplicateSku) {
                    sku = `SP-${(count + 1 + step).toString().padStart(6, '0')}`;
                    duplicateSku = await tx.product.findUnique({ where: { sku } });
                    step++;
                }

                const salePrice = context === 'SALES' ? (item.unitPrice || 0) : 0;
                const importPrice = context === 'PURCHASE' ? (item.unitPrice || 0) : 0;
                const unit = (item.unit && item.unit.trim()) ? item.unit.trim() : 'Cái';

                const newProduct = await tx.product.create({
                    data: {
                        sku,
                        name: customName,
                        type: 'PRODUCT',
                        unit,
                        taxRate: item.taxRate !== undefined ? item.taxRate : 0,
                        salePrice,
                        importPrice,
                        description: item.description || null,
                        isActive: true
                    }
                });

                const defaultWarehouse = await tx.warehouse.findFirst({ where: { isDefault: true } })
                    || await tx.warehouse.findFirst();
                if (defaultWarehouse) {
                    const existingInv = await tx.inventory.findUnique({
                        where: {
                            productId_warehouseId: {
                                productId: newProduct.id,
                                warehouseId: defaultWarehouse.id
                            }
                        }
                    });
                    if (!existingInv) {
                        await tx.inventory.create({
                            data: {
                                productId: newProduct.id,
                                warehouseId: defaultWarehouse.id,
                                quantity: 0
                            }
                        });
                    }
                }

                item.productId = newProduct.id;
            }
        }
    }
}

export async function submitSalesEstimate(creatorId: string, formData: any) {
    try {
        const user = await verifyActionPermission('SALES_ESTIMATES_CREATE');
        const actualCreatorId = user ? (user as any).id : creatorId;

        if ((!formData.customerId && !formData.leadId) || !formData.items || formData.items.length === 0) {
            return { success: false, error: "Thiếu thông tin bắt buộc." };
        }

        // Tự động tạo sản phẩm vào kho/danh mục nếu là nhập tự do
        await ensureCustomProductsExist(prisma, formData.items, 'SALES');

        let finalCode = (formData.code || '').trim();
        if (!finalCode) {
            finalCode = await getNextEstimateCode();
        } else {
            const existing = await prisma.salesEstimate.findUnique({ where: { code: finalCode } });
            if (existing) {
                finalCode = await getNextEstimateCode();
            }
        }

        // Safety guarantee against unique constraint collisions
        let checkExist = await prisma.salesEstimate.findUnique({ where: { code: finalCode } });
        let step = 1;
        const originalBaseCode = finalCode;
        while (checkExist) {
            finalCode = `${originalBaseCode}-${step}`;
            checkExist = await prisma.salesEstimate.findUnique({ where: { code: finalCode } });
            step++;
        }

        const estimate = await prisma.salesEstimate.create({
            data: {
                code: finalCode,
                date: new Date(formData.date),
                validUntil: formData.validUntil ? new Date(formData.validUntil) : null,
                status: formData.status || "DRAFT",
                templateType: formData.templateType || 'STANDARD',
                notes: formData.notes,
                tags: formData.tags || null,
                customerId: formData.customerId || null,
                subTotal: formData.subTotal,
                taxAmount: formData.taxAmount,
                totalAmount: formData.totalAmount,
                creatorId: actualCreatorId,
                salespersonId: formData.salespersonId || actualCreatorId,
                leadId: formData.leadId || null,
                projects: formData.projectId ? { connect: [{ id: formData.projectId }] } : undefined,
                items: {
                    create: formData.items.map((item: any) => ({
                        productId: item.productId || null,
                        customName: item.customName || null,
                        description: item.description || null,
                        unit: item.unit || null,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate || 0,
                        taxAmount: item.taxAmount || 0,
                        totalPrice: item.totalPrice,
                        isSubItem: item.isSubItem || false,
                        origin: item.origin || null,
                        warranty: item.warranty || null,
                        manufacture: item.manufacture || null,
                        imageUrl: item.imageUrl || null,
                        laborPrice: item.laborPrice || 0
                    }))
                }
            },
            include: estimateDetailedInclude
        });

        await logSalesEstimateActivity(estimate.id, actualCreatorId, 'CREATED', 'Tạo Báo giá mới');

        // Log to unified Customer History if customer is linked
        if (formData.customerId) {
            await logCustomerActivity(formData.customerId, actualCreatorId, 'TẠO_BÁO_GIÁ', `Tạo Báo giá: ${finalCode}`);
        }

        // Log to Lead History and recalculate Lead Score if created from lead
        if (formData.leadId) {
            try {
                await prisma.leadActivityLog.create({
                    data: {
                        leadId: formData.leadId,
                        userId: actualCreatorId,
                        action: 'TẠO_BÁO_GIÁ',
                        details: `Đã tạo báo giá ${finalCode} trị giá ${new Intl.NumberFormat('vi-VN').format(formData.totalAmount || 0)} đ`
                    }
                });
                const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
                await calculateLeadScore(formData.leadId);
            } catch (e) {
                console.error('Lỗi cập nhật điểm Lead sau tạo báo giá:', e);
            }
        }

        revalidatePath('/sales/estimates');
        return { success: true, data: estimate };
    } catch (error: any) {
        console.error("Lỗi khi tạo Báo Giá Kinh Doanh:", error);
        return { success: false, error: error.message };
    }
}

export async function updateSalesEstimate(id: string, formData: any) {
    try {
        const staffUser = await requireStaffSession();
        const userId = staffUser.id;

        if (!formData.code || (!formData.customerId && !formData.leadId) || !formData.items || formData.items.length === 0) {
            return { success: false, error: "Thiếu thông tin bắt buộc." };
        }

        const oldEstimate = await prisma.salesEstimate.findUnique({
            where: { id },
            include: { items: { include: { product: true } }, customer: true, managers: { select: { id: true } } }
        });

        if (!oldEstimate) {
            return { success: false, error: "Không tìm thấy báo giá." };
        }
        
        await verifyActionOwnership(
            'SALES_ESTIMATES',
            'EDIT',
            oldEstimate.creatorId,
            oldEstimate.managers.map((m) => m.id)
        );

        // Tự động tạo sản phẩm vào kho/danh mục nếu là nhập tự do (chỉ sau khi đã xác thực quyền)
        await ensureCustomProductsExist(prisma, formData.items, 'SALES');

        const changes: string[] = [];

        // So sánh khách hàng
        if (oldEstimate.customerId !== formData.customerId) {
            const newCustomer = await prisma.customer.findUnique({ where: { id: formData.customerId } });
            changes.push(`Đổi Khách hàng từ **${oldEstimate.customer?.name}** sang **${newCustomer?.name}**`);
        }

        // So sánh người báo giá
        if (oldEstimate.salespersonId !== formData.salespersonId) {
            const oldSalesperson = oldEstimate.salespersonId ? await prisma.user.findUnique({ where: { id: oldEstimate.salespersonId } }) : null;
            const newSalesperson = formData.salespersonId ? await prisma.user.findUnique({ where: { id: formData.salespersonId } }) : null;
            changes.push(`Đổi Người báo giá từ **${oldSalesperson?.name || 'Không có'}** sang **${newSalesperson?.name || 'Không có'}**`);
        }

        // Handle timezone offset to get correct local date string (YYYY-MM-DD)
        const getLocalDateStr = (d: Date) => {
            const offset = d.getTimezoneOffset() * 60000;
            return new Date(d.getTime() - offset).toISOString().split('T')[0];
        };

        // So sánh ngày
        const oldDateStr = getLocalDateStr(oldEstimate.date);
        const newDateStr = getLocalDateStr(new Date(formData.date));
        if (oldDateStr !== newDateStr) {
            const fmtOld = formatDate(oldEstimate.date);
            const fmtNew = formatDate(new Date(formData.date));
            changes.push(`Đổi Ngày báo giá từ **${fmtOld}** sang **${fmtNew}**`);
        }

        // So sánh ngày hết hạn
        const oldValidStr = oldEstimate.validUntil ? getLocalDateStr(oldEstimate.validUntil) : null;
        const newValidStr = formData.validUntil ? getLocalDateStr(new Date(formData.validUntil)) : null;
        if (oldValidStr !== newValidStr) {
            const fmtOld = oldEstimate.validUntil ? formatDate(oldEstimate.validUntil) : 'Không có';
            const fmtNew = formData.validUntil ? formatDate(new Date(formData.validUntil)) : 'Không có';
            changes.push(`Đổi Ngày hết hạn từ **${fmtOld}** sang **${fmtNew}**`);
        }

        // So sánh ghi chú
        if ((oldEstimate.notes || '') !== (formData.notes || '')) {
            changes.push(`Đã thay đổi **Ghi chú**`);
        }

        // Thu thập thông tin sản phẩm
        const oldItemsMap = new Map(oldEstimate.items.map((item: any) => [item.productId || item.customName, item]));
        const newItemsMap = new Map((formData.items as any[]).map((item: any) => [item.productId || item.customName, item]));

        // Kiểm tra xóa sản phẩm & sửa sản phẩm
        const deletedProducts: string[] = [];
        for (const [key, oldItem] of Array.from(oldItemsMap.entries())) {
            const newItem = newItemsMap.get(key);
            const itemName = oldItem.customName || oldItem.product?.name || 'Sản phẩm tự do';
            if (!newItem) {
                deletedProducts.push(itemName);
            } else {
                let itemChanges: string[] = [];
                if (oldItem.quantity !== newItem.quantity) {
                    itemChanges.push(`số lượng (${oldItem.quantity} ➔ ${newItem.quantity})`);
                }
                if (oldItem.unitPrice !== newItem.unitPrice) {
                    itemChanges.push(`đơn giá (${oldItem.unitPrice.toLocaleString('vi-VN')} ➔ ${newItem.unitPrice.toLocaleString('vi-VN')})`);
                }
                if ((oldItem.taxRate ?? 0) !== (newItem.taxRate ?? 0)) {
                    const oldT = oldItem.taxRate === -1 ? 'KCT' : `${oldItem.taxRate ?? 0}%`;
                    const newT = newItem.taxRate === -1 ? 'KCT' : `${newItem.taxRate ?? 0}%`;
                    itemChanges.push(`thuế (${oldT} ➔ ${newT})`);
                }
                if (itemChanges.length > 0) {
                    changes.push(`Cập nhật **${itemName}**: ${itemChanges.join(', ')}`);
                }
            }
        }

        if (deletedProducts.length > 0) {
            changes.push(`Xóa sản phẩm: **${deletedProducts.join(', ')}**`);
        }

        // Kiểm tra thêm sản phẩm mới
        const newKeys = Array.from(newItemsMap.keys()).filter(key => !oldItemsMap.has(key));
        if (newKeys.length > 0) {
            changes.push(`Thêm ${newKeys.length} dòng sản phẩm mới`);
        }

        const estimate = await prisma.salesEstimate.update({
            where: { id },
            data: {
                code: formData.code,
                date: new Date(formData.date),
                validUntil: formData.validUntil ? new Date(formData.validUntil) : null,
                status: formData.status || "DRAFT",
                templateType: formData.templateType || 'STANDARD',
                notes: formData.notes,
                tags: formData.tags || null,
                customerId: formData.customerId || null,
                subTotal: formData.subTotal,
                taxAmount: formData.taxAmount,
                totalAmount: formData.totalAmount,
                salespersonId: formData.salespersonId || null,
                leadId: formData.leadId || null,
                projects: formData.projectId ? { connect: [{ id: formData.projectId }] } : undefined,
                items: {
                    deleteMany: {},
                    create: formData.items.map((item: any) => ({
                        productId: item.productId || null,
                        customName: item.customName || null,
                        description: item.description || null,
                        unit: item.unit || null,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        taxRate: item.taxRate || 0,
                        taxAmount: item.taxAmount || 0,
                        totalPrice: item.totalPrice,
                        isSubItem: item.isSubItem || false,
                        origin: item.origin || null,
                        warranty: item.warranty || null,
                        manufacture: item.manufacture || null,
                        imageUrl: item.imageUrl || null,
                        laborPrice: item.laborPrice || 0
                    }))
                }
            },
            include: estimateDetailedInclude
        });

        const customDetails = changes.length > 0 ? JSON.stringify({ diffs: changes }) : 'Cập nhật nội dung Báo giá';

        await logSalesEstimateActivity(estimate.id, userId, 'UPDATED', customDetails);

        revalidatePath('/sales/estimates');
        return { success: true, data: estimate };
    } catch (error: any) {
        console.error("Lỗi khi cập nhật Báo Giá Kinh Doanh:", error);
        return { success: false, error: error.message };
    }
}

export async function getSalesEstimates(employeeId?: string) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) return [];

        const permissions = session.user.permissions as string[] || [];
        const viewAll = permissions.includes('SALES_ESTIMATES_VIEW_ALL');
        const viewOwn = permissions.includes('SALES_ESTIMATES_VIEW_OWN');

        if (!viewAll && !viewOwn) return [];

        let whereClause: any = {};

        if (viewAll) {
            if (employeeId) {
                whereClause = {
                    OR: [
                        { creatorId: employeeId },
                        { salespersonId: employeeId }
                    ]
                };
            }
        } else if (viewOwn) {
            whereClause = {
                OR: [
                    { creatorId: session.user.id },
                    { salespersonId: session.user.id },
                    { managers: { some: { id: session.user.id } } }
                ]
            };
        }

        const estimates = await prisma.salesEstimate.findMany({
            where: whereClause,
            include: estimateDetailedInclude,
            orderBy: [
                { createdAt: 'desc' },
                { id: 'desc' }
            ]
        });

        // Lazy evaluate EXPIRED status
        const todayAtMidnight = new Date();
        todayAtMidnight.setHours(0, 0, 0, 0);

        const expiredEstimateIds = estimates
            .filter(e => e.status === 'SENT' && e.validUntil && new Date(e.validUntil).setHours(0, 0, 0, 0) < todayAtMidnight.getTime())
            .map(e => e.id);

        if (expiredEstimateIds.length > 0) {
            await prisma.salesEstimate.updateMany({
                where: { id: { in: expiredEstimateIds } },
                data: { status: 'EXPIRED' }
            });

            // Mutate loaded array immediately
            for (const est of estimates) {
                if (expiredEstimateIds.includes(est.id)) {
                    est.status = 'EXPIRED';
                }
            }
        }

        return estimates;
    } catch (error) {
        console.error("Lỗi khi lấy danh sách Báo Giá:", error);
        return [];
    }
}

export async function updateSalesEstimateStatus(id: string, newStatus: string) {
    try {
        const session = await getServerSession(authOptions);
        const userId = session?.user?.id;

        const ext = await prisma.salesEstimate.findUnique({ where: { id } });
        if (!ext) return { success: false, error: "Not found" };
        await verifyActionOwnership('SALES_ESTIMATES', 'EDIT', ext.creatorId);

        const estimate = await prisma.salesEstimate.update({
            where: { id },
            data: { status: newStatus }
        });

        if (userId) {
            await logSalesEstimateActivity(id, userId, 'STATUS_CHANGED', JSON.stringify({ to: newStatus }));
            if (estimate.customerId) {
                await logCustomerActivity(estimate.customerId, userId, 'CẬP_NHẬT_TRẠNG_THÁI', `Báo giá ${estimate.code} chuyển trạng thái: ${newStatus}`);
            }
            if (estimate.leadId) {
                try {
                    const { calculateLeadScore } = await import('@/lib/omnichannel-crm');
                    await calculateLeadScore(estimate.leadId);
                } catch (e) {}
            }
        }

        if (newStatus === 'ACCEPTED' || newStatus === 'REJECTED') {
            const statusText = newStatus === 'ACCEPTED' ? 'chốt' : 'từ chối';
            const typeClass = newStatus === 'ACCEPTED' ? 'SUCCESS' : 'ERROR';

            // Only notify if the person changing the status is NOT the creator
            if (userId !== estimate.creatorId) {
                await createNotification(
                    estimate.creatorId,
                    `Báo giá đã được ${statusText}`,
                    `Báo giá ${estimate.code} đã chuyển sang trạng thái ${newStatus}.`,
                    typeClass,
                    `/sales/estimates/${estimate.id}`
                );
            }
        }

        revalidatePath('/sales/estimates');
        return { success: true, data: estimate };
    } catch (error: any) {
        console.error("Lỗi cập nhật trạng thái Báo Giá:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteSalesEstimate(id: string) {
    try {
        const ext = await prisma.salesEstimate.findUnique({ where: { id } });
        if (!ext) return { success: false, error: "Not found" };
        await verifyActionOwnership('SALES_ESTIMATES', 'DELETE', ext.creatorId);

        await prisma.salesEstimate.delete({ where: { id } });
        revalidatePath('/sales/estimates');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getNextEstimateCode() {
    await requireStaffSession();
    const settings = await prisma.systemSetting.findMany({
        where: { key: { in: ['ESTIMATE_CODE_FORMAT', 'ESTIMATE_START_SEQ'] } }
    });
    const formatSetting = settings.find(s => s.key === 'ESTIMATE_CODE_FORMAT');
    const startSeqSetting = settings.find(s => s.key === 'ESTIMATE_START_SEQ');

    const format = formatSetting?.value || 'BG{SEQ}';
    const startSeq = parseInt(startSeqSetting?.value || '1', 10) || 1;

    const estimates = await prisma.salesEstimate.findMany({ select: { code: true } });
    const existingCodes = new Set(estimates.map(e => e.code?.trim().toUpperCase()));

    // Generate regex to match codes of this format and extract {SEQ}
    const escapedPrefix = format.split('{SEQ}')[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '';
    const escapedSuffix = format.split('{SEQ}')[1]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '';

    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = String(now.getFullYear());

    const dateReplacedFormat = format.replace('{MM}', mm).replace('{YYYY}', yyyy);
    const prefix = dateReplacedFormat.split('{SEQ}')[0] || '';
    const suffix = dateReplacedFormat.split('{SEQ}')[1] || '';

    const safePrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const safeSuffix = suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const regex = new RegExp(`^${safePrefix}(\\d+)${safeSuffix}$`, 'i');

    let maxNum = 0;
    for (const est of estimates) {
        if (!est.code) continue;
        const m = est.code.match(regex);
        if (m && m[1]) {
            const n = parseInt(m[1], 10);
            if (!isNaN(n) && n > maxNum) {
                maxNum = n;
            }
        }
        // Also check any trailing digits in case old codes used another prefix
        const trailing = est.code.match(/(\d+)$/);
        if (trailing && trailing[1]) {
            const tn = parseInt(trailing[1], 10);
            if (!isNaN(tn) && tn > maxNum) {
                maxNum = tn;
            }
        }
    }

    let nextNumber = Math.max(maxNum + 1, startSeq);
    let candidate = prefix + String(nextNumber).padStart(4, '0') + suffix;

    while (existingCodes.has(candidate.trim().toUpperCase())) {
        nextNumber++;
        candidate = prefix + String(nextNumber).padStart(4, '0') + suffix;
    }

    return candidate;
}

export async function convertEstimateToInvoice(estimateId: string) {
    try {
        const estimate = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { items: true }
        });

        if (!estimate) return { success: false, error: "Báo giá không tồn tại." };
        if (!estimate.customerId) {
            return { success: false, error: "Báo giá này thuộc Cơ hội chưa được chuyển đổi thành Khách Hàng. Vui lòng chuyển đổi Cơ hội thành Khách Hàng trước khi tạo Đơn hàng." };
        }
        if (!estimate.customerId) {
            return { success: false, error: "Báo giá này thuộc Cơ hội chưa được chuyển đổi thành Khách Hàng. Vui lòng chuyển đổi Cơ hội thành Khách Hàng trước khi xuất Hóa đơn." };
        }
        
        await verifyActionOwnership('SALES_ESTIMATES', 'EDIT', estimate.creatorId);
        const user = await verifyActionPermission('SALES_INVOICES_CREATE');
        const actualCreatorId = user ? (user as any).id : 'system';

        // Lấy mã Invoice tiếp theo dùng config tự động
        const nextCode = await getNextInvoiceCode();

        const { invoice, estimateId: estId, actualCreatorId: creatorId } = await prisma.$transaction(async (tx) => {
            const invoice = await tx.salesInvoice.create({
                data: {
                    code: nextCode,
                    date: new Date(),
                    dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                    status: "DRAFT",
                    notes: `Tạo từ Báo giá ${estimate.code}`,
                    tags: estimate.tags,
                    customerId: estimate.customerId!,
                    subTotal: estimate.subTotal,
                    taxAmount: estimate.taxAmount,
                    totalAmount: estimate.totalAmount,
                    creatorId: actualCreatorId,
                    salespersonId: estimate.salespersonId,
                    items: {
                        create: estimate.items.map((i: any) => ({
                            productId: i.productId,
                            customName: i.customName,
                            description: i.description,
                            unit: i.unit,
                            quantity: i.quantity,
                            unitPrice: i.unitPrice,
                            taxRate: i.taxRate,
                            taxAmount: i.taxAmount,
                            totalPrice: i.totalPrice,
                            isSubItem: i.isSubItem || false
                        }))
                    }
                }
            });

            // Đánh dấu Báo giá đã Lên Hóa Đơn
            await tx.salesEstimate.update({
                where: { id: estimateId },
                data: { status: 'INVOICED' }
            });

            await tx.salesEstimateActivityLog.create({
                data: { estimateId, userId: actualCreatorId, action: 'STATUS_CHANGED', details: JSON.stringify({ to: 'INVOICED' }) }
            });
            await tx.salesEstimateActivityLog.create({
                data: { estimateId, userId: actualCreatorId, action: 'CONVERTED', details: `Đã tạo Hóa Đơn: ${invoice.code}` }
            });

            // Ghi log qua Customer History
            await tx.customerActivityLog.create({
                data: {
                    customerId: estimate.customerId!,
                    userId: actualCreatorId,
                    action: 'TẠO_HÓA_ĐƠN',
                    details: `Tạo hóa đơn ${invoice.code} từ báo giá ${estimate.code}`
                }
            });

            return { invoice, estimateId, actualCreatorId };
        }, { maxWait: 5000, timeout: 15000 });

        revalidatePath('/sales/invoices');
        revalidatePath('/sales/estimates');

        return { success: true, data: invoice };
    } catch (error: any) {
        console.error("Lỗi khi chuyển thành Hóa Đơn:", error);
        return { success: false, error: error.message };
    }
}

export async function convertEstimateToOrder(estimateId: string) {
    try {
        const estimate = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { items: true }
        });

        if (!estimate) return { success: false, error: "Báo giá không tồn tại." };
        
        await verifyActionOwnership('SALES_ESTIMATES', 'EDIT', estimate.creatorId);
        const user = await verifyActionPermission('SALES_ORDERS_CREATE');
        const actualCreatorId = user ? (user as any).id : 'system';

        // Lấy mã Đơn Hàng tiếp theo
        const orders = await prisma.salesOrder.findMany({ select: { code: true } });
        let maxOrdNum = 0;
        for (const ord of orders) {
            const m = ord.code.match(/\d+/);
            if (m) {
                const n = parseInt(m[0], 10);
                if (!isNaN(n) && n > maxOrdNum) maxOrdNum = n;
            }
        }
        const nextCode = `SO${String(maxOrdNum + 1).padStart(4, '0')}`;

        const { order, estimateId: estId, actualCreatorId: creatorId } = await prisma.$transaction(async (tx) => {
            const order = await tx.salesOrder.create({
                data: {
                    code: nextCode,
                    date: new Date(),
                    status: "DRAFT",
                    notes: `Tạo từ Báo giá ${estimate.code}`,
                    customerId: estimate.customerId!,
                    subTotal: estimate.subTotal,
                    taxAmount: estimate.taxAmount,
                    totalAmount: estimate.totalAmount,
                    creatorId: actualCreatorId,
                    items: {
                        create: estimate.items.map((i: any) => ({
                            productId: i.productId,
                            customName: i.customName,
                            description: i.description,
                            unit: i.unit,
                            quantity: i.quantity,
                            unitPrice: i.unitPrice,
                            taxRate: i.taxRate,
                            taxAmount: i.taxAmount,
                            totalPrice: i.totalPrice,
                            isSubItem: i.isSubItem || false
                        }))
                    }
                }
            });

            // Đánh dấu Báo giá đã Lên Đơn Hàng
            await tx.salesEstimate.update({
                where: { id: estimateId },
                data: { status: 'ORDERED' }
            });

            await tx.salesEstimateActivityLog.create({
                data: { estimateId, userId: actualCreatorId, action: 'STATUS_CHANGED', details: JSON.stringify({ to: 'ORDERED' }) }
            });
            await tx.salesEstimateActivityLog.create({
                data: { estimateId, userId: actualCreatorId, action: 'CONVERTED', details: `Đã tạo Đơn Đặt Hàng: ${order.code}` }
            });

            await tx.customerActivityLog.create({
                data: {
                    customerId: estimate.customerId!,
                    userId: actualCreatorId,
                    action: 'TẠO_ĐƠN_HÀNG',
                    details: `Tạo đơn đặt hàng ${order.code} từ báo giá ${estimate.code}`
                }
            });

            return { order, estimateId, actualCreatorId };
        }, { maxWait: 5000, timeout: 15000 });

        revalidatePath('/sales/orders');
        revalidatePath('/sales/estimates');

        return { success: true, data: order };
    } catch (error: any) {
        console.error("Lỗi khi chuyển thành Đơn Đặt Hàng:", error);
        return { success: false, error: error.message };
    }
}

export async function assignSalesEstimateManagers(estimateId: string, userIds: string[]) {
    const ext = await prisma.salesEstimate.findUnique({ where: { id: estimateId } });
    if (!ext) throw new Error("Not found");
    await verifyActionOwnership('SALES_ESTIMATES', 'EDIT', ext.creatorId);

    const doc = await prisma.salesEstimate.update({
        where: { id: estimateId },
        data: { managers: { connect: userIds.map(id => ({ id })) } }
    });

    // Log activity optional
    revalidatePath(`/sales/estimates/${estimateId}`);
    return doc;
}

export async function removeSalesEstimateManager(estimateId: string, userId: string) {
    const ext = await prisma.salesEstimate.findUnique({ where: { id: estimateId } });
    if (!ext) throw new Error("Not found");
    await verifyActionOwnership('SALES_ESTIMATES', 'EDIT', ext.creatorId);

    const doc = await prisma.salesEstimate.update({
        where: { id: estimateId },
        data: { managers: { disconnect: { id: userId } } }
    });

    revalidatePath(`/sales/estimates/${estimateId}`);
    return doc;
}

export async function cloneSalesEstimate(estimateId: string) {
    try {
        const user = await verifyActionPermission('SALES_ESTIMATES_CREATE');
        const creatorId = user ? (user as any).id : 'system';

        const estimate = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { items: true }
        });

        if (!estimate) return { success: false, error: "Báo giá không tồn tại." };

        const nextCode = await getNextEstimateCode();

        const clonedEstimate = await prisma.salesEstimate.create({
            data: {
                code: nextCode,
                date: new Date(),
                validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                status: "DRAFT",
                templateType: estimate.templateType || 'STANDARD',
                notes: estimate.notes,
                tags: estimate.tags,
                customerId: estimate.customerId,
                subTotal: estimate.subTotal,
                taxAmount: estimate.taxAmount,
                totalAmount: estimate.totalAmount,
                creatorId: creatorId,
                salespersonId: estimate.salespersonId || creatorId,
                leadId: estimate.leadId,
                items: {
                    create: estimate.items.map((i: any) => ({
                        productId: i.productId,
                        customName: i.customName,
                        description: i.description,
                        unit: i.unit,
                        quantity: i.quantity,
                        unitPrice: i.unitPrice,
                        taxRate: i.taxRate,
                        taxAmount: i.taxAmount,
                        totalPrice: i.totalPrice,
                        isSubItem: i.isSubItem || false,
                        origin: i.origin || null,
                        warranty: i.warranty || null,
                        manufacture: i.manufacture || null,
                        imageUrl: i.imageUrl || null,
                        laborPrice: i.laborPrice || 0
                    }))
                }
            },
            include: estimateDetailedInclude
        });

        await logSalesEstimateActivity(clonedEstimate.id, creatorId, 'CREATED', `Tạo Báo giá ${clonedEstimate.code} (Sao chép từ ${estimate.code})`);
        if (estimate.customerId) {
            await logCustomerActivity(estimate.customerId, creatorId, 'TẠO_BÁO_GIÁ', `Tạo Báo giá mới ${clonedEstimate.code} (Sao chép từ ${estimate.code})`);
        }

        revalidatePath('/sales/estimates');
        return { success: true, data: clonedEstimate };
    } catch (error: any) {
        console.error("Lỗi khi sao chép Báo Giá:", error);
        return { success: false, error: error.message };
    }
}

export async function createSalesEstimateNote(estimateId: string, content: string, attachment?: string) {
    try {
        const existingEst = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { managers: { select: { id: true } } }
        });
        if (!existingEst) return { success: false, error: "Báo giá không tồn tại." };

        const staffUser = await verifyViewOwnership(
            'SALES_ESTIMATES',
            existingEst.creatorId,
            existingEst.managers.map((m) => m.id)
        );
        const userId = staffUser.id;

        const note = await prisma.salesEstimateNote.create({
            data: {
                estimateId,
                userId,
                content,
                attachment
            },
            include: {
                user: { select: { id: true, name: true, avatar: true } }
            }
        });

        await logSalesEstimateActivity(estimateId, userId, 'NOTE_ADDED', `Thêm ghi chú/tài liệu mới`);
        revalidatePath(`/sales/estimates/${estimateId}`);
        return { success: true, data: note };
    } catch (error: any) {
        console.error("Lỗi khi thêm ghi chú báo giá:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteSalesEstimateNote(noteId: string) {
    try {
        const staffUser = await requireStaffSession();
        const userId = staffUser.id;

        const note = await prisma.salesEstimateNote.findUnique({ where: { id: noteId } });
        if (!note) return { success: false, error: "Không tìm thấy ghi chú" };

        if (note.userId !== userId && staffUser.role !== 'ADMIN') {
            return { success: false, error: "Bạn không có quyền xóa ghi chú này" };
        }

        await prisma.salesEstimateNote.delete({ where: { id: noteId } });
        await logSalesEstimateActivity(note.estimateId, userId, 'NOTE_DELETED', `Đã xóa một ghi chú`);

        revalidatePath(`/sales/estimates/${note.estimateId}`);
        return { success: true };
    } catch (error: any) {
        console.error("Lỗi khi xóa ghi chú báo giá:", error);
        return { success: false, error: error.message };
    }
}

export async function reorderSalesEstimateItems(estimateId: string, items: any[]) {
    try {
        const estimate = await prisma.salesEstimate.findUnique({
            where: { id: estimateId },
            include: { items: true, managers: { select: { id: true } } }
        });
        if (!estimate) {
            return { success: false, error: "Không tìm thấy báo giá." };
        }

        const actor = await verifyActionOwnership(
            'SALES_ESTIMATES',
            'EDIT',
            estimate.creatorId,
            estimate.managers.map((m) => m.id)
        );
        const userId = (actor as any).id as string;

        if (!Array.isArray(items) || items.length !== estimate.items.length) {
            return { success: false, error: "Danh sách sản phẩm sắp xếp không khớp với báo giá." };
        }

        const existingMap = new Map(estimate.items.map((it) => [it.id, it]));
        const seenIds = new Set<string>();
        const orderedExisting: typeof estimate.items = [];
        for (const submitted of items) {
            const itemId = typeof submitted === 'string' ? submitted : submitted?.id;
            if (!itemId || !existingMap.has(itemId) || seenIds.has(itemId)) {
                return { success: false, error: "ID sản phẩm không hợp lệ hoặc không thuộc báo giá này." };
            }
            seenIds.add(itemId);
            orderedExisting.push(existingMap.get(itemId)!);
        }

        await prisma.$transaction(async (tx) => {
            await tx.salesEstimateItem.deleteMany({
                where: { estimateId }
            });
            for (const existingItem of orderedExisting) {
                await tx.salesEstimateItem.create({
                    data: {
                        estimateId,
                        productId: existingItem.productId,
                        customName: existingItem.customName,
                        description: existingItem.description,
                        unit: existingItem.unit,
                        quantity: existingItem.quantity,
                        unitPrice: existingItem.unitPrice,
                        taxRate: existingItem.taxRate,
                        taxAmount: existingItem.taxAmount,
                        totalPrice: existingItem.totalPrice,
                        isSubItem: existingItem.isSubItem,
                        origin: existingItem.origin,
                        warranty: existingItem.warranty,
                        manufacture: existingItem.manufacture,
                        imageUrl: existingItem.imageUrl,
                        laborPrice: existingItem.laborPrice
                    }
                });
            }
        });

        await logSalesEstimateActivity(estimateId, userId, 'UPDATED', 'Sắp xếp lại thứ tự danh sách sản phẩm / dịch vụ');
        revalidatePath(`/sales/estimates/${estimateId}`);
        revalidatePath('/sales/estimates');
        return { success: true };
    } catch (error: any) {
        console.error("reorderSalesEstimateItems error:", error);
        return { success: false, error: error.message || "Lỗi khi sắp xếp sản phẩm" };
    }
}

