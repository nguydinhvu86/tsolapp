'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
    CheckSquare,
    ListTodo,
    FolderKanban,
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    Plus,
    Check,
    Clock,
    Trash2,
    ArrowUpRight,
    AlertTriangle,
    Receipt,
    FileText,
    Video,
} from 'lucide-react';
import styles from '../DashboardPro.module.css';
import {
    CalendarEventItem,
    DashboardTheme,
    PersonalTodoItem,
    ProjectHealthItem,
    TaskItem,
} from '../types';
import { formatVndCompact, getTodayIso } from '../utils';

interface CoreWorkspaceControlSectionProps {
    tasks: TaskItem[];
    completedTaskIds: string[];
    onToggleTask: (taskId: string) => void;
    onAddQuickTask: (title: string, priority: TaskItem['priority']) => void;
    todos: PersonalTodoItem[];
    onAddTodo: (text: string) => void;
    onToggleTodo: (todoId: string) => void;
    onDeleteTodo: (todoId: string) => void;
    projects: ProjectHealthItem[];
    calendarEvents: CalendarEventItem[];
    onAddCalendarEvent: (ev: { title: string; dateIso: string; timeLabel: string; type: CalendarEventItem['type'] }) => void;
    theme: DashboardTheme;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toDateKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatViDisplayDate(iso: string): string {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function CoreWorkspaceControlSection({
    tasks,
    completedTaskIds,
    onToggleTask,
    onAddQuickTask,
    todos,
    onAddTodo,
    onToggleTodo,
    onDeleteTodo,
    projects,
    calendarEvents,
    onAddCalendarEvent,
    theme,
}: CoreWorkspaceControlSectionProps) {
    // Work Hub states
    const [workTab, setWorkTab] = useState<'tasks' | 'todos' | 'projects'>('tasks');
    const [taskFilter, setTaskFilter] = useState<'all' | 'overdue' | 'today' | 'urgent'>('all');
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [newTaskPriority, setNewTaskPriority] = useState<TaskItem['priority']>('HIGH');
    const [newTodoText, setNewTodoText] = useState('');

    // Calendar states
    const todayIso = useMemo(() => getTodayIso(), []);
    const [calView, setCalView] = useState<'month' | 'week'>('month');
    const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
    const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
    const [isAddingEvent, setIsAddingEvent] = useState(false);
    const [newEventTitle, setNewEventTitle] = useState('');
    const [newEventTime, setNewEventTime] = useState('09:30');
    const [newEventType, setNewEventType] = useState<CalendarEventItem['type']>('meeting');

    // Compute task summary counts
    const taskStats = useMemo(() => {
        const active = tasks.filter(t => !completedTaskIds.includes(t.id));
        return {
            overdue: active.filter(t => t.isOverdue).length,
            today: active.filter(t => t.isToday).length,
            open: active.length,
            done: completedTaskIds.length,
        };
    }, [tasks, completedTaskIds]);

    const filteredTasks = useMemo(() => {
        return tasks.filter(t => {
            if (taskFilter === 'overdue') return t.isOverdue && !completedTaskIds.includes(t.id);
            if (taskFilter === 'today') return t.isToday;
            if (taskFilter === 'urgent') return t.priority === 'URGENT' || t.priority === 'HIGH';
            return true;
        });
    }, [tasks, taskFilter, completedTaskIds]);

    // Calendar days grid (Monday-first)
    const calendarDays = useMemo(() => {
        if (calView === 'week') {
            const d = new Date(cursorDate);
            const day = d.getDay();
            const diffToMon = day === 0 ? -6 : 1 - day;
            const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
            return Array.from({ length: 7 }, (_, i) => {
                const cell = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
                return { date: cell, iso: toDateKey(cell), inCurrentMonth: cell.getMonth() === cursorDate.getMonth() };
            });
        }

        const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
        const startDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
        const offsetToMon = startDay === 0 ? -6 : 1 - startDay;
        const gridStart = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1 + offsetToMon);

        // 35 or 42 cells depending on month length
        const daysInMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0).getDate();
        const totalCells = Math.abs(offsetToMon) + daysInMonth > 35 ? 42 : 35;

        return Array.from({ length: totalCells }, (_, i) => {
            const cell = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
            return {
                date: cell,
                iso: toDateKey(cell),
                inCurrentMonth: cell.getMonth() === cursorDate.getMonth(),
            };
        });
    }, [cursorDate, calView]);

    // Map events by YYYY-MM-DD
    const eventsByDate = useMemo(() => {
        const map = new Map<string, CalendarEventItem[]>();
        calendarEvents.forEach(ev => {
            const arr = map.get(ev.dateIso) || [];
            arr.push(ev);
            map.set(ev.dateIso, arr);
        });
        return map;
    }, [calendarEvents]);

    const selectedDayEvents = eventsByDate.get(selectedDateIso) || [];

    const handleNavigateCalendar = (dir: -1 | 1) => {
        const next = new Date(cursorDate);
        if (calView === 'month') {
            next.setMonth(next.getMonth() + dir);
        } else {
            next.setDate(next.getDate() + dir * 7);
        }
        setCursorDate(next);
    };

    const handleJumpToday = () => {
        const now = new Date();
        setCursorDate(now);
        setSelectedDateIso(toDateKey(now));
    };

    const handleSubmitTask = (e: React.FormEvent) => {
        e.preventDefault();
        const clean = newTaskTitle.trim();
        if (!clean) return;
        onAddQuickTask(clean, newTaskPriority);
        setNewTaskTitle('');
    };

    const handleSubmitTodo = (e: React.FormEvent) => {
        e.preventDefault();
        const clean = newTodoText.trim();
        if (!clean) return;
        onAddTodo(clean);
        setNewTodoText('');
    };

    const handleSubmitEvent = (e: React.FormEvent) => {
        e.preventDefault();
        const clean = newEventTitle.trim();
        if (!clean) return;
        onAddCalendarEvent({
            title: clean,
            dateIso: selectedDateIso,
            timeLabel: newEventTime || '09:30',
            type: newEventType,
        });
        setNewEventTitle('');
        setIsAddingEvent(false);
    };

    const priorityBadge = (p: TaskItem['priority']) => {
        if (p === 'URGENT') return 'bg-rose-500/15 text-rose-400 border-rose-400/30';
        if (p === 'HIGH') return 'bg-amber-500/15 text-amber-400 border-amber-400/30';
        if (p === 'MEDIUM') return 'bg-cyan-500/15 text-cyan-400 border-cyan-400/30';
        return 'bg-slate-500/15 text-slate-400 border-slate-400/25';
    };

    const eventTypeMeta: Record<CalendarEventItem['type'], { label: string; dot: string; badge: string; icon: React.ReactNode }> = {
        task: {
            label: 'Công việc',
            dot: 'bg-emerald-400',
            badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/30',
            icon: <CheckSquare size={12} />,
        },
        meeting: {
            label: 'Lịch họp',
            dot: 'bg-violet-400',
            badge: 'bg-violet-500/15 text-violet-400 border-violet-400/30',
            icon: <Video size={12} />,
        },
        invoice: {
            label: 'Hóa đơn',
            dot: 'bg-rose-400',
            badge: 'bg-rose-500/15 text-rose-400 border-rose-400/30',
            icon: <Receipt size={12} />,
        },
        quote: {
            label: 'Báo giá',
            dot: 'bg-cyan-400',
            badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-400/30',
            icon: <FileText size={12} />,
        },
    };

    const pendingTodosCount = todos.filter(td => !td.completed).length;

    return (
        <section id="section-core-work" className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* LEFT 6 COLS: TRUNG TÂM KIỂM SOÁT CÔNG VIỆC, TODO CÁ NHÂN & DỰ ÁN */}
            <div className={`${styles.glassCard} xl:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                <div className="space-y-3.5">
                    {/* Header & Tabs */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0">
                            <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                <CheckSquare size={17} className="text-emerald-400 shrink-0" />
                                <span className="truncate">Quản Trị Công Việc &amp; Hạng Mục Cá Nhân</span>
                            </h3>
                            <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                Kiểm soát công việc ưu tiên, danh mục cá nhân và tiến độ dự án của bạn
                            </p>
                        </div>
                        <div className={`${styles.segmentedGroup} self-start sm:self-auto overflow-x-auto max-w-full`}>
                            <button
                                type="button"
                                onClick={() => setWorkTab('tasks')}
                                className={`${styles.segmentedItem} ${workTab === 'tasks' ? styles.segmentedItemActive : ''}`}
                            >
                                <CheckSquare size={12} /> Công việc ({taskStats.open})
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkTab('todos')}
                                className={`${styles.segmentedItem} ${workTab === 'todos' ? styles.segmentedItemActive : ''}`}
                            >
                                <ListTodo size={12} /> Cá nhân ({pendingTodosCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkTab('projects')}
                                className={`${styles.segmentedItem} ${workTab === 'projects' ? styles.segmentedItemActive : ''}`}
                            >
                                <FolderKanban size={12} /> Dự án ({projects.length})
                            </button>
                        </div>
                    </div>

                    {/* Quick Status Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                            { label: 'Quá hạn', value: taskStats.overdue, color: 'text-rose-400', filter: 'overdue' as const },
                            { label: 'Hạn hôm nay', value: taskStats.today, color: 'text-amber-400', filter: 'today' as const },
                            { label: 'Đang thực hiện', value: taskStats.open, color: 'text-cyan-400', filter: 'all' as const },
                            { label: 'Hoàn thành', value: taskStats.done, color: 'text-emerald-400', filter: 'all' as const },
                        ].map(stat => (
                            <button
                                key={stat.label}
                                type="button"
                                onClick={() => {
                                    setWorkTab('tasks');
                                    setTaskFilter(stat.filter);
                                }}
                                className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${styles.subtleSurface} hover:border-cyan-400/40`}
                            >
                                <div className={`text-[10.5px] font-semibold truncate ${styles.textMuted}`}>{stat.label}</div>
                                <div className={`text-lg font-extrabold leading-tight mt-0.5 ${stat.color}`}>{stat.value}</div>
                            </button>
                        ))}
                    </div>

                    {/* TAB 1: TASKS */}
                    {workTab === 'tasks' && (
                        <div className="space-y-3">
                            {/* Inline Quick-Add Task */}
                            <form onSubmit={handleSubmitTask} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                <input
                                    type="text"
                                    value={newTaskTitle}
                                    onChange={(e) => setNewTaskTitle(e.target.value)}
                                    placeholder="+ Thêm nhanh công việc cần làm hôm nay..."
                                    className={`flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs outline-none ${styles.subtleSurface} ${styles.textPrimary}`}
                                />
                                <select
                                    value={newTaskPriority}
                                    onChange={(e) => setNewTaskPriority(e.target.value as TaskItem['priority'])}
                                    className={`px-2 py-2 rounded-xl border text-[11px] font-bold outline-none cursor-pointer ${styles.subtleSurface} ${styles.textSecondary}`}
                                    aria-label="Mức ưu tiên"
                                >
                                    <option value="URGENT">Khẩn cấp</option>
                                    <option value="HIGH">Cao</option>
                                    <option value="MEDIUM">Thường</option>
                                </select>
                                <button
                                    type="submit"
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-cyan-500 border-0 cursor-pointer shrink-0"
                                >
                                    <Plus size={14} /> Thêm
                                </button>
                            </form>

                            {/* Filter Chips */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {[
                                        { id: 'all' as const, label: 'Tất cả' },
                                        { id: 'overdue' as const, label: `Quá hạn (${taskStats.overdue})` },
                                        { id: 'today' as const, label: `Hôm nay (${taskStats.today})` },
                                        { id: 'urgent' as const, label: 'Ưu tiên cao' },
                                    ].map(f => (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => setTaskFilter(f.id)}
                                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
                                                taskFilter === f.id
                                                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50'
                                                    : `${styles.subtleSurface} ${styles.textMuted}`
                                            }`}
                                        >
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                                <Link href="/tasks" className="text-[11.5px] font-bold text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                                    Trang Công việc <ArrowUpRight size={13} />
                                </Link>
                            </div>

                            {/* Task List */}
                            <div className={`space-y-2 max-h-[395px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                                {filteredTasks.length === 0 ? (
                                    <div className={`py-8 text-center text-xs rounded-xl border ${styles.subtleSurface} ${styles.textMuted}`}>
                                        Không có công việc nào khớp bộ lọc này!
                                    </div>
                                ) : (
                                    filteredTasks.map((task) => {
                                        const isDone = completedTaskIds.includes(task.id);
                                        return (
                                            <div
                                                key={task.id}
                                                onClick={() => onToggleTask(task.id)}
                                                className={`p-3 rounded-xl border ${styles.subtleSurface} hover:border-cyan-400/45 cursor-pointer transition-all flex items-start gap-2.5 ${
                                                    isDone ? 'opacity-55' : ''
                                                }`}
                                            >
                                                <div
                                                    className={`mt-0.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                                        isDone ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-500/70'
                                                    }`}
                                                    style={{ width: 18, height: 18 }}
                                                >
                                                    {isDone && <Check size={12} strokeWidth={3} />}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className={`text-xs font-bold leading-snug ${isDone ? 'line-through' : ''} ${styles.textPrimary}`}>
                                                        {task.title}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10.5px]">
                                                        <span className={`px-1.5 py-0.5 rounded border font-bold ${priorityBadge(task.priority)}`}>
                                                            {task.priority}
                                                        </span>
                                                        <span className={`inline-flex items-center gap-1 font-semibold ${
                                                            task.isOverdue ? 'text-rose-400' : task.isToday ? 'text-amber-400' : styles.textMuted
                                                        }`}>
                                                            {task.isOverdue ? <AlertTriangle size={11} /> : <Clock size={11} />}
                                                            {task.dueLabel}
                                                        </span>
                                                        <span className={styles.textMuted}>• {task.assignee}</span>
                                                        {task.customerName && (
                                                            <span className="text-cyan-400/90 font-semibold truncate">• {task.customerName}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}

                    {/* TAB 2: PERSONAL TODOS */}
                    {workTab === 'todos' && (
                        <div className="space-y-3">
                            <form onSubmit={handleSubmitTodo} className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={newTodoText}
                                    onChange={(e) => setNewTodoText(e.target.value)}
                                    placeholder="+ Ghi chú checklist cá nhân cần nhớ (nhấn Enter để lưu)..."
                                    className={`flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs outline-none ${styles.subtleSurface} ${styles.textPrimary}`}
                                />
                                <button
                                    type="submit"
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-cyan-500 border-0 cursor-pointer shrink-0"
                                >
                                    <Plus size={14} /> Lưu Todo
                                </button>
                            </form>

                            <div className={`space-y-2 max-h-[330px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                                {todos.length === 0 ? (
                                    <div className={`py-8 text-center text-xs rounded-xl border ${styles.subtleSurface} ${styles.textMuted}`}>
                                        Chưa có ghi chú Todo cá nhân. Thêm một dòng phía trên để bắt đầu!
                                    </div>
                                ) : (
                                    todos.map((td) => (
                                        <div
                                            key={td.id}
                                            className={`p-3 rounded-xl border ${styles.subtleSurface} flex items-center justify-between gap-2.5 group`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => onToggleTodo(td.id)}
                                                className="flex items-center gap-2.5 flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
                                            >
                                                <div
                                                    className={`rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                                        td.completed ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-500/70'
                                                    }`}
                                                    style={{ width: 18, height: 18 }}
                                                >
                                                    {td.completed && <Check size={12} strokeWidth={3} />}
                                                </div>
                                                <span className={`text-xs font-semibold truncate ${td.completed ? 'line-through opacity-55' : ''} ${styles.textPrimary}`}>
                                                    {td.text}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onDeleteTodo(td.id)}
                                                className={`p-1 rounded-lg bg-transparent border-0 cursor-pointer text-rose-400 opacity-60 hover:opacity-100`}
                                                title="Xóa Todo"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* TAB 3: PROJECTS */}
                    {workTab === 'projects' && (
                        <div className={`space-y-2.5 max-h-[365px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                            {projects.length === 0 ? (
                                <div className={`py-10 text-center text-xs rounded-xl border ${styles.subtleSurface} ${styles.textMuted}`}>
                                    Chưa có dự án đang triển khai.
                                </div>
                            ) : (
                                projects.map(proj => (
                                    <div key={proj.id} className={`p-3.5 rounded-xl border ${styles.subtleSurface} space-y-2.5`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[10.5px] font-extrabold text-cyan-400">{proj.code}</span>
                                                    <span className={`text-[10.5px] ${styles.textMuted}`}>• {proj.dueLabel}</span>
                                                </div>
                                                <div className={`text-xs font-extrabold mt-0.5 truncate ${styles.textPrimary}`}>{proj.name}</div>
                                                <div className={`text-[11px] truncate ${styles.textMuted}`}>{proj.customerName}</div>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0 ${
                                                proj.riskLevel === 'high'
                                                    ? 'bg-rose-500/15 text-rose-400'
                                                    : proj.riskLevel === 'medium'
                                                        ? 'bg-amber-500/15 text-amber-400'
                                                        : 'bg-emerald-500/15 text-emerald-400'
                                            }`}>
                                                {proj.progress}%
                                            </span>
                                        </div>
                                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: theme === 'cyber' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)' }}>
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                                                style={{ width: `${proj.progress}%` }}
                                            />
                                        </div>
                                        <div className={`flex items-center justify-between text-[11px] ${styles.textMuted}`}>
                                            <span>Giá trị: <strong className={styles.textPrimary}>{formatVndCompact(proj.estimatedValue)}</strong></span>
                                            <span>Ngân sách: <strong className={styles.textSecondary}>{formatVndCompact(proj.budget)}</strong></span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* RIGHT 6 COLS: LỊCH BIỂU ĐIỀU HÀNH THÔNG MINH (SMART EXECUTIVE CALENDAR) */}
            <div className={`${styles.glassCard} xl:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                <div className="space-y-3.5">
                    {/* Calendar Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                            <h3 className={`text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2 ${styles.textPrimary}`}>
                                <CalendarIcon size={17} className="text-cyan-400 shrink-0" />
                                <span className="truncate">Lịch Công Tác &amp; Mốc Thanh Toán — T{cursorDate.getMonth() + 1}/{cursorDate.getFullYear()}</span>
                            </h3>
                            <p className={`text-xs mt-0.5 ${styles.textMuted}`}>
                                Tra cứu theo ngày: thời hạn công việc, hiệu lực báo giá và đáo hạn công nợ
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            <div className={styles.segmentedGroup}>
                                <button
                                    type="button"
                                    onClick={() => setCalView('month')}
                                    className={`${styles.segmentedItem} ${calView === 'month' ? styles.segmentedItemActive : ''}`}
                                >
                                    Tháng
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCalView('week')}
                                    className={`${styles.segmentedItem} ${calView === 'week' ? styles.segmentedItemActive : ''}`}
                                >
                                    Tuần
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => handleNavigateCalendar(-1)}
                                className={styles.pillButton}
                                aria-label="Kỳ trước"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={handleJumpToday}
                                className={styles.pillButton}
                            >
                                Hôm nay
                            </button>
                            <button
                                type="button"
                                onClick={() => handleNavigateCalendar(1)}
                                className={styles.pillButton}
                                aria-label="Kỳ sau"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Weekday Headers */}
                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
                        {WEEKDAY_LABELS.map((wd) => (
                            <div key={wd} className={`text-[10.5px] sm:text-[11px] font-bold py-1 ${styles.textMuted}`}>
                                {wd}
                            </div>
                        ))}
                    </div>

                    {/* Calendar Cells Grid */}
                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                        {calendarDays.map((cell) => {
                            const dayEvs = eventsByDate.get(cell.iso) || [];
                            const isToday = cell.iso === todayIso;
                            const isSelected = cell.iso === selectedDateIso;
                            const uniqueTypes = Array.from(new Set(dayEvs.map(e => e.type))).slice(0, 4);

                            return (
                                <button
                                    key={cell.iso}
                                    type="button"
                                    onClick={() => setSelectedDateIso(cell.iso)}
                                    className={`relative rounded-lg sm:rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer ${
                                        calView === 'week' ? 'min-h-[60px] sm:min-h-[68px]' : 'min-h-[42px] sm:min-h-[48px]'
                                    } ${
                                        isSelected
                                            ? theme === 'cyber'
                                                ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                                                : 'bg-emerald-50 border-emerald-500 shadow-sm'
                                            : isToday
                                                ? theme === 'cyber'
                                                    ? 'bg-emerald-500/15 border-emerald-400/50'
                                                    : 'bg-sky-50 border-sky-300'
                                                : `${styles.subtleSurface} hover:border-cyan-400/40`
                                    } ${!cell.inCurrentMonth && calView === 'month' ? 'opacity-35' : ''}`}
                                >
                                    <span className={`text-xs font-extrabold ${
                                        isSelected
                                            ? theme === 'cyber' ? 'text-cyan-200' : 'text-emerald-800'
                                            : isToday
                                                ? 'text-emerald-400'
                                                : styles.textPrimary
                                    }`}>
                                        {cell.date.getDate()}
                                    </span>

                                    {/* Glowing indicator dots */}
                                    <div className="flex items-center justify-center gap-1 min-h-[8px]">
                                        {uniqueTypes.map((tp) => (
                                            <span
                                                key={tp}
                                                className={`w-1.5 h-1.5 rounded-full ${eventTypeMeta[tp].dot}`}
                                            />
                                        ))}
                                    </div>

                                    {dayEvs.length > 0 && (
                                        <span className={`text-[9px] font-bold leading-none ${styles.textMuted}`}>
                                            {dayEvs.length}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Legend Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] pt-1">
                        <div className="flex flex-wrap items-center gap-3">
                            {(['task', 'meeting', 'invoice', 'quote'] as const).map(tp => (
                                <span key={tp} className={`inline-flex items-center gap-1.5 font-semibold ${styles.textMuted}`}>
                                    <span className={`w-2 h-2 rounded-full ${eventTypeMeta[tp].dot}`} />
                                    {eventTypeMeta[tp].label}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* Selected Day Agenda + Quick-Add Event */}
                    <div className={`p-3.5 rounded-2xl border ${styles.subtleSurface} space-y-2.5`}>
                        <div className="flex items-center justify-between gap-2">
                            <div className={`text-xs font-extrabold ${styles.textPrimary}`}>
                                Lịch ngày {formatViDisplayDate(selectedDateIso)}{' '}
                                {selectedDateIso === todayIso && (
                                    <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px]">
                                        HÔM NAY
                                    </span>
                                )}
                                <span className={`ml-1.5 font-semibold ${styles.textMuted}`}>({selectedDayEvents.length} mục)</span>
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsAddingEvent(v => !v)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-gradient-to-r from-emerald-500 to-cyan-500 border-0 cursor-pointer"
                            >
                                <Plus size={12} /> {isAddingEvent ? 'Đóng' : 'Thêm lịch'}
                            </button>
                        </div>

                        {isAddingEvent && (
                            <form onSubmit={handleSubmitEvent} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                                <input
                                    type="text"
                                    value={newEventTitle}
                                    onChange={(e) => setNewEventTitle(e.target.value)}
                                    placeholder="Nhập tiêu đề lịch họp / nhắc việc..."
                                    className={`sm:col-span-6 px-3 py-1.5 rounded-xl border text-xs outline-none ${styles.subtleSurface} ${styles.textPrimary}`}
                                    autoFocus
                                />
                                <input
                                    type="time"
                                    value={newEventTime}
                                    onChange={(e) => setNewEventTime(e.target.value)}
                                    className={`sm:col-span-2 px-2 py-1.5 rounded-xl border text-xs outline-none ${styles.subtleSurface} ${styles.textPrimary}`}
                                />
                                <select
                                    value={newEventType}
                                    onChange={(e) => setNewEventType(e.target.value as CalendarEventItem['type'])}
                                    className={`sm:col-span-2 px-2 py-1.5 rounded-xl border text-xs outline-none cursor-pointer ${styles.subtleSurface} ${styles.textSecondary}`}
                                >
                                    <option value="meeting">Lịch họp</option>
                                    <option value="task">Công việc</option>
                                    <option value="quote">Báo giá</option>
                                    <option value="invoice">Hóa đơn</option>
                                </select>
                                <button
                                    type="submit"
                                    className="sm:col-span-2 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-500 hover:bg-emerald-400 border-0 cursor-pointer"
                                >
                                    Lưu
                                </button>
                            </form>
                        )}

                        <div className={`space-y-2 max-h-[155px] overflow-y-auto pr-1 ${styles.scrollArea}`}>
                            {selectedDayEvents.length === 0 ? (
                                <div className={`py-4 text-center text-xs ${styles.textMuted}`}>
                                    Chưa có sự kiện nào trong ngày này. Nhấn <strong>+ Thêm lịch</strong> để tạo lịch hẹn hoặc nhắc việc!
                                </div>
                            ) : (
                                selectedDayEvents.map((ev) => {
                                    const meta = eventTypeMeta[ev.type];
                                    return (
                                        <div
                                            key={ev.id}
                                            className={`p-2.5 rounded-xl border flex items-start justify-between gap-2.5 ${
                                                theme === 'cyber'
                                                    ? 'bg-slate-900/60 border-slate-700/70'
                                                    : 'bg-white/95 border-slate-200'
                                            }`}
                                        >
                                            <div className="flex items-start gap-2 min-w-0">
                                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 mt-0.5 ${meta.badge}`}>
                                                    {meta.icon}
                                                    {ev.timeLabel || meta.label}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className={`text-xs font-bold truncate ${styles.textPrimary}`}>{ev.title}</div>
                                                    {ev.subtitle && (
                                                        <div className={`text-[11px] truncate ${styles.textMuted}`}>{ev.subtitle}</div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {ev.amount && (
                                                    <span className="text-[11px] font-extrabold text-emerald-400">
                                                        {formatVndCompact(ev.amount)}
                                                    </span>
                                                )}
                                                {ev.href && (
                                                    <Link href={ev.href} className="text-cyan-400 hover:text-cyan-300" title="Mở chi tiết">
                                                        <ArrowUpRight size={14} />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
