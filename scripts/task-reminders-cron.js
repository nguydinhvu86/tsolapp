// Standalone Node script (PM2 / crontab) to trigger Task Reminders every 30 minutes
// Covers: future task activation alerts, upcoming due alerts, and overdue escalation (+1d, +3d, +7d).
// Requires Node 18+ for native fetch.

const APP_URL = (process.env.NEXTAUTH_URL || 'http://127.0.0.1:6688').replace(/\/$/, '');
const CRON_SECRET = process.env.CRON_SECRET || '';
const INTERVAL_MINUTES = Math.max(5, parseInt(process.env.TASK_REMINDER_INTERVAL_MINUTES || '30', 10));

async function runReminderCheck() {
    try {
        console.log(`[${new Date().toISOString()}] Triggering task reminders check...`);
        const headers = CRON_SECRET ? { Authorization: `Bearer ${CRON_SECRET}` } : {};
        const res = await fetch(`${APP_URL}/api/cron/task-reminders`, {
            method: 'POST',
            headers,
        });
        const json = await res.json();
        console.log(`[${new Date().toISOString()}] Task reminders result:`, JSON.stringify(json));
    } catch (e) {
        console.error(`[${new Date().toISOString()}] Task reminders cron error:`, e.message);
    }
}

console.log(`Starting Task Reminders Cron Job (${APP_URL}) - executing every ${INTERVAL_MINUTES} minutes...`);

setInterval(runReminderCheck, INTERVAL_MINUTES * 60 * 1000);

// Run shortly after boot
setTimeout(runReminderCheck, 10000);
