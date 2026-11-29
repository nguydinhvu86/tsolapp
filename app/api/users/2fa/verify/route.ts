import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { prisma } from "@/lib/prisma";
import { authenticator } from "@otplib/preset-default";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";
import { encryptSensitive, decryptSensitive } from "@/lib/crypto";

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role === 'CUSTOMER') {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const rl = checkRateLimit(`2fa:verify:${session.user.id}`, 10, 15 * 60 * 1000);
        if (!rl.allowed) {
            return NextResponse.json({ error: "Too many 2FA attempts. Please wait before retrying." }, { status: 429 });
        }

        const body = await req.json();
        const { secret, token, currentPassword, currentToken } = body;

        if (!secret || !token || typeof secret !== 'string') {
            return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
        }

        const dbUser = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: {
                id: true,
                password: true,
                twoFactorEnabled: true,
                twoFactorSecret: true,
            }
        });

        if (!dbUser) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        authenticator.options = { window: 2 };

        // If 2FA is already enabled, require valid currentPassword or current TOTP before overwriting twoFactorSecret
        if (dbUser.twoFactorEnabled) {
            let reauthenticated = false;

            if (typeof currentPassword === 'string' && currentPassword.length > 0 && dbUser.password) {
                reauthenticated = await bcrypt.compare(currentPassword, dbUser.password);
            }

            if (!reauthenticated && currentToken && dbUser.twoFactorSecret) {
                const existingSecret = decryptSensitive(dbUser.twoFactorSecret);
                if (existingSecret) {
                    reauthenticated = authenticator.verify({
                        token: String(currentToken).trim(),
                        secret: existingSecret,
                    });
                }
            }

            if (!reauthenticated) {
                return NextResponse.json(
                    { error: "Vui lòng xác thực mật khẩu hiện tại hoặc mã 2FA hiện tại trước khi thay đổi cài đặt 2FA." },
                    { status: 403 }
                );
            }
        }

        const isValid = authenticator.verify({ token: String(token).trim(), secret });

        if (!isValid) {
            return NextResponse.json({ error: "Invalid token" }, { status: 400 });
        }

        const encryptedSecret = encryptSensitive(secret);
        if (!encryptedSecret) {
            return NextResponse.json({ error: "Verification failed" }, { status: 500 });
        }

        // Save encrypted secret to DB and enable
        await prisma.user.update({
            where: { id: session.user.id },
            data: {
                twoFactorSecret: encryptedSecret,
                twoFactorEnabled: true,
            }
        });

        return NextResponse.json({ success: true });
    } catch (e: any) {
        console.error("2FA verify error:", e);
        return NextResponse.json({ error: "Verification failed" }, { status: 500 });
    }
}
