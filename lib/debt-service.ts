/**
 * Single Source of Truth for AR/AP Debt & Aging calculations across the ERP.
 *
 * Rules:
 * - Only finalized/active documents count toward debt (exclude DRAFT and CANCELLED).
 * - Remaining debt per document = Math.max(0, totalAmount - (paidAmount || 0)).
 * - Overdue check is normalized to calendar days relative to start of `asOfDate` (default: today 00:00:00).
 *   A document is overdue when remaining > 0 and effective dueDate (dueDate || date) < todayStart.
 */

export const EXCLUDED_DEBT_STATUSES = ['DRAFT', 'CANCELLED'] as const;

export interface DebtDocumentLike {
    totalAmount?: number | null;
    paidAmount?: number | null;
    status?: string | null;
    dueDate?: Date | string | null;
    date?: Date | string | null;
}

export function getStartOfDay(date: Date = new Date()): Date {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

export function isValidDebtStatus(status?: string | null): boolean {
    if (!status) return false;
    return !EXCLUDED_DEBT_STATUSES.includes(status as any);
}

export function getDocumentRemainingDebt(doc: DebtDocumentLike): number {
    if (!isValidDebtStatus(doc.status)) return 0;
    const total = Number(doc.totalAmount) || 0;
    const paid = Number(doc.paidAmount) || 0;
    return Math.max(0, total - paid);
}

/**
 * Returns number of full calendar days overdue (> 0 means overdue, <= 0 means in due / not yet due).
 */
export function getOverdueDays(doc: DebtDocumentLike, asOfDate: Date = new Date()): number {
    const rawDue = doc.dueDate || doc.date;
    if (!rawDue) return 0;
    const due = getStartOfDay(new Date(rawDue));
    if (isNaN(due.getTime())) return 0;
    const today = getStartOfDay(asOfDate);
    return Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
}

export function isDocumentOverdue(doc: DebtDocumentLike, asOfDate: Date = new Date()): boolean {
    if (getDocumentRemainingDebt(doc) <= 0) return false;
    return getOverdueDays(doc, asOfDate) > 0;
}

export interface DebtAgingSummary {
    currentDebt: number;
    inDue: number;
    overdue1to30: number;
    overdue31to60: number;
    overdue61to90: number;
    overdueOver90: number;
    totalOverdue: number;
}

export function computeDebtAging(docs: DebtDocumentLike[], asOfDate: Date = new Date()): DebtAgingSummary {
    let inDue = 0;
    let overdue1to30 = 0;
    let overdue31to60 = 0;
    let overdue61to90 = 0;
    let overdueOver90 = 0;

    for (const doc of docs) {
        const remaining = getDocumentRemainingDebt(doc);
        if (remaining <= 0) continue;

        const diffDays = getOverdueDays(doc, asOfDate);
        if (diffDays <= 0) {
            inDue += remaining;
        } else if (diffDays <= 30) {
            overdue1to30 += remaining;
        } else if (diffDays <= 60) {
            overdue31to60 += remaining;
        } else if (diffDays <= 90) {
            overdue61to90 += remaining;
        } else {
            overdueOver90 += remaining;
        }
    }

    const totalOverdue = overdue1to30 + overdue31to60 + overdue61to90 + overdueOver90;
    return {
        currentDebt: inDue + totalOverdue,
        inDue,
        overdue1to30,
        overdue31to60,
        overdue61to90,
        overdueOver90,
        totalOverdue,
    };
}
