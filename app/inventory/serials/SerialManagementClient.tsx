'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { 
    Globe,
    Code,
    ExternalLink,
    QrCode, 
    Search, 
    Plus, 
    ShieldCheck, 
    ShieldAlert, 
    CheckCircle2, 
    Package, 
    User, 
    FileText, 
    Clock, 
    RefreshCw,
    X,
    Filter,
    Upload,
    ArrowUpRight,
    Trash2,
    CheckSquare,
    Square,
    AlertCircle,
    Warehouse,
    Phone,
    Mail,
    Calendar,
    Copy,
    Check,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    BellRing,
    Wrench,
    ArrowRightLeft,
    RotateCcw,
    History,
    MessageSquare,
    SlidersHorizontal,
    Sparkles,
    ChevronDown,
    ChevronUp,
    Barcode,
    ClipboardPaste,
    Tag,
    KeyRound,
    Pencil,
    Scale,
    ClipboardCheck,
    AlertTriangle,
    FileSpreadsheet,
    Printer
} from 'lucide-react';
import ProductSearchSelect from '@/app/components/inventory/ProductSearchSelect';
import { 
    fetchSerials,
    getInventorySerialDiscrepancies,
    reconcileInventoryToSerials,
    schedulePhysicalInventoryAudit, 
    createSerialRecord, 
    bulkCreateSerials, 
    dispatchSerialsAction,
    updateSerialRecord,
    updateSerialStatus,
    deleteSerialRecord,
    lookupWarranty 
} from './actions';
import { calculateWarrantyRemaining } from '@/lib/warranty';

// Modal components
import ReceiveDefectiveModal from './components/ReceiveDefectiveModal';
import SwapSerialModal from './components/SwapSerialModal';
import RepairCompleteModal from './components/RepairCompleteModal';
import SerialTimelineCareModal from './components/SerialTimelineCareModal';
import WarrantyAlertsModal from './components/WarrantyAlertsModal';
import WarrantyReturnSlipModal from './components/WarrantyReturnSlipModal';

interface SerialManagementClientProps {
    userRole?: string;
    userPermissions?: string[];
}

export default function SerialManagementClient({
    userRole = 'USER',
    userPermissions = []
}: SerialManagementClientProps) {
    const { data: session } = useSession();
    const effectiveRole = userRole || session?.user?.role || 'USER';
    const effectivePermissions = (userPermissions && userPermissions.length > 0) 
        ? userPermissions 
        : (((session?.user as any)?.permissions as string[]) || []);

    const isAdmin = effectiveRole === 'ADMIN';
    const isManager = effectiveRole === 'MANAGER';
    const isAdminOrManager = isAdmin || isManager;

    const canCreate = isAdminOrManager || 
        effectivePermissions.includes('WAREHOUSES_CREATE') || 
        effectivePermissions.includes('INVENTORY_TX_CREATE') ||
        effectivePermissions.includes('PRODUCTS_CREATE');

    const canEdit = isAdminOrManager || 
        effectivePermissions.includes('WAREHOUSES_EDIT') || 
        effectivePermissions.includes('INVENTORY_TX_EDIT') ||
        effectivePermissions.includes('PRODUCTS_EDIT');

    const canDelete = isAdmin || effectivePermissions.includes('WAREHOUSES_DELETE');

    const canManageWarranty = isAdminOrManager || 
        effectivePermissions.includes('WAREHOUSES_EDIT') || 
        effectivePermissions.includes('INVENTORY_TX_CREATE');

    const [serials, setSerials] = useState<any[]>([]);
    const [products, setProducts] = useState<any[]>([]);
    const [customers, setCustomers] = useState<any[]>([]);
    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [stats, setStats] = useState({ total: 0, inStock: 0, sold: 0, other: 0, underWarranty: 0, defective: 0, replaced: 0, expiringSoon: 0 });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [productFilter, setProductFilter] = useState('');
    const [warehouseFilter, setWarehouseFilter] = useState('');

    // Pagination
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState<number | string>(15);
    const [totalPages, setTotalPages] = useState(1);
    const [totalFilteredCount, setTotalFilteredCount] = useState(0);

    // Sorting
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    // New Modals State
    const [showRmaModal, setShowRmaModal] = useState(false);
    const [rmaTargetSerial, setRmaTargetSerial] = useState<any | null>(null);

    const [showSwapModal, setShowSwapModal] = useState(false);
    const [swapOldSerial, setSwapOldSerial] = useState<any | null>(null);

    const [showRepairModal, setShowRepairModal] = useState(false);
    const [repairTargetSerial, setRepairTargetSerial] = useState<any | null>(null);

    const [showTimelineModal, setShowTimelineModal] = useState(false);
    const [timelineTargetSerial, setTimelineTargetSerial] = useState<any | null>(null);

    const [showWarrantyAlertsModal, setShowWarrantyAlertsModal] = useState(false);

    // Phiếu trả bảo hành & Biên bản bàn giao thiết bị
    const [showSlipModal, setShowSlipModal] = useState(false);
    const [selectedSlipSerial, setSelectedSlipSerial] = useState<any | null>(null);

    // Selection
    const [selectedSerialNumbers, setSelectedSerialNumbers] = useState<string[]>([]);

    // Sorting column handler
    const handleSort = (column: string) => {
        if (sortBy === column) {
            setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortBy(column);
            setSortOrder('asc');
        }
        setPage(1);
    };

    const renderSortIcon = (column: string) => {
        if (sortBy !== column) {
            return <ArrowUpDown className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 inline ml-1 transition-colors" />;
        }
        return sortOrder === 'asc' 
            ? <ArrowUp className="w-3.5 h-3.5 text-blue-600 inline ml-1 font-bold" />
            : <ArrowDown className="w-3.5 h-3.5 text-blue-600 inline ml-1 font-bold" />;
    };

    // Đối Soát & Cảnh Báo Lệch Tồn Kho vs Serial
    const [discrepancies, setDiscrepancies] = useState<any[]>([]);
    const [loadingDiscrepancies, setLoadingDiscrepancies] = useState(false);
    const [actionProcessingId, setActionProcessingId] = useState<string | null>(null);
    const [isDiscrepancyExpanded, setIsDiscrepancyExpanded] = useState(true);

    const loadDiscrepancies = async () => {
        setLoadingDiscrepancies(true);
        try {
            const res = await getInventorySerialDiscrepancies();
            if (res.success) {
                setDiscrepancies(res.discrepancies || []);
            }
        } catch (e) {
            console.error('Lỗi tải đối soát tồn kho serial:', e);
        } finally {
            setLoadingDiscrepancies(false);
        }
    };

    const handleReconcile = async (item: any) => {
        if (!await confirmModal(`Xác nhận điều chỉnh Tồn kho WMS của sản phẩm "${item.productName}" thành ${item.serialQty} chiếc để khớp chính xác với số mã Serial đang có trong kho?`)) {
            return;
        }
        setActionProcessingId(item.productId);
        try {
            const res = await reconcileInventoryToSerials(item.productId, item.warehouseId);
            if (res.success) {
                toast.success(res.message || 'Thao tác thành công');
                await Promise.all([loadData(), loadDiscrepancies()]);
            } else {
                toast.error(res.error || 'Lỗi khi cân bằng tồn kho');
            }
        } catch (err: any) {
            toast.error(err.message || 'Lỗi hệ thống');
        } finally {
            setActionProcessingId(null);
        }
    };

    // Audit Schedule Modal (replaces native browser prompt)
    const [auditModalItem, setAuditModalItem] = useState<any | null>(null);
    const [auditNotes, setAuditNotes] = useState('');
    const [submittingAudit, setSubmittingAudit] = useState(false);

    const handleScheduleAudit = (item: any) => {
        setAuditModalItem(item);
        setAuditNotes('Yêu cầu kiểm đếm lại toàn bộ thiết bị thực tế tại kho và đối chiếu mã vạch serial/IMEI');
    };

    const handleConfirmScheduleAudit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!auditModalItem) return;
        setSubmittingAudit(true);
        setActionProcessingId(auditModalItem.productId);
        try {
            const res = await schedulePhysicalInventoryAudit(
                auditModalItem.productId,
                auditModalItem.warehouseId,
                auditNotes.trim()
            );
            if (res.success) {
                toast.success(res.message || 'Thao tác thành công');
                setAuditModalItem(null);
            } else {
                toast.error(res.error || 'Lỗi khi tạo yêu cầu kiểm kho');
            }
        } catch (err: any) {
            toast.error(err.message || 'Lỗi hệ thống');
        } finally {
            setSubmittingAudit(false);
            setActionProcessingId(null);
        }
    };

    // Modal Single Add
    const [showAddModal, setShowAddModal] = useState(false);
    const [selectedProductId, setSelectedProductId] = useState('');
    const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
    const [newSerial, setNewSerial] = useState('');
    const [serialTags, setSerialTags] = useState<string[]>([]);
    const [newNotes, setNewNotes] = useState('');
    const [savingSingle, setSavingSingle] = useState(false);

    // Modal Edit Serial & Product (Sửa sản phẩm / serial khi nhập sai)
    const [showEditModal, setShowEditModal] = useState(false);
    const [editingSerial, setEditingSerial] = useState<any>(null);
    const [editProductId, setEditProductId] = useState('');
    const [editSerialNumber, setEditSerialNumber] = useState('');
    const [editWarehouseId, setEditWarehouseId] = useState('');
    const [editStatus, setEditStatus] = useState('IN_STOCK');
    const [editNotes, setEditNotes] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);

    const handleOpenEditModal = (item: any) => {
        setEditingSerial(item);
        setEditProductId(item.productId || item.product?.id || '');
        setEditSerialNumber(item.serialNumber || '');
        setEditWarehouseId(item.warehouseId || item.warehouse?.id || '');
        setEditStatus(item.status || 'IN_STOCK');
        setEditNotes(item.notes || '');
        setShowEditModal(true);
    };

    const handleUpdateSerial = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingSerial) return;
        if (!editProductId) {
            toast.warning('Vui lòng chọn sản phẩm chính xác');
            return;
        }
        if (!editSerialNumber.trim()) {
            toast.warning('Số Serial/IMEI không được để trống');
            return;
        }

        setSavingEdit(true);
        const res = await updateSerialRecord({
            id: editingSerial.id,
            productId: editProductId,
            serialNumber: editSerialNumber.trim(),
            warehouseId: editWarehouseId || undefined,
            status: editStatus,
            notes: editNotes
        });
        setSavingEdit(false);

        if (res.success) {
            toast.success(`Đã cập nhật thông tin sản phẩm và Serial "${editSerialNumber.trim()}" thành công!`);
            setShowEditModal(false);
            setEditingSerial(null);
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi cập nhật Serial');
        }
    };

    // Modal Bulk Import (Nhập hàng loạt 100 - 200 serial)
    const [showBulkModal, setShowBulkModal] = useState(false);
    const [bulkProductId, setBulkProductId] = useState('');
    const [bulkWarehouseId, setBulkWarehouseId] = useState('');
    const [bulkText, setBulkText] = useState('');
    const [bulkNotes, setBulkNotes] = useState('');
    const [savingBulk, setSavingBulk] = useState(false);

    // Modal Dispatch / Sell (Xuất bán cho khách hàng)
    const [showDispatchModal, setShowDispatchModal] = useState(false);
    const [dispatchCustomerId, setDispatchCustomerId] = useState('');
    const [dispatchWarrantyMonths, setDispatchWarrantyMonths] = useState(12);
    const [dispatchNotes, setDispatchNotes] = useState('');
    const [dispatchSerialList, setDispatchSerialList] = useState<string[]>([]);
    const [savingDispatch, setSavingDispatch] = useState(false);

    // Lookup state
    const [lookupSearch, setLookupSearch] = useState('');
    const [lookupResult, setLookupResult] = useState<any>(null);
    const activeWarrantyStats = useMemo(() => {
        if (!lookupResult || !lookupResult.warrantyEndDate) return null;
        return calculateWarrantyRemaining(lookupResult.warrantyEndDate, lookupResult.warrantyMonths);
    }, [lookupResult]);
    const [showEmbedCode, setShowEmbedCode] = useState(false);
    const [copiedPublicUrl, setCopiedPublicUrl] = useState(false);
    const [copiedEmbedSnippet, setCopiedEmbedSnippet] = useState(false);

    const getPublicLookupUrl = () => {
        if (typeof window !== 'undefined') {
            return `${window.location.origin}/warranty`;
        }
        return '/warranty';
    };

    const handleCopyPublicUrl = () => {
        const url = getPublicLookupUrl();
        navigator.clipboard.writeText(url);
        setCopiedPublicUrl(true);
        toast.success('Đã sao chép đường link tra cứu bảo hành công khai!');
        setTimeout(() => setCopiedPublicUrl(false), 2000);
    };

    const handleCopyEmbedCode = () => {
        const snippet = `<iframe src="${getPublicLookupUrl()}?embed=true" width="100%" height="720" frameborder="0" style="border:none;border-radius:16px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.1);"></iframe>`;
        navigator.clipboard.writeText(snippet);
        setCopiedEmbedSnippet(true);
        toast.success('Đã sao chép mã nhúng Iframe cho website!');
        setTimeout(() => setCopiedEmbedSnippet(false), 2000);
    };
    const [lookingUp, setLookingUp] = useState(false);

    const loadData = async (targetPage?: number) => {
        setLoading(true);
        const currentPage = targetPage !== undefined ? targetPage : page;
        const res = await fetchSerials({
            search,
            status: statusFilter,
            productId: productFilter || undefined,
            warehouseId: warehouseFilter || undefined,
            page: currentPage,
            pageSize,
            sortBy,
            sortOrder
        });
        if (res.success) {
            setSerials(res.serials || []);
            setProducts(res.products || []);
            setCustomers(res.customers || []);
            setWarehouses(res.warehouses || []);
            if (res.stats) setStats(res.stats as any);
            if (res.pagination) {
                setTotalPages(res.pagination.totalPages || 1);
                setTotalFilteredCount(res.pagination.total || 0);
            }
        } else {
            toast.error(res.error || 'Lỗi khi tải dữ liệu');
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, [page, pageSize, sortBy, sortOrder, statusFilter, productFilter, warehouseFilter]);

    useEffect(() => {
        loadDiscrepancies();
    }, []);

    // Parse bulk text into distinct serials
    const parsedBulkSerials = useMemo(() => {
        if (!bulkText.trim()) return [];
        // Split by newline, comma, semicolon, tab or space
        const tokens = bulkText
            .split(/[\r\n,;\t]+/)
            .map(s => s.trim())
            .filter(Boolean);
        return Array.from(new Set(tokens));
    }, [bulkText]);

    const duplicateBulkCount = useMemo(() => {
        if (!bulkText.trim()) return 0;
        const rawTokens = bulkText.split(/[\r\n,;\t]+/).map(s => s.trim()).filter(Boolean);
        return Math.max(0, rawTokens.length - parsedBulkSerials.length);
    }, [bulkText, parsedBulkSerials.length]);

    const handleBulkPasteClipboard = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (!text || !text.trim()) {
                toast.info('Bộ nhớ tạm (Clipboard) đang trống.');
                return;
            }
            setBulkText(prev => prev ? `${prev}\n${text.trim()}` : text.trim());
            toast.success('Đã dán danh sách mã từ Clipboard!');
        } catch {
            toast.info('Nhấn Ctrl+V vào ô văn bản để dán danh sách mã');
        }
    };

    const handleBulkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const text = event.target?.result as string;
            if (text) {
                setBulkText(prev => prev ? `${prev}\n${text.trim()}` : text.trim());
                toast.success(`Đã đọc nội dung từ tệp "${file.name}"!`);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const handleInsertSampleSerials = () => {
        const sample = `SN-WIN11-PRO-001\nSN-WIN11-PRO-002\nSN-WIN11-PRO-003\nSN-WIN11-PRO-004\nSN-WIN11-PRO-005`;
        setBulkText(sample);
        toast.info('Đã điền 5 mã mẫu thử nghiệm');
    };

    const handleAddTag = () => {
        const trimmed = newSerial.trim();
        if (!trimmed) return;
        const tokens = trimmed.split(/[\r\n,;\t]+/).map(s => s.trim()).filter(Boolean);
        if (tokens.length === 0) return;

        setSerialTags(prev => {
            const combined = [...prev];
            let addedCount = 0;
            tokens.forEach(tok => {
                if (!combined.includes(tok)) {
                    combined.push(tok);
                    addedCount++;
                }
            });
            if (addedCount === 0) {
                toast.warning('Mã này đã có trong danh sách thẻ!');
            }
            return combined;
        });
        setNewSerial('');
    };

    const handlePasteClipboard = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (!text || !text.trim()) {
                toast.info('Bộ nhớ tạm (Clipboard) đang trống.');
                return;
            }
            const tokens = text.split(/[\r\n,;\t]+/).map(s => s.trim()).filter(Boolean);
            if (tokens.length === 0) return;

            setSerialTags(prev => {
                const combined = [...prev];
                tokens.forEach(tok => {
                    if (!combined.includes(tok)) {
                        combined.push(tok);
                    }
                });
                return combined;
            });
            toast.success(`Đã nhận diện ${tokens.length} mã thẻ từ clipboard!`);
        } catch (err) {
            toast.info('Nhấn Ctrl+V để dán mã vào ô nhập');
        }
    };

    const handleInputPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        const text = e.clipboardData.getData('text');
        if (!text) return;
        const tokens = text.split(/[\r\n,;\t]+/).map(s => s.trim()).filter(Boolean);
        if (tokens.length > 1) {
            e.preventDefault();
            setSerialTags(prev => {
                const combined = [...prev];
                tokens.forEach(tok => {
                    if (!combined.includes(tok)) {
                        combined.push(tok);
                    }
                });
                return combined;
            });
            setNewSerial('');
            toast.success(`Đã nhận diện và thêm ${tokens.length} mã thẻ từ nội dung dán!`);
        }
    };

    const handleRemoveTag = (index: number) => {
        setSerialTags(prev => prev.filter((_, idx) => idx !== index));
    };

    const handleCreateSerial = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedProductId) {
            toast.warning('Vui lòng chọn sản phẩm cần nhập Serial');
            return;
        }

        // Combine tags and any leftover text in the input
        const allSerials = [...serialTags];
        const trimmedInput = newSerial.trim();
        if (trimmedInput) {
            const pendingTokens = trimmedInput.split(/[\r\n,;\t]+/).map(s => s.trim()).filter(Boolean);
            pendingTokens.forEach(tok => {
                if (!allSerials.includes(tok)) {
                    allSerials.push(tok);
                }
            });
        }

        if (allSerials.length === 0) {
            toast.warning('Vui lòng nhập ít nhất 1 số Serial / IMEI / Mã thẻ');
            return;
        }

        setSavingSingle(true);
        if (allSerials.length === 1) {
            const res = await createSerialRecord({
                productId: selectedProductId,
                serialNumber: allSerials[0],
                warehouseId: selectedWarehouseId || undefined,
                notes: newNotes
            });
            setSavingSingle(false);

            if (res.success) {
                toast.success(`Đã thêm mã "${allSerials[0]}" vào kho thành công!`);
                setShowAddModal(false);
                setNewSerial('');
                setSerialTags([]);
                setNewNotes('');
                loadData();
            } else {
                toast.error(res.error || 'Lỗi khi tạo Serial');
            }
        } else {
            const res = await bulkCreateSerials({
                productId: selectedProductId,
                serialNumbers: allSerials,
                warehouseId: selectedWarehouseId || undefined,
                notes: newNotes
            });
            setSavingSingle(false);

            if (res.success) {
                toast.success(`Đã thêm thành công ${res.count} mã Serial / Thẻ vào kho!`);
                setShowAddModal(false);
                setNewSerial('');
                setSerialTags([]);
                setNewNotes('');
                loadData();
            } else {
                toast.error(res.error || 'Lỗi khi tạo danh sách Serial');
            }
        }
    };

    const handleBulkCreateSerials = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!bulkProductId) {
            toast.warning('Vui lòng chọn sản phẩm áp dụng cho lô Serial này');
            return;
        }
        if (parsedBulkSerials.length === 0) {
            toast.warning('Vui lòng dán danh sách số Serial/IMEI');
            return;
        }

        setSavingBulk(true);
        const res = await bulkCreateSerials({
            productId: bulkProductId,
            serialNumbers: parsedBulkSerials,
            warehouseId: bulkWarehouseId || undefined,
            notes: bulkNotes
        });
        setSavingBulk(false);

        if (res.success) {
            toast.success(`Đã nhập kho thành công ${res.count} số Serial/IMEI!`);
            setShowBulkModal(false);
            setBulkText('');
            setBulkNotes('');
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi nhập danh sách Serial');
        }
    };

    const openDispatchModalForSelected = () => {
        if (selectedSerialNumbers.length === 0) {
            toast.warning('Vui lòng chọn ít nhất 1 số Serial để xuất bán');
            return;
        }
        setDispatchSerialList(selectedSerialNumbers);
        setShowDispatchModal(true);
    };

    const openDispatchModalForSingle = (serialNumber: string) => {
        setDispatchSerialList([serialNumber]);
        setShowDispatchModal(true);
    };

    const handleDispatchSerials = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!dispatchCustomerId) {
            toast.warning('Vui lòng chọn khách hàng mua thiết bị');
            return;
        }
        if (dispatchSerialList.length === 0) {
            toast.warning('Chưa có số Serial nào để xuất bán');
            return;
        }

        setSavingDispatch(true);
        const res = await dispatchSerialsAction({
            serialNumbers: dispatchSerialList,
            customerId: dispatchCustomerId,
            warrantyMonths: Number(dispatchWarrantyMonths),
            notes: dispatchNotes
        });
        setSavingDispatch(false);

        if (res.success) {
            toast.success(`Đã xuất bán thành công ${res.count} thiết bị và kích hoạt bảo hành điện tử!`);
            setShowDispatchModal(false);
            setSelectedSerialNumbers([]);
            setDispatchSerialList([]);
            setDispatchNotes('');
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi xuất bán Serial');
        }
    };

    const handleLookup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!lookupSearch.trim()) return;
        setLookingUp(true);
        const res = await lookupWarranty(lookupSearch);
        setLookingUp(false);
        if (res.success) {
            setLookupResult(res.data);
            toast.success('Đã tìm thấy thông tin sản phẩm!');
        } else {
            toast.error(res.error || 'Không tìm thấy thông tin Serial');
            setLookupResult(null);
        }
    };

    const handleToggleSelectSerial = (serialNumber: string) => {
        setSelectedSerialNumbers(prev => 
            prev.includes(serialNumber) 
                ? prev.filter(s => s !== serialNumber) 
                : [...prev, serialNumber]
        );
    };

    const handleSelectAllInStock = () => {
        const inStockSerials = serials
            .filter(s => s.status === 'IN_STOCK')
            .map(s => s.serialNumber);

        if (selectedSerialNumbers.length === inStockSerials.length) {
            setSelectedSerialNumbers([]);
        } else {
            setSelectedSerialNumbers(inStockSerials);
        }
    };

    const handleDeleteSerial = async (id: string, serialNumber: string) => {
        if (!await confirmModal(`Bạn có chắc chắn muốn xóa số Serial "${serialNumber}" khỏi hệ thống không?`)) {
            return;
        }
        const res = await deleteSerialRecord(id);
        if (res.success) {
            toast.success('Đã xóa số Serial thành công');
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi xóa Serial');
        }
    };

    const handleUpdateStatus = async (id: string, newStatus: string) => {
        const res = await updateSerialStatus(id, newStatus);
        if (res.success) {
            toast.success('Cập nhật trạng thái thành công');
            loadData();
        } else {
            toast.error(res.error || 'Lỗi khi cập nhật trạng thái');
        }
    };

    const getStatusBadge = (status: string, extra?: { currentServiceState?: string; warrantyCount?: number; replacementInfo?: any }) => {
        // Ưu tiên hiển thị ĐÃ ĐỔI MỚI nếu máy đã được đổi trả 1-1
        if (
            status === 'REPLACED' || 
            extra?.currentServiceState === 'REPLACED' || 
            (status === 'DEFECTIVE' && (extra?.replacementInfo?.swapType === 'SWAP_OUT_OLD' || extra?.replacementInfo?.replacementSerialNumber))
        ) {
            const newSn = extra?.replacementInfo?.replacementSerialNumber;
            return (
                <span 
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-300 shadow-2xs" 
                    title={newSn ? `Đã thu hồi đổi mới 1-1 sang Serial: ${newSn}` : 'Đã đổi mới thiết bị 1-1'}
                >
                    <RotateCcw className="w-3 h-3 text-purple-600 shrink-0" />
                    Đã đổi mới
                    {newSn && (
                        <span className="text-[10px] text-purple-700 font-mono font-bold ml-0.5">
                            (➜ {newSn})
                        </span>
                    )}
                </span>
            );
        }
        if (status === 'UNDER_WARRANTY' || status === 'WARRANTY_RETURN' || extra?.currentServiceState === 'UNDER_WARRANTY') {
            return (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs animate-pulse">
                    <Wrench className="w-3 h-3 text-amber-600 shrink-0" />
                    Đang bảo hành
                </span>
            );
        }
        if (status === 'DEFECTIVE') {
            return (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                    <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                    Lỗi / Hỏng
                </span>
            );
        }
        if (status === 'SOLD') {
            if (extra?.currentServiceState === 'WARRANTY_COMPLETED' || (extra?.warrantyCount && extra.warrantyCount > 0)) {
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-100 text-teal-800 border border-teal-300" title={`Đã hoàn tất bảo hành (${extra.warrantyCount} lần)`}>
                        <CheckCircle2 className="w-3 h-3 text-teal-600 shrink-0" />
                        Đã trả BH ({extra.warrantyCount} lần)
                    </span>
                );
            }
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                    Đã xuất bán
                </span>
            );
        }
        if (status === 'IN_STOCK') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                    Tồn kho
                </span>
            );
        }
        return <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">{status}</span>;
    };

    return (
        <div className="space-y-5">
            {/* Standard ERP Header Bar */}
            <PageHeader
                badge="KHO VẬN &amp; BẢO HÀNH (WMS)"
                tagline="Theo dõi vòng đời thiết bị, xuất bán &amp; tiếp nhận đổi mới 1-1"
                title="Quản Lý Mã Định Danh Serial / IMEI &amp; Bảo Hành"
                count={stats.total}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {isAdminOrManager && (
                            <button
                                onClick={() => setShowWarrantyAlertsModal(true)}
                                className="inline-flex items-center gap-1.5 h-[36px] px-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer relative"
                                title="Quản lý cảnh báo hết hạn bảo hành &amp; gửi email tự động / bằng tay"
                            >
                                <BellRing className="w-4 h-4 animate-pulse" />
                                <span>Cảnh Báo Hết Hạn BH</span>
                                {stats.expiringSoon > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-white text-orange-600 font-extrabold text-[10px] shadow-xs">
                                        {stats.expiringSoon}
                                    </span>
                                )}
                            </button>
                        )}
                        {canCreate && (
                            <button
                                onClick={() => setShowBulkModal(true)}
                                className="inline-flex items-center gap-1.5 h-[36px] px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
                            >
                                <Upload className="w-4 h-4" />
                                <span>Nhập Hàng Loạt</span>
                            </button>
                        )}
                        {canCreate && (
                            <button
                                onClick={() => setShowAddModal(true)}
                                className="inline-flex items-center gap-1.5 h-[36px] px-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Thêm Serial Lẻ</span>
                            </button>
                        )}
                    </div>
                }
            />

            {/* Quick Stats Banner (Co - Giãn Responsive chuẩn trên mọi thiết bị) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-medium text-slate-400">Tổng mã định danh</span>
                    <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
                </div>
                <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-200 shadow-sm">
                    <span className="text-xs font-medium text-emerald-600">Tồn kho khả dụng</span>
                    <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.inStock}</p>
                </div>
                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-200 shadow-sm">
                    <span className="text-xs font-medium text-blue-600">Đã xuất bán</span>
                    <p className="text-2xl font-bold text-blue-700 mt-1">{stats.sold}</p>
                </div>
                <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-200 shadow-sm">
                    <span className="text-xs font-medium text-amber-600">Đang BH / Lỗi / Đã đổi</span>
                    <p className="text-xl sm:text-2xl font-bold text-amber-700 mt-1 flex items-baseline gap-1.5 flex-wrap">
                        <span>{stats.underWarranty || 0} <span className="text-xs font-normal text-slate-400">BH</span></span>
                        <span>•</span>
                        <span>{stats.defective || 0} <span className="text-xs font-normal text-rose-500">Lỗi</span></span>
                        {(stats.replaced || 0) > 0 && (
                            <>
                                <span>•</span>
                                <span>{stats.replaced} <span className="text-xs font-semibold text-purple-600">Đã đổi</span></span>
                            </>
                        )}
                    </p>
                </div>
                <div 
                    onClick={() => setShowWarrantyAlertsModal(true)}
                    className="bg-orange-50/50 p-4 rounded-xl border border-orange-200 shadow-sm cursor-pointer hover:border-orange-400 transition-all col-span-1 sm:col-span-2 lg:col-span-1"
                >
                    <span className="text-xs font-medium text-orange-600 flex items-center justify-between">
                        <span>Sắp hết hạn (&le; 30 ngày)</span>
                        <BellRing className="w-3.5 h-3.5 text-orange-500" />
                    </span>
                    <p className="text-2xl font-bold text-orange-700 mt-1">{stats.expiringSoon || 0}</p>
                </div>
            </div>

            {/* Public Warranty Link & Website Embed Integration Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <Globe className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-bold text-slate-900">
                                    Cổng Tra Cứu Bảo Hành Công Khai & Tích Hợp Website
                                </h3>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                                    Public Link
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                Dùng để gửi cho khách hàng tra cứu trực tiếp hoặc nhúng vào website đại lý / đối tác (chỉ hiển thị thông tin sản phẩm và thời hạn bảo hành).
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleCopyPublicUrl}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                        >
                            {copiedPublicUrl ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-emerald-600" />}
                            <span>{copiedPublicUrl ? 'Đã Sao Chép Link' : 'Sao Chép Link Tra Cứu'}</span>
                        </button>
                        <a
                            href="/warranty"
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                        >
                            <ExternalLink className="w-4 h-4" />
                            <span>Mở Trang Tra Cứu</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => setShowEmbedCode(!showEmbedCode)}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                        >
                            <Code className="w-4 h-4" />
                            <span>{showEmbedCode ? 'Ẩn Mã Nhúng' : 'Mã Nhúng Iframe'}</span>
                        </button>
                    </div>
                </div>

                {/* Display Public URL with One-Click Copy */}
                <div className="flex flex-col sm:flex-row items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-semibold text-slate-500 whitespace-nowrap pl-1">Đường dẫn công khai:</span>
                    <input
                        type="text"
                        readOnly
                        value={getPublicLookupUrl()}
                        suppressHydrationWarning
                        className="flex-1 w-full bg-white border border-slate-200 rounded-lg px-3 py-1 font-mono font-bold text-blue-600 select-all outline-none"
                    />
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        Gợi ý: Gắn kèm <code className="font-mono text-emerald-600 font-bold">?sn=SERIAL</code> để tạo mã QR dán tem thiết bị
                    </span>
                </div>

                {/* Collapsible Iframe Code Box */}
                {showEmbedCode && (
                    <div className="p-4 rounded-xl bg-slate-900 text-slate-200 space-y-2.5 animate-in fade-in">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                <Code className="w-4 h-4 text-emerald-400" />
                                Mã HTML Nhúng Vào Website Đại Lý / Landing Page
                            </span>
                            <button
                                type="button"
                                onClick={handleCopyEmbedCode}
                                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors cursor-pointer"
                            >
                                {copiedEmbedSnippet ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedEmbedSnippet ? 'Đã Sao Chép Mã' : 'Sao Chép Mã Nhúng'}</span>
                            </button>
                        </div>
                        <pre suppressHydrationWarning className="p-3 rounded-lg bg-slate-950 font-mono text-[11px] text-emerald-400 overflow-x-auto whitespace-pre-wrap select-all border border-slate-800">
{`<iframe src="${getPublicLookupUrl()}?embed=true" width="100%" height="720" frameborder="0" style="border:none;border-radius:16px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.1);"></iframe>`}
                        </pre>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                            💡 Quý đại lý có thể sao chép đoạn mã trên và dán trực tiếp vào mã nguồn website (WordPress, Landing Page, React...) để tạo khung kiểm tra bảo hành đồng bộ chính hãng cho khách hàng của mình.
                        </p>
                    </div>
                )}
            </div>

            {/* Electronic Warranty Quick Lookup Banner */}
            <div className="bg-gradient-to-r from-emerald-500/10 via-blue-500/5 to-transparent p-5 rounded-2xl border border-emerald-200 space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-600" />
                        Tra Cứu Nhanh Bảo Hành Điện Tử & Khách Hàng Sở Hữu
                    </h2>
                    <span className="text-xs text-slate-500">Tra cứu tức thì bằng Serial hoặc IMEI</span>
                </div>
                <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
                    <input
                        type="text"
                        placeholder="Nhập số Serial / IMEI (VD: SN-2026-WIN11, 8645020...)..."
                        value={lookupSearch}
                        onChange={(e) => setLookupSearch(e.target.value)}
                        className="flex-1 px-4 py-2.5 bg-white border border-slate-300 text-slate-900 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono shadow-sm"
                    />
                    <button
                        type="submit"
                        disabled={lookingUp}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                        {lookingUp ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                        Kiểm tra bảo hành
                    </button>
                </form>

                {lookupResult && (
                    <div className="mt-4 p-5 rounded-2xl bg-white border-2 border-emerald-500/40 shadow-xl space-y-5 animate-in fade-in">
                        {/* Certificate Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
                                    <ShieldCheck className="w-6 h-6" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono font-black text-lg text-slate-900 tracking-wider">
                                            {lookupResult.serialNumber}
                                        </span>
                                        {/* Tình trạng vận hành bảo hành chi tiết */}
                                        {lookupResult.currentServiceState === 'UNDER_WARRANTY' ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500 text-white shadow-sm animate-pulse">
                                                <Wrench className="w-3.5 h-3.5" /> ĐANG BẢO HÀNH (RMA)
                                            </span>
                                        ) : lookupResult.currentServiceState === 'WARRANTY_COMPLETED' ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-600 text-white shadow-sm">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> HOÀN TẤT BẢO HÀNH (ĐÃ TRẢ MÁY)
                                            </span>
                                        ) : lookupResult.currentServiceState === 'REPLACED' ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-600 text-white shadow-sm">
                                                <RotateCcw className="w-3.5 h-3.5" /> ĐÃ ĐỔI MỚI THIẾT BỊ 1-1
                                                {lookupResult.replacementInfo?.replacementSerialNumber && (
                                                    <span className="font-mono text-purple-200 text-[11px] font-semibold">
                                                        (➜ {lookupResult.replacementInfo.replacementSerialNumber})
                                                    </span>
                                                )}
                                            </span>
                                        ) : (
                                            getStatusBadge(lookupResult.status, { 
                                                currentServiceState: lookupResult.currentServiceState, 
                                                warrantyCount: lookupResult.warrantyCount,
                                                replacementInfo: lookupResult.replacementInfo 
                                            })
                                        )}
                                    </div>
                                    <span className="text-xs text-slate-500 font-medium">Chứng nhận bảo hành điện tử chính hãng & Giám sát vòng đời</span>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                {lookupResult.isNoWarranty ? (
                                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-300">
                                        Không áp dụng bảo hành (KBH)
                                    </span>
                                ) : lookupResult.status === 'IN_STOCK' ? (
                                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1.5">
                                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                                        Thiết bị tồn kho (Bảo hành {lookupResult.warrantyMonths || 12} tháng khi bán)
                                    </span>
                                ) : (activeWarrantyStats?.isValid ?? lookupResult.isWarrantyValid) ? (
                                    <span className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 shadow-xs">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                        {activeWarrantyStats?.badgeText || `CÒN BẢO HÀNH (Còn ${lookupResult.remainingDays} ngày)`}
                                    </span>
                                ) : (
                                    <span className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1.5 shadow-xs">
                                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                                        {activeWarrantyStats?.badgeText || (lookupResult.expiredDays ? `HẾT HẠN BẢO HÀNH (Hết ${lookupResult.expiredDays} ngày trước)` : 'HẾT HẠN BẢO HÀNH')}
                                    </span>
                                )}
                                <button 
                                    onClick={() => setLookupResult(null)} 
                                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                                    title="Đóng kết quả tra cứu"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Lifecycle Metrics Bar */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs">
                            <div className="space-y-0.5">
                                <span className="text-[11px] text-slate-400 block font-medium">Số lần bảo hành:</span>
                                <div className="font-black text-sm text-amber-600 flex items-center gap-1">
                                    <Wrench className="w-3.5 h-3.5" />
                                    <span>{lookupResult.warrantyCount || 0} lần</span>
                                </div>
                            </div>
                            <div className="space-y-0.5">
                                <span className="text-[11px] text-slate-400 block font-medium">Tiếp nhận gần nhất:</span>
                                <div className="font-bold text-slate-800 font-mono" suppressHydrationWarning>
                                    {lookupResult.lastReceivedDate ? new Date(lookupResult.lastReceivedDate).toLocaleDateString('vi-VN') : ((lookupResult.warrantyCount || 0) > 0 ? 'Theo phiếu tiếp nhận' : 'Chưa phát sinh')}
                                </div>
                            </div>
                            <div className="space-y-0.5">
                                <span className="text-[11px] text-slate-400 block font-medium">Ngày trả bảo hành:</span>
                                <div className={`font-bold font-mono ${lookupResult.currentServiceState === 'UNDER_WARRANTY' ? 'text-amber-600 animate-pulse' : 'text-emerald-700 dark:text-emerald-400'}`} suppressHydrationWarning>
                                    {lookupResult.lastReturnDate ? new Date(lookupResult.lastReturnDate).toLocaleDateString('vi-VN') : (lookupResult.currentServiceState === 'UNDER_WARRANTY' ? 'Đang xử lý tại phòng KT' : (lookupResult.currentServiceState === 'REPLACED' ? 'Đã đổi mới 1-1' : 'Chưa phát sinh'))}
                                </div>
                            </div>
                            <div className="space-y-0.5">
                                <span className="text-[11px] text-slate-400 block font-medium">Phụ kiện nhận kèm:</span>
                                <div className="font-medium text-slate-800 truncate" title={lookupResult.latestAccessories || 'Thân máy'}>
                                    {lookupResult.latestAccessories || 'Thân máy'}
                                </div>
                            </div>
                        </div>

                        {/* Certificate Details 4-Column Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                            {/* Card 1: Warranty Period & Range */}
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                                <span className="font-bold uppercase tracking-wider text-slate-700 text-[11px] flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                                    Thời Gian Bảo Hành
                                </span>
                                
                                <div className="space-y-1.5 pt-1 text-slate-600">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Chính sách BH:</span>
                                        <span className="font-bold text-slate-900">
                                            {lookupResult.isNoWarranty ? 'KBH' : `${lookupResult.warrantyMonths || 12} Tháng`}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Từ ngày (Xuất/Kích):</span>
                                        <span className="font-bold font-mono text-slate-900" suppressHydrationWarning>
                                            {lookupResult.warrantyStartDate ? new Date(lookupResult.warrantyStartDate).toLocaleDateString('vi-VN') : (lookupResult.salesInvoiceDate ? new Date(lookupResult.salesInvoiceDate).toLocaleDateString('vi-VN') : (lookupResult.status === 'IN_STOCK' ? 'Kích hoạt khi bán' : 'Chưa có'))}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Đến ngày (Hết hạn):</span>
                                        <span className="font-bold font-mono text-emerald-700" suppressHydrationWarning>
                                            {lookupResult.warrantyEndDate ? new Date(lookupResult.warrantyEndDate).toLocaleDateString('vi-VN') : (lookupResult.isNoWarranty ? 'Không áp dụng' : 'Chưa kích hoạt')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/60">
                                        <span className="text-slate-400">Thời gian còn lại:</span>
                                        <span className="font-extrabold text-slate-900" suppressHydrationWarning>
                                            {lookupResult.isNoWarranty ? (
                                                'Không tính hạn'
                                            ) : lookupResult.status === 'IN_STOCK' ? (
                                                'Nguyên hạn trong kho'
                                            ) : (
                                                activeWarrantyStats?.detailText || (
                                                    lookupResult.isWarrantyValid
                                                        ? `${lookupResult.remainingDays} ngày`
                                                        : 'Đã hết hạn bảo hành'
                                                )
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Card 2: Warranty History & Reception Progress */}
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                                <span className="font-bold uppercase tracking-wider text-slate-700 text-[11px] flex items-center gap-1.5">
                                    <History className="w-3.5 h-3.5 text-amber-600" />
                                    Lịch Sử & Tiến Độ Bảo Hành
                                </span>

                                <div className="space-y-1.5 pt-1 text-slate-600">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Số lần bảo hành:</span>
                                        <span className="font-extrabold text-amber-600">
                                            {lookupResult.warrantyCount || 0} lần
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Ngày tiếp nhận:</span>
                                        <span className="font-bold font-mono text-slate-800" suppressHydrationWarning>
                                            {lookupResult.lastReceivedDate ? new Date(lookupResult.lastReceivedDate).toLocaleDateString('vi-VN') : ((lookupResult.warrantyCount || 0) > 0 ? 'Theo phiếu tiếp nhận' : 'Chưa phát sinh')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Ngày hoàn trả:</span>
                                        <span className="font-bold font-mono text-emerald-700" suppressHydrationWarning>
                                            {lookupResult.lastReturnDate ? new Date(lookupResult.lastReturnDate).toLocaleDateString('vi-VN') : (lookupResult.currentServiceState === 'UNDER_WARRANTY' ? 'Đang xử lý' : (lookupResult.currentServiceState === 'REPLACED' ? 'Đã đổi mới 1-1' : 'Chưa phát sinh'))}
                                        </span>
                                    </div>
                                    <div className="pt-1 border-t border-slate-200/60">
                                        <span className="text-slate-400 block text-[10px]">Phụ kiện nhận kèm:</span>
                                        <span className="font-semibold text-slate-900 line-clamp-1" title={lookupResult.latestAccessories || 'Thân máy'}>
                                            {lookupResult.latestAccessories || 'Thân máy'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Card 3: Inspection Notes & Staff Remarks */}
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                                <span className="font-bold uppercase tracking-wider text-slate-700 text-[11px] flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                                    Lưu Ý & Kiểm Tra Của Kỹ Thuật
                                </span>

                                <div className="space-y-1.5 pt-1 text-slate-600">
                                    {lookupResult.latestDefectReason && (
                                        <div>
                                            <span className="text-slate-400 block text-[10px]">Hiện tượng lỗi:</span>
                                            <p className="font-medium text-rose-600 line-clamp-1" title={lookupResult.latestDefectReason}>
                                                {lookupResult.latestDefectReason}
                                            </p>
                                        </div>
                                    )}
                                    {lookupResult.latestAppearance && (
                                        <div>
                                            <span className="text-slate-400 block text-[10px]">Ngoại quan máy:</span>
                                            <p className="font-medium text-slate-800 line-clamp-1" title={lookupResult.latestAppearance}>
                                                {lookupResult.latestAppearance}
                                            </p>
                                        </div>
                                    )}
                                    {lookupResult.latestRepairResult && (
                                        <div>
                                            <span className="text-slate-400 block text-[10px]">Kết quả sửa / Linh kiện:</span>
                                            <p className="font-semibold text-emerald-700 line-clamp-1" title={lookupResult.latestRepairResult}>
                                                {lookupResult.latestRepairResult}
                                            </p>
                                        </div>
                                    )}
                                    {lookupResult.latestStaffNotes ? (
                                        <div className="pt-1 border-t border-slate-200/60">
                                            <span className="text-slate-400 block text-[10px]">Lưu ý nhân viên:</span>
                                            <p className="text-[11px] text-slate-700 italic line-clamp-2" title={lookupResult.latestStaffNotes}>
                                                {lookupResult.latestStaffNotes}
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-[11px] text-slate-400 italic">Chưa có ghi chú kiểm tra</p>
                                    )}
                                </div>
                            </div>

                            {/* Card 4: Customer, Invoices & Replacement */}
                            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                                <span className="font-bold uppercase tracking-wider text-slate-700 text-[11px] flex items-center gap-1.5">
                                    <Package className="w-3.5 h-3.5 text-purple-600" />
                                    Khách Hàng & Thiết Bị Thay Thế
                                </span>

                                <div className="space-y-1.5 pt-1 text-slate-600">
                                    <div>
                                        <span className="text-slate-400">Sản phẩm:</span>
                                        <p className="font-bold text-slate-900 line-clamp-1" title={lookupResult.productName}>
                                            {lookupResult.productName}
                                        </p>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">SKU:</span>
                                        <span className="font-mono font-bold text-slate-800">{lookupResult.sku || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-400">Khách hàng:</span>
                                        <span className="font-bold text-slate-900 truncate max-w-[130px]" title={lookupResult.customerName || 'Tồn kho'}>
                                            {lookupResult.customerName || 'Chưa xuất bán'}
                                        </span>
                                    </div>
                                    {lookupResult.replacementInfo && (
                                        <div className="pt-1 border-t border-purple-200 bg-purple-50/60 p-1.5 rounded-lg">
                                            <span className="text-purple-800 font-bold block text-[10px]">
                                                {lookupResult.replacementInfo.swapType === 'SWAP_OUT_OLD' ? '🔄 Đã đổi sang Serial:' : '✨ Đổi thay thế cho Serial:'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setLookupSearch(lookupResult.replacementInfo.replacementSerialNumber);
                                                    lookupWarranty(lookupResult.replacementInfo.replacementSerialNumber).then(res => {
                                                        if (res.success) setLookupResult(res.data);
                                                    });
                                                }}
                                                className="font-mono font-black text-xs text-purple-700 hover:underline flex items-center gap-1 cursor-pointer"
                                                title="Nhấp để tra cứu tức thì thiết bị thay thế này"
                                            >
                                                <span>{lookupResult.replacementInfo.replacementSerialNumber}</span>
                                                <ExternalLink className="w-3 h-3" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Quick Action Toolbar for Looked-up Serial */}
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                            <div className="flex flex-wrap items-center gap-2">
                                {/* Button: Tiếp nhận bảo hành */}
                                {lookupResult.status !== 'IN_STOCK' && lookupResult.status !== 'UNDER_WARRANTY' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setRmaTargetSerial(lookupResult);
                                            setShowRmaModal(true);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    >
                                        <Wrench className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Tiếp Nhận Bảo Hành (RMA)</span>
                                    </button>
                                )}

                                {/* Button: Hoàn tất bảo hành trả máy */}
                                {lookupResult.status === 'UNDER_WARRANTY' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setRepairTargetSerial(lookupResult);
                                            setShowRepairModal(true);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Hoàn Tất Bảo Hành & Trả Khách</span>
                                    </button>
                                )}

                                {/* Button: Đổi mới 1-1 */}
                                {lookupResult.status !== 'IN_STOCK' && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSwapOldSerial(lookupResult);
                                            setShowSwapModal(true);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-300 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
                                        <span>Đổi Mới Thiết Bị 1-1</span>
                                    </button>
                                )}

                                {/* Button: Mở timeline đầy đủ */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTimelineTargetSerial(lookupResult);
                                        setShowTimelineModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                >
                                    <History className="w-3.5 h-3.5 text-blue-600" />
                                    <span>Toàn Bộ Vòng Đời & Ghi Chú ({lookupResult.historyItems?.length || 0})</span>
                                </button>

                                {/* Button: Phiếu Trả Bảo Hành & Biên Bản Bàn Giao */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedSlipSerial(lookupResult);
                                        setShowSlipModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                    title="Xem, in hoặc xuất file PDF/Excel Phiếu trả bảo hành & Biên bản bàn giao thiết bị"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                                    <span>Phiếu Trả BH (A4/PDF/Excel)</span>
                                </button>
                            </div>

                            {lookupResult.salesInvoiceId && (
                                <a
                                    href={`/sales/invoices/${lookupResult.salesInvoiceId}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-mono text-xs font-bold text-blue-600 hover:underline"
                                >
                                    <FileText className="w-3.5 h-3.5" /> HĐ: {lookupResult.salesInvoiceCode} <ExternalLink className="w-3 h-3" />
                                </a>
                            )}
                        </div>

                        {/* Integrated History Timeline Preview */}
                        {lookupResult.historyItems && lookupResult.historyItems.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                                    Nhật Ký Bảo Hành & Đổi Trả Đã Lưu Trữ ({lookupResult.historyItems.length})
                                </span>
                                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                                    {lookupResult.historyItems.map((h: any, idx: number) => (
                                        <div
                                            key={h.id || idx}
                                            className={`p-3 rounded-xl border text-xs space-y-1.5 ${h.badgeColor || 'bg-slate-50 border-slate-200'}`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="font-extrabold text-slate-900">
                                                    {h.title}
                                                </span>
                                                <span className="text-[10px] text-slate-500 font-mono">
                                                    {new Date(h.date).toLocaleString('vi-VN')}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                                                {h.defectReason && (
                                                    <div>Lỗi: <strong className="text-rose-600">{h.defectReason}</strong></div>
                                                )}
                                                {h.accessoriesIncluded && (
                                                    <div>Phụ kiện kèm: <strong className="text-slate-800">{h.accessoriesIncluded}</strong></div>
                                                )}
                                                {h.repairResult && (
                                                    <div className="sm:col-span-2 text-emerald-700 font-semibold">Kết quả: {h.repairResult}</div>
                                                )}
                                                {h.replacementSerialNumber && (
                                                    <div className="sm:col-span-2 text-purple-700 font-bold">Serial thay thế: {h.replacementSerialNumber}</div>
                                                )}
                                                {h.staffNotes && (
                                                    <div className="sm:col-span-2 text-slate-600 italic">Lưu ý nhân viên: {h.staffNotes}</div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Selection Toolbar (Shows when items are selected) */}
            {selectedSerialNumbers.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-blue-50 border border-blue-200 rounded-2xl shadow-sm">
                    <div className="flex items-center gap-3">
                        <CheckSquare className="w-5 h-5 text-blue-600 shrink-0" />
                        <span className="text-sm font-semibold text-blue-900">
                            Đã chọn <span className="underline font-bold">{selectedSerialNumbers.length}</span> số Serial trong kho
                        </span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                        <button
                            onClick={openDispatchModalForSelected}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all cursor-pointer"
                        >
                            <ArrowUpRight className="w-4 h-4" /> Xuất Bán Cho Khách Hàng ({selectedSerialNumbers.length})
                        </button>
                        <button
                            onClick={() => setSelectedSerialNumbers([])}
                            className="px-3 py-2 text-slate-600 hover:text-slate-800 text-sm font-medium"
                        >
                            Bỏ chọn
                        </button>
                    </div>
                </div>
            )}

            {/* Filters & Search */}
            <div className="flex flex-col md:flex-row gap-4 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex-1 relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Tìm theo Serial, tên sản phẩm, tên khách hàng, số điện thoại..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && loadData(1)}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <div className="flex flex-wrap gap-2.5 sm:gap-3 w-full md:w-auto">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        className="w-full sm:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none font-medium cursor-pointer"
                    >
                        <option value="ALL">Tất cả trạng thái</option>
                        <option value="IN_STOCK">Tồn kho (In Stock)</option>
                        <option value="SOLD">Đã xuất bán (Sold)</option>
                        <option value="UNDER_WARRANTY">Đang bảo hành (RMA)</option>
                        <option value="DEFECTIVE">Lỗi / Hỏng (Chưa đổi mới)</option>
                        <option value="REPLACED">Đã đổi mới (1-1)</option>
                        <option value="EXPIRING_SOON">⏰ Sắp hết hạn BH (&le; 30 ngày)</option>
                        <option value="EXPIRED">⌛ Đã quá hạn bảo hành</option>
                    </select>

                    <div className="w-full sm:w-[300px] md:w-[320px]">
                        <ProductSearchSelect
                            products={products}
                            value={productFilter}
                            onChange={(val) => {
                                setProductFilter(val);
                                setPage(1);
                            }}
                            allOptionLabel="Tất cả sản phẩm"
                            placeholder="Tất cả sản phẩm"
                        />
                    </div>

                    {warehouses.length > 0 && (
                        <select
                            value={warehouseFilter}
                            onChange={(e) => {
                                setWarehouseFilter(e.target.value);
                                setPage(1);
                            }}
                            className="w-full sm:w-auto sm:max-w-[170px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none cursor-pointer"
                        >
                            <option value="">Tất cả kho</option>
                            {warehouses.map((w) => (
                                <option key={w.id} value={w.id}>{w.name}</option>
                            ))}
                        </select>
                    )}

                    <button
                        onClick={() => loadData()}
                        title="Tải lại dữ liệu"
                        className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-600 transition-colors cursor-pointer"
                    >
                        <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {serials.length === 0 ? (
                    <div className="p-12 text-center text-slate-500">
                        <QrCode className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="font-semibold text-base">Chưa có mã Serial/IMEI nào phù hợp</p>
                        <p className="text-sm mt-1">Bấm "Nhập Hàng Loạt" để copy/paste 100-200 serial từ nhà cung cấp vào kho cùng lúc.</p>
                    </div>
                ) : (
                    <>
                    {/* Mobile Card View (< 768px) */}
                    <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                        {serials.map((s) => {
                            const isSelected = selectedSerialNumbers.includes(s.serialNumber);
                            const wStat = s.product?.warrantyMonths !== 0 && s.warrantyEndDate
                                ? calculateWarrantyRemaining(s.warrantyEndDate, s.product?.warrantyMonths ?? 12)
                                : null;

                            const isReplaced =
                                s.status === 'REPLACED' ||
                                s.currentServiceState === 'REPLACED' ||
                                (s.status === 'DEFECTIVE' && (s.replacementInfo?.swapType === 'SWAP_OUT_OLD' || s.replacementInfo?.replacementSerialNumber));
                            const isUnderWarranty =
                                !isReplaced && (s.status === 'UNDER_WARRANTY' || s.status === 'WARRANTY_RETURN' || s.currentServiceState === 'UNDER_WARRANTY');
                            const isDefective = !isReplaced && !isUnderWarranty && s.status === 'DEFECTIVE';
                            const isExpiredWarranty = Boolean(wStat && !wStat.isValid);
                            const isUrgent = isDefective || isExpiredWarranty;

                            let statusLabel = s.status;
                            let statusBadge = 'bg-slate-100 text-slate-700 border border-slate-200';
                            if (isReplaced) {
                                statusLabel = 'Đã đổi mới';
                                statusBadge = 'bg-purple-50 text-purple-700 border border-purple-200';
                            } else if (isUnderWarranty) {
                                statusLabel = 'Đang bảo hành';
                                statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                            } else if (isDefective) {
                                statusLabel = 'Lỗi / Hỏng';
                                statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                            } else if (s.status === 'SOLD') {
                                if (s.currentServiceState === 'WARRANTY_COMPLETED' || (s.warrantyCount && s.warrantyCount > 0)) {
                                    statusLabel = `Đã trả BH (${s.warrantyCount || 1})`;
                                    statusBadge = 'bg-teal-50 text-teal-700 border border-teal-200';
                                } else {
                                    statusLabel = 'Đã xuất bán';
                                    statusBadge = 'bg-blue-50 text-blue-700 border border-blue-200';
                                }
                            } else if (s.status === 'IN_STOCK') {
                                statusLabel = 'Tồn kho';
                                statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                            }

                            return (
                                <div
                                    key={`m-${s.id}`}
                                    className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                        isUrgent
                                            ? 'border-rose-300 bg-rose-50/20'
                                            : isSelected
                                                ? 'border-blue-300 bg-blue-50/20'
                                                : 'border-slate-200'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 min-w-0">
                                                {s.status === 'IN_STOCK' && (
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => handleToggleSelectSerial(s.serialNumber)}
                                                        className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                                                    />
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setTimelineTargetSerial(s);
                                                        setShowTimelineModal(true);
                                                    }}
                                                    className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full min-w-0"
                                                >
                                                    <QrCode size={13} className="text-slate-400 shrink-0" />
                                                    <span className="truncate">{s.serialNumber}</span>
                                                </button>
                                            </div>
                                            <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                                {s.product?.name || 'Không rõ sản phẩm'}
                                            </p>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                            {statusLabel}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                        <div className="min-w-0">
                                            <span className="text-slate-400 block">Kho lưu trữ</span>
                                            <span className="font-semibold text-slate-800 block truncate">
                                                {s.warehouse?.name || 'Kho chính'}
                                            </span>
                                        </div>
                                        <div className="min-w-0">
                                            <span className="text-slate-400 block">Khách hàng</span>
                                            {s.customer ? (
                                                <span className="font-semibold text-slate-900 block truncate">
                                                    {s.customer.name}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400 italic block truncate">
                                                    Chưa xuất bán
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-right min-w-0">
                                            <span className="text-slate-400 block">Bảo hành</span>
                                            {s.product?.warrantyMonths === 0 ? (
                                                <span className="font-mono font-bold text-slate-500 block truncate">KBH</span>
                                            ) : wStat ? (
                                                <span
                                                    className={`font-mono font-bold block truncate ${wStat.isValid ? 'text-emerald-600' : 'text-rose-600'}`}
                                                    suppressHydrationWarning
                                                >
                                                    {wStat.isValid ? `Còn ${wStat.daysRemaining}n` : 'Hết hạn'}
                                                </span>
                                            ) : (
                                                <span className="font-mono font-bold text-slate-500 block truncate">
                                                    {s.status === 'IN_STOCK' ? `${s.product?.warrantyMonths || 12}T (Kho)` : '-'}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                        <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                            {s.warrantyEndDate
                                                ? `Hạn ${new Date(s.warrantyEndDate).toLocaleDateString('vi-VN')}`
                                                : s.salesInvoice?.code
                                                    ? `HĐ ${s.salesInvoice.code}`
                                                    : s.purchaseBill?.code
                                                        ? `Nhập ${s.purchaseBill.code}`
                                                        : s.product?.sku
                                                            ? `SKU ${s.product.sku}`
                                                            : '-'}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0 ml-auto flex-wrap justify-end">
                                            {canEdit && s.status === 'IN_STOCK' && (
                                                <button
                                                    type="button"
                                                    onClick={() => openDispatchModalForSingle(s.serialNumber)}
                                                    className="px-2 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold cursor-pointer"
                                                >
                                                    Xuất bán
                                                </button>
                                            )}
                                            {canManageWarranty && (s.status === 'UNDER_WARRANTY' || s.status === 'WARRANTY_RETURN') && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRepairTargetSerial(s);
                                                        setShowRepairModal(true);
                                                    }}
                                                    className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                                >
                                                    Trả máy
                                                </button>
                                            )}
                                            {canManageWarranty && s.status !== 'IN_STOCK' && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRmaTargetSerial(s);
                                                        setShowRmaModal(true);
                                                    }}
                                                    className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold cursor-pointer"
                                                    title="Tiếp nhận bảo hành (RMA)"
                                                >
                                                    RMA
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setTimelineTargetSerial(s);
                                                    setShowTimelineModal(true);
                                                }}
                                                className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                            >
                                                Vòng đời
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedSlipSerial(s);
                                                    setShowSlipModal(true);
                                                }}
                                                className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                                                title="In / Xuất Phiếu Trả Bảo Hành"
                                            >
                                                Phiếu BH
                                            </button>
                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditModal(s)}
                                                    className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold cursor-pointer inline-flex items-center"
                                                    title="Sửa sản phẩm / số Serial này"
                                                >
                                                    <Pencil size={12} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteSerial(s.id, s.serialNumber)}
                                                    className="px-2 py-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 font-semibold cursor-pointer inline-flex items-center"
                                                    title="Xóa Serial này"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="hidden md:block overflow-x-auto custom-scrollbar">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
                                    <th className="py-3 px-2.5 w-9 text-center">
                                        <button 
                                            type="button" 
                                            onClick={handleSelectAllInStock} 
                                            title="Chọn tất cả số Serial đang tồn kho trên trang này"
                                            className="text-slate-400 hover:text-blue-600 cursor-pointer"
                                        >
                                            {selectedSerialNumbers.length > 0 && selectedSerialNumbers.length === serials.filter(s => s.status === 'IN_STOCK').length ? (
                                                <CheckSquare className="w-4 h-4 text-blue-600" />
                                            ) : (
                                                <Square className="w-4 h-4" />
                                            )}
                                        </button>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('serialNumber')}
                                        className="py-3 px-4 cursor-pointer hover:bg-slate-100 transition-colors select-none group"
                                        title="Bấm để sắp xếp theo Số Serial/IMEI"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Số Serial / IMEI</span>
                                            {renderSortIcon('serialNumber')}
                                        </div>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('product')}
                                        className="py-3 px-4 cursor-pointer hover:bg-slate-100 transition-colors select-none group"
                                        title="Bấm để sắp xếp theo Sản phẩm"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Sản Phẩm</span>
                                            {renderSortIcon('product')}
                                        </div>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('warehouse')}
                                        className="hidden xl:table-cell py-3 px-2.5 cursor-pointer hover:bg-slate-100 transition-colors select-none group whitespace-nowrap"
                                        title="Bấm để sắp xếp theo Kho lưu trữ"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Kho Lưu Trữ</span>
                                            {renderSortIcon('warehouse')}
                                        </div>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('status')}
                                        className="py-3 px-2.5 cursor-pointer hover:bg-slate-100 transition-colors select-none group whitespace-nowrap"
                                        title="Bấm để sắp xếp theo Trạng thái"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Trạng Thái</span>
                                            {renderSortIcon('status')}
                                        </div>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('customer')}
                                        className="py-3 px-2.5 cursor-pointer hover:bg-slate-100 transition-colors select-none group"
                                        title="Bấm để sắp xếp theo Khách hàng"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Khách Hàng Mua</span>
                                            {renderSortIcon('customer')}
                                        </div>
                                    </th>
                                    <th 
                                        onClick={() => handleSort('warrantyEndDate')}
                                        className="hidden lg:table-cell py-3 px-2.5 cursor-pointer hover:bg-slate-100 transition-colors select-none group whitespace-nowrap"
                                        title="Bấm để sắp xếp theo Hạn bảo hành"
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Hạn Bảo Hành</span>
                                            {renderSortIcon('warrantyEndDate')}
                                        </div>
                                    </th>
                                    <th className="sticky right-0 z-10 bg-slate-50/95 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)] py-3 px-2.5 text-right whitespace-nowrap">Thao Tác</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {serials.map((s) => {
                                    const isSelected = selectedSerialNumbers.includes(s.serialNumber);
                                    return (
                                        <tr 
                                            key={s.id} 
                                            className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors ${
                                                isSelected ? 'bg-blue-50/40 dark:bg-blue-900/10' : ''
                                            }`}
                                        >
                                            <td className="py-3 px-4 text-center">
                                                {s.status === 'IN_STOCK' ? (
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => handleToggleSelectSerial(s.serialNumber)}
                                                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                    />
                                                ) : (
                                                    <span className="text-slate-300">-</span>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 font-mono font-bold text-blue-600">
                                                {s.serialNumber}
                                            </td>
                                            <td className="py-3 px-4">
                                                {s.product ? (
                                                    <a
                                                        href={`/inventory/reports?search=${encodeURIComponent(s.product.sku || s.product.name)}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="group flex flex-col items-start hover:text-emerald-600 transition-colors"
                                                        title="Nhấp để xem báo cáo tồn kho của sản phẩm này"
                                                    >
                                                        <span className="font-semibold text-slate-800 group-hover:text-emerald-600 group-hover:underline flex items-center gap-1">
                                                            {s.product.name}
                                                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-emerald-500 shrink-0" />
                                                        </span>
                                                        <span className="text-xs text-slate-400 font-mono">Mã: {s.product.sku || 'N/A'}</span>
                                                    </a>
                                                ) : (
                                                    <span className="text-slate-400 italic">Không rõ</span>
                                                )}
                                            </td>
                                            <td className="hidden xl:table-cell py-3 px-2.5 text-slate-600 text-xs whitespace-nowrap">
                                                {s.warehouse?.name || 'Kho chính'}
                                            </td>
                                            <td className="py-3 px-2.5 whitespace-nowrap">
                                                {getStatusBadge(s.status, { 
                                                    currentServiceState: s.currentServiceState, 
                                                    warrantyCount: s.warrantyCount,
                                                    replacementInfo: s.replacementInfo 
                                                })}
                                            </td>
                                            <td className="py-3 px-2.5 text-slate-700">
                                                {s.customer ? (
                                                    <div className="space-y-0.5">
                                                        <a
                                                            href={`/customers/${s.customer.id}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-medium text-slate-900 hover:text-blue-600 hover:underline flex items-center gap-1 group"
                                                            title="Nhấp để xem hồ sơ khách hàng này"
                                                        >
                                                            <User className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                                            <span className="truncate max-w-[200px]">{s.customer.name}</span>
                                                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-blue-500 shrink-0" />
                                                        </a>
                                                        {s.customer.phone && (
                                                            <span className="text-xs text-slate-400 block">{s.customer.phone}</span>
                                                        )}
                                                        {s.salesInvoice && (
                                                            <a
                                                                href={`/sales/invoices/${s.salesInvoice.id}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 hover:underline font-semibold"
                                                                title="Mở hóa đơn bán hàng xuất thiết bị này"
                                                            >
                                                                <FileText className="w-3 h-3" />
                                                                HĐ: {s.salesInvoice.code}
                                                                <ExternalLink className="w-2.5 h-2.5" />
                                                            </a>
                                                        )}
                                                        {s.purchaseBill && !s.salesInvoice && (
                                                            <a
                                                                href={`/purchasing/bills/${s.purchaseBill.id}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 hover:underline font-semibold"
                                                                title="Mở hóa đơn mua hàng nhập thiết bị này"
                                                            >
                                                                <FileText className="w-3 h-3" />
                                                                HĐ Mua: {s.purchaseBill.code}
                                                                <ExternalLink className="w-2.5 h-2.5" />
                                                            </a>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="space-y-0.5">
                                                        <span className="text-slate-400 italic text-xs">Chưa xuất bán</span>
                                                        {s.purchaseBill && (
                                                            <a
                                                                href={`/purchasing/bills/${s.purchaseBill.id}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="block font-mono text-[11px] text-emerald-600 hover:underline font-semibold"
                                                                title="Mở hóa đơn mua hàng nhập thiết bị này"
                                                            >
                                                                HĐ Mua: {s.purchaseBill.code}
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="hidden lg:table-cell py-3 px-2.5 text-slate-700">
                                                {s.product?.warrantyMonths === 0 ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                                                        KBH
                                                    </span>
                                                ) : s.warrantyEndDate ? (() => {
                                                    const wStat = calculateWarrantyRemaining(s.warrantyEndDate, s.product?.warrantyMonths ?? 12);
                                                    return (
                                                        <div>
                                                            <span className="font-bold text-xs text-slate-900" suppressHydrationWarning>
                                                                {new Date(s.warrantyEndDate).toLocaleDateString('vi-VN')}
                                                            </span>
                                                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                                                <span className={`inline-block w-1.5 h-1.5 rounded-full ${wStat.isValid ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                                                <span className={`text-[10px] font-bold ${wStat.isValid ? 'text-emerald-600' : 'text-rose-500'}`} suppressHydrationWarning>
                                                                    {wStat.isValid ? `Còn ${wStat.daysRemaining} ngày` : 'Hết hạn'}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400">
                                                                    ({s.product?.warrantyMonths || 12}T)
                                                                </span>
                                                            </div>
                                                            {s.currentServiceState === 'UNDER_WARRANTY' ? (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 mt-1">
                                                                    <Wrench className="w-2.5 h-2.5 text-amber-600" /> Đang BH ({s.warrantyCount || 1})
                                                                </span>
                                                            ) : (s.warrantyCount && s.warrantyCount > 0) ? (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 mt-1" title={`Đã bảo hành ${s.warrantyCount} lần${s.lastReturnDate ? ' - Ngày trả: ' + new Date(s.lastReturnDate).toLocaleDateString('vi-VN') : ''}`}>
                                                                    <Check className="w-2.5 h-2.5 text-teal-600" /> Đã BH {s.warrantyCount} lần
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    );
                                                })() : (
                                                    <span className="text-slate-400 text-xs">
                                                        {s.status === 'IN_STOCK' ? `${s.product?.warrantyMonths || 12}T (Kho)` : '-'}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="sticky right-0 z-10 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.10)] py-3 px-2.5 text-right whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-1 flex-wrap">
                                                    {/* Xuất bán nếu còn trong kho */}
                                                    {canEdit && s.status === 'IN_STOCK' && (
                                                        <button
                                                            onClick={() => openDispatchModalForSingle(s.serialNumber)}
                                                            className="px-2 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                                            title="Xuất bán cho khách hàng"
                                                        >
                                                            <ArrowUpRight className="w-3.5 h-3.5" /> Xuất bán
                                                        </button>
                                                    )}

                                                    {/* Tiếp nhận BH / Hàng lỗi trả về (khi đã xuất bán hoặc đang dùng) */}
                                                    {canManageWarranty && s.status !== 'IN_STOCK' && (
                                                        <button
                                                            onClick={() => {
                                                                setRmaTargetSerial(s);
                                                                setShowRmaModal(true);
                                                            }}
                                                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Tiếp nhận hàng lỗi / Yêu cầu bảo hành (RMA)"
                                                        >
                                                            <Wrench className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Đổi mới thiết bị 1-1 */}
                                                    {canManageWarranty && s.status !== 'IN_STOCK' && (
                                                        <button
                                                            onClick={() => {
                                                                setSwapOldSerial(s);
                                                                setShowSwapModal(true);
                                                            }}
                                                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Đổi mới 1-1 / Thay thế thiết bị mới"
                                                        >
                                                            <ArrowRightLeft className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Hoàn tất bảo hành trả khách */}
                                                    {canManageWarranty && (s.status === 'UNDER_WARRANTY' || s.status === 'WARRANTY_RETURN') && (
                                                        <button
                                                            onClick={() => {
                                                                setRepairTargetSerial(s);
                                                                setShowRepairModal(true);
                                                            }}
                                                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Hoàn tất sửa chữa bảo hành & Trả máy cho khách"
                                                        >
                                                            <CheckCircle2 className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Vòng đời & Ghi chú CSKH */}
                                                    <button
                                                        onClick={() => {
                                                            setTimelineTargetSerial(s);
                                                            setShowTimelineModal(true);
                                                        }}
                                                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                        title="Xem toàn bộ vòng đời & Ghi chú chăm sóc khách hàng (CRM)"
                                                    >
                                                        <History className="w-4 h-4" />
                                                    </button>

                                                    {/* Phiếu Trả Bảo Hành & Biên Bản Bàn Giao */}
                                                    <button
                                                        onClick={() => {
                                                            setSelectedSlipSerial(s);
                                                            setShowSlipModal(true);
                                                        }}
                                                        className="p-1.5 text-teal-600 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition-colors cursor-pointer"
                                                        title="In / Xuất Phiếu Trả Bảo Hành & Biên Bản Bàn Giao Thiết Bị (A4 / PDF / Excel)"
                                                    >
                                                        <FileSpreadsheet className="w-4 h-4" />
                                                    </button>

                                                    {/* Chỉnh sửa */}
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => handleOpenEditModal(s)}
                                                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Sửa sản phẩm / số Serial này"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </button>
                                                    )}

                                                    {/* Xóa */}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDeleteSerial(s.id, s.serialNumber)}
                                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Xóa Serial này"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    </>
                )}

                {/* Pagination Controls Bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-slate-200 bg-white text-xs">
                    {/* Left: Summary & Page Size Selector */}
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                            <span>Hiển thị</span>
                            <strong className="font-semibold text-slate-800">
                                {totalFilteredCount === 0 ? 0 : (page - 1) * (pageSize === 'ALL' ? totalFilteredCount : Number(pageSize)) + 1} - {Math.min(page * (pageSize === 'ALL' ? totalFilteredCount : Number(pageSize)), totalFilteredCount)}
                            </strong>
                            <span>trên tổng số</span>
                            <strong className="font-semibold text-slate-800">
                                {totalFilteredCount}
                            </strong>
                            <span>thiết bị</span>
                        </span>

                        <span className="hidden sm:inline-block w-px h-3.5 bg-slate-300" />

                        <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 font-medium">Số dòng / trang:</span>
                            <select
                                value={String(pageSize)}
                                onChange={(e) => {
                                    const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                                    setPageSize(val);
                                    setPage(1);
                                }}
                                className="h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-700 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer transition-colors"
                            >
                                <option value="15">15 dòng</option>
                                <option value="25">25 dòng</option>
                                <option value="50">50 dòng</option>
                                <option value="100">100 dòng</option>
                                <option value="ALL">Tất cả</option>
                            </select>
                        </div>
                    </div>

                    {/* Right: Navigation Buttons */}
                    {pageSize !== 'ALL' && totalPages > 1 && (
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setPage(1)}
                                disabled={page <= 1}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                title="Trang đầu"
                            >
                                <ChevronsLeft className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                                disabled={page <= 1}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                title="Trang trước"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            {/* Page numbers */}
                            {(() => {
                                const pages = [];
                                const maxButtons = 5;
                                let startPage = Math.max(1, page - 2);
                                let endPage = Math.min(totalPages, startPage + maxButtons - 1);
                                if (endPage - startPage < maxButtons - 1) {
                                    startPage = Math.max(1, endPage - maxButtons + 1);
                                }

                                for (let i = startPage; i <= endPage; i++) {
                                    pages.push(
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => setPage(i)}
                                            className={`min-w-[32px] h-8 px-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                                                page === i
                                                    ? 'bg-blue-600 text-white shadow-xs'
                                                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            {i}
                                        </button>
                                    );
                                }
                                return pages;
                            })()}

                            <button
                                type="button"
                                onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={page >= totalPages}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                title="Trang tiếp"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setPage(totalPages)}
                                disabled={page >= totalPages}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                title="Trang cuối"
                            >
                                <ChevronsRight className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal 1: Nhập Hàng Loạt (Bulk Import 100 - 500+ serial từ NCC) */}
            {showBulkModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-3xl w-full p-6 sm:p-7 space-y-5 max-h-[92vh] overflow-y-auto">
                        {/* Header */}
                        <div className="flex justify-between items-start pb-4 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-emerald-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
                                    <Upload className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                        Nhập Hàng Loạt Số Serial / IMEI / Thẻ Bản Quyền
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Dán cột Excel, email NCC hoặc tải tệp .txt / .csv để nhập đồng loạt 100 – 500+ mã vào kho
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowBulkModal(false);
                                    setBulkText('');
                                    setBulkNotes('');
                                }}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleBulkCreateSerials} className="space-y-5 text-sm">
                            {/* Row 1: Product Selection & Warehouse */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="md:col-span-2 space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Package className="w-4 h-4 text-emerald-600" />
                                        Chọn Sản Phẩm Nhập Kho <span className="text-rose-500">*</span>
                                    </label>
                                    <ProductSearchSelect
                                        products={products}
                                        value={bulkProductId}
                                        onChange={setBulkProductId}
                                        required
                                        placeholder="-- Gõ tên hoặc mã SKU sản phẩm --"
                                    />
                                    {bulkProductId && (() => {
                                        const selectedProd = products.find(p => p.id === bulkProductId);
                                        return (
                                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/70 text-[11px] text-emerald-900 border border-emerald-200/70 animate-in fade-in">
                                                <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                <span>Mã SKU: <strong>{selectedProd?.sku || 'N/A'}</strong></span>
                                                {selectedProd?.unit && <span>• ĐVT: <strong>{selectedProd.unit}</strong></span>}
                                            </div>
                                        );
                                    })()}
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Warehouse className="w-4 h-4 text-emerald-600" />
                                        Kho Nhập Lưu Trữ
                                    </label>
                                    <div className="relative">
                                        <Warehouse className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                                        <select
                                            value={bulkWarehouseId}
                                            onChange={(e) => setBulkWarehouseId(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium text-slate-900"
                                        >
                                            <option value="">-- Kho chính (Mặc định) --</option>
                                            {warehouses.map((w) => (
                                                <option key={w.id} value={w.id}>{w.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Row 2: Bulk Text Input with Actions */}
                            <div className="space-y-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <label className="font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                            <Barcode className="w-4 h-4 text-emerald-600" />
                                            Dán Danh Sách Serial / IMEI <span className="text-rose-500">*</span>
                                        </label>
                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full transition-all ${
                                            parsedBulkSerials.length > 0
                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                        }`}>
                                            {parsedBulkSerials.length > 0 ? `Đã nhận diện: ${parsedBulkSerials.length} mã` : 'Chưa có mã'}
                                        </span>
                                    </div>

                                    {/* Quick Actions Toolbar */}
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <button
                                            type="button"
                                            onClick={handleBulkPasteClipboard}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer"
                                            title="Dán từ Clipboard máy tính"
                                        >
                                            <ClipboardPaste className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>Dán Clipboard</span>
                                        </button>

                                        <label
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                                            title="Tải tệp .txt hoặc .csv"
                                        >
                                            <FileText className="w-3.5 h-3.5 text-slate-500" />
                                            <span>Tải tệp</span>
                                            <input
                                                type="file"
                                                accept=".txt,.csv"
                                                onChange={handleBulkFileUpload}
                                                className="hidden"
                                            />
                                        </label>

                                        <button
                                            type="button"
                                            onClick={handleInsertSampleSerials}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer"
                                            title="Điền 5 mã mẫu"
                                        >
                                            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                                            <span>Mẫu thử</span>
                                        </button>

                                        {bulkText && (
                                            <button
                                                type="button"
                                                onClick={() => setBulkText('')}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                                title="Xóa trắng nội dung"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>Xóa</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="relative">
                                    <textarea
                                        value={bulkText}
                                        onChange={(e) => setBulkText(e.target.value)}
                                        placeholder="Dán 100, 200 hoặc 500 mã vào đây...&#10;VD:&#10;SN-WIN11-PRO-0001&#10;SN-WIN11-PRO-0002&#10;SN-WIN11-PRO-0003...&#10;(Mỗi mã một dòng, hoặc cách nhau bằng dấu phẩy, dấu chấm phẩy, khoảng trắng)"
                                        rows={7}
                                        required
                                        className="w-full p-3.5 bg-slate-50/70 border border-slate-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-xs text-slate-900 uppercase leading-relaxed shadow-2xs"
                                    />
                                </div>

                                {/* Duplicates warning pill */}
                                {duplicateBulkCount > 0 && (
                                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-[11px] text-amber-800 border border-amber-200 animate-in fade-in font-medium">
                                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Đã tự động loại bỏ <strong>{duplicateBulkCount}</strong> mã trùng lặp trong nội dung bạn dán.</span>
                                    </div>
                                )}

                                {/* Preview chips container */}
                                {parsedBulkSerials.length > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 animate-in fade-in">
                                        <div className="flex justify-between items-center text-xs">
                                            <span className="font-semibold text-slate-700">
                                                Xem trước <strong className="text-emerald-600">{Math.min(12, parsedBulkSerials.length)}</strong>/{parsedBulkSerials.length} mã đầu tiên:
                                            </span>
                                            {parsedBulkSerials.length > 12 && (
                                                <span className="text-[11px] text-slate-400">
                                                    ... và {parsedBulkSerials.length - 12} mã khác
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                                            {parsedBulkSerials.slice(0, 12).map((sn, idx) => (
                                                <span
                                                    key={idx}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono font-bold text-slate-800 shadow-2xs"
                                                >
                                                    <span className="text-[10px] text-slate-400 font-sans font-normal">#{idx + 1}</span>
                                                    <span>{sn}</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Row 3: Notes */}
                            <div className="space-y-1.5">
                                <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-emerald-600" />
                                    Ghi Chú Lô Hàng (Nhà cung cấp, Số hóa đơn mua...)
                                </label>
                                <input
                                    type="text"
                                    value={bulkNotes}
                                    onChange={(e) => setBulkNotes(e.target.value)}
                                    placeholder="VD: Lô nhập NCC Digiworld theo HĐ mua PB-2026-09"
                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 placeholder:text-slate-400"
                                />
                            </div>

                            {/* Footer Buttons */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                                <p className="text-[11px] text-slate-400">
                                    💡 Các mã sau khi nhập sẽ ở trạng thái <strong className="text-emerald-600">Tồn kho</strong> và tự động cập nhật số lượng WMS.
                                </p>
                                <div className="flex items-center justify-end gap-3 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowBulkModal(false);
                                            setBulkText('');
                                            setBulkNotes('');
                                        }}
                                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-xs transition-colors cursor-pointer"
                                    >
                                        Hủy
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingBulk || parsedBulkSerials.length === 0 || !bulkProductId}
                                        className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-2 cursor-pointer"
                                    >
                                        {savingBulk ? (
                                            <RefreshCw className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Check className="w-4 h-4" />
                                        )}
                                        <span>
                                            {savingBulk
                                                ? 'Đang lưu vào kho...'
                                                : parsedBulkSerials.length > 0
                                                ? `Xác Nhận Nhập ${parsedBulkSerials.length} Mã Vào Kho`
                                                : 'Nhập Kho Hàng Loạt'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal 2: Thêm Serial / IMEI / Thẻ Bản Quyền */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-3xl w-full p-6 sm:p-7 space-y-5 max-h-[92vh] overflow-y-auto">
                        {/* Header */}
                        <div className="flex justify-between items-start pb-4 border-b border-slate-100">
                            <div className="flex items-center gap-3.5">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-emerald-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
                                    <Barcode className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                        Thêm Serial / IMEI / Thẻ Bản Quyền
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Nhập mã định danh thiết bị hoặc thẻ bản quyền phần mềm vào kho
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAddModal(false);
                                    setNewSerial('');
                                    setSerialTags([]);
                                    setNewNotes('');
                                }}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateSerial} className="space-y-5 text-sm">
                            {/* Product & Warehouse Row (2 columns for wide spacious layout) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                {/* Product Combobox */}
                                <div className="space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Package className="w-4 h-4 text-emerald-600" />
                                        Chọn Sản phẩm <span className="text-rose-500">*</span>
                                    </label>
                                    <ProductSearchSelect
                                        products={products}
                                        value={selectedProductId}
                                        onChange={setSelectedProductId}
                                        required
                                        placeholder="-- Gõ tên hoặc chọn sản phẩm --"
                                    />
                                    {selectedProductId && (() => {
                                        const selectedProd = products.find(p => p.id === selectedProductId);
                                        return (
                                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/70 text-[11px] text-emerald-900 border border-emerald-200/70 animate-in fade-in">
                                                <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                <span>Mã SKU: <strong>{selectedProd?.sku || 'N/A'}</strong></span>
                                                {selectedProd?.unit && <span>• ĐVT: <strong>{selectedProd.unit}</strong></span>}
                                            </div>
                                        );
                                    })()}
                                </div>

                                {/* Warehouse Select */}
                                <div className="space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Warehouse className="w-4 h-4 text-emerald-600" />
                                        Kho Lưu Trữ Thiết Bị / Thẻ
                                    </label>
                                    <div className="relative">
                                        <Warehouse className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                                        <select
                                            value={selectedWarehouseId}
                                            onChange={(e) => setSelectedWarehouseId(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-medium text-slate-900"
                                        >
                                            <option value="">-- Kho chính (Mặc định) --</option>
                                            {warehouses.map((w) => (
                                                <option key={w.id} value={w.id}>{w.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Serial / IMEI / Thẻ Key Input */}
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <label className="font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Barcode className="w-4 h-4 text-emerald-600" />
                                        Mã Serial / IMEI / Thẻ Bản Quyền <span className="text-rose-500">*</span>
                                    </label>
                                    {serialTags.length > 0 && (
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 animate-in fade-in">
                                            Đã thêm {serialTags.length} mã
                                        </span>
                                    )}
                                </div>

                                {/* Clean input card with seamless styling and NO rectangular browser border */}
                                <div className="rounded-2xl border border-slate-300 bg-slate-50/70 p-2.5 focus-within:ring-2 focus-within:ring-emerald-500/40 focus-within:border-emerald-500 focus-within:bg-white transition-all shadow-2xs space-y-2">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-700 flex items-center justify-center shrink-0">
                                            <Barcode className="w-4 h-4" />
                                        </div>
                                        <input
                                            type="text"
                                            value={newSerial}
                                            onChange={(e) => setNewSerial(e.target.value)}
                                            onPaste={handleInputPaste}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ',') {
                                                    e.preventDefault();
                                                    handleAddTag();
                                                }
                                            }}
                                            placeholder="Nhập mã thẻ / serial... (Enter để tạo thẻ)"
                                            className="w-full bg-transparent px-2 py-1 text-sm font-mono tracking-wider font-bold text-slate-900 uppercase border-0 border-none outline-none ring-0 focus:ring-0 focus:outline-none shadow-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400"
                                        />
                                        {newSerial.trim() && (
                                            <button
                                                type="button"
                                                onClick={() => setNewSerial('')}
                                                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
                                                title="Xóa trắng ô nhập"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleAddTag}
                                            disabled={!newSerial.trim()}
                                            title="Tạo thẻ mới từ mã vừa nhập"
                                            className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed rounded-xl transition-all flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Thêm thẻ</span>
                                        </button>
                                    </div>

                                    {/* Action toolbar & helper */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                                        <button
                                            type="button"
                                            onClick={handlePasteClipboard}
                                            title="Dán từ Clipboard máy tính"
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-white hover:bg-emerald-50 rounded-lg border border-emerald-200 transition-all cursor-pointer shadow-2xs"
                                        >
                                            <ClipboardPaste className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>Dán từ Clipboard</span>
                                        </button>
                                        <p className="text-[11px] text-slate-500 flex items-center gap-1">
                                            <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                                            <span>Nhấn <strong>Enter</strong> hoặc phẩy <strong>(,)</strong> để tạo thẻ. Hỗ trợ dán nhiều mã cùng lúc.</span>
                                        </p>
                                    </div>
                                </div>

                                {/* Tags Preview Area */}
                                {serialTags.length > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-2 animate-in fade-in">
                                        <div className="flex justify-between items-center text-xs">
                                            <span className="font-semibold text-slate-700">
                                                Danh sách <strong className="text-emerald-700">{serialTags.length}</strong> thẻ sẽ lưu vào kho:
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setSerialTags([])}
                                                className="text-[11px] text-rose-500 hover:underline cursor-pointer font-medium"
                                            >
                                                Xóa tất cả
                                            </button>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
                                            {serialTags.map((tag, idx) => (
                                                <span
                                                    key={idx}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-emerald-200 text-xs font-mono font-bold text-emerald-950 shadow-2xs"
                                                >
                                                    <span className="text-[10px] text-slate-400 font-sans font-normal">#{idx + 1}</span>
                                                    <span>{tag}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveTag(idx)}
                                                        className="text-slate-400 hover:text-rose-500 transition-colors ml-0.5 cursor-pointer"
                                                        title="Xóa thẻ này"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Notes */}
                            <div className="space-y-1.5">
                                <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-emerald-600" />
                                    Ghi Chú Lưu Kho (Tùy chọn)
                                </label>
                                <textarea
                                    value={newNotes}
                                    onChange={(e) => setNewNotes(e.target.value)}
                                    placeholder="Vị trí kệ, lô sản xuất, nhà cung cấp, thông tin bổ sung..."
                                    rows={2}
                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-900 placeholder:text-slate-400"
                                />
                            </div>

                            {/* Footer Buttons */}
                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAddModal(false);
                                        setNewSerial('');
                                        setSerialTags([]);
                                        setNewNotes('');
                                    }}
                                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-xs transition-colors cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingSingle || (!selectedProductId && serialTags.length === 0 && !newSerial.trim())}
                                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-2 cursor-pointer"
                                >
                                    {savingSingle ? (
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Check className="w-4 h-4" />
                                    )}
                                    <span>
                                        {savingSingle
                                            ? 'Đang lưu vào kho...'
                                            : serialTags.length > 1 || (serialTags.length >= 1 && newSerial.trim())
                                            ? `Lưu ${serialTags.length + (newSerial.trim() && !serialTags.includes(newSerial.trim()) ? 1 : 0)} Thẻ Vào Kho`
                                            : 'Lưu Mã Thẻ Vào Kho'}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Edit: Chỉnh Sửa Serial / Đổi Sản Phẩm Khi Nhập Sai */}
            {showEditModal && editingSerial && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-lg w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto">
                        {/* Header */}
                        <div className="flex justify-between items-start pb-4 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-500 to-amber-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/25 shrink-0">
                                    <Pencil className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                        Chỉnh Sửa Thông Tin Serial / Đổi Sản Phẩm
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Sửa lại tên sản phẩm, số serial hoặc thông tin kho khi phát hiện nhập sai
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowEditModal(false);
                                    setEditingSerial(null);
                                }}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateSerial} className="space-y-4 text-sm">
                            {/* Product Combobox */}
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <label className="font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Package className="w-4 h-4 text-amber-600" />
                                        Sản Phẩm Áp Dụng <span className="text-rose-500">*</span>
                                    </label>
                                    <span className="text-[11px] text-amber-600 font-medium">
                                        (Gõ để đổi sang sản phẩm đúng)
                                    </span>
                                </div>
                                <ProductSearchSelect
                                    products={products}
                                    value={editProductId}
                                    onChange={setEditProductId}
                                    required
                                    placeholder="-- Gõ tên để tìm hoặc đổi sản phẩm --"
                                />
                                {editProductId && (() => {
                                    const selectedProd = products.find(p => p.id === editProductId);
                                    return (
                                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/70 text-[11px] text-amber-900 border border-amber-200/70 animate-in fade-in">
                                            <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                            <span>Mã SKU: <strong>{selectedProd?.sku || 'N/A'}</strong></span>
                                            {selectedProd?.unit && <span>• ĐVT: <strong>{selectedProd.unit}</strong></span>}
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* Serial / IMEI Input */}
                            <div className="space-y-1.5">
                                <label className="font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                    <Barcode className="w-4 h-4 text-amber-600" />
                                    Số Serial / IMEI / Mã Thẻ <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative flex items-center rounded-2xl border border-slate-300 bg-slate-50/70 focus-within:ring-2 focus-within:ring-amber-500 focus-within:border-amber-500 focus-within:bg-white transition-all p-1.5 shadow-2xs">
                                    <Barcode className="w-5 h-5 text-slate-400 ml-2 shrink-0" />
                                    <input
                                        type="text"
                                        value={editSerialNumber}
                                        onChange={(e) => setEditSerialNumber(e.target.value)}
                                        required
                                        placeholder="VD: SN-2026-WIN11-001"
                                        className="w-full bg-transparent px-3 py-1.5 text-sm font-mono tracking-wider font-bold text-slate-900 uppercase border-0 border-none outline-none ring-0 focus:ring-0 focus:outline-none shadow-none"
                                    />
                                </div>
                            </div>

                            {/* Warehouse & Status 2-col */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Warehouse className="w-4 h-4 text-amber-600" />
                                        Kho Lưu Trữ
                                    </label>
                                    <select
                                        value={editWarehouseId}
                                        onChange={(e) => setEditWarehouseId(e.target.value)}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs font-medium text-slate-900"
                                    >
                                        <option value="">-- Kho chính (Mặc định) --</option>
                                        {warehouses.map((w) => (
                                            <option key={w.id} value={w.id}>{w.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                        <Filter className="w-4 h-4 text-amber-600" />
                                        Trạng Thái
                                    </label>
                                    <select
                                        value={editStatus}
                                        onChange={(e) => setEditStatus(e.target.value)}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs font-semibold text-slate-900"
                                    >
                                        <option value="IN_STOCK">Tồn kho (In Stock)</option>
                                        <option value="SOLD">Đã xuất bán (Sold)</option>
                                        <option value="UNDER_WARRANTY">Đang bảo hành</option>
                                        <option value="DEFECTIVE">Lỗi / Hỏng</option>
                                        <option value="REPLACED">Đã đổi mới 1-1</option>
                                    </select>
                                </div>
                            </div>

                            {/* Notes */}
                            <div className="space-y-1.5">
                                <label className="block font-semibold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-amber-600" />
                                    Ghi Chú
                                </label>
                                <textarea
                                    value={editNotes}
                                    onChange={(e) => setEditNotes(e.target.value)}
                                    placeholder="Lý do điều chỉnh hoặc ghi chú thêm..."
                                    rows={2}
                                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs text-slate-900 placeholder:text-slate-400"
                                />
                            </div>

                            {/* Footer Buttons */}
                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowEditModal(false);
                                        setEditingSerial(null);
                                    }}
                                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-xs transition-colors cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingEdit || !editProductId || !editSerialNumber.trim()}
                                    className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs shadow-md shadow-amber-500/20 transition-all flex items-center gap-2 cursor-pointer"
                                >
                                    {savingEdit ? (
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Check className="w-4 h-4" />
                                    )}
                                    <span>{savingEdit ? 'Đang cập nhật...' : 'Lưu Thay Đổi'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal 3: Xuất Bán / Gán Khách Hàng & Kích Hoạt Bảo Hành */}
            {showDispatchModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                    <ArrowUpRight className="w-5 h-5 text-blue-600" /> Xuất Bán & Kích Hoạt Bảo Hành
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Gán chính xác số Serial đã bán cho khách hàng để theo dõi và kiểm tra sau bán
                                </p>
                            </div>
                            <button onClick={() => setShowDispatchModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleDispatchSerials} className="space-y-4 text-sm">
                            <div className="bg-blue-50/60 p-3 rounded-xl border border-blue-200">
                                <span className="text-xs text-blue-700 font-semibold block mb-1">
                                    Danh sách {dispatchSerialList.length} số Serial được xuất bán:
                                </span>
                                <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1">
                                    {dispatchSerialList.map((sn, idx) => (
                                        <span key={idx} className="font-mono text-xs px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-900 font-medium">
                                            {sn}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block font-medium text-slate-700 mb-1">
                                    Chọn Khách Hàng Mua <span className="text-rose-500">*</span>
                                </label>
                                <select
                                    value={dispatchCustomerId}
                                    onChange={(e) => setDispatchCustomerId(e.target.value)}
                                    required
                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                                >
                                    <option value="">-- Chọn khách hàng nhận hàng --</option>
                                    {customers.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} {c.phone ? `(${c.phone})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block font-medium text-slate-700 mb-1">
                                    Thời Hạn Bảo Hành Điện Tử (Tháng)
                                </label>
                                <select
                                    value={dispatchWarrantyMonths}
                                    onChange={(e) => setDispatchWarrantyMonths(Number(e.target.value))}
                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                                >
                                    <option value={0}>Không bảo hành</option>
                                    <option value={3}>3 tháng</option>
                                    <option value={6}>6 tháng</option>
                                    <option value={12}>12 tháng (1 năm)</option>
                                    <option value={24}>24 tháng (2 năm)</option>
                                    <option value={36}>36 tháng (3 năm)</option>
                                    <option value={60}>60 tháng (5 năm)</option>
                                </select>
                                <span className="text-xs text-slate-400 mt-1 block">
                                    Hệ thống sẽ tự động tính ngày hết hạn bảo hành kể từ ngày hôm nay.
                                </span>
                            </div>

                            <div>
                                <label className="block font-medium text-slate-700 mb-1">
                                    Ghi chú xuất bán (Mã đơn hàng, nhân viên giao...)
                                </label>
                                <input
                                    type="text"
                                    value={dispatchNotes}
                                    onChange={(e) => setDispatchNotes(e.target.value)}
                                    placeholder="VD: Xuất theo đơn bán hàng SO-0826"
                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowDispatchModal(false)}
                                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingDispatch || !dispatchCustomerId}
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {savingDispatch ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                    {savingDispatch ? 'Đang xuất bán...' : `Xác Nhận Xuất Bán (${dispatchSerialList.length} thiết bị)`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Cảnh Báo Hết Hạn Bảo Hành & Gửi Email */}
            <WarrantyAlertsModal
                isOpen={showWarrantyAlertsModal}
                onClose={() => setShowWarrantyAlertsModal(false)}
                onSuccess={() => loadData()}
            />

            {/* Modal: Tiếp Nhận Hàng Lỗi / Yêu Cầu Bảo Hành (RMA) */}
            <ReceiveDefectiveModal
                isOpen={showRmaModal}
                onClose={() => {
                    setShowRmaModal(false);
                    setRmaTargetSerial(null);
                }}
                serial={rmaTargetSerial}
                warehouses={warehouses}
                onSuccess={() => loadData()}
            />

            {/* Modal: Đổi Mới Thiết Bị 1-1 / Thay Thế Serial */}
            <SwapSerialModal
                isOpen={showSwapModal}
                onClose={() => {
                    setShowSwapModal(false);
                    setSwapOldSerial(null);
                }}
                serial={swapOldSerial}
                warehouses={warehouses}
                onSuccess={() => loadData()}
            />

            {/* Modal: Hoàn Tất Bảo Hành & Trả Thiết Bị */}
            <RepairCompleteModal
                isOpen={showRepairModal}
                onClose={() => {
                    setShowRepairModal(false);
                    setRepairTargetSerial(null);
                }}
                serial={repairTargetSerial}
                onSuccess={() => loadData()}
                onOpenSlip={(s) => {
                    setSelectedSlipSerial(s);
                    setShowSlipModal(true);
                }}
            />

            {/* Modal: Vòng Đời Thiết Bị & Chăm Sóc Khách Hàng (CRM) */}
            <SerialTimelineCareModal
                isOpen={showTimelineModal}
                onClose={() => {
                    setShowTimelineModal(false);
                    setTimelineTargetSerial(null);
                }}
                serial={timelineTargetSerial}
                onSuccess={() => loadData()}
                onOpenSlip={(s) => {
                    setSelectedSlipSerial(s);
                    setShowSlipModal(true);
                }}
                canManageWarranty={canManageWarranty}
            />

            {/* Modal: Phiếu Trả Bảo Hành & Biên Bản Bàn Giao Thiết Bị */}
            <WarrantyReturnSlipModal
                isOpen={showSlipModal}
                onClose={() => {
                    setShowSlipModal(false);
                    setSelectedSlipSerial(null);
                }}
                serial={selectedSlipSerial}
            />

            {/* Modal: Gửi Yêu Cầu Kiểm Kê Kho Thực Tế */}
            <Modal
                isOpen={!!auditModalItem}
                onClose={() => !submittingAudit && setAuditModalItem(null)}
                title="Yêu Cầu Kiểm Kê Thực Tế Tại Kho"
                maxWidth="500px"
            >
                <form onSubmit={handleConfirmScheduleAudit} className="space-y-4 text-xs">
                    {auditModalItem && (
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                            <div className="font-bold text-slate-900">{auditModalItem.productName}</div>
                            <div className="text-slate-600">
                                Kho: <strong>{auditModalItem.warehouseName || 'Mặc định'}</strong> • Tồn WMS:{' '}
                                <strong className="font-mono">{auditModalItem.wmsQty ?? auditModalItem.inventoryQty ?? 0}</strong> vs Serial:{' '}
                                <strong className="font-mono">{auditModalItem.serialQty ?? 0}</strong>
                            </div>
                        </div>
                    )}
                    <div>
                        <label className="block font-bold text-slate-700 mb-1.5">
                            Ghi chú gửi Thủ kho / Bộ phận kiểm kê
                        </label>
                        <textarea
                            rows={3}
                            value={auditNotes}
                            onChange={(e) => setAuditNotes(e.target.value)}
                            placeholder="Nhập hướng dẫn hoặc ghi chú kiểm đếm..."
                            className="w-full p-3 bg-white border border-slate-300 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-slate-900 resize-y"
                        />
                    </div>
                    <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                        <button
                            type="button"
                            disabled={submittingAudit}
                            onClick={() => setAuditModalItem(null)}
                            className="h-9 px-4 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="submit"
                            disabled={submittingAudit}
                            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                        >
                            {submittingAudit ? 'Đang gửi...' : 'Gửi Yêu Cầu Kiểm Kê'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
