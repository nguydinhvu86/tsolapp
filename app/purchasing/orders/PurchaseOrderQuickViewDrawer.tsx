'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Drawer } from '@/app/components/ui/Drawer';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { getPurchaseOrder } from '@/app/purchasing/actions';
import {
    ShoppingCart,
    Calendar,
    Building2,
    Phone,
    Mail,
    MapPin,
    ExternalLink,
    Edit2,
    CheckCircle2,
    Clock,
    XCircle
} from 'lucide-react';

interface PurchaseOrderQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    order: any | null;
    onEdit?: (order: any) => void;
}

const PO_STEPS = [
    { key: 'DRAFT', label: '1. Nháp' },
    { key: 'SENT', label: '2. Đã đặt' },
    { key: 'COMPLETED', label: '3. Xong' },
];

export function PurchaseOrderQuickViewDrawer({
    isOpen,
    onClose,
    order,
    onEdit,
}: PurchaseOrderQuickViewDrawerProps) {
    const [activeTab, setActiveTab] = useState<'items' | 'supplier' | 'notes'>('items');
    const [drawerOrder, setDrawerOrder] = useState<any>(order);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);

    useEffect(() => {
        setDrawerOrder(order);
        if (order?.id && !order.items) {
            setIsLoadingDetails(true);
            getPurchaseOrder(order.id)
                .then((res) => {
                    if (res) setDrawerOrder(res);
                })
                .catch((err) => console.error('Error loading PO details:', err))
                .finally(() => setIsLoadingDetails(false));
        }
    }, [order?.id]);

    const currentOrder = drawerOrder || order;
    if (!currentOrder) return null;

    const items = currentOrder.items || [];
    const stepIndex =
        currentOrder.status === 'COMPLETED'
            ? 2
            : currentOrder.status === 'SENT' || currentOrder.status === 'APPROVED' || currentOrder.status === 'PARTIAL'
                ? 1
                : currentOrder.status === 'DRAFT'
                    ? 0
                    : -1;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={`Đơn Đặt Hàng Mua ${currentOrder.code || ''}`}
            width="2xl"
        >
            <div className="space-y-5 font-sans">
                {/* Summary Banner */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <ShoppingCart size={16} />
                            </span>
                            <div>
                                <div className="text-xs font-bold text-slate-900">{currentOrder.code}</div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                    <Calendar size={11} /> Ngày đặt: {currentOrder.date ? formatDate(currentOrder.date) : '--'}
                                </div>
                            </div>
                        </div>
                        <StatusBadge status={currentOrder.status} />
                    </div>

                    {currentOrder.status === 'CANCELLED' ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                            <XCircle size={12} /> Đơn mua hàng đã hủy
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                            {PO_STEPS.map((step, idx) => {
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
                                Đơn mua hàng chưa có chi tiết sản phẩm.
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
                                <span>Tạm tính:</span>
                                <span className="font-mono font-semibold">{formatMoney(currentOrder.subTotal || 0)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Thuế VAT:</span>
                                <span className="font-mono font-semibold">{formatMoney(currentOrder.taxAmount || 0)}</span>
                            </div>
                            <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-slate-900 font-bold">
                                <span>Tổng đơn đặt hàng:</span>
                                <span className="text-base font-mono text-emerald-700">{formatMoney(currentOrder.totalAmount || 0)}</span>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'supplier' && (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                        {currentOrder.supplier ? (
                            <>
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                                        <Building2 size={17} />
                                    </div>
                                    <div>
                                        <Link href={`/suppliers/${currentOrder.supplier.id}`} className="font-bold text-sm text-slate-900 hover:text-emerald-700 hover:underline">
                                            {currentOrder.supplier.name}
                                        </Link>
                                        {currentOrder.supplier.taxCode && (
                                            <div className="text-[11px] text-slate-500 font-mono">MST: {currentOrder.supplier.taxCode}</div>
                                        )}
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-slate-600">
                                    <div className="flex items-center gap-2">
                                        <Phone size={13} className="text-slate-400 shrink-0" />
                                        <span>{currentOrder.supplier.phone || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Mail size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{currentOrder.supplier.email || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex items-start gap-2 sm:col-span-2">
                                        <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                                        <span>{currentOrder.supplier.address || 'Chưa cập nhật'}</span>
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
                        {currentOrder.notes ? currentOrder.notes : <span className="text-slate-400 italic">Không có ghi chú nào cho đơn đặt hàng này.</span>}
                    </div>
                )}

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                    <Link
                        href={`/purchasing/orders/${currentOrder.id}`}
                        className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                    >
                        <ExternalLink size={14} /> Xem chi tiết đầy đủ
                    </Link>

                    {currentOrder.status === 'DRAFT' && onEdit && (
                        <button
                            type="button"
                            onClick={() => onEdit(currentOrder)}
                            className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <Edit2 size={14} /> Sửa đơn mua
                        </button>
                    )}
                </div>
            </div>
        </Drawer>
    );
}
