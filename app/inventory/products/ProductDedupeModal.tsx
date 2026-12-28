'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import { toast } from '@/app/components/providers/ToastProvider';
import {
    Sparkles,
    GitMerge,
    Search,
    CheckCircle2,
    AlertTriangle,
    Package,
    ArrowLeft,
    ArrowRight,
    Loader2,
    Trash2,
    Tag,
    Warehouse,
    FileText,
    ShieldCheck,
    Plus,
    Minus,
    RotateCcw,
    EyeOff,
    X,
} from 'lucide-react';
import {
    detectDuplicateProductGroups,
    MatchableProduct,
    parseProductAliases,
} from '@/lib/product-matcher';
import { getProductMergePreview, mergeProducts, MergeWarehouseSummary } from '../actions';
import { formatMoney } from '@/lib/utils/formatters';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    products: any[];
    productGroups: any[];
    initialSelectedIds?: string[];
    onMerged: () => void;
}

export function ProductDedupeModal({
    isOpen,
    onClose,
    products,
    productGroups,
    initialSelectedIds,
    onMerged,
}: Props) {
    const [step, setStep] = useState<'SCAN' | 'CONFIGURE'>('SCAN');
    const [scanTab, setScanTab] = useState<'AUTO' | 'MANUAL'>('AUTO');
    const [manualSearch, setManualSearch] = useState('');
    const [manualSelectedIds, setManualSelectedIds] = useState<string[]>([]);

    // Per-group interactive +/- customization & dismissed (keep-separate) groups
    const [groupExcludedIds, setGroupExcludedIds] = useState<Record<string, string[]>>({});
    const [groupAddedIds, setGroupAddedIds] = useState<Record<string, string[]>>({});
    const [addingToGroupId, setAddingToGroupId] = useState<string | null>(null);
    const [groupAddSearch, setGroupAddSearch] = useState('');
    const [dismissedGroupKeys, setDismissedGroupKeys] = useState<string[]>([]);

    // Configure step inline "+" add product picker
    const [showConfigAddPicker, setShowConfigAddPicker] = useState(false);
    const [configAddSearch, setConfigAddSearch] = useState('');

    // Configure step state
    const [isLoadingPreview, setIsLoadingPreview] = useState(false);
    const [isMerging, setIsMerging] = useState(false);
    const [preview, setPreview] = useState<{
        products: any[];
        warehouseSummaries: MergeWarehouseSummary[];
    } | null>(null);

    const [masterId, setMasterId] = useState<string>('');
    const [masterName, setMasterName] = useState<string>('');
    const [masterSku, setMasterSku] = useState<string>('');
    const [masterUnit, setMasterUnit] = useState<string>('Cái');
    const [masterImportPrice, setMasterImportPrice] = useState<string>('0');
    const [masterSalePrice, setMasterSalePrice] = useState<string>('0');
    const [masterGroupId, setMasterGroupId] = useState<string>('');
    const [actualStockMap, setActualStockMap] = useState<Record<string, string>>({});
    const [stockConfirmed, setStockConfirmed] = useState<boolean>(false);
    const [stockNote, setStockNote] = useState<string>('');

    const DISMISSED_STORAGE_KEY = 'tsol_dedupe_dismissed_groups_v1';

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) setDismissedGroupKeys(parsed);
            }
        } catch {
            // ignore storage errors
        }
    }, [isOpen]);

    const saveDismissedKeys = (next: string[]) => {
        setDismissedGroupKeys(next);
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(next));
            } catch {
                // ignore
            }
        }
    };

    const getGroupStableKey = (prods: MatchableProduct[]) =>
        prods
            .map((p) => p.id)
            .sort()
            .join('|');

    const allDuplicateGroups = useMemo(
        () => detectDuplicateProductGroups((products || []) as MatchableProduct[]),
        [products]
    );

    const duplicateGroups = useMemo(() => {
        const dismissedSet = new Set(dismissedGroupKeys);
        return allDuplicateGroups.filter((g) => !dismissedSet.has(getGroupStableKey(g.products)));
    }, [allDuplicateGroups, dismissedGroupKeys]);

    const dismissedCount = allDuplicateGroups.length - duplicateGroups.length;

    const productById = useMemo(() => {
        const map = new Map<string, any>();
        (products || []).forEach((p) => map.set(p.id, p));
        return map;
    }, [products]);

    const toggleExcludeFromGroup = (groupId: string, productId: string) => {
        setGroupExcludedIds((prev) => {
            const cur = prev[groupId] || [];
            const next = cur.includes(productId)
                ? cur.filter((id) => id !== productId)
                : [...cur, productId];
            return { ...prev, [groupId]: next };
        });
    };

    const addProductToGroup = (groupId: string, productId: string) => {
        setGroupAddedIds((prev) => {
            const cur = prev[groupId] || [];
            if (cur.includes(productId)) return prev;
            return { ...prev, [groupId]: [...cur, productId] };
        });
        // Also ensure it's not excluded
        setGroupExcludedIds((prev) => {
            const cur = prev[groupId] || [];
            if (!cur.includes(productId)) return prev;
            return { ...prev, [groupId]: cur.filter((id) => id !== productId) };
        });
    };

    const removeAddedProductFromGroup = (groupId: string, productId: string) => {
        setGroupAddedIds((prev) => ({
            ...prev,
            [groupId]: (prev[groupId] || []).filter((id) => id !== productId),
        }));
    };

    const handleDismissGroup = (group: { products: MatchableProduct[] }) => {
        const key = getGroupStableKey(group.products);
        if (!dismissedGroupKeys.includes(key)) {
            saveDismissedKeys([...dismissedGroupKeys, key]);
            toast.info('Đã đánh dấu giữ riêng nhóm sản phẩm này.');
        }
    };

    const handleRestoreDismissedGroups = () => {
        saveDismissedKeys([]);
        toast.success('Đã khôi phục tất cả các nhóm sản phẩm đã bỏ qua.');
    };

    const loadPreviewForIds = async (ids: string[]) => {
        setIsLoadingPreview(true);
        setStep('CONFIGURE');
        setStockConfirmed(false);
        setStockNote('');
        try {
            const data = await getProductMergePreview(ids);
            setPreview(data);

            // Auto-pick best master: highest linked docs, then highest stock, then shortest clean name
            const sorted = [...data.products].sort((a, b) => {
                if (b.totalLinkedDocs !== a.totalLinkedDocs) return b.totalLinkedDocs - a.totalLinkedDocs;
                if (b.totalStock !== a.totalStock) return b.totalStock - a.totalStock;
                return a.name.length - b.name.length;
            });
            const best = sorted[0];
            if (best) {
                setMasterId(best.id);
                setMasterName(best.name);
                setMasterSku(best.sku);
                setMasterUnit(best.unit || 'Cái');
                setMasterImportPrice(String(best.importPrice || 0));
                setMasterSalePrice(String(best.salePrice || 0));
                setMasterGroupId(best.groupId || '');
            }

            const initialStock: Record<string, string> = {};
            data.warehouseSummaries.forEach((wh) => {
                initialStock[wh.warehouseId] = String(wh.summedQuantity);
            });
            setActualStockMap(initialStock);
        } catch (err: any) {
            toast.error(err.message || 'Không thể tải thông tin gộp sản phẩm.');
            setStep('SCAN');
        } finally {
            setIsLoadingPreview(false);
        }
    };

    useEffect(() => {
        if (!isOpen) return;
        setManualSearch('');
        if (initialSelectedIds && initialSelectedIds.length >= 2) {
            setManualSelectedIds(initialSelectedIds);
            loadPreviewForIds(initialSelectedIds);
        } else {
            setStep('SCAN');
            setScanTab(duplicateGroups.length > 0 ? 'AUTO' : 'MANUAL');
            setManualSelectedIds([]);
            setPreview(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleSelectMaster = (p: any) => {
        setMasterId(p.id);
        setMasterName(p.name);
        setMasterSku(p.sku);
        setMasterUnit(p.unit || 'Cái');
        setMasterImportPrice(String(p.importPrice || 0));
        setMasterSalePrice(String(p.salePrice || 0));
        setMasterGroupId(p.groupId || '');
    };

    const toggleManualId = (id: string) => {
        setManualSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const filteredManualProducts = useMemo(() => {
        const q = manualSearch.trim().toLowerCase();
        if (!q) return products || [];
        return (products || []).filter((p) => {
            const aliases = parseProductAliases(p.aliases);
            return (
                (p.name || '').toLowerCase().includes(q) ||
                (p.sku || '').toLowerCase().includes(q) ||
                aliases.some((a) => a.toLowerCase().includes(q))
            );
        });
    }, [products, manualSearch]);

    // Check if warehouses have differing/non-zero stock across the selected products
    const hasStockDifferences = useMemo(() => {
        if (!preview) return false;
        return preview.warehouseSummaries.some((wh) => {
            const qtys = wh.perProduct.map((p) => p.quantity);
            const nonZeroCount = qtys.filter((q) => q !== 0).length;
            const distinct = new Set(qtys);
            return nonZeroCount > 0 && distinct.size > 1 || nonZeroCount >= 2;
        });
    }, [preview]);

    const duplicatesList = useMemo(
        () => (preview?.products || []).filter((p) => p.id !== masterId),
        [preview, masterId]
    );

    const previewAliases = useMemo(() => {
        if (!preview) return [];
        const set = new Set<string>();
        preview.products.forEach((p) => {
            if (p.id !== masterId) {
                if (p.name && p.name !== masterName.trim()) set.add(p.name);
                if (p.sku && p.sku !== masterSku.trim()) set.add(p.sku);
            } else {
                if (p.name !== masterName.trim()) set.add(p.name);
                if (p.sku !== masterSku.trim()) set.add(p.sku);
            }
            (p.aliases || []).forEach((al: string) => {
                if (al !== masterName.trim() && al !== masterSku.trim()) set.add(al);
            });
        });
        return Array.from(set);
    }, [preview, masterId, masterName, masterSku]);

    const totalLinkedToTransfer = useMemo(() => {
        return duplicatesList.reduce((sum, p) => sum + (p.totalLinkedDocs || 0), 0);
    }, [duplicatesList]);

    const handleConfirmMerge = async () => {
        if (!preview || !masterId || duplicatesList.length === 0) return;
        if (!masterName.trim() || !masterSku.trim()) {
            toast.warning('Vui lòng nhập đầy đủ Tên chuẩn và Mã SKU chuẩn.');
            return;
        }
        if (hasStockDifferences && !stockConfirmed) {
            toast.warning('Vui lòng kiểm tra số lượng tồn kho thực tế và tích xác nhận trước khi gộp.');
            return;
        }

        const actualStockByWarehouse = preview.warehouseSummaries.map((wh) => ({
            warehouseId: wh.warehouseId,
            actualQuantity: Math.max(0, Math.round(Number(actualStockMap[wh.warehouseId] ?? wh.summedQuantity) || 0)),
        }));

        setIsMerging(true);
        try {
            const res = await mergeProducts({
                masterId,
                duplicateIds: duplicatesList.map((d) => d.id),
                masterName: masterName.trim(),
                masterSku: masterSku.trim(),
                unit: masterUnit.trim() || 'Cái',
                importPrice: Math.max(0, Number(masterImportPrice) || 0),
                salePrice: Math.max(0, Number(masterSalePrice) || 0),
                groupId: masterGroupId || null,
                actualStockByWarehouse,
                stockAdjustmentNote: stockNote.trim() || undefined,
            });

            toast.success(
                `Đã gộp & làm sạch ${res.mergedCount} sản phẩm trùng vào [${res.updatedMaster.sku}] ${res.updatedMaster.name}!`
            );
            onMerged();
            onClose();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi khi gộp sản phẩm.');
        } finally {
            setIsMerging(false);
        }
    };

    const getProductTotalStock = (p: any) =>
        (p.inventories || []).reduce((acc: number, inv: any) => acc + (inv.quantity || 0), 0);

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !isMerging && onClose()}
            title={
                step === 'SCAN'
                    ? 'Làm Sạch Danh Mục & Gộp Sản Phẩm Trùng'
                    : 'Cấu Hình Gộp & Xác Nhận Tồn Kho Thực Tế'
            }
            maxWidth="1020px"
            footer={
                step === 'SCAN' ? (
                    <div className="flex items-center justify-between w-full gap-3">
                        <div className="text-xs text-slate-500">
                            {scanTab === 'MANUAL' && manualSelectedIds.length > 0
                                ? `Đã chọn ${manualSelectedIds.length} sản phẩm để gộp`
                                : `Hệ thống phát hiện ${duplicateGroups.length} nhóm sản phẩm có thể trùng`}
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                            >
                                Đóng
                            </button>
                            {scanTab === 'MANUAL' && (
                                <button
                                    type="button"
                                    disabled={manualSelectedIds.length < 2}
                                    onClick={() => loadPreviewForIds(manualSelectedIds)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 cursor-pointer"
                                >
                                    <span>Tiếp tục gộp ({manualSelectedIds.length})</span>
                                    <ArrowRight size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-wrap items-center justify-between w-full gap-3">
                        <button
                            type="button"
                            disabled={isMerging}
                            onClick={() => setStep('SCAN')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                            <ArrowLeft size={14} />
                            <span>Quay lại chọn nhóm</span>
                        </button>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={isMerging}
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                            >
                                Hủy
                            </button>
                            <button
                                type="button"
                                disabled={
                                    isMerging ||
                                    isLoadingPreview ||
                                    !masterId ||
                                    duplicatesList.length === 0 ||
                                    (hasStockDifferences && !stockConfirmed)
                                }
                                onClick={handleConfirmMerge}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-40 cursor-pointer"
                            >
                                {isMerging ? (
                                    <>
                                        <Loader2 size={14} className="animate-spin" />
                                        <span>Đang gộp &amp; làm sạch...</span>
                                    </>
                                ) : (
                                    <>
                                        <GitMerge size={14} />
                                        <span>Xác Nhận Gộp &amp; Xóa {duplicatesList.length} SP Trùng</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                )
            }
        >
            {/* STEP 1: SCAN & PICK */}
            {step === 'SCAN' && (
                <div className="space-y-4">
                    {/* Sub-tabs */}
                    <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
                        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/70">
                            <button
                                type="button"
                                onClick={() => setScanTab('AUTO')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    scanTab === 'AUTO'
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Sparkles size={13} className="text-amber-500" />
                                <span>Tự động phát hiện ({duplicateGroups.length})</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setScanTab('MANUAL')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    scanTab === 'MANUAL'
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <GitMerge size={13} className="text-emerald-600" />
                                <span>Chọn gộp thủ công</span>
                            </button>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            {dismissedCount > 0 && (
                                <button
                                    type="button"
                                    onClick={handleRestoreDismissedGroups}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer transition-colors"
                                    title="Hiển thị lại các nhóm bạn đã đánh dấu giữ riêng"
                                >
                                    <RotateCcw size={12} />
                                    <span>Đã giữ riêng {dismissedCount} nhóm • Khôi phục</span>
                                </button>
                            )}
                            <p className="text-[11px] text-slate-500 m-0">
                                Dùng nút <strong>−</strong> để tách sản phẩm giữ riêng, hoặc <strong>+</strong> để thêm sản phẩm khác vào nhóm gộp.
                            </p>
                        </div>
                    </div>

                    {scanTab === 'AUTO' ? (
                        duplicateGroups.length > 0 ? (
                            <div className="space-y-3 max-h-[58vh] overflow-y-auto pr-1">
                                {duplicateGroups.map((group) => {
                                    const excludedSet = new Set(groupExcludedIds[group.id] || []);
                                    const addedIds = groupAddedIds[group.id] || [];
                                    const addedProducts = addedIds
                                        .map((id) => productById.get(id))
                                        .filter(Boolean);
                                    const activeIds = [
                                        ...group.products.filter((p) => !excludedSet.has(p.id)).map((p) => p.id),
                                        ...addedProducts.map((p: any) => p.id),
                                    ];
                                    const existingIdsInGroup = new Set([
                                        ...group.products.map((p) => p.id),
                                        ...addedIds,
                                    ]);
                                    const isAddingHere = addingToGroupId === group.id;
                                    const addCandidates = isAddingHere
                                        ? (products || [])
                                              .filter((p: any) => {
                                                  if (existingIdsInGroup.has(p.id)) return false;
                                                  const q = groupAddSearch.trim().toLowerCase();
                                                  if (!q) return true;
                                                  return (
                                                      (p.name || '').toLowerCase().includes(q) ||
                                                      (p.sku || '').toLowerCase().includes(q)
                                                  );
                                              })
                                              .slice(0, 12)
                                        : [];

                                    return (
                                        <div
                                            key={group.id}
                                            className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                                        >
                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                            group.confidence === 'HIGH'
                                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                                : 'bg-sky-50 text-sky-800 border-sky-200'
                                                        }`}
                                                    >
                                                        {group.reasonLabel}
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-700">
                                                        Chọn {activeIds.length}/{group.products.length + addedProducts.length} sản phẩm
                                                    </span>
                                                    {excludedSet.size > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200/70 text-slate-600">
                                                            Đã tách {excludedSet.size}
                                                        </span>
                                                    )}
                                                    {addedProducts.length > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            +{addedProducts.length} thêm tay
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (isAddingHere) {
                                                                setAddingToGroupId(null);
                                                                setGroupAddSearch('');
                                                            } else {
                                                                setAddingToGroupId(group.id);
                                                                setGroupAddSearch('');
                                                            }
                                                        }}
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                                            isAddingHere
                                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                                                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                                                        }`}
                                                        title="Thêm sản phẩm khác vào nhóm gộp này"
                                                    >
                                                        <Plus size={13} />
                                                        <span>Thêm SP</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDismissGroup(group)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-semibold cursor-pointer transition-colors"
                                                        title="Các sản phẩm này khác nhau — giữ riêng và ẩn nhóm gợi ý này"
                                                    >
                                                        <EyeOff size={13} />
                                                        <span>Giữ riêng</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={activeIds.length < 2}
                                                        onClick={() => loadPreviewForIds(activeIds)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                                    >
                                                        <GitMerge size={13} />
                                                        <span>
                                                            {activeIds.length < 2
                                                                ? 'Cần ≥ 2 SP'
                                                                : `Gộp ${activeIds.length} SP`}
                                                        </span>
                                                        <ArrowRight size={13} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="divide-y divide-slate-100">
                                                {group.products.map((p: any) => {
                                                    const isExcluded = excludedSet.has(p.id);
                                                    return (
                                                        <div
                                                            key={p.id}
                                                            className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                                                                isExcluded ? 'bg-slate-50/70 opacity-60' : ''
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleExcludeFromGroup(group.id, p.id)}
                                                                    title={
                                                                        isExcluded
                                                                            ? 'Thêm lại sản phẩm này vào nhóm gộp'
                                                                            : 'Tách sản phẩm này ra khỏi nhóm (giữ riêng)'
                                                                    }
                                                                    className={`w-6 h-6 rounded-md inline-flex items-center justify-center border shrink-0 cursor-pointer transition-colors ${
                                                                        isExcluded
                                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                                                            : 'bg-rose-50/80 text-rose-600 border-rose-200 hover:bg-rose-100'
                                                                    }`}
                                                                >
                                                                    {isExcluded ? <Plus size={13} /> : <Minus size={13} />}
                                                                </button>
                                                                <span className="font-mono text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                                                                    {p.sku}
                                                                </span>
                                                                <span
                                                                    className={`font-semibold truncate ${
                                                                        isExcluded
                                                                            ? 'line-through text-slate-400'
                                                                            : 'text-slate-900'
                                                                    }`}
                                                                >
                                                                    {p.name}
                                                                </span>
                                                                {isExcluded && (
                                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-600 shrink-0">
                                                                        Giữ riêng
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-3 shrink-0 text-[11px]">
                                                                <span className="text-slate-500">
                                                                    Tồn:{' '}
                                                                    <strong className="font-mono text-slate-800">
                                                                        {getProductTotalStock(p)} {p.unit || 'Cái'}
                                                                    </strong>
                                                                </span>
                                                                <span className="text-slate-500 font-mono">
                                                                    {formatMoney(p.salePrice || 0)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}

                                                {/* User-added extra products */}
                                                {addedProducts.map((p: any) => (
                                                    <div
                                                        key={`added_${p.id}`}
                                                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs bg-emerald-50/40"
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => removeAddedProductFromGroup(group.id, p.id)}
                                                                title="Bỏ sản phẩm vừa thêm ra khỏi nhóm"
                                                                className="w-6 h-6 rounded-md inline-flex items-center justify-center border shrink-0 cursor-pointer bg-rose-50/80 text-rose-600 border-rose-200 hover:bg-rose-100 transition-colors"
                                                            >
                                                                <Minus size={13} />
                                                            </button>
                                                            <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded shrink-0">
                                                                {p.sku}
                                                            </span>
                                                            <span className="font-semibold text-slate-900 truncate">
                                                                {p.name}
                                                            </span>
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">
                                                                Thêm tay
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-3 shrink-0 text-[11px]">
                                                            <span className="text-slate-500">
                                                                Tồn:{' '}
                                                                <strong className="font-mono text-slate-800">
                                                                    {getProductTotalStock(p)} {p.unit || 'Cái'}
                                                                </strong>
                                                            </span>
                                                            <span className="text-slate-500 font-mono">
                                                                {formatMoney(p.salePrice || 0)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>

                                            {/* Inline "+" Search Picker */}
                                            {isAddingHere && (
                                                <div className="p-3 bg-slate-50/90 border-t border-slate-200 space-y-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className="relative flex-1">
                                                            <Search
                                                                size={13}
                                                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                                                            />
                                                            <input
                                                                type="text"
                                                                autoFocus
                                                                value={groupAddSearch}
                                                                onChange={(e) => setGroupAddSearch(e.target.value)}
                                                                placeholder="Tìm tên hoặc mã SKU sản phẩm để thêm vào nhóm gộp này..."
                                                                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-emerald-500"
                                                            />
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setAddingToGroupId(null);
                                                                setGroupAddSearch('');
                                                            }}
                                                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 cursor-pointer"
                                                            title="Đóng tìm kiếm"
                                                        >
                                                            <X size={13} />
                                                        </button>
                                                    </div>
                                                    <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                                                        {addCandidates.length > 0 ? (
                                                            addCandidates.map((cand: any) => (
                                                                <div
                                                                    key={cand.id}
                                                                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-emerald-50/50"
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                                                                            {cand.sku}
                                                                        </span>
                                                                        <span className="truncate font-medium text-slate-800">
                                                                            {cand.name}
                                                                        </span>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => addProductToGroup(group.id, cand.id)}
                                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                                                                    >
                                                                        <Plus size={11} />
                                                                        <span>Thêm</span>
                                                                    </button>
                                                                </div>
                                                            ))
                                                        ) : (
                                                            <div className="p-3 text-center text-[11px] text-slate-400">
                                                                Không tìm thấy sản phẩm phù hợp để thêm.
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="p-10 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 space-y-2">
                                <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
                                <p className="text-sm font-bold text-slate-800 m-0">
                                    Không phát hiện nhóm sản phẩm trùng tự động nào!
                                </p>
                                <p className="text-xs text-slate-500 m-0">
                                    Nếu vẫn có các mã tên khác nhau nhưng thực tế là cùng 1 mặt hàng, chuyển sang tab{' '}
                                    <button
                                        type="button"
                                        onClick={() => setScanTab('MANUAL')}
                                        className="font-bold text-emerald-700 hover:underline cursor-pointer"
                                    >
                                        Chọn gộp thủ công
                                    </button>{' '}
                                    để tự chọn và gộp.
                                </p>
                            </div>
                        )
                    ) : (
                        <div className="space-y-3">
                            <div className="relative">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={manualSearch}
                                    onChange={(e) => setManualSearch(e.target.value)}
                                    placeholder="Tìm sản phẩm theo tên, mã SKU hoặc tên cũ..."
                                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:border-emerald-500"
                                />
                            </div>
                            <div className="border border-slate-200 rounded-xl max-h-[50vh] overflow-y-auto divide-y divide-slate-100">
                                {filteredManualProducts.map((p: any) => {
                                    const checked = manualSelectedIds.includes(p.id);
                                    return (
                                        <label
                                            key={p.id}
                                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                                                checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleManualId(p.id)}
                                                    className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                                />
                                                <span className="font-mono text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                                                    {p.sku}
                                                </span>
                                                <span className="font-semibold text-slate-900 truncate">{p.name}</span>
                                            </div>
                                            <span className="font-mono text-[11px] text-slate-600 shrink-0">
                                                Tồn: <strong>{getProductTotalStock(p)}</strong> {p.unit || 'Cái'}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* STEP 2: CONFIGURE MASTER + CONFIRM ACTUAL STOCK */}
            {step === 'CONFIGURE' && (
                isLoadingPreview || !preview ? (
                    <div className="py-12 text-center">
                        <Loader2 size={28} className="mx-auto animate-spin text-emerald-600 mb-2" />
                        <p className="text-xs font-semibold text-slate-600">
                            Đang kiểm tra tồn kho và các chứng từ liên kết...
                        </p>
                    </div>
                ) : (
                    <div className="space-y-5 max-h-[68vh] overflow-y-auto pr-1">
                        {/* 1. Pick Master Product */}
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 m-0">
                                    <ShieldCheck size={15} className="text-emerald-600" />
                                    1. Chọn 1 Sản Phẩm Chuẩn Giữ Lại ({preview.products.length} SP trong nhóm)
                                </h4>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowConfigAddPicker((v) => !v);
                                        setConfigAddSearch('');
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer transition-colors"
                                >
                                    <Plus size={13} />
                                    <span>Thêm SP vào nhóm</span>
                                </button>
                            </div>

                            {showConfigAddPicker && (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <div className="relative flex-1">
                                            <Search
                                                size={13}
                                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                                            />
                                            <input
                                                type="text"
                                                autoFocus
                                                value={configAddSearch}
                                                onChange={(e) => setConfigAddSearch(e.target.value)}
                                                placeholder="Tìm tên hoặc mã SKU sản phẩm cần gộp thêm..."
                                                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-emerald-500"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowConfigAddPicker(false);
                                                setConfigAddSearch('');
                                            }}
                                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 cursor-pointer"
                                        >
                                            <X size={13} />
                                        </button>
                                    </div>
                                    <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                                        {(products || [])
                                            .filter((cand: any) => {
                                                if (preview.products.some((p) => p.id === cand.id)) return false;
                                                const q = configAddSearch.trim().toLowerCase();
                                                if (!q) return true;
                                                return (
                                                    (cand.name || '').toLowerCase().includes(q) ||
                                                    (cand.sku || '').toLowerCase().includes(q)
                                                );
                                            })
                                            .slice(0, 10)
                                            .map((cand: any) => (
                                                <div
                                                    key={cand.id}
                                                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-emerald-50/50"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                                                            {cand.sku}
                                                        </span>
                                                        <span className="truncate font-medium text-slate-800">
                                                            {cand.name}
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const nextIds = [...preview.products.map((p) => p.id), cand.id];
                                                            setShowConfigAddPicker(false);
                                                            setConfigAddSearch('');
                                                            loadPreviewForIds(nextIds);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                                                    >
                                                        <Plus size={11} />
                                                        <span>Thêm</span>
                                                    </button>
                                                </div>
                                            ))}
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-2">
                                {preview.products.map((p) => {
                                    const isMaster = p.id === masterId;
                                    return (
                                        <div
                                            key={p.id}
                                            onClick={() => handleSelectMaster(p)}
                                            className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-wrap items-center justify-between gap-2 ${
                                                isMaster
                                                    ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-500/20'
                                                    : 'bg-white border-slate-200 hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                <input
                                                    type="radio"
                                                    name="master-product"
                                                    checked={isMaster}
                                                    onChange={() => handleSelectMaster(p)}
                                                    className="accent-emerald-600 w-4 h-4 cursor-pointer shrink-0"
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                                                            {p.sku}
                                                        </span>
                                                        <span className="font-bold text-xs text-slate-900">
                                                            {p.name}
                                                        </span>
                                                        {isMaster ? (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                                                                SẢN PHẨM CHUẨN
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                                <Trash2 size={10} /> Sẽ gộp &amp; xóa
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2.5">
                                                        <span>
                                                            Tồn kho: <strong className="font-mono text-slate-800">{p.totalStock} {p.unit}</strong>
                                                        </span>
                                                        <span>•</span>
                                                        <span>
                                                            Chứng từ liên kết: <strong className="text-slate-800">{p.totalLinkedDocs}</strong>
                                                        </span>
                                                        <span>•</span>
                                                        <span>
                                                            Giá nhập: <strong className="font-mono">{formatMoney(p.importPrice)}</strong> / Giá bán:{' '}
                                                            <strong className="font-mono">{formatMoney(p.salePrice)}</strong>
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                            {preview.products.length > 2 && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        const nextIds = preview.products
                                                            .filter((x) => x.id !== p.id)
                                                            .map((x) => x.id);
                                                        loadPreviewForIds(nextIds);
                                                    }}
                                                    title="Tách sản phẩm này ra khỏi nhóm gộp (giữ riêng)"
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 shrink-0 cursor-pointer transition-colors"
                                                >
                                                    <Minus size={12} />
                                                    <span>Tách ra</span>
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Editable Canonical Master Details */}
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-6 gap-3">
                                <div className="sm:col-span-4">
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                        Tên sản phẩm chuẩn sau gộp *
                                    </label>
                                    <input
                                        type="text"
                                        value={masterName}
                                        onChange={(e) => setMasterName(e.target.value)}
                                        className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                        Mã SKU chuẩn *
                                    </label>
                                    <input
                                        type="text"
                                        value={masterSku}
                                        onChange={(e) => setMasterSku(e.target.value.toUpperCase())}
                                        className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">ĐVT</label>
                                    <input
                                        type="text"
                                        value={masterUnit}
                                        onChange={(e) => setMasterUnit(e.target.value)}
                                        className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                        Giá nhập chuẩn
                                    </label>
                                    <input
                                        type="number"
                                        value={masterImportPrice}
                                        onChange={(e) => setMasterImportPrice(e.target.value)}
                                        className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                        Giá bán chuẩn
                                    </label>
                                    <input
                                        type="number"
                                        value={masterSalePrice}
                                        onChange={(e) => setMasterSalePrice(e.target.value)}
                                        className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* 2. CRITICAL: ACTUAL STOCK RECONCILIATION PER WAREHOUSE */}
                        <div className="p-4 rounded-2xl bg-amber-50/70 border-2 border-amber-300 space-y-3">
                            <div className="flex items-start gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                                    <Warehouse size={16} />
                                </div>
                                <div>
                                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-950 m-0">
                                        2. Xác Nhận Số Lượng Tồn Kho Thực Tế Còn Lại Sau Khi Gộp
                                    </h4>
                                    <p className="text-[11px] text-amber-900/90 mt-0.5 mb-0 leading-relaxed">
                                        Các sản phẩm đang gộp có thể có số lượng tồn kho khác nhau hoặc từng nhập trùng 2 lần. Vui lòng{' '}
                                        <strong>xác nhận chính xác số lượng thực tế còn lại trong từng kho</strong>. Nếu số thực tế khác tổng cộng dồn, hệ thống sẽ tự lập phiếu điều chỉnh kho để minh bạch sổ sách.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-2.5">
                                {preview.warehouseSummaries.map((wh) => {
                                    const masterRow = wh.perProduct.find((x) => x.productId === masterId);
                                    const masterQty = masterRow?.quantity || 0;
                                    const actualVal = Number(actualStockMap[wh.warehouseId] ?? wh.summedQuantity);
                                    const delta = (Number.isNaN(actualVal) ? wh.summedQuantity : actualVal) - wh.summedQuantity;

                                    return (
                                        <div
                                            key={wh.warehouseId}
                                            className="p-3 rounded-xl bg-white border border-amber-200 space-y-2"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                                    <Package size={14} className="text-amber-600" />
                                                    <span>{wh.warehouseName}</span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                    {wh.perProduct.map((pp) => (
                                                        <span
                                                            key={pp.productId}
                                                            className={`px-2 py-0.5 rounded-md font-mono border ${
                                                                pp.productId === masterId
                                                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-bold'
                                                                    : 'bg-slate-50 text-slate-600 border-slate-200'
                                                            }`}
                                                            title={pp.name}
                                                        >
                                                            {pp.sku}: {pp.quantity}
                                                        </span>
                                                    ))}
                                                    <span className="font-bold text-slate-700">
                                                        = Tổng sổ sách: <span className="font-mono text-indigo-700">{wh.summedQuantity}</span>
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-xs font-bold text-slate-700">
                                                        Số lượng thực tế còn lại:
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={actualStockMap[wh.warehouseId] ?? String(wh.summedQuantity)}
                                                        onChange={(e) =>
                                                            setActualStockMap((prev) => ({
                                                                ...prev,
                                                                [wh.warehouseId]: e.target.value,
                                                            }))
                                                        }
                                                        className="w-24 px-2.5 py-1.5 rounded-lg border-2 border-emerald-400 bg-emerald-50/40 text-sm font-mono font-extrabold text-emerald-900 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                                    />
                                                    <span className="text-xs text-slate-500 font-semibold">{masterUnit}</span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setActualStockMap((prev) => ({
                                                                ...prev,
                                                                [wh.warehouseId]: String(wh.summedQuantity),
                                                            }))
                                                        }
                                                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                                    >
                                                        Cộng dồn ({wh.summedQuantity})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setActualStockMap((prev) => ({
                                                                ...prev,
                                                                [wh.warehouseId]: String(masterQty),
                                                            }))
                                                        }
                                                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold cursor-pointer"
                                                    >
                                                        Giữ theo SP chuẩn ({masterQty})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setActualStockMap((prev) => ({
                                                                ...prev,
                                                                [wh.warehouseId]: '0',
                                                            }))
                                                        }
                                                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                                                    >
                                                        Về 0
                                                    </button>
                                                </div>
                                            </div>

                                            {delta !== 0 && (
                                                <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200/80 flex items-center gap-1.5">
                                                    <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                                                    <span>
                                                        Chênh lệch <strong>{delta > 0 ? `+${delta}` : delta}</strong> so với tổng sổ sách ({wh.summedQuantity}) — hệ thống sẽ tự lập phiếu điều chỉnh kho <code>ADJ-MERGE</code> để lưu vết.
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            <input
                                type="text"
                                value={stockNote}
                                onChange={(e) => setStockNote(e.target.value)}
                                placeholder="Ghi chú kiểm kê / lý do xác nhận tồn kho (không bắt buộc)..."
                                className="w-full px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-xs text-slate-800 focus:outline-none focus:border-amber-400"
                            />

                            {hasStockDifferences && (
                                <label className="flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer pt-1">
                                    <input
                                        type="checkbox"
                                        checked={stockConfirmed}
                                        onChange={(e) => setStockConfirmed(e.target.checked)}
                                        className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                                    />
                                    <span>
                                        Tôi đã kiểm tra và xác nhận số lượng tồn kho thực tế ở trên là chính xác.
                                    </span>
                                </label>
                            )}
                        </div>

                        {/* 3. Impact Summary & Saved Aliases */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <FileText size={14} className="text-blue-600" />
                                    <span>Dữ liệu lịch sử được chuyển an toàn</span>
                                </div>
                                <p className="text-[11px] text-slate-600 m-0 leading-relaxed">
                                    Toàn bộ <strong>{totalLinkedToTransfer} dòng chứng từ &amp; serial</strong> (Báo giá, Đơn hàng, Hóa đơn, Mua hàng, Phiếu kho, Bảo hành) của {duplicatesList.length} sản phẩm trùng sẽ được tự động gắn sang <strong>[{masterSku}]</strong> và <strong>giữ nguyên tên gốc trên các hóa đơn/báo giá cũ</strong> — không ảnh hưởng dữ liệu lịch sử.
                                </p>
                            </div>

                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <Tag size={14} className="text-emerald-600" />
                                    <span>Tên cũ &amp; Mã cũ tự lưu thành Bí danh ({previewAliases.length})</span>
                                </div>
                                {previewAliases.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {previewAliases.slice(0, 8).map((al, i) => (
                                            <span
                                                key={i}
                                                className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-700"
                                            >
                                                {al}
                                            </span>
                                        ))}
                                        {previewAliases.length > 8 && (
                                            <span className="text-[10px] text-slate-400">
                                                +{previewAliases.length - 8} khác
                                            </span>
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-slate-400 m-0">Không có bí danh mới.</p>
                                )}
                            </div>
                        </div>
                    </div>
                )
            )}
        </Modal>
    );
}
