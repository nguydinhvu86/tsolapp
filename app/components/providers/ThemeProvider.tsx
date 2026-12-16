'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { getUserTheme, saveUserTheme, type AppTheme } from '@/app/actions/theme-preference';

interface ThemeContextValue {
    theme: AppTheme;
    isDark: boolean;
    setTheme: (next: AppTheme) => void;
    toggleTheme: () => void;
    isSaving: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
    theme: 'light',
    isDark: false,
    setTheme: () => {},
    toggleTheme: () => {},
    isSaving: false,
});

function applyDomTheme(next: AppTheme) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-app-theme', next);
    root.style.colorScheme = next === 'dark' ? 'dark' : 'light';
    if (next === 'dark') {
        root.classList.add('dark');
    } else {
        root.classList.remove('dark');
    }
}

export function ThemeProvider({
    initialTheme = 'light',
    children,
}: {
    initialTheme?: AppTheme;
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const userId = session?.user?.id;
    const [theme, setThemeState] = useState<AppTheme>(initialTheme);
    const [isSaving, setIsSaving] = useState(false);
    const syncedUserRef = useRef<string | undefined>(undefined);

    // Public document & print routes must always stay strictly in Light Mode
    const isForcedLightRoute = Boolean(
        (pathname?.startsWith('/public') && !pathname.startsWith('/public/dashboard-pro')) ||
        pathname?.startsWith('/print')
    );
    const effectiveTheme: AppTheme = isForcedLightRoute ? 'light' : theme;

    // Ensure DOM reflects current effective theme immediately
    useEffect(() => {
        applyDomTheme(effectiveTheme);
    }, [effectiveTheme]);

    // When user logs in or switches account client-side, load that specific user's DB theme
    useEffect(() => {
        if (!userId || session?.user?.role === 'CUSTOMER') return;
        if (syncedUserRef.current === userId) return;
        syncedUserRef.current = userId;

        let cancelled = false;
        getUserTheme()
            .then((dbTheme) => {
                if (!cancelled) {
                    setThemeState(dbTheme);
                    if (!isForcedLightRoute) {
                        applyDomTheme(dbTheme);
                    }
                }
            })
            .catch(() => {
                // keep current theme
            });

        return () => {
            cancelled = true;
        };
    }, [userId, session?.user?.role, isForcedLightRoute]);

    const setTheme = useCallback(
        (next: AppTheme) => {
            const safe: AppTheme = next === 'dark' ? 'dark' : 'light';
            setThemeState(safe);
            if (!isForcedLightRoute) {
                applyDomTheme(safe);
            }

            if (userId && session?.user?.role !== 'CUSTOMER') {
                setIsSaving(true);
                saveUserTheme(safe)
                    .catch((err) => console.error('Failed to persist user theme:', err))
                    .finally(() => setIsSaving(false));
            }
        },
        [userId, session?.user?.role, isForcedLightRoute]
    );

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    return (
        <ThemeContext.Provider
            value={{
                theme: effectiveTheme,
                isDark: effectiveTheme === 'dark',
                setTheme,
                toggleTheme,
                isSaving,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export function useAppTheme() {
    return useContext(ThemeContext);
}
