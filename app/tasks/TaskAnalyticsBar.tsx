'use client';

import React, { useState, useMemo } from 'react';
import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
} from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import {
    AlertTriangle,
    Users,
    Layers,
    Zap,
    CheckCircle2,
    Filter,
} from 'lucide-react';

export function isTaskOverdueByDay(dueDate: Date | string | null | undefined, status: string): boolean {
    if (!dueDate || status === 'DONE' || status === 'CANCELLED') return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    return due.getTime() < today.getTime();
}

interface TaskAnalyticsBarProps {
    tasks: any[];
    activeStatusFilter?: string;
    activeAssigneeId?: string;
    activePriorityFilter?: string;
    onSelectStatus?: (status: string) => void;
    onSelectAssignee?: (userId: string) => void;
    onSelectPriority?: (priority: string) => void;
}

export function TaskAnalyticsBar({
    tasks = [],
    activeStatusFilter,
    activeAssigneeId,
    activePriorityFilter,
    onSelectStatus,
    onSelectAssignee,
    onSelectPriority,
}: TaskAnalyticsBarProps) {
    const [statusScope, setStatusScope] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
    const [workloadScope, setWorkloadScope] = useState<'ACTIVE' | 'ALL'>('ACTIVE');

    const metrics = useMemo(() => {
        let todoCount = 0;
        let inProgressCount = 0;
        let reviewCount = 0;
        let doneCount = 0;
        let overdueCount = 0;
        let pausedCount = 0;
        let cancelledCount = 0;
        let totalActive = 0;

        const activePriorityCounts: Record<string, number> = {
            URGENT: 0,
            HIGH: 0,
            MEDIUM: 0,
            LOW: 0,
        };

        const assigneeMap = new Map<
            string,
            {
                id: string;
                name: string;
                total: number;
                done: number;
                active: number;
                inProgress: number;
                todo: number;
                overdue: number;
            }
        >();

        tasks.forEach((t: any) => {
            const st = t.status || 'TODO';
            if (st === 'TODO') todoCount++;
            else if (st === 'IN_PROGRESS') inProgressCount++;
            else if (st === 'REVIEW') reviewCount++;
            else if (st === 'DONE') doneCount++;
            else if (st === 'PAUSED') pausedCount++;
            else if (st === 'CANCELLED') cancelledCount++;
            else todoCount++;

            const isActive = st !== 'DONE' && st !== 'CANCELLED';
            const overdue = isTaskOverdueByDay(t.dueDate, st);

            if (isActive) {
                totalActive++;
                const p = t.priority || 'MEDIUM';
                if (activePriorityCounts[p] !== undefined) {
                    activePriorityCounts[p]++;
                }
            }
            if (overdue) overdueCount++;

            if (t.assignees && t.assignees.length > 0) {
                t.assignees.forEach((a: any) => {
                    const u = a.user;
                    if (u && u.id) {
                        if (!assigneeMap.has(u.id)) {
                            assigneeMap.set(u.id, {
                                id: u.id,
                                name: u.name || u.email || 'Thành viên',
                                total: 0,
                                done: 0,
                                active: 0,
                                inProgress: 0,
                                todo: 0,
                                overdue: 0,
                            });
                        }
                        const entry = assigneeMap.get(u.id)!;
                        entry.total++;
                        if (st === 'DONE') {
                            entry.done++;
                        } else if (st !== 'CANCELLED') {
                            entry.active++;
                            if (overdue) {
                                entry.overdue++;
                            } else if (st === 'IN_PROGRESS' || st === 'REVIEW') {
                                entry.inProgress++;
                            } else {
                                entry.todo++;
                            }
                        }
                    }
                });
            }
        });

        const totalTasks = tasks.length;
        const effectiveTotal = Math.max(0, totalTasks - cancelledCount);
        const completionRate = effectiveTotal > 0 ? (doneCount / effectiveTotal) * 100 : 0;

        // Status Donut items based on selected scope
        const activeDonutItems = [
            { id: 'TODO', name: 'Cần làm', value: todoCount, color: '#f59e0b' },
            { id: 'IN_PROGRESS', name: 'Đang làm', value: inProgressCount, color: '#3b82f6' },
            { id: 'REVIEW', name: 'Chờ duyệt', value: reviewCount, color: '#0ea5e9' },
            { id: 'PAUSED', name: 'Tạm ngưng', value: pausedCount, color: '#8b5cf6' },
        ].filter((d) => d.value > 0);

        const allDonutItems = [
            { id: 'DONE', name: 'Hoàn thành', value: doneCount, color: '#10b981' },
            { id: 'TODO', name: 'Cần làm', value: todoCount, color: '#f59e0b' },
            { id: 'IN_PROGRESS', name: 'Đang làm', value: inProgressCount, color: '#3b82f6' },
            { id: 'REVIEW', name: 'Chờ duyệt', value: reviewCount, color: '#0ea5e9' },
            { id: 'PAUSED', name: 'Tạm ngưng', value: pausedCount, color: '#8b5cf6' },
            { id: 'CANCELLED', name: 'Đã hủy', value: cancelledCount, color: '#94a3b8' },
        ].filter((d) => d.value > 0);

        // Assignee workload ranked by active or total
        const allAssignees = Array.from(assigneeMap.values());
        const rankedAssignees = [...allAssignees]
            .sort((a, b) =>
                workloadScope === 'ACTIVE'
                    ? b.active - a.active || b.overdue - a.overdue || b.total - a.total
                    : b.total - a.total
            )
            .filter((a) => (workloadScope === 'ACTIVE' ? a.active > 0 : a.total > 0))
            .slice(0, 6)
            .map((a) => ({
                ...a,
                shortName: a.name.length > 18 ? a.name.slice(0, 17) + '…' : a.name,
            }));

        const priorityBars = [
            { id: 'URGENT', label: 'Khẩn cấp', count: activePriorityCounts.URGENT, barColor: 'bg-rose-500', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
            { id: 'HIGH', label: 'Cao', count: activePriorityCounts.HIGH, barColor: 'bg-amber-500', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
            { id: 'MEDIUM', label: 'Trung bình', count: activePriorityCounts.MEDIUM, barColor: 'bg-blue-500', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
            { id: 'LOW', label: 'Thấp', count: activePriorityCounts.LOW, barColor: 'bg-slate-400', badgeClass: 'bg-slate-100 text-slate-600 border-slate-200' },
        ];

        return {
            totalTasks,
            totalActive,
            doneCount,
            overdueCount,
            completionRate,
            activeDonutItems,
            allDonutItems,
            rankedAssignees,
            priorityBars,
        };
    }, [tasks, workloadScope]);

    const donutData = statusScope === 'ACTIVE' ? metrics.activeDonutItems : metrics.allDonutItems;
    const donutTotal = statusScope === 'ACTIVE' ? metrics.totalActive : metrics.totalTasks;

    return (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3.5 animate-in fade-in duration-200">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* PANEL 1: Cơ Cấu Trạng Thái (4 Cols) */}
                <div className="lg:col-span-4 bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Layers size={14} className="text-emerald-600 shrink-0" />
                            <span>Cơ Cấu Trạng Thái</span>
                        </span>
                        <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200 text-[10.5px] font-bold">
                            <button
                                type="button"
                                onClick={() => setStatusScope('ACTIVE')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    statusScope === 'ACTIVE'
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Đang mở ({metrics.totalActive})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusScope('ALL')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    statusScope === 'ALL'
                                        ? 'bg-slate-800 text-white'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Tất cả ({metrics.totalTasks})
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2.5">
                        {/* Compact Donut */}
                        <div className="relative w-[132px] h-[132px] shrink-0">
                            {donutData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={donutData}
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius="64%"
                                            outerRadius="90%"
                                            paddingAngle={donutData.length > 1 ? 2 : 0}
                                            dataKey="value"
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {donutData.map((entry) => (
                                                <Cell
                                                    key={entry.id}
                                                    fill={entry.color}
                                                    className={onSelectStatus ? 'cursor-pointer' : ''}
                                                    onClick={() => onSelectStatus?.(entry.id)}
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: '#ffffff',
                                                borderRadius: '8px',
                                                border: '1px solid #e2e8f0',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                padding: '6px 10px',
                                            }}
                                            formatter={(val: any, _n: any, item: any) => [
                                                `${val} việc`,
                                                item.payload.name,
                                            ]}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="w-full h-full rounded-full border-8 border-slate-200 flex items-center justify-center text-[11px] text-slate-400">
                                    Trống
                                </div>
                            )}
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                                    {statusScope === 'ACTIVE' ? 'Đang mở' : 'Hoàn tất'}
                                </span>
                                <span className="text-base font-black text-slate-900 font-mono leading-tight">
                                    {statusScope === 'ACTIVE'
                                        ? metrics.totalActive
                                        : `${metrics.completionRate.toFixed(0)}%`}
                                </span>
                            </div>
                        </div>

                        {/* Interactive Legend List */}
                        <div className="flex-1 space-y-1 min-w-0">
                            {donutData.map((item) => {
                                const share = donutTotal > 0 ? Math.round((item.value / donutTotal) * 100) : 0;
                                const isSelected = activeStatusFilter === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => onSelectStatus?.(isSelected ? 'ALL' : item.id)}
                                        className={`w-full px-2 py-1 rounded-lg border flex items-center justify-between text-xs transition-all cursor-pointer ${
                                            isSelected
                                                ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
                                                : 'bg-white border-slate-200/70 hover:border-slate-300'
                                        }`}
                                        title={`Bấm để lọc công việc "${item.name}"`}
                                    >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                            <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{ backgroundColor: item.color }}
                                            />
                                            <span className="text-[11px] font-semibold text-slate-700 truncate">
                                                {item.name}
                                            </span>
                                        </span>
                                        <span className="font-mono text-[11px] font-bold text-slate-900 shrink-0 ml-1">
                                            {item.value}{' '}
                                            <span className="text-[10px] font-normal text-slate-400">({share}%)</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* PANEL 2: Khối Lượng Công Việc Theo Nhân Sự (5 Cols) */}
                <div className="lg:col-span-5 bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Users size={14} className="text-indigo-600 shrink-0" />
                            <span>Phân Bổ Nhân Sự (Top 6)</span>
                        </span>
                        <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200 text-[10.5px] font-bold">
                            <button
                                type="button"
                                onClick={() => setWorkloadScope('ACTIVE')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    workloadScope === 'ACTIVE'
                                        ? 'bg-indigo-600 text-white'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Đang gánh
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkloadScope('ALL')}
                                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    workloadScope === 'ALL'
                                        ? 'bg-slate-800 text-white'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Tổng lịch sử
                            </button>
                        </div>
                    </div>

                    {metrics.rankedAssignees.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
                            {workloadScope === 'ACTIVE'
                                ? 'Không còn nhân sự nào đang giữ việc chưa hoàn thành.'
                                : 'Chưa có dữ liệu phân công nhân sự.'}
                        </div>
                    ) : (
                        <div className="pt-2 space-y-1.5">
                            <div className="w-full h-[155px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        layout="vertical"
                                        data={metrics.rankedAssignees}
                                        margin={{ top: 2, right: 18, left: 4, bottom: 0 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                                        <XAxis
                                            type="number"
                                            allowDecimals={false}
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#64748b', fontSize: 10 }}
                                        />
                                        <YAxis
                                            type="category"
                                            dataKey="shortName"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: '#1e293b', fontSize: 11, fontWeight: 600 }}
                                            width={118}
                                        />
                                        <Tooltip
                                            cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
                                            contentStyle={{
                                                backgroundColor: '#ffffff',
                                                borderRadius: '8px',
                                                border: '1px solid #e2e8f0',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                padding: '6px 10px',
                                            }}
                                            labelFormatter={(_, items) => items?.[0]?.payload?.name || ''}
                                            formatter={(val: any, name: any) => {
                                                const labelMap: Record<string, string> = {
                                                    inProgress: 'Đang làm / Chờ duyệt',
                                                    todo: 'Cần làm',
                                                    overdue: 'Quá hạn',
                                                    done: 'Đã hoàn thành',
                                                    active: 'Đang xử lý',
                                                };
                                                return [`${val} việc`, labelMap[name] || name];
                                            }}
                                        />
                                        {workloadScope === 'ACTIVE' ? (
                                            <>
                                                <Bar
                                                    dataKey="inProgress"
                                                    stackId="a"
                                                    fill="#3b82f6"
                                                    maxBarSize={16}
                                                    className={onSelectAssignee ? 'cursor-pointer' : ''}
                                                    onClick={(entry: any) => entry?.id && onSelectAssignee?.(entry.id)}
                                                />
                                                <Bar
                                                    dataKey="todo"
                                                    stackId="a"
                                                    fill="#f59e0b"
                                                    maxBarSize={16}
                                                    className={onSelectAssignee ? 'cursor-pointer' : ''}
                                                    onClick={(entry: any) => entry?.id && onSelectAssignee?.(entry.id)}
                                                />
                                                <Bar
                                                    dataKey="overdue"
                                                    stackId="a"
                                                    fill="#ef4444"
                                                    radius={[0, 4, 4, 0]}
                                                    maxBarSize={16}
                                                    className={onSelectAssignee ? 'cursor-pointer' : ''}
                                                    onClick={(entry: any) => entry?.id && onSelectAssignee?.(entry.id)}
                                                />
                                            </>
                                        ) : (
                                            <>
                                                <Bar
                                                    dataKey="done"
                                                    stackId="b"
                                                    fill="#10b981"
                                                    maxBarSize={16}
                                                    className={onSelectAssignee ? 'cursor-pointer' : ''}
                                                    onClick={(entry: any) => entry?.id && onSelectAssignee?.(entry.id)}
                                                />
                                                <Bar
                                                    dataKey="active"
                                                    stackId="b"
                                                    fill="#6366f1"
                                                    radius={[0, 4, 4, 0]}
                                                    maxBarSize={16}
                                                    className={onSelectAssignee ? 'cursor-pointer' : ''}
                                                    onClick={(entry: any) => entry?.id && onSelectAssignee?.(entry.id)}
                                                />
                                            </>
                                        )}
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            {/* Compact legend + click hint */}
                            <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-200/60 flex-wrap gap-1">
                                <div className="flex items-center gap-2.5">
                                    {workloadScope === 'ACTIVE' ? (
                                        <>
                                            <span className="inline-flex items-center gap-1">
                                                <span className="w-2 h-2 rounded-xs bg-blue-500" /> Đang làm
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <span className="w-2 h-2 rounded-xs bg-amber-500" /> Cần làm
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <span className="w-2 h-2 rounded-xs bg-rose-500" /> Quá hạn
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <span className="inline-flex items-center gap-1">
                                                <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Hoàn thành
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <span className="w-2 h-2 rounded-xs bg-indigo-500" /> Đang xử lý
                                            </span>
                                        </>
                                    )}
                                </div>
                                {onSelectAssignee && (
                                    <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                                        <Filter size={10} /> Click cột để lọc theo nhân sự
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* PANEL 3: Mức Độ Ưu Tiên (Việc đang mở) + Tóm tắt sức khỏe (3 Cols) */}
                <div className="lg:col-span-3 bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Zap size={14} className="text-amber-500 shrink-0" />
                            <span>Ưu Tiên (Đang Mở)</span>
                        </span>
                        <span className="text-[10.5px] font-mono font-bold text-slate-500">
                            {metrics.totalActive} việc
                        </span>
                    </div>

                    <div className="space-y-2 py-2 flex-1 flex flex-col justify-center">
                        {metrics.priorityBars.map((p) => {
                            const pct = metrics.totalActive > 0 ? Math.round((p.count / metrics.totalActive) * 100) : 0;
                            const isSelected = activePriorityFilter === p.id;
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => onSelectPriority?.(isSelected ? 'ALL' : p.id)}
                                    className={`w-full text-left p-1.5 rounded-lg border transition-all cursor-pointer ${
                                        isSelected
                                            ? 'bg-amber-50/80 border-amber-400 shadow-2xs'
                                            : 'bg-white border-slate-200/70 hover:border-slate-300'
                                    }`}
                                    title={`Lọc công việc ưu tiên "${p.label}"`}
                                >
                                    <div className="flex items-center justify-between text-[11px] mb-1">
                                        <span className="font-semibold text-slate-700">{p.label}</span>
                                        <span className="font-mono font-bold text-slate-900">
                                            {p.count}{' '}
                                            <span className="text-[10px] font-normal text-slate-400">({pct}%)</span>
                                        </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all ${p.barColor}`}
                                            style={{ width: `${Math.min(100, pct)}%` }}
                                        />
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 size={12} /> {metrics.completionRate.toFixed(1)}% xong
                        </span>
                        {metrics.overdueCount > 0 ? (
                            <button
                                type="button"
                                onClick={() => onSelectStatus?.('OVERDUE')}
                                className="inline-flex items-center gap-1 text-rose-600 font-bold hover:underline cursor-pointer"
                            >
                                <AlertTriangle size={12} /> {metrics.overdueCount} quá hạn
                            </button>
                        ) : (
                            <span className="text-slate-400 font-medium">Không có quá hạn</span>
                        )}
                    </div>
                </div>
            </div>

            {activeAssigneeId && activeAssigneeId !== 'ALL' && (
                <div className="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
                    <span>
                        Đang lọc theo nhân sự từ biểu đồ:{' '}
                        <strong>
                            {metrics.rankedAssignees.find((a) => a.id === activeAssigneeId)?.name || 'Đã chọn'}
                        </strong>
                    </span>
                    <button
                        type="button"
                        onClick={() => onSelectAssignee?.('ALL')}
                        className="font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                        Bỏ lọc nhân sự
                    </button>
                </div>
            )}
        </div>
    );
}
