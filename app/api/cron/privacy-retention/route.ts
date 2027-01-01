import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/**
 * Cron endpoint for personal data retention cleanup (PDPL compliance).
 * Purges LoginLog & DocumentTrackingEvent older than retentionDays (default 180 days).
 */
export async function GET(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const cronSecret = process.env.CRON_SECRET;
        if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const retentionSetting = await prisma.systemSetting.findUnique({
            where: { key: 'PRIVACY_RETENTION_DAYS' },
            select: { value: true }
        });
        const retentionDays = Math.max(30, parseInt(retentionSetting?.value || '180', 10) || 180);
        const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

        const [deletedLoginLogs, deletedTrackingEvents] = await Promise.all([
            prisma.loginLog.deleteMany({ where: { loginAt: { lt: cutoffDate } } }),
            prisma.documentTrackingEvent.deleteMany({ where: { createdAt: { lt: cutoffDate } } }),
        ]);

        return NextResponse.json({
            success: true,
            retentionDays,
            cutoffDate: cutoffDate.toISOString(),
            deletedLoginLogs: deletedLoginLogs.count,
            deletedTrackingEvents: deletedTrackingEvents.count,
        });
    } catch (error: any) {
        console.error('Privacy retention cron error:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
