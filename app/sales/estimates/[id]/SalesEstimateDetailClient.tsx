'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, FileText, ShoppingCart, CheckSquare, Building, FileDown, Plus, ExternalLink, Copy, User, ArrowRightLeft, Edit2, CornerDownRight, GripVertical, ChevronUp, ChevronDown, Check, Loader2, Phone, MapPin, ArrowRight, Clock, AlertTriangle, MessageSquare, History, PenTool, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { updateSalesEstimateStatus, convertEstimateToInvoice, convertEstimateToOrder, reorderSalesEstimateItems } from '../actions';
import { formatMoney, formatDate, formatDateTime, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { TaskPanel } from '@/app/components/tasks/TaskPanel';
import { Modal } from '@/app/components/ui/Modal';
import { SalesEstimateActivityLog } from '@/app/components/sales/SalesEstimateActivityLog';
import { SalesEstimateNotes } from '@/app/components/sales/SalesEstimateNotes';
import { SendEmailModal } from '@/app/components/ui/modals/SendEmailModal';
import { sendEstimateEmail, assignSalesEstimateManagers, removeSalesEstimateManager, cloneSalesEstimate } from '../actions';
import { Mail, UserCheck, Eye, Printer, CheckCircle2, XCircle, Receipt, Link2 } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { DocumentManagersPanel } from '@/app/components/shared/DocumentManagersPanel';
import { EmailLogTable } from '@/app/components/ui/EmailLogTable';
import { DocumentTrackingTable } from '@/app/components/ui/DocumentTrackingTable';
import { ActionMenuDropdown } from '@/app/components/ui/ActionMenuDropdown';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { buildClientSignedPublicUrl } from '@/lib/copy-public-link';
import { buildDocumentBankQr } from '@/lib/bank-qr';
export default function SalesEstimateDetailClient({ initialData, users, emailTemplates, settings }: any) {
    const router = useRouter();
    const { data: session } = useSession();
    const [estimate, setEstimate] = useState(initialData);
    const [activeSecondaryTab, setActiveSecondaryTab] = useState<'tracking' | 'emailLogs' | 'managers'>(() => {
        if (typeof window !== 'undefined') {
            const t = new URLSearchParams(window.location.search).get('tab');
            if (t === 'tracking' || t === 'emailLogs' || t === 'managers') return t;
        }
        return 'tracking';
    });
    const [activeRailTab, setActiveRailTab] = useState<'tasks' | 'notes' | 'history'>('tasks');
    const [showSignatures, setShowSignatures] = useState(Boolean(initialData?.customerSignature || initialData?.companySignature));
    const [copied, setCopied] = useState(false);
    const [isConvertModalOpen, setIsConvertModalOpen] = useState(false);
    const [isConverting, setIsConverting] = useState(false);

    const [isConvertOrderModalOpen, setIsConvertOrderModalOpen] = useState(false);
    const [isConvertingOrder, setIsConvertingOrder] = useState(false);

    // Email Modal State
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [signedPublicUrl, setSignedPublicUrl] = useState('');

    useEffect(() => {
        if (!isEmailModalOpen || !estimate?.id) return;
        let cancelled = false;
        buildClientSignedPublicUrl(`/public/sales/estimate/${estimate.id}`, estimate.id, 'SALES_ESTIMATE')
            .then((url) => { if (!cancelled) setSignedPublicUrl(url); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [isEmailModalOpen, estimate?.id]);

    // Generic Action Modal State
    const [actionModal, setActionModal] = useState<{ isOpen: boolean, title: string, message: React.ReactNode, action: () => Promise<void> } | null>(null);
    const [isActioning, setIsActioning] = useState(false);

    // Reorder Items State
    const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
    const [dragOverItemIndex, setDragOverItemIndex] = useState<number | null>(null);
    const [isSavingOrder, setIsSavingOrder] = useState(false);
    const [reorderSuccessToast, setReorderSuccessToast] = useState(false);

    const handleReorder = async (newItems: any[]) => {
        setEstimate((prev: any) => ({ ...prev, items: newItems }));
        setIsSavingOrder(true);
        try {
            const res = await reorderSalesEstimateItems(estimate.id, newItems);
            if (res.success) {
                setReorderSuccessToast(true);
                setTimeout(() => setReorderSuccessToast(false), 2500);
            } else {
                toast.error('Lỗi khi lưu thứ tự: ' + res.error);
                router.refresh();
            }
        } catch (e: any) {
            console.error('Reorder error:', e);
            toast.error('Lỗi hệ thống khi sắp xếp lại sản phẩm.');
            router.refresh();
        } finally {
            setIsSavingOrder(false);
        }
    };

    const handleItemDragStart = (e: React.DragEvent, index: number) => {
        setDraggedItemIndex(index);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index.toString());
    };

    const handleItemDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragOverItemIndex !== index) {
            setDragOverItemIndex(index);
        }
    };

    const handleItemDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        if (draggedItemIndex === null || draggedItemIndex === targetIndex) {
            setDraggedItemIndex(null);
            setDragOverItemIndex(null);
            return;
        }

        const newItems = [...(estimate.items || [])];
        const [movedItem] = newItems.splice(draggedItemIndex, 1);
        newItems.splice(targetIndex, 0, movedItem);

        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
        handleReorder(newItems);
    };

    const handleItemDragEnd = () => {
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const moveItem = (index: number, direction: 'up' | 'down') => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (!estimate.items || targetIndex < 0 || targetIndex >= estimate.items.length) return;

        const newItems = [...estimate.items];
        const [movedItem] = newItems.splice(index, 1);
        newItems.splice(targetIndex, 0, movedItem);
        handleReorder(newItems);
    };

    useEffect(() => {
        setEstimate(initialData);
    }, [initialData]);

    const handleCopyPublicLink = async () => {
        const { copySignedPublicUrl } = await import('@/lib/copy-public-link');
        await copySignedPublicUrl(`/public/sales/estimate/${estimate.id}`, estimate.id, 'SALES_ESTIMATE');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleExportExcel = async () => {
        const wb = new ExcelJS.Workbook();
        wb.creator = 'TSOL ERP';
        wb.lastModifiedBy = 'TSOL ERP';
        wb.created = new Date();
        wb.modified = new Date();

        const ws = wb.addWorksheet('BaoGia', {
            views: [{ showGridLines: true }],
            pageSetup: {
                paperSize: 9, // A4
                orientation: estimate.templateType === 'PROJECT_BREAKDOWN' ? 'landscape' : 'portrait',
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0
            }
        });

        // Determine columns, headers and widths
        let headers: string[] = [];
        let colCount = 7;
        let columnsConfig: any[] = [];

        if (estimate.templateType === 'PROJECT_BREAKDOWN') {
            headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Hãng SX', 'Bảo Hành', 'SL', 'ĐVT', 'Đ.Giá Vật Tư', 'Đ.Giá N.Công', 'Tiền Vật Tư', 'Tiền N.Công'];
            colCount = 10;
            columnsConfig = [
                { key: 'col1', width: 6 },
                { key: 'col2', width: 38 },
                { key: 'col3', width: 14 },
                { key: 'col4', width: 12 },
                { key: 'col5', width: 10 },
                { key: 'col6', width: 10 },
                { key: 'col7', width: 16 },
                { key: 'col8', width: 16 },
                { key: 'col9', width: 18 },
                { key: 'col10', width: 18 }
            ];
        } else if (estimate.templateType === 'DETAILED') {
            headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Bảo Hành', 'Hãng SX', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
            colCount = 9;
            columnsConfig = [
                { key: 'col1', width: 6 },
                { key: 'col2', width: 36 },
                { key: 'col3', width: 14 },
                { key: 'col4', width: 14 },
                { key: 'col5', width: 10 },
                { key: 'col6', width: 10 },
                { key: 'col7', width: 16 },
                { key: 'col8', width: 12 },
                { key: 'col9', width: 18 }
            ];
        } else if (estimate.templateType === 'WITH_IMAGES') {
            headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Xuất Xứ', 'Bảo Hành', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
            colCount = 9;
            columnsConfig = [
                { key: 'col1', width: 6 },
                { key: 'col2', width: 36 },
                { key: 'col3', width: 14 },
                { key: 'col4', width: 14 },
                { key: 'col5', width: 10 },
                { key: 'col6', width: 10 },
                { key: 'col7', width: 16 },
                { key: 'col8', width: 12 },
                { key: 'col9', width: 18 }
            ];
        } else {
            headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
            colCount = 7;
            columnsConfig = [
                { key: 'col1', width: 6 },
                { key: 'col2', width: 42 },
                { key: 'col3', width: 10 },
                { key: 'col4', width: 10 },
                { key: 'col5', width: 16 },
                { key: 'col6', width: 12 },
                { key: 'col7', width: 18 }
            ];
        }

        ws.columns = columnsConfig;

        // Border styles helper
        const thinBorder = {
            top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
        };

        // 1. Company Information Header
        const companyName = (settings?.COMPANY_FULL_NAME || settings?.COMPANY_NAME || settings?.COMPANY_DISPLAY_NAME || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
        const companyAddress = settings?.COMPANY_ADDRESS || '';
        const companyPhone = settings?.COMPANY_PHONE || '';
        const companyEmail = settings?.COMPANY_EMAIL || '';
        const companyTax = settings?.COMPANY_TAX || settings?.COMPANY_TAX_CODE || '';
        const companyWebsite = settings?.COMPANY_WEBSITE || '';

        // Row 1: Company Name
        ws.mergeCells(1, 1, 1, colCount);
        const cellA1 = ws.getCell('A1');
        cellA1.value = companyName;
        cellA1.font = { bold: true, size: 12, color: { argb: 'FF0F172A' }, name: 'Arial' };
        cellA1.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(1).height = 24;

        // Row 2: Company Address
        ws.mergeCells(2, 1, 2, colCount);
        const cellA2 = ws.getCell('A2');
        cellA2.value = companyAddress ? `Địa chỉ: ${companyAddress}` : '';
        cellA2.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
        cellA2.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(2).height = 20;

        // Row 3: Phone / Email / Website
        ws.mergeCells(3, 1, 3, colCount);
        const cellA3 = ws.getCell('A3');
        const contactLine = [
            companyPhone ? `Điện thoại: ${companyPhone}` : '',
            companyEmail ? `Email: ${companyEmail}` : '',
            companyWebsite ? `Website: ${companyWebsite}` : ''
        ].filter(Boolean).join('    |    ');
        cellA3.value = contactLine;
        cellA3.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
        cellA3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(3).height = 18;

        // Row 4: Tax Code
        ws.mergeCells(4, 1, 4, colCount);
        const cellA4 = ws.getCell('A4');
        cellA4.value = companyTax ? `Mã số thuế: ${companyTax}` : '';
        cellA4.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
        cellA4.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(4).height = 18;

        // Row 5: Empty space
        ws.addRow([]);
        ws.getRow(5).height = 12;

        // Row 6: Title
        const titleRowNumber = 6;
        ws.mergeCells(titleRowNumber, 1, titleRowNumber, colCount);
        const titleCell = ws.getCell(`A${titleRowNumber}`);
        titleCell.value = 'BẢNG BÁO GIÁ';
        titleCell.font = { bold: true, size: 16, color: { argb: 'FF0F172A' }, name: 'Arial' };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(titleRowNumber).height = 28;

        // Row 7: Subtitle
        const subTitleRowNumber = 7;
        ws.mergeCells(subTitleRowNumber, 1, subTitleRowNumber, colCount);
        const subTitleCell = ws.getCell(`A${subTitleRowNumber}`);
        subTitleCell.value = `Số báo giá: ${estimate.code}    |    Ngày lập: ${formatDate(estimate.date)}${estimate.validUntil ? `    |    Hiệu lực đến: ${formatDate(estimate.validUntil)}` : ''}`;
        subTitleCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' }, name: 'Arial' };
        subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(subTitleRowNumber).height = 20;

        // Row 8: Empty space
        ws.addRow([]);
        ws.getRow(8).height = 12;

        // Customer & Contact Info Block (Using helper to merge columns 1-2 for label and 3-colCount for value)
        const addInfoRow = (label: string, value: string, isBold: boolean = false) => {
            const row = ws.addRow([]);
            const rowNum = row.number;
            const lineCount = (value || '').split('\n').length;
            row.height = Math.max(22, lineCount * 18);

            // Merge cols 1..2 for label
            ws.mergeCells(rowNum, 1, rowNum, 2);
            const labelCell = row.getCell(1);
            labelCell.value = label;
            labelCell.font = { bold: true, size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
            labelCell.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle', wrapText: true };

            // Merge cols 3..colCount for value
            ws.mergeCells(rowNum, 3, rowNum, colCount);
            const valCell = row.getCell(3);
            valCell.value = value;
            valCell.font = { bold: isBold, size: 10, color: { argb: 'FF0F172A' }, name: 'Arial' };
            valCell.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle', wrapText: true };

            return row;
        };

        // Customer name
        const leadDisplay = estimate.lead?.company || estimate.lead?.contactName || estimate.lead?.name || '';
        addInfoRow('Kính gửi (Khách hàng):', estimate.customer?.name || leadDisplay, true);

        // Address
        const customerAddress = estimate.customer?.address || estimate.customer?.billingAddress;
        if (customerAddress) {
            addInfoRow('Địa chỉ:', customerAddress);
        }

        // Tax code
        if (estimate.customer?.taxCode) {
            addInfoRow('Mã số thuế:', estimate.customer.taxCode);
        }

        // Contact info (Khách hàng)
        const contactName = estimate.customer?.contactName || estimate.customer?.contacts?.[0]?.name || estimate.lead?.contactName;
        const contactPhone = estimate.customer?.phone || estimate.customer?.contacts?.[0]?.phone || estimate.lead?.phone;
        const contactEmail = estimate.customer?.email || estimate.customer?.contacts?.[0]?.email || estimate.lead?.email;
        const contactDetails = [
            contactName ? `Họ tên: ${contactName}` : '',
            contactPhone ? `Điện thoại: ${contactPhone}` : '',
            contactEmail ? `Email: ${contactEmail}` : ''
        ].filter(Boolean).join('    |    ');
        
        if (contactDetails) {
            addInfoRow('Người liên hệ (KH):', contactDetails);
        }

        // Salesperson info (Người báo giá)
        const salespersonName = estimate.salesperson?.name || estimate.creator?.name;
        const salespersonEmail = estimate.salesperson?.email || estimate.creator?.email;
        const salespersonPhone = (estimate.salesperson as any)?.phone || (estimate.creator as any)?.phone;
        const salesDetails = [
            salespersonName ? `Họ tên: ${salespersonName}` : '',
            salespersonPhone ? `Điện thoại: ${salespersonPhone}` : '',
            salespersonEmail ? `Email: ${salespersonEmail}` : ''
        ].filter(Boolean).join('    |    ');

        if (salesDetails) {
            addInfoRow('Người báo giá:', salesDetails);
        }

        // Notes if any
        if (estimate.notes) {
            addInfoRow('Ghi chú / Điều khoản:', estimate.notes);
        }

        // Row before Table
        const emptyBeforeTable = ws.addRow([]);
        emptyBeforeTable.height = 10;

        // Table Header
        const headerRow = ws.addRow(headers);
        headerRow.height = 26;
        headerRow.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

        for (let i = 1; i <= colCount; i++) {
            const cell = headerRow.getCell(i);
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FF0F766E' } // Deep teal / Professional brand header
            };
            cell.border = thinBorder;
        }

        // Table Body
        estimate.items?.forEach((item: any, index: number) => {
            let rowData: any[] = [];
            const itemName = item.customName || item.product?.name || 'Sản phẩm / Dịch vụ';
            const desc = item.description ? `\n${item.description}` : '';
            const fullTitle = item.isSubItem ? `   ↳ ${itemName}${desc}` : `${itemName}${desc}`;
            const taxDisplay = formatTaxRate(item.taxRate);

            const mainItemNumbers = computeMainItemNumbers(estimate.items);
            const sttDisplay = item.isSubItem ? '-' : mainItemNumbers[index];

            if (estimate.templateType === 'PROJECT_BREAKDOWN') {
                const totalVatTu = (item.quantity || 0) * (item.unitPrice || 0);
                const totalNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
                rowData = [
                    sttDisplay,
                    fullTitle,
                    item.manufacture || item.product?.brand || '',
                    item.warranty || item.product?.warranty || '',
                    item.quantity || 0,
                    item.unit || item.product?.unit || '',
                    item.unitPrice || 0,
                    item.laborPrice || 0,
                    totalVatTu,
                    totalNhanCong
                ];
            } else if (estimate.templateType === 'DETAILED') {
                rowData = [
                    sttDisplay,
                    fullTitle,
                    item.warranty || (typeof item.product?.warrantyMonths === 'number' && item.product.warrantyMonths > 0 ? `${item.product.warrantyMonths} tháng` : ''),
                    item.manufacture || item.product?.brand || '',
                    item.quantity || 0,
                    item.unit || item.product?.unit || '',
                    item.unitPrice || 0,
                    taxDisplay,
                    item.totalPrice || 0
                ];
            } else if (estimate.templateType === 'WITH_IMAGES') {
                rowData = [
                    sttDisplay,
                    fullTitle,
                    item.origin || '',
                    item.warranty || item.product?.warranty || '',
                    item.quantity || 0,
                    item.unit || item.product?.unit || '',
                    item.unitPrice || 0,
                    taxDisplay,
                    item.totalPrice || 0
                ];
            } else {
                rowData = [
                    sttDisplay,
                    fullTitle,
                    item.quantity || 0,
                    item.unit || item.product?.unit || '',
                    item.unitPrice || 0,
                    taxDisplay,
                    item.totalPrice || 0
                ];
            }

            const row = ws.addRow(rowData);
            row.font = { size: 10, name: 'Arial', color: item.isSubItem ? { argb: 'FF475569' } : { argb: 'FF0F172A' } };
            row.alignment = { vertical: 'middle', wrapText: true };
            
            // Format numbers and cell alignments
            for (let i = 1; i <= colCount; i++) {
                const cell = row.getCell(i);
                cell.border = thinBorder;
            }

            if (estimate.templateType === 'PROJECT_BREAKDOWN') {
                row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(5).numFmt = '#,##0.##';
                row.getCell(7).numFmt = '#,##0';
                row.getCell(8).numFmt = '#,##0';
                row.getCell(9).numFmt = '#,##0';
                row.getCell(10).numFmt = '#,##0';
            } else if (estimate.templateType === 'DETAILED' || estimate.templateType === 'WITH_IMAGES') {
                row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(5).numFmt = '#,##0.##';
                row.getCell(7).numFmt = '#,##0';
                row.getCell(9).numFmt = '#,##0';
            } else {
                row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
                row.getCell(3).numFmt = '#,##0.##';
                row.getCell(5).numFmt = '#,##0';
                row.getCell(7).numFmt = '#,##0';
            }
        });

        // Summary Rows
        const addSummary = (label: string, value: number, bold: boolean = false) => {
            const r = ws.addRow([]);
            r.height = 24;
            ws.mergeCells(r.number, 1, r.number, colCount - 1);
            r.getCell(1).value = label;
            r.getCell(colCount).value = value;
            
            const labelCell = r.getCell(1);
            labelCell.alignment = { horizontal: 'right', vertical: 'middle' };
            labelCell.font = { bold: bold, size: bold ? 11 : 10, name: 'Arial', color: bold ? { argb: 'FF0F172A' } : { argb: 'FF334155' } };
            
            const valCell = r.getCell(colCount);
            valCell.numFmt = '#,##0';
            valCell.alignment = { horizontal: 'right', vertical: 'middle' };
            valCell.font = { bold: bold, size: bold ? 11 : 10, name: 'Arial', color: bold ? { argb: 'FF0F172A' } : { argb: 'FF334155' } };
            
            if (bold) {
                for (let i = 1; i <= colCount; i++) {
                    r.getCell(i).fill = {
                        type: 'pattern',
                        pattern: 'solid',
                        fgColor: { argb: 'FFF1F5F9' }
                    };
                }
            }
            
            for (let i = 1; i <= colCount; i++) {
                r.getCell(i).border = thinBorder;
            }
            return r;
        };

        if (estimate.templateType === 'PROJECT_BREAKDOWN') {
            let sumVatTu = 0;
            let sumNhanCong = 0;
            estimate.items?.forEach((i: any) => { 
                sumVatTu += (i.quantity || 0) * (i.unitPrice || 0); 
                sumNhanCong += (i.quantity || 0) * (i.laborPrice || 0); 
            });
            addSummary('Tổng Cộng Tiền Vật Tư:', sumVatTu);
            addSummary('Tổng Cộng Tiền Nhân Công:', sumNhanCong);
            addSummary('Tổng Cộng Trước Thuế:', sumVatTu + sumNhanCong);
            addSummary('Tiền Thuế (VAT):', estimate.taxAmount);
            addSummary('TỔNG CỘNG THANH TOÁN:', estimate.totalAmount, true);
        } else {
            addSummary('Tổng Tiền Trước Thuế:', estimate.subTotal);
            addSummary('Tiền Thuế (VAT):', estimate.taxAmount);
            addSummary('TỔNG CỘNG THANH TOÁN:', estimate.totalAmount, true);
        }

        ws.addRow([]);
        ws.addRow([]);

        // Payment Info Block
        const payHeaderRow = ws.addRow(['THÔNG TIN THANH TOÁN / CHUYỂN KHOẢN:']);
        ws.mergeCells(payHeaderRow.number, 1, payHeaderRow.number, colCount);
        payHeaderRow.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF0F172A' }, name: 'Arial' };
        payHeaderRow.height = 20;
        
        if (settings?.BANK_INFO_CONTENT) {
            settings.BANK_INFO_CONTENT.split('\n').forEach((line: string) => { 
                if (line.trim()) {
                    const r = ws.addRow([line.trim()]);
                    ws.mergeCells(r.number, 1, r.number, colCount);
                    r.getCell(1).font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
                    r.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                }
            });
        } else {
            const r = ws.addRow(['Vui lòng chuyển khoản theo thông tin hợp đồng hoặc liên hệ bộ phận kế toán để được hỗ trợ.']);
            ws.mergeCells(r.number, 1, r.number, colCount);
            r.getCell(1).font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial', italic: true };
        }

        ws.addRow([]);
        ws.addRow([]);

        // Signatures Block
        const sigRow = ws.addRow([]);
        sigRow.height = 22;
        const mid = Math.floor(colCount / 2);
        
        ws.mergeCells(sigRow.number, 1, sigRow.number, mid);
        const khCell = sigRow.getCell(1);
        khCell.value = 'XÁC NHẬN CỦA KHÁCH HÀNG';
        khCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        khCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        ws.mergeCells(sigRow.number, mid + 1, sigRow.number, colCount);
        const ctCell = sigRow.getCell(mid + 1);
        ctCell.value = 'ĐẠI DIỆN CÔNG TY';
        ctCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        ctCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        const subSigRow = ws.addRow([]);
        subSigRow.height = 18;
        ws.mergeCells(subSigRow.number, 1, subSigRow.number, mid);
        const subKh = subSigRow.getCell(1);
        subKh.value = '(Ký, ghi rõ họ tên)';
        subKh.font = { italic: true, size: 9, name: 'Arial', color: { argb: 'FF64748B' } };
        subKh.alignment = { horizontal: 'center', vertical: 'middle' };
        
        ws.mergeCells(subSigRow.number, mid + 1, subSigRow.number, colCount);
        const subCt = subSigRow.getCell(mid + 1);
        subCt.value = '(Ký, đóng dấu, ghi rõ họ tên)';
        subCt.font = { italic: true, size: 9, name: 'Arial', color: { argb: 'FF64748B' } };
        subCt.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // Empty space for signatures
        const spaceRow = ws.addRow([]);
        spaceRow.height = 40;

        const buffer = await wb.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), `Bao_Gia_${estimate.code}.xlsx`);
    };

    const handleStatusChange = async (newStatus: string) => {
        setActionModal({
            isOpen: true,
            title: 'Khẳng định thay đổi',
            message: `Xác nhận đổi trạng thái báo giá thành: ${newStatus}?`,
            action: async () => {
                const res = await updateSalesEstimateStatus(estimate.id, newStatus);
                if (res.success) {
                    setEstimate({ ...estimate, status: newStatus });
                    router.refresh();
                } else {
                    toast.error(res.error);
                }
            }
        });
    };

    const handleClone = async () => {
        setActionModal({
            isOpen: true,
            title: 'Khẳng định sao chép',
            message: `Hệ thống sẽ tạo ra một Báo Giá Nháp mới với toàn bộ dữ liệu từ báo giá này. Tiếp tục?`,
            action: async () => {
                const res = await cloneSalesEstimate(estimate.id);
                if (res.success && res.data) {
                    router.push('/sales/estimates/' + res.data.id);
                } else {
                    toast.error(res.error || 'Đã có lỗi xảy ra');
                }
            }
        });
    };

    const handleConfirmConvert = async () => {
        setIsConverting(true);
        const res = await convertEstimateToInvoice(estimate.id);
        if (res.success) {
            toast.success("Đã tạo Hóa Đơn thành công, đang chuyển hướng...");
            router.push('/sales/invoices');
        } else {
            toast.error(res.error);
            setIsConverting(false);
            setIsConvertModalOpen(false);
        }
    };

    const handleConfirmConvertOrder = async () => {
        setIsConvertingOrder(true);
        const res = await convertEstimateToOrder(estimate.id);
        if (res.success) {
            toast.success("Đã tạo Đơn Đặt Hàng thành công, đang chuyển hướng...");
            router.push('/sales/orders');
        } else {
            toast.error(res.error);
            setIsConvertingOrder(false);
            setIsConvertOrderModalOpen(false);
        }
    };

    const ESTIMATE_STEPS = [
        { key: 'DRAFT', label: 'Bản nháp' },
        { key: 'SENT', label: 'Đã gửi khách' },
        { key: 'ACCEPTED', label: 'Đã chốt' },
        { key: 'ORDERED', label: 'Lên Đơn (SO)' },
        { key: 'INVOICED', label: 'Lên Hóa đơn (SI)' }
    ];
    const currentStepIndex =
        estimate.status === 'INVOICED' ? 4 :
        estimate.status === 'ORDERED' ? 3 :
        estimate.status === 'ACCEPTED' ? 2 :
        estimate.status === 'SENT' ? 1 : 0;
    const isSpecialClosed = estimate.status === 'EXPIRED' || estimate.status === 'REJECTED';

    const validDaysDelta = estimate.validUntil
        ? Math.ceil((new Date(estimate.validUntil).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / (1000 * 3600 * 24))
        : null;
    const isExpiredDate = validDaysDelta !== null && validDaysDelta < 0 && !['ACCEPTED', 'ORDERED', 'INVOICED'].includes(estimate.status);

    const partnerName = estimate.customer?.name || estimate.lead?.company || estimate.lead?.contactName || estimate.lead?.name || 'Báo Giá Kinh Doanh';
    const partnerPhone = estimate.customer?.phone || estimate.lead?.phone || '';
    const partnerEmail = estimate.customer?.email || estimate.lead?.email || '';
    const partnerContact = estimate.customer?.contactName || estimate.lead?.contactName || '';
    const trackingCount = estimate.trackingEvents?.length || 0;
    const latestTrackingEvent = trackingCount > 0 ? estimate.trackingEvents[0] : null;
    const bankContentText = settings?.BANK_INFO_CONTENT || settings?.COMPANY_BANK_INFO || '';
    const companyBankQr = buildDocumentBankQr(settings, {
        memo: estimate.code,
        template: 'qr_only',
    });

    const templateLabel =
        estimate.templateType === 'DETAILED' ? 'Chi tiết (Bảo hành & Hãng SX)' :
        estimate.templateType === 'WITH_IMAGES' ? 'Có hình ảnh' :
        estimate.templateType === 'PROJECT_BREAKDOWN' ? 'Dự án (Vật tư + Nhân công)' :
        'Tiêu chuẩn';

    return (
        <div className="w-full space-y-3.5 font-sans">
            {/* ================= FULL-PAGE STICKY COMMAND HEADER ================= */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-2xs px-4 py-2.5 flex flex-col xl:flex-row justify-between xl:items-center gap-3">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <button
                        type="button"
                        onClick={() => router.push('/sales/estimates')}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        title="Quay lại danh sách báo giá"
                    >
                        <ArrowLeft size={15} />
                    </button>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[0.6875rem] font-bold tracking-wide text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 shrink-0 tabular-nums">
                                {estimate.code}
                            </span>
                            <h1 className="text-base font-extrabold tracking-tight text-slate-900 truncate m-0 leading-snug">
                                {partnerName}
                            </h1>
                            <StatusBadge status={estimate.status} />
                            {estimate.tags && <TagDisplay tagsString={estimate.tags} size="sm" />}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                            <span>Báo giá kinh doanh ERP</span>
                            <span className="text-slate-300">•</span>
                            <span>Ngày lập: <strong className="font-semibold text-slate-700 tabular-nums">{formatDate(estimate.date)}</strong></span>
                            {estimate.validUntil && (
                                <>
                                    <span className="text-slate-300">•</span>
                                    <span className={isExpiredDate ? 'text-rose-600 font-semibold' : ''}>
                                        Hiệu lực đến: <strong className="font-semibold tabular-nums">{formatDate(estimate.validUntil)}</strong>
                                        {isExpiredDate && ` (Hết hạn ${Math.abs(validDaysDelta!)} ngày)`}
                                        {!isExpiredDate && validDaysDelta !== null && validDaysDelta >= 0 && !['ORDERED', 'INVOICED', 'REJECTED'].includes(estimate.status) && (
                                            <span className="text-emerald-700 font-semibold"> ({validDaysDelta === 0 ? 'Hết hạn hôm nay' : `còn ${validDaysDelta} ngày`})</span>
                                        )}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Unified Enterprise Action Bar */}
                <div className="flex flex-wrap items-center gap-2 xl:justify-end shrink-0">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs divide-x divide-slate-200 overflow-hidden">
                        <button
                            type="button"
                            onClick={() => router.push(`/sales/estimates?edit=${estimate.id}`)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 h-8 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                            title="Chỉnh sửa báo giá"
                        >
                            <Edit2 size={13} className="text-slate-500" />
                            <span>Sửa</span>
                        </button>
                        <Link
                            href={`/print/sales/estimate/${estimate.id}`}
                            target="_blank"
                            className="inline-flex items-center justify-center gap-1.5 px-3 h-8 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap"
                            title="Mở bản in báo giá chuẩn A4 / Lưu PDF"
                        >
                            <Printer size={13} />
                            <span>In / PDF</span>
                        </Link>
                        <button
                            type="button"
                            onClick={handleCopyPublicLink}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 h-8 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                copied
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                            title="Sao chép link báo giá gửi khách hàng (có bảo mật & tracking)"
                        >
                            {copied ? <Check size={13} className="text-emerald-600" /> : <Link2 size={13} className="text-slate-500" />}
                            <span>{copied ? 'Đã chép' : 'Copy Link'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsEmailModalOpen(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 h-8 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                            title="Soạn và gửi email báo giá cho khách"
                        >
                            <Mail size={13} className="text-emerald-600" />
                            <span>Gửi Email</span>
                        </button>
                    </div>

                    {(estimate.status === 'DRAFT' || estimate.status === 'SENT' || estimate.status === 'ACCEPTED') && (
                        <ActionMenuDropdown
                            label="Chuyển đổi"
                            icon={<ArrowRightLeft size={13} />}
                            variant={estimate.status === 'ACCEPTED' ? 'primary' : 'soft'}
                            widthClass="w-60"
                            sections={[
                                {
                                    label: 'Chuyển đổi chứng từ',
                                    items: [
                                        {
                                            id: 'to-order',
                                            label: 'Lên Đơn Đặt Hàng (SO)',
                                            description: 'Tạo đơn đặt hàng từ các hạng mục báo giá',
                                            icon: <ShoppingCart size={14} className="text-indigo-600" />,
                                            onClick: () => setIsConvertOrderModalOpen(true),
                                        },
                                        {
                                            id: 'to-invoice',
                                            label: 'Lên Hóa Đơn Bán Hàng (SI)',
                                            description: 'Tạo hóa đơn & chuẩn bị xuất kho',
                                            icon: <Receipt size={14} className="text-amber-600" />,
                                            onClick: () => setIsConvertModalOpen(true),
                                        },
                                    ],
                                },
                            ]}
                        />
                    )}

                    {estimate.status === 'DRAFT' && (
                        <button
                            type="button"
                            onClick={() => handleStatusChange('SENT')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white border border-blue-600 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                        >
                            <CheckCircle2 size={14} />
                            <span>Ghi Nhận Đã Gửi</span>
                        </button>
                    )}
                    {estimate.status === 'SENT' && (
                        <button
                            type="button"
                            onClick={() => handleStatusChange('ACCEPTED')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 shadow-xs transition-all cursor-pointer whitespace-nowrap"
                        >
                            <CheckCircle2 size={14} />
                            <span>Khách Chốt</span>
                        </button>
                    )}

                    <ActionMenuDropdown
                        variant="icon"
                        title="Xuất file & thao tác khác"
                        widthClass="w-60"
                        sections={[
                            {
                                label: 'Xuất file',
                                items: [
                                    {
                                        id: 'excel',
                                        label: 'Xuất file Excel (.xlsx)',
                                        description: 'Tải bảng tính chi tiết báo giá',
                                        icon: <FileDown size={14} className="text-emerald-600" />,
                                        onClick: handleExportExcel,
                                    },
                                ],
                            },
                            {
                                label: 'Quản lý',
                                items: [
                                    {
                                        id: 'clone',
                                        label: 'Tạo bản sao mới',
                                        description: 'Nhân bản thành một báo giá nháp mới',
                                        icon: <Copy size={14} className="text-slate-500" />,
                                        onClick: handleClone,
                                    },
                                ],
                            },
                            ...(estimate.status === 'SENT'
                                ? [
                                      {
                                          label: 'Trạng thái',
                                          items: [
                                              {
                                                  id: 'reject',
                                                  label: 'Đánh dấu Khách Từ Chối',
                                                  icon: <XCircle size={14} />,
                                                  variant: 'danger' as const,
                                                  onClick: () => handleStatusChange('REJECTED'),
                                              },
                                          ],
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </div>
            </div>

            {/* ================= EXECUTIVE 5-STAGE PIPELINE & 4-METRIC OVERVIEW STRIP ================= */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    {!isSpecialClosed ? (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 flex-1">
                            {ESTIMATE_STEPS.map((step, idx) => {
                                const isDone = idx <= currentStepIndex;
                                const isCurrent = idx === currentStepIndex;
                                return (
                                    <div key={step.key} className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                                isDone
                                                    ? (idx >= 3 ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white')
                                                    : 'bg-slate-100 text-slate-400 border border-slate-200'
                                            }`}>
                                                {isDone ? <Check size={10} strokeWidth={3} /> : idx + 1}
                                            </span>
                                            <span className={`text-xs truncate ${isCurrent ? 'font-bold text-slate-900' : isDone ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>
                                                {step.label}
                                            </span>
                                        </div>
                                        <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                                            <div className={`h-full transition-all duration-300 ${isDone ? (idx >= 3 ? 'bg-indigo-600' : 'bg-emerald-500') : 'bg-transparent'}`} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 text-xs text-rose-700 font-semibold">
                            <AlertTriangle size={14} className="text-rose-600 shrink-0" />
                            <span>
                                Báo giá hiện đang ở trạng thái: <strong>{estimate.status === 'EXPIRED' ? 'Hết hạn hiệu lực' : 'Khách từ chối / Đã hủy'}</strong>
                            </span>
                        </div>
                    )}

                    {trackingCount > 0 && (
                        <button
                            type="button"
                            onClick={() => setActiveSecondaryTab('tracking')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-800 text-xs font-semibold transition-colors shrink-0 cursor-pointer tabular-nums"
                        >
                            <Eye size={13} className="text-violet-600" />
                            <span>Khách đã xem {trackingCount} lần</span>
                        </button>
                    )}
                </div>

                {/* 4 Uniform Full-Width Executive KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400 block">Tiền hàng chưa thuế</span>
                        <span className="text-base font-extrabold text-slate-800 tabular-nums mt-0.5 block">{formatMoney(estimate.subTotal || 0)}</span>
                    </div>
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400 block">Thuế GTGT (VAT)</span>
                        <span className="text-base font-extrabold text-slate-800 tabular-nums mt-0.5 block">{formatMoney(estimate.taxAmount || 0)}</span>
                    </div>
                    <div className="px-4 py-2.5 bg-emerald-50/40">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-emerald-700 block">Tổng giá trị báo giá</span>
                        <span className="text-base font-extrabold text-emerald-700 tabular-nums mt-0.5 block">{formatMoney(estimate.totalAmount || 0)}</span>
                    </div>
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400 block">Tương tác khách hàng</span>
                        <span className="text-sm font-bold text-slate-800 tabular-nums mt-0.5 block">
                            {trackingCount > 0 ? `${trackingCount} lượt mở xem` : 'Chưa mở xem'}
                        </span>
                    </div>
                </div>
            </div>

            {/* ================= FULL-PAGE 12-COLUMN WORKSPACE ================= */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT DOCUMENT SHEET (8/12 on lg, 9/12 on 2xl) */}
                <div className="lg:col-span-8 2xl:col-span-9 space-y-4">
                    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                        {/* Top Brand Bar */}
                        <div className="h-1 bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400" />

                        {/* 1. Official Document Letterhead & Partner Details */}
                        <div className="px-4 py-3.5 border-b border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                            {/* Partner Info (Left 7 cols) */}
                            <div className="md:col-span-7 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-400">
                                        {estimate.customerId ? 'Khách hàng nhận báo giá' : estimate.lead ? 'Khách hàng tiềm năng (Lead)' : 'Đối tác nhận báo giá'}
                                    </span>
                                    {estimate.customerId ? (
                                        <Link
                                            href={`/customers/${estimate.customerId}`}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                                        >
                                            <span>Hồ sơ 360°</span>
                                            <ArrowRight size={11} />
                                        </Link>
                                    ) : estimate.lead ? (
                                        <Link
                                            href={`/sales/leads/${estimate.lead.id}`}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                                        >
                                            <span>Xem cơ hội</span>
                                            <ArrowRight size={11} />
                                        </Link>
                                    ) : null}
                                </div>

                                <div>
                                    {estimate.customerId ? (
                                        <Link
                                            href={`/customers/${estimate.customerId}`}
                                            className="text-sm font-bold text-slate-900 hover:text-emerald-700 transition-colors leading-snug block"
                                        >
                                            {estimate.customer?.name || '—'}
                                        </Link>
                                    ) : estimate.lead ? (
                                        <Link
                                            href={`/sales/leads/${estimate.lead.id}`}
                                            className="text-sm font-bold text-slate-900 hover:text-emerald-700 transition-colors leading-snug flex items-center gap-1.5 flex-wrap"
                                        >
                                            <span className="text-[0.6875rem] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200 font-bold">LEAD</span>
                                            <span>{estimate.lead.company || estimate.lead.contactName || estimate.lead.name}</span>
                                        </Link>
                                    ) : (
                                        <span className="text-xs font-semibold text-slate-400 italic">Chưa liên kết khách hàng</span>
                                    )}

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500">
                                        {estimate.customer?.code && (
                                            <span>Mã KH: <strong className="font-semibold text-slate-700 tabular-nums">{estimate.customer.code}</strong></span>
                                        )}
                                        {estimate.customer?.taxCode && (
                                            <span>MST: <strong className="font-semibold text-slate-700 tabular-nums">{estimate.customer.taxCode}</strong></span>
                                        )}
                                        {estimate.lead?.code && (
                                            <span>Cơ hội: <strong className="font-semibold text-slate-700 tabular-nums">{estimate.lead.code}</strong></span>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-0.5 text-xs text-slate-600">
                                    {(partnerContact || partnerPhone) && (
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Phone size={12} className="text-slate-400 shrink-0" />
                                            <span className="truncate">
                                                {partnerContact ? `${partnerContact} • ` : ''}
                                                <strong className="font-semibold text-slate-700 tabular-nums">{partnerPhone || '—'}</strong>
                                            </span>
                                            {partnerPhone && (
                                                <ClickToCallButton phoneNumber={partnerPhone} size="xs" />
                                            )}
                                        </div>
                                    )}
                                    {partnerEmail && (
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Mail size={12} className="text-slate-400 shrink-0" />
                                            <span className="truncate text-slate-600" title={partnerEmail}>
                                                {partnerEmail}
                                            </span>
                                        </div>
                                    )}
                                    {estimate.customer?.address && (
                                        <div className="sm:col-span-2 flex items-start gap-1.5 text-slate-600">
                                            <MapPin size={12} className="text-slate-400 shrink-0 mt-0.5" />
                                            <span className="leading-snug">{estimate.customer.address}</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Document Meta & Company Logo (Right 5 cols) */}
                            <div className="md:col-span-5 md:border-l md:border-slate-100 md:pl-4 space-y-1.5">
                                {settings?.COMPANY_LOGO && (
                                    <div className="flex md:justify-end">
                                        <img
                                            src={settings.COMPANY_LOGO}
                                            alt={settings?.COMPANY_NAME || 'Logo'}
                                            className="h-6 max-w-[130px] object-contain"
                                        />
                                    </div>
                                )}
                                <div className="divide-y divide-slate-100 text-xs">
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Số báo giá</span>
                                        <span className="font-bold text-emerald-700 tabular-nums">{estimate.code}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Ngày báo giá</span>
                                        <span className="font-semibold text-slate-700 tabular-nums">{formatDate(estimate.date)}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Hiệu lực đến</span>
                                        <span className={`font-semibold tabular-nums ${isExpiredDate ? 'text-rose-600' : 'text-slate-700'}`}>
                                            {estimate.validUntil ? formatDate(estimate.validUntil) : '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Người báo giá</span>
                                        <span className="font-semibold text-slate-700 truncate max-w-[180px]">
                                            {estimate.salesperson?.name || estimate.creator?.name || '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Mẫu hiển thị</span>
                                        <span className="font-semibold text-slate-700">{templateLabel}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 2. Balanced Compact Line Items Table */}
                        <div className="px-4 py-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-bold text-slate-900 m-0">
                                        Chi tiết Hạng mục Báo giá
                                    </h2>
                                    <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-slate-100 text-slate-600 tabular-nums">
                                        {estimate.items?.length || 0} dòng
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 text-[0.6875rem]">
                                    {isSavingOrder ? (
                                        <span className="inline-flex items-center gap-1.5 text-indigo-600 font-semibold">
                                            <Loader2 size={11} className="animate-spin" /> Đang lưu thứ tự...
                                        </span>
                                    ) : reorderSuccessToast ? (
                                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                                            <CheckCircle2 size={11} /> Đã cập nhật vị trí
                                        </span>
                                    ) : (
                                        <span className="text-slate-400 hidden sm:inline">Kéo thả ⋮⋮ để sắp xếp dòng</span>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto w-full rounded-lg border border-slate-200">
                                {estimate.templateType === 'WITH_IMAGES' ? (
                                    <table className="w-full min-w-[900px] text-left border-collapse bg-white text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[0.6875rem] font-bold uppercase tracking-wider">
                                                <th className="py-2 px-2 text-center w-[56px]">STT</th>
                                                <th className="py-2 px-2 text-center w-[48px]">Ảnh</th>
                                                <th className="py-2 px-3">Tên Sản Phẩm / Dịch Vụ</th>
                                                <th className="py-2 px-2.5 text-center w-[88px]">Xuất Xứ</th>
                                                <th className="py-2 px-2.5 text-center w-[88px]">Bảo Hành</th>
                                                <th className="py-2 px-2.5 text-center w-[80px]">SL</th>
                                                <th className="py-2 px-3 text-right w-[112px]">Đơn Giá</th>
                                                <th className="py-2 px-2 text-center w-[68px]">VAT</th>
                                                <th className="py-2 px-3 text-right w-[118px]">Thành Tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {estimate.items?.length === 0 ? (
                                                <tr><td colSpan={9} className="text-center py-6 text-xs text-slate-400">Chưa có sản phẩm nào.</td></tr>
                                            ) : (
                                                estimate.items?.map((item: any, i: number) => {
                                                    const isDragging = draggedItemIndex === i;
                                                    const isDragOver = dragOverItemIndex === i && draggedItemIndex !== i;
                                                    const rowPy = item.isSubItem ? 'py-1.5' : 'py-2';
                                                    return (
                                                        <tr
                                                            key={item.id || i}
                                                            draggable
                                                            onDragStart={(e) => handleItemDragStart(e, i)}
                                                            onDragOver={(e) => handleItemDragOver(e, i)}
                                                            onDrop={(e) => handleItemDrop(e, i)}
                                                            onDragEnd={handleItemDragEnd}
                                                            className={`transition-colors group ${item.isSubItem ? 'bg-slate-50/40' : 'bg-white'} ${
                                                                isDragging ? 'opacity-40 bg-emerald-50/50' : 'hover:bg-slate-50/80'
                                                            } ${isDragOver ? 'border-t-2 border-t-emerald-500 bg-emerald-50/40' : ''}`}
                                                        >
                                                            <td className={`${rowPy} px-1.5 text-center align-top`}>
                                                                <div className="inline-flex items-center justify-center gap-0.5">
                                                                    <button type="button" title="Kéo để đổi vị trí" className="cursor-grab active:cursor-grabbing p-0.5 text-slate-300 group-hover:text-emerald-600 rounded leading-none">
                                                                        <GripVertical size={12} />
                                                                    </button>
                                                                    <span className="text-xs font-medium text-slate-400 min-w-[14px] text-center tabular-nums">{item.isSubItem ? '—' : computeMainItemNumbers(estimate.items)[i]}</span>
                                                                    <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity -my-1">
                                                                        <button type="button" disabled={i === 0} onClick={() => moveItem(i, 'up')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển lên"><ChevronUp size={9} /></button>
                                                                        <button type="button" disabled={i === estimate.items.length - 1} onClick={() => moveItem(i, 'down')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển xuống"><ChevronDown size={9} /></button>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className={`${rowPy} px-2 text-center align-top`}>
                                                                {item.imageUrl ? (
                                                                    <img src={item.imageUrl} alt="img" className="w-7 h-7 object-contain rounded border border-slate-200 mx-auto bg-white p-0.5" />
                                                                ) : (
                                                                    <span className="text-slate-300">—</span>
                                                                )}
                                                            </td>
                                                            <td className={`${rowPy} px-3 align-top ${item.isSubItem ? 'pl-7' : ''}`}>
                                                                <div className="flex items-start gap-1.5">
                                                                    {item.isSubItem && <CornerDownRight size={12} className="text-slate-400 shrink-0 mt-0.5" />}
                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                                                            <span className={`leading-snug ${item.isSubItem ? 'font-medium text-slate-600' : 'font-semibold text-slate-800'}`}>
                                                                                {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                            </span>
                                                                            {(item.product?.sku || item.manufacture) && (
                                                                                <span className="text-[0.6875rem] font-normal text-slate-400 tabular-nums">
                                                                                    {[item.product?.sku, item.manufacture].filter(Boolean).join(' • ')}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        {item.description && (
                                                                            <div className="text-[0.6875rem] text-slate-400 mt-0.5 whitespace-pre-wrap leading-snug">{item.description}</div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.origin || '—'}</td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.warranty || '—'}</td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top font-semibold text-slate-800 whitespace-nowrap tabular-nums`}>
                                                                {item.quantity} <span className="text-[0.6875rem] font-normal text-slate-500">{item.unit || item.product?.unit || ''}</span>
                                                            </td>
                                                            <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.unitPrice ? 'text-slate-400' : 'text-slate-700'}`}>{formatMoney(item.unitPrice)}</td>
                                                            <td className={`${rowPy} px-2 text-center align-top`}><TaxBadge rate={item.taxRate} className="!text-[0.6875rem] !px-1.5 !py-px" /></td>
                                                            <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.totalPrice ? 'text-slate-400 font-normal' : 'font-bold text-slate-900'}`}>{formatMoney(item.totalPrice)}</td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                ) : estimate.templateType === 'PROJECT_BREAKDOWN' ? (
                                    <table className="w-full min-w-[980px] text-left border-collapse bg-white text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[0.6875rem] font-bold uppercase tracking-wider">
                                                <th className="py-2 px-2 text-center w-[56px]">STT</th>
                                                <th className="py-2 px-2 text-center w-[48px]">Ảnh</th>
                                                <th className="py-2 px-3">Tên Sản Phẩm / Dịch Vụ</th>
                                                <th className="py-2 px-2.5 text-center w-[88px]">Hãng SX</th>
                                                <th className="py-2 px-2.5 text-center w-[88px]">Bảo Hành</th>
                                                <th className="py-2 px-2.5 text-center w-[80px]">SL</th>
                                                <th className="py-2 px-2.5 text-right w-[108px]">ĐG Vật Tư</th>
                                                <th className="py-2 px-2.5 text-right w-[108px]">ĐG N.Công</th>
                                                <th className="py-2 px-3 text-right w-[116px]">Tiền Vật Tư</th>
                                                <th className="py-2 px-3 text-right w-[116px]">Tiền N.Công</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {estimate.items?.length === 0 ? (
                                                <tr><td colSpan={10} className="text-center py-6 text-xs text-slate-400">Chưa có sản phẩm nào.</td></tr>
                                            ) : (
                                                estimate.items?.map((item: any, i: number) => {
                                                    const tienVatTu = (item.quantity || 0) * (item.unitPrice || 0);
                                                    const tienNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
                                                    const isDragging = draggedItemIndex === i;
                                                    const isDragOver = dragOverItemIndex === i && draggedItemIndex !== i;
                                                    const rowPy = item.isSubItem ? 'py-1.5' : 'py-2';
                                                    return (
                                                        <tr
                                                            key={item.id || i}
                                                            draggable
                                                            onDragStart={(e) => handleItemDragStart(e, i)}
                                                            onDragOver={(e) => handleItemDragOver(e, i)}
                                                            onDrop={(e) => handleItemDrop(e, i)}
                                                            onDragEnd={handleItemDragEnd}
                                                            className={`transition-colors group ${item.isSubItem ? 'bg-slate-50/40' : 'bg-white'} ${
                                                                isDragging ? 'opacity-40 bg-emerald-50/50' : 'hover:bg-slate-50/80'
                                                            } ${isDragOver ? 'border-t-2 border-t-emerald-500 bg-emerald-50/40' : ''}`}
                                                        >
                                                            <td className={`${rowPy} px-1.5 text-center align-top`}>
                                                                <div className="inline-flex items-center justify-center gap-0.5">
                                                                    <button type="button" title="Kéo để đổi vị trí" className="cursor-grab active:cursor-grabbing p-0.5 text-slate-300 group-hover:text-emerald-600 rounded leading-none">
                                                                        <GripVertical size={12} />
                                                                    </button>
                                                                    <span className="text-xs font-medium text-slate-400 min-w-[14px] text-center tabular-nums">{item.isSubItem ? '—' : computeMainItemNumbers(estimate.items)[i]}</span>
                                                                    <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity -my-1">
                                                                        <button type="button" disabled={i === 0} onClick={() => moveItem(i, 'up')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển lên"><ChevronUp size={9} /></button>
                                                                        <button type="button" disabled={i === estimate.items.length - 1} onClick={() => moveItem(i, 'down')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển xuống"><ChevronDown size={9} /></button>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className={`${rowPy} px-2 text-center align-top`}>
                                                                {item.imageUrl ? (
                                                                    <img src={item.imageUrl} alt="img" className="w-7 h-7 object-contain rounded border border-slate-200 mx-auto bg-white p-0.5" />
                                                                ) : (
                                                                    <span className="text-slate-300">—</span>
                                                                )}
                                                            </td>
                                                            <td className={`${rowPy} px-3 align-top ${item.isSubItem ? 'pl-7' : ''}`}>
                                                                <div className="flex items-start gap-1.5">
                                                                    {item.isSubItem && <CornerDownRight size={12} className="text-slate-400 shrink-0 mt-0.5" />}
                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                                                            <span className={`leading-snug ${item.isSubItem ? 'font-medium text-slate-600' : 'font-semibold text-slate-800'}`}>
                                                                                {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                            </span>
                                                                            {item.product?.sku && (
                                                                                <span className="text-[0.6875rem] font-normal text-slate-400 tabular-nums">{item.product.sku}</span>
                                                                            )}
                                                                        </div>
                                                                        {item.description && <div className="text-[0.6875rem] text-slate-400 mt-0.5 whitespace-pre-wrap leading-snug">{item.description}</div>}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.manufacture || '—'}</td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.warranty || '—'}</td>
                                                            <td className={`${rowPy} px-2.5 text-center align-top font-semibold text-slate-800 whitespace-nowrap tabular-nums`}>
                                                                {item.quantity} <span className="text-[0.6875rem] font-normal text-slate-500">{item.unit || item.product?.unit || ''}</span>
                                                            </td>
                                                            <td className={`${rowPy} px-2.5 text-right align-top text-slate-700 whitespace-nowrap tabular-nums`}>{formatMoney(item.unitPrice)}</td>
                                                            <td className={`${rowPy} px-2.5 text-right align-top text-slate-700 whitespace-nowrap tabular-nums`}>{formatMoney(item.laborPrice || 0)}</td>
                                                            <td className={`${rowPy} px-3 text-right align-top font-bold text-slate-900 whitespace-nowrap tabular-nums`}>{formatMoney(tienVatTu)}</td>
                                                            <td className={`${rowPy} px-3 text-right align-top font-bold text-slate-900 whitespace-nowrap tabular-nums`}>{formatMoney(tienNhanCong)}</td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                ) : (
                                    <table className="w-full text-left border-collapse bg-white text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[0.6875rem] font-bold uppercase tracking-wider">
                                                <th className="py-2 px-2 text-center w-[56px]">STT</th>
                                                <th className="py-2 px-3">Tên Sản Phẩm / Dịch Vụ</th>
                                                {estimate.templateType === 'DETAILED' && (
                                                    <>
                                                        <th className="py-2 px-2.5 text-center w-[96px]">Bảo Hành</th>
                                                        <th className="py-2 px-2.5 text-center w-[104px]">Hãng SX</th>
                                                    </>
                                                )}
                                                <th className="py-2 px-2.5 text-center w-[86px]">Số Lượng</th>
                                                <th className="py-2 px-3 text-right w-[116px]">Đơn Giá</th>
                                                <th className="py-2 px-2 text-center w-[72px]">Thuế VAT</th>
                                                <th className="py-2 px-3 text-right w-[124px]">Thành Tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {estimate.items?.length === 0 ? (
                                                <tr><td colSpan={estimate.templateType === 'DETAILED' ? 8 : 6} className="text-center py-6 text-xs text-slate-400">Chưa có sản phẩm nào.</td></tr>
                                            ) : (
                                                estimate.items?.map((item: any, i: number) => {
                                                    const isDragging = draggedItemIndex === i;
                                                    const isDragOver = dragOverItemIndex === i && draggedItemIndex !== i;
                                                    const rowPy = item.isSubItem ? 'py-1.5' : 'py-2';
                                                    return (
                                                        <tr
                                                            key={item.id || i}
                                                            draggable
                                                            onDragStart={(e) => handleItemDragStart(e, i)}
                                                            onDragOver={(e) => handleItemDragOver(e, i)}
                                                            onDrop={(e) => handleItemDrop(e, i)}
                                                            onDragEnd={handleItemDragEnd}
                                                            className={`transition-colors group ${item.isSubItem ? 'bg-slate-50/40' : 'bg-white'} ${
                                                                isDragging ? 'opacity-40 bg-emerald-50/50' : 'hover:bg-slate-50/80'
                                                            } ${isDragOver ? 'border-t-2 border-t-emerald-500 bg-emerald-50/40' : ''}`}
                                                        >
                                                            <td className={`${rowPy} px-1.5 text-center align-top`}>
                                                                <div className="inline-flex items-center justify-center gap-0.5">
                                                                    <button type="button" title="Kéo để đổi vị trí" className="cursor-grab active:cursor-grabbing p-0.5 text-slate-300 group-hover:text-emerald-600 rounded leading-none">
                                                                        <GripVertical size={12} />
                                                                    </button>
                                                                    <span className="text-xs font-medium text-slate-400 min-w-[14px] text-center tabular-nums">{item.isSubItem ? '—' : computeMainItemNumbers(estimate.items)[i]}</span>
                                                                    <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity -my-1">
                                                                        <button type="button" disabled={i === 0} onClick={() => moveItem(i, 'up')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển lên"><ChevronUp size={9} /></button>
                                                                        <button type="button" disabled={i === estimate.items.length - 1} onClick={() => moveItem(i, 'down')} className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none" title="Di chuyển xuống"><ChevronDown size={9} /></button>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className={`${rowPy} px-3 align-top ${item.isSubItem ? 'pl-7' : ''}`}>
                                                                <div className="flex items-start gap-1.5">
                                                                    {item.isSubItem && <CornerDownRight size={12} className="text-slate-400 shrink-0 mt-0.5" />}
                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                                                            <span className={`leading-snug ${item.isSubItem ? 'font-medium text-slate-600' : 'font-semibold text-slate-800'}`}>
                                                                                {item.customName || item.product?.name || 'Sản phẩm tự do'}
                                                                            </span>
                                                                            {item.product?.sku && (
                                                                                <span className="text-[0.6875rem] font-normal text-slate-400 tabular-nums">{item.product.sku}</span>
                                                                            )}
                                                                        </div>
                                                                        {item.description && <div className="text-[0.6875rem] text-slate-400 mt-0.5 whitespace-pre-wrap leading-snug">{item.description}</div>}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            {estimate.templateType === 'DETAILED' && (
                                                                <>
                                                                    <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.warranty || ''}</td>
                                                                    <td className={`${rowPy} px-2.5 text-center align-top text-slate-600`}>{item.manufacture || ''}</td>
                                                                </>
                                                            )}
                                                            <td className={`${rowPy} px-2.5 text-center align-top font-semibold text-slate-800 whitespace-nowrap tabular-nums`}>
                                                                {item.quantity} <span className="text-[0.6875rem] font-normal text-slate-500">{item.unit || item.product?.unit || ''}</span>
                                                            </td>
                                                            <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.unitPrice ? 'text-slate-400' : 'text-slate-700'}`}>{formatMoney(item.unitPrice)}</td>
                                                            <td className={`${rowPy} px-2 text-center align-top`}><TaxBadge rate={item.taxRate} className="!text-[0.6875rem] !px-1.5 !py-px" /></td>
                                                            <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.totalPrice ? 'text-slate-400 font-normal' : 'font-bold text-slate-900'}`}>{formatMoney(item.totalPrice)}</td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                )}
                            </div>

                                    {/* 3. Integrated Document Footer: Notes & Bank (Left) + Totals (Right) */}
                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1 items-start">
                                        <div className="md:col-span-7 space-y-2.5">
                                            {estimate.notes && (
                                                <div className="p-3 rounded-lg bg-amber-50/50 border-l-3 border-l-amber-400 border border-amber-200/70 space-y-1">
                                                    <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-800 block">
                                                        Ghi chú báo giá
                                                    </span>
                                                    <div className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">{estimate.notes}</div>
                                                </div>
                                            )}

                                            {(bankContentText || companyBankQr) && (
                                                <div className="p-3 rounded-lg bg-slate-50/90 border border-slate-200/80 space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                                                            <Building size={12} className="text-sky-600" />
                                                            Thông tin thanh toán và chuyển khoản
                                                        </span>
                                                        {(bankContentText || companyBankQr?.accountNumber) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const copyStr =
                                                                        bankContentText ||
                                                                        `Ngân hàng: ${companyBankQr?.bankName || ''}\nSTK: ${companyBankQr?.accountNumber || ''}${companyBankQr?.accountName ? `\nCTK: ${companyBankQr.accountName}` : ''}`;
                                                                    navigator.clipboard.writeText(copyStr);
                                                                    toast.success('Đã sao chép thông tin thanh toán');
                                                                }}
                                                                className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-sky-700 hover:underline cursor-pointer"
                                                            >
                                                                <Copy size={11} /> Sao chép
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                                        <div className="flex-1 min-w-0 text-xs text-slate-600 whitespace-pre-wrap leading-relaxed tabular-nums">
                                                            {bankContentText ? (
                                                                bankContentText
                                                            ) : companyBankQr ? (
                                                                <div className="space-y-0.5">
                                                                    <div>Ngân hàng: <strong className="text-slate-800">{companyBankQr.bankName}</strong></div>
                                                                    <div>Số tài khoản: <strong className="font-mono text-slate-800">{companyBankQr.accountNumber}</strong></div>
                                                                    {companyBankQr.accountName && (
                                                                        <div>Chủ tài khoản: <strong className="text-slate-800">{companyBankQr.accountName}</strong></div>
                                                                    )}
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                        {companyBankQr?.qrUrl && (
                                                            <div className="shrink-0 flex flex-col items-center p-2 rounded-lg bg-white border border-slate-200 shadow-2xs">
                                                                <img
                                                                    src={companyBankQr.qrUrl}
                                                                    alt="QR thanh toán"
                                                                    className="w-24 h-24 object-contain"
                                                                />
                                                                <span className="mt-1 text-[10px] font-bold text-emerald-700">
                                                                    Quét QR thanh toán
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="md:col-span-5 flex md:justify-end">
                                            {estimate.templateType === 'PROJECT_BREAKDOWN' ? (() => {
                                                let sumVatTu = 0;
                                                let sumNhanCong = 0;
                                                estimate.items?.forEach((item: any) => {
                                                    sumVatTu += (item.quantity || 0) * (item.unitPrice || 0);
                                                    sumNhanCong += (item.quantity || 0) * (item.laborPrice || 0);
                                                });
                                                return (
                                                    <div className="w-full md:max-w-[300px] bg-slate-50/80 rounded-lg p-3.5 border border-slate-200/90 space-y-1.5 text-xs">
                                                        <div className="flex justify-between text-slate-500">
                                                            <span>Tổng tiền vật tư</span>
                                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(sumVatTu)}</span>
                                                        </div>
                                                        <div className="flex justify-between text-slate-500">
                                                            <span>Tổng tiền nhân công</span>
                                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(sumNhanCong)}</span>
                                                        </div>
                                                        <div className="flex justify-between text-slate-500">
                                                            <span>Tổng tiền trước thuế</span>
                                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(sumVatTu + sumNhanCong)}</span>
                                                        </div>
                                                        <div className="flex justify-between text-slate-500">
                                                            <span>Thuế GTGT (VAT)</span>
                                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(estimate.taxAmount || 0)}</span>
                                                        </div>
                                                        <div className="pt-2 mt-1 border-t border-slate-200 flex justify-between items-center">
                                                            <span className="text-[0.6875rem] font-bold text-slate-900 uppercase tracking-wider">Tổng Báo Giá</span>
                                                            <span className="text-base font-extrabold text-emerald-700 tabular-nums">{formatMoney(estimate.totalAmount)}</span>
                                                        </div>
                                                    </div>
                                                );
                                            })() : (
                                                <div className="w-full md:max-w-[300px] bg-slate-50/80 rounded-lg p-3.5 border border-slate-200/90 space-y-1.5 text-xs">
                                                    <div className="flex justify-between text-slate-500">
                                                        <span>Tiền hàng (chưa thuế)</span>
                                                        <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(estimate.subTotal || 0)}</span>
                                                    </div>
                                                    <div className="flex justify-between text-slate-500">
                                                        <span>Thuế GTGT (VAT)</span>
                                                        <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(estimate.taxAmount || 0)}</span>
                                                    </div>
                                                    <div className="pt-2 mt-1 border-t border-slate-200 flex justify-between items-center">
                                                        <span className="text-[0.6875rem] font-bold text-slate-900 uppercase tracking-wider">Tổng Báo Giá</span>
                                                        <span className="text-base font-extrabold text-emerald-700 tabular-nums">{formatMoney(estimate.totalAmount)}</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                        </div>

                        {/* 4. Compact Collapsible Signature Strip Inside Sheet */}
                        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                                        <PenTool size={12} className="text-emerald-600" />
                                        Chữ ký điện tử:
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${
                                        estimate.customerSignature ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'
                                    }`}>
                                        Khách hàng: {estimate.customerSignature ? 'Đã ký' : 'Chờ ký'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${
                                        estimate.companySignature ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'
                                    }`}>
                                        Công ty: {estimate.companySignature ? 'Đã ký' : 'Chưa ký'}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowSignatures((prev) => !prev)}
                                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                                >
                                    <span>{showSignatures ? 'Thu gọn chữ ký' : 'Mở khung ký xác nhận'}</span>
                                    {showSignatures ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                </button>
                            </div>

                            {showSignatures && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 mt-3.5 border-t border-slate-200/70">
                                    <DocumentSignatureBlock
                                        entityType="SALES_ESTIMATE"
                                        entityId={estimate.id}
                                        role="CUSTOMER"
                                        title="ĐẠI DIỆN KHÁCH HÀNG"
                                        subtitle="(Khách hàng ký qua link public)"
                                        canSign={false}
                                        initialSignature={estimate.customerSignature}
                                        initialSignedAt={estimate.customerSignedAt}
                                        metadata={{
                                            ip: estimate.customerSignIP,
                                            device: estimate.customerSignDevice,
                                            location: estimate.customerSignLocation
                                        }}
                                    />
                                    <DocumentSignatureBlock
                                        entityType="SALES_ESTIMATE"
                                        entityId={estimate.id}
                                        role="COMPANY"
                                        title="NGƯỜI LẬP BÁO GIÁ"
                                        subtitle="(Ký xác nhận nội bộ)"
                                        canSign={true}
                                        initialSignature={estimate.companySignature}
                                        initialSignedAt={estimate.companySignedAt}
                                        signerName={estimate.creator?.name}
                                        companySignerId={session?.user?.id}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Secondary Audit Tabs Card: Tracking, Email Logs & Managers */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                        <div className="flex border-b border-slate-200 bg-slate-50/70 px-4 pt-2 gap-1.5 overflow-x-auto whitespace-nowrap hide-scrollbar">
                            <button
                                type="button"
                                onClick={() => setActiveSecondaryTab('tracking')}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                                    activeSecondaryTab === 'tracking'
                                        ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg'
                                        : 'border-transparent text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                <Eye size={13} />
                                <span>Lịch sử khách xem</span>
                                <span className={`px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold tabular-nums ${
                                    activeSecondaryTab === 'tracking' ? 'bg-violet-100 text-violet-800' : 'bg-slate-200/80 text-slate-700'
                                }`}>
                                    {trackingCount}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSecondaryTab('emailLogs')}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                                    activeSecondaryTab === 'emailLogs'
                                        ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg'
                                        : 'border-transparent text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                <Mail size={13} />
                                <span>Lịch sử gửi Email</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-slate-200/80 text-slate-700 tabular-nums">
                                    {estimate.emailLogs?.length || 0}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSecondaryTab('managers')}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                                    activeSecondaryTab === 'managers'
                                        ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg'
                                        : 'border-transparent text-slate-500 hover:text-slate-900'
                                }`}
                            >
                                <UserCheck size={13} />
                                <span>Người phụ trách</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-slate-200/80 text-slate-700 tabular-nums">
                                    {estimate.managers?.length || 0}
                                </span>
                            </button>
                        </div>
                        <div className="p-4">
                            {activeSecondaryTab === 'tracking' && <DocumentTrackingTable events={estimate.trackingEvents || []} />}
                            {activeSecondaryTab === 'emailLogs' && <EmailLogTable emailLogs={estimate.emailLogs || []} />}
                            {activeSecondaryTab === 'managers' && (
                                <DocumentManagersPanel
                                    documentId={estimate.id}
                                    managers={estimate.managers || []}
                                    users={users || []}
                                    currentUserRole={session?.user?.role || 'USER'}
                                    onAssign={assignSalesEstimateManagers}
                                    onRemove={removeSalesEstimateManager}
                                />
                            )}
                        </div>
                    </div>
                </div>

                {/* ================= RIGHT OPERATIONS RAIL (4/12 on lg, 3/12 on 2xl) ================= */}
                <div className="lg:col-span-4 2xl:col-span-3 lg:sticky lg:top-20 space-y-3.5">
                    {/* Signature Emerald Executive Summary Card */}
                    <div className="relative rounded-xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white shadow-md shadow-emerald-950/15 ring-1 ring-inset ring-white/15 overflow-hidden">
                        {/* Subtle ambient top-right highlight */}
                        <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl" />

                        <div className="relative p-3.5 space-y-2.5">
                            {/* Compact Header */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <div className="w-5 h-5 rounded-md bg-white/15 border border-white/15 flex items-center justify-center shrink-0">
                                        <FileText size={11} className="text-emerald-100" />
                                    </div>
                                    <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-emerald-100">
                                        Tổng quan báo giá
                                    </span>
                                </div>
                                {estimate.validUntil && !['ORDERED', 'INVOICED', 'REJECTED'].includes(estimate.status) && validDaysDelta !== null && (
                                    <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold tabular-nums border ${
                                        isExpiredDate
                                            ? 'bg-rose-500/25 text-rose-100 border-rose-300/30'
                                            : 'bg-white/15 text-emerald-50 border-white/20'
                                    }`}>
                                        {isExpiredDate ? `Hết hạn ${Math.abs(validDaysDelta)}d` : validDaysDelta === 0 ? 'Hôm nay' : `Còn ${validDaysDelta} ngày`}
                                    </span>
                                )}
                            </div>

                            {/* Primary Value + Inline Tax Breakdown */}
                            <div>
                                <span className="text-[0.6875rem] font-medium text-emerald-100/75 block">Tổng giá trị đề xuất</span>
                                <div className="text-lg font-extrabold tracking-tight text-white mt-0.5 tabular-nums">
                                    {formatMoney(estimate.totalAmount)}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-emerald-100/80 mt-0.5 tabular-nums flex-wrap">
                                    <span>Chưa thuế: <strong className="font-semibold text-white">{formatMoney(estimate.subTotal || 0)}</strong></span>
                                    <span className="text-emerald-300/50">•</span>
                                    <span>VAT: <strong className="font-semibold text-emerald-200">{formatMoney(estimate.taxAmount || 0)}</strong></span>
                                </div>
                            </div>

                            {/* Compact 1-line Tracking Strip */}
                            <div className="px-2.5 py-1.5 rounded-lg bg-black/15 border border-white/10 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white tabular-nums">
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${trackingCount > 0 ? 'bg-emerald-300' : 'bg-white/40'}`} />
                                        <span className="truncate">
                                            {trackingCount > 0 ? `Khách đã xem ${trackingCount} lần` : 'Khách chưa mở xem link'}
                                        </span>
                                    </div>
                                    {latestTrackingEvent?.createdAt && (
                                        <div className="text-[0.6875rem] text-emerald-100/70 mt-0.5 pl-3 tabular-nums">
                                            {formatDateTime(latestTrackingEvent.createdAt)}
                                        </div>
                                    )}
                                </div>
                                {trackingCount > 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => setActiveSecondaryTab('tracking')}
                                        className="text-xs font-semibold text-emerald-200 hover:text-white hover:underline shrink-0 cursor-pointer"
                                    >
                                        Xem
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleCopyPublicLink}
                                        className="text-xs font-semibold text-emerald-200 hover:text-white hover:underline shrink-0 cursor-pointer"
                                    >
                                        {copied ? 'Đã chép' : 'Copy link'}
                                    </button>
                                )}
                            </div>

                            {/* Sleek Action Buttons */}
                            <div className="flex items-center gap-2 pt-0.5">
                                {(estimate.status === 'DRAFT' || estimate.status === 'SENT' || estimate.status === 'ACCEPTED') ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => setIsConvertOrderModalOpen(true)}
                                            className="flex-1 h-8 px-2.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-colors border border-white/20 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                                        >
                                            <ShoppingCart size={13} className="text-emerald-200" />
                                            <span>Lên Đơn (SO)</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setIsConvertModalOpen(true)}
                                            className="flex-1 h-8 px-2.5 bg-white hover:bg-emerald-50 text-emerald-900 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs"
                                        >
                                            <Receipt size={13} className="text-emerald-700" />
                                            <span>Lên Hóa Đơn</span>
                                        </button>
                                    </>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleClone}
                                        className="w-full h-8 px-2.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-semibold transition-colors border border-white/20 cursor-pointer inline-flex items-center justify-center gap-1.5"
                                    >
                                        <Copy size={13} className="text-emerald-200" />
                                        <span>Tạo bản sao báo giá mới</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Unified Tabbed Operations Workspace */}
                    <div className="space-y-3">
                        <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 grid grid-cols-3 gap-1">
                            {[
                                { id: 'tasks', label: 'Công việc', count: estimate.tasks?.length || 0, icon: CheckSquare },
                                { id: 'notes', label: 'Ghi chú', count: estimate.estimateNotes?.length || 0, icon: MessageSquare },
                                { id: 'history', label: 'Lịch sử', count: estimate.activityLogs?.length || 0, icon: History },
                            ].map((tab) => {
                                const IconComp = tab.icon;
                                const isActive = activeRailTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveRailTab(tab.id as any)}
                                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            isActive
                                                ? 'bg-white text-emerald-700 shadow-2xs border border-slate-200/80'
                                                : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        <IconComp size={13} />
                                        <span>{tab.label}</span>
                                        <span className={`text-xs font-semibold tabular-nums ${isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {activeRailTab === 'tasks' && (
                            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                                <TaskPanel
                                    initialTasks={estimate.tasks || []}
                                    users={users || []}
                                    entityType="SALES_ESTIMATE"
                                    entityId={estimate.id}
                                />
                            </div>
                        )}

                        {activeRailTab === 'notes' && (
                            <SalesEstimateNotes
                                estimateId={estimate.id}
                                notes={estimate.estimateNotes || []}
                                currentUserId={session?.user?.id || ''}
                                currentUserRole={session?.user?.role || ''}
                            />
                        )}

                        {activeRailTab === 'history' && (
                            <SalesEstimateActivityLog logs={estimate.activityLogs || []} />
                        )}
                    </div>
                </div>
            </div>
            {/* Convert Modal */}
            <Modal isOpen={isConvertModalOpen} onClose={() => !isConverting && setIsConvertModalOpen(false)} title="Xác nhận Lên Hóa Đơn">
                <div className="space-y-4 font-sans">
                    <p className="text-[13px] text-slate-600 leading-relaxed m-0">
                        Bạn có chắc chắn muốn chuyển dữ liệu từ Báo Giá này thành <strong className="text-slate-900">Hóa Đơn</strong> không? Các thông tin chi tiết sẽ được tự động sao chép sang Hóa Đơn mới.
                    </p>

                    <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                        <div className="w-9 h-9 rounded-lg bg-white text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                            <ArrowRightLeft size={18} />
                        </div>
                        <div className="text-xs text-slate-700 leading-relaxed">
                            <strong className="block text-slate-900 font-bold mb-0.5">Cập nhật tự động</strong>
                            Báo giá này sẽ tự động chuyển thành trạng thái <strong className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-700 font-bold">"Đã Chốt"</strong> sau quá trình khởi tạo thành công.
                        </div>
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsConvertModalOpen(false)}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            disabled={isConverting}
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmConvert}
                            className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[140px] transition-colors cursor-pointer disabled:opacity-50"
                            disabled={isConverting}
                        >
                            {isConverting ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang xử lý...</span>
                                </>
                            ) : (
                                <>Xác Nhận Lên Hóa Đơn</>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>
            {/* Convert to Order Modal */}
            <Modal isOpen={isConvertOrderModalOpen} onClose={() => !isConvertingOrder && setIsConvertOrderModalOpen(false)} title="Xác nhận Lên Đơn Đặt Hàng">
                <div className="space-y-4 font-sans">
                    <p className="text-[13px] text-slate-600 leading-relaxed m-0">
                        Bạn có chắc chắn muốn chuyển dữ liệu từ Báo Giá này thành <strong className="text-slate-900">Đơn Đặt Hàng</strong> không? Các thông tin chi tiết sẽ được tự động sao chép sang Đơn Đặt Hàng mới.
                    </p>

                    <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                        <div className="w-9 h-9 rounded-lg bg-white text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                            <ArrowRightLeft size={18} />
                        </div>
                        <div className="text-xs text-slate-700 leading-relaxed">
                            <strong className="block text-slate-900 font-bold mb-0.5">Cập nhật tự động</strong>
                            Báo giá này sẽ tự động chuyển thành trạng thái <strong className="bg-indigo-100 px-1.5 py-0.5 rounded text-indigo-700 font-bold">"Đã Lên Đơn"</strong> sau quá trình khởi tạo thành công.
                        </div>
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsConvertOrderModalOpen(false)}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            disabled={isConvertingOrder}
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmConvertOrder}
                            className="h-9 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[140px] transition-colors cursor-pointer disabled:opacity-50"
                            disabled={isConvertingOrder}
                        >
                            {isConvertingOrder ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang xử lý...</span>
                                </>
                            ) : (
                                <>Xác Nhận Lên Đơn Hàng</>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Generic Action Modal */}
            <Modal isOpen={!!actionModal?.isOpen} onClose={() => !isActioning && setActionModal(null)} title={actionModal?.title || 'Xác nhận hành động'}>
                <div className="space-y-4 font-sans">
                    <div className="text-[13px] text-slate-600 leading-relaxed">
                        {actionModal?.message}
                    </div>
                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setActionModal(null)}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            disabled={isActioning}
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                if (!actionModal) return;
                                setIsActioning(true);
                                try {
                                    await actionModal.action();
                                    setActionModal(null);
                                } finally {
                                    setIsActioning(false);
                                }
                            }}
                            className={`h-9 px-4 text-xs font-semibold text-white rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[104px] transition-colors cursor-pointer disabled:opacity-50 ${
                                actionModal?.title?.toLowerCase().includes('xóa') || actionModal?.title?.toLowerCase().includes('hủy')
                                    ? 'bg-rose-600 hover:bg-rose-700'
                                    : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                            disabled={isActioning}
                        >
                            {isActioning ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang xử lý...</span>
                                </>
                            ) : (
                                <>Xác nhận</>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            <SendEmailModal
                isOpen={isEmailModalOpen}
                onClose={() => setIsEmailModalOpen(false)}
                moduleType="ESTIMATE"
                defaultToEmail={estimate.customer?.email || estimate.lead?.email || ''}
                variablesData={{
                    customerName: estimate.customer?.name || '',
                    customerEmail: estimate.customer?.email || '',
                    senderName: estimate.salesperson?.name || estimate.creator?.name || '',
                    today: new Date().toLocaleDateString('vi-VN'),
                    code: estimate.code,
                    totalAmount: formatMoney(estimate.totalAmount),
                    link: signedPublicUrl || (typeof window !== 'undefined' ? `${window.location.origin}/public/sales/estimate/${estimate.id}` : '')
                }}
                templates={emailTemplates || []}
                printUrl={signedPublicUrl || (typeof window !== 'undefined' ? `${window.location.origin}/public/sales/estimate/${estimate.id}` : '')}
                documentName={`BaoGia_${estimate.code}.pdf`}
                onSend={async (data) => {
                    const res = await sendEstimateEmail(estimate.id, data.to, data.subject, data.htmlBody, data.attachmentName, data.attachmentBase64);
                    if (res.success) {
                        toast.success('Đã gửi email thành công!');
                        router.refresh();
                    } else {
                        throw new Error(res.error);
                    }
                }}
            />
        </div>
    );
}
