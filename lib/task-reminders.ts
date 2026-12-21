import { prisma } from '@/lib/prisma';
import { dispatchManyNotifications } from '@/lib/notifications-internal';
import { sendEmailWithTracking } from '@/lib/mailer';
import { escapeHtml } from '@/lib/sanitize';
import { formatDate } from '@/lib/utils/formatters';

const DAY_MS = 24 * 60 * 60 * 1000;
let isProcessingReminders = false;

interface ReminderSummary {
    futureNotified: number;
    dueSoonNotified: number;
    overdueStage1Notified: number;
    overdueStage2Notified: number;
    overdueStage3Notified: number;
    emailsSent: number;
    errors: string[];
}

function getAppBaseUrl(): string {
    return (
        process.env.NEXT_PUBLIC_APP_URL ||
        process.env.NEXTAUTH_URL ||
        'https://erp.incall.vn'
    ).replace(/\/$/, '');
}

function buildReminderEmailHtml(params: {
    heading: string;
    badgeText: string;
    badgeColor: string;
    recipientName: string;
    taskTitle: string;
    taskUrl: string;
    dueDateText: string;
    startDateText?: string;
    messageText: string;
    footerNote?: string;
}) {
    const safeHeading = escapeHtml(params.heading);
    const safeBadge = escapeHtml(params.badgeText);
    const safeRecipient = escapeHtml(params.recipientName);
    const safeTitle = escapeHtml(params.taskTitle);
    const safeDue = escapeHtml(params.dueDateText);
    const safeStart = params.startDateText ? escapeHtml(params.startDateText) : '';
    const safeMsg = escapeHtml(params.messageText);
    const safeFooter = params.footerNote
        ? escapeHtml(params.footerNote)
        : 'Bạn có thể mở chi tiết công việc để đánh dấu hoàn thành hoặc chọn "Ngừng nhắc nhở" nếu không cần nhận thêm cảnh báo cho công việc này.';

    return `
        <div style="max-width:600px;margin:0 auto;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
            <div style="background:#064e3b;padding:20px 24px;color:#ffffff;">
                <div style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;background:${params.badgeColor};color:#ffffff;margin-bottom:8px;">
                    ${safeBadge}
                </div>
                <h2 style="margin:0;font-size:18px;font-weight:700;color:#ffffff;">${safeHeading}</h2>
            </div>
            <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
                <p style="margin:0 0 12px 0;">Xin chào <strong>${safeRecipient}</strong>,</p>
                <p style="margin:0 0 16px 0;">${safeMsg}</p>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
                    <div style="font-size:15px;font-weight:700;color:#0f172a;margin-bottom:6px;">${safeTitle}</div>
                    ${safeStart ? `<div style="font-size:13px;color:#475569;">Ngày bắt đầu: <strong>${safeStart}</strong></div>` : ''}
                    <div style="font-size:13px;color:#475569;">Hạn hoàn thành: <strong>${safeDue}</strong></div>
                </div>
                <a href="${params.taskUrl}" style="display:inline-block;padding:10px 20px;border-radius:8px;background:#059669;color:#ffffff;text-decoration:none;font-weight:600;font-size:13.5px;">
                    Xem Chi Tiết Công Việc
                </a>
                <p style="margin:20px 0 0 0;font-size:12px;color:#64748b;">
                    ${safeFooter}
                </p>
            </div>
        </div>
    `;
}

async function sendTaskReminderEmails(
    recipients: { id: string; name: string | null; email: string | null }[],
    taskId: string,
    subject: string,
    htmlBuilder: (recipientName: string) => string,
    summary: ReminderSummary
) {
    for (const user of recipients) {
        if (!user.email) continue;
        try {
            const res = await sendEmailWithTracking({
                to: user.email,
                subject,
                htmlBody: htmlBuilder(user.name || user.email),
                taskId,
            });
            if (res.success) {
                summary.emailsSent += 1;
            }
        } catch (err: any) {
            summary.errors.push(`Email error (task=${taskId}, user=${user.id}): ${err?.message || err}`);
        }
    }
}

/**
 * Processes all automated task notifications:
 * 1. Future tasks activating / appearing (Email + In-App + Web/Mobile Push)
 * 2. Upcoming due tasks (within 24h of dueDate) (Email + In-App + Web/Mobile Push)
 * 3. Overdue tasks escalation:
 *    - Stage 1: >= 1 day overdue
 *    - Stage 2: 3 days after Stage 1 (or >= 4 days overdue)
 *    - Stage 3: 7 days after Stage 2 (or >= 11 days overdue)
 * Skips any task where status is DONE/CANCELLED or muteReminders is true.
 */
export async function processTaskReminders(): Promise<ReminderSummary> {
    if (isProcessingReminders) {
        return {
            futureNotified: 0,
            dueSoonNotified: 0,
            overdueStage1Notified: 0,
            overdueStage2Notified: 0,
            overdueStage3Notified: 0,
            emailsSent: 0,
            errors: ['Skipped: another reminder run is already in progress'],
        };
    }

    isProcessingReminders = true;
    try {
        return await runTaskRemindersInternal();
    } finally {
        isProcessingReminders = false;
    }
}

async function runTaskRemindersInternal(): Promise<ReminderSummary> {
    const now = new Date();
    const baseUrl = getAppBaseUrl();
    const summary: ReminderSummary = {
        futureNotified: 0,
        dueSoonNotified: 0,
        overdueStage1Notified: 0,
        overdueStage2Notified: 0,
        overdueStage3Notified: 0,
        emailsSent: 0,
        errors: [],
    };

    // Fetch all open, non-muted tasks that might need any reminder
    const openTasks = await (prisma.task as any).findMany({
        where: {
            status: { notIn: ['DONE', 'CANCELLED'] },
            muteReminders: false,
            OR: [
                { futureNotifiedAt: null, startDate: { not: null } },
                { dueSoonNotifiedAt: null, dueDate: { not: null } },
                { overdueReminderStage: { lt: 3 }, dueDate: { lt: now } },
            ],
        },
        include: {
            creator: { select: { id: true, name: true, email: true } },
            assignees: {
                include: {
                    user: { select: { id: true, name: true, email: true } },
                },
            },
        },
    });

    const sevenDaysAhead = new Date(now.getTime() + 7 * DAY_MS);
    const oneDayAhead = new Date(now.getTime() + DAY_MS);

    for (const task of openTasks) {
        try {
            const taskLink = `/tasks/${task.id}`;
            const taskUrl = `${baseUrl}${taskLink}`;
            const dueDate = task.dueDate ? new Date(task.dueDate) : null;
            const startDate = task.startDate ? new Date(task.startDate) : null;
            const createdAt = new Date(task.createdAt);

            const assigneeUsers: { id: string; name: string | null; email: string | null }[] =
                (task.assignees || []).map((a: any) => a.user).filter(Boolean);

            // Deduplicated list of manager (creator) + assignees
            const managerAndAssigneesMap = new Map<string, { id: string; name: string | null; email: string | null }>();
            if (task.creator) {
                managerAndAssigneesMap.set(task.creator.id, task.creator);
            }
            for (const u of assigneeUsers) {
                managerAndAssigneesMap.set(u.id, u);
            }
            const managerAndAssignees = Array.from(managerAndAssigneesMap.values());

            // ------------------------------------------------------------------
            // 1. FUTURE TASK APPEARING / ACTIVATING
            // ------------------------------------------------------------------
            if (!task.futureNotifiedAt && startDate) {
                const wasScheduledInFuture =
                    startDate.getTime() - createdAt.getTime() >= DAY_MS || Boolean(task.parentTaskId);
                const isNowActive =
                    (task.isRecurring && startDate.getTime() <= sevenDaysAhead.getTime()) ||
                    startDate.getTime() <= now.getTime();

                if (wasScheduledInFuture && isNowActive) {
                    const targets = assigneeUsers.length > 0 ? assigneeUsers : (task.creator ? [task.creator] : []);
                    if (targets.length > 0) {
                        const title = 'Công việc dự kiến đã đến lịch thực hiện';
                        const dueStr = dueDate ? formatDate(dueDate) : 'Chưa đặt hạn';
                        const startStr = formatDate(startDate);
                        const message = `Công việc "${task.title}" đã đến thời điểm thực hiện (Bắt đầu: ${startStr}, Hạn chót: ${dueStr}).`;

                        await dispatchManyNotifications(
                            targets.map((u) => ({
                                userId: u.id,
                                title,
                                message,
                                type: 'INFO',
                                link: taskLink,
                            }))
                        );

                        await sendTaskReminderEmails(
                            targets,
                            task.id,
                            `[Nhắc việc] Công việc đã đến lịch thực hiện: ${task.title}`,
                            (recipientName) =>
                                buildReminderEmailHtml({
                                    heading: 'Công việc trong tương lai đã đến lịch thực hiện',
                                    badgeText: 'ĐẾN LỊCH THỰC HIỆN',
                                    badgeColor: '#0284c7',
                                    recipientName,
                                    taskTitle: task.title,
                                    taskUrl,
                                    startDateText: startStr,
                                    dueDateText: dueStr,
                                    messageText: `Công việc định kỳ / đã lên lịch trước dưới đây vừa xuất hiện trong danh sách cần xử lý của bạn.`,
                                }),
                            summary
                        );
                    }

                    await (prisma.task as any).update({
                        where: { id: task.id },
                        data: { futureNotifiedAt: now },
                    });
                    summary.futureNotified += 1;
                }
            }

            // ------------------------------------------------------------------
            // 2. UPCOMING DUE TASK (within 24 hours before dueDate)
            // ------------------------------------------------------------------
            if (
                !task.dueSoonNotifiedAt &&
                dueDate &&
                dueDate.getTime() >= now.getTime() &&
                dueDate.getTime() <= oneDayAhead.getTime()
            ) {
                if (managerAndAssignees.length > 0) {
                    const dueStr = formatDate(dueDate);
                    const title = 'Công việc sắp hết hạn';
                    const message = `Công việc "${task.title}" sắp đến hạn hoàn thành (${dueStr}). Vui lòng kiểm tra và cập nhật tiến độ.`;

                    await dispatchManyNotifications(
                        managerAndAssignees.map((u) => ({
                            userId: u.id,
                            title,
                            message,
                            type: 'WARNING',
                            link: taskLink,
                        }))
                    );

                    await sendTaskReminderEmails(
                        managerAndAssignees,
                        task.id,
                        `[Sắp hết hạn] ${task.title}`,
                        (recipientName) =>
                            buildReminderEmailHtml({
                                heading: 'Nhắc nhở công việc sắp đến hạn',
                                badgeText: 'SẮP HẾT HẠN',
                                badgeColor: '#d97706',
                                recipientName,
                                taskTitle: task.title,
                                taskUrl,
                                dueDateText: dueStr,
                                messageText: `Công việc dưới đây sẽ đến hạn trong vòng 24 giờ tới. Vui lòng hoàn tất và đánh dấu hoàn thành đúng hạn.`,
                            }),
                        summary
                    );
                }

                await (prisma.task as any).update({
                    where: { id: task.id },
                    data: { dueSoonNotifiedAt: now },
                });
                summary.dueSoonNotified += 1;
            }

            // ------------------------------------------------------------------
            // 3. OVERDUE TASK ESCALATION (+1 day -> +3 days -> +7 days)
            // ------------------------------------------------------------------
            if (dueDate && dueDate.getTime() < now.getTime() && (task.overdueReminderStage || 0) < 3) {
                const daysOverdue = Math.floor((now.getTime() - dueDate.getTime()) / DAY_MS);
                const lastNotified = task.lastOverdueNotifiedAt ? new Date(task.lastOverdueNotifiedAt) : null;
                const daysSinceLast = lastNotified
                    ? Math.floor((now.getTime() - lastNotified.getTime()) / DAY_MS)
                    : null;

                const currentStage = task.overdueReminderStage || 0;
                let nextStage: number | null = null;
                let stageLabel = '';

                // Enforce strict cooldown from the actual previous reminder timestamp
                // so old overdue tasks never fire Stage 1 -> 2 -> 3 back-to-back on consecutive cron runs.
                const hasCooldownPassed =
                    !lastNotified || now.getTime() - lastNotified.getTime() >= DAY_MS;

                if (hasCooldownPassed) {
                    if (currentStage === 0 && daysOverdue >= 1) {
                        nextStage = 1;
                        stageLabel = 'Nhắc lần 1 (quá hạn 1 ngày)';
                    } else if (currentStage === 1 && daysSinceLast !== null && daysSinceLast >= 3) {
                        nextStage = 2;
                        stageLabel = 'Nhắc lần 2 (sau 3 ngày chưa hoàn thành)';
                    } else if (currentStage === 2 && daysSinceLast !== null && daysSinceLast >= 7) {
                        nextStage = 3;
                        stageLabel = 'Nhắc lần 3 (sau 7 ngày tiếp theo chưa hoàn thành)';
                    }
                }

                if (nextStage !== null && managerAndAssignees.length > 0) {
                    const dueStr = formatDate(dueDate);
                    const title = `Công việc đã quá hạn ${daysOverdue} ngày`;
                    const message = `[${stageLabel}] Công việc "${task.title}" (hạn ${dueStr}) vẫn chưa được đánh dấu hoàn thành.`;

                    await dispatchManyNotifications(
                        managerAndAssignees.map((u) => ({
                            userId: u.id,
                            title,
                            message,
                            type: 'ERROR',
                            link: taskLink,
                        }))
                    );

                    await sendTaskReminderEmails(
                        managerAndAssignees,
                        task.id,
                        `[Quá hạn ${daysOverdue} ngày - Lần ${nextStage}] ${task.title}`,
                        (recipientName) =>
                            buildReminderEmailHtml({
                                heading: `Cảnh báo công việc quá hạn (${stageLabel})`,
                                badgeText: `QUÁ HẠN ${daysOverdue} NGÀY`,
                                badgeColor: '#e11d48',
                                recipientName,
                                taskTitle: task.title,
                                taskUrl,
                                dueDateText: dueStr,
                                messageText: `Công việc dưới đây đã quá hạn ${daysOverdue} ngày và hiện vẫn chưa được đánh dấu hoàn thành. Vui lòng ưu tiên xử lý hoặc cập nhật trạng thái ngay.`,
                            }),
                        summary
                    );

                    await (prisma.task as any).update({
                        where: { id: task.id },
                        data: {
                            overdueReminderStage: nextStage,
                            lastOverdueNotifiedAt: now,
                        },
                    });

                    if (nextStage === 1) summary.overdueStage1Notified += 1;
                    else if (nextStage === 2) summary.overdueStage2Notified += 1;
                    else if (nextStage === 3) summary.overdueStage3Notified += 1;
                }
            }
        } catch (err: any) {
            summary.errors.push(`Task ${task.id}: ${err?.message || err}`);
        }
    }

    return summary;
}
