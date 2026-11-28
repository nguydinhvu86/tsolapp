'use client';

import React from 'react';
import Link from 'next/link';
import { Drawer } from '@/app/components/ui/Drawer';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import {
    Receipt,
    Calendar,
    Building2,
    UserCircle2,
    CreditCard,
    Banknote,
    ExternalLink,
    Edit,
    Paperclip
} from 'lucide-react';

interface ExpenseQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    expense: any | null;
    onEdit?: (expense: any) => void;
}

export function ExpenseQuickViewDrawer({
    isOpen,
    onClose,
    expense,
    onEdit,
}: ExpenseQuickViewDrawerProps) {
    if (!expense) return null;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={`Khoản Chi ${expense.code || ''}`}
            width="2xl"
        >
            <div className="space-y-5 font-sans">
                {/* Summary Banner */}
                <div className="bg-rose-50/60 border border-rose-200/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                            <Receipt size={17} />
                        </span>
                        <div>
                            <div className="text-xs font-bold text-slate-900">{expense.code}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <Calendar size={11} /> Ngày chi: {expense.date ? formatDate(new Date(expense.date)) : '--'}
                            </div>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-[10.5px] font-semibold uppercase text-slate-500">Số tiền chi</div>
                        <div className="text-base font-mono font-bold text-rose-700">
                            -{formatMoney(expense.amount || 0)}
                        </div>
                    </div>
                </div>

                {/* Details Card */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Danh mục chi phí:</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-semibold">
                            {expense.category?.name || '--'}
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Đối tượng / Người nhận:</span>
                        <span className="font-semibold text-slate-900">{expense.payee || '---'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 flex items-center gap-1.5">
                            {expense.paymentMethod === 'BANK_TRANSFER' ? <CreditCard size={13} /> : <Banknote size={13} />}
                            Phương thức:
                        </span>
                        <span className="font-semibold text-slate-800">
                            {expense.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản ngân hàng' : 'Tiền mặt'}
                        </span>
                    </div>
                    {expense.customer && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 flex items-center gap-1.5">
                                <UserCircle2 size={13} /> Khách hàng liên kết:
                            </span>
                            <Link href={`/customers/${expense.customer.id}`} className="font-bold text-blue-700 hover:underline">
                                {expense.customer.name}
                            </Link>
                        </div>
                    )}
                    {expense.supplier && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 flex items-center gap-1.5">
                                <Building2 size={13} /> Nhà cung cấp liên kết:
                            </span>
                            <Link href={`/suppliers/${expense.supplier.id}`} className="font-bold text-amber-700 hover:underline">
                                {expense.supplier.name}
                            </Link>
                        </div>
                    )}
                </div>

                {/* Description */}
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[80px]">
                    <span className="block text-[10.5px] font-bold text-slate-400 uppercase mb-1">Mô tả chi tiết</span>
                    {expense.description || <span className="text-slate-400 italic">Không có mô tả thêm.</span>}
                </div>

                {expense.attachment && (
                    <a
                        href={expense.attachment}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-emerald-700 transition-colors no-underline"
                    >
                        <Paperclip size={14} /> Xem chứng từ đính kèm
                    </a>
                )}

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                    <Link
                        href={`/sales/expenses/${expense.id}`}
                        className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                    >
                        <ExternalLink size={14} /> Xem chi tiết đầy đủ
                    </Link>

                    {onEdit && (
                        <button
                            type="button"
                            onClick={() => onEdit(expense)}
                            className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <Edit size={14} /> Sửa khoản chi
                        </button>
                    )}
                </div>
            </div>
        </Drawer>
    );
}
