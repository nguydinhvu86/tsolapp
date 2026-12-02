'use client';

import React, { useState } from 'react';
import { QrCode, Copy, Check, Building2, Phone, Landmark } from 'lucide-react';
import { Modal } from '@/app/components/ui/Modal';

interface PortalPaymentQrModalProps {
    debtBalance: number;
    customerCode: string;
    customerName: string;
    companyName: string;
    companyPhone?: string;
    bankInfoContent?: string;
    bankBin?: string;
    bankAccount?: string;
    bankOwner?: string;
    bankName?: string;
    customMemo?: string;
    buttonLabel?: string;
    buttonClassName?: string;
    modalTitle?: string;
}

export function PortalPaymentQrModal({
    debtBalance,
    customerCode,
    customerName,
    companyName,
    companyPhone,
    bankInfoContent,
    bankBin,
    bankAccount,
    bankOwner,
    bankName,
    customMemo,
    buttonLabel = 'Thanh toán / QR',
    buttonClassName,
    modalTitle = 'Hướng dẫn thanh toán công nợ',
}: PortalPaymentQrModalProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    if (debtBalance <= 0) return null;

    const amount = Math.round(debtBalance);
    const memo = (customMemo || `TT CONG NO ${customerCode || customerName}`).trim().slice(0, 50);
    const formattedAmount = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);

    // Extract account number fallback from free-text BANK_INFO_CONTENT if explicit fields aren't set
    const extractedAccount = bankAccount || (bankInfoContent?.match(/(\d{6,20})/)?.[1] ?? '');
    const canRenderVietQr = Boolean(bankBin && extractedAccount);
    const vietQrUrl = canRenderVietQr
        ? `https://img.vietqr.io/image/${encodeURIComponent(bankBin!)}-${encodeURIComponent(extractedAccount)}-qr_only.png?amount=${amount}&addInfo=${encodeURIComponent(memo)}${bankOwner ? `&accountName=${encodeURIComponent(bankOwner)}` : ''}`
        : null;

    const handleCopy = async (value: string, key: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedKey(key);
            setTimeout(() => setCopiedKey(null), 1800);
        } catch {
            // Clipboard unavailable
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className={
                    buttonClassName ||
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer'
                }
            >
                <QrCode size={14} />
                <span>{buttonLabel}</span>
            </button>

            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                title={modalTitle}
                maxWidth="480px"
                closeOnBackdropClick
            >
                <div className="space-y-4 font-sans">
                    <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Số dư cần thanh toán</p>
                            <p className="text-xl font-black text-rose-700 font-mono mt-0.5">{formattedAmount}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleCopy(String(amount), 'amount')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer shrink-0"
                        >
                            {copiedKey === 'amount' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                            <span>{copiedKey === 'amount' ? 'Đã chép' : 'Chép số tiền'}</span>
                        </button>
                    </div>

                    {vietQrUrl && (
                        <div className="flex flex-col items-center p-4 rounded-xl bg-slate-50 border border-slate-200">
                            <img
                                src={vietQrUrl}
                                alt="Mã VietQR thanh toán công nợ"
                                className="w-64 h-64 sm:w-72 sm:h-72 object-contain rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                            />
                            <p className="text-[11px] text-slate-500 mt-2.5 text-center">
                                Quét mã VietQR bằng ứng dụng Ngân hàng để điền sẵn số tiền và nội dung chuyển khoản.
                            </p>
                        </div>
                    )}

                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                            <Landmark size={15} className="text-emerald-600" />
                            <span>Thông tin chuyển khoản — {companyName}</span>
                        </div>

                        {bankName && (
                            <div className="flex items-center justify-between text-xs py-1 border-b border-slate-100">
                                <span className="text-slate-500">Ngân hàng</span>
                                <span className="font-semibold text-slate-800">{bankName}</span>
                            </div>
                        )}

                        {extractedAccount && (
                            <div className="flex items-center justify-between text-xs py-1 border-b border-slate-100">
                                <span className="text-slate-500">Số tài khoản</span>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-slate-900">{extractedAccount}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleCopy(extractedAccount, 'account')}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                    >
                                        {copiedKey === 'account' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                                        <span>{copiedKey === 'account' ? 'Đã chép' : 'Sao chép'}</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {bankOwner && (
                            <div className="flex items-center justify-between text-xs py-1 border-b border-slate-100">
                                <span className="text-slate-500">Chủ tài khoản</span>
                                <span className="font-semibold text-slate-800">{bankOwner}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-between text-xs py-1">
                            <span className="text-slate-500">Nội dung CK</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-emerald-700">{memo}</span>
                                <button
                                    type="button"
                                    onClick={() => handleCopy(memo, 'memo')}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                >
                                    {copiedKey === 'memo' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                                    <span>{copiedKey === 'memo' ? 'Đã chép' : 'Sao chép'}</span>
                                </button>
                            </div>
                        </div>

                        {bankInfoContent && (
                            <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                                {bankInfoContent}
                            </div>
                        )}

                        {!extractedAccount && !bankInfoContent && (
                            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                                <Building2 size={15} className="text-slate-400 shrink-0" />
                                <span>Vui lòng liên hệ bộ phận Kế toán {companyName} để nhận số tài khoản thanh toán.</span>
                            </div>
                        )}
                    </div>

                    {companyPhone && (
                        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-xs text-emerald-900">
                            <span className="font-medium">Cần hỗ trợ đối soát thanh toán?</span>
                            <a href={`tel:${companyPhone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline">
                                <Phone size={13} />
                                {companyPhone}
                            </a>
                        </div>
                    )}
                </div>
            </Modal>
        </>
    );
}
