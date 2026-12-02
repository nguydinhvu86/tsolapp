'use client'

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Customer } from '@prisma/client';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { createCustomer, updateCustomer, deleteCustomer, lookupCustomerTaxCode, checkCustomerDuplicate } from './actions';
import { 
    Plus, Edit, Trash2, Eye, ChevronUp, ChevronDown, ArrowUpDown, 
    Search, Users, TrendingUp, RefreshCcw, Activity, Sparkles, 
    Loader2, Building2, CreditCard, FileText, CheckCircle2, AlertCircle, 
    Mail, Phone, MapPin, X, Copy, Check, 
    LayoutGrid, List, ShieldCheck, ArrowRight, UserCheck, BarChart3, ExternalLink,
    FolderKanban, UserPlus, HandCoins, Percent, CheckSquare, Square, FileDown, RotateCcw
} from 'lucide-react';
import Link from 'next/link';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { useSession } from 'next-auth/react';
import { formatMoney } from '@/lib/utils/formatters';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { useToast } from '@/app/components/providers/ToastProvider';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import { CustomerAnalyticsBar, CustomerDebtSegmentFilter } from './CustomerAnalyticsBar';
import { CustomerQuickViewDrawer } from './CustomerQuickViewDrawer';
import { SalesStatusStrip, formatCompactVnd, SalesStatusTabItem } from '@/app/sales/components/SalesStatusStrip';
import {
    CustomerGroupDTO,
    CustomerReferrerDTO,
    bulkAssignCustomersMetadata,
    getCustomerGroups,
    getCustomerReferrers,
} from './referral-actions';
import { CustomerGroupManagerModal } from './CustomerGroupManagerModal';
import { CustomerReferrerManagerModal, REFERRER_TYPE_META } from './CustomerReferrerManagerModal';
import { CustomerReferralReportView } from './CustomerReferralReportView';

const normalizeVi = (str: string) =>
    str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();

export type CustomerWithStats = Customer & {
    revenue?: number;
    paidAmount?: number;
    lastActivityAt?: Date | string;
    _count?: {
        quotes?: number;
        contracts?: number;
        salesOrders?: number;
        salesInvoices?: number;
    };
    group?: { id: string; code: string | null; name: string; color: string } | null;
    referrer?: {
        id: string;
        code: string | null;
        name: string;
        type: string;
        phone: string | null;
        commissionRate: number;
        commissionBasis: string;
    } | null;
};

function getInitials(name: string) {
    if (!name) return 'KH';
    const clean = name.replace(/^(công ty|cty|tnhh|cổ phần|cp|mtv|tư vấn|đầu tư|thương mại|dịch vụ|doanh nghiệp|hộ kinh doanh)\s+/gi, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
        return (words[0][0] + words[1][0]).toUpperCase();
    }
    return (words[0] || name).slice(0, 2).toUpperCase();
}

const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #10b981 0%, #047857 100%)',
    'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
    'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
    'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)',
    'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)'
];

function getAvatarStyle(id: string) {
    if (!id) return { background: AVATAR_GRADIENTS[0] };
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash << 5) - hash + id.charCodeAt(i);
    return { background: AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length] };
}

const emptyCustomerForm = {
    code: '',
    name: '',
    shortName: '',
    internationalName: '',
    email: '',
    phone: '',
    address: '',
    billingAddress: '',
    shippingAddress: '',
    taxCode: '',
    taxStatus: '',
    contactName: '',
    website: '',
    businessType: '',
    bankAccount: '',
    bankName: '',
    bankBranch: '',
    paymentTerms: '',
    creditLimit: 0,
    internalNotes: '',
    groupId: '',
    referrerId: '',
    referralCommissionRate: '' as string | number,
    referralNote: ''
};

export function CustomerClient({ 
    initialData, 
    users, 
    isAdminOrManager, 
    initialEmployeeId,
    initialGroups = [],
    initialReferrers = [],
}: { 
    initialData: CustomerWithStats[]; 
    users?: any[]; 
    isAdminOrManager?: boolean; 
    initialEmployeeId?: string;
    initialGroups?: CustomerGroupDTO[];
    initialReferrers?: CustomerReferrerDTO[];
}) {
    const router = useRouter();
    const { data: session } = useSession();
    const { t } = useTranslation();
    const toast = useToast();
    const confirm = useConfirm();
    const permissions = session?.user?.permissions || [];
    const isAdmin = session?.user?.role === 'ADMIN';

    const canCreate = isAdmin || permissions.includes('CUSTOMERS_CREATE');
    const canEdit = isAdmin || permissions.includes('CUSTOMERS_EDIT');
    const canDelete = isAdmin || permissions.includes('CUSTOMERS_DELETE');

    const [customers, setCustomers] = useState<CustomerWithStats[]>(initialData);
    useEffect(() => {
        setCustomers(initialData);
    }, [initialData]);
    const [groups, setGroups] = useState<CustomerGroupDTO[]>(initialGroups);
    const [referrers, setReferrers] = useState<CustomerReferrerDTO[]>(initialReferrers);
    const [pageMode, setPageMode] = useState<'list' | 'reports'>('list');
    const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
    const [isReferrerModalOpen, setIsReferrerModalOpen] = useState(false);
    const [groupFilter, setGroupFilter] = useState<string>('ALL');
    const [referrerFilter, setReferrerFilter] = useState<string>('ALL');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkGroupId, setBulkGroupId] = useState<string>('__KEEP__');
    const [bulkReferrerId, setBulkReferrerId] = useState<string>('__KEEP__');
    const [isBulkAssigning, setIsBulkAssigning] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'general' | 'contact' | 'financial' | 'notes'>('general');
    const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [showAnalytics, setShowAnalytics] = useState(true);
    const [quickViewCustomer, setQuickViewCustomer] = useState<CustomerWithStats | null>(null);

    // Tax Lookup State
    const [isLookingUpTax, setIsLookingUpTax] = useState(false);
    const [taxLookupMessage, setTaxLookupMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [formData, setFormData] = useState(emptyCustomerForm);
    const [duplicateWarnings, setDuplicateWarnings] = useState<{ field: string; message: string; duplicateEntity?: any }[]>([]);
    const [isCheckingDup, setIsCheckingDup] = useState(false);

    // Real-time duplicate validation with debounce
    useEffect(() => {
        if (!isModalOpen) {
            setDuplicateWarnings([]);
            return;
        }
        const timer = setTimeout(async () => {
            if (!formData.taxCode?.trim() && !formData.email?.trim() && !formData.phone?.trim() && !formData.code?.trim()) {
                setDuplicateWarnings([]);
                return;
            }
            setIsCheckingDup(true);
            try {
                const res = await checkCustomerDuplicate({
                    code: formData.code,
                    taxCode: formData.taxCode,
                    email: formData.email,
                    phone: formData.phone
                }, editingId || undefined);
                if (res.hasDuplicate) {
                    setDuplicateWarnings(res.duplicates);
                } else {
                    setDuplicateWarnings([]);
                }
            } catch (e) {
                // ignore
            } finally {
                setIsCheckingDup(false);
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [formData.taxCode, formData.email, formData.phone, formData.code, isModalOpen, editingId]);

    // Sort & Filter state
    type CustomerSortField = keyof CustomerWithStats | 'groupName' | 'referrerName';
    type CustomerQuickFilter = 'ALL' | 'HAS_DEBT' | 'OVER_LIMIT' | 'NO_DEBT' | 'TOP_REVENUE' | 'RECENT_ACTIVITY' | 'UNGROUPED';
    const [sortField, setSortField] = useState<CustomerSortField>('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState<CustomerQuickFilter>('ALL');

    const activeDebtSegment: CustomerDebtSegmentFilter =
        activeFilter === 'NO_DEBT' ? 'NO_DEBT' :
        activeFilter === 'HAS_DEBT' ? 'HAS_DEBT' :
        activeFilter === 'OVER_LIMIT' ? 'OVER_LIMIT' : 'ALL';

    const handleSelectDebtSegment = (seg: CustomerDebtSegmentFilter) => {
        if (seg === 'ALL') {
            setActiveFilter('ALL');
        } else {
            setActiveFilter(seg);
        }
    };

    const crmCounts = useMemo(() => {
        let totalRevenue = 0;
        let totalDebt = 0;
        let debtCount = 0;
        let overLimitCount = 0;
        let overLimitDebt = 0;
        let noDebtCount = 0;
        let ungroupedCount = 0;
        let topRevenueCount = 0;

        customers.forEach(c => {
            const rev = Number(c.revenue) || 0;
            const debt = Number(c.totalDebt) || 0;
            const limit = Number(c.creditLimit) || 0;

            totalRevenue += rev;
            if (rev > 0) topRevenueCount++;
            if (!c.groupId) ungroupedCount++;

            if (debt > 0) {
                debtCount++;
                totalDebt += debt;
                if (limit > 0 && debt > limit) {
                    overLimitCount++;
                    overLimitDebt += debt;
                }
            } else {
                noDebtCount++;
            }
        });

        return {
            total: customers.length,
            totalRevenue,
            totalDebt,
            debtCount,
            overLimitCount,
            overLimitDebt,
            noDebtCount,
            ungroupedCount,
            topRevenueCount: Math.min(10, topRevenueCount),
            recentCount: Math.min(15, customers.length),
        };
    }, [customers]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new' && canCreate) {
                openModal();
                window.history.replaceState({}, '', '/customers');
            }
        }
    }, [canCreate]);

    const handleCopy = (text: string, key: string) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1800);
    };

    const handleSort = (field: CustomerSortField) => {
        if (activeFilter === 'TOP_REVENUE' || activeFilter === 'RECENT_ACTIVITY') {
            setActiveFilter('ALL');
        }
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder(field === 'totalDebt' || field === 'revenue' ? 'desc' : 'asc');
        }
    };

    const filteredAndSortedCustomers = useMemo(() => {
        let result = [...customers];

        // 1. Status / Segment Quick Filter
        switch (activeFilter) {
            case 'HAS_DEBT':
                result = result.filter(c => (Number(c.totalDebt) || 0) > 0);
                break;
            case 'OVER_LIMIT':
                result = result.filter(c => {
                    const debt = Number(c.totalDebt) || 0;
                    const limit = Number(c.creditLimit) || 0;
                    return debt > 0 && limit > 0 && debt > limit;
                });
                break;
            case 'NO_DEBT':
                result = result.filter(c => (Number(c.totalDebt) || 0) <= 0);
                break;
            case 'UNGROUPED':
                result = result.filter(c => !c.groupId);
                break;
            case 'TOP_REVENUE':
                result = result
                    .filter(c => (Number(c.revenue) || 0) > 0)
                    .sort((a, b) => (Number(b.revenue) || 0) - (Number(a.revenue) || 0))
                    .slice(0, 10);
                break;
            case 'RECENT_ACTIVITY':
                result = result
                    .sort((a, b) => new Date(b.lastActivityAt || b.createdAt).getTime() - new Date(a.lastActivityAt || a.createdAt).getTime())
                    .slice(0, 15);
                break;
            case 'ALL':
            default:
                break;
        }

        // 1.5. Group & Referrer Filter
        if (groupFilter !== 'ALL') {
            if (groupFilter === '__UNGROUPED__') {
                result = result.filter(c => !c.groupId);
            } else {
                result = result.filter(c => c.groupId === groupFilter);
            }
        }
        if (referrerFilter !== 'ALL') {
            if (referrerFilter === '__HAS_REFERRER__') {
                result = result.filter(c => !!c.referrerId);
            } else if (referrerFilter === '__NO_REFERRER__') {
                result = result.filter(c => !c.referrerId);
            } else {
                result = result.filter(c => c.referrerId === referrerFilter);
            }
        }

        // 2. Search Filter (Vietnamese diacritic-insensitive)
        if (searchTerm) {
            const lowerSearch = searchTerm.toLowerCase().trim();
            const normSearch = normalizeVi(lowerSearch);
            result = result.filter(c =>
                (c.code && normalizeVi(c.code).includes(normSearch)) ||
                (c.name && normalizeVi(c.name).includes(normSearch)) ||
                (c.shortName && normalizeVi(c.shortName).includes(normSearch)) ||
                (c.internationalName && normalizeVi(c.internationalName).includes(normSearch)) ||
                (c.email && c.email.toLowerCase().includes(lowerSearch)) ||
                (c.phone && c.phone.includes(lowerSearch)) ||
                (c.taxCode && c.taxCode.includes(lowerSearch)) ||
                (c.contactName && normalizeVi(c.contactName).includes(normSearch)) ||
                (c.group?.name && normalizeVi(c.group.name).includes(normSearch)) ||
                (c.referrer?.name && normalizeVi(c.referrer.name).includes(normSearch))
            );
        }

        // 3. Sorting
        if (activeFilter !== 'TOP_REVENUE' && activeFilter !== 'RECENT_ACTIVITY') {
            const effectiveSortField: CustomerSortField =
                (activeFilter === 'HAS_DEBT' || activeFilter === 'OVER_LIMIT') && sortField === 'createdAt'
                    ? 'totalDebt'
                    : sortField;
            const effectiveSortOrder: 'asc' | 'desc' =
                (activeFilter === 'HAS_DEBT' || activeFilter === 'OVER_LIMIT') && sortField === 'createdAt'
                    ? 'desc'
                    : sortOrder;

            result.sort((a, b) => {
                if (effectiveSortField === 'groupName' || effectiveSortField === 'referrerName') {
                    const strA = ((effectiveSortField === 'groupName' ? a.group?.name : a.referrer?.name) || '').trim();
                    const strB = ((effectiveSortField === 'groupName' ? b.group?.name : b.referrer?.name) || '').trim();
                    if (!strA && !strB) return 0;
                    if (!strA) return 1;
                    if (!strB) return -1;
                    const cmp = strA.localeCompare(strB, 'vi');
                    if (cmp !== 0) return effectiveSortOrder === 'asc' ? cmp : -cmp;
                    return (a.name || '').localeCompare(b.name || '', 'vi');
                }

                const aVal = a[effectiveSortField];
                const bVal = b[effectiveSortField];

                if (typeof aVal === 'number' || typeof bVal === 'number') {
                    const numA = Number(aVal) || 0;
                    const numB = Number(bVal) || 0;
                    return effectiveSortOrder === 'asc' ? numA - numB : numB - numA;
                }

                if (aVal instanceof Date || bVal instanceof Date) {
                    const timeA = aVal ? new Date(aVal as any).getTime() : 0;
                    const timeB = bVal ? new Date(bVal as any).getTime() : 0;
                    return effectiveSortOrder === 'asc' ? timeA - timeB : timeB - timeA;
                }

                const strA = (aVal != null ? String(aVal) : '').trim();
                const strB = (bVal != null ? String(bVal) : '').trim();
                return effectiveSortOrder === 'asc' ? strA.localeCompare(strB, 'vi') : strB.localeCompare(strA, 'vi');
            });
        }

        return result;
    }, [customers, searchTerm, activeFilter, sortField, sortOrder, groupFilter, referrerFilter]);

    const filteredTotals = useMemo(() => {
        let revenue = 0;
        let debt = 0;
        filteredAndSortedCustomers.forEach(c => {
            revenue += Number(c.revenue) || 0;
            const d = Number(c.totalDebt) || 0;
            if (d > 0) debt += d;
        });
        return { revenue, debt };
    }, [filteredAndSortedCustomers]);

    const hasActiveFilters = activeFilter !== 'ALL' || groupFilter !== 'ALL' || referrerFilter !== 'ALL' || Boolean(searchTerm.trim());

    const clearAllFilters = () => {
        setActiveFilter('ALL');
        setGroupFilter('ALL');
        setReferrerFilter('ALL');
        setSearchTerm('');
    };

    const handleExportExcel = async () => {
        try {
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('DanhSachKhachHang');
            ws.columns = [
                { header: 'STT', key: 'stt', width: 6 },
                { header: 'Mã KH', key: 'code', width: 14 },
                { header: 'Tên khách hàng', key: 'name', width: 38 },
                { header: 'Tên viết tắt', key: 'shortName', width: 20 },
                { header: 'Mã số thuế', key: 'taxCode', width: 16 },
                { header: 'Nhóm KH', key: 'group', width: 18 },
                { header: 'CTV / Giới thiệu', key: 'referrer', width: 20 },
                { header: 'Người liên hệ', key: 'contactName', width: 20 },
                { header: 'Số điện thoại', key: 'phone', width: 15 },
                { header: 'Email', key: 'email', width: 26 },
                { header: 'Địa chỉ', key: 'address', width: 38 },
                { header: 'Số HĐ', key: 'invoiceCount', width: 10 },
                { header: 'Doanh thu (VNĐ)', key: 'revenue', width: 18 },
                { header: 'Đã thanh toán (VNĐ)', key: 'paid', width: 18 },
                { header: 'Công nợ (VNĐ)', key: 'debt', width: 18 },
            ];
            ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
            ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };

            filteredAndSortedCustomers.forEach((c, idx) => {
                ws.addRow({
                    stt: idx + 1,
                    code: c.code || '',
                    name: c.name || '',
                    shortName: c.shortName || '',
                    taxCode: c.taxCode || '',
                    group: c.group?.name || '',
                    referrer: c.referrer?.name || '',
                    contactName: c.contactName || '',
                    phone: c.phone || '',
                    email: c.email || '',
                    address: c.address || '',
                    invoiceCount: c._count?.salesInvoices || 0,
                    revenue: Number(c.revenue) || 0,
                    paid: Number(c.paidAmount) || 0,
                    debt: Math.max(0, Number(c.totalDebt) || 0),
                });
            });

            ['M', 'N', 'O'].forEach(col => {
                ws.getColumn(col).numFmt = '#,##0';
            });

            const buffer = await wb.xlsx.writeBuffer();
            const dateTag = new Date().toISOString().slice(0, 10);
            saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `KhachHang_${dateTag}.xlsx`);
            toast.success(`Đã xuất ${filteredAndSortedCustomers.length} khách hàng ra file Excel`);
        } catch (err: any) {
            toast.error('Lỗi xuất Excel', err?.message || 'Không thể tạo file Excel');
        }
    };

    const statusStripTabs: SalesStatusTabItem[] = useMemo(() => {
        const tabs: SalesStatusTabItem[] = [
            {
                id: 'ALL',
                label: 'Tất cả',
                count: crmCounts.total,
                amount: crmCounts.totalRevenue,
                dotColor: '#059669',
                activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
            },
            {
                id: 'HAS_DEBT',
                label: 'Có công nợ',
                count: crmCounts.debtCount,
                amount: crmCounts.totalDebt,
                dotColor: '#f59e0b',
                activeClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
            },
        ];

        if (crmCounts.overLimitCount > 0) {
            tabs.push({
                id: 'OVER_LIMIT',
                label: 'Vượt hạn mức',
                count: crmCounts.overLimitCount,
                amount: crmCounts.overLimitDebt,
                dotColor: '#ef4444',
                activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
                alert: true,
            });
        }

        tabs.push(
            {
                id: 'TOP_REVENUE',
                label: 'Top doanh thu',
                count: crmCounts.topRevenueCount,
                dotColor: '#4f46e5',
                activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
            },
            {
                id: 'RECENT_ACTIVITY',
                label: 'Vừa tương tác',
                count: crmCounts.recentCount,
                dotColor: '#0ea5e9',
                activeClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
            },
            {
                id: 'UNGROUPED',
                label: 'Chưa phân nhóm',
                count: crmCounts.ungroupedCount,
                dotColor: '#64748b',
                activeClass: 'bg-slate-800 text-white border-slate-800 shadow-xs',
            }
        );

        return tabs;
    }, [crmCounts]);

    const { paginatedItems, paginationProps } = usePagination(filteredAndSortedCustomers, 15);

    const toggleSelectCustomer = (id: string) => {
        setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    const allPageSelected = paginatedItems.length > 0 && paginatedItems.every(c => selectedIds.includes(c.id));

    const toggleSelectPage = () => {
        if (allPageSelected) {
            const pageSet = new Set(paginatedItems.map(c => c.id));
            setSelectedIds(prev => prev.filter(id => !pageSet.has(id)));
        } else {
            const next = new Set(selectedIds);
            paginatedItems.forEach(c => next.add(c.id));
            setSelectedIds(Array.from(next));
        }
    };

    const refreshCatalogs = async () => {
        try {
            const [g, r] = await Promise.all([getCustomerGroups(), getCustomerReferrers()]);
            setGroups(g);
            setReferrers(r);
        } catch {
            // ignore
        }
    };

    const handleBulkAssign = async () => {
        if (selectedIds.length === 0) return;
        if (bulkGroupId === '__KEEP__' && bulkReferrerId === '__KEEP__') {
            toast.warning('Vui lòng chọn Nhóm khách hàng hoặc Người giới thiệu để gán.');
            return;
        }
        setIsBulkAssigning(true);
        try {
            const payload: { customerIds: string[]; groupId?: string | null; referrerId?: string | null } = {
                customerIds: selectedIds,
            };
            if (bulkGroupId !== '__KEEP__') {
                payload.groupId = bulkGroupId === '__CLEAR__' ? null : bulkGroupId;
            }
            if (bulkReferrerId !== '__KEEP__') {
                payload.referrerId = bulkReferrerId === '__CLEAR__' ? null : bulkReferrerId;
            }
            await bulkAssignCustomersMetadata(payload);

            const groupObj =
                bulkGroupId !== '__KEEP__' && bulkGroupId !== '__CLEAR__'
                    ? groups.find(g => g.id === bulkGroupId) || null
                    : null;
            const refObj =
                bulkReferrerId !== '__KEEP__' && bulkReferrerId !== '__CLEAR__'
                    ? referrers.find(r => r.id === bulkReferrerId) || null
                    : null;

            const selectedSet = new Set(selectedIds);
            setCustomers(prev =>
                prev.map(c => {
                    if (!selectedSet.has(c.id)) return c;
                    return {
                        ...c,
                        ...(bulkGroupId !== '__KEEP__'
                            ? {
                                  groupId: groupObj ? groupObj.id : null,
                                  group: groupObj
                                      ? { id: groupObj.id, code: groupObj.code, name: groupObj.name, color: groupObj.color }
                                      : null,
                              }
                            : {}),
                        ...(bulkReferrerId !== '__KEEP__'
                            ? {
                                  referrerId: refObj ? refObj.id : null,
                                  referrer: refObj
                                      ? {
                                            id: refObj.id,
                                            code: refObj.code,
                                            name: refObj.name,
                                            type: refObj.type,
                                            phone: refObj.phone,
                                            commissionRate: refObj.commissionRate,
                                            commissionBasis: refObj.commissionBasis,
                                        }
                                      : null,
                              }
                            : {}),
                    };
                })
            );
            toast.success(`Đã phân loại thành công ${selectedIds.length} khách hàng`);
            setSelectedIds([]);
            setBulkGroupId('__KEEP__');
            setBulkReferrerId('__KEEP__');
            refreshCatalogs();
        } catch (err: any) {
            toast.error('Lỗi gán hàng loạt', err.message || 'Không thể cập nhật');
        } finally {
            setIsBulkAssigning(false);
        }
    };

    const openModal = (customer?: CustomerWithStats) => {
        setTaxLookupMessage(null);
        setActiveTab('general');
        if (customer) {
            setEditingId(customer.id);
            setFormData({
                code: customer.code || '',
                name: customer.name || '',
                shortName: customer.shortName || '',
                internationalName: customer.internationalName || '',
                email: customer.email || '',
                phone: customer.phone || '',
                address: customer.address || '',
                billingAddress: customer.billingAddress || '',
                shippingAddress: customer.shippingAddress || '',
                taxCode: customer.taxCode || '',
                taxStatus: customer.taxStatus || '',
                contactName: customer.contactName || '',
                website: customer.website || '',
                businessType: customer.businessType || '',
                bankAccount: customer.bankAccount || '',
                bankName: customer.bankName || '',
                bankBranch: customer.bankBranch || '',
                paymentTerms: customer.paymentTerms || '',
                creditLimit: customer.creditLimit || 0,
                internalNotes: customer.internalNotes || '',
                groupId: customer.groupId || '',
                referrerId: customer.referrerId || '',
                referralCommissionRate:
                    customer.referralCommissionRate !== null && customer.referralCommissionRate !== undefined
                        ? String(customer.referralCommissionRate)
                        : '',
                referralNote: customer.referralNote || '',
            });
        } else {
            setEditingId(null);
            setFormData(emptyCustomerForm);
        }
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingId(null);
        setTaxLookupMessage(null);
    };

    const handleTaxLookup = async () => {
        if (!formData.taxCode?.trim()) {
            setTaxLookupMessage({ type: 'error', text: 'Vui lòng nhập Mã số thuế trước khi tra cứu.' });
            return;
        }

        setIsLookingUpTax(true);
        setTaxLookupMessage(null);

        try {
            const res = await lookupCustomerTaxCode(formData.taxCode.trim());
            if (res.success && res.data) {
                const { name, shortName, internationalName, address, status, id } = res.data;
                setFormData(prev => ({
                    ...prev,
                    taxCode: id || prev.taxCode,
                    name: name || prev.name,
                    shortName: shortName || prev.shortName,
                    internationalName: internationalName || prev.internationalName,
                    address: address || prev.address,
                    billingAddress: prev.billingAddress ? prev.billingAddress : (address || ''),
                    taxStatus: status || 'NNT đang hoạt động'
                }));
                setTaxLookupMessage({
                    type: 'success',
                    text: `Đã tìm thấy: ${name}${status ? ` (${status})` : ''}`
                });
            } else {
                setTaxLookupMessage({
                    type: 'error',
                    text: res.message || 'Không tìm thấy thông tin doanh nghiệp với MST này.'
                });
            }
        } catch (error: any) {
            setTaxLookupMessage({
                type: 'error',
                text: error.message || 'Lỗi khi tra cứu mã số thuế.'
            });
        } finally {
            setIsLookingUpTax(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (duplicateWarnings.length > 0) {
            toast.warning(
                'Cảnh báo trùng lặp dữ liệu',
                duplicateWarnings.map(w => w.message).join(' | ')
            );
            return;
        }
        setIsSubmitting(true);
        try {
            if (editingId) {
                const res = await updateCustomer(editingId, formData);
                setCustomers(customers.map(c => c.id === editingId ? { ...c, ...res } : c));
                toast.success('Cập nhật khách hàng thành công');
                refreshCatalogs();
            } else {
                const newCustomer = await createCustomer(formData);
                setCustomers([newCustomer as CustomerWithStats, ...customers]);
                toast.success('Thêm mới khách hàng thành công');
                refreshCatalogs();
                router.refresh();
            }
            closeModal();
        } catch (error: any) {
            toast.error('Lỗi lưu khách hàng', error.message || t('customers.errorSystem'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        const confirmed = await confirm({
            title: 'Xóa thông tin khách hàng',
            message: t('customers.confirmDelete') || 'Bạn có chắc chắn muốn xóa khách hàng này không? Dữ liệu liên quan có thể bị ảnh hưởng.',
            confirmText: 'Xác nhận xóa',
            variant: 'danger'
        });

        if (confirmed) {
            try {
                await deleteCustomer(id);
                setCustomers(customers.filter(c => c.id !== id));
                toast.success('Đã xóa khách hàng thành công');
            } catch (error: any) {
                console.error('Error deleting customer:', error);
                toast.error('Không thể xóa khách hàng', error.message || t('customers.errorSystem'));
            }
        }
    };

    return (
        <div className="flex flex-col gap-3.5">
            {/* Standard ERP Header Bar with Integrated Mode Switcher */}
            <PageHeader
                badge="CRM &amp; ĐỐI TÁC"
                tagline="Hệ sinh thái khách hàng B2B • Doanh thu, Công nợ &amp; CTV"
                title="Quản lý Khách hàng"
                count={customers.length}
                actions={
                    <div className="flex items-center gap-2 flex-wrap">
                        {/* Integrated Mode Switcher (saves a full horizontal bar!) */}
                        <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/90 shadow-2xs">
                            <button
                                type="button"
                                onClick={() => setPageMode('list')}
                                className={`h-[30px] px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                    pageMode === 'list'
                                        ? 'bg-white text-emerald-700 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Users size={13} />
                                <span>Danh sách</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setPageMode('reports')}
                                className={`h-[30px] px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                    pageMode === 'reports'
                                        ? 'bg-white text-indigo-700 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <HandCoins size={13} />
                                <span>Báo cáo CTV</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsGroupModalOpen(true)}
                            className="inline-flex items-center gap-1.5 h-[34px] px-2.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs"
                            title="Quản lý danh mục Nhóm khách hàng"
                        >
                            <FolderKanban size={13.5} className="text-emerald-600" />
                            <span className="hidden sm:inline">Nhóm KH</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 font-mono text-[10px]">{groups.length}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsReferrerModalOpen(true)}
                            className="inline-flex items-center gap-1.5 h-[34px] px-2.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 transition-all cursor-pointer shadow-2xs"
                            title="Quản lý Cộng tác viên &amp; Người giới thiệu"
                        >
                            <UserPlus size={13.5} className="text-indigo-600" />
                            <span className="hidden sm:inline">CTV</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 font-mono text-[10px]">{referrers.length}</span>
                        </button>

                        {pageMode === 'list' && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleExportExcel}
                                    className="inline-flex items-center gap-1.5 h-[34px] px-2.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs"
                                    title="Xuất danh sách khách hàng đang hiển thị ra Excel"
                                >
                                    <FileDown size={13.5} className="text-emerald-600" />
                                    <span className="hidden xl:inline">Excel</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setShowAnalytics(prev => !prev)}
                                    className={`inline-flex items-center gap-1.5 h-[34px] px-2.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                        showAnalytics
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-2xs'
                                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                    }`}
                                    title="Bật/Tắt Biểu đồ phân tích BI"
                                >
                                    <BarChart3 size={13.5} />
                                    <span className="hidden xl:inline">Biểu đồ</span>
                                    <span className={`w-1.5 h-1.5 rounded-full ${showAnalytics ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                                </button>
                            </>
                        )}

                        {canCreate && (
                            <button
                                onClick={() => openModal()}
                                className="inline-flex items-center gap-1.5 h-[34px] px-3.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm active:scale-95 transition-all cursor-pointer"
                            >
                                <Plus size={15} className="stroke-[3]" />
                                <span>{t('customers.addCustomer')}</span>
                            </button>
                        )}
                    </div>
                }
            />

            {pageMode === 'reports' ? (
                <CustomerReferralReportView
                    canEdit={canEdit}
                    canDelete={canDelete}
                    onJumpToListWithFilter={({ groupId, referrerId }) => {
                        setGroupFilter(groupId || 'ALL');
                        setReferrerFilter(referrerId || 'ALL');
                        setActiveFilter('ALL');
                        setPageMode('list');
                    }}
                    onOpenGroupManager={() => setIsGroupModalOpen(true)}
                    onOpenReferrerManager={() => setIsReferrerModalOpen(true)}
                />
            ) : (
                <>
            {/* BIỂU ĐỒ & PHÂN TÍCH BI TƯƠNG TÁC */}
            {showAnalytics && (
                <CustomerAnalyticsBar
                    customers={customers}
                    activeDebtFilter={activeDebtSegment}
                    onSelectDebtFilter={handleSelectDebtSegment}
                    onSelectCustomer={(c) => setQuickViewCustomer(c)}
                />
            )}

            {/* THANH TRẠNG THÁI & LỌC NHANH ĐỒNG BỘ ERP (THAY 4 THẺ LỚN) */}
            <SalesStatusStrip
                tabs={statusStripTabs}
                activeId={activeFilter}
                onChange={(id) => setActiveFilter(id as CustomerQuickFilter)}
                rightSlot={
                    <div className="flex items-center gap-3 text-[11px] font-mono">
                        <span className="text-slate-500">
                            DT lọc: <strong className="text-emerald-700 font-extrabold">{formatCompactVnd(filteredTotals.revenue)}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="text-slate-500">
                            Nợ lọc: <strong className={filteredTotals.debt > 0 ? 'text-rose-600 font-extrabold' : 'text-slate-700 font-bold'}>{formatCompactVnd(filteredTotals.debt)}</strong>
                        </span>
                    </div>
                }
            />

            {/* CONTAINER DỮ LIỆU CHÍNH */}
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* THANH TÌM KIẾM & BỘ LỌC CÔNG CỤ */}
                <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex flex-col gap-2">
                    <div className="flex flex-col xl:flex-row justify-between xl:items-center gap-2">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 flex-wrap">
                            <div className="relative w-full sm:w-[270px]">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Tìm Mã, Tên, MST, SĐT, Email, Nhóm..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full h-[34px] pl-8.5 pr-8 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/20 transition-all shadow-2xs"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchTerm('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </div>

                            {/* Lọc theo Nhóm KH */}
                            <select
                                value={groupFilter}
                                onChange={e => setGroupFilter(e.target.value)}
                                className={`h-[34px] px-2.5 text-xs rounded-lg border bg-white shadow-2xs focus:outline-none focus:border-emerald-600 cursor-pointer ${
                                    groupFilter !== 'ALL' ? 'border-emerald-500 text-emerald-800 font-bold bg-emerald-50/40' : 'border-slate-300 text-slate-700'
                                }`}
                            >
                                <option value="ALL">Tất cả nhóm KH</option>
                                {groups.map(g => (
                                    <option key={g.id} value={g.id}>
                                        Nhóm: {g.name} ({g.customerCount})
                                    </option>
                                ))}
                                <option value="__UNGROUPED__">Chưa phân nhóm</option>
                            </select>

                            {/* Lọc theo Người giới thiệu / CTV */}
                            <select
                                value={referrerFilter}
                                onChange={e => setReferrerFilter(e.target.value)}
                                className={`h-[34px] px-2.5 text-xs rounded-lg border bg-white shadow-2xs focus:outline-none focus:border-indigo-600 cursor-pointer ${
                                    referrerFilter !== 'ALL' ? 'border-indigo-500 text-indigo-800 font-bold bg-indigo-50/40' : 'border-slate-300 text-slate-700'
                                }`}
                            >
                                <option value="ALL">Tất cả nguồn CTV</option>
                                <option value="__HAS_REFERRER__">Có CTV / Giới thiệu</option>
                                <option value="__NO_REFERRER__">Khách trực tiếp</option>
                                {referrers.map(r => (
                                    <option key={r.id} value={r.id}>
                                        CTV: {r.name} ({r.customerCount})
                                    </option>
                                ))}
                            </select>

                            {/* Lọc theo Nhân viên phụ trách (Admin / Manager) */}
                            {isAdminOrManager && users && users.length > 0 && (
                                <select
                                    value={initialEmployeeId || ''}
                                    onChange={(e) => {
                                        const empId = e.target.value;
                                        router.push(empId ? `/customers?employeeId=${empId}` : '/customers');
                                    }}
                                    className={`h-[34px] px-2.5 text-xs rounded-lg border bg-white shadow-2xs focus:outline-none focus:border-emerald-600 cursor-pointer ${
                                        initialEmployeeId ? 'border-emerald-500 text-emerald-800 font-bold bg-emerald-50/40' : 'border-slate-300 text-slate-700'
                                    }`}
                                >
                                    <option value="">Tất cả nhân viên</option>
                                    {users.map((u: any) => (
                                        <option key={u.id} value={u.id}>NV: {u.name}</option>
                                    ))}
                                </select>
                            )}

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="h-[34px] px-2.5 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                    <RotateCcw size={12} />
                                    <span>Xóa lọc</span>
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0 justify-between sm:justify-end">
                            <span className="text-[11px] font-semibold text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs">
                                Hiển thị <span className="text-slate-900 font-bold font-mono">{filteredAndSortedCustomers.length}</span> / {customers.length} KH
                            </span>

                            {/* Switch View Mode */}
                            <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                        viewMode === 'table' ? 'bg-emerald-50 text-emerald-700 font-bold' : 'text-slate-400 hover:text-slate-700'
                                    }`}
                                    title="Chế độ bảng"
                                >
                                    <List size={15} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('grid')}
                                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                        viewMode === 'grid' ? 'bg-emerald-50 text-emerald-700 font-bold' : 'text-slate-400 hover:text-slate-700'
                                    }`}
                                    title="Chế độ lưới thẻ"
                                >
                                    <LayoutGrid size={15} />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* THANH GÁN NHÓM / CTV HÀNG LOẠT */}
                    {canEdit && selectedIds.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                                <CheckSquare size={15} className="text-indigo-600 shrink-0" />
                                <span>Đã chọn {selectedIds.length} khách hàng</span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds([])}
                                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline ml-1 cursor-pointer"
                                >
                                    Bỏ chọn
                                </button>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <select
                                    value={bulkGroupId}
                                    onChange={e => setBulkGroupId(e.target.value)}
                                    className="h-[32px] px-2 text-xs bg-white border border-indigo-200 rounded-lg"
                                >
                                    <option value="__KEEP__">-- Giữ nguyên Nhóm KH --</option>
                                    <option value="__CLEAR__">(Gỡ khỏi nhóm)</option>
                                    {groups.map(g => (
                                        <option key={g.id} value={g.id}>
                                            Gán nhóm: {g.name}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={bulkReferrerId}
                                    onChange={e => setBulkReferrerId(e.target.value)}
                                    className="h-[32px] px-2 text-xs bg-white border border-indigo-200 rounded-lg"
                                >
                                    <option value="__KEEP__">-- Giữ nguyên Người giới thiệu --</option>
                                    <option value="__CLEAR__">(Gỡ người giới thiệu)</option>
                                    {referrers.map(r => (
                                        <option key={r.id} value={r.id}>
                                            Gán CTV: {r.name} ({r.commissionRate}%)
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={handleBulkAssign}
                                    disabled={isBulkAssigning}
                                    className="h-[32px] px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    {isBulkAssigning ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                                    <span>Áp dụng cho {selectedIds.length} KH</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* CHẾ ĐỘ 1: BẢNG DỮ LIỆU B2B CRM TỐI ƯU */}
                {viewMode === 'table' && (
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full min-w-[1060px] text-left border-collapse">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-100/80">
                                    {canEdit && (
                                        <th className="py-2.5 pl-3.5 pr-1 w-[36px]">
                                            <button
                                                type="button"
                                                onClick={toggleSelectPage}
                                                className="text-slate-500 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
                                                title="Chọn tất cả trang này"
                                            >
                                                {allPageSelected ? <CheckSquare size={15} className="text-indigo-600" /> : <Square size={15} />}
                                            </button>
                                        </th>
                                    )}
                                    <th onClick={() => handleSort('code')} className="cursor-pointer select-none py-2.5 px-3 text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[98px] hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center gap-1">
                                            MÃ KH
                                            {sortField === 'code' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th onClick={() => handleSort('name')} className="cursor-pointer select-none py-2.5 px-3 text-[10.5px] font-bold text-slate-600 uppercase tracking-wider hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center gap-1">
                                            {t('customers.name')}
                                            {sortField === 'name' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th className="select-none py-2.5 px-3 text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[150px]">
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => handleSort('groupName')}
                                                className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-200/80 transition-colors cursor-pointer ${
                                                    sortField === 'groupName' ? 'text-emerald-700 bg-emerald-50/80' : ''
                                                }`}
                                                title="Sắp xếp theo Nhóm khách hàng"
                                            >
                                                <span>NHÓM</span>
                                                {sortField === 'groupName' ? (
                                                    sortOrder === 'asc' ? <ChevronUp size={11} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={11} className="text-emerald-600 stroke-[3]" />
                                                ) : <ArrowUpDown size={9} className="opacity-40" />}
                                            </button>
                                            <span className="text-slate-300">/</span>
                                            <button
                                                type="button"
                                                onClick={() => handleSort('referrerName')}
                                                className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-slate-200/80 transition-colors cursor-pointer ${
                                                    sortField === 'referrerName' ? 'text-indigo-700 bg-indigo-50/80' : ''
                                                }`}
                                                title="Sắp xếp theo CTV / Người giới thiệu"
                                            >
                                                <span>CTV</span>
                                                {sortField === 'referrerName' ? (
                                                    sortOrder === 'asc' ? <ChevronUp size={11} className="text-indigo-600 stroke-[3]" /> : <ChevronDown size={11} className="text-indigo-600 stroke-[3]" />
                                                ) : <ArrowUpDown size={9} className="opacity-40" />}
                                            </button>
                                        </div>
                                    </th>

                                    <th onClick={() => handleSort('taxCode')} className="cursor-pointer select-none py-2.5 px-3 text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[125px] hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center gap-1">
                                            MST
                                            {sortField === 'taxCode' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th onClick={() => handleSort('phone')} className="cursor-pointer select-none py-2.5 px-3 text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[225px] hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center gap-1">
                                            LIÊN HỆ &amp; ĐỊA CHỈ
                                            {sortField === 'phone' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th onClick={() => handleSort('revenue')} className="cursor-pointer select-none py-2.5 px-3 text-right text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[135px] hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center justify-end gap-1">
                                            DOANH THU
                                            {sortField === 'revenue' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th onClick={() => handleSort('totalDebt')} className="cursor-pointer select-none py-2.5 px-3 text-right text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[130px] hover:bg-slate-200/60 transition-colors">
                                        <div className="flex items-center justify-end gap-1">
                                            CÔNG NỢ
                                            {sortField === 'totalDebt' ? (
                                                sortOrder === 'asc' ? <ChevronUp size={12} className="text-emerald-600 stroke-[3]" /> : <ChevronDown size={12} className="text-emerald-600 stroke-[3]" />
                                            ) : <ArrowUpDown size={10} className="opacity-30" />}
                                        </div>
                                    </th>

                                    <th className="py-2.5 px-3 text-right text-[10.5px] font-bold text-slate-600 uppercase tracking-wider w-[96px]">
                                        {t('customers.action')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedItems.length === 0 ? (
                                    <tr>
                                        <td colSpan={canEdit ? 9 : 8} className="py-12 text-center text-slate-400">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                    <Search size={18} />
                                                </div>
                                                <p className="text-xs font-semibold text-slate-600">{t('customers.empty')}</p>
                                                <p className="text-[11px] text-slate-400">Không tìm thấy khách hàng nào phù hợp với bộ lọc.</p>
                                                {hasActiveFilters && (
                                                    <button
                                                        type="button"
                                                        onClick={clearAllFilters}
                                                        className="mt-1 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                                                    >
                                                        Xóa bộ lọc hiện tại
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedItems.map(customer => {
                                        const initials = getInitials(customer.name);
                                        const avatarStyle = getAvatarStyle(customer.id);
                                        const codeKey = `code-${customer.id}`;
                                        const taxKey = `tax-${customer.id}`;
                                        const debt = Number(customer.totalDebt) || 0;
                                        const rev = Number(customer.revenue) || 0;
                                        const limit = Number(customer.creditLimit) || 0;
                                        const isDebt = debt > 0;
                                        const isOverLimit = isDebt && limit > 0 && debt > limit;
                                        const invoiceCount = customer._count?.salesInvoices || 0;
                                        const isSelected = selectedIds.includes(customer.id);

                                        return (
                                            <tr key={customer.id} className={`transition-colors group ${isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50/90'}`}>
                                                {canEdit && (
                                                    <td className="py-2.5 pl-3.5 pr-1 align-middle">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleSelectCustomer(customer.id)}
                                                            className="text-slate-400 hover:text-indigo-600 flex items-center justify-center cursor-pointer"
                                                        >
                                                            {isSelected ? <CheckSquare size={15} className="text-indigo-600" /> : <Square size={15} />}
                                                        </button>
                                                    </td>
                                                )}
                                                {/* MÃ KH */}
                                                <td className="py-2.5 px-3 align-middle">
                                                    <span
                                                        onClick={() => handleCopy(customer.code || '', codeKey)}
                                                        className="font-mono text-[11px] font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 hover:text-emerald-700 rounded border border-slate-200 shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                                                        title="Click để sao chép"
                                                    >
                                                        {customer.code || '--'}
                                                        {copiedKey === codeKey && <Check size={10} className="text-emerald-600" />}
                                                    </span>
                                                </td>

                                                {/* TÊN KHÁCH HÀNG */}
                                                <td className="py-2.5 px-3 align-middle">
                                                    <div className="flex items-center gap-2.5">
                                                        <div
                                                            style={avatarStyle}
                                                            className="w-8 h-8 rounded-lg text-white font-bold text-[11px] flex items-center justify-center shadow-2xs shrink-0"
                                                        >
                                                            {initials}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/customers/${customer.id}`}
                                                                className="text-slate-900 font-bold text-xs hover:text-emerald-700 transition-colors block truncate max-w-[260px] xl:max-w-[340px]"
                                                                title={customer.name}
                                                            >
                                                                {customer.name}
                                                            </Link>
                                                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                                {customer.shortName && (
                                                                    <span className="text-[11px] text-slate-500 font-normal truncate max-w-[180px]">
                                                                        ({customer.shortName})
                                                                    </span>
                                                                )}
                                                                {customer.contactName && (
                                                                    <span className="text-[11px] text-slate-500 font-normal">
                                                                        • LH: {customer.contactName}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* NHÓM KH / CTV */}
                                                <td className="py-2.5 px-3 align-middle">
                                                    {customer.group || customer.referrer ? (
                                                        <div className="flex flex-col items-start gap-1">
                                                            {customer.group && (
                                                                <span
                                                                    onClick={() => setGroupFilter(customer.group!.id)}
                                                                    style={{ backgroundColor: customer.group.color || '#059669' }}
                                                                    className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white cursor-pointer hover:opacity-90 shadow-2xs max-w-[138px] truncate"
                                                                    title={`Nhóm KH: ${customer.group.name} (Click để lọc)`}
                                                                >
                                                                    {customer.group.name}
                                                                </span>
                                                            )}
                                                            {customer.referrer && (
                                                                <span
                                                                    onClick={() => setReferrerFilter(customer.referrer!.id)}
                                                                    className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100 max-w-[138px]"
                                                                    title={`Người giới thiệu: ${customer.referrer.name} (Hoa hồng ${customer.referralCommissionRate ?? customer.referrer.commissionRate}%)`}
                                                                >
                                                                    <UserPlus size={9} className="shrink-0" />
                                                                    <span className="truncate">{customer.referrer.name}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-slate-300 text-xs">-</span>
                                                            {canEdit && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openModal(customer)}
                                                                    className="opacity-0 group-hover:opacity-100 text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline transition-opacity cursor-pointer"
                                                                    title="Gán Nhóm KH / Người giới thiệu"
                                                                >
                                                                    + Phân loại
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>

                                                {/* MÃ SỐ THUẾ */}
                                                <td className="py-2.5 px-3 align-middle">
                                                    {customer.taxCode ? (
                                                        <span
                                                            onClick={() => handleCopy(customer.taxCode || '', taxKey)}
                                                            className="font-mono text-[11px] font-medium text-slate-800 bg-slate-50 hover:bg-emerald-50 px-2 py-0.5 rounded border border-slate-200 inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                                                            title="Click để sao chép"
                                                        >
                                                            {customer.taxCode}
                                                            {copiedKey === taxKey && <Check size={10} className="text-emerald-600" />}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-300 text-xs">-</span>
                                                    )}
                                                </td>

                                                {/* LIÊN HỆ & ĐỊA CHỈ (Gộp gọn SĐT + Gọi + Email + Địa chỉ) */}
                                                <td className="py-2.5 px-3 align-middle text-xs">
                                                    <div className="space-y-0.5 max-w-[215px]">
                                                        {customer.phone && (
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-mono font-semibold text-slate-800 text-[11.5px]">{customer.phone}</span>
                                                                <ClickToCallButton phoneNumber={customer.phone} size="xs" />
                                                            </div>
                                                        )}
                                                        {customer.email && (
                                                            <div className="truncate text-[11px] text-slate-700 font-medium" title={customer.email}>
                                                                {customer.email}
                                                            </div>
                                                        )}
                                                        {customer.address && (
                                                            <div className="truncate text-[10.5px] text-slate-400" title={customer.address}>
                                                                {customer.address}
                                                            </div>
                                                        )}
                                                        {!customer.phone && !customer.email && !customer.address && (
                                                            <span className="text-slate-300 text-xs">-</span>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* DOANH THU & SỐ HÓA ĐƠN */}
                                                <td className="py-2.5 px-3 align-middle text-right">
                                                    {rev > 0 ? (
                                                        <div>
                                                            <div className="font-mono text-xs font-extrabold text-emerald-700 whitespace-nowrap">
                                                                {formatMoney(rev)}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                                {invoiceCount} hóa đơn
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-xs text-slate-400">0 ₫</span>
                                                    )}
                                                </td>

                                                {/* CÔNG NỢ & CẢNH BÁO HẠN MỨC */}
                                                <td className="py-2.5 px-3 align-middle text-right">
                                                    {isDebt ? (
                                                        <div className="flex flex-col items-end gap-0.5">
                                                            <span
                                                                className={`font-mono text-xs font-bold px-2 py-0.5 rounded border inline-block whitespace-nowrap ${
                                                                    isOverLimit
                                                                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                                                                        : 'bg-amber-50/90 border-amber-300/80 text-amber-800'
                                                                }`}
                                                            >
                                                                {formatMoney(debt)}
                                                            </span>
                                                            {isOverLimit && (
                                                                <span className="text-[9.5px] font-bold text-rose-600 uppercase tracking-wide">
                                                                    Vượt hạn mức
                                                                </span>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-xs text-slate-400">0 ₫</span>
                                                    )}
                                                </td>

                                                {/* CỤM THAO TÁC */}
                                                <td className="py-2.5 px-3 align-middle text-right">
                                                    <div className="flex items-center justify-end gap-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setQuickViewCustomer(customer)}
                                                            style={{ color: '#05A613' }}
                                                            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-emerald-50 transition-colors cursor-pointer"
                                                            title="Xem nhanh (không rời trang)"
                                                            aria-label={`Xem nhanh khách hàng ${customer.name}`}
                                                        >
                                                            <Eye size={15} />
                                                        </button>

                                                        <Link
                                                            href={`/customers/${customer.id}`}
                                                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                                                            title="Xem chi tiết hồ sơ 360°"
                                                            aria-label={`Xem chi tiết hồ sơ ${customer.name}`}
                                                        >
                                                            <ExternalLink size={14} />
                                                        </Link>

                                                        {canEdit && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openModal(customer)}
                                                                style={{ color: '#d97706' }}
                                                                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-amber-50 transition-colors cursor-pointer"
                                                                title={t('customers.edit')}
                                                                aria-label={`Sửa khách hàng ${customer.name}`}
                                                            >
                                                                <Edit size={15} />
                                                            </button>
                                                        )}

                                                        {canDelete && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(customer.id)}
                                                                style={{ color: '#dc2626' }}
                                                                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-rose-50 transition-colors cursor-pointer"
                                                                title={t('customers.delete')}
                                                                aria-label={`Xóa khách hàng ${customer.name}`}
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* CHẾ ĐỘ 2: LƯỚI THẺ KHÁCH HÀNG (NÂNG CẤP HIỂN THỊ DOANH THU + CÔNG NỢ) */}
                {viewMode === 'grid' && (
                    <div className="p-4 bg-slate-50/60">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {paginatedItems.map(customer => {
                                const initials = getInitials(customer.name);
                                const avatarStyle = getAvatarStyle(customer.id);
                                const debt = Number(customer.totalDebt) || 0;
                                const rev = Number(customer.revenue) || 0;
                                const isDebt = debt > 0;
                                const invoiceCount = customer._count?.salesInvoices || 0;

                                return (
                                    <div key={customer.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:shadow-md hover:border-emerald-200 transition-all flex flex-col justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div style={avatarStyle} className="w-10 h-10 rounded-xl text-white font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
                                                {initials}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                                        {customer.code || '--'}
                                                    </span>
                                                    {customer.taxCode && (
                                                        <span className="font-mono text-[10px] text-slate-500">
                                                            MST: {customer.taxCode}
                                                        </span>
                                                    )}
                                                </div>
                                                <Link href={`/customers/${customer.id}`} className="font-bold text-xs text-slate-900 hover:text-emerald-700 block truncate mt-1" title={customer.name}>
                                                    {customer.name}
                                                </Link>
                                                {(customer.group || customer.referrer) && (
                                                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                                                        {customer.group && (
                                                            <span
                                                                style={{ backgroundColor: customer.group.color || '#059669' }}
                                                                className="text-[10px] font-bold px-1.5 py-0.2 rounded-full text-white"
                                                            >
                                                                {customer.group.name}
                                                            </span>
                                                        )}
                                                        {customer.referrer && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                                                                <UserPlus size={9} />
                                                                {customer.referrer.name}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="bg-emerald-50/60 p-2.5 rounded-lg border border-emerald-100">
                                                <span className="text-[10px] font-bold uppercase text-emerald-700 block">Doanh thu ({invoiceCount} HĐ)</span>
                                                <span className="font-mono font-extrabold text-xs text-emerald-800 block mt-0.5">
                                                    {formatMoney(rev)}
                                                </span>
                                            </div>
                                            <div className={`p-2.5 rounded-lg border ${isDebt ? 'bg-rose-50/70 border-rose-200/80' : 'bg-slate-50 border-slate-100'}`}>
                                                <span className={`text-[10px] font-bold uppercase block ${isDebt ? 'text-rose-700' : 'text-slate-500'}`}>Công nợ</span>
                                                <span className={`font-mono font-extrabold text-xs block mt-0.5 ${isDebt ? 'text-rose-600' : 'text-slate-600'}`}>
                                                    {formatMoney(debt)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setQuickViewCustomer(customer)}
                                                    style={{ color: '#05A613' }}
                                                    className="text-xs font-bold flex items-center gap-1 hover:underline cursor-pointer"
                                                >
                                                    <Eye size={13} />
                                                    <span>Xem nhanh</span>
                                                </button>
                                                <span className="text-slate-300">•</span>
                                                <Link href={`/customers/${customer.id}`} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
                                                    <span>Hồ sơ 360°</span>
                                                    <ArrowRight size={12} />
                                                </Link>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                {customer.phone && <ClickToCallButton phoneNumber={customer.phone} size="xs" />}
                                                {canEdit && (
                                                    <button type="button" onClick={() => openModal(customer)} style={{ color: '#d97706' }} className="p-1.5 hover:bg-amber-50 rounded cursor-pointer">
                                                        <Edit size={14} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button type="button" onClick={() => handleDelete(customer.id)} style={{ color: '#dc2626' }} className="p-1.5 hover:bg-rose-50 rounded cursor-pointer">
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* PHÂN TRANG */}
                <div className="p-3 border-t border-slate-200/90 bg-slate-50/70">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>
                </>
            )}

            {/* XEM NHANH KHÁCH HÀNG (DRAWER) */}
            <CustomerQuickViewDrawer
                isOpen={!!quickViewCustomer}
                onClose={() => setQuickViewCustomer(null)}
                customer={quickViewCustomer}
                onEdit={openModal}
                canEdit={canEdit}
                getAvatarStyle={getAvatarStyle}
                getInitials={getInitials}
            />

            {/* MODAL THÊM / SỬA KHÁCH HÀNG */}
            <Modal
                isOpen={isModalOpen}
                onClose={closeModal}
                title={
                    <div>
                        <span>{editingId ? 'Cập Nhật Hồ Sơ Khách Hàng' : 'Thêm Mới Khách Hàng'}</span>
                        <p className="text-[11px] font-normal text-slate-500 mt-0.5 m-0">
                            Nhập mã số thuế để tra cứu tự động hoặc điền thông tin chi tiết
                        </p>
                    </div>
                }
                maxWidth="850px"
                footer={
                    <div className="flex justify-between items-center gap-3">
                        <div className="text-xs text-slate-500">
                            <span className="font-semibold">{activeTab === 'general' ? 'Bước 1/4' : activeTab === 'contact' ? 'Bước 2/4' : activeTab === 'financial' ? 'Bước 3/4' : 'Bước 4/4'}</span>: {
                                activeTab === 'general' ? 'Thông tin chung & Thuế' : activeTab === 'contact' ? 'Liên hệ & Địa chỉ' : activeTab === 'financial' ? 'Tài chính' : 'Ghi chú'
                            }
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={closeModal}
                                disabled={isSubmitting}
                                className="h-[34px] px-4 border border-slate-300 rounded-lg hover:bg-white text-xs font-semibold text-slate-700 transition-all cursor-pointer"
                            >
                                {t('customers.cancel')}
                            </button>
                            <button
                                type="submit"
                                form="customerForm"
                                disabled={isSubmitting}
                                style={{ backgroundColor: '#05A613' }}
                                className="h-[34px] px-5 text-white rounded-lg hover:opacity-90 disabled:opacity-50 text-xs font-bold shadow-xs transition-all cursor-pointer"
                            >
                                {isSubmitting ? 'Đang lưu...' : t('customers.save')}
                            </button>
                        </div>
                    </div>
                }
            >
                        {/* Thanh tra cứu MST tự động */}
                        <div style={{ backgroundColor: '#ecfdf5', borderBottom: '1px solid #a7f3d0' }} className="px-4 sm:px-5 py-2.5 -mx-4 -mt-4 sm:-mx-5 sm:-mt-5 mb-4">
                            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                                <div className="flex-1 flex items-center bg-white rounded-lg border border-emerald-300 px-2.5 py-1 shadow-2xs focus-within:ring-1 focus-within:ring-emerald-500 h-[34px]">
                                    <Sparkles style={{ color: '#05A613' }} className="mr-2 shrink-0" size={15} />
                                    <input
                                        type="text"
                                        placeholder="Nhập Mã số thuế để tự động tra cứu thông tin..."
                                        value={formData.taxCode || ''}
                                        onChange={e => setFormData({ ...formData, taxCode: e.target.value })}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleTaxLookup(); } }}
                                        className="w-full bg-transparent border-none outline-none text-xs font-medium text-slate-800 placeholder-slate-400 font-mono"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleTaxLookup}
                                    disabled={isLookingUpTax || !formData.taxCode?.trim()}
                                    style={{ backgroundColor: '#05A613' }}
                                    className="h-[34px] hover:opacity-90 text-white px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs shrink-0 transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isLookingUpTax ? (
                                        <>
                                            <Loader2 className="animate-spin" size={14} />
                                            <span>Đang tra cứu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Search size={14} />
                                            <span>Tra cứu</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {taxLookupMessage && (
                                <div className={`mt-2 p-2 rounded-lg text-xs font-medium flex items-center gap-2 ${
                                    taxLookupMessage.type === 'success' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-rose-100 text-rose-800 border border-rose-300'
                                }`}>
                                    {taxLookupMessage.type === 'success' ? <CheckCircle2 size={14} className="shrink-0 text-emerald-700" /> : <AlertCircle size={14} className="shrink-0 text-rose-700" />}
                                    <span>{taxLookupMessage.text}</span>
                                </div>
                            )}

                            {duplicateWarnings.length > 0 && (
                                <div className="mt-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col gap-1.5 shadow-2xs">
                                    <div className="font-bold flex items-center gap-1.5 text-rose-900">
                                        <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                        <span>PHÁT HIỆN TRÙNG LẶP DỮ LIỆU ({duplicateWarnings.length})</span>
                                    </div>
                                    {duplicateWarnings.map((w, idx) => (
                                        <div key={idx} className="text-rose-700 font-medium pl-5">
                                            • {w.message}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Tabs Header */}
                        <div className="flex border-b border-slate-200 px-4 bg-slate-50 gap-1 overflow-x-auto hide-scrollbar">
                            <button
                                type="button"
                                onClick={() => setActiveTab('general')}
                                style={activeTab === 'general' ? { borderColor: '#05A613', color: '#05A613', backgroundColor: '#ffffff' } : {}}
                                className="py-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer text-slate-500 hover:text-slate-800"
                            >
                                <Building2 size={14} /> Thông Tin Chung &amp; Thuế
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('contact')}
                                style={activeTab === 'contact' ? { borderColor: '#05A613', color: '#05A613', backgroundColor: '#ffffff' } : {}}
                                className="py-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer text-slate-500 hover:text-slate-800"
                            >
                                <Phone size={14} /> Liên Hệ &amp; Địa Chỉ
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('financial')}
                                style={activeTab === 'financial' ? { borderColor: '#05A613', color: '#05A613', backgroundColor: '#ffffff' } : {}}
                                className="py-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer text-slate-500 hover:text-slate-800"
                            >
                                <CreditCard size={14} /> Tài Chính &amp; Ngân Hàng
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('notes')}
                                style={activeTab === 'notes' ? { borderColor: '#05A613', color: '#05A613', backgroundColor: '#ffffff' } : {}}
                                className="py-2.5 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer text-slate-500 hover:text-slate-800"
                            >
                                <FileText size={14} /> Ghi Chú
                            </button>
                        </div>

                        {/* Form Body */}
                        <form id="customerForm" onSubmit={handleSubmit} className="p-4 overflow-y-auto space-y-3" style={{ maxHeight: 'calc(92vh - 220px)' }}>
                            {activeTab === 'general' && (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Mã Khách Hàng
                                                {duplicateWarnings.some(w => w.field === 'code') && <span className="text-rose-600 ml-1 font-bold">(Trùng mã)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.code || ''}
                                                onChange={e => setFormData({ ...formData, code: e.target.value })}
                                                placeholder="Tự động sinh (KH-xxxx)"
                                                className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all font-mono text-slate-900 bg-white ${
                                                    duplicateWarnings.some(w => w.field === 'code')
                                                        ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                                                        : 'border-slate-300 focus:border-emerald-600'
                                                }`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Mã Số Thuế
                                                {duplicateWarnings.some(w => w.field === 'taxCode') && <span className="text-rose-600 ml-1 font-bold">(Trùng MST)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.taxCode || ''}
                                                onChange={e => setFormData({ ...formData, taxCode: e.target.value })}
                                                placeholder="Ví dụ: 0101248141"
                                                className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all font-mono text-slate-900 bg-white ${
                                                    duplicateWarnings.some(w => w.field === 'taxCode')
                                                        ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                                                        : 'border-slate-300 focus:border-emerald-600'
                                                }`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Trạng Thái MST</label>
                                            <input
                                                type="text"
                                                value={formData.taxStatus || ''}
                                                onChange={e => setFormData({ ...formData, taxStatus: e.target.value })}
                                                placeholder="NNT đang hoạt động"
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-slate-50"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Tên Khách Hàng / Công Ty <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.name || ''}
                                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Tên đầy đủ theo đăng ký kinh doanh..."
                                            className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 font-bold text-slate-900 bg-white"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Tên Viết Tắt / Giao Dịch</label>
                                            <input
                                                type="text"
                                                value={formData.shortName || ''}
                                                onChange={e => setFormData({ ...formData, shortName: e.target.value })}
                                                placeholder="Ví dụ: FPT CORP, VINAMILK"
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Tên Quốc Tế</label>
                                            <input
                                                type="text"
                                                value={formData.internationalName || ''}
                                                onChange={e => setFormData({ ...formData, internationalName: e.target.value })}
                                                placeholder="International / English name..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Ngành Nghề / Lĩnh Vực Hoạt Động</label>
                                        <input
                                            type="text"
                                            value={formData.businessType || ''}
                                            onChange={e => setFormData({ ...formData, businessType: e.target.value })}
                                            placeholder="Ví dụ: Công nghệ thông tin, Xây dựng, Bán lẻ..."
                                            className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                        />
                                    </div>

                                    {/* PHÂN LOẠI NHÓM KH & NGƯỜI GIỚI THIỆU / CTV */}
                                    <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                                                <UserPlus size={14} className="text-indigo-600" />
                                                Phân Loại Nhóm &amp; Người Giới Thiệu (CTV / Hoa Hồng)
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-[11px] font-bold text-slate-700">Nhóm Khách Hàng</label>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsGroupModalOpen(true)}
                                                        className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                                                    >
                                                        + Quản lý nhóm
                                                    </button>
                                                </div>
                                                <select
                                                    value={formData.groupId || ''}
                                                    onChange={e => setFormData({ ...formData, groupId: e.target.value })}
                                                    className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                                >
                                                    <option value="">-- Chưa phân nhóm --</option>
                                                    {groups.map(g => (
                                                        <option key={g.id} value={g.id}>
                                                            {g.name} {g.code ? `(${g.code})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-[11px] font-bold text-slate-700">Người Giới Thiệu / CTV</label>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsReferrerModalOpen(true)}
                                                        className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                                    >
                                                        + Quản lý CTV
                                                    </button>
                                                </div>
                                                <select
                                                    value={formData.referrerId || ''}
                                                    onChange={e => setFormData({ ...formData, referrerId: e.target.value })}
                                                    className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-600 text-slate-900 bg-white"
                                                >
                                                    <option value="">-- Khách trực tiếp (không có CTV) --</option>
                                                    {referrers.map(r => (
                                                        <option key={r.id} value={r.id}>
                                                            {r.name} ({REFERRER_TYPE_META[r.type]?.shortLabel || 'CTV'} • HH {r.commissionRate}%)
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {formData.referrerId && (
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                                <div>
                                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                                        % Hoa hồng riêng (nếu khác mặc định)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={100}
                                                        step={0.5}
                                                        value={formData.referralCommissionRate ?? ''}
                                                        onChange={e => setFormData({ ...formData, referralCommissionRate: e.target.value })}
                                                        placeholder={`Mặc định: ${referrers.find(r => r.id === formData.referrerId)?.commissionRate ?? 0}%`}
                                                        className="w-full h-[34px] border border-indigo-200 rounded-lg px-2.5 text-xs font-mono outline-none focus:border-indigo-600 text-slate-900 bg-white"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                                        Ghi chú thỏa thuận giới thiệu
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={formData.referralNote || ''}
                                                        onChange={e => setFormData({ ...formData, referralNote: e.target.value })}
                                                        placeholder="VD: Giới thiệu qua dự án tổng đài Q4, chia hoa hồng đợt đầu..."
                                                        className="w-full h-[34px] border border-indigo-200 rounded-lg px-2.5 text-xs outline-none focus:border-indigo-600 text-slate-900 bg-white"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'contact' && (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Người Đại Diện / Người Liên Hệ Chính</label>
                                            <input
                                                type="text"
                                                value={formData.contactName || ''}
                                                onChange={e => setFormData({ ...formData, contactName: e.target.value })}
                                                placeholder="Họ và tên người đại diện"
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Số Điện Thoại
                                                {duplicateWarnings.some(w => w.field === 'phone') && <span className="text-rose-600 ml-1 font-bold">(Trùng SĐT)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={formData.phone || ''}
                                                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                                placeholder="0987xxxxxx"
                                                className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none font-mono text-slate-900 bg-white ${
                                                    duplicateWarnings.some(w => w.field === 'phone')
                                                        ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                                                        : 'border-slate-300 focus:border-emerald-600'
                                                }`}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                Email Doanh Nghiệp / Liên Hệ
                                                {duplicateWarnings.some(w => w.field === 'email') && <span className="text-rose-600 ml-1 font-bold">(Trùng Email)</span>}
                                            </label>
                                            <input
                                                type="email"
                                                value={formData.email || ''}
                                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                placeholder="contact@company.com"
                                                className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none text-slate-900 bg-white ${
                                                    duplicateWarnings.some(w => w.field === 'email')
                                                        ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                                                        : 'border-slate-300 focus:border-emerald-600'
                                                }`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Website</label>
                                            <input
                                                type="text"
                                                value={formData.website || ''}
                                                onChange={e => setFormData({ ...formData, website: e.target.value })}
                                                placeholder="https://company.com"
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Địa Chỉ Trụ Sở / Đăng Ký Kinh Doanh</label>
                                        <input
                                            type="text"
                                            value={formData.address || ''}
                                            onChange={e => setFormData({ ...formData, address: e.target.value })}
                                            placeholder="Địa chỉ trụ sở chính..."
                                            className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Địa Chỉ Xuất Hóa Đơn</label>
                                            <input
                                                type="text"
                                                value={formData.billingAddress || ''}
                                                onChange={e => setFormData({ ...formData, billingAddress: e.target.value })}
                                                placeholder="Địa chỉ ghi trên hóa đơn GTGT..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Địa Chỉ Giao Hàng</label>
                                            <input
                                                type="text"
                                                value={formData.shippingAddress || ''}
                                                onChange={e => setFormData({ ...formData, shippingAddress: e.target.value })}
                                                placeholder="Kho hàng / Địa chỉ nhận hàng..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'financial' && (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Ngân Hàng Giao Dịch</label>
                                            <input
                                                type="text"
                                                value={formData.bankName || ''}
                                                onChange={e => setFormData({ ...formData, bankName: e.target.value })}
                                                placeholder="Ví dụ: Vietcombank, Techcombank, MB Bank..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Số Tài Khoản Ngân Hàng</label>
                                            <input
                                                type="text"
                                                value={formData.bankAccount || ''}
                                                onChange={e => setFormData({ ...formData, bankAccount: e.target.value })}
                                                placeholder="Số tài khoản ngân hàng..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none font-mono focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Chi Nhánh Ngân Hàng</label>
                                        <input
                                            type="text"
                                            value={formData.bankBranch || ''}
                                            onChange={e => setFormData({ ...formData, bankBranch: e.target.value })}
                                            placeholder="Ví dụ: Chi nhánh TP.HCM, Chi nhánh Hà Nội..."
                                            className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Điều Khoản Thanh Toán</label>
                                            <input
                                                type="text"
                                                value={formData.paymentTerms || ''}
                                                onChange={e => setFormData({ ...formData, paymentTerms: e.target.value })}
                                                placeholder="Ví dụ: Thanh toán ngay, Gối đầu 30 ngày..."
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">Hạn Mức Công Nợ (VNĐ)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1000"
                                                value={formData.creditLimit || ''}
                                                onChange={e => setFormData({ ...formData, creditLimit: parseFloat(e.target.value) || 0 })}
                                                placeholder="0"
                                                className="w-full h-[34px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs outline-none font-mono focus:border-emerald-600 text-slate-900 bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'notes' && (
                                <div className="space-y-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">Ghi Chú Nội Bộ</label>
                                        <textarea
                                            rows={4}
                                            value={formData.internalNotes || ''}
                                            onChange={e => setFormData({ ...formData, internalNotes: e.target.value })}
                                            placeholder="Nhập các thông tin lưu ý đặc biệt, chính sách riêng dành cho khách hàng này..."
                                            className="w-full border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-emerald-600 resize-none text-slate-900 bg-white placeholder:text-slate-400"
                                        />
                                    </div>
                                </div>
                            )}
                        </form>
            </Modal>

            {/* MODAL QUẢN LÝ NHÓM KHÁCH HÀNG */}
            <CustomerGroupManagerModal
                isOpen={isGroupModalOpen}
                onClose={() => setIsGroupModalOpen(false)}
                groups={groups}
                onGroupsChange={setGroups}
                canEdit={canEdit}
                canDelete={canDelete}
                onFilterByGroup={(gid) => {
                    setGroupFilter(gid);
                    setPageMode('list');
                }}
            />

            {/* MODAL QUẢN LÝ NGƯỜI GIỚI THIỆU / CTV */}
            <CustomerReferrerManagerModal
                isOpen={isReferrerModalOpen}
                onClose={() => setIsReferrerModalOpen(false)}
                referrers={referrers}
                onReferrersChange={setReferrers}
                users={users}
                canEdit={canEdit}
                canDelete={canDelete}
                onFilterByReferrer={(rid) => {
                    setReferrerFilter(rid);
                    setPageMode('list');
                }}
            />
        </div>
    );
}
