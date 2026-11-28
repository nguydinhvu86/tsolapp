import { prisma } from '@/lib/prisma';
import fs from 'fs';
import path from 'path';

export type EntityAttachmentType =
    | 'SALES_INVOICE'
    | 'SALES_ESTIMATE'
    | 'SALES_ORDER'
    | 'SALES_PAYMENT'
    | 'PURCHASE_BILL'
    | 'PURCHASE_ORDER'
    | 'PURCHASE_PAYMENT'
    | 'SUPPLIER_INVOICE'
    | 'EXPENSE'
    | 'CASH_TRANSACTION'
    | 'TASK'
    | 'CUSTOMER'
    | 'SUPPLIER'
    | 'PROJECT'
    | 'LEAD'
    | 'DOCUMENT'
    | 'LABOR_CONTRACT'
    | 'CANDIDATE'
    | 'CHAT';

export interface CreateAttachmentInput {
    fileName: string;
    fileUrl: string;
    fileType?: string;
    fileSize?: number;
    entityType: EntityAttachmentType;
    entityId: string;
    notes?: string;
    uploadedById?: string;
    createdAt?: Date;
}

/**
 * Nhận diện dung lượng tệp từ ổ đĩa trên mọi bucket (`documents`, `invoices`, `cvs`, `avatars`, `branding`, `media`).
 */
export function getLocalFileSize(fileUrl: string): number {
    try {
        if (!fileUrl || fileUrl.startsWith('data:') || /^https?:\/\//i.test(fileUrl)) return 0;
        const cleanUrl = fileUrl.split('?')[0].trim();
        let relSegments: string[] = [];

        if (cleanUrl.startsWith('/api/files/')) {
            relSegments = cleanUrl.slice('/api/files/'.length).split('/').filter(s => s && s !== '.' && s !== '..');
        } else if (cleanUrl.startsWith('/uploads/')) {
            relSegments = cleanUrl.slice('/uploads/'.length).split('/').filter(s => s && s !== '.' && s !== '..');
        } else {
            const basename = path.basename(cleanUrl);
            if (!basename) return 0;
            relSegments = ['documents', basename];
        }

        if (relSegments.length === 0) return 0;

        for (const root of [path.resolve(process.cwd(), 'uploads_data'), path.resolve(process.cwd(), 'public', 'uploads')]) {
            const candidate = path.resolve(root, ...relSegments);
            if (candidate.toLowerCase().startsWith(root.toLowerCase() + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                return fs.statSync(candidate).size;
            }
        }
    } catch (_) {}
    return 0;
}

/**
 * Nhận diện loại tệp dựa trên phần mở rộng file
 */
export function detectFileType(fileName: string): string {
    const ext = fileName?.split('?')[0]?.split('.').pop()?.toLowerCase() || '';
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return 'IMAGE';
    if (['pdf'].includes(ext)) return 'PDF';
    if (['xml'].includes(ext)) return 'XML';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return 'EXCEL';
    if (['doc', 'docx'].includes(ext)) return 'DOCX';
    if (['mp4', 'mov', 'avi', 'mkv'].includes(ext)) return 'VIDEO';
    if (['mp3', 'wav', 'aac'].includes(ext)) return 'AUDIO';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'ARCHIVE';
    return 'OTHER';
}

/**
 * Phân tích chuỗi đính kèm (có thể là JSON mảng, JSON object, hoặc URL đơn lẻ)
 */
export function parseAttachmentString(attachmentField: any): { url: string; name: string; uploadedAt?: string }[] {
    if (!attachmentField || typeof attachmentField !== 'string') return [];
    const trimmed = attachmentField.trim();
    if (!trimmed) return [];
    try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
            return parsed.map(item => {
                if (typeof item === 'string' && item.trim()) return { url: item.trim(), name: path.basename(item.trim()) };
                if (item && item.url && item.url.trim()) return { url: item.url.trim(), name: item.name || path.basename(item.url.trim()), uploadedAt: item.uploadedAt };
                return null;
            }).filter(Boolean) as { url: string; name: string; uploadedAt?: string }[];
        }
        if (parsed && parsed.url && parsed.url.trim()) {
            return [{ url: parsed.url.trim(), name: parsed.name || path.basename(parsed.url.trim()) }];
        }
    } catch (_) {}
    return [{ url: trimmed, name: path.basename(trimmed) }];
}

/**
 * Lưu hoặc cập nhật một tệp đính kèm vào kho lưu trữ tập trung SystemAttachment (an toàn, không trùng lặp)
 */
export async function saveAttachment(data: CreateAttachmentInput) {
    if (!data.fileUrl || !data.fileUrl.trim()) return null;
    try {
        const fileUrl = data.fileUrl.trim();
        const fileName = data.fileName?.trim() || path.basename(fileUrl.split('?')[0]);
        const fileType = data.fileType || detectFileType(fileName);
        const fileSize = (data.fileSize && data.fileSize > 0) ? data.fileSize : getLocalFileSize(fileUrl);

        const existing = await prisma.systemAttachment.findFirst({
            where: {
                entityType: data.entityType,
                entityId: data.entityId,
                fileUrl
            }
        });

        if (existing) {
            if ((!existing.fileSize || existing.fileSize === 0) && fileSize > 0) {
                return await prisma.systemAttachment.update({
                    where: { id: existing.id },
                    data: { fileSize }
                });
            }
            return existing;
        }

        return await prisma.systemAttachment.create({
            data: {
                fileName,
                fileUrl,
                fileType,
                fileSize,
                entityType: data.entityType,
                entityId: data.entityId,
                notes: data.notes || null,
                uploadedById: data.uploadedById || null,
                ...(data.createdAt ? { createdAt: data.createdAt } : {})
            }
        });
    } catch (err) {
        console.error('Lỗi khi lưu tệp vào SystemAttachment:', err);
        return null;
    }
}

/**
 * Lưu nhiều tệp đính kèm cùng lúc vào kho lưu trữ tập trung
 */
export async function saveMultipleAttachments(items: CreateAttachmentInput[]) {
    if (!items || items.length === 0) return [];
    const results = [];
    for (const item of items) {
        const res = await saveAttachment(item);
        if (res) results.push(res);
    }
    return results;
}

/**
 * Xóa an toàn một tệp đính kèm theo entityType, entityId và fileUrl
 */
export async function deleteAttachmentByUrl(entityType: EntityAttachmentType, entityId: string, fileUrl: string) {
    if (!fileUrl) return null;
    try {
        const existing = await prisma.systemAttachment.findFirst({
            where: {
                entityType,
                entityId,
                fileUrl: fileUrl.trim()
            }
        });
        if (existing) {
            return await prisma.systemAttachment.delete({
                where: { id: existing.id }
            });
        }
    } catch (err) {
        console.error('Lỗi khi xóa tệp khỏi SystemAttachment:', err);
    }
    return null;
}

/**
 * Lấy danh sách tệp đính kèm theo loại thực thể và ID thực thể
 */
export async function getAttachmentsByEntity(entityType: EntityAttachmentType, entityId: string) {
    return await prisma.systemAttachment.findMany({
        where: {
            entityType,
            entityId
        },
        include: {
            uploadedBy: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    avatar: true
                }
            }
        },
        orderBy: {
            createdAt: 'desc'
        }
    });
}

/**
 * Xóa an toàn một tệp đính kèm khỏi kho lưu trữ tập trung theo ID bản ghi
 */
export async function deleteAttachment(attachmentId: string) {
    return await prisma.systemAttachment.delete({
        where: { id: attachmentId }
    });
}

async function upsertSyncedAttachment(
    input: CreateAttachmentInput,
    counters: { inserted: number; updatedSize: number }
) {
    const fileUrl = input.fileUrl?.trim();
    if (!fileUrl) return;
    const size = getLocalFileSize(fileUrl);
    const existing = await prisma.systemAttachment.findFirst({
        where: { entityType: input.entityType, entityId: input.entityId, fileUrl }
    });
    if (!existing) {
        await prisma.systemAttachment.create({
            data: {
                entityType: input.entityType,
                entityId: input.entityId,
                fileName: input.fileName || path.basename(fileUrl.split('?')[0]),
                fileUrl,
                fileType: input.fileType || detectFileType(input.fileName || fileUrl),
                fileSize: size,
                notes: input.notes || null,
                uploadedById: input.uploadedById || null,
                ...(input.createdAt ? { createdAt: input.createdAt } : {})
            }
        });
        counters.inserted++;
    } else if ((!existing.fileSize || existing.fileSize === 0) && size > 0) {
        await prisma.systemAttachment.update({
            where: { id: existing.id },
            data: { fileSize: size }
        });
        counters.updatedSize++;
    }
}

async function syncAttachmentFieldRecords<T extends { id: string; createdAt: Date }>(
    entityType: EntityAttachmentType,
    rows: T[],
    extract: (row: T) => { rawField: string | null | undefined; entityId?: string; uploadedById?: string | null; notes?: string | null },
    counters: { inserted: number; updatedSize: number }
) {
    for (const row of rows) {
        const { rawField, entityId, uploadedById, notes } = extract(row);
        for (const f of parseAttachmentString(rawField)) {
            if (!f.url || !f.url.trim()) continue;
            await upsertSyncedAttachment({
                entityType,
                entityId: entityId || row.id,
                fileName: f.name || path.basename(f.url.split('?')[0]),
                fileUrl: f.url.trim(),
                uploadedById: uploadedById || undefined,
                notes: notes || undefined,
                createdAt: f.uploadedAt ? new Date(f.uploadedAt) : row.createdAt
            }, counters);
        }
    }
}

/**
 * Quét toàn bộ CSDL và đồng bộ tất cả tệp đính kèm, hóa đơn, chứng từ chưa có trong SystemAttachment
 */
export async function syncAllVaultAttachments() {
    const counters = { inserted: 0, updatedSize: 0 };

    const [
        taskAtts,
        projectAtts,
        bills,
        pps,
        salesInvoices,
        salesInvNotes,
        salesEstNotes,
        sps,
        exps,
        expNotes,
        cashTxs,
        supplierInvoices,
        cns,
        lns,
        docs,
        laborContracts,
        candidates,
        chatMsgs
    ] = await Promise.all([
        prisma.taskAttachment.findMany({ select: { fileName: true, fileUrl: true, fileType: true, taskId: true, uploadedById: true, createdAt: true } }),
        prisma.projectAttachment.findMany({ select: { fileName: true, fileUrl: true, fileType: true, projectId: true, uploadedById: true, createdAt: true } }),
        prisma.purchaseBill.findMany({ where: { attachment: { not: null } }, select: { id: true, attachment: true, creatorId: true, createdAt: true } }),
        prisma.purchasePayment.findMany({ where: { attachment: { not: null } }, select: { id: true, attachment: true, creatorId: true, createdAt: true } }),
        prisma.salesInvoice.findMany({ where: { attachment: { not: null } }, select: { id: true, attachment: true, creatorId: true, createdAt: true } }),
        prisma.salesInvoiceNote.findMany({ where: { attachment: { not: null } }, select: { id: true, invoiceId: true, attachment: true, userId: true, createdAt: true } }),
        prisma.salesEstimateNote.findMany({ where: { attachment: { not: null } }, select: { id: true, estimateId: true, attachment: true, userId: true, createdAt: true } }),
        prisma.salesPayment.findMany({ where: { attachment: { not: null } }, select: { id: true, attachment: true, creatorId: true, createdAt: true } }),
        prisma.expense.findMany({ where: { attachment: { not: null } }, select: { id: true, attachment: true, creatorId: true, createdAt: true } }),
        prisma.expenseNote.findMany({ where: { attachment: { not: null } }, select: { id: true, expenseId: true, attachment: true, userId: true, createdAt: true } }),
        prisma.cashTransaction.findMany({ where: { attachments: { not: null } }, select: { id: true, attachments: true, createdById: true, createdAt: true } }),
        prisma.supplierInvoice.findMany({ where: { OR: [{ xmlUrl: { not: null } }, { pdfUrl: { not: null } }] }, select: { id: true, invoiceNumber: true, xmlUrl: true, pdfUrl: true, createdAt: true } }),
        prisma.customerNote.findMany({ where: { attachment: { not: null } }, select: { id: true, customerId: true, attachment: true, userId: true, createdAt: true } }),
        prisma.leadNote.findMany({ where: { attachment: { not: null } }, select: { id: true, leadId: true, attachment: true, userId: true, createdAt: true } }),
        prisma.document.findMany({ where: { fileUrl: { not: null } }, select: { id: true, title: true, fileUrl: true, fileType: true, creatorId: true, createdAt: true } }),
        prisma.laborContract.findMany({ where: { fileUrl: { not: null } }, select: { id: true, contractNumber: true, fileUrl: true, createdAt: true } }),
        prisma.atsCandidate.findMany({ where: { cvUrl: { not: null } }, select: { id: true, fullName: true, cvUrl: true, createdAt: true } }),
        prisma.chatMessage.findMany({ where: { attachmentUrl: { not: null } }, select: { id: true, attachmentUrl: true, senderId: true, createdAt: true } })
    ]);

    for (const ta of taskAtts) {
        await upsertSyncedAttachment({ entityType: 'TASK', entityId: ta.taskId, fileName: ta.fileName || path.basename(ta.fileUrl), fileUrl: ta.fileUrl, fileType: ta.fileType || undefined, uploadedById: ta.uploadedById || undefined, createdAt: ta.createdAt }, counters);
    }
    for (const pa of projectAtts) {
        await upsertSyncedAttachment({ entityType: 'PROJECT', entityId: pa.projectId, fileName: pa.fileName || path.basename(pa.fileUrl), fileUrl: pa.fileUrl, fileType: pa.fileType || undefined, uploadedById: pa.uploadedById || undefined, createdAt: pa.createdAt }, counters);
    }

    await syncAttachmentFieldRecords('PURCHASE_BILL', bills, r => ({ rawField: r.attachment, uploadedById: r.creatorId }), counters);
    await syncAttachmentFieldRecords('PURCHASE_PAYMENT', pps, r => ({ rawField: r.attachment, uploadedById: r.creatorId }), counters);
    await syncAttachmentFieldRecords('SALES_INVOICE', salesInvoices, r => ({ rawField: r.attachment, uploadedById: r.creatorId }), counters);
    await syncAttachmentFieldRecords('SALES_INVOICE', salesInvNotes, r => ({ rawField: r.attachment, entityId: r.invoiceId, uploadedById: r.userId }), counters);
    await syncAttachmentFieldRecords('SALES_ESTIMATE', salesEstNotes, r => ({ rawField: r.attachment, entityId: r.estimateId, uploadedById: r.userId }), counters);
    await syncAttachmentFieldRecords('SALES_PAYMENT', sps, r => ({ rawField: r.attachment, uploadedById: r.creatorId }), counters);
    await syncAttachmentFieldRecords('EXPENSE', exps, r => ({ rawField: r.attachment, uploadedById: r.creatorId }), counters);
    await syncAttachmentFieldRecords('EXPENSE', expNotes, r => ({ rawField: r.attachment, entityId: r.expenseId, uploadedById: r.userId }), counters);
    await syncAttachmentFieldRecords('CASH_TRANSACTION', cashTxs, r => ({ rawField: r.attachments, uploadedById: r.createdById }), counters);
    await syncAttachmentFieldRecords('CUSTOMER', cns, r => ({ rawField: r.attachment, entityId: r.customerId, uploadedById: r.userId }), counters);
    await syncAttachmentFieldRecords('LEAD', lns, r => ({ rawField: r.attachment, entityId: r.leadId, uploadedById: r.userId }), counters);

    for (const si of supplierInvoices) {
        if (si.xmlUrl) {
            await upsertSyncedAttachment({ entityType: 'SUPPLIER_INVOICE', entityId: si.id, fileName: `${si.invoiceNumber || 'HD'}.xml`, fileUrl: si.xmlUrl, fileType: 'XML', createdAt: si.createdAt }, counters);
        }
        if (si.pdfUrl) {
            await upsertSyncedAttachment({ entityType: 'SUPPLIER_INVOICE', entityId: si.id, fileName: `${si.invoiceNumber || 'HD'}.pdf`, fileUrl: si.pdfUrl, fileType: 'PDF', createdAt: si.createdAt }, counters);
        }
    }
    for (const doc of docs) {
        if (doc.fileUrl) {
            await upsertSyncedAttachment({ entityType: 'DOCUMENT', entityId: doc.id, fileName: doc.title || path.basename(doc.fileUrl), fileUrl: doc.fileUrl, fileType: doc.fileType || undefined, uploadedById: doc.creatorId || undefined, createdAt: doc.createdAt }, counters);
        }
    }
    for (const lc of laborContracts) {
        if (lc.fileUrl) {
            await upsertSyncedAttachment({ entityType: 'LABOR_CONTRACT', entityId: lc.id, fileName: `${lc.contractNumber || 'HDLD'}`, fileUrl: lc.fileUrl, createdAt: lc.createdAt }, counters);
        }
    }
    for (const c of candidates) {
        if (c.cvUrl) {
            await upsertSyncedAttachment({ entityType: 'CANDIDATE', entityId: c.id, fileName: `CV - ${c.fullName}`, fileUrl: c.cvUrl, createdAt: c.createdAt }, counters);
        }
    }
    for (const m of chatMsgs) {
        if (m.attachmentUrl) {
            await upsertSyncedAttachment({ entityType: 'CHAT', entityId: m.id, fileName: path.basename(m.attachmentUrl.split('?')[0]), fileUrl: m.attachmentUrl, uploadedById: m.senderId || undefined, createdAt: m.createdAt }, counters);
        }
    }

    const total = await prisma.systemAttachment.count();
    const sizeAgg = await prisma.systemAttachment.aggregate({ _sum: { fileSize: true } });

    return {
        inserted: counters.inserted,
        updatedSize: counters.updatedSize,
        total,
        totalSize: sizeAgg._sum.fileSize || 0
    };
}
