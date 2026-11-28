import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import fs from "fs";
import path from "path";

import crypto from "crypto";

const ALLOWED_AVATAR_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const formData = await req.formData();
        const file = formData.get("avatar") as File | null;

        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        }

        if (file.size > MAX_AVATAR_BYTES) {
            return NextResponse.json({ error: "Avatar file size exceeds 5MB limit" }, { status: 413 });
        }

        const ext = path.extname(file.name).toLowerCase();
        if (!ALLOWED_AVATAR_EXTENSIONS.has(ext)) {
            return NextResponse.json({ error: "Only PNG, JPG, JPEG, or WEBP avatars are allowed" }, { status: 415 });
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        // Store strictly in uploads_data (never duplicate into public/)
        const uploadDir = path.join(process.cwd(), "uploads_data", "avatars");
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const token = crypto.randomBytes(8).toString('hex');
        const filename = `${session.user.id}-${Date.now()}-${token}${ext}`;
        const filepath = path.join(uploadDir, filename);
        fs.writeFileSync(filepath, buffer);

        const avatarUrl = `/api/files/avatars/${filename}`;

        await prisma.user.update({
            where: { id: session.user.id },
            data: { avatar: avatarUrl }
        });

        return NextResponse.json({ url: avatarUrl });
    } catch (e: any) {
        console.error('AVATAR_UPLOAD_ERROR:', e);
        return NextResponse.json({ error: e.message || "Something went wrong" }, { status: 500 });
    }
}
