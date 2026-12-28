'use client'
import { confirmModal } from '@/app/components/providers/ConfirmProvider';

import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState } from 'react';
import Link from 'next/link';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { Table } from '@/app/components/ui/Table';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { 
    Plus, Search, Edit, Edit2, Trash2, Package, Layers, X, Eye, 
    ShieldCheck, Shield, Sparkles, Wrench, Barcode, Check, AlertCircle,
    Boxes, Tag, DollarSign, Calendar, Info, Ruler, Settings2, BarChart3, ChevronDown, ChevronUp, AlertTriangle, CheckCircle2, TrendingUp, GitMerge, Upload, Download } from 'lucide-react';
import { createProduct, updateProduct, deleteProduct, createProductGroup, updateProductGroup, deleteProductGroup } from '../actions';
import { ProductDedupeModal } from './ProductDedupeModal';
import { ProductImportModal } from './ProductImportModal';
import { exportProductsToExcel } from '@/lib/utils/product-excel';
import { detectDuplicateProductGroups, findSimilarProductsForWarning, parseProductAliases, MatchableProduct } from '@/lib/product-matcher';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis } from 'recharts';
import { ResponsiveContainer } from '@/app/components/ui/SafeResponsiveContainer';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { formatMoney, formatTaxRate } from '@/lib/utils/formatters';
import { TaxBadge } from '@/app/components/ui/TaxRateSelect';

const WARRANTY_OPTIONS = [
    { label: 'KBH', months: 0, desc: 'Không bảo hành' },
    { label: '1 tháng', months: 1, desc: '1 tháng' },
    { label: '3 tháng', months: 3, desc: '1 quý' },
    { label: '6 tháng', months: 6, desc: 'Nửa năm' },
    { label: '9 tháng', months: 9, desc: '9 tháng' },
    { label: '12 tháng', months: 12, desc: '1 năm (Chuẩn)' },
    { label: '24 tháng', months: 24, desc: '2 năm' },
    { label: '36 tháng', months: 36, desc: '3 năm' },
    { label: 'Tùy chỉnh', months: -1, desc: 'Nhập số tháng' },
];

// Hàm chuẩn hóa số tiền linh hoạt: hỗ trợ cả số chẵn, lẻ và số có phân cách hàng nghìn (VD: 5500, 10500000, 12,345,965 hay 12.345.965)
function parseCleanNumber(input: string | number | undefined | null): number {
    if (typeof input === 'number') return isNaN(input) ? 0 : input;
    if (!input) return 0;
    const str = String(input).trim();
    // Loại bỏ dấu phẩy phân cách hàng nghìn (VD: 12,345,965 -> 12345965)
    let sanitized = str.replace(/,/g, '');
    // Nếu có nhiều dấu chấm kiểu phân cách hàng nghìn VN (VD: 12.345.965 -> 12345965)
    if (sanitized.includes('.') && sanitized.split('.').length > 2) {
        sanitized = sanitized.replace(/\./g, '');
    }
    const num = parseFloat(sanitized);
    return isNaN(num) ? 0 : num;
}

export default function ProductClient({ 
    initialProducts, 
    warehouses = [], 
    productGroups = [], 
    userRole = 'USER',
    initialUnits = []
}: { 
    initialProducts: any[], 
    warehouses?: any[], 
    productGroups?: any[], 
    userRole?: string,
    initialUnits?: any[]
}) {
    const { data: session } = useSession();
    const userPermissions: string[] = (session?.user?.permissions as string[]) || [];
    const canViewImportPrice =
        userRole === 'ADMIN' ||
        userRole === 'MANAGER' ||
        session?.user?.role === 'ADMIN' ||
        userPermissions.includes('PRODUCTS_VIEW_COST') ||
        userPermissions.includes('PURCHASE_ORDERS_VIEW_ALL') ||
        userPermissions.includes('PURCHASE_BILLS_VIEW_ALL') ||
        userPermissions.includes('ACCOUNTING_VIEW_ALL');
    const router = useRouter();
    const { t } = useTranslation();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
    const [isChartCollapsed, setIsChartCollapsed] = useState(false);
    const [chartViewMode, setChartViewMode] = useState<'warehouse' | 'group'>('warehouse');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isExportingExcel, setIsExportingExcel] = useState(false);
    const [viewingProduct, setViewingProduct] = useState<any>(null);
    const [editingProduct, setEditingProduct] = useState<any>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [availableUnits, setAvailableUnits] = useState<any[]>(initialUnits || []);

    // Form states
    const [sku, setSku] = useState('');
    const [name, setName] = useState('');
    const [type, setType] = useState<'PRODUCT' | 'SERVICE'>('PRODUCT');
    const [unit, setUnit] = useState('Cái');
    const [taxRate, setTaxRate] = useState('0');
    const [importPrice, setImportPrice] = useState('0');
    const [salePrice, setSalePrice] = useState('0');
    const [minStockLevel, setMinStockLevel] = useState('10');
    const [description, setDescription] = useState('');
    const [notes, setNotes] = useState('');
    const [groupId, setGroupId] = useState('');

    // Warranty states
    const [warrantyMonths, setWarrantyMonths] = useState<number>(12);
    const [isCustomWarranty, setIsCustomWarranty] = useState<boolean>(false);
    const [customWarrantyInput, setCustomWarrantyInput] = useState<string>('12');

    // Group Management States
    const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
    const [editingGroup, setEditingGroup] = useState<any>(null);
    const [groupName, setGroupName] = useState('');
    const [groupDesc, setGroupDesc] = useState('');
    const [isSavingGroup, setIsSavingGroup] = useState(false);

    // Deduplication & Merge States
    const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>([]);
    const [isDedupeModalOpen, setIsDedupeModalOpen] = useState(false);
    const [dedupeInitialIds, setDedupeInitialIds] = useState<string[] | undefined>(undefined);

    const detectedDuplicateGroupsCount = React.useMemo(
        () => detectDuplicateProductGroups(initialProducts as MatchableProduct[]).length,
        [initialProducts]
    );

    const similarProductWarnings = React.useMemo(
        () =>
            isModalOpen
                ? findSimilarProductsForWarning(
                      name,
                      sku,
                      initialProducts as MatchableProduct[],
                      editingProduct?.id
                  )
                : [],
        [isModalOpen, name, sku, initialProducts, editingProduct?.id]
    );

    const toggleSelectForMerge = (id: string) => {
        setSelectedMergeIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const openDedupeAutoScan = () => {
        setDedupeInitialIds(undefined);
        setIsDedupeModalOpen(true);
    };

    const openDedupeForSelected = () => {
        if (selectedMergeIds.length < 2) {
            toast.warning('Vui lòng tích chọn ít nhất 2 sản phẩm để gộp.');
            return;
        }
        setDedupeInitialIds(selectedMergeIds);
        setIsDedupeModalOpen(true);
    };

    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new') {
                openCreateModal();
                window.history.replaceState({}, '', '/inventory/products');
            }
        }
    }, []);

    const filtered = initialProducts.filter(p => {
        const q = searchTerm.toLowerCase().trim();
        if (!q) return true;
        const aliases = parseProductAliases(p.aliases);
        return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            aliases.some(a => a.toLowerCase().includes(q))
        );
    });

    const { paginatedItems, paginationProps } = usePagination(filtered, 15);

    const openCreateModal = () => {
        setEditingProduct(null);
        setSku('');
        setName('');
        setType('PRODUCT');
        const defaultU = availableUnits.find(u => u.isDefault)?.name || (availableUnits.length > 0 ? availableUnits[0].name : 'Cái');
        setUnit(defaultU);
        setTaxRate('0');
        setImportPrice('0');
        setSalePrice('0');
        setMinStockLevel('10');
        setWarrantyMonths(12);
        setIsCustomWarranty(false);
        setCustomWarrantyInput('12');
        setDescription('');
        setNotes('');
        setGroupId('');
        setIsModalOpen(true);
    };

    const openEditModal = (p: any) => {
        setEditingProduct(p);
        setSku(p.sku);
        setName(p.name);
        setType(p.type);
        setUnit(p.unit || 'Cái');
        setTaxRate((p.taxRate || 0).toString());
        setImportPrice(p.importPrice ? p.importPrice.toString() : '0');
        setSalePrice(p.salePrice ? p.salePrice.toString() : '0');
        setMinStockLevel(p.minStockLevel ? p.minStockLevel.toString() : '10');
        setDescription(p.description || '');
        setNotes(p.notes || '');
        setGroupId(p.groupId || '');

        const wm = (p.warrantyMonths !== undefined && p.warrantyMonths !== null) ? p.warrantyMonths : 12;
        setWarrantyMonths(wm);
        if ([0, 1, 3, 6, 9, 12, 24, 36].includes(wm)) {
            setIsCustomWarranty(false);
            setCustomWarrantyInput(wm.toString());
        } else {
            setIsCustomWarranty(true);
            setCustomWarrantyInput(wm.toString());
        }

        setIsModalOpen(true);
        setViewingProduct(null);
    };

    const handleSelectWarrantyOption = (opt: typeof WARRANTY_OPTIONS[0]) => {
        if (opt.months === -1) {
            setIsCustomWarranty(true);
            if (!customWarrantyInput || customWarrantyInput === '0') {
                setCustomWarrantyInput(warrantyMonths > 0 ? warrantyMonths.toString() : '18');
                setWarrantyMonths(warrantyMonths > 0 ? warrantyMonths : 18);
            }
        } else {
            setIsCustomWarranty(false);
            setWarrantyMonths(opt.months);
            setCustomWarrantyInput(opt.months.toString());
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setIsSaving(true);
            const resolvedWarranty = isCustomWarranty
                ? Math.max(0, parseInt(customWarrantyInput) || 0)
                : warrantyMonths;

            const numImportPrice = parseCleanNumber(importPrice);
            const numSalePrice = parseCleanNumber(salePrice);
            const cleanUnit = unit.trim() || 'Cái';

            const data = {
                sku: sku.trim(),
                name: name.trim(),
                type,
                unit: cleanUnit,
                taxRate: parseFloat(taxRate) || 0,
                importPrice: numImportPrice,
                salePrice: numSalePrice,
                minStockLevel: parseInt(minStockLevel) || 0,
                warrantyMonths: resolvedWarranty,
                description: description.trim(),
                notes: notes.trim(),
                isActive: true,
                groupId: groupId || null
            };

            if (cleanUnit && !availableUnits.some(u => u.name.toLowerCase() === cleanUnit.toLowerCase())) {
                setAvailableUnits(prev => [...prev, { name: cleanUnit, isDefault: false }]);
            }

            if (editingProduct) {
                await updateProduct(editingProduct.id, data);
                toast.success('Đã cập nhật thông tin sản phẩm thành công!');
            } else {
                await createProduct(data);
                toast.success('Đã thêm mới mặt hàng thành công!');
            }
            setIsModalOpen(false);
            router.refresh();
        } catch (error: any) {
            toast.error(error.message || t('products.genericError'));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (await confirmModal(t('products.deletePrompt'))) {
            try {
                await deleteProduct(id);
                toast.success('Đã xóa mặt hàng thành công');
                router.refresh();
            } catch (error) {
                toast.error(t('products.deleteError'));
            }
        }
    };

    // --- Group Management Handlers ---
    const openCreateGroupModal = () => {
        setEditingGroup(null);
        setGroupName('');
        setGroupDesc('');
        setIsGroupModalOpen(true);
    };

    const handleGroupSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setIsSavingGroup(true);
            const data = { name: groupName, description: groupDesc };
            if (editingGroup) {
                await updateProductGroup(editingGroup.id, data);
            } else {
                await createProductGroup(data);
            }
            setEditingGroup(null);
            setGroupName('');
            setGroupDesc('');
            router.refresh();
        } catch (error: any) {
            toast.error(error.message || t('products.genericError'));
        } finally {
            setIsSavingGroup(false);
        }
    };

    const handleDeleteGroup = async (id: string) => {
        if (await confirmModal(t('products.groupDeletePrompt'))) {
            try {
                await deleteProductGroup(id);
                router.refresh();
            } catch (error: any) {
                toast.error(error.message || t('products.groupDeleteError'));
            }
        }
    };

    const inventoryStats = React.useMemo(() => {
        let totalStockQty = 0;
        let totalStockValue = 0;
        let physicalCount = 0;
        let serviceCount = 0;
        let safeCount = 0;
        let lowCount = 0;
        let outCount = 0;
        const warehouseMap: Record<string, number> = {};
        const groupMap: Record<string, { name: string; quantity: number; value: number }> = {};

        const groupNameMap: Record<string, string> = {};
        (productGroups || []).forEach((g: any) => {
            if (g?.id) groupNameMap[g.id] = g.name || 'Nhóm khác';
        });

        const productRanking: Array<{ name: string; sku: string; quantity: number; value: number }> = [];

        initialProducts.forEach(p => {
            const isService = (p.type || '').toUpperCase() === 'SERVICE';
            if (isService) {
                serviceCount++;
                return;
            }
            physicalCount++;
            const stock = p.inventories?.reduce((acc: number, inv: any) => acc + (inv.quantity || 0), 0) || 0;
            totalStockQty += stock;
            const price = canViewImportPrice && p.importPrice ? p.importPrice : (p.salePrice || 0);
            const value = stock * price;
            totalStockValue += value;

            if (stock <= 0) {
                outCount++;
            } else if (stock <= (p.minStockLevel || 0)) {
                lowCount++;
            } else {
                safeCount++;
            }

            if (p.inventories && Array.isArray(p.inventories)) {
                p.inventories.forEach((inv: any) => {
                    const wName = inv.warehouse?.name || 'Kho khác';
                    warehouseMap[wName] = (warehouseMap[wName] || 0) + (inv.quantity || 0);
                });
            }

            const gName = p.groupId && groupNameMap[p.groupId] ? groupNameMap[p.groupId] : 'Chưa phân nhóm';
            if (!groupMap[gName]) {
                groupMap[gName] = { name: gName, quantity: 0, value: 0 };
            }
            groupMap[gName].quantity += stock;
            groupMap[gName].value += value;

            if (stock > 0) {
                productRanking.push({
                    name: p.name,
                    sku: p.sku,
                    quantity: stock,
                    value
                });
            }
        });

        const warehouseChart = Object.entries(warehouseMap)
            .map(([name, value]) => ({ name, value }))
            .filter(d => d.value > 0);

        const groupChart = Object.values(groupMap)
            .map(g => ({ name: g.name, value: g.quantity, moneyValue: g.value }))
            .filter(d => d.value > 0)
            .sort((a, b) => b.value - a.value);

        const healthChart = [
            { name: 'Đủ tồn kho', value: safeCount, color: '#10b981' },
            { name: 'Sắp hết hàng', value: lowCount, color: '#f59e0b' },
            { name: 'Hết hàng', value: outCount, color: '#ef4444' }
        ].filter(d => d.value > 0);

        const topProducts = productRanking
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 5);

        return {
            totalStockQty,
            totalStockValue,
            physicalCount,
            serviceCount,
            safeCount,
            lowCount,
            outCount,
            warehouseChart,
            groupChart,
            healthChart,
            topProducts
        };
    }, [initialProducts, productGroups, canViewImportPrice]);

    const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

    const effectiveWarrantyMonths = isCustomWarranty 
        ? Math.max(0, parseInt(customWarrantyInput) || 0)
        : warrantyMonths;

    return (
        <div className="space-y-5">
            {/* Standard ERP Header Bar */}
            <PageHeader
                badge="KHO VẬN &amp; HÀNG HÓA"
                tagline="Danh mục sản phẩm, bảng giá, định mức bảo hành &amp; tồn kho"
                title="Sản Phẩm &amp; Dịch Vụ"
                count={initialProducts.length}
                actions={
                    <div className="flex items-center gap-2 flex-wrap">
                        <Button 
                            variant="secondary" 
                            onClick={async () => {
                                try {
                                    setIsExportingExcel(true);
                                    await exportProductsToExcel(filtered, { canViewImportPrice });
                                    toast.success(`Đã xuất ${filtered.length} sản phẩm ra file Excel!`);
                                } catch (err) {
                                    console.error('Export products Excel error:', err);
                                    toast.error('Không thể xuất file Excel. Vui lòng thử lại.');
                                } finally {
                                    setIsExportingExcel(false);
                                }
                            }}
                            disabled={isExportingExcel}
                            className="flex items-center gap-1.5 text-xs font-semibold h-[36px] px-3.5"
                            title="Xuất danh sách sản phẩm / dịch vụ ra file Excel (.xlsx)"
                        >
                            <Download size={14} className="text-emerald-600" />
                            <span>{isExportingExcel ? 'Đang xuất...' : 'Xuất Excel'}</span>
                        </Button>
                        <Button 
                            variant="secondary" 
                            onClick={() => setIsImportModalOpen(true)} 
                            className="flex items-center gap-1.5 text-xs font-semibold h-[36px] px-3.5"
                            title="Import hàng loạt sản phẩm / dịch vụ từ file Excel (có file mẫu & cảnh báo trùng)"
                        >
                            <Upload size={14} className="text-blue-600" />
                            <span>Import Excel</span>
                        </Button>
                        <Button 
                            variant="secondary" 
                            onClick={openDedupeAutoScan} 
                            className="flex items-center gap-1.5 text-xs font-semibold h-[36px] px-3.5"
                            title="Quét sản phẩm trùng/tương tự và gộp làm sạch danh mục"
                        >
                            <GitMerge size={14} className="text-amber-600" /> 
                            <span>Làm sạch &amp; Gộp trùng</span>
                            {detectedDuplicateGroupsCount > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold">
                                    {detectedDuplicateGroupsCount}
                                </span>
                            )}
                        </Button>
                        <Button 
                            variant="secondary" 
                            onClick={() => setIsGroupModalOpen(true)} 
                            className="flex items-center gap-1.5 text-xs font-semibold h-[36px] px-3.5"
                        >
                            <Layers size={14} /> 
                            <span>{t('products.manageGroupsBtn')}</span>
                        </Button>
                        <Button 
                            onClick={openCreateModal} 
                            className="flex items-center gap-1.5 text-xs font-semibold h-[36px] px-3.5 shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                        >
                            <Plus size={15} className="stroke-[2.5]" /> 
                            <span>{t('products.addProductBtn')}</span>
                        </Button>
                    </div>
                }
            />

            {/* Inventory Analytics Dashboard */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Header with Title & Collapse toggle */}
                <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shadow-2xs shrink-0">
                            <BarChart3 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center flex-wrap gap-1.5 sm:gap-2">
                                <span>Phân Tích Tồn Kho &amp; Sức Khỏe Hàng Hóa</span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 whitespace-nowrap shrink-0">
                                    {inventoryStats.physicalCount.toLocaleString('vi-VN')} SP vật lý
                                </span>
                                {inventoryStats.serviceCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 whitespace-nowrap shrink-0">
                                        {inventoryStats.serviceCount.toLocaleString('vi-VN')} Dịch vụ
                                    </span>
                                )}
                            </h3>
                            <p className="text-[11px] text-slate-400 hidden sm:block">
                                Theo dõi phân bổ theo kho, nhóm sản phẩm và các cảnh báo thiếu hụt hàng
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                        >
                            {isChartCollapsed ? (
                                <><span>Xem Biểu Đồ</span><ChevronDown className="w-3.5 h-3.5" /></>
                            ) : (
                                <><span>Thu Gọn</span><ChevronUp className="w-3.5 h-3.5" /></>
                            )}
                        </button>
                    </div>
                </div>

                {/* Content */}
                {!isChartCollapsed && (
                    <div className="p-4 sm:p-5 space-y-4">
                        {/* KPI Stats 4 Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="rounded-xl p-3 bg-white border border-slate-200/90 shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tổng Tồn Kho</span>
                                    <Package size={14} className="text-slate-400" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-slate-900">
                                    {inventoryStats.totalStockQty.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-400">cái/bộ</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">Trên toàn hệ thống kho</div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-emerald-200/80 bg-gradient-to-br from-emerald-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Giá Trị Tồn Kho</span>
                                    <DollarSign size={14} className="text-emerald-600" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-emerald-700 truncate" title={formatMoney(inventoryStats.totalStockValue)}>
                                    {formatMoney(inventoryStats.totalStockValue)}
                                </div>
                                <div className="text-[11px] text-emerald-600 mt-0.5">{canViewImportPrice ? 'Định giá theo giá nhập' : 'Định giá niêm yết'}</div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-amber-200/80 bg-gradient-to-br from-amber-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Cảnh Báo Thiếu Hàng</span>
                                    <AlertTriangle size={14} className="text-amber-500" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-amber-700">
                                    {inventoryStats.lowCount + inventoryStats.outCount} <span className="text-xs font-normal text-slate-400">mặt hàng</span>
                                </div>
                                <div className="text-[11px] text-amber-600 mt-0.5 font-medium">
                                    {inventoryStats.lowCount} sắp hết | {inventoryStats.outCount} hết hàng
                                </div>
                            </div>

                            <div className="rounded-xl p-3 bg-white border border-blue-200/80 bg-gradient-to-br from-blue-50/30 via-white to-white shadow-2xs">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Tồn Kho Đạt Chuẩn</span>
                                    <CheckCircle2 size={14} className="text-blue-500" />
                                </div>
                                <div className="text-lg font-extrabold font-mono text-blue-700">
                                    {inventoryStats.safeCount} <span className="text-xs font-normal text-slate-400">sản phẩm</span>
                                </div>
                                <div className="text-[11px] text-blue-600 mt-0.5">Đủ đáp ứng đơn hàng</div>
                            </div>
                        </div>

                        {/* 3 Balanced Charts Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {/* Card 1: Tỷ trọng phân bổ tồn kho (Kho / Nhóm hàng) */}
                            <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <Layers className="w-3.5 h-3.5 text-indigo-600" />
                                        Phân Bổ Tồn Kho
                                    </span>
                                    <div className="flex items-center bg-white rounded-lg p-0.5 border border-slate-200 text-[10px] font-semibold">
                                        <button
                                            type="button"
                                            onClick={() => setChartViewMode('warehouse')}
                                            className={"px-2 py-0.5 rounded-md transition-colors " + (chartViewMode === 'warehouse' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900')}
                                        >
                                            Theo Kho
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setChartViewMode('group')}
                                            className={"px-2 py-0.5 rounded-md transition-colors " + (chartViewMode === 'group' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900')}
                                        >
                                            Theo Nhóm
                                        </button>
                                    </div>
                                </div>

                                <div className="min-h-[192px] w-full flex flex-col sm:flex-row items-center gap-3 pt-1">
                                    {(() => {
                                        const distData = chartViewMode === 'warehouse' ? inventoryStats.warehouseChart : inventoryStats.groupChart;
                                        if (distData.length === 0) {
                                            return <div className="w-full text-center text-xs text-slate-400 italic py-10">Chưa có dữ liệu tồn kho</div>;
                                        }
                                        return (
                                            <>
                                                <div className="w-[140px] h-[140px] shrink-0 flex items-center justify-center">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <PieChart>
                                                            <Pie
                                                                data={distData}
                                                                cx="50%"
                                                                cy="50%"
                                                                startAngle={90}
                                                                endAngle={-270}
                                                                innerRadius="58%"
                                                                outerRadius="88%"
                                                                paddingAngle={distData.length > 1 ? 2 : 0}
                                                                dataKey="value"
                                                                stroke="none"
                                                                isAnimationActive={false}
                                                            >
                                                                {distData.map((_entry, index) => (
                                                                    <Cell key={"cell-" + index} fill={COLORS[index % COLORS.length]} />
                                                                ))}
                                                            </Pie>
                                                            <RechartsTooltip
                                                                formatter={(value: any, _name: any, item: any) => [
                                                                    new Intl.NumberFormat('vi-VN').format(value) + " SP",
                                                                    item?.payload?.name || 'Số lượng'
                                                                ]}
                                                            />
                                                        </PieChart>
                                                    </ResponsiveContainer>
                                                </div>
                                                <div className="flex-1 w-full space-y-1.5 max-h-[175px] overflow-y-auto pr-1">
                                                    {distData.slice(0, 5).map((entry, idx) => (
                                                        <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white border border-slate-200/70 text-[11px]">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                                                                <span className="font-semibold text-slate-700 truncate" title={entry.name}>{entry.name}</span>
                                                            </div>
                                                            <span className="font-mono font-bold text-slate-900 shrink-0">{entry.value.toLocaleString('vi-VN')}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        );
                                    })()}
                                </div>
                            </div>

                            {/* Card 2: Sức khỏe & Tình trạng tồn kho */}
                            <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                        Tình Trạng &amp; Sức Khỏe Kho
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">
                                        {inventoryStats.physicalCount} SP vật lý
                                    </span>
                                </div>

                                <div className="min-h-[192px] w-full flex flex-col sm:flex-row items-center gap-3 pt-1">
                                    {inventoryStats.healthChart.length > 0 ? (
                                        <>
                                            <div className="w-[120px] h-[120px] shrink-0 flex items-center justify-center">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <Pie
                                                            data={inventoryStats.healthChart}
                                                            cx="50%"
                                                            cy="50%"
                                                            startAngle={90}
                                                            endAngle={-270}
                                                            innerRadius="58%"
                                                            outerRadius="88%"
                                                            paddingAngle={inventoryStats.healthChart.length > 1 ? 2 : 0}
                                                            dataKey="value"
                                                            stroke="none"
                                                            isAnimationActive={false}
                                                        >
                                                            {inventoryStats.healthChart.map((entry, index) => (
                                                                <Cell key={"health-cell-" + index} fill={entry.color} />
                                                            ))}
                                                        </Pie>
                                                        <RechartsTooltip
                                                            formatter={(value: any, _name: any, item: any) => [
                                                                value + " sản phẩm",
                                                                item?.payload?.name || 'Số lượng'
                                                            ]}
                                                        />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </div>
                                            <div className="flex-1 min-w-0 w-full space-y-1.5">
                                                {inventoryStats.healthChart.map((entry, idx) => {
                                                    const pct = inventoryStats.physicalCount > 0 ? Math.round((entry.value / inventoryStats.physicalCount) * 100) : 0;
                                                    return (
                                                        <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white border border-slate-200/70 text-[11px]">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                                                <span className="font-semibold text-slate-700 whitespace-nowrap">{entry.name}</span>
                                                            </div>
                                                            <span className="font-mono font-bold text-slate-900 shrink-0 whitespace-nowrap">
                                                                {entry.value} <span className="text-slate-400 font-normal">({pct}%)</span>
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                                {inventoryStats.serviceCount > 0 && (
                                                    <div className="text-[10.5px] text-slate-500 px-1 pt-0.5">
                                                        Không tính {inventoryStats.serviceCount} dịch vụ (không quản tồn)
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="w-full text-center text-xs text-slate-400 italic py-10">Chưa có dữ liệu sản phẩm vật lý</div>
                                    )}
                                </div>
                            </div>

                            {/* Card 3: Top 5 Sản phẩm tồn kho nhiều nhất */}
                            <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                    <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                        <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                                        Top 5 Tồn Kho Nhiều Nhất
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-semibold">
                                        Số lượng cao nhất
                                    </span>
                                </div>

                                <div className="h-48 w-full flex flex-col justify-around space-y-2">
                                    {inventoryStats.topProducts.length > 0 ? (
                                        inventoryStats.topProducts.map((prod, idx) => {
                                            const maxQty = inventoryStats.topProducts[0]?.quantity || 1;
                                            const pct = Math.min(100, Math.max(5, Math.round((prod.quantity / maxQty) * 100)));
                                            return (
                                                <div key={idx} className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="font-bold text-slate-800 truncate max-w-[170px]" title={prod.name}>
                                                            {idx + 1}. {prod.name}
                                                        </span>
                                                        <span className="font-mono font-bold text-slate-700 shrink-0">
                                                            {prod.quantity.toLocaleString('vi-VN')} <span className="text-[10px] font-normal text-slate-400">cái</span>
                                                        </span>
                                                    </div>
                                                    <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                                        <div 
                                                            className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all"
                                                            style={{ width: pct + "%" }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                                            Chưa có sản phẩm tồn kho
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Main Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="p-3.5 border-b border-slate-200/90 bg-slate-50/50 flex justify-between items-center flex-wrap gap-3">
                    <div className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-[320px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input
                            type="text"
                            placeholder={t('products.searchPlaceholder')}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-slate-800 placeholder:text-slate-400 font-medium"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                        {selectedMergeIds.length > 0 && (
                            <div className="inline-flex items-center gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-xs w-full sm:w-auto">
                                <span className="font-bold text-amber-900">
                                    Đã chọn {selectedMergeIds.length} SP
                                </span>
                                <button
                                    type="button"
                                    disabled={selectedMergeIds.length < 2}
                                    onClick={openDedupeForSelected}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] disabled:opacity-40 cursor-pointer"
                                >
                                    <GitMerge size={12} />
                                    <span>Gộp SP đã chọn</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedMergeIds([])}
                                    className="text-slate-500 hover:text-rose-600 font-semibold text-[11px] cursor-pointer"
                                >
                                    Bỏ chọn
                                </button>
                            </div>
                        )}
                        <div className="w-full sm:w-[200px]">
                            <select
                                value={selectedWarehouseId}
                                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                                className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 text-slate-700 font-semibold cursor-pointer shadow-xs"
                            >
                                <option value="">{t('products.warehouseAll')}</option>
                                {warehouses.map(w => (
                                    <option key={w.id} value={w.id}>{w.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                    {paginatedItems.map((p) => {
                        let displayedStock = 0;
                        if (selectedWarehouseId) {
                            const currentInv = p.inventories?.find((i: any) => i.warehouseId === selectedWarehouseId);
                            displayedStock = currentInv ? currentInv.quantity : 0;
                        } else {
                            displayedStock = p.inventories?.reduce((acc: number, inv: any) => acc + inv.quantity, 0) || 0;
                        }

                        const isService = (p.type || '').toUpperCase() === 'SERVICE';
                        const isLowStock = !isService && (displayedStock <= 0 || (!selectedWarehouseId && displayedStock <= (p.minStockLevel || 0)));
                        const wMonths = p.warrantyMonths !== undefined && p.warrantyMonths !== null ? p.warrantyMonths : 12;
                        const isSelectedForMerge = selectedMergeIds.includes(p.id);
                        const productAliases = parseProductAliases(p.aliases);

                        return (
                            <div
                                key={`m-${p.id}`}
                                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                    isLowStock
                                        ? 'border-rose-300 bg-rose-50/20'
                                        : isSelectedForMerge
                                            ? 'border-amber-300 bg-amber-50/20'
                                            : 'border-slate-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <input
                                                type="checkbox"
                                                checked={isSelectedForMerge}
                                                onChange={() => toggleSelectForMerge(p.id)}
                                                className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer shrink-0"
                                                title="Chọn sản phẩm này để gộp"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setViewingProduct(p)}
                                                className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full min-w-0"
                                            >
                                                <Package size={13} className="text-slate-400 shrink-0" />
                                                <span className="truncate">{p.sku}</span>
                                            </button>
                                        </div>
                                        <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                            {p.name}
                                        </p>
                                        {productAliases.length > 0 && (
                                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 text-[10px] font-medium">
                                                <Tag size={9} /> {productAliases.length} tên cũ đã gộp
                                            </span>
                                        )}
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                                            !isService
                                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}
                                    >
                                        {isService ? 'Dịch vụ' : 'Sản phẩm'}
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                    <div className="min-w-0">
                                        {canViewImportPrice ? (
                                            <>
                                                <span className="text-slate-400 block">Giá nhập</span>
                                                <span className="font-mono font-bold text-slate-700 block truncate">
                                                    {formatMoney(p.importPrice || 0)}
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <span className="text-slate-400 block">Thuế VAT</span>
                                                <span className="font-mono font-bold text-slate-700 block truncate">
                                                    {formatTaxRate(p.taxRate)}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <span className="text-slate-400 block">Giá bán</span>
                                        <span className="font-mono font-bold text-slate-900 block truncate">
                                            {formatMoney(p.salePrice)}
                                        </span>
                                    </div>
                                    <div className="text-right min-w-0">
                                        <span className="text-slate-400 block">Tồn kho</span>
                                        {!isService ? (
                                            <span className={`font-mono font-bold block truncate ${isLowStock ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                {displayedStock} {p.unit || ''}
                                            </span>
                                        ) : (
                                            <span className="font-semibold text-slate-500 block truncate">
                                                Không quản tồn
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                    <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                        {p.unit || 'Cái'} • {wMonths === 0 ? 'KBH' : `BH ${wMonths}T`}
                                        {canViewImportPrice ? ` • VAT ${formatTaxRate(p.taxRate)}` : ''}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                        <button
                                            type="button"
                                            onClick={() => setViewingProduct(p)}
                                            className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                        >
                                            Chi tiết
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(p)}
                                            className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                                        >
                                            Sửa
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(p.id)}
                                            className="px-2 py-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 font-semibold cursor-pointer inline-flex items-center"
                                            title="Xóa"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {paginatedItems.length === 0 && (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                            <Package size={24} className="mx-auto text-slate-400 mb-2" />
                            <p className="font-semibold text-slate-700 text-xs">{t('products.noProductsFound')}</p>
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full min-w-[920px] text-left text-xs whitespace-nowrap">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="px-3 py-3.5 w-10 text-center" title="Chọn nhiều sản phẩm để gộp thủ công">
                                    <GitMerge size={13} className="mx-auto text-slate-400" />
                                </th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">{t('products.colType')}</th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">{t('products.colSku')}</th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">{t('products.colName')}</th>
                                <th className="px-4 py-3.5 text-center font-bold uppercase tracking-wider text-[11px]">{t('products.colUnit')}</th>
                                <th className="px-3 py-3.5 text-center font-bold uppercase tracking-wider text-[11px]">Bảo Hành</th>
                                <th className="px-4 py-3.5 text-right font-bold uppercase tracking-wider text-[11px]">{t('products.colPrice')}</th>
                                <th className="px-4 py-3.5 text-center font-bold uppercase tracking-wider text-[11px]">{t('products.colTax')}</th>
                                <th className="px-4 py-3.5 text-center font-bold uppercase tracking-wider text-[11px]">{selectedWarehouseId ? t('products.colStockWarehouse') : t('products.colStockTotal')}</th>
                                <th className="px-4 py-3.5 text-center font-bold uppercase tracking-wider text-[11px] w-[100px]">{t('products.colActions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.length > 0 ? paginatedItems.map((p) => {
                                let displayedStock = 0;
                                if (selectedWarehouseId) {
                                    const currentInv = p.inventories?.find((i: any) => i.warehouseId === selectedWarehouseId);
                                    displayedStock = currentInv ? currentInv.quantity : 0;
                                } else {
                                    displayedStock = p.inventories?.reduce((acc: number, inv: any) => acc + inv.quantity, 0) || 0;
                                }

                                const isService = (p.type || '').toUpperCase() === 'SERVICE';
                                const isLowStock = !isService && !selectedWarehouseId && displayedStock <= (p.minStockLevel || 0);
                                const wMonths = p.warrantyMonths !== undefined && p.warrantyMonths !== null ? p.warrantyMonths : 12;

                                const isSelectedForMerge = selectedMergeIds.includes(p.id);
                                const productAliases = parseProductAliases(p.aliases);

                                return (
                                    <tr key={p.id} className={`transition-colors ${isSelectedForMerge ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}`}>
                                        <td className="px-3 py-3.5 text-center">
                                            <input
                                                type="checkbox"
                                                checked={isSelectedForMerge}
                                                onChange={() => toggleSelectForMerge(p.id)}
                                                className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                                                title="Chọn sản phẩm này để gộp"
                                            />
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider ${!isService ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                                                {isService ? 'Dịch vụ' : 'Sản phẩm'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-500">{p.sku}</td>
                                        <td className="px-4 py-3.5">
                                            <button
                                                onClick={() => setViewingProduct(p)}
                                                className="font-semibold text-xs text-slate-900 hover:text-emerald-600 text-left transition-colors block"
                                                title={t('products.tooltipViewDetails')}
                                            >
                                                {p.name}
                                            </button>
                                            {productAliases.length > 0 && (
                                                <span
                                                    className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 text-[10px] font-medium"
                                                    title={`Tên cũ / Bí danh đã gộp:\n${productAliases.join('\n')}`}
                                                >
                                                    <Tag size={9} /> {productAliases.length} tên cũ đã gộp
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3.5 text-center text-xs text-slate-600">{p.unit || 'Cái'}</td>
                                        <td className="px-3 py-3.5 text-center">
                                            {wMonths === 0 ? (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200" title="Không áp dụng bảo hành">
                                                    KBH
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200" title={`Bảo hành chính hãng ${wMonths} tháng`}>
                                                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                                                    {wMonths} Tháng
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3.5 text-right font-bold text-xs text-slate-900 font-mono">{formatMoney(p.salePrice)}</td>
                                        <td className="px-4 py-3.5 text-center">
                                            <TaxBadge rate={p.taxRate} />
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            {!isService ? (
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold font-mono ${isLowStock ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                                                    {displayedStock}
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">
                                                    Không quản tồn
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <div className="flex items-center justify-center gap-1">
                                                <button
                                                    onClick={() => setViewingProduct(p)}
                                                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                    title={t('products.tooltipViewDetails')}
                                                >
                                                    <Eye size={15} />
                                                </button>
                                                <button
                                                    onClick={() => openEditModal(p)}
                                                    className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                                    title={t('products.editProductModalTitle')}
                                                >
                                                    <Edit2 size={15} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(p.id)}
                                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                    title="Xóa"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr>
                                    <td colSpan={9} className="py-12 text-center text-slate-400 font-medium text-xs">
                                        {t('products.noProductsFound')}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="p-3.5 border-t border-slate-100 bg-slate-50/40">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>

            {/* Redesigned Professional Create / Edit Product Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                            <Package size={18} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span>{editingProduct ? 'Chỉnh Sửa Mặt Hàng' : 'Thêm Mới Mặt Hàng & Thiết Bị'}</span>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                    WMS Pro
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-500 font-normal mt-0.5 m-0">
                                Khai báo định danh, phân loại, giá bán và chính sách bảo hành điện tử chính xác
                            </p>
                        </div>
                    </div>
                }
                maxWidth="max-w-5xl xl:max-w-6xl"
                footer={
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                            * Các trường có dấu sao đỏ là bắt buộc
                        </span>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setIsModalOpen(false)}
                                className="text-xs px-4 py-2 font-semibold"
                            >
                                {t('products.btnCancel')}
                            </Button>
                            <Button
                                type="submit"
                                form="productForm"
                                disabled={isSaving}
                                className="text-xs font-bold px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5"
                            >
                                {isSaving ? (
                                    <>
                                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin mr-1" />
                                        {t('products.btnSaving')}
                                    </>
                                ) : (
                                    <>
                                        <Check size={15} />
                                        {editingProduct ? 'Cập Nhật Mặt Hàng' : 'Lưu Thông Tin Mặt Hàng'}
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                }
            >
                        {/* Modal Body Form */}
                        <form id="productForm" onSubmit={handleSubmit} className="space-y-4">
                            
                            {/* Section 1: Item Type Selector Cards */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                        1. Loại mặt hàng &amp; phương thức quản lý <span className="text-rose-500">*</span>
                                    </label>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setType('PRODUCT')}
                                        className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                                            type === 'PRODUCT'
                                                ? 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500/30 shadow-2xs'
                                                : 'bg-white border-slate-200 hover:border-slate-300'
                                        }`}
                                    >
                                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${type === 'PRODUCT' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-500'}`}>
                                            <Boxes size={18} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-900">Sản phẩm vật lý</span>
                                                {type === 'PRODUCT' && (
                                                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                                        <Check size={11} strokeWidth={3} />
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug m-0">
                                                Quản lý tồn kho thực tế, hỗ trợ gắn Serial/IMEI và bảo hành điện tử
                                            </p>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setType('SERVICE')}
                                        className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                                            type === 'SERVICE'
                                                ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/30 shadow-2xs'
                                                : 'bg-white border-slate-200 hover:border-slate-300'
                                        }`}
                                    >
                                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${type === 'SERVICE' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-500'}`}>
                                            <Wrench size={18} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-900">Dịch vụ / Bản quyền</span>
                                                {type === 'SERVICE' && (
                                                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                                                        <Check size={11} strokeWidth={3} />
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug m-0">
                                                Dịch vụ kỹ thuật, giải pháp số hoặc gói cước không lưu kho vật lý
                                            </p>
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {/* Section 2: Identification & Classification */}
                            <div className="p-4 sm:p-5 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-4">
                                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/70">
                                    <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                        2. Thông Tin Định Danh &amp; Phân Loại
                                    </h3>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                    <div className="sm:col-span-4">
                                        <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            Mã SKU <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={15} />
                                            <input
                                                type="text"
                                                value={sku}
                                                onChange={(e) => setSku(e.target.value.toUpperCase())}
                                                required
                                                placeholder="VD: YEA-T30, SP001"
                                                className="w-full h-10 pl-9 pr-3.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold tracking-wider uppercase text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                            />
                                        </div>
                                    </div>

                                    <div className="sm:col-span-8">
                                        <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            Tên Mặt Hàng / Sản Phẩm <span className="text-rose-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            required
                                            placeholder="Nhập tên chi tiết (VD: Điện thoại Yealink T30P, Windows 11 Pro)..."
                                            className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                        />
                                    </div>
                                </div>

                                {similarProductWarnings.length > 0 && (
                                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300/90 space-y-1.5">
                                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                                            <span>Phát hiện {similarProductWarnings.length} sản phẩm tương tự đã có trong danh mục (tránh tạo trùng):</span>
                                        </div>
                                        <div className="space-y-1">
                                            {similarProductWarnings.map((w) => (
                                                <div
                                                    key={w.product.id}
                                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-amber-200/80 text-[11px]"
                                                >
                                                    <div className="min-w-0 truncate">
                                                        <span className="font-mono font-bold text-slate-600 mr-1.5">
                                                            [{w.product.sku}]
                                                        </span>
                                                        <span className="font-semibold text-slate-900">{w.product.name}</span>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                                        {w.reason}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                                    <div className="sm:col-span-6">
                                        <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            Nhóm Sản Phẩm
                                        </label>
                                        <select
                                            value={groupId}
                                            onChange={(e) => setGroupId(e.target.value)}
                                            className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all cursor-pointer"
                                        >
                                            <option value="">-- Không chọn nhóm (Mặc định) --</option>
                                            {productGroups.map(g => (
                                                <option key={g.id} value={g.id}>{g.name}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="sm:col-span-6">
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                                Đơn Vị Tính <span className="text-rose-500">*</span>
                                            </label>
                                            <Link
                                                href="/inventory/units"
                                                target="_blank"
                                                className="text-[11px] text-emerald-600 hover:text-emerald-700 hover:underline inline-flex items-center gap-1 font-semibold"
                                                title="Mở trang Quản lý đơn vị tính"
                                            >
                                                <Settings2 className="w-3 h-3" />
                                                <span>Quản lý ĐVT</span>
                                            </Link>
                                        </div>
                                        <div className="space-y-2">
                                            <input
                                                type="text"
                                                list="units-datalist"
                                                value={unit}
                                                onChange={(e) => setUnit(e.target.value)}
                                                placeholder="Chọn hoặc gõ ĐVT (VD: Cái, Bộ, Chiếc, Gói...)"
                                                required
                                                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                            />
                                            <datalist id="units-datalist">
                                                {availableUnits.map(u => (
                                                    <option key={u.id || u.name} value={u.name} />
                                                ))}
                                            </datalist>

                                            {/* Gợi ý ĐVT thông dụng */}
                                            {availableUnits.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 items-center">
                                                    <span className="text-[10px] text-slate-400 font-medium">Chọn nhanh:</span>
                                                    {availableUnits.slice(0, 7).map(u => {
                                                        const isSelectedUnit = unit.trim().toLowerCase() === u.name.toLowerCase();
                                                        return (
                                                            <button
                                                                key={u.id || u.name}
                                                                type="button"
                                                                onClick={() => setUnit(u.name)}
                                                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                                                                    isSelectedUnit
                                                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                                                        : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                                                                }`}
                                                            >
                                                                {u.name}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Section 3: Pricing & VAT Tax */}
                            <div className="p-4 sm:p-5 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-4">
                                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/70">
                                    <DollarSign className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                        3. Chính Sách Giá Cả &amp; Thuế GTGT
                                    </h3>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                                    {canViewImportPrice ? (
                                        <div>
                                            <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                                {t('products.formImportPriceLabel').replace(/\*+$/, '').trim()}
                                            </label>
                                            <div className="relative">
                                                <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    value={importPrice}
                                                    onChange={(e) => setImportPrice(e.target.value)}
                                                    placeholder="0"
                                                    className="w-full h-10 pl-3.5 pr-11 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                                />
                                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                                                    VNĐ
                                                </span>
                                            </div>
                                            {parseCleanNumber(importPrice) > 0 && (
                                                <span className="text-[11px] text-slate-500 font-mono mt-1 block">
                                                    ≈ {formatMoney(parseCleanNumber(importPrice))}
                                                </span>
                                            )}
                                        </div>
                                    ) : <div />}

                                    <div>
                                        <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            {t('products.formSalePriceLabel').replace(/\*+$/, '').trim()} <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={salePrice}
                                                onChange={(e) => setSalePrice(e.target.value)}
                                                placeholder="0"
                                                required
                                                className="w-full h-10 pl-3.5 pr-11 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-emerald-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                                                VNĐ
                                            </span>
                                        </div>
                                        {parseCleanNumber(salePrice) > 0 && (
                                            <span className="text-[11px] text-emerald-600 font-mono font-bold mt-1 block">
                                                ≈ {formatMoney(parseCleanNumber(salePrice))}
                                            </span>
                                        )}
                                    </div>

                                    <div>
                                        <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            {t('products.formTaxLabel').replace(/\*+$/, '').trim()}
                                        </label>
                                        <select
                                            value={taxRate}
                                            onChange={(e) => setTaxRate(e.target.value)}
                                            className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all cursor-pointer"
                                        >
                                            <option value="-1">KCT (Không chịu thuế)</option>
                                            <option value="0">0% (Thuế suất 0%)</option>
                                            <option value="5">5% (Thuế suất 5%)</option>
                                            <option value="8">8% (Thuế suất 8%)</option>
                                            <option value="10">10% (Thuế suất 10%)</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Section 4: Electronic Warranty Period (Khung thời gian bảo hành) */}
                            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200/90 space-y-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-200/60">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                                            <ShieldCheck size={17} />
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-950 flex items-center gap-1 m-0">
                                                4. Khung Thời Gian Bảo Hành Điện Tử (Serial / IMEI) <span className="text-rose-500">*</span>
                                            </h3>
                                            <p className="text-[11px] text-emerald-700 font-medium m-0 mt-0.5">
                                                Quy định thời hạn bảo hành tự động kích hoạt khi xuất bán hàng cho khách
                                            </p>
                                        </div>
                                    </div>

                                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300/80 shrink-0">
                                        {effectiveWarrantyMonths === 0 ? 'Không bảo hành (KBH)' : `${effectiveWarrantyMonths} Tháng Bảo Hành`}
                                    </span>
                                </div>

                                {/* Preset Pill Buttons */}
                                <div className="space-y-2.5">
                                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2">
                                        {WARRANTY_OPTIONS.map((opt) => {
                                            const isSelected = opt.months === -1
                                                ? isCustomWarranty
                                                : (!isCustomWarranty && warrantyMonths === opt.months);

                                            return (
                                                <button
                                                    key={opt.label}
                                                    type="button"
                                                    onClick={() => handleSelectWarrantyOption(opt)}
                                                    className={`py-2 px-1.5 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center border ${
                                                        isSelected
                                                            ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-sm'
                                                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-semibold'
                                                    }`}
                                                >
                                                    <span className="text-xs leading-tight">{opt.label}</span>
                                                    <span className={`text-[9px] mt-0.5 leading-tight ${isSelected ? 'text-emerald-100' : 'text-slate-400'}`}>
                                                        {opt.desc}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Custom Warranty Input Block */}
                                    {isCustomWarranty && (
                                        <div className="p-3 bg-white rounded-xl border border-emerald-300 flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
                                            <div className="flex items-center gap-2">
                                                <Calendar className="w-4 h-4 text-emerald-600" />
                                                <span className="text-xs font-bold text-slate-800">Nhập số tháng bảo hành tùy chỉnh:</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="120"
                                                    value={customWarrantyInput}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setCustomWarrantyInput(val);
                                                        setWarrantyMonths(Math.max(0, parseInt(val) || 0));
                                                    }}
                                                    className="w-24 h-9 px-3 text-center text-sm font-extrabold font-mono text-emerald-800 bg-white border border-emerald-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                                                    placeholder="Số tháng"
                                                    required
                                                />
                                                <span className="text-xs font-bold text-slate-700">Tháng</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Live Explanation Preview Card */}
                                    <div className="px-3.5 py-2.5 rounded-xl bg-white/80 border border-emerald-200/70 text-[11px] text-slate-700 leading-relaxed">
                                        {effectiveWarrantyMonths === 0 ? (
                                            <div className="flex items-start gap-2 text-slate-600">
                                                <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                                <span>
                                                    <strong>Mặt hàng KBH (Không bảo hành):</strong> Khi xuất bán hoặc quét Serial/IMEI, hệ thống sẽ không tính thời hạn bảo hành.
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="flex items-start gap-2 text-emerald-900">
                                                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                                <span>
                                                    <strong>Bảo hành chính hãng {effectiveWarrantyMonths} tháng:</strong> Tự động kích hoạt bảo hành điện tử từ <strong>ngày xuất hóa đơn</strong> và tính chính xác ngày hết hạn sau {effectiveWarrantyMonths} tháng.
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Section 5 & 6: Inventory & Specifications (Balanced 2-Column Grid) */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                                {/* Left Column: Inventory & Internal Notes */}
                                <div className="p-4 sm:p-5 bg-slate-50/70 rounded-2xl border border-slate-200/80 flex flex-col justify-between gap-4">
                                    {type === 'PRODUCT' ? (
                                        <div className="space-y-2.5">
                                            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                                <Package className="w-4 h-4 text-emerald-600 shrink-0" />
                                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                                    5. Quản Lý Tồn Kho &amp; Định Mức
                                                </h3>
                                            </div>
                                            <div>
                                                <label className="block mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                                    {t('products.formMinStockLabel').replace(/\*+$/, '').trim()} <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="number"
                                                    value={minStockLevel}
                                                    onChange={(e) => setMinStockLevel(e.target.value)}
                                                    min="0"
                                                    required
                                                    className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                                />
                                                <p className="text-[11px] text-slate-500 mt-1.5 m-0">
                                                    {t('products.formMinStockHint')}
                                                </p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200/80 text-xs text-blue-800 flex items-start gap-2.5">
                                            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                            <div>
                                                <strong className="font-bold">Mặt hàng Dịch vụ / Bản quyền</strong>
                                                <p className="mt-0.5 text-[11px] text-blue-700 leading-relaxed m-0">
                                                    Không cần quản lý số lượng tồn kho vật lý. Hệ thống cho phép xuất hóa đơn linh hoạt theo nhu cầu.
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            <Tag className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>{t('products.formNotesLabel')}</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                            placeholder="Ghi chú nội bộ dành riêng cho nhân viên kỹ thuật hoặc kho..."
                                            className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                                        />
                                    </div>
                                </div>

                                {/* Right Column: Detailed Specifications */}
                                <div className="p-4 sm:p-5 bg-slate-50/70 rounded-2xl border border-slate-200/80 flex flex-col gap-2.5">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                        <Edit className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 m-0">
                                            6. {t('products.formDescLabel')} &amp; Thông Số Kỹ Thuật
                                        </h3>
                                    </div>
                                    <textarea
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="w-full flex-1 p-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 min-h-[132px] leading-relaxed resize-y transition-all"
                                        placeholder="Nhập thông số kỹ thuật, cấu hình, tiêu chuẩn xuất xưởng hoặc mô tả chi tiết sản phẩm..."
                                    />
                                    <p className="text-[11px] text-slate-500 m-0">
                                        Thông số kỹ thuật sẽ hiển thị trong chi tiết sản phẩm và báo giá / chứng từ liên quan.
                                    </p>
                                </div>
                            </div>

                        </form>
            </Modal>

            {/* View Product Detail Modal */}
            <Modal
                isOpen={!!viewingProduct}
                onClose={() => setViewingProduct(null)}
                title={
                    viewingProduct && (
                        <div>
                            <div>{viewingProduct.name}</div>
                            <span className="text-[11px] text-slate-400 font-mono font-semibold">{t('products.viewSku')}: {viewingProduct.sku}</span>
                        </div>
                    )
                }
                maxWidth="max-w-4xl"
                footer={
                    viewingProduct && (
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="secondary" onClick={() => setViewingProduct(null)} className="text-xs">{t('products.btnClose')}</Button>
                            <Button
                                type="button"
                                onClick={() => openEditModal(viewingProduct)}
                                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                <Edit size={14} /> {t('products.btnEdit')}
                            </Button>
                        </div>
                    )
                }
            >
                        {viewingProduct && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2.5 text-xs">
                                    <h3 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-2">{t('products.viewGeneralInfo')}</h3>
                                    <div className="flex justify-between"><span className="text-slate-400">{t('products.viewTypeLabel')}:</span><span className="font-semibold">{(viewingProduct.type || '').toUpperCase() === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}</span></div>
                                    <div className="flex justify-between"><span className="text-slate-400">{t('products.viewGroupLabel')}:</span><span className="font-semibold">{viewingProduct.group?.name || '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-slate-400">{t('products.viewUnitLabel')}:</span><span className="font-semibold">{viewingProduct.unit || 'Cái'}</span></div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">Bảo hành điện tử:</span>
                                        <span className="font-bold text-emerald-700">
                                            {viewingProduct.warrantyMonths === 0 ? 'Không áp dụng (KBH)' : `${viewingProduct.warrantyMonths || 12} tháng`}
                                        </span>
                                    </div>
                                    <div className="flex justify-between"><span className="text-slate-400">{t('products.viewTaxLabel')}:</span><TaxBadge rate={viewingProduct.taxRate} /></div>
                                    {(viewingProduct.type || '').toUpperCase() !== 'SERVICE' && (
                                        <div className="flex justify-between"><span className="text-slate-400">{t('products.viewMinStockLabel')}:</span><span className="font-bold text-rose-600 font-mono">{viewingProduct.minStockLevel || 0}</span></div>
                                    )}
                                </div>

                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2.5 text-xs">
                                    <h3 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-2">{t('products.viewPricing')}</h3>
                                    {canViewImportPrice && (
                                        <div className="flex justify-between"><span className="text-slate-400">{t('products.viewImportPriceLabel')}:</span><span className="font-bold font-mono text-slate-700">{formatMoney(viewingProduct.importPrice)}</span></div>
                                    )}
                                    <div className="flex justify-between"><span className="text-slate-400">{t('products.viewSalePriceLabel')}:</span><span className="font-extrabold font-mono text-emerald-700">{formatMoney(viewingProduct.salePrice)}</span></div>
                                </div>
                            </div>

                            {viewingProduct.type === 'PRODUCT' && viewingProduct.inventories && viewingProduct.inventories.length > 0 && (
                                <div>
                                    <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-2">{t('products.viewActualStock')} ({viewingProduct.inventories.reduce((acc: number, inv: any) => acc + inv.quantity, 0)} {viewingProduct.unit})</h3>
                                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                                        <table className="w-full text-xs">
                                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[11px]">
                                                <tr>
                                                    <th className="p-2.5 text-left">{t('products.viewColWarehouse')}</th>
                                                    <th className="p-2.5 text-right">{t('products.viewColQuantity')}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {viewingProduct.inventories.map((inv: any) => (
                                                    <tr key={inv.id}>
                                                        <td className="p-2.5">{inv.warehouse.name}</td>
                                                        <td className="p-2.5 text-right font-bold font-mono text-slate-900">{inv.quantity}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {viewingProduct.description && (
                                <div>
                                    <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider mb-1">{t('products.viewDescriptionLabel')}</h3>
                                    <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 whitespace-pre-wrap">{viewingProduct.description}</p>
                                </div>
                            )}
                        </div>
                        )}
            </Modal>

            {/* Manage Groups Modal */}
            <Modal
                isOpen={isGroupModalOpen}
                onClose={() => setIsGroupModalOpen(false)}
                title={t('products.groupModalTitle')}
                maxWidth="max-w-lg"
            >
                        <div className="space-y-4">
                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[11px]">
                                        <tr>
                                            <th className="p-2.5 text-left">{t('products.groupColName')}</th>
                                            <th className="p-2.5 text-left">{t('products.groupColDesc')}</th>
                                            <th className="p-2.5 w-[70px]"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {productGroups.map(g => (
                                            <tr key={g.id}>
                                                <td className="p-2.5 font-semibold text-slate-900">{g.name}</td>
                                                <td className="p-2.5 text-slate-500">{g.description || '-'}</td>
                                                <td className="p-2.5 text-right">
                                                    <div className="flex gap-1 justify-end">
                                                        <button onClick={() => { setEditingGroup(g); setGroupName(g.name); setGroupDesc(g.description || ''); }} className="p-1 text-slate-400 hover:text-emerald-600"><Edit size={14} /></button>
                                                        <button onClick={() => handleDeleteGroup(g.id)} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {productGroups.length === 0 && (
                                            <tr>
                                                <td colSpan={3} className="p-4 text-center text-slate-400">{t('products.groupNoGroups')}</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <form onSubmit={handleGroupSubmit} className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-3">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                    {editingGroup ? t('products.groupFormTitleEdit') : t('products.groupFormTitleAdd')}
                                </h3>
                                <div>
                                    <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} required placeholder={t('products.groupFormNamePlaceholder')} className="h-9 text-xs" />
                                </div>
                                <div>
                                    <Input value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder={t('products.groupFormDescPlaceholder')} className="h-9 text-xs" />
                                </div>
                                <div className="flex gap-2 justify-end">
                                    {editingGroup && (
                                        <Button type="button" variant="secondary" onClick={() => { setEditingGroup(null); setGroupName(''); setGroupDesc(''); }} className="text-xs">{t('products.groupFormBtnCancel')}</Button>
                                    )}
                                    <Button type="submit" disabled={isSavingGroup} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                                        {isSavingGroup ? t('products.groupFormBtnSaving') : (editingGroup ? t('products.groupFormBtnSave') : t('products.groupFormBtnAdd'))}
                                    </Button>
                                </div>
                            </form>
                        </div>
            </Modal>

            <ProductDedupeModal
                isOpen={isDedupeModalOpen}
                onClose={() => setIsDedupeModalOpen(false)}
                products={initialProducts}
                productGroups={productGroups}
                initialSelectedIds={dedupeInitialIds}
                onMerged={() => {
                    setSelectedMergeIds([]);
                    router.refresh();
                }}
            />

            <ProductImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                existingProducts={initialProducts}
                canViewImportPrice={canViewImportPrice}
                onImportSuccess={() => {
                    router.refresh();
                }}
            />
        </div>
    );
}
