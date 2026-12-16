import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Watermark } from '@/app/components/ui/Watermark';
import { PublicToolbar, type StatusTone } from './PublicToolbar';
import { PublicTechHero } from './PublicTechHero';

interface PublicRichDocumentPortalProps {
    docTypeLabel: string;
    eyebrowEn: string;
    titleVi: string;
    docTitle: string;
    code?: string;
    statusLabel?: string;
    statusTone?: StatusTone;
    recipientEyebrow?: string;
    recipientName: string;
    recipientExtra?: string;
    metaFields?: { label: string; value: string }[];

    compName: string;
    compAddress?: string;
    compPhone?: string;
    compEmail?: string;
    compTax?: string;
    compLogo?: string | null;

    settingsMap: Record<string, string>;
    watermarkDocType: string;
    sanitizedHtml: string;
    isStaff?: boolean;
    pdfFilename: string;
    tracker?: React.ReactNode;
}

/**
 * Unified TSOL Tech Portal for Văn thư rich-HTML documents (Quotes, Contracts, Appendices, Handovers, Payment Requests, Dispatches).
 * Displays a cohesive TSOL Tech Green Header on screen while printing / exporting strictly the pure Times New Roman A4 sheet.
 */
export function PublicRichDocumentPortal({
    docTypeLabel,
    eyebrowEn,
    titleVi,
    docTitle,
    code = '',
    statusLabel = 'Văn bản chính thức',
    statusTone = 'emerald',
    recipientEyebrow = 'Kính gửi / Đối tác',
    recipientName,
    recipientExtra,
    metaFields = [],
    compName,
    compAddress,
    compPhone,
    compEmail,
    compTax,
    compLogo,
    settingsMap,
    watermarkDocType,
    sanitizedHtml,
    isStaff = false,
    pdfFilename,
    tracker,
}: PublicRichDocumentPortalProps) {
    return (
        <div
            className="public-doc-shell print-wrapper min-h-screen w-full text-slate-900 font-sans antialiased bg-[#F2F6F4]"
            style={{ colorScheme: 'light', color: '#0f172a' }}
        >
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                        @media print {
                            @page { size: A4 portrait; margin: 14mm 16mm; }
                            .rich-doc-web-hero { display: none !important; }
                            .rich-doc-a4 {
                                max-width: none !important;
                                width: 100% !important;
                                margin: 0 !important;
                                padding: 0 !important;
                                border: none !important;
                                border-radius: 0 !important;
                                box-shadow: none !important;
                            }
                        }
                        .rich-doc-content table {
                            width: 100%;
                            border-collapse: collapse;
                            margin-bottom: 16px;
                        }
                        .rich-doc-content table th,
                        .rich-doc-content table td {
                            border: 1px solid #94a3b8;
                            padding: 6px 8px;
                            color: #000000;
                        }
                        .rich-doc-content p { page-break-inside: auto !important; color: #000000; }
                        .rich-doc-content h1,
                        .rich-doc-content h2,
                        .rich-doc-content h3,
                        .rich-doc-content h4 {
                            page-break-after: avoid !important;
                            margin-top: 14px;
                            margin-bottom: 8px;
                            font-weight: 700 !important;
                            color: #000000 !important;
                        }
                        .rich-doc-content strong,
                        .rich-doc-content b {
                            font-weight: 700 !important;
                            color: #000000 !important;
                        }
                    `,
                }}
            />

            {tracker}

            {/* Minimal Sticky TSOL Top Toolbar */}
            <PublicToolbar
                companyLogo={compLogo}
                companyName={compName}
                docTypeLabel={docTypeLabel}
                code={code || docTitle}
                statusLabel={statusLabel}
                statusTone={statusTone}
                isStaff={isStaff}
                shareTitle={docTitle}
                allowRevoke={true}
                printLabel="In A4"
                pdfFilename={pdfFilename}
                wide={true}
            />

            {/* Main Container */}
            <main className="w-full max-w-[1140px] mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5 print:max-w-none print:p-0">
                {/* TSOL Tech Hero Banner (hidden when printing A4) */}
                <div className="no-print rich-doc-web-hero">
                    <PublicTechHero
                        compName={compName}
                        compAddress={compAddress}
                        compPhone={compPhone}
                        compEmail={compEmail}
                        compTax={compTax}
                        compLogo={compLogo}
                        eyebrowEn={eyebrowEn}
                        titleVi={titleVi}
                        code={code}
                        statusLabel={statusLabel}
                        statusTone={statusTone}
                        recipientEyebrow={recipientEyebrow}
                        recipientName={recipientName}
                        recipientExtra={recipientExtra}
                        metaFields={metaFields}
                    />
                </div>

                {/* Pure White A4 Document Surface (Web Card + Print/PDF Target) */}
                <div
                    className="a4-document rich-doc-a4 relative w-full max-w-[920px] mx-auto bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.08)] overflow-hidden"
                    data-orientation="portrait"
                    data-print-font="serif"
                    style={{
                        backgroundColor: '#ffffff',
                        color: '#000000',
                        colorScheme: 'light',
                    }}
                >
                    <div className="no-print h-1 w-full bg-gradient-to-r from-[#047857] via-[#059669] to-[#10B981]" />

                    <Watermark settings={settingsMap} documentType={watermarkDocType} />

                    <div
                        className="sun-editor-editable rich-doc-content contract-print-content relative z-[2] px-6 py-8 sm:px-12 sm:py-11 print:p-0"
                        style={{
                            fontFamily: '"Times New Roman", Times, serif',
                            lineHeight: 1.65,
                            fontSize: '13pt',
                            color: '#000000',
                            textRendering: 'geometricPrecision',
                        }}
                        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                    />
                </div>

                {/* Quiet Footer */}
                <footer className="no-print pb-4 pt-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                        {compName}
                        {compTax ? ` • MST: ${compTax}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <ShieldCheck size={12} className="text-emerald-600" />
                        <span>Văn bản điện tử xác thực • {docTitle}</span>
                    </span>
                </footer>
            </main>
        </div>
    );
}
