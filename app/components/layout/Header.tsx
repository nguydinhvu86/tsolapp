'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, ChevronRight, ChevronDown, Home, User, Settings, Globe, BellRing, Palette } from 'lucide-react';
import Link from 'next/link';
import { confirmModal } from '../providers/ConfirmProvider';
import { NotificationBell } from '../ui/NotificationBell';
import { ApprovalPendingBadge } from '../ui/ApprovalPendingBadge';
import { GlobalSearch } from './GlobalSearch';
import { QuickCreateMenu } from './QuickCreateMenu';
import { HeaderAttendance } from '../hr/HeaderAttendance';
import ChatWidget from '../chat/ChatWidget';
import { AvatarImage } from '../ui/AvatarImage';
import { PushPermissionToggle } from '../ui/PushPermissionToggle';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { languages, localeNames, cookieName, type Locale } from '../../i18n/settings';
import { useTranslation } from '../../i18n/LanguageContext';

const BREADCRUMB_LABELS: Record<string, string> = {
    dashboard: 'Tổng Quan',
    'executive-bi': 'Điều Hành BI',
    customers: 'Khách Hàng',
    sales: 'Bán Hàng',
    leads: 'Cơ Hội (CRM)',
    estimates: 'Báo Giá (ERP)',
    orders: 'Đơn Hàng',
    invoices: 'Hóa Đơn',
    payments: 'Thu Tiền',
    expenses: 'Chi Phí',
    reports: 'Báo Cáo',
    accounting: 'Kế Toán',
    'cash-book': 'Sổ Quỹ Tiền Mặt',
    debts: 'Công Nợ',
    approvals: 'Phê Duyệt Chi',
    'general-ledger': 'Sổ Cái VAS',
    accounts: 'Tài Khoản / Quỹ',
    purchasing: 'Mua Hàng',
    bills: 'Hóa Đơn Mua',
    suppliers: 'Nhà Cung Cấp',
    inventory: 'Kho Vận',
    products: 'Sản Phẩm & Dịch Vụ',
    serials: 'Serial / Bảo Hành',
    warehouses: 'Kho Hàng',
    transactions: 'Nhập / Xuất Kho',
    units: 'Đơn Vị Tính',
    hr: 'Nhân Sự',
    employees: 'Nhân Viên',
    attendance: 'Chấm Công',
    payroll: 'Bảng Lương',
    recruitment: 'Tuyển Dụng',
    requisitions: 'Yêu Cầu Tuyển Dụng',
    postings: 'Tin Tuyển Dụng',
    pipeline: 'Quy Trình Ứng Viên',
    monitoring: 'Giám Sát',
    projects: 'Dự Án',
    tasks: 'Công Việc',
    contracts: 'Hợp Đồng',
    'contract-appendices': 'Phụ Lục Hợp Đồng',
    quotes: 'Văn Thư Báo Giá',
    handovers: 'Biên Bản Bàn Giao',
    dispatches: 'Công Văn',
    'payment-requests': 'Đề Nghị Thanh Toán',
    library: 'Tài Liệu (T-Drive)',
    ecatalogs: 'E-Catalog',
    marketing: 'Marketing',
    campaigns: 'Chiến Dịch',
    forms: 'Biểu Mẫu Thu Lead',
    'call-center': 'Tổng Đài',
    config: 'Cấu Hình',
    chat: 'Trò Chuyện',
    leaderboard: 'Bảng Vinh Danh',
    users: 'Người Dùng',
    roles: 'Phân Quyền',
    settings: 'Cài Đặt Hệ Thống',
    'storage-vault': 'Kho Lưu Trữ',
    'zns-templates': 'Mẫu Zalo ZNS',
    'lead-forms': 'Form Thu Lead',
    'email-config': 'Cấu Hình Email',
    'email-templates': 'Mẫu Email',
    adjustments: 'Kiểm Kê Kho',
    'unit-conversions': 'Quy Đổi Đơn Vị',
    warranty: 'Tra Cứu Bảo Hành',
    'quote-templates': 'Mẫu Báo Giá',
    'dispatch-templates': 'Mẫu Công Văn',
    'handover-templates': 'Mẫu Bàn Giao',
    'appendix-templates': 'Mẫu Phụ Lục',
    'payment-request-templates': 'Mẫu ĐNTT',
    'leave-requests': 'Đơn Nghỉ Phép',
    'my-attendance': 'Chấm Công Cá Nhân',
    profile: 'Hồ Sơ Cá Nhân',
    notifications: 'Thông Báo',
    new: 'Tạo Mới',
    edit: 'Chỉnh Sửa',
};

const NON_ROUTABLE_PARENTS = new Set(['sales', 'purchasing', 'hr', 'inventory', 'hr/recruitment']);

function getSegmentLabel(seg: string, prevSeg?: string): string {
    if (prevSeg === 'purchasing' && seg === 'payments') return 'Thanh Toán NCC';
    if (prevSeg === 'sales' && seg === 'payments') return 'Thu Tiền (Khách)';
    if (prevSeg === 'purchasing' && seg === 'reports') return 'Báo Cáo Mua Hàng';
    if (prevSeg === 'sales' && seg === 'reports') return 'Báo Cáo Bán Hàng';
    if (prevSeg === 'inventory' && seg === 'reports') return 'Báo Cáo Kho';
    if (prevSeg === 'accounting' && seg === 'reports') return 'Báo Cáo Tài Chính';
    if (BREADCRUMB_LABELS[seg]) return BREADCRUMB_LABELS[seg];
    if (/^[a-z0-9]{16,}$/i.test(seg) || /^[0-9a-f-]{20,}$/i.test(seg)) return 'Chi tiết';
    return seg;
}

export function Header({ onMenuToggle, brandName }: { onMenuToggle?: () => void; brandName?: string }) {
    const { data: session } = useSession();
    const pathname = usePathname() || '/dashboard';
    const router = useRouter();
    const { locale } = useTranslation();
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const userMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
                setUserMenuOpen(false);
            }
        };
        const handleEsc = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setUserMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEsc);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, []);

    const handleLanguageChange = (newLocale: Locale) => {
        document.cookie = `${cookieName}=${newLocale}; path=/; max-age=31536000`;
        setUserMenuOpen(false);
        router.refresh();
    };

    const handleLogout = async () => {
        setUserMenuOpen(false);
        const confirmed = await confirmModal({
            title: 'Xác nhận đăng xuất',
            message: brandName
                ? `Bạn có chắc chắn muốn đăng xuất khỏi hệ thống ${brandName} không?`
                : 'Bạn có chắc chắn muốn đăng xuất khỏi hệ thống không?',
            confirmText: 'Đăng xuất',
            cancelText: 'Ở lại',
            variant: 'danger'
        });
        if (!confirmed) return;

        try {
            const { logUserLogout } = await import('@/app/actions/auth');
            await logUserLogout();
            await fetch('/api/auth/trusted-device', { method: 'DELETE' });
        } catch (e) { console.error('Logout error', e) }
        signOut({ callbackUrl: '/login' });
    };

    const segments = pathname.split('/').filter(Boolean);
    const breadcrumbs = segments.map((seg, idx) => {
        const href = '/' + segments.slice(0, idx + 1).join('/');
        const rawPath = segments.slice(0, idx + 1).join('/');
        return {
            seg,
            href,
            label: getSegmentLabel(seg, idx > 0 ? segments[idx - 1] : undefined),
            clickable: idx < segments.length - 1 && !NON_ROUTABLE_PARENTS.has(rawPath),
        };
    });

    return (
        <header
            className="app-header sticky top-0 z-50 px-3.5 sm:px-5 lg:px-6 flex items-center justify-between border-b border-slate-200/90"
            style={{
                height: '52px',
                backgroundColor: 'var(--header-bg)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)'
            }}
        >
            {/* Left section: Search + Quick Create + Clean Breadcrumb */}
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 mr-2">
                {onMenuToggle && (
                    <button
                        type="button"
                        onClick={onMenuToggle}
                        className="show-on-mobile shrink-0"
                        style={{ padding: '0.4rem', borderRadius: 'var(--radius)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                        aria-label="Mở menu điều hướng"
                    >
                        <Menu size={19} />
                    </button>
                )}

                <div className="flex items-center gap-1.5 sm:gap-2 w-full max-w-[340px] xl:max-w-[400px] min-w-0">
                    <GlobalSearch />
                    <QuickCreateMenu />
                </div>

                {/* Contextual Breadcrumbs */}
                {breadcrumbs.length > 0 && (
                    <nav
                        aria-label="Điều hướng phân cấp"
                        className="hidden lg:flex items-center gap-1 text-[12px] text-slate-500 ml-1 pl-3 border-l border-slate-200/80 min-w-0 overflow-hidden"
                    >
                        <Link
                            href="/dashboard"
                            className="text-slate-400 hover:text-emerald-600 transition-colors shrink-0 inline-flex items-center"
                            title="Trang chủ"
                            aria-label="Về trang tổng quan"
                        >
                            <Home size={13} />
                        </Link>
                        {breadcrumbs.map((crumb, idx) => {
                            const isLast = idx === breadcrumbs.length - 1;
                            return (
                                <React.Fragment key={crumb.href}>
                                    <ChevronRight size={12} className="text-slate-300 shrink-0" />
                                    {isLast || !crumb.clickable ? (
                                        <span className={`truncate max-w-[160px] ${isLast ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                                            {crumb.label}
                                        </span>
                                    ) : (
                                        <Link
                                            href={crumb.href}
                                            className="truncate max-w-[140px] text-slate-500 hover:text-emerald-700 transition-colors"
                                        >
                                            {crumb.label}
                                        </Link>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </nav>
                )}
            </div>

            {/* Right section: Focused Action Cluster + Executive User Menu */}
            <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
                <HeaderAttendance />

                {session?.user && (
                    <div className="flex">
                        <ChatWidget currentUser={session.user} />
                    </div>
                )}

                <ApprovalPendingBadge />
                <NotificationBell />

                <div className="hidden md:flex items-center" title="Chuyển chế độ Sáng / Tối">
                    <ThemeSwitcher />
                </div>

                <div className="hidden sm:block w-[1px] h-4 bg-slate-200 mx-1" />

                {/* Consolidated User Account & Preferences Menu */}
                <div className="relative" ref={userMenuRef}>
                    <button
                        type="button"
                        onClick={() => setUserMenuOpen((prev) => !prev)}
                        className="flex items-center gap-2 pl-1 pr-1.5 sm:pr-2.5 py-1 rounded-xl hover:bg-slate-100 border border-transparent hover:border-slate-200/80 transition-all cursor-pointer shrink-0"
                        aria-expanded={userMenuOpen}
                        aria-haspopup="menu"
                        title="Tài khoản & Tùy chọn giao diện"
                    >
                        <AvatarImage
                            src={session?.user?.avatar}
                            name={session?.user?.name}
                            size={30}
                            style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}
                            fallbackStyle={{ backgroundColor: 'rgba(5, 150, 105, 0.12)', color: 'var(--primary)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}
                        />
                        <div className="hidden xl:flex flex-col text-left leading-tight max-w-[130px]">
                            <span className="text-[12px] font-bold text-slate-800 truncate">
                                {session?.user?.name || 'Administrator'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium truncate">
                                {session?.user?.role || 'USER'}
                            </span>
                        </div>
                        <ChevronDown
                            size={13}
                            className={`hidden sm:block text-slate-400 transition-transform duration-150 ${userMenuOpen ? 'rotate-180' : ''}`}
                        />
                    </button>

                    {/* Always mounted in DOM so PushPermissionToggle keeps SW registered, visually toggled */}
                    <div
                        className={`${
                            userMenuOpen ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-95 pointer-events-none invisible'
                        } origin-top-right absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200/90 shadow-xl transition-all duration-150 z-50 overflow-hidden`}
                        role="menu"
                    >
                        {/* User Identity Header */}
                        <div className="px-4 py-3.5 bg-slate-50/80 border-b border-slate-100 flex items-center gap-3">
                            <AvatarImage
                                src={session?.user?.avatar}
                                name={session?.user?.name}
                                size={38}
                                fallbackStyle={{ backgroundColor: 'rgba(5, 150, 105, 0.12)', color: 'var(--primary)' }}
                            />
                            <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold text-slate-900 truncate">
                                    {session?.user?.name || 'Administrator'}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                    {session?.user?.email || session?.user?.role || ''}
                                </div>
                            </div>
                        </div>

                        {/* Quick Links */}
                        <div className="p-2 border-b border-slate-100 space-y-0.5">
                            <Link
                                href="/profile"
                                onClick={() => setUserMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                                <User size={15} className="text-slate-400" />
                                <span>Hồ sơ cá nhân</span>
                            </Link>
                            {session?.user?.role === 'ADMIN' && (
                                <Link
                                    href="/settings"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                                >
                                    <Settings size={15} className="text-slate-400" />
                                    <span>Cài đặt hệ thống</span>
                                </Link>
                            )}
                        </div>

                        {/* Consolidated Preferences */}
                        <div className="p-3 border-b border-slate-100 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                                    <Palette size={14} className="text-slate-400" />
                                    Giao diện
                                </span>
                                <ThemeSwitcher />
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                                    <Globe size={14} className="text-slate-400" />
                                    Ngôn ngữ
                                </span>
                                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80">
                                    {languages.map((lng) => (
                                        <button
                                            key={lng}
                                            type="button"
                                            onClick={() => handleLanguageChange(lng)}
                                            className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                                locale === lng
                                                    ? 'bg-white text-emerald-700 shadow-2xs'
                                                    : 'text-slate-500 hover:text-slate-800'
                                            }`}
                                            title={localeNames[lng]}
                                        >
                                            {lng.toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                                    <BellRing size={14} className="text-slate-400" />
                                    Thông báo đẩy
                                </span>
                                <PushPermissionToggle />
                            </div>
                        </div>

                        {/* Logout Action */}
                        <div className="p-2">
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                                <LogOut size={15} />
                                <span>Đăng xuất hệ thống</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
}
