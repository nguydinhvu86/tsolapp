'use client';

import React from 'react';
import Link from 'next/link';
import { Drawer } from '@/app/components/ui/Drawer';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import {
    Wallet,
    Calendar,
    Building2,
    User,
    CreditCard,
    Banknote,
    ExternalLink,
    CheckCircle2,
    XCircle,
    FileText
} from 'lucide-react';

interface PaymentQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    payment: any | null;
    mode: 'RECEIPT' | 'PAYMENT'; // RECEIPT = Thu tiền KH, PAYMENT = Chi trả NCC
}

export function PaymentQuickViewDrawer({
    isOpen,
    onClose,
    payment,
    mode,
}: PaymentQuickViewDrawerProps) {
    if (!payment) return null;

    const isReceipt = mode === 'RECEIPT';
    const isCancelled = payment.status === 'CANCELLED';
    const partner = isReceipt ? payment.customer : payment.supplier;
    const partnerHref = partner?.id ? (isReceipt ? `/customers/${partner.id}` : `/suppliers/${partner.id}`) : null;
    const detailHref = isReceipt ? `/sales/payments/${payment.id}` : `/purchasing/payments/${payment.id}`;

    const allocated = (payment.allocations || []).reduce((sum: number, a: any) => sum + (Number(a.amount) || 0), 0);
    const totalAmount = Number(payment.amount || 0);
    const unallocated = Math.max(0, totalAmount - allocated);

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={`${isReceipt ? 'Phiếu Thu Tiền' : 'Phiếu Thanh Toán NCC'} ${payment.code || ''}`}
            width="2xl"
        >
            <div className="space-y-5 font-sans">
                {/* Summary Card */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isReceipt ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                <Wallet size={17} />
                            </span>
                            <div>
                                <div className="text-xs font-bold text-slate-900">{payment.code}</div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                    <Calendar size={11} /> Ngày: {payment.date ? formatDate(payment.date) : '--'}
                                </div>
                            </div>
                        </div>

                        {isCancelled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <XCircle size={12} /> Đã hủy
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={12} /> Hoàn thành
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/70">
                        <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                            <div className="text-[10.5px] text-slate-400 font-semibold uppercase">Số tiền phiếu</div>
                            <div className={`text-sm font-mono font-bold mt-0.5 ${isCancelled ? 'line-through text-slate-400' : isReceipt ? 'text-emerald-700' : 'text-slate-900'}`}>
                                {formatMoney(totalAmount)}
                            </div>
                        </div>
                        <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                            <div className="text-[10.5px] text-slate-400 font-semibold uppercase">Đã phân bổ</div>
                            <div className="text-sm font-mono font-bold text-blue-700 mt-0.5">{formatMoney(allocated)}</div>
                        </div>
                        <div className="bg-white rounded-lg border border-slate-200/80 p-2.5">
                            <div className="text-[10.5px] text-slate-400 font-semibold uppercase">Còn dư</div>
                            <div className="text-sm font-mono font-bold text-amber-700 mt-0.5">{formatMoney(unallocated)}</div>
                        </div>
                    </div>
                </div>

                {/* Partner & Method Details */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 flex items-center gap-1.5">
                            {isReceipt ? <User size={13} /> : <Building2 size={13} />}
                            {isReceipt ? 'Khách hàng:' : 'Nhà cung cấp:'}
                        </span>
                        {partnerHref ? (
                            <Link href={partnerHref} className="font-bold text-slate-900 hover:text-emerald-700 hover:underline">
                                {partner?.name}
                            </Link>
                        ) : (
                            <span className="font-semibold text-slate-700">{partner?.name || 'Chưa gắn đối tác'}</span>
                        )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 flex items-center gap-1.5">
                            {payment.paymentMethod === 'CASH' ? <Banknote size={13} /> : <CreditCard size={13} />}
                            Phương thức:
                        </span>
                        <span className="font-semibold text-slate-800">
                            {payment.paymentMethod === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản ngân hàng'}
                        </span>
                    </div>
                    {payment.reference && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Số tham chiếu:</span>
                            <span className="font-mono font-medium text-slate-800">{payment.reference}</span>
                        </div>
                    )}
                </div>

                {/* Allocations List */}
                <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider m-0 flex items-center gap-1.5">
                        <FileText size={13} className="text-slate-400" />
                        Chi tiết phân bổ chứng từ ({(payment.allocations || []).length})
                    </h4>
                    {(payment.allocations || []).length === 0 ? (
                        <div className="py-5 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-slate-200/70">
                            Phiếu này chưa phân bổ vào hóa đơn cụ thể nào.
                        </div>
                    ) : (
                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white divide-y divide-slate-100">
                            {(payment.allocations || []).map((alloc: any, idx: number) => {
                                const doc = isReceipt ? alloc.invoice : alloc.bill;
                                const docLink = doc?.id
                                    ? (isReceipt ? `/sales/invoices/${doc.id}` : `/purchasing/bills/${doc.id}`)
                                    : null;
                                return (
                                    <div key={alloc.id || idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                        <div>
                                            {docLink ? (
                                                <Link href={docLink} className="font-mono font-bold text-emerald-700 hover:underline">
                                                    {doc?.code || doc?.supplierInvoice || 'Hóa đơn'}
                                                </Link>
                                            ) : (
                                                <span className="font-mono font-bold text-slate-700">Chứng từ #{idx + 1}</span>
                                            )}
                                            {doc?.date && (
                                                <span className="text-[11px] text-slate-400 ml-2">({formatDate(doc.date)})</span>
                                            )}
                                        </div>
                                        <span className="font-mono font-bold text-slate-900">{formatMoney(alloc.amount || 0)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {payment.notes && (
                    <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs text-slate-700 whitespace-pre-wrap">
                        <span className="block text-[10.5px] font-bold text-slate-400 uppercase mb-1">Ghi chú</span>
                        {payment.notes}
                    </div>
                )}

                <div className="flex justify-end pt-3 border-t border-slate-200">
                    <Link
                        href={detailHref}
                        className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors no-underline"
                    >
                        <ExternalLink size={14} /> Xem chi tiết đầy đủ
                    </Link>
                </div>
            </div>
        </Drawer>
    );
}
