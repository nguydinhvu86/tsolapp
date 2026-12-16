import React from 'react';
import { Watermark } from '@/app/components/ui/Watermark';
import type { ClassicSignatureSlot } from './ClassicA4PrintSheet';

const formatMoney = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

export interface ClassicVoucherPrintProps {
    watermarkSettings: Record<string, string>;
    watermarkDocType: string;
    compName: string;
    compAddress?: string;
    compPhone?: string;
    compEmail?: string;
    compTax?: string;
    compLogo?: string | null;

    formCodeRight?: {
        formCode: string;
        circularNote: string;
        debitAccount: string;
        creditAccount: string;
    };

    title: string;
    subtitle?: string;
    code: string;
    dateStr: string;
    statusStamp?: { text: string; color: string };

    detailLines: { label: string; value: string; bold?: boolean }[];
    amountLabel: string;
    amount: number;
    amountInWords: string;
    attachmentNote?: string;

    allocations?: { id: string; docCode: string; amount: number }[];
    allocationHeaderLabel?: string;

    dateFooterLine: string;
    signatures: ClassicSignatureSlot[];
}

export function ClassicA4VoucherPrintSheet({
    watermarkSettings,
    watermarkDocType,
    compName,
    compAddress,
    compPhone,
    compEmail,
    compTax,
    compLogo,
    formCodeRight,
    title,
    subtitle,
    code,
    dateStr,
    statusStamp,
    detailLines,
    amountLabel,
    amount,
    amountInWords,
    attachmentNote,
    allocations = [],
    allocationHeaderLabel = 'Cấn Trừ Hóa Đơn Số',
    dateFooterLine,
    signatures,
}: ClassicVoucherPrintProps) {
    return (
        <div className="a4-print-template-host" aria-hidden="true">
            <div
                className="a4-document"
                data-orientation="portrait"
                data-print-font="serif"
                style={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: '800px',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    colorScheme: 'light',
                    padding: '10mm 12mm',
                    fontFamily: '"Times New Roman", Times, serif',
                    textRendering: 'geometricPrecision',
                    WebkitFontSmoothing: 'antialiased',
                }}
            >
                <Watermark settings={watermarkSettings} documentType={watermarkDocType} />

                <div style={{ position: 'relative', zIndex: 2 }}>
                    {/* Header */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            borderBottom: '2px solid #1e293b',
                            paddingBottom: '1rem',
                            marginBottom: '1.5rem',
                            gap: '1rem',
                        }}
                    >
                        <div style={{ flex: 1 }}>
                            <h2
                                style={{
                                    fontSize: '1.15rem',
                                    fontWeight: 700,
                                    margin: '0 0 0.35rem 0',
                                    textTransform: 'uppercase',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                {compName}
                            </h2>
                            <div style={{ fontSize: '0.88rem', lineHeight: '1.5', color: '#111827' }}>
                                {compAddress && (
                                    <div>
                                        <strong>Địa chỉ:</strong> {compAddress}
                                    </div>
                                )}
                                {compPhone && (
                                    <div>
                                        <strong>Điện thoại:</strong> {compPhone}
                                    </div>
                                )}
                                {compEmail && (
                                    <div>
                                        <strong>Email:</strong> {compEmail}
                                    </div>
                                )}
                                {compTax && (
                                    <div>
                                        <strong>Mã số thuế:</strong> {compTax}
                                    </div>
                                )}
                            </div>
                        </div>

                        {formCodeRight ? (
                            <div style={{ textAlign: 'right', fontSize: '0.85rem', lineHeight: '1.45', color: '#111827', minWidth: '185px' }}>
                                <div style={{ fontWeight: 700, color: '#000000' }}>{formCodeRight.formCode}</div>
                                <div style={{ fontSize: '0.75rem', fontStyle: 'italic', color: '#374151' }}>
                                    {formCodeRight.circularNote}
                                </div>
                                <div style={{ marginTop: '4px' }}>
                                    <strong>Số:</strong> {code}
                                </div>
                                <div>
                                    Nợ: <strong>{formCodeRight.debitAccount}</strong> &nbsp;|&nbsp; Có:{' '}
                                    <strong>{formCodeRight.creditAccount}</strong>
                                </div>
                            </div>
                        ) : compLogo ? (
                            <div style={{ marginLeft: '1.5rem' }}>
                                <img
                                    src={compLogo}
                                    alt="Logo"
                                    style={{ maxHeight: '78px', maxWidth: '210px', objectFit: 'contain' }}
                                />
                            </div>
                        ) : null}
                    </div>

                    {/* Title */}
                    <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
                        {statusStamp && (
                            <div
                                style={{
                                    display: 'inline-block',
                                    marginBottom: '0.45rem',
                                    padding: '2px 12px',
                                    border: `2px solid ${statusStamp.color}`,
                                    color: statusStamp.color,
                                    fontWeight: 800,
                                    fontSize: '0.8rem',
                                    textTransform: 'uppercase',
                                    borderRadius: '4px',
                                }}
                            >
                                {statusStamp.text}
                            </div>
                        )}
                        <h1
                            style={{
                                fontSize: '1.7rem',
                                fontWeight: 800,
                                margin: '0 0 0.3rem 0',
                                color: '#000000',
                                fontFamily: '"Times New Roman", Times, serif',
                            }}
                        >
                            {title}
                        </h1>
                        <div style={{ fontSize: '0.95rem', fontStyle: 'italic', color: '#1f2937' }}>
                            Số: {code} | Ngày: {dateStr}
                        </div>
                        {subtitle && (
                            <div style={{ fontSize: '0.82rem', fontStyle: 'italic', color: '#374151', marginTop: '2px' }}>
                                {subtitle}
                            </div>
                        )}
                    </div>

                    {/* Formal Detail Lines */}
                    <div style={{ fontSize: '0.96rem', lineHeight: '1.8', color: '#000000', marginBottom: '1.25rem' }}>
                        {detailLines.map((line, idx) => (
                            <div key={idx} style={{ display: 'flex', gap: '8px', borderBottom: '1px dotted #cbd5e1', paddingBottom: '2px', marginBottom: '4px' }}>
                                <span style={{ fontWeight: 700, minWidth: '180px', color: '#111827' }}>{line.label}:</span>
                                <span style={{ flex: 1, fontWeight: line.bold ? 700 : 400, color: '#000000' }}>{line.value}</span>
                            </div>
                        ))}
                        <div style={{ display: 'flex', gap: '8px', borderBottom: '1px dotted #cbd5e1', paddingBottom: '2px', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 700, minWidth: '180px', color: '#111827' }}>{amountLabel}:</span>
                            <span style={{ flex: 1, fontWeight: 800, fontSize: '1.08rem', color: '#000000' }}>
                                {formatMoney(amount)}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', borderBottom: '1px dotted #cbd5e1', paddingBottom: '2px', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 700, minWidth: '180px', color: '#111827' }}>Viết bằng chữ:</span>
                            <span style={{ flex: 1, fontStyle: 'italic', fontWeight: 600, color: '#000000' }}>
                                {amountInWords}
                            </span>
                        </div>
                        {attachmentNote && (
                            <div style={{ display: 'flex', gap: '8px', paddingTop: '2px' }}>
                                <span style={{ fontWeight: 700, minWidth: '180px', color: '#111827' }}>Kèm theo:</span>
                                <span style={{ flex: 1, fontStyle: 'italic', color: '#1f2937' }}>{attachmentNote}</span>
                            </div>
                        )}
                    </div>

                    {/* Allocations Table */}
                    {allocations.length > 0 && (
                        <table
                            style={{
                                width: '100%',
                                borderCollapse: 'collapse',
                                marginBottom: '1.5rem',
                                marginTop: '1rem',
                                fontSize: '0.92rem',
                                color: '#000000',
                            }}
                        >
                            <thead>
                                <tr style={{ backgroundColor: '#f1f5f9' }}>
                                    <th style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center', width: '55px' }}>STT</th>
                                    <th style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'left' }}>{allocationHeaderLabel}</th>
                                    <th style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', width: '190px' }}>Số Tiền Phân Bổ (VNĐ)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allocations.map((alloc, idx) => (
                                    <tr key={alloc.id}>
                                        <td style={{ border: '1px solid #94a3b8', padding: '7px 8px', textAlign: 'center' }}>{idx + 1}</td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '7px 8px', fontWeight: 600 }}>{alloc.docCode}</td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '7px 8px', textAlign: 'right', fontWeight: 700 }}>
                                            {formatMoney(alloc.amount)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <td colSpan={2} style={{ border: '1px solid #94a3b8', padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>
                                        Tổng Phân Bổ Tiền:
                                    </td>
                                    <td style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', fontWeight: 800, color: '#000000' }}>
                                        {formatMoney(allocations.reduce((sum, item) => sum + (item.amount || 0), 0))}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    )}

                    {/* Date & Signatures (atomic block wrapper + table layout prevents vertical page-break slicing) */}
                    <div
                        className="no-break pdf-keep-together"
                        style={{
                            display: 'block',
                            width: '100%',
                            marginTop: '1.25rem',
                            paddingBottom: '12px',
                            breakInside: 'avoid',
                            pageBreakInside: 'avoid',
                        }}
                    >
                        <div style={{ textAlign: 'right', fontSize: '0.9rem', fontStyle: 'italic', marginBottom: '0.9rem', color: '#111827' }}>
                            {dateFooterLine}
                        </div>

                        <div
                            style={{
                                display: 'table',
                                width: '100%',
                                tableLayout: 'fixed',
                                textAlign: 'center',
                            }}
                        >
                            {signatures.map((sig, idx) => (
                                <div key={idx} style={{ display: 'table-cell', verticalAlign: 'top', padding: '0 6px' }}>
                                    <strong style={{ display: 'block', fontSize: '0.82rem', color: '#000000', textTransform: 'uppercase' }}>
                                        {sig.title}
                                    </strong>
                                    {sig.subtitle && (
                                        <i style={{ display: 'block', fontSize: '0.75rem', color: '#374151', marginTop: '2px' }}>{sig.subtitle}</i>
                                    )}
                                    <div style={{ minHeight: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
                                        {sig.signatureUrl && (
                                            <img
                                                src={sig.signatureUrl}
                                                alt={sig.title}
                                                style={{ maxHeight: '58px', maxWidth: '125px', objectFit: 'contain' }}
                                            />
                                        )}
                                    </div>
                                    {sig.signerName && (
                                        <strong
                                            style={{
                                                display: 'block',
                                                fontSize: '0.82rem',
                                                lineHeight: 1.35,
                                                color: '#000000',
                                                wordBreak: 'break-word',
                                                overflowWrap: 'break-word',
                                            }}
                                        >
                                            {sig.signerName}
                                        </strong>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
