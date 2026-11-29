'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Receipt, ShoppingCart, FileSignature, ArrowUpRight } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

interface RecentInvoice {
    id: string;
    code: string;
    date: string;
    totalAmount: number;
    statusLabel: string;
    statusColor: string;
}

interface RecentOrder {
    id: string;
    code: string;
    date: string;
    totalAmount: number;
    statusLabel: string;
    statusColor: string;
}

interface RecentQuote {
    id: string;
    code: string;
    date: string;
    totalAmount: number;
    statusLabel: string;
    statusColor: string;
}

interface DashboardRecentTabsProps {
    invoices: RecentInvoice[];
    orders: RecentOrder[];
    quotes: RecentQuote[];
}

export function DashboardRecentTabs({ invoices, orders, quotes }: DashboardRecentTabsProps) {
    // Auto-select the first tab that actually has items so the card never looks awkwardly empty
    const defaultTab: 'invoices' | 'orders' | 'quotes' =
        invoices.length > 0 ? 'invoices' : orders.length > 0 ? 'orders' : quotes.length > 0 ? 'quotes' : 'invoices';

    const [activeTab, setActiveTab] = useState<'invoices' | 'orders' | 'quotes'>(defaultTab);

    const tabs = [
        { id: 'invoices' as const, label: 'Hóa đơn', count: invoices.length, href: '/portal/invoices', icon: Receipt },
        { id: 'orders' as const, label: 'Đơn hàng', count: orders.length, href: '/portal/sales-orders', icon: ShoppingCart },
        { id: 'quotes' as const, label: 'Báo giá', count: quotes.length, href: '/portal/quotes', icon: FileSignature },
    ];

    const activeMeta = tabs.find((t) => t.id === activeTab)!;

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 sm:p-6 flex flex-col h-full">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Hoạt Động Gần Đây</h2>
                <Link
                    href={activeMeta.href}
                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                    Xem tất cả &rarr;
                </Link>
            </div>

            {/* Segmented Tab Bar */}
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl mt-3.5 mb-3">
                {tabs.map((tab) => {
                    const active = tab.id === activeTab;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                    active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200/80 text-slate-600'
                                }`}
                            >
                                {tab.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Tab List */}
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {activeTab === 'invoices' &&
                    (invoices.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <Receipt className="w-9 h-9 text-slate-300 mb-2" />
                            <p className="text-xs text-slate-500 font-medium">Chưa có hóa đơn nào.</p>
                        </div>
                    ) : (
                        invoices.map((inv) => (
                            <a
                                key={inv.id}
                                href={`/public/sales/invoice/${inv.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 transition-colors"
                            >
                                <div className="min-w-0">
                                    <p className="font-bold text-sm text-emerald-700 group-hover:text-emerald-800 flex items-center gap-1 truncate">
                                        <span className="truncate">{inv.code}</span>
                                        <ArrowUpRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </p>
                                    <p className="text-[11px] text-slate-400 font-medium">
                                        {new Date(inv.date).toLocaleDateString('vi-VN')}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="font-bold text-slate-900 text-sm font-mono">
                                        {formatCurrency(inv.totalAmount)}
                                    </p>
                                    <span className={`inline-block mt-0.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${inv.statusColor}`}>
                                        {inv.statusLabel}
                                    </span>
                                </div>
                            </a>
                        ))
                    ))}

                {activeTab === 'orders' &&
                    (orders.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <ShoppingCart className="w-9 h-9 text-slate-300 mb-2" />
                            <p className="text-xs text-slate-500 font-medium">Chưa có đơn đặt hàng nào.</p>
                        </div>
                    ) : (
                        orders.map((order) => (
                            <a
                                key={order.id}
                                href={`/public/sales/order/${order.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 transition-colors"
                            >
                                <div className="min-w-0">
                                    <p className="font-bold text-sm text-indigo-700 group-hover:text-indigo-800 flex items-center gap-1 truncate">
                                        <span className="truncate">{order.code}</span>
                                        <ArrowUpRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </p>
                                    <p className="text-[11px] text-slate-400 font-medium">
                                        {new Date(order.date).toLocaleDateString('vi-VN')}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="font-bold text-slate-900 text-sm font-mono">
                                        {formatCurrency(order.totalAmount)}
                                    </p>
                                    <span className={`inline-block mt-0.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${order.statusColor}`}>
                                        {order.statusLabel}
                                    </span>
                                </div>
                            </a>
                        ))
                    ))}

                {activeTab === 'quotes' &&
                    (quotes.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <FileSignature className="w-9 h-9 text-slate-300 mb-2" />
                            <p className="text-xs text-slate-500 font-medium">Chưa có báo giá nào.</p>
                        </div>
                    ) : (
                        quotes.map((q) => (
                            <a
                                key={q.id}
                                href={`/public/sales/estimate/${q.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 transition-colors"
                            >
                                <div className="min-w-0">
                                    <p className="font-bold text-sm text-sky-700 group-hover:text-sky-800 flex items-center gap-1 truncate">
                                        <span className="truncate">{q.code}</span>
                                        <ArrowUpRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </p>
                                    <p className="text-[11px] text-slate-400 font-medium">
                                        {new Date(q.date).toLocaleDateString('vi-VN')}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="font-bold text-slate-900 text-sm font-mono">
                                        {formatCurrency(q.totalAmount)}
                                    </p>
                                    <span className={`inline-block mt-0.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${q.statusColor}`}>
                                        {q.statusLabel}
                                    </span>
                                </div>
                            </a>
                        ))
                    ))}
            </div>
        </div>
    );
}
