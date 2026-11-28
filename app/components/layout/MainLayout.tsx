'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { CallListener } from '../CallListener';

export function MainLayout({ children, brandName, logoUrl, initialSidebarOrder }: { children: React.ReactNode, brandName: string, logoUrl?: string | null, initialSidebarOrder?: string[] }) {
    const pathname = usePathname();
    const isAuthPage = ['/login', '/forgot-password', '/reset-password'].includes(pathname || '');
    const isClientPortal = pathname?.startsWith('/portal') || pathname?.startsWith('/public');
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    if (isAuthPage || isClientPortal) {
        return (
            <div className="w-full min-w-full flex-1 flex flex-col" style={{ width: "100%", minWidth: "100%", flex: "1 1 100%" }}>
                {children}
            </div>
        );
    }

    return (
        <>
            {/* Sidebar acts as off-canvas on mobile, fixed left on desktop */}
            <Sidebar
                brandName={brandName}
                logoUrl={logoUrl}
                isOpen={isMobileMenuOpen}
                onClose={() => setIsMobileMenuOpen(false)}
                initialSidebarOrder={initialSidebarOrder}
            />

            {/* Main content wrapper pushes right on desktop, takes full width on mobile */}
            <div className="main-wrapper">
                <Header onMenuToggle={() => setIsMobileMenuOpen(true)} />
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

            {/* Global PBX Event Listener & Toast */}
            <CallListener />
        </>
    );
}
