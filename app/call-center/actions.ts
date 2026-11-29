'use server'

import { prisma } from "@/lib/prisma";
import { requireStaffSession, verifyActionPermission } from '@/lib/permissions';
import { getPbxSettingsInternal, syncPbxCallLogsInternal } from '@/lib/pbx-sync';

export async function clickToCall(to_number: string) {
    const staffUser = await requireStaffSession();
    await verifyActionPermission(['CALL_CENTER_VIEW', 'USE_SOFTPHONE']);

    const user = await prisma.user.findUnique({
        where: { id: staffUser.id },
        select: { id: true, extension: true }
    });
    if (!user || !user.extension) {
        return { success: false, error: 'Bạn chưa được cấu hình số nội bộ (Extension) trong hồ sơ.' };
    }
    const from_number = user.extension;

    const settings = await getPbxSettingsInternal();
    if (!settings.url || !settings.key || !settings.domain) {
        return { success: false, error: 'Chưa cấu hình khóa API tổng đài (PBX)' };
    }

    let baseUrl = settings.url;
    if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = 'https://' + baseUrl;
    }

    const safeTo = to_number.replace(/\D/g, ''); // Strip non-numeric chars
    if (!safeTo) {
        return { success: false, error: 'Số điện thoại không hợp lệ.' };
    }

    const url = `${baseUrl}/api/CallControl/dial/from_number/${encodeURIComponent(from_number)}/to_number/${encodeURIComponent(safeTo)}/key/${encodeURIComponent(settings.key)}/domain/${encodeURIComponent(settings.domain)}`;
    
    try {
        const res = await fetch(url, { method: 'GET' });
        if (res.ok) {
            try {
                const customer = await prisma.customer.findFirst({ where: { phone: { endsWith: safeTo.slice(-9) } } });
                const lead = !customer ? await prisma.lead.findFirst({ where: { phone: { endsWith: safeTo.slice(-9) } } }) : null;
                
                await (prisma as any).callLog.create({
                    data: {
                        callId: 'tmp-out-' + Date.now(),
                        type: 'OUTBOUND',
                        phone: to_number,
                        extension: from_number,
                        userId: user.id,
                        customerId: customer?.id,
                        leadId: lead?.id,
                        startedAt: new Date(),
                        duration: 0,
                        billsec: 0,
                        status: 'RINGING',
                        recordingUrl: ''
                    }
                });
            } catch (e) {
                console.error("Failed to write temporary clickToCall log", e);
            }
            return { success: true };
        }
        return { success: false, error: await res.text() };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function spyCall(src: string, dst: string, mode: 'whisper' | 'threeway' | 'caller' | 'callee') {
    await verifyActionPermission('CALL_CENTER_VIEW_ALL');

    const settings = await getPbxSettingsInternal();
    if (!settings.url || !settings.key) {
        return { success: false, error: 'Chưa cấu hình khóa API tổng đài (PBX)' };
    }

    let baseUrl = settings.url;
    if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = 'https://' + baseUrl;
    }

    const url = `${baseUrl}/api/Agent/spy/format/json`;
    
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                key: settings.key,
                src,
                dst,
                mode
            })
        });
        if (res.ok) {
            return { success: true };
        }
        return { success: false, error: await res.text() };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getExtensionStatus(exts: string[]) {
    const staffUser = await requireStaffSession(false);
    if (!staffUser) return [];

    const allowed = await verifyActionPermission(['CALL_CENTER_VIEW', 'USE_SOFTPHONE'], false);
    if (!allowed) return [];

    if (!exts.length) return [];
    
    const settings = await getPbxSettingsInternal();
    if (!settings.url || !settings.key) return []; // Graceful failure for dashboard

    let baseUrl = settings.url;
    if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        baseUrl = 'https://' + baseUrl;
    }

    const url = `${baseUrl}/api/Agent/status/format/json`;
    
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                key: settings.key,
                list: exts.map(ext => ({ ext }))
            })
        });
        if (res.ok) {
            const data = await res.json();
            return data;
        }
        return [];
    } catch (e) {
        console.error("Fetch EXT Status error:", e);
        return [];
    }
}

export async function syncPbxCallLogs(days = 1) {
    await verifyActionPermission('CALL_CENTER_VIEW_ALL');
    return await syncPbxCallLogsInternal(days);
}
