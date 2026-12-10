'use client';

import React from 'react';
import { useSession, signOut } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { LogOut, Menu, ChevronRight, Home } from 'lucide-react';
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
import LanguageSwitcher from '../LanguageSwitcher';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';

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
            {/* Left section */}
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

                <div className="flex items-center gap-1.5 sm:gap-2 w-full max-w-[340px] xl:max-w-[380px] min-w-0">
                    <GlobalSearch />
                    <QuickCreateMenu />
                </div>

                {/* Contextual Breadcrumbs */}
                {breadcrumbs.length > 0 && (
                    <nav
                        aria-label="Điều hướng phân cấp"
                        className="hidden lg:flex items-center gap-1 text-[11.5px] text-slate-500 ml-1 pl-3 border-l border-slate-200/80 min-w-0 overflow-hidden"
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
                                        <span className={`truncate max-w-[140px] ${isLast ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>
                                            {crumb.label}
                                        </span>
                                    ) : (
                                        <Link
                                            href={crumb.href}
                                            className="truncate max-w-[130px] text-slate-500 hover:text-emerald-700 transition-colors"
                                        >
                                            {crumb.label}
                                        </Link>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </nav>
                )}

                {/* Greeting on very large screens */}
                <div className="hidden 2xl:flex flex-col ml-2 pl-3 border-l border-slate-200/80 shrink-0">
                    <span className="text-[10.5px] font-medium text-slate-400">Xin chào,</span>
                    <span className="text-[12px] font-semibold text-slate-800 leading-tight truncate max-w-[140px]">{session?.user?.name || 'Administrator'}</span>
                </div>
            </div>

            {/* Right section */}
            <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
                <div className="hidden sm:flex">
                    <ThemeSwitcher />
                </div>
                <div className="flex sm:hidden">
                    <ThemeSwitcher compact />
                </div>
                {session?.user && (
                    <div className="flex">
                        <ChatWidget currentUser={session.user} />
                    </div>
                )}
                <div className="hidden lg:flex">
                    <LanguageSwitcher />
                </div>
                <HeaderAttendance />
                <div className="hidden lg:flex">
                    <PushPermissionToggle />
                </div>
                <ApprovalPendingBadge />
                <NotificationBell />

                <div className="hidden sm:block w-[1px] h-4 bg-slate-200 mx-1"></div>

                <Link
                    href="/profile"
                    style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', cursor: 'pointer', padding: '0.15rem', borderRadius: '8px', transition: 'background 0.2s' }}
                    className="hover:bg-slate-100 shrink-0"
                    title="Hồ sơ cá nhân"
                    aria-label="Hồ sơ cá nhân"
                >
                    <AvatarImage
                        src={session?.user?.avatar}
                        name={session?.user?.name}
                        size={30}
                        style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}
                        fallbackStyle={{ backgroundColor: 'rgba(5, 150, 105, 0.1)', color: 'var(--primary)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }}
                    />
                </Link>

                <button
                    type="button"
                    onClick={async () => {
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
                    }}
                    className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition-all cursor-pointer"
                    title="Đăng xuất"
                    aria-label="Đăng xuất"
                >
                    <LogOut size={15} />
                </button>
            </div>
        </header>
    );
}
