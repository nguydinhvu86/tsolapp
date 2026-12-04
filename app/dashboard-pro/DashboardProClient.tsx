'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
    Moon,
    Sun,
    RefreshCw,
    Plus,
    X,
    Layers,
    TrendingUp,
    Wallet,
    ShieldCheck,
    FilePlus2,
    Receipt,
    Target,
    CheckSquare,
    StickyNote,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    LayoutDashboard,
    Download,
    Building2,
    Command,
    User,
    SlidersHorizontal,
    RotateCcw,
    Eye,
    Lock,
    Star,
} from 'lucide-react';
import styles from './DashboardPro.module.css';
import {
    CalendarEventItem,
    DashboardDivision,
    DashboardPeriod,
    DashboardProPayload,
    DashboardRoleLens,
    DashboardScope,
    DashboardTheme,
    DashboardWidgetId,
    DEFAULT_DASHBOARD_WIDGET_ORDER,
    PersonalTodoItem,
    TaskItem,
    TopCustomerItem,
    UserDashboardProLayout,
} from './types';
import {
    createDashboardProQuickTask,
    getDashboardProLiveData,
    saveUserDashboardProLayout,
    toggleDashboardProTask,
} from './actions';
import { addTodo, toggleTodo, deleteTodo } from '@/app/actions/todo';
import {
    saveUserDefaultDashboard,
    type DefaultDashboardChoice,
} from '@/app/actions/dashboard-preference';
import { useAppTheme } from '@/app/components/providers/ThemeProvider';
import {
    formatVndCompact,
    formatVndFull,
    calcGrowthPct,
    getTodayIso,
    exportExecutiveReportCsv,
} from './utils';
import { AiCommandHero } from './components/AiCommandHero';
import { TelemetryKpiGrid } from './components/TelemetryKpiGrid';
import { CoreWorkspaceControlSection } from './components/CoreWorkspaceControlSection';
import { ExecutiveFinanceModule } from './components/ExecutiveFinanceModule';
import { CashFlowForecastModule } from './components/CashFlowForecastModule';
import { EnterpriseRadarLiquidity } from './components/EnterpriseRadarLiquidity';
import { CommercialIntelligenceSection } from './components/CommercialIntelligenceSection';
import { OperationsCommandSection } from './components/OperationsCommandSection';
import { SortableDashboardWidget } from './components/SortableDashboardWidget';

interface DashboardProClientProps {
    initialData: DashboardProPayload;
    initialLayout: UserDashboardProLayout;
    initialDefaultDashboard?: DefaultDashboardChoice;
}

type DrawerContent =
    | { type: 'kpi'; key: 'revenue' | 'cash' | 'debt' | 'profit' }
    | { type: 'customer'; customer: TopCustomerItem }
    | { type: 'quick-create' }
    | { type: 'scratchpad' }
    | null;

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
    hero_command: 'Tra Cứu Nội Bộ & Chỉ Số Hiệu Quả',
    kpi_grid: '4 Chỉ Số Điều Hành Cốt Lõi (KPI)',
    workspace_control: 'Quản Trị Công Việc & Lịch Công Tác',
    executive_finance: 'Cảnh Báo Rủi Ro, Tuổi Nợ AR/AP & P&L',
    cashflow_radar: 'Dòng Tiền 12T / 90N & Radar Thanh Khoản',
    commercial_intel: 'Phễu CRM, Hiệu Suất KD & Khách Hàng',
    operations_command: 'Phê Duyệt, Chấm Công/PBX, Kho & Nhật Ký',
};

export function DashboardProClient({
    initialData,
    initialLayout,
    initialDefaultDashboard = 'standard',
}: DashboardProClientProps) {
    const userId = initialData.user.id;
    const noteKey = `tpulse_dashboard_scratchpad_${userId}`;

    // Synced directly with the global per-user Light/Dark theme across the entire ERP
    const { isDark, setTheme: setGlobalAppTheme } = useAppTheme();
    const theme: DashboardTheme = isDark ? 'cyber' : 'daylight';
    const [defaultDashboard, setDefaultDashboard] = useState<DefaultDashboardChoice>(initialDefaultDashboard);
    const [isSavingDefault, setIsSavingDefault] = useState(false);
    const [data, setData] = useState<DashboardProPayload>(initialData);
    const [period, setPeriod] = useState<DashboardPeriod>(initialData.period);
    const [scope, setScope] = useState<DashboardScope>(initialData.scope);
    const [roleLens, setRoleLens] = useState<DashboardRoleLens>(
        initialData.capabilities.allowedLenses[0] || 'ops'
    );
    const [division, setDivision] = useState<DashboardDivision>('all');
    const [isLoading, setIsLoading] = useState(false);

    // Per-user customizable drag-and-drop layout (persisted in DB per userId)
    const [layout, setLayout] = useState<UserDashboardProLayout>(initialLayout);
    const [isCustomizingLayout, setIsCustomizingLayout] = useState(false);
    const [isSavingLayout, setIsSavingLayout] = useState(false);

    // Interactive workspace states (all mutations persisted to DB)
    const [completedTaskIds, setCompletedTaskIds] = useState<string[]>([]);
    const [tasksState, setTasksState] = useState<TaskItem[]>(initialData.tasks);
    const [calendarEventsState, setCalendarEventsState] = useState<CalendarEventItem[]>(
        initialData.calendarEvents
    );
    const [todos, setTodos] = useState<PersonalTodoItem[]>(initialData.todos || []);
    const [drawer, setDrawer] = useState<DrawerContent>(null);
    const [scratchpad, setScratchpad] = useState('');
    const [toastBanner, setToastBanner] = useState<string | null>(null);
    const [clockStr, setClockStr] = useState('');
    const [dateStr, setDateStr] = useState('');

    // DnD sensors (mouse, touch, keyboard)
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        try {
            const savedNote = localStorage.getItem(noteKey);
            if (savedNote) setScratchpad(savedNote);
        } catch {
            // ignore storage errors
        }
    }, [noteKey]);

    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
            setClockStr(
                now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            );
            setDateStr(
                `${days[now.getDay()]}, ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`
            );
        };
        updateClock();
        const t = setInterval(updateClock, 1000);
        return () => clearInterval(t);
    }, []);

    const showToast = useCallback((msg: string) => {
        setToastBanner(msg);
        setTimeout(() => {
            setToastBanner((prev) => (prev === msg ? null : prev));
        }, 3200);
    }, []);

    const syncLiveData = useCallback(
        async (nextPeriod: DashboardPeriod, nextScope: DashboardScope, toastMsg?: string) => {
            setIsLoading(true);
            try {
                const refreshed = await getDashboardProLiveData(nextPeriod, nextScope);
                if (refreshed) {
                    setData(refreshed);
                    setPeriod(refreshed.period);
                    setScope(refreshed.scope);
                    setTasksState(refreshed.tasks);
                    setCalendarEventsState(refreshed.calendarEvents);
                    setTodos(refreshed.todos || []);
                    setCompletedTaskIds([]);
                    if (!refreshed.capabilities.allowedLenses.includes(roleLens)) {
                        setRoleLens(refreshed.capabilities.allowedLenses[0] || 'ops');
                    }
                    if (toastMsg) showToast(toastMsg);
                }
            } catch {
                showToast('Không thể đồng bộ dữ liệu thực từ hệ thống.');
            } finally {
                setIsLoading(false);
            }
        },
        [roleLens, showToast]
    );

    const handleToggleTheme = (next: DashboardTheme) => {
        setGlobalAppTheme(next === 'cyber' ? 'dark' : 'light');
    };

    const handlePeriodChange = (nextPeriod: DashboardPeriod) => {
        setPeriod(nextPeriod);
        syncLiveData(nextPeriod, scope, 'Đã cập nhật dữ liệu thực theo kỳ báo cáo.');
    };

    const handleScopeChange = (nextScope: DashboardScope) => {
        if (nextScope === 'company' && !data.capabilities.canViewCompanyScope) return;
        setScope(nextScope);
        syncLiveData(
            period,
            nextScope,
            nextScope === 'company'
                ? 'Đang xem dữ liệu Toàn doanh nghiệp theo phân quyền.'
                : `Đang lọc riêng dữ liệu cá nhân của ${data.user.name}.`
        );
    };

    const handleRefresh = () => {
        syncLiveData(period, scope, 'Toàn bộ số liệu điều hành đã được đồng bộ mới nhất.');
    };

    const handleSetDefaultPro = async () => {
        if (defaultDashboard === 'pro' || isSavingDefault) return;
        setIsSavingDefault(true);
        try {
            const res = await saveUserDefaultDashboard('pro');
            if (res.success) {
                setDefaultDashboard('pro');
                showToast('Đã đặt Dashboard Pro làm trang mặc định khi bạn đăng nhập.');
            } else {
                showToast(res.error || 'Không thể lưu thiết lập mặc định.');
            }
        } finally {
            setIsSavingDefault(false);
        }
    };

    // Layout Persistence Helpers
    const persistLayout = useCallback(
        async (nextLayout: UserDashboardProLayout, msg?: string) => {
            setLayout(nextLayout);
            setIsSavingLayout(true);
            try {
                const res = await saveUserDashboardProLayout(nextLayout);
                if (!res.success) {
                    showToast(res.error || 'Không thể lưu bố cục.');
                } else if (msg) {
                    showToast(msg);
                }
            } catch {
                showToast('Lỗi khi lưu bố cục cá nhân.');
            } finally {
                setIsSavingLayout(false);
            }
        },
        [showToast]
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        const oldIndex = layout.order.indexOf(active.id as DashboardWidgetId);
        const newIndex = layout.order.indexOf(over.id as DashboardWidgetId);
        if (oldIndex === -1 || newIndex === -1) return;
        const nextOrder = arrayMove(layout.order, oldIndex, newIndex);
        persistLayout({ ...layout, order: nextOrder }, 'Đã lưu thứ tự khung điều hành của bạn.');
    };

    const handleMoveWidget = (widgetId: DashboardWidgetId, direction: -1 | 1) => {
        const visibleIds = renderedWidgetIds;
        const visibleIdx = visibleIds.indexOf(widgetId);
        const swapIdx = visibleIdx + direction;
        if (visibleIdx < 0 || swapIdx < 0 || swapIdx >= visibleIds.length) return;
        const targetId = visibleIds[swapIdx];
        const idxA = layout.order.indexOf(widgetId);
        const idxB = layout.order.indexOf(targetId);
        if (idxA === -1 || idxB === -1) return;
        const nextOrder = arrayMove(layout.order, idxA, idxB);
        persistLayout({ ...layout, order: nextOrder });
    };

    const handleHideWidget = (widgetId: DashboardWidgetId) => {
        if (layout.hidden.includes(widgetId)) return;
        const nextHidden = [...layout.hidden, widgetId];
        persistLayout({ ...layout, hidden: nextHidden }, `Đã ẩn khung "${WIDGET_LABELS[widgetId]}".`);
    };

    const handleShowWidget = (widgetId: DashboardWidgetId) => {
        const nextHidden = layout.hidden.filter((id) => id !== widgetId);
        persistLayout({ ...layout, hidden: nextHidden }, `Đã hiển thị lại khung "${WIDGET_LABELS[widgetId]}".`);
    };

    const handleResetLayout = () => {
        persistLayout(
            { order: [...DEFAULT_DASHBOARD_WIDGET_ORDER], hidden: [] },
            'Đã khôi phục bố cục mặc định.'
        );
    };

    const handleExportReport = () => {
        exportExecutiveReportCsv(data, period);
        showToast('Đã xuất Báo cáo Điều hành (.CSV chuẩn an toàn Excel).');
    };

    const todayIso = useMemo(() => getTodayIso(), []);
    const todayEventsCount = useMemo(
        () => calendarEventsState.filter((e) => e.dateIso === todayIso).length,
        [calendarEventsState, todayIso]
    );
    const overdueTasksCount = useMemo(
        () => tasksState.filter((t) => t.isOverdue && !completedTaskIds.includes(t.id)).length,
        [tasksState, completedTaskIds]
    );

    // REAL Task Toggle persisted to MySQL
    const handleToggleTask = async (taskId: string) => {
        const isCurrentlyDone = completedTaskIds.includes(taskId);
        const markDone = !isCurrentlyDone;
        setCompletedTaskIds((prev) =>
            markDone ? [...prev, taskId] : prev.filter((id) => id !== taskId)
        );
        const res = await toggleDashboardProTask(taskId, markDone);
        if (!res.success) {
            setCompletedTaskIds((prev) =>
                markDone ? prev.filter((id) => id !== taskId) : [...prev, taskId]
            );
            showToast(res.error || 'Không thể cập nhật công việc.');
        } else {
            showToast(markDone ? 'Đã đánh dấu hoàn thành công việc trên hệ thống.' : 'Đã mở lại công việc.');
        }
    };

    // REAL Quick Task Creation persisted to MySQL
    const handleAddQuickTask = async (title: string, priority: TaskItem['priority']) => {
        const res = await createDashboardProQuickTask(title, priority, todayIso);
        if (!res.success || !res.task) {
            showToast(res.error || 'Không thể tạo công việc.');
            return;
        }
        const created = res.task;
        setTasksState((prev) => [created, ...prev]);
        if (created.dueDateIso) {
            setCalendarEventsState((prev) => [
                {
                    id: `cal-task-${created.id}`,
                    title: created.title,
                    dateIso: created.dueDateIso!,
                    timeLabel: 'Hạn công việc',
                    type: 'task',
                    subtitle: `Phụ trách: ${created.assignee}`,
                    priority: created.priority,
                    href: `/tasks/${created.id}`,
                },
                ...prev,
            ]);
        }
        showToast(`Đã tạo công việc "${created.title}" và lưu vào hệ thống ERP.`);
    };

    // REAL Calendar Task Creation persisted to MySQL
    const handleAddCalendarEvent = async (ev: {
        title: string;
        dateIso: string;
        timeLabel: string;
        type: CalendarEventItem['type'];
    }) => {
        const res = await createDashboardProQuickTask(
            ev.timeLabel ? `[${ev.timeLabel}] ${ev.title}` : ev.title,
            'MEDIUM',
            ev.dateIso
        );
        if (!res.success || !res.task) {
            showToast(res.error || 'Không thể lưu lịch công tác mới.');
            return;
        }
        const created = res.task;
        setTasksState((prev) => [created, ...prev]);
        setCalendarEventsState((prev) => [
            {
                id: `cal-task-${created.id}`,
                title: created.title,
                dateIso: ev.dateIso,
                timeLabel: ev.timeLabel || 'Lịch công tác',
                type: ev.type,
                subtitle: `Phụ trách: ${created.assignee}`,
                priority: created.priority,
                href: `/tasks/${created.id}`,
            },
            ...prev,
        ]);
        showToast(`Đã lưu lịch công tác "${ev.title}" ngày ${ev.dateIso} vào ERP.`);
    };

    // REAL Personal Todo CRUD persisted to MySQL
    const handleAddTodo = async (text: string) => {
        const tempId = `todo-${Date.now()}`;
        const optimistic: PersonalTodoItem = {
            id: tempId,
            text,
            completed: false,
            createdAtIso: todayIso,
        };
        setTodos((prev) => [optimistic, ...prev]);
        try {
            const res = await addTodo(text);
            if (res.status === 'success' && res.todo) {
                setTodos((prev) =>
                    prev.map((td) =>
                        td.id === tempId
                            ? {
                                  id: res.todo!.id,
                                  text: res.todo!.text,
                                  completed: res.todo!.completed,
                                  createdAtIso: todayIso,
                              }
                            : td
                    )
                );
                showToast('Đã lưu ghi chú việc cá nhân.');
            } else {
                setTodos((prev) => prev.filter((td) => td.id !== tempId));
                showToast('Không thể lưu mục cá nhân.');
            }
        } catch {
            setTodos((prev) => prev.filter((td) => td.id !== tempId));
            showToast('Lỗi khi lưu mục cá nhân.');
        }
    };

    const handleToggleTodo = async (todoId: string) => {
        const target = todos.find((td) => td.id === todoId);
        if (!target || todoId.startsWith('todo-')) return;
        setTodos((prev) =>
            prev.map((td) => (td.id === todoId ? { ...td, completed: !td.completed } : td))
        );
        try {
            await toggleTodo(todoId, !target.completed);
        } catch {
            setTodos((prev) =>
                prev.map((td) => (td.id === todoId ? { ...td, completed: target.completed } : td))
            );
        }
    };

    const handleDeleteTodo = async (todoId: string) => {
        const prevSnapshot = todos;
        setTodos((prev) => prev.filter((td) => td.id !== todoId));
        if (todoId.startsWith('todo-')) return;
        try {
            await deleteTodo(todoId);
        } catch {
            setTodos(prevSnapshot);
        }
    };

    const handleSaveScratchpad = (val: string) => {
        setScratchpad(val);
        try {
            localStorage.setItem(noteKey, val);
        } catch {
            // ignore
        }
    };

    const scrollToSection = (sectionId: string) => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const { capabilities } = data;
    const pendingApprovalsCount = data.approvals.length;

    // Permission-aware + Perspective-aware visibility for each widget
    const isWidgetAllowedByLens = useCallback(
        (id: DashboardWidgetId): boolean => {
            switch (id) {
                case 'hero_command':
                    return true;
                case 'kpi_grid':
                    return capabilities.canViewSales || capabilities.canViewFinance;
                case 'workspace_control':
                    return true;
                case 'executive_finance':
                    return (
                        capabilities.canViewFinance &&
                        (roleLens === 'ceo' || roleLens === 'cfo' || division === 'finance')
                    );
                case 'cashflow_radar':
                    return (
                        (capabilities.canViewFinance || capabilities.canViewSales) &&
                        (roleLens === 'ceo' || roleLens === 'cfo' || roleLens === 'sales')
                    );
                case 'commercial_intel':
                    return (
                        capabilities.canViewSales &&
                        (roleLens === 'ceo' || roleLens === 'sales' || roleLens === 'cfo' || division === 'sales')
                    );
                case 'operations_command':
                    return (
                        roleLens === 'ceo' ||
                        roleLens === 'ops' ||
                        roleLens === 'sales' ||
                        division === 'warehouse' ||
                        division === 'projects'
                    );
                default:
                    return true;
            }
        },
        [capabilities.canViewFinance, capabilities.canViewSales, division, roleLens]
    );

    const renderedWidgetIds = useMemo(
        () =>
            layout.order.filter(
                (id) => isWidgetAllowedByLens(id) && !layout.hidden.includes(id)
            ),
        [layout.order, layout.hidden, isWidgetAllowedByLens]
    );

    const hiddenWidgetsAvailable = useMemo(
        () => layout.hidden.filter((id) => isWidgetAllowedByLens(id)),
        [layout.hidden, isWidgetAllowedByLens]
    );

    const lensDefinitions: Array<{
        id: DashboardRoleLens;
        label: string;
        shortLabel: string;
        icon: typeof Layers;
    }> = (
        [
            { id: 'ceo', label: 'Tổng Quan (CEO)', shortLabel: 'CEO', icon: Layers },
            { id: 'sales', label: 'Kinh Doanh (CRM)', shortLabel: 'CRM', icon: TrendingUp },
            { id: 'cfo', label: 'Tài Chính (CFO)', shortLabel: 'CFO', icon: Wallet },
            { id: 'ops', label: 'Vận Hành & Nhân Sự', shortLabel: 'Vận hành', icon: ShieldCheck },
        ] as const
    ).filter((l) => capabilities.allowedLenses.includes(l.id));

    const renderWidgetContent = (widgetId: DashboardWidgetId) => {
        switch (widgetId) {
            case 'hero_command':
                return (
                    <AiCommandHero
                        data={data}
                        extraTasks={[]}
                        extraEvents={[]}
                        theme={theme}
                        pendingApprovalsCount={pendingApprovalsCount}
                        todayEventsCount={todayEventsCount}
                        overdueTasksCount={overdueTasksCount}
                        onQuickScroll={scrollToSection}
                    />
                );
            case 'kpi_grid':
                return (
                    <TelemetryKpiGrid
                        kpi={data.kpi}
                        canViewLiquidity={capabilities.canViewLiquidity && scope === 'company'}
                        theme={theme}
                        onInspectKpi={(key) => setDrawer({ type: 'kpi', key })}
                    />
                );
            case 'workspace_control':
                return (
                    <CoreWorkspaceControlSection
                        tasks={tasksState}
                        completedTaskIds={completedTaskIds}
                        onToggleTask={handleToggleTask}
                        onAddQuickTask={handleAddQuickTask}
                        todos={todos}
                        onAddTodo={handleAddTodo}
                        onToggleTodo={handleToggleTodo}
                        onDeleteTodo={handleDeleteTodo}
                        projects={data.projects}
                        calendarEvents={calendarEventsState}
                        onAddCalendarEvent={handleAddCalendarEvent}
                        theme={theme}
                    />
                );
            case 'executive_finance':
                return (
                    <ExecutiveFinanceModule
                        pnl={data.pnl}
                        arAging={data.arAging}
                        apAging={data.apAging}
                        expenseBreakdown={data.expenseBreakdown}
                        riskAlerts={data.riskAlerts}
                        division={division}
                        theme={theme}
                    />
                );
            case 'cashflow_radar':
                return (
                    <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                        <div className="xl:col-span-8">
                            <CashFlowForecastModule
                                cashFlow={data.cashFlow}
                                forecast90Days={data.forecast90Days}
                                overdueDebt={data.kpi.overdueDebt}
                                theme={theme}
                            />
                        </div>
                        <div className="xl:col-span-4">
                            <EnterpriseRadarLiquidity
                                radarMetrics={data.radarMetrics}
                                financeAccounts={data.financeAccounts}
                                totalLiquidity={data.kpi.totalLiquidity}
                                canViewLiquidity={capabilities.canViewLiquidity && scope === 'company'}
                                theme={theme}
                            />
                        </div>
                    </section>
                );
            case 'commercial_intel':
                return (
                    <CommercialIntelligenceSection
                        funnel={data.funnel}
                        topSales={data.topSales}
                        topCustomers={data.topCustomers}
                        theme={theme}
                        onInspectCustomer={(customer) => setDrawer({ type: 'customer', customer })}
                    />
                );
            case 'operations_command':
                return (
                    <OperationsCommandSection
                        approvals={data.approvals}
                        canViewInventory={capabilities.canViewInventory}
                        lowStock={data.lowStock}
                        hrOps={data.hrOps}
                        activities={data.activities}
                        internalDocs={data.internalDocs}
                        announcements={data.announcements}
                        theme={theme}
                    />
                );
            default:
                return null;
        }
    };

    return (
        <div data-theme={theme} data-dashboard-pro="true" className={styles.shell}>
            {/* Ambient Aurora & Architectural Grid */}
            <div className={styles.ambientBackdrop} aria-hidden="true">
                <div className={styles.auroraOrb1} />
                <div className={styles.auroraOrb2} />
                <div className={styles.auroraOrb3} />
                <div className={styles.gridOverlay} />
            </div>

            {/* Executive Toast Feedback */}
            {toastBanner && (
                <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-[110] flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white border border-cyan-400/40 shadow-2xl text-xs font-bold">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                    <span className="truncate">{toastBanner}</span>
                </div>
            )}

            <div className={`${styles.content} space-y-4 sm:space-y-5`}>
                {/* 1. EXECUTIVE COMMAND HEADER (Fully Mobile-Responsive) */}
                <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500 via-cyan-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shrink-0">
                            <Command size={19} strokeWidth={2.2} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className={`text-base sm:text-xl font-extrabold tracking-tight leading-tight ${styles.textPrimary}`}>
                                    Trung Tâm Điều Hành Doanh Nghiệp
                                </h1>
                                <span className="px-2 py-0.5 rounded-md text-[9.5px] sm:text-[10px] font-extrabold tracking-wider uppercase bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 text-cyan-400 border border-cyan-400/30">
                                    EXECUTIVE SUITE
                                </span>
                            </div>
                            <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium mt-1 ${styles.textMuted}`}>
                                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                                    <span className={styles.pulseDot} />
                                    Dữ liệu thực ERP
                                </span>
                                <span className="hidden xs:inline">•</span>
                                <span className="truncate max-w-[200px] sm:max-w-none">{data.brandName}</span>
                                {clockStr && (
                                    <>
                                        <span className="hidden md:inline">•</span>
                                        <span className={`hidden md:inline-flex items-center gap-1 font-mono font-bold ${styles.textSecondary}`}>
                                            <Clock size={11} className="text-cyan-400" />
                                            {clockStr} ({dateStr})
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Responsive Controls Cluster (Zero Simulated Data Mode!) */}
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {/* Period Selector */}
                        <div className={styles.segmentedGroup}>
                            {[
                                { id: 'month' as const, label: 'Tháng' },
                                { id: 'quarter' as const, label: 'Quý' },
                                { id: 'year' as const, label: 'Năm' },
                            ].map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handlePeriodChange(p.id)}
                                    className={`${styles.segmentedItem} ${period === p.id ? styles.segmentedItemActive : ''}`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>

                        {/* Strict Per-User Data Scope Switcher (Company only if authorized!) */}
                        {capabilities.canViewCompanyScope ? (
                            <div className={styles.segmentedGroup}>
                                <button
                                    type="button"
                                    onClick={() => handleScopeChange('company')}
                                    className={`${styles.segmentedItem} ${scope === 'company' ? styles.segmentedItemActive : ''}`}
                                    title="Xem dữ liệu toàn doanh nghiệp theo quyền điều hành"
                                >
                                    <Building2 size={12} /> Toàn CTy
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleScopeChange('personal')}
                                    className={`${styles.segmentedItem} ${scope === 'personal' ? styles.segmentedItemActive : ''}`}
                                    title="Chỉ xem dữ liệu phụ trách của cá nhân bạn"
                                >
                                    <User size={12} /> Của tôi
                                </button>
                            </div>
                        ) : (
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${styles.subtleSurface} ${styles.textSecondary}`}
                                title="Dữ liệu được bảo mật và chỉ hiển thị theo tài khoản của bạn"
                            >
                                <Lock size={11} className="text-emerald-400" />
                                Dữ liệu cá nhân
                            </span>
                        )}

                        {/* Theme Switch */}
                        <div className={styles.segmentedGroup}>
                            <button
                                type="button"
                                onClick={() => handleToggleTheme('cyber')}
                                className={`${styles.segmentedItem} ${theme === 'cyber' ? styles.segmentedItemActive : ''}`}
                                aria-label="Chế độ Tối"
                            >
                                <Moon size={12} />
                                <span className="hidden sm:inline">Tối</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleToggleTheme('daylight')}
                                className={`${styles.segmentedItem} ${theme === 'daylight' ? styles.segmentedItemActive : ''}`}
                                aria-label="Chế độ Sáng"
                            >
                                <Sun size={12} />
                                <span className="hidden sm:inline">Sáng</span>
                            </button>
                        </div>

                        {/* Customize Drag-and-Drop Layout Toggle */}
                        <button
                            type="button"
                            onClick={() => setIsCustomizingLayout((v) => !v)}
                            className={`${styles.pillButton} ${isCustomizingLayout ? styles.pillButtonActive : ''}`}
                            title="Sắp xếp lại vị trí hoặc ẩn/hiện các khung theo sở thích cá nhân"
                        >
                            <SlidersHorizontal size={13} />
                            <span className="hidden sm:inline">
                                {isCustomizingLayout ? 'Xong bố cục' : 'Sắp xếp khung'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={handleExportReport}
                            className={styles.pillButton}
                            title="Xuất Báo cáo Điều hành ra tệp Excel/CSV"
                        >
                            <Download size={13} className="text-emerald-400" />
                            <span className="hidden lg:inline">Xuất CSV</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setDrawer({ type: 'scratchpad' })}
                            className={styles.pillButton}
                            title="Sổ ghi chú điều hành cá nhân"
                        >
                            <StickyNote size={13} className="text-amber-400" />
                            <span className="hidden xl:inline">Ghi chú</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleRefresh}
                            className={styles.pillButton}
                            title="Đồng bộ lại dữ liệu thực từ ERP"
                            aria-label="Làm mới dữ liệu"
                        >
                            <RefreshCw size={13} className={isLoading ? 'animate-spin text-cyan-400' : ''} />
                        </button>

                        <button
                            type="button"
                            onClick={() => setDrawer({ type: 'quick-create' })}
                            className={`${styles.pillButton} ${styles.pillButtonActive}`}
                        >
                            <Plus size={14} strokeWidth={2.6} />
                            <span>Tạo nhanh</span>
                        </button>
                    </div>
                </header>

                {/* 2. EXECUTIVE PERSPECTIVE & DIVISION FILTER STRIP (Horizontally Scrollable on Mobile) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className={`flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 ${styles.hideScrollbar}`}>
                        <span className={`text-[10.5px] font-bold uppercase tracking-wider mr-0.5 shrink-0 hidden sm:inline ${styles.textMuted}`}>
                            Góc nhìn:
                        </span>
                        {lensDefinitions.map((lens) => {
                            const Icon = lens.icon;
                            const active = roleLens === lens.id;
                            return (
                                <button
                                    key={lens.id}
                                    type="button"
                                    onClick={() => setRoleLens(lens.id)}
                                    className={`${styles.pillButton} shrink-0 ${active ? styles.pillButtonActive : ''}`}
                                >
                                    <Icon size={13} />
                                    <span className="hidden sm:inline">{lens.label}</span>
                                    <span className="sm:hidden">{lens.shortLabel}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1.5 flex-1 sm:flex-none">
                            <Building2 size={13} className="text-cyan-400 shrink-0" />
                            <select
                                value={division}
                                onChange={(e) => setDivision(e.target.value as DashboardDivision)}
                                className={`w-full sm:w-auto px-2.5 py-1.5 rounded-xl border text-xs font-semibold outline-none cursor-pointer ${styles.subtleSurface} ${styles.textPrimary}`}
                                aria-label="Lọc theo khối nghiệp vụ"
                            >
                                <option value="all">Khối: Tất cả phân hệ</option>
                                {capabilities.canViewSales && <option value="sales">Khối Kinh doanh &amp; CRM</option>}
                                {capabilities.canViewFinance && <option value="finance">Khối Tài chính – Kế toán</option>}
                                <option value="projects">Khối Kỹ thuật &amp; Dự án</option>
                                {capabilities.canViewInventory && <option value="warehouse">Khối Cung ứng &amp; Kho vận</option>}
                            </select>
                        </div>

                        <button
                            type="button"
                            onClick={handleSetDefaultPro}
                            disabled={defaultDashboard === 'pro' || isSavingDefault}
                            className={`${styles.pillButton} shrink-0 ${
                                defaultDashboard === 'pro'
                                    ? theme === 'cyber'
                                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 cursor-default'
                                        : 'border-amber-300 bg-amber-50 text-amber-700 cursor-default'
                                    : ''
                            }`}
                            title={
                                defaultDashboard === 'pro'
                                    ? 'Dashboard Pro đang là trang mặc định khi bạn đăng nhập'
                                    : 'Đặt Dashboard Pro làm trang mặc định cho lần đăng nhập sau'
                            }
                        >
                            <Star size={12} className={defaultDashboard === 'pro' ? 'fill-amber-400 text-amber-400' : 'text-amber-400'} />
                            <span>{defaultDashboard === 'pro' ? 'Mặc định' : 'Đặt mặc định'}</span>
                        </button>

                        <Link
                            href="/dashboard"
                            className={`${styles.pillButton} shrink-0`}
                            title="Chuyển sang Bảng Điều Khiển tiêu chuẩn"
                        >
                            <LayoutDashboard size={13} className="text-cyan-400" />
                            <span className="hidden sm:inline">Giao diện tiêu chuẩn</span>
                            <span className="sm:hidden">Tiêu chuẩn</span>
                        </Link>
                    </div>
                </div>

                {/* 3. CUSTOMIZATION BANNER (Active when user toggles "Sắp xếp khung") */}
                {isCustomizingLayout && (
                    <div
                        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                            theme === 'cyber'
                                ? 'bg-cyan-500/10 border-cyan-400/40 text-cyan-100'
                                : 'bg-emerald-50 border-emerald-300 text-slate-800'
                        }`}
                    >
                        <div className="space-y-1">
                            <div className="font-extrabold flex items-center gap-2">
                                <SlidersHorizontal size={14} className="text-cyan-400" />
                                Chế độ Sắp Xếp Bố Cục Cá Nhân ({data.user.name})
                                {isSavingLayout && (
                                    <span className="text-[10.5px] font-semibold text-emerald-400">
                                        • Đang lưu...
                                    </span>
                                )}
                            </div>
                            <p className={`text-[11.5px] ${styles.textMuted}`}>
                                Kéo biểu tượng tay nắm (hoặc bấm mũi tên Lên/Xuống trên mobile) để đổi thứ tự khung. Bố cục tự động lưu riêng cho tài khoản của bạn.
                            </p>
                            {hiddenWidgetsAvailable.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span className={`text-[11px] font-semibold ${styles.textMuted}`}>
                                        Khung đang ẩn:
                                    </span>
                                    {hiddenWidgetsAvailable.map((hid) => (
                                        <button
                                            key={hid}
                                            type="button"
                                            onClick={() => handleShowWidget(hid)}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-400/35 text-[11px] font-bold cursor-pointer hover:bg-emerald-500/25"
                                        >
                                            <Eye size={11} /> + {WIDGET_LABELS[hid]}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={handleResetLayout}
                                className={styles.pillButton}
                            >
                                <RotateCcw size={12} /> Khôi phục mặc định
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsCustomizingLayout(false)}
                                className={`${styles.pillButton} ${styles.pillButtonActive}`}
                            >
                                <CheckCircle2 size={13} /> Hoàn tất
                            </button>
                        </div>
                    </div>
                )}

                {/* 4. SORTABLE USER-CUSTOMIZABLE WIDGET STACK */}
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext items={renderedWidgetIds} strategy={verticalListSortingStrategy}>
                        <div className="space-y-4 sm:space-y-5">
                            {renderedWidgetIds.map((widgetId, idx) => (
                                <SortableDashboardWidget
                                    key={widgetId}
                                    id={widgetId}
                                    title={WIDGET_LABELS[widgetId]}
                                    isCustomizing={isCustomizingLayout}
                                    canMoveUp={idx > 0}
                                    canMoveDown={idx < renderedWidgetIds.length - 1}
                                    onMoveUp={() => handleMoveWidget(widgetId, -1)}
                                    onMoveDown={() => handleMoveWidget(widgetId, 1)}
                                    onHide={() => handleHideWidget(widgetId)}
                                    theme={theme}
                                >
                                    {renderWidgetContent(widgetId)}
                                </SortableDashboardWidget>
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>
            </div>

            {/* SLIDE-OVER DETAIL DRAWER */}
            {drawer && (
                <div className={styles.drawerBackdrop} onClick={() => setDrawer(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className="p-4 sm:p-5 border-b flex items-center justify-between" style={{ borderColor: 'var(--dp-border)' }}>
                            <div className="flex items-center gap-2 min-w-0">
                                <Command size={17} className="text-cyan-400 shrink-0" />
                                <h3 className={`text-sm sm:text-base font-extrabold truncate ${styles.textPrimary}`}>
                                    {drawer.type === 'kpi' && 'Phân Tích Chi Tiết Chỉ Số Tài Chính'}
                                    {drawer.type === 'customer' && 'Hồ Sơ Khách Hàng Trong Kỳ'}
                                    {drawer.type === 'quick-create' && 'Trung Tâm Khởi Tạo Nghiệp Vụ'}
                                    {drawer.type === 'scratchpad' && 'Sổ Ghi Chú Cá Nhân'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDrawer(null)}
                                className={`p-1.5 rounded-xl border ${styles.subtleSurface} ${styles.textMuted} cursor-pointer shrink-0`}
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
                            {drawer.type === 'kpi' && (() => {
                                const k = data.kpi;
                                const infoMap = {
                                    revenue: {
                                        title: 'Doanh Thu Ghi Nhận Theo Hóa Đơn',
                                        current: k.revenue,
                                        prev: k.revenuePrev,
                                        note: `Tổng hợp ${k.invoicesCount} hóa đơn đã phát hành (kỳ trước: ${k.invoicesPrevCount} HĐ). Doanh thu trước thuế: ${formatVndFull(k.revenueSubTotal)}, thuế VAT: ${formatVndFull(k.revenueTaxAmount)}.`,
                                        href: '/sales/invoices',
                                        linkLabel: 'Mở Danh sách Hóa đơn bán hàng',
                                    },
                                    cash: {
                                        title: 'Dòng Tiền Thực Thu (Phiếu Thu)',
                                        current: k.cashCollected,
                                        prev: k.cashCollectedPrev,
                                        note:
                                            capabilities.canViewLiquidity && scope === 'company'
                                                ? `Ghi nhận ${k.paymentsCount} phiếu thu trong kỳ. Tổng số dư thanh khoản trên ${data.financeAccounts.length} tài khoản ngân hàng & quỹ: ${formatVndFull(k.totalLiquidity)}.`
                                                : `Ghi nhận ${k.paymentsCount} phiếu thu thuộc phạm vi dữ liệu của bạn trong kỳ báo cáo.`,
                                        href: '/sales/payments',
                                        linkLabel: 'Mở Quản trị Phiếu thu & Công nợ',
                                    },
                                    debt: {
                                        title: 'Công Nợ Phải Thu Quá Hạn',
                                        current: k.overdueDebt,
                                        prev: k.overdueDebtPrev,
                                        note: `Hiện có ${k.overdueInvoiceCount} hóa đơn quá hạn chưa thanh toán đủ, chiếm ${k.overdueRatioOfAr}% tổng dư nợ phải thu (${formatVndFull(data.pnl.arTotal)}). Kỳ thu tiền bình quân (DSO): ${data.pnl.dsoDays} ngày.`,
                                        href: '/sales/invoices?filter=OVERDUE',
                                        linkLabel: 'Mở Danh sách Hóa đơn quá hạn',
                                    },
                                    profit: {
                                        title: 'Dòng Tiền Ròng Kỳ (Thực Thu − Thực Chi)',
                                        current: k.netCashFlow,
                                        prev: k.netCashFlowPrev,
                                        note: `Thực thu ${formatVndFull(k.cashCollected)} trừ tổng thực chi ${formatVndFull(k.cashOutflowTotal)} (chi phí vận hành + thanh toán NCC). Biên dòng tiền: ${k.cashMarginPct}%. Lợi nhuận thuần dồn tích P&L kỳ: ${formatVndFull(data.pnl.netOperatingProfit)}.`,
                                        href: '/executive-bi',
                                        linkLabel: 'Mở Báo cáo Tài chính & BI',
                                    },
                                };
                                const item = infoMap[drawer.key];
                                const delta = calcGrowthPct(item.current, item.prev);

                                return (
                                    <>
                                        <div className={`p-4 rounded-2xl border ${styles.subtleSurface} space-y-2`}>
                                            <div className={`text-xs font-bold uppercase ${styles.textMuted}`}>{item.title}</div>
                                            <div className={`text-2xl font-extrabold ${styles.textPrimary}`}>{formatVndFull(item.current)}</div>
                                            <div className="text-xs font-semibold text-cyan-400">
                                                Kỳ liền trước: {formatVndFull(item.prev)}
                                                {delta !== null ? ` (${delta >= 0 ? '+' : ''}${delta}%)` : ''}
                                            </div>
                                        </div>
                                        <p className={`text-sm leading-relaxed ${styles.textSecondary}`}>{item.note}</p>
                                        <Link
                                            href={item.href}
                                            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 transition-all"
                                        >
                                            {item.linkLabel} <ArrowUpRight size={15} />
                                        </Link>
                                    </>
                                );
                            })()}

                            {drawer.type === 'customer' && (
                                <>
                                    <div className={`p-4 rounded-2xl border ${styles.subtleSurface} space-y-2`}>
                                        <div className={`text-lg font-extrabold ${styles.textPrimary}`}>{drawer.customer.name}</div>
                                        <div className={`text-xs ${styles.textMuted}`}>
                                            {drawer.customer.invoicesCount} hóa đơn trong kỳ • Giao dịch gần nhất: {drawer.customer.lastOrderLabel}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className={`p-3.5 rounded-xl border ${styles.subtleSurface}`}>
                                            <div className={`text-[11px] font-bold ${styles.textMuted}`}>Doanh số kỳ</div>
                                            <div className={`text-base font-extrabold mt-1 ${styles.textPrimary}`}>{formatVndCompact(drawer.customer.revenue)}</div>
                                        </div>
                                        <div className={`p-3.5 rounded-xl border ${styles.subtleSurface}`}>
                                            <div className={`text-[11px] font-bold ${styles.textMuted}`}>Đã thanh toán</div>
                                            <div className="text-base font-extrabold mt-1 text-emerald-400">{formatVndCompact(drawer.customer.paid)}</div>
                                        </div>
                                        <div className={`col-span-2 p-3.5 rounded-xl border ${styles.subtleSurface} flex items-center justify-between`}>
                                            <span className={`text-xs font-bold ${styles.textMuted}`}>Công nợ còn phải thu</span>
                                            <span className={`text-base font-extrabold ${drawer.customer.debt > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                                                {formatVndFull(drawer.customer.debt)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-2 pt-2">
                                        {drawer.customer.debt > 0 && (
                                            <Link
                                                href="/accounting/debts"
                                                className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-amber-500 to-rose-500"
                                            >
                                                Mở Sổ Đối Chiếu Công Nợ <ArrowUpRight size={14} />
                                            </Link>
                                        )}
                                        <Link
                                            href={`/customers/${drawer.customer.id}`}
                                            className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-emerald-500 to-cyan-500"
                                        >
                                            Mở hồ sơ khách hàng trong ERP <ArrowUpRight size={14} />
                                        </Link>
                                    </div>
                                </>
                            )}

                            {drawer.type === 'quick-create' && (
                                <div className="grid grid-cols-1 gap-2.5">
                                    {[
                                        ...(capabilities.canViewSales
                                            ? [
                                                  { title: 'Lập Báo Giá Kinh Doanh (ERP)', desc: 'Khởi tạo báo giá tiêu chuẩn kèm thuế GTGT', href: '/sales/estimates?action=new', icon: FilePlus2, color: 'text-emerald-400' },
                                                  { title: 'Phát Hành Hóa Đơn Bán Hàng', desc: 'Ghi nhận doanh thu và đồng bộ xuất kho', href: '/sales/invoices?action=new', icon: Receipt, color: 'text-cyan-400' },
                                                  { title: 'Tạo Cơ Hội Kinh Doanh (Lead)', desc: 'Ghi nhận khách hàng tiềm năng vào CRM', href: '/sales/leads/new', icon: Target, color: 'text-violet-400' },
                                              ]
                                            : []),
                                        { title: 'Phân Công Công Việc Mới', desc: 'Tạo đầu việc, chỉ định nhân sự và hạn hoàn thành', href: '/tasks', icon: CheckSquare, color: 'text-amber-400' },
                                        ...(capabilities.canViewFinance
                                            ? [
                                                  { title: 'Lập Đề Nghị Chi Phí', desc: 'Khởi tạo phiếu chi hoặc trình duyệt nội bộ', href: '/sales/expenses', icon: Wallet, color: 'text-rose-400' },
                                              ]
                                            : []),
                                    ].map((act) => {
                                        const Icon = act.icon;
                                        return (
                                            <Link
                                                key={act.title}
                                                href={act.href}
                                                className={`p-3.5 rounded-2xl border ${styles.subtleSurface} hover:border-cyan-400/50 transition-all flex items-start gap-3`}
                                            >
                                                <div className={`w-9 h-9 rounded-xl border ${styles.subtleSurface} flex items-center justify-center shrink-0 ${act.color}`}>
                                                    <Icon size={18} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className={`text-sm font-bold flex items-center justify-between ${styles.textPrimary}`}>
                                                        {act.title}
                                                        <ArrowUpRight size={14} className="text-cyan-400 shrink-0" />
                                                    </div>
                                                    <div className={`text-xs mt-0.5 ${styles.textMuted}`}>{act.desc}</div>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}

                            {drawer.type === 'scratchpad' && (
                                <div className="space-y-3 h-full flex flex-col">
                                    <p className={`text-xs ${styles.textMuted}`}>
                                        Lưu trữ nhanh ghi chú họp giao ban hoặc đầu việc cần nhớ. Dữ liệu được tách riêng theo tài khoản <strong>{data.user.name}</strong> trên trình duyệt này.
                                    </p>
                                    <textarea
                                        value={scratchpad}
                                        onChange={(e) => handleSaveScratchpad(e.target.value)}
                                        placeholder="- Rà soát các hóa đơn quá hạn trong tuần&#10;- Kiểm tra tiến độ dự án ưu tiên&#10;- Duyệt đề nghị mua hàng & nghỉ phép..."
                                        className={`w-full flex-1 min-h-[260px] p-4 rounded-2xl border text-sm leading-relaxed outline-none resize-none ${styles.subtleSurface} ${styles.textPrimary}`}
                                    />
                                    <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                                        <span>Tự động lưu theo tài khoản</span>
                                        <span className={styles.textMuted}>{scratchpad.length} ký tự</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
