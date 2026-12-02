'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Drawer } from '@/app/components/ui/Drawer';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { getSalesOrderById } from './actions';
import {
    PackageCheck,
    Printer,
    ExternalLink,
    Copy,
    Check,
    Building2,
    Phone,
    Mail,
    MapPin,
    Calendar,
    Edit,
    ArrowRightLeft,
    Receipt,
    FileText,
    Clock,
    CheckCircle2,
    XCircle
} from 'lucide-react';

interface SalesOrderQuickViewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    order: any | null;
    onStatusChange: (id: string, newStatus: string) => void;
    onEdit: (order: any) => void;
    onConvertToInvoice?: (id: string) => void;
    onOrderLoaded?: (updatedOrder: any) => void;
}

const ORDER_STEPS = [
    { key: 'DRAFT', label: '1. Nháp' },
    { key: 'CONFIRMED', label: '2. Đã chốt' },
    { key: 'COMPLETED', label: '3. Xong' },
];

export function SalesOrderQuickViewDrawer({
    isOpen,
    onClose,
    order,
    onStatusChange,
    onEdit,
    onConvertToInvoice,
    onOrderLoaded,
}: SalesOrderQuickViewDrawerProps) {
    const [copiedShareLink, setCopiedShareLink] = useState(false);
    const [activeTab, setActiveTab] = useState<'items' | 'customer' | 'notes'>('items');
    const [drawerOrder, setDrawerOrder] = useState<any>(order);
    const [isLoadingItems, setIsLoadingItems] = useState(false);

    useEffect(() => {
        setDrawerOrder(order);
        if (order?.id && (!order.items || (order.items.length === 0 && (order.totalAmount > 0 || order.subTotal > 0)))) {
            setIsLoadingItems(true);
            getSalesOrderById(order.id)
                .then((res) => {
                    if (res?.success && res.data) {
                        setDrawerOrder(res.data);
                        if (onOrderLoaded) {
                            onOrderLoaded(res.data);
                        }
                    }
                })
                .catch((err) => console.error('Error fetching order items:', err))
                .finally(() => setIsLoadingItems(false));
        }
    }, [order?.id]);

    useEffect(() => {
        if (!order?.id) return;
        setDrawerOrder((prev: any) => {
            if (!prev || prev.id !== order.id) return order;
            return {
                ...prev,
                status: order.status ?? prev.status
            };
        });
    }, [order?.status]);

    const ord = drawerOrder || order;
    if (!ord) return null;

    const handleCopyPublicUrl = async () => {
        const { copySignedPublicUrl } = await import('@/lib/copy-public-link');
        await copySignedPublicUrl(`/public/sales/order/${ord.id}`, ord.id, 'SALES_ORDER');
        setCopiedShareLink(true);
        setTimeout(() => setCopiedShareLink(false), 2000);
    };

    const currentStepIdx = ORDER_STEPS.findIndex((s) => s.key === ord.status);
    const items = ord.items || [];

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={`Đơn Đặt Hàng ${ord.code || ''}`}
            width="2xl"
        >
            <div className="space-y-5 font-sans">
                {/* Status Banner & Pipeline Steps */}
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <PackageCheck size={16} />
                            </span>
                            <div>
                                <div className="text-xs font-bold text-slate-900">{ord.code}</div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                    <Calendar size={11} />
                                    Ngày lập: {ord.date ? formatDate(new Date(ord.date)) : '--'}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {ord.status === 'CANCELLED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    <XCircle size={12} /> Đã hủy
                                </span>
                            ) : (
                                <select
                                    value={ord.status}
                                    onChange={(e) => onStatusChange(ord.id, e.target.value)}
                                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 cursor-pointer"
                                >
                                    <option value="DRAFT">Bản nháp</option>
                                    <option value="CONFIRMED">Đã chốt đơn</option>
                                    <option value="COMPLETED">Hoàn thành</option>
                                    <option value="CANCELLED">Đã hủy</option>
                                </select>
                            )}
                        </div>
                    </div>

                    {ord.status !== 'CANCELLED' && (
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                            {ORDER_STEPS.map((step, idx) => {
                                const done = currentStepIdx >= idx;
                                return (
                                    <div
                                        key={step.key}
                                        className={`px-1.5 sm:px-2.5 py-1.5 rounded-lg border text-[10px] sm:text-[11px] font-semibold flex items-center justify-center sm:justify-start gap-1 ${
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

                {/* Linked Invoices Flow (if any) */}
                {ord.invoices && ord.invoices.length > 0 && (
                    <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-blue-900 font-semibold">
                            <Receipt size={15} className="text-blue-600 shrink-0" />
                            <span>Hóa đơn đã xuất ({ord.invoices.length}):</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {ord.invoices.map((inv: any) => (
                                <Link
                                    key={inv.id}
                                    href={`/sales/invoices/${inv.id}`}
                                    className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition-colors no-underline"
                                >
                                    {inv.code}
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {/* Navigation Tabs */}
                <div className="flex border-b border-slate-200 gap-4">
                    {[
                        { id: 'items', label: `Sản phẩm (${items.length})` },
                        { id: 'customer', label: 'Khách hàng' },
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

                {/* Tab Content */}
                {activeTab === 'items' && (
                    <div className="space-y-3">
                        {isLoadingItems ? (
                            <div className="py-8 text-center text-xs text-slate-500 animate-pulse">
                                Đang tải chi tiết sản phẩm...
                            </div>
                        ) : items.length === 0 ? (
                            <div className="py-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-slate-200/70">
                                Đơn đặt hàng này chưa có dòng sản phẩm chi tiết.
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
                                                    {item.description && (
                                                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                                            {item.description}
                                                        </div>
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
                                <span>Tạm tính (trước VAT):</span>
                                <span className="font-mono font-semibold">{formatMoney(ord.subTotal || 0)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Thuế VAT:</span>
                                <span className="font-mono font-semibold">{formatMoney(ord.taxAmount || 0)}</span>
                            </div>
                            <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-slate-900 font-bold">
                                <span>Tổng thanh toán:</span>
                                <span className="text-base font-mono text-emerald-700">{formatMoney(ord.totalAmount || 0)}</span>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'customer' && (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                        {ord.customer ? (
                            <>
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                                            <Building2 size={17} />
                                        </div>
                                        <div>
                                            <Link href={`/customers/${ord.customer.id}`} className="font-bold text-sm text-slate-900 hover:text-emerald-700 hover:underline">
                                                {ord.customer.name}
                                            </Link>
                                            {ord.customer.taxCode && (
                                                <div className="text-[11px] text-slate-500 font-mono">MST: {ord.customer.taxCode}</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-slate-600">
                                    <div className="flex items-center gap-2">
                                        <Phone size={13} className="text-slate-400 shrink-0" />
                                        <span>{ord.customer.phone || 'Chưa cập nhật'}</span>
                                        {ord.customer.phone && (
                                            <ClickToCallButton phoneNumber={ord.customer.phone} />
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Mail size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{ord.customer.email || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex items-start gap-2 sm:col-span-2">
                                        <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                                        <span>{ord.customer.address || 'Chưa cập nhật'}</span>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="text-slate-400 italic">Không có thông tin khách hàng</div>
                        )}
                    </div>
                )}

                {activeTab === 'notes' && (
                    <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-h-[100px]">
                        {ord.notes ? ord.notes : <span className="text-slate-400 italic">Không có ghi chú nào cho đơn đặt hàng này.</span>}
                    </div>
                )}

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                            href={`/print/sales/order/${ord.id}`}
                            target="_blank"
                            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                        >
                            <Printer size={14} /> In PDF
                        </Link>
                        <button
                            type="button"
                            onClick={handleCopyPublicUrl}
                            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            {copiedShareLink ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                            {copiedShareLink ? 'Đã chép link' : 'Link gửi KH'}
                        </button>
                        <Link
                            href={`/sales/orders/${ord.id}`}
                            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 transition-colors no-underline"
                        >
                            <ExternalLink size={14} /> Chi tiết
                        </Link>
                    </div>

                    <div className="flex items-center gap-2">
                        {ord.status === 'DRAFT' && (
                            <button
                                type="button"
                                onClick={() => onEdit(ord)}
                                className="h-9 px-3.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <Edit size={14} /> Sửa đơn
                            </button>
                        )}
                        {(ord.status === 'DRAFT' || ord.status === 'CONFIRMED') && onConvertToInvoice && (
                            <button
                                type="button"
                                onClick={() => onConvertToInvoice(ord.id)}
                                className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <ArrowRightLeft size={14} /> Lên Hóa Đơn
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Drawer>
    );
}
