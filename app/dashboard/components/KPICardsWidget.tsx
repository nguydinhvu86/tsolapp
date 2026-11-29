'use client';

import React from 'react';
import Link from 'next/link';
import { DollarSign, Receipt, CreditCard, AlertCircle, TrendingUp, TrendingDown, ArrowUpRight } from 'lucide-react';
import { formatMoney } from '@/lib/utils/formatters';

interface KPICardsWidgetProps {
    revenueThisMonth: number;
    revenueLastMonth: number;
    invoicesThisMonth: number;
    invoicesLastMonth: number;
    paymentsThisMonth: number;
    paymentsLastMonth: number;
    debtThisMonth: number;
    debtLastMonth: number;
}

export function KPICardsWidget({
    revenueThisMonth = 0,
    revenueLastMonth = 0,
    invoicesThisMonth = 0,
    invoicesLastMonth = 0,
    paymentsThisMonth = 0,
    paymentsLastMonth = 0,
    debtThisMonth = 0,
    debtLastMonth = 0,
}: KPICardsWidgetProps) {
    const renderMoney = (val: number) => {
        const full = formatMoney(val);
        const num = full.replace(/[đ₫?]/g, '').trim() || '0';
        return (
            <div className="flex items-baseline gap-1 min-w-0" title={full}>
                <span className="text-xl sm:text-[23px] font-extrabold text-slate-900 tracking-tight font-sans tabular-nums truncate">
                    {num}
                </span>
                <span className="text-xs font-semibold text-slate-400 select-none">₫</span>
            </div>
        );
    };

    const calcGrowth = (curr: number, prev: number) => {
        if (prev > 0) return ((curr - prev) / prev) * 100;
        return curr > 0 ? 100 : 0;
    };

    const revenueGrowth = calcGrowth(revenueThisMonth, revenueLastMonth);
    const invoiceGrowth = calcGrowth(invoicesThisMonth, invoicesLastMonth);
    const paymentGrowth = calcGrowth(paymentsThisMonth, paymentsLastMonth);
    const debtGrowth = calcGrowth(debtThisMonth, debtLastMonth);

    const isRevenueUp = revenueGrowth >= 0;
    const isInvoiceUp = invoiceGrowth >= 0;
    const isPaymentUp = paymentGrowth >= 0;
    const isDebtGood = debtGrowth <= 0;

    // Real operational ratios derived strictly from actual month numbers
    const collectionRatio = revenueThisMonth > 0 ? Math.min(100, (paymentsThisMonth / revenueThisMonth) * 100) : 0;
    const avgPerInvoice = invoicesThisMonth > 0 ? revenueThisMonth / invoicesThisMonth : 0;

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3.5">
            {/* 1. DOANH THU THÁNG NÀY */}
            <Link
                href="/sales/invoices"
                className="relative bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-4.5 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_20px_-4px_rgba(14,165,233,0.14)] hover:border-sky-300/80 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden group block"
            >
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-sky-500 to-teal-500" />
                <div className="flex justify-between items-start mb-2.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        DOANH THU THÁNG NÀY
                        <ArrowUpRight size={12} className="text-slate-300 group-hover:text-sky-600 transition-colors" />
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 border border-sky-200/70 flex items-center justify-center shrink-0">
                        <DollarSign size={18} strokeWidth={2.2} />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    {renderMoney(revenueThisMonth)}
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    isRevenueUp
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                }`}
                            >
                                {isRevenueUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {Math.abs(revenueGrowth).toFixed(1)}%
                            </span>
                            <span className="text-[11px] font-medium text-slate-400">vs tháng trước</span>
                        </div>
                        <span className="text-[10px] font-semibold text-sky-600 opacity-0 group-hover:opacity-100 transition-opacity">Chi tiết →</span>
                    </div>
                </div>
            </Link>

            {/* 2. HÓA ĐƠN PHÁT HÀNH */}
            <Link
                href="/sales/invoices"
                className="relative bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-4.5 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_20px_-4px_rgba(139,92,246,0.14)] hover:border-violet-300/80 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden group block"
            >
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-violet-500 to-purple-500" />
                <div className="flex justify-between items-start mb-2.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        HÓA ĐƠN PHÁT HÀNH
                        <ArrowUpRight size={12} className="text-slate-300 group-hover:text-violet-600 transition-colors" />
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 border border-violet-200/70 flex items-center justify-center shrink-0">
                        <Receipt size={18} strokeWidth={2.2} />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-xl sm:text-[23px] font-extrabold text-slate-900 tracking-tight font-sans tabular-nums">
                                {invoicesThisMonth}
                            </span>
                            <span className="text-xs text-slate-400 font-bold">hóa đơn</span>
                        </div>
                        {avgPerInvoice > 0 && (
                            <span className="text-[10.5px] font-mono font-semibold text-slate-400 truncate" title="Giá trị trung bình/HĐ">
                                TB {formatMoney(avgPerInvoice)}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 text-xs pt-0.5">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    isInvoiceUp
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                }`}
                            >
                                {isInvoiceUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {Math.abs(invoiceGrowth).toFixed(1)}%
                            </span>
                            <span className="text-[11px] font-medium text-slate-400">vs tháng trước</span>
                        </div>
                        <span className="text-[10px] font-semibold text-violet-600 opacity-0 group-hover:opacity-100 transition-opacity">Chi tiết →</span>
                    </div>
                </div>
            </Link>

            {/* 3. TIỀN THỰC THU */}
            <Link
                href="/accounting/cash-book"
                className="relative bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-4.5 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_20px_-4px_rgba(16,185,129,0.14)] hover:border-emerald-300/80 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden group block"
            >
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-500 to-teal-500" />
                <div className="flex justify-between items-start mb-2.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        TIỀN THỰC THU
                        <ArrowUpRight size={12} className="text-slate-300 group-hover:text-emerald-600 transition-colors" />
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
                        <CreditCard size={18} strokeWidth={2.2} />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    {renderMoney(paymentsThisMonth)}
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    isPaymentUp
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                }`}
                            >
                                {isPaymentUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {Math.abs(paymentGrowth).toFixed(1)}%
                            </span>
                            <span className="text-[11px] font-medium text-slate-400">vs tháng trước</span>
                        </div>
                        {revenueThisMonth > 0 && (
                            <span className="text-[10.5px] font-mono font-bold text-emerald-700 whitespace-nowrap">
                                Thu hồi {collectionRatio.toFixed(0)}%
                            </span>
                        )}
                    </div>
                </div>
            </Link>

            {/* 4. CÔNG NỢ QUÁ HẠN */}
            <Link
                href="/accounting/debts"
                className="relative bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-4.5 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_20px_-4px_rgba(245,158,11,0.14)] hover:border-amber-300/80 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden group block"
            >
                <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-amber-500 to-rose-500" />
                <div className="flex justify-between items-start mb-2.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        CÔNG NỢ QUÁ HẠN
                        <ArrowUpRight size={12} className="text-slate-300 group-hover:text-amber-600 transition-colors" />
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shrink-0">
                        <AlertCircle size={18} strokeWidth={2.2} />
                    </div>
                </div>

                <div className="flex flex-col gap-1.5">
                    {renderMoney(debtThisMonth)}
                    <div className="flex items-center justify-between gap-1.5 text-xs pt-0.5">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                    isDebtGood
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                }`}
                            >
                                {isDebtGood ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                                {isDebtGood ? 'Giảm' : 'Tăng'} {Math.abs(debtGrowth).toFixed(1)}%
                            </span>
                            <span className="text-[11px] font-medium text-slate-400">vs tháng trước</span>
                        </div>
                        <span className="text-[10px] font-semibold text-amber-700 opacity-0 group-hover:opacity-100 transition-opacity">Đối soát →</span>
                    </div>
                </div>
            </Link>
        </div>
    );
}
