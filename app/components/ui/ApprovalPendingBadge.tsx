'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { CheckSquare } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getPendingApprovalCount } from '@/app/accounting/approvals/actions';

export function ApprovalPendingBadge() {
    const { data: session } = useSession();
    const [pendingCount, setPendingCount] = useState(0);

    const role = (session?.user as any)?.role;
    const canSee = role === 'ADMIN' || role === 'MANAGER' || role === 'CFO' || role === 'CEO' || ((session?.user as any)?.permissions || []).includes('APPROVALS_VIEW');

    useEffect(() => {
        if (!session?.user?.id || !canSee) return;
        let active = true;

        const refresh = async () => {
            const count = await getPendingApprovalCount();
            if (active) setPendingCount(count);
        };

        refresh();
        const interval = setInterval(refresh, 30000);
        const onUpdated = () => refresh();
        window.addEventListener('approvals:updated', onUpdated);

        return () => {
            active = false;
            clearInterval(interval);
            window.removeEventListener('approvals:updated', onUpdated);
        };
    }, [session?.user?.id, canSee]);

    if (!session?.user?.id || !canSee) return null;

    return (
        <Link
            href="/accounting/approvals"
            className={`relative flex items-center justify-center w-8 h-8 rounded-lg border transition-all shrink-0 no-underline ${
                pendingCount > 0
                    ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                    : 'bg-transparent text-slate-400 border-transparent hover:bg-slate-100 hover:text-slate-700'
            }`}
            title={pendingCount > 0 ? `Có ${pendingCount} yêu cầu chờ phê duyệt` : 'Trung tâm Phê duyệt'}
            aria-label="Trung tâm Phê duyệt"
        >
            <CheckSquare size={16} />
            {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold flex items-center justify-center shadow-xs">
                    {pendingCount > 99 ? '99+' : pendingCount}
                </span>
            )}
        </Link>
    );
}
