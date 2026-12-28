'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import { Button } from '@/app/components/ui/Button';
import { toast } from '@/app/components/providers/ToastProvider';
import {
    downloadCustomerImportTemplate,
    parseCustomersFromExcel,
    type ParsedCustomerImportRow,
} from '@/lib/utils/customer-excel';
import {
    bulkImportCustomers,
    type BulkImportCustomerItem,
    type BulkImportCustomersResult,
} from './actions';
import {
    UploadCloud,
    FileSpreadsheet,
    Download,
    AlertTriangle,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Check,
    SkipForward,
    PlusCircle,
    ArrowLeft,
} from 'lucide-react';

type ConflictType = 'NONE' | 'DUPLICATE_CODE' | 'DUPLICATE_TAX' | 'DUPLICATE_PHONE' | 'DUPLICATE_EMAIL' | 'DUPLICATE_IN_FILE' | 'INVALID';
type RowAction = 'CREATE' | 'UPDATE' | 'SKIP';

interface AnalyzedCustomerRow extends ParsedCustomerImportRow {
    conflictType: ConflictType;
    conflictReason?: string;
    matchedExisting?: {
        id: string;
        code?: string | null;
        name: string;
        taxCode?: string | null;
        phone?: string | null;
    };
    action: RowAction;
}

interface CustomerImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    existingCustomers: any[];
    onImportSuccess: () => void;
}

function normPhone(p?: string | null): string {
    if (!p) return '';
    let d = p.replace(/\D/g, '');
    if (d.startsWith('84') && d.length >= 10) d = '0' + d.slice(2);
    return d;
}

export function CustomerImportModal({
    isOpen,
    onClose,
    existingCustomers,
    onImportSuccess,
}: CustomerImportModalProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [step, setStep] = useState<'upload' | 'review' | 'result'>('upload');
    const [fileName, setFileName] = useState('');
    const [isParsing, setIsParsing] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [rows, setRows] = useState<AnalyzedCustomerRow[]>([]);
    const [filterMode, setFilterMode] = useState<'ALL' | 'CONFLICT' | 'NEW' | 'ERROR'>('ALL');
    const [importResult, setImportResult] = useState<BulkImportCustomersResult | null>(null);

    const lookupMaps = useMemo(() => {
        const byCode = new Map<string, any>();
        const byTax = new Map<string, any>();
        const byPhone = new Map<string, any>();
        const byEmail = new Map<string, any>();

        existingCustomers.forEach((c) => {
            if (c.code) byCode.set(String(c.code).trim().toUpperCase(), c);
            if (c.taxCode) byTax.set(String(c.taxCode).replace(/\s+/g, ''), c);
            const p = normPhone(c.phone);
            if (p.length >= 9 && !byPhone.has(p)) byPhone.set(p, c);
            if (c.email) byEmail.set(String(c.email).trim().toLowerCase(), c);
        });
        return { byCode, byTax, byPhone, byEmail };
    }, [existingCustomers]);

    const resetState = () => {
        setStep('upload');
        setFileName('');
        setRows([]);
        setFilterMode('ALL');
        setImportResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    const handleFileSelected = async (file?: File | null) => {
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.xlsx')) {
            toast.error('Vui lòng chọn file Excel định dạng .xlsx');
            return;
        }

        try {
            setIsParsing(true);
            const parsed = await parseCustomersFromExcel(file);
            if (parsed.length === 0) {
                toast.error('Không tìm thấy dòng dữ liệu khách hàng nào trong file Excel.');
                return;
            }

            const seenCodes = new Map<string, number>();
            const seenTax = new Map<string, number>();

            const analyzed: AnalyzedCustomerRow[] = parsed.map((row) => {
                if (row.validationError) {
                    return { ...row, conflictType: 'INVALID', conflictReason: row.validationError, action: 'SKIP' };
                }

                // Duplicate inside same file
                if (row.code && seenCodes.has(row.code)) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_IN_FILE',
                        conflictReason: `Trùng Mã KH với dòng ${seenCodes.get(row.code)} trong cùng file`,
                        action: 'SKIP',
                    };
                }
                if (row.code) seenCodes.set(row.code, row.rowNumber);

                const cleanTax = row.taxCode.replace(/\s+/g, '');
                if (cleanTax && seenTax.has(cleanTax)) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_IN_FILE',
                        conflictReason: `Trùng MST với dòng ${seenTax.get(cleanTax)} trong cùng file`,
                        action: 'SKIP',
                    };
                }
                if (cleanTax) seenTax.set(cleanTax, row.rowNumber);

                // Match against DB: Code -> TaxCode -> Phone -> Email
                const mCode = row.code ? lookupMaps.byCode.get(row.code) : null;
                if (mCode) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_CODE',
                        conflictReason: `Trùng Mã KH với [${mCode.code}] ${mCode.name}`,
                        matchedExisting: { id: mCode.id, code: mCode.code, name: mCode.name, taxCode: mCode.taxCode, phone: mCode.phone },
                        action: 'SKIP',
                    };
                }

                const mTax = cleanTax ? lookupMaps.byTax.get(cleanTax) : null;
                if (mTax) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_TAX',
                        conflictReason: `Trùng MST ${cleanTax} với ${mTax.name}`,
                        matchedExisting: { id: mTax.id, code: mTax.code, name: mTax.name, taxCode: mTax.taxCode, phone: mTax.phone },
                        action: 'SKIP',
                    };
                }

                const p = normPhone(row.phone);
                const mPhone = p.length >= 9 ? lookupMaps.byPhone.get(p) : null;
                if (mPhone) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_PHONE',
                        conflictReason: `Trùng SĐT ${row.phone} với ${mPhone.name}`,
                        matchedExisting: { id: mPhone.id, code: mPhone.code, name: mPhone.name, taxCode: mPhone.taxCode, phone: mPhone.phone },
                        action: 'SKIP',
                    };
                }

                const mEmail = row.email ? lookupMaps.byEmail.get(row.email.toLowerCase()) : null;
                if (mEmail) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_EMAIL',
                        conflictReason: `Trùng Email ${row.email} với ${mEmail.name}`,
                        matchedExisting: { id: mEmail.id, code: mEmail.code, name: mEmail.name, taxCode: mEmail.taxCode, phone: mEmail.phone },
                        action: 'SKIP',
                    };
                }

                return { ...row, conflictType: 'NONE', action: 'CREATE' };
            });

            setFileName(file.name);
            setRows(analyzed);
            setStep('review');
        } catch (err: any) {
            console.error('Parse customer Excel error:', err);
            toast.error(err?.message || 'Không thể đọc file Excel.');
        } finally {
            setIsParsing(false);
        }
    };

    const stats = useMemo(() => {
        const total = rows.length;
        const freshCount = rows.filter((r) => r.conflictType === 'NONE').length;
        const duplicateCount = rows.filter((r) => r.conflictType !== 'NONE' && r.conflictType !== 'INVALID').length;
        const errorCount = rows.filter((r) => r.conflictType === 'INVALID').length;
        const willCreate = rows.filter((r) => r.action === 'CREATE').length;
        const willUpdate = rows.filter((r) => r.action === 'UPDATE').length;
        const willSkip = rows.filter((r) => r.action === 'SKIP').length;
        return { total, freshCount, duplicateCount, errorCount, willCreate, willUpdate, willSkip };
    }, [rows]);

    const filteredRows = useMemo(() => {
        if (filterMode === 'CONFLICT') return rows.filter((r) => r.conflictType !== 'NONE' && r.conflictType !== 'INVALID');
        if (filterMode === 'NEW') return rows.filter((r) => r.conflictType === 'NONE');
        if (filterMode === 'ERROR') return rows.filter((r) => r.conflictType === 'INVALID');
        return rows;
    }, [rows, filterMode]);

    const applyBulkDuplicateAction = (action: RowAction) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.conflictType === 'DUPLICATE_CODE') {
                    return { ...row, action: action === 'CREATE' ? 'UPDATE' : action };
                }
                if (['DUPLICATE_TAX', 'DUPLICATE_PHONE', 'DUPLICATE_EMAIL'].includes(row.conflictType)) {
                    return { ...row, action };
                }
                if (row.conflictType === 'DUPLICATE_IN_FILE') {
                    return { ...row, action: 'SKIP' };
                }
                return row;
            })
        );
    };

    const setSingleRowAction = (rowNumber: number, action: RowAction) => {
        setRows((prev) => prev.map((r) => (r.rowNumber === rowNumber ? { ...r, action } : r)));
    };

    const handleRunImport = async () => {
        if (stats.willCreate + stats.willUpdate === 0) {
            toast.info('Không có dòng nào được chọn để thêm mới hoặc cập nhật.');
            return;
        }
        try {
            setIsImporting(true);
            const payload: BulkImportCustomerItem[] = rows.map((r) => ({
                rowNumber: r.rowNumber,
                code: r.code,
                name: r.name,
                shortName: r.shortName,
                taxCode: r.taxCode,
                groupName: r.groupName,
                contactName: r.contactName,
                phone: r.phone,
                email: r.email,
                address: r.address,
                website: r.website,
                businessType: r.businessType,
                paymentTerms: r.paymentTerms,
                creditLimit: r.creditLimit,
                bankAccount: r.bankAccount,
                bankName: r.bankName,
                internalNotes: r.internalNotes,
                action: r.action,
                existingCustomerId: r.matchedExisting?.id,
            }));
            const res = await bulkImportCustomers(payload);
            setImportResult(res);
            setStep('result');
            toast.success(`Import hoàn tất: Thêm mới ${res.createdCount}, Cập nhật ${res.updatedCount}, Bỏ qua ${res.skippedCount}.`);
            onImportSuccess();
        } catch (err: any) {
            console.error(err);
            toast.error(err?.message || 'Lỗi khi import danh sách khách hàng.');
        } finally {
            setIsImporting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title={
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <FileSpreadsheet size={18} />
                    </div>
                    <div>
                        <div className="text-sm font-bold text-slate-900">Import Hàng Loạt Khách Hàng (Excel)</div>
                        <p className="text-[11px] text-slate-500 font-normal m-0 mt-0.5">
                            Tải file mẫu chuẩn, tự động kiểm tra trùng Mã KH / MST / SĐT / Email trước khi lưu
                        </p>
                    </div>
                </div>
            }
            maxWidth="max-w-5xl xl:max-w-6xl"
            footer={
                step === 'upload' ? (
                    <div className="flex justify-end">
                        <Button type="button" variant="secondary" onClick={handleClose} className="text-xs px-4 py-2">
                            Đóng
                        </Button>
                    </div>
                ) : step === 'review' ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                        <button
                            type="button"
                            onClick={resetState}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                            <ArrowLeft size={14} />
                            <span>Chọn file khác</span>
                        </button>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-xs text-slate-500">
                                Sẽ thực hiện:{' '}
                                <strong className="text-emerald-600">{stats.willCreate} thêm mới</strong>
                                {' • '}
                                <strong className="text-blue-600">{stats.willUpdate} cập nhật</strong>
                                {' • '}
                                <strong className="text-slate-500">{stats.willSkip} bỏ qua</strong>
                            </span>
                            <Button type="button" variant="secondary" onClick={handleClose} className="text-xs px-4 py-2">
                                Hủy
                            </Button>
                            <Button
                                type="button"
                                disabled={isImporting || stats.willCreate + stats.willUpdate === 0}
                                onClick={handleRunImport}
                                className="text-xs font-bold px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
                            >
                                {isImporting ? (
                                    <>
                                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        <span>Đang xử lý...</span>
                                    </>
                                ) : (
                                    <>
                                        <Check size={14} />
                                        <span>Xác Nhận Import ({stats.willCreate + stats.willUpdate})</span>
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={resetState} className="text-xs px-4 py-2">
                            Import file khác
                        </Button>
                        <Button type="button" onClick={handleClose} className="text-xs font-bold px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                            Hoàn tất
                        </Button>
                    </div>
                )
            }
        >
            {/* STEP 1: UPLOAD & TEMPLATE */}
            {step === 'upload' && (
                <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <Download size={17} />
                            </div>
                            <div>
                                <h4 className="text-xs font-bold text-emerald-950 m-0">
                                    Bước 1: Tải file mẫu Excel chuẩn (.xlsx)
                                </h4>
                                <p className="text-[11px] text-emerald-800 mt-0.5 m-0 leading-relaxed">
                                    File mẫu gồm 3 dòng ví dụ (Doanh nghiệp, Đại lý, Khách lẻ) kèm sheet hướng dẫn chi tiết từng cột.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                downloadCustomerImportTemplate();
                                toast.success('Đã tải xuống file mẫu Mau_Import_Khach_Hang_TSOL.xlsx');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
                        >
                            <Download size={14} />
                            <span>Tải File Mẫu (.xlsx)</span>
                        </button>
                    </div>

                    <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                            e.preventDefault();
                            const f = e.dataTransfer.files?.[0];
                            if (f) handleFileSelected(f);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className="p-10 rounded-2xl border-2 border-dashed border-slate-300 hover:border-emerald-500 bg-slate-50/70 hover:bg-emerald-50/30 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-3"
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".xlsx"
                            className="hidden"
                            onChange={(e) => handleFileSelected(e.target.files?.[0])}
                        />
                        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-emerald-600">
                            {isParsing ? <RefreshCw size={22} className="animate-spin" /> : <UploadCloud size={24} />}
                        </div>
                        <div>
                            <p className="text-sm font-bold text-slate-800 m-0">
                                {isParsing
                                    ? 'Đang đọc và đối chiếu trùng lặp khách hàng...'
                                    : 'Bước 2: Kéo thả file Excel (.xlsx) vào đây hoặc bấm để chọn file'}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 m-0">
                                Hỗ trợ cả file mẫu và file Excel xuất ra từ danh sách khách hàng
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* STEP 2: REVIEW & DUPLICATE RESOLUTION */}
            {step === 'review' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Tổng dòng đọc</span>
                            <div className="text-lg font-extrabold font-mono text-slate-900 mt-0.5">{stats.total}</div>
                            <span className="text-[10px] text-slate-400 truncate block">{fileName}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Khách hàng mới</span>
                            <div className="text-lg font-extrabold font-mono text-emerald-700 mt-0.5">{stats.freshCount}</div>
                            <span className="text-[10px] text-emerald-600">Sẵn sàng tạo mới</span>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-300">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Phát hiện trùng</span>
                            <div className="text-lg font-extrabold font-mono text-amber-700 mt-0.5">{stats.duplicateCount}</div>
                            <span className="text-[10px] text-amber-700">Mã KH / MST / SĐT / Email</span>
                        </div>
                        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Dòng lỗi</span>
                            <div className="text-lg font-extrabold font-mono text-rose-700 mt-0.5">{stats.errorCount}</div>
                            <span className="text-[10px] text-rose-600">Tự động bỏ qua</span>
                        </div>
                    </div>

                    {stats.duplicateCount > 0 && (
                        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5">
                            <div className="flex items-start gap-2.5">
                                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                <div className="text-xs text-amber-950 leading-relaxed">
                                    <strong>Phát hiện {stats.duplicateCount} khách hàng bị trùng Mã KH, MST, SĐT hoặc Email với hồ sơ đã có!</strong>
                                    <br />
                                    Chọn cách xử lý hàng loạt bên dưới hoặc chọn riêng từng dòng trong bảng:
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pl-6">
                                <button
                                    type="button"
                                    onClick={() => applyBulkDuplicateAction('SKIP')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                                >
                                    <SkipForward size={13} />
                                    <span>Bỏ qua tất cả dòng trùng</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyBulkDuplicateAction('UPDATE')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer"
                                >
                                    <RefreshCw size={13} />
                                    <span>Cập nhật đè tất cả KH đã có</span>
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { key: 'ALL', label: `Tất cả (${stats.total})` },
                            { key: 'CONFLICT', label: `Trùng (${stats.duplicateCount})` },
                            { key: 'NEW', label: `Mới (${stats.freshCount})` },
                            { key: 'ERROR', label: `Lỗi (${stats.errorCount})` },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setFilterMode(tab.key as any)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                    filterMode === tab.key
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="max-h-[380px] overflow-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200">
                                    <tr>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-12 text-center">Dòng</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600">Khách Hàng / Mã KH</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-36">MST / Liên Hệ</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-44">Trạng Thái</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-48">Hành Động Xử Lý</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/80 bg-white">
                                    {filteredRows.map((row) => (
                                        <tr
                                            key={row.rowNumber}
                                            className={
                                                row.conflictType === 'INVALID'
                                                    ? 'bg-rose-50/40'
                                                    : row.conflictType !== 'NONE'
                                                        ? 'bg-amber-50/40'
                                                        : ''
                                            }
                                        >
                                            <td className="px-3 py-2.5 text-center font-mono text-slate-500">{row.rowNumber}</td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    {row.code && (
                                                        <span className="font-mono font-bold text-slate-900">[{row.code}]</span>
                                                    )}
                                                    <span className="font-bold text-slate-900">{row.name || '(trống)'}</span>
                                                    {row.groupName && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                                            {row.groupName}
                                                        </span>
                                                    )}
                                                </div>
                                                {row.address && (
                                                    <div className="text-[11px] text-slate-500 truncate max-w-md mt-0.5">{row.address}</div>
                                                )}
                                                {row.matchedExisting && (
                                                    <div className="text-[10.5px] text-amber-800 mt-1">
                                                        Đang có: <strong className="font-mono">[{row.matchedExisting.code || 'KH'}]</strong>{' '}
                                                        {row.matchedExisting.name}
                                                        {row.matchedExisting.taxCode ? ` • MST: ${row.matchedExisting.taxCode}` : ''}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-[11px] text-slate-600">
                                                {row.taxCode && <div className="font-mono font-semibold">MST: {row.taxCode}</div>}
                                                {row.phone && <div className="font-mono">{row.phone}</div>}
                                                {row.email && <div className="truncate max-w-[140px]">{row.email}</div>}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                {row.conflictType === 'NONE' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                                                        <CheckCircle2 size={12} /> Khách hàng mới
                                                    </span>
                                                )}
                                                {row.conflictType !== 'NONE' && row.conflictType !== 'INVALID' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                                                        <AlertTriangle size={12} />
                                                        {row.conflictType === 'DUPLICATE_CODE'
                                                            ? 'Trùng Mã KH'
                                                            : row.conflictType === 'DUPLICATE_TAX'
                                                                ? 'Trùng MST'
                                                                : row.conflictType === 'DUPLICATE_PHONE'
                                                                    ? 'Trùng SĐT'
                                                                    : row.conflictType === 'DUPLICATE_EMAIL'
                                                                        ? 'Trùng Email'
                                                                        : 'Trùng trong file'}
                                                    </span>
                                                )}
                                                {row.conflictType === 'INVALID' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10.5px] font-bold">
                                                        <XCircle size={12} /> {row.conflictReason}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                {row.conflictType === 'INVALID' || row.conflictType === 'DUPLICATE_IN_FILE' ? (
                                                    <span className="text-[11px] text-slate-400 italic">Bỏ qua</span>
                                                ) : row.conflictType === 'NONE' ? (
                                                    <select
                                                        value={row.action}
                                                        onChange={(e) => setSingleRowAction(row.rowNumber, e.target.value as RowAction)}
                                                        className="w-full h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800 cursor-pointer"
                                                    >
                                                        <option value="CREATE">+ Thêm mới</option>
                                                        <option value="SKIP">Bỏ qua</option>
                                                    </select>
                                                ) : (
                                                    <select
                                                        value={row.action}
                                                        onChange={(e) => setSingleRowAction(row.rowNumber, e.target.value as RowAction)}
                                                        className="w-full h-8 px-2 rounded-lg border border-amber-300 bg-white text-[11px] font-bold text-slate-800 cursor-pointer"
                                                    >
                                                        <option value="SKIP">Bỏ qua (Giữ nguyên cũ)</option>
                                                        <option value="UPDATE">Cập nhật KH hiện có</option>
                                                        {row.conflictType !== 'DUPLICATE_CODE' && (
                                                            <option value="CREATE">Vẫn tạo mới</option>
                                                        )}
                                                    </select>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* STEP 3: RESULT */}
            {step === 'result' && importResult && (
                <div className="space-y-4 py-2">
                    <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-center space-y-2">
                        <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
                            <CheckCircle2 size={26} />
                        </div>
                        <h4 className="text-base font-extrabold text-emerald-950 m-0">Import Khách Hàng Hoàn Tất!</h4>
                        <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-emerald-200 font-bold text-emerald-700">
                                <PlusCircle size={13} /> Thêm mới: {importResult.createdCount}
                            </span>
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-blue-200 font-bold text-blue-700">
                                <RefreshCw size={13} /> Cập nhật: {importResult.updatedCount}
                            </span>
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-slate-200 font-bold text-slate-600">
                                <SkipForward size={13} /> Bỏ qua: {importResult.skippedCount}
                            </span>
                        </div>
                    </div>

                    {importResult.errors.length > 0 && (
                        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                            <h5 className="text-xs font-bold text-rose-800 m-0">
                                Có {importResult.errors.length} dòng không thể xử lý:
                            </h5>
                            <ul className="text-xs text-rose-700 space-y-1 max-h-40 overflow-y-auto pl-4 list-disc">
                                {importResult.errors.map((e, i) => (
                                    <li key={i}>
                                        Dòng {e.rowNumber} (<strong>{e.label}</strong>): {e.message}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}
