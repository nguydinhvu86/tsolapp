'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Drawer } from '@/app/components/ui/Drawer';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { getPurchaseBill } from '@/app/purchasing/actions';
import {
    Receipt,
    Calendar,
    Building2,
    Phone,
    Mail,
    MapPin,
    ExternalLink,
    Edit2,
    CheckCircle,
    ShoppingCart,
    CheckCircle2,
    Clock,
    XCircle
} from 'lucide-react';

interface PurchaseBillQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    bill: any | null;
    onEdit?: (bill: any) => void;
    onApprove?: (bill: any) => void;
}

const BILL_STEPS = [
    { key: 'DRAFT', label: '1. Nháp' },
    { key: 'APPROVED', label: '2. Đã duyệt' },
    { key: 'PAID', label: '3. Đã TT' },
];

export function PurchaseBillQuickViewDrawer({
    isOpen,
    onClose,
    bill,
    onEdit,
    onApprove,
}: PurchaseBillQuickViewDrawerProps) {
    const [activeTab, setActiveTab] = useState<'items' | 'supplier' | 'notes'>('items');
    const [drawerBill, setDrawerBill] = useState<any>(bill);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);

    useEffect(() => {
        setDrawerBill(bill);
        if (bill?.id && !bill.items) {
            setIsLoadingDetails(true);
            getPurchaseBill(bill.id)
                .then((res) => {
                    if (res) setDrawerBill(res);
                })
                .catch((err) => console.error('Error loading bill details:', err))
                .finally(() => setIsLoadingDetails(false));
        }
    }, [bill?.id]);

    const currentBill = drawerBill || bill;
    if (!currentBill) return null;

    const items = currentBill.items || [];
    const total = Number(currentBill.totalAmount || 0);
    const paid = Number(currentBill.paidAmount || 0);
    const remaining = Math.max(0, total - paid);
    const stepIndex =
        currentBill.status === 'PAID'
            ? 2
            : currentBill.status === 'APPROVED' || currentBill.status === 'PARTIAL_PAID'
                ? 1
                : currentBill.status === 'DRAFT'
                    ? 0
                    : -1;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={`Hóa Đơn Mua Hàng ${currentBill.code || ''}`}
            width="2xl"
        >
            <div className="space-y-5 font-sans">
                {/* Summary Banner */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <Receipt size={16} />
                            </span>
                            <div>
                                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                                    <span>{currentBill.code}</span>
                                    {currentBill.supplierInvoice && (
                                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10.5px] font-mono text-slate-600">
                                            VAT: {currentBill.supplierInvoice}
                                        </span>
                                    )}
                                </div>
                                <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                                    <span className="flex items-center gap-1">
                                        <Calendar size={11} /> Ngày HĐ: {currentBill.date ? formatDate(currentBill.date) : '--'}
                                    </span>
                                    {currentBill.dueDate && (
                                        <span>Hạn TT: {formatDate(currentBill.dueDate)}</span>
                                    )}
                                </div>
                            </div>
                        </div>
                        <StatusBadge status={currentBill.status} />
                    </div>

                    {currentBill.status === 'CANCELLED' ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                            <XCircle size={12} /> Hóa đơn đã bị hủy
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                            {BILL_STEPS.map((step, idx) => {
                                const done = stepIndex >= idx;
                                return (
                                    <div
                                        key={step.key}
                                        className={`px-1.5 sm:px-2 py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-semibold flex items-center justify-center sm:justify-start gap-1 ${
                                            done
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : 'bg-white border-slate-200 text-slate-400'
                                        }`}
                                    >
                                        {done ? <CheckCircle2 size={11} className="shrink-0 text-emerald-600" /> : <Clock size={11} className="shrink-0" />}
                                        <span className="truncate">{step.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Linked Purchase Order */}
                {currentBill.order && (
                    <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-blue-900 font-semibold">
                            <ShoppingCart size={15} className="text-blue-600 shrink-0" />
                            <span>Từ Đơn Đặt Hàng (PO):</span>
                        </div>
                        <Link
                            href={`/purchasing/orders/${currentBill.order.id}`}
                            className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition-colors no-underline"
                        >
                            {currentBill.order.code}
                        </Link>
                    </div>
                )}

                {/* Tabs */}
                <div className="flex border-b border-slate-200 gap-4">
                    {[
                        { id: 'items', label: `Sản phẩm (${items.length})` },
                        { id: 'supplier', label: 'Nhà cung cấp' },
                        { id: 'notes', label: 'Ghi chú' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                                activeTab === tab.id
                                    ? 'border-emerald-600 text-emerald-700'
                                    : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {activeTab === 'items' && (
                    <div className="space-y-3">
                        {isLoadingDetails ? (
                            <div className="py-8 text-center text-xs text-slate-500 animate-pulse">
                                Đang tải chi tiết sản phẩm...
                            </div>
                        ) : items.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-slate-200/70">
                                Hóa đơn chưa có chi tiết sản phẩm.
                            </div>
                        ) : (
                            <div className="border border-slate-200 rounded-xl overflow-x-auto">
                                <table className="w-full text-xs text-left bg-white">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                        <tr>
                                            <th className="py-2.5 px-3 font-bold text-[11px] uppercase">Sản phẩm</th>
                                            <th className="py-2.5 px-2 font-bold text-[11px] uppercase text-center">SL</th>
                                            <th className="py-2.5 px-2 font-bold text-[11px] uppercase text-right">Đơn giá</th>
                                            <th className="py-2.5 px-3 font-bold text-[11px] uppercase text-right">Thành tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {items.map((item: any, idx: number) => (
                                            <tr key={item.id || idx} className="hover:bg-slate-50/70">
                                                <td className="py-2.5 px-3">
                                                    <div className="font-semibold text-slate-900">
                                                        {item.product?.name || item.customName || 'Sản phẩm'}
                                                    </div>
                                                    {item.product?.sku && (
                                                        <div className="text-[10.5px] font-mono text-slate-400">{item.product.sku}</div>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                                                    {item.quantity} <span className="text-[10.5px] text-slate-400">{item.product?.unit || item.unit || ''}</span>
                                                </td>
                                                <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                                                    {formatMoney(item.unitPrice || 0)}
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                                    {formatMoney(item.totalPrice || 0)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3.5 space-y-1.5 text-xs">
                            <div className="flex justify-between text-slate-600">
                                <span>Tổng giá trị hóa đơn:</span>
                                <span className="font-mono font-bold text-slate-900">{formatMoney(total)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-700">
                                <span>Đã thanh toán NCC:</span>
                                <span className="font-mono font-semibold">{formatMoney(paid)}</span>
                            </div>
                            <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-slate-900 font-bold">
                                <span>Công nợ còn lại:</span>
                                <span className={`text-base font-mono ${remaining > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                    {formatMoney(remaining)}
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'supplier' && (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                        {currentBill.supplier ? (
                            <>
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                                        <Building2 size={17} />
                                    </div>
                                    <div>
                                        <Link href={`/suppliers/${currentBill.supplier.id}`} className="font-bold text-sm text-slate-900 hover:text-emerald-700 hover:underline">
                                            {currentBill.supplier.name}
                                        </Link>
                                        {currentBill.supplier.taxCode && (
                                            <div className="text-[11px] text-slate-500 font-mono">MST: {currentBill.supplier.taxCode}</div>
                                        )}
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-slate-600">
                                    <div className="flex items-center gap-2">
                                        <Phone size={13} className="text-slate-400 shrink-0" />
                                        <span>{currentBill.supplier.phone || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Mail size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{currentBill.supplier.email || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex items-start gap-2 sm:col-span-2">
                                        <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                                        <span>{currentBill.supplier.address || 'Chưa cập nhật'}</span>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="text-slate-400 italic">Không có thông tin nhà cung cấp</div>
                        )}
                    </div>
                )}

                {activeTab === 'notes' && (
                    <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[100px]">
                        {currentBill.notes ? currentBill.notes : <span className="text-slate-400 italic">Không có ghi chú nào cho hóa đơn này.</span>}
                    </div>
                )}

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                    <Link
                        href={`/purchasing/bills/${currentBill.id}`}
                        className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                    >
                        <ExternalLink size={14} /> Xem chi tiết đầy đủ
                    </Link>

                    <div className="flex items-center gap-2">
                        {currentBill.status !== 'CANCELLED' && onEdit && (
                            <button
                                type="button"
                                onClick={() => onEdit(currentBill)}
                                className="h-9 px-3.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <Edit2 size={14} /> Sửa hóa đơn
                            </button>
                        )}
                        {currentBill.status === 'DRAFT' && onApprove && (
                            <button
                                type="button"
                                onClick={() => onApprove(currentBill)}
                                className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <CheckCircle size={14} /> Duyệt & Nhập kho
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Drawer>
    );
}
