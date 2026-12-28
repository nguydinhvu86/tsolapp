'use client';

import React, { useState } from 'react';
import { Download, Printer, X, FileText } from 'lucide-react';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatMoney } from '@/lib/utils/formatters';
import type { ReportCompanyMeta } from '@/lib/utils/inventory-report-excel';

export type InventoryPrintReportType = 'VALUATION' | 'IN_OUT_BALANCE' | 'LEDGER' | 'TRANSACTIONS';

interface InventoryReportPrintModalProps {
    isOpen: boolean;
    onClose: () => void;
    reportType: InventoryPrintReportType;
    company?: ReportCompanyMeta;
    startDate?: string;
    endDate?: string;
    warehouseName?: string;
    groupName?: string;
    productLabel?: string;
    openingBalance?: number;
    rows: any[];
}

function formatDateVi(d?: string | Date) {
    if (!d) return '';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(dt);
}

function formatDateTimeVi(d?: string | Date) {
    if (!d) return '';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(dt);
}

export function InventoryReportPrintModal({
    isOpen,
    onClose,
    reportType,
    company,
    startDate,
    endDate,
    warehouseName,
    groupName,
    productLabel,
    openingBalance = 0,
    rows,
}: InventoryReportPrintModalProps) {
    const [isDownloading, setIsDownloading] = useState(false);

    if (!isOpen) return null;

    const isLandscape = reportType === 'IN_OUT_BALANCE' || reportType === 'TRANSACTIONS';
    const compName = (company?.fullName || company?.name || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();

    const metaByType: Record<InventoryPrintReportType, { title: string; filename: string; subtitle: string }> = {
        VALUATION: {
            title: 'BÁO CÁO TỔNG HỢP TỒN KHO & GIÁ TRỊ',
            filename: `Bao_Cao_Ton_Kho_${new Date().toISOString().slice(0, 10)}.pdf`,
            subtitle: `Thời điểm lập: ${formatDateTimeVi(new Date())}`,
        },
        IN_OUT_BALANCE: {
            title: 'BÁO CÁO TỔNG HỢP XUẤT - NHẬP - TỒN KHO',
            filename: `Bao_Cao_XNT_${startDate || ''}_${endDate || ''}.pdf`,
            subtitle: `Kỳ báo cáo: Từ ngày ${formatDateVi(startDate)} đến ngày ${formatDateVi(endDate)}`,
        },
        LEDGER: {
            title: 'SỔ CHI TIẾT VẬT TƯ (THẺ KHO)',
            filename: `The_Kho_${startDate || ''}_${endDate || ''}.pdf`,
            subtitle: `Mặt hàng: ${productLabel || '---'}  •  Kỳ: ${formatDateVi(startDate)} - ${formatDateVi(endDate)}`,
        },
        TRANSACTIONS: {
            title: 'BÁO CÁO LỊCH SỬ GIAO DỊCH KHO',
            filename: `Bao_Cao_Giao_Dich_Kho_${startDate || ''}_${endDate || ''}.pdf`,
            subtitle: `Kỳ báo cáo: Từ ngày ${formatDateVi(startDate)} đến ngày ${formatDateVi(endDate)}`,
        },
    };

    const meta = metaByType[reportType];
    const now = new Date();

    const handleDownloadPdf = async () => {
        const element = document.getElementById('inventory-report-print-sheet');
        if (!element) return;
        try {
            setIsDownloading(true);
            // @ts-ignore
            const html2pdf = (await import('html2pdf.js')).default;
            const opt = {
                margin: [8, 8, 8, 8] as [number, number, number, number],
                filename: meta.filename,
                image: { type: 'png' as const, quality: 1 },
                html2canvas: {
                    scale: 2.2,
                    useCORS: true,
                    logging: false,
                    backgroundColor: '#ffffff',
                    onclone: (clonedDoc: Document) => {
                        clonedDoc.documentElement.removeAttribute('data-app-theme');
                        clonedDoc.documentElement.classList.remove('dark');
                        clonedDoc.documentElement.style.colorScheme = 'light';
                    },
                },
                jsPDF: {
                    unit: 'mm' as const,
                    format: 'a4' as const,
                    orientation: (isLandscape ? 'landscape' : 'portrait') as 'landscape' | 'portrait',
                    compress: true,
                },
                pagebreak: { mode: ['css', 'legacy'] },
            };
            await html2pdf().set(opt).from(element).save();
            toast.success('Đã tải xuống file PDF báo cáo kho!');
        } catch (err) {
            console.error('Export inventory PDF error:', err);
            toast.error('Không thể tạo file PDF. Anh có thể bấm "In A4 Ngay" và chọn Lưu dưới dạng PDF.');
        } finally {
            setIsDownloading(false);
        }
    };

    const handlePrint = () => {
        const element = document.getElementById('inventory-report-print-sheet');
        if (!element) return;
        const win = window.open('', '_blank');
        if (!win) {
            window.print();
            return;
        }
        win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="utf-8" />
    <title>${meta.title}</title>
    <style>
        @page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 10mm; }
        body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    </style>
</head>
<body>
    ${element.innerHTML}
    <script>
        window.onload = function() {
            window.focus();
            window.print();
            window.onafterprint = function() { window.close(); };
        };
    </script>
</body>
</html>`);
        win.document.close();
    };

    // Summary totals
    const valTotals = reportType === 'VALUATION'
        ? rows.reduce(
              (acc, r) => ({ qty: acc.qty + (Number(r.qty) || 0), val: acc.val + (Number(r.totalValue) || 0) }),
              { qty: 0, val: 0 }
          )
        : null;

    const xntTotals = reportType === 'IN_OUT_BALANCE'
        ? rows.reduce(
              (acc, r) => ({
                  openQty: acc.openQty + (Number(r.openingBalance) || 0),
                  openVal: acc.openVal + (Number(r.openingValue) || 0),
                  inQty: acc.inQty + (Number(r.totalIn) || 0),
                  inVal: acc.inVal + (Number(r.inValue) || 0),
                  outQty: acc.outQty + (Number(r.totalOut) || 0),
                  outVal: acc.outVal + (Number(r.outValue) || 0),
                  closeQty: acc.closeQty + (Number(r.closingBalance) || 0),
                  closeVal: acc.closeVal + (Number(r.closingValue) || 0),
              }),
              { openQty: 0, openVal: 0, inQty: 0, inVal: 0, outQty: 0, outVal: 0, closeQty: 0, closeVal: 0 }
          )
        : null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
            <div className={`bg-white rounded-2xl shadow-2xl w-full ${isLandscape ? 'max-w-6xl' : 'max-w-4xl'} max-h-[94vh] flex flex-col overflow-hidden border border-slate-200`}>
                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                            <FileText size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 m-0">{meta.title}</h3>
                            <p className="text-[11px] text-slate-500 m-0">
                                Khổ A4 {isLandscape ? 'Ngang (Landscape)' : 'Dọc (Portrait)'} • {rows.length} dòng dữ liệu
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            disabled={isDownloading}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                        >
                            <Download size={14} />
                            <span>{isDownloading ? 'Đang tạo PDF...' : 'Tải File PDF'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                        >
                            <Printer size={14} />
                            <span>In A4 Ngay</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Printable A4 Sheet (Locked Light Mode) */}
                <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/60 flex justify-center">
                    <div
                        id="inventory-report-print-sheet"
                        className="a4-document print-light-lock bg-white text-slate-900 p-6 sm:p-8 rounded-xl shadow-md w-full border border-slate-200"
                        style={{
                            maxWidth: isLandscape ? '1060px' : '790px',
                            backgroundColor: '#ffffff',
                            color: '#0f172a',
                            colorScheme: 'light',
                            fontFamily: "'Segoe UI', Roboto, Arial, sans-serif",
                            fontSize: '10.5px',
                            lineHeight: 1.45,
                        }}
                    >
                        {/* Corporate Header */}
                        <div style={{ borderBottom: '2px solid #0f766e', paddingBottom: '8px', marginBottom: '12px' }}>
                            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f766e' }}>{compName}</div>
                            {company?.address && (
                                <div style={{ fontSize: '10px', color: '#334155', marginTop: '2px' }}>
                                    Địa chỉ: {company.address}
                                </div>
                            )}
                            <div style={{ fontSize: '10px', color: '#334155', marginTop: '2px' }}>
                                {[
                                    company?.taxCode ? `MST: ${company.taxCode}` : '',
                                    company?.phone ? `ĐT: ${company.phone}` : '',
                                    company?.email ? `Email: ${company.email}` : '',
                                ]
                                    .filter(Boolean)
                                    .join('  •  ')}
                            </div>
                        </div>

                        {/* Title */}
                        <div style={{ textAlign: 'center', marginBottom: '14px' }}>
                            <h2 style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a', margin: '0 0 3px 0', textTransform: 'uppercase' }}>
                                {meta.title}
                            </h2>
                            <div style={{ fontSize: '10.5px', fontStyle: 'italic', color: '#334155' }}>{meta.subtitle}</div>
                            <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>
                                Kho: <strong>{warehouseName || 'Tất cả kho'}</strong>
                                {groupName ? (
                                    <>
                                        {'  |  '}Nhóm hàng: <strong>{groupName}</strong>
                                    </>
                                ) : null}
                            </div>
                        </div>

                        {/* Table by Report Type */}
                        {reportType === 'VALUATION' && (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginBottom: '16px' }}>
                                <thead>
                                    <tr style={{ backgroundColor: '#0f766e', color: '#ffffff' }}>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 4px', textAlign: 'center', width: '34px' }}>STT</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'left', width: '105px' }}>Mã SKU</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'left' }}>Tên Sản Phẩm</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'left', width: '95px' }}>Nhóm</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 4px', textAlign: 'center', width: '48px' }}>ĐVT</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'right', width: '88px' }}>Giá Vốn</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'right', width: '62px' }}>Tồn</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'right', width: '102px' }}>Thành Tiền</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((v, idx) => (
                                        <tr key={v.id || idx} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center' }}>{idx + 1}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{v.sku}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', fontWeight: 600 }}>{v.name}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', color: '#475569' }}>{v.groupName || '-'}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center' }}>{v.unit}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(v.price)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{v.qty}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace', fontWeight: 700, color: '#0f766e' }}>{formatMoney(v.totalValue)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                {valTotals && (
                                    <tfoot>
                                        <tr style={{ backgroundColor: '#f0fdfa', fontWeight: 800 }}>
                                            <td colSpan={6} style={{ border: '1px solid #0f766e', padding: '6px 8px', textAlign: 'right' }}>TỔNG CỘNG ({rows.length} MẶT HÀNG):</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{valTotals.qty}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '6px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#0f766e' }}>{formatMoney(valTotals.val)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        )}

                        {reportType === 'IN_OUT_BALANCE' && (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px', marginBottom: '16px' }}>
                                <thead>
                                    <tr style={{ backgroundColor: '#0f766e', color: '#ffffff' }}>
                                        <th rowSpan={2} style={{ border: '1px solid #0f766e', padding: '5px 3px', textAlign: 'center', width: '28px' }}>STT</th>
                                        <th rowSpan={2} style={{ border: '1px solid #0f766e', padding: '5px 5px', textAlign: 'left', width: '90px' }}>Mã SKU</th>
                                        <th rowSpan={2} style={{ border: '1px solid #0f766e', padding: '5px 5px', textAlign: 'left' }}>Tên Sản Phẩm</th>
                                        <th rowSpan={2} style={{ border: '1px solid #0f766e', padding: '5px 3px', textAlign: 'center', width: '40px' }}>ĐVT</th>
                                        <th colSpan={2} style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'center' }}>TỒN ĐẦU KỲ</th>
                                        <th colSpan={2} style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'center' }}>NHẬP TRONG KỲ</th>
                                        <th colSpan={2} style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'center' }}>XUẤT TRONG KỲ</th>
                                        <th colSpan={2} style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'center' }}>TỒN CUỐI KỲ</th>
                                    </tr>
                                    <tr style={{ backgroundColor: '#115e59', color: '#ffffff', fontSize: '8.5px' }}>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '48px' }}>SL</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '82px' }}>Giá trị</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '48px' }}>SL</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '82px' }}>Giá trị</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '48px' }}>SL</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '82px' }}>Giá trị</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '48px' }}>SL</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '4px', textAlign: 'right', width: '88px' }}>Giá trị</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r, idx) => (
                                        <tr key={r.productId || idx} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px 3px', textAlign: 'center' }}>{idx + 1}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{r.sku}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px 5px', fontWeight: 600 }}>{r.name}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px 3px', textAlign: 'center' }}>{r.unit}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{r.openingBalance}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(r.openingValue || 0)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#059669', fontWeight: 700 }}>{r.totalIn}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(r.inValue || 0)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#dc2626', fontWeight: 700 }}>{r.totalOut}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(r.outValue || 0)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#4338ca', fontWeight: 800 }}>{r.closingBalance}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#0f766e', fontWeight: 800 }}>{formatMoney(r.closingValue || 0)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                {xntTotals && (
                                    <tfoot>
                                        <tr style={{ backgroundColor: '#f0fdfa', fontWeight: 800 }}>
                                            <td colSpan={4} style={{ border: '1px solid #0f766e', padding: '5px 6px', textAlign: 'right' }}>TỔNG CỘNG ({rows.length} SP):</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{xntTotals.openQty}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(xntTotals.openVal)}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#059669' }}>{xntTotals.inQty}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(xntTotals.inVal)}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#dc2626' }}>{xntTotals.outQty}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{formatMoney(xntTotals.outVal)}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#4338ca' }}>{xntTotals.closeQty}</td>
                                            <td style={{ border: '1px solid #0f766e', padding: '5px 4px', textAlign: 'right', fontFamily: 'Consolas, monospace', color: '#0f766e' }}>{formatMoney(xntTotals.closeVal)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        )}

                        {reportType === 'LEDGER' && (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginBottom: '16px' }}>
                                <thead>
                                    <tr style={{ backgroundColor: '#0f766e', color: '#ffffff' }}>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 4px', textAlign: 'center', width: '34px' }}>STT</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '115px' }}>Ngày / Giờ</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '105px' }}>Mã Phiếu</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left' }}>Diễn Giải</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'right', width: '72px' }}>Biến Động</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'right', width: '72px' }}>Tồn Sau GD</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 700, fontStyle: 'italic' }}>
                                        <td colSpan={5} style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>SỐ DƯ TỒN ĐẦU KỲ</td>
                                        <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace' }}>{openingBalance}</td>
                                    </tr>
                                    {rows.map((r, idx) => (
                                        <tr key={idx}>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center' }}>{idx + 1}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>{formatDateTimeVi(r.date)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{r.code}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>
                                                <strong>{r.type}</strong>
                                                {r.notes ? <div style={{ fontSize: '9px', color: '#64748b' }}>{r.notes}</div> : null}
                                            </td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace', fontWeight: 700, color: r.change > 0 ? '#059669' : r.change < 0 ? '#dc2626' : '#64748b' }}>
                                                {r.change > 0 ? `+${r.change}` : r.change}
                                            </td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'right', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{r.runningBalance}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {reportType === 'TRANSACTIONS' && (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginBottom: '16px' }}>
                                <thead>
                                    <tr style={{ backgroundColor: '#0f766e', color: '#ffffff' }}>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px 4px', textAlign: 'center', width: '34px' }}>STT</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '115px' }}>Ngày / Giờ</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '105px' }}>Mã Phiếu</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'center', width: '85px' }}>Loại</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '115px' }}>Từ / Đến Kho</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left' }}>Chi Tiết Hàng Hóa</th>
                                        <th style={{ border: '1px solid #0f766e', padding: '6px', textAlign: 'left', width: '110px' }}>Người Lập</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((t, idx) => (
                                        <tr key={t.id || idx} style={{ backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 4px', textAlign: 'center' }}>{idx + 1}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>{formatDateTimeVi(t.date)}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', fontFamily: 'Consolas, monospace', fontWeight: 700 }}>{t.code}</td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', textAlign: 'center', fontWeight: 700 }}>
                                                {t.type === 'IN' ? 'NHẬP' : t.type === 'OUT' ? 'XUẤT' : t.type === 'TRANSFER' ? 'CHUYỂN' : 'ĐIỀU CHỈNH'}
                                            </td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px', fontSize: '9.5px' }}>
                                                {t.fromWarehouse?.name ? <div>Từ: {t.fromWarehouse.name}</div> : null}
                                                {t.toWarehouse?.name ? <div>Đến: {t.toWarehouse.name}</div> : null}
                                            </td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>
                                                {(t.items || []).map((i: any) => (
                                                    <div key={i.id}>• {i.product?.name} (<strong>x{i.quantity}</strong>)</div>
                                                ))}
                                            </td>
                                            <td style={{ border: '1px solid #cbd5e1', padding: '5px 6px' }}>{t.creator?.name || '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {/* Corporate 3-Column Signatures */}
                        <div className="no-break" style={{ pageBreakInside: 'avoid', marginTop: '14px' }}>
                            <div style={{ textAlign: 'right', fontSize: '10px', fontStyle: 'italic', color: '#334155', marginBottom: '10px' }}>
                                Ngày {String(now.getDate()).padStart(2, '0')} tháng {String(now.getMonth() + 1).padStart(2, '0')} năm {now.getFullYear()}
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
                                <tbody>
                                    <tr>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10.5px', textTransform: 'uppercase' }}>NGƯỜI LẬP BIỂU</div>
                                            <div style={{ fontSize: '9.5px', fontStyle: 'italic', color: '#64748b' }}>(Ký, ghi rõ họ tên)</div>
                                            <div style={{ height: '54px' }} />
                                        </td>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10.5px', textTransform: 'uppercase' }}>THỦ KHO</div>
                                            <div style={{ fontSize: '9.5px', fontStyle: 'italic', color: '#64748b' }}>(Ký, ghi rõ họ tên)</div>
                                            <div style={{ height: '54px' }} />
                                        </td>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10.5px', textTransform: 'uppercase' }}>GIÁM ĐỐC / KẾ TOÁN TRƯỞNG</div>
                                            <div style={{ fontSize: '9.5px', fontStyle: 'italic', color: '#64748b' }}>(Ký, đóng dấu, ghi rõ họ tên)</div>
                                            <div style={{ height: '54px' }} />
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
