'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import { Button } from '@/app/components/ui/Button';
import { toast } from '@/app/components/providers/ToastProvider';
import { formatMoney } from '@/lib/utils/formatters';
import {
    downloadProductImportTemplate,
    parseProductsFromExcel,
    type ParsedProductImportRow,
} from '@/lib/utils/product-excel';
import {
    bulkImportProducts,
    type BulkImportProductItem,
    type BulkImportProductsResult,
} from '@/app/inventory/actions';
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

type ConflictType = 'NONE' | 'DUPLICATE_SKU' | 'DUPLICATE_NAME' | 'DUPLICATE_IN_FILE' | 'INVALID';
type RowAction = 'CREATE' | 'UPDATE' | 'SKIP';

interface AnalyzedImportRow extends ParsedProductImportRow {
    conflictType: ConflictType;
    conflictReason?: string;
    matchedExisting?: {
        id: string;
        sku: string;
        name: string;
        type: string;
        unit: string;
        salePrice: number;
    };
    action: RowAction;
}

interface ProductImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    existingProducts: any[];
    canViewImportPrice: boolean;
    onImportSuccess: () => void;
}

function normalizeName(str: string): string {
    return (str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function ProductImportModal({
    isOpen,
    onClose,
    existingProducts,
    canViewImportPrice,
    onImportSuccess,
}: ProductImportModalProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [step, setStep] = useState<'upload' | 'review' | 'result'>('upload');
    const [fileName, setFileName] = useState('');
    const [isParsing, setIsParsing] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [rows, setRows] = useState<AnalyzedImportRow[]>([]);
    const [filterMode, setFilterMode] = useState<'ALL' | 'CONFLICT' | 'NEW' | 'ERROR'>('ALL');
    const [importResult, setImportResult] = useState<BulkImportProductsResult | null>(null);

    const existingBySku = useMemo(() => {
        const map = new Map<string, any>();
        existingProducts.forEach((p) => {
            if (p.sku) map.set(String(p.sku).trim().toUpperCase(), p);
        });
        return map;
    }, [existingProducts]);

    const existingByName = useMemo(() => {
        const map = new Map<string, any>();
        existingProducts.forEach((p) => {
            const norm = normalizeName(p.name || '');
            if (norm && !map.has(norm)) map.set(norm, p);
        });
        return map;
    }, [existingProducts]);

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
            const parsed = await parseProductsFromExcel(file);
            if (parsed.length === 0) {
                toast.error('Không tìm thấy dòng dữ liệu nào trong file Excel.');
                return;
            }

            const seenSkusInFile = new Map<string, number>();
            const analyzed: AnalyzedImportRow[] = parsed.map((row) => {
                if (row.validationError) {
                    return {
                        ...row,
                        conflictType: 'INVALID',
                        conflictReason: row.validationError,
                        action: 'SKIP',
                    };
                }

                // Check duplicate SKU inside the same Excel file
                const firstRowWithSku = seenSkusInFile.get(row.sku);
                if (firstRowWithSku !== undefined) {
                    const matched = existingBySku.get(row.sku);
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_IN_FILE',
                        conflictReason: `Trùng mã SKU với dòng ${firstRowWithSku} trong cùng file Excel`,
                        matchedExisting: matched
                            ? {
                                  id: matched.id,
                                  sku: matched.sku,
                                  name: matched.name,
                                  type: matched.type,
                                  unit: matched.unit,
                                  salePrice: Number(matched.salePrice) || 0,
                              }
                            : undefined,
                        action: 'SKIP',
                    };
                }
                seenSkusInFile.set(row.sku, row.rowNumber);

                // Check exact SKU match in DB
                const matchedSku = existingBySku.get(row.sku);
                if (matchedSku) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_SKU',
                        conflictReason: `Trùng mã SKU với SP/DV đã có: [${matchedSku.sku}] ${matchedSku.name}`,
                        matchedExisting: {
                            id: matchedSku.id,
                            sku: matchedSku.sku,
                            name: matchedSku.name,
                            type: matchedSku.type,
                            unit: matchedSku.unit,
                            salePrice: Number(matchedSku.salePrice) || 0,
                        },
                        action: 'SKIP', // Safe default until user chooses UPDATE or SKIP
                    };
                }

                // Check exact/normalized Name match in DB
                const matchedName = existingByName.get(normalizeName(row.name));
                if (matchedName) {
                    return {
                        ...row,
                        conflictType: 'DUPLICATE_NAME',
                        conflictReason: `Trùng tên với SP/DV đã có: [${matchedName.sku}] ${matchedName.name}`,
                        matchedExisting: {
                            id: matchedName.id,
                            sku: matchedName.sku,
                            name: matchedName.name,
                            type: matchedName.type,
                            unit: matchedName.unit,
                            salePrice: Number(matchedName.salePrice) || 0,
                        },
                        action: 'SKIP', // Safe default — user can choose UPDATE, CREATE, or SKIP
                    };
                }

                return {
                    ...row,
                    conflictType: 'NONE',
                    action: 'CREATE',
                };
            });

            setFileName(file.name);
            setRows(analyzed);
            const hasConflicts = analyzed.some(
                (r) => r.conflictType === 'DUPLICATE_SKU' || r.conflictType === 'DUPLICATE_NAME' || r.conflictType === 'DUPLICATE_IN_FILE'
            );
            setFilterMode(hasConflicts ? 'ALL' : 'ALL');
            setStep('review');
        } catch (err: any) {
            console.error('Parse Excel error:', err);
            toast.error(err?.message || 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng.');
        } finally {
            setIsParsing(false);
        }
    };

    const stats = useMemo(() => {
        const total = rows.length;
        const freshCount = rows.filter((r) => r.conflictType === 'NONE').length;
        const duplicateCount = rows.filter(
            (r) =>
                r.conflictType === 'DUPLICATE_SKU' ||
                r.conflictType === 'DUPLICATE_NAME' ||
                r.conflictType === 'DUPLICATE_IN_FILE'
        ).length;
        const errorCount = rows.filter((r) => r.conflictType === 'INVALID').length;

        const willCreate = rows.filter((r) => r.action === 'CREATE').length;
        const willUpdate = rows.filter((r) => r.action === 'UPDATE').length;
        const willSkip = rows.filter((r) => r.action === 'SKIP').length;

        return { total, freshCount, duplicateCount, errorCount, willCreate, willUpdate, willSkip };
    }, [rows]);

    const filteredRows = useMemo(() => {
        if (filterMode === 'CONFLICT') {
            return rows.filter(
                (r) =>
                    r.conflictType === 'DUPLICATE_SKU' ||
                    r.conflictType === 'DUPLICATE_NAME' ||
                    r.conflictType === 'DUPLICATE_IN_FILE'
            );
        }
        if (filterMode === 'NEW') {
            return rows.filter((r) => r.conflictType === 'NONE');
        }
        if (filterMode === 'ERROR') {
            return rows.filter((r) => r.conflictType === 'INVALID');
        }
        return rows;
    }, [rows, filterMode]);

    const applyBulkDuplicateAction = (action: RowAction) => {
        setRows((prev) =>
            prev.map((row) => {
                if (row.conflictType === 'DUPLICATE_SKU') {
                    // For exact SKU duplicate, CREATE is not possible without changing SKU, so map CREATE -> UPDATE
                    return { ...row, action: action === 'CREATE' ? 'UPDATE' : action };
                }
                if (row.conflictType === 'DUPLICATE_NAME') {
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
        const actionable = rows.filter((r) => r.action !== 'SKIP');
        if (actionable.length === 0) {
            toast.info('Không có dòng nào được chọn để thêm mới hoặc cập nhật.');
            return;
        }

        try {
            setIsImporting(true);
            const payload: BulkImportProductItem[] = rows.map((r) => ({
                rowNumber: r.rowNumber,
                sku: r.sku,
                name: r.name,
                type: r.type,
                groupName: r.groupName,
                unit: r.unit,
                importPrice: r.importPrice,
                salePrice: r.salePrice,
                taxRate: r.taxRate,
                warrantyMonths: r.warrantyMonths,
                minStockLevel: r.minStockLevel,
                description: r.description,
                notes: r.notes,
                action: r.action,
                existingProductId: r.matchedExisting?.id,
            }));

            const res = await bulkImportProducts(payload, {
                allowUpdateImportPrice: canViewImportPrice,
            });
            setImportResult(res);
            setStep('result');
            toast.success(
                `Import hoàn tất: Thêm mới ${res.createdCount}, Cập nhật ${res.updatedCount}, Bỏ qua ${res.skippedCount}.`
            );
            onImportSuccess();
        } catch (err: any) {
            console.error('Bulk import error:', err);
            toast.error(err?.message || 'Đã xảy ra lỗi khi import danh sách sản phẩm.');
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
                        <div className="text-sm font-bold text-slate-900">
                            Import Hàng Loạt Sản Phẩm &amp; Dịch Vụ (Excel)
                        </div>
                        <p className="text-[11px] text-slate-500 font-normal m-0 mt-0.5">
                            Tải file mẫu, kiểm tra tự động trùng mã SKU / trùng tên và chọn cách xử lý trước khi lưu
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
                        <Button
                            type="button"
                            onClick={handleClose}
                            className="text-xs font-bold px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            Hoàn tất
                        </Button>
                    </div>
                )
            }
        >
            {/* STEP 1: UPLOAD & TEMPLATE */}
            {step === 'upload' && (
                <div className="space-y-4">
                    {/* Step 1A: Download Template Banner */}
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
                                    File mẫu có sẵn 3 dòng ví dụ (Sản phẩm vật lý, Vật tư KBH, Dịch vụ) và sheet hướng dẫn chi tiết từng cột.
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                downloadProductImportTemplate();
                                toast.success('Đã tải xuống file mẫu Mau_Import_San_Pham_TSOL.xlsx');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
                        >
                            <Download size={14} />
                            <span>Tải File Mẫu (.xlsx)</span>
                        </button>
                    </div>

                    {/* Step 1B: Upload Dropzone */}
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
                            {isParsing ? (
                                <RefreshCw size={22} className="animate-spin" />
                            ) : (
                                <UploadCloud size={24} />
                            )}
                        </div>
                        <div>
                            <p className="text-sm font-bold text-slate-800 m-0">
                                {isParsing
                                    ? 'Đang đọc và kiểm tra trùng lặp dữ liệu...'
                                    : 'Bước 2: Kéo thả file Excel (.xlsx) vào đây hoặc bấm để chọn file'}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 m-0">
                                Hệ thống sẽ tự động đối chiếu Mã SKU &amp; Tên sản phẩm với danh mục hiện có trước khi lưu
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* STEP 2: REVIEW & DUPLICATE CONFLICT RESOLUTION */}
            {step === 'review' && (
                <div className="space-y-4">
                    {/* Summary KPI Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Tổng dòng đọc</span>
                            <div className="text-lg font-extrabold font-mono text-slate-900 mt-0.5">{stats.total}</div>
                            <span className="text-[10px] text-slate-400 truncate block">{fileName}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Sản phẩm mới</span>
                            <div className="text-lg font-extrabold font-mono text-emerald-700 mt-0.5">{stats.freshCount}</div>
                            <span className="text-[10px] text-emerald-600">Sẵn sàng tạo mới</span>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-300">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Phát hiện trùng</span>
                            <div className="text-lg font-extrabold font-mono text-amber-700 mt-0.5">{stats.duplicateCount}</div>
                            <span className="text-[10px] text-amber-700">Cần chọn cách xử lý</span>
                        </div>
                        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Dòng lỗi</span>
                            <div className="text-lg font-extrabold font-mono text-rose-700 mt-0.5">{stats.errorCount}</div>
                            <span className="text-[10px] text-rose-600">Tự động bỏ qua</span>
                        </div>
                    </div>

                    {/* Conflict Warning & Bulk Action Bar */}
                    {stats.duplicateCount > 0 && (
                        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5">
                            <div className="flex items-start gap-2.5">
                                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                <div className="text-xs text-amber-950 leading-relaxed">
                                    <strong>Cảnh báo phát hiện {stats.duplicateCount} sản phẩm / dịch vụ bị trùng mã SKU hoặc trùng tên!</strong>
                                    <br />
                                    Vui lòng chọn cách xử lý nhanh cho toàn bộ các dòng trùng bên dưới, hoặc tùy chỉnh riêng từng dòng trong bảng:
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pl-6">
                                <button
                                    type="button"
                                    onClick={() => applyBulkDuplicateAction('SKIP')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
                                >
                                    <SkipForward size={13} />
                                    <span>Bỏ qua tất cả dòng trùng</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyBulkDuplicateAction('UPDATE')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer transition-colors"
                                >
                                    <RefreshCw size={13} />
                                    <span>Cập nhật đè tất cả SP đã có</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Filter Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { key: 'ALL', label: `Tất cả (${stats.total})` },
                            { key: 'CONFLICT', label: `Trùng mã / tên (${stats.duplicateCount})` },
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

                    {/* Preview Table */}
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="max-h-[380px] overflow-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-100 sticky top-0 z-10 border-b border-slate-200">
                                    <tr>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-12 text-center">Dòng</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600">Mã SKU &amp; Tên sản phẩm</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-center w-24">Loại / ĐVT</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 text-right w-28">Giá bán</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-44">Trạng thái kiểm tra</th>
                                        <th className="px-3 py-2.5 font-bold text-slate-600 w-48">Hành động xử lý</th>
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
                                            <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                                                {row.rowNumber}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="font-mono font-bold text-slate-900">
                                                        {row.sku || '(trống)'}
                                                    </span>
                                                    {row.groupName && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                                            {row.groupName}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-slate-700 font-medium mt-0.5">{row.name || '(trống)'}</div>
                                                {row.matchedExisting && (
                                                    <div className="text-[10.5px] text-amber-800 mt-1">
                                                        Đang có: <strong className="font-mono">[{row.matchedExisting.sku}]</strong>{' '}
                                                        {row.matchedExisting.name} • Giá hiện tại:{' '}
                                                        <strong className="font-mono">{formatMoney(row.matchedExisting.salePrice)}</strong>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-center">
                                                <span
                                                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                        row.type === 'SERVICE'
                                                            ? 'bg-blue-100 text-blue-700'
                                                            : 'bg-emerald-100 text-emerald-700'
                                                    }`}
                                                >
                                                    {row.type === 'SERVICE' ? 'Dịch vụ' : 'Vật lý'}
                                                </span>
                                                <div className="text-[11px] text-slate-500 mt-0.5">{row.unit}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                                                {formatMoney(row.salePrice)}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                {row.conflictType === 'NONE' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                                                        <CheckCircle2 size={12} /> Sản phẩm mới
                                                    </span>
                                                )}
                                                {row.conflictType === 'DUPLICATE_SKU' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                                                        <AlertTriangle size={12} /> Trùng mã SKU
                                                    </span>
                                                )}
                                                {row.conflictType === 'DUPLICATE_NAME' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold">
                                                        <AlertTriangle size={12} /> Trùng tên SP
                                                    </span>
                                                )}
                                                {row.conflictType === 'DUPLICATE_IN_FILE' && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-900 text-[10.5px] font-bold">
                                                        <AlertTriangle size={12} /> Trùng trong file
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
                                                        <option value="UPDATE">Cập nhật SP hiện có</option>
                                                        {row.conflictType === 'DUPLICATE_NAME' && (
                                                            <option value="CREATE">Vẫn tạo mới (SKU mới)</option>
                                                        )}
                                                    </select>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredRows.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-8 text-center text-slate-400 italic">
                                                Không có dòng nào phù hợp bộ lọc.
                                            </td>
                                        </tr>
                                    )}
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
                        <h4 className="text-base font-extrabold text-emerald-950 m-0">Import Sản Phẩm Hoàn Tất!</h4>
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
                                        Dòng {e.rowNumber} (<strong>{e.sku}</strong>): {e.message}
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
