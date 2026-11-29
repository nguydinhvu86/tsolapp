'use server';

import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { verifyActionPermission } from '@/lib/permissions';
import { revalidatePath } from 'next/cache';
import { getLayoutSettings } from '@/app/components/layout/actions';
import { checkRateLimit } from '@/lib/rate-limit';
import { signLocalFileUrl } from '@/lib/crypto';

function hashSharePassword(password?: string | null): string | null {
    const clean = password?.trim();
    if (!clean) return null;
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
    return `scrypt:${salt}:${derived}`;
}

function verifySharePassword(input: string, stored: string): boolean {
    if (!stored.startsWith('scrypt:')) {
        return input === stored;
    }
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actualBuf = crypto.scryptSync(input, salt, 32);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

// Helper to determine if the user has leadership privileges
export async function getLeadershipStatus() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || session.user.role === 'CUSTOMER') return { isLeadership: false, user: null };
    const user = session.user as any;
    const isLeadership = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.permissions || []).includes('LIBRARY_CONFIDENTIAL');
    return { isLeadership, user };
}

async function assertDocumentConfidentialityAccess(documentId: string, isLeadership: boolean) {
    const doc = await (prisma as any).document.findUnique({
        where: { id: documentId },
        include: { category: { select: { id: true, securityLevel: true } } }
    });
    if (!doc) throw new Error('Không tìm thấy tài liệu');
    const isConfidential = doc.securityLevel === 'CONFIDENTIAL' || doc.category?.securityLevel === 'CONFIDENTIAL';
    if (isConfidential && !isLeadership) {
        throw new Error('Tài liệu Mật. Chỉ cấp Lãnh đạo mới có quyền truy cập hoặc thao tác');
    }
    return doc;
}

// -- CATEGORY ACTIONS --

export async function getLibraryCategories() {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');

    const categories = await (prisma as any).documentCategory.findMany({
        include: {
            children: true,
            _count: {
                select: { documents: true }
            }
        },
        orderBy: { name: 'asc' }
    });

    if (!isLeadership) {
        // Collect all confidential category IDs and cascade down
        const confidentialIds = new Set<string>();
        for (const cat of categories) {
            if (cat.securityLevel === 'CONFIDENTIAL') {
                confidentialIds.add(cat.id);
            }
        }
        let changed = true;
        while (changed) {
            changed = false;
            for (const cat of categories) {
                if (cat.parentId && confidentialIds.has(cat.parentId) && !confidentialIds.has(cat.id)) {
                    confidentialIds.add(cat.id);
                    changed = true;
                }
            }
        }
        return categories.filter((c: any) => !confidentialIds.has(c.id));
    }

    return categories;
}

export async function createLibraryCategory(data: {
    name: string;
    description?: string;
    parentId?: string;
    securityLevel?: 'PUBLIC' | 'DEPARTMENT' | 'CONFIDENTIAL';
    targetDepartment?: string;
    icon?: string;
    color?: string;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');

    await verifyActionPermission('LIBRARY_CREATE');

    let effectiveSec = data.securityLevel || 'PUBLIC';
    let effectiveDept = data.targetDepartment || null;

    if (data.parentId) {
        const parent = await (prisma as any).documentCategory.findUnique({ where: { id: data.parentId } });
        if (parent) {
            if (parent.securityLevel === 'CONFIDENTIAL') {
                effectiveSec = 'CONFIDENTIAL';
            } else if (parent.securityLevel === 'DEPARTMENT' && effectiveSec === 'PUBLIC') {
                effectiveSec = 'DEPARTMENT';
                effectiveDept = parent.targetDepartment || effectiveDept;
            }
        }
    }

    if (effectiveSec === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ có cấp Lãnh đạo hoặc Quản trị viên mới được tạo thư mục Mật');
    }

    const category = await (prisma as any).documentCategory.create({
        data: {
            name: data.name.trim(),
            description: data.description?.trim() || null,
            parentId: data.parentId || null,
            securityLevel: effectiveSec,
            targetDepartment: effectiveDept,
            icon: data.icon || null,
            color: data.color || (effectiveSec === 'CONFIDENTIAL' ? 'rose' : effectiveSec === 'DEPARTMENT' ? 'amber' : 'indigo'),
        }
    });

    revalidatePath('/library');
    return category;
}

export async function renameLibraryCategory(id: string, name: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_EDIT');

    if (!name || !name.trim()) throw new Error('Tên thư mục không được để trống');

    const cat = await (prisma as any).documentCategory.findUnique({ where: { id } });
    if (!cat) throw new Error('Không tìm thấy thư mục');
    if (cat.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ Lãnh đạo mới có quyền đổi tên thư mục Mật');
    }

    const updated = await (prisma as any).documentCategory.update({
        where: { id },
        data: { name: name.trim() }
    });

    revalidatePath('/library');
    return updated;
}

export async function getOrCreateCategoryPath(
    pathSegments: string[],
    rootParentId?: string,
    securityLevel?: 'PUBLIC' | 'DEPARTMENT' | 'CONFIDENTIAL'
) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_CREATE');

    let currentParentId = rootParentId || null;

    for (const segment of pathSegments) {
        const trimmed = segment.trim();
        if (!trimmed) continue;

        let folder = await (prisma as any).documentCategory.findFirst({
            where: {
                name: trimmed,
                parentId: currentParentId
            }
        });

        if (!folder) {
            let effectiveSec = securityLevel || 'PUBLIC';
            if (currentParentId) {
                const parentCat = await (prisma as any).documentCategory.findUnique({ where: { id: currentParentId } });
                if (parentCat && parentCat.securityLevel === 'CONFIDENTIAL') {
                    effectiveSec = 'CONFIDENTIAL';
                }
            }

            if (effectiveSec === 'CONFIDENTIAL' && !isLeadership) {
                throw new Error('Không có quyền tạo thư mục Mật');
            }

            folder = await (prisma as any).documentCategory.create({
                data: {
                    name: trimmed,
                    parentId: currentParentId,
                    securityLevel: effectiveSec,
                    color: effectiveSec === 'CONFIDENTIAL' ? 'rose' : 'indigo'
                }
            });
        }

        currentParentId = folder.id;
    }

    revalidatePath('/library');
    return currentParentId;
}

export async function updateCategorySecurity(categoryId: string, data: {
    securityLevel: 'PUBLIC' | 'DEPARTMENT' | 'CONFIDENTIAL';
    targetDepartment?: string;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user || !isLeadership) throw new Error('Chỉ Lãnh đạo mới có quyền thay đổi cấp độ bảo mật');

    const category = await (prisma as any).documentCategory.update({
        where: { id: categoryId },
        data: {
            securityLevel: data.securityLevel,
            targetDepartment: data.targetDepartment || null
        }
    });

    revalidatePath('/library');
    return category;
}

export async function deleteLibraryCategory(id: string) {
    const { isLeadership } = await getLeadershipStatus();
    await verifyActionPermission('LIBRARY_DELETE');

    const category = await (prisma as any).documentCategory.findUnique({
        where: { id },
        include: { children: true, _count: { select: { documents: true } } }
    });

    if (!category) throw new Error('Không tìm thấy thư mục');
    if (category.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ Lãnh đạo mới có quyền xóa thư mục Mật');
    }
    if (category.children.length > 0) throw new Error('Không thể xóa thư mục đang có thư mục con. Hãy xóa hoặc di chuyển các thư mục con trước');
    if (category._count.documents > 0) throw new Error('Hãy chuyển hoặc xóa các file trước khi xóa thư mục này');

    await (prisma as any).documentCategory.delete({ where: { id } });
    revalidatePath('/library');
}

// -- DOCUMENT ACTIONS --

export async function getLibraryDocuments(
    categoryId?: string,
    searchQuery?: string,
    filterOptions?: {
        fileType?: string;
        securityLevel?: string;
        isStarred?: boolean;
    }
) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');

    const whereClause: any = {};
    const andConditions: any[] = [];

    // Check target category confidentiality
    if (categoryId) {
        const cat = await (prisma as any).documentCategory.findUnique({ where: { id: categoryId } });
        if (cat && cat.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
            throw new Error('Thư mục này được bảo mật. Chỉ cấp Lãnh đạo mới có quyền truy cập');
        }
        whereClause.categoryId = categoryId;
    }

    // Filter out confidential documents if not leadership (always locked inside AND so filterOptions cannot overwrite it)
    if (!isLeadership) {
        andConditions.push({ securityLevel: { not: 'CONFIDENTIAL' } });
        andConditions.push({
            OR: [
                { category: null },
                { category: { securityLevel: { not: 'CONFIDENTIAL' } } }
            ]
        });
    }

    if (searchQuery) {
        andConditions.push({
            OR: [
                { title: { contains: searchQuery } },
                { description: { contains: searchQuery } }
            ]
        });
    }

    if (filterOptions?.fileType && filterOptions.fileType !== 'ALL') {
        whereClause.fileType = filterOptions.fileType;
    }

    if (filterOptions?.securityLevel && filterOptions.securityLevel !== 'ALL') {
        if (!isLeadership && filterOptions.securityLevel === 'CONFIDENTIAL') {
            return [];
        }
        andConditions.push({ securityLevel: filterOptions.securityLevel });
    }

    if (filterOptions?.isStarred) {
        whereClause.isStarred = true;
    }

    if (andConditions.length > 0) {
        whereClause.AND = andConditions;
    }

    return await (prisma as any).document.findMany({
        where: whereClause,
        include: {
            creator: { select: { name: true, avatar: true, email: true } },
            category: { select: { id: true, name: true, securityLevel: true, color: true } },
            _count: { select: { comments: true } }
        },
        orderBy: { createdAt: 'desc' }
    });
}

export async function getDocumentById(id: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');

    const doc = await (prisma as any).document.findUnique({
        where: { id },
        include: {
            creator: { select: { name: true, email: true, avatar: true } },
            category: { select: { name: true, id: true, securityLevel: true } }
        }
    });

    if (!doc) return null;

    // Check confidentiality
    const isConfidential = doc.securityLevel === 'CONFIDENTIAL' || doc.category?.securityLevel === 'CONFIDENTIAL';
    if (isConfidential && !isLeadership) {
        throw new Error('Tài liệu Mật. Chỉ cấp Lãnh đạo mới có quyền xem nội dung này');
    }

    // Log access
    try {
        await (prisma as any).documentAccessLog.create({
            data: {
                id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                documentId: id,
                userId: user.id,
                action: 'VIEW'
            }
        });
    } catch {
        // Silently skip log failures
    }

    return doc;
}

export async function createLibraryDocument(data: {
    title: string;
    description?: string;
    fileUrl?: string;
    fileType?: string;
    thumbnail?: string;
    size?: number;
    categoryId?: string;
    securityLevel?: 'INHERIT' | 'PUBLIC' | 'CONFIDENTIAL';
    isDownloadable?: boolean;
    version?: string;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_CREATE');

    if (data.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ cấp Lãnh đạo mới có quyền tạo văn bản ở mức Mật');
    }

    const document = await (prisma as any).document.create({
        data: {
            title: data.title,
            description: data.description,
            fileUrl: data.fileUrl,
            fileType: data.fileType,
            thumbnail: data.thumbnail,
            size: data.size,
            categoryId: data.categoryId || null,
            securityLevel: data.securityLevel || 'INHERIT',
            isDownloadable: data.isDownloadable ?? true,
            version: data.version || '1.0',
            creatorId: user.id
        }
    });

    revalidatePath('/library');
    if (data.categoryId) revalidatePath(`/library?category=${data.categoryId}`);
    return document;
}

export async function createBatchLibraryDocuments(items: Array<{
    title: string;
    description?: string;
    fileUrl?: string;
    fileType?: string;
    thumbnail?: string;
    size?: number;
    categoryId?: string;
    securityLevel?: 'INHERIT' | 'PUBLIC' | 'CONFIDENTIAL';
    isDownloadable?: boolean;
    version?: string;
}>) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_CREATE');

    const created = [];
    const touchedCategoryIds = new Set<string>();

    for (const data of items) {
        if (data.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
            continue;
        }

        const doc = await (prisma as any).document.create({
            data: {
                title: data.title,
                description: data.description,
                fileUrl: data.fileUrl,
                fileType: data.fileType,
                thumbnail: data.thumbnail,
                size: data.size,
                categoryId: data.categoryId || null,
                securityLevel: data.securityLevel || 'INHERIT',
                isDownloadable: data.isDownloadable ?? true,
                version: data.version || '1.0',
                creatorId: user.id
            }
        });
        created.push(doc);
        if (data.categoryId) touchedCategoryIds.add(data.categoryId);
    }

    revalidatePath('/library');
    touchedCategoryIds.forEach(id => revalidatePath(`/library?category=${id}`));
    return created;
}

export async function toggleStarDocument(documentId: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');

    const doc = await assertDocumentConfidentialityAccess(documentId, isLeadership);

    const updated = await (prisma as any).document.update({
        where: { id: documentId },
        data: { isStarred: !doc.isStarred }
    });

    revalidatePath('/library');
    return updated;
}

export async function moveLibraryDocument(documentId: string, newCategoryId: string | null) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_EDIT');

    await assertDocumentConfidentialityAccess(documentId, isLeadership);

    if (newCategoryId) {
        const targetCat = await (prisma as any).documentCategory.findUnique({ where: { id: newCategoryId } });
        if (targetCat && targetCat.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
            throw new Error('Chỉ Lãnh đạo mới có quyền di chuyển tài liệu vào thư mục Mật');
        }
    }

    const document = await (prisma as any).document.update({
        where: { id: documentId },
        data: { categoryId: newCategoryId }
    });

    revalidatePath('/library');
    revalidatePath(`/library/document/${documentId}`);
    return document;
}

export async function deleteLibraryDocument(id: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_DELETE');

    const doc = await (prisma as any).document.findUnique({
        where: { id },
        include: { category: true }
    });

    if (doc) {
        const isConfidential = doc.securityLevel === 'CONFIDENTIAL' || doc.category?.securityLevel === 'CONFIDENTIAL';
        if (isConfidential && !isLeadership) {
            throw new Error('Chỉ Lãnh đạo mới có quyền xóa tài liệu Mật này');
        }
    }

    await (prisma as any).document.delete({ where: { id } });
    revalidatePath('/library');
}

export async function getDocumentComments(documentId: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await assertDocumentConfidentialityAccess(documentId, isLeadership);

    return await (prisma as any).documentComment.findMany({
        where: { documentId, parentId: null },
        include: {
            user: { select: { name: true, avatar: true } },
            replies: {
                include: { user: { select: { name: true, avatar: true } } },
                orderBy: { createdAt: 'asc' }
            }
        },
        orderBy: { createdAt: 'asc' }
    });
}

export async function addDocumentComment(documentId: string, content: string, parentId?: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await assertDocumentConfidentialityAccess(documentId, isLeadership);

    const comment = await (prisma as any).documentComment.create({
        data: {
            content,
            documentId,
            userId: user.id,
            parentId: parentId || null
        }
    });
    revalidatePath(`/library/document/${documentId}`);
    return comment;
}

export async function getMyDocumentNotes(documentId: string) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await assertDocumentConfidentialityAccess(documentId, isLeadership);

    return await (prisma as any).documentNote.findMany({
        where: { documentId, userId: user.id },
        orderBy: { createdAt: 'desc' }
    });
}

export async function addDocumentNote(documentId: string, content: string, pageNumber?: number, videoTime?: number) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await assertDocumentConfidentialityAccess(documentId, isLeadership);

    const note = await (prisma as any).documentNote.create({
        data: {
            content,
            documentId,
            userId: user.id,
            pageNumber,
            videoTime
        }
    });
    revalidatePath(`/library/document/${documentId}`);
    return note;
}

export async function deleteDocumentNote(id: string) {
    const { user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    const note = await (prisma as any).documentNote.findUnique({ where: { id } });
    if (!note || note.userId !== user.id) throw new Error('Unauthorized');
    await (prisma as any).documentNote.delete({ where: { id } });
    revalidatePath(`/library/document/${note.documentId}`);
}

// -- ONLINE RICH TEXT DOCUMENT & PUBLIC SHARING ACTIONS --

export async function createOnlineDocument(data: {
    title: string;
    description?: string;
    content: string;
    categoryId?: string;
    securityLevel?: 'INHERIT' | 'PUBLIC' | 'CONFIDENTIAL';
    isShareable?: boolean;
    sharePassword?: string;
    shareExpiresAt?: string | null;
    allowDownload?: boolean;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_CREATE');

    if (data.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ cấp Lãnh đạo mới có quyền tạo văn bản ở mức Mật');
    }

    const shareToken = 'doc_' + crypto.randomBytes(12).toString('hex');
    const contentText = data.content || '';
    const byteSize = Buffer.byteLength(contentText, 'utf8');

    const document = await (prisma as any).document.create({
        data: {
            title: data.title.trim() || 'Văn bản không tiêu đề',
            description: data.description?.trim() || null,
            content: contentText,
            fileType: 'DOC_ONLINE',
            fileUrl: null,
            size: byteSize,
            categoryId: data.categoryId || null,
            securityLevel: data.securityLevel || 'INHERIT',
            isShareable: !!data.isShareable,
            shareToken,
            sharePassword: hashSharePassword(data.sharePassword),
            shareExpiresAt: data.shareExpiresAt ? new Date(data.shareExpiresAt) : null,
            allowDownload: data.allowDownload ?? true,
            version: '1.0',
            creatorId: user.id
        }
    });

    revalidatePath('/library');
    if (data.categoryId) revalidatePath(`/library?category=${data.categoryId}`);
    return document;
}

export async function updateOnlineDocument(id: string, data: {
    title: string;
    description?: string;
    content: string;
    categoryId?: string;
    securityLevel?: 'INHERIT' | 'PUBLIC' | 'CONFIDENTIAL';
    isShareable?: boolean;
    sharePassword?: string;
    shareExpiresAt?: string | null;
    allowDownload?: boolean;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_EDIT');

    const existing = await assertDocumentConfidentialityAccess(id, isLeadership);

    if (data.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
        throw new Error('Chỉ Lãnh đạo mới có quyền đặt cấp bảo mật Mật');
    }
    if (data.categoryId) {
        const targetCat = await (prisma as any).documentCategory.findUnique({ where: { id: data.categoryId } });
        if (targetCat && targetCat.securityLevel === 'CONFIDENTIAL' && !isLeadership) {
            throw new Error('Chỉ Lãnh đạo mới có quyền chuyển tài liệu vào thư mục Mật');
        }
    }

    const contentText = data.content !== undefined ? data.content : existing.content;
    const byteSize = Buffer.byteLength(contentText || '', 'utf8');

    // Ensure shareToken exists if sharing is enabled
    let shareToken = existing.shareToken;
    if (!shareToken) {
        shareToken = 'doc_' + crypto.randomBytes(12).toString('hex');
    }

    // Increment minor version (e.g. 1.0 -> 1.1)
    let nextVersion = existing.version || '1.0';
    try {
        const parts = nextVersion.split('.');
        if (parts.length === 2) {
            nextVersion = `${parts[0]}.${parseInt(parts[1]) + 1}`;
        }
    } catch {
        nextVersion = '1.1';
    }

    const updated = await (prisma as any).document.update({
        where: { id },
        data: {
            title: data.title ? data.title.trim() : existing.title,
            description: data.description !== undefined ? (data.description?.trim() || null) : existing.description,
            content: contentText,
            size: byteSize,
            categoryId: data.categoryId !== undefined ? (data.categoryId || null) : existing.categoryId,
            securityLevel: data.securityLevel || existing.securityLevel,
            isShareable: data.isShareable !== undefined ? !!data.isShareable : existing.isShareable,
            shareToken,
            sharePassword: data.sharePassword !== undefined ? hashSharePassword(data.sharePassword) : existing.sharePassword,
            shareExpiresAt: data.shareExpiresAt !== undefined ? (data.shareExpiresAt ? new Date(data.shareExpiresAt) : null) : existing.shareExpiresAt,
            allowDownload: data.allowDownload !== undefined ? !!data.allowDownload : existing.allowDownload,
            version: nextVersion
        }
    });

    revalidatePath('/library');
    revalidatePath(`/library/document/${id}`);
    revalidatePath(`/library/editor/${id}`);
    return updated;
}

export async function updateDocumentSharingSettings(id: string, settings: {
    isShareable: boolean;
    sharePassword?: string | null;
    shareExpiresAt?: string | null;
    allowDownload?: boolean;
}) {
    const { isLeadership, user } = await getLeadershipStatus();
    if (!user) throw new Error('Unauthorized');
    await verifyActionPermission('LIBRARY_EDIT');

    const existing = await assertDocumentConfidentialityAccess(id, isLeadership);

    let shareToken = existing.shareToken;
    if (!shareToken) {
        shareToken = 'doc_' + crypto.randomBytes(12).toString('hex');
    }

    const updated = await (prisma as any).document.update({
        where: { id },
        data: {
            isShareable: settings.isShareable,
            shareToken,
            sharePassword: hashSharePassword(settings.sharePassword),
            shareExpiresAt: settings.shareExpiresAt ? new Date(settings.shareExpiresAt) : null,
            allowDownload: settings.allowDownload ?? true
        }
    });

    revalidatePath('/library');
    revalidatePath(`/library/document/${id}`);
    return updated;
}

export async function getPublicDocument(token: string, passwordInput?: string) {
    if (!token) return { error: 'NOT_FOUND' };

    const doc = await (prisma as any).document.findFirst({
        where: { shareToken: token },
        include: {
            creator: { select: { name: true, avatar: true, email: true } },
            category: { select: { name: true } }
        }
    });

    if (!doc) return { error: 'NOT_FOUND' };
    if (!doc.isShareable) return { error: 'DISABLED' };

    // Check expiration
    if (doc.shareExpiresAt && new Date() > new Date(doc.shareExpiresAt)) {
        return { error: 'EXPIRED', expiresAt: doc.shareExpiresAt };
    }

    // Check password protection with brute-force rate limit
    if (doc.sharePassword && doc.sharePassword.trim() !== '') {
        if (passwordInput) {
            const rl = checkRateLimit(`doc_pw:${doc.id}`, 10, 15 * 60 * 1000);
            if (!rl.allowed) {
                return {
                    isPasswordProtected: true,
                    title: doc.title,
                    creatorName: doc.creator?.name || 'Doanh nghiệp',
                    error: 'WRONG_PASSWORD'
                };
            }
        }
        if (!passwordInput || !verifySharePassword(passwordInput, doc.sharePassword)) {
            return {
                isPasswordProtected: true,
                title: doc.title,
                creatorName: doc.creator?.name || 'Doanh nghiệp',
                error: passwordInput ? 'WRONG_PASSWORD' : null
            };
        }
    }

    // Increment public view count silently
    try {
        await (prisma as any).document.update({
            where: { id: doc.id },
            data: { viewCount: { increment: 1 } }
        });
    } catch {}

    const layoutSettings = await getLayoutSettings();

    return {
        document: {
            id: doc.id,
            title: doc.title,
            description: doc.description,
            content: doc.content,
            fileType: doc.fileType,
            fileUrl: signLocalFileUrl(doc.fileUrl),
            version: doc.version,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            allowDownload: doc.allowDownload,
            categoryName: doc.category?.name,
            creator: doc.creator
        },
        company: {
            name: layoutSettings?.name || 'T-SOLUTIONS ENTERPRISE',
            logo: layoutSettings?.logo || null
        }
    };
}
