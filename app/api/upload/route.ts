import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB max upload size
const ALLOWED_BUCKETS = new Set(['documents', 'branding', 'media', 'invoices']);

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const requestedBucket = ((formData.get("bucket") as string | null) || "documents").trim().toLowerCase();
        const bucket = ALLOWED_BUCKETS.has(requestedBucket) ? requestedBucket : "documents";

        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        }

        if (file.size > MAX_UPLOAD_BYTES) {
            return NextResponse.json({ error: "File size exceeds 25MB limit." }, { status: 413 });
        }

        const rawExt = path.extname(file.name).toLowerCase();
        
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

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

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
        return NextResponse.json({ error: e.message || "Something went wrong" }, { status: 500 });
    }
}
