'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
    Search,
    Loader2,
    User,
    Building2,
    FileText,
    ShoppingCart,
    Receipt,
    Calculator,
    FileSignature,
    CheckSquare,
    X,
    Target,
    Package,
    ArrowLeft,
    WalletCards,
    Sparkles,
    CornerDownLeft,
    Compass,
    PlusCircle
} from 'lucide-react';
import { globalSearch, SearchResult } from './actions';
import { formatDate } from '@/lib/utils/formatters';

interface QuickCommand {
    id: string;
    title: string;
    subtitle: string;
    link: string;
    keywords: string;
    badge: string;
    isCreate?: boolean;
    requiredPermissions?: string[];
}

const QUICK_COMMANDS: QuickCommand[] = [
    { id: 'cmd-dash', title: 'Bảng Điều Khiển (Dashboard)', subtitle: 'Tổng quan kinh doanh & KPI', link: '/dashboard', keywords: 'dashboard bang dieu khien trang chu tong quan', badge: 'Phân hệ' },
    { id: 'cmd-est', title: 'Báo Giá Kinh Doanh (ERP)', subtitle: 'Quản lý báo giá, chuyển đơn & hóa đơn', link: '/sales/estimates', keywords: 'bao gia erp sales estimates', badge: 'Bán hàng', requiredPermissions: ['SALES_ESTIMATES_VIEW_ALL', 'SALES_ESTIMATES_VIEW_OWN'] },
    { id: 'cmd-so', title: 'Đơn Đặt Hàng (Bán)', subtitle: 'Theo dõi đơn đặt hàng bán', link: '/sales/orders', keywords: 'don dat hang ban sales orders so', badge: 'Bán hàng', requiredPermissions: ['SALES_ORDERS_VIEW_ALL', 'SALES_ORDERS_VIEW_OWN'] },
    { id: 'cmd-inv', title: 'Hóa Đơn / Xuất Kho', subtitle: 'Hóa đơn bán hàng & xuất kho', link: '/sales/invoices', keywords: 'hoa don xuat kho sales invoices', badge: 'Bán hàng', requiredPermissions: ['SALES_INVOICES_VIEW_ALL', 'SALES_INVOICES_VIEW_OWN'] },
    { id: 'cmd-pay', title: 'Thu Tiền / Công Nợ Khách', subtitle: 'Phiếu thu tiền từ khách hàng', link: '/sales/payments', keywords: 'thu tien cong no khach phieu thu payments', badge: 'Bán hàng', requiredPermissions: ['SALES_PAYMENTS_VIEW_ALL', 'SALES_PAYMENTS_VIEW_OWN'] },
    { id: 'cmd-exp', title: 'Quản Lý Chi Phí', subtitle: 'Phiếu chi & chi phí hoạt động', link: '/sales/expenses', keywords: 'chi phi expenses phieu chi', badge: 'Bán hàng', requiredPermissions: ['SALES_EXPENSES_VIEW_ALL', 'SALES_EXPENSES_VIEW_OWN', 'SALES_EXPENSES_VIEW'] },
    { id: 'cmd-cust', title: 'Khách Hàng (CRM)', subtitle: 'Danh sách & chi tiết hồ sơ khách hàng', link: '/customers', keywords: 'khach hang customers crm', badge: 'Đối tác', requiredPermissions: ['CUSTOMERS_VIEW_ALL', 'CUSTOMERS_VIEW_OWN'] },
    { id: 'cmd-lead', title: 'Cơ Hội Bán Hàng (Leads)', subtitle: 'Pipeline & cơ hội kinh doanh', link: '/sales/leads', keywords: 'lead co hoi ban hang', badge: 'Bán hàng', requiredPermissions: ['LEADS_VIEW', 'LEADS_VIEW_ALL', 'LEADS_VIEW_OWN', 'SALES_ESTIMATES_VIEW'] },
    { id: 'cmd-supp', title: 'Nhà Cung Cấp', subtitle: 'Danh sách NCC & công nợ phải trả', link: '/suppliers', keywords: 'nha cung cap suppliers ncc', badge: 'Mua hàng', requiredPermissions: ['SUPPLIERS_VIEW_ALL', 'SUPPLIERS_VIEW_OWN', 'PURCHASE_BILLS_VIEW'] },
    { id: 'cmd-pbill', title: 'Hóa Đơn Mua Hàng', subtitle: 'Nhập kho & công nợ NCC', link: '/purchasing/bills', keywords: 'hoa don mua hang purchasing bills', badge: 'Mua hàng', requiredPermissions: ['PURCHASE_BILLS_VIEW', 'PURCHASE_BILLS_VIEW_ALL', 'PURCHASE_BILLS_VIEW_OWN'] },
    { id: 'cmd-po', title: 'Đơn Đặt Hàng (Mua)', subtitle: 'Quản lý PO mua hàng NCC', link: '/purchasing/orders', keywords: 'don mua hang po purchasing orders', badge: 'Mua hàng', requiredPermissions: ['PURCHASE_ORDERS_VIEW', 'PURCHASE_ORDERS_VIEW_ALL', 'PURCHASE_ORDERS_VIEW_OWN'] },
    { id: 'cmd-prod', title: 'Sản Phẩm & Kho Hàng', subtitle: 'Danh mục sản phẩm, tồn kho, giá vốn', link: '/inventory/products', keywords: 'san pham kho hang ton kho products', badge: 'Kho', requiredPermissions: ['PRODUCTS_VIEW_ALL', 'PRODUCTS_VIEW_OWN'] },
    { id: 'cmd-cash', title: 'Sổ Quỹ Thu - Chi', subtitle: 'Dòng tiền ngân hàng & tiền mặt', link: '/accounting/cash-book', keywords: 'so quy thu chi ke toan cash book', badge: 'Kế toán', requiredPermissions: ['ACCOUNTING_VIEW', 'ACCOUNTING_VIEW_ALL'] },
    { id: 'cmd-debt', title: 'Quản Lý Công Nợ', subtitle: 'Theo dõi công nợ phải thu / phải trả', link: '/accounting/debts', keywords: 'cong no phai thu phai tra debts', badge: 'Kế toán', requiredPermissions: ['ACCOUNTING_VIEW', 'ACCOUNTING_VIEW_ALL'] },
    { id: 'cmd-appr', title: 'Trung Tâm Phê Duyệt', subtitle: 'Duyệt yêu cầu tập trung', link: '/accounting/approvals', keywords: 'phe duyet approvals duyet don', badge: 'Kế toán', requiredPermissions: ['ACCOUNTING_VIEW', 'PURCHASE_BILLS_VIEW', 'PURCHASE_PAYMENTS_VIEW', 'SALES_EXPENSES_VIEW'] },
    { id: 'cmd-task', title: 'Công Việc & Giao Việc', subtitle: 'Quản lý task & tiến độ nhóm', link: '/tasks', keywords: 'cong viec nhiem vu tasks', badge: 'Vận hành' },
    { id: 'cmd-proj', title: 'Dự Án (Projects)', subtitle: 'Theo dõi dự án & triển khai', link: '/projects', keywords: 'du an projects cong trinh', badge: 'Vận hành' },
    { id: 'cmd-hr', title: 'Hồ Sơ Nhân Sự & Lương', subtitle: 'Quản lý nhân sự & bảng lương', link: '/hr/payroll', keywords: 'nhan su bang luong hr payroll', badge: 'Nhân sự', requiredPermissions: ['HR_VIEW', 'HR_VIEW_ALL', 'PAYROLL_VIEW', 'PAYROLL_VIEW_ALL'] },
    { id: 'cmd-new-est', title: '+ Tạo Báo Giá ERP Mới', subtitle: 'Mở nhanh form tạo báo giá', link: '/sales/estimates?action=new', keywords: 'tao bao gia moi them bao gia new estimate', badge: 'Tạo nhanh', isCreate: true, requiredPermissions: ['SALES_ESTIMATES_CREATE'] },
    { id: 'cmd-new-so', title: '+ Tạo Đơn Đặt Hàng Mới', subtitle: 'Mở nhanh form tạo đơn bán hàng', link: '/sales/orders?action=new', keywords: 'tao don dat hang moi new order', badge: 'Tạo nhanh', isCreate: true, requiredPermissions: ['SALES_ORDERS_CREATE'] },
    { id: 'cmd-new-inv', title: '+ Tạo Hóa Đơn Bán Mới', subtitle: 'Mở nhanh form tạo hóa đơn', link: '/sales/invoices?action=new', keywords: 'tao hoa don ban moi new invoice', badge: 'Tạo nhanh', isCreate: true, requiredPermissions: ['SALES_INVOICES_CREATE'] },
];

const stripHtmlSnippet = (raw?: string | null) =>
    (raw || '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const normalizeVi = (s: string) =>
    s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .trim();

export function GlobalSearch() {
    const router = useRouter();
    const { data: session } = useSession();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [activeFilter, setActiveFilter] = useState<string>('ALL');
    const [activeIndex, setActiveIndex] = useState<number>(0);
    const [mounted, setMounted] = useState(false);

    const desktopWrapperRef = useRef<HTMLDivElement>(null);
    const desktopInputRef = useRef<HTMLInputElement>(null);
    const mobileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Global shortcut Ctrl+K / Cmd+K
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
                e.preventDefault();
                if (window.innerWidth <= 768) {
                    setIsMobileOpen(true);
                } else {
                    desktopInputRef.current?.focus();
                    setIsOpen(true);
                }
            } else if (e.key === 'Escape') {
                setIsOpen(false);
                setIsMobileOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Auto focus mobile input when mobile modal opens
    useEffect(() => {
        if (isMobileOpen) {
            document.body.style.overflow = 'hidden';
            setTimeout(() => {
                mobileInputRef.current?.focus();
            }, 80);
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isMobileOpen]);

    // Click outside to close desktop dropdown
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (desktopWrapperRef.current && !desktopWrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Debounced search query
    useEffect(() => {
        if (!query || query.trim().length < 2) {
            setResults([]);
            if (!isMobileOpen) setIsOpen(false);
            return;
        }

        const timer = setTimeout(async () => {
            setIsLoading(true);
            if (!isMobileOpen) setIsOpen(true);
            try {
                const data = await globalSearch(query);
                setResults(data);
            } catch (error) {
                console.error('Search failed', error);
                setResults([]);
            } finally {
                setIsLoading(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [query, isMobileOpen]);

    const getIconForType = (type: SearchResult['type']) => {
        switch (type) {
            case 'CUSTOMER': return <User size={18} className="text-blue-600" />;
            case 'SUPPLIER': return <Building2 size={18} className="text-amber-600" />;
            case 'SALES_ESTIMATE': return <Calculator size={18} className="text-emerald-600" />;
            case 'SALES_ORDER': return <ShoppingCart size={18} className="text-purple-600" />;
            case 'SALES_INVOICE': return <Receipt size={18} className="text-rose-600" />;
            case 'PURCHASE_ORDER': return <ShoppingCart size={18} className="text-orange-600" />;
            case 'PURCHASE_BILL': return <Receipt size={18} className="text-teal-600" />;
            case 'QUOTE': return <FileText size={18} className="text-cyan-600" />;
            case 'CONTRACT': return <FileSignature size={18} className="text-indigo-600" />;
            case 'TASK': return <CheckSquare size={18} className="text-violet-600" />;
            case 'LEAD': return <Target size={18} className="text-pink-600" />;
            case 'PRODUCT': return <Package size={18} className="text-sky-600" />;
            case 'EXPENSE': return <WalletCards size={18} className="text-amber-700" />;
            default: return <FileText size={18} className="text-gray-600" />;
        }
    };

    const getTypeLabel = (type: SearchResult['type']) => {
        switch (type) {
            case 'CUSTOMER': return 'Khách hàng';
            case 'SUPPLIER': return 'Nhà cung cấp';
            case 'SALES_ESTIMATE': return 'Báo giá (ERP)';
            case 'SALES_ORDER': return 'Đơn bán hàng';
            case 'SALES_INVOICE': return 'Hóa đơn bán';
            case 'PURCHASE_ORDER': return 'Đơn mua hàng';
            case 'PURCHASE_BILL': return 'Hóa đơn mua';
            case 'QUOTE': return 'Báo giá văn thư';
            case 'CONTRACT': return 'Hợp đồng';
            case 'TASK': return 'Nhiệm vụ & Công việc';
            case 'LEAD': return 'Cơ hội bán hàng (Lead)';
            case 'PRODUCT': return 'Sản phẩm / Kho';
            case 'EXPENSE': return 'Chi phí';
            default: return 'Khác';
        }
    };

    const allowedCommands = useMemo(() => {
        const userRole = ((session?.user as any)?.role || '').toUpperCase();
        if (userRole === 'ADMIN') return QUICK_COMMANDS;
        const userPermissions = ((session?.user as any)?.permissions as string[]) || [];
        return QUICK_COMMANDS.filter((cmd) => {
            if (!cmd.requiredPermissions || cmd.requiredPermissions.length === 0) return true;
            return cmd.requiredPermissions.some((perm) => userPermissions.includes(perm));
        });
    }, [session]);

    // Quick navigation command matches (works immediately even with 1 char or empty query)
    const matchedCommands = useMemo(() => {
        const q = normalizeVi(query);
        if (!q) return allowedCommands.slice(0, 7);
        return allowedCommands.filter(
            (cmd) => normalizeVi(cmd.title).includes(q) || normalizeVi(cmd.subtitle).includes(q) || cmd.keywords.includes(q)
        ).slice(0, 6);
    }, [query, allowedCommands]);

    // Filter results based on active tab
    const filteredResults = useMemo(() => {
        if (activeFilter === 'ALL') return results;
        if (activeFilter === 'NOTES') return results.filter(r => Boolean(r.matchSnippet));
        if (activeFilter === 'CUSTOMERS') return results.filter(r => r.type === 'CUSTOMER' || r.type === 'SUPPLIER');
        if (activeFilter === 'SALES') return results.filter(r => ['SALES_ESTIMATE', 'SALES_ORDER', 'SALES_INVOICE', 'QUOTE', 'CONTRACT'].includes(r.type));
        if (activeFilter === 'PURCHASES') return results.filter(r => ['PURCHASE_ORDER', 'PURCHASE_BILL', 'EXPENSE'].includes(r.type));
        if (activeFilter === 'TASKS') return results.filter(r => r.type === 'TASK' || r.type === 'LEAD');
        if (activeFilter === 'PRODUCTS') return results.filter(r => r.type === 'PRODUCT');
        return results;
    }, [results, activeFilter]);

    // Group results by type
    const groupedResults = useMemo(() => {
        return filteredResults.reduce((acc, result) => {
            if (!acc[result.type]) acc[result.type] = [];
            acc[result.type].push(result);
            return acc;
        }, {} as Record<string, SearchResult[]>);
    }, [filteredResults]);

    // Flat navigable items for keyboard ArrowUp/ArrowDown/Enter
    const flatNavItems = useMemo(() => {
        const cmds = activeFilter === 'ALL' ? matchedCommands.map((c) => ({ id: c.id, link: c.link })) : [];
        const dbItems = Object.values(groupedResults).flat().map((r) => ({ id: r.id, link: r.link }));
        return [...cmds, ...dbItems];
    }, [matchedCommands, groupedResults, activeFilter]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, activeFilter, results.length]);

    const filterOptions = [
        { id: 'ALL', label: 'Tất cả', count: results.length },
        { id: 'NOTES', label: 'Khớp ghi chú & nội dung', icon: Sparkles, count: results.filter(r => Boolean(r.matchSnippet)).length },
        { id: 'CUSTOMERS', label: 'Khách & Đối tác', count: results.filter(r => r.type === 'CUSTOMER' || r.type === 'SUPPLIER').length },
        { id: 'SALES', label: 'Bán hàng & HĐ', count: results.filter(r => ['SALES_ESTIMATE', 'SALES_ORDER', 'SALES_INVOICE', 'QUOTE', 'CONTRACT'].includes(r.type)).length },
        { id: 'PURCHASES', label: 'Mua hàng & Chi phí', count: results.filter(r => ['PURCHASE_ORDER', 'PURCHASE_BILL', 'EXPENSE'].includes(r.type)).length },
        { id: 'TASKS', label: 'Công việc & Lead', count: results.filter(r => r.type === 'TASK' || r.type === 'LEAD').length },
        { id: 'PRODUCTS', label: 'Sản phẩm', count: results.filter(r => r.type === 'PRODUCT').length },
    ];

    const closeAll = () => {
        setIsOpen(false);
        setIsMobileOpen(false);
    };

    const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!isOpen && !isMobileOpen) return;
        if (flatNavItems.length === 0) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % flatNavItems.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev - 1 + flatNavItems.length) % flatNavItems.length);
        } else if (e.key === 'Enter') {
            const target = flatNavItems[activeIndex];
            if (target) {
                e.preventDefault();
                closeAll();
                router.push(target.link);
            }
        }
    };

    return (
        <>
            {/* 1. DESKTOP SEARCH BAR */}
            <div ref={desktopWrapperRef} className="global-search-wrapper desktop-only">
                <div
                    className={`gs-input-container ${isOpen ? 'gs-input-open' : ''}`}
                    onClick={() => {
                        desktopInputRef.current?.focus();
                        setIsOpen(true);
                    }}
                >
                    <Search size={17} className="gs-icon text-slate-400" />
                    <input
                        ref={desktopInputRef}
                        type="text"
                        placeholder="Tìm kiếm hoặc gõ tên phân hệ (Ctrl + K)..."
                        className="gs-input"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setIsOpen(true);
                        }}
                        onKeyDown={handleInputKeyDown}
                        onFocus={() => setIsOpen(true)}
                    />
                    {isLoading && <Loader2 size={15} className="gs-spinner text-indigo-500 mr-2" />}
                    {query ? (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setQuery('');
                                setResults([]);
                                desktopInputRef.current?.focus();
                            }}
                            className="gs-clear-btn"
                        >
                            <X size={14} />
                        </button>
                    ) : (
                        <kbd className="gs-shortcut-badge hidden lg:inline-flex">Ctrl K</kbd>
                    )}
                </div>

                {/* DESKTOP DROPDOWN RESULTS */}
                {isOpen && (
                    <div className="gs-dropdown">
                        {/* Quick filter tabs */}
                        {query.trim().length >= 2 && (
                            <div className="gs-filters-bar custom-scrollbar">
                                {filterOptions.filter(f => f.count > 0 || f.id === 'ALL').map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setActiveFilter(opt.id)}
                                        className={`gs-filter-pill ${activeFilter === opt.id ? 'active' : ''}`}
                                    >
                                        {opt.icon && <opt.icon size={12} className="inline mr-1 text-amber-500" />}
                                        <span>{opt.label}</span>
                                        {opt.count > 0 && <span className="gs-pill-count">{opt.count}</span>}
                                    </button>
                                ))}
                            </div>
                        )}

                        {isLoading && matchedCommands.length === 0 ? (
                            <div className="gs-empty-state">
                                <Loader2 className="gs-spinner text-indigo-600" size={26} />
                                <span className="font-medium text-slate-600">Đang quét dữ liệu toàn hệ thống & nội dung ghi chú...</span>
                            </div>
                        ) : flatNavItems.length === 0 && query.trim().length >= 2 && !isLoading ? (
                            <div className="gs-empty-state">
                                <Search size={28} className="text-slate-300 mb-1" />
                                <span className="font-medium text-slate-700">Không tìm thấy kết quả phù hợp cho "{query}"</span>
                                <span className="text-xs text-slate-400">Thử tìm theo tên khách, mã đơn, ghi chú, hoặc tên phân hệ (VD: báo giá, công nợ)</span>
                            </div>
                        ) : (
                            <div className="gs-results-list custom-scrollbar">
                                {activeFilter === 'ALL' && matchedCommands.length > 0 && (
                                    <div className="gs-category">
                                        <div className="gs-category-header">
                                            <span>{query.trim() ? 'Đi tới nhanh phân hệ' : 'Lối tắt điều hướng nhanh'}</span>
                                            <span className="gs-category-count">{matchedCommands.length}</span>
                                        </div>
                                        <div className="gs-items-container">
                                            {matchedCommands.map((cmd) => {
                                                const flatIdx = flatNavItems.findIndex((i) => i.id === cmd.id);
                                                return (
                                                    <Link
                                                        key={cmd.id}
                                                        href={cmd.link}
                                                        onClick={closeAll}
                                                        onMouseEnter={() => flatIdx >= 0 && setActiveIndex(flatIdx)}
                                                        className={`gs-item ${activeIndex === flatIdx ? 'active' : ''}`}
                                                    >
                                                        <div className="gs-item-icon">
                                                            {cmd.isCreate ? <PlusCircle size={17} className="text-emerald-600" /> : <Compass size={17} className="text-indigo-600" />}
                                                        </div>
                                                        <div className="gs-item-content">
                                                            <div className="gs-item-title-row">
                                                                <span className="gs-item-title">{cmd.title}</span>
                                                                <span className="gs-item-badge">{cmd.badge}</span>
                                                            </div>
                                                            <div className="gs-item-subtitle-row">
                                                                <span className="gs-item-subtitle">{cmd.subtitle}</span>
                                                            </div>
                                                        </div>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                {Object.entries(groupedResults).map(([type, items]) => (
                                    <div key={type} className="gs-category">
                                        <div className="gs-category-header">
                                            <span>{getTypeLabel(type as any)}</span>
                                            <span className="gs-category-count">{items.length}</span>
                                        </div>
                                        <div className="gs-items-container">
                                            {items.map((res) => {
                                                const flatIdx = flatNavItems.findIndex((i) => i.id === res.id);
                                                return (
                                                    <Link
                                                        key={res.id}
                                                        href={res.link}
                                                        onClick={closeAll}
                                                        onMouseEnter={() => flatIdx >= 0 && setActiveIndex(flatIdx)}
                                                        className={`gs-item ${activeIndex === flatIdx ? 'active' : ''}`}
                                                    >
                                                        <div className="gs-item-icon">
                                                            {getIconForType(res.type)}
                                                        </div>
                                                        <div className="gs-item-content">
                                                            <div className="gs-item-title-row">
                                                                <span className="gs-item-title">{res.title}</span>
                                                                {res.badge && (
                                                                    <span className="gs-item-badge">{res.badge}</span>
                                                                )}
                                                            </div>
                                                            <div className="gs-item-subtitle-row">
                                                                <span className="gs-item-subtitle">{stripHtmlSnippet(res.subtitle)}</span>
                                                                {res.date && (
                                                                    <span className="gs-item-date">{formatDate(res.date)}</span>
                                                                )}
                                                            </div>
                                                            {res.matchSnippet && (
                                                                <div className="gs-item-match-snippet">
                                                                    <span className="gs-match-label">{res.matchLabel || 'Ghi chú'}:</span>
                                                                    <span className="gs-match-text">&quot;{stripHtmlSnippet(res.matchSnippet)}&quot;</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                                {isLoading && (
                                    <div className="px-4 py-2 text-xs text-slate-500 flex items-center gap-2 border-t border-slate-100">
                                        <Loader2 className="gs-spinner text-indigo-600" size={14} />
                                        <span>Đang tìm dữ liệu chứng từ & khách hàng...</span>
                                    </div>
                                )}
                                <div className="gs-footer">
                                    <span className="gs-footer-hint">
                                        <CornerDownLeft size={12} className="inline mr-1" />
                                        Dùng phím ↑ ↓ và Enter để mở nhanh
                                    </span>
                                    <span className="gs-footer-count">{flatNavItems.length} mục</span>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* 2. MOBILE SEARCH TRIGGER BUTTON */}
            <div className="mobile-only flex items-center shrink-0">
                <button
                    type="button"
                    onClick={() => setIsMobileOpen(true)}
                    className="mobile-search-btn"
                    aria-label="Tìm kiếm toàn hệ thống"
                    title="Tìm kiếm toàn hệ thống"
                >
                    <Search size={18} className="text-slate-600 shrink-0" />
                </button>
            </div>

            {/* 3. MOBILE FULL-SCREEN SEARCH MODAL OVERLAY (MOUNTED TO BODY VIA PORTAL) */}
            {mounted && isMobileOpen && typeof document !== 'undefined' && createPortal(
                <div className="mobile-search-overlay-fullscreen">
                    {/* Header bar */}
                    <div className="mobile-search-header">
                        <button
                            type="button"
                            onClick={() => setIsMobileOpen(false)}
                            className="mobile-back-btn"
                            aria-label="Quay lại"
                        >
                            <ArrowLeft size={22} className="text-slate-700" />
                        </button>
                        <div className="mobile-input-box">
                            <Search size={18} className="text-slate-400 shrink-0" />
                            <input
                                ref={mobileInputRef}
                                type="text"
                                placeholder="Tìm khách hàng, đơn hàng, ghi chú..."
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                className="mobile-input"
                            />
                            {isLoading && <Loader2 size={16} className="gs-spinner text-indigo-600 shrink-0" />}
                            {query && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuery('');
                                        setResults([]);
                                    }}
                                    className="mobile-clear-btn shrink-0"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Filter Pills on Mobile */}
                    <div className="mobile-filters-bar custom-scrollbar">
                        {filterOptions.filter(f => f.count > 0 || f.id === 'ALL').map(opt => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setActiveFilter(opt.id)}
                                className={`mobile-filter-pill ${activeFilter === opt.id ? 'active' : ''}`}
                            >
                                {opt.icon && <opt.icon size={12} className="inline mr-1 text-amber-500" />}
                                <span>{opt.label}</span>
                                {opt.count > 0 && <span className="mobile-pill-count">{opt.count}</span>}
                            </button>
                        ))}
                    </div>

                    {/* Mobile Results Container */}
                    <div className="mobile-results-container custom-scrollbar">
                        {query.trim().length < 2 ? (
                            <div className="mobile-search-prompt">
                                <div className="prompt-icon-box">
                                    <Search size={32} className="text-indigo-500" />
                                </div>
                                <h4 className="text-slate-800 font-semibold text-base mb-1">Siêu Tìm Kiếm Toàn Hệ Thống</h4>
                                <p className="text-slate-500 text-xs text-center max-w-xs mb-4">
                                    Nhập từ 2 ký tự để quét mọi Khách hàng, Đơn hàng, Hóa đơn, Sản phẩm và nội dung Ghi chú chi tiết.
                                </p>
                                <div className="prompt-quick-tags">
                                    <span className="prompt-tag" onClick={() => setQuery('Báo giá')}>Báo giá</span>
                                    <span className="prompt-tag" onClick={() => setQuery('Hóa đơn')}>Hóa đơn</span>
                                    <span className="prompt-tag" onClick={() => setQuery('Hợp đồng')}>Hợp đồng</span>
                                    <span className="prompt-tag" onClick={() => setQuery('Nhiệm vụ')}>Nhiệm vụ</span>
                                </div>
                            </div>
                        ) : isLoading ? (
                            <div className="gs-empty-state pt-16">
                                <Loader2 className="gs-spinner text-indigo-600" size={32} />
                                <span className="font-medium text-slate-700 mt-2">Đang tìm kiếm chuyên sâu...</span>
                            </div>
                        ) : filteredResults.length === 0 ? (
                            <div className="gs-empty-state pt-16 px-4 text-center">
                                <Search size={36} className="text-slate-300 mb-2" />
                                <span className="font-semibold text-slate-800 text-base">Không tìm thấy kết quả nào</span>
                                <span className="text-xs text-slate-500 mt-1">Không có mục nào khớp với "{query}" trong tên, mã hoặc nội dung ghi chú.</span>
                            </div>
                        ) : (
                            <div className="mobile-results-list">
                                {Object.entries(groupedResults).map(([type, items]) => (
                                    <div key={type} className="mobile-category-block">
                                        <div className="mobile-category-header">
                                            <span>{getTypeLabel(type as any)}</span>
                                            <span className="mobile-category-count">{items.length}</span>
                                        </div>
                                        <div className="mobile-items-list">
                                            {items.map((res) => (
                                                <Link
                                                    key={res.id}
                                                    href={res.link}
                                                    onClick={closeAll}
                                                    className="mobile-item-card"
                                                >
                                                    <div className="mobile-item-icon">
                                                        {getIconForType(res.type)}
                                                    </div>
                                                    <div className="mobile-item-info">
                                                        <div className="mobile-item-title-row">
                                                            <span className="mobile-item-title">{res.title}</span>
                                                            {res.badge && (
                                                                <span className="mobile-item-badge">{res.badge}</span>
                                                            )}
                                                        </div>
                                                        <div className="mobile-item-subtitle-row">
                                                            <span className="mobile-item-subtitle">{stripHtmlSnippet(res.subtitle)}</span>
                                                            {res.date && (
                                                                <span className="mobile-item-date">{formatDate(res.date)}</span>
                                                            )}
                                                        </div>
                                                        {res.matchSnippet && (
                                                            <div className="mobile-match-snippet">
                                                                <div className="mobile-match-header">
                                                                    <span className="mobile-match-tag">{res.matchLabel || 'Ghi chú'}</span>
                                                                </div>
                                                                <div className="mobile-match-text">&quot;{stripHtmlSnippet(res.matchSnippet)}&quot;</div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}

            <style jsx global>{`
                .global-search-wrapper {
                    position: relative;
                    width: 100%;
                    max-width: 500px;
                }

                @media (max-width: 768px) {
                    .desktop-only {
                        display: none !important;
                    }
                    .mobile-only {
                        display: flex !important;
                    }
                }

                @media (min-width: 769px) {
                    .desktop-only {
                        display: block !important;
                    }
                    .mobile-only {
                        display: none !important;
                    }
                }

                /* Mobile Search Trigger Button */
                .mobile-search-btn {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 34px;
                    height: 34px;
                    padding: 0;
                    border-radius: 9999px;
                    background: var(--surface-hover);
                    border: 1px solid var(--border);
                    cursor: pointer;
                    transition: all 0.2s ease;
                    flex-shrink: 0;
                }
                .mobile-search-btn:active {
                    background: var(--border);
                    transform: scale(0.95);
                }

                /* Mobile Fullscreen Search Modal Overlay (Mounted to Body) */
                .mobile-search-overlay-fullscreen {
                    position: fixed !important;
                    top: 0 !important;
                    left: 0 !important;
                    right: 0 !important;
                    bottom: 0 !important;
                    width: 100vw !important;
                    height: 100vh !important;
                    height: 100dvh !important;
                    background: var(--surface) !important;
                    z-index: 999999 !important;
                    display: flex !important;
                    flex-direction: column !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    overflow: hidden !important;
                    animation: mobileSearchFadeIn 0.2s ease-out;
                }

                @keyframes mobileSearchFadeIn {
                    from { transform: translateY(12px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }

                .mobile-search-header {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    padding: 12px 14px;
                    border-bottom: 1px solid var(--border);
                    background: var(--surface);
                    flex-shrink: 0;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
                }

                .mobile-back-btn {
                    padding: 8px;
                    border-radius: 8px;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    color: var(--text-main);
                }
                .mobile-back-btn:active {
                    background: var(--surface-hover);
                }

                .mobile-input-box {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    background: var(--surface-hover);
                    border: 1px solid var(--border);
                    border-radius: 9999px;
                    padding: 8px 14px;
                }
                .mobile-input-box:focus-within {
                    border-color: var(--primary);
                    background: var(--surface);
                    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
                }

                .mobile-input {
                    flex: 1;
                    border: none !important;
                    background: transparent !important;
                    outline: none;
                    font-size: 1rem;
                    color: var(--text-main) !important;
                    min-width: 0;
                }
                .mobile-input::placeholder {
                    color: var(--text-muted);
                    font-size: 0.875rem;
                }

                .mobile-clear-btn {
                    padding: 4px;
                    border-radius: 50%;
                    color: var(--text-muted);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border: none;
                    background: transparent;
                }
                .mobile-clear-btn:active {
                    background: var(--border);
                    color: var(--text-main);
                }

                .mobile-filters-bar {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    padding: 10px 14px;
                    background: var(--background);
                    border-bottom: 1px solid var(--border);
                    overflow-x: auto;
                    white-space: nowrap;
                    flex-shrink: 0;
                    -webkit-overflow-scrolling: touch;
                }

                .mobile-filter-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                    padding: 6px 12px;
                    font-size: 0.8125rem;
                    font-weight: 500;
                    border-radius: 9999px;
                    background: var(--surface);
                    border: 1px solid var(--border);
                    color: var(--text-muted);
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: all 0.15s ease;
                }
                .mobile-filter-pill.active {
                    background: #10b981;
                    border-color: #10b981;
                    color: #ffffff;
                    font-weight: 600;
                }
                .mobile-pill-count {
                    font-size: 0.6875rem;
                    padding: 1px 6px;
                    border-radius: 9999px;
                    background: rgba(148, 163, 184, 0.18);
                }
                .mobile-filter-pill.active .mobile-pill-count {
                    background: rgba(255, 255, 255, 0.25);
                    color: #ffffff;
                }

                .mobile-results-container {
                    flex: 1;
                    overflow-y: auto;
                    padding: 0 0 32px 0;
                    background: var(--surface);
                    -webkit-overflow-scrolling: touch;
                }

                .mobile-search-prompt {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 56px 20px;
                    text-align: center;
                }
                .prompt-icon-box {
                    width: 64px;
                    height: 64px;
                    border-radius: 18px;
                    background: var(--primary-light);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 16px;
                }
                .prompt-quick-tags {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    justify-content: center;
                }
                .prompt-tag {
                    padding: 6px 14px;
                    font-size: 0.8125rem;
                    color: var(--primary);
                    background: var(--primary-light);
                    border-radius: 9999px;
                    cursor: pointer;
                    font-weight: 500;
                }
                .prompt-tag:active {
                    opacity: 0.85;
                }

                .mobile-category-block {
                    margin-bottom: 16px;
                }
                .mobile-category-header {
                    padding: 8px 16px;
                    font-size: 0.75rem;
                    font-weight: 700;
                    color: var(--text-muted);
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    background: var(--background);
                    border-top: 1px solid var(--border);
                    border-bottom: 1px solid var(--border);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .mobile-category-count {
                    font-size: 0.75rem;
                    padding: 2px 8px;
                    border-radius: 9999px;
                    background: var(--surface-hover);
                    color: var(--text-main);
                    font-weight: 600;
                }

                .mobile-items-list {
                    display: flex;
                    flex-direction: column;
                }
                .mobile-item-card {
                    display: flex;
                    align-items: flex-start;
                    gap: 12px;
                    padding: 12px 16px;
                    border-bottom: 1px solid var(--border);
                    text-decoration: none;
                    transition: background 0.15s ease;
                }
                .mobile-item-card:active {
                    background: var(--surface-hover);
                }
                .mobile-item-icon {
                    padding: 10px;
                    background: var(--background);
                    border-radius: 10px;
                    border: 1px solid var(--border);
                    margin-top: 2px;
                    flex-shrink: 0;
                }
                .mobile-item-info {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                }
                .mobile-item-title-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .mobile-item-title {
                    font-size: 0.9375rem;
                    font-weight: 600;
                    color: var(--text-main);
                    word-break: break-word;
                }
                .mobile-item-badge {
                    font-size: 0.6875rem;
                    font-weight: 600;
                    padding: 2px 8px;
                    border-radius: 6px;
                    background: var(--surface-hover);
                    color: var(--text-main);
                    flex-shrink: 0;
                }
                .mobile-item-subtitle-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .mobile-item-subtitle {
                    font-size: 0.8125rem;
                    color: var(--text-muted);
                    word-break: break-word;
                }
                .mobile-item-date {
                    font-size: 0.75rem;
                    color: var(--text-muted);
                    flex-shrink: 0;
                }
                .mobile-match-snippet {
                    margin-top: 6px;
                    padding: 6px 10px;
                    background: rgba(245, 158, 11, 0.12);
                    border: 1px solid rgba(245, 158, 11, 0.3);
                    border-radius: 8px;
                    font-size: 0.8125rem;
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                }
                .mobile-match-tag {
                    font-size: 0.6875rem;
                    font-weight: 700;
                    color: #b45309;
                    text-transform: uppercase;
                    letter-spacing: 0.04em;
                }
                .mobile-match-text {
                    color: var(--text-main);
                    word-break: break-word;
                    line-height: 1.4;
                }

                /* Desktop Styles */
                .gs-input-container {
                    position: relative;
                    display: flex;
                    align-items: center;
                    width: 100%;
                    background-color: var(--surface-hover);
                    border-radius: 9999px;
                    height: 34px;
                    padding: 0 0.75rem;
                    transition: all 0.2s ease;
                    border: 1px solid var(--border);
                }
                .gs-input-container:hover {
                    border-color: rgba(148, 163, 184, 0.38);
                }
                .gs-input-container:focus-within {
                    background-color: var(--surface);
                    border-color: #10b981;
                    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.16);
                }
                .gs-input-open {
                    background-color: var(--surface);
                    border-bottom-left-radius: 0;
                    border-bottom-right-radius: 0;
                    border-color: var(--border);
                    border-bottom-color: transparent;
                }
                .gs-icon {
                    margin-right: 0.45rem;
                    flex-shrink: 0;
                }
                .gs-input {
                    flex: 1;
                    background: transparent !important;
                    border: none !important;
                    outline: none;
                    font-size: 0.8125rem;
                    color: var(--text-main) !important;
                    width: 100%;
                }
                .gs-input::placeholder {
                    color: var(--text-muted);
                }
                .gs-shortcut-badge {
                    font-size: 0.6875rem;
                    font-family: inherit;
                    color: var(--text-muted);
                    background: var(--surface);
                    border: 1px solid var(--border);
                    padding: 1px 6px;
                    border-radius: 5px;
                    box-shadow: 0 1px 1px rgba(0,0,0,0.05);
                }
                .gs-clear-btn {
                    padding: 4px;
                    border-radius: 50%;
                    color: var(--text-muted);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border: none;
                    background: transparent;
                    cursor: pointer;
                }
                .gs-clear-btn:hover {
                    background-color: var(--border);
                    color: var(--text-main);
                }
                .gs-dropdown {
                    position: absolute;
                    top: 100%;
                    left: 0;
                    width: 100%;
                    min-width: 540px;
                    max-width: calc(100vw - 2rem);
                    background: var(--surface);
                    border-bottom-left-radius: 12px;
                    border-bottom-right-radius: 12px;
                    box-shadow: var(--shadow-lg);
                    border: 1px solid var(--border);
                    border-top: none;
                    overflow: hidden;
                    z-index: 100;
                    animation: slideDown 0.18s ease-out forwards;
                    transform-origin: top;
                }
                @keyframes slideDown {
                    from { transform: scaleY(0.96); opacity: 0; }
                    to { transform: scaleY(1); opacity: 1; }
                }
                .gs-filters-bar {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    padding: 8px 12px;
                    background: var(--background);
                    border-bottom: 1px solid var(--border);
                    overflow-x: auto;
                }
                .gs-filter-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    padding: 3px 8px;
                    font-size: 0.75rem;
                    font-weight: 500;
                    border-radius: 9999px;
                    background: var(--surface);
                    border: 1px solid var(--border);
                    color: var(--text-muted);
                    cursor: pointer;
                    white-space: nowrap;
                    transition: all 0.15s ease;
                }
                .gs-filter-pill:hover {
                    background: var(--surface-hover);
                    color: var(--text-main);
                }
                .gs-filter-pill.active {
                    background: #10b981;
                    border-color: #10b981;
                    color: #ffffff;
                    font-weight: 600;
                }
                .gs-pill-count {
                    font-size: 0.65rem;
                    padding: 1px 5px;
                    border-radius: 9999px;
                    background: rgba(148, 163, 184, 0.18);
                }
                .gs-filter-pill.active .gs-pill-count {
                    background: rgba(255, 255, 255, 0.25);
                    color: #ffffff;
                }

                .gs-empty-state {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 2.25rem 1.5rem;
                    color: var(--text-muted);
                    font-size: 0.875rem;
                    gap: 0.35rem;
                    text-align: center;
                }
                .gs-spinner {
                    animation: spin 1s linear infinite;
                }
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
                .gs-results-list {
                    max-height: 65vh;
                    overflow-y: auto;
                    padding: 0.25rem 0;
                }
                .gs-category {
                    margin-bottom: 0.25rem;
                }
                .gs-category-header {
                    padding: 0.375rem 1rem;
                    font-size: 0.7rem;
                    font-weight: 700;
                    color: var(--text-muted);
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    background: var(--background);
                    position: sticky;
                    top: 0;
                    backdrop-filter: blur(4px);
                    z-index: 10;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-top: 1px solid var(--border);
                    border-bottom: 1px solid var(--border);
                }
                .gs-category-count {
                    background: var(--surface-hover);
                    color: var(--text-main);
                    border-radius: 999px;
                    padding: 1px 6px;
                    font-size: 0.65rem;
                }
                .gs-items-container {
                    display: flex;
                    flex-direction: column;
                }
                .gs-item {
                    display: flex;
                    align-items: flex-start;
                    gap: 0.75rem;
                    padding: 0.625rem 1rem;
                    text-decoration: none;
                    border-left: 3px solid transparent;
                    transition: all 0.15s ease;
                }
                .gs-item:hover,
                .gs-item.active {
                    background-color: var(--primary-light);
                    border-left-color: var(--primary);
                }
                .gs-item-icon {
                    margin-top: 2px;
                    background: var(--background);
                    padding: 6px;
                    border-radius: 6px;
                    border: 1px solid var(--border);
                    transition: background 0.15s ease;
                }
                .gs-item:hover .gs-item-icon,
                .gs-item.active .gs-item-icon {
                    background: var(--surface);
                }
                .gs-item-content {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                }
                .gs-item-title-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                }
                .gs-item-title {
                    font-size: 0.875rem;
                    font-weight: 600;
                    color: var(--text-main);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .gs-item:hover .gs-item-title,
                .gs-item.active .gs-item-title {
                    color: var(--primary);
                }
                .gs-item-badge {
                    font-size: 0.65rem;
                    padding: 2px 6px;
                    background: var(--surface-hover);
                    color: var(--text-muted);
                    border-radius: 4px;
                    font-weight: 500;
                    flex-shrink: 0;
                }
                .gs-item-subtitle-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    margin-top: 2px;
                }
                .gs-item-subtitle {
                    font-size: 0.75rem;
                    color: var(--text-muted);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .gs-item-date {
                    font-size: 0.65rem;
                    color: var(--text-muted);
                    flex-shrink: 0;
                }
                .gs-item-match-snippet {
                    margin-top: 4px;
                    padding: 3px 8px;
                    background: rgba(245, 158, 11, 0.12);
                    border: 1px solid rgba(245, 158, 11, 0.3);
                    border-radius: 4px;
                    font-size: 0.75rem;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }
                .gs-match-label {
                    font-weight: 700;
                    color: #d97706;
                    flex-shrink: 0;
                }
                .gs-match-text {
                    color: var(--text-main);
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .gs-footer {
                    padding: 0.5rem 1rem;
                    border-top: 1px solid var(--border);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: var(--background);
                }
                .gs-footer-hint {
                    font-size: 0.75rem;
                    color: var(--text-muted);
                }
                .gs-footer-count {
                    font-size: 0.75rem;
                    font-weight: 600;
                    color: var(--text-muted);
                    background: var(--surface);
                    padding: 2px 8px;
                    border-radius: 4px;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
                    border: 1px solid var(--border);
                }

                .custom-scrollbar::-webkit-scrollbar {
                    width: 5px;
                    height: 5px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background-color: rgba(148, 163, 184, 0.4);
                    border-radius: 20px;
                }
            `}</style>
        </>
    );
}
