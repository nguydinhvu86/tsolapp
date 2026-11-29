import { NextResponse } from 'next/server';
import { syncPbxCallLogsInternal } from '@/lib/pbx-sync';
import { verifyWebhookOrStaffRequest } from '@/lib/webhook-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // Allow 5 minutes execution time

export async function GET(request: Request) {
    if (!(await verifyWebhookOrStaffRequest(request, 'PBX_WEBHOOK_SECRET'))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        // We sync only the last 1 day to make the cronjob quick and efficient (every 5 mins)
        // If they need historically, they can use the UI sync button.
        const result = await syncPbxCallLogsInternal(1);
        return NextResponse.json(result);
    } catch (error: any) {
        console.error('[PBX_SYNC_ROUTE_ERROR]', error);
        return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
    }
}
