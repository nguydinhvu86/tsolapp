'use client'
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { LayoutDashboard, Sparkles, Trophy, Users, FileText, Settings, FileSpreadsheet, FileCode, ChevronDown, ChevronRight, FileOutput, FilePlus2, FileStack, Mail, CheckSquare, Package, PackagePlus, ShoppingCart, Target, GripVertical, Clock, BookOpen, Phone, Calculator, Megaphone, UserCheck, CalendarDays, Briefcase, Kanban, Activity, Landmark, Scale, BarChart3, Wallet, QrCode, MessageSquare, HardDrive, LogOut, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { updateSidebarOrder } from './actions';
import { useTranslation } from '../../i18n/LanguageContext';
import { AvatarImage } from '../ui/AvatarImage';
import LanguageSwitcher from '../LanguageSwitcher';
import { PushPermissionToggle } from '../ui/PushPermissionToggle';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { confirmModal } from '../providers/ConfirmProvider';

// Define the interface for Online User data
interface OnlineUser {
    id: string;
    name: string;
    avatar?: string;
    lastActive: string;
    os?: string;
}

const EXACT_ONLY_ROUTES = new Set(['/', '/accounting', '/marketing', '/settings', '/users', '/customers']);

function isRouteActive(pathname: string | null | undefined, href: string): boolean {
    if (!pathname || !href) return false;
    if (pathname === href) return true;
    if (EXACT_ONLY_ROUTES.has(href)) return false;
    return pathname.startsWith(`${href}/`);
}

function getNavLabel(item: { name: string; nameKey?: string }, t: (key: string) => string): string {
    if (!item.nameKey) return item.name;
    const translated = t(item.nameKey);
    if (!translated || translated === item.nameKey) return item.name;
    // Disambiguate legacy duplicate Vietnamese labels for PO/SO
    if (translated === 'Đơn Đặt Hàng' && (item.nameKey === 'sidebar.po' || item.nameKey === 'sidebar.so')) {
        return item.name;
    }
    return translated;
}

const hasPermission = (permissions: string[], requiredPerm: string | string[]) => {
    const checkSingle = (perm: string) => {
        if (permissions.includes(perm)) return true;
        if (perm.endsWith('_VIEW')) {
            const base = perm.replace('_VIEW', '');
            return permissions.includes(`${base}_VIEW_ALL`) || permissions.includes(`${base}_VIEW_OWN`);
        }
        return false;
    };
    if (Array.isArray(requiredPerm)) {
        return requiredPerm.some(p => checkSingle(p));
    }
    return checkSingle(requiredPerm);
};

const mainNavItems: any[] = [
    { name: 'Tổng Quan Vận Hành', nameKey: 'sidebar.dashboard', href: '/dashboard', icon: LayoutDashboard, permission: 'VIEW_DASHBOARD' },
    { name: 'Bảng Điều Hành (Giám Đốc)', href: '/dashboard-pro', icon: Sparkles, permission: 'VIEW_DASHBOARD' },
    { name: 'Phân Tích BI & Dự Báo', nameKey: 'sidebar.executive_bi', href: '/executive-bi', icon: Activity, permission: 'VIEW_EXECUTIVE_BI' },
    { name: 'Bảng Vinh Danh', nameKey: 'sidebar.leaderboard', href: '/leaderboard', icon: Trophy, permission: 'VIEW_DASHBOARD' },
    { name: 'Dự Án', nameKey: 'sidebar.projects', href: '/projects', icon: Target, permission: ['PROJECTS_VIEW', 'TASKS_VIEW'] },
    { name: 'Công Việc & Giao Việc', nameKey: 'sidebar.tasks', href: '/tasks', icon: CheckSquare, permission: 'TASKS_VIEW' },
    { name: 'T-Drive & Tài Liệu', nameKey: 'sidebar.library', href: '/library', icon: HardDrive, permission: ['LIBRARY_VIEW', 'LIBRARY_CREATE'] },
    {
        name: 'Quản Lý Văn Thư', nameKey: 'sidebar.documents',
        icon: FileStack,
        children: [
            { name: 'Quản lý Hợp Đồng', nameKey: 'sidebar.contracts', href: '/contracts', permission: 'CONTRACTS_VIEW' },
            { name: 'Phụ Lục Hợp Đồng', nameKey: 'sidebar.appendix', href: '/contract-appendices', permission: 'CONTRACTS_VIEW' },
            { name: 'Công Văn & Thông Báo', nameKey: 'sidebar.dispatches', href: '/dispatches', permission: 'DISPATCHES_VIEW' },
            { name: 'Văn Thư Báo Giá (Word/PDF)', nameKey: 'sidebar.quotes', href: '/quotes', permission: 'QUOTES_VIEW' },
            { name: 'Biên Bản Bàn Giao', nameKey: 'sidebar.handovers', href: '/handovers', permission: 'HANDOVERS_VIEW' },
            { name: 'Đề Nghị Thanh Toán', nameKey: 'sidebar.payments', href: '/payment-requests', permission: 'PAYMENTS_VIEW' },
            {
                name: 'Quản Lý Biểu Mẫu', nameKey: 'sidebar.templates',
                icon: FileCode,
                permission: 'TEMPLATES_VIEW',
                children: [
                    { name: 'Mẫu Hợp Đồng', nameKey: 'sidebar.tpl_contracts', href: '/templates' },
                    { name: 'Mẫu Phụ Lục HĐ', nameKey: 'sidebar.tpl_appendix', href: '/appendix-templates' },
                    { name: 'Mẫu Báo Giá', nameKey: 'sidebar.tpl_quotes', href: '/quote-templates' },
                    { name: 'Mẫu Biên Bản', nameKey: 'sidebar.tpl_handovers', href: '/handover-templates' },
                    { name: 'Mẫu Đề Nghị', nameKey: 'sidebar.tpl_payments', href: '/payment-request-templates' },
                    { name: 'Mẫu Công Văn', nameKey: 'sidebar.tpl_dispatches', href: '/dispatch-templates' }
                ]
            }
        ]
    },
    {
        name: 'Quản Lý Kho', nameKey: 'sidebar.inventory',
        icon: Package,
        children: [
            { name: 'Sản Phẩm & Dịch Vụ', nameKey: 'sidebar.products', href: '/inventory/products', permission: 'PRODUCTS_VIEW' },
            { name: 'Quản Lý Đơn Vị Tính', nameKey: 'sidebar.units', href: '/inventory/units', permission: 'PRODUCTS_VIEW' },
            { name: 'Đơn Vị Tính Quy Đổi', nameKey: 'sidebar.unit_conversions', href: '/inventory/unit-conversions', permission: 'PRODUCTS_VIEW' },
            { name: 'Serial / IMEI & Bảo Hành', nameKey: 'sidebar.serials', href: '/inventory/serials', permission: 'INVENTORY_TX_VIEW' },
            { name: 'Danh Sách Kho', nameKey: 'sidebar.warehouses', href: '/inventory/warehouses', permission: 'WAREHOUSES_VIEW' },
            { name: 'Lịch Sử Lệnh Kho', nameKey: 'sidebar.inventory_tx', href: '/inventory/transactions', permission: 'INVENTORY_TX_VIEW' },
            { name: 'Kiểm Kê Kho', nameKey: 'sidebar.inventory_adj', href: '/inventory/adjustments', permission: 'INVENTORY_TX_VIEW' },
            { name: 'Báo Cáo Tồn Kho', nameKey: 'sidebar.inventory_reports', href: '/inventory/reports', permission: 'INVENTORY_TX_VIEW' }
        ]
    },
    {
        name: 'Mua Hàng', nameKey: 'sidebar.purchasing',
        icon: PackagePlus,
        children: [
            { name: 'Nhà Cung Cấp', nameKey: 'sidebar.suppliers', href: '/suppliers', permission: 'SUPPLIERS_VIEW' },
            { name: 'Đơn Mua Hàng (PO)', nameKey: 'sidebar.po', href: '/purchasing/orders', permission: 'PURCHASE_ORDERS_VIEW' },
            { name: 'Hóa Đơn Mua', nameKey: 'sidebar.pb', href: '/purchasing/bills', permission: 'PURCHASE_BILLS_VIEW' },
            { name: 'Thanh Toán', nameKey: 'sidebar.pp', href: '/purchasing/payments', permission: 'PURCHASE_PAYMENTS_VIEW' },
            { name: 'Báo Cáo Mua Hàng', nameKey: 'sidebar.purchasing_reports', href: '/purchasing/reports', permission: 'PURCHASE_BILLS_VIEW' }
        ]
    },
    {
        name: 'Bán Hàng', nameKey: 'sidebar.sales',
        icon: ShoppingCart,
        children: [
            { name: 'Cơ Hội Bán Hàng', nameKey: 'sidebar.leads', href: '/sales/leads', permission: 'SALES_ESTIMATES_VIEW' },
            { name: 'Báo Giá Bán Hàng (ERP)', nameKey: 'sidebar.estimates', href: '/sales/estimates', permission: 'SALES_ESTIMATES_VIEW' },
            { name: 'Danh Mục Điện Tử (E-Catalog)', nameKey: 'sidebar.ecatalogs', href: '/ecatalogs', permission: 'SALES_ESTIMATES_VIEW' },
            { name: 'Đơn Bán Hàng (SO)', nameKey: 'sidebar.so', href: '/sales/orders', permission: 'SALES_ORDERS_VIEW' },
            { name: 'Hóa Đơn / Xuất Kho', nameKey: 'sidebar.si', href: '/sales/invoices', permission: 'SALES_INVOICES_VIEW' },
            { name: 'Thu Tiền / Công Nợ', nameKey: 'sidebar.sp', href: '/sales/payments', permission: 'SALES_PAYMENTS_VIEW' },
            { name: 'Chi Phí Bán Hàng & Dự Án', nameKey: 'sidebar.expenses', href: '/sales/expenses', permission: 'SALES_EXPENSES_VIEW' },
            { name: 'Báo Cáo Doanh Thu', nameKey: 'sidebar.sales_reports', href: '/sales/reports', permission: 'SALES_INVOICES_VIEW' }
        ]
    },
    {
        name: 'Marketing', nameKey: 'sidebar.marketing',
        icon: Megaphone,
        children: [
            { name: 'Tổng Quan', nameKey: 'sidebar.marketing_dashboard', href: '/marketing', permission: 'MARKETING_VIEW' },
            { name: 'Chiến Dịch & Sự Kiện', nameKey: 'sidebar.marketing_campaigns', href: '/marketing/campaigns', permission: 'MARKETING_VIEW' },
            { name: 'Phân Loại Sự Kiện', nameKey: 'sidebar.marketing_categories', href: '/marketing/categories', permission: 'MARKETING_VIEW' },
            { name: 'Thiết Kế Form', nameKey: 'sidebar.marketing_forms', href: '/marketing/forms', permission: 'MARKETING_VIEW' },
            { name: 'Người Tham Gia', nameKey: 'sidebar.marketing_participants', href: '/marketing/participants', permission: 'MARKETING_VIEW' }
        ]
    },
    {
        name: 'Kế Toán', nameKey: 'sidebar.accounting',
        icon: Calculator,
        children: [
            { name: 'Tổng Quan Tài Chính', nameKey: 'sidebar.accounting_overview', href: '/accounting', permission: 'ACCOUNTING_VIEW', icon: Scale },
            { name: 'Sổ Cái Kế Toán (VAS)', nameKey: 'sidebar.general_ledger', href: '/accounting/general-ledger', permission: 'ACCOUNTING_VIEW', icon: BookOpen },
            { name: 'Phê Duyệt Chi Tiêu', nameKey: 'sidebar.accounting_approvals', href: '/accounting/approvals', permission: 'ACCOUNTING_VIEW', icon: CheckSquare },
            { name: 'Sổ Quỹ Thu - Chi', nameKey: 'sidebar.accounting_cashbook', href: '/accounting/cash-book', permission: 'ACCOUNTING_VIEW', icon: Wallet },
            { name: 'Quản Lý Công Nợ', nameKey: 'sidebar.accounting_debts', href: '/accounting/debts', permission: 'ACCOUNTING_VIEW', icon: Users },
            { name: 'Tài Khoản & Quỹ', nameKey: 'sidebar.accounting_accounts', href: '/accounting/accounts', permission: 'ACCOUNTING_VIEW', icon: Landmark },
            { name: 'Báo Cáo Tài Chính', nameKey: 'sidebar.accounting_reports', href: '/accounting/reports', permission: 'ACCOUNTING_VIEW', icon: BarChart3 },
            { name: 'Hóa Đơn Đầu Vào (XML/Email)', nameKey: 'sidebar.accounting_invoices', href: '/accounting/invoices', permission: 'ACCOUNTING_VIEW', icon: FileText },
            { name: 'Cài Đặt Tự Động', nameKey: 'sidebar.accounting_settings', href: '/accounting/settings', permission: 'ACCOUNTING_VIEW', icon: Settings }
        ]
    },
    { name: 'Khách Hàng', nameKey: 'sidebar.customers', href: '/customers', icon: Users, permission: 'CUSTOMERS_VIEW' },
    { name: 'Live Chat Website', href: '/livechat', icon: MessageSquare, permission: ['CUSTOMERS_VIEW', 'SALES_ESTIMATES_VIEW'] },
    { name: 'Yêu Cầu Từ Portal', href: '/customers/support', icon: MessageSquare, permission: ['CUSTOMERS_VIEW', 'TASKS_VIEW'] },
    {
        name: 'Nhân Sự', nameKey: 'sidebar.hr',
        icon: UserCheck,
        children: [
            { name: 'Công Của Tôi', nameKey: 'sidebar.my_attendance', href: '/my-attendance', icon: Clock },
            { name: 'Đơn Nghỉ Phép', nameKey: 'sidebar.leave_requests', href: '/leave-requests', icon: FileText },
            { name: 'Bảng Chấm Công', nameKey: 'sidebar.attendance', href: '/hr/attendance', permission: 'ATTENDANCE_VIEW', icon: CalendarDays }, 
            { name: 'Duyệt Đơn', nameKey: 'sidebar.approvals', href: '/hr/approvals', permission: 'ATTENDANCE_VIEW', icon: CheckSquare },
            { name: 'Hồ sơ Nhân sự', nameKey: 'sidebar.employees', href: '/hr/employees', permission: 'EMPLOYEES_VIEW', icon: Users },
            { name: 'Tính Lương', nameKey: 'sidebar.payroll', href: '/hr/payroll', permission: 'PAYROLL_VIEW', icon: Calculator },
            { name: 'Yêu Cầu Tuyển Dụng', nameKey: 'sidebar.recruitment_req', href: '/hr/recruitment/requisitions', permission: 'RECRUITMENT_VIEW', icon: Briefcase },
            { name: 'Tin Đăng Tuyển', nameKey: 'sidebar.recruitment_postings', href: '/hr/recruitment/postings', permission: 'RECRUITMENT_VIEW', icon: FilePlus2 },
            { name: 'Phễu Tuyển Dụng', nameKey: 'sidebar.recruitment_pipeline', href: '/hr/recruitment/pipeline', permission: 'RECRUITMENT_VIEW', icon: Kanban },
            { name: 'Giám Sát Hoạt Động', nameKey: 'sidebar.monitoring', href: '/hr/monitoring', permission: 'MONITORING_VIEW', icon: Activity }
        ]
    },
    { name: 'Tổng Đài', nameKey: 'sidebar.callcenter', href: '/call-center', icon: Phone, permission: 'CALL_CENTER_VIEW' },
    {
        name: 'Thiết Lập', nameKey: 'sidebar.settings',
        icon: Settings,
        children: [
            { name: 'Tài Khoản & Phân Quyền', nameKey: 'sidebar.users', href: '/users', permission: 'USERS_VIEW', icon: Users },
            { name: 'Nhóm Quyền', nameKey: 'sidebar.roles', href: '/users/roles', permission: 'ROLES_VIEW', icon: CheckSquare },
            { name: 'Mẫu Tin Zalo ZNS', nameKey: 'sidebar.zns_templates', href: '/settings/zns-templates', permission: 'SETTINGS_VIEW', icon: MessageSquare },
            { name: 'Kho Lưu Trữ & Kiểm Toán', nameKey: 'sidebar.storage_vault', href: '/settings/storage-vault', permission: 'SETTINGS_VIEW', icon: HardDrive },
            { name: 'Cấu hình Email', nameKey: 'sidebar.email_config', href: '/email-config', permission: 'SETTINGS_VIEW', icon: Mail },
            { name: 'Mẫu Email', nameKey: 'sidebar.email_templates', href: '/email-templates', permission: 'SETTINGS_VIEW', icon: FileText },
            { name: 'Cấu hình Lead', nameKey: 'sidebar.lead_settings', href: '/settings/lead-forms', permission: 'SETTINGS_VIEW', icon: Target },
            { name: 'Cài đặt chung', nameKey: 'sidebar.general_settings', href: '/settings', permission: 'SETTINGS_VIEW', icon: Settings }
        ]
    }
];

function SortableItem({ item, isAdmin, userPermissions, pathname, openSubMenus, toggleSubMenu, onClose, t, isDesktopCollapsed, onExpandAndOpen }: any) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: item.name });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
        position: 'relative' as any,
        zIndex: isDragging ? 99 : 1,
    };

    if (!isAdmin && item.permission && !hasPermission(userPermissions, item.permission)) return null;

    let visibleChildren = item.children;
    if (item.children && !isAdmin) {
        visibleChildren = item.children.filter((child: any) => !child.permission || hasPermission(userPermissions, child.permission));
        if (visibleChildren.length === 0) return null;
    }

    const itemLabel = getNavLabel(item, t);

    if (visibleChildren) {
        const isChildActive = visibleChildren.some((child: any) => {
            if (child.children) return child.children.some((gChild: any) => isRouteActive(pathname, gChild.href));
            return isRouteActive(pathname, child.href);
        });
        const isOpen = openSubMenus[item.name] !== undefined ? openSubMenus[item.name] : isChildActive;

        if (isDesktopCollapsed) {
            return (
                <div ref={setNodeRef} style={style} className="flex justify-center w-full mb-1">
                    <button
                        type="button"
                        onClick={() => onExpandAndOpen?.(item.name)}
                        title={itemLabel}
                        aria-label={itemLabel}
                        className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all duration-200 outline-none relative ${
                            isChildActive
                                ? 'bg-slate-800/95 text-emerald-400 shadow-xs border border-slate-700/60'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                        }`}
                    >
                        {isChildActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-emerald-400 rounded-r-full shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
                        )}
                        {item.icon && <item.icon size={18} strokeWidth={1.8} />}
                    </button>
                </div>
            );
        }

        return (
            <div ref={setNodeRef} style={style} className="flex flex-col group/item mb-1">
                <div className="flex items-center w-full">
                    <div 
                        {...attributes} 
                        {...listeners} 
                        className="cursor-grab p-1 text-slate-500/30 hover:text-slate-300 opacity-0 group-hover/item:opacity-100 transition-opacity shrink-0 -ml-1.5"
                        title="Kéo để sắp xếp vị trí"
                    >
                        <GripVertical size={13} />
                    </div>
                    <button
                        type="button"
                        onClick={() => toggleSubMenu(item.name)}
                        className={`flex-1 flex items-center justify-between px-3 py-2 rounded-xl transition-all duration-200 text-[13px] outline-none ${
                            isChildActive 
                                ? 'bg-slate-800/90 text-white font-semibold shadow-xs border border-slate-700/60' 
                                : isOpen 
                                    ? 'bg-slate-800/50 text-slate-100 font-medium border border-slate-700/30' 
                                    : 'text-slate-300 hover:text-white hover:bg-slate-800/50 hover:translate-x-0.5 font-medium border border-transparent'
                        }`}
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            {item.icon && (
                                <item.icon 
                                    size={17} 
                                    strokeWidth={1.8}
                                    className={`flex-shrink-0 transition-colors ${
                                        isChildActive ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.35)]' : 'text-slate-400 group-hover/item:text-emerald-400'
                                    }`} 
                                />
                            )}
                            <span className="truncate text-left tracking-normal font-inherit">
                                {itemLabel}
                            </span>
                        </div>
                        <div className={`text-slate-400 ml-1.5 flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-400' : ''}`}>
                            <ChevronDown size={14} />
                        </div>
                    </button>
                </div>

                {isOpen && (
                    <div className="flex flex-col gap-1 ml-4.5 pl-3 my-1.5 border-l-2 border-slate-700/50">
                        {visibleChildren.map((child: any) => {
                            if (child.children) {
                                const isGrandChildActive = child.children.some((gChild: any) => isRouteActive(pathname, gChild.href));
                                const isChildOpen = openSubMenus[child.name] !== undefined ? openSubMenus[child.name] : isGrandChildActive;
                                const childLabel = getNavLabel(child, t);
                                return (
                                    <div key={child.name} className="flex flex-col my-0.5">
                                        <button
                                            type="button"
                                            onClick={() => toggleSubMenu(child.name)}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[12.5px] transition-all ${
                                                isGrandChildActive 
                                                    ? 'text-white font-semibold bg-slate-800/70 border border-slate-700/40' 
                                                    : 'text-slate-300 hover:text-white hover:bg-slate-800/40 font-normal'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                {child.icon ? <child.icon size={14} className="text-slate-400 shrink-0" /> : <FileCode size={14} className="text-slate-400 shrink-0" />}
                                                <span className="truncate">{childLabel}</span>
                                            </div>
                                            <div className={`text-slate-400 ml-1 flex-shrink-0 transition-transform duration-200 ${isChildOpen ? 'rotate-180' : ''}`}>
                                                <ChevronDown size={13} />
                                            </div>
                                        </button>
                                        {isChildOpen && (
                                            <div className="flex flex-col gap-0.5 ml-3 pl-2.5 my-1 border-l border-slate-700/40">
                                                {child.children.map((gChild: any) => {
                                                    const isActive = isRouteActive(pathname, gChild.href);
                                                    const gChildLabel = getNavLabel(gChild, t);
                                                    return (
                                                        <Link
                                                            key={gChild.name}
                                                            href={gChild.href}
                                                            onClick={() => { if (onClose && window.innerWidth < 1024) onClose(); }}
                                                            className={`px-2.5 py-1.5 rounded-md text-[12px] transition-all block truncate ${
                                                                isActive 
                                                                    ? 'bg-emerald-500/15 text-emerald-300 font-medium border border-emerald-500/25' 
                                                                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 font-normal'
                                                            }`}
                                                        >
                                                            <span>{gChildLabel}</span>
                                                        </Link>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            const isChildMenuActive = isRouteActive(pathname, child.href);
                            const ChildIcon = child.icon;
                            const childLabel = getNavLabel(child, t);
                            return (
                                <Link
                                    key={child.name}
                                    href={child.href}
                                    onClick={() => { if (onClose && window.innerWidth < 1024) onClose(); }}
                                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[12.5px] transition-all duration-200 truncate ${
                                        isChildMenuActive 
                                            ? 'bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30 shadow-xs' 
                                            : 'text-slate-300 hover:text-white hover:bg-slate-800/50 hover:translate-x-0.5 font-normal'
                                    }`}
                                >
                                    {ChildIcon ? (
                                        <ChildIcon size={14} className={`shrink-0 ${isChildMenuActive ? 'text-emerald-400' : 'text-slate-400'}`} />
                                    ) : (
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                                            isChildMenuActive ? 'bg-emerald-400 shadow-[0_0_6px_#10b981]' : 'bg-slate-500/60'
                                        }`} />
                                    )}
                                    <span className="truncate">{childLabel}</span>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }

    const isActive = isRouteActive(pathname, item.href);

    if (isDesktopCollapsed) {
        return (
            <div ref={setNodeRef} style={style} className="flex justify-center w-full mb-1">
                <Link
                    href={item.href}
                    title={itemLabel}
                    aria-label={itemLabel}
                    onClick={() => { if (onClose && window.innerWidth < 1024) onClose(); }}
                    className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all duration-200 outline-none relative ${
                        isActive
                            ? 'bg-slate-800/95 text-emerald-400 shadow-xs border border-slate-700/60'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                >
                    {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-emerald-400 rounded-r-full shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
                    )}
                    <item.icon size={18} strokeWidth={1.8} />
                </Link>
            </div>
        );
    }

    return (
        <div ref={setNodeRef} style={style} className="flex items-center w-full group/item mb-0.5">
            <div 
                {...attributes} 
                {...listeners} 
                className="cursor-grab p-1 text-slate-500/30 hover:text-slate-300 opacity-0 group-hover/item:opacity-100 transition-opacity shrink-0 -ml-1.5"
                title="Kéo để sắp xếp vị trí"
            >
                <GripVertical size={13} />
            </div>
            <Link
                href={item.href}
                onClick={() => { if (onClose && window.innerWidth < 1024) onClose(); }}
                className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all duration-200 text-[12.5px] outline-none relative ${
                    isActive 
                        ? 'bg-slate-800/95 text-emerald-300 font-semibold shadow-xs border border-slate-700/60' 
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/50 hover:translate-x-0.5 font-medium border border-transparent'
                }`}
            >
                {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-emerald-400 rounded-r-full shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
                )}
                <item.icon 
                    size={16} 
                    strokeWidth={1.8}
                    className={`flex-shrink-0 transition-colors ${
                        isActive ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.35)]' : 'text-slate-400 group-hover/item:text-slate-200'
                    }`} 
                />
                <span className="truncate tracking-normal font-inherit">
                    {itemLabel}
                </span>
            </Link>
        </div>
    );
}

export function Sidebar({
    brandName = 'Hệ Thống ERP',
    logoUrl,
    isOpen = false,
    onClose,
    initialSidebarOrder = [],
    isCollapsed: controlledCollapsed,
    onToggleCollapse
}: {
    brandName?: string;
    logoUrl?: string | null;
    isOpen?: boolean;
    onClose?: () => void;
    initialSidebarOrder?: string[];
    isCollapsed?: boolean;
    onToggleCollapse?: () => void;
}) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { t } = useTranslation();
    const [openSubMenus, setOpenSubMenus] = useState<Record<string, boolean>>({});

    const [navItems, setNavItems] = useState(mainNavItems);
    const [isClient, setIsClient] = useState(false);
    const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
    const [internalCollapsed, setInternalCollapsed] = useState(false);
    const [isDesktop, setIsDesktop] = useState(true);

    const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;
    const isDesktopCollapsed = isClient && isDesktop && isCollapsed;

    const handleToggleCollapse = () => {
        if (onToggleCollapse) {
            onToggleCollapse();
            return;
        }
        setInternalCollapsed(prev => {
            const next = !prev;
            try {
                window.localStorage.setItem('tsol_sidebar_collapsed', String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

    const handleExpandAndOpen = (name: string) => {
        if (isCollapsed) {
            handleToggleCollapse();
        }
        setOpenSubMenus(prev => ({ ...prev, [name]: true }));
    };

    useEffect(() => {
        setIsClient(true);
        if (controlledCollapsed === undefined) {
            try {
                if (window.localStorage.getItem('tsol_sidebar_collapsed') === 'true') {
                    setInternalCollapsed(true);
                }
            } catch {
                // Ignore storage errors
            }
        }
        const mq = window.matchMedia('(min-width: 1024px)');
        const updateDesktop = () => setIsDesktop(mq.matches);
        updateDesktop();
        mq.addEventListener('change', updateDesktop);
        return () => mq.removeEventListener('change', updateDesktop);
    }, [controlledCollapsed]);

    useEffect(() => {
        if (initialSidebarOrder && initialSidebarOrder.length > 0) {
            try {
                const ordered: any[] = [];
                initialSidebarOrder.forEach((name: string) => {
                    const found = mainNavItems.find(i => i.name === name);
                    if (found) ordered.push(found);
                });
                mainNavItems.forEach(i => {
                    if (!ordered.find(o => o.name === i.name)) ordered.push(i);
                });
                setNavItems(ordered);
            } catch (e) {
                console.error(e);
            }
        }
    }, [initialSidebarOrder]);

    // Effect for handling Heartbeat Ping and Fetching Online Users
    useEffect(() => {
        if (!session?.user?.id) return;

        let isMounted = true;

        const performHeartbeatAndFetch = async () => {
            try {
                // 1. Ping heartbeat
                await fetch('/api/users/heartbeat', { method: 'POST' });

                // 2. Fetch online users list
                if (isMounted) {
                    const res = await fetch('/api/users/online');
                    if (res.ok) {
                        const data = await res.json();
                        setOnlineUsers(data.users || []);
                    }
                }
            } catch (error) {
                console.error("Error in heartbeat/online fetch:", error);
            }
        };

        // Run immediately
        performHeartbeatAndFetch();

        // Then run every 60 seconds
        const interval = setInterval(performHeartbeatAndFetch, 60000);

        return () => {
            isMounted = false;
            clearInterval(interval);
        };
    }, [session?.user?.id]);

    const toggleSubMenu = (name: string) => setOpenSubMenus(prev => ({ ...prev, [name]: !prev[name] }));

    const rawPerms = session?.user?.permissions || [];
    const upperRole = (session?.user?.role || '').toUpperCase();
    const isManagerRole = ['ADMIN', 'MANAGER', 'DIRECTOR', 'CEO', 'CFO', 'LEADER'].includes(upperRole);
    const userPermissions = isManagerRole && !rawPerms.includes('VIEW_EXECUTIVE_BI')
        ? [...rawPerms, 'VIEW_EXECUTIVE_BI']
        : rawPerms;
    const isAdmin = session?.user?.role === 'ADMIN';

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    function handleDragEnd(event: any) {
        const { active, over } = event;
        if (active.id !== over?.id) {
            setNavItems((items) => {
                const oldIndex = items.findIndex((i) => i.name === active.id);
                const newIndex = items.findIndex((i) => i.name === over.id);
                const newArr = arrayMove(items, oldIndex, newIndex);
                updateSidebarOrder(newArr.map(i => i.name));
                return newArr;
            });
        }
    }

    return (
        <aside className={`sidebar-container ${isOpen ? 'open' : ''} bg-slate-900 shadow-xl border-r border-slate-800`} style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            <div style={{
                display: 'flex',
                flexDirection: isDesktopCollapsed ? 'column' : 'row',
                alignItems: 'center',
                justifyContent: isDesktopCollapsed ? 'center' : 'space-between',
                padding: isDesktopCollapsed ? '0.75rem 0.5rem' : '0.85rem 1rem',
                borderBottom: '1px solid rgba(51, 65, 85, 0.45)',
                gap: '8px'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: isDesktopCollapsed ? undefined : 1 }} title={brandName}>
                    {logoUrl ? (
                        <div style={{
                            width: '34px', height: '34px', borderRadius: '8px',
                            overflow: 'hidden', flexShrink: 0, backgroundColor: '#fff',
                            padding: '2px',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            <img src={logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        </div>
                    ) : (
                        <div style={{
                            width: '34px', height: '34px', borderRadius: '8px',
                            background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', flexShrink: 0,
                            boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)',
                            border: '1px solid rgba(255,255,255,0.1)'
                        }}>
                            <FileText size={17} strokeWidth={2.2} />
                        </div>
                    )}

                    {!isDesktopCollapsed && (
                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden', flex: 1 }}>
                            <span style={{
                                fontSize: '0.9rem',
                                fontWeight: 700,
                                letterSpacing: '-0.02em',
                                lineHeight: '1.2',
                                color: '#ffffff',
                                whiteSpace: 'nowrap',
                                textOverflow: 'ellipsis',
                                overflow: 'hidden',
                                display: 'block'
                            }}>
                                {brandName}
                            </span>
                            <span style={{
                                fontSize: '0.62rem',
                                color: '#34d399',
                                fontWeight: 600,
                                letterSpacing: '0.04em',
                                lineHeight: '1',
                                display: 'flex', alignItems: 'center', gap: '5px',
                                marginTop: '3px'
                            }}>
                                <span style={{
                                    width: '5px', height: '5px', borderRadius: '50%',
                                    backgroundColor: '#10b981', display: 'inline-block'
                                }}></span>
                                HỆ THỐNG DOANH NGHIỆP
                            </span>
                        </div>
                    )}
                </div>

                {/* Desktop Collapse / Expand Toggle (>= 1024px) */}
                <button
                    type="button"
                    onClick={handleToggleCollapse}
                    className="hidden lg:inline-flex flex-shrink-0 items-center justify-center w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    title={isDesktopCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                    aria-label={isDesktopCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                >
                    {isDesktopCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                </button>

                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="show-on-mobile flex-shrink-0 items-center justify-center w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                        aria-label="Đóng menu"
                    >
                        <X size={18} />
                    </button>
                )}
            </div>
            <nav className={`${isDesktopCollapsed ? 'px-2' : 'px-2.5'} py-3 flex flex-col gap-1.5 flex-1 overflow-y-auto custom-scrollbar`}>
                {isClient && (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                        <SortableContext items={navItems.map(i => i.name)} strategy={verticalListSortingStrategy}>
                            {navItems.map((item) => (
                                <SortableItem
                                    key={item.name}
                                    item={item}
                                    isAdmin={isAdmin}
                                    userPermissions={userPermissions}
                                    pathname={pathname}
                                    openSubMenus={openSubMenus}
                                    toggleSubMenu={toggleSubMenu}
                                    onClose={onClose}
                                    t={t}
                                    isDesktopCollapsed={isDesktopCollapsed}
                                    onExpandAndOpen={handleExpandAndOpen}
                                />
                            ))}
                        </SortableContext>
                    </DndContext>
                )}
            </nav>

            {/* Online Users Widget */}
            {
                isClient && onlineUsers.length > 0 && (
                    isDesktopCollapsed ? (
                        <div
                            className="py-3 px-2 border-t border-slate-800/90 mt-auto bg-slate-900/80 flex flex-col items-center gap-1"
                            title={`Đang Online (${onlineUsers.length}): ${onlineUsers.slice(0, 5).map(u => u.name).join(', ')}`}
                        >
                            <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-800/90 border border-slate-700/60">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                <span className="text-[11px] font-bold text-slate-200">{onlineUsers.length}</span>
                            </div>
                        </div>
                    ) : (
                        <div className="p-3 px-3.5 border-t border-slate-800/90 mt-auto bg-slate-900/80">
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    Đang Online ({onlineUsers.length})
                                </span>
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                            </div>
                            <div className="flex flex-col gap-1">
                                {onlineUsers.slice(0, 5).map(u => (
                                    <div 
                                        key={u.id} 
                                        className={`flex items-center gap-2 px-2 py-1 rounded-md transition-colors ${
                                            u.id === session?.user?.id ? 'cursor-default' : 'cursor-pointer hover:bg-slate-800/70'
                                        }`}
                                        title={u.os ? `OS: ${u.os}` : ''}
                                        onClick={() => {
                                            if (u.id !== session?.user?.id) {
                                                window.dispatchEvent(new CustomEvent('open-chat', { detail: { userId: u.id } }));
                                            }
                                        }}
                                    >
                                        <div className="relative flex-shrink-0">
                                            <AvatarImage
                                                src={u.avatar?.startsWith('http') ? u.avatar : u.avatar ? `/${u.avatar.replace(/^\//, '')}` : null}
                                                name={u.name}
                                                size={22}
                                            />
                                            <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-slate-900"></div>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[11.5px] font-medium text-slate-200 truncate">
                                                {u.name}
                                            </div>
                                            <div className="text-[9.5px] text-slate-400 truncate">
                                                {u.id === session?.user?.id ? 'Bạn' : (u.os || 'Đang hoạt động')}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {onlineUsers.length > 5 && (
                                    <div className="text-[10px] text-slate-400 text-center mt-0.5">
                                        +{onlineUsers.length - 5} người khác
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                )
            }
            {/* Mobile/Tablet Utility Strip (< 1024px) */}
            {isClient && (
                <div className="show-on-mobile items-center justify-between gap-2 px-3 py-2.5 border-t border-slate-800/90 bg-slate-950/60 shrink-0">
                    <div className="flex items-center gap-2">
                        <ThemeSwitcher compact variant="sidebar" />
                        <div className="bg-slate-800 rounded-lg p-0.5 flex items-center">
                            <LanguageSwitcher />
                        </div>
                        <div className="bg-slate-800 rounded-lg p-0.5 flex items-center text-slate-200">
                            <PushPermissionToggle />
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={async () => {
                            const confirmed = await confirmModal({
                                title: 'Xác nhận đăng xuất',
                                message: `Bạn có chắc chắn muốn đăng xuất khỏi hệ thống ${brandName} không?`,
                                confirmText: 'Đăng xuất',
                                cancelText: 'Ở lại',
                                variant: 'danger'
                            });
                            if (!confirmed) return;
                            try {
                                const { logUserLogout } = await import('@/app/actions/auth');
                                await logUserLogout();
                                await fetch('/api/auth/trusted-device', { method: 'DELETE' });
                            } catch (e) { console.error('Logout error', e); }
                            signOut({ callbackUrl: '/login' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/60 transition-colors"
                    >
                        <LogOut size={14} />
                        <span>Đăng xuất</span>
                    </button>
                </div>
            )}
        </aside >
    );
}
