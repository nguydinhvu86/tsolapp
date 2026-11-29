'use server';

import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { revalidatePath } from 'next/cache';
import nodemailer from 'nodemailer';
import { verifyActionPermission } from '@/lib/permissions';
import { recordSecurityAuditLog } from '@/lib/audit-log';
import { encryptSensitive, decryptSensitive } from '@/lib/crypto';

const MASKED_SECRET = '********';

const EMAIL_SETTING_KEYS = [
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_SECURE',
    'SMTP_IGNORE_TLS',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM_NAME',
    'SMTP_FROM_EMAIL'
];

export async function getEmailSettings() {
    await verifyActionPermission('SETTINGS_VIEW_ALL');

    const settings = await prisma.systemSetting.findMany({
        where: { key: { in: EMAIL_SETTING_KEYS } }
    });

    const settingsMap: Record<string, string> = {};
    settings.forEach(s => {
        if (s.key === 'SMTP_PASS') {
            settingsMap[s.key] = s.value ? MASKED_SECRET : '';
        } else {
            settingsMap[s.key] = s.value;
        }
    });
    return settingsMap;
}

export async function updateEmailSettings(data: Record<string, string>) {
    const actor = await verifyActionPermission('SETTINGS_EDIT');

    let passwordUpdated = false;
    // Upsert từng key
    for (const key of Object.keys(data)) {
        if (!EMAIL_SETTING_KEYS.includes(key)) continue;

        let valueToStore = data[key];
        if (key === 'SMTP_PASS') {
            const trimmed = (valueToStore || '').trim();
            if (!trimmed || trimmed === MASKED_SECRET) {
                continue;
            }
            valueToStore = encryptSensitive(trimmed) || trimmed;
            passwordUpdated = true;
        }

        await prisma.systemSetting.upsert({
            where: { key },
            update: { value: valueToStore },
            create: { key, value: valueToStore }
        });
    }

    await recordSecurityAuditLog({
        userId: (actor as any)?.id,
        entityType: 'EMAIL_CONFIG',
        entityId: 'SMTP',
        action: 'UPDATE_EMAIL_SETTINGS',
        details: `Cập nhật cấu hình SMTP (host=${data.SMTP_HOST || ''}, user=${data.SMTP_USER || ''})`,
        newData: {
            SMTP_HOST: data.SMTP_HOST,
            SMTP_PORT: data.SMTP_PORT,
            SMTP_USER: data.SMTP_USER,
            SMTP_FROM_EMAIL: data.SMTP_FROM_EMAIL,
            passwordUpdated,
        },
    });

    revalidatePath('/email-config');

    return { success: true };
}

export async function testEmailConnection(data: Record<string, string>) {
    const user = await verifyActionPermission('SETTINGS_EDIT');
    if (!user) throw new Error('Unauthorized');
    
    try {
        let smtpPass = data.SMTP_PASS;
        if (!smtpPass || smtpPass.trim() === '' || smtpPass.trim() === MASKED_SECRET) {
            const storedPass = await prisma.systemSetting.findUnique({ where: { key: 'SMTP_PASS' } });
            smtpPass = decryptSensitive(storedPass?.value) || '';
        }

        const transporter = nodemailer.createTransport({
            host: data.SMTP_HOST || '',
            port: parseInt(data.SMTP_PORT || '587'),
            secure: data.SMTP_SECURE === 'true', // true for 465, false for other ports
            auth: {
                user: data.SMTP_USER,
                pass: smtpPass,
            },
            tls: data.SMTP_IGNORE_TLS === 'true' ? { rejectUnauthorized: false } : undefined
        });

        // Verify connection configuration
        await transporter.verify();

        // Optional: Send a test email
        await transporter.sendMail({
            from: `"${data.SMTP_FROM_NAME || 'Test System'}" <${data.SMTP_FROM_EMAIL || data.SMTP_USER}>`,
            to: (user as any).email || data.SMTP_USER, // Gửi về chính email đang đăng nhập hoặc email config
            subject: 'Test Email Configuration - ContractMgr',
            html: '<p>Cấu hình hệ thống Email của bạn đang hoạt động bình thường!</p>',
        });

        return { success: true, message: 'Kết nối máy chủ Email thành công và email kiểm tra đã được gửi.' };
    } catch (error: any) {
        console.error("SMTP Test Error:", error);
        return { success: false, error: error.message || 'Lỗi kết nối máy chủ Email.' };
    }
}
