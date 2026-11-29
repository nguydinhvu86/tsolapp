'use client';

import React, { useState, useMemo } from 'react';
import { Briefcase, Calendar, CheckCircle2, Clock, Search, ChevronDown, ChevronUp, Flag } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';

export interface PortalProjectItem {
    id: string;
    code: string;
    name: string;
    description: string | null;
    type: string;
    status: string;
    priority: string;
    startDate: string | null;
    dueDate: string | null;
    estimatedValue: number;
    progress: number;
    milestones: {
        id: string;
        name: string;
        description: string | null;
        dueDate: string | null;
        status: string;
    }[];
}

const STATUS_META: Record<string, { label: string; color: string }> = {
    PLANNING: { label: 'Lập kế hoạch', color: 'bg-slate-100 text-slate-700' },
    RUNNING: { label: 'Đang triển khai', color: 'bg-blue-100 text-blue-700' },
    ON_HOLD: { label: 'Tạm dừng', color: 'bg-amber-100 text-amber-800' },
    DONE: { label: 'Hoàn thành', color: 'bg-emerald-100 text-emerald-700' },
    CANCELLED: { label: 'Đã hủy', color: 'bg-rose-100 text-rose-700' },
};

export default function ProjectsClient({ initialProjects }: { initialProjects: PortalProjectItem[] }) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [expandedId, setExpandedId] = useState<string | null>(initialProjects[0]?.id || null);

    const filtered = useMemo(() => {
        return initialProjects.filter((p) => {
            if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
            if (search.trim()) {
                const q = search.toLowerCase().trim();
                if (!p.name.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q)) return false;
            }
            return true;
        });
    }, [initialProjects, statusFilter, search]);

    const pagination = usePortalPagination(filtered, 10);

    const runningCount = initialProjects.filter((p) => p.status === 'RUNNING').length;
    const doneCount = initialProjects.filter((p) => p.status === 'DONE').length;
    const totalMilestones = initialProjects.reduce((s, p) => s + p.milestones.length, 0);

    return (
        <div className="space-y-6 pb-8">
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center shadow-sm">
                    <Briefcase size={22} />
                </div>
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Dự Án Triển Khai</h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Theo dõi tiến độ thực hiện, các mốc bàn giao nghiệm thu (Milestones) của dự án.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Tổng dự án</p>
                    <p className="text-2xl font-black font-mono text-slate-900 mt-1">{initialProjects.length}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold uppercase text-blue-600">Đang triển khai</p>
                    <p className="text-2xl font-black font-mono text-blue-700 mt-1">{runningCount}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold uppercase text-emerald-600">Đã hoàn thành</p>
                    <p className="text-2xl font-black font-mono text-emerald-700 mt-1">{doneCount}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Mốc bàn giao</p>
                    <p className="text-2xl font-black font-mono text-slate-900 mt-1">{totalMilestones}</p>
                </div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); pagination.resetPage(); }}
                        placeholder="Tìm theo mã hoặc tên dự án..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
                    />
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                    {[
                        { id: 'ALL', label: 'Tất cả' },
                        { id: 'RUNNING', label: 'Đang triển khai' },
                        { id: 'PLANNING', label: 'Lập kế hoạch' },
                        { id: 'DONE', label: 'Hoàn thành' },
                    ].map((st) => (
                        <button
                            key={st.id}
                            type="button"
                            onClick={() => { setStatusFilter(st.id); pagination.resetPage(); }}
                            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                                statusFilter === st.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            {st.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {pagination.paginatedItems.length === 0 ? (
                    <div className="py-16 text-center space-y-2">
                        <Briefcase className="w-10 h-10 text-slate-300 mx-auto" />
                        <p className="text-sm font-semibold text-slate-600">Chưa có dự án triển khai nào.</p>
                        <p className="text-xs text-slate-400">Khi có dự án mới, tiến độ và mốc bàn giao sẽ hiển thị tại đây.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {pagination.paginatedItems.map((project) => {
                            const meta = STATUS_META[project.status] || { label: project.status, color: 'bg-slate-100 text-slate-700' };
                            const isOpen = expandedId === project.id;
                            return (
                                <div key={project.id} className="p-5 hover:bg-slate-50/40 transition-colors">
                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                        <div className="space-y-1.5 flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                                    {project.code}
                                                </span>
                                                <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${meta.color}`}>
                                                    {meta.label}
                                                </span>
                                                {project.dueDate && (
                                                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                                                        <Calendar size={12} />
                                                        Hạn: {new Date(project.dueDate).toLocaleDateString('vi-VN')}
                                                    </span>
                                                )}
                                            </div>
                                            <h3 className="text-base font-bold text-slate-900">{project.name}</h3>
                                            {project.description && (
                                                <p className="text-xs text-slate-500 line-clamp-2">{project.description}</p>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-5 shrink-0">
                                            <div className="w-36">
                                                <div className="flex items-center justify-between text-xs mb-1">
                                                    <span className="text-slate-500 font-medium">Tiến độ</span>
                                                    <strong className="font-mono text-emerald-700">{project.progress}%</strong>
                                                </div>
                                                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full bg-emerald-500 transition-all"
                                                        style={{ width: `${project.progress}%` }}
                                                    />
                                                </div>
                                            </div>

                                            {project.estimatedValue > 0 && (
                                                <div className="text-right hidden sm:block">
                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Giá trị</span>
                                                    <span className="text-xs font-bold font-mono text-slate-800">
                                                        {formatCurrency(project.estimatedValue)}
                                                    </span>
                                                </div>
                                            )}

                                            <button
                                                type="button"
                                                onClick={() => setExpandedId(isOpen ? null : project.id)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                                            >
                                                <span>Mốc ({project.milestones.length})</span>
                                                {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                            </button>
                                        </div>
                                    </div>

                                    {isOpen && (
                                        <div className="mt-4 pt-4 border-t border-slate-100">
                                            {project.milestones.length === 0 ? (
                                                <p className="text-xs text-slate-400 italic">Chưa có mốc bàn giao chi tiết.</p>
                                            ) : (
                                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                    {project.milestones.map((m) => {
                                                        const achieved = m.status === 'ACHIEVED';
                                                        return (
                                                            <div
                                                                key={m.id}
                                                                className={`p-3 rounded-xl border text-xs ${
                                                                    achieved
                                                                        ? 'bg-emerald-50/50 border-emerald-200'
                                                                        : 'bg-slate-50 border-slate-200'
                                                                }`}
                                                            >
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                                                        {achieved ? (
                                                                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                                                        ) : (
                                                                            <Flag size={13} className="text-slate-400 shrink-0" />
                                                                        )}
                                                                        {m.name}
                                                                    </span>
                                                                    <span
                                                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                                                            achieved
                                                                                ? 'bg-emerald-100 text-emerald-700'
                                                                                : 'bg-slate-200 text-slate-600'
                                                                        }`}
                                                                    >
                                                                        {achieved ? 'Đạt mốc' : 'Đang chờ'}
                                                                    </span>
                                                                </div>
                                                                {m.description && (
                                                                    <p className="text-[11px] text-slate-500 mt-1">{m.description}</p>
                                                                )}
                                                                {m.dueDate && (
                                                                    <p className="text-[10px] font-mono text-slate-400 mt-1.5 flex items-center gap-1">
                                                                        <Clock size={11} />
                                                                        Dự kiến: {new Date(m.dueDate).toLocaleDateString('vi-VN')}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}

                <PortalPagination
                    page={pagination.page}
                    totalPages={pagination.totalPages}
                    pageSize={pagination.pageSize}
                    totalItems={pagination.totalItems}
                    startIndex={pagination.startIndex}
                    endIndex={pagination.endIndex}
                    onPageChange={pagination.setPage}
                    onPageSizeChange={pagination.setPageSize}
                    itemLabel="dự án"
                />
            </div>
        </div>
    );
}
