'use client';

import { useEffect, useRef } from 'react';

interface PublicViewTrackerProps {
    entityType: 'SALES_ESTIMATE' | 'QUOTE' | 'SALES_INVOICE';
    entityId: string;
    token?: string;
}

export function PublicViewTracker({ entityType, entityId, token }: PublicViewTrackerProps) {
    const trackedRef = useRef(false);

    useEffect(() => {
        if (trackedRef.current) return;
        // Skip hidden iframe loads (e.g. PDF generation in SendEmailModal)
        if (typeof window === 'undefined' || window.self !== window.top) return;

        trackedRef.current = true;

        const payload = {
            entityType,
            entityId,
            token: token || new URLSearchParams(window.location.search).get('token') || undefined,
            targetUrl: window.location.pathname,
            referer: document.referrer || undefined,
        };

        fetch('/api/public/track-view', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            keepalive: true,
        }).catch(() => {
            // Silently ignore tracking failures so document display is never impacted
        });
    }, [entityType, entityId, token]);

    return null;
}
