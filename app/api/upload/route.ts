import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { hasMatchingPermission } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB max upload size
const ALLOWED_BUCKETS = new Set(['documents', 'branding', 'company', 'avatars', 'media', 'invoices']);
const ADMIN_PUBLIC_BUCKETS = new Set(['branding', 'company']);
const IMAGE_ONLY_BUCKETS = new Set(['branding', 'company', 'avatars']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico']);

function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
    if (ext === '.png') {
        return (
            buffer.length >= 8 &&
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0d &&
            buffer[5] === 0x0a &&
            buffer[6] === 0x1a &&
            buffer[7] === 0x0a
        );
    }
    if (ext === '.jpg' || ext === '.jpeg') {
        return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (ext === '.gif') {
        if (buffer.length < 6) return false;
        const header = buffer.subarray(0, 6).toString('ascii');
        return header === 'GIF87a' || header === 'GIF89a';
    }
    if (ext === '.webp') {
        return (
            buffer.length >= 12 &&
            buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WEBP'
        );
    }
    if (ext === '.ico') {
        if (buffer.length < 4) return false;
        const isIco = buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00;
        const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
        return isIco || isPng;
    }
    if (ext === '.pdf') {
        return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    return true;
}

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const rl = checkRateLimit(`upload:user:${session.user.id}`, 60, 60 * 1000);
        if (!rl.allowed) {
            return NextResponse.json(
                { error: "Bạn đang tải tệp lên quá nhanh. Vui lòng thử lại sau." },
                { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
            );
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const requestedBucket = ((formData.get("bucket") as string | null) || "documents").trim().toLowerCase();
        const bucket = ALLOWED_BUCKETS.has(requestedBucket) ? requestedBucket : "documents";

        if (ADMIN_PUBLIC_BUCKETS.has(bucket)) {
            const perms = (session.user.permissions as string[]) || [];
            const canEditSettings =
                session.user.role === 'ADMIN' ||
                hasMatchingPermission(perms, session.user.role, 'SETTINGS_EDIT');
            if (!canEditSettings) {
                return NextResponse.json(
                    { error: "Forbidden: Chỉ Quản trị viên hoặc người có quyền Cài đặt mới được tải tệp vào thư mục này." },
                    { status: 403 }
                );
            }
        }

        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        }

        if (file.size > MAX_UPLOAD_BYTES) {
            return NextResponse.json({ error: "File size exceeds 25MB limit." }, { status: 413 });
        }

        const rawExt = path.extname(file.name).toLowerCase();

        if (IMAGE_ONLY_BUCKETS.has(bucket)) {
            if (!IMAGE_EXTENSIONS.has(rawExt)) {
                return NextResponse.json(
                    { error: "Chỉ cho phép tải lên tệp hình ảnh (png, jpg, jpeg, webp, gif, ico) cho thư mục này." },
                    { status: 415 }
                );
            }
        } else {
            // Strict File Extension Whitelist (excludes active scriptable formats like .svg/.html/.xml by default)
            const allowedExtensions = [
                '.png', '.jpg', '.jpeg', '.gif', '.webp',
                '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.ppt', '.pptx', '.txt',
                '.zip', '.rar', '.7z', '.tar', '.gz',
                '.mp4', '.webm', '.mov', '.avi', '.mkv',
                '.mp3', '.wav', '.m4a',
                '.json'
            ];
            if (!allowedExtensions.includes(rawExt)) {
                return NextResponse.json({ error: `File type ${rawExt} is not allowed for security reasons.` }, { status: 415 });
            }
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        if (!verifyMagicBytes(buffer, rawExt)) {
            return NextResponse.json(
                { error: "Nội dung tệp không khớp với định dạng khai báo." },
                { status: 415 }
            );
        }

        // Store strictly inside protected uploads_data/<bucket> (never duplicate into public/ static folder)
        const uploadDir = path.join(process.cwd(), "uploads_data", bucket);
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const uniqueToken = crypto.randomBytes(16).toString('hex');
        const filename = `${session.user.id}-${Date.now()}-${uniqueToken}${rawExt}`;
        const filepath = path.join(uploadDir, filename);
        fs.writeFileSync(filepath, buffer);

        const url = `/api/files/${bucket}/${filename}`;

        return NextResponse.json({ url });
    } catch (e: any) {
        console.error("File upload error:", e);
        return NextResponse.json({ error: "Đã xảy ra lỗi khi tải tệp lên. Vui lòng thử lại." }, { status: 500 });
    }
}
