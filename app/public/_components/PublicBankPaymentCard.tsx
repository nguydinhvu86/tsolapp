'use client';

import React, { useState } from 'react';
import { Copy, Check, QrCode, Landmark, ExternalLink, ShieldCheck } from 'lucide-react';
import { toast } from '@/app/components/providers/ToastProvider';
import { copyTextWithFallback } from '@/lib/copy-public-link';
import type { PublicBankAccountInfo } from '@/lib/public-bank-info';
import type { DocumentBankQr } from '@/lib/bank-qr';

interface PublicBankPaymentCardProps {
    bankInfoContent?: string | null;
    bankAccount?: PublicBankAccountInfo | null;
    companyQr?: DocumentBankQr | null;
    vietQrAmount?: number;
    vietQrMemo?: string;
    showVietQr?: boolean;
}

const formatVnd = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

export function PublicBankPaymentCard({
    bankInfoContent,
    bankAccount,
    companyQr,
    vietQrAmount = 0,
    vietQrMemo = '',
    showVietQr = false,
}: PublicBankPaymentCardProps) {
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [qrMode, setQrMode] = useState<'compact2' | 'qr_only'>('compact2');

    const hasStructuredQr = Boolean(showVietQr && bankAccount?.accountNumber && vietQrAmount > 0);
    const hasTextBankInfo = Boolean(bankInfoContent && bankInfoContent.trim().length > 0);
    const hasCompanyQr = Boolean(companyQr?.qrUrl);

    if (!hasStructuredQr && !hasTextBankInfo && !hasCompanyQr) {
        return null;
    }

    const handleCopy = async (key: string, value: string, label: string) => {
        const ok = await copyTextWithFallback(value);
        if (ok) {
            setCopiedKey(key);
            toast.success(`Đã sao chép ${label}`);
            setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
        } else {
            toast.info(`${label}: ${value}`);
        }
    };

    const qrAmount = Math.round(vietQrAmount || 0);
    const buildQrUrl = (template: 'compact2' | 'qr_only') =>
        hasStructuredQr && bankAccount
            ? `https://img.vietqr.io/image/${encodeURIComponent(bankAccount.bankBin)}-${encodeURIComponent(
                  bankAccount.accountNumber
              )}-${template}.png?amount=${qrAmount}&addInfo=${encodeURIComponent(vietQrMemo)}&accountName=${encodeURIComponent(
                  bankAccount.accountName || ''
              )}`
            : '';

    const activeQrUrl = buildQrUrl(qrMode);
    const fullCardQrUrl = buildQrUrl('compact2');

    return (
        <section id="public-vietqr-section" className="no-break mt-7 mb-6 space-y-4">
            {hasStructuredQr && bankAccount && (
                <div
                    className="rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/45 via-white to-slate-50/60 overflow-hidden"
                    style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                >
                    {/* Clean TSOL Green Header Bar */}
                    <div
                        className="px-4 sm:px-5 py-3 bg-emerald-50/90 border-b border-emerald-200/80 flex flex-wrap items-center justify-between gap-3"
                        style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <QrCode size={15} />
                            </div>
                            <div>
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950 leading-tight">
                                    Thanh Toán Nhanh VietQR 24/7
                                </h4>
                                <p className="text-[11px] text-emerald-800/75">
                                    Quét mã bằng ứng dụng Ngân hàng — tự động điền số tiền &amp; nội dung
                                </p>
                            </div>
                        </div>

                        <div className="no-print flex items-center gap-2">
                            <div className="inline-flex rounded-lg bg-white p-0.5 border border-emerald-200/80">
                                <button
                                    type="button"
                                    onClick={() => setQrMode('compact2')}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                        qrMode === 'compact2'
                                            ? 'bg-emerald-600 text-white shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    Thẻ VietQR
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setQrMode('qr_only')}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                        qrMode === 'qr_only'
                                            ? 'bg-emerald-600 text-white shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    QR Lớn
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() =>
                                    handleCopy(
                                        'all-qr',
                                        `Ngân hàng: ${bankAccount.bankName || bankAccount.bankBin}\nChủ TK: ${bankAccount.accountName}\nSố TK: ${bankAccount.accountNumber}\nSố tiền: ${qrAmount} VNĐ\nNội dung: ${vietQrMemo}`,
                                        'toàn bộ thông tin chuyển khoản'
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 transition-colors cursor-pointer"
                            >
                                {copiedKey === 'all-qr' ? <Check size={13} /> : <Copy size={13} />}
                                <span>{copiedKey === 'all-qr' ? 'Đã chép' : 'Copy toàn bộ'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="p-4 sm:p-5 flex flex-col md:flex-row items-center md:items-stretch gap-5">
                        {/* VietQR Pedestal */}
                        <div className="shrink-0 flex flex-col items-center justify-center">
                            <div className="bg-white p-2.5 rounded-2xl border border-slate-200/90 shadow-xs">
                                <img
                                    src={activeQrUrl}
                                    alt={`VietQR ${vietQrMemo}`}
                                    className={
                                        qrMode === 'qr_only'
                                            ? 'w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-lg'
                                            : 'w-48 sm:w-52 h-auto object-contain rounded-lg'
                                    }
                                    crossOrigin="anonymous"
                                />
                            </div>
                            <a
                                href={fullCardQrUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="no-print mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                            >
                                <ExternalLink size={11} />
                                <span>Mở ảnh QR lớn</span>
                            </a>
                        </div>

                        {/* Transfer Info */}
                        <div className="flex-1 w-full flex flex-col justify-between gap-2.5">
                            <div className="rounded-xl bg-white border border-slate-200/85 divide-y divide-slate-100 text-xs sm:text-[13px]">
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 sm:px-4 py-2.5">
                                    <span className="text-slate-500 shrink-0">Ngân hàng</span>
                                    <strong className="text-slate-900 text-right font-bold break-words">
                                        {bankAccount.bankName || bankAccount.bankBin}
                                    </strong>
                                </div>
                                {bankAccount.accountName && (
                                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 sm:px-4 py-2.5">
                                        <span className="text-slate-500 shrink-0">Chủ tài khoản</span>
                                        <strong className="text-slate-900 text-right font-bold uppercase break-words">
                                            {bankAccount.accountName}
                                        </strong>
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 sm:px-4 py-2.5">
                                    <span className="text-slate-500 shrink-0">Số tài khoản</span>
                                    <div className="flex items-center gap-2 ml-auto">
                                        <strong className="font-mono text-slate-900 text-sm font-extrabold tracking-wide">
                                            {bankAccount.accountNumber}
                                        </strong>
                                        <button
                                            type="button"
                                            onClick={() => handleCopy('acct', bankAccount.accountNumber, 'số tài khoản')}
                                            className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer transition-colors"
                                        >
                                            {copiedKey === 'acct' ? (
                                                <Check size={11} className="text-emerald-600" />
                                            ) : (
                                                <Copy size={11} />
                                            )}
                                            <span>{copiedKey === 'acct' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 sm:px-4 py-2.5 bg-emerald-50/40">
                                    <span className="text-slate-600 font-medium shrink-0">Số tiền thanh toán</span>
                                    <div className="flex items-center gap-2 ml-auto">
                                        <strong className="font-mono text-emerald-700 text-base font-black tabular-nums">
                                            {formatVnd(qrAmount)}
                                        </strong>
                                        <button
                                            type="button"
                                            onClick={() => handleCopy('amount', String(qrAmount), 'số tiền thanh toán')}
                                            className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-[11px] font-semibold cursor-pointer transition-colors"
                                        >
                                            {copiedKey === 'amount' ? (
                                                <Check size={11} className="text-emerald-600" />
                                            ) : (
                                                <Copy size={11} />
                                            )}
                                            <span>{copiedKey === 'amount' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                {vietQrMemo && (
                                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 sm:px-4 py-2.5">
                                        <span className="text-slate-500 shrink-0">Nội dung CK</span>
                                        <div className="flex items-center gap-2 ml-auto max-w-full">
                                            <strong className="font-mono text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 break-all">
                                                {vietQrMemo}
                                            </strong>
                                            <button
                                                type="button"
                                                onClick={() => handleCopy('memo', vietQrMemo, 'nội dung chuyển khoản')}
                                                className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer transition-colors"
                                            >
                                                {copiedKey === 'memo' ? (
                                                    <Check size={11} className="text-emerald-600" />
                                                ) : (
                                                    <Copy size={11} />
                                                )}
                                                <span>{copiedKey === 'memo' ? 'Đã chép' : 'Chép'}</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 px-0.5">
                                <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
                                <span>
                                    Chuẩn Napas VietQR — Vui lòng giữ đúng nội dung <strong className="font-mono text-slate-700">{vietQrMemo}</strong> để đối soát nhanh.
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {(hasTextBankInfo || hasCompanyQr) && (
                <div
                    className="rounded-xl border border-slate-200/90 bg-slate-50/75 p-4"
                    style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                            <Landmark size={14} className="text-emerald-600 shrink-0" />
                            <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-800">
                                Thông tin thanh toán và chuyển khoản
                            </h4>
                        </div>
                        {(hasTextBankInfo || companyQr?.accountNumber) && (
                            <button
                                type="button"
                                onClick={() =>
                                    handleCopy(
                                        'text-bank',
                                        hasTextBankInfo && bankInfoContent
                                            ? bankInfoContent.trim()
                                            : `Ngân hàng: ${companyQr?.bankName || ''}\nSố tài khoản: ${companyQr?.accountNumber || ''}${companyQr?.accountName ? `\nChủ tài khoản: ${companyQr.accountName}` : ''}`,
                                        'thông tin chuyển khoản'
                                    )
                                }
                                className="no-print inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 transition-colors cursor-pointer"
                            >
                                {copiedKey === 'text-bank' ? (
                                    <>
                                        <Check size={12} className="text-emerald-600" />
                                        <span className="text-emerald-700">Đã sao chép</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={12} />
                                        <span>Sao chép</span>
                                    </>
                                )}
                            </button>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex-1 min-w-0 w-full">
                            {hasTextBankInfo && bankInfoContent ? (
                                <div className="text-[13px] leading-[1.68] text-slate-700 whitespace-pre-line font-normal">
                                    {bankInfoContent}
                                </div>
                            ) : companyQr ? (
                                <div className="text-[13px] leading-[1.68] text-slate-700 space-y-1">
                                    <div>
                                        <span className="text-slate-500">Ngân hàng: </span>
                                        <strong className="text-slate-900">{companyQr.bankName}</strong>
                                    </div>
                                    <div>
                                        <span className="text-slate-500">Số tài khoản: </span>
                                        <strong className="font-mono text-slate-900">{companyQr.accountNumber}</strong>
                                    </div>
                                    {companyQr.accountName && (
                                        <div>
                                            <span className="text-slate-500">Chủ tài khoản: </span>
                                            <strong className="text-slate-900 uppercase">{companyQr.accountName}</strong>
                                        </div>
                                    )}
                                </div>
                            ) : null}
                        </div>

                        {hasCompanyQr && companyQr && (
                            <div className="shrink-0 flex flex-col items-center p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs self-center sm:self-auto">
                                <img
                                    src={companyQr.qrUrl}
                                    alt={`Mã QR thanh toán ${companyQr.bankName}`}
                                    className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                                    crossOrigin="anonymous"
                                />
                                <span className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                    Quét mã QR thanh toán
                                </span>
                                <span className="text-[10px] font-mono text-slate-500">
                                    {companyQr.accountNumber}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}
