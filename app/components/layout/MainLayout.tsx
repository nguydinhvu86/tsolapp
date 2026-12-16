'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { PushNotificationListener } from '../PushNotificationListener';
import { CallListener } from '../CallListener';
import { WebRTCDialer } from '../Softphone/WebRTCDialer';

const SIDEBAR_COLLAPSED_KEY = 'tsol_sidebar_collapsed';

export function MainLayout({ children, brandName, logoUrl, initialSidebarOrder }: { children: React.ReactNode, brandName: string, logoUrl?: string | null, initialSidebarOrder?: string[] }) {
    const pathname = usePathname();
    const isAuthPage = ['/login', '/forgot-password', '/reset-password'].includes(pathname || '');
    const isPublicStandalone =
        pathname?.startsWith('/portal') ||
        pathname?.startsWith('/public') ||
        pathname === '/warranty' ||
        pathname?.startsWith('/warranty/') ||
        pathname?.startsWith('/careers') ||
        pathname?.startsWith('/f/');
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
            if (saved === 'true') {
                setIsSidebarCollapsed(true);
            }
        } catch {
            // Ignore storage access errors
        }
    }, []);

    const handleToggleCollapse = useCallback(() => {
        setIsSidebarCollapsed(prev => {
            const next = !prev;
            try {
                window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
            } catch {
                // Ignore storage access errors
            }
            return next;
        });
    }, []);

    if (isAuthPage || isPublicStandalone) {
        return (
            <div className="w-full min-w-full flex-1 flex flex-col" style={{ width: "100%", minWidth: "100%", flex: "1 1 100%" }}>
                {children}
            </div>
        );
    }

    return (
        <div className={`flex w-full min-h-screen min-w-0 ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
            {/* Internal ERP realtime listeners & softphone (never mounted on /public/* or auth routes) */}
            <PushNotificationListener />
            <CallListener />
            <WebRTCDialer />
            {/* Sidebar acts as off-canvas on mobile, fixed left on desktop */}
            <Sidebar
                brandName={brandName}
                logoUrl={logoUrl}
                isOpen={isMobileMenuOpen}
                onClose={() => setIsMobileMenuOpen(false)}
                initialSidebarOrder={initialSidebarOrder}
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={handleToggleCollapse}
            />

            {/* Main content wrapper pushes right on desktop, takes full width on mobile */}
            <div className="main-wrapper">
                <Header onMenuToggle={() => setIsMobileMenuOpen(true)} brandName={brandName} />
                <main className="p-3 sm:p-5 lg:p-6 flex-1 min-w-0" style={{ overflowX: 'clip' }}>
                    {children}
                </main>
            </div>

            {/* Overlay for mobile when sidebar is open */}
            {isMobileMenuOpen && (
                <div
                    onClick={() => setIsMobileMenuOpen(false)}
                    style={{
                        position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(2px)', zIndex: 1040
                    }}
                    className="hide-on-desktop show-on-mobile"
                />
            )}
        </div>
    );
}
