'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import { confirmModal } from '@/app/components/providers/ConfirmProvider';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@/app/components/ui/Card';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Button } from '@/app/components/ui/Button';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { Modal } from '@/app/components/ui/Modal';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { Plus, Edit2, Trash2, Save, X, Printer, FileText, Search, FileSearch, Calendar, FolderClock, LayoutList, CheckCircle2, XCircle, Eye, Link as LinkIcon, Download, ChevronUp, ChevronDown, Check, ArrowRightLeft, ShoppingCart, Copy, ArrowUpDown, GripVertical, ExternalLink, BarChart3, TrendingUp, AlertTriangle, Send, FileSpreadsheet } from 'lucide-react';
import { SalesEstimateAnalyticsBar } from './SalesEstimateAnalyticsBar';
import { SalesStatusStrip } from '../components/SalesStatusStrip';
import { SalesEstimateQuickViewDrawer } from './SalesEstimateQuickViewDrawer';
import { forceUnlockScroll } from '@/lib/utils/scrollLock';
import { submitSalesEstimate, updateSalesEstimateStatus, deleteSalesEstimate, updateSalesEstimate, convertEstimateToInvoice, convertEstimateToOrder, getSalesEstimateById, updateSalesEstimateTags } from './actions';
import { formatMoney, formatDate, formatTaxRate, calcPreTaxPrice, calcTaxAmount } from '@/lib/utils/formatters';
import { TaxRateSelect, TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { AvatarImage } from '@/app/components/ui/AvatarImage';
import { openSignedPublicUrl } from '@/lib/copy-public-link';

export default function SalesEstimateClient({ initialEstimates, customers, products, leads, projects, nextCode, initialAction, initialCustomerId, initialLeadId, initialProjectId, users, currentUserId, isAdminOrManager, settings }: any) {
    const { t } = useTranslation();
    const router = useRouter();
    const [estimates, setEstimates] = useState(initialEstimates);

    useEffect(() => {
        setEstimates(initialEstimates);
    }, [initialEstimates]);

    const handleOpenQuickView = async (est: any) => {
        setQuickViewEstimate(est);
        if (!est.items || (est.items.length === 0 && (est.totalAmount > 0 || est.subTotal > 0))) {
            const res = await getSalesEstimateById(est.id);
            if (res?.success && res.data) {
                setQuickViewEstimate(res.data);
                setEstimates((prev: any[]) => prev.map((item: any) => item.id === est.id ? res.data : item));
            }
        }
    };
    const [isFormOpen, setIsFormOpen] = useState(initialAction === 'new');
    const [showAnalytics, setShowAnalytics] = useState(true);
    const [quickViewEstimate, setQuickViewEstimate] = useState<any | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);

    // Convert to Invoice state
    const [convertModalId, setConvertModalId] = useState<string | null>(null);
    const [isConverting, setIsConverting] = useState(false);

    // Convert to Order state
    const [convertOrderModalId, setConvertOrderModalId] = useState<string | null>(null);
    const [isConvertingOrder, setIsConvertingOrder] = useState(false);

    // Generic Action Modal State
    const [actionModal, setActionModal] = useState<{ isOpen: boolean, title: string, message: React.ReactNode, action: () => Promise<void> } | null>(null);
    const [isActioning, setIsActioning] = useState(false);

    const cleanUrlActionParams = () => {
        if (typeof window === 'undefined') return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('action') || url.searchParams.has('edit') || url.searchParams.has('copy') || url.searchParams.has('customerId') || url.searchParams.has('leadId') || url.searchParams.has('projectId')) {
                url.searchParams.delete('action');
                url.searchParams.delete('edit');
                url.searchParams.delete('copy');
                url.searchParams.delete('customerId');
                url.searchParams.delete('leadId');
                url.searchParams.delete('projectId');
                const newSearch = url.searchParams.toString();
                window.history.replaceState({}, '', url.pathname + (newSearch ? '?' + newSearch : ''));
            }
        } catch (e) {
            console.error('Failed to clean URL params:', e);
        }
    };

    // Strip ?action=new immediately on mount so browser reload (F5) doesn't re-trigger modal
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('action') === 'new') {
                cleanUrlActionParams();
            }
        }
    }, []);

    // Failsafe scroll lock release
    useEffect(() => {
        if (!isFormOpen && !actionModal && !quickViewEstimate && !convertModalId && !convertOrderModalId) {
            forceUnlockScroll();
        }
    }, [isFormOpen, actionModal, quickViewEstimate, convertModalId, convertOrderModalId]);

    useEffect(() => {
        return () => {
            forceUnlockScroll();
        };
    }, []);

    // Filters & Sort
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortBy, setSortBy] = useState('createdAt_desc');
    const [editingTagsEstimateId, setEditingTagsEstimateId] = useState<string | null>(null);
    const [editingTagsValue, setEditingTagsValue] = useState<string>('');

    const handleSaveTagsInline = async (estimateId: string) => {
        try {
            const res = await updateSalesEstimateTags(estimateId, editingTagsValue);
            if (res.success) {
                setEstimates((prev: any[]) => prev.map((e: any) => e.id === estimateId ? { ...e, tags: editingTagsValue } : e));
                setQuickViewEstimate((prev: any) => prev && prev.id === estimateId ? { ...prev, tags: editingTagsValue } : prev);
                toast.success('Đã cập nhật thẻ quản lý');
            } else {
                toast.error(res.error || 'Không thể cập nhật thẻ');
            }
        } catch (error) {
            console.error(error);
            toast.error('Lỗi khi cập nhật thẻ');
        } finally {
            setEditingTagsEstimateId(null);
        }
    };
    const handleSort = (key: string) => {
        if (sortBy === `${key}_desc`) {
            setSortBy(`${key}_asc`);
        } else {
            setSortBy(`${key}_desc`);
        }
    };

    // Handle timezone offset to get correct local date string (YYYY-MM-DD)
    const getLocalDateStr = (d: Date) => {
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split('T')[0];
    };

    const [formData, setFormData] = useState<any>({
        code: nextCode,
        customerId: initialCustomerId || '',
        leadId: initialLeadId || '',
        projectId: initialProjectId || '',
        salespersonId: currentUserId || '',
        date: getLocalDateStr(new Date()),
        validUntil: getLocalDateStr(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
        notes: '',
        status: 'DRAFT',
        templateType: 'STANDARD',
        tags: '',
        subTotal: 0,
        taxAmount: 0,
        totalAmount: 0,
        items: []
    });

    const handleOpenCreate = () => {
        setFormData({
            code: nextCode, // Assume nextCode persists or is updated elsewhere
            customerId: initialCustomerId || '',
            leadId: initialLeadId || '',
            projectId: initialProjectId || '',
            salespersonId: currentUserId || '',
            date: getLocalDateStr(new Date()),
            validUntil: getLocalDateStr(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
            notes: '',
            status: 'DRAFT',
            templateType: 'STANDARD',
            tags: '',
            subTotal: 0,
            taxAmount: 0,
            totalAmount: 0,
            items: []
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsSubItem(false);
        setItemOrigin('');
        setItemWarranty('');
        setItemManufacture('');
        setItemImageUrl('');
        setItemLaborPrice(0);
        setIsFormOpen(true);
    };

    const hydrateEstimateIfNeeded = async (est: any) => {
        if ((!est.items || est.items.length === 0) && (est.totalAmount > 0 || est.subTotal > 0)) {
            const res = await getSalesEstimateById(est.id);
            if (res?.success && res.data) {
                setEstimates((prev: any[]) => prev.map((item: any) => item.id === est.id ? res.data : item));
                return res.data;
            }
        }
        return est;
    };

    const handleEdit = async (rawEst: any) => {
        const est = await hydrateEstimateIfNeeded(rawEst);
        const mappedItems = est.items ? est.items.map((i: any) => ({
            productId: i.productId,
            productName: i.customName || i.product?.name || '',
            customName: i.customName || '',
            description: i.description,
            unit: i.product?.unit || i.unit || '',
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate || 0,
            taxAmount: i.taxAmount || 0,
            totalPrice: i.totalPrice,
            isSubItem: i.isSubItem || false,
            saveToInventory: Boolean(i.productId),
            isOneTime: !i.productId,
            isService: i.product?.type === 'SERVICE',
            origin: i.origin || '',
            warranty: i.warranty || '',
            manufacture: i.manufacture || '',
            imageUrl: i.imageUrl || '',
            laborPrice: i.laborPrice || 0
        })) : [];

        const calcSubTotal = mappedItems.reduce((acc: number, curr: any) => acc + (curr.quantity * (curr.unitPrice + (curr.laborPrice || 0))), 0);
        const calcTaxAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
        const calcTotalAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

        setFormData({
            id: est.id,
            code: est.code || '',
            customerId: est.customerId || '',
            leadId: est.leadId || '',
            projectId: est.projects?.[0]?.id || '',
            salespersonId: est.salespersonId || est.creatorId || currentUserId || '',
            date: est.date ? getLocalDateStr(new Date(est.date)) : getLocalDateStr(new Date()),
            validUntil: est.validUntil ? getLocalDateStr(new Date(est.validUntil)) : '',
            notes: est.notes || '',
            status: est.status || 'DRAFT',
            templateType: est.templateType || 'STANDARD',
            tags: est.tags || '',
            subTotal: calcSubTotal,
            taxAmount: calcTaxAmount,
            totalAmount: calcTotalAmount,
            items: mappedItems
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);
        setIsSubItem(false);
        setIsFormOpen(true);
    };

    const handleCopy = async (rawEst: any) => {
        const est = await hydrateEstimateIfNeeded(rawEst);
        const mappedItems = est.items ? est.items.map((i: any) => ({
            productId: i.productId,
            productName: i.customName || i.product?.name || '',
            customName: i.customName || '',
            description: i.description,
            unit: i.product?.unit || i.unit || '',
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate || 0,
            taxAmount: i.taxAmount || 0,
            totalPrice: i.totalPrice,
            isSubItem: i.isSubItem || false,
            saveToInventory: Boolean(i.productId),
            isOneTime: !i.productId,
            isService: i.product?.type === 'SERVICE',
            origin: i.origin || '',
            warranty: i.warranty || '',
            manufacture: i.manufacture || '',
            imageUrl: i.imageUrl || '',
            laborPrice: i.laborPrice || 0
        })) : [];

        const calcSubTotal = mappedItems.reduce((acc: number, curr: any) => acc + (curr.quantity * (curr.unitPrice + (curr.laborPrice || 0))), 0);
        const calcTaxAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
        const calcTotalAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

        const today = new Date();
        const defaultValidUntil = getLocalDateStr(new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000));
        let nextValidUntil = defaultValidUntil;
        if (est.date && est.validUntil) {
            const diffDays = Math.round((new Date(est.validUntil).getTime() - new Date(est.date).getTime()) / (1000 * 3600 * 24));
            if (diffDays > 0 && diffDays <= 365) {
                nextValidUntil = getLocalDateStr(new Date(today.getTime() + diffDays * 24 * 60 * 60 * 1000));
            }
        }

        setFormData({
            code: nextCode,
            customerId: est.customerId || '',
            leadId: est.leadId || '',
            projectId: est.projects?.[0]?.id || '',
            salespersonId: currentUserId || '',
            date: getLocalDateStr(today),
            validUntil: nextValidUntil,
            notes: est.notes || '',
            status: 'DRAFT',
            templateType: est.templateType || 'STANDARD',
            tags: est.tags || '',
            subTotal: calcSubTotal,
            taxAmount: calcTaxAmount,
            totalAmount: calcTotalAmount,
            items: mappedItems
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);
        setIsSubItem(false);
        setIsFormOpen(true);
    };

    const handledUrlParamRef = useRef<string | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const editId = params.get('edit');
        const copyId = params.get('copy');
        const paramKey = editId ? `edit:${editId}` : copyId ? `copy:${copyId}` : null;
        if (!paramKey || handledUrlParamRef.current === paramKey) return;

        handledUrlParamRef.current = paramKey;

        const run = async () => {
            const targetId = editId || copyId!;
            let targetEst = estimates.find((e: any) => e.id === targetId);
            if (!targetEst) {
                const res = await getSalesEstimateById(targetId);
                if (res?.success && res.data) {
                    targetEst = res.data;
                }
            }
            if (!targetEst) {
                toast.error('Không tìm thấy báo giá để thao tác.');
                cleanUrlActionParams();
                return;
            }
            if (editId) {
                await handleEdit(targetEst);
            } else {
                await handleCopy(targetEst);
            }
            cleanUrlActionParams();
        };

        run();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [estimates]);

    // Quick Item state
    const [selectedProduct, setSelectedProduct] = useState('');
    const [qty, setQty] = useState(1);
    const [price, setPrice] = useState(0);
    const [isCustomProduct, setIsCustomProduct] = useState(false);
    const [saveToInventory, setSaveToInventory] = useState(true);
    const [isCustomService, setIsCustomService] = useState(false);
    const [customName, setCustomName] = useState('');
    const [customUnit, setCustomUnit] = useState('Cái');
    const [customTaxRate, setCustomTaxRate] = useState(0);
    const [customDescription, setCustomDescription] = useState('');
    const [useInventoryDescription, setUseInventoryDescription] = useState(true);
    const [isSubItem, setIsSubItem] = useState(false);
    const [isPriceInclusiveVat, setIsPriceInclusiveVat] = useState(false);
    
    // Multi-Template extended states
    const [itemOrigin, setItemOrigin] = useState('');
    const [itemWarranty, setItemWarranty] = useState('');
    const [itemManufacture, setItemManufacture] = useState('');
    const [itemImageUrl, setItemImageUrl] = useState('');
    const [itemLaborPrice, setItemLaborPrice] = useState(0);

    const getProductDefaultWarranty = (prod: any): string => {
        if (!prod) return '';
        if (typeof prod.warranty === 'string' && prod.warranty.trim()) return prod.warranty.trim();
        if (typeof prod.warrantyMonths === 'number' && prod.warrantyMonths > 0) {
            return `${prod.warrantyMonths} tháng`;
        }
        return '';
    };

    const getProductDefaultManufacture = (prod: any): string => {
        if (!prod) return '';
        return (prod.manufacture || prod.brand || '').trim();
    };

    const handleTemplateTypeChange = (tmpl: string) => {
        const needsExtendedInfo = tmpl === 'DETAILED' || tmpl === 'WITH_IMAGES' || tmpl === 'PROJECT_BREAKDOWN';

        setFormData((prev: any) => {
            if (!needsExtendedInfo || !Array.isArray(prev.items) || prev.items.length === 0) {
                return { ...prev, templateType: tmpl };
            }

            const enrichedItems = prev.items.map((item: any) => {
                if (!item.productId) return item;
                const prod = products.find((p: any) => p.id === item.productId);
                if (!prod) return item;
                return {
                    ...item,
                    warranty: item.warranty?.trim() ? item.warranty : getProductDefaultWarranty(prod),
                    manufacture: item.manufacture?.trim() ? item.manufacture : getProductDefaultManufacture(prod),
                };
            });

            return {
                ...prev,
                templateType: tmpl,
                items: enrichedItems,
            };
        });

        if (needsExtendedInfo && selectedProduct && !isCustomProduct) {
            const prod = products.find((p: any) => p.id === selectedProduct);
            if (prod) {
                if (!itemWarranty.trim()) setItemWarranty(getProductDefaultWarranty(prod));
                if (!itemManufacture.trim()) setItemManufacture(getProductDefaultManufacture(prod));
            }
        }
    };

    const handleUpdateItemField = (index: number, field: 'warranty' | 'manufacture', value: string) => {
        setFormData((prev: any) => {
            const newItems = [...prev.items];
            if (!newItems[index]) return prev;
            newItems[index] = { ...newItems[index], [field]: value };
            return { ...prev, items: newItems };
        });
    };

    const handleProductSelect = (pid: string) => {
        const prod = products.find((p: any) => p.id === pid);
        setSelectedProduct(pid);
        setPrice(prod ? prod.salePrice : 0);
        setCustomTaxRate(prod ? (prod.taxRate !== undefined ? prod.taxRate : 0) : 0);
        if (useInventoryDescription) {
            setCustomDescription(prod?.description || '');
        }
        setItemWarranty(getProductDefaultWarranty(prod));
        setItemManufacture(getProductDefaultManufacture(prod));
    };

    const handleDescSourceChange = (useInv: boolean) => {
        setUseInventoryDescription(useInv);
        if (useInv && !isCustomProduct && selectedProduct) {
            const prod = products.find((p: any) => p.id === selectedProduct);
            setCustomDescription(prod?.description || '');
        }
    };

    const handleAddItem = () => {
        let taxRate = customTaxRate !== undefined ? customTaxRate : 0;
        let pId = null;
        let pName = '';
        let pUnit = '';
        let pDesc = customDescription;

        if (isCustomProduct) {
            if (!customName.trim()) {
                toast.error(t('estimates.errorCustomName'));
                return;
            }
            pName = customName;
            pUnit = customUnit;
        } else {
            if (!selectedProduct) return;
            const prod = products.find((p: any) => p.id === selectedProduct);
            if (!prod) return;
            pId = prod.id;
            pName = prod.name;
            pUnit = prod.unit;
        }

        const effectiveUnitPrice = isPriceInclusiveVat ? calcPreTaxPrice(price, taxRate) : price;
        const baseTotal = qty * (effectiveUnitPrice + itemLaborPrice);
        const taxItemAmount = calcTaxAmount(baseTotal, taxRate);
        const total = isPriceInclusiveVat ? (qty * (price + itemLaborPrice)) : (baseTotal + taxItemAmount);

        setFormData((prev: any) => ({
            ...prev,
            items: [...prev.items, {
                productId: pId,
                productName: pName,
                customName: pName,
                description: pDesc,
                unit: pUnit,
                quantity: qty,
                unitPrice: effectiveUnitPrice,
                taxRate,
                taxAmount: taxItemAmount,
                totalPrice: total,
                isSubItem: isSubItem,
                saveToInventory: isCustomProduct ? saveToInventory : true,
                isOneTime: isCustomProduct ? !saveToInventory : false,
                isService: isCustomProduct
                    ? (saveToInventory && isCustomService)
                    : (products.find((p: any) => p.id === pId)?.type === 'SERVICE'),
                origin: itemOrigin,
                warranty: itemWarranty,
                manufacture: itemManufacture,
                imageUrl: itemImageUrl,
                laborPrice: itemLaborPrice
            }],
            subTotal: (prev.subTotal || 0) + baseTotal,
            taxAmount: (prev.taxAmount || 0) + taxItemAmount,
            totalAmount: (prev.totalAmount || 0) + total
        }));

        setSelectedProduct('');
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setQty(1);
        setPrice(0);
        setIsSubItem(false);
        setSaveToInventory(true);
        setIsCustomService(false);
        setItemOrigin('');
        setItemWarranty('');
        setItemManufacture('');
        setItemImageUrl('');
        setItemLaborPrice(0);
        setIsPriceInclusiveVat(false);
    };

    const handleRemoveItem = (index: number) => {
        setFormData((prev: any) => {
            const newItems = [...prev.items];
            newItems.splice(index, 1);

            const calcSubTotal = newItems.reduce((acc: number, curr: any) => acc + (curr.quantity * (curr.unitPrice + (curr.laborPrice || 0))), 0);
            const calcTaxAmount = newItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
            const calcTotalAmount = newItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

            return {
                ...prev,
                items: newItems,
                subTotal: calcSubTotal,
                taxAmount: calcTaxAmount,
                totalAmount: calcTotalAmount
            };
        });
    };

    const handleEditItem = (index: number) => {
        const item = formData.items[index];
        if (item.productId) {
            setIsCustomProduct(false);
            setSelectedProduct(item.productId);
            setCustomName('');
            setCustomUnit('Cái');
            setCustomTaxRate(item.taxRate || 0);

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
            setSaveToInventory(item.saveToInventory !== false && item.isOneTime !== true);
            setIsCustomService(Boolean(item.isService));
            setUseInventoryDescription(false);
            setCustomDescription(item.description || '');
        }
        setPrice(item.unitPrice);
        setQty(item.quantity);
        setIsSubItem(item.isSubItem || false);
        setItemOrigin(item.origin || '');
        setItemWarranty(item.warranty || '');
        setItemManufacture(item.manufacture || '');
        setItemImageUrl(item.imageUrl || '');
        setItemLaborPrice(item.laborPrice || 0);

        handleRemoveItem(index);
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

        setFormData((prev: any) => {
            const newItems = [...prev.items];
            const [movedItem] = newItems.splice(draggedItemIndex, 1);
            newItems.splice(targetIndex, 0, movedItem);
            return {
                ...prev,
                items: newItems
            };
        });

        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const handleItemDragEnd = () => {
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const moveItem = (index: number, direction: 'up' | 'down') => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= formData.items.length) return;

        setFormData((prev: any) => {
            const newItems = [...prev.items];
            const [movedItem] = newItems.splice(index, 1);
            newItems.splice(targetIndex, 0, movedItem);
            return {
                ...prev,
                items: newItems
            };
        });
    };

    const handleSave = async () => {
        if ((!formData.customerId && !formData.leadId) || formData.items.length === 0) {
            toast.warning(formData.items.length === 0 ? 'Vui lòng thêm ít nhất một sản phẩm vào báo giá.' : 'Vui lòng chọn Khách hàng hoặc Cơ hội bán hàng!');
            return;
        }

        let res;
        if (formData.id) {
            res = await updateSalesEstimate(formData.id, formData);
        } else {
            res = await submitSalesEstimate('system', formData); // 'system' or real user id if context available
        }

        if (res.success) {
            if (formData.id) {
                setEstimates((prev: any[]) => prev.map((e: any) => e.id === formData.id ? res.data : e));
                setQuickViewEstimate((prev: any) => prev && prev.id === formData.id ? res.data : prev);
            } else {
                setEstimates((prev: any[]) => [res.data, ...prev]);
            }
            cleanUrlActionParams();
            forceUnlockScroll();
            setIsFormOpen(false);
            router.refresh();
        } else {
            toast.error(t('estimates.errorGeneric') + ' ' + res.error);
        }
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        setActionModal({
            isOpen: true,
            title: t('estimates.confirmTitle'),
            message: t('estimates.confirmChangeStatusMsg').replace('{{status}}', newStatus),
            action: async () => {
                const res = await updateSalesEstimateStatus(id, newStatus);
                if (res.success) {
                    setEstimates(estimates.map((e: any) => e.id === id ? { ...e, status: newStatus } : e));
                    setQuickViewEstimate((prev: any) => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
                } else toast.error(res.error);
            }
        });
    };

    const handleDelete = async (id: string) => {
        setActionModal({
            isOpen: true,
            title: t('estimates.confirmDeleteTitle'),
            message: t('estimates.confirmDeleteMsg'),
            action: async () => {
                const res = await deleteSalesEstimate(id);
                if (res.success) {
                    setEstimates(estimates.filter((e: any) => e.id !== id));
                } else toast.error(res.error);
            }
        });
    };

    const handleConfirmConvert = async () => {
        if (!convertModalId) return;
        setIsConverting(true);
        const res = await convertEstimateToInvoice(convertModalId);
        if (res.success) {
            toast.success(t('estimates.successInvoice'));
            router.push('/sales/invoices');
        } else {
            toast.error(res.error);
            setIsConverting(false);
            setConvertModalId(null);
        }
    };

    const handleConfirmConvertOrder = async () => {
        if (!convertOrderModalId) return;
        setIsConvertingOrder(true);
        const res = await convertEstimateToOrder(convertOrderModalId);
        if (res.success) {
            toast.success(t('estimates.successOrder'));
            router.push('/sales/orders');
        } else {
            toast.error(res.error);
            setIsConvertingOrder(false);
            setConvertOrderModalId(null);
        }
    };

    const baseFilteredEstimates = useMemo(() => {
        let result = estimates;

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter((e: any) =>
                e.code?.toLowerCase().includes(query) ||
                e.customer?.name?.toLowerCase().includes(query) ||
                e.tags?.toLowerCase().includes(query)
            );
        }

        if (dateFrom) result = result.filter((e: any) => e.date >= dateFrom);
        if (dateTo) result = result.filter((e: any) => e.date <= dateTo);

        return result;
    }, [estimates, searchQuery, dateFrom, dateTo]);

    const stats = useMemo(() => {
        return {
            ALL: {
                count: baseFilteredEstimates.length,
                amount: baseFilteredEstimates.reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            DRAFT: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'DRAFT').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'DRAFT').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            SENT: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'SENT').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'SENT').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            EXPIRED: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'EXPIRED').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'EXPIRED').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            ACCEPTED: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'ACCEPTED').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'ACCEPTED').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            REJECTED: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'REJECTED').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'REJECTED').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            ORDERED: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'ORDERED').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'ORDERED').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            },
            INVOICED: {
                count: baseFilteredEstimates.filter((e: any) => e.status === 'INVOICED').length,
                amount: baseFilteredEstimates.filter((e: any) => e.status === 'INVOICED').reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0)
            }
        };
    }, [baseFilteredEstimates]);

    const statsCards = useMemo(() => [
        { id: 'ALL', label: t('estimates.statsAll'), count: stats.ALL.count, amount: stats.ALL.amount, colorClass: 'stat-card-purple', icon: LayoutList },
        { id: 'DRAFT', label: t('estimates.statsDraft'), count: stats.DRAFT.count, amount: stats.DRAFT.amount, colorClass: 'stat-card-amber', icon: FileText },
        { id: 'SENT', label: t('estimates.statsSent'), count: stats.SENT.count, amount: stats.SENT.amount, colorClass: 'stat-card-blue', icon: FolderClock },
        { id: 'EXPIRED', label: t('estimates.statsExpired'), count: stats.EXPIRED.count, amount: stats.EXPIRED.amount, colorClass: 'stat-card-gray', icon: XCircle },
        { id: 'ACCEPTED', label: t('estimates.statsAccepted'), count: stats.ACCEPTED.count, amount: stats.ACCEPTED.amount, colorClass: 'stat-card-green', icon: CheckCircle2 },
        { id: 'ORDERED', label: t('estimates.statsOrdered'), count: stats.ORDERED.count, amount: stats.ORDERED.amount, colorClass: 'stat-card-indigo', icon: ShoppingCart },
        { id: 'INVOICED', label: t('estimates.statsInvoiced'), count: stats.INVOICED.count, amount: stats.INVOICED.amount, colorClass: 'stat-card-emerald', icon: FileText },
        { id: 'REJECTED', label: t('estimates.statsRejected'), count: stats.REJECTED.count, amount: stats.REJECTED.amount, colorClass: 'stat-card-red', icon: XCircle },
    ], [stats, t]);

    const filteredEstimates = useMemo(() => {
        let result = baseFilteredEstimates;

        if (statusFilter !== 'ALL') {
            result = result.filter((e: any) => e.status === statusFilter);
        }

        result.sort((a: any, b: any) => {
            if (sortBy === 'createdAt_desc') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (sortBy === 'createdAt_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            if (sortBy === 'date_desc') return new Date(b.date).getTime() - new Date(a.date).getTime();
            if (sortBy === 'date_asc') return new Date(a.date).getTime() - new Date(b.date).getTime();
            if (sortBy === 'amount_desc') return b.totalAmount - a.totalAmount;
            if (sortBy === 'amount_asc') return a.totalAmount - b.totalAmount;
            if (sortBy === 'code_asc') return (a.code || '').localeCompare(b.code || '');
            if (sortBy === 'code_desc') return (b.code || '').localeCompare(a.code || '');
            return 0;
        });

        return result;
    }, [baseFilteredEstimates, statusFilter, sortBy]);

    const { paginatedItems, paginationProps } = usePagination(filteredEstimates, 15);

    const productCostMap = useMemo(() => {
        const map = new Map<string, number>();
        (products || []).forEach((p: any) => {
            if (p?.id) map.set(p.id, Number(p.importPrice || 0));
        });
        return map;
    }, [products]);

    const estimatedMarginStats = useMemo(() => {
        const items = formData.items || [];
        let totalCost = 0;
        let trackedCount = 0;
        for (const item of items) {
            const importPrice = item.productId ? (productCostMap.get(item.productId) || 0) : 0;
            if (importPrice > 0) trackedCount++;
            totalCost += importPrice * (Number(item.quantity) || 0);
        }
        const revenuePreTax = Number(formData.subTotal) || 0;
        const grossProfit = revenuePreTax - totalCost;
        const marginPct = revenuePreTax > 0 ? (grossProfit / revenuePreTax) * 100 : 0;
        return { totalCost, grossProfit, marginPct, trackedCount };
    }, [formData.items, formData.subTotal, productCostMap]);

    const allPageSelected = paginatedItems.length > 0 && paginatedItems.every((e: any) => selectedIds.includes(e.id));

    const toggleSelectAllPage = () => {
        if (allPageSelected) {
            const pageIds = new Set(paginatedItems.map((e: any) => e.id));
            setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
        } else {
            const merged = new Set([...selectedIds, ...paginatedItems.map((e: any) => e.id)]);
            setSelectedIds(Array.from(merged));
        }
    };

    const toggleSelectRow = (id: string) => {
        setSelectedIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
    };

    const handleExportSelectedCsv = () => {
        const rows = estimates.filter((e: any) => selectedIds.includes(e.id));
        if (rows.length === 0) return;
        const header = ['Mã Báo Giá', 'Ngày Tạo', 'Hiệu Lực Đến', 'Khách Hàng', 'Phụ Trách', 'Trạng Thái', 'Trước Thuế', 'VAT', 'Tổng Cộng'];
        const escapeCell = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const csvLines = [
            header.map(escapeCell).join(','),
            ...rows.map((e: any) => [
                e.code,
                e.date ? formatDate(new Date(e.date)) : '',
                e.validUntil ? formatDate(new Date(e.validUntil)) : '',
                e.customer?.name || e.lead?.company || e.lead?.name || '',
                e.salesperson?.name || '',
                e.status,
                e.subTotal || 0,
                e.taxAmount || 0,
                e.totalAmount || 0,
            ].map(escapeCell).join(','))
        ];
        const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Bao_Gia_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success(`Đã xuất ${rows.length} báo giá ra file CSV (Excel).`);
    };

    const handleBulkSendDrafts = async () => {
        const draftTargets = estimates.filter((e: any) => selectedIds.includes(e.id) && e.status === 'DRAFT');
        if (draftTargets.length === 0) {
            toast.info('Vui lòng chọn ít nhất 1 báo giá ở trạng thái Bản Dự Thảo.');
            return;
        }
        const ok = await confirmModal({
            title: 'Gửi hàng loạt báo giá',
            message: `Chuyển ${draftTargets.length} báo giá dự thảo đã chọn sang trạng thái "Đã Gửi KH"?`,
            confirmText: `Gửi ${draftTargets.length} báo giá`,
            cancelText: 'Hủy bỏ',
            variant: 'primary',
        });
        if (!ok) return;
        setIsBulkProcessing(true);
        try {
            let successCount = 0;
            for (const est of draftTargets) {
                const res = await updateSalesEstimateStatus(est.id, 'SENT');
                if (res.success) successCount++;
            }
            const sentSet = new Set(draftTargets.map((d: any) => d.id));
            setEstimates((prev: any[]) => prev.map((e: any) => sentSet.has(e.id) ? { ...e, status: 'SENT' } : e));
            setSelectedIds([]);
            toast.success(`Đã chuyển ${successCount}/${draftTargets.length} báo giá sang Đã Gửi KH.`);
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkDeleteDrafts = async () => {
        const draftTargets = estimates.filter((e: any) => selectedIds.includes(e.id) && e.status === 'DRAFT');
        if (draftTargets.length === 0) {
            toast.info('Chỉ có thể xóa hàng loạt các báo giá ở trạng thái Bản Dự Thảo.');
            return;
        }
        const ok = await confirmModal({
            title: 'Xóa hàng loạt báo giá dự thảo',
            message: `Bạn có chắc muốn xóa vĩnh viễn ${draftTargets.length} báo giá dự thảo đã chọn?`,
            confirmText: `Xóa ${draftTargets.length} mục`,
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (!ok) return;
        setIsBulkProcessing(true);
        try {
            const deletedIds = new Set<string>();
            for (const est of draftTargets) {
                const res = await deleteSalesEstimate(est.id);
                if (res.success) deletedIds.add(est.id);
            }
            setEstimates((prev: any[]) => prev.filter((e: any) => !deletedIds.has(e.id)));
            setSelectedIds([]);
            toast.success(`Đã xóa ${deletedIds.size} báo giá dự thảo.`);
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const premiumCSS = `
        .status-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            gap: 3px;
            padding: 0 7px;
            height: 20px;
            line-height: 18px;
            border-radius: 9999px;
            font-family: var(--font-sans), 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 10px;
            font-weight: 550;
            letter-spacing: -0.01em;
            white-space: nowrap;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
            transition: all 0.15s ease;
        }
        .badge-success { background: #ecfdf5; color: #047857; border: 1px solid #d1fae5; }
        .badge-teal { background: #f0fdfa; color: #0f766e; border: 1px solid #ccfbf1; }
        .badge-warning { background: #fffbeb; color: #b45309; border: 1px solid #fef3c7; }
        .badge-neutral { background: #f8fafc; color: #475569; border: 1px solid #e2e8f0; }
        .badge-info { background: #eff6ff; color: #1d4ed8; border: 1px solid #dbeafe; }
        .badge-danger { background: #fff1f2; color: #be123c; border: 1px solid #ffe4e6; }
        .badge-purple { background: #f5f3ff; color: #6d28d9; border: 1px solid #ede9fe; }
        .badge-expired { background: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0; }
        .stat-card-gray { background-color: #f8fafc; color: #475569; border-color: #e2e8f0; }
        .stat-card-gray .stat-icon { background-color: #f1f5f9; color: #64748b; }
        .stat-card-gray:hover { border-color: #cbd5e1; background-color: #f1f5f9; }
        
        .status-select {
            appearance: none;
            cursor: pointer;
            outline: none;
            text-align: left;
            padding: 0 16px 0 7px !important;
            height: 20px;
            line-height: 18px;
            border-radius: 9999px;
            font-family: var(--font-sans), 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 10px;
            font-weight: 550;
            white-space: nowrap;
            letter-spacing: -0.01em;
            background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
            background-position: right 4px center;
            background-repeat: no-repeat;
            background-size: 9px 9px;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
            transition: all 0.15s ease;
        }
        .status-select:hover { 
            filter: brightness(0.97);
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
        }
        .status-select:focus {
            outline: none;
            box-shadow: 0 0 0 2px rgba(5, 150, 105, 0.2);
        }
    `;

    return (
        <>
            <div className="flex flex-col gap-3.5">
                {/* Standard ERP Header Bar */}
                <PageHeader
                    badge="BÁN HÀNG &amp; BÁO GIÁ"
                    tagline="Quản lý báo giá, theo dõi phản hồi và chuyển đổi sang đơn hàng"
                    title="Báo Giá Bán Hàng"
                    count={estimates.length}
                    actions={
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            {isAdminOrManager && users && users.length > 0 && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">Nhân viên:</span>
                                    <select
                                        className="h-[36px] px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 shadow-2xs cursor-pointer"
                                        defaultValue={typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('employeeId') || '' : ''}
                                        onChange={(e) => {
                                            const newEmployeeId = e.target.value;
                                            const params = new URLSearchParams(window.location.search);
                                            if (newEmployeeId) {
                                                params.set('employeeId', newEmployeeId);
                                            } else {
                                                params.delete('employeeId');
                                            }
                                            window.location.href = `/sales/estimates?${params.toString()}`;
                                        }}
                                    >
                                        <option value="">Tất cả nhân viên</option>
                                        {users.map((u: any) => (
                                            <option key={u.id} value={u.id}>{u.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => setShowAnalytics(!showAnalytics)}
                                className={`inline-flex items-center gap-2 h-[36px] px-3 rounded-lg text-xs font-bold transition-all border shadow-2xs cursor-pointer ${
                                    showAnalytics
                                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                                }`}
                                title="Bật/tắt biểu đồ phân tích báo giá"
                            >
                                <BarChart3 size={14} className={showAnalytics ? 'text-indigo-600' : 'text-slate-500'} />
                                <span>Phân tích BI</span>
                                <span className={`w-2 h-2 rounded-full ${showAnalytics ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                            </button>
                            <Button
                                onClick={handleOpenCreate}
                                className="btn btn-primary gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg shadow-sm flex items-center"
                            >
                                <Plus size={15} className="stroke-[2.5]" />
                                <span>Tạo Báo Giá Mới</span>
                            </Button>
                        </div>
                    }
                />

                <style dangerouslySetInnerHTML={{ __html: premiumCSS }} />

                {/* Unified Single-Row Estimate Status Strip */}
                <SalesStatusStrip
                    activeId={statusFilter}
                    onChange={(id) => setStatusFilter(id)}
                    tabs={[
                        { id: 'ALL', label: t('estimates.statsAll'), count: stats.ALL.count, amount: stats.ALL.amount, dotColor: '#4f46e5', activeClass: 'bg-slate-900 text-white border-slate-900 shadow-xs' },
                        { id: 'DRAFT', label: t('estimates.statsDraft'), count: stats.DRAFT.count, amount: stats.DRAFT.amount, dotColor: '#f59e0b', activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
                        { id: 'SENT', label: t('estimates.statsSent'), count: stats.SENT.count, amount: stats.SENT.amount, dotColor: '#3b82f6', activeClass: 'bg-blue-600 text-white border-blue-600 shadow-xs' },
                        { id: 'ACCEPTED', label: t('estimates.statsAccepted'), count: stats.ACCEPTED.count, amount: stats.ACCEPTED.amount, dotColor: '#10b981', activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
                        { id: 'ORDERED', label: t('estimates.statsOrdered'), count: stats.ORDERED.count, amount: stats.ORDERED.amount, dotColor: '#6366f1', activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-xs' },
                        { id: 'INVOICED', label: t('estimates.statsInvoiced'), count: stats.INVOICED.count, amount: stats.INVOICED.amount, dotColor: '#059669', activeClass: 'bg-teal-600 text-white border-teal-600 shadow-xs' },
                        { id: 'EXPIRED', label: t('estimates.statsExpired'), count: stats.EXPIRED.count, amount: stats.EXPIRED.amount, dotColor: '#64748b', activeClass: 'bg-slate-600 text-white border-slate-600 shadow-xs' },
                        { id: 'REJECTED', label: t('estimates.statsRejected'), count: stats.REJECTED.count, amount: stats.REJECTED.amount, dotColor: '#ef4444', activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs' },
                    ]}
                />

                {/* Visual Analytics Bar (Enabled by default) */}
                {showAnalytics && (
                    <SalesEstimateAnalyticsBar
                        estimates={estimates}
                        activeStatus={statusFilter}
                        onSelectStatus={(st) => setStatusFilter(st)}
                    />
                )}

                {/* Filter Ribbon */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-2.5 flex gap-2.5 sm:gap-3 items-center flex-wrap">
                    <div className="w-full sm:flex-1 relative sm:min-w-[200px]">
                        <input
                            type="text"
                            placeholder="Tìm theo Mã BG, Tên khách hàng..."
                            className="px-3 border border-slate-300 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 w-full bg-white shadow-xs"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>

                    {/* Date Filter */}
                    <div className="flex items-center gap-1.5 text-xs w-full sm:w-auto">
                        <Calendar size={14} className="text-slate-400 hidden sm:block shrink-0" />
                        <input
                            type="date"
                            className="flex-1 min-w-0 sm:flex-none border border-slate-300 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 bg-white shadow-xs"
                            value={dateFrom}
                            onChange={e => setDateFrom(e.target.value)}
                            title="Từ ngày"
                        />
                        <span className="text-slate-400 shrink-0">-</span>
                        <input
                            type="date"
                            className="flex-1 min-w-0 sm:flex-none border border-slate-300 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 bg-white shadow-xs"
                            value={dateTo}
                            onChange={e => setDateTo(e.target.value)}
                            title="Đến ngày"
                        />
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[180px]">
                        <select
                            className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 w-full bg-white cursor-pointer shadow-xs"
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value)}
                        >
                            <option value="createdAt_desc">Mới tạo nhất</option>
                            <option value="date_desc">Ngày (Mới nhất)</option>
                            <option value="date_asc">Ngày (Cũ nhất)</option>
                            <option value="amount_desc">Tổng Tiền (Cao → Thấp)</option>
                            <option value="amount_asc">Tổng Tiền (Thấp → Cao)</option>
                            <option value="code_asc">Mã BG (A-Z)</option>
                            <option value="code_desc">Mã BG (Z-A)</option>
                        </select>
                    </div>
                </div>

                {selectedIds.length > 0 && (
                    <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-emerald-50/90 border border-emerald-200 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                            <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                                {selectedIds.length}
                            </span>
                            <span>Đã chọn {selectedIds.length} báo giá</span>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline ml-1 cursor-pointer"
                            >
                                Bỏ chọn
                            </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleExportSelectedCsv}
                                disabled={isBulkProcessing}
                                className="h-8 px-3 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                <FileSpreadsheet size={13} className="text-emerald-600" />
                                Xuất Excel (CSV)
                            </button>
                            <button
                                type="button"
                                onClick={handleBulkSendDrafts}
                                disabled={isBulkProcessing}
                                className="h-8 px-3 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                <Send size={13} />
                                Gửi KH hàng loạt
                            </button>
                            <button
                                type="button"
                                onClick={handleBulkDeleteDrafts}
                                disabled={isBulkProcessing}
                                className="h-8 px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                <Trash2 size={13} />
                                Xóa dự thảo
                            </button>
                        </div>
                    </div>
                )}

                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 pb-2">
                    {paginatedItems.map((est: any) => {
                        const todayMidnight = new Date().setHours(0, 0, 0, 0);
                        const isExpired = est.status === 'EXPIRED';
                        const isRejected = est.status === 'REJECTED';
                        const isValidUntilPassed = Boolean(
                            est.validUntil &&
                            new Date(est.validUntil).getTime() < todayMidnight &&
                            ['DRAFT', 'SENT'].includes(est.status)
                        );
                        const isUrgent = isExpired || isValidUntilPassed;

                        let statusLabel = 'Bản Dự Thảo';
                        let statusBadge = 'bg-slate-100 text-slate-700 border border-slate-200';
                        if (est.status === 'SENT') {
                            statusLabel = isValidUntilPassed ? 'Đã Gửi KH (Quá hạn)' : 'Đã Gửi KH';
                            statusBadge = isValidUntilPassed
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200';
                        } else if (est.status === 'ACCEPTED') {
                            statusLabel = 'Khách Chốt';
                            statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                        } else if (est.status === 'ORDERED') {
                            statusLabel = 'Đã Lên Đơn';
                            statusBadge = 'bg-indigo-50 text-indigo-700 border border-indigo-200';
                        } else if (est.status === 'INVOICED') {
                            statusLabel = 'Đã Hóa Đơn';
                            statusBadge = 'bg-teal-50 text-teal-700 border border-teal-200';
                        } else if (est.status === 'REJECTED') {
                            statusLabel = 'Từ Chối';
                            statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                        } else if (est.status === 'EXPIRED') {
                            statusLabel = 'Hết Hiệu Lực';
                            statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                        } else if (est.status === 'DRAFT') {
                            statusLabel = 'Bản Dự Thảo';
                            statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                        }

                        const subTotal = Number(est.subTotal ?? Math.max(0, (est.totalAmount || 0) - (est.taxAmount || 0)));
                        const taxAmount = Number(est.taxAmount || 0);
                        const totalAmount = Number(est.totalAmount || 0);

                        const logs = est.EmailLog || [];
                        const trackingEvents = est.trackingEvents || [];
                        const openedLogs = logs.filter((l: any) => Boolean(l.openedAt));
                        const totalViews = trackingEvents.length > 0 ? trackingEvents.length : openedLogs.length;

                        const totalColorClass = isUrgent || isRejected
                            ? 'text-rose-600'
                            : 'text-emerald-700';

                        return (
                            <div
                                key={`m-${est.id}`}
                                className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${
                                    isUrgent || isRejected ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenQuickView(est)}
                                            className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                        >
                                            <FileText size={13} className="text-slate-400 shrink-0" />
                                            <span className="truncate">{est.code}</span>
                                        </button>
                                        <div className="flex items-center gap-1.5 mt-1 min-w-0">
                                            {est.customerId ? (
                                                <p className="text-xs font-semibold text-slate-800 truncate">
                                                    {est.customer?.name || 'Khách lẻ'}
                                                </p>
                                            ) : est.lead ? (
                                                <p className="text-xs font-semibold text-emerald-700 truncate flex items-center gap-1 min-w-0">
                                                    <span className="text-[9.5px] bg-emerald-50 text-emerald-700 px-1 py-0.2 rounded border border-emerald-200 font-mono font-bold shrink-0">
                                                        Cơ hội
                                                    </span>
                                                    <span className="truncate">
                                                        {est.lead.company || est.lead.contactName || est.lead.name}
                                                    </span>
                                                </p>
                                            ) : (
                                                <p className="text-xs font-medium text-slate-400 italic truncate">
                                                    Chưa liên kết
                                                </p>
                                            )}
                                            {totalViews > 0 ? (
                                                <Link
                                                    href={`/sales/estimates/${est.id}?tab=tracking`}
                                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-violet-50 text-violet-700 border border-violet-200/80 text-[9.5px] font-semibold shrink-0"
                                                >
                                                    <Eye size={9} /> {totalViews}x
                                                </Link>
                                            ) : logs.length > 0 ? (
                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200/80 text-[9.5px] font-medium shrink-0">
                                                    <Send size={9} /> Đã gửi
                                                </span>
                                            ) : null}
                                        </div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                        {statusLabel}
                                    </span>
                                </div>

                                {/* Tags Row (Tap to manage inline) */}
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {editingTagsEstimateId === est.id ? (
                                        <div className="flex items-center gap-1.5 w-full">
                                            <input
                                                autoFocus
                                                type="text"
                                                className="flex-1 min-w-0 text-xs px-2 py-1 border border-emerald-500 rounded-md outline-none focus:ring-1 focus:ring-emerald-500/30 bg-white"
                                                value={editingTagsValue}
                                                onChange={(e) => setEditingTagsValue(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') handleSaveTagsInline(est.id);
                                                    if (e.key === 'Escape') setEditingTagsEstimateId(null);
                                                }}
                                                placeholder="tag1, tag2..."
                                            />
                                            <button
                                                type="button"
                                                onClick={() => handleSaveTagsInline(est.id)}
                                                className="p-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer shrink-0"
                                                title="Lưu thẻ"
                                            >
                                                <CheckCircle2 size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingTagsEstimateId(null)}
                                                className="p-1 rounded-md bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                                                title="Hủy"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ) : est.tags && est.tags.trim() ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingTagsEstimateId(est.id);
                                                setEditingTagsValue(est.tags || '');
                                            }}
                                            className="inline-flex items-center gap-1.5 flex-wrap text-left cursor-pointer group"
                                            title="Nhấn để sửa thẻ"
                                        >
                                            <TagDisplay tagsString={est.tags} size="sm" />
                                            <span className="text-[10px] text-slate-400 group-hover:text-emerald-600 inline-flex items-center">
                                                <Edit2 size={10} />
                                            </span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingTagsEstimateId(est.id);
                                                setEditingTagsValue('');
                                            }}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed border-slate-200 bg-slate-50/70 text-[10px] font-medium text-slate-400 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                                        >
                                            <Plus size={10} /> Gắn thẻ
                                        </button>
                                    )}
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
                                        <span className={`font-mono font-bold block truncate ${totalColorClass}`}>
                                            {formatMoney(totalAmount)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                    <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                        {formatDate(est.date)}
                                        {est.validUntil && (
                                            <span className={isUrgent ? 'text-rose-500 font-medium' : ''}>
                                                {` • Hạn ${formatDate(est.validUntil)}`}
                                            </span>
                                        )}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                        {est.status === 'DRAFT' && (
                                            <button
                                                type="button"
                                                onClick={() => handleStatusChange(est.id, 'SENT')}
                                                className="px-2 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold cursor-pointer"
                                            >
                                                Gửi KH
                                            </button>
                                        )}
                                        {est.status === 'SENT' && (
                                            <button
                                                type="button"
                                                onClick={() => handleStatusChange(est.id, 'ACCEPTED')}
                                                className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                            >
                                                Chốt
                                            </button>
                                        )}
                                        {est.status === 'EXPIRED' && (
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(est)}
                                                className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                            >
                                                Tạo lại
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleOpenQuickView(est)}
                                            className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                        >
                                            Xem nhanh
                                        </button>
                                        <Link
                                            href={`/sales/estimates/${est.id}`}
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
                                {estimates.length === 0 ? t('estimates.emptyNoEstimates') : t('estimates.emptyNoMatch')}
                            </p>
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto pb-2">
                    <Table>
                        <thead className="bg-slate-50/80 border-b border-slate-200">
                            <tr>
                                <th className="py-3 px-2.5 w-9 text-center">
                                    <input
                                        type="checkbox"
                                        checked={allPageSelected}
                                        onChange={toggleSelectAllPage}
                                        aria-label="Chọn tất cả báo giá trên trang"
                                        className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                                    />
                                </th>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('code')}>
                                    <div className="flex items-center gap-1">
                                        {t('estimates.code')} {sortBy === 'code_asc' ? <ChevronUp size={13} /> : sortBy === 'code_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('date')}>
                                    <div className="flex items-center gap-1">
                                        {t('estimates.dateCreatedExpire')}
                                        {sortBy === 'date_asc' ? <ChevronUp size={13} /> : sortBy === 'date_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5">{t('estimates.customer')}</th>
                                <th className="hidden 2xl:table-cell text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5">{t('estimates.salesperson')}</th>
                                <th className="hidden 2xl:table-cell text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5">{t('estimates.tags')}</th>
                                <th className="text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5 cursor-pointer hover:text-primary transition-colors select-none whitespace-nowrap" onClick={() => handleSort('amount')}>
                                    <div className="flex items-center justify-end gap-1">
                                        {t('estimates.totalAmount')} {sortBy === 'amount_asc' ? <ChevronUp size={13} /> : sortBy === 'amount_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-center font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5 whitespace-nowrap">{t('estimates.status')}</th>
                                <th className="sticky right-0 z-10 bg-slate-50/95 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)] text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-2.5 whitespace-nowrap">{t('estimates.action')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.map((est: any) => {
                                const isExpired = est.status === 'EXPIRED';
                                const isSelected = selectedIds.includes(est.id);
                                return (
                                    <tr key={est.id} className={`hover:bg-slate-50/70 transition-colors ${isSelected ? 'bg-emerald-50/40' : isExpired ? 'bg-slate-50/50' : ''}`}>
                                        <td className="py-3 px-2.5 text-center">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelectRow(est.id)}
                                                aria-label={`Chọn báo giá ${est.code}`}
                                                className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
                                            />
                                        </td>
                                        <td className="py-3 px-3">
                                            <div className="flex items-center gap-1.5">
                                                <FileText size={15} className={`text-emerald-600 shrink-0 ${isExpired ? 'text-slate-400' : ''}`} />
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenQuickView(est)}
                                                    className={`font-semibold hover:text-emerald-700 hover:underline transition-colors block text-xs text-left cursor-pointer ${isExpired ? 'text-slate-500' : 'text-slate-900'}`}
                                                    title="Xem nhanh Báo giá (trượt từ bên phải)"
                                                >
                                                    {est.code}
                                                </button>
                                            </div>
                                            {(() => {
                                                const logs = est.EmailLog || [];
                                                const trackingEvents = est.trackingEvents || [];
                                                const openedLogs = logs.filter((l: any) => Boolean(l.openedAt));
                                                const totalViews = trackingEvents.length > 0 ? trackingEvents.length : openedLogs.length;

                                                if (totalViews > 0) {
                                                    const latestEvent = trackingEvents[0];
                                                    const latestTime = latestEvent?.createdAt || openedLogs[0]?.lastOpenedAt || openedLogs[0]?.openedAt;
                                                    const linkViewCount = trackingEvents.filter((e: any) => e.eventType === 'LINK_VIEW').length;
                                                    const emailCount = trackingEvents.filter((e: any) => e.eventType === 'EMAIL_OPEN' || e.eventType === 'EMAIL_CLICK').length;
                                                    const detailParts: string[] = [];
                                                    if (latestTime) detailParts.push(`Lần gần nhất: ${new Date(latestTime).toLocaleString('vi-VN')}`);
                                                    if (latestEvent?.eventType) {
                                                        detailParts.push(
                                                            latestEvent.eventType === 'LINK_VIEW'
                                                                ? 'Nguồn: Mở Link'
                                                                : latestEvent.eventType === 'EMAIL_CLICK'
                                                                ? 'Nguồn: Click Link Mail'
                                                                : 'Nguồn: Mở Email'
                                                        );
                                                    }
                                                    if (latestEvent?.os) detailParts.push(`OS: ${latestEvent.os}${latestEvent.browser ? ` (${latestEvent.browser})` : ''}`);
                                                    if (latestEvent?.ipAddress) detailParts.push(`IP: ${latestEvent.ipAddress}`);
                                                    if (linkViewCount > 0 || emailCount > 0) {
                                                        detailParts.push(`Chi tiết: ${linkViewCount} mở link, ${emailCount} mở/click mail`);
                                                    }

                                                    return (
                                                        <Link
                                                            href={`/sales/estimates/${est.id}?tab=tracking`}
                                                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200/80 text-[10px] font-semibold transition-colors"
                                                            title={detailParts.length > 0 ? detailParts.join('\n') : 'Khách đã xem báo giá'}
                                                        >
                                                            <Eye size={10} /> Đã xem ({totalViews}x)
                                                        </Link>
                                                    );
                                                }
                                                if (logs.length > 0) {
                                                    return (
                                                        <span
                                                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/80 text-[10px] font-medium"
                                                            title="Đã gửi email báo giá cho khách (chưa ghi nhận lượt mở)"
                                                        >
                                                            <Send size={10} /> Đã gửi mail
                                                        </span>
                                                    );
                                                }
                                                return null;
                                            })()}
                                        </td>
                                        <td className="py-3 px-3">
                                            <div className={`text-xs ${isExpired ? 'text-slate-500' : 'text-slate-700 font-medium'}`} suppressHydrationWarning>{formatDate(new Date(est.date))}</div>
                                            {est.validUntil && (
                                                <div className={`text-[11px] mt-0.5 flex items-center gap-1 ${isExpired ? 'text-rose-600 font-semibold' : 'text-rose-500'}`} title={t('estimates.validUntil')}>
                                                    <Calendar size={11} /> {t('estimates.validUntil')} {formatDate(est.validUntil)}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3 px-2.5 max-w-[190px]">
                                            {est.customerId ? (
                                                <Link href={`/customers/${est.customerId}`} className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline transition-colors block text-xs truncate" title={est.customer?.name}>
                                                    {est.customer?.name}
                                                </Link>
                                            ) : est.lead ? (
                                                <Link href={`/sales/leads/${est.lead.id}`} className="font-semibold text-emerald-700 hover:underline transition-colors block text-xs truncate" title={est.lead.name}>
                                                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200 mr-1 font-mono font-bold">Cơ hội</span>
                                                    {est.lead.company || est.lead.contactName || est.lead.name}
                                                </Link>
                                            ) : (
                                                <span className="text-xs text-slate-400 italic">Chưa liên kết</span>
                                            )}
                                        </td>
                                        <td className="hidden 2xl:table-cell py-3 px-2.5">
                                            <div className="flex items-center gap-2">
                                                <AvatarImage
                                                    src={est.salesperson?.avatar}
                                                    name={est.salesperson?.name}
                                                    className="w-6 h-6 bg-slate-100 border border-slate-200"
                                                />
                                                <span className="text-xs text-slate-700 font-medium truncate max-w-[110px]">{est.salesperson?.name || t('common.unassigned')}</span>
                                            </div>
                                        </td>
                                        <td className="hidden 2xl:table-cell py-3 px-2.5 max-w-[130px]">
                                            <TagDisplay tagsString={est.tags} />
                                        </td>
                                        <td className="py-3 px-2.5 text-right font-mono font-bold text-xs text-slate-900 whitespace-nowrap">{formatMoney(est.totalAmount)}</td>
                                        <td className="py-3 px-2.5 text-center whitespace-nowrap">
                                            <select
                                                className={`status-badge status-select appearance-none ${est.status === 'SENT' ? 'badge-info' :
                                                    est.status === 'ACCEPTED' ? 'badge-success' :
                                                        est.status === 'ORDERED' ? 'badge-purple' :
                                                            est.status === 'INVOICED' ? 'badge-teal' :
                                                                est.status === 'REJECTED' ? 'badge-danger' :
                                                                    est.status === 'EXPIRED' ? 'badge-expired cursor-not-allowed text-center' :
                                                                        est.status === 'DRAFT' ? 'badge-neutral' :
                                                                            'badge-warning'
                                                    }`}
                                                value={est.status}
                                                onChange={(e) => handleStatusChange(est.id, e.target.value)}
                                                title="Nhấn để đổi trạng thái"
                                                disabled={est.status === 'EXPIRED'}
                                                style={est.status === 'EXPIRED' ? { width: '130px', paddingRight: '10px', backgroundImage: 'none' } : {}}
                                            >
                                                <option value="DRAFT" className="bg-white text-gray-900">Bản Dự Thảo</option>
                                                <option value="SENT" className="bg-white text-gray-900">Đã Gửi KH</option>
                                                <option value="ACCEPTED" className="bg-white text-gray-900">Khách Chốt</option>
                                                <option value="ORDERED" className="bg-white text-gray-900">Đã Lên Đơn</option>
                                                <option value="INVOICED" className="bg-white text-gray-900">Đã Hóa Đơn</option>
                                                <option value="REJECTED" className="bg-white text-gray-900">Từ Chối</option>
                                                {est.status === 'EXPIRED' && <option value="EXPIRED" className="bg-white text-gray-900">Hết Hiệu Lực</option>}
                                            </select>
                                        </td>
                                        <td className="sticky right-0 z-10 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.10)] py-2.5 px-2 text-right whitespace-nowrap">
                                            <div className="flex justify-end items-center gap-1">
                                                <div className="flex items-center gap-0.5">
                                                    {est.status === 'DRAFT' && (
                                                        <button onClick={() => handleEdit(est)} title={t('estimates.edit')} className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors cursor-pointer">
                                                            <Edit2 size={14} />
                                                        </button>
                                                    )}
                                                    <button onClick={() => handleCopy(est)} title={t('estimates.copy')} className="hidden xl:inline-flex p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer">
                                                        <Copy size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenQuickView(est)}
                                                        title="Xem nhanh Báo giá (trượt từ bên phải)"
                                                        className="h-6 px-1.5 2xl:px-2 text-[10px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded inline-flex items-center gap-1 shadow-2xs transition-all cursor-pointer shrink-0"
                                                    >
                                                        <Eye size={13} />
                                                        <span className="hidden 2xl:inline">Xem nhanh</span>
                                                    </button>
                                                    <Link
                                                        href={`/sales/estimates/${est.id}`}
                                                        title="Xem chi tiết đầy đủ"
                                                        className="h-6 px-1.5 2xl:px-2 text-[10px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded inline-flex items-center gap-1 shadow-2xs transition-all shrink-0"
                                                    >
                                                        <ExternalLink size={13} />
                                                        <span className="hidden 2xl:inline">Chi tiết</span>
                                                    </Link>
                                                    <Link href={`/print/sales/estimate/${est.id}`} target="_blank" title={t('estimates.printPdf')} className="hidden 2xl:block p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors">
                                                        <Download size={14} />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => openSignedPublicUrl(`/public/sales/estimate/${est.id}`, est.id, 'SALES_ESTIMATE')}
                                                        title={t('estimates.publicUrl')}
                                                        className="p-1 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        <LinkIcon size={14} />
                                                    </button>
                                                    {est.status === 'DRAFT' && (
                                                        <button onClick={() => handleDelete(est.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer" title={t('estimates.delete')}>
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>

                                                {est.status === 'DRAFT' && (
                                                    <button onClick={() => handleStatusChange(est.id, 'SENT')} title={t('estimates.actionSend')} className="h-6 px-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50/90 border border-emerald-200/80 hover:bg-emerald-100 transition-colors hidden xl:flex items-center gap-1 rounded-md shrink-0 cursor-pointer">
                                                        {t('estimates.actionSendShort')}
                                                    </button>
                                                )}
                                                {est.status === 'SENT' && (
                                                    <button onClick={() => handleStatusChange(est.id, 'ACCEPTED')} className="h-6 px-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50/90 border border-emerald-200/80 hover:bg-emerald-100 transition-colors hidden xl:flex items-center gap-1 rounded-md shrink-0 cursor-pointer" title={t('estimates.actionAccept')}>
                                                        <Check size={12} /> {t('estimates.actionAcceptShort')}
                                                    </button>
                                                )}
                                                {(est.status === 'DRAFT' || est.status === 'SENT' || est.status === 'ACCEPTED') && (
                                                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50/70 p-0.5 shrink-0">
                                                        <button
                                                            onClick={() => setConvertOrderModalId(est.id)}
                                                            className="h-5 px-1.5 text-[10px] font-semibold text-indigo-700 hover:bg-white hover:shadow-2xs rounded transition-all flex items-center gap-0.5 cursor-pointer"
                                                            title={t('estimates.actionCreateOrder')}
                                                        >
                                                            <ArrowRightLeft size={10} /> Đơn
                                                        </button>
                                                        <div className="w-px bg-slate-200 my-0.5" />
                                                        <button
                                                            onClick={() => setConvertModalId(est.id)}
                                                            className="h-5 px-1.5 text-[10px] font-semibold text-amber-700 hover:bg-white hover:shadow-2xs rounded transition-all flex items-center gap-0.5 cursor-pointer"
                                                            title={t('estimates.actionCreateInvoice')}
                                                        >
                                                            <ArrowRightLeft size={10} /> HĐ
                                                        </button>
                                                    </div>
                                                )}
                                                {est.status === 'EXPIRED' && (
                                                    <button onClick={() => handleCopy(est)} className="h-6 px-2 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50/90 border border-emerald-200/80 hover:bg-emerald-100 transition-colors flex items-center gap-1 rounded-md shrink-0 cursor-pointer" title="Tạo một báo giá mới sao chép toàn bộ dữ liệu này">
                                                        <Copy size={12} /> Tạo Lại Mới
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {paginatedItems.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="py-12 text-center">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                                                <FileSearch size={22} />
                                            </div>
                                            <span className="font-semibold text-slate-700 text-xs">{estimates.length === 0 ? t('estimates.emptyNoEstimates') : t('estimates.emptyNoMatch')}</span>
                                            <span className="text-slate-400 text-[11.5px] max-w-xs">Thử thay đổi từ khóa hoặc bộ lọc để xem các báo giá khác</span>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </Table>
                </div>
                <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />
            </div>

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }}
                title={formData.id ? t('estimates.modalEditTitle') : t('estimates.modalCreateTitle')}
                maxWidth="1000px"
                confirmBeforeClose={formData.items.length > 0 || Boolean(formData.customerId) || Boolean(formData.leadId)}
                confirmCloseMessage="Báo giá đang nhập dữ liệu chưa lưu. Bạn chắc chắn muốn đóng?"
            >
                <div className="flex flex-col gap-4 py-1">
                    <div>
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{t('estimates.generalInfo')}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.estimateCode')}</label>
                                <input
                                    type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                    value={formData.code}
                                    onChange={e => setFormData({ ...formData, code: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.customer')} <span className="text-slate-400 font-normal">(hoặc chọn Cơ hội bên dưới)</span></label>
                                <SearchableSelect
                                    options={customers.map((c: any) => ({ value: c.id, label: c.name }))}
                                    value={formData.customerId}
                                    onChange={val => setFormData({ ...formData, customerId: val, leadId: '' })}
                                    placeholder={t('estimates.selectCustomer')}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.lead')}</label>
                                <SearchableSelect
                                    options={leads?.map((l: any) => ({ value: l.id, label: `${l.code ? `[${l.code}] ` : ''}${l.name}${l.company ? ` - ${l.company}` : ''}` })) || []}
                                    value={formData.leadId}
                                    onChange={val => {
                                        const selectedLead = leads?.find((l: any) => l.id === val);
                                        if (selectedLead && selectedLead.customerId) {
                                            setFormData({ ...formData, leadId: val, customerId: selectedLead.customerId });
                                        } else {
                                            setFormData({ ...formData, leadId: val });
                                        }
                                    }}
                                    placeholder={t('estimates.selectLead')}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Dự án liên kết</label>
                                <SearchableSelect
                                    options={projects?.map((p: any) => ({ value: p.id, label: p.code + ' - ' + p.name })) || []}
                                    value={formData.projectId}
                                    onChange={val => setFormData({ ...formData, projectId: val })}
                                    placeholder="Chọn dự án..."
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Mẫu báo giá</label>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {['STANDARD', 'DETAILED', 'WITH_IMAGES', 'PROJECT_BREAKDOWN'].map(tmpl => (
                                        <div
                                            key={tmpl}
                                            onClick={() => handleTemplateTypeChange(tmpl)}
                                            className={`cursor-pointer border rounded-lg py-1.5 px-2.5 text-center text-xs transition-all ${formData.templateType === tmpl ? 'border-primary bg-emerald-50 text-emerald-800 font-semibold ring-1 ring-emerald-500' : 'border-slate-200 hover:border-slate-300 text-slate-600 bg-slate-50/50'}`}
                                        >
                                            {tmpl === 'STANDARD'
                                                ? 'Tiêu Chuẩn'
                                                : tmpl === 'DETAILED'
                                                    ? 'Chi Tiết'
                                                    : tmpl === 'WITH_IMAGES'
                                                        ? 'Thiết bị (Có hình)'
                                                        : 'Công trình (Tách VT & N.Công)'}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.estimateDate')}</label>
                                    <input
                                        type="date" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                        value={formData.date}
                                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.validUntilDate')}</label>
                                    <input
                                        type="date" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                        value={formData.validUntil}
                                        onChange={e => setFormData({ ...formData, validUntil: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.salespersonReq')}</label>
                                    <SearchableSelect
                                        options={users?.map((u: any) => ({ value: u.id, label: u.name })) || []}
                                        value={formData.salespersonId}
                                        onChange={val => setFormData({ ...formData, salespersonId: val })}
                                        placeholder={t('estimates.selectSalesperson')}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.tags')}</label>
                                    <input
                                        type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400"
                                        value={formData.tags || ''}
                                        onChange={e => setFormData({ ...formData, tags: e.target.value })}
                                        placeholder={t('estimates.tagsPlaceholder')}
                                    />
                                </div>
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('estimates.notes')}</label>
                                <textarea
                                    rows={3}
                                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400 resize-y"
                                    value={formData.notes || ''}
                                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                    placeholder={t('estimates.notesPlaceholder')}
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Chi tiết Sản Phẩm</h3>
                        <div className="flex flex-col bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                            <div className="mb-3 flex items-center gap-4 border-b border-slate-100 pb-2.5">
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!isCustomProduct} onChange={() => setIsCustomProduct(false)} />
                                    <span>Chọn từ kho</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={isCustomProduct} onChange={() => setIsCustomProduct(true)} />
                                    <span>Nhập tự do ngoài hệ thống</span>
                                </label>
                                {isCustomProduct && (
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <label className={`flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold px-2 py-0.5 rounded-md border select-none transition-all ${saveToInventory ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70' : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'}`}>
                                            <input
                                                type="checkbox"
                                                checked={saveToInventory}
                                                onChange={(e) => {
                                                    const checked = e.target.checked;
                                                    setSaveToInventory(checked);
                                                    if (!checked) setIsCustomService(false);
                                                }}
                                                className="w-3.5 h-3.5 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                                            />
                                            <span>{saveToInventory ? '✨ Tự động lưu vào danh mục' : '⚡ Không lưu kho (Dùng 1 lần)'}</span>
                                        </label>
                                        {saveToInventory && (
                                            <label
                                                className={`flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold px-2 py-0.5 rounded-md border select-none transition-all ${isCustomService ? 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100/70' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                                                title="Dịch vụ chỉ ghi nhận thông tin vào danh mục, KHÔNG ghi nhận hay quản lý tồn kho"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isCustomService}
                                                    onChange={(e) => setIsCustomService(e.target.checked)}
                                                    className="w-3.5 h-3.5 rounded text-sky-600 focus:ring-sky-500 accent-sky-600 cursor-pointer"
                                                />
                                                <span>🛠️ Dịch vụ (Không ghi nhận tồn kho)</span>
                                            </label>
                                        )}
                                    </div>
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
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Tên Sản Phẩm</label>
                                    {!isCustomProduct ? (
                                        <SearchableSelect
                                            options={products.map((p: any) => ({ value: p.id, label: `${p.sku} - ${p.name}` }))}
                                            value={selectedProduct}
                                            onChange={handleProductSelect}
                                            placeholder="-- Chọn Sản Phẩm --"
                                        />
                                    ) : (
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400" placeholder="Nhập tên dịch vụ/sản phẩm..." value={customName} onChange={e => setCustomName(e.target.value)} />
                                    )}
                                </div>
                                {isCustomProduct && (
                                    <div className="w-full md:w-20">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">ĐVT</label>
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white text-center" placeholder="Đơn vị" value={customUnit} onChange={e => setCustomUnit(e.target.value)} />
                                    </div>
                                )}
                                <div className="w-full md:w-36">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                                        {isPriceInclusiveVat ? 'Đ.giá (gồm VAT)' : (formData.templateType === 'PROJECT_BREAKDOWN' ? 'Đ.giá vật tư' : 'Đơn giá')}
                                    </label>
                                    <input type="number" step="any" min="0" className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all text-slate-900 bg-white ${isPriceInclusiveVat ? 'border-emerald-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-emerald-50/20 font-semibold text-emerald-800' : 'border-slate-200 focus:border-primary focus:ring-1 focus:ring-primary/20'}`} value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-full md:w-24">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Thuế suất</label>
                                    <TaxRateSelect
                                        value={customTaxRate}
                                        onChange={(val) => setCustomTaxRate(val)}
                                    />
                                </div>
                                <div className="w-full md:w-16">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">SL</label>
                                    <input type="number" step="any" min="0.0001" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-slate-900 bg-white" value={qty} onChange={e => setQty(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-full md:w-20 flex flex-col items-center justify-center">
                                    <label className="block text-[10px] font-semibold text-slate-400 mb-1 uppercase tracking-wide text-center">T/Phần bộ?</label>
                                    <div className="h-[34px] flex items-center justify-center">
                                        <input type="checkbox" className="w-4 h-4 outline-none cursor-pointer accent-emerald-600 rounded" checked={isSubItem} onChange={e => setIsSubItem(e.target.checked)} />
                                    </div>
                                </div>
                                <Button onClick={handleAddItem} variant="secondary" className="w-full md:w-auto h-[34px] px-4 border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 shadow-2xs font-semibold text-xs rounded-lg flex items-center justify-center">Thêm</Button>
                            </div>

                            {/* Calculation preview when isPriceInclusiveVat is ON */}
                            {isPriceInclusiveVat && price > 0 && (
                                <div className="mb-3 p-2 bg-emerald-50/80 border border-emerald-200/80 rounded-lg text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-900 shadow-2xs animate-fadeIn">
                                    <div>💡 <strong>Giá đã gồm VAT:</strong> {formatMoney(price)}</div>
                                    <div>➔ <strong>Đơn giá trước thuế:</strong> <span className="font-bold text-blue-700">{formatMoney(calcPreTaxPrice(price, customTaxRate))}</span></div>
                                    <div>➔ <strong>Thuế suất:</strong> <TaxBadge rate={customTaxRate} /></div>
                                    <div>➔ <strong>Tiền thuế/SP:</strong> <span className="font-semibold text-amber-700">{formatMoney(price - calcPreTaxPrice(price, customTaxRate))}</span></div>
                                    <div>➔ <strong>Thành tiền ({qty} {isCustomProduct ? customUnit : (products.find((p: any) => p.id === selectedProduct)?.unit || 'Cái')}):</strong> <span className="font-bold text-emerald-700">{formatMoney((price + itemLaborPrice) * qty)}</span></div>
                                </div>
                            )}

                            {formData.templateType === 'DETAILED' && (
                                <div className="flex flex-col md:flex-row gap-2.5 md:items-end mb-3 bg-slate-50/70 p-2.5 rounded-lg border border-slate-200">
                                    <div className="w-full md:w-48">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Bảo hành</label>
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="VD: 12 tháng" value={itemWarranty} onChange={e => setItemWarranty(e.target.value)} />
                                    </div>
                                    <div className="w-full md:w-48">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Hãng SX</label>
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="VD: Sony, Dell, Hikvision..." value={itemManufacture} onChange={e => setItemManufacture(e.target.value)} />
                                    </div>
                                    <div className="text-[11px] text-slate-500 pb-1.5">
                                        Tự động điền từ kho nếu sản phẩm đã có thông tin; bạn có thể nhập hoặc sửa trực tiếp tại đây và trong bảng bên dưới.
                                    </div>
                                </div>
                            )}

                            {(formData.templateType === 'WITH_IMAGES' || formData.templateType === 'PROJECT_BREAKDOWN') && (
                                <div className="flex flex-col md:flex-row gap-2.5 md:items-end mb-3 bg-slate-50/70 p-2.5 rounded-lg border border-slate-200">
                                    {(formData.templateType === 'WITH_IMAGES' || formData.templateType === 'PROJECT_BREAKDOWN') && (
                                        <>
                                            <div className="w-full md:flex-1">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">Link ảnh <span className="text-slate-400 font-normal">(URL)</span></label>
                                                <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="https://..." value={itemImageUrl} onChange={e => setItemImageUrl(e.target.value)} />
                                            </div>
                                            <div className="w-full md:w-28">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">Hãng SX</label>
                                                <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="VD: Sony" value={itemManufacture} onChange={e => setItemManufacture(e.target.value)} />
                                            </div>
                                            <div className="w-full md:w-28">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">Xuất xứ</label>
                                                <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="VD: Nhật Bản" value={itemOrigin} onChange={e => setItemOrigin(e.target.value)} />
                                            </div>
                                            <div className="w-full md:w-28">
                                                <label className="block text-xs font-semibold text-slate-600 mb-1">Bảo hành</label>
                                                <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" placeholder="VD: 12 tháng" value={itemWarranty} onChange={e => setItemWarranty(e.target.value)} />
                                            </div>
                                        </>
                                    )}
                                    {formData.templateType === 'PROJECT_BREAKDOWN' && (
                                        <div className="w-full md:w-48">
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">Đ.giá nhân công <span className="text-slate-400 font-normal">(/1 {!isCustomProduct ? products.find((p: any) => p.id === selectedProduct)?.unit || customUnit : customUnit})</span></label>
                                            <input type="number" step="any" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white" value={itemLaborPrice} onChange={e => setItemLaborPrice(parseFloat(e.target.value) || 0)} />
                                        </div>
                                    )}
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Chi tiết Kỹ Thuật / Ghi chú cho khách hàng <span className="text-slate-400 font-normal">(In dưới tên SP)</span></label>
                                <div className="flex items-center gap-3 mb-1.5">
                                    <label className={`flex items-center gap-1.5 cursor-pointer text-xs font-medium ${isCustomProduct ? 'text-slate-400' : 'text-slate-700'}`}>
                                        <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={useInventoryDescription && !isCustomProduct} onChange={() => handleDescSourceChange(true)} disabled={isCustomProduct} />
                                        <span>Lấy mô tả từ kho</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-700">
                                        <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!useInventoryDescription || isCustomProduct} onChange={() => handleDescSourceChange(false)} />
                                        <span>Tự nhập mô tả</span>
                                    </label>
                                </div>
                                <textarea rows={2} className={`w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all resize-none text-xs ${useInventoryDescription && !isCustomProduct ? 'bg-slate-50 text-slate-500' : 'text-slate-900 bg-white placeholder:text-slate-400'}`} placeholder="Ghi chú thêm thông số, tính năng cho sản phẩm này..." value={customDescription} onChange={e => setCustomDescription(e.target.value)} disabled={useInventoryDescription && !isCustomProduct}></textarea>
                            </div>

                            {formData.items.length > 0 && (
                                <div className="border border-slate-200 rounded-xl overflow-x-auto border-t mt-3 pt-3">
                                    <div className="flex items-center justify-between px-2 pb-2 text-[11px] text-slate-500 font-medium">
                                        <span className="flex items-center gap-1.5">
                                            <GripVertical size={13} className="text-slate-400" />
                                            Kéo biểu tượng hoặc dùng mũi tên để sắp xếp thứ tự dòng sản phẩm
                                        </span>
                                        <span>Tổng {formData.items.length} dòng</span>
                                    </div>
                                    <table className="w-full min-w-[640px] text-xs bg-white text-left">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <tr>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-12">#</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider">Sản Phẩm</th>
                                                {formData.templateType === 'DETAILED' && (
                                                    <>
                                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-28">Bảo Hành</th>
                                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-28">Hãng SX</th>
                                                    </>
                                                )}
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-16">SL</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-28">{formData.templateType === 'PROJECT_BREAKDOWN' ? 'Đ.Giá Vật Tư' : 'Đ.Giá'}</th>
                                                {formData.templateType === 'PROJECT_BREAKDOWN' && (
                                                    <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-28">Đ.Giá N.Công</th>
                                                )}
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-20">Thuế</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-32">Thành Tiền</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-14"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {formData.items.map((item: any, i: number) => {
                                                const isDragging = draggedItemIndex === i;
                                                const isDragOver = dragOverItemIndex === i && draggedItemIndex !== i;
                                                return (
                                                    <tr
                                                        key={i}
                                                        draggable
                                                        onDragStart={(e) => handleItemDragStart(e, i)}
                                                        onDragOver={(e) => handleItemDragOver(e, i)}
                                                        onDrop={(e) => handleItemDrop(e, i)}
                                                        onDragEnd={handleItemDragEnd}
                                                        className={`transition-all duration-150 group ${item.isSubItem ? 'bg-slate-50/50' : 'bg-white'} ${
                                                            isDragging ? 'opacity-40 bg-indigo-50/60 scale-[0.99] border-dashed border-2 border-indigo-400' : 'hover:bg-slate-50/90'
                                                        } ${isDragOver ? 'border-t-2 border-t-indigo-500 bg-indigo-50/40' : ''}`}
                                                    >
                                                        <td className="p-2.5 text-center text-slate-400 align-middle">
                                                            <div className="flex items-center justify-center gap-0.5">
                                                                <button
                                                                    type="button"
                                                                    title="Kéo để đổi vị trí"
                                                                    className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-indigo-600 rounded transition-colors"
                                                                >
                                                                    <GripVertical size={14} />
                                                                </button>
                                                                <span className="font-mono text-[11px] text-slate-500 w-4">{i + 1}</span>
                                                            </div>
                                                        </td>
                                                        <td className="p-2.5 text-slate-800" style={item.isSubItem ? { paddingLeft: '1.5rem' } : {}}>
                                                            <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                                                                {item.isSubItem && <span className="text-slate-400">↳</span>}
                                                                <span className={item.isSubItem ? 'text-slate-600 font-medium' : ''}>{item.productName || item.customName}</span>
                                                                {(item.saveToInventory === false || item.isOneTime === true) && (
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200" title="Sản phẩm dùng 1 lần cho báo giá này, không lưu vào kho">
                                                                        ⚡ Dùng 1 lần (Không lưu kho)
                                                                    </span>
                                                                )}
                                                                {item.saveToInventory !== false && item.isOneTime !== true && item.isService && (
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200" title="Dịch vụ — chỉ ghi nhận thông tin, không quản lý tồn kho">
                                                                        🛠️ Dịch vụ
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {item.description && <div className="text-[11px] text-slate-500 mt-0.5 max-w-sm whitespace-pre-wrap">{item.description}</div>}
                                                            {(formData.templateType === 'WITH_IMAGES' || formData.templateType === 'PROJECT_BREAKDOWN') && (
                                                                <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap gap-2">
                                                                    {item.manufacture && <span>Hãng: <span className="font-medium text-slate-700">{item.manufacture}</span></span>}
                                                                    {item.origin && <span>XX: <span className="font-medium text-slate-700">{item.origin}</span></span>}
                                                                    {item.warranty && <span>BH: <span className="font-medium text-slate-700">{item.warranty}</span></span>}
                                                                </div>
                                                            )}
                                                        </td>
                                                        {formData.templateType === 'DETAILED' && (
                                                            <>
                                                                <td className="p-1.5 text-center align-middle">
                                                                    <input
                                                                        type="text"
                                                                        className="w-full h-7 border border-slate-200 rounded-md px-2 text-[11px] text-center text-slate-800 bg-white outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                                                        value={item.warranty || ''}
                                                                        onChange={(e) => handleUpdateItemField(i, 'warranty', e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="p-1.5 text-center align-middle">
                                                                    <input
                                                                        type="text"
                                                                        className="w-full h-7 border border-slate-200 rounded-md px-2 text-[11px] text-center text-slate-800 bg-white outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                                                        value={item.manufacture || ''}
                                                                        onChange={(e) => handleUpdateItemField(i, 'manufacture', e.target.value)}
                                                                    />
                                                                </td>
                                                            </>
                                                        )}
                                                        <td className="p-2.5 text-center text-slate-800 font-mono">
                                                            {item.quantity} <span className="text-[11px] text-slate-500 ml-0.5">{item.unit}</span>
                                                        </td>
                                                        <td className="p-2.5 text-right text-slate-700 font-mono">{formatMoney(item.unitPrice)}</td>
                                                        {formData.templateType === 'PROJECT_BREAKDOWN' && (
                                                            <td className="p-2.5 text-right text-emerald-700 font-mono">{formatMoney(item.laborPrice || 0)}</td>
                                                        )}
                                                        <td className="p-2.5 text-center bg-slate-50/50 border-x border-slate-100">
                                                            <TaxBadge rate={item.taxRate} />
                                                        </td>
                                                        <td className="p-2.5 text-right font-bold text-slate-900 font-mono">{formatMoney(item.totalPrice)}</td>
                                                        <td className="p-2.5 text-center">
                                                            <div className="flex items-center justify-center gap-1">
                                                                <div className="flex flex-col opacity-0 group-hover:opacity-100 transition-opacity">
                                                                    <button
                                                                        type="button"
                                                                        disabled={i === 0}
                                                                        onClick={() => moveItem(i, 'up')}
                                                                        className="p-0.5 text-slate-400 hover:text-indigo-600 disabled:opacity-20 disabled:hover:text-slate-400 rounded transition-colors"
                                                                        title="Di chuyển lên"
                                                                    >
                                                                        <ChevronUp size={11} />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={i === formData.items.length - 1}
                                                                        onClick={() => moveItem(i, 'down')}
                                                                        className="p-0.5 text-slate-400 hover:text-indigo-600 disabled:opacity-20 disabled:hover:text-slate-400 rounded transition-colors"
                                                                        title="Di chuyển xuống"
                                                                    >
                                                                        <ChevronDown size={11} />
                                                                    </button>
                                                                </div>
                                                                <button type="button" onClick={() => handleEditItem(i)} className="text-blue-600 hover:text-blue-800 p-1 hover:bg-blue-50 rounded transition-colors" title="Sửa dòng này"><Edit2 size={13} /></button>
                                                                <button type="button" onClick={() => handleRemoveItem(i)} className="text-rose-500 hover:text-rose-700 p-1 hover:bg-rose-50 rounded transition-colors" title="Xóa"><Trash2 size={13} /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot className="bg-slate-50 border-t border-slate-200 text-slate-700 text-xs">
                                            <tr>
                                                <td colSpan={formData.templateType === 'DETAILED' ? 7 : formData.templateType === 'PROJECT_BREAKDOWN' ? 6 : 5} className="p-2.5 text-right">{t('estimates.subTotal')}</td>
                                                <td className="p-2.5 text-right font-medium font-mono">{formatMoney(formData.subTotal || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                            <tr>
                                                <td colSpan={formData.templateType === 'DETAILED' ? 7 : formData.templateType === 'PROJECT_BREAKDOWN' ? 6 : 5} className="p-2.5 text-right">{t('estimates.totalTax')}</td>
                                                <td className="p-2.5 text-right font-medium text-slate-500 font-mono">{formatMoney(formData.taxAmount || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                            <tr className="border-t border-slate-200">
                                                <td colSpan={formData.templateType === 'DETAILED' ? 7 : formData.templateType === 'PROJECT_BREAKDOWN' ? 6 : 5} className="p-2.5 text-right font-bold text-xs">{t('estimates.grandTotal')}</td>
                                                <td className="p-2.5 text-right font-bold text-emerald-700 text-sm font-mono">{formatMoney(formData.totalAmount || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="sticky -bottom-4 sm:-bottom-5 -mx-4 sm:-mx-5 px-4 sm:px-5 py-3 bg-white/95 backdrop-blur-md border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-20 shadow-[0_-4px_12px_rgba(15,23,42,0.05)]">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <div>
                                <span className="text-slate-500">Tổng thanh toán: </span>
                                <span className="font-bold text-sm font-mono text-emerald-700">{formatMoney(formData.totalAmount || 0)}</span>
                            </div>
                            {isAdminOrManager && formData.items.length > 0 && (
                                <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                                    estimatedMarginStats.marginPct < 10
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : estimatedMarginStats.marginPct < 20
                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}>
                                    {estimatedMarginStats.marginPct < 10 ? <AlertTriangle size={12} /> : <TrendingUp size={12} />}
                                    <span>
                                        Lãi gộp ước tính: {formatMoney(estimatedMarginStats.grossProfit)} ({estimatedMarginStats.marginPct.toFixed(1)}%)
                                    </span>
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-center gap-2 shrink-0">
                            <Button onClick={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }} variant="secondary" className="w-full sm:w-auto px-4 h-9 text-xs border-slate-300 shadow-2xs text-slate-700 font-semibold bg-white hover:bg-slate-50 rounded-xl flex justify-center items-center">{t('estimates.btnCancel')}</Button>
                            <Button onClick={handleSave} className="w-full sm:w-auto flex justify-center items-center gap-1.5 px-5 h-9 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 shadow-2xs transition-all text-white rounded-xl">
                                <Save size={14} /> <span>{t('estimates.btnSave')}</span>
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>
            {/* Quick View Drawer */}
            <SalesEstimateQuickViewDrawer
                isOpen={!!quickViewEstimate}
                onClose={() => setQuickViewEstimate(null)}
                estimate={quickViewEstimate}
                settings={settings}
                onStatusChange={(id: string, newStatus: string) => handleStatusChange(id, newStatus)}
                onEdit={(est: any) => {
                    setQuickViewEstimate(null);
                    handleEdit(est);
                }}
                onCopy={(est: any) => {
                    setQuickViewEstimate(null);
                    handleCopy(est);
                }}
                onConvertToOrder={(id: string) => setConvertOrderModalId(id)}
                onConvertToInvoice={(id: string) => setConvertModalId(id)}
                onEstimateLoaded={(updated: any) => {
                    setEstimates((prev: any[]) => prev.map((e: any) => e.id === updated.id ? updated : e));
                }}
            />

            {/* Convert Modal */}
            <Modal isOpen={!!convertModalId} onClose={() => !isConverting && setConvertModalId(null)} title="Xác nhận Lên Hóa Đơn">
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
                            onClick={() => setConvertModalId(null)}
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
            <Modal isOpen={!!convertOrderModalId} onClose={() => !isConvertingOrder && setConvertOrderModalId(null)} title="Xác nhận Lên Đơn Đặt Hàng">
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
                            onClick={() => setConvertOrderModalId(null)}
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
                            disabled={isActioning}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                        >
                            Hủy bỏ
                        </button>
                        <button
                            type="button"
                            className={`h-9 px-4 text-xs font-semibold text-white rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[104px] transition-colors cursor-pointer disabled:opacity-50 ${
                                actionModal?.title?.toLowerCase().includes('xóa') || actionModal?.title?.toLowerCase().includes('hủy')
                                    ? 'bg-rose-600 hover:bg-rose-700'
                                    : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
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
                            disabled={isActioning}
                        >
                            {isActioning ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang xử lý...</span>
                                </>
                            ) : 'Xác nhận'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
