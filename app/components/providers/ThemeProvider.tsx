'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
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
    const { data: session } = useSession();
    const userId = session?.user?.id;
    const [theme, setThemeState] = useState<AppTheme>(initialTheme);
    const [isSaving, setIsSaving] = useState(false);
    const syncedUserRef = useRef<string | undefined>(undefined);

    // Ensure DOM reflects current theme immediately
    useEffect(() => {
        applyDomTheme(theme);
    }, [theme]);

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
                    applyDomTheme(dbTheme);
                }
            })
            .catch(() => {
                // keep current theme
            });

        return () => {
            cancelled = true;
        };
    }, [userId, session?.user?.role]);

    const setTheme = useCallback(
        (next: AppTheme) => {
            const safe: AppTheme = next === 'dark' ? 'dark' : 'light';
            setThemeState(safe);
            applyDomTheme(safe);

            if (userId && session?.user?.role !== 'CUSTOMER') {
                setIsSaving(true);
                saveUserTheme(safe)
                    .catch((err) => console.error('Failed to persist user theme:', err))
                    .finally(() => setIsSaving(false));
            }
        },
        [userId, session?.user?.role]
    );

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    return (
        <ThemeContext.Provider
            value={{
                theme,
                isDark: theme === 'dark',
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
