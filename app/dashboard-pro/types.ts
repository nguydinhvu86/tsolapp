export type DashboardTheme = 'cyber' | 'daylight';
export type DashboardRoleLens = 'ceo' | 'sales' | 'cfo' | 'ops';
export type DashboardPeriod = 'month' | 'quarter' | 'year';
export type DashboardScope = 'personal' | 'company';
export type DashboardDivision = 'all' | 'sales' | 'finance' | 'projects' | 'warehouse';

export type DashboardWidgetId =
    | 'hero_command'
    | 'kpi_grid'
    | 'workspace_control'
    | 'executive_finance'
    | 'cashflow_radar'
    | 'commercial_intel'
    | 'operations_command';

export const DEFAULT_DASHBOARD_WIDGET_ORDER: DashboardWidgetId[] = [
    'hero_command',
    'kpi_grid',
    'workspace_control',
    'executive_finance',
    'cashflow_radar',
    'commercial_intel',
    'operations_command',
];

export interface UserDashboardProLayout {
    order: DashboardWidgetId[];
    hidden: DashboardWidgetId[];
}

export interface DashboardCapabilities {
    isAdmin: boolean;
    canViewCompanyScope: boolean;
    allowedLenses: DashboardRoleLens[];
    canViewSales: boolean;
    canViewFinance: boolean;
    canViewLiquidity: boolean;
    canViewInventory: boolean;
    canViewApprovals: boolean;
    canViewHrCompany: boolean;
    canSearchUsers: boolean;
    canCreateTask: boolean;
}

export interface KpiSummary {
    // 1. Accrual Revenue (Issued/Partial/Paid Invoices in period)
    revenue: number;
    revenuePrev: number;
    revenueSubTotal: number;
    revenueTaxAmount: number;
    revenueSpark: number[];
    invoicesCount: number;
    invoicesPrevCount: number;

    // 2. Real Cash Collected (SalesPayments in period)
    cashCollected: number;
    cashCollectedPrev: number;
    paymentsCount: number;
    cashSpark: number[];
    totalLiquidity: number;

    // 3. Real Overdue Accounts Receivable (Unpaid & dueDate < todayStart)
    overdueDebt: number;
    overdueDebtPrev: number;
    overdueInvoiceCount: number;
    overdueRatioOfAr: number; // % of total AR that is overdue
    debtSpark: number[];

    // 4. Real Net Cash Flow in Period (Cash Collected - Cash Outflow)
    netCashFlow: number;
    netCashFlowPrev: number;
    cashOutflowTotal: number; // Operating expenses + purchase payments in period
    cashMarginPct: number; // netCashFlow / cashCollected * 100
    profitSpark: number[];

    // CRM counts scoped to user/company
    activeCustomersCount: number;
    newCustomersCount: number;
}

export interface CashFlowPoint {
    month: string;
    income: number;
    expense: number;
    profit: number;
    forecast?: number;
    isForecast?: boolean;
}

export interface AgingBucket {
    id: 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90_plus';
    label: string;
    amount: number;
    count: number;
    riskTone: 'emerald' | 'cyan' | 'amber' | 'orange' | 'rose';
}

export interface ExpenseCategorySlice {
    name: string;
    amount: number;
    percent: number;
    color: string;
}

export interface PnlSummary {
    grossRevenue: number;
    cogsAndPurchasing: number; // Accrual PurchaseBills in period
    grossProfit: number;
    grossMarginPct: number;
    operatingExpenses: number; // Approved/Completed Expenses in period
    netOperatingProfit: number;
    netMarginPct: number;
    dsoDays: number;
    dpoDays: number;
    arTotal: number;
    apTotal: number;
}

export interface ExecutiveRiskAlert {
    id: string;
    severity: 'critical' | 'warning' | 'info';
    division: Exclude<DashboardDivision, 'all'>;
    category: string;
    title: string;
    impact: string;
    actionLabel: string;
    href: string;
}

export interface RadarMetric {
    axis: string;
    current: number;
    target: number;
    fullMark: number;
}

export interface FunnelStage {
    id: string;
    label: string;
    count: number;
    value: number;
    conversionFromPrev: number;
    color: string;
}

export interface SalesPerformer {
    id: string;
    name: string;
    role: string;
    avatar?: string | null;
    revenue: number;
    revenuePrev: number;
    sharePct: number;
    dealsClosed: number;
    conversionRate: number | null; // null if no assigned leads
    trend: number | null; // null if prev revenue is 0 and curr > 0
}

export interface TopCustomerItem {
    id: string;
    name: string;
    revenue: number;
    paid: number;
    debt: number;
    invoicesCount: number;
    health: 'excellent' | 'good' | 'warning' | 'critical';
    lastOrderLabel: string;
}

export interface ApprovalItem {
    id: string;
    type: 'EXPENSE' | 'LEAVE' | 'PURCHASE' | 'PAYMENT';
    title: string;
    requester: string;
    amount?: number;
    meta: string;
    createdAtLabel: string;
    urgency: 'normal' | 'high' | 'urgent';
    href: string;
}

export interface TaskItem {
    id: string;
    title: string;
    assignee: string;
    customerName?: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    status: string;
    dueDateIso?: string;
    dueLabel: string;
    isOverdue: boolean;
    isToday: boolean;
}

export interface PersonalTodoItem {
    id: string;
    text: string;
    completed: boolean;
    createdAtIso: string;
}

export interface CalendarEventItem {
    id: string;
    title: string;
    dateIso: string; // YYYY-MM-DD
    timeLabel?: string;
    type: 'task' | 'invoice' | 'quote' | 'meeting';
    subtitle?: string;
    amount?: number;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    href?: string;
}

export interface ProjectHealthItem {
    id: string;
    code: string;
    name: string;
    customerName: string;
    status: string;
    progress: number;
    totalTasks: number;
    doneTasks: number;
    budget: number;
    estimatedValue: number;
    dueLabel: string;
    riskLevel: 'low' | 'medium' | 'high';
}

export interface LowStockItem {
    id: string;
    sku: string;
    name: string;
    quantity: number;
    minStockLevel: number;
    unit: string;
    warehouseName: string;
}

export interface FinanceAccountItem {
    id: string;
    name: string;
    bankName?: string;
    type: 'BANK' | 'CASH';
    balance: number;
}

export interface ActivityFeedItem {
    id: string;
    category: 'finance' | 'sales' | 'ops' | 'hr';
    title: string;
    subtitle: string;
    amount?: number;
    timeLabel: string;
    actor: string;
    status: 'success' | 'info' | 'warning';
}

export interface HrOpsPulse {
    scopeLabel: string;
    totalStaff: number;
    presentToday: number;
    lateToday: number;
    onLeaveToday: number;
    onlineNow: number;
    callsToday: number;
    callsAnsweredRate: number | null;
    avgCallDurationSec: number;
}

export interface UrgentAnnouncement {
    id: string;
    title: string;
    content: string;
    author: string;
    isUrgent: boolean;
    timeLabel: string;
}

export interface InternalDocumentItem {
    id: string;
    code: string;
    title: string;
    category: string;
    updatedLabel: string;
    href: string;
}

export interface InternalSearchHit {
    id: string;
    category: 'task' | 'customer' | 'invoice' | 'project' | 'product' | 'approval' | 'calendar' | 'document' | 'staff';
    categoryLabel: string;
    title: string;
    subtitle: string;
    badge?: string;
    amount?: number;
    href?: string;
}

export interface DashboardProPayload {
    period: DashboardPeriod;
    scope: DashboardScope;
    scopeLabel: string;
    generatedAt: string;
    capabilities: DashboardCapabilities;
    user: {
        id: string;
        name: string;
        role: string;
        email?: string;
    };
    brandName: string;
    healthScore: number;
    healthPillars: {
        finance: number;
        sales: number;
        operations: number;
        people: number;
    };
    kpi: KpiSummary;
    pnl: PnlSummary;
    arAging: AgingBucket[];
    apAging: AgingBucket[];
    expenseBreakdown: ExpenseCategorySlice[];
    riskAlerts: ExecutiveRiskAlert[];
    cashFlow: CashFlowPoint[];
    forecast90Days: CashFlowPoint[];
    radarMetrics: RadarMetric[];
    funnel: FunnelStage[];
    topSales: SalesPerformer[];
    topCustomers: TopCustomerItem[];
    approvals: ApprovalItem[];
    tasks: TaskItem[];
    todos: PersonalTodoItem[];
    calendarEvents: CalendarEventItem[];
    projects: ProjectHealthItem[];
    lowStock: LowStockItem[];
    financeAccounts: FinanceAccountItem[];
    activities: ActivityFeedItem[];
    hrOps: HrOpsPulse;
    announcements: UrgentAnnouncement[];
    internalDocs: InternalDocumentItem[];
}
