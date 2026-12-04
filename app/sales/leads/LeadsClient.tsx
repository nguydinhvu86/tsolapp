'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
    Plus, Search, LayoutGrid, List, Calendar, Phone, FileText, FileSearch, CheckCircle2, 
    Trash2, ChevronUp, ChevronDown, Edit2, Eye, X, ArrowUpDown, Target, 
    User, DollarSign, Clock, Sparkles, AlertCircle, Filter, ArrowRight,
    Building2, Mail, Users, RefreshCw, BarChart3
} from 'lucide-react';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { updateLeadStatus, recalculateAllLeadScoresAction } from './actions';
import { LeadAnalyticsBar } from './LeadAnalyticsBar';
import { SalesStatusStrip } from '../components/SalesStatusStrip';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { useToast } from '@/app/components/providers/ToastProvider';
import { CreateLeadModal } from './CreateLeadModal';
import { forceUnlockScroll } from '@/lib/utils/scrollLock';

function getInitials(name: string) {
    if (!name) return 'U';
    const clean = name.trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function LeadsClient({ 
    leads, 
    customers, 
    users, 
    isAdminOrManager,
    sources = [],
    currentUserId,
    initialAction,
    initialCustomerId
}: { 
    leads: any[], 
    customers: any[], 
    users: any[], 
    isAdminOrManager?: boolean,
    sources?: string[],
    currentUserId?: string,
    initialAction?: string,
    initialCustomerId?: string
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const toast = useToast();

    // Create Modal State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(initialAction === 'new');
    const [createModalCustomerId, setCreateModalCustomerId] = useState<string | undefined>(initialCustomerId);
    const [createModalInitialStatus, setCreateModalInitialStatus] = useState<string>('NEW');

    const cleanUrlActionParams = () => {
        if (typeof window === 'undefined') return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('action') || url.searchParams.has('customerId')) {
                url.searchParams.delete('action');
                url.searchParams.delete('customerId');
                const newSearch = url.searchParams.toString();
                window.history.replaceState({}, '', url.pathname + (newSearch ? '?' + newSearch : ''));
            }
        } catch (e) {
            console.error('Failed to clean URL params:', e);
        }
    };

    // Strip ?action=new immediately on mount so browser reload (F5) doesn't re-trigger modal
    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new') {
                setIsCreateModalOpen(true);
                if (params.get('customerId')) {
                    setCreateModalCustomerId(params.get('customerId') || undefined);
                }
                cleanUrlActionParams();
            }
        }
    }, []);

    const handleOpenCreateModal = (status = 'NEW', customerId?: string) => {
        setCreateModalInitialStatus(status);
        if (customerId) setCreateModalCustomerId(customerId);
        setIsCreateModalOpen(true);
    };

    const handleCloseCreateModal = () => {
        setIsCreateModalOpen(false);
        cleanUrlActionParams();
        forceUnlockScroll();
    };

    const STATUSES = useMemo(() => [
        { 
            id: 'NEW', 
            label: t('leads.statusNew'), 
            badgeClass: 'bg-blue-50 text-blue-700 border-blue-200', 
            headerBg: 'bg-blue-50/80 border-b-blue-200 text-blue-800',
            dotColor: 'bg-blue-500',
            accentColor: '#3b82f6',
            colBg: 'bg-slate-50/50'
        },
        { 
            id: 'CONTACTED', 
            label: t('leads.statusContacted'), 
            badgeClass: 'bg-sky-50 text-sky-700 border-sky-200', 
            headerBg: 'bg-sky-50/80 border-b-sky-200 text-sky-800',
            dotColor: 'bg-sky-500',
            accentColor: '#0ea5e9',
            colBg: 'bg-slate-50/50'
        },
        { 
            id: 'QUALIFIED', 
            label: t('leads.statusQualified'), 
            badgeClass: 'bg-amber-50 text-amber-700 border-amber-200', 
            headerBg: 'bg-amber-50/80 border-b-amber-200 text-amber-800',
            dotColor: 'bg-amber-500',
            accentColor: '#f59e0b',
            colBg: 'bg-slate-50/50'
        },
        { 
            id: 'PROPOSAL', 
            label: t('leads.statusProposal'), 
            badgeClass: 'bg-purple-50 text-purple-700 border-purple-200', 
            headerBg: 'bg-purple-50/80 border-b-purple-200 text-purple-800',
            dotColor: 'bg-purple-500',
            accentColor: '#a855f7',
            colBg: 'bg-slate-50/50'
        },
        { 
            id: 'WON', 
            label: t('leads.statusWon'), 
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200', 
            headerBg: 'bg-emerald-50/80 border-b-emerald-200 text-emerald-800',
            dotColor: 'bg-emerald-500',
            accentColor: '#10b981',
            colBg: 'bg-emerald-50/20'
        },
        { 
            id: 'LOST', 
            label: t('leads.statusLost'), 
            badgeClass: 'bg-rose-50 text-rose-700 border-rose-200', 
            headerBg: 'bg-rose-50/80 border-b-rose-200 text-rose-800',
            dotColor: 'bg-rose-500',
            accentColor: '#f43f5e',
            colBg: 'bg-rose-50/20'
        }
    ], [t]);

    const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ACTIVE');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortBy, setSortBy] = useState('date_desc');
    const [selectedEmployee, setSelectedEmployee] = useState<string>('');

    const [localLeads, setLocalLeads] = useState(leads);
    const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
    const [isRecalculating, setIsRecalculating] = useState(false);
    const [showAnalytics, setShowAnalytics] = useState(true);

    const handleRecalculateScores = async () => {
        setIsRecalculating(true);
        try {
            const res = await recalculateAllLeadScoresAction();
            toast.success(
                'Tính điểm tiềm năng thành công',
                `Đã tính toán và cập nhật lại điểm tiềm năng cho ${res.updated}/${res.total} cơ hội!`
            );
            router.refresh();
        } catch (err: any) {
            toast.error('Lỗi tính điểm', err.message || String(err));
        } finally {
            setIsRecalculating(false);
        }
    };

    // Sync localLeads if leads prop changes
    React.useEffect(() => {
        setLocalLeads(leads);
    }, [leads]);

    const handleSort = (key: string) => {
        if (sortBy === `${key}_desc`) {
            setSortBy(`${key}_asc`);
        } else {
            setSortBy(`${key}_desc`);
        }
    };

    const filteredLeads = useMemo(() => {
        let filtered = localLeads;
        if (statusFilter === 'ACTIVE') {
            filtered = filtered.filter(l => !['WON', 'LOST'].includes(l.status));
        } else if (statusFilter !== 'ALL') {
            filtered = filtered.filter(l => l.status === statusFilter);
        }

        if (searchTerm.trim()) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(l =>
                l.name?.toLowerCase().includes(term) ||
                l.company?.toLowerCase().includes(term) ||
                l.contactName?.toLowerCase().includes(term) ||
                l.customer?.name?.toLowerCase().includes(term) ||
                l.code?.toLowerCase().includes(term) ||
                l.phone?.includes(term) ||
                l.email?.toLowerCase().includes(term)
            );
        }

        if (dateFrom) filtered = filtered.filter(l => new Date(l.createdAt) >= new Date(dateFrom));
        if (dateTo) {
            const toDate = new Date(dateTo);
            toDate.setHours(23, 59, 59, 999);
            filtered = filtered.filter(l => new Date(l.createdAt) <= toDate);
        }

        filtered.sort((a, b) => {
            if (sortBy === 'date_desc') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (sortBy === 'date_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            if (sortBy === 'amount_desc') return (b.estimatedValue || 0) - (a.estimatedValue || 0);
            if (sortBy === 'amount_asc') return (a.estimatedValue || 0) - (b.estimatedValue || 0);
            if (sortBy === 'code_asc') return (a.code || '').localeCompare(b.code || '');
            if (sortBy === 'code_desc') return (b.code || '').localeCompare(a.code || '');
            if (sortBy === 'score_desc') return (b.score || 0) - (a.score || 0);
            if (sortBy === 'score_asc') return (a.score || 0) - (b.score || 0);
            return 0;
        });

        return filtered;
    }, [localLeads, searchTerm, statusFilter, dateFrom, dateTo, sortBy]);

    const leadsByStatus = useMemo(() => {
        const grouped: Record<string, any[]> = {};
        STATUSES.forEach(s => grouped[s.id] = []);
        filteredLeads.forEach(l => {
            if (grouped[l.status]) grouped[l.status].push(l);
            else grouped['NEW'].push(l); // fallback
        });
        return grouped;
    }, [filteredLeads, STATUSES]);

    const { paginatedItems: tableLeads, paginationProps } = usePagination(filteredLeads, 15);

    const stats = useMemo(() => {
        const counts = { ALL: 0, ACTIVE: 0, NEW: 0, CONTACTED: 0, QUALIFIED: 0, PROPOSAL: 0, WON: 0, LOST: 0 };
        const amounts = { ALL: 0, ACTIVE: 0, NEW: 0, CONTACTED: 0, QUALIFIED: 0, PROPOSAL: 0, WON: 0, LOST: 0 };

        localLeads.forEach(l => {
            counts.ALL++;
            amounts.ALL += (l.estimatedValue || 0);

            if (!['WON', 'LOST'].includes(l.status)) {
                counts.ACTIVE++;
                amounts.ACTIVE += (l.estimatedValue || 0);
            }

            if (counts[l.status as keyof typeof counts] !== undefined) {
                counts[l.status as keyof typeof counts]++;
                amounts[l.status as keyof typeof amounts] += (l.estimatedValue || 0);
            }
        });

        return { counts, amounts };
    }, [localLeads]);

    const statsCards = useMemo(() => [
        { 
            id: 'ACTIVE', 
            label: t('leads.statusActive'), 
            count: stats.counts.ACTIVE, 
            amount: stats.amounts.ACTIVE, 
            colorClass: 'bg-indigo-50 border-indigo-200 text-indigo-700', 
            iconBg: 'bg-indigo-600 text-white', 
            icon: Target 
        },
        { 
            id: 'NEW', 
            label: t('leads.statusNew'), 
            count: stats.counts.NEW, 
            amount: stats.amounts.NEW, 
            colorClass: 'bg-blue-50 border-blue-200 text-blue-700', 
            iconBg: 'bg-blue-600 text-white', 
            icon: Calendar 
        },
        { 
            id: 'CONTACTED', 
            label: t('leads.statusContacted'), 
            count: stats.counts.CONTACTED, 
            amount: stats.amounts.CONTACTED, 
            colorClass: 'bg-sky-50 border-sky-200 text-sky-700', 
            iconBg: 'bg-sky-600 text-white', 
            icon: Phone 
        },
        { 
            id: 'QUALIFIED', 
            label: t('leads.statusQualified'), 
            count: stats.counts.QUALIFIED, 
            amount: stats.amounts.QUALIFIED, 
            colorClass: 'bg-amber-50 border-amber-200 text-amber-700', 
            iconBg: 'bg-amber-600 text-white', 
            icon: Search 
        },
        { 
            id: 'PROPOSAL', 
            label: t('leads.statusProposal'), 
            count: stats.counts.PROPOSAL, 
            amount: stats.amounts.PROPOSAL, 
            colorClass: 'bg-purple-50 border-purple-200 text-purple-700', 
            iconBg: 'bg-purple-600 text-white', 
            icon: FileText 
        },
        { 
            id: 'WON', 
            label: t('leads.statusWon'), 
            count: stats.counts.WON, 
            amount: stats.amounts.WON, 
            colorClass: 'bg-emerald-50 border-emerald-200 text-emerald-700', 
            iconBg: 'bg-emerald-600 text-white', 
            icon: CheckCircle2 
        },
        { 
            id: 'LOST', 
            label: t('leads.statusLost'), 
            count: stats.counts.LOST, 
            amount: stats.amounts.LOST, 
            colorClass: 'bg-rose-50 border-rose-200 text-rose-700', 
            iconBg: 'bg-rose-600 text-white', 
            icon: Trash2 
        },
    ], [stats, t]);

    const handleDragStart = (e: React.DragEvent, id: string) => {
        setDraggedLeadId(id);
        e.dataTransfer.setData('text/plain', id);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragEnd = () => {
        setDraggedLeadId(null);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleDrop = async (e: React.DragEvent, newStatus: string) => {
        e.preventDefault();
        const leadId = e.dataTransfer.getData('text/plain');

        if (!leadId) return;

        const leadToUpdate = localLeads.find(l => l.id === leadId);
        if (!leadToUpdate || leadToUpdate.status === newStatus) {
            setDraggedLeadId(null);
            return;
        }

        const previousStatus = leadToUpdate.status;

        // Optimistic UI Update
        setLocalLeads(prev => prev.map(l =>
            l.id === leadId ? { ...l, status: newStatus } : l
        ));
        setDraggedLeadId(null);

        try {
            const res = await updateLeadStatus(leadId, newStatus);
            if (!res) {
                // Revert
                setLocalLeads(prev => prev.map(l =>
                    l.id === leadId ? { ...l, status: previousStatus } : l
                ));
                toast.error(t('leads.errorUpdateStatus') || 'Không thể cập nhật trạng thái');
            } else {
                toast.success('Cập nhật trạng thái thành công');
                router.refresh();
            }
        } catch (error: any) {
            console.error('Failed to change status:', error);
            setLocalLeads(prev => prev.map(l =>
                l.id === leadId ? { ...l, status: previousStatus } : l
            ));
            toast.error('Lỗi cập nhật trạng thái', error?.message || String(error));
        }
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        const leadToUpdate = localLeads.find(l => l.id === id);
        if (!leadToUpdate || leadToUpdate.status === newStatus) return;

        const previousStatus = leadToUpdate.status;
        setLocalLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));

        try {
            const res = await updateLeadStatus(id, newStatus);
            if (!res) {
                setLocalLeads(prev => prev.map(l => l.id === id ? { ...l, status: previousStatus } : l));
                toast.error(t('leads.errorUpdateStatus') || 'Không thể cập nhật trạng thái');
            } else {
                toast.success('Cập nhật trạng thái thành công');
                router.refresh();
            }
        } catch (error: any) {
            setLocalLeads(prev => prev.map(l => l.id === id ? { ...l, status: previousStatus } : l));
            toast.error('Lỗi cập nhật trạng thái', error?.message || String(error));
        }
    };

    const hasActiveFilters = searchTerm !== '' || statusFilter !== 'ACTIVE' || dateFrom !== '' || dateTo !== '' || sortBy !== 'date_desc';

    return (
        <div className="w-full max-w-full space-y-3.5">
            <PageHeader
                category="CRM & KHÁCH HÀNG TIỀM NĂNG"
                categoryColor="emerald"
                title={t('leads.title')}
                description={t('leads.description')}
                itemCount={localLeads.length}
                itemLabel="cơ hội"
                actions={
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <button
                            type="button"
                            onClick={() => setShowAnalytics((prev) => !prev)}
                            className={`inline-flex items-center gap-2 h-[36px] px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                showAnalytics
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs'
                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                            }`}
                            title="Bật/Tắt biểu đồ phân tích phễu cơ hội"
                        >
                            <BarChart3 size={14} />
                            <span>Phân tích BI</span>
                            <span className={`w-2 h-2 rounded-full ${showAnalytics ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                        </button>

                        <div className="flex items-center bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/80 shadow-2xs h-[36px]">
                            <button
                                onClick={() => setViewMode('table')}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                                    viewMode === 'table'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                                title={t('leads.viewTable')}
                            >
                                <List size={14} className="stroke-[2.2]" />
                                <span>{t('leads.viewTable')}</span>
                            </button>
                            <button
                                onClick={() => setViewMode('kanban')}
                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                                    viewMode === 'kanban'
                                        ? 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                                title={t('leads.viewKanban')}
                            >
                                <LayoutGrid size={14} className="stroke-[2.2]" />
                                <span>{t('leads.viewKanban')}</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => handleOpenCreateModal('NEW')}
                            className="btn btn-primary gap-1.5 h-[36px] px-4 text-xs font-semibold rounded-lg shadow-xs hover:shadow-sm inline-flex items-center cursor-pointer"
                        >
                            <Plus size={16} />
                            <span>{t('leads.createNew')}</span>
                        </button>
                    </div>
                }
            />

            {/* Unified Single-Row Pipeline Status Strip */}
            <SalesStatusStrip
                activeId={statusFilter}
                onChange={(id) => setStatusFilter(statusFilter === id ? 'ALL' : id)}
                tabs={[
                    { id: 'ACTIVE', label: t('leads.statusActive'), count: stats.counts.ACTIVE, amount: stats.amounts.ACTIVE, dotColor: '#4f46e5', activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs' },
                    { id: 'NEW', label: t('leads.statusNew'), count: stats.counts.NEW, amount: stats.amounts.NEW, dotColor: '#3b82f6', activeClass: 'bg-blue-600 text-white border-blue-600 shadow-xs' },
                    { id: 'CONTACTED', label: t('leads.statusContacted'), count: stats.counts.CONTACTED, amount: stats.amounts.CONTACTED, dotColor: '#0ea5e9', activeClass: 'bg-sky-600 text-white border-sky-600 shadow-xs' },
                    { id: 'QUALIFIED', label: t('leads.statusQualified'), count: stats.counts.QUALIFIED, amount: stats.amounts.QUALIFIED, dotColor: '#f59e0b', activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
                    { id: 'PROPOSAL', label: t('leads.statusProposal'), count: stats.counts.PROPOSAL, amount: stats.amounts.PROPOSAL, dotColor: '#8b5cf6', activeClass: 'bg-violet-600 text-white border-violet-600 shadow-xs' },
                    { id: 'WON', label: t('leads.statusWon'), count: stats.counts.WON, amount: stats.amounts.WON, dotColor: '#10b981', activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
                    { id: 'LOST', label: t('leads.statusLost'), count: stats.counts.LOST, amount: stats.amounts.LOST, dotColor: '#f43f5e', activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs' },
                ]}
            />

            {/* Leads Analytics & Pipeline Funnel Bar (Enabled by default) */}
            {showAnalytics && (
                <LeadAnalyticsBar
                    leads={localLeads}
                    activeStage={statusFilter}
                    onSelectStage={(stage) => setStatusFilter(statusFilter === stage ? 'ACTIVE' : stage)}
                />
            )}

            {/* Main Data Container */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Filter & Search Toolbar */}
                <div className="p-3.5 border-b border-slate-200/80 bg-slate-50/50 flex flex-col lg:flex-row justify-between lg:items-center gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        {/* Search Input */}
                        <div className="relative w-full sm:w-[260px]">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder={t('leads.searchPlaceholder')}
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="w-full h-[34px] pl-9 pr-8 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 transition-all shadow-2xs"
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>

                        {/* Date Range Picker */}
                        <div className="flex items-center gap-1.5 bg-white border border-slate-300 px-2 py-1 rounded-lg shadow-2xs w-full sm:w-auto">
                            <Calendar size={13} className="text-slate-400 hidden sm:block shrink-0" />
                            <input
                                type="date"
                                className="flex-1 min-w-0 sm:flex-none h-[24px] text-xs bg-transparent border-0 text-slate-700 font-medium focus:outline-none cursor-pointer"
                                value={dateFrom}
                                onChange={e => setDateFrom(e.target.value)}
                                title={t('leads.fromDate')}
                            />
                            <span className="text-slate-300 text-xs shrink-0">-</span>
                            <input
                                type="date"
                                className="flex-1 min-w-0 sm:flex-none h-[24px] text-xs bg-transparent border-0 text-slate-700 font-medium focus:outline-none cursor-pointer"
                                value={dateTo}
                                onChange={e => setDateTo(e.target.value)}
                                title={t('leads.toDate')}
                            />
                        </div>

                        {/* Employee Filter */}
                        {isAdminOrManager && users && users.length > 0 && (
                            <div className="relative w-full sm:w-auto sm:min-w-[160px]">
                                <select
                                    className="h-[34px] w-full pl-3 pr-7 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                                    defaultValue={typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('employeeId') || '' : ''}
                                    onChange={(e) => {
                                        const newEmployeeId = e.target.value;
                                        const params = new URLSearchParams(window.location.search);
                                        if (newEmployeeId) {
                                            params.set('employeeId', newEmployeeId);
                                        } else {
                                            params.delete('employeeId');
                                        }
                                        router.push(`/sales/leads?${params.toString()}`);
                                    }}
                                >
                                    <option value="">{t('leads.filterAllEmployees')}</option>
                                    {users.map((u: any) => (
                                        <option key={u.id} value={u.id}>{u.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Status Filter Dropdown */}
                        <div className="relative w-full sm:w-auto sm:min-w-[140px]">
                            <select
                                className="h-[34px] w-full pl-3 pr-7 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                            >
                                <option value="ACTIVE">{t('leads.filterActive')}</option>
                                <option value="ALL">{t('leads.filterAllStatuses')}</option>
                                <optgroup label={t('leads.filterSpecificGroup')}>
                                    {STATUSES.map(s => (
                                        <option key={s.id} value={s.id}>{s.label}</option>
                                    ))}
                                </optgroup>
                            </select>
                        </div>

                        {/* Sort By Dropdown */}
                        <div className="relative w-full sm:w-auto sm:min-w-[150px]">
                            <select
                                className="h-[34px] w-full pl-3 pr-7 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                                value={sortBy}
                                onChange={e => setSortBy(e.target.value)}
                            >
                                <option value="date_desc">{t('leads.sortDateDesc')}</option>
                                <option value="date_asc">{t('leads.sortDateAsc')}</option>
                                <option value="amount_desc">{t('leads.sortAmountDesc')}</option>
                                <option value="amount_asc">{t('leads.sortAmountAsc')}</option>
                                <option value="code_asc">{t('leads.sortCodeAsc')}</option>
                                <option value="code_desc">{t('leads.sortCodeDesc')}</option>
                            </select>
                        </div>

                        {/* Reset Filter Button */}
                        {hasActiveFilters && (
                            <button
                                onClick={() => {
                                    setSearchTerm('');
                                    setStatusFilter('ACTIVE');
                                    setDateFrom('');
                                    setDateTo('');
                                    setSortBy('date_desc');
                                }}
                                className="h-[34px] px-2.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg font-semibold flex items-center gap-1 transition-all cursor-pointer"
                                title="Xóa bộ lọc"
                            >
                                <X size={13} />
                                <span>Đặt lại</span>
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-3 self-end lg:self-center shrink-0 flex-wrap">
                        <button
                            type="button"
                            onClick={handleRecalculateScores}
                            disabled={isRecalculating}
                            className="h-[34px] px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                            title="Tính toán và cập nhật lại điểm tiềm năng (0 - 100đ) theo các dữ liệu tương tác thực tế"
                        >
                            <RefreshCw size={13} className={isRecalculating ? "animate-spin text-emerald-600" : "text-emerald-600"} />
                            <span>{isRecalculating ? "Đang chấm điểm..." : "Cập nhật điểm"}</span>
                        </button>
                        <div className="text-xs font-medium text-slate-500">
                            Hiển thị <span className="font-bold text-slate-900">{filteredLeads.length}</span> cơ hội
                        </div>
                    </div>
                </div>

                {/* TABLE VIEW */}
                {viewMode === 'table' && (
                    <>
                        {/* Mobile Card View (< 768px) */}
                        <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                            {tableLeads.map(lead => {
                                const statusObj = STATUSES.find(s => s.id === lead.status) || STATUSES[0];
                                const primaryAssignee = lead.assignees?.[0]?.user || lead.assignedTo;
                                const isLost = lead.status === 'LOST';
                                const score = lead.score || 0;
                                const temp = lead.temperature || (score >= 70 ? 'HOT' : score >= 40 ? 'WARM' : 'COLD');
                                const tempBadge = temp === 'HOT'
                                    ? { label: `🔥 ${score}đ`, cls: 'bg-rose-100 text-rose-700 border-rose-200' }
                                    : temp === 'WARM'
                                        ? { label: `⚡ ${score}đ`, cls: 'bg-amber-100 text-amber-800 border-amber-200' }
                                        : { label: `❄️ ${score}đ`, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

                                return (
                                    <div
                                        key={`m-${lead.id}`}
                                        className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                            isLost ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <Link
                                                        href={`/sales/leads/${lead.id}`}
                                                        className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 max-w-full min-w-0"
                                                    >
                                                        <Target size={13} className="text-slate-400 shrink-0" />
                                                        <span className="truncate">{lead.code}</span>
                                                    </Link>
                                                    <span className={`inline-flex items-center px-1.5 py-0.2 rounded-full text-[9.5px] font-bold border shrink-0 ${tempBadge.cls}`}>
                                                        {tempBadge.label}
                                                    </span>
                                                </div>
                                                <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                                    {lead.name}
                                                </p>
                                                {(lead.customer?.name || lead.company || lead.contactName) && (
                                                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                                        {lead.customer?.name || lead.company || lead.contactName}
                                                    </p>
                                                )}
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 border ${statusObj.badgeClass}`}>
                                                {statusObj.label}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                            <div className="min-w-0">
                                                <span className="text-slate-400 block">Giá trị dự kiến</span>
                                                <span className={`font-mono font-bold block truncate ${isLost ? 'text-rose-600' : 'text-emerald-700'}`}>
                                                    {formatMoney(lead.estimatedValue || 0)}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <span className="text-slate-400 block">Phụ trách</span>
                                                <span className="font-semibold text-slate-700 block truncate">
                                                    {primaryAssignee ? (primaryAssignee.name || primaryAssignee.email) : 'Chưa giao'}
                                                </span>
                                            </div>
                                            <div className="text-right min-w-0">
                                                <span className="text-slate-400 block">Nguồn</span>
                                                <span className="font-semibold text-slate-600 block truncate">
                                                    {lead.source || '—'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                            <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                                {formatDate(lead.createdAt || new Date())}
                                            </span>
                                            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                                {lead.status === 'NEW' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusChange(lead.id, 'CONTACTED')}
                                                        className="px-2 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold cursor-pointer"
                                                    >
                                                        Liên hệ
                                                    </button>
                                                )}
                                                {lead.status === 'CONTACTED' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStatusChange(lead.id, 'QUALIFIED')}
                                                        className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold cursor-pointer"
                                                    >
                                                        Tiềm năng
                                                    </button>
                                                )}
                                                <Link
                                                    href={`/sales/estimates?action=new&leadId=${lead.id}&customerId=${lead.customerId || ''}`}
                                                    className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold"
                                                >
                                                    Báo giá
                                                </Link>
                                                <Link
                                                    href={`/sales/leads/${lead.id}`}
                                                    className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold"
                                                >
                                                    Chi tiết
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                            {tableLeads.length === 0 && (
                                <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                                    <FileSearch size={24} className="mx-auto text-slate-400 mb-2" />
                                    <p className="font-semibold text-slate-700 text-xs">{t('leads.emptyTable')}</p>
                                </div>
                            )}
                        </div>

                        <div className="hidden md:block overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left border-collapse min-w-[960px]">
                            <thead>
                                <tr className="border-b border-slate-200/90 bg-slate-100/70">
                                    <th onClick={() => handleSort('code')} className="cursor-pointer select-none py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[120px] hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            {t('leads.code')}
                                            {sortBy === 'code_asc' ? <ChevronUp size={12} className="text-emerald-600" /> : sortBy === 'code_desc' ? <ChevronDown size={12} className="text-emerald-600" /> : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('date')} className="cursor-pointer select-none py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[110px] hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center gap-1.5">
                                            {t('leads.createdAt')}
                                            {sortBy === 'date_asc' ? <ChevronUp size={12} className="text-emerald-600" /> : sortBy === 'date_desc' ? <ChevronDown size={12} className="text-emerald-600" /> : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                        {t('leads.name')}
                                    </th>
                                    <th className="py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[220px]">
                                        {t('leads.customer')} / LIÊN HỆ
                                    </th>
                                    <th className="py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider w-[140px]">
                                        NGƯỜI PHỤ TRÁCH
                                    </th>
                                    <th onClick={() => handleSort('amount')} className="cursor-pointer select-none py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-right w-[140px] hover:bg-slate-200/50 transition-colors">
                                        <div className="flex items-center justify-end gap-1.5">
                                            {t('leads.estimatedValue')}
                                            {sortBy === 'amount_asc' ? <ChevronUp size={12} className="text-emerald-600" /> : sortBy === 'amount_desc' ? <ChevronDown size={12} className="text-emerald-600" /> : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th onClick={() => handleSort('score')} className="cursor-pointer select-none py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-center w-[135px] hover:bg-slate-200/50 transition-colors" title="Bấm để sắp xếp theo điểm tiềm năng">
                                        <div className="flex items-center justify-center gap-1.5">
                                            ĐIỂM TIỀM NĂNG
                                            {sortBy === 'score_asc' ? <ChevronUp size={12} className="text-emerald-600" /> : sortBy === 'score_desc' ? <ChevronDown size={12} className="text-emerald-600" /> : <ArrowUpDown size={11} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-center w-[140px]">
                                        {t('leads.status')}
                                    </th>
                                    <th className="py-2.5 px-3.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider text-right w-[95px]">
                                        {t('leads.action')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {tableLeads.map(lead => {
                                    const statusObj = STATUSES.find(s => s.id === lead.status) || STATUSES[0];
                                    const primaryAssignee = lead.assignees?.[0]?.user || lead.assignedTo;

                                    return (
                                        <tr
                                            key={lead.id}
                                            className="hover:bg-slate-50/80 transition-colors group"
                                        >
                                            {/* Code */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                <Link
                                                    href={`/sales/leads/${lead.id}`}
                                                    className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 hover:bg-emerald-100 hover:text-emerald-800 transition-colors inline-block shadow-2xs"
                                                >
                                                    {lead.code}
                                                </Link>
                                            </td>

                                            {/* Date */}
                                            <td className="py-2.5 px-3.5 align-middle text-xs font-mono text-slate-500">
                                                {formatDate(lead.createdAt || new Date())}
                                            </td>

                                            {/* Name */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                <div className="flex flex-col gap-0.5 max-w-[280px] sm:max-w-[340px]">
                                                    <Link
                                                        href={`/sales/leads/${lead.id}`}
                                                        className="font-semibold text-xs text-slate-900 hover:text-emerald-600 transition-colors truncate block"
                                                        title={lead.name}
                                                    >
                                                        {lead.name}
                                                    </Link>
                                                    {lead.source && (
                                                        <span className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                                                            Nguồn: <span className="text-slate-600 font-medium">{lead.source}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Customer / Contact */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                <div className="flex flex-col gap-0.5 max-w-[200px]">
                                                    <div className="text-xs font-medium text-slate-900 truncate" title={lead.customer?.name || lead.company || '—'}>
                                                        {lead.customer?.name || lead.company || '—'}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                                                        <span>{lead.customer?.phone || lead.phone || lead.customer?.email || lead.email || '—'}</span>
                                                        {(lead.customer?.phone || lead.phone) && (
                                                            <ClickToCallButton phoneNumber={lead.customer?.phone || lead.phone} className="scale-75 origin-left" />
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Assignee */}
                                            <td className="py-2.5 px-3.5 align-middle">
                                                {primaryAssignee ? (
                                                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium max-w-[130px] truncate shadow-2xs" title={primaryAssignee.name || primaryAssignee.email}>
                                                        <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                                                            {getInitials(primaryAssignee.name || primaryAssignee.email)}
                                                        </span>
                                                        <span className="truncate">{primaryAssignee.name || primaryAssignee.email}</span>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 text-xs italic">Chưa giao</span>
                                                )}
                                            </td>

                                            {/* Estimated Value */}
                                            <td className="py-2.5 px-3.5 align-middle text-right">
                                                <span className="font-mono font-bold text-xs text-slate-900">
                                                    {formatMoney(lead.estimatedValue || 0)}
                                                </span>
                                            </td>

                                            {/* Lead Scoring & Temperature */}
                                            <td className="py-2.5 px-3.5 align-middle text-center">
                                                {(() => {
                                                    const score = lead.score || 0;
                                                    const temp = lead.temperature || (score >= 70 ? 'HOT' : score >= 40 ? 'WARM' : 'COLD');
                                                    if (temp === 'HOT') {
                                                        return (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                                                🔥 HOT ({score}đ)
                                                            </span>
                                                        );
                                                    } else if (temp === 'WARM') {
                                                        return (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                                                ⚡ WARM ({score}đ)
                                                            </span>
                                                        );
                                                    } else {
                                                        return (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                                                ❄️ COLD ({score}đ)
                                                            </span>
                                                        );
                                                    }
                                                })()}
                                            </td>

                                            {/* Status */}
                                            <td className="py-2.5 px-3.5 align-middle text-center">
                                                <select
                                                    className={`text-[11px] font-bold rounded-full px-2.5 py-0.5 border cursor-pointer focus:outline-none transition-all ${statusObj.badgeClass} shadow-2xs`}
                                                    value={lead.status}
                                                    onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                                                    title={t('leads.clickToChange')}
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <option value="NEW" className="bg-white text-slate-900">{t('leads.statusNew')}</option>
                                                    <option value="CONTACTED" className="bg-white text-slate-900">{t('leads.statusContacted')}</option>
                                                    <option value="QUALIFIED" className="bg-white text-slate-900">{t('leads.statusQualified')}</option>
                                                    <option value="PROPOSAL" className="bg-white text-slate-900">{t('leads.statusProposal')}</option>
                                                    <option value="WON" className="bg-white text-slate-900">{t('leads.statusWon')}</option>
                                                    <option value="LOST" className="bg-white text-slate-900">{t('leads.statusLost')}</option>
                                                </select>
                                            </td>

                                            {/* Actions */}
                                            <td className="py-2.5 px-3.5 align-middle text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Link
                                                        href={`/sales/leads/${lead.id}`}
                                                        title={t('leads.viewDetails')}
                                                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        <Eye size={15} />
                                                    </Link>
                                                    <Link
                                                        href={`/sales/leads/${lead.id}/edit`}
                                                        title={t('leads.edit')}
                                                        className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        <Edit2 size={15} />
                                                    </Link>
                                                    <Link
                                                        href={`/sales/estimates?action=new&leadId=${lead.id}&customerId=${lead.customerId || ''}`}
                                                        title="Tạo Báo Giá"
                                                        className="p-1 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                                                    >
                                                        <FileText size={15} />
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {filteredLeads.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                    <Target size={24} />
                                                </div>
                                                <span className="font-semibold text-slate-700">{t('leads.emptyTable')}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenCreateModal('NEW')}
                                                    className="mt-1 text-xs text-emerald-600 hover:underline font-bold bg-transparent border-none p-0 cursor-pointer"
                                                >
                                                    + Tạo cơ hội bán hàng mới ngay
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />
                    </>
                )}

                {/* KANBAN VIEW */}
                {viewMode === 'kanban' && (
                    <div className="w-full overflow-x-auto p-4 bg-slate-100/60 custom-scrollbar" style={{ minHeight: '680px' }}>
                        <div className="flex gap-4 min-w-max pb-2">
                            {STATUSES.filter(s => {
                                if (statusFilter === 'ACTIVE') return !['WON', 'LOST'].includes(s.id);
                                if (statusFilter !== 'ALL') return s.id === statusFilter;
                                return true;
                            }).map((status) => {
                                const columnLeads = leadsByStatus[status.id] || [];
                                const totalColumnAmount = columnLeads.reduce((sum, l) => sum + (l.estimatedValue || 0), 0);

                                return (
                                    <div
                                        key={status.id}
                                        className={`flex flex-col w-[300px] shrink-0 rounded-2xl border border-slate-200/90 bg-slate-50/80 shadow-xs overflow-hidden`}
                                        onDragOver={handleDragOver}
                                        onDrop={(e) => handleDrop(e, status.id)}
                                    >
                                        {/* Column Header */}
                                        <div className={`p-3.5 border-b ${status.headerBg} flex items-center justify-between`}>
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2.5 h-2.5 rounded-full ${status.dotColor}`} />
                                                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800 truncate" title={status.label}>
                                                    {status.label}
                                                </h3>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/90 text-slate-700 shadow-2xs border border-slate-200/60">
                                                    {columnLeads.length}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenCreateModal(status.id)}
                                                    className="w-6 h-6 flex items-center justify-center rounded-md bg-white/80 hover:bg-white text-slate-600 hover:text-emerald-700 shadow-2xs border border-slate-200/60 transition-all cursor-pointer"
                                                    title={`Thêm cơ hội mới vào ${status.label}`}
                                                >
                                                    <Plus size={13} strokeWidth={2.5} />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Total column amount metric */}
                                        <div className="px-3.5 py-2 bg-white/60 border-b border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500">
                                            <span>Tổng giá trị:</span>
                                            <span className="font-mono font-bold text-slate-800">
                                                {formatMoney(totalColumnAmount)}
                                            </span>
                                        </div>

                                        {/* Lead Cards List */}
                                        <div className="p-3 flex-1 overflow-y-auto space-y-3 custom-scrollbar" style={{ maxHeight: 'calc(100vh - 360px)', minHeight: '300px' }}>
                                            {columnLeads.map(lead => {
                                                const primaryAssignee = lead.assignees?.[0]?.user || lead.assignedTo;

                                                return (
                                                    <div
                                                        key={lead.id}
                                                        draggable
                                                        onDragStart={(e) => handleDragStart(e, lead.id)}
                                                        onDragEnd={handleDragEnd}
                                                        onClick={() => router.push(`/sales/leads/${lead.id}`)}
                                                        className={`bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs cursor-grab active:cursor-grabbing transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-300 relative group ${
                                                            draggedLeadId === lead.id ? 'opacity-40 scale-95 border-dashed border-emerald-400' : ''
                                                        }`}
                                                    >
                                                        {/* Top Row: Code & Customer */}
                                                        <div className="flex items-center justify-between gap-1 mb-2">
                                                            <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/80">
                                                                {lead.code}
                                                            </span>
                                                            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                                                                <Clock size={10} />
                                                                {formatDate(lead.createdAt || new Date())}
                                                            </div>
                                                        </div>

                                                        {/* Title */}
                                                        <h4 className="font-bold text-xs text-slate-900 group-hover:text-emerald-600 transition-colors line-clamp-2 mb-1.5 leading-snug">
                                                            {lead.name}
                                                        </h4>

                                                        {/* Customer Name */}
                                                        <div className="text-[11px] text-slate-500 mb-3 flex items-center gap-1 truncate">
                                                            <Building2 size={11} className="text-slate-400 shrink-0" />
                                                            <span className="truncate">{lead.customer?.name || lead.company || lead.contactName || t('leads.unknownCustomer')}</span>
                                                        </div>

                                                        {/* Card Footer: Amount & Assignee */}
                                                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                                            <div className="font-mono font-bold text-xs text-slate-900">
                                                                {formatMoney(lead.estimatedValue || 0)}
                                                            </div>

                                                            {primaryAssignee && (
                                                                <div 
                                                                    className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center shadow-2xs" 
                                                                    title={primaryAssignee.name || primaryAssignee.email}
                                                                >
                                                                    {getInitials(primaryAssignee.name || primaryAssignee.email)}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {columnLeads.length === 0 && (
                                                <div className="py-12 text-center text-slate-400 text-xs italic border-2 border-dashed border-slate-200 bg-white/40 rounded-xl">
                                                    {t('leads.emptyKanban')}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Create Lead Modal Popup */}
            <CreateLeadModal
                isOpen={isCreateModalOpen}
                onClose={handleCloseCreateModal}
                customers={customers}
                users={users}
                sources={sources}
                currentUserId={currentUserId}
                initialCustomerId={createModalCustomerId}
                initialStatus={createModalInitialStatus}
            />
        </div>
    );
}
