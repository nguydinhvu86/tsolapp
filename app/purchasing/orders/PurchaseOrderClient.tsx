'use client';

import { toast } from '@/app/components/providers/ToastProvider';
import { formatMoney, formatDate, formatTaxRate, calcPreTaxPrice, calcTaxAmount, getLocalDateString, normalizeVi } from '@/lib/utils/formatters';
import { TaxRateSelect, TaxBadge } from '@/app/components/ui/TaxRateSelect';

import React, { useState } from 'react';
import { Plus, Search, Eye, Trash2, Calendar, FileText, FileSearch, ShoppingCart, ArrowUpDown, Edit2, X, GripVertical, ChevronUp, ChevronDown, BarChart3, CheckCircle2, TrendingUp, Building2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createPurchaseOrder, deletePurchaseOrder, updatePurchaseOrder } from '@/app/purchasing/actions';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Modal } from '@/app/components/ui/Modal';
import { PurchaseOrderQuickViewDrawer } from './PurchaseOrderQuickViewDrawer';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend } from 'recharts';

export function PurchaseOrderClient({ initialOrders, suppliers, products }: { initialOrders: any[], suppliers: any[], products: any[] }) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const [orders, setOrders] = useState(initialOrders);
    const [searchQuery, setSearchQuery] = useState('');

    // Sort logic
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'date', direction: 'desc' });

    const supplierFilterOptions = [{ value: '', label: t('purchaseOrders.allSuppliers') || 'Tất cả NCC' }, ...(suppliers || []).map((s: any) => ({ value: s.id, label: s.name || '' }))];
    const supplierFormOptions = [{ value: '', label: t('purchaseOrders.selectSupplier') || 'Chọn Nhà Cung Cấp' }, ...(suppliers || []).map((s: any) => ({ value: s.id, label: `${s.name || ''}${s.code ? ' - ' + s.code : ''}` }))];
    const productOptions = [{ value: '', label: 'Lựa chọn...' }, { value: 'EXTERNAL', label: '+ Nhập Sản Phẩm tùy chỉnh ngoài hệ thống...' }, ...(products || []).map((p: any) => ({ value: p.id, label: (p.sku || p.code) ? `[${p.sku || p.code}] ${p.name || ''}` : (p.name || '') }))];

    // Modals
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [quickViewOrder, setQuickViewOrder] = useState<any | null>(null);

    // Filters
    const [filterDateFrom, setFilterDateFrom] = useState('');
    const [filterDateTo, setFilterDateTo] = useState('');
    const [filterSupplierId, setFilterSupplierId] = useState('');
    const [isChartCollapsed, setIsChartCollapsed] = useState(false);
    const [formData, setFormData] = useState({
        supplierId: '',
        date: getLocalDateString(new Date()),
        notes: '',
        status: 'DRAFT',
    });

    // Order Items Form State
    const [orderItems, setOrderItems] = useState<Array<{ productId: string, productName?: string, quantity: number, unitPrice: number, taxRate: number, description?: string, unit?: string, customName?: string, saveToInventory?: boolean }>>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Item Sub-Form Buffer States
    const [selectedProduct, setSelectedProduct] = useState('');
    const [qty, setQty] = useState(1);
    const [price, setPrice] = useState(0);
    const [isCustomProduct, setIsCustomProduct] = useState(false);
    const [saveToInventory, setSaveToInventory] = useState(true);
    const [customName, setCustomName] = useState('');
    const [customUnit, setCustomUnit] = useState('Cái');
    const [customTaxRate, setCustomTaxRate] = useState(0);
    const [customDescription, setCustomDescription] = useState('');
    const [useInventoryDescription, setUseInventoryDescription] = useState(true);
    const [isPriceInclusiveVat, setIsPriceInclusiveVat] = useState(false);

    const searchParams = useSearchParams();
    const hasOpenedFromUrl = React.useRef(false);

    React.useEffect(() => {
        if (hasOpenedFromUrl.current) return;

        const supplierId = searchParams.get('supplierId');
        const action = searchParams.get('action');
        if (supplierId) {
            setFormData(prev => ({ ...prev, supplierId }));
            setIsCreateModalOpen(true);
            hasOpenedFromUrl.current = true;
        } else if (action === 'new') {
            setIsCreateModalOpen(true);
            hasOpenedFromUrl.current = true;
        }
    }, [searchParams]);

    const filteredOrders = orders.filter(o => {
        const kw = normalizeVi(searchQuery);
        const matchesSearch = !kw || normalizeVi(o.code).includes(kw) || normalizeVi(o.supplier?.name).includes(kw);

        const matchesSupplier = filterSupplierId ? o.supplierId === filterSupplierId : true;

        let matchesDate = true;
        if (filterDateFrom || filterDateTo) {
            const orderDate = new Date(o.date).getTime();
            if (filterDateFrom) {
                const from = new Date(`${filterDateFrom}T00:00:00`).getTime();
                if (orderDate < from) matchesDate = false;
            }
            if (filterDateTo) {
                const to = new Date(`${filterDateTo}T23:59:59.999`).getTime();
                if (orderDate > to) matchesDate = false;
            }
        }

        return matchesSearch && matchesSupplier && matchesDate;
    });

    const sortedOrders = React.useMemo(() => {
        let sortableItems = [...filteredOrders];
        if (sortConfig !== null) {
            sortableItems.sort((a, b) => {
                let aVal = a[sortConfig.key];
                let bVal = b[sortConfig.key];

                // Special case for nested supplier name
                if (sortConfig.key === 'supplier.name') {
                    aVal = a.supplier?.name || '';
                    bVal = b.supplier?.name || '';
                }

                if (aVal === null || aVal === undefined) aVal = '';
                if (bVal === null || bVal === undefined) bVal = '';

                if (aVal < bVal) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aVal > bVal) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [filteredOrders, sortConfig]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const { paginatedItems, paginationProps } = usePagination(sortedOrders, 15);

    const formatMoney = (amount: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(Math.round(amount || 0));
    };


    const handleOpenCreate = () => {
        setFormData({ supplierId: '', date: new Date().toISOString().substring(0, 10), notes: '', status: 'DRAFT', id: undefined } as any);
        setOrderItems([]);

        // Reset sub-form
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
        setSaveToInventory(true);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);

        setIsCreateModalOpen(true);
    };

    const handleEdit = (order: any) => {
        setFormData({
            id: order.id,
            code: order.code,
            supplierId: order.supplierId,
            date: order.date ? new Date(order.date).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10),
            notes: order.notes || '',
            status: order.status || 'DRAFT',
        } as any);
        setOrderItems(order.items?.map((i: any) => ({
            productId: i.productId || 'EXTERNAL',
            productName: i.product?.name || i.productName || '',
            customName: i.productName || '',
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate || 0,
            unit: i.unit || i.product?.unit || 'Cái',
            description: i.description || i.notes || '',
            saveToInventory: i.saveToInventory !== false
        })) || []);

        // Reset sub-form
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
        setSaveToInventory(true);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);

        setIsCreateModalOpen(true);
    };

    const handleProductSelect = (productId: string) => {
        setIsCustomProduct(false);
        setSelectedProduct(productId);
        const product = products.find((p: any) => p.id === productId);
        if (product) {
            setPrice(product.importPrice || 0);
            setCustomUnit(product.unit || 'Cái');
            setCustomTaxRate(product.taxRate || 0);
            if (useInventoryDescription) {
                setCustomDescription(product.description || '');
            }
        }
    };

    const handleDescSourceChange = (useInventory: boolean) => {
        setUseInventoryDescription(useInventory);
        if (useInventory && selectedProduct && !isCustomProduct) {
            const product = products.find((p: any) => p.id === selectedProduct);
            setCustomDescription(product?.description || '');
        } else if (!useInventory) {
            setCustomDescription('');
        }
    };

    const handleAddItem = () => {
        if (!isCustomProduct && !selectedProduct) {
            toast.info(t('purchaseOrders.pleaseSelectProduct'));
            return;
        }
        if (isCustomProduct && !customName.trim()) {
            toast.info(t('purchaseOrders.pleaseEnterCustomName'));
            return;
        }
        if (qty <= 0) {
            toast.info(t('purchaseOrders.qtyMustBeGreaterThanZero'));
            return;
        }

        let taxRate = customTaxRate !== undefined ? customTaxRate : 0;
        let pId = 'EXTERNAL';
        let pName = customName;
        let pUnit = customUnit;

        if (!isCustomProduct) {
            const product = products.find((p: any) => p.id === selectedProduct);
            pId = selectedProduct;
            pName = product?.name || '';
            pUnit = product?.unit || 'Cái';
        }

        const effectiveUnitPrice = isPriceInclusiveVat ? calcPreTaxPrice(price, taxRate) : price;

        let newItem: any = {
            quantity: qty,
            unitPrice: effectiveUnitPrice,
            description: customDescription,
            taxRate: taxRate,
            productName: pName,
            customName: pName,
            productId: pId,
            unit: pUnit,
            saveToInventory: isCustomProduct ? saveToInventory : true
        };

        setOrderItems(prev => [...prev, newItem]);

        // Reset the form
        setSelectedProduct('');
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setSaveToInventory(true);
        setQty(1);
        setPrice(0);
        setIsPriceInclusiveVat(false);
    };

    const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
    const [dragOverItemIndex, setDragOverItemIndex] = useState<number | null>(null);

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

        const newItems = [...orderItems];
        const [movedItem] = newItems.splice(draggedItemIndex, 1);
        newItems.splice(targetIndex, 0, movedItem);

        setOrderItems(newItems);
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const handleItemDragEnd = () => {
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const moveItem = (index: number, direction: 'up' | 'down') => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= orderItems.length) return;
        const newItems = [...orderItems];
        const [movedItem] = newItems.splice(index, 1);
        newItems.splice(targetIndex, 0, movedItem);
        setOrderItems(newItems);
    };

    const handleRemoveItem = (index: number) => {
        setOrderItems(orderItems.filter((_, i) => i !== index));
    };

    const handleEditItem = (index: number) => {
        const item = orderItems[index];
        if (item.productId && item.productId !== 'EXTERNAL') {
            setIsCustomProduct(false);
            setSelectedProduct(item.productId);
            setCustomName('');
            setCustomUnit('Cái');
            setCustomTaxRate(item.taxRate || 0);
            setSaveToInventory(true);

            const prod = products.find((p: any) => p.id === item.productId);
            if (prod && item.description === (prod.description || '')) {
                setUseInventoryDescription(true);
            } else {
                setUseInventoryDescription(false);
            }
            setCustomDescription(item.description || '');
        } else {
            setIsCustomProduct(true);
            setSelectedProduct('');
            setCustomName(item.customName || item.productName || '');
            setCustomUnit(item.unit || '');
            setCustomTaxRate(item.taxRate || 0);
            setSaveToInventory(item.saveToInventory !== false);
            setUseInventoryDescription(false);
            setCustomDescription(item.description || '');
        }
        setPrice(item.unitPrice);
        setQty(item.quantity);

        handleRemoveItem(index);
    };

    const calculateSubTotal = () => {
        return orderItems.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
    };

    const calculateTax = () => {
        return orderItems.reduce((sum, item) => sum + calcTaxAmount(item.quantity * item.unitPrice, item.taxRate), 0);
    };

    const calculateTotal = () => {
        return calculateSubTotal() + calculateTax();
    };

    const handleDelete = async (id: string, code: string) => {
        const ok = await confirm({
            title: 'Xác nhận xóa đơn mua hàng',
            message: t('purchaseOrders.deleteConfirm').replace('{{code}}', code),
            confirmText: 'Xóa',
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (ok) {
            try {
                await deletePurchaseOrder(id);
                setOrders(orders.filter(o => o.id !== id));
            } catch (error: any) {
                toast.error(error.message || t('purchaseOrders.deleteFailed'));
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.supplierId) {
            toast.info(t('purchaseOrders.pleaseSelectSupplier'));
            return;
        }

        if (orderItems.length === 0) {
            toast.info(t('purchaseOrders.pleaseAddItems'));
            return;
        }

        for (let i = 0; i < orderItems.length; i++) {
            if (orderItems[i].productId === 'EXTERNAL' && !orderItems[i].productName?.trim()) {
                toast.info(t('purchaseOrders.pleaseEnterProductName').replace('{{line}}', (i + 1).toString()));
                return;
            }
            if (!orderItems[i].productId || orderItems[i].quantity <= 0) {
                toast.info(t('purchaseOrders.invalidProduct').replace('{{line}}', (i + 1).toString()));
                return;
            }
        }

        setIsSubmitting(true);
        try {
            const submitData = {
                ...formData,
                subTotal: calculateSubTotal(),
                taxAmount: calculateTax(),
                totalAmount: calculateTotal(),
                items: orderItems
            };

            let created;
            if ((formData as any).id) {
                created = await updatePurchaseOrder((formData as any).id, submitData);
            } else {
                created = await createPurchaseOrder(submitData);
            }

            // Re-fetch or manually construct the new object for UI
            const supplier = suppliers.find(s => s.id === formData.supplierId);
            const newOrderUi = {
                ...created,
                supplier: supplier,
                _count: { items: orderItems.length }
            };

            setOrders([newOrderUi, ...orders]);
            setIsCreateModalOpen(false);
        } catch (error) {
            console.error(error);
            toast.error(t('purchaseOrders.createFailed'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'DRAFT': return <span className="px-2 py-1 rounded bg-gray-100 text-gray-700 text-xs font-medium">{t('purchaseOrders.statusDraft')}</span>;
            case 'SENT': return <span className="px-2 py-1 rounded bg-blue-100 text-blue-700 text-xs font-medium">{t('purchaseOrders.statusSent')}</span>;
            case 'PARTIAL_RECEIVED': return <span className="px-2 py-1 rounded bg-amber-100 text-amber-700 text-xs font-medium">{t('purchaseOrders.statusPartial')}</span>;
            case 'COMPLETED': return <span className="px-2 py-1 rounded bg-green-100 text-green-700 text-xs font-medium">{t('purchaseOrders.statusCompleted')}</span>;
            case 'CANCELLED': return <span className="px-2 py-1 rounded bg-red-100 text-red-700 text-xs font-medium">{t('purchaseOrders.statusCancelled')}</span>;
            default: return <span className="px-2 py-1 rounded bg-gray-100 text-gray-700 text-xs font-medium">{status}</span>;
        }
    };

    const stats = React.useMemo(() => {
        let total = orders.length;
        let totalAmount = 0;
        let draftCount = 0;
        let completedCount = 0;
        let sentCount = 0;
        let partialCount = 0;
        let cancelledCount = 0;

        orders.forEach(o => {
            totalAmount += (o.totalAmount || 0);
            if (o.status === 'DRAFT') draftCount++;
            else if (o.status === 'SENT') sentCount++;
            else if (o.status === 'PARTIAL_RECEIVED') partialCount++;
            else if (o.status === 'COMPLETED') completedCount++;
            else if (o.status === 'CANCELLED') cancelledCount++;
        });

        const statusChartData = [
            { name: 'Dự Thảo (Draft)', count: draftCount, color: '#f59e0b' },
            { name: 'Đã Gửi NCC', count: sentCount, color: '#3b82f6' },
            { name: 'Nhận 1 Phần', count: partialCount, color: '#06b6d4' },
            { name: 'Hoàn Thành', count: completedCount, color: '#10b981' },
            { name: 'Đã Hủy', count: cancelledCount, color: '#ef4444' }
        ].filter(d => d.count > 0);

        const supplierMap: Record<string, { name: string; amount: number; count: number }> = {};
        orders.forEach((o: any) => {
            if (o.status !== 'CANCELLED') {
                const sName = o.supplier?.name || 'NCC khác';
                if (!supplierMap[sName]) {
                    supplierMap[sName] = { name: sName, amount: 0, count: 0 };
                }
                supplierMap[sName].amount += (o.totalAmount || 0);
                supplierMap[sName].count++;
            }
        });

        const topSuppliers = Object.values(supplierMap)
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        const validCount = total - cancelledCount;
        const completionRate = validCount > 0 ? Math.round((completedCount / validCount) * 100) : 0;

        return { 
            total, 
            totalAmount, 
            draftCount, 
            completedCount,
            statusChartData,
            topSuppliers,
            completionRate
        };
    }, [orders]);

    return (
        <div className="space-y-5">
            <PageHeader
                badge="MUA HÀNG &amp; NHÀ CUNG CẤP"
                tagline="Quản lý đặt hàng &amp; đối tác cung ứng"
                title={t('purchaseOrders.title')}
                count={stats.total}
                actions={
                    <button
                        onClick={handleOpenCreate}
                        className="btn btn-primary shadow-sm flex items-center gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg"
                    >
                        <Plus size={16} className="stroke-[2.5]" />
                        <span>{t('purchaseOrders.createOrder')}</span>
                    </button>
                }
            />

            {/* Stats Cards (Co - Giãn Responsive chuẩn trên mọi thiết bị) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
                <div className="stat-card stat-card-emerald">
                    <div className="stat-title text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{t('purchaseOrders.totalOrders')}</div>
                    <div className="stat-value text-2xl font-black text-slate-900">{stats.total}</div>
                    <div className="text-xs text-slate-400 mt-1 font-medium">{t('purchaseOrders.title')}</div>
                </div>

                <div className="stat-card stat-card-blue">
                    <div className="stat-title text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{t('purchaseOrders.totalAmount')}</div>
                    <div className="stat-value text-2xl font-black text-emerald-600">{formatMoney(stats.totalAmount)}</div>
                    <div className="text-xs text-slate-400 mt-1 font-medium">Tổng giá trị đơn đặt</div>
                </div>

                <div className="stat-card stat-card-amber">
                    <div className="stat-title text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{t('purchaseOrders.statusDraft')}</div>
                    <div className="stat-value text-2xl font-black text-amber-600">{stats.draftCount}</div>
                    <div className="text-xs text-slate-400 mt-1 font-medium">Đơn hàng nháp</div>
                </div>

                <div className="stat-card stat-card-green">
                    <div className="stat-title text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{t('purchaseOrders.statusCompleted')}</div>
                    <div className="stat-value text-2xl font-black text-emerald-700">{stats.completedCount}</div>
                    <div className="text-xs text-slate-400 mt-1 font-medium">Đã hoàn thành</div>
                </div>
            </div>

            {/* Filter Ribbon */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 mb-6 shadow-sm flex gap-3 items-center flex-wrap">
                {/* Search input */}
                <div className="w-full sm:flex-1 sm:min-w-[220px] relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder={t('purchaseOrders.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9 pl-9 pr-8 text-[13px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-slate-800 placeholder:text-slate-400 transition-all font-medium"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-200/60"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                {/* Supplier Filter */}
                <div className="w-full sm:w-[200px] shrink-0">
                    <SearchableSelect
                        value={filterSupplierId}
                        onChange={(val) => setFilterSupplierId(val)}
                        options={supplierFilterOptions}
                        placeholder={t('purchaseOrders.allSuppliers')}
                    />
                </div>

                {/* Date Filter */}
                <div className="w-full sm:w-auto flex items-center gap-1.5 shrink-0">
                    <input
                        type="date"
                        value={filterDateFrom}
                        onChange={(e) => setFilterDateFrom(e.target.value)}
                        className="flex-1 min-w-0 sm:flex-none h-9 px-2.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-500 text-slate-700 font-medium"
                        title={t('purchaseOrders.from')}
                    />
                    <span className="text-slate-400 text-xs shrink-0">-</span>
                    <input
                        type="date"
                        value={filterDateTo}
                        onChange={(e) => setFilterDateTo(e.target.value)}
                        className="flex-1 min-w-0 sm:flex-none h-9 px-2.5 text-[12px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-emerald-500 text-slate-700 font-medium"
                        title={t('purchaseOrders.to')}
                    />
                </div>
            </div>

            {/* Mobile Card View (< 768px) */}
            <div className="md:hidden space-y-2.5 pb-2">
                {paginatedItems.map((order: any) => {
                    const isCancelled = order.status === 'CANCELLED';
                    let statusLabel = t('purchaseOrders.statusDraft') || 'Bản nháp';
                    let statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                    if (order.status === 'SENT') {
                        statusLabel = t('purchaseOrders.statusSent') || 'Đã gửi NCC';
                        statusBadge = 'bg-blue-50 text-blue-700 border border-blue-200';
                    } else if (order.status === 'PARTIAL_RECEIVED') {
                        statusLabel = t('purchaseOrders.statusPartial') || 'Nhận 1 phần';
                        statusBadge = 'bg-cyan-50 text-cyan-700 border border-cyan-200';
                    } else if (order.status === 'COMPLETED') {
                        statusLabel = t('purchaseOrders.statusCompleted') || 'Hoàn thành';
                        statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                    } else if (isCancelled) {
                        statusLabel = t('purchaseOrders.statusCancelled') || 'Đã hủy';
                        statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200 line-through';
                    }

                    const totalAmount = Number(order.totalAmount || 0);
                    const taxAmount = Number(order.taxAmount || 0);
                    const subTotal = Number(order.subTotal ?? Math.max(0, totalAmount - taxAmount));
                    const itemCount = order._count?.items ?? order.items?.length ?? 0;

                    return (
                        <div
                            key={`m-${order.id}`}
                            className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                isCancelled ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <button
                                        type="button"
                                        onClick={() => setQuickViewOrder(order)}
                                        className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                    >
                                        <FileText size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{order.code}</span>
                                    </button>
                                    <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                        {order.supplier?.name || '—'}
                                    </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                    {statusLabel}
                                </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                <div className="min-w-0">
                                    <span className="text-slate-400 block">Trước thuế</span>
                                    <span className="font-mono font-bold text-slate-900 block truncate">
                                        {formatMoney(subTotal)}
                                    </span>
                                </div>
                                <div className="min-w-0">
                                    <span className="text-slate-400 block">Thuế VAT</span>
                                    <span className="font-mono font-bold text-slate-600 block truncate">
                                        {formatMoney(taxAmount)}
                                    </span>
                                </div>
                                <div className="text-right min-w-0">
                                    <span className="text-slate-400 block">Tổng tiền</span>
                                    <span className={`font-mono font-bold block truncate ${isCancelled ? 'text-rose-600 line-through' : 'text-emerald-700'}`}>
                                        {formatMoney(totalAmount)}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                    {formatDate(order.date)}
                                    {` • ${itemCount} SP`}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                    {order.status === 'DRAFT' && (
                                        <button
                                            type="button"
                                            onClick={() => handleEdit(order)}
                                            className="px-2 py-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200 font-semibold cursor-pointer"
                                        >
                                            Sửa
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setQuickViewOrder(order)}
                                        className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                    >
                                        Xem nhanh
                                    </button>
                                    <Link
                                        href={`/purchasing/orders/${order.id}`}
                                        className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold"
                                    >
                                        Chi tiết
                                    </Link>
                                </div>
                            </div>
                        </div>
                    );
                })}
                {paginatedItems.length === 0 && (
                    <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                        <FileSearch size={24} className="mx-auto text-slate-400 mb-2" />
                        <p className="font-semibold text-slate-700 text-xs">
                            {t('purchaseOrders.noOrdersFound') || 'Không tìm thấy đơn đặt mua phù hợp'}
                        </p>
                    </div>
                )}
                <div className="pt-1">
                    <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
                </div>
            </div>

            {/* Table */}
            <div className="hidden md:block table-wrapper">
                <table>
                    <thead>
                        <tr>
                            <th onClick={() => requestSort('code')} className="cursor-pointer hover:bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                <div className="flex items-center gap-1">{t('purchaseOrders.code')} <ArrowUpDown size={13} className="text-slate-400" /></div>
                            </th>
                            <th onClick={() => requestSort('date')} className="cursor-pointer hover:bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                <div className="flex items-center gap-1">{t('purchaseOrders.dateAndSupplier')} <ArrowUpDown size={13} className="text-slate-400" /></div>
                            </th>
                            <th className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('purchaseOrders.itemCount')}</th>
                            <th onClick={() => requestSort('totalAmount')} className="cursor-pointer hover:bg-slate-100/80 text-right text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                <div className="flex items-center justify-end gap-1">{t('purchaseOrders.total')} <ArrowUpDown size={13} className="text-slate-400" /></div>
                            </th>
                            <th onClick={() => requestSort('status')} className="cursor-pointer hover:bg-slate-100/80 text-center text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                <div className="flex items-center justify-center gap-1">{t('purchaseOrders.status')} <ArrowUpDown size={13} className="text-slate-400" /></div>
                            </th>
                            <th className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-600">{t('purchaseOrders.actions')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {paginatedItems.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-12 text-center text-slate-400">
                                    <div className="flex flex-col items-center justify-center gap-2">
                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                            <ShoppingCart size={18} />
                                        </div>
                                        <p className="text-xs font-semibold text-slate-700">{t('purchaseOrders.noOrdersFound') || 'Không tìm thấy đơn đặt mua phù hợp'}</p>
                                        <p className="text-[11px] text-slate-400">Thử thay đổi từ khóa hoặc điều chỉnh bộ lọc tìm kiếm</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            paginatedItems.map((order) => (
                                <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="p-3 text-[13px] whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => setQuickViewOrder(order)}
                                            className="font-mono font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 hover:bg-emerald-100 hover:text-emerald-800 transition-colors inline-block cursor-pointer"
                                            title="Xem nhanh Đơn đặt hàng mua"
                                        >
                                            {order.code}
                                        </button>
                                    </td>
                                    <td className="p-3">
                                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5">
                                            <Calendar size={12} className="text-slate-400" /> {formatDate(order.date)}
                                        </div>
                                        <Link href={`/suppliers/${order.supplierId}`} className="font-semibold text-[13px] text-slate-900 hover:text-emerald-600 transition-colors">
                                            {order.supplier?.name}
                                        </Link>
                                    </td>
                                    <td className="p-3 text-center text-[13px] text-slate-600 font-semibold">
                                        {order._count?.items || 0}
                                    </td>
                                    <td className="p-3 text-right">
                                        <span className="font-bold text-[13px] text-slate-900">
                                            {formatMoney(order.totalAmount || 0)}
                                        </span>
                                    </td>
                                    <td className="p-3 text-center">
                                        <StatusBadge status={order.status} />
                                    </td>
                                    <td className="p-3">
                                        <div className="flex items-center justify-center gap-1">
                                            {order.status === 'DRAFT' && (
                                                <button
                                                    onClick={() => handleEdit(order)}
                                                    className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors inline-block"
                                                    title={t('purchaseOrders.editTooltip')}
                                                >
                                                    <Edit2 size={16} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setQuickViewOrder(order)}
                                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors inline-block cursor-pointer"
                                                title="Xem nhanh"
                                            >
                                                <Eye size={16} />
                                            </button>
                                            <Link
                                                href={`/purchasing/orders/${order.id}`}
                                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors inline-block"
                                                title={t('purchaseOrders.viewTooltip')}
                                            >
                                                <FileText size={16} />
                                            </Link>
                                            {order.status === 'DRAFT' && (
                                                <button
                                                    onClick={() => handleDelete(order.id, order.code)}
                                                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors inline-block"
                                                    title={t('purchaseOrders.deleteTooltip')}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
                <Pagination {...paginationProps} pageSizeOptions={[15, 25, 50, 100]} />
            </div>

            {/* Create PO Modal */}
            <Modal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                confirmBeforeClose={orderItems.length > 0 || Boolean(formData.supplierId) || Boolean(formData.notes)}
                title={
                    <span className="flex items-center gap-2">
                        <ShoppingCart className="text-primary" size={18} />
                        {(formData as any).id ? t('purchaseOrders.editTitle') : t('purchaseOrders.addTitle')}
                    </span>
                }
                maxWidth="920px"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => setIsCreateModalOpen(false)}
                            className="h-[34px] px-4 border border-slate-300 rounded-lg hover:bg-white text-xs font-semibold text-slate-600 transition-all cursor-pointer"
                        >
                            {t('purchaseOrders.cancel')}
                        </button>
                        <button
                            type="submit"
                            form="orderForm"
                            disabled={isSubmitting || orderItems.length === 0}
                            className="h-[34px] px-5 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 text-xs font-bold shadow-xs transition-all cursor-pointer"
                        >
                            {isSubmitting ? t('purchaseOrders.saving') : t('purchaseOrders.saveOrder')}
                        </button>
                    </div>
                }
            >
                            <form id="orderForm" onSubmit={handleSubmit} className="space-y-4">
                                {/* General Info */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                                    <div className="sm:col-span-2 lg:col-span-1">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.supplierLabel')}</label>
                                        <SearchableSelect
                                            value={formData.supplierId}
                                            onChange={(val) => setFormData({ ...formData, supplierId: val })}
                                            options={supplierFormOptions}
                                            placeholder={t('purchaseOrders.selectSupplier')}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.orderDate')}</label>
                                        <input
                                            type="date"
                                            required
                                            value={formData.date}
                                            onChange={e => setFormData({ ...formData, date: e.target.value })}
                                            className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                        />
                                    </div>
                                    <div className="sm:col-span-2 lg:col-span-3">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.notes')}</label>
                                        <input
                                            type="text"
                                            value={formData.notes}
                                            onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                            className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400"
                                            placeholder={t('purchaseOrders.notesPlaceholder')}
                                        />
                                    </div>
                                </div>

                                {/* Order Items */}
                                <div>
                                    <div className="flex justify-between items-center mb-2">
                                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                            <FileText size={14} className="text-slate-500" /> {t('purchaseOrders.itemDetailsTitle')}
                                        </h3>
                                    </div>

                                    {/* Sub-Form for Add Item */}
                                    <div className="flex flex-col bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs mb-3">
                                        <div className="mb-3 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-2.5">
                                            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                                <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!isCustomProduct} onChange={() => setIsCustomProduct(false)} />
                                                <span>{t('purchaseOrders.selectFromInventory')}</span>
                                            </label>
                                            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                                <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={isCustomProduct} onChange={() => setIsCustomProduct(true)} />
                                                <span>{t('purchaseOrders.customInput')}</span>
                                            </label>
                                            {isCustomProduct && (
                                                <label className={`flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors select-none ${saveToInventory ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                                                    <input
                                                        type="checkbox"
                                                        checked={saveToInventory}
                                                        onChange={(e) => setSaveToInventory(e.target.checked)}
                                                        className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                                                    />
                                                    <span>{saveToInventory ? '✨ Tự động lưu vào kho' : '⚡ Không lưu kho (Dùng 1 lần)'}</span>
                                                </label>
                                            )}
                                            <div className="ml-auto">
                                                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-emerald-900 bg-emerald-50/80 border border-emerald-200 px-2.5 py-1 rounded-lg select-none hover:bg-emerald-100/80 transition-colors">
                                                    <input
                                                        type="checkbox"
                                                        checked={isPriceInclusiveVat}
                                                        onChange={(e) => setIsPriceInclusiveVat(e.target.checked)}
                                                        className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                                                    />
                                                    <span>Đã có thuế VAT (Nhập giá sau thuế)</span>
                                                </label>
                                            </div>
                                        </div>
                                        <div className="flex flex-col md:flex-row gap-2.5 md:items-end mb-2">
                                            <div className="flex-1 w-full min-w-0">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.productName')}</label>
                                                {!isCustomProduct ? (
                                                    <SearchableSelect
                                                        options={products.map((p: any) => ({ value: p.id, label: `${p.sku} - ${p.name}` }))}
                                                        value={selectedProduct || ''}
                                                        onChange={handleProductSelect}
                                                        placeholder={t('purchaseOrders.selectProductPlaceholder')}
                                                    />
                                                ) : (
                                                    <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400" placeholder={t('purchaseOrders.customNamePlaceholder')} value={customName} onChange={e => setCustomName(e.target.value)} />
                                                )}
                                            </div>
                                            {isCustomProduct && (
                                                <div className="w-full md:w-20">
                                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.unitLabel')}</label>
                                                    <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white text-center" placeholder={t('purchaseOrders.unitPlaceholder')} value={customUnit} onChange={e => setCustomUnit(e.target.value)} />
                                                </div>
                                            )}
                                            <div className="w-full md:w-36">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                                    {isPriceInclusiveVat ? 'Đơn giá (gồm VAT)' : t('purchaseOrders.priceLabel')}
                                                </label>
                                                <input type="number" step="any" min="0" className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all text-slate-900 bg-white ${isPriceInclusiveVat ? 'border-emerald-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-emerald-50/20 font-semibold text-emerald-800' : 'border-slate-200 focus:border-primary focus:ring-1 focus:ring-primary/20'}`} value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} />
                                            </div>
                                            <div className="w-full md:w-24">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.taxLabel')}</label>
                                                <TaxRateSelect
                                                    value={customTaxRate}
                                                    onChange={(val) => setCustomTaxRate(val)}
                                                />
                                            </div>
                                            <div className="w-full md:w-16">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.qtyLabel')}</label>
                                                <input type="number" step="any" min="0.0001" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-slate-900 bg-white" value={qty} onChange={e => setQty(parseFloat(e.target.value) || 0)} />
                                            </div>
                                            <button type="button" onClick={handleAddItem} className="h-[34px] px-5 border border-primary/40 text-primary bg-primary/10 hover:bg-primary hover:text-white transition-all text-xs font-semibold rounded-lg shrink-0">{t('purchaseOrders.addBtn')}</button>
                                        </div>

                                        {/* Realtime calculation preview when isPriceInclusiveVat is ON */}
                                        {isPriceInclusiveVat && price > 0 && (
                                            <div className="mb-3 p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-900 shadow-2xs">
                                                <div>💡 <strong>Giá đã gồm VAT:</strong> {formatMoney(price)}</div>
                                                <div>➔ <strong>Đơn giá trước thuế:</strong> <span className="font-bold text-blue-700">{formatMoney(calcPreTaxPrice(price, customTaxRate))}</span></div>
                                                <div>➔ <strong>Thuế suất:</strong> <TaxBadge rate={customTaxRate} /></div>
                                                <div>➔ <strong>Tiền thuế/SP:</strong> <span className="font-semibold text-amber-700">{formatMoney(price - calcPreTaxPrice(price, customTaxRate))}</span></div>
                                                <div>➔ <strong>Thành tiền ({qty} {isCustomProduct ? customUnit : (products.find((p: any) => p.id === selectedProduct)?.unit || 'Cái')}):</strong> <span className="font-bold text-emerald-700">{formatMoney(price * qty)}</span></div>
                                            </div>
                                        )}

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">{t('purchaseOrders.itemNotesLabel')} <span className="text-slate-400 font-normal">({t('purchaseOrders.printOnPO')})</span></label>
                                            <div className="flex flex-wrap items-center gap-4 mb-1.5">
                                                <label className={`flex items-center gap-1.5 cursor-pointer text-xs font-medium ${isCustomProduct ? 'text-slate-400' : 'text-slate-700'}`}>
                                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={useInventoryDescription && !isCustomProduct} onChange={() => handleDescSourceChange(true)} disabled={isCustomProduct} />
                                                    <span>{t('purchaseOrders.useInventoryDesc')}</span>
                                                </label>
                                                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-700">
                                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!useInventoryDescription || isCustomProduct} onChange={() => handleDescSourceChange(false)} />
                                                    <span>{t('purchaseOrders.customDesc')}</span>
                                                </label>
                                            </div>
                                            <textarea rows={2} className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all resize-none text-slate-900 bg-white placeholder:text-slate-400" placeholder={t('purchaseOrders.descPlaceholder')} value={customDescription} onChange={e => setCustomDescription(e.target.value)}></textarea>
                                        </div>
                                    </div>

                                    {/* Read-Only Items Table */}
                                    {orderItems.length > 0 && (
                                        <div className="border border-slate-200 rounded-xl overflow-x-auto mt-2">
                                            <table className="w-full min-w-[600px] text-xs mb-3 bg-white text-left">
                                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                                    <tr>
                                                        <th className="p-2.5 font-semibold text-center w-16">STT</th>
                                                        <th className="p-2.5 font-semibold">{t('purchaseOrders.orderedProduct')}</th>
                                                        <th className="p-2.5 font-semibold text-center w-20">{t('purchaseOrders.colQty')}</th>
                                                        <th className="p-2.5 font-semibold text-right w-32">{t('purchaseOrders.colPrice')}</th>
                                                        <th className="p-2.5 font-semibold text-center w-24">{t('purchaseOrders.colTax')}</th>
                                                        <th className="p-2.5 font-semibold text-right w-36">{t('purchaseOrders.colTotal')}</th>
                                                        <th className="p-2.5 font-semibold text-center w-16"></th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {orderItems.map((item, i) => {
                                                        const rowSubtotal = item.quantity * item.unitPrice;
                                                        const rowTax = calcTaxAmount(rowSubtotal, item.taxRate);
                                                        const rowTotal = rowSubtotal + rowTax;
                                                        const isDragging = draggedItemIndex === i;
                                                        const isDragOver = dragOverItemIndex === i;
                                                        return (
                                                            <tr 
                                                                key={i} 
                                                                draggable
                                                                onDragStart={(e) => handleItemDragStart(e, i)}
                                                                onDragOver={(e) => handleItemDragOver(e, i)}
                                                                onDrop={(e) => handleItemDrop(e, i)}
                                                                onDragEnd={handleItemDragEnd}
                                                                className={`transition-colors group ${
                                                                    isDragging 
                                                                        ? 'opacity-40 bg-emerald-50/50' 
                                                                        : isDragOver 
                                                                            ? 'bg-emerald-50 border-t-2 border-emerald-500' 
                                                                            : 'hover:bg-slate-50'
                                                                }`}
                                                            >
                                                                <td className="p-2 text-center align-middle">
                                                                    <div className="flex items-center justify-center gap-1">
                                                                        <div 
                                                                            className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-emerald-700 p-0.5 rounded hover:bg-emerald-50"
                                                                            title="Kéo thả để sắp xếp"
                                                                        >
                                                                            <GripVertical size={13} />
                                                                        </div>
                                                                        <span className="font-mono text-slate-500 font-semibold text-[11px] w-3 text-center">
                                                                            {i + 1}
                                                                        </span>
                                                                        <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity">
                                                                            <button 
                                                                                type="button"
                                                                                disabled={i === 0}
                                                                                onClick={() => moveItem(i, 'up')}
                                                                                className="p-0.5 hover:text-emerald-600 disabled:opacity-20 cursor-pointer"
                                                                                title="Di chuyển lên"
                                                                            >
                                                                                <ChevronUp size={10} />
                                                                            </button>
                                                                            <button 
                                                                                type="button"
                                                                                disabled={i === orderItems.length - 1}
                                                                                onClick={() => moveItem(i, 'down')}
                                                                                className="p-0.5 hover:text-emerald-600 disabled:opacity-20 cursor-pointer"
                                                                                title="Di chuyển xuống"
                                                                            >
                                                                                <ChevronDown size={10} />
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td className="p-2.5 text-slate-800">
                                                                    <div className="font-semibold flex items-center gap-1.5">
                                                                        <span>{item.productName || item.customName}</span>
                                                                        {item.saveToInventory === false && (
                                                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200" title="Sản phẩm chỉ dùng 1 lần cho đơn hàng này, không lưu vào danh mục kho">⚡ Dùng 1 lần</span>
                                                                        )}
                                                                    </div>
                                                                    {item.description && <div className="text-[11px] text-slate-500 mt-0.5 max-w-sm whitespace-pre-wrap">{item.description}</div>}
                                                                </td>
                                                                <td className="p-2.5 text-center text-slate-800">
                                                                    {item.quantity} <span className="text-[11px] text-slate-500 ml-1">{item.unit}</span>
                                                                </td>
                                                                <td className="p-2.5 text-right text-slate-600 font-medium">{formatMoney(item.unitPrice)}</td>
                                                                <td className="p-2.5 text-center bg-slate-50/50 border-x border-slate-100">
                                                                    <TaxBadge rate={item.taxRate} />
                                                                </td>
                                                                <td className="p-2.5 text-right font-semibold text-slate-800">{formatMoney(rowTotal)}</td>
                                                                <td className="p-2.5 text-center">
                                                                    <div className="flex items-center justify-center gap-1.5">
                                                                        <button type="button" onClick={() => handleEditItem(i)} className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors" title={t('purchaseOrders.editLineTooltip')}><Edit2 size={13} /></button>
                                                                        <button type="button" onClick={() => handleRemoveItem(i)} className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors" title={t('purchaseOrders.deleteLineTooltip')}><Trash2 size={13} /></button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                                <tfoot>
                                                    <tr className="bg-slate-50/80 border-t border-slate-200">
                                                        <td colSpan={5} className="p-2.5 text-right font-medium text-slate-600 text-xs">{t('purchaseOrders.subTotal')}</td>
                                                        <td className="p-2.5 text-right font-semibold text-slate-800 text-xs">{formatMoney(calculateSubTotal())}</td>
                                                        <td className="p-2.5"></td>
                                                    </tr>
                                                    <tr className="bg-slate-50/80">
                                                        <td colSpan={5} className="p-2.5 text-right font-medium text-slate-600 text-xs">{t('purchaseOrders.taxAmount')}</td>
                                                        <td className="p-2.5 text-right font-semibold text-slate-800 text-xs">{formatMoney(calculateTax())}</td>
                                                        <td className="p-2.5"></td>
                                                    </tr>
                                                    <tr className="bg-emerald-50/50 border-t border-emerald-200">
                                                        <td colSpan={5} className="p-2.5 text-right font-bold text-slate-800 text-xs">{t('purchaseOrders.grandTotal')}</td>
                                                        <td className="p-2.5 text-right font-bold text-emerald-700 text-sm">{formatMoney(calculateTotal())}</td>
                                                        <td className="p-2.5"></td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            </form>
            </Modal>
            <PurchaseOrderQuickViewDrawer
                isOpen={!!quickViewOrder}
                onClose={() => setQuickViewOrder(null)}
                order={quickViewOrder}
                onEdit={(o) => {
                    setQuickViewOrder(null);
                    handleEdit(o);
                }}
            />
        </div>
    );
}
