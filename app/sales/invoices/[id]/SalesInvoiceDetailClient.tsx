'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
    ArrowLeft, ExternalLink, Copy, CheckCircle2, User, FileText, ShoppingCart, 
    Info, CheckSquare, XCircle, Undo2, History, ArrowRight, Clock, AlertTriangle, 
    PackageCheck, Activity, Edit2, Edit, Building, Building2, Mail, UserCheck, Calendar,
    CreditCard, DollarSign, Sparkles, Check, Phone, MapPin, Receipt, ShieldAlert,
    ChevronRight, CornerDownRight, Percent, Eye, FileDown, CalendarClock, BellRing,
    GripVertical, ChevronUp, ChevronDown, Loader2, Barcode, Printer, Link2,
    QrCode, Download, MessageSquare, PenTool
} from 'lucide-react';
import Link from 'next/link';
import ExcelJS from 'exceljs';
import { copySignedPublicUrl, buildClientSignedPublicUrl } from '@/lib/copy-public-link';
import { saveAs } from 'file-saver';
import { 
    approveSalesInvoice, updateSalesInvoiceStatus, cancelSalesInvoice, 
    restoreSalesInvoice, paySalesInvoice, sendInvoiceEmail, 
    assignSalesInvoiceManagers, removeSalesInvoiceManager, reorderSalesInvoiceItems,
    getDefaultCompanyBankAccount
} from '../actions';
import { formatMoney, formatDate, formatDateTime, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';
import { TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { TaskPanel } from '@/app/components/tasks/TaskPanel';
import { Modal } from '@/app/components/ui/Modal';
import { SalesInvoiceNotes } from '@/app/components/sales/SalesInvoiceNotes';
import { SendEmailModal } from '@/app/components/ui/modals/SendEmailModal';
import { InvoiceRenewalReminderModal } from '@/app/components/sales/InvoiceRenewalReminderModal';
import { SerialsHandoverPdfModal } from '@/app/components/sales/SerialsHandoverPdfModal';
import { useSession } from 'next-auth/react';
import { DocumentManagersPanel } from '@/app/components/shared/DocumentManagersPanel';
import { buildDocumentBankQr } from '@/lib/bank-qr';
import { EmailLogTable } from '@/app/components/ui/EmailLogTable';
import { ActionMenuDropdown } from '@/app/components/ui/ActionMenuDropdown';
import { DocumentSignatureBlock } from '@/app/components/ui/DocumentSignatureBlock';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';

function getInitials(name: string) {
    if (!name) return 'U';
    const clean = name.trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function SalesInvoiceDetailClient({ 
    initialData, 
    customers, 
    products, 
    users, 
    emailTemplates, 
    settings 
}: any) {
    const router = useRouter();
    const { data: session } = useSession();
    const [invoice, setInvoice] = useState(initialData);
    const [activeSecondaryTab, setActiveSecondaryTab] = useState<'emailLogs' | 'managers'>('emailLogs');
    const [activeRailTab, setActiveRailTab] = useState<'payments' | 'tasks' | 'notes' | 'history'>('tasks');
    const [showSignatures, setShowSignatures] = useState(Boolean(initialData?.customerSignature || initialData?.companySignature));
    const [copied, setCopied] = useState(false);
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [paymentData, setPaymentData] = useState({ amount: 0, method: 'BANK_TRANSFER', notes: '' });
    const [diffModal, setDiffModal] = useState<{ isOpen: boolean, changes: string[] }>({ isOpen: false, changes: [] });

    // VietQR Modal State
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [qrTemplate, setQrTemplate] = useState<'qr_only' | 'compact2'>('qr_only');
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [bankInfo, setBankInfo] = useState<{ bankBin: string; bankName: string; accountNumber: string; accountName: string } | null>(null);

    // Email Modal State
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [signedPublicUrl, setSignedPublicUrl] = useState('');

    useEffect(() => {
        if (!isEmailModalOpen || !invoice?.id) return;
        let cancelled = false;
        buildClientSignedPublicUrl(`/public/sales/invoice/${invoice.id}`, invoice.id, 'SALES_INVOICE')
            .then((url) => { if (!cancelled) setSignedPublicUrl(url); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [isEmailModalOpen, invoice?.id]);

    // Renewal Reminder Modal State
    const [isRenewalModalOpen, setIsRenewalModalOpen] = useState(false);

    // Serials Handover PDF Modal State
    const [showSerialsPdfModal, setShowSerialsPdfModal] = useState(false);

    // Drag & drop reorder state
    const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
    const [dragOverItemIndex, setDragOverItemIndex] = useState<number | null>(null);
    const [isSavingOrder, setIsSavingOrder] = useState(false);
    const [reorderSuccessToast, setReorderSuccessToast] = useState(false);

    // Action Modal State
    const [actionModal, setActionModal] = useState<{
        isOpen: boolean,
        title: string,
        message: React.ReactNode,
        action: () => Promise<void>,
        icon?: React.ReactNode,
        confirmLabel?: string,
        cancelLabel?: string,
        confirmVariant?: 'primary' | 'danger' | 'warning' | 'success'
    } | null>(null);
    const [isActioning, setIsActioning] = useState(false);

    // Calculate remaining amount (Hóa đơn đã hủy không còn công nợ phải thu)
    const isCancelled = invoice.status === 'CANCELLED';
    const remainingAmount = isCancelled ? 0 : Math.max(0, invoice.totalAmount - (invoice.paidAmount || 0));
    const paidPercentage = isCancelled
        ? 0
        : (invoice.totalAmount > 0
            ? Math.min(100, Math.round(((invoice.paidAmount || 0) / invoice.totalAmount) * 100))
            : 0);

    // Calculate if overdue & days delta
    const dueDaysDelta = invoice.dueDate
        ? Math.ceil((new Date(invoice.dueDate).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / (1000 * 3600 * 24))
        : null;
    const isOverdue = dueDaysDelta !== null && dueDaysDelta < 0 && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && remainingAmount > 0;

    useEffect(() => {
        setInvoice(initialData);
    }, [initialData]);

    useEffect(() => {
        if (isQrModalOpen && !bankInfo) {
            getDefaultCompanyBankAccount().then((info) => {
                if (info) setBankInfo(info);
            });
        }
    }, [isQrModalOpen, bankInfo]);

    const handleReorder = async (newItems: any[]) => {
        setInvoice((prev: any) => ({ ...prev, items: newItems }));
        setIsSavingOrder(true);
        try {
            const res = await reorderSalesInvoiceItems(invoice.id, newItems);
            if (res.success) {
                setReorderSuccessToast(true);
                setTimeout(() => setReorderSuccessToast(false), 2500);
            } else {
                toast.error(res.error || 'Lỗi khi cập nhật thứ tự');
                setInvoice(initialData);
            }
        } catch (e: any) {
            toast.error(e.message || 'Lỗi khi cập nhật thứ tự');
            setInvoice(initialData);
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

        const newItems = [...(invoice.items || [])];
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
        const items = invoice.items || [];
        if (targetIndex < 0 || targetIndex >= items.length) return;
        const newItems = [...items];
        const [movedItem] = newItems.splice(index, 1);
        newItems.splice(targetIndex, 0, movedItem);
        handleReorder(newItems);
    };

    const handleCopyPublicLink = async () => {
        await copySignedPublicUrl(`/public/sales/invoice/${invoice.id}`, invoice.id, 'SALES_INVOICE');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleExportExcel = async () => {
        const wb = new ExcelJS.Workbook();
        wb.creator = 'TSOL ERP';
        wb.lastModifiedBy = 'TSOL ERP';
        wb.created = new Date();
        wb.modified = new Date();

        const ws = wb.addWorksheet('HoaDonBanHang', {
            views: [{ showGridLines: true }],
            pageSetup: {
                paperSize: 9, // A4
                orientation: 'portrait',
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0
            }
        });

        const headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
        const colCount = 7;
        const columnsConfig = [
            { key: 'col1', width: 6 },
            { key: 'col2', width: 42 },
            { key: 'col3', width: 10 },
            { key: 'col4', width: 10 },
            { key: 'col5', width: 16 },
            { key: 'col6', width: 12 },
            { key: 'col7', width: 18 }
        ];

        ws.columns = columnsConfig;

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
        titleCell.value = 'HÓA ĐƠN BÁN HÀNG';
        titleCell.font = { bold: true, size: 16, color: { argb: 'FF0F172A' }, name: 'Arial' };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(titleRowNumber).height = 28;

        // Row 7: Subtitle
        const subTitleRowNumber = 7;
        ws.mergeCells(subTitleRowNumber, 1, subTitleRowNumber, colCount);
        const subTitleCell = ws.getCell(`A${subTitleRowNumber}`);
        subTitleCell.value = `Số hóa đơn: ${invoice.code}    |    Ngày lập: ${formatDate(invoice.issueDate || invoice.createdAt)}${invoice.dueDate ? `    |    Hạn thanh toán: ${formatDate(invoice.dueDate)}` : ''}`;
        subTitleCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' }, name: 'Arial' };
        subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(subTitleRowNumber).height = 20;

        // Row 8: Empty space
        ws.addRow([]);
        ws.getRow(8).height = 12;

        // Helper to add customer / invoice info rows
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

        // Customer Info
        addInfoRow('Khách hàng / Đơn vị:', invoice.customer?.name || '', true);

        const customerAddress = invoice.customer?.address || invoice.customer?.billingAddress;
        if (customerAddress) {
            addInfoRow('Địa chỉ:', customerAddress);
        }

        if (invoice.customer?.taxCode) {
            addInfoRow('Mã số thuế:', invoice.customer.taxCode);
        }

        const contactName = invoice.customer?.contactName || invoice.customer?.contacts?.[0]?.name;
        const contactPhone = invoice.customer?.phone || invoice.customer?.contacts?.[0]?.phone;
        const contactEmail = invoice.customer?.email || invoice.customer?.contacts?.[0]?.email;
        const contactDetails = [
            contactName ? `Họ tên: ${contactName}` : '',
            contactPhone ? `Điện thoại: ${contactPhone}` : '',
            contactEmail ? `Email: ${contactEmail}` : ''
        ].filter(Boolean).join('    |    ');
        
        if (contactDetails) {
            addInfoRow('Người liên hệ (KH):', contactDetails);
        }

        if (invoice.order?.code) {
            addInfoRow('Đơn hàng tham chiếu:', invoice.order.code);
        }

        const creatorName = invoice.creator?.name || invoice.creator?.email;
        if (creatorName) {
            addInfoRow('Người lập hóa đơn:', creatorName);
        }

        if (invoice.notes) {
            addInfoRow('Ghi chú hóa đơn:', invoice.notes);
        }

        // Empty row before Table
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
        invoice.items?.forEach((item: any, index: number) => {
            const itemName = item.customName || item.product?.name || 'Sản phẩm / Dịch vụ';
            const desc = item.description ? `\n${item.description}` : '';
            const fullTitle = item.isSubItem ? `   ↳ ${itemName}${desc}` : `${itemName}${desc}`;
            const taxDisplay = formatTaxRate(item.taxRate);

            const mainItemNumbers = computeMainItemNumbers(invoice.items);
            const rowData = [
                item.isSubItem ? '-' : mainItemNumbers[index],
                fullTitle,
                item.quantity || 0,
                item.unit || item.product?.unit || '',
                item.unitPrice || 0,
                taxDisplay,
                item.totalPrice || 0
            ];

            const row = ws.addRow(rowData);
            row.font = { size: 10, name: 'Arial', color: item.isSubItem ? { argb: 'FF475569' } : { argb: 'FF0F172A' } };
            row.alignment = { vertical: 'middle', wrapText: true };
            
            for (let i = 1; i <= colCount; i++) {
                const cell = row.getCell(i);
                cell.border = thinBorder;
            }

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

        addSummary('Tổng Tiền Trước Thuế:', invoice.subTotal || 0);
        addSummary('Tiền Thuế (VAT):', invoice.taxAmount || 0);
        addSummary('TỔNG CỘNG HÓA ĐƠN:', invoice.totalAmount || 0, true);
        if ((invoice.paidAmount || 0) > 0) {
            addSummary('Đã Thanh Toán:', invoice.paidAmount || 0);
            addSummary('CÒN PHẢI THANH TOÁN:', Math.max(0, (invoice.totalAmount || 0) - (invoice.paidAmount || 0)), true);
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
            const r = ws.addRow(['Vui lòng chuyển khoản theo thông tin tài khoản công ty hoặc liên hệ bộ phận kế toán để được hỗ trợ.']);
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
        khCell.value = 'NGƯỜI MUA HÀNG';
        khCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        khCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        ws.mergeCells(sigRow.number, mid + 1, sigRow.number, colCount);
        const ctCell = sigRow.getCell(mid + 1);
        ctCell.value = 'NGƯỜI LẬP / ĐẠI DIỆN CÔNG TY';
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
        saveAs(new Blob([buffer]), `Hoa_Don_${invoice.code}.xlsx`);
    };

    const handleExportSerialsExcel = async () => {
        const wb = new ExcelJS.Workbook();
        wb.creator = 'TSOL ERP';
        wb.lastModifiedBy = 'TSOL ERP';
        wb.created = new Date();
        wb.modified = new Date();

        const ws = wb.addWorksheet('BienBanBanGiao', {
            views: [{ showGridLines: true }],
            pageSetup: {
                paperSize: 9, // A4
                orientation: 'portrait', // Trang đứng Portrait chuẩn in ấn & gửi khách hàng
                fitToPage: true,
                fitToWidth: 1,
                fitToHeight: 0,
                horizontalCentered: true,
                margins: {
                    left: 0.4,
                    right: 0.4,
                    top: 0.5,
                    bottom: 0.5,
                    header: 0.3,
                    footer: 0.3
                }
            }
        });

        // 6 cột chuẩn trang đứng (Portrait A4), đã bỏ cột 'Mã SKU' theo yêu cầu
        const colCount = 6;
        ws.columns = [
            { key: 'col1', width: 6 },  // STT
            { key: 'col2', width: 33 }, // Tên Thiết Bị / Hàng Hóa
            { key: 'col3', width: 9 },  // ĐVT
            { key: 'col4', width: 10 }, // Số Lượng
            { key: 'col5', width: 26 }, // Danh Sách Số Serial / IMEI Bàn Giao
            { key: 'col6', width: 16 }  // Tình Trạng & Bảo Hành
        ];

        // Màu xanh thương hiệu chủ đạo của công ty (Deep Teal / Emerald #0F766E)
        const companyBrandColor = settings?.COMPANY_PRIMARY_COLOR || settings?.PRIMARY_COLOR || settings?.COMPANY_COLOR;
        let brandColorArgb = 'FF0F766E';
        if (companyBrandColor && companyBrandColor.startsWith('#')) {
            brandColorArgb = 'FF' + companyBrandColor.replace('#', '').toUpperCase();
        }

        const thinBorder = {
            top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } }
        };

        const companyName = (settings?.COMPANY_FULL_NAME || settings?.COMPANY_NAME || settings?.COMPANY_DISPLAY_NAME || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
        const companyAddress = settings?.COMPANY_ADDRESS || '';
        const companyPhone = settings?.COMPANY_PHONE || '';
        const companyEmail = settings?.COMPANY_EMAIL || '';
        const companyWebsite = settings?.COMPANY_WEBSITE || '';
        const companyTax = settings?.COMPANY_TAX || settings?.COMPANY_TAX_CODE || '';

        // Row 1: Tên công ty
        ws.mergeCells(1, 1, 1, colCount);
        const cellA1 = ws.getCell('A1');
        cellA1.value = companyName;
        cellA1.font = { bold: true, size: 11.5, color: { argb: brandColorArgb }, name: 'Arial' };
        cellA1.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(1).height = 24;

        // Row 2: Địa chỉ công ty
        ws.mergeCells(2, 1, 2, colCount);
        const cellA2 = ws.getCell('A2');
        cellA2.value = companyAddress ? `Địa chỉ: ${companyAddress}` : '';
        cellA2.font = { size: 9, color: { argb: 'FF475569' }, name: 'Arial' };
        cellA2.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(2).height = 19;

        // Row 3: Hotline - Email - Website
        ws.mergeCells(3, 1, 3, colCount);
        const cellA3 = ws.getCell('A3');
        const contactLine = [
            companyPhone ? `Hotline: ${companyPhone}` : '',
            companyEmail ? `Email: ${companyEmail}` : '',
            companyWebsite ? `Website: ${companyWebsite}` : ''
        ].filter(Boolean).join('   |   ');
        cellA3.value = contactLine;
        cellA3.font = { size: 9, color: { argb: 'FF475569' }, name: 'Arial' };
        cellA3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        ws.getRow(3).height = 19;

        let currentRow = 4;
        if (companyTax) {
            ws.mergeCells(currentRow, 1, currentRow, colCount);
            const cellTax = ws.getCell(`A${currentRow}`);
            cellTax.value = `Mã số thuế: ${companyTax}`;
            cellTax.font = { size: 9, color: { argb: 'FF475569' }, name: 'Arial' };
            cellTax.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            ws.getRow(currentRow).height = 18;
            currentRow++;
        }

        // Khoảng trống trước Tiêu đề
        ws.addRow([]);
        ws.getRow(currentRow).height = 12;
        currentRow++;

        // Tiêu đề chính của Biên bản
        const titleRowNumber = currentRow;
        ws.mergeCells(titleRowNumber, 1, titleRowNumber, colCount);
        const titleCell = ws.getCell(`A${titleRowNumber}`);
        titleCell.value = 'BIÊN BẢN BÀN GIAO SẢN PHẨM / DỊCH VỤ & BẢNG KÊ SERIAL / IMEI';
        titleCell.font = { bold: true, size: 14.5, color: { argb: brandColorArgb }, name: 'Arial' };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(titleRowNumber).height = 28;
        currentRow++;

        // Tiêu đề phụ (Số Hóa đơn tham chiếu)
        const subTitleRowNumber = currentRow;
        ws.mergeCells(subTitleRowNumber, 1, subTitleRowNumber, colCount);
        const subTitleCell = ws.getCell(`A${subTitleRowNumber}`);
        subTitleCell.value = `(Kèm theo Hóa đơn bán hàng số: ${invoice.code} - Ngày lập: ${formatDate(invoice.issueDate || invoice.date || invoice.createdAt)})`;
        subTitleCell.font = { italic: true, size: 9.5, color: { argb: 'FF64748B' }, name: 'Arial' };
        subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(subTitleRowNumber).height = 20;
        currentRow++;

        // Khoảng trống
        ws.addRow([]);
        ws.getRow(currentRow).height = 10;
        currentRow++;

        // Hàm hỗ trợ render dòng thông tin khách hàng / bàn giao (tự động co giãn hàng đầy đủ nội dung)
        const addMetaRow = (label: string, value: string, isBold: boolean = false) => {
            const row = ws.addRow([]);
            const rowNum = row.number;
            
            // Tính toán chiều cao hàng tự động để không bị mất chữ nếu địa chỉ hoặc tên dài
            const lineCount = Math.max(1, Math.ceil((value || '').length / 50));
            row.height = Math.max(22, lineCount * 18);

            ws.mergeCells(rowNum, 1, rowNum, 2);
            const lbl = row.getCell(1);
            lbl.value = label;
            lbl.font = { bold: true, size: 9.5, color: { argb: 'FF334155' }, name: 'Arial' };
            lbl.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle' };

            ws.mergeCells(rowNum, 3, rowNum, colCount);
            const val = row.getCell(3);
            val.value = value || '-';
            val.font = { bold: isBold, size: 9.5, color: { argb: 'FF0F172A' }, name: 'Arial' };
            val.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle', wrapText: true };
            return row;
        };

        // Thông tin Đơn vị nhận bàn giao
        addMetaRow('Đơn vị nhận bàn giao:', invoice.customer?.name || '', true);
        const customerAddress = invoice.customer?.address || invoice.customer?.billingAddress || invoice.customer?.shippingAddress;
        if (customerAddress) addMetaRow('Địa chỉ giao hàng:', customerAddress);
        const contactName = invoice.customer?.contactName || invoice.customer?.contacts?.[0]?.name;
        const contactPhone = invoice.customer?.phone || invoice.customer?.contacts?.[0]?.phone;
        const contactStr = [contactName ? `Người nhận: ${contactName}` : '', contactPhone ? `SĐT: ${contactPhone}` : ''].filter(Boolean).join('    -    ');
        if (contactStr) addMetaRow('Thông tin người nhận:', contactStr);
        if (invoice.order?.code) addMetaRow('Đơn hàng tham chiếu:', invoice.order.code);
        addMetaRow('Thời gian bàn giao:', formatDate(new Date()));

        // Dòng trống trước bảng dữ liệu
        const emptyBeforeTable = ws.addRow([]);
        emptyBeforeTable.height = 10;

        // Tiêu đề bảng - 6 cột chuẩn Portrait (ĐÃ BỎ CỘT MÃ SKU)
        const headers = ['STT', 'Tên Sản Phẩm / Dịch Vụ', 'ĐVT', 'Số Lượng', 'Danh Sách Số Serial / IMEI Bàn Giao', 'Tình Trạng & Bảo Hành'];
        const headerRow = ws.addRow(headers);
        headerRow.height = 28;
        headerRow.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

        for (let i = 1; i <= colCount; i++) {
            const cell = headerRow.getCell(i);
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: brandColorArgb }
            };
            cell.border = {
                top: { style: 'medium' as const, color: { argb: brandColorArgb } },
                left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
                bottom: { style: 'medium' as const, color: { argb: brandColorArgb } },
                right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
            };
        }

        // Dữ liệu bảng hàng hóa
        let totalItemsCount = 0;
        let totalSerialsCount = 0;

        (invoice.items || []).forEach((item: any, idx: number) => {
            let serialsList: string[] = [];
            if (item.serials) {
                try {
                    const parsed = typeof item.serials === 'string' ? JSON.parse(item.serials) : item.serials;
                    if (Array.isArray(parsed)) {
                        serialsList = parsed.filter(Boolean);
                    } else if (typeof parsed === 'string') {
                        serialsList = [parsed];
                    }
                } catch {
                    if (typeof item.serials === 'string') {
                        serialsList = item.serials.split(',').map((s: string) => s.trim()).filter(Boolean);
                    }
                }
            }

            totalItemsCount += Number(item.quantity) || 0;
            totalSerialsCount += serialsList.length;

            // ĐỐI VỚI SẢN PHẨM MUA SỐ LƯỢNG NHIỀU: CÁC SỐ SERIAL ĐƯỢC PHÂN CÁCH BỞI DẤU PHẨY (,)
            // Nếu sản phẩm / dịch vụ không có Serial thì bỏ trống
            const serialText = serialsList.length > 0 ? serialsList.join(', ') : '';

            // Chỉ lấy tên sản phẩm, không lấy chi tiết thông số để bảng kê gọn gàng và chuẩn mực
            const itemName = item.productName || item.customName || item.product?.name || 'Sản phẩm';
            const fullTitle = itemName;
            const warrantyText = serialsList.length > 0 ? 'Mới 100% - BH điện tử' : 'Mới 100%';

            // Tự động tính toán chiều cao hàng để không bao giờ bị cắt chữ
            const titleLines = Math.max(1, Math.ceil(fullTitle.length / 32));
            const serialLines = serialsList.length > 0 ? Math.max(1, Math.ceil(serialText.length / 24)) : 1;
            const warrantyLines = Math.max(1, Math.ceil(warrantyText.length / 14));
            const estimatedLines = Math.max(titleLines, serialLines, warrantyLines);
            const rowHeight = Math.max(26, estimatedLines * 18 + 6);

            const row = ws.addRow([
                idx + 1,
                fullTitle,
                item.unit || item.product?.unit || 'Cái',
                Number(item.quantity) || 1,
                serialText,
                warrantyText
            ]);

            row.height = rowHeight;

            // Zebra striping nhẹ nhàng cho bảng chuyên nghiệp
            const isEven = idx % 2 === 1;
            const rowFillColor = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

            // Định dạng từng ô
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(1).font = { name: 'Arial', size: 9.5 };

            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(2).font = { name: 'Arial', size: 9.5, color: { argb: 'FF0F172A' } };

            row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(3).font = { name: 'Arial', size: 9.5, color: { argb: 'FF475569' } };

            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(4).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F172A' } };

            row.getCell(5).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(5).font = { name: 'Arial', size: 9, bold: serialsList.length > 0, color: { argb: serialsList.length > 0 ? brandColorArgb : 'FF64748B' } };

            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            row.getCell(6).font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF475569' } };

            for (let c = 1; c <= colCount; c++) {
                const cell = row.getCell(c);
                cell.border = thinBorder;
                if (isEven) {
                    cell.fill = {
                        type: 'pattern',
                        pattern: 'solid',
                        fgColor: { argb: rowFillColor }
                    };
                }
            }
        });

        // Dòng tổng cộng (Summary Row)
        const summaryRow = ws.addRow([
            '',
            'TỔNG CỘNG THIẾT BỊ BÀN GIAO:',
            '',
            totalItemsCount,
            `Tổng cộng: ${totalSerialsCount} mã Serial/IMEI đã bàn giao`,
            ''
        ]);
        const summaryRowNum = summaryRow.number;
        summaryRow.height = 26;

        // Merge STT, Tên Thiết Bị, ĐVT cho nhãn tổng cộng
        ws.mergeCells(summaryRowNum, 1, summaryRowNum, 3);
        const sumLbl = ws.getCell(`A${summaryRowNum}`);
        sumLbl.value = 'TỔNG CỘNG THIẾT BỊ BÀN GIAO:';
        sumLbl.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        sumLbl.alignment = { horizontal: 'right', vertical: 'middle' };

        // Ô Số lượng tổng
        const sumQty = ws.getCell(`D${summaryRowNum}`);
        sumQty.value = totalItemsCount;
        sumQty.font = { bold: true, size: 10, name: 'Arial', color: { argb: brandColorArgb } };
        sumQty.alignment = { horizontal: 'center', vertical: 'middle' };

        // Merge Cột Serial & Bảo hành cho text tổng serials
        ws.mergeCells(summaryRowNum, 5, summaryRowNum, 6);
        const sumSerial = ws.getCell(`E${summaryRowNum}`);
        sumSerial.value = `Tổng cộng: ${totalSerialsCount} mã Serial/IMEI đã bàn giao`;
        sumSerial.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: brandColorArgb } };
        sumSerial.alignment = { horizontal: 'left', vertical: 'middle' };

        const summaryBorder = {
            top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'double' as const, color: { argb: brandColorArgb } },
            right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } }
        };

        for (let c = 1; c <= colCount; c++) {
            const cell = summaryRow.getCell(c);
            cell.border = summaryBorder;
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFF0FDFA' } // Nền xanh nhạt trang nhã
            };
        }

        // Điều khoản bàn giao & bảo hành
        ws.addRow([]);
        const noteRow = ws.addRow(['XÁC NHẬN BÀN GIAO & BẢO HÀNH:']);
        ws.mergeCells(noteRow.number, 1, noteRow.number, colCount);
        noteRow.height = 22;
        noteRow.getCell(1).font = { bold: true, size: 9.5, name: 'Arial', color: { argb: brandColorArgb } };
        noteRow.getCell(1).alignment = { vertical: 'middle' };

        const term1 = ws.addRow(['1. Hai bên cùng tiến hành nghiệm thu, kiểm tra số lượng và số Serial/IMEI thực tế của toàn bộ thiết bị nêu trên.']);
        ws.mergeCells(term1.number, 1, term1.number, colCount);
        term1.height = 19;
        term1.getCell(1).font = { size: 9, name: 'Arial', color: { argb: 'FF334155' } };
        term1.getCell(1).alignment = { vertical: 'middle' };

        const term2 = ws.addRow(['2. Bên nhận xác nhận toàn bộ thiết bị nguyên vẹn, đúng chủng loại, đúng mã Serial/IMEI và hoạt động bình thường theo tiêu chuẩn kỹ thuật.']);
        ws.mergeCells(term2.number, 1, term2.number, colCount);
        term2.height = 19;
        term2.getCell(1).font = { size: 9, name: 'Arial', color: { argb: 'FF334155' } };
        term2.getCell(1).alignment = { vertical: 'middle' };

        const term3 = ws.addRow(['3. Biên bản này được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản để làm căn cứ bảo hành và quyết toán.']);
        ws.mergeCells(term3.number, 1, term3.number, colCount);
        term3.height = 19;
        term3.getCell(1).font = { size: 9, name: 'Arial', color: { argb: 'FF334155' } };
        term3.getCell(1).alignment = { vertical: 'middle' };

        // Khoảng trống trước khối chữ ký
        ws.addRow([]);

        // Khối chữ ký hai bên
        const sigRow = ws.addRow([]);
        sigRow.height = 24;
        const mid = 3; // 3 cột bên nhận (1..3), 3 cột bên giao (4..6)

        ws.mergeCells(sigRow.number, 1, sigRow.number, mid);
        const khCell = sigRow.getCell(1);
        khCell.value = 'ĐẠI DIỆN BÊN NHẬN (KHÁCH HÀNG)';
        khCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        khCell.alignment = { horizontal: 'center', vertical: 'middle' };

        ws.mergeCells(sigRow.number, mid + 1, sigRow.number, colCount);
        const ctCell = sigRow.getCell(mid + 1);
        ctCell.value = 'ĐẠI DIỆN BÊN GIAO (KỸ THUẬT / GIAO HÀNG)';
        ctCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        ctCell.alignment = { horizontal: 'center', vertical: 'middle' };

        const subSigRow = ws.addRow([]);
        subSigRow.height = 18;
        ws.mergeCells(subSigRow.number, 1, subSigRow.number, mid);
        const subKh = subSigRow.getCell(1);
        subKh.value = '(Ký, ghi rõ họ tên & đóng dấu)';
        subKh.font = { italic: true, size: 8.5, name: 'Arial', color: { argb: 'FF64748B' } };
        subKh.alignment = { horizontal: 'center', vertical: 'middle' };

        ws.mergeCells(subSigRow.number, mid + 1, subSigRow.number, colCount);
        const subCt = subSigRow.getCell(mid + 1);
        subCt.value = '(Ký, ghi rõ họ tên)';
        subCt.font = { italic: true, size: 8.5, name: 'Arial', color: { argb: 'FF64748B' } };
        subCt.alignment = { horizontal: 'center', vertical: 'middle' };

        // Tạo khoảng trống ký tên rộng rãi (4 hàng trống để ký và đóng dấu)
        for (let s = 0; s < 4; s++) {
            const emptySpaceRow = ws.addRow([]);
            emptySpaceRow.height = 18;
        }

        // Tên người ký ở chân trang nếu có
        const customerSigner = invoice.customer?.contactName || '';
        const creatorSigner = invoice.creator?.name || '';
        if (customerSigner || creatorSigner) {
            const signerNameRow = ws.addRow([]);
            signerNameRow.height = 20;

            ws.mergeCells(signerNameRow.number, 1, signerNameRow.number, mid);
            const khSignerCell = signerNameRow.getCell(1);
            khSignerCell.value = customerSigner;
            khSignerCell.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
            khSignerCell.alignment = { horizontal: 'center', vertical: 'middle' };

            ws.mergeCells(signerNameRow.number, mid + 1, signerNameRow.number, colCount);
            const ctSignerCell = signerNameRow.getCell(mid + 1);
            ctSignerCell.value = creatorSigner;
            ctSignerCell.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
            ctSignerCell.alignment = { horizontal: 'center', vertical: 'middle' };
        }

        const buffer = await wb.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), `Bien_Ban_Ban_Giao_Serial_${invoice.code}.xlsx`);
        toast.success(`Đã xuất file Biên bản bàn giao sản phẩm / dịch vụ & bảng kê Serial (${invoice.code}) thành công!`);
    };


    const handleApprove = async () => {
        setActionModal({
            isOpen: true,
            title: 'Khởi Tạo & Duyệt Hóa Đơn',
            icon: <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><CheckCircle2 size={24} /></div>,
            message: (
                <div className="space-y-3 text-xs text-slate-600">
                    <h4 className="text-sm font-bold text-slate-900">Bạn đã kiểm tra kỹ thông tin hóa đơn?</h4>
                    <p>Sau khi tiến hành duyệt, hệ thống sẽ tự động thực thi các nghiệp vụ sau:</p>
                    <ul className="space-y-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                        <li className="flex items-start gap-2">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                            <span><strong>Ghi nhận công nợ</strong> khách hàng vào sổ kế toán.</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <PackageCheck size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                            <span><strong>Tự động xuất kho</strong> trừ số lượng tồn kho các sản phẩm trên hóa đơn.</span>
                        </li>
                    </ul>
                </div>
            ),
            confirmLabel: 'Đồng Ý Duyệt & Xuất Kho',
            confirmVariant: 'success',
            action: async () => {
                const res = await approveSalesInvoice(invoice.id, 'system');
                if (res.success) {
                    toast.success('Đã duyệt hóa đơn, xuất kho và ghi nhận nợ thành công!');
                    router.refresh();
                } else toast.error(res.error);
            }
        });
    };

    const handleStatusChange = async (newStatus: string) => {
        setActionModal({
            isOpen: true,
            title: 'Chuyển trạng thái hóa đơn',
            icon: <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center"><Info size={24} /></div>,
            message: (
                <p className="text-xs text-slate-600">
                    Xác nhận đổi trạng thái Hóa đơn thành <strong>{newStatus === 'PAID' ? 'Hoàn Tất Thu' : newStatus}</strong>?
                </p>
            ),
            confirmLabel: 'Chuyển Đổi',
            confirmVariant: 'primary',
            action: async () => {
                const res = await updateSalesInvoiceStatus(invoice.id, newStatus);
                if (res.success) {
                    setInvoice({ ...invoice, status: newStatus });
                    router.refresh();
                } else toast.error(res.error);
            }
        });
    };

    const openPartialPaymentModal = () => {
        setPaymentData({ 
            amount: remainingAmount, 
            method: 'BANK_TRANSFER', 
            notes: `Thu tiền hóa đơn ${invoice.code}` 
        });
        setIsPaymentModalOpen(true);
    };

    const handleSubmitPayment = async () => {
        if (paymentData.amount <= 0 || paymentData.amount > remainingAmount + 0.001) {
            toast.warning('Số tiền không hợp lệ. Phải lớn hơn 0 và không vượt quá số còn nợ.');
            return;
        }
        const res = await paySalesInvoice(invoice.id, paymentData.amount, paymentData.method, '', paymentData.notes);
        if (res.success) {
            toast.success('Đã thu tiền và tạo Phiếu Thu thành công!');
            setIsPaymentModalOpen(false);
            router.refresh();
        } else toast.error('Lỗi: ' + res.error);
    };

    const handleFullPayment = async () => {
        setActionModal({
            isOpen: true,
            title: 'Thu Toàn Bộ Phần Còn Lại',
            icon: <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><CheckCircle2 size={24} /></div>,
            message: (
                <div className="space-y-3 text-xs text-slate-600">
                    <h4 className="text-sm font-bold text-slate-900">Xác nhận thu đủ tiền cho hóa đơn này?</h4>
                    <p className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 leading-relaxed">
                        Hệ thống sẽ tự động tạo Phiếu Thu cho phần nợ còn lại <strong>({formatMoney(remainingAmount)})</strong> và hoàn tất trạng thái thanh toán.
                    </p>
                </div>
            ),
            confirmLabel: 'Xác Nhận & Tạo Phiếu Thu',
            confirmVariant: 'success',
            action: async () => {
                const res = await paySalesInvoice(invoice.id, remainingAmount, 'BANK_TRANSFER', '', `Thu toàn bộ phần còn lại hóa đơn ${invoice.code}`);
                if (res.success) {
                    toast.success('Đã thu đủ Hóa Đơn thành công!');
                    router.refresh();
                } else toast.error('Lỗi: ' + res.error);
            }
        });
    };

    const handleCancel = async () => {
        setActionModal({
            isOpen: true,
            title: 'Hủy Hóa Đơn Bán Hàng',
            icon: <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center"><AlertTriangle size={24} /></div>,
            message: (
                <div className="space-y-3 text-xs text-slate-600">
                    <h4 className="text-sm font-bold text-slate-900">Bạn có chắc chắn muốn hủy hóa đơn này?</h4>
                    <p className="p-3 bg-rose-50 text-rose-800 rounded-xl border border-rose-200 leading-relaxed">
                        Các chứng từ xuất kho và công nợ liên quan sẽ được hệ thống <strong>tự động hoàn tác</strong>. Bạn có chắc chắn?
                    </p>
                </div>
            ),
            confirmLabel: 'Xác Nhận Hủy',
            confirmVariant: 'danger',
            action: async () => {
                const res = await cancelSalesInvoice(invoice.id);
                if (res.success) {
                    toast.success('Hủy Hóa Đơn và hoàn tác dữ liệu thành công!');
                    setInvoice({ ...invoice, status: 'CANCELLED' });
                    router.refresh();
                } else toast.error(res.error);
            }
        });
    };

    const handleRestore = async () => {
        setActionModal({
            isOpen: true,
            title: 'Khôi phục Hóa Đơn',
            icon: <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><Undo2 size={24} /></div>,
            message: (
                <div className="space-y-3 text-xs text-slate-600">
                    <h4 className="text-sm font-bold text-slate-900">Tiến hành khôi phục chứng từ?</h4>
                    <p className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 leading-relaxed">
                        Hệ thống sẽ tự động <strong>ghi nhận lại công nợ</strong> và <strong>xuất lại kho tự động</strong> đối với các vật tư có trên hóa đơn này.
                    </p>
                </div>
            ),
            confirmLabel: 'Đồng Ý Khôi Phục',
            confirmVariant: 'success',
            action: async () => {
                const res = await restoreSalesInvoice(invoice.id);
                if (res.success) {
                    toast.success('Đã khôi phục hóa đơn thành công!');
                    setInvoice({ ...invoice, status: 'ISSUED' });
                    router.refresh();
                } else toast.error(res.error);
            }
        });
    };

    const INVOICE_STEPS = [
        { key: 'DRAFT', label: 'Khởi tạo nháp' },
        { key: 'ISSUED', label: 'Đã phát hành' },
        { key: 'PARTIAL_PAID', label: 'Thu nợ 1 phần' },
        { key: 'PAID', label: 'Đã thu đủ 100%' }
    ];
    const currentStepIndex =
        invoice.status === 'PAID' ? 3 :
        invoice.status === 'PARTIAL_PAID' ? 2 :
        invoice.status === 'ISSUED' ? 1 : 0;

    const serialItems = (invoice.items || []).filter((it: any) => {
        try {
            const arr = it.serials ? JSON.parse(it.serials) : [];
            return Array.isArray(arr) && arr.length > 0;
        } catch { return false; }
    });
    const totalSerials = serialItems.reduce((acc: number, it: any) => {
        try {
            const arr = JSON.parse(it.serials);
            return acc + (Array.isArray(arr) ? arr.length : 0);
        } catch { return acc; }
    }, 0);

    const bankContentText = settings?.BANK_INFO_CONTENT || settings?.COMPANY_BANK_INFO || '';
    const companyBankQr = buildDocumentBankQr(settings, {
        amount: remainingAmount > 0 ? remainingAmount : invoice.totalAmount,
        memo: `TT ${invoice.code}`,
        template: 'qr_only',
    });

    return (
        <div className="w-full space-y-3.5 font-sans">
            {/* ================= FULL-PAGE STICKY COMMAND HEADER ================= */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-2xs px-4 py-2.5 flex flex-col xl:flex-row justify-between xl:items-center gap-3">
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <button
                        type="button"
                        onClick={() => router.push('/sales/invoices')}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                        title="Quay lại danh sách hóa đơn"
                    >
                        <ArrowLeft size={15} />
                    </button>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[0.6875rem] font-bold tracking-wide text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 shrink-0 tabular-nums">
                                {invoice.code}
                            </span>
                            <h1 className="text-base font-extrabold tracking-tight text-slate-900 truncate m-0 leading-snug">
                                {invoice.customer?.name || 'Hóa Đơn Bán Hàng'}
                            </h1>
                            <StatusBadge status={invoice.status} />
                            {invoice.order && (
                                <Link
                                    href={`/sales/orders/${invoice.order.id}`}
                                    className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors tabular-nums"
                                >
                                    <ShoppingCart size={11} />
                                    <span>Đơn hàng: {invoice.order.code}</span>
                                </Link>
                            )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                            <span>Hóa đơn bán hàng / Xuất kho</span>
                            <span className="text-slate-300">•</span>
                            <span>Ngày lập: <strong className="font-semibold text-slate-700 tabular-nums">{formatDate(invoice.date)}</strong></span>
                            {invoice.dueDate && (
                                <>
                                    <span className="text-slate-300">•</span>
                                    <span className={isOverdue ? 'text-rose-600 font-semibold' : ''}>
                                        Hạn thanh toán: <strong className="font-semibold tabular-nums">{formatDate(invoice.dueDate)}</strong>
                                        {isOverdue && ` (Quá hạn ${Math.abs(dueDaysDelta!)} ngày)`}
                                        {!isOverdue && dueDaysDelta !== null && dueDaysDelta >= 0 && remainingAmount > 0 && invoice.status !== 'CANCELLED' && (
                                            <span className="text-slate-400 font-normal"> ({dueDaysDelta === 0 ? 'Hôm nay' : `còn ${dueDaysDelta} ngày`})</span>
                                        )}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Unified Enterprise Action Bar */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 xl:justify-end">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-2xs divide-x divide-slate-200 overflow-hidden">
                        {!isCancelled && (
                            <button
                                type="button"
                                onClick={() => router.push(`/sales/invoices?edit=${invoice.id}`)}
                                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                                title="Chỉnh sửa hóa đơn"
                            >
                                <Edit2 size={13} className="text-slate-500" />
                                <span>Sửa</span>
                            </button>
                        )}
                        <Link
                            href={`/print/sales/invoice/${invoice.id}`}
                            target="_blank"
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap"
                            title="Mở bản in hóa đơn chuẩn A4 / Lưu PDF"
                        >
                            <Printer size={13} />
                            <span>In / PDF</span>
                        </Link>
                        <button
                            type="button"
                            onClick={handleCopyPublicLink}
                            className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                copied
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                            title="Sao chép link hóa đơn gửi khách hàng"
                        >
                            {copied ? <Check size={13} className="text-emerald-600" /> : <Link2 size={13} className="text-slate-500" />}
                            <span>{copied ? 'Đã chép' : 'Copy Link'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsEmailModalOpen(true)}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                            title="Gửi email hóa đơn cho khách hàng"
                        >
                            <Mail size={13} className="text-emerald-600" />
                            <span>Gửi Email</span>
                        </button>
                    </div>

                    {invoice.status === 'DRAFT' && (
                        <button
                            type="button"
                            onClick={handleApprove}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-600 rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
                        >
                            <CheckCircle2 size={14} />
                            <span>Duyệt &amp; Xuất Kho</span>
                        </button>
                    )}

                    {(invoice.status === 'ISSUED' || invoice.status === 'PARTIAL_PAID') && (
                        <ActionMenuDropdown
                            label="Thu Tiền"
                            icon={<DollarSign size={13} />}
                            variant="primary"
                            widthClass="w-60"
                            sections={[
                                {
                                    label: 'Ghi nhận thanh toán',
                                    items: [
                                        {
                                            id: 'full-payment',
                                            label: 'Đã Thu Đủ Tiền',
                                            description: 'Tất toán 100% giá trị còn lại',
                                            icon: <CheckCircle2 size={14} className="text-emerald-600" />,
                                            variant: 'success',
                                            onClick: handleFullPayment,
                                        },
                                        {
                                            id: 'partial-payment',
                                            label: invoice.status === 'PARTIAL_PAID' ? 'Tiếp Tục Thu (1 Phần)' : 'Thu Một Phần',
                                            description: 'Nhập số tiền khách thanh toán đợt này',
                                            icon: <DollarSign size={14} className="text-amber-600" />,
                                            variant: 'warning',
                                            onClick: openPartialPaymentModal,
                                        },
                                    ],
                                },
                            ]}
                        />
                    )}

                    {invoice.status === 'CANCELLED' && (
                        <button
                            type="button"
                            onClick={handleRestore}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-sky-600 hover:bg-sky-700 text-white border border-sky-600 rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer whitespace-nowrap"
                        >
                            <Undo2 size={14} />
                            <span>Khôi Phục</span>
                        </button>
                    )}

                    <ActionMenuDropdown
                        variant="icon"
                        title="Xuất file & thao tác khác"
                        widthClass="w-64"
                        sections={[
                            {
                                label: 'Xuất file & Biểu mẫu',
                                items: [
                                    {
                                        id: 'excel',
                                        label: 'Xuất file Excel (.xlsx)',
                                        description: 'Tải bảng kê chi tiết hóa đơn',
                                        icon: <FileDown size={14} className="text-emerald-600" />,
                                        onClick: handleExportExcel,
                                    },
                                    {
                                        id: 'handover-serial',
                                        label: 'Xuất BB Bàn Giao & Serial',
                                        description: 'Biên bản bàn giao sản phẩm / dịch vụ kèm bảng kê Serial',
                                        icon: <Barcode size={14} className="text-teal-600" />,
                                        onClick: handleExportSerialsExcel,
                                    },
                                    {
                                        id: 'copy-invoice',
                                        label: 'Tạo bản sao hóa đơn',
                                        description: 'Sao chép thành hóa đơn nháp mới',
                                        icon: <Copy size={14} className="text-slate-500" />,
                                        onClick: () => router.push(`/sales/invoices?copy=${invoice.id}`),
                                    },
                                ],
                            },
                            {
                                label: 'Chăm sóc & Theo dõi',
                                items: [
                                    {
                                        id: 'renewal',
                                        label: 'Tạo lịch Nhắc Gia Hạn',
                                        description: 'Lập công việc nhắc gia hạn dịch vụ định kỳ',
                                        icon: <CalendarClock size={14} className="text-purple-600" />,
                                        onClick: () => setIsRenewalModalOpen(true),
                                    },
                                ],
                            },
                            ...(invoice.status !== 'CANCELLED'
                                ? [
                                      {
                                          label: 'Nguy hiểm',
                                          items: [
                                              {
                                                  id: 'cancel',
                                                  label: 'Hủy Hóa Đơn',
                                                  description: 'Hủy chứng từ và hoàn trả công nợ/tồn kho',
                                                  icon: <XCircle size={14} />,
                                                  variant: 'danger' as const,
                                                  onClick: handleCancel,
                                              },
                                          ],
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </div>
            </div>

            {/* ================= EXECUTIVE PROGRESS & 4-METRIC OVERVIEW STRIP ================= */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    {invoice.status !== 'CANCELLED' ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                            {INVOICE_STEPS.map((step, idx) => {
                                const isDone = idx <= currentStepIndex;
                                const isCurrent = idx === currentStepIndex;
                                return (
                                    <div key={step.key} className="flex flex-col gap-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                                isDone
                                                    ? (idx === 3 ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white')
                                                    : 'bg-slate-100 text-slate-400 border border-slate-200'
                                            }`}>
                                                {isDone ? <Check size={10} strokeWidth={3} /> : idx + 1}
                                            </span>
                                            <span className={`text-xs truncate ${isCurrent ? 'font-bold text-slate-900' : isDone ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>
                                                {step.label}
                                            </span>
                                        </div>
                                        <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                                            <div className={`h-full transition-all duration-300 ${isDone ? (idx === 3 ? 'bg-emerald-500' : 'bg-indigo-600') : 'bg-transparent'}`} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 text-xs text-rose-700 font-semibold">
                            <XCircle size={14} className="text-rose-600 shrink-0" />
                            <span>Hóa đơn này đã bị hủy bỏ (công nợ và tồn kho đã được hoàn tác).</span>
                        </div>
                    )}

                    {isOverdue && (
                        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 shrink-0">
                            <AlertTriangle size={13} className="text-rose-600 shrink-0 animate-pulse" />
                            <span className="text-xs font-semibold tabular-nums">
                                Quá hạn {Math.abs(dueDaysDelta!)} ngày • Còn nợ {formatMoney(remainingAmount)}
                            </span>
                            <button
                                type="button"
                                onClick={openPartialPaymentModal}
                                className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[0.6875rem] font-bold rounded transition-colors cursor-pointer"
                            >
                                Thu ngay
                            </button>
                        </div>
                    )}
                </div>

                {/* 4 Uniform Full-Width Financial KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400 block">Tiền hàng chưa thuế</span>
                        <span className="text-base font-extrabold text-slate-800 tabular-nums mt-0.5 block">{formatMoney(invoice.subTotal)}</span>
                    </div>
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-400 block">Thuế GTGT (VAT)</span>
                        <span className="text-base font-extrabold text-slate-800 tabular-nums mt-0.5 block">{formatMoney(invoice.taxAmount)}</span>
                    </div>
                    <div className="px-4 py-2.5">
                        <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-indigo-700 block">Tổng giá trị hóa đơn</span>
                        <span className="text-base font-extrabold text-indigo-700 tabular-nums mt-0.5 block">{formatMoney(invoice.totalAmount)}</span>
                    </div>
                    <div className={`px-4 py-2.5 ${isCancelled ? 'bg-slate-100/70' : remainingAmount > 0 ? 'bg-rose-50/40' : 'bg-emerald-50/40'}`}>
                        <span className={`text-[0.6875rem] font-semibold uppercase tracking-wider block ${isCancelled ? 'text-slate-500' : remainingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {isCancelled ? 'Hóa đơn đã hủy' : remainingAmount > 0 ? `Còn phải thu (${paidPercentage}% đã thu)` : 'Đã thu đủ 100%'}
                        </span>
                        <span className={`text-base font-extrabold tabular-nums mt-0.5 block ${isCancelled ? 'text-slate-500 line-through' : remainingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {formatMoney(remainingAmount)}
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
                                        Khách hàng / Đơn vị mua hàng
                                    </span>
                                    {invoice.customer && (
                                        <Link
                                            href={`/customers/${invoice.customerId}`}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                                        >
                                            <span>Hồ sơ 360°</span>
                                            <ArrowRight size={11} />
                                        </Link>
                                    )}
                                </div>

                                <div>
                                    <Link
                                        href={`/customers/${invoice.customerId}`}
                                        className="text-sm font-bold text-slate-900 hover:text-emerald-700 transition-colors leading-snug block"
                                    >
                                        {invoice.customer?.name || '—'}
                                    </Link>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500">
                                        {invoice.customer?.code && (
                                            <span>Mã KH: <strong className="font-semibold text-slate-700 tabular-nums">{invoice.customer.code}</strong></span>
                                        )}
                                        {invoice.customer?.taxCode && (
                                            <span>MST: <strong className="font-semibold text-slate-700 tabular-nums">{invoice.customer.taxCode}</strong></span>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-0.5 text-xs text-slate-600">
                                    {(invoice.customer?.contactName || invoice.customer?.phone) && (
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Phone size={12} className="text-slate-400 shrink-0" />
                                            <span className="truncate">
                                                {invoice.customer?.contactName ? `${invoice.customer.contactName} • ` : ''}
                                                <strong className="font-semibold text-slate-700 tabular-nums">{invoice.customer?.phone || '—'}</strong>
                                            </span>
                                            {invoice.customer?.phone && (
                                                <ClickToCallButton phoneNumber={invoice.customer.phone} size="xs" />
                                            )}
                                        </div>
                                    )}
                                    {invoice.customer?.email && (
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Mail size={12} className="text-slate-400 shrink-0" />
                                            <span className="truncate text-slate-600" title={invoice.customer.email}>
                                                {invoice.customer.email}
                                            </span>
                                        </div>
                                    )}
                                    {invoice.customer?.address && (
                                        <div className="sm:col-span-2 flex items-start gap-1.5 text-slate-600">
                                            <MapPin size={12} className="text-slate-400 shrink-0 mt-0.5" />
                                            <span className="leading-snug">{invoice.customer.address}</span>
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
                                        <span className="text-slate-500">Số hóa đơn</span>
                                        <span className="font-bold text-emerald-700 tabular-nums">{invoice.code}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Ngày lập</span>
                                        <span className="font-semibold text-slate-700 tabular-nums">{formatDate(invoice.date)}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Hạn thanh toán</span>
                                        <span className={`font-semibold tabular-nums ${isOverdue ? 'text-rose-600' : 'text-slate-700'}`}>
                                            {formatDate(invoice.dueDate)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 py-1">
                                        <span className="text-slate-500">Phụ trách / Lập</span>
                                        <span className="font-semibold text-slate-700 truncate max-w-[180px]">
                                            {invoice.salesperson?.name || invoice.creator?.name || '—'}
                                        </span>
                                    </div>
                                    {invoice.order && (
                                        <div className="flex items-center justify-between gap-3 py-1">
                                            <span className="text-slate-500">Đơn hàng gốc</span>
                                            <Link href={`/sales/orders/${invoice.order.id}`} className="font-bold text-sky-700 hover:underline tabular-nums">
                                                {invoice.order.code}
                                            </Link>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* 2. Balanced Compact Line Items Table */}
                        <div className="px-4 py-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-bold text-slate-900 m-0">
                                        Danh mục Hàng hóa / Dịch vụ
                                    </h2>
                                    <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-slate-100 text-slate-600 tabular-nums">
                                        {invoice.items?.length || 0} dòng
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 text-[0.6875rem]">
                                    {isSavingOrder ? (
                                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                                            <Loader2 size={11} className="animate-spin" /> Đang lưu thứ tự...
                                        </span>
                                    ) : reorderSuccessToast ? (
                                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                                            <CheckCircle2 size={11} /> Đã lưu thứ tự mới
                                        </span>
                                    ) : (
                                        <span className="text-slate-400 hidden sm:inline">Kéo thả ⋮⋮ để sắp xếp dòng</span>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto w-full rounded-lg border border-slate-200">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                        <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[0.6875rem] font-bold uppercase tracking-wider">
                                            <th className="py-2 px-2 w-[56px] text-center">STT</th>
                                            <th className="py-2 px-3">Tên Sản Phẩm / Dịch Vụ</th>
                                            <th className="py-2 px-2.5 text-center w-[86px]">Số Lượng</th>
                                            <th className="py-2 px-3 text-right w-[116px]">Đơn Giá</th>
                                            <th className="py-2 px-2 text-center w-[72px]">Thuế VAT</th>
                                            <th className="py-2 px-3 text-right w-[124px]">Thành Tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {invoice.items?.map((item: any, idx: number) => {
                                            const isDragging = draggedItemIndex === idx;
                                            const isDragOver = dragOverItemIndex === idx;
                                            const rowPy = item.isSubItem ? 'py-1.5' : 'py-2';
                                            return (
                                                <tr
                                                    key={item.id || idx}
                                                    draggable
                                                    onDragStart={(e) => handleItemDragStart(e, idx)}
                                                    onDragOver={(e) => handleItemDragOver(e, idx)}
                                                    onDrop={(e) => handleItemDrop(e, idx)}
                                                    onDragEnd={handleItemDragEnd}
                                                    className={`transition-colors group ${
                                                        isDragging
                                                            ? 'opacity-40 bg-emerald-50/50'
                                                            : isDragOver
                                                                ? 'bg-emerald-50 border-t-2 border-emerald-500'
                                                                : item.isSubItem
                                                                    ? 'bg-slate-50/40 hover:bg-slate-50/80'
                                                                    : 'hover:bg-slate-50/80'
                                                    }`}
                                                >
                                                    <td className={`${rowPy} px-1.5 text-center align-top`}>
                                                        <div className="inline-flex items-center justify-center gap-0.5">
                                                            <div
                                                                className="cursor-grab active:cursor-grabbing text-slate-300 group-hover:text-emerald-600 p-0.5 rounded leading-none"
                                                                title="Kéo thả để sắp xếp"
                                                            >
                                                                <GripVertical size={12} />
                                                            </div>
                                                            <span className="text-slate-400 font-medium text-xs min-w-[14px] text-center tabular-nums">
                                                                {item.isSubItem ? '—' : computeMainItemNumbers(invoice.items)[idx]}
                                                            </span>
                                                            <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity -my-1">
                                                                <button
                                                                    type="button"
                                                                    disabled={idx === 0}
                                                                    onClick={() => moveItem(idx, 'up')}
                                                                    className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none"
                                                                    title="Di chuyển lên"
                                                                >
                                                                    <ChevronUp size={9} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={idx === (invoice.items?.length || 0) - 1}
                                                                    onClick={() => moveItem(idx, 'down')}
                                                                    className="h-3 w-3 flex items-center justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-20 cursor-pointer leading-none"
                                                                    title="Di chuyển xuống"
                                                                >
                                                                    <ChevronDown size={9} />
                                                                </button>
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
                                                                        <span className="text-[0.6875rem] font-normal text-slate-400 tabular-nums">
                                                                            {item.product.sku}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {item.description && (
                                                                    <div className="text-[0.6875rem] text-slate-400 mt-0.5 whitespace-pre-wrap leading-snug">
                                                                        {item.description}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className={`${rowPy} px-2.5 text-center align-top font-semibold text-slate-800 whitespace-nowrap tabular-nums`}>
                                                        {item.quantity} <span className="text-[0.6875rem] font-normal text-slate-500">{item.unit || item.product?.unit || ''}</span>
                                                    </td>
                                                    <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.unitPrice ? 'text-slate-400' : 'text-slate-700'}`}>
                                                        {formatMoney(item.unitPrice)}
                                                    </td>
                                                    <td className={`${rowPy} px-2 text-center align-top`}>
                                                        <TaxBadge rate={item.taxRate} className="!text-[0.6875rem] !px-1.5 !py-px" />
                                                    </td>
                                                    <td className={`${rowPy} px-3 text-right align-top whitespace-nowrap tabular-nums ${item.isSubItem && !item.totalPrice ? 'text-slate-400 font-normal' : 'font-bold text-slate-900'}`}>
                                                        {formatMoney(item.totalPrice)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* 3. Integrated Document Footer: Notes & Bank (Left) + Financial Summary (Right) */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1 items-start">
                                <div className="md:col-span-7 space-y-2.5">
                                    {invoice.notes && (
                                        <div className="p-3 rounded-lg bg-amber-50/50 border-l-3 border-l-amber-400 border border-amber-200/70 space-y-1">
                                            <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-amber-800 block">
                                                Ghi chú hóa đơn
                                            </span>
                                            <div className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">{invoice.notes}</div>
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
                                                            toast.success('Đã sao chép thông tin chuyển khoản');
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
                                    <div className="w-full md:max-w-[300px] bg-slate-50/80 rounded-lg p-3.5 border border-slate-200/90 space-y-1.5 text-xs">
                                        <div className="flex justify-between text-slate-500">
                                            <span>Tiền hàng (chưa thuế)</span>
                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(invoice.subTotal)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-500">
                                            <span>Thuế GTGT (VAT)</span>
                                            <span className="font-semibold text-slate-800 tabular-nums">{formatMoney(invoice.taxAmount)}</span>
                                        </div>
                                        <div className="pt-2 mt-1 border-t border-slate-200 flex justify-between items-center font-bold text-slate-900">
                                            <span>Tổng cộng hóa đơn</span>
                                            <span className="text-sm font-extrabold text-slate-900 tabular-nums">{formatMoney(invoice.totalAmount)}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-slate-500">
                                            <span>Đã thanh toán</span>
                                            <span className="font-semibold text-emerald-700 tabular-nums">{formatMoney(invoice.paidAmount || 0)}</span>
                                        </div>
                                        <div className="pt-2 mt-1 border-t border-slate-200 flex justify-between items-center">
                                            <span className="text-[0.6875rem] font-bold text-slate-900 uppercase tracking-wider">Còn phải thu</span>
                                            <span className={`text-base font-extrabold tabular-nums ${remainingAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                                {formatMoney(remainingAmount)}
                                            </span>
                                        </div>
                                    </div>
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
                                        invoice.customerSignature ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'
                                    }`}>
                                        Khách hàng: {invoice.customerSignature ? 'Đã ký' : 'Chờ ký'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${
                                        invoice.companySignature ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-500 border-slate-200'
                                    }`}>
                                        Công ty: {invoice.companySignature ? 'Đã ký' : 'Chưa ký'}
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
                                        entityType="SALES_INVOICE"
                                        entityId={invoice.id}
                                        role="CUSTOMER"
                                        title="ĐẠI DIỆN KHÁCH HÀNG"
                                        subtitle="(Ký xác nhận qua link online)"
                                        canSign={false}
                                        initialSignature={invoice.customerSignature}
                                        initialSignedAt={invoice.customerSignedAt}
                                        metadata={{
                                            ip: invoice.customerSignIP,
                                            device: invoice.customerSignDevice,
                                            location: invoice.customerSignLocation
                                        }}
                                    />
                                    <DocumentSignatureBlock
                                        entityType="SALES_INVOICE"
                                        entityId={invoice.id}
                                        role="COMPANY"
                                        title="NGƯỜI LẬP HÓA ĐƠN"
                                        subtitle="(Ký xác nhận nội bộ)"
                                        canSign={true}
                                        initialSignature={invoice.companySignature}
                                        initialSignedAt={invoice.companySignedAt}
                                        signerName={invoice.creator?.name}
                                        companySignerId={session?.user?.id}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Dedicated Serials / IMEI Card (Only rendered when invoice has serials) */}
                    {serialItems.length > 0 && (
                        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                        <Barcode size={15} />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 m-0">
                                            Bảng Kê Số Serial / IMEI Bàn Giao
                                            <span className="text-[0.6875rem] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold tabular-nums">
                                                {totalSerials} thiết bị
                                            </span>
                                        </h3>
                                        <p className="text-xs text-slate-500 mt-0.5 m-0">
                                            Mã định danh gán cho khách hàng theo hóa đơn này (dùng bàn giao &amp; bảo hành)
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setShowSerialsPdfModal(true)}
                                        className="inline-flex items-center gap-1.5 h-7 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                                    >
                                        <FileText size={12} />
                                        <span>BB Bàn Giao (PDF)</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleExportSerialsExcel}
                                        className="inline-flex items-center gap-1.5 h-7 px-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                                    >
                                        <Barcode size={12} />
                                        <span>Excel</span>
                                    </button>
                                </div>
                            </div>

                            <div className="overflow-x-auto rounded-lg border border-slate-200">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-bold uppercase text-[0.6875rem] tracking-wider">
                                            <th className="py-2 px-2.5 text-center w-10">STT</th>
                                            <th className="py-2 px-3">Sản Phẩm &amp; SKU</th>
                                            <th className="py-2 px-2.5 text-center w-14">SL</th>
                                            <th className="py-2 px-3">Số Serial / IMEI</th>
                                            <th className="py-2 px-2.5 text-center w-24">Bảo Hành</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {serialItems.map((item: any, sIdx: number) => {
                                            let snList: string[] = [];
                                            try { snList = JSON.parse(item.serials); } catch {}
                                            return (
                                                <tr key={item.id || sIdx} className="hover:bg-slate-50/60">
                                                    <td className="py-2 px-2.5 text-center text-slate-400 tabular-nums">{sIdx + 1}</td>
                                                    <td className="py-2 px-3">
                                                        <span className="font-semibold text-slate-800">{item.productName || item.customName || item.product?.name}</span>
                                                        {item.product?.sku && <span className="text-[0.6875rem] text-slate-400 ml-2 tabular-nums">{item.product.sku}</span>}
                                                    </td>
                                                    <td className="py-2 px-2.5 text-center font-semibold text-slate-800 tabular-nums">{snList.length}</td>
                                                    <td className="py-2 px-3">
                                                        <div className="flex flex-wrap gap-1">
                                                            {snList.map((sn: string, idx: number) => (
                                                                <span key={idx} className="text-[0.6875rem] px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-semibold tabular-nums">
                                                                    {sn}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </td>
                                                    <td className="py-2 px-2.5 text-center text-emerald-700 font-semibold">12 tháng</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Secondary Audit Tabs Card: Email Logs & Managers */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                        <div className="flex border-b border-slate-200 bg-slate-50/70 px-4 pt-2 gap-1.5">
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
                                    {invoice.emailLogs?.length || 0}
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
                                    {invoice.managers?.length || 0}
                                </span>
                            </button>
                        </div>
                        <div className="p-4">
                            {activeSecondaryTab === 'emailLogs' && <EmailLogTable emailLogs={invoice.emailLogs || []} />}
                            {activeSecondaryTab === 'managers' && (
                                <DocumentManagersPanel
                                    documentId={invoice.id}
                                    managers={invoice.managers || []}
                                    users={users || []}
                                    currentUserRole={session?.user?.role || 'USER'}
                                    onAssign={assignSalesInvoiceManagers}
                                    onRemove={removeSalesInvoiceManager}
                                />
                            )}
                        </div>
                    </div>
                </div>

                {/* ================= RIGHT OPERATIONS RAIL (4/12 on lg, 3/12 on 2xl) ================= */}
                <div className="lg:col-span-4 2xl:col-span-3 lg:sticky lg:top-20 space-y-3.5">
                    {/* Signature Emerald Payment & Debt Summary Card */}
                    <div className="relative rounded-xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white shadow-md shadow-emerald-950/15 ring-1 ring-inset ring-white/15 overflow-hidden">
                        {/* Subtle ambient top-right highlight */}
                        <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl" />

                        <div className="relative p-3.5 space-y-2.5">
                            {/* Compact Header */}
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <div className="w-5 h-5 rounded-md bg-white/15 border border-white/15 flex items-center justify-center shrink-0">
                                        <CreditCard size={11} className="text-emerald-100" />
                                    </div>
                                    <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-emerald-100">
                                        Tình trạng thanh toán
                                    </span>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold tabular-nums border ${
                                    paidPercentage >= 100
                                        ? 'bg-emerald-400/25 text-emerald-50 border-emerald-300/35'
                                        : isOverdue
                                            ? 'bg-rose-500/30 text-rose-100 border-rose-300/40'
                                            : 'bg-white/15 text-emerald-50 border-white/20'
                                }`}>
                                    {isOverdue && remainingAmount > 0 ? `Quá hạn • ${paidPercentage}%` : `${paidPercentage}%`}
                                </span>
                            </div>

                            {/* Remaining Balance */}
                            <div>
                                <span className="text-[0.6875rem] font-medium text-emerald-100/75 block">
                                    {remainingAmount > 0 ? 'Còn phải thanh toán' : 'Đã tất toán đủ 100%'}
                                </span>
                                <div className="text-lg font-extrabold tracking-tight text-white mt-0.5 tabular-nums">
                                    {formatMoney(remainingAmount)}
                                </div>
                            </div>

                            {/* Slim Progress Bar & Inline Breakdown */}
                            <div className="space-y-1">
                                <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-emerald-300 transition-all duration-500"
                                        style={{ width: `${paidPercentage}%` }}
                                    />
                                </div>
                                <div className="flex items-center justify-between text-xs text-emerald-100/80 tabular-nums">
                                    <span>Đã thu: <strong className="font-semibold text-emerald-200">{formatMoney(invoice.paidAmount || 0)}</strong></span>
                                    <span>Tổng: <strong className="font-semibold text-white">{formatMoney(invoice.totalAmount)}</strong></span>
                                </div>
                            </div>

                            {/* Sleek Action Buttons */}
                            {remainingAmount > 0 && invoice.status !== 'CANCELLED' && (
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    {(invoice.status === 'ISSUED' || invoice.status === 'PARTIAL_PAID') && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={openPartialPaymentModal}
                                                className="flex-1 h-8 px-2.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-colors border border-white/20 cursor-pointer text-center whitespace-nowrap"
                                            >
                                                Thu 1 phần
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleFullPayment}
                                                className="flex-1 h-8 px-2.5 bg-white hover:bg-emerald-50 text-emerald-900 rounded-lg text-xs font-bold transition-colors cursor-pointer text-center whitespace-nowrap shadow-xs"
                                            >
                                                Đã thu đủ
                                            </button>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setIsQrModalOpen(true)}
                                        className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 bg-black/20 hover:bg-black/30 text-emerald-100 hover:text-white rounded-lg text-xs font-semibold transition-colors border border-white/15 cursor-pointer"
                                        title="Mở mã VietQR thanh toán khổ lớn"
                                    >
                                        <QrCode size={13} className="text-emerald-200" />
                                        <span>VietQR</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Unified Tabbed Operations Workspace */}
                    <div className="space-y-3">
                        <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 grid grid-cols-4 gap-1">
                            {[
                                { id: 'tasks', label: 'Việc', count: invoice.tasks?.length || 0, icon: CheckSquare },
                                { id: 'notes', label: 'Ghi chú', count: invoice.invoiceNotes?.length || 0, icon: MessageSquare },
                                { id: 'payments', label: 'Thu tiền', count: invoice.allocations?.length || 0, icon: Receipt },
                                { id: 'history', label: 'Lịch sử', count: invoice.activityLogs?.length || 0, icon: History },
                            ].map((tab) => {
                                const IconComp = tab.icon;
                                const isActive = activeRailTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveRailTab(tab.id as any)}
                                        className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            isActive
                                                ? 'bg-white text-emerald-700 shadow-2xs border border-slate-200/80'
                                                : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1">
                                            <IconComp size={13} />
                                            <span>{tab.label}</span>
                                        </div>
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
                                    initialTasks={invoice.tasks || []}
                                    users={users || []}
                                    entityType="SALES_INVOICE"
                                    entityId={invoice.id}
                                />
                            </div>
                        )}

                        {activeRailTab === 'notes' && (
                            <SalesInvoiceNotes
                                invoiceId={invoice.id}
                                notes={invoice.invoiceNotes || []}
                                currentUserId={session?.user?.id || ''}
                                currentUserRole={session?.user?.role || ''}
                            />
                        )}

                        {activeRailTab === 'payments' && (
                            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                        <Receipt size={15} className="text-emerald-600" />
                                        Phiếu thu đã ghi nhận
                                    </span>
                                    {remainingAmount > 0 && (invoice.status === 'ISSUED' || invoice.status === 'PARTIAL_PAID') && (
                                        <button
                                            type="button"
                                            onClick={openPartialPaymentModal}
                                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer"
                                        >
                                            + Thu tiền
                                        </button>
                                    )}
                                </div>

                                <div className="p-3.5">
                                    {invoice.allocations && invoice.allocations.length > 0 ? (
                                        <div className="space-y-2 max-h-[400px] overflow-y-auto pr-0.5 custom-scrollbar">
                                            {invoice.allocations.map((alloc: any, idx: number) => (
                                                <Link
                                                    key={idx}
                                                    href={alloc.payment?.id ? `/sales/payments/${alloc.payment.id}` : '#'}
                                                    className="p-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50 flex items-center justify-between transition-colors"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-slate-900 tabular-nums">
                                                            {alloc.payment?.code || 'Phiếu Thu'}
                                                        </div>
                                                        <div className="text-[0.6875rem] text-slate-500 mt-0.5 tabular-nums">
                                                            {formatDate(alloc.payment?.date)} • {alloc.payment?.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : alloc.payment?.paymentMethod === 'CREDIT_CARD' ? 'Thẻ / POS' : 'Tiền mặt'}
                                                        </div>
                                                    </div>
                                                    <span className="font-bold text-xs text-emerald-700 shrink-0 tabular-nums">
                                                        +{formatMoney(alloc.amount)}
                                                    </span>
                                                </Link>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="py-6 text-center text-xs text-slate-400">
                                            Chưa có phiếu thu nào cho hóa đơn này.
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {activeRailTab === 'history' && (
                            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                                <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                        <History size={14} className="text-emerald-600" />
                                        Nhật ký thao tác
                                    </span>
                                    <span className="text-xs font-semibold text-slate-400 tabular-nums">
                                        {invoice.activityLogs?.length || 0}
                                    </span>
                                </div>
                                <div className="p-3.5 space-y-2.5 max-h-[440px] overflow-y-auto custom-scrollbar">
                                    {invoice.activityLogs && invoice.activityLogs.length > 0 ? (
                                        invoice.activityLogs.map((log: any, idx: number) => (
                                            <div key={idx} className="flex items-start gap-2.5 text-xs">
                                                <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-bold text-[0.6875rem] flex items-center justify-center shrink-0 mt-0.5 border border-slate-200">
                                                    {log.user?.name ? getInitials(log.user.name) : '?'}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-slate-800 font-medium leading-snug">
                                                        {log.action === 'CREATED' || log.action === 'TẠO_HÓA_ĐƠN' ? 'Khởi tạo bởi ' :
                                                         log.action === 'UPDATED' || log.action === 'CẬP_NHẬT' ? 'Cập nhật bởi ' :
                                                         log.action === 'STATUS_CHANGED' || log.action === 'CẬP_NHẬT_TRẠNG_THÁI' || log.action === 'APPROVED' ? 'Duyệt / đổi trạng thái bởi ' : 'Thao tác bởi '}
                                                        <strong className="font-bold text-slate-900">{log.user?.name || 'Hệ thống'}</strong>
                                                    </div>
                                                    {log.details && (
                                                        <div className="text-slate-600 text-xs mt-1 bg-slate-50 p-2 rounded-lg border border-slate-200/70 leading-relaxed">
                                                            {(() => {
                                                                try {
                                                                    const parsed = JSON.parse(log.details);
                                                                    if (parsed.type === 'UPDATE_DIFF') {
                                                                        return (
                                                                            <div>
                                                                                <div>{parsed.summary}</div>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => setDiffModal({ isOpen: true, changes: parsed.changes })}
                                                                                    className="text-emerald-700 hover:underline font-bold mt-1 block cursor-pointer"
                                                                                >
                                                                                    Xem chi tiết thay đổi
                                                                                </button>
                                                                            </div>
                                                                        );
                                                                    }
                                                                } catch {
                                                                    return log.details;
                                                                }
                                                                return log.details;
                                                            })()}
                                                        </div>
                                                    )}
                                                    <div className="text-xs text-slate-400 mt-1 tabular-nums">
                                                        {formatDateTime(log.createdAt)}
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-sm text-slate-400 py-6 text-center">
                                            Chưa có nhật ký ghi nhận.
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Diff Modal */}
            <Modal isOpen={diffModal.isOpen} onClose={() => setDiffModal({ ...diffModal, isOpen: false })} title="Chi Tiết Điều Chỉnh / Cập Nhật">
                <div className="p-2 max-h-[60vh] overflow-y-auto space-y-2">
                    <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                        {diffModal.changes.map((change, i) => (
                            <li key={i} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200" dangerouslySetInnerHTML={{
                                __html: change.replace(/\*\*(.*?)\*\*/g, '<strong class="text-slate-900 font-bold">$1</strong>')
                            }} />
                        ))}
                    </ul>
                </div>
            </Modal>

            {/* Payment Modal */}
            <Modal isOpen={isPaymentModalOpen} onClose={() => setIsPaymentModalOpen(false)} title="Ghi Nhận Thu Tiền Hóa Đơn">
                <div className="space-y-4 p-1">
                    {/* Summary box */}
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <div className="flex justify-between text-slate-600">
                            <span>Tổng Hóa Đơn:</span>
                            <span className="font-mono font-bold text-slate-900">{formatMoney(invoice.totalAmount)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>Đã thu trước đó:</span>
                            <span className="font-mono font-bold text-emerald-700">{formatMoney(invoice.paidAmount || 0)}</span>
                        </div>
                        <div className="h-px bg-slate-200 my-1" />
                        <div className="flex justify-between text-slate-900 font-bold">
                            <span className="uppercase tracking-wider">Còn Phải Thu:</span>
                            <span className="font-mono text-base font-black text-rose-600">{formatMoney(remainingAmount)}</span>
                        </div>
                    </div>

                    {/* Amount Input */}
                    <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                            <label className="block text-xs font-bold text-slate-700">Số tiền thực thu (VNĐ) <span className="text-rose-500">*</span></label>
                            <button
                                type="button"
                                onClick={() => setPaymentData({ ...paymentData, amount: remainingAmount })}
                                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                            >
                                Điền hết nợ ({formatMoney(remainingAmount)})
                            </button>
                        </div>
                        <input
                            type="number"
                            step="any"
                            value={paymentData.amount || ''}
                            onChange={(e) => setPaymentData({ ...paymentData, amount: Number(e.target.value) })}
                            className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                            placeholder="Nhập số tiền..."
                        />
                    </div>

                    {/* Method */}
                    <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-700">Hình thức thanh toán</label>
                        <select
                            value={paymentData.method}
                            onChange={(e) => setPaymentData({ ...paymentData, method: e.target.value })}
                            className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer shadow-2xs"
                        >
                            <option value="BANK_TRANSFER">Chuyển khoản Ngân hàng</option>
                            <option value="CASH">Tiền mặt</option>
                            <option value="CREDIT_CARD">Thẻ tín dụng / POS</option>
                        </select>
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-700">Ghi chú phiếu thu</label>
                        <textarea
                            rows={2}
                            value={paymentData.notes}
                            onChange={(e) => setPaymentData({ ...paymentData, notes: e.target.value })}
                            placeholder="Nhập ghi chú thanh toán..."
                            className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-500 shadow-2xs"
                        />
                    </div>

                    <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsPaymentModalOpen(false)}
                            className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmitPayment}
                            className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                        >
                            <CheckCircle2 size={14} />
                            <span>Xác Nhận & Lưu Phiếu Thu</span>
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Action Confirmation Modal */}
            {actionModal && (
                <Modal isOpen={actionModal.isOpen} onClose={() => setActionModal(null)} title={actionModal.title}>
                    <div className="space-y-4 p-1">
                        <div className="flex items-center gap-3">
                            {actionModal.icon}
                            <div className="flex-1 min-w-0">
                                {actionModal.message}
                            </div>
                        </div>

                        <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setActionModal(null)}
                                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                                disabled={isActioning}
                            >
                                {actionModal.cancelLabel || 'Hủy bỏ'}
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    setIsActioning(true);
                                    try {
                                        await actionModal.action();
                                        setActionModal(null);
                                    } finally {
                                        setIsActioning(false);
                                    }
                                }}
                                className={`h-9 px-4 text-xs font-semibold text-white rounded-xl shadow-xs cursor-pointer inline-flex items-center justify-center gap-1.5 min-w-[104px] transition-colors disabled:opacity-50 ${
                                    actionModal.confirmVariant === 'danger'
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : actionModal.confirmVariant === 'success'
                                            ? 'bg-emerald-600 hover:bg-emerald-700'
                                            : 'bg-blue-600 hover:bg-blue-700'
                                }`}
                                disabled={isActioning}
                            >
                                {isActioning ? 'Đang xử lý...' : (actionModal.confirmLabel || 'Xác nhận')}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Send Email Modal */}
            <SendEmailModal
                isOpen={isEmailModalOpen}
                onClose={() => setIsEmailModalOpen(false)}
                templates={emailTemplates || []}
                moduleType="INVOICE"
                variablesData={{
                    invoiceCode: invoice.code,
                    customerName: invoice.customer?.name || '---',
                    totalAmount: formatMoney(invoice.totalAmount),
                    remainingAmount: formatMoney(remainingAmount),
                    dueDate: formatDate(invoice.dueDate),
                    link: signedPublicUrl || (typeof window !== 'undefined' ? `${window.location.origin}/public/sales/invoice/${invoice.id}` : '')
                }}
                onSend={async (emailData) => {
                    const res = await sendInvoiceEmail(invoice.id, emailData.to, emailData.subject, emailData.htmlBody);
                    if (res?.success) toast.success("Đã gửi email thông báo thành công!");
                    else toast.error("Lỗi khi gửi email: " + res?.error);
                }}
            />

            {/* Renewal Reminder Modal */}
            <InvoiceRenewalReminderModal
                isOpen={isRenewalModalOpen}
                onClose={() => setIsRenewalModalOpen(false)}
                invoice={invoice}
                users={users}
                currentUserId={session?.user?.id}
                onSuccess={() => {
                    toast.success('Đã tạo công việc nhắc gia hạn thành công!');
                    router.refresh();
                }}
            />

            {/* Serials Handover PDF Modal */}
            <SerialsHandoverPdfModal
                isOpen={showSerialsPdfModal}
                onClose={() => setShowSerialsPdfModal(false)}
                invoice={invoice}
                settings={settings}
            />

            {/* VietQR Large Scannable Modal */}
            <Modal
                isOpen={isQrModalOpen && invoice.status !== 'CANCELLED' && remainingAmount > 0}
                onClose={() => setIsQrModalOpen(false)}
                title={
                    <span className="flex items-center gap-2">
                        <QrCode size={17} className="text-indigo-600" />
                        <span>Mã VietQR Thanh Toán — {invoice.code}</span>
                    </span>
                }
                maxWidth="520px"
                closeOnBackdropClick
            >
                {bankInfo?.accountNumber ? (() => {
                    const qrMemo = `TT ${invoice.code}`;
                    const qrAmount = Math.round(remainingAmount);
                    const qrOnlyUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankInfo.bankBin)}-${encodeURIComponent(bankInfo.accountNumber)}-qr_only.png?amount=${qrAmount}&addInfo=${encodeURIComponent(qrMemo)}&accountName=${encodeURIComponent(bankInfo.accountName || '')}`;
                    const compactCardUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankInfo.bankBin)}-${encodeURIComponent(bankInfo.accountNumber)}-compact2.png?amount=${qrAmount}&addInfo=${encodeURIComponent(qrMemo)}&accountName=${encodeURIComponent(bankInfo.accountName || '')}`;
                    const activeQrUrl = qrTemplate === 'qr_only' ? qrOnlyUrl : compactCardUrl;

                    const copyVal = (key: string, text: string, label: string) => {
                        navigator.clipboard.writeText(text);
                        setCopiedField(key);
                        toast.success(`Đã sao chép ${label}`);
                        setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1800);
                    };

                    return (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-500">Chế độ hiển thị QR:</span>
                                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                                    <button
                                        type="button"
                                        onClick={() => setQrTemplate('qr_only')}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            qrTemplate === 'qr_only' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        QR Lớn (Dễ quét)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQrTemplate('compact2')}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            qrTemplate === 'compact2' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Thẻ VietQR (Gửi khách)
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                <div className="bg-white p-3.5 rounded-2xl border border-indigo-200 shadow-sm flex items-center justify-center">
                                    <img
                                        src={activeQrUrl}
                                        alt={`VietQR ${invoice.code}`}
                                        className={qrTemplate === 'qr_only' ? 'w-64 h-64 sm:w-72 sm:h-72 object-contain' : 'w-72 sm:w-80 h-auto object-contain'}
                                    />
                                </div>
                                <p className="text-[11px] text-slate-500 mt-2.5 text-center m-0">
                                    Quét mã bằng ứng dụng Ngân hàng để điền sẵn số tiền và nội dung chuyển khoản.
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Ngân hàng</span>
                                    <strong className="text-slate-900">{bankInfo.bankName || bankInfo.bankBin}</strong>
                                </div>
                                {bankInfo.accountName && (
                                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                        <span className="text-slate-500">Chủ tài khoản</span>
                                        <strong className="text-slate-900 text-right">{bankInfo.accountName}</strong>
                                    </div>
                                )}
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Số tài khoản</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-slate-900 text-[13px]">{bankInfo.accountNumber}</strong>
                                        <button type="button" onClick={() => copyVal('account', bankInfo.accountNumber, 'số tài khoản')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer">
                                            {copiedField === 'account' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'account' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Số tiền còn thu</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-rose-600 text-sm font-black">{formatMoney(remainingAmount)}</strong>
                                        <button type="button" onClick={() => copyVal('amount', String(qrAmount), 'số tiền')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer">
                                            {copiedField === 'amount' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'amount' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between py-1">
                                    <span className="text-slate-500">Nội dung CK</span>
                                    <div className="flex items-center gap-2">
                                        <strong className="font-mono text-emerald-700">{qrMemo}</strong>
                                        <button type="button" onClick={() => copyVal('memo', qrMemo, 'nội dung chuyển khoản')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-semibold cursor-pointer">
                                            {copiedField === 'memo' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                            <span>{copiedField === 'memo' ? 'Đã chép' : 'Chép'}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => copyVal('all', `STK: ${bankInfo.accountNumber} (${bankInfo.bankName || bankInfo.bankBin})${bankInfo.accountName ? ` - ${bankInfo.accountName}` : ''} - So tien: ${qrAmount} VND - Noi dung: ${qrMemo}`, 'thông tin chuyển khoản')}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                >
                                    <Copy size={13} />
                                    <span>Chép thông tin CK</span>
                                </button>
                                <div className="flex items-center gap-2">
                                    <a href={compactCardUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50">
                                        <Download size={13} />
                                        <span>Mở ảnh gửi khách</span>
                                    </a>
                                    <button type="button" onClick={() => setIsQrModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer">
                                        Đóng
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })() : (
                    <div className="text-xs text-slate-600 py-6 text-center">
                        Chưa cấu hình Tài khoản Ngân hàng công ty trong mục Kế toán / Tài khoản &amp; Quỹ hoặc Thiết lập chung.
                    </div>
                )}
            </Modal>
        </div>
    );
}
