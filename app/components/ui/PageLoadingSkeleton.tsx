import React from 'react';

export function PageLoadingSkeleton() {
    return (
        <div className="p-4 sm:p-6 space-y-5 animate-pulse font-sans">
            {/* Header Bar Skeleton */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-slate-200/80 shrink-0" />
                    <div className="space-y-2">
                        <div className="h-5 w-48 sm:w-64 bg-slate-200 rounded-md" />
                        <div className="h-3.5 w-64 sm:w-80 bg-slate-100 rounded-md" />
                    </div>
                </div>
                <div className="flex items-center gap-2.5">
                    <div className="h-9 w-28 bg-slate-100 rounded-xl" />
                    <div className="h-9 w-36 bg-emerald-100/80 rounded-xl" />
                </div>
            </div>

            {/* KPI Cards Skeleton */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                            <div className="h-3 w-20 bg-slate-200 rounded" />
                            <div className="w-8 h-8 rounded-lg bg-slate-100" />
                        </div>
                        <div className="h-6 w-28 bg-slate-200/90 rounded-md" />
                        <div className="h-2.5 w-24 bg-slate-100 rounded" />
                    </div>
                ))}
            </div>

            {/* Table Card Skeleton */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
                    <div className="h-9 flex-1 min-w-[200px] bg-slate-100 rounded-lg" />
                    <div className="h-9 w-36 bg-slate-100 rounded-lg" />
                    <div className="h-9 w-32 bg-slate-100 rounded-lg" />
                </div>
                <div className="divide-y divide-slate-100">
                    {[0, 1, 2, 3, 4, 5, 6].map((row) => (
                        <div key={row} className="px-4 py-3.5 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="h-4 w-24 bg-slate-200/80 rounded shrink-0" />
                                <div className="h-4 w-44 sm:w-64 bg-slate-100 rounded truncate" />
                            </div>
                            <div className="hidden md:block h-4 w-28 bg-slate-100 rounded" />
                            <div className="h-5 w-20 bg-slate-100 rounded-full" />
                            <div className="h-4 w-24 bg-slate-200/70 rounded" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
