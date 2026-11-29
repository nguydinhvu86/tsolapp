'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
    LayoutDashboard,
    ShoppingCart,
    Receipt,
    CreditCard,
    Folder,
    LogOut,
    FileSignature,
    Menu,
    X,
    History,
    FileSpreadsheet,
    ShieldCheck,
    UserCog,
    LifeBuoy,
    Briefcase,
    Phone,
    ChevronRight,
    Building2,
} from 'lucide-react';
import { PortalPaymentQrModal } from './dashboard/PortalPaymentQrModal';
import type { PortalCompanyBankInfo } from '@/lib/portal-data';

interface NavGroup {
    label: string;
    items: {
        name: string;
        href: string;
        icon: React.ComponentType<{ size?: string | number; className?: string }>;
        badge?: number;
    }[];
}

interface PortalShellProps {
    customerName: string;
    customerCode?: string | null;
    customerInitials: string;
    avatar?: string | null;
    currentDebt: number;
    projectsCount: number;
    rmaCount: number;
    unpaidInvoicesCount: number;
    companyInfo: PortalCompanyBankInfo;
    manager?: {
        name: string;
        phone?: string | null;
        email?: string | null;
    } | null;
    children: React.ReactNode;
}

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
    '/portal/dashboard': { title: 'Tổng quan', subtitle: 'Bảng điều khiển tài chính & giao dịch' },
    '/portal/quotes': { title: 'Báo giá', subtitle: 'Danh sách báo giá sản phẩm & giải pháp' },
    '/portal/sales-orders': { title: 'Đơn hàng', subtitle: 'Theo dõi đơn đặt hàng & tiến độ giao nhận' },
    '/portal/invoices': { title: 'Hóa đơn', subtitle: 'Quản lý hóa đơn bán hàng & thanh toán' },
    '/portal/payments': { title: 'Thanh toán', subtitle: 'Lịch sử phiếu thu & biên nhận' },
    '/portal/statement': { title: 'Sao kê công nợ', subtitle: 'Đối soát công nợ theo kỳ' },
    '/portal/orders': { title: 'Lịch sử giao dịch', subtitle: 'Tổng hợp toàn bộ chứng từ phát sinh' },
    '/portal/warranty': { title: 'Tra cứu bảo hành', subtitle: 'Quản lý thiết bị Serial / IMEI & RMA' },
    '/portal/projects': { title: 'Dự án triển khai', subtitle: 'Tiến độ & các mốc bàn giao dự án' },
    '/portal/documents': { title: 'Kho tài liệu', subtitle: 'Hợp đồng, phụ lục, biên bản & công văn' },
    '/portal/profile': { title: 'Hồ sơ & Bảo mật', subtitle: 'Thông tin doanh nghiệp & đổi mật khẩu' },
    '/portal/support': { title: 'Trung tâm hỗ trợ', subtitle: 'Gửi yêu cầu kỹ thuật, bảo hành & công nợ' },
};

export default function PortalShell({
    customerName,
    customerCode,
    customerInitials,
    avatar,
    currentDebt,
    projectsCount,
    rmaCount,
    unpaidInvoicesCount,
    companyInfo,
    manager,
    children,
}: PortalShellProps) {
    const pathname = usePathname();
    const [mobileOpen, setMobileOpen] = useState(false);

    const navGroups: NavGroup[] = [
        {
            label: 'Tổng quan',
            items: [{ name: 'Bảng điều khiển', href: '/portal/dashboard', icon: LayoutDashboard }],
        },
        {
            label: 'Mua hàng & Tài chính',
            items: [
                { name: 'Báo giá', href: '/portal/quotes', icon: FileSignature },
                { name: 'Đơn hàng', href: '/portal/sales-orders', icon: ShoppingCart },
                {
                    name: 'Hóa đơn',
                    href: '/portal/invoices',
                    icon: Receipt,
                    badge: unpaidInvoicesCount > 0 ? unpaidInvoicesCount : undefined,
                },
                { name: 'Thanh toán', href: '/portal/payments', icon: CreditCard },
                { name: 'Sao kê công nợ', href: '/portal/statement', icon: FileSpreadsheet },
                { name: 'Lịch sử giao dịch', href: '/portal/orders', icon: History },
            ],
        },
        {
            label: 'Hậu mãi & Hồ sơ',
            items: [
                {
                    name: 'Tra cứu bảo hành',
                    href: '/portal/warranty',
                    icon: ShieldCheck,
                    badge: rmaCount > 0 ? rmaCount : undefined,
                },
                {
                    name: 'Dự án triển khai',
                    href: '/portal/projects',
                    icon: Briefcase,
                    badge: projectsCount > 0 ? projectsCount : undefined,
                },
                { name: 'Kho tài liệu', href: '/portal/documents', icon: Folder },
            ],
        },
        {
            label: 'Tài khoản & Hỗ trợ',
            items: [
                { name: 'Hồ sơ & Bảo mật', href: '/portal/profile', icon: UserCog },
                { name: 'Yêu cầu hỗ trợ', href: '/portal/support', icon: LifeBuoy },
            ],
        },
    ];

    const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

    const currentRouteMeta =
        Object.entries(ROUTE_TITLES).find(([prefix]) => pathname === prefix || pathname.startsWith(prefix + '/'))?.[1] ||
        { title: 'Cổng Khách Hàng', subtitle: companyInfo.companyName };

    const handleLogout = async () => {
        await signOut({ callbackUrl: '/portal/login' });
    };

    const formatMoney = (val: number) =>
        new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);

    return (
        <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans print:h-auto print:overflow-visible print:bg-white">
            {/* Mobile Backdrop */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] z-40 lg:hidden print:hidden"
                    onClick={() => setMobileOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside
                className={`
                    fixed lg:static inset-y-0 left-0 z-50 w-[264px] bg-slate-950 text-slate-300 flex flex-col shrink-0
                    border-r border-slate-800/80 transition-transform duration-200 ease-out print:hidden
                    ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
                `}
            >
                {/* Brand & Customer Card */}
                <div className="px-4 pt-4 pb-3.5 border-b border-slate-800/90">
                    <div className="flex items-center justify-between gap-2 mb-3.5">
                        <Link
                            href="/portal/dashboard"
                            className="flex items-center gap-2.5 min-w-0 group"
                            onClick={() => setMobileOpen(false)}
                        >
                            {companyInfo.companyLogo ? (
                                <img
                                    src={companyInfo.companyLogo}
                                    alt={companyInfo.companyName}
                                    className="h-7 w-auto max-w-[120px] object-contain rounded bg-white/95 px-1.5 py-0.5"
                                />
                            ) : (
                                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                                    <Building2 size={15} />
                                </div>
                            )}
                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 truncate">
                                Client Portal
                            </span>
                        </Link>

                        <button
                            type="button"
                            onClick={() => setMobileOpen(false)}
                            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                            aria-label="Đóng menu"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <Link
                        href="/portal/profile"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 transition-colors group"
                    >
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                            {avatar ? (
                                <img src={avatar} alt={customerName} className="w-full h-full object-cover" />
                            ) : (
                                <span>{customerInitials}</span>
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white leading-snug line-clamp-2 group-hover:text-emerald-300 transition-colors">
                                {customerName}
                            </p>
                            {customerCode && (
                                <span className="inline-block mt-0.5 text-[10px] font-mono text-slate-400">
                                    Mã KH: {customerCode}
                                </span>
                            )}
                        </div>
                    </Link>
                </div>

                {/* Grouped Navigation */}
                <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 custom-scrollbar">
                    {navGroups.map((group) => (
                        <div key={group.label}>
                            <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                                {group.label}
                            </p>
                            <nav className="space-y-0.5">
                                {group.items.map((item) => {
                                    const active = isActive(item.href);
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMobileOpen(false)}
                                            className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold transition-all ${
                                                active
                                                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                                                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <Icon
                                                    size={16}
                                                    className={active ? 'text-white shrink-0' : 'text-slate-400 shrink-0'}
                                                />
                                                <span className="truncate">{item.name}</span>
                                            </span>
                                            {item.badge !== undefined && (
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                                                        active
                                                            ? 'bg-white/20 text-white'
                                                            : 'bg-amber-500/20 text-amber-300'
                                                    }`}
                                                >
                                                    {item.badge}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </nav>
                        </div>
                    ))}
                </div>

                {/* Support Footer & Logout */}
                <div className="p-3 border-t border-slate-800/90 space-y-2">
                    {(manager?.phone || companyInfo.companyPhone) && (
                        <div className="px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px]">
                            <p className="text-slate-400 truncate">
                                {manager ? `Phụ trách: ${manager.name}` : 'Tổng đài hỗ trợ'}
                            </p>
                            <a
                                href={`tel:${(manager?.phone || companyInfo.companyPhone || '').replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1.5 font-bold text-emerald-400 hover:text-emerald-300 mt-0.5"
                            >
                                <Phone size={12} />
                                <span>{manager?.phone || companyInfo.companyPhone}</span>
                            </a>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="flex items-center gap-2.5 px-3 py-2 w-full rounded-xl text-[13px] font-semibold text-slate-400 hover:bg-rose-500/10 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                        <LogOut size={16} />
                        <span>Đăng xuất</span>
                    </button>
                </div>
            </aside>

            {/* Right Main Column */}
            <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print:h-auto print:overflow-visible">
                {/* Sticky Top Header Bar */}
                <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 z-30 print:hidden">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                            aria-label="Mở menu"
                        >
                            <Menu size={18} />
                        </button>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                                <Link href="/portal/dashboard" className="hover:text-emerald-600 transition-colors">
                                    Portal
                                </Link>
                                <ChevronRight size={12} />
                                <span className="text-slate-700 font-semibold truncate">{currentRouteMeta.title}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                                {currentRouteMeta.subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {currentDebt > 0 && (
                            <div className="hidden md:flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-xl bg-rose-50/80 border border-rose-200/80">
                                <div className="text-right leading-tight">
                                    <span className="block text-[9px] font-bold uppercase tracking-wider text-rose-500">
                                        Công nợ
                                    </span>
                                    <span className="block text-xs font-black text-rose-700 font-mono">
                                        {formatMoney(currentDebt)}
                                    </span>
                                </div>
                                <PortalPaymentQrModal
                                    debtBalance={currentDebt}
                                    customerCode={customerCode || ''}
                                    customerName={customerName}
                                    companyName={companyInfo.companyName}
                                    companyPhone={companyInfo.companyPhone}
                                    bankInfoContent={companyInfo.bankInfoContent}
                                    bankBin={companyInfo.bankBin}
                                    bankAccount={companyInfo.bankAccount}
                                    bankOwner={companyInfo.bankOwner}
                                    bankName={companyInfo.bankName}
                                    buttonLabel="QR"
                                    buttonClassName="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                                />
                            </div>
                        )}

                        <Link
                            href="/portal/support"
                            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                        >
                            <LifeBuoy size={14} className="text-emerald-600" />
                            <span>Hỗ trợ</span>
                        </Link>

                        <Link
                            href="/portal/profile"
                            className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors"
                            title="Hồ sơ & Đổi mật khẩu"
                        >
                            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center overflow-hidden">
                                {avatar ? (
                                    <img src={avatar} alt={customerName} className="w-full h-full object-cover" />
                                ) : (
                                    <span>{customerInitials}</span>
                                )}
                            </div>
                            <span className="hidden xl:inline text-xs font-semibold text-slate-700 max-w-[140px] truncate">
                                Hồ sơ
                            </span>
                        </Link>
                    </div>
                </header>

                {/* Scrollable Workspace Area */}
                <main className="flex-1 overflow-y-auto w-full bg-slate-50/70 print:p-0 print:overflow-visible print:bg-white print:block">
                    <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 print:max-w-none print:p-0">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
