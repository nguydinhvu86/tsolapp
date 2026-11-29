import { prisma } from '@/lib/prisma';
import { decryptSensitive } from '@/lib/crypto';

export interface PbxSettings {
    url: string;
    reportUrl: string;
    key: string;
    domain: string;
}

export async function getPbxSettingsInternal(): Promise<PbxSettings> {
    const [urlSet, reportUrlSet, keySet, domainSet, pbxConfig] = await Promise.all([
        prisma.systemSetting.findUnique({ where: { key: 'PBX_URL' } }),
        prisma.systemSetting.findUnique({ where: { key: 'PBX_REPORT_URL' } }),
        prisma.systemSetting.findUnique({ where: { key: 'PBX_KEY' } }),
        prisma.systemSetting.findUnique({ where: { key: 'PBX_DOMAIN' } }),
        (prisma as any).pbxConfig.findFirst(),
    ]);

    const rawKey = pbxConfig?.apiKey || keySet?.value || process.env.PBX_KEY || '';
    const decryptedKey = rawKey ? (decryptSensitive(rawKey) || '') : '';

    return {
        url: (pbxConfig?.pbxEndpoint || urlSet?.value || process.env.PBX_URL || '').trim(),
        reportUrl: (pbxConfig?.pbxReportEndpoint || reportUrlSet?.value || process.env.PBX_REPORT_URL || '').trim(),
        key: decryptedKey.trim(),
        domain: (pbxConfig?.domain || domainSet?.value || process.env.PBX_DOMAIN || '').trim(),
    };
}

export async function syncPbxCallLogsInternal(days = 1): Promise<{ success: boolean; count?: number; error?: string }> {
    const settings = await getPbxSettingsInternal();
    if (!settings.key) {
        return { success: false, error: 'Chưa cấu hình khóa API tổng đài (PBX)' };
    }
    if (!settings.reportUrl) {
        return { success: false, error: 'Chưa cấu hình địa chỉ máy chủ báo cáo tổng đài (PBX Report URL)' };
    }

    let baseUrl = settings.reportUrl;
    if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = 'http://' + baseUrl;
    }

    const url = `${baseUrl}/internal/Reports/cdr/format/json`;

    const safeDays = Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 90) : 1;
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - safeDays);

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                key: settings.key,
                startdate: startDate.toISOString().split('T')[0],
                enddate: today.toISOString().split('T')[0],
            }),
        });

        if (!res.ok) {
            return { success: false, error: 'Lỗi kết nối đến máy chủ tổng đài.' };
        }

        const data = await res.json();
        if (!data || !data.result || !Array.isArray(data.result)) {
            return { success: false, error: 'Dữ liệu trả về không hợp lệ.' };
        }

        let syncedCount = 0;

        for (const log of data.result) {
            const isOutbound = log.direction === 'Outbound';
            const phone = isOutbound ? log.destination : log.callerid;
            const extension = isOutbound ? log.callerid : log.destination;

            const customer = phone ? await prisma.customer.findFirst({ where: { phone } }) : null;
            const lead = (!customer && phone) ? await prisma.lead.findFirst({ where: { phone } }) : null;
            const agent = extension ? await prisma.user.findFirst({ where: { extension } as any, select: { id: true } }) : null;

            await (prisma as any).callLog.upsert({
                where: { callId: log.callid },
                update: {
                    duration: parseInt(log.duration || '0', 10),
                    billsec: parseInt(log.billsec || '0', 10),
                    status: log.status || 'UNKNOWN',
                    recordingUrl: log.recordingpath || '',
                    type: isOutbound ? 'OUTBOUND' : 'INBOUND',
                },
                create: {
                    callId: log.callid,
                    type: isOutbound ? 'OUTBOUND' : 'INBOUND',
                    phone: phone || '',
                    extension: extension || '',
                    userId: agent?.id,
                    customerId: customer?.id,
                    leadId: lead?.id,
                    startedAt: new Date(log.calldate),
                    duration: parseInt(log.duration || '0', 10),
                    billsec: parseInt(log.billsec || '0', 10),
                    status: log.status || 'UNKNOWN',
                    recordingUrl: log.recordingpath || '',
                },
            });
            syncedCount++;
        }

        return { success: true, count: syncedCount };
    } catch (e: any) {
        console.error('Sync PBX error:', e);
        return { success: false, error: e.message || 'Lỗi đồng bộ dữ liệu tổng đài' };
    }
}
