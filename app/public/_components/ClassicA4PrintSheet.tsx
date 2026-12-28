import React from 'react';
import { formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { Watermark } from '@/app/components/ui/Watermark';

const formatMoney = (amount: number) =>
    new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(Math.round(amount || 0));

export interface ClassicTableItem {
    id: string;
    name: string;
    sku?: string | null;
    description?: string | null;
    quantity: number;
    unit?: string | null;
    unitPrice: number;
    taxRate?: number | null;
    totalPrice: number;
    isSubItem?: boolean;
}

export interface ClassicTotalRow {
    label: string;
    value: string;
    bold?: boolean;
    highlightColor?: string;
}

export interface ClassicSignatureSlot {
    title: string;
    subtitle?: string;
    signatureUrl?: string | null;
    signerName?: string | null;
}

export interface ClassicA4LineDocProps {
    watermarkSettings: Record<string, string>;
    watermarkDocType: string;
    compName: string;
    compAddress?: string;
    compPhone?: string;
    compEmail?: string;
    compTax?: string;
    compLogo?: string | null;

    title: string;
    code: string;
    dateStr: string;
    topRightStamp?: { text: string; color: string };

    leftSectionTitle: string;
    leftRows: { label: string; value: string }[];
    rightSectionTitle: string;
    rightRows: { label: string; value: string }[];

    items: ClassicTableItem[];
    totalRows: ClassicTotalRow[];
    amountInWords?: string;
    notesTitle?: string;
    notes?: string | null;
    bankInfoContent?: string | null;
    bankQr?: {
        qrUrl: string;
        bankName: string;
        accountNumber: string;
        accountName?: string;
    } | null;
    vietQr?: {
        qrUrl: string;
        bankName: string;
        accountNumber: string;
        accountName: string;
        amount: number;
        memo: string;
    } | null;

    dateFooterLine?: string;
    signatures: ClassicSignatureSlot[];
}

/**
 * Exact formal Vietnamese A4 Times New Roman print/PDF format (matching standard corporate Image 3 output).
 * Hidden on screen inside `.a4-print-template-host`, revealed automatically for `@media print` and `PrintButton` PDF capture.
 */
export function ClassicA4LineDocPrintSheet({
    watermarkSettings,
    watermarkDocType,
    compName,
    compAddress,
    compPhone,
    compEmail,
    compTax,
    compLogo,
    title,
    code,
    dateStr,
    topRightStamp,
    leftSectionTitle,
    leftRows,
    rightSectionTitle,
    rightRows,
    items,
    totalRows,
    amountInWords,
    notesTitle = 'Ghi chú:',
    notes,
    bankInfoContent,
    bankQr,
    vietQr,
    dateFooterLine,
    signatures,
}: ClassicA4LineDocProps) {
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
                    {/* Header: Company Info Left + Large Logo Right */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            borderBottom: '2px solid #1e293b',
                            paddingBottom: '0.9rem',
                            marginBottom: '1.15rem',
                        }}
                    >
                        <div style={{ flex: 1 }}>
                            <h2
                                style={{
                                    fontSize: '1.25rem',
                                    fontWeight: 700,
                                    margin: '0 0 0.4rem 0',
                                    textTransform: 'uppercase',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                {compName}
                            </h2>
                            <div style={{ fontSize: '0.9rem', lineHeight: '1.5', color: '#111827' }}>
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
                        {compLogo && (
                            <div style={{ marginLeft: '2rem' }}>
                                <img
                                    src={compLogo}
                                    alt="Logo"
                                    style={{ maxHeight: '82px', maxWidth: '220px', objectFit: 'contain' }}
                                />
                            </div>
                        )}
                    </div>

                    {/* Centered Classic Title */}
                    <div style={{ textAlign: 'center', marginBottom: '1.35rem', position: 'relative' }}>
                        {topRightStamp && (
                            <div
                                style={{
                                    display: 'inline-block',
                                    marginBottom: '0.5rem',
                                    padding: '2px 12px',
                                    border: `2px solid ${topRightStamp.color}`,
                                    color: topRightStamp.color,
                                    fontWeight: 800,
                                    fontSize: '0.8rem',
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                    borderRadius: '4px',
                                }}
                            >
                                {topRightStamp.text}
                            </div>
                        )}
                        <h1
                            style={{
                                fontSize: '1.75rem',
                                fontWeight: 800,
                                margin: '0 0 0.35rem 0',
                                color: '#000000',
                                fontFamily: '"Times New Roman", Times, serif',
                            }}
                        >
                            {title}
                        </h1>
                        <i style={{ fontSize: '0.95rem', color: '#1f2937' }}>
                            Số: {code} | Ngày: {dateStr}
                        </i>
                    </div>

                    {/* 2-Column Info */}
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: '1.15rem',
                            fontSize: '0.94rem',
                            lineHeight: '1.55',
                            color: '#000000',
                        }}
                    >
                        <div style={{ flex: 1, paddingRight: '1.25rem' }}>
                            <h3
                                style={{
                                    fontSize: '0.95rem',
                                    fontWeight: 700,
                                    borderBottom: '1px solid #cbd5e1',
                                    display: 'inline-block',
                                    paddingBottom: '0.2rem',
                                    marginBottom: '0.55rem',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                {leftSectionTitle}
                            </h3>
                            {leftRows.map((r, i) => (
                                <div key={i}>
                                    <strong>{r.label}:</strong> {r.value}
                                </div>
                            ))}
                        </div>
                        <div style={{ flex: 1, paddingLeft: '1.25rem', textAlign: 'right' }}>
                            <h3
                                style={{
                                    fontSize: '0.95rem',
                                    fontWeight: 700,
                                    borderBottom: '1px solid #cbd5e1',
                                    display: 'inline-block',
                                    paddingBottom: '0.2rem',
                                    marginBottom: '0.55rem',
                                    color: '#000000',
                                    fontFamily: '"Times New Roman", Times, serif',
                                }}
                            >
                                {rightSectionTitle}
                            </h3>
                            {rightRows.map((r, i) => (
                                <div key={i}>
                                    <strong>{r.label}:</strong> {r.value}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Full-Bordered Classic Table */}
                    <table
                        style={{
                            width: '100%',
                            borderCollapse: 'collapse',
                            marginBottom: '1.25rem',
                            fontSize: '0.95rem',
                            color: '#000000',
                        }}
                    >
                        <thead>
                            <tr style={{ backgroundColor: '#f1f5f9' }}>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'center', width: '6%' }}>STT</th>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'left', width: '53%' }}>Sản Phẩm / Dịch Vụ</th>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'center', width: '8%' }}>SL</th>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', width: '12%', whiteSpace: 'nowrap' }}>Đơn Giá</th>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 6px', textAlign: 'center', width: '7%' }}>Thuế</th>
                                <th style={{ border: '1px solid #94a3b8', padding: '9px 8px', textAlign: 'right', width: '14%', whiteSpace: 'nowrap' }}>Thành Tiền</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(() => {
                                const mainItemNumbers = computeMainItemNumbers(items);
                                return items.map((item, idx) => (
                                    <tr key={item.id} style={{ backgroundColor: item.isSubItem ? '#f8fafc' : 'transparent' }}>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                            {item.isSubItem ? '-' : mainItemNumbers[idx]}
                                        </td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', paddingLeft: item.isSubItem ? '26px' : '8px' }}>
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                                                {item.isSubItem && <span style={{ color: '#94a3b8' }}>↳</span>}
                                                <div>
                                                    <strong style={{ display: 'block', color: item.isSubItem ? '#475569' : '#000000' }}>{item.name}</strong>
                                                    {item.sku && (
                                                        <span style={{ fontSize: '0.82rem', color: '#374151', display: 'block', marginTop: '2px' }}>
                                                            SKU: {item.sku}
                                                        </span>
                                                    )}
                                                    {item.description && (
                                                        <span style={{ fontSize: '0.82rem', color: '#374151', whiteSpace: 'pre-line', display: 'block', marginTop: '2px' }}>
                                                            {item.description}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center' }}>
                                            {item.quantity} {item.unit || ''}
                                        </td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            {formatMoney(item.unitPrice)}
                                        </td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'center', fontWeight: item.taxRate === -1 ? 700 : 400 }}>
                                            {formatTaxRate(item.taxRate)}
                                        </td>
                                        <td style={{ border: '1px solid #94a3b8', padding: '8px', textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                            {formatMoney(item.totalPrice)}
                                        </td>
                                    </tr>
                                ));
                            })()}
                        </tbody>
                        <tfoot>
                            {totalRows.map((row, idx) => (
                                <tr key={idx}>
                                    <td
                                        colSpan={5}
                                        style={{
                                            border: '1px solid #94a3b8',
                                            padding: row.bold ? '10px 14px' : '8px 14px',
                                            textAlign: 'right',
                                            fontWeight: row.bold ? 700 : 600,
                                            fontSize: row.bold ? '1.02rem' : '0.95rem',
                                            color: row.highlightColor || '#000000',
                                        }}
                                    >
                                        {row.label}
                                    </td>
                                    <td
                                        style={{
                                            border: '1px solid #94a3b8',
                                            padding: row.bold ? '10px 8px' : '8px',
                                            textAlign: 'right',
                                            fontWeight: row.bold ? 800 : 600,
                                            fontSize: row.bold ? '1.02rem' : '0.95rem',
                                            color: row.highlightColor || '#111827',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {row.value}
                                    </td>
                                </tr>
                            ))}
                        </tfoot>
                    </table>

                    {amountInWords && (
                        <div style={{ fontSize: '0.9rem', fontStyle: 'italic', color: '#111827', marginBottom: '1.25rem' }}>
                            <strong>Bằng chữ:</strong> {amountInWords}
                        </div>
                    )}

                    {/* Notes */}
                    {notes && notes.trim() && (
                        <div className="no-break pdf-keep-together" style={{ marginBottom: '1rem', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.3rem 0', color: '#000000', fontFamily: '"Times New Roman", Times, serif' }}>
                                {notesTitle}
                            </h4>
                            <div
                                style={{
                                    fontSize: '0.9rem',
                                    whiteSpace: 'pre-line',
                                    fontStyle: 'italic',
                                    padding: '9px 13px',
                                    backgroundColor: '#f8fafc',
                                    borderLeft: '4px solid #64748b',
                                    color: '#111827',
                                    wordBreak: 'break-word',
                                }}
                            >
                                {notes}
                            </div>
                        </div>
                    )}

                    {/* Optional VietQR Print Strip */}
                    {vietQr && (
                        <div
                            className="no-break pdf-keep-together"
                            style={{
                                marginBottom: '1rem',
                                padding: '10px 14px',
                                border: '1px solid #94a3b8',
                                borderRadius: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '16px',
                                backgroundColor: '#ffffff',
                                breakInside: 'avoid',
                                pageBreakInside: 'avoid',
                            }}
                        >
                            <img
                                src={vietQr.qrUrl}
                                alt="VietQR"
                                style={{ width: '92px', height: '92px', objectFit: 'contain' }}
                                crossOrigin="anonymous"
                            />
                            <div style={{ fontSize: '0.88rem', lineHeight: '1.55', color: '#111827' }}>
                                <div style={{ fontWeight: 700, textTransform: 'uppercase', marginBottom: '2px', color: '#000000' }}>
                                    Quét mã VietQR để thanh toán nhanh:
                                </div>
                                <div>
                                    <strong>Ngân hàng:</strong> {vietQr.bankName} — <strong>STK:</strong> {vietQr.accountNumber}
                                </div>
                                {vietQr.accountName && (
                                    <div>
                                        <strong>Chủ TK:</strong> {vietQr.accountName}
                                    </div>
                                )}
                                <div>
                                    <strong>Số tiền:</strong> {formatMoney(vietQr.amount)} — <strong>Nội dung CK:</strong> {vietQr.memo}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Text Bank Info + Optional Right-side Company QR */}
                    {((bankInfoContent && bankInfoContent.trim()) || bankQr?.qrUrl) && (
                        <div className="no-break pdf-keep-together" style={{ marginBottom: '1.15rem', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.3rem 0', color: '#000000', textTransform: 'uppercase', fontFamily: '"Times New Roman", Times, serif' }}>
                                Thông Tin Thanh Toán Và Chuyển Khoản:
                            </h4>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '16px',
                                    fontSize: '0.88rem',
                                    lineHeight: '1.55',
                                    padding: '10px 14px',
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderLeft: '4px solid #0284c7',
                                    borderRadius: '4px',
                                    color: '#111827',
                                }}
                            >
                                <div style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
                                    {bankInfoContent && bankInfoContent.trim() ? (
                                        bankInfoContent
                                    ) : bankQr ? (
                                        <div>
                                            <div><strong>Ngân hàng:</strong> {bankQr.bankName}</div>
                                            <div><strong>Số tài khoản:</strong> {bankQr.accountNumber}</div>
                                            {bankQr.accountName && <div><strong>Chủ tài khoản:</strong> {bankQr.accountName}</div>}
                                        </div>
                                    ) : null}
                                </div>
                                {bankQr?.qrUrl && (
                                    <div
                                        style={{
                                            flexShrink: 0,
                                            textAlign: 'center',
                                            backgroundColor: '#ffffff',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: '6px',
                                            padding: '6px',
                                        }}
                                    >
                                        <img
                                            src={bankQr.qrUrl}
                                            alt="QR Thanh toán"
                                            style={{ width: '96px', height: '96px', objectFit: 'contain', display: 'block', margin: '0 auto' }}
                                            crossOrigin="anonymous"
                                        />
                                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                                            Quét QR thanh toán
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Date Line + Classic Signatures (atomic block wrapper + table layout prevents vertical page-break slicing) */}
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
                        {dateFooterLine && (
                            <div style={{ textAlign: 'right', fontSize: '0.9rem', fontStyle: 'italic', marginBottom: '0.9rem', color: '#111827' }}>
                                {dateFooterLine}
                            </div>
                        )}

                        <div
                            style={{
                                display: 'table',
                                width: '100%',
                                tableLayout: 'fixed',
                                textAlign: 'center',
                            }}
                        >
                            {signatures.map((sig, idx) => (
                                <div key={idx} style={{ display: 'table-cell', verticalAlign: 'top', padding: '0 10px' }}>
                                    <strong style={{ display: 'block', fontSize: '0.92rem', color: '#000000' }}>
                                        {sig.title}
                                    </strong>
                                    {sig.subtitle && (
                                        <i style={{ display: 'block', fontSize: '0.82rem', color: '#374151', marginTop: '2px' }}>{sig.subtitle}</i>
                                    )}
                                    <div style={{ minHeight: '66px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
                                        {sig.signatureUrl && (
                                            <img
                                                src={sig.signatureUrl}
                                                alt={sig.title}
                                                style={{ maxHeight: '62px', maxWidth: '170px', objectFit: 'contain' }}
                                            />
                                        )}
                                    </div>
                                    {sig.signerName && (
                                        <strong
                                            style={{
                                                display: 'block',
                                                fontSize: '0.88rem',
                                                lineHeight: 1.4,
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
