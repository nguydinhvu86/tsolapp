import React from 'react';

/**
 * Synchronous pre-paint Light Mode lock for all `/public/*` client-facing documents
 * (explicitly exempting `/public/dashboard-pro` which is an intentional dark BI wallboard).
 * Prevents SSR Dark Mode leakage when internal staff open public links and guards
 * against browser Auto-Dark / Force-Dark (Zalo, Chrome Android, Samsung Internet).
 */
const FORCE_LIGHT_SCRIPT = `
(function() {
  try {
    if (window.location.pathname.indexOf('/public/dashboard-pro') === 0) return;
    var root = document.documentElement;
    root.setAttribute('data-app-theme', 'light');
    root.classList.remove('dark');
    root.style.colorScheme = 'light only';
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'color-scheme');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'light only');
  } catch (e) {}
})();
`;

export default function PublicRootLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <script dangerouslySetInnerHTML={{ __html: FORCE_LIGHT_SCRIPT }} />
            {children}
        </>
    );
}
