'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatDate } from '@/lib/utils/formatters';

import React, { useState } from 'react';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Table } from '@/app/components/ui/Table';
import { Modal } from '@/app/components/ui/Modal';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { UserMultiSelect } from '@/app/components/ui/UserMultiSelect';
import { Plus, Trash2, MessageSquare, Edit2, ChevronUp, ChevronDown, Download, List, Clock, Loader2, Search, FileSearch, CheckCircle2, AlertTriangle, Filter, X, Check, ArrowUpDown, Eye, ExternalLink, Building2, FileText, UserCheck, BarChart3, Users, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { createTask, updateTaskStatus, deleteTask, searchEntities, updateTask, startTaskTimer, stopTaskTimer } from './actions';
import Link from 'next/link';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import GanttChart from '@/app/components/GanttChart';
import { TaskAnalyticsBar, isTaskOverdueByDay } from './TaskAnalyticsBar';
import { TaskQuickViewDrawer } from './TaskQuickViewDrawer';

function formatTimer(seconds: number) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h${m}m${s}s`;
    if (m > 0) return `${m}m${s}s`;
    return `${s}s`;
}

function getInitials(name: string) {
    if (!name) return 'U';
    const clean = name.trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getStatusBadgeClass(status: string) {
    switch (status) {
        case 'TODO': return 'bg-amber-50 text-amber-700 border-amber-200';
        case 'IN_PROGRESS': return 'bg-blue-50 text-blue-700 border-blue-200';
        case 'REVIEW': return 'bg-sky-50 text-sky-700 border-sky-200';
        case 'DONE': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        case 'PAUSED': return 'bg-yellow-50 text-yellow-700 border-yellow-200';
        case 'CANCELLED': return 'bg-slate-100 text-slate-500 border-slate-200';
        default: return 'bg-slate-50 text-slate-700 border-slate-200';
    }
}

function TimerCell({ task, session }: { task: any, session: any }) {
    const [elapsed, setElapsed] = React.useState(0);
    const [isLoading, setIsLoading] = React.useState(false);
    
    const activeLog = task.timeLogs?.find((l: any) => l.userId === session?.user?.id && !l.endTime);

    React.useEffect(() => {
        if (activeLog && activeLog.startTime) {
            const start = new Date(activeLog.startTime).getTime();
            // initialize immediately
            setElapsed(Math.floor((new Date().getTime() - start) / 1000));
            const interval = setInterval(() => {
                setElapsed(Math.floor((new Date().getTime() - start) / 1000));
            }, 1000);
            return () => clearInterval(interval);
        } else {
            setElapsed(0);
        }
    }, [activeLog]);

    const handleStart = async (e: any) => {
        e.stopPropagation();
        setIsLoading(true);
        try {
            await startTaskTimer(task.id);
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi bắt đầu');
        } finally {
            setIsLoading(false);
        }
    };

    const handleStop = async (e: any) => {
        e.stopPropagation();
        setIsLoading(true);
        try {
            await stopTaskTimer(task.id);
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi dừng');
        } finally {
            setIsLoading(false);
        }
    };

    const totalDurationSec = task.timeLogs?.reduce((sum: number, l: any) => sum + (l.durationSec || 0), 0) || 0;
    const currentTotal = totalDurationSec + elapsed;
    const hours = Math.floor(currentTotal / 3600);
    const mins = Math.floor((currentTotal % 3600) / 60);
    const timeDisplay = hours > 0 ? `${hours}h${mins}m` : (mins > 0 ? `${mins}m` : '0m');

    if (task.status === 'CANCELLED') {
        return (
            <div className="flex flex-col items-center justify-center gap-0.5 min-w-[90px] whitespace-nowrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                    Đã hủy
                </span>
                {totalDurationSec > 0 && (
                    <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap leading-tight mt-0.5">{timeDisplay}</span>
                )}
            </div>
        );
    }

    if (activeLog) {
        return (
            <div className="flex flex-col items-center justify-center gap-1 min-w-[90px] whitespace-nowrap">
                <button 
                    onClick={handleStop} 
                    disabled={isLoading}
                    className="inline-flex items-center justify-center gap-1 h-[24px] px-2 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold shadow-2xs animate-pulse cursor-pointer transition-all whitespace-nowrap shrink-0"
                >
                    {isLoading ? '...' : `⏹ Dừng (${formatTimer(elapsed)})`}
                </button>
            </div>
        );
    } else {
        return (
            <div className="flex flex-col items-center justify-center gap-0.5 min-w-[90px] whitespace-nowrap">
                {task.status === 'DONE' ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Hoàn tất
                    </span>
                ) : (
                    <button 
                        onClick={handleStart} 
                        disabled={isLoading}
                        className="inline-flex items-center justify-center gap-1 h-[22px] px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300/80 rounded text-[10px] font-semibold transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                    >
                        {isLoading ? '...' : `▶ Bắt Đầu`}
                    </button>
                )}
                <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap leading-tight mt-0.5">{timeDisplay}</span>
            </div>
        );
    }
}

export function TaskDashboardClient({ 
    initialTasks, 
    users, 
    parentProjectId, 
    parentProject,
    canCreateTask = true
}: { 
    initialTasks: any[], 
    users: any[], 
    parentProjectId?: string, 
    parentProject?: any,
    canCreateTask?: boolean 
}) {
    const router = useRouter();
    const { data: session } = useSession();
    const permissions = session?.user?.permissions || [];
    const isAdmin = session?.user?.role === 'ADMIN';

    // Quyền tạo/sửa/xóa công việc
    const canCreate = isAdmin || permissions.includes('TASKS_CREATE') || (canCreateTask && permissions.length === 0);
    const canEdit = isAdmin || permissions.includes('TASKS_EDIT');
    const canDelete = isAdmin || permissions.includes('TASKS_DELETE');

    const [isCreateModalOpen, setCreateModalOpen] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState('MEDIUM');
    const [dueDate, setDueDate] = useState('');
    const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
    const [selectedObservers, setSelectedObservers] = useState<string[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    // Quick View Drawer State
    const [quickViewTask, setQuickViewTask] = useState<any | null>(null);
    const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);

    // Edit State
    const [isEditModalOpen, setEditModalOpen] = useState(false);
    const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editPriority, setEditPriority] = useState('MEDIUM');
    const [editDueDate, setEditDueDate] = useState('');
    const [editSelectedAssignees, setEditSelectedAssignees] = useState<string[]>([]);
    const [editSelectedObservers, setEditSelectedObservers] = useState<string[]>([]);
    const [editDependencies, setEditDependencies] = useState<string[]>([]);
    const [editIsRecurring, setEditIsRecurring] = useState(false);
    const [editRecurrenceFreq, setEditRecurrenceFreq] = useState('MONTHLY');
    const [editRecurrenceCount, setEditRecurrenceCount] = useState<number | string>(2);
    const [editStartDate, setEditStartDate] = useState('');

    // Recurrence State
    const [isRecurring, setIsRecurring] = useState(false);
    const [recurrenceFreq, setRecurrenceFreq] = useState('MONTHLY');
    const [recurrenceCount, setRecurrenceCount] = useState(2);
    const [startDate, setStartDate] = useState('');

    // Derived Preview Dates for Recurrence
    const previewDates = React.useMemo(() => {
        if (!isRecurring || (!dueDate && !startDate) || recurrenceCount < 2) return [];
        const generateDates = () => {
            const dates = [];
            const base = new Date(startDate || dueDate);
            for (let i = 0; i < recurrenceCount; i++) {
                const d = new Date(base);
                switch (recurrenceFreq) {
                    case 'DAILY': d.setDate(d.getDate() + i); break;
                    case 'MONTHLY': d.setMonth(d.getMonth() + i); break;
                    case 'QUARTERLY': d.setMonth(d.getMonth() + 3 * i); break;
                    case 'BIANNUALLY': d.setMonth(d.getMonth() + 6 * i); break;
                    case 'YEARLY': d.setFullYear(d.getFullYear() + i); break;
                }
                dates.push(d);
            }
            return dates;
        };
        return generateDates();
    }, [isRecurring, dueDate, recurrenceFreq, recurrenceCount]);

    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new' && canCreate) {
                setCreateModalOpen(true);
                window.history.replaceState({}, '', '/tasks');
            }
        }
    }, [canCreate]);

    // Link State
    const [linkType, setLinkType] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [selectedLink, setSelectedLink] = useState<{ id: string, title?: string, name?: string, code?: string, description?: string } | null>(null);

    React.useEffect(() => {
        if (!linkType || searchQuery.length < 2) {
            setSearchResults([]);
            return;
        }
        const delaySearch = setTimeout(async () => {
            const results = await searchEntities(linkType, searchQuery);
            setSearchResults(results);
        }, 500);
        return () => clearTimeout(delaySearch);
    }, [searchQuery, linkType]);

    // Sorting State
    const [sortField, setSortField] = useState<string | null>(null);
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

    // Filter State
    const [filterStatus, setFilterStatus] = useState<string>('ALL');
    const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
    const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
    const [showAnalytics, setShowAnalytics] = useState<boolean>(true);
    const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
    const [showAllFutureTasks, setShowAllFutureTasks] = useState(false);

    // View Mode State
    const [viewMode, setViewMode] = useState<'LIST' | 'GANTT'>('LIST');

    // Search State
    const [globalFilter, setGlobalFilter] = useState('');

    // If parentProject is passed, filter available users to only those assigned to the project
    const availableUsersForAssign = React.useMemo(() => {
        if (parentProject && parentProject.assignees) {
            const projectAssigneeIds = parentProject.assignees.map((a: any) => a.userId);
            return users.filter(u => projectAssigneeIds.includes(u.id));
        }
        return users;
    }, [users, parentProject]);

    const handleSort = (field: string) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    const isOverdue = (dueDate: Date | string | null, status: string) => {
        return isTaskOverdueByDay(dueDate, status);
    };

    // Calculate count of future tasks
    const futureTaskCount = React.useMemo(() => {
        const threshold10Days = new Date().getTime() + 10 * 24 * 60 * 60 * 1000;
        const threshold7Days = new Date();
        threshold7Days.setDate(threshold7Days.getDate() + 7);

        const activeRecurringIds = new Set<string>();
        const seriesMap = new Map<string, any[]>();
        initialTasks.forEach((t: any) => {
            if (t.isRecurring) {
                const seriesId = t.parentTaskId || t.id;
                if (!seriesMap.has(seriesId)) seriesMap.set(seriesId, []);
                seriesMap.get(seriesId)!.push(t);
            }
        });

        seriesMap.forEach((tasksInSeries) => {
            tasksInSeries.sort((a, b) => {
                const dateA = a.startDate ? new Date(a.startDate).getTime() : new Date(a.dueDate).getTime();
                const dateB = b.startDate ? new Date(b.startDate).getTime() : new Date(b.dueDate).getTime();
                return dateA - dateB;
            });
            const firstIncomplete = tasksInSeries.find(t => t.status !== 'DONE' && t.status !== 'CANCELLED');
            if (firstIncomplete) {
                const taskDate = firstIncomplete.startDate ? new Date(firstIncomplete.startDate) : new Date(firstIncomplete.dueDate);
                if (taskDate.getTime() <= threshold7Days.getTime()) {
                    activeRecurringIds.add(firstIncomplete.id);
                }
            }
        });

        return initialTasks.filter((t: any) => {
            if (t.status === 'DONE' || t.status === 'CANCELLED') return false;
            const isFarStart = t.startDate && new Date(t.startDate).getTime() > threshold10Days;
            const isFutureRecurring = t.isRecurring && !activeRecurringIds.has(t.id);
            const isFarDue = t.dueDate && new Date(t.dueDate).getTime() > threshold10Days;
            return isFarStart || isFutureRecurring || isFarDue;
        }).length;
    }, [initialTasks]);

    const filteredTasks = React.useMemo(() => {
        // Find the "active" task for each recurring series
        const activeRecurringIds = new Set<string>();
        const seriesMap = new Map<string, any[]>();

        initialTasks.forEach((t: any) => {
            if (t.isRecurring) {
                const seriesId = t.parentTaskId || t.id;
                if (!seriesMap.has(seriesId)) seriesMap.set(seriesId, []);
                seriesMap.get(seriesId)!.push(t);
            }
        });

        seriesMap.forEach((tasksInSeries, seriesId) => {
            // Sort by due date or start date
            tasksInSeries.sort((a, b) => {
                const dateA = a.startDate ? new Date(a.startDate).getTime() : new Date(a.dueDate).getTime();
                const dateB = b.startDate ? new Date(b.startDate).getTime() : new Date(b.dueDate).getTime();
                return dateA - dateB;
            });

            // Find first incomplete
            const firstIncomplete = tasksInSeries.find(t => t.status !== 'DONE' && t.status !== 'CANCELLED');
            if (firstIncomplete) {
                // Check if this task is happening reasonably soon (e.g. within 7 days)
                // If showAllFutureTasks is ON or filterStatus is RECURRING / FUTURE, bypass hide logic.
                const thresholdDate = new Date();
                thresholdDate.setDate(thresholdDate.getDate() + 7); // Show 7 days in advance

                const taskDate = firstIncomplete.startDate ? new Date(firstIncomplete.startDate) : new Date(firstIncomplete.dueDate);

                if (showAllFutureTasks || filterStatus === 'FUTURE' || filterStatus === 'RECURRING' || taskDate.getTime() <= thresholdDate.getTime()) {
                    activeRecurringIds.add(firstIncomplete.id);
                }
            } else {
                // If all done, maybe show the last one
                if (tasksInSeries.length > 0) {
                    activeRecurringIds.add(tasksInSeries[tasksInSeries.length - 1].id);
                }
            }
        });

        return initialTasks.filter((task: any) => {
            const query = globalFilter ? globalFilter.toLowerCase() : '';
            if (query) {
                const matchesSearch = (
                    (task.title?.toLowerCase().includes(query)) ||
                    (task.description?.toLowerCase().includes(query)) ||
                    (task.status?.toLowerCase().includes(query)) ||
                    (task.customer?.name?.toLowerCase().includes(query))
                );
                if (!matchesSearch) return false;
            }

            // Assignee dropdown & interactive BI chart filter
            if (assigneeFilter !== 'ALL') {
                if (assigneeFilter === 'ME') {
                    if (!task.assignees?.some((a: any) => a.userId === session?.user?.id)) return false;
                } else if (assigneeFilter === 'UNASSIGNED') {
                    if (task.assignees && task.assignees.length > 0) return false;
                } else {
                    if (!task.assignees?.some((a: any) => a.userId === assigneeFilter)) return false;
                }
            }

            // Priority dropdown & interactive BI chart filter
            if (priorityFilter !== 'ALL' && (task.priority || 'MEDIUM') !== priorityFilter) {
                return false;
            }

            // If user explicitly chose CANCELLED filter
            if (filterStatus === 'CANCELLED') {
                return task.status === 'CANCELLED';
            }

            // For ALL other views/tabs, hide cancelled tasks
            if (task.status === 'CANCELLED') {
                return false;
            }

            // Hide tasks that start > 10 days in the future (unless showAllFutureTasks is active or filterStatus is FUTURE)
            if (!showAllFutureTasks && filterStatus !== 'FUTURE' && task.startDate) {
                const threshold = new Date().getTime() + 10 * 24 * 60 * 60 * 1000;
                if (new Date(task.startDate).getTime() > threshold) return false;
            }

            // Hide future/past recurring tasks unless in RECURRING tab, FUTURE tab, or showAllFutureTasks is active
            if (!showAllFutureTasks && filterStatus !== 'RECURRING' && filterStatus !== 'FUTURE' && task.isRecurring) {
                if (!activeRecurringIds.has(task.id)) return false;
            }

            if (filterStatus === 'ALL') {
                return task.status !== 'DONE';
            }

            // Core Statuses (also matched by the top cards)
            if (['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'PAUSED'].includes(filterStatus)) {
                return task.status === filterStatus;
            }

            // Time based
            if (filterStatus === 'OVERDUE') return isOverdue(task.dueDate, task.status);
            if (filterStatus === 'TODAY') {
                if (!task.dueDate) return false;
                const d1 = new Date(task.dueDate).setHours(0, 0, 0, 0);
                const d2 = new Date().setHours(0, 0, 0, 0);
                return d1 === d2;
            }
            if (filterStatus === 'UPCOMING') {
                if (!task.dueDate) return false;
                const d1 = new Date(task.dueDate).setHours(0, 0, 0, 0);
                const d2 = new Date().setHours(0, 0, 0, 0);
                return d1 > d2;
            }
            if (filterStatus === 'FUTURE') {
                const threshold10Days = new Date().getTime() + 10 * 24 * 60 * 60 * 1000;
                const isFarStart = task.startDate && new Date(task.startDate).getTime() > threshold10Days;
                const isFutureRecurring = task.isRecurring && !activeRecurringIds.has(task.id);
                const isFarDue = task.dueDate && new Date(task.dueDate).getTime() > threshold10Days;
                return isFarStart || isFutureRecurring || isFarDue;
            }

            // Assignee based
            if (filterStatus === 'ASSIGNED_ME') {
                return task.assignees?.some((a: any) => a.userId === session?.user?.id);
            }
            if (filterStatus === 'FOLLOWING') {
                return task.observers?.some((o: any) => o.userId === session?.user?.id);
            }
            if (filterStatus === 'UNASSIGNED') {
                return !task.assignees || task.assignees.length === 0;
            }

            // Other 
            if (filterStatus === 'RECURRING') {
                return task.isRecurring;
            }

            return true;
        });
    }, [initialTasks, filterStatus, globalFilter, session?.user?.id, showAllFutureTasks, assigneeFilter, priorityFilter]);

    const filterCounts = React.useMemo(() => {
        let all = 0;
        let todo = 0, inProgress = 0, review = 0, done = 0, overdue = 0, cancelled = 0;

        initialTasks.forEach((task: any) => {
            if (task.status === 'TODO') todo++;
            else if (task.status === 'IN_PROGRESS') inProgress++;
            else if (task.status === 'REVIEW') review++;
            else if (task.status === 'DONE') done++;
            else if (task.status === 'CANCELLED') cancelled++;

            if (task.status !== 'DONE' && task.status !== 'CANCELLED') all++; // Re-calculate 'all' to mean 'all active'

            if (isOverdue(task.dueDate, task.status)) overdue++;
        });

        return { all, todo, inProgress, review, done, overdue, cancelled };
    }, [initialTasks]);

    const sortedTasks = React.useMemo(() => {
        if (!sortField) return filteredTasks;

        return [...filteredTasks].sort((a, b) => {
            let valA, valB;

            switch (sortField) {
                case 'title':
                    valA = a.title?.toLowerCase() || '';
                    valB = b.title?.toLowerCase() || '';
                    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
                    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
                    return 0;
                case 'startDate':
                    valA = a.startDate ? new Date(a.startDate).getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
                    valB = b.startDate ? new Date(b.startDate).getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
                    return sortDirection === 'asc' ? valA - valB : valB - valA;
                case 'dueDate':
                    valA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
                    valB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
                    return sortDirection === 'asc' ? valA - valB : valB - valA;
                case 'priority':
                    const pOrder: any = { 'LOW': 1, 'MEDIUM': 2, 'HIGH': 3, 'URGENT': 4 };
                    valA = pOrder[a.priority] || 0;
                    valB = pOrder[b.priority] || 0;
                    return sortDirection === 'asc' ? valA - valB : valB - valA;
                case 'assignees':
                    valA = a.assignees?.map((x: any) => x.user.name || x.user.email).join(', ').toLowerCase() || '';
                    valB = b.assignees?.map((x: any) => x.user.name || x.user.email).join(', ').toLowerCase() || '';
                    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
                    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
                    return 0;
                default:
                    return 0;
            }
        });
    }, [filteredTasks, sortField, sortDirection]);

    const { paginatedItems, paginationProps } = usePagination(sortedTasks, 15);

    // Prepare Gantt Data
    const ganttTasks = React.useMemo(() => {
        return filteredTasks
            .filter((t: any) => t.startDate || t.dueDate) // Tasks must have dates
            .map((t: any) => {
                const startDateStr = t.startDate ? new Date(t.startDate).toISOString().split('T')[0] : new Date(t.dueDate).toISOString().split('T')[0];
                let endDateStr = t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : startDateStr;
                
                // Gantt requires end >= start
                if (new Date(endDateStr) < new Date(startDateStr)) endDateStr = startDateStr;

                const progress = t.checklists?.length > 0 
                                 ? Math.round((t.checklists.filter((c:any)=>c.isCompleted).length / t.checklists.length)*100) 
                                 : (t.status === 'DONE' ? 100 : (t.status === 'IN_PROGRESS' ? 50 : 0));

                const deps = t.dependencies?.map((d: any) => d.dependsOnId).join(', ') || '';

                return {
                    id: t.id,
                    name: t.title,
                    start: startDateStr,
                    end: endDateStr,
                    progress: progress,
                    dependencies: deps,
                    custom_class: t.status === 'DONE' ? 'bar-done' : (t.priority === 'URGENT' ? 'bar-urgent' : '')
                };
            });
    }, [filteredTasks]);

    // Derived progress
    const renderProgress = (task: any) => {
        if (!task.checklists || task.checklists.length === 0) return '-';
        const done = task.checklists.filter((c: any) => c.isCompleted).length;
        const total = task.checklists.length;
        const percent = Math.round((done / total) * 100);
        return `${done}/${total} (${percent}%)`;
    }

    const handleCreate = async () => {
        if (!title.trim() || !session?.user?.id) return;
        setIsSaving(true);

        const payload: any = {
            title,
            description,
            priority,
            dueDate: dueDate ? new Date(dueDate) : null,
            startDate: startDate ? new Date(startDate) : null,
            status: 'TODO',
            assignees: selectedAssignees,
            observers: selectedObservers
        };

        if (isRecurring) {
            payload.recurrence = {
                isRecurring: true,
                frequency: recurrenceFreq,
                count: parseInt(recurrenceCount as any) || 1
            };
        }

        if (selectedLink && linkType) {
            if (linkType === 'CUSTOMER') payload.customerId = selectedLink.id;
            else if (linkType === 'CONTRACT') payload.contractId = selectedLink.id;
            else if (linkType === 'QUOTE') payload.quoteId = selectedLink.id;
            else if (linkType === 'HANDOVER') payload.handoverId = selectedLink.id;
            else if (linkType === 'PAYMENT_REQ') payload.paymentReqId = selectedLink.id;
            else if (linkType === 'DISPATCH') payload.dispatchId = selectedLink.id;
            else if (linkType === 'LEAD') payload.leadId = selectedLink.id;
            else if (linkType === 'APPENDIX') payload.appendixId = selectedLink.id;
            else if (linkType === 'SUPPLIER') payload.supplierId = selectedLink.id;
            else if (linkType === 'EXPENSE') payload.expenseId = selectedLink.id;
            else if (linkType === 'PURCHASE_ORDER') payload.purchaseOrderId = selectedLink.id;
            else if (linkType === 'PURCHASE_BILL') payload.purchaseBillId = selectedLink.id;
            else if (linkType === 'PURCHASE_PAYMENT') payload.purchasePaymentId = selectedLink.id;
            else if (linkType === 'SALES_ORDER') payload.salesOrderId = selectedLink.id;
            else if (linkType === 'SALES_INVOICE') payload.salesInvoiceId = selectedLink.id;
            else if (linkType === 'SALES_ESTIMATE') payload.salesEstimateId = selectedLink.id;
            else if (linkType === 'SALES_PAYMENT') payload.salesPaymentId = selectedLink.id;
        }

        if (parentProjectId) {
            payload.projectId = parentProjectId;
            payload.isProject = false;
        }

        // Always inherit parent project links if we are creating a sub-task inside a project
        if (parentProject) {
            if (parentProject.customerId) payload.customerId = parentProject.customerId;
            if (parentProject.contractId) payload.contractId = parentProject.contractId;
            if (parentProject.quoteId) payload.quoteId = parentProject.quoteId;
            if (parentProject.leadId) payload.leadId = parentProject.leadId;
            if (parentProject.salesOrderId) payload.salesOrderId = parentProject.salesOrderId;
            if (parentProject.salesInvoiceId) payload.salesInvoiceId = parentProject.salesInvoiceId;
        }

        try {
            await createTask(payload, session.user.id);

            setCreateModalOpen(false);
            setTitle('');
            setDescription('');
            setPriority('MEDIUM');
            setDueDate('');
            setStartDate('');
            setSelectedAssignees([]);
            setSelectedObservers([]);
            setIsRecurring(false);
            setRecurrenceFreq('MONTHLY');
            setRecurrenceCount(2);
            setLinkType('');
            setSearchQuery('');
            setSelectedLink(null);
            setSearchResults([]);

            router.refresh();
        } finally {
            setIsSaving(false);
        }
    }

    const openEditModal = (task: any) => {
        setEditingTaskId(task.id);
        setEditTitle(task.title);
        setEditDescription(task.description || '');
        setEditPriority(task.priority || 'MEDIUM');
        setEditDueDate(task.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : '');
        setEditStartDate(task.startDate ? new Date(task.startDate).toISOString().split('T')[0] : '');
        setEditSelectedAssignees(task.assignees?.map((a: any) => a.userId) || []);
        setEditSelectedObservers(task.observers?.map((o: any) => o.userId) || []);
        setEditDependencies(task.dependencies?.map((d: any) => d.dependsOnId) || []);

        setEditIsRecurring(task.isRecurring || false);
        setEditRecurrenceFreq(task.recurrenceRule || 'MONTHLY');
        setEditRecurrenceCount(2); // Provide a default count when editing to enable generating more

        setEditModalOpen(true);
    };

    const handleSaveEdit = async () => {
        if (!editingTaskId || !editTitle.trim() || !session?.user?.id) return;
        setIsSaving(true);
        try {
            const payload: any = {
                title: editTitle,
                description: editDescription,
                priority: editPriority,
                dueDate: editDueDate ? new Date(editDueDate) : null,
                startDate: editStartDate ? new Date(editStartDate) : null,
                assignees: editSelectedAssignees,
                observers: editSelectedObservers,
                dependencies: editDependencies
            };

            if (editIsRecurring) {
                payload.recurrence = {
                    isRecurring: true,
                    frequency: editRecurrenceFreq,
                    count: parseInt(editRecurrenceCount as any) || 1
                };
            } else {
                payload.recurrence = {
                    isRecurring: false
                };
            }

            await updateTask(editingTaskId, payload, session.user.id);
            setEditModalOpen(false);
            setEditingTaskId(null);
            router.refresh();
        } finally {
            setIsSaving(false);
        }
    };

    const updateStatus = async (id: string, newStatus: string) => {
        if (!session?.user?.id) return;
        await updateTaskStatus(id, newStatus, session.user.id);
        router.refresh();
    }

    const handleDelete = async (id: string) => {
        if (await confirmModal('Xóa công việc này?')) {
            await deleteTask(id);
            router.refresh();
        }
    }

    const handleExportCSV = () => {
        if (!sortedTasks || sortedTasks.length === 0) return;

        const csvRows = [
            ['Tên Công Việc', 'Người Phụ Trách', 'Mức Độ', 'Hạn Chót', 'Tình Trạng', 'Tiến Độ']
        ];

        sortedTasks.forEach((task: any) => {
            const assigneesNames = task.assignees?.map((a: any) => a.user.name || a.user.email).join(', ') || 'Chưa gán';
            const dueDateStr = task.dueDate ? formatDate(new Date(task.dueDate)) : '-';

            let progress = '-';
            if (task.checklists && task.checklists.length > 0) {
                const done = task.checklists.filter((c: any) => c.isCompleted).length;
                const total = task.checklists.length;
                const percent = Math.round((done / total) * 100);
                progress = `${done}/${total} (${percent}%)`;
            }

            const escapeCsv = (str: string) => `"${str.replace(/"/g, '""')}"`;

            csvRows.push([
                escapeCsv(task.title || ''),
                escapeCsv(assigneesNames),
                escapeCsv(task.priority || ''),
                escapeCsv(dueDateStr),
                escapeCsv(task.status || ''),
                escapeCsv(progress)
            ]);
        });

        const csvString = '\uFEFF' + csvRows.map(row => row.join(',')).join('\n');
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `danh-sach-cong-viec-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const effectiveTaskTotal = Math.max(0, initialTasks.length - filterCounts.cancelled);
    const completionPercent = effectiveTaskTotal > 0 ? Math.round((filterCounts.done / effectiveTaskTotal) * 1000) / 10 : 0;

    const statusTabs = [
        { id: 'ALL', label: 'Đang xử lý', count: filterCounts.all, dot: 'bg-emerald-500', activeBg: 'bg-emerald-600 text-white shadow-xs', badgeActive: 'bg-emerald-700/70 text-white', badgeIdle: 'bg-slate-100 text-slate-700' },
        { id: 'TODO', label: 'Cần làm', count: filterCounts.todo, dot: 'bg-amber-500', activeBg: 'bg-amber-500 text-white shadow-xs', badgeActive: 'bg-amber-600/80 text-white', badgeIdle: 'bg-amber-50 text-amber-700' },
        { id: 'IN_PROGRESS', label: 'Đang làm', count: filterCounts.inProgress, dot: 'bg-blue-500', activeBg: 'bg-blue-600 text-white shadow-xs', badgeActive: 'bg-blue-700/80 text-white', badgeIdle: 'bg-blue-50 text-blue-700' },
        { id: 'REVIEW', label: 'Chờ duyệt', count: filterCounts.review, dot: 'bg-sky-500', activeBg: 'bg-sky-600 text-white shadow-xs', badgeActive: 'bg-sky-700/80 text-white', badgeIdle: 'bg-sky-50 text-sky-700' },
        { id: 'OVERDUE', label: 'Quá hạn', count: filterCounts.overdue, dot: 'bg-rose-500', activeBg: 'bg-rose-600 text-white shadow-xs', badgeActive: 'bg-rose-700/80 text-white', badgeIdle: filterCounts.overdue > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500' },
        { id: 'DONE', label: 'Hoàn thành', count: filterCounts.done, dot: 'bg-teal-500', activeBg: 'bg-slate-800 text-white shadow-xs', badgeActive: 'bg-slate-700 text-white', badgeIdle: 'bg-emerald-50 text-emerald-700' },
    ];

    const hasQuickFilters = assigneeFilter !== 'ALL' || priorityFilter !== 'ALL' || filterStatus !== 'ALL' || !!globalFilter;

    return (
        <div className="flex flex-col gap-3.5">
            {/* Standard ERP Header Bar */}
            <PageHeader
                badge="WORKSPACE &amp; TIẾN ĐỘ"
                tagline="Quản lý &amp; Điều phối công việc đa dự án"
                title="Quản lý Công Việc (Tasks)"
                count={initialTasks.length}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowAnalytics((prev) => !prev)}
                            className={`inline-flex items-center gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                showAnalytics
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs'
                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                            }`}
                            title="Bật/Tắt biểu đồ phân tích tiến độ & phân bổ nhân sự"
                        >
                            <BarChart3 size={15} />
                            <span>Phân tích BI</span>
                            <span className={`w-2 h-2 rounded-full ${showAnalytics ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                        </button>

                        {canCreate ? (
                            <Button
                                onClick={() => setCreateModalOpen(true)}
                                className="btn btn-primary gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg shadow-sm flex items-center"
                            >
                                <Plus size={15} className="stroke-[2.5]" />
                                <span>Giao Việc Mới</span>
                            </Button>
                        ) : null}
                    </div>
                }
            />

            {/* Single-Row Sleek Segmented Status Strip + Compact Completion Progress */}
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs px-2.5 py-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
                    {statusTabs.map((tab) => {
                        const isActive = filterStatus === tab.id;
                        const isOverdueHot = tab.id === 'OVERDUE' && tab.count > 0 && !isActive;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFilterStatus(tab.id)}
                                className={`h-[34px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                    isActive
                                        ? tab.activeBg
                                        : isOverdueHot
                                          ? 'text-rose-700 bg-rose-50/70 hover:bg-rose-100/80 border border-rose-200/80'
                                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : tab.dot}`} />
                                <span>{tab.label}</span>
                                <span
                                    className={`font-mono text-[11px] font-extrabold px-1.5 py-0.2 rounded-md ${
                                        isActive ? tab.badgeActive : tab.badgeIdle
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Compact Completion Progress Pill */}
                <div className="flex items-center gap-3 px-2 xl:border-l xl:border-slate-200 xl:pl-3.5 shrink-0">
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">Tiến độ chung</span>
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-emerald-500 rounded-full transition-all"
                                style={{ width: `${Math.min(100, completionPercent)}%` }}
                            />
                        </div>
                        <span className="font-mono text-xs font-extrabold text-emerald-700">
                            {completionPercent.toFixed(1)}%
                        </span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                        ({filterCounts.done}/{effectiveTaskTotal})
                    </span>
                </div>
            </div>

            {/* Collapsible Interactive BI Analytics Panel (Toggleable from Header) */}
            {showAnalytics && (
                <TaskAnalyticsBar
                    tasks={initialTasks}
                    activeStatusFilter={filterStatus}
                    activeAssigneeId={assigneeFilter}
                    activePriorityFilter={priorityFilter}
                    onSelectStatus={(st) => setFilterStatus(st)}
                    onSelectAssignee={(uid) => setAssigneeFilter((prev) => (prev === uid ? 'ALL' : uid))}
                    onSelectPriority={(prio) => setPriorityFilter((prev) => (prev === prio ? 'ALL' : prio))}
                />
            )}

            {/* Main Data Container */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Search & Actions Toolbar */}
                <div className="p-3 border-b border-slate-200/80 bg-slate-50/50 flex flex-col xl:flex-row justify-between xl:items-center gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        {/* Search Input */}
                        <div className="relative w-full sm:w-[240px]">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Tìm theo tên, mô tả, khách hàng..."
                                value={globalFilter}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                className="w-full h-[34px] pl-9 pr-8 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all shadow-2xs"
                            />
                            {globalFilter && (
                                <button
                                    onClick={() => setGlobalFilter('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>

                        {/* Quick Toggle: Việc của tôi */}
                        <button
                            type="button"
                            onClick={() => setAssigneeFilter((prev) => (prev === 'ME' ? 'ALL' : 'ME'))}
                            className={`h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-all cursor-pointer shadow-2xs ${
                                assigneeFilter === 'ME'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <UserCheck size={13} />
                            <span>Việc của tôi</span>
                        </button>

                        {/* Quick Filter: Nhân sự */}
                        <select
                            value={assigneeFilter}
                            onChange={(e) => setAssigneeFilter(e.target.value)}
                            className={`h-[34px] px-2.5 rounded-lg text-xs font-semibold border bg-white shadow-2xs focus:outline-none focus:border-indigo-600 max-w-full min-w-0 sm:max-w-[200px] ${
                                assigneeFilter !== 'ALL' ? 'border-indigo-400 text-indigo-700 bg-indigo-50/40' : 'border-slate-300 text-slate-700'
                            }`}
                            title="Lọc theo người phụ trách"
                        >
                            <option value="ALL">Tất cả nhân sự</option>
                            <option value="ME">Giao cho tôi</option>
                            <option value="UNASSIGNED">Chưa phân công</option>
                            {users.map((u: any) => (
                                <option key={u.id} value={u.id}>
                                    {u.name || u.email}
                                </option>
                            ))}
                        </select>

                        {/* Quick Filter: Mức độ ưu tiên */}
                        <select
                            value={priorityFilter}
                            onChange={(e) => setPriorityFilter(e.target.value)}
                            className={`h-[34px] px-2.5 rounded-lg text-xs font-semibold border bg-white shadow-2xs focus:outline-none focus:border-amber-600 max-w-full min-w-0 ${
                                priorityFilter !== 'ALL' ? 'border-amber-400 text-amber-800 bg-amber-50/40' : 'border-slate-300 text-slate-700'
                            }`}
                            title="Lọc theo mức độ ưu tiên"
                        >
                            <option value="ALL">Mọi mức độ</option>
                            <option value="URGENT">Khẩn cấp</option>
                            <option value="HIGH">Mức cao</option>
                            <option value="MEDIUM">Trung bình</option>
                            <option value="LOW">Mức thấp</option>
                        </select>

                        {/* Filter Dropdown (Nâng cao: Thời gian / Định kỳ / Đã hủy) */}
                        <div className="relative">
                            <button
                                onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
                                className="h-[34px] px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
                            >
                                <Filter size={13} className="text-slate-500" />
                                <span>
                                    {
                                        filterStatus === 'TODAY' ? 'Hôm nay' :
                                        filterStatus === 'UPCOMING' ? 'Sắp tới' :
                                        filterStatus === 'FUTURE' ? 'Việc tương lai' :
                                        filterStatus === 'PAUSED' ? 'Tạm ngưng' :
                                        filterStatus === 'CANCELLED' ? 'Đã hủy' :
                                        filterStatus === 'FOLLOWING' ? 'Tôi theo dõi' :
                                        filterStatus === 'RECURRING' ? 'Chu kỳ lặp' : 'Thêm lọc'
                                    }
                                </span>
                                <ChevronDown size={12} className="text-slate-400" />
                            </button>
                            {isFilterMenuOpen && (
                                <div className="absolute top-full left-0 mt-1 w-60 bg-white border border-slate-200 rounded-xl shadow-lg z-50 py-1.5 max-h-96 overflow-y-auto">
                                    <div
                                        onClick={() => { setFilterStatus('ALL'); setIsFilterMenuOpen(false); }}
                                        className={`px-3 py-2 text-xs cursor-pointer font-medium hover:bg-slate-50 flex items-center justify-between ${filterStatus === 'ALL' ? 'text-primary bg-emerald-50/50 font-bold' : 'text-slate-700'}`}
                                    >
                                        <span>Toàn bộ đang xử lý</span>
                                        {filterStatus === 'ALL' && <Check size={13} className="text-primary" />}
                                    </div>
                                    <div className="my-1 border-t border-slate-100" />
                                    <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Trạng Thái</div>
                                    {[
                                        { id: 'TODO', label: 'Cần làm' },
                                        { id: 'IN_PROGRESS', label: 'Đang làm' },
                                        { id: 'REVIEW', label: 'Chờ duyệt' },
                                        { id: 'DONE', label: 'Hoàn thành' },
                                        { id: 'PAUSED', label: 'Tạm ngưng' },
                                        { id: 'CANCELLED', label: 'Đã hủy' }
                                    ].map(item => (
                                        <div
                                            key={item.id}
                                            onClick={() => { setFilterStatus(item.id); setIsFilterMenuOpen(false); }}
                                            className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-50 flex items-center justify-between ${filterStatus === item.id ? 'text-primary bg-emerald-50/50 font-bold' : 'text-slate-700'}`}
                                        >
                                            <span>{item.label}</span>
                                            {filterStatus === item.id && <Check size={13} className="text-primary" />}
                                        </div>
                                    ))}
                                    <div className="my-1 border-t border-slate-100" />
                                    <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Thời Gian</div>
                                    {[
                                        { id: 'TODAY', label: 'Hôm nay' },
                                        { id: 'OVERDUE', label: 'Quá hạn' },
                                        { id: 'UPCOMING', label: 'Sắp tới' },
                                        { id: 'FUTURE', label: 'Toàn bộ việc tương lai' }
                                    ].map(item => (
                                        <div
                                            key={item.id}
                                            onClick={() => { setFilterStatus(item.id); setIsFilterMenuOpen(false); }}
                                            className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-50 flex items-center justify-between ${filterStatus === item.id ? 'text-primary bg-emerald-50/50 font-bold' : 'text-slate-700'}`}
                                        >
                                            <span>{item.label}</span>
                                            {filterStatus === item.id && <Check size={13} className="text-primary" />}
                                        </div>
                                    ))}
                                    <div className="my-1 border-t border-slate-100" />
                                    <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Người Thực Hiện</div>
                                    {[
                                        { id: 'ASSIGNED_ME', label: 'Giao cho tôi' },
                                        { id: 'FOLLOWING', label: 'Tôi theo dõi' },
                                        { id: 'UNASSIGNED', label: 'Chưa phân công' }
                                    ].map(item => (
                                        <div
                                            key={item.id}
                                            onClick={() => { setFilterStatus(item.id); setIsFilterMenuOpen(false); }}
                                            className={`px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-50 flex items-center justify-between ${filterStatus === item.id ? 'text-primary bg-emerald-50/50 font-bold' : 'text-slate-700'}`}
                                        >
                                            <span>{item.label}</span>
                                            {filterStatus === item.id && <Check size={13} className="text-primary" />}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Toggle Hiện Toàn Bộ Việc Trong Tương Lai */}
                        <button
                            type="button"
                            onClick={() => setShowAllFutureTasks(!showAllFutureTasks)}
                            className={`h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer shadow-2xs select-none ${
                                showAllFutureTasks
                                    ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 shadow-indigo-100'
                                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                            title="Hiển thị toàn bộ công việc có ngày bắt đầu xa (>10 ngày) hoặc toàn bộ chuỗi công việc định kỳ trong tương lai để cập nhật/chỉnh sửa"
                        >
                            <Clock size={13} className={showAllFutureTasks ? 'text-white' : 'text-indigo-600'} />
                            <span>Việc tương lai</span>
                            <span
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold transition-colors ${
                                    showAllFutureTasks
                                        ? 'bg-indigo-800 text-white'
                                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200/60'
                                }`}
                            >
                                {showAllFutureTasks ? 'BẬT' : `+${futureTaskCount}`}
                            </span>
                        </button>

                        {hasQuickFilters && (
                            <button
                                type="button"
                                onClick={() => {
                                    setFilterStatus('ALL');
                                    setAssigneeFilter('ALL');
                                    setPriorityFilter('ALL');
                                    setGlobalFilter('');
                                }}
                                className="h-[34px] px-2.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="Xóa toàn bộ bộ lọc đang chọn"
                            >
                                <X size={13} />
                                <span>Xóa lọc</span>
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        {/* View Switcher */}
                        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0">
                            <button
                                onClick={() => setViewMode('LIST')}
                                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                    viewMode === 'LIST'
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <List size={13} className="shrink-0" />
                                <span>Dạng Bảng</span>
                            </button>
                            <button
                                onClick={() => setViewMode('GANTT')}
                                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                    viewMode === 'GANTT'
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Clock size={13} className="shrink-0" />
                                <span>Gantt</span>
                            </button>
                        </div>

                        {/* Export CSV */}
                        <button
                            onClick={handleExportCSV}
                            className="h-[34px] px-3 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all whitespace-nowrap shrink-0"
                        >
                            <Download size={13} className="text-slate-500 shrink-0" />
                            <span>Xuất CSV</span>
                        </button>

                        <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs whitespace-nowrap shrink-0">
                            <span className="text-slate-900 font-bold">{filteredTasks.length}</span> việc
                        </span>
                    </div>
                </div>

                {viewMode === 'LIST' && (
                    <>
                        {/* Mobile Card View (< 768px) */}
                        <div className="md:hidden space-y-2.5 p-2.5 pb-2 bg-slate-50/40">
                            {paginatedItems.map((task: any) => {
                                const overdue = isOverdue(task.dueDate, task.status);
                                const isDueSoon = Boolean(
                                    task.dueDate &&
                                    new Date(task.dueDate).getTime() - new Date().getTime() < 86400000 &&
                                    task.status !== 'DONE' &&
                                    task.status !== 'CANCELLED'
                                );

                                let statusLabel = 'Cần làm';
                                let statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                                if (task.status === 'IN_PROGRESS') {
                                    statusLabel = 'Đang làm';
                                    statusBadge = 'bg-blue-50 text-blue-700 border border-blue-200';
                                } else if (task.status === 'REVIEW') {
                                    statusLabel = 'Chờ duyệt';
                                    statusBadge = 'bg-sky-50 text-sky-700 border border-sky-200';
                                } else if (task.status === 'PAUSED') {
                                    statusLabel = 'Tạm ngưng';
                                    statusBadge = 'bg-yellow-50 text-yellow-800 border border-yellow-200';
                                } else if (task.status === 'DONE') {
                                    statusLabel = 'Hoàn thành';
                                    statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                                } else if (task.status === 'CANCELLED') {
                                    statusLabel = 'Đã hủy';
                                    statusBadge = 'bg-slate-100 text-slate-500 border border-slate-200 line-through';
                                }
                                if (overdue) {
                                    statusLabel = `${statusLabel} (Quá hạn)`;
                                    statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                                }

                                let priorityLabel = 'Trung bình';
                                let priorityColor = 'text-blue-600';
                                if (task.priority === 'URGENT') {
                                    priorityLabel = 'Khẩn cấp';
                                    priorityColor = 'text-rose-600';
                                } else if (task.priority === 'HIGH') {
                                    priorityLabel = 'Cao';
                                    priorityColor = 'text-amber-600';
                                } else if (task.priority === 'LOW') {
                                    priorityLabel = 'Thấp';
                                    priorityColor = 'text-slate-500';
                                }

                                const relatedParts: string[] = [];
                                if (task.project?.name) relatedParts.push(`Dự án: ${task.project.name}`);
                                if (task.customer?.name) relatedParts.push(`KH: ${task.customer.name}`);
                                if (task.contract?.title) relatedParts.push(`HĐ: ${task.contract.title}`);
                                if (task.lead?.name) relatedParts.push(`Cơ hội: ${task.lead.name}`);
                                if (task.appendix?.title) relatedParts.push(`PL: ${task.appendix.title}`);
                                if (task.supplier?.name) relatedParts.push(`NCC: ${task.supplier.name}`);
                                if (task.salesInvoice?.code) relatedParts.push(`HĐ (Sales): ${task.salesInvoice.code}`);
                                if (task.salesOrder?.code) relatedParts.push(`Đơn: ${task.salesOrder.code}`);
                                if (task.salesEstimate?.code) relatedParts.push(`Báo giá: ${task.salesEstimate.code}`);
                                if (task.purchaseOrder?.code) relatedParts.push(`Đơn mua: ${task.purchaseOrder.code}`);
                                if (task.purchaseBill?.code) relatedParts.push(`HĐ mua: ${task.purchaseBill.code}`);
                                if (task.purchasePayment?.code) relatedParts.push(`Chi mua: ${task.purchasePayment.code}`);
                                if (task.expense) relatedParts.push(`Chi phí: ${task.expense.code || task.expense.description}`);
                                const relatedSubtitle = relatedParts.join(' • ');

                                const assigneeNames = task.assignees
                                    ?.map((a: any) => a.user?.name || a.user?.email)
                                    .filter(Boolean) || [];
                                const primaryAssignee = assigneeNames.length > 0
                                    ? (assigneeNames.length > 1 ? `${assigneeNames[0]} +${assigneeNames.length - 1}` : assigneeNames[0])
                                    : null;

                                const checklistTotal = task.checklists?.length || 0;
                                const checklistDone = checklistTotal > 0
                                    ? task.checklists.filter((c: any) => c.isCompleted).length
                                    : 0;
                                const commentCount = task._count?.comments ?? task.comments?.length ?? 0;

                                return (
                                    <div
                                        key={`m-${task.id}`}
                                        className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                            overdue ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setQuickViewTask(task);
                                                        setIsQuickViewOpen(true);
                                                    }}
                                                    className="font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full text-left"
                                                >
                                                    {overdue ? (
                                                        <AlertTriangle size={13} className="text-rose-500 shrink-0" />
                                                    ) : task.status === 'DONE' ? (
                                                        <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                                                    ) : (
                                                        <FileText size={13} className="text-slate-400 shrink-0" />
                                                    )}
                                                    <span className="truncate">{task.title}</span>
                                                </button>
                                                {relatedSubtitle ? (
                                                    <p className="text-xs font-medium text-slate-600 truncate mt-1">
                                                        {relatedSubtitle}
                                                    </p>
                                                ) : task.description ? (
                                                    <p className="text-xs font-medium text-slate-500 truncate mt-1">
                                                        {task.description}
                                                    </p>
                                                ) : (
                                                    <p className="text-xs font-medium text-slate-400 italic truncate mt-1">
                                                        Chưa liên kết
                                                    </p>
                                                )}
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                                {statusLabel}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                            <div className="min-w-0">
                                                <span className="text-slate-400 block">Ưu tiên</span>
                                                <span className={`font-bold block truncate ${priorityColor}`}>
                                                    {priorityLabel}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <span className="text-slate-400 block">Phụ trách</span>
                                                {primaryAssignee ? (
                                                    <span
                                                        className="font-semibold text-slate-800 block truncate"
                                                        title={assigneeNames.join(', ')}
                                                    >
                                                        {primaryAssignee}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400 italic block truncate">Chưa gán</span>
                                                )}
                                            </div>
                                            <div className="text-right min-w-0">
                                                <span className="text-slate-400 block">Hạn chót</span>
                                                <span
                                                    className={`font-mono font-bold block truncate ${
                                                        overdue
                                                            ? 'text-rose-600'
                                                            : isDueSoon
                                                              ? 'text-amber-600'
                                                              : task.dueDate
                                                                ? 'text-slate-900'
                                                                : 'text-slate-400'
                                                    }`}
                                                    suppressHydrationWarning
                                                >
                                                    {task.dueDate ? formatDate(new Date(task.dueDate)) : '-'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                            <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                                {task.startDate
                                                    ? formatDate(new Date(task.startDate))
                                                    : (task.createdAt ? formatDate(new Date(task.createdAt)) : '-')}
                                                {checklistTotal > 0 && (
                                                    <span className={checklistDone === checklistTotal ? 'text-emerald-600 font-semibold' : 'text-slate-500 font-medium'}>
                                                        {` • ${checklistDone}/${checklistTotal} mục`}
                                                    </span>
                                                )}
                                                {commentCount > 0 && (
                                                    <span className="text-slate-500">
                                                        {` • ${commentCount} BL`}
                                                    </span>
                                                )}
                                            </span>
                                            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                                {canEdit && task.status !== 'DONE' && task.status !== 'CANCELLED' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateStatus(task.id, 'DONE')}
                                                        className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                                    >
                                                        Hoàn thành
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setQuickViewTask(task);
                                                        setIsQuickViewOpen(true);
                                                    }}
                                                    className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                                >
                                                    Xem nhanh
                                                </button>
                                                <Link
                                                    href={`/tasks/${task.id}`}
                                                    className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold"
                                                >
                                                    Chi tiết
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                            {paginatedItems.length === 0 && (
                                <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                                    <FileSearch size={24} className="mx-auto text-slate-400 mb-2" />
                                    <p className="font-semibold text-slate-700 text-xs">
                                        {initialTasks.length === 0 ? 'Chưa có công việc nào' : 'Không tìm thấy công việc phù hợp'}
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="hidden md:block overflow-x-auto custom-scrollbar">
                            <table className="w-full min-w-[920px] text-left border-collapse">
                            <thead>
                                <tr className="border-b border-slate-200/90 bg-slate-100/70">
                                    <th onClick={() => handleSort('title')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            TÊN CÔNG VIỆC
                                            {sortField === 'title' ? (sortDirection === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />) : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('assignees')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[145px] whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            NGƯỜI PHỤ TRÁCH
                                            {sortField === 'assignees' ? (sortDirection === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />) : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('priority')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[88px] whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            MỨC ĐỘ
                                            {sortField === 'priority' ? (sortDirection === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />) : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('startDate')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[90px] whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            BẮT ĐẦU
                                            {sortField === 'startDate' ? (sortDirection === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />) : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('dueDate')} className="cursor-pointer select-none py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[90px] whitespace-nowrap hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            DEADLINE
                                            {sortField === 'dueDate' ? (sortDirection === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />) : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[135px] whitespace-nowrap">LIÊN QUAN</th>
                                    <th className="py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[112px] whitespace-nowrap">TÌNH TRẠNG</th>
                                    <th className="py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-center w-[90px] whitespace-nowrap">THỜI GIAN</th>
                                    <th className="py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[88px] whitespace-nowrap">TIẾN ĐỘ</th>
                                    <th className="py-2.5 px-2.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-right w-[82px] whitespace-nowrap">THAO TÁC</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedItems.map((task: any) => {
                                    const overdue = isOverdue(task.dueDate, task.status);
                                    const isDueSoon = task.dueDate && new Date(task.dueDate).getTime() - new Date().getTime() < 86400000 && task.status !== 'DONE' && task.status !== 'CANCELLED';

                                    return (
                                        <tr 
                                            key={task.id} 
                                            className={`transition-all border-b border-slate-100 last:border-0 group ${
                                                overdue 
                                                    ? 'animate-overdue-row border-l-4 border-l-rose-500 shadow-2xs' 
                                                    : 'hover:bg-slate-50/80'
                                            }`}
                                        >
                                            {/* Title */}
                                            <td className="py-2.5 px-2.5 align-middle">
                                                <div className="flex items-start gap-2">
                                                    <div className="min-w-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => { setQuickViewTask(task); setIsQuickViewOpen(true); }}
                                                            className={`font-semibold text-xs hover:text-primary text-left transition-colors block truncate max-w-[200px] xl:max-w-[240px] cursor-pointer ${
                                                                overdue ? 'text-rose-950 font-bold' : 'text-slate-900'
                                                            }`}
                                                            title="Xem nhanh công việc (Quick View)"
                                                        >
                                                            {task.title}
                                                        </button>
                                                        <div className="flex items-center gap-2 mt-0.5">
                                                            {overdue && (
                                                                <span className="animate-overdue-badge inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border border-rose-300">
                                                                    <AlertTriangle size={10} className="text-rose-600 animate-pulse" />
                                                                    QUÁ HẠN
                                                                </span>
                                                            )}
                                                            {task.contract && (
                                                                <span className="text-[11px] text-slate-500 truncate max-w-[200px]" title={task.contract.title}>
                                                                    HĐ: {task.contract.title}
                                                                </span>
                                                            )}
                                                            {task.customer && !task.contract && (
                                                                <span className="text-[11px] text-slate-500 truncate max-w-[200px]" title={task.customer.name}>
                                                                    KH: {task.customer.name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Assignees */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                {task.assignees && task.assignees.length > 0 ? (
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {task.assignees.slice(0, 2).map((a: any, idx: number) => (
                                                            <span
                                                                key={a.id || idx}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium max-w-[130px] truncate shadow-2xs"
                                                                title={a.user?.name || a.user?.email}
                                                            >
                                                                <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                                                                    {getInitials(a.user?.name || a.user?.email)}
                                                                </span>
                                                                <span className="truncate">{a.user?.name || a.user?.email}</span>
                                                            </span>
                                                        ))}
                                                        {task.assignees.length > 2 && (
                                                            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                                                +{task.assignees.length - 2}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 text-xs italic">Chưa gán</span>
                                                )}
                                            </td>

                                            {/* Priority */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                {task.priority === 'URGENT' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                                        Khẩn cấp
                                                    </span>
                                                )}
                                                {task.priority === 'HIGH' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
                                                        Cao
                                                    </span>
                                                )}
                                                {task.priority === 'MEDIUM' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                                                        Vừa
                                                    </span>
                                                )}
                                                {task.priority === 'LOW' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 shadow-2xs">
                                                        Thấp
                                                    </span>
                                                )}
                                            </td>

                                            {/* Start Date */}
                                            <td className="py-2.5 px-3.5 align-middle font-mono text-xs text-slate-600">
                                                {task.startDate ? formatDate(new Date(task.startDate)) : (task.createdAt ? formatDate(new Date(task.createdAt)) : '-')}
                                            </td>

                                            {/* Due Date */}
                                            <td className="py-2.5 px-3.5 align-middle font-mono text-xs">
                                                {task.dueDate ? (
                                                    <span className={
                                                        overdue 
                                                            ? 'inline-flex items-center gap-1 text-rose-700 font-extrabold bg-rose-100/90 px-2 py-0.5 rounded border border-rose-300 shadow-2xs' 
                                                            : (isDueSoon ? 'text-amber-600 font-semibold' : 'text-slate-700')
                                                    }>
                                                        {overdue && <Clock size={11} className="text-rose-600 animate-pulse shrink-0" />}
                                                        {formatDate(new Date(task.dueDate))}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300">-</span>
                                                )}
                                            </td>

                                            {/* Related Entity */}
                                            <td className="py-2.5 px-3.5 align-middle text-xs text-slate-600">
                                                <div className="flex flex-col gap-1 max-w-[160px]">
                                                    {task.leadId && task.lead && (
                                                        <Link href={`/leads/${task.leadId}`} className="text-slate-700 hover:text-primary truncate block font-medium">
                                                            Cơ hội: {task.lead.name}
                                                        </Link>
                                                    )}
                                                    {task.customerId && task.customer && (
                                                        <Link href={`/customers/${task.customerId}`} className="text-slate-700 hover:text-primary truncate block font-medium">
                                                            KH: {task.customer.name}
                                                        </Link>
                                                    )}
                                                    {task.contractId && task.contract && (
                                                        <Link href={`/contracts/${task.contractId}`} className="text-slate-700 hover:text-primary truncate block font-medium">
                                                            HĐ: {task.contract.title}
                                                        </Link>
                                                    )}
                                                    {task.appendixId && task.appendix && (
                                                        <Link href={`/contracts/appendices/${task.appendixId}`} className="text-primary hover:underline truncate block font-mono text-[11px] font-bold">
                                                            PL: {task.appendix.title}
                                                        </Link>
                                                    )}
                                                    {task.projectId && task.project && (
                                                        <Link href={`/projects/${task.projectId}`} className="text-primary hover:underline truncate block font-medium">
                                                            Dự án: {task.project.name}
                                                        </Link>
                                                    )}
                                                    {task.supplierId && task.supplier && (
                                                        <Link href={`/suppliers/${task.supplierId}`} className="text-slate-700 hover:underline truncate block text-[11px]">
                                                            NCC: {task.supplier.name}
                                                        </Link>
                                                    )}
                                                    {task.salesInvoiceId && task.salesInvoice && (
                                                        <Link href={`/sales/invoices/${task.salesInvoiceId}`} className="text-primary hover:underline truncate block font-mono text-[11px] font-bold">
                                                            HĐ (Sales): {task.salesInvoice.code}
                                                        </Link>
                                                    )}
                                                    {task.salesOrderId && task.salesOrder && (
                                                        <Link href={`/sales/orders/${task.salesOrderId}`} className="text-primary hover:underline truncate block font-mono text-[11px] font-bold">
                                                            Đơn: {task.salesOrder.code}
                                                        </Link>
                                                    )}
                                                    {task.salesEstimateId && task.salesEstimate && (
                                                        <Link href={`/sales/estimates/${task.salesEstimateId}`} className="text-primary hover:underline truncate block font-mono text-[11px] font-bold">
                                                            Báo giá: {task.salesEstimate.code}
                                                        </Link>
                                                    )}
                                                    {task.purchaseOrderId && task.purchaseOrder && (
                                                        <Link href={`/purchasing/orders/${task.purchaseOrderId}`} className="text-blue-600 hover:underline truncate block font-mono text-[11px] font-bold">
                                                            Đơn mua: {task.purchaseOrder.code}
                                                        </Link>
                                                    )}
                                                    {task.purchaseBillId && task.purchaseBill && (
                                                        <Link href={`/purchasing/bills/${task.purchaseBillId}`} className="text-blue-600 hover:underline truncate block font-mono text-[11px] font-bold">
                                                            HĐ mua: {task.purchaseBill.code}
                                                        </Link>
                                                    )}
                                                    {task.purchasePaymentId && task.purchasePayment && (
                                                        <Link href={`/purchasing/payments/${task.purchasePaymentId}`} className="text-blue-600 hover:underline truncate block font-mono text-[11px] font-bold">
                                                            Chi mua: {task.purchasePayment.code}
                                                        </Link>
                                                    )}
                                                    {task.expenseId && task.expense && (
                                                        <Link href="/sales/expenses" className="text-amber-600 hover:underline truncate block text-[11px] font-bold">
                                                            Chi phí: {task.expense.code || task.expense.description}
                                                        </Link>
                                                    )}
                                                    {!task.customerId && !task.contractId && !task.salesOrderId && !task.salesInvoiceId && !task.salesEstimateId && !task.purchaseOrderId && !task.purchaseBillId && !task.purchasePaymentId && !task.supplierId && !task.expenseId && !task.leadId && !task.appendixId && !task.projectId && (
                                                        <span className="text-slate-300">-</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Status */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                <select
                                                    value={task.status}
                                                    onChange={(e) => canEdit ? updateStatus(task.id, e.target.value) : null}
                                                    disabled={!canEdit}
                                                    className={`text-xs font-semibold px-2 py-1 rounded-md border shadow-2xs transition-all cursor-pointer focus:outline-none ${getStatusBadgeClass(task.status)}`}
                                                >
                                                    <option value="TODO">Cần Làm</option>
                                                    <option value="IN_PROGRESS">Đang Xử Lý</option>
                                                    <option value="REVIEW">Chờ Duyệt</option>
                                                    <option value="DONE">Hoàn Thành</option>
                                                    <option value="PAUSED">Tạm Ngưng</option>
                                                    <option value="CANCELLED">Đã Hủy</option>
                                                </select>
                                            </td>

                                            {/* Time Tracking */}
                                            <td className="py-2.5 px-3.5 align-middle text-center whitespace-nowrap">
                                                <TimerCell task={task} session={session} />
                                            </td>

                                            {/* Progress */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                {task.checklists && task.checklists.length > 0 ? (
                                                    <div className="flex flex-col gap-1 w-20">
                                                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden border border-slate-200/50">
                                                            <div
                                                                className={`h-full rounded-full transition-all ${
                                                                    task.checklists.filter((c: any) => c.isCompleted).length === task.checklists.length
                                                                        ? 'bg-emerald-500'
                                                                        : 'bg-primary'
                                                                }`}
                                                                style={{
                                                                    width: `${Math.round((task.checklists.filter((c: any) => c.isCompleted).length / task.checklists.length) * 100)}%`
                                                                }}
                                                            />
                                                        </div>
                                                        <span className="text-[10px] font-mono text-slate-500 font-semibold">
                                                            {task.checklists.filter((c: any) => c.isCompleted).length}/{task.checklists.length} ({Math.round((task.checklists.filter((c: any) => c.isCompleted).length / task.checklists.length) * 100)}%)
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-300 text-xs">-</span>
                                                )}
                                            </td>

                                            {/* Actions */}
                                            <td className="py-2.5 px-3.5 align-middle text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setQuickViewTask(task);
                                                            setIsQuickViewOpen(true);
                                                        }}
                                                        className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                                                        title="Xem nhanh (Quick View)"
                                                    >
                                                        <Eye size={14} />
                                                    </button>
                                                    <Link
                                                        href={`/tasks/${task.id}`}
                                                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                        title="Chi tiết công việc đầy đủ"
                                                    >
                                                        <ExternalLink size={14} />
                                                    </Link>
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => openEditModal(task)}
                                                            className="p-1 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors cursor-pointer"
                                                            title="Sửa"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDelete(task.id)}
                                                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                                            title="Xóa"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {sortedTasks.length === 0 && (
                                    <tr>
                                        <td colSpan={10} className="py-12 text-center text-slate-400">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                    <Search size={18} />
                                                </div>
                                                <p className="text-xs font-semibold text-slate-600">Không có công việc nào</p>
                                                <p className="text-[11px] text-slate-400">Không tìm thấy công việc phù hợp với bộ lọc hiện tại.</p>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </div>

                        {sortedTasks.length > 0 && (
                            <div className="p-3 border-t border-slate-200/80 bg-slate-50/50">
                                <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                            </div>
                        )}
                    </>
                )}

                {viewMode === 'GANTT' && (
                    <div className="p-5 bg-slate-50/50">
                        <div className="flex items-center gap-2 mb-3">
                            <Clock size={16} className="text-primary" />
                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Tiến Độ Dự Án (Gantt Chart)</h3>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
                            <GanttChart 
                                tasks={ganttTasks} 
                                viewMode="Day"
                                onTaskClick={(t) => openEditModal(filteredTasks.find((task: any) => task.id === t.id))}
                                onDateChange={async (t, start, end) => {
                                    if (!session?.user?.id) return;
                                    await updateTask(t.id, { startDate: new Date(start), dueDate: new Date(end) }, session.user.id);
                                    router.refresh();
                                }}
                            />
                        </div>
                        <p className="mt-2 text-[11px] text-slate-400">
                            * Kéo thả thanh timeline để thay đổi ngày bắt đầu/deadline. Nhấp đúp vào thanh để xem chi tiết.
                        </p>
                    </div>
                )}
            </div>

            {/* Create Task Modal */}
            <Modal isOpen={isCreateModalOpen} onClose={() => setCreateModalOpen(false)} title="Giao Việc Mới" maxWidth="640px">
                <div className="flex flex-col gap-3.5 pt-1 text-slate-800">
                    <div>
                        <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                            <span>Tên công việc <span className="text-rose-500 font-bold">*</span></span>
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            autoFocus
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 shadow-2xs"
                            placeholder="Nhập tên công việc cần giao..."
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Mô tả chi tiết
                        </label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 resize-y shadow-2xs leading-relaxed"
                            placeholder="Nhập mô tả chi tiết công việc..."
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người phụ trách
                            </label>
                            <UserMultiSelect
                                users={users}
                                selectedUserIds={selectedAssignees}
                                onChange={setSelectedAssignees}
                                placeholder="Chọn người phụ trách..."
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người theo dõi
                            </label>
                            <UserMultiSelect
                                users={availableUsersForAssign}
                                selectedUserIds={selectedObservers}
                                onChange={setSelectedObservers}
                                placeholder="Chọn người theo dõi..."
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Mức độ ưu tiên
                            </label>
                            <select
                                value={priority}
                                onChange={(e) => setPriority(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs cursor-pointer text-slate-700"
                            >
                                <option value="LOW">🟢 Thấp (Low)</option>
                                <option value="MEDIUM">🔵 Trung Bình (Medium)</option>
                                <option value="HIGH">🟠 Cao (High)</option>
                                <option value="URGENT">🔴 Khẩn Cấp (Urgent)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Ngày bắt đầu
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Deadline
                            </label>
                            <input
                                type="date"
                                value={dueDate}
                                onChange={(e) => setDueDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                    </div>

                    {/* Linked Entity Selector */}
                    <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3">
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Liên kết đối tượng liên quan (Hợp đồng, Báo giá, Dự án...)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <select
                                value={linkType}
                                onChange={(e) => {
                                    setLinkType(e.target.value);
                                    setSelectedLink(null);
                                    setSearchQuery('');
                                    setSearchResults([]);
                                }}
                                className="w-full h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none text-slate-700"
                            >
                                <option value="">-- Không liên kết --</option>
                                <option value="PROJECT">Dự Án</option>
                                <option value="LEAD">Cơ hội bán hàng</option>
                                <option value="CUSTOMER">Khách Hàng</option>
                                <option value="QUOTE">Báo Giá (Sales)</option>
                                <option value="SALES_ESTIMATE">Báo Giá (ERP)</option>
                                <option value="CONTRACT">Hợp Đồng</option>
                                <option value="APPENDIX">Phụ Lục Hợp Đồng</option>
                                <option value="SALES_ORDER">Đơn Đặt Hàng (Sales)</option>
                                <option value="SALES_INVOICE">Hóa Đơn Bán</option>
                                <option value="SALES_PAYMENT">Phiếu Thu</option>
                                <option value="HANDOVER">Biên Bản Bàn Giao</option>
                                <option value="PAYMENT_REQ">Đề Nghị Thanh Toán</option>
                                <option value="EXPENSE">Phiếu Chi (Sales)</option>
                                <option value="DISPATCH">Công Văn</option>
                                <option value="SUPPLIER">Nhà Cung Cấp</option>
                                <option value="PURCHASE_ORDER">Đơn Mua Hàng</option>
                                <option value="PURCHASE_BILL">Hóa Đơn Mua</option>
                                <option value="PURCHASE_PAYMENT">Phiếu Chi (Mua Hàng)</option>
                            </select>

                            {linkType && !selectedLink && (
                                <div className="relative">
                                    <input
                                        type="text"
                                        placeholder="Gõ để tìm kiếm..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full h-[36px] px-3 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                    />
                                    {searchResults.length > 0 && (
                                        <div className="absolute top-[calc(100%+4px)] left-0 right-0 bg-white border border-slate-200 rounded-lg shadow-lg z-50 max-h-[160px] overflow-y-auto">
                                            {searchResults.map((res) => (
                                                <div
                                                    key={res.id}
                                                    className="p-2 text-xs hover:bg-slate-100 cursor-pointer border-b border-slate-100 last:border-none"
                                                    onClick={() => {
                                                        setSelectedLink(res);
                                                        setSearchResults([]);
                                                        setSearchQuery('');
                                                    }}
                                                >
                                                    {res.name || res.title || res.code || res.description}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {selectedLink && (
                                <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold">
                                    <span className="truncate">{selectedLink.name || selectedLink.title || selectedLink.code || selectedLink.description}</span>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedLink(null)}
                                        className="text-rose-500 hover:text-rose-700 p-0.5"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Recurrence Section */}
                    <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 transition-all">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={isRecurring}
                                onChange={(e) => setIsRecurring(e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                            />
                            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                <span>Lặp lại định kỳ</span>
                                {isRecurring && (
                                    <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded-full">
                                        Đang bật
                                    </span>
                                )}
                            </span>
                        </label>

                        {isRecurring && (
                            <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-col gap-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                            Tần suất lặp
                                        </label>
                                        <select
                                            value={recurrenceFreq}
                                            onChange={(e) => setRecurrenceFreq(e.target.value)}
                                            className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                        >
                                            <option value="DAILY">Hàng ngày</option>
                                            <option value="MONTHLY">Hàng tháng</option>
                                            <option value="QUARTERLY">Mỗi 3 tháng (Quý)</option>
                                            <option value="BIANNUALLY">Mỗi 6 tháng (Nửa năm)</option>
                                            <option value="YEARLY">Hàng năm</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                            Số lần lặp thêm
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            value={recurrenceCount}
                                            onChange={(e) => setRecurrenceCount(parseInt(e.target.value) || 1)}
                                            className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                        />
                                    </div>
                                </div>

                                {previewDates.length > 0 && (
                                    <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                                        <div className="text-[11px] font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                                            <span>Lịch trình dự kiến:</span>
                                            <span className="text-[10px] text-emerald-600 font-mono font-semibold">{previewDates.length} mốc thời gian</span>
                                        </div>
                                        <div className="flex flex-col gap-1 max-h-[100px] overflow-y-auto pr-1 custom-scrollbar">
                                            {previewDates.map((d, index) => (
                                                <div
                                                    key={index}
                                                    className="flex items-center justify-between text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-100 text-slate-600"
                                                >
                                                    <span className={index === 0 ? 'font-bold text-emerald-700' : 'text-slate-600'}>
                                                        {index === 0 ? 'Lần 1 (Gốc):' : `Lần ${index + 1}:`}
                                                    </span>
                                                    <span className="font-mono font-medium">{formatDate(d)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-end gap-2.5 pt-2.5 border-t border-slate-200/80 mt-1">
                        <button
                            type="button"
                            onClick={() => setCreateModalOpen(false)}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="button"
                            onClick={handleCreate}
                            disabled={isSaving || !title.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                            {isSaving ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                                    <span>Đang tạo...</span>
                                </>
                            ) : (
                                <>
                                    <Plus size={14} strokeWidth={2.5} />
                                    <span>Tạo Công Việc</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Edit Task Modal */}
            <Modal isOpen={isEditModalOpen} onClose={() => setEditModalOpen(false)} title="Chỉnh Sửa Công Việc" maxWidth="640px">
                <div className="flex flex-col gap-3.5 pt-1 text-slate-800">
                    <div>
                        <label className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                            <span>Tên công việc <span className="text-rose-500 font-bold">*</span></span>
                        </label>
                        <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 shadow-2xs"
                            placeholder="Nhập tên công việc"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Mô tả chi tiết
                        </label>
                        <textarea
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            rows={3}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all placeholder:text-slate-400 resize-y shadow-2xs leading-relaxed"
                            placeholder="Nhập mô tả chi tiết..."
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người phụ trách
                            </label>
                            <UserMultiSelect
                                users={availableUsersForAssign}
                                selectedUserIds={editSelectedAssignees}
                                onChange={setEditSelectedAssignees}
                                placeholder="Chọn người phụ trách..."
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Người theo dõi
                            </label>
                            <UserMultiSelect
                                users={users}
                                selectedUserIds={editSelectedObservers}
                                onChange={setEditSelectedObservers}
                                placeholder="Chọn người theo dõi..."
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Mức độ ưu tiên
                            </label>
                            <select
                                value={editPriority}
                                onChange={(e) => setEditPriority(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs cursor-pointer text-slate-700"
                            >
                                <option value="LOW">🟢 Thấp (Low)</option>
                                <option value="MEDIUM">🔵 Trung Bình (Medium)</option>
                                <option value="HIGH">🟠 Cao (High)</option>
                                <option value="URGENT">🔴 Khẩn Cấp (Urgent)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Ngày bắt đầu
                            </label>
                            <input
                                type="date"
                                value={editStartDate}
                                onChange={(e) => setEditStartDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                Deadline
                            </label>
                            <input
                                type="date"
                                value={editDueDate}
                                onChange={(e) => setEditDueDate(e.target.value)}
                                className="w-full h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none transition-all shadow-2xs text-slate-700"
                            />
                        </div>
                    </div>

                    {/* Recurrence Settings for Edit */}
                    <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3 transition-all">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={editIsRecurring}
                                onChange={(e) => setEditIsRecurring(e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                            />
                            <span className="text-xs font-semibold text-slate-800">
                                Lặp lại định kỳ (Tự động sinh việc)
                            </span>
                        </label>

                        {editIsRecurring && (
                            <div className="mt-3 pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Ngày bắt đầu chu kỳ
                                    </label>
                                    <input
                                        type="date"
                                        value={editStartDate}
                                        onChange={(e) => setEditStartDate(e.target.value)}
                                        className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Tần suất lặp
                                    </label>
                                    <select
                                        value={editRecurrenceFreq}
                                        onChange={(e) => setEditRecurrenceFreq(e.target.value)}
                                        className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                    >
                                        <option value="DAILY">Hàng ngày</option>
                                        <option value="WEEKLY">Hàng tuần</option>
                                        <option value="MONTHLY">Hàng tháng</option>
                                        <option value="QUARTERLY">Hàng quý</option>
                                        <option value="BIANNUALLY">Nửa năm</option>
                                        <option value="YEARLY">Hàng năm</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Số việc tạo thêm
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="60"
                                        value={editRecurrenceCount}
                                        onChange={(e) => setEditRecurrenceCount(e.target.value)}
                                        className="w-full h-[34px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-end gap-2.5 pt-2.5 border-t border-slate-200/80 mt-1">
                        <button
                            type="button"
                            onClick={() => setEditModalOpen(false)}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveEdit}
                            disabled={isSaving || !editTitle.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                            {isSaving ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                                    <span>Đang lưu...</span>
                                </>
                            ) : (
                                <>
                                    <Check size={14} strokeWidth={2.5} />
                                    <span>Cập Nhật Công Việc</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Task Quick View Drawer */}
            <TaskQuickViewDrawer
                isOpen={isQuickViewOpen}
                onClose={() => setIsQuickViewOpen(false)}
                task={quickViewTask}
                onStatusChange={async (taskId, newStatus) => {
                    await updateStatus(taskId, newStatus);
                    setQuickViewTask((prev: any) => prev ? { ...prev, status: newStatus } : null);
                }}
                onEdit={(t) => {
                    openEditModal(t);
                }}
            />
        </div>
    );
}
