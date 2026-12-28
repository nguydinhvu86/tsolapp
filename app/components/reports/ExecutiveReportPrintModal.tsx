'use client';

import React, { useState } from 'react';
import { Download, Printer, X, FileText } from 'lucide-react';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatMoney } from '@/lib/utils/formatters';
import type { ReportCompanyMeta } from '@/lib/utils/inventory-report-excel';

export interface ExecutivePrintKpi {
    label: string;
    value: string;
    sub?: string;
    accent?: string;
}

export interface ExecutivePrintSection {
    title: string;
    columns: { label: string; align?: 'left' | 'center' | 'right' }[];
    rows: (string | number)[][];
    footerRow?: (string | number)[];
}

interface ExecutiveReportPrintModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    subtitle: string;
    filename: string;
    company?: ReportCompanyMeta;
    kpis: ExecutivePrintKpi[];
    sections: ExecutivePrintSection[];
}

export function ExecutiveReportPrintModal({
    isOpen,
    onClose,
    title,
    subtitle,
    filename,
    company,
    kpis,
    sections,
}: ExecutiveReportPrintModalProps) {
    const [isDownloading, setIsDownloading] = useState(false);

    if (!isOpen) return null;

    const compName = (company?.fullName || company?.name || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
    const now = new Date();

    const handleDownloadPdf = async () => {
        const element = document.getElementById('executive-report-print-sheet');
        if (!element) return;
        try {
            setIsDownloading(true);
            // @ts-ignore
            const html2pdf = (await import('html2pdf.js')).default;
            const opt: any = {
                margin: [8, 8, 8, 8],
                filename,
                image: { type: 'png', quality: 1 },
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
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
                pagebreak: { mode: ['css', 'legacy'] },
            };
            await html2pdf().set(opt).from(element).save();
            toast.success('Đã tải xuống file PDF báo cáo!');
        } catch (err) {
            console.error(err);
            toast.error('Không thể tạo file PDF. Anh có thể bấm "In A4 Ngay" và chọn Lưu PDF.');
        } finally {
            setIsDownloading(false);
        }
    };

    const handlePrint = () => {
        const element = document.getElementById('executive-report-print-sheet');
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
    <title>${title}</title>
    <style>
        @page { size: A4 portrait; margin: 10mm; }
        body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: 'Segoe UI', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    </style>
</head>
<body>
    ${element.innerHTML}
    <script>
        window.onload = function() { window.focus(); window.print(); window.onafterprint = function() { window.close(); }; };
    </script>
</body>
</html>`);
        win.document.close();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden border border-slate-200">
                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                            <FileText size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 m-0">{title}</h3>
                            <p className="text-[11px] text-slate-500 m-0">{subtitle}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleDownloadPdf}
                            disabled={isDownloading}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                            <Download size={14} />
                            <span>{isDownloading ? 'Đang tạo PDF...' : 'Tải File PDF'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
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

                {/* Printable Sheet (Locked Light Mode) */}
                <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-200/60 flex justify-center">
                    <div
                        id="executive-report-print-sheet"
                        className="a4-document print-light-lock bg-white text-slate-900 p-6 sm:p-8 rounded-xl shadow-md w-full max-w-[790px] border border-slate-200"
                        style={{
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
                                {title}
                            </h2>
                            <div style={{ fontSize: '10.5px', fontStyle: 'italic', color: '#334155' }}>{subtitle}</div>
                        </div>

                        {/* KPI Summary Grid */}
                        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '6px', marginBottom: '14px' }}>
                            <tbody>
                                <tr>
                                    {kpis.map((kpi, idx) => (
                                        <td
                                            key={idx}
                                            style={{
                                                border: '1px solid #cbd5e1',
                                                borderTop: `3px solid ${kpi.accent || '#0f766e'}`,
                                                borderRadius: '6px',
                                                padding: '8px 10px',
                                                backgroundColor: '#f8fafc',
                                                width: `${100 / Math.max(1, kpis.length)}%`,
                                                verticalAlign: 'top',
                                            }}
                                        >
                                            <div style={{ fontSize: '8.5px', fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                                                {kpi.label}
                                            </div>
                                            <div style={{ fontSize: '12.5px', fontWeight: 900, color: kpi.accent || '#0f172a', fontFamily: 'Consolas, monospace', marginTop: '3px' }}>
                                                {kpi.value}
                                            </div>
                                            {kpi.sub && (
                                                <div style={{ fontSize: '8.5px', color: '#64748b', marginTop: '2px' }}>
                                                    {kpi.sub}
                                                </div>
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>

                        {/* Sections */}
                        {sections.map((sec, sIdx) => (
                            <div key={sIdx} style={{ marginBottom: '14px' }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, color: '#0f766e', textTransform: 'uppercase', marginBottom: '5px' }}>
                                    {sec.title}
                                </div>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
                                    <thead>
                                        <tr style={{ backgroundColor: '#0f766e', color: '#ffffff' }}>
                                            {sec.columns.map((col, cIdx) => (
                                                <th
                                                    key={cIdx}
                                                    style={{
                                                        border: '1px solid #0f766e',
                                                        padding: '5px 6px',
                                                        textAlign: col.align || 'left',
                                                        fontWeight: 700,
                                                    }}
                                                >
                                                    {col.label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sec.rows.map((row, rIdx) => (
                                            <tr key={rIdx} style={{ backgroundColor: rIdx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                                                {row.map((cell, cIdx) => (
                                                    <td
                                                        key={cIdx}
                                                        style={{
                                                            border: '1px solid #cbd5e1',
                                                            padding: '4.5px 6px',
                                                            textAlign: sec.columns[cIdx]?.align || 'left',
                                                            fontFamily: sec.columns[cIdx]?.align === 'right' ? 'Consolas, monospace' : 'inherit',
                                                            fontWeight: cIdx === 1 ? 600 : 400,
                                                        }}
                                                    >
                                                        {typeof cell === 'number' ? formatMoney(cell) : cell}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                    {sec.footerRow && (
                                        <tfoot>
                                            <tr style={{ backgroundColor: '#f0fdfa', fontWeight: 800 }}>
                                                {sec.footerRow.map((cell, cIdx) => (
                                                    <td
                                                        key={cIdx}
                                                        style={{
                                                            border: '1px solid #0f766e',
                                                            padding: '5px 6px',
                                                            textAlign: sec.columns[cIdx]?.align || 'left',
                                                            fontFamily: sec.columns[cIdx]?.align === 'right' ? 'Consolas, monospace' : 'inherit',
                                                        }}
                                                    >
                                                        {typeof cell === 'number' ? formatMoney(cell) : cell}
                                                    </td>
                                                ))}
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        ))}

                        {/* Signatures */}
                        <div className="no-break" style={{ pageBreakInside: 'avoid', marginTop: '16px' }}>
                            <div style={{ textAlign: 'right', fontSize: '10px', fontStyle: 'italic', color: '#334155', marginBottom: '10px' }}>
                                Ngày {String(now.getDate()).padStart(2, '0')} tháng {String(now.getMonth() + 1).padStart(2, '0')} năm {now.getFullYear()}
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center' }}>
                                <tbody>
                                    <tr>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10px' }}>NGƯỜI LẬP BÁO CÁO</div>
                                            <div style={{ fontSize: '9px', fontStyle: 'italic', color: '#64748b' }}>(Ký, ghi rõ họ tên)</div>
                                            <div style={{ height: '52px' }} />
                                        </td>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10px' }}>KẾ TOÁN TRƯỞNG</div>
                                            <div style={{ fontSize: '9px', fontStyle: 'italic', color: '#64748b' }}>(Ký, ghi rõ họ tên)</div>
                                            <div style={{ height: '52px' }} />
                                        </td>
                                        <td style={{ width: '33.3%', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, fontSize: '10px' }}>GIÁM ĐỐC</div>
                                            <div style={{ fontSize: '9px', fontStyle: 'italic', color: '#64748b' }}>(Ký, đóng dấu, ghi rõ họ tên)</div>
                                            <div style={{ height: '52px' }} />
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
