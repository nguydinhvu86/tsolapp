import nodemailer from 'nodemailer';
import { prisma } from './prisma';
import { triggerPusherEvent } from './pusher-server';
import { decryptSensitive } from './crypto';

interface SendEmailParams {
    to: string;
    cc?: string | string[];
    subject: string;
    htmlBody: string;
    senderId?: string;
    customerId?: string;
    estimateId?: string;
    quoteId?: string;
    invoiceId?: string;
    leadId?: string;
    taskId?: string;
    attachmentName?: string;
    attachmentBase64?: string;
}

export async function sendEmailWithTracking(params: SendEmailParams) {
    const { to, cc, subject, htmlBody, senderId, customerId, estimateId, quoteId, invoiceId, leadId, taskId, attachmentName, attachmentBase64 } = params;

    // Fetch Email Configuration from Database
    const settings = await prisma.systemSetting.findMany({
        where: { key: { startsWith: 'SMTP_' } }
    });

    const config: Record<string, string> = {};
    settings.forEach(s => config[s.key] = s.value);

    // Create a transporter object dynamically
    const transporter = nodemailer.createTransport({
        host: config.SMTP_HOST || process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(config.SMTP_PORT || process.env.SMTP_PORT || '587'),
        secure: (config.SMTP_SECURE === 'true') || (process.env.SMTP_SECURE === 'true'),
        auth: {
            user: config.SMTP_USER || process.env.SMTP_USER,
            pass: (config.SMTP_PASS ? decryptSensitive(config.SMTP_PASS) : null) || process.env.SMTP_PASS,
        },
        tls: config.SMTP_IGNORE_TLS === 'true' ? { rejectUnauthorized: false } : undefined
    });

    const trackingId = require('crypto').randomUUID();

    // 1. Prepare Tracking HTML first
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://inside.tsol.vn';
    const trackingPixelUrl = `${appUrl}/api/email/track?id=${trackingId}`;
    const trackingPixel = `<img src="${trackingPixelUrl}" width="1" height="1" style="display:none;" />`;

    let processedHtml = htmlBody;
    const urlRegex = /href=["']([^"']+)["']/g;
    processedHtml = processedHtml.replace(urlRegex, (match, url) => {
        if (url.startsWith('http')) {
            const decodedUrl = url.replace(/&amp;/g, '&');
            const clickUrl = `${appUrl}/api/email/click?id=${trackingId}&url=${encodeURIComponent(decodedUrl)}`;
            return `href="${clickUrl}"`;
        }
        return match;
    });

    const finalHtml = `${processedHtml}${trackingPixel}`;

    // 2. Create EmailLog in database (store htmlBody without tracking pixel so internal previews never trigger opens)
    const emailLog = await (prisma as any).emailLog.create({
        data: {
            trackingId: trackingId,
            toEmail: to,
            subject,
            body: htmlBody,
            status: 'SENT',
            senderId,
            customerId,
            estimateId,
            quoteId,
            invoiceId,
            leadId,
            taskId,
        }
    });

    if (senderId) {
        await triggerPusherEvent(`user-${senderId}`, 'new-notification', { type: 'SILENT_REFRESH' });
    }

    const fromName = config.SMTP_FROM_NAME || process.env.SMTP_FROM_NAME || 'TRỊNH GIA ERP';
    const fromEmail = config.SMTP_FROM_EMAIL || config.SMTP_USER || process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || 'vutg@trinhgiatelecom.vn';

    // Handle Attachments
    const attachments = [];
    if (attachmentName && attachmentBase64) {
        let base64Data = attachmentBase64;
        if (attachmentBase64.includes('base64,')) {
            base64Data = attachmentBase64.split('base64,')[1];
        }
        attachments.push({
            filename: attachmentName,
            content: Buffer.from(base64Data, 'base64'),
            contentType: 'application/pdf'
        });
    }

    // 3. Send the email
    try {
        const normalizedCc = Array.isArray(cc)
            ? cc.map((e) => e.trim()).filter(Boolean)
            : typeof cc === 'string' && cc.trim()
            ? cc.split(',').map((e) => e.trim()).filter(Boolean)
            : [];

        const info = await transporter.sendMail({
            from: `"${fromName}" <${fromEmail}>`,
            to,
            cc: normalizedCc.length > 0 ? normalizedCc : undefined,
            subject,
            html: finalHtml,
            attachments: attachments.length > 0 ? attachments : undefined
        });

        console.log("Message sent: %s", info.messageId);
        return { success: true, emailLogId: emailLog.id };
    } catch (error: any) {
        console.error("Error sending email: ", error);

        // Update log status to failed
        await (prisma as any).emailLog.update({
            where: { id: emailLog.id },
            data: { status: 'FAILED' }
        });

        return { success: false, error: error.message };
    }
}
