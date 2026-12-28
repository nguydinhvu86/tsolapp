'use client';

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState } from 'react';
import { Printer, Download } from 'lucide-react';
import { applyPrePaginationSpacers } from '@/lib/utils/pdf-pagination';

interface PrintButtonProps {
    label?: string;
    inline?: boolean;
    orientation?: 'portrait' | 'landscape';
    filename?: string;
}

export function PrintButton({
    label = 'In Tài Liệu (A4)',
    inline = false,
    orientation,
    filename,
}: PrintButtonProps) {
    const [isDownloading, setIsDownloading] = useState(false);

    const handleDownloadPdf = async () => {
        const element = document.querySelector('.a4-document') || document.querySelector('.sun-editor-editable');
        if (!element) {
            toast.info('Không tìm thấy nội dung tài liệu để xuất PDF.');
            return;
        }

        const htmlElement = element as HTMLElement;
        const originalCssText = htmlElement.style.cssText;
        const printHost = htmlElement.closest('.a4-print-template-host') as HTMLElement | null;
        const originalHostCssText = printHost ? printHost.style.cssText : '';
        let insertedSpacers: HTMLElement[] = [];

        try {
            setIsDownloading(true);

            const detectedOrientation: 'portrait' | 'landscape' =
                orientation ||
                (htmlElement.dataset.orientation === 'landscape' ? 'landscape' : 'portrait');
            const isLandscape = detectedOrientation === 'landscape';
            // Exact symmetric A4 printable dimensions:
            // Portrait: 210 - 15*2 = 180mm wide, 297 - 12*2 = 273mm tall
            // Landscape: 297 - 14*2 = 269mm wide, 210 - 12*2 = 186mm tall
            const contentWidthMm = isLandscape ? 269 : 180;
            const contentHeightMm = isLandscape ? 186 : 273;
            const margins: [number, number, number, number] = isLandscape
                ? [12, 14, 12, 14]
                : [12, 15, 12, 15];

            // If capturing a hidden-on-screen classic A4 template, expand its host off-screen for exact layout measurement
            if (printHost) {
                printHost.style.cssText = `
                    position: fixed !important;
                    left: -20000px !important;
                    top: 0 !important;
                    width: ${contentWidthMm}mm !important;
                    height: auto !important;
                    overflow: visible !important;
                    opacity: 1 !important;
                    pointer-events: none !important;
                    z-index: -1 !important;
                `;
            }

            // Force crisp pure-white paper + deep black ink so Dark Mode can never leak into exported PDF
            htmlElement.style.cssText = `
                width: ${contentWidthMm}mm !important;
                max-width: ${contentWidthMm}mm !important;
                padding: 0 0 8px 0 !important;
                margin: 0 !important;
                min-height: auto !important;
                box-shadow: none !important;
                border: none !important;
                border-radius: 0 !important;
                background: #ffffff !important;
                background-color: #ffffff !important;
                color: #000000 !important;
                color-scheme: light only !important;
                -webkit-font-smoothing: antialiased !important;
                text-rendering: geometricPrecision !important;
                font-family: ${htmlElement.dataset.printFont === 'serif' ? '"Times New Roman", Times, serif' : 'inherit'} !important;
            `;

            // Wait for fonts & layout to settle after width change
            if (document.fonts && document.fonts.ready) {
                await document.fonts.ready;
            }
            await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

            // Apply deterministic pre-pagination spacers so signatures/notes/bank blocks never split across pages
            insertedSpacers = applyPrePaginationSpacers(htmlElement, contentWidthMm, contentHeightMm);
            if (insertedSpacers.length > 0) {
                await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
            }

            // Compute ultra-sharp ~300 DPI scale (up to 3x on desktop) while strictly respecting browser canvas limits
            const isMobileWebKit = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
            const targetMaxScale = isMobileWebKit ? 2 : 3;
            const maxDimLimit = isMobileWebKit ? 4096 : 14000;
            const maxAreaLimit = isMobileWebKit ? 14_000_000 : 48_000_000;

            const rect = htmlElement.getBoundingClientRect();
            const measuredHeight = Math.max(htmlElement.scrollHeight || 0, rect.height || 1000);
            const measuredWidth = Math.max(htmlElement.scrollWidth || 0, rect.width || 680);
            const maxDim = Math.max(measuredHeight, measuredWidth);
            const baseArea = Math.max(1, measuredWidth * measuredHeight);

            const scaleByDim = maxDim > 0 ? maxDimLimit / maxDim : targetMaxScale;
            const scaleByArea = Math.sqrt(maxAreaLimit / baseArea);
            const safeScale = Math.max(
                1.25,
                Math.min(targetMaxScale, Math.floor(Math.min(scaleByDim, scaleByArea) * 100) / 100)
            );

            // Dynamically import to avoid "window is not defined" in Next.js SSR
            // @ts-ignore
            const html2pdf = (await import('html2pdf.js')).default;

            const safeFilenameBase = (filename || label)
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9\s_-]/g, '')
                .trim()
                .replace(/\s+/g, '_') || 'ChungTu';

            const opt = {
                margin: margins,
                filename: safeFilenameBase.endsWith('.pdf') ? safeFilenameBase : `${safeFilenameBase}.pdf`,
                // Lossless PNG eliminates JPEG text-ringing/blur around thin serif strokes & 1px table lines
                image: { type: 'png' as const, quality: 1 },
                html2canvas: {
                    scale: safeScale,
                    useCORS: true,
                    allowTaint: false,
                    backgroundColor: '#ffffff',
                    logging: false,
                    letterRendering: true,
                    windowWidth: Math.ceil(measuredWidth),
                    ignoreElements: (el: Element) => {
                        return el instanceof HTMLElement && el.classList.contains('no-print');
                    },
                    onclone: (clonedDoc: Document) => {
                        clonedDoc.documentElement.removeAttribute('data-app-theme');
                        clonedDoc.documentElement.classList.remove('dark');
                        clonedDoc.documentElement.style.colorScheme = 'light';
                    },
                },
                jsPDF: {
                    unit: 'mm',
                    format: 'a4',
                    orientation: detectedOrientation,
                    compress: true,
                },
                // Explicit CSS + legacy avoid selectors (table row breaks handled cleanly via applyPrePaginationSpacers)
                pagebreak: {
                    mode: ['css', 'legacy'],
                    avoid: ['.no-break', '.pdf-keep-together'],
                },
            };

            await html2pdf().set(opt).from(htmlElement).save();
        } catch (error) {
            console.error('Lỗi khi xuất PDF:', error);
            toast.error('Đã xảy ra lỗi khi tạo file PDF. Bạn có thể bấm "In A4" rồi chọn Lưu thành PDF để có bản Vector sắc nét nhất.');
        } finally {
            insertedSpacers.forEach((s) => s.remove());
            htmlElement.style.cssText = originalCssText;
            if (printHost) {
                printHost.style.cssText = originalHostCssText;
            }
            setIsDownloading(false);
        }
    };

    if (inline) {
        return (
            <div className="no-print flex items-center gap-2">
                <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isDownloading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: '#ffffff', color: '#334155' }}
                    title="Tải xuống tập tin PDF sắc nét"
                >
                    {isDownloading ? (
                        <span className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                        <Download size={14} className="text-slate-500" />
                    )}
                    <span>{isDownloading ? 'Đang tạo PDF...' : 'Tải PDF'}</span>
                </button>
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs hover:shadow transition-all cursor-pointer"
                    style={{ backgroundColor: '#059669', color: '#ffffff' }}
                    title="In trực tiếp ra máy in hoặc Lưu PDF Vector"
                >
                    <Printer size={14} />
                    <span>{label}</span>
                </button>
            </div>
        );
    }

    return (
        <div className="no-print" style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 9999, display: 'flex', gap: '12px' }}>
            <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloading}
                className="btn btn-secondary"
                style={{
                    padding: '0.75rem 1.5rem',
                    fontSize: '1rem',
                    borderRadius: '9999px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                    backgroundColor: '#ffffff',
                    color: '#059669',
                    border: '1px solid #059669',
                    cursor: isDownloading ? 'wait' : 'pointer'
                }}
                title="Tải xuống tập tin PDF sắc nét"
            >
                {isDownloading ? (
                    <span style={{ display: 'inline-block', width: '16px', height: '16px', border: '2px solid #059669', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></span>
                ) : (
                    <Download size={18} />
                )}
                {isDownloading ? 'Đang tạo PDF...' : 'Tải PDF'}
            </button>
            <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-primary"
                style={{
                    padding: '0.75rem 2rem',
                    fontSize: '1.125rem',
                    borderRadius: '9999px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    cursor: 'pointer'
                }}
                title="In trực tiếp ra máy in"
            >
                <Printer size={20} />
                {label}
            </button>
        </div>
    );
}
