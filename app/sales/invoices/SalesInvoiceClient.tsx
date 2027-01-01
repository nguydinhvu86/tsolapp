'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@/app/components/ui/Card';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Button } from '@/app/components/ui/Button';
import { Modal } from '@/app/components/ui/Modal';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { Plus, Barcode, Edit2, Trash2, Save, X, Printer, Search, Calendar, PackageCheck, Eye, Download, LinkIcon, CheckCircle2, FileSearch, LayoutList, FileText, ChevronUp, ChevronDown, Undo2, XCircle, AlertTriangle, Info, ShieldAlert, Copy, Clock, ArrowUpDown, Repeat, CalendarClock, GripVertical, ExternalLink, BarChart3 } from 'lucide-react';
import { submitSalesInvoice, approveSalesInvoice, deleteSalesInvoice, updateSalesInvoice, cancelSalesInvoice, updateSalesInvoiceStatus, restoreSalesInvoice, updateSalesInvoiceTags, getSalesInvoiceById } from './actions';
import { formatMoney, formatDate, formatTaxRate, calcPreTaxPrice, calcTaxAmount } from '@/lib/utils/formatters';
import { TaxRateSelect, TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { useTranslation } from '@/app/i18n/LanguageContext';
import { AvatarImage } from '@/app/components/ui/AvatarImage';
import { SalesInvoiceAnalyticsBar } from './SalesInvoiceAnalyticsBar';
import { SalesStatusStrip } from '../components/SalesStatusStrip';
import { SalesInvoiceQuickViewDrawer } from './SalesInvoiceQuickViewDrawer';
import { forceUnlockScroll } from '@/lib/utils/scrollLock';
import { openSignedPublicUrl } from '@/lib/copy-public-link';
import SerialSelectModal from '@/app/components/inventory/SerialSelectModal';

export default function SalesInvoiceClient({ initialInvoices, customers, products, orders, nextCode, initialAction, initialCustomerId, users, currentUserId, isAdminOrManager, settings }: any) {
    const { t } = useTranslation();
    const router = useRouter();
    const [invoices, setInvoices] = useState(initialInvoices);
    const [isFormOpen, setIsFormOpen] = useState(initialAction === 'new');
    const [showAnalytics, setShowAnalytics] = useState(true);
    const [quickViewInvoice, setQuickViewInvoice] = useState<any | null>(null);

    // Generic Action Modal State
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

    const cleanUrlActionParams = () => {
        if (typeof window === 'undefined') return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('action') || url.searchParams.has('edit') || url.searchParams.has('copy') || url.searchParams.has('customerId')) {
                url.searchParams.delete('action');
                url.searchParams.delete('edit');
                url.searchParams.delete('copy');
                url.searchParams.delete('customerId');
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
        if (!isFormOpen && !actionModal && !quickViewInvoice) {
            forceUnlockScroll();
        }
    }, [isFormOpen, actionModal, quickViewInvoice]);

    useEffect(() => {
        return () => {
            forceUnlockScroll();
        };
    }, []);

    // Tags Inline Edit State
    const [editingTagsInvoiceId, setEditingTagsInvoiceId] = useState<string | null>(null);
    const [editingTagsValue, setEditingTagsValue] = useState<string>('');

    // Filters & Sort
    const [statusFilter, setStatusFilter] = useState(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('filter') || 'ALL' : 'ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortBy, setSortBy] = useState('createdAt_desc');

    const handleSort = (key: string) => {
        if (sortBy === `${key}_desc`) {
            setSortBy(`${key}_asc`);
        } else {
            setSortBy(`${key}_desc`);
        }
    };

    // Derived states
    const confirmedOrders = orders.filter((o: any) => o.status === 'CONFIRMED' || o.status === 'COMPLETED');

    // Handle timezone offset to get correct local date string (YYYY-MM-DD)
    const getLocalDateStr = (d: Date) => {
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split('T')[0];
    };

    const [formData, setFormData] = useState<any>({
        code: nextCode,
        customerId: initialCustomerId || '',
        orderId: '',
        salespersonId: currentUserId || '',
        date: getLocalDateStr(new Date()),
        dueDate: getLocalDateStr(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
        notes: '',
        status: 'DRAFT',
        tags: '',
        subTotal: 0,
        taxAmount: 0,
        totalAmount: 0,
        items: []
    });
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
    const [serialModalOpen, setSerialModalOpen] = useState(false);
    const [currentSerials, setCurrentSerials] = useState<string[]>([]);
    const [editingItemSerialIndex, setEditingItemSerialIndex] = useState<number | null>(null);

    const handleOpenItemSerials = (index: number) => {
        setEditingItemSerialIndex(index);
        setSerialModalOpen(true);
    };

    const handleSaveSerials = (savedSerials: string[]) => {
        if (editingItemSerialIndex !== null) {
            setFormData((prev: any) => {
                const next = [...prev.items];
                next[editingItemSerialIndex] = {
                    ...next[editingItemSerialIndex],
                    serials: savedSerials
                };
                return { ...prev, items: next };
            });
            setEditingItemSerialIndex(null);
            toast.success(`Đã chọn ${savedSerials.length} số serial xuất bán.`);
        } else {
            setCurrentSerials(savedSerials);
            toast.success(`Đã chọn ${savedSerials.length} số serial xuất bán.`);
        }
    };

    // Tất cả các số serial đã gán cho các dòng khác trong hóa đơn (tránh chọn trùng cho 2 sản phẩm)
    const otherSelectedSerials = useMemo(() => {
        const list: string[] = [];
        (formData.items || []).forEach((it: any, idx: number) => {
            if (idx !== editingItemSerialIndex && it.serials) {
                try {
                    const arr = Array.isArray(it.serials) ? it.serials : JSON.parse(it.serials);
                    if (Array.isArray(arr)) {
                        list.push(...arr);
                    }
                } catch {}
            }
        });
        return list;
    }, [formData.items, editingItemSerialIndex]);

    // Due Date Suggestion State
    const [dueTermDays, setDueTermDays] = useState<number | 'custom'>(7);
    const [customDueDays, setCustomDueDays] = useState<number>(7);

    // Recurrence State
    const [isRecurring, setIsRecurring] = useState<boolean>(false);
    const [recurrencePeriod, setRecurrencePeriod] = useState<number>(1); // Default 1 month
    const [customRecurrenceMonths, setCustomRecurrenceMonths] = useState<number>(1);
    const [recurrenceCount, setRecurrenceCount] = useState<number>(2);

    const handleSelectDueTerm = (days: number | 'custom') => {
        setDueTermDays(days);
        if (days !== 'custom') {
            const base = new Date(formData.date || new Date());
            base.setDate(base.getDate() + days);
            setFormData((prev: any) => ({ ...prev, dueDate: getLocalDateStr(base) }));
        } else {
            const base = new Date(formData.date || new Date());
            base.setDate(base.getDate() + (customDueDays || 7));
            setFormData((prev: any) => ({ ...prev, dueDate: getLocalDateStr(base) }));
        }
    };

    const handleCustomDueDaysChange = (val: number) => {
        setCustomDueDays(val);
        setDueTermDays('custom');
        const base = new Date(formData.date || new Date());
        base.setDate(base.getDate() + val);
        setFormData((prev: any) => ({ ...prev, dueDate: getLocalDateStr(base) }));
    };

    const handleDateChange = (newDateStr: string) => {
        const base = new Date(newDateStr);
        let updatedDueDate = formData.dueDate;
        if (typeof dueTermDays === 'number') {
            const dueBase = new Date(base);
            dueBase.setDate(dueBase.getDate() + dueTermDays);
            updatedDueDate = getLocalDateStr(dueBase);
        } else if (dueTermDays === 'custom' && customDueDays) {
            const dueBase = new Date(base);
            dueBase.setDate(dueBase.getDate() + customDueDays);
            updatedDueDate = getLocalDateStr(dueBase);
        }
        setFormData((prev: any) => ({ ...prev, date: newDateStr, dueDate: updatedDueDate }));
    };

    const handleDueDateChange = (newDueDateStr: string) => {
        setFormData((prev: any) => ({ ...prev, dueDate: newDueDateStr }));
        if (formData.date && newDueDateStr) {
            const diff = Math.round((new Date(newDueDateStr).getTime() - new Date(formData.date).getTime()) / (1000 * 3600 * 24));
            if ([7, 15, 30, 45].includes(diff)) {
                setDueTermDays(diff);
            } else if (diff >= 0) {
                setDueTermDays('custom');
                setCustomDueDays(diff);
            }
        }
    };

    // Preview Recurring Dates
    const previewRecurringDates = useMemo(() => {
        if (!isRecurring || !formData.date) return [];
        const count = Math.max(2, Math.min(24, parseInt(recurrenceCount as any) || 2));
        const freqMonths = recurrencePeriod === -1 ? (parseInt(customRecurrenceMonths as any) || 1) : recurrencePeriod;
        
        const baseDate = new Date(formData.date);
        const baseDueDate = formData.dueDate ? new Date(formData.dueDate) : null;
        let dueDiffDays = 7;
        if (baseDueDate) {
            dueDiffDays = Math.round((baseDueDate.getTime() - baseDate.getTime()) / (1000 * 3600 * 24));
        }

        const list = [];
        for (let i = 0; i < count; i++) {
            const d = new Date(baseDate);
            d.setMonth(d.getMonth() + i * freqMonths);
            
            let dueD = null;
            if (baseDueDate) {
                dueD = new Date(d);
                dueD.setDate(dueD.getDate() + dueDiffDays);
            }

            list.push({
                index: i + 1,
                date: d.toISOString().split('T')[0],
                dueDate: dueD ? dueD.toISOString().split('T')[0] : null,
                isFirst: i === 0
            });
        }
        return list;
    }, [isRecurring, formData.date, formData.dueDate, recurrencePeriod, customRecurrenceMonths, recurrenceCount]);

    const handleOpenCreate = () => {
        setFormData({
            code: nextCode,
            customerId: '',
            orderId: '',
            salespersonId: currentUserId || '',
            date: getLocalDateStr(new Date()),
            dueDate: getLocalDateStr(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
            notes: '',
            status: 'DRAFT',
            tags: '',
            subTotal: 0,
            taxAmount: 0,
            totalAmount: 0,
            items: []
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
                                        setCurrentSerials([]);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);
        setIsSubItem(false);
        setIsPriceInclusiveVat(false);
        setCurrentSerials([]);
        setDueTermDays(7);
        setCustomDueDays(7);
        setIsRecurring(false);
        setRecurrencePeriod(1);
        setCustomRecurrenceMonths(1);
        setRecurrenceCount(2);
        setIsFormOpen(true);
    };

    const handleEdit = (inv: any) => {
        const mappedItems = inv.items ? inv.items.map((i: any) => {
            let itemSerials: string[] = [];
            if (i.serials) {
                try {
                    itemSerials = Array.isArray(i.serials) ? i.serials : JSON.parse(i.serials);
                } catch (e) {}
            }
            return {
                productId: i.productId,
                productName: i.customName || i.product?.name || i.productName || '',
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
                serials: itemSerials
            };
        }) : [];

        const calcSubTotal = mappedItems.reduce((acc: number, curr: any) => acc + (curr.quantity * curr.unitPrice), 0);
        const calcTaxAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
        const calcTotalAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

        setFormData({
            id: inv.id,
            code: inv.code || '',
            customerId: inv.customerId || '',
            orderId: inv.orderId || '',
            salespersonId: inv.salespersonId || inv.creatorId || currentUserId || '',
            date: inv.date ? getLocalDateStr(new Date(inv.date)) : getLocalDateStr(new Date()),
            dueDate: inv.dueDate ? getLocalDateStr(new Date(inv.dueDate)) : '',
            notes: inv.notes || '',
            status: inv.status || 'DRAFT',
            tags: inv.tags || '',
            subTotal: calcSubTotal,
            taxAmount: calcTaxAmount,
            totalAmount: calcTotalAmount,
            items: mappedItems
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
                                        setCurrentSerials([]);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);
        setIsSubItem(false);
        setIsRecurring(false);
        if (inv.date && inv.dueDate) {
            const diff = Math.round((new Date(inv.dueDate).getTime() - new Date(inv.date).getTime()) / (1000 * 3600 * 24));
            if ([7, 15, 30, 45].includes(diff)) {
                setDueTermDays(diff);
            } else if (diff >= 0) {
                setDueTermDays('custom');
                setCustomDueDays(diff);
            }
        }
        setIsFormOpen(true);
    };

    const handledInvoiceUrlParamRef = useRef<string | null>(null);

    const handleCopy = (inv: any) => {
        const mappedItems = inv.items ? inv.items.map((i: any) => ({
            productId: i.productId,
            productName: i.customName || i.product?.name || i.productName || '',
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
            isService: i.product?.type === 'SERVICE'
        })) : [];

        const calcSubTotal = mappedItems.reduce((acc: number, curr: any) => acc + (curr.quantity * curr.unitPrice), 0);
        const calcTaxAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
        const calcTotalAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

        const today = new Date();
        let nextDueDate = getLocalDateStr(new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000));
        let nextDueTerm: number | 'custom' = 7;
        let nextCustomDays = 7;
        if (inv.date && inv.dueDate) {
            const diffDays = Math.round((new Date(inv.dueDate).getTime() - new Date(inv.date).getTime()) / (1000 * 3600 * 24));
            if (diffDays > 0 && diffDays <= 365) {
                nextDueDate = getLocalDateStr(new Date(today.getTime() + diffDays * 24 * 60 * 60 * 1000));
                if ([7, 15, 30, 45].includes(diffDays)) {
                    nextDueTerm = diffDays;
                } else {
                    nextDueTerm = 'custom';
                    nextCustomDays = diffDays;
                }
            }
        }

        setFormData({
            code: nextCode,
            customerId: inv.customerId || '',
            orderId: inv.orderId || '',
            salespersonId: currentUserId || '',
            date: getLocalDateStr(today),
            dueDate: nextDueDate,
            notes: inv.notes || '',
            status: 'DRAFT',
            tags: inv.tags || '',
            subTotal: calcSubTotal,
            taxAmount: calcTaxAmount,
            totalAmount: calcTotalAmount,
            items: mappedItems
        });
        setDueTermDays(nextDueTerm);
        setCustomDueDays(nextCustomDays);
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsCustomProduct(false);
        setCurrentSerials([]);
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCustomTaxRate(0);
        setIsSubItem(false);
        setIsFormOpen(true);
    };

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const editId = params.get('edit');
        const copyId = params.get('copy');
        const paramKey = editId ? `edit:${editId}` : copyId ? `copy:${copyId}` : null;
        if (!paramKey || handledInvoiceUrlParamRef.current === paramKey) return;

        handledInvoiceUrlParamRef.current = paramKey;

        const run = async () => {
            const targetId = editId || copyId!;
            let targetInv = invoices.find((inv: any) => inv.id === targetId);
            if (!targetInv || !targetInv.items) {
                const res = await getSalesInvoiceById(targetId);
                if (res?.success && res.data) {
                    targetInv = res.data;
                }
            }
            if (!targetInv) {
                toast.error('Không tìm thấy hóa đơn để thao tác.');
                cleanUrlActionParams();
                return;
            }
            if (editId) {
                if (targetInv.status !== 'CANCELLED') {
                    handleEdit(targetInv);
                } else {
                    toast.warning('Không thể điều chỉnh hóa đơn đã hủy.');
                }
            } else {
                handleCopy(targetInv);
            }
            cleanUrlActionParams();
        };

        run();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoices]);

    const handleOrderSelect = (orderId: string) => {
        const order = orders.find((o: any) => o.id === orderId);
        if (!order) {
            setFormData({ ...formData, orderId: '', items: [], subTotal: 0, taxAmount: 0, totalAmount: 0 });
            return;
        }

        const mappedItems = order.items.map((i: any) => ({
            productId: i.productId,
            productName: i.customName || i.product?.name || i.productName || '',
            customName: i.customName || '',
            description: i.description,
            unit: i.product?.unit || i.unit || '',
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate,
            taxAmount: i.taxAmount || 0,
            totalPrice: i.totalPrice,
            isSubItem: i.isSubItem || false,
            saveToInventory: Boolean(i.productId),
            isOneTime: !i.productId,
            isService: i.product?.type === 'SERVICE'
        }));

        setFormData({
            ...formData,
            orderId: order.id,
            customerId: order.customerId,
            salespersonId: order.creatorId || currentUserId || '',
            items: mappedItems,
            subTotal: order.subTotal || 0,
            taxAmount: order.taxAmount || 0,
            totalAmount: order.totalAmount || 0
        });
    };

    const handleProductSelect = (pid: string) => {
        const prod = products.find((p: any) => p.id === pid);
        setSelectedProduct(pid);
        setCurrentSerials([]); // Reset serial khi chuyển đổi sản phẩm
        setPrice(prod ? prod.salePrice : 0);
        setCustomTaxRate(prod ? (prod.taxRate !== undefined ? prod.taxRate : 0) : 0);
        if (useInventoryDescription) {
            setCustomDescription(prod?.description || '');
        }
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
                toast.warning('Vui lòng nhập tên sản phẩm tự do');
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
        const baseTotal = qty * effectiveUnitPrice;
        const taxItemAmount = calcTaxAmount(baseTotal, taxRate);
        const total = isPriceInclusiveVat ? (qty * price) : (baseTotal + taxItemAmount);

        setFormData((prev: any) => {
            const newItems = [...prev.items, {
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
                serials: currentSerials
            }];

            const calcSubTotal = newItems.reduce((acc: number, curr: any) => acc + (curr.quantity * curr.unitPrice), 0);
            const calcTaxAmountSum = newItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
            const calcTotalAmount = newItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

            return {
                ...prev,
                items: newItems,
                subTotal: calcSubTotal,
                taxAmount: calcTaxAmountSum,
                totalAmount: calcTotalAmount
            };
        });

        setSelectedProduct('');
        setCustomName('');
        setCustomDescription('');
        setCustomUnit('Cái');
        setCurrentSerials([]); // Reset serial sau khi thêm dòng
        setQty(1);
        setPrice(0);
        setIsSubItem(false);
        setSaveToInventory(true);
        setIsCustomService(false);
        setIsPriceInclusiveVat(false);
    };

    const handleRemoveItem = (index: number) => {
        setFormData((prev: any) => {
            const newItems = [...prev.items];
            newItems.splice(index, 1);

            const calcSubTotal = newItems.reduce((acc: number, curr: any) => acc + (curr.quantity * curr.unitPrice), 0);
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
                                        setCurrentSerials([]);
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
                                        setCurrentSerials([]);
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
        let itemSerials: string[] = [];
        if (item.serials) {
            try {
                itemSerials = Array.isArray(item.serials) ? item.serials : JSON.parse(item.serials);
            } catch {}
        }
        setCurrentSerials(itemSerials);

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
        for (let i = 0; i < formData.items.length; i++) {
            const it = formData.items[i];
            if (it.serials && it.serials.length > 0) {
                if (it.serials.length !== it.quantity) {
                    toast.error(`Sản phẩm "${it.productName || it.customName}" có số lượng bán là ${it.quantity} nhưng mới chọn ${it.serials.length} mã serial. Vui lòng chọn đúng ${it.quantity} mã serial hoặc bấm "Bỏ Serial" nếu không muốn gắn serial cho mặt hàng này!`);
                    return;
                }
            }
        }
        if (!formData.customerId || formData.items.length === 0) {
            toast.info(t('invoices.alertSelectCustomer'));
            return;
        }

        const payload = {
            ...formData,
            recurrence: !formData.id && isRecurring ? {
                isRecurring: true,
                frequencyMonths: recurrencePeriod === -1 ? (customRecurrenceMonths || 1) : recurrencePeriod,
                count: Math.max(2, parseInt(recurrenceCount as any) || 2)
            } : undefined
        };

        let res;
        if (formData.id) {
            res = await updateSalesInvoice(formData.id, payload);
        } else {
            res = await submitSalesInvoice('system', payload);
        }

        if (res.success) {
            if (formData.id) {
                setInvoices(invoices.map((inv: any) => inv.id === formData.id ? res.data : inv));
            } else {
                const recInvs = (res as any).recurringInvoices;
                const newInvoices = recInvs && recInvs.length > 0 
                    ? [res.data, ...recInvs, ...invoices]
                    : [res.data, ...invoices];
                setInvoices(newInvoices);
            }
            cleanUrlActionParams();
            forceUnlockScroll();
            setIsFormOpen(false);
            router.refresh();
        } else {
            toast.error(t('invoices.alertErrorGeneric') + res.error);
        }
    };

    const handleSaveAndApprove = async () => {
        for (let i = 0; i < formData.items.length; i++) {
            const it = formData.items[i];
            if (it.serials && it.serials.length > 0) {
                if (it.serials.length !== it.quantity) {
                    toast.error(`Sản phẩm "${it.productName || it.customName}" có số lượng bán là ${it.quantity} nhưng mới chọn ${it.serials.length} mã serial. Vui lòng chọn đúng ${it.quantity} mã serial hoặc bấm "Bỏ Serial" nếu không muốn gắn serial cho mặt hàng này!`);
                    return;
                }
            }
        }
        if (!formData.customerId || formData.items.length === 0) {
            toast.info(t('invoices.alertSelectCustomer'));
            return;
        }

        setActionModal({
            isOpen: true,
            title: t('invoices.alertSaveDuyetTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Save size={24} /></div>,
            message: (
                <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-1.5 mt-0">{t('invoices.alertSaveDuyetMsgTitle')}</h4>
                    <p className="text-[13px] text-slate-600 leading-relaxed mb-3" dangerouslySetInnerHTML={{ __html: t('invoices.alertSaveDuyetMsg') }}></p>
                </div>
            ),
            confirmLabel: t('invoices.alertSaveDuyetConfirm'),
            confirmVariant: 'primary',
            action: async () => {
                const isAlreadyIssued = formData.id && formData.status && formData.status !== 'DRAFT';
                const payload = {
                    ...formData,
                    status: formData.id ? formData.status : 'DRAFT',
                    recurrence: !formData.id && isRecurring ? {
                        isRecurring: true,
                        frequencyMonths: recurrencePeriod === -1 ? (customRecurrenceMonths || 1) : recurrencePeriod,
                        count: Math.max(2, parseInt(recurrenceCount as any) || 2)
                    } : undefined
                };

                let res;
                if (formData.id) {
                    res = await updateSalesInvoice(formData.id, payload);
                } else {
                    res = await submitSalesInvoice('system', payload);
                }

                if (res.success) {
                    const invoiceId = formData.id || (res as any).data.id;

                    if (isAlreadyIssued) {
                        toast.success('Cập nhật hóa đơn và đồng bộ kho thành công!');
                        setInvoices(invoices.map((inv: any) => inv.id === formData.id ? res.data : inv));
                        cleanUrlActionParams();
                        forceUnlockScroll();
                        setIsFormOpen(false);
                        router.refresh();
                    } else {
                        const approveRes = await approveSalesInvoice(invoiceId, 'system');

                        if (approveRes.success) {
                            toast.success(t('invoices.alertSuccessSaveDuyet'));
                            if (formData.id) {
                                setInvoices(invoices.map((inv: any) => inv.id === formData.id ? approveRes.data : inv));
                            } else {
                                const recInvs = (res as any).recurringInvoices;
                                const newInvoices = recInvs && recInvs.length > 0 
                                    ? [approveRes.data, ...recInvs, ...invoices]
                                    : [approveRes.data, ...invoices];
                                setInvoices(newInvoices);
                            }
                            cleanUrlActionParams();
                            forceUnlockScroll();
                            setIsFormOpen(false);
                            router.refresh();
                        } else {
                            toast.error(t('invoices.alertErrorSaveDuyet') + approveRes.error);
                        }
                    }
                } else {
                    toast.error(t('invoices.alertErrorSave') + res.error);
                }
            }
        });
    };

    const handleApprove = async (id: string) => {
        setActionModal({
            isOpen: true,
            title: t('invoices.alertApproveTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CheckCircle2 size={24} /></div>,
            message: (
                <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-1.5 mt-0">{t('invoices.alertApproveMsgTitle')}</h4>
                    <p className="text-[13px] text-slate-600 leading-relaxed mb-3">{t('invoices.alertApproveMsg1')}</p>
                    <ul style={{ listStyle: 'none', padding: '1rem', background: '#f9fafb', borderRadius: '0.75rem', border: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '0.5rem' }}>
                        <li style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', fontSize: '0.875rem', color: '#374151' }}>
                            <span style={{ color: '#10b981', background: '#d1fae5', padding: '0.25rem', borderRadius: '50%', marginTop: '0.125rem', display: 'flex' }}><CheckCircle2 size={16} /></span>
                            <span dangerouslySetInnerHTML={{ __html: t('invoices.alertApproveMsg2') }}></span>
                        </li>
                        <li style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', fontSize: '0.875rem', color: '#374151' }}>
                            <span style={{ color: '#10b981', background: '#d1fae5', padding: '0.25rem', borderRadius: '50%', marginTop: '0.125rem', display: 'flex' }}><PackageCheck size={16} /></span>
                            <span dangerouslySetInnerHTML={{ __html: t('invoices.alertApproveMsg3') }}></span>
                        </li>
                    </ul>
                </div>
            ),
            confirmLabel: t('invoices.alertApproveConfirm'),
            confirmVariant: 'success',
            action: async () => {
                const res = await approveSalesInvoice(id, 'system');
                if (res.success) {
                    setInvoices(invoices.map((inv: any) => inv.id === id ? res.data : inv));
                    setQuickViewInvoice((prev: any) => prev && prev.id === id ? res.data : prev);
                    toast.success(t('invoices.alertSuccessApprove'));
                    router.refresh();
                } else toast.error(res.error);
            }
        });
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        if (newStatus === 'CANCELLED') {
            handleCancel(id);
            return;
        }
        setActionModal({
            isOpen: true,
            title: t('invoices.alertChangeStatusTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Info size={24} /></div>,
            message: <p className="text-[13px] text-slate-600 leading-relaxed m-0" dangerouslySetInnerHTML={{ __html: t('invoices.alertChangeStatusMsg').replace('{{status}}', newStatus) }}></p>,
            confirmLabel: t('invoices.alertChangeStatusConfirm'),
            confirmVariant: 'primary',
            action: async () => {
                const res = await updateSalesInvoiceStatus(id, newStatus);
                if (res.success) {
                    setInvoices(invoices.map((inv: any) => inv.id === id ? { ...inv, status: newStatus } : inv));
                    setQuickViewInvoice((prev: any) => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
                } else toast.error(res.error);
            }
        });
    };

    const handleCancel = async (id: string) => {
        setActionModal({
            isOpen: true,
            title: t('invoices.alertCancelTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><AlertTriangle size={24} /></div>,
            message: (
                <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-1.5 mt-0">{t('invoices.alertCancelMsgTitle')}</h4>
                    <p className="text-[13px] text-slate-600 leading-relaxed mb-3" dangerouslySetInnerHTML={{ __html: t('invoices.alertCancelMsg') }}></p>
                </div>
            ),
            confirmLabel: t('invoices.alertCancelConfirm'),
            confirmVariant: 'danger',
            action: async () => {
                const res = await cancelSalesInvoice(id);
                if (res.success) {
                    toast.success(t('invoices.alertSuccessCancel'));
                    setInvoices(invoices.map((inv: any) => inv.id === id ? { ...inv, status: 'CANCELLED' } : inv));
                } else toast.error(res.error);
            }
        });
    };

    const handleRestore = async (id: string) => {
        setActionModal({
            isOpen: true,
            title: t('invoices.alertRestoreTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Undo2 size={24} /></div>,
            message: (
                <div>
                    <h4 className="text-sm font-bold text-slate-900 mb-1.5 mt-0">{t('invoices.alertRestoreMsgTitle')}</h4>
                    <p className="text-[13px] text-slate-600 leading-relaxed mb-3" dangerouslySetInnerHTML={{ __html: t('invoices.alertRestoreMsg') }}></p>
                </div>
            ),
            confirmLabel: t('invoices.alertRestoreConfirm'),
            confirmVariant: 'success',
            action: async () => {
                const res = await restoreSalesInvoice(id);
                if (res.success) {
                    toast.success(t('invoices.alertSuccessRestore'));
                    router.refresh();
                } else {
                    toast.error(t('invoices.alertErrorGeneric') + ' ' + res.error);
                }
            }
        });
    };

    const handleDelete = async (id: string, status: string) => {
        if (status !== 'DRAFT') {
            toast.info(t('invoices.alertDeleteOnlyDraft'));
            return;
        }
        setActionModal({
            isOpen: true,
            title: t('invoices.alertDeleteTitle'),
            icon: <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Trash2 size={24} /></div>,
            message: <p className="text-[13px] text-slate-600 leading-relaxed m-0" dangerouslySetInnerHTML={{ __html: t('invoices.alertDeleteMsg') }}></p>,
            confirmLabel: t('invoices.alertDeleteConfirm'),
            confirmVariant: 'danger',
            action: async () => {
                const res = await deleteSalesInvoice(id);
                if (res.success) {
                    setInvoices(invoices.filter((o: any) => o.id !== id));
                } else toast.error(res.error);
            }
        });
    };

    const handleSaveTagsInline = async (invoiceId: string) => {
        try {
            const res = await updateSalesInvoiceTags(invoiceId, editingTagsValue);
            if (res.success) {
                setInvoices((prev: any[]) => prev.map(inv => inv.id === invoiceId ? { ...inv, tags: editingTagsValue } : inv));
            } else {
                toast.error(t('invoices.alertErrorGeneric') + res.error);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setEditingTagsInvoiceId(null);
        }
    };

    const baseFilteredInvoices = useMemo(() => {
        let result = invoices;

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter((inv: any) =>
                inv.code?.toLowerCase().includes(query) ||
                inv.customer?.name?.toLowerCase().includes(query) ||
                inv.tags?.toLowerCase().includes(query)
            );
        }

        if (dateFrom) result = result.filter((inv: any) => inv.date >= dateFrom);
        if (dateTo) result = result.filter((inv: any) => inv.date <= dateTo);

        return result;
    }, [invoices, searchQuery, dateFrom, dateTo]);

    const stats = useMemo(() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        return {
            ALL: {
                count: baseFilteredInvoices.filter((i: any) => i.status !== 'CANCELLED' && i.status !== 'DRAFT').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status !== 'CANCELLED' && i.status !== 'DRAFT').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            DRAFT: {
                count: baseFilteredInvoices.filter((i: any) => i.status === 'DRAFT').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status === 'DRAFT').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            ISSUED: {
                count: baseFilteredInvoices.filter((i: any) => i.status === 'ISSUED').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status === 'ISSUED').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            PARTIAL_PAID: {
                count: baseFilteredInvoices.filter((i: any) => i.status === 'PARTIAL_PAID').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status === 'PARTIAL_PAID').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            PAID: {
                count: baseFilteredInvoices.filter((i: any) => i.status === 'PAID').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status === 'PAID').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            CANCELLED: {
                count: baseFilteredInvoices.filter((i: any) => i.status === 'CANCELLED').length,
                amount: baseFilteredInvoices.filter((i: any) => i.status === 'CANCELLED').reduce((sum: number, i: any) => sum + (i.totalAmount || 0), 0)
            },
            OVERDUE: {
                count: baseFilteredInvoices.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) < now && (i.totalAmount - (i.paidAmount || 0)) > 0).length,
                amount: baseFilteredInvoices.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) < now && (i.totalAmount - (i.paidAmount || 0)) > 0).reduce((sum: number, i: any) => sum + (i.totalAmount - (i.paidAmount || 0)), 0)
            },
            DUE_SOON: {
                count: baseFilteredInvoices.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) >= now && (i.totalAmount - (i.paidAmount || 0)) > 0).length,
                amount: baseFilteredInvoices.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) >= now && (i.totalAmount - (i.paidAmount || 0)) > 0).reduce((sum: number, i: any) => sum + (i.totalAmount - (i.paidAmount || 0)), 0)
            }
        };
    }, [baseFilteredInvoices]);

    const statsCards = [
        { id: 'ALL', label: t('invoices.statsAll'), count: stats.ALL.count, amount: stats.ALL.amount, colorClass: 'stat-card-purple', icon: LayoutList },
        { id: 'DRAFT', label: t('invoices.statsDraft'), count: stats.DRAFT.count, amount: stats.DRAFT.amount, colorClass: 'stat-card-amber', icon: FileText },
        { id: 'ISSUED', label: t('invoices.statsIssued'), count: stats.ISSUED.count, amount: stats.ISSUED.amount, colorClass: 'stat-card-blue', icon: PackageCheck },
        { id: 'PARTIAL_PAID', label: t('invoices.statsPartialPaid'), count: stats.PARTIAL_PAID.count, amount: stats.PARTIAL_PAID.amount, colorClass: 'stat-card-green', icon: CheckCircle2 },
        { id: 'PAID', label: t('invoices.statsPaid'), count: stats.PAID.count, amount: stats.PAID.amount, colorClass: 'stat-card-green', icon: CheckCircle2 },
        { id: 'OVERDUE', label: t('invoices.statsOverdue'), count: stats.OVERDUE.count, amount: stats.OVERDUE.amount, colorClass: 'stat-card-red', icon: AlertTriangle },
        { id: 'DUE_SOON', label: t('invoices.statsDueSoon'), count: stats.DUE_SOON.count, amount: stats.DUE_SOON.amount, colorClass: 'stat-card-amber', icon: Clock },
    ];

    const filteredInvoices = useMemo(() => {
        let result = baseFilteredInvoices;

        if (statusFilter !== 'ALL') {
            if (statusFilter === 'OVERDUE') {
                const now = new Date();
                now.setHours(0, 0, 0, 0);
                result = result.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) < now && (i.totalAmount - (i.paidAmount || 0)) > 0);
            } else if (statusFilter === 'DUE_SOON') {
                const now = new Date();
                now.setHours(0, 0, 0, 0);
                result = result.filter((i: any) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'DRAFT' && i.dueDate && new Date(i.dueDate) >= now && (i.totalAmount - (i.paidAmount || 0)) > 0);
            } else {
                result = result.filter((i: any) => i.status === statusFilter);
            }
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
    }, [baseFilteredInvoices, statusFilter, sortBy]);

    const { paginatedItems, paginationProps } = usePagination(filteredInvoices, 15);

    const premiumCSS = `
        .status-badge {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 0 7px;
            height: 20px;
            border-radius: 9999px;
            font-family: inherit;
            font-size: 10px;
            font-weight: 550;
            line-height: 18px;
            letter-spacing: -0.01em;
            white-space: nowrap;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
            transition: all 0.15s ease;
        }
        .badge-success { background: #ecfdf5; color: #047857; border: 1px solid #d1fae5; }
        .badge-warning { background: #fffbeb; color: #b45309; border: 1px solid #fef3c7; }
        .badge-neutral { background: #f8fafc; color: #475569; border: 1px solid #e2e8f0; }
        .badge-info { background: #eff6ff; color: #1d4ed8; border: 1px solid #dbeafe; }
        .badge-danger { background: #fff1f2; color: #be123c; border: 1px solid #ffe4e6; }
        .badge-overdue { background: #fff1f2; color: #be123c; border: 1px solid #ffe4e6; }
        
        .status-select {
            appearance: none;
            cursor: pointer;
            outline: none;
            text-align: left;
            height: 20px;
            padding: 0 16px 0 7px !important;
            border-radius: 9999px;
            font-family: inherit;
            font-size: 10px;
            font-weight: 550;
            line-height: 18px;
            letter-spacing: -0.01em;
            white-space: nowrap;
            background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%2364748b' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
            background-position: right 4px center;
            background-repeat: no-repeat;
            background-size: 9px 9px;
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
            transition: all 0.15s ease;
        }
        .status-select:hover { 
            filter: brightness(0.97);
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
        }
        .status-select:focus {
            outline: none;
            box-shadow: 0 0 0 1.5px rgba(5, 150, 105, 0.25);
        }

        @keyframes overduePulse {
            0%, 100% {
                background-color: #ffffff;
            }
            50% {
                background-color: #fff1f2;
            }
        }
        .row-overdue-pulse {
            animation: overduePulse 3.5s ease-in-out infinite;
        }
        .row-overdue-pulse:hover {
            background-color: #ffe4e6 !important;
        }
    `;

    return (
        <div className="flex flex-col gap-3.5">
            {/* Standard ERP Header Bar */}
            <PageHeader
                badge="BÁN HÀNG &amp; HÓA ĐƠN"
                tagline="Quản lý xuất hóa đơn bán hàng, theo dõi công nợ và hạn thanh toán"
                title={t('invoices.title')}
                count={stats.ALL.count}
                actions={
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        {isAdminOrManager && users && users.length > 0 && (
                            <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">{t('invoices.filterEmployee')}</span>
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
                                        window.location.href = `/sales/invoices?${params.toString()}`;
                                    }}
                                >
                                    <option value="">{t('invoices.allEmployees')}</option>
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
                            title="Bật/tắt biểu đồ phân tích doanh thu &amp; công nợ"
                        >
                            <BarChart3 size={14} className={showAnalytics ? 'text-indigo-600' : 'text-slate-500'} />
                            <span>Phân tích BI</span>
                            <span className={`w-2 h-2 rounded-full ${showAnalytics ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                        </button>
                        <Button
                            onClick={handleOpenCreate}
                            className="btn btn-primary gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg shadow-sm"
                        >
                            <Plus size={15} className="stroke-[2.5]" />
                            <span>{t('invoices.createInvoice')}</span>
                        </Button>
                    </div>
                }
            />

            <style dangerouslySetInnerHTML={{ __html: premiumCSS }} />

            {/* Unified Single-Row Invoice Status Strip */}
            <SalesStatusStrip
                activeId={statusFilter}
                onChange={(id) => setStatusFilter(id)}
                tabs={[
                    { id: 'ALL', label: t('invoices.statsAll'), count: stats.ALL.count, amount: stats.ALL.amount, dotColor: '#4f46e5', activeClass: 'bg-slate-900 text-white border-slate-900 shadow-xs' },
                    { id: 'DRAFT', label: t('invoices.statsDraft'), count: stats.DRAFT.count, amount: stats.DRAFT.amount, dotColor: '#64748b', activeClass: 'bg-slate-700 text-white border-slate-700 shadow-xs' },
                    { id: 'ISSUED', label: t('invoices.statsIssued'), count: stats.ISSUED.count, amount: stats.ISSUED.amount, dotColor: '#f59e0b', activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
                    { id: 'PARTIAL_PAID', label: t('invoices.statsPartialPaid'), count: stats.PARTIAL_PAID.count, amount: stats.PARTIAL_PAID.amount, dotColor: '#3b82f6', activeClass: 'bg-blue-600 text-white border-blue-600 shadow-xs' },
                    { id: 'PAID', label: t('invoices.statsPaid'), count: stats.PAID.count, amount: stats.PAID.amount, dotColor: '#10b981', activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
                    { id: 'OVERDUE', label: t('invoices.statsOverdue'), count: stats.OVERDUE.count, amount: stats.OVERDUE.amount, dotColor: '#ef4444', activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs', alert: true },
                    { id: 'DUE_SOON', label: t('invoices.statsDueSoon'), count: stats.DUE_SOON.count, amount: stats.DUE_SOON.amount, dotColor: '#d97706', activeClass: 'bg-amber-600 text-white border-amber-600 shadow-xs' },
                ]}
            />

            {/* Visual Analytics Bar (Enabled by default) */}
            {showAnalytics && (
                <SalesInvoiceAnalyticsBar
                    invoices={invoices}
                    activeStatus={statusFilter}
                    onSelectStatus={(st) => setStatusFilter(st)}
                />
            )}

            {/* Filter Ribbon */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-2.5 flex gap-3 items-center flex-wrap">
                <div className="flex-1 relative min-w-[200px]">
                    <input
                        type="text"
                        placeholder={t('invoices.searchPlaceholder')}
                        className="px-3 border border-slate-300 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 w-full bg-white shadow-xs"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                    <Calendar size={14} className="text-slate-400" />
                    <input
                        type="date"
                        className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 bg-white shadow-xs"
                        value={dateFrom}
                        onChange={e => setDateFrom(e.target.value)}
                        title={t('invoices.fromDate')}
                    />
                    <span className="text-slate-400">-</span>
                    <input
                        type="date"
                        className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 bg-white shadow-xs"
                        value={dateTo}
                        onChange={e => setDateTo(e.target.value)}
                        title={t('invoices.toDate')}
                    />
                </div>
                <div className="flex items-center gap-2 min-w-[180px]">
                    <select
                        className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 w-full bg-white cursor-pointer shadow-xs"
                        value={sortBy}
                        onChange={e => setSortBy(e.target.value)}
                    >
                        <option value="createdAt_desc">{t('invoices.sortNewest')}</option>
                        <option value="date_desc">{t('invoices.sortDateDesc')}</option>
                        <option value="date_asc">{t('invoices.sortDateAsc')}</option>
                        <option value="amount_desc">{t('invoices.sortAmountDesc')}</option>
                        <option value="amount_asc">{t('invoices.sortAmountAsc')}</option>
                        <option value="code_asc">{t('invoices.sortCodeAsc')}</option>
                        <option value="code_desc">{t('invoices.sortCodeDesc')}</option>
                    </select>
                </div>
            </div>

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }}
                title={formData.id ? (formData.status !== 'DRAFT' ? 'Điều Chỉnh Hóa Đơn Bán Hàng' : t('invoices.editInvoice')) : t('invoices.createInvoiceModal')}
                maxWidth="1000px"
                confirmBeforeClose={formData.items.length > 0 || Boolean(formData.customerId)}
                confirmCloseMessage="Hóa đơn đang nhập dữ liệu chưa lưu. Bạn chắc chắn muốn đóng?"
                footer={
                    <div className="flex flex-col sm:flex-row justify-end gap-2.5">
                        <Button onClick={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }} variant="secondary" className="w-full sm:w-auto h-[34px] px-4 text-xs font-semibold border-slate-200 text-slate-700 bg-white hover:bg-slate-50 shadow-2xs rounded-lg cursor-pointer">
                            {t('invoices.cancel')}
                        </Button>
                        <Button onClick={handleSave} variant="secondary" className="w-full sm:w-auto flex justify-center items-center gap-1.5 h-[34px] px-4 text-xs font-semibold border-slate-200 text-slate-700 bg-white hover:bg-slate-50 shadow-2xs rounded-lg cursor-pointer">
                            <Save size={14} /> <span>{formData.id ? (formData.status !== 'DRAFT' ? 'Cập Nhật Điều Chỉnh' : t('invoices.saveInvoice')) : t('invoices.modalSaveBtn')}</span>
                        </Button>
                        {(!formData.id || formData.status === 'DRAFT') && (
                            <Button onClick={handleSaveAndApprove} className="w-full sm:w-auto flex justify-center items-center gap-1.5 h-[34px] px-5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg border-emerald-600 shadow-2xs cursor-pointer">
                                <CheckCircle2 size={14} /> <span>{t('invoices.modalSaveAndApproveBtn')}</span>
                            </Button>
                        )}
                    </div>
                }
            >
                <div className="flex flex-col gap-4 py-1">
                    {formData.id && formData.status && formData.status !== 'DRAFT' && (
                        <div className="p-3 mb-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 shadow-2xs">
                            <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={14} />
                            <div>
                                <strong className="block font-semibold mb-0.5 text-xs">Điều chỉnh hóa đơn đã duyệt & ghi nhận nợ</strong>
                                Hóa đơn này đã được ghi nhận công nợ và xuất kho. Khi lưu điều chỉnh, hệ thống sẽ <strong>tự động hoàn nhập kho cũ, xuất kho mới và tính toán lại công nợ khách hàng</strong>, đồng thời ghi nhật ký kiểm toán (log) chi tiết.
                            </div>
                        </div>
                    )}
                    <div>
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Thông tin chung</h3>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.code')}</label>
                                <input
                                    type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs bg-slate-100 text-slate-700 font-mono"
                                    value={formData.code}
                                    readOnly
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.order')}</label>
                                <SearchableSelect
                                    options={[{ value: '', label: t('invoices.orderSelect') }, ...confirmedOrders.map((o: any) => ({ value: o.id, label: `${o.code} - ${o.customer?.name || 'KH'}` }))]}
                                    value={formData.orderId || ''}
                                    onChange={handleOrderSelect}
                                    placeholder={t('invoices.orderSelect')}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.customerReq')}</label>
                                <SearchableSelect
                                    options={customers.map((c: any) => ({ value: c.id, label: c.name }))}
                                    value={formData.customerId || ''}
                                    onChange={val => setFormData({ ...formData, customerId: val })}
                                    placeholder={t('invoices.customerSelect')}
                                    disabled={!!formData.orderId}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày Lập Hóa Đơn</label>
                                <input
                                    type="date"
                                    className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white font-mono"
                                    value={formData.date || ''}
                                    onChange={e => handleDateChange(e.target.value)}
                                />
                            </div>

                            {/* Due Date & Suggestions */}
                            <div className="md:col-span-2">
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-xs font-semibold text-slate-600">
                                        {t('invoices.dueDateString')}
                                    </label>
                                    <span className="text-[11px] text-slate-400 font-medium">Gợi ý thời hạn:</span>
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                                    <input
                                        type="date"
                                        className="w-full sm:w-40 h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white font-mono shadow-2xs"
                                        value={formData.dueDate || ''}
                                        onChange={e => handleDueDateChange(e.target.value)}
                                    />
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        {[
                                            { label: '7 ngày', days: 7 },
                                            { label: '15 ngày', days: 15 },
                                            { label: '30 ngày', days: 30 },
                                            { label: '45 ngày', days: 45 },
                                        ].map(item => {
                                            const isSelected = dueTermDays === item.days;
                                            return (
                                                <button
                                                    type="button"
                                                    key={item.days}
                                                    onClick={() => handleSelectDueTerm(item.days)}
                                                    className={`h-[30px] px-2.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer select-none ${
                                                        isSelected 
                                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs' 
                                                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                                    }`}
                                                >
                                                    {item.label}
                                                </button>
                                            );
                                        })}
                                        <button
                                            type="button"
                                            onClick={() => handleSelectDueTerm('custom')}
                                            className={`h-[30px] px-2.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer select-none ${
                                                dueTermDays === 'custom' 
                                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs' 
                                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                            }`}
                                        >
                                            Tùy chỉnh
                                        </button>
                                        {dueTermDays === 'custom' && (
                                            <div className="flex items-center gap-1">
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="365"
                                                    value={customDueDays}
                                                    onChange={(e) => handleCustomDueDaysChange(parseInt(e.target.value) || 0)}
                                                    className="w-14 h-[30px] border border-slate-200 rounded-lg px-1.5 text-xs text-center font-bold text-emerald-700 bg-white outline-none focus:border-emerald-600"
                                                />
                                                <span className="text-[11px] text-slate-500 font-medium">ngày</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.salespersonString')}</label>
                                    <SearchableSelect
                                        options={users?.map((u: any) => ({ value: u.id, label: u.name })) || []}
                                        value={formData.salespersonId || ''}
                                        onChange={val => setFormData({ ...formData, salespersonId: val })}
                                        placeholder={t('invoices.salespersonSelect')}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.tags')}</label>
                                    <input
                                        type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400"
                                        value={formData.tags || ''}
                                        onChange={e => setFormData({ ...formData, tags: e.target.value })}
                                        placeholder={t('invoices.tagsPlaceholder')}
                                    />
                                </div>
                            </div>

                            <div className="md:col-span-4">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.generalNotes')}</label>
                                <textarea
                                    rows={3}
                                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400 resize-y"
                                    value={formData.notes || ''}
                                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                    placeholder={t('invoices.generalNotesPlaceholder')}
                                />
                            </div>

                            {/* Recurring Invoice Feature */}
                            {!formData.id && (
                                <div className="md:col-span-4 p-3.5 bg-gradient-to-r from-purple-50/70 via-indigo-50/40 to-slate-50/80 rounded-xl border border-purple-200/80 space-y-3 shadow-2xs">
                                    <div className="flex items-center justify-between flex-wrap gap-2">
                                        <label className="flex items-center gap-2 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={isRecurring}
                                                onChange={(e) => setIsRecurring(e.target.checked)}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 accent-purple-600 cursor-pointer"
                                            />
                                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                                <Repeat size={14} className="text-purple-600" />
                                                <span>Lặp lại hóa đơn định kỳ (Dành cho gói dịch vụ theo tháng, năm...)</span>
                                            </span>
                                        </label>
                                        {isRecurring && (
                                            <span className="text-[11px] font-semibold text-purple-700 bg-purple-100/70 px-2 py-0.5 rounded-md border border-purple-200">
                                                Tự động tạo {recurrenceCount} kỳ hóa đơn
                                            </span>
                                        )}
                                    </div>

                                    {isRecurring && (
                                        <div className="pt-2 border-t border-purple-200/60 space-y-3">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                                                <div className="lg:col-span-3">
                                                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                                                        <Clock size={13} className="text-purple-600" />
                                                        <span>Chu kỳ lặp lại tính từ ngày lập hóa đơn:</span>
                                                    </label>
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {[
                                                            { label: '1 Tháng', val: 1 },
                                                            { label: '3 Tháng (Quý)', val: 3 },
                                                            { label: '6 Tháng (Nửa năm)', val: 6 },
                                                            { label: '12 Tháng (1 Năm)', val: 12 },
                                                            { label: 'Tùy chọn', val: -1 },
                                                        ].map(item => {
                                                            const isSel = recurrencePeriod === item.val;
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    key={item.val}
                                                                    onClick={() => setRecurrencePeriod(item.val)}
                                                                    className={`h-8 px-3 rounded-lg text-xs font-bold transition-all border cursor-pointer select-none ${
                                                                        isSel 
                                                                            ? 'bg-purple-600 text-white border-purple-600 shadow-2xs' 
                                                                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                                                                    }`}
                                                                >
                                                                    {item.label}
                                                                </button>
                                                            );
                                                        })}
                                                        {recurrencePeriod === -1 && (
                                                            <div className="flex items-center gap-1">
                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    max="60"
                                                                    value={customRecurrenceMonths}
                                                                    onChange={(e) => setCustomRecurrenceMonths(parseInt(e.target.value) || 1)}
                                                                    className="w-16 h-8 border border-slate-200 rounded-lg px-2 text-xs text-center font-bold text-purple-700 bg-white outline-none focus:border-purple-600"
                                                                />
                                                                <span className="text-[11px] text-slate-600 font-medium">tháng/kỳ</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                                                        Số kỳ phát hành dự kiến:
                                                    </label>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="number"
                                                            min="2"
                                                            max="24"
                                                            value={recurrenceCount}
                                                            onChange={(e) => setRecurrenceCount(Math.min(24, Math.max(2, parseInt(e.target.value) || 2)))}
                                                            className="w-full h-8 border border-slate-200 rounded-lg px-2 text-xs font-bold text-center text-slate-900 bg-white outline-none focus:border-purple-600"
                                                        />
                                                        <span className="text-xs text-slate-500 font-medium shrink-0">kỳ</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Timeline preview */}
                                            {previewRecurringDates.length > 0 && (
                                                <div className="bg-white/90 p-2.5 rounded-xl border border-purple-100 text-xs">
                                                    <div className="text-[11px] font-bold text-purple-900 mb-1.5 flex items-center gap-1">
                                                        <span>📅 Lịch phát hành các kỳ hóa đơn:</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                                                        {previewRecurringDates.map((item) => (
                                                            <div 
                                                                key={item.index}
                                                                className={`p-2 rounded-lg border text-[11px] flex flex-col gap-0.5 ${
                                                                    item.isFirst 
                                                                        ? 'bg-purple-50/80 border-purple-200 text-purple-900 font-semibold' 
                                                                        : 'bg-slate-50/70 border-slate-200/80 text-slate-700'
                                                                }`}
                                                            >
                                                                <div className="flex items-center justify-between font-bold">
                                                                    <span>Kỳ {item.index}{item.isFirst ? ' (Hiện tại)' : ' (Nháp)'}</span>
                                                                    {item.isFirst && <span className="text-[10px] px-1.5 rounded bg-purple-200 text-purple-800">Kỳ 1</span>}
                                                                </div>
                                                                <div>Ngày lập: <strong className="font-mono">{formatDate(item.date)}</strong></div>
                                                                {item.dueDate && <div>Hạn TT: <span className="font-mono text-slate-500">{formatDate(item.dueDate)}</span></div>}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{t('invoices.productDetails')}</h3>
                        <div className="flex flex-col bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                            <div className="mb-3 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-2.5">
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!isCustomProduct} onChange={() => setIsCustomProduct(false)} />
                                    <span>{t('invoices.selectFromInventory')}</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                                    <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={isCustomProduct} onChange={() => setIsCustomProduct(true)} />
                                    <span>{t('invoices.enterCustomProduct')}</span>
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
                                <div className="flex-1 w-full min-w-[150px]">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.productName')}</label>
                                    {!isCustomProduct ? (
                                        <SearchableSelect
                                            options={products.map((p: any) => ({ value: p.id, label: `${p.sku} - ${p.name} (Tồn: ${p.inventories?.[0]?.quantity || 0})` }))}
                                            value={selectedProduct || ''}
                                            onChange={handleProductSelect}
                                            placeholder={t('invoices.productSelect')}
                                        />
                                    ) : (
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400" placeholder={t('invoices.productNamePlaceholder')} value={customName} onChange={e => setCustomName(e.target.value)} />
                                    )}
                                </div>
                                {isCustomProduct && (
                                    <div className="w-full md:w-20 shrink-0">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.unit')}</label>
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white text-center" placeholder={t('invoices.unitPlaceholder')} value={customUnit} onChange={e => setCustomUnit(e.target.value)} />
                                    </div>
                                )}
                                <div className="w-full md:w-36 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                                        {isPriceInclusiveVat ? 'Đ.giá (gồm VAT)' : t('invoices.unitPrice')}
                                    </label>
                                    <input type="number" step="any" min="0" className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all text-slate-900 bg-white ${isPriceInclusiveVat ? 'border-emerald-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-emerald-50/20 font-semibold text-emerald-800' : 'border-slate-200 focus:border-primary focus:ring-1 focus:ring-primary/20'}`} value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-full md:w-24 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.taxRateLabel')}</label>
                                    <TaxRateSelect
                                        value={customTaxRate}
                                        onChange={(val) => setCustomTaxRate(val)}
                                    />
                                </div>
                                <div className="w-full md:w-16 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.quantityLabel')}</label>
                                    <input type="number" step="any" min="0.0001" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-slate-900 bg-white" value={qty} onChange={e => setQty(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-full md:w-20 shrink-0 flex flex-col items-center justify-center">
                                    <label className="block text-[10px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">T/Phần bộ?</label>
                                    <div className="h-[34px] flex items-center justify-center">
                                        <input type="checkbox" className="w-4 h-4 outline-none cursor-pointer accent-emerald-600 rounded" checked={isSubItem} onChange={e => setIsSubItem(e.target.checked)} />
                                    </div>
                                </div>
                                <button 
                                    type="button" 
                                    onClick={() => {
                                        if (!selectedProduct && !isCustomProduct && !customName) {
                                            toast.warning("Vui lòng chọn sản phẩm trước khi quét/chọn số Serial!");
                                            return;
                                        }
                                        setEditingItemSerialIndex(null);
                                        setSerialModalOpen(true);
                                    }}
                                    className={`w-full md:w-auto h-[34px] px-3 border rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                                        currentSerials.length > 0 && currentSerials.length === qty
                                            ? 'bg-blue-50 text-blue-700 border-blue-300'
                                            : currentSerials.length > 0
                                                ? 'bg-amber-50 text-amber-700 border-amber-300'
                                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                    }`}
                                    title="Chọn số Serial / IMEI xuất bán"
                                >
                                    <Barcode size={14} className="text-blue-600" />
                                    {currentSerials.length > 0 ? (
                                        <span>Serial ({currentSerials.length}/{qty})</span>
                                    ) : (
                                        <span>+ Quét Serial (Tùy chọn)</span>
                                    )}
                                </button>
                                {currentSerials.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCurrentSerials([]);
                                            toast.info("Đã bỏ chọn serial. Sản phẩm sẽ được thêm bình thường không kèm serial.");
                                        }}
                                        className="h-[34px] px-2 bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-lg text-xs transition-colors shrink-0 cursor-pointer"
                                        title="Bỏ chọn serial (không bắt buộc)"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                                <Button onClick={handleAddItem} variant="secondary" className="w-full md:w-auto shrink-0 h-[34px] px-4 border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 shadow-2xs font-semibold text-xs rounded-lg flex items-center justify-center">{t('invoices.addButton')}</Button>
                            </div>

                            {/* Calculation preview when isPriceInclusiveVat is ON */}
                            {isPriceInclusiveVat && price > 0 && (
                                <div className="mb-3 p-2 bg-emerald-50/80 border border-emerald-200/80 rounded-lg text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-emerald-900 shadow-2xs animate-fadeIn">
                                    <div>💡 <strong>Giá đã gồm VAT:</strong> {formatMoney(price)}</div>
                                    <div>➔ <strong>Đơn giá trước thuế:</strong> <span className="font-bold text-blue-700">{formatMoney(calcPreTaxPrice(price, customTaxRate))}</span></div>
                                    <div>➔ <strong>Thuế suất:</strong> <TaxBadge rate={customTaxRate} /></div>
                                    <div>➔ <strong>Tiền thuế/SP:</strong> <span className="font-semibold text-amber-700">{formatMoney(price - calcPreTaxPrice(price, customTaxRate))}</span></div>
                                    <div>➔ <strong>Thành tiền ({qty} {isCustomProduct ? customUnit : (products.find((p: any) => p.id === selectedProduct)?.unit || 'Cái')}):</strong> <span className="font-bold text-emerald-700">{formatMoney(price * qty)}</span></div>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('invoices.techDetailsDesc')} <span className="text-slate-400 font-normal">{t('invoices.techDetailsDescSub')}</span></label>
                                <div className="flex items-center gap-3 mb-1.5">
                                    <label className={`flex items-center gap-1.5 cursor-pointer text-xs font-medium ${isCustomProduct ? 'text-slate-400' : 'text-slate-700'}`}>
                                        <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={useInventoryDescription && !isCustomProduct} onChange={() => handleDescSourceChange(true)} disabled={isCustomProduct} />
                                        <span>{t('invoices.descFromInventory')}</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-700">
                                        <input type="radio" className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer" checked={!useInventoryDescription || isCustomProduct} onChange={() => handleDescSourceChange(false)} />
                                        <span>{t('invoices.descCustom')}</span>
                                    </label>
                                </div>
                                <textarea rows={2} className={`w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all resize-none text-xs text-slate-900 bg-white placeholder:text-slate-400`} placeholder={t('invoices.descPlaceholder')} value={customDescription} onChange={e => setCustomDescription(e.target.value)}></textarea>
                            </div>
                        </div>
                    </div>

                    {formData.items.length > 0 && (
                        <div className="border border-slate-200 rounded-xl overflow-x-auto mt-1 border-t pt-3">
                            <div className="flex items-center justify-between px-2 pb-2 text-[11px] text-slate-500 font-medium">
                                <span className="flex items-center gap-1.5">
                                    <GripVertical size={13} className="text-slate-400" />
                                    Kéo biểu tượng hoặc dùng mũi tên để sắp xếp thứ tự dòng sản phẩm
                                </span>
                                <span>Tổng {formData.items.length} dòng</span>
                            </div>
                            <table className="w-full min-w-[640px] text-xs mb-2 bg-white text-left">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                    <tr>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-12">#</th>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider">{t('invoices.colProduct')}</th>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-16">{t('invoices.colQty')}</th>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-28">{t('invoices.colPrice')}</th>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-20">{t('invoices.colTax')}</th>
                                        <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-32">{t('invoices.colAmountRow')}</th>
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
                                                    isDragging ? 'opacity-40 bg-indigo-50/60 scale-[0.99] border-dashed border-2 border-indigo-400' : 'hover:bg-slate-50/80'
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
                                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200" title="Sản phẩm dùng 1 lần cho hóa đơn này, không lưu vào kho">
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
                                                                        {item.serials && item.serials.length > 0 && (
                                                                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200">
                                                                                    <Barcode size={12} className="text-blue-600" />
                                                                                    {item.serials.length} Serial xuất: {item.serials.slice(0, 3).join(', ')}{item.serials.length > 3 ? ` (+ ${item.serials.length - 3})` : ''}
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleOpenItemSerials(i)}
                                                                                    className="text-[10px] text-blue-600 hover:underline cursor-pointer font-semibold"
                                                                                >
                                                                                    Đổi Serial
                                                                                </button>
                                                                                <span className="text-slate-300">|</span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setFormData((prev: any) => {
                                                                                            const next = [...prev.items];
                                                                                            next[i] = {
                                                                                                ...next[i],
                                                                                                serials: null
                                                                                            };
                                                                                            return { ...prev, items: next };
                                                                                        });
                                                                                        toast.info(`Đã gỡ bỏ serial cho "${item.productName || item.customName}". Mặt hàng này xuất bán không theo dõi serial.`);
                                                                                    }}
                                                                                    className="text-[10px] text-slate-400 hover:text-rose-600 hover:underline cursor-pointer font-medium"
                                                                                    title="Bỏ quản lý serial cho dòng này (không bắt buộc)"
                                                                                >
                                                                                    Bỏ Serial
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                        {(!item.serials || item.serials.length === 0) && item.productId && item.productId !== 'EXTERNAL' && (
                                                                            <div className="mt-1">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleOpenItemSerials(i)}
                                                                                    className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                                                                >
                                                                                    <Barcode size={12} className="text-blue-500" />
                                                                                    + Chọn / Quét Serial ({item.quantity} cái)
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                </td>
                                                <td className="p-2.5 text-center text-slate-800 font-mono">
                                                    {item.quantity} <span className="text-[11px] text-slate-500 ml-0.5">{item.unit}</span>
                                                </td>
                                                <td className="p-2.5 text-right text-slate-700 font-mono">{formatMoney(item.unitPrice)}</td>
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
                                                        <button type="button" onClick={() => handleEditItem(i)} className="text-blue-600 hover:text-blue-800 p-1 hover:bg-blue-50 rounded transition-colors" title={t('invoices.edit')}><Edit2 size={13} /></button>
                                                        <button type="button" onClick={() => handleRemoveItem(i)} className="text-rose-500 hover:text-rose-700 p-1 hover:bg-rose-50 rounded transition-colors" title={t('invoices.delete')}><Trash2 size={13} /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot className="bg-slate-50 border-t border-slate-200 text-slate-700 text-xs">
                                    <tr>
                                        <td colSpan={5} className="p-2.5 text-right font-medium">{t('invoices.subTotal')}:</td>
                                        <td className="p-2.5 text-right font-medium font-mono text-slate-800">{formatMoney(formData.subTotal || 0)}</td>
                                        <td className="p-2.5"></td>
                                    </tr>
                                    <tr>
                                        <td colSpan={5} className="p-2.5 text-right font-medium">{t('invoices.totalTax')}:</td>
                                        <td className="p-2.5 text-right font-medium font-mono text-slate-500">{formatMoney(formData.taxAmount || 0)}</td>
                                        <td className="p-2.5"></td>
                                    </tr>
                                    <tr className="border-t border-slate-200">
                                        <td colSpan={5} className="p-2.5 text-right font-bold text-xs">{t('invoices.grandTotal')}:</td>
                                        <td className="p-2.5 text-right font-bold text-emerald-700 text-sm font-mono">{formatMoney(formData.totalAmount || 0)}</td>
                                        <td className="p-2.5"></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}

                </div>
            </Modal>

            {/* Mobile Card View (< 768px) */}
            <div className="md:hidden space-y-2.5 pb-2">
                {paginatedItems.map((inv: any) => {
                    const isOverdue = inv.dueDate && new Date(inv.dueDate).getTime() < new Date().setHours(0, 0, 0, 0) && !['DRAFT', 'PAID', 'CANCELLED'].includes(inv.status);
                    const remaining = Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
                    let statusLabel = t('invoices.statsDraft');
                    let statusBadge = 'bg-slate-100 text-slate-700';
                    if (inv.status === 'PAID') {
                        statusLabel = t('invoices.statsPaid');
                        statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                    } else if (inv.status === 'PARTIAL_PAID') {
                        statusLabel = t('invoices.statsPartialPaid');
                        statusBadge = 'bg-amber-50 text-amber-800 border border-amber-200';
                    } else if (inv.status === 'CANCELLED') {
                        statusLabel = t('invoices.cancel');
                        statusBadge = 'bg-slate-100 text-slate-400 line-through';
                    } else if (isOverdue) {
                        statusLabel = `${t('invoices.statsIssued')} (Quá hạn)`;
                        statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                    } else if (inv.status === 'ISSUED') {
                        statusLabel = t('invoices.statsIssued');
                        statusBadge = 'bg-blue-50 text-blue-700 border border-blue-200';
                    }

                    return (
                        <div key={`m-${inv.id}`} className={`bg-white rounded-xl border p-3.5 shadow-xs space-y-2.5 ${isOverdue ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'}`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => setQuickViewInvoice(inv)}
                                        className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <FileText size={13} className="text-slate-400 shrink-0" />
                                        <span>{inv.code}</span>
                                    </button>
                                    <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                        {inv.customer?.name || 'Khách lẻ'}
                                    </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                    {statusLabel}
                                </span>
                            </div>

                            {/* Tags Row (Tap to manage inline) */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {editingTagsInvoiceId === inv.id ? (
                                    <div className="flex items-center gap-1.5 w-full">
                                        <input
                                            autoFocus
                                            type="text"
                                            className="flex-1 min-w-0 text-xs px-2 py-1 border border-emerald-500 rounded-md outline-none focus:ring-1 focus:ring-emerald-500/30 bg-white"
                                            value={editingTagsValue}
                                            onChange={(e) => setEditingTagsValue(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleSaveTagsInline(inv.id);
                                                if (e.key === 'Escape') setEditingTagsInvoiceId(null);
                                            }}
                                            placeholder="tag1, tag2..."
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleSaveTagsInline(inv.id)}
                                            className="p-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer shrink-0"
                                            title="Lưu thẻ"
                                        >
                                            <CheckCircle2 size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditingTagsInvoiceId(null)}
                                            className="p-1 rounded-md bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                                            title="Hủy"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ) : inv.tags && inv.tags.trim() ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditingTagsInvoiceId(inv.id);
                                            setEditingTagsValue(inv.tags || '');
                                        }}
                                        className="inline-flex items-center gap-1.5 flex-wrap text-left cursor-pointer group"
                                        title="Nhấn để sửa thẻ"
                                    >
                                        <TagDisplay tagsString={inv.tags} size="sm" />
                                        <span className="text-[10px] text-slate-400 group-hover:text-emerald-600 inline-flex items-center">
                                            <Edit2 size={10} />
                                        </span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditingTagsInvoiceId(inv.id);
                                            setEditingTagsValue('');
                                        }}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed border-slate-200 bg-slate-50/70 text-[10px] font-medium text-slate-400 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                                    >
                                        <Plus size={10} /> Gắn thẻ
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                <div>
                                    <span className="text-slate-400 block">Tổng tiền</span>
                                    <span className="font-mono font-bold text-slate-900">{formatMoney(inv.totalAmount)}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block">Đã thu</span>
                                    <span className="font-mono font-bold text-emerald-600">{formatMoney(inv.paidAmount)}</span>
                                </div>
                                <div className="text-right">
                                    <span className="text-slate-400 block">Còn lại</span>
                                    <span className={`font-mono font-bold ${remaining > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                        {formatMoney(remaining)}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                <span className="text-slate-400 font-mono">
                                    {formatDate(inv.date)}
                                    {inv.dueDate && ` • Hạn ${formatDate(inv.dueDate)}`}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {inv.status === 'DRAFT' && (
                                        <button
                                            type="button"
                                            onClick={() => handleApprove(inv.id)}
                                            className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer"
                                        >
                                            Duyệt
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openSignedPublicUrl(`/public/sales/invoice/${inv.id}`, inv.id, 'SALES_INVOICE')}
                                        title="Mở trang web hóa đơn gửi khách"
                                        className="p-1.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200 cursor-pointer"
                                    >
                                        <LinkIcon size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setQuickViewInvoice(inv)}
                                        className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                    >
                                        Xem nhanh
                                    </button>
                                    <Link
                                        href={`/sales/invoices/${inv.id}`}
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
                        <p className="font-semibold text-slate-700 text-xs">{t('invoices.emptyNoMatch') || 'Không tìm thấy hóa đơn phù hợp'}</p>
                    </div>
                )}
            </div>

            <div className="hidden md:block overflow-x-auto pb-2">
                <Table>
                    <thead className="bg-slate-50/80 border-b border-slate-200">
                        <tr>
                            <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('code')}>
                                <div className="flex items-center gap-1">
                                    {t('invoices.colCode')} {sortBy === 'code_asc' ? <ChevronUp size={13} /> : sortBy === 'code_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                </div>
                            </th>
                            <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('date')}>
                                <div className="flex items-center gap-1">
                                    {t('invoices.colDate')}
                                    {sortBy === 'date_asc' ? <ChevronUp size={13} /> : sortBy === 'date_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                </div>
                            </th>
                            <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">{t('invoices.colCustomer')} / {t('invoices.colOrder')}</th>
                            <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">{t('invoices.salespersonString')}</th>
                            <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">{t('invoices.tags')}</th>
                            <th className="text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('amount')}>
                                <div className="flex items-center justify-end gap-1">
                                    {t('invoices.colAmount')} {sortBy === 'amount_asc' ? <ChevronUp size={13} /> : sortBy === 'amount_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                </div>
                            </th>
                            <th className="text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">{t('invoices.colCollected')}</th>
                            <th className="text-center font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">{t('invoices.colStatus')}</th>
                            <th className="sticky right-0 z-10 bg-slate-50 text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">{t('invoices.colAction')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {paginatedItems.map((inv: any) => {
                            const isOverdue = inv.dueDate && new Date(inv.dueDate).getTime() < new Date().setHours(0, 0, 0, 0) && !['DRAFT', 'PAID', 'CANCELLED'].includes(inv.status);
                            
                            let badgeColorClass = 'badge-neutral';
                            if (inv.status === 'PAID') badgeColorClass = 'badge-success';
                            else if (inv.status === 'PARTIAL_PAID') badgeColorClass = 'badge-warning';
                            else if (inv.status === 'CANCELLED') badgeColorClass = 'badge-neutral text-slate-400 line-through';
                            else if (isOverdue) badgeColorClass = 'badge-overdue';
                            else if (inv.status === 'ISSUED') badgeColorClass = 'badge-info';

                            return (
                                <tr key={inv.id} className={`transition-colors ${isOverdue ? 'row-overdue-pulse' : 'hover:bg-slate-50/70'}`}>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <div className="flex items-center gap-1.5">
                                            <FileText size={14} className="text-slate-400 shrink-0" />
                                            <button
                                                type="button"
                                                onClick={() => setQuickViewInvoice(inv)}
                                                className="font-mono font-bold hover:text-emerald-700 hover:underline transition-colors block text-xs text-slate-900 tracking-tight text-left cursor-pointer"
                                                title="Xem nhanh hóa đơn (Slide-over)"
                                            >
                                                {inv.code}
                                            </button>
                                            {inv.orderId && <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200/80 px-1 py-0.2 rounded font-medium shrink-0">{t('invoices.inherited') || 'SO'}</span>}
                                        </div>
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <div className="text-xs font-mono text-slate-700 font-medium">{formatDate(inv.date)}</div>
                                        {inv.dueDate && (
                                            <div className={`flex items-center gap-1 text-[10.5px] font-mono mt-0.5 ${isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-400'}`} title={t('invoices.dueDateString')}>
                                                <Clock size={10} className="shrink-0" /> {formatDate(inv.dueDate)}
                                            </div>
                                        )}
                                    </td>
                                    <td className="py-3 px-3 min-w-[190px] max-w-[260px]">
                                        {inv.customerId ? (
                                            <Link href={`/customers/${inv.customerId}`} className="font-semibold text-slate-800 hover:text-emerald-700 hover:underline transition-colors block text-xs truncate" title={inv.customer?.name}>
                                                {inv.customer?.name}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold text-slate-800 text-xs block truncate" title={inv.customer?.name}>{inv.customer?.name}</span>
                                        )}
                                        {inv.order && (
                                            <Link href={`/sales/orders/${inv.order.id}`} className="text-[11px] font-mono text-blue-600 hover:underline mt-0.5 inline-flex items-center gap-1 font-medium">
                                                <LinkIcon size={10} /> SO: {inv.order.code}
                                            </Link>
                                        )}
                                    </td>
                                    <td className="py-3 px-3 whitespace-nowrap">
                                        <div className="flex items-center gap-2">
                                            <AvatarImage
                                                src={inv.salesperson?.avatarUrl}
                                                name={inv.salesperson?.name || inv.creator?.name || '?'}
                                                size={20}
                                            />
                                            <span className="text-xs font-medium text-slate-700 truncate max-w-[130px]">{inv.salesperson?.name || inv.creator?.name || t('invoices.unknown') || 'Không rõ'}</span>
                                        </div>
                                    </td>
                                    <td className="py-3 px-3">
                                        <div className="group/tags relative cursor-text min-h-[26px] flex items-center rounded-md border border-transparent hover:border-slate-200 hover:bg-slate-50/80 px-1 transition-colors"
                                             onClick={(e) => {
                                                 if (editingTagsInvoiceId !== inv.id) {
                                                     setEditingTagsInvoiceId(inv.id);
                                                     setEditingTagsValue(inv.tags || '');
                                                 }
                                             }}>
                                            {editingTagsInvoiceId === inv.id ? (
                                                <div className="flex flex-col gap-1 w-full py-0.5" onClick={(e) => e.stopPropagation()}>
                                                    <input
                                                        autoFocus
                                                        type="text"
                                                        className="w-full text-xs px-2 py-1 border border-primary rounded-md outline-none focus:ring-1 focus:ring-primary shadow-2xs bg-white"
                                                        value={editingTagsValue}
                                                        onChange={(e) => setEditingTagsValue(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleSaveTagsInline(inv.id);
                                                            if (e.key === 'Escape') setEditingTagsInvoiceId(null);
                                                        }}
                                                        placeholder="tag1, tag2..."
                                                    />
                                                    <div className="flex gap-1 justify-end">
                                                        <button onClick={() => setEditingTagsInvoiceId(null)} className="p-0.5 rounded text-slate-500 hover:bg-slate-200" title="Hủy">
                                                            <X size={12} />
                                                        </button>
                                                        <button onClick={() => handleSaveTagsInline(inv.id)} className="p-0.5 rounded text-emerald-600 hover:bg-emerald-100 font-bold" title="Lưu">
                                                            <CheckCircle2 size={12} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="w-full">
                                                    {inv.tags ? (
                                                        <TagDisplay tagsString={inv.tags} />
                                                    ) : (
                                                        <span className="text-[11px] text-slate-400 opacity-0 group-hover/tags:opacity-100 transition-opacity rounded px-1.5 py-0.5 inline-flex items-center gap-1 bg-slate-100/60">
                                                            <Plus size={10} /> Thẻ
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="py-3 px-3 text-right font-mono font-bold text-xs text-slate-900 whitespace-nowrap">{formatMoney(inv.totalAmount)}</td>
                                    <td className="py-3 px-3 text-right font-mono font-bold text-xs whitespace-nowrap">
                                        <span className={inv.paidAmount > 0 ? 'text-emerald-600' : 'text-slate-400'}>{formatMoney(inv.paidAmount)}</span>
                                    </td>
                                    <td className="py-3 px-3 text-center whitespace-nowrap">
                                        <div className="inline-flex items-center justify-center">
                                            <select
                                                className={`status-badge status-select ${badgeColorClass}`}
                                                value={inv.status}
                                                onChange={(e) => handleStatusChange(inv.id, e.target.value)}
                                                title={inv.status === 'CANCELLED' ? (t('invoices.statusCancelled') || "Hóa đơn đã phân hủy") : (t('invoices.clickToChange') || "Nhấn để đổi trạng thái")}
                                                disabled={inv.status === 'CANCELLED'}
                                            >
                                                <option value="DRAFT" className="bg-white text-slate-800">{t('invoices.statsDraft')}</option>
                                                <option value="ISSUED" className="bg-white text-slate-800">{isOverdue ? `${t('invoices.statsIssued')} (Quá hạn)` : t('invoices.statsIssued')}</option>
                                                <option value="PARTIAL_PAID" className="bg-white text-slate-800">{t('invoices.statsPartialPaid')}</option>
                                                <option value="PAID" className="bg-white text-slate-800">{t('invoices.statsPaid')}</option>
                                                {inv.status === 'CANCELLED' && <option value="CANCELLED" className="bg-white text-slate-800">{t('invoices.cancel')}</option>}
                                            </select>
                                        </div>
                                    </td>
                                    <td className="sticky right-0 z-10 bg-white py-3 px-3 text-right whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                                        <div className="flex justify-end gap-1 items-center">
                                            {inv.status === 'DRAFT' && (
                                                <button 
                                                    onClick={() => handleApprove(inv.id)} 
                                                    className="h-[21px] px-2 text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 inline-flex items-center gap-1 shadow-2xs transition-all rounded cursor-pointer shrink-0" 
                                                    title={t('invoices.actionApproveDesc') || "Duyệt để Ghi nhận Nợ & Xuất Kho"}
                                                >
                                                    <CheckCircle2 size={11} className="shrink-0" /> 
                                                    <span>{t('invoices.actionApprove')}</span>
                                                </button>
                                            )}
                                            {inv.status !== 'CANCELLED' && (
                                                <button
                                                    onClick={() => handleEdit(inv)}
                                                    title={inv.status === 'DRAFT' ? t('invoices.edit') : 'Điều chỉnh hóa đơn'}
                                                    className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors cursor-pointer shrink-0"
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                            )}
                                            <button 
                                                onClick={() => handleCopy(inv)} 
                                                title={t('invoices.copy')} 
                                                className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors cursor-pointer shrink-0"
                                            >
                                                <Copy size={12} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setQuickViewInvoice(inv)}
                                                title="Xem nhanh hóa đơn (Slide-over không rời trang)"
                                                className="h-[21px] px-2 inline-flex items-center gap-1 rounded text-[10px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 shadow-2xs transition-colors cursor-pointer shrink-0"
                                            >
                                                <Eye size={11} className="shrink-0" />
                                                <span>Xem nhanh</span>
                                            </button>
                                            <Link
                                                href={`/sales/invoices/${inv.id}`}
                                                title="Xem chi tiết đầy đủ"
                                                className="h-[21px] px-2 inline-flex items-center gap-1 rounded text-[10px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 shadow-2xs transition-colors shrink-0"
                                            >
                                                <ExternalLink size={11} className="shrink-0" />
                                                <span>Chi tiết</span>
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => openSignedPublicUrl(`/public/sales/invoice/${inv.id}`, inv.id, 'SALES_INVOICE')}
                                                title="Mở trang web hóa đơn gửi khách"
                                                className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded transition-colors cursor-pointer shrink-0"
                                            >
                                                <LinkIcon size={12} />
                                            </button>
                                            <Link 
                                                href={`/print/sales/invoice/${inv.id}`} 
                                                target="_blank" 
                                                title={t('invoices.printPdf')} 
                                                className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors block shrink-0"
                                            >
                                                <Printer size={12} />
                                            </Link>
                                            {inv.status !== 'CANCELLED' && (
                                                <button 
                                                    onClick={() => handleCancel(inv.id)} 
                                                    title={t('invoices.cancelInvoice')} 
                                                    className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors block shrink-0 cursor-pointer"
                                                >
                                                    <XCircle size={12} />
                                                </button>
                                            )}
                                            {inv.status === 'CANCELLED' && (
                                                <button 
                                                    onClick={() => handleRestore(inv.id)} 
                                                    title={t('invoices.restoreInvoice')} 
                                                    className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors block shrink-0 cursor-pointer"
                                                >
                                                    <Undo2 size={12} />
                                                </button>
                                            )}
                                            {inv.status === 'DRAFT' && (
                                                <button 
                                                    onClick={() => handleDelete(inv.id, inv.status)} 
                                                    title={t('invoices.delete')} 
                                                    className="h-[21px] w-[21px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors block shrink-0 cursor-pointer"
                                                >
                                                    <Trash2 size={12} />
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
                                        <span className="font-semibold text-slate-700 text-xs">{t('invoices.emptyNoMatch') || 'Không tìm thấy hóa đơn phù hợp'}</span>
                                        <span className="text-slate-400 text-[11.5px] max-w-xs">Thử thay đổi từ khóa tìm kiếm hoặc điều chỉnh khoảng ngày lọc</span>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </Table>
            </div>
            <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />

            {/* Quick View Slide-out Drawer */}
            <SalesInvoiceQuickViewDrawer
                isOpen={!!quickViewInvoice}
                onClose={() => setQuickViewInvoice(null)}
                invoice={quickViewInvoice}
                settings={settings}
                users={users}
                onStatusChange={(id, newStatus) => handleStatusChange(id, newStatus)}
                onApprove={(id) => handleApprove(id)}
                onInvoiceUpdated={(updatedInv) => {
                    setInvoices((prev: any[]) => prev.map((inv) => inv.id === updatedInv.id ? { ...inv, ...updatedInv } : inv));
                    setQuickViewInvoice((prev: any) => prev && prev.id === updatedInv.id ? { ...prev, ...updatedInv } : prev);
                }}
                onEdit={(inv) => {
                    setQuickViewInvoice(null);
                    handleEdit(inv);
                }}
                onCopy={(inv) => {
                    setQuickViewInvoice(null);
                    handleCopy(inv);
                }}
            />

            {/* Generic Action Modal */}
            <Modal isOpen={!!actionModal?.isOpen} onClose={() => !isActioning && setActionModal(null)} title={actionModal?.title || t('invoices.confirm') || 'Xác nhận'}>
                <div className="space-y-4 font-sans">
                    <div className="flex items-start gap-3.5">
                        {actionModal?.icon && (
                            <div className="shrink-0 mt-0.5">
                                {actionModal.icon}
                            </div>
                        )}
                        <div className="flex-1 min-w-0 text-[13px] text-slate-600 leading-relaxed">
                            {actionModal?.message}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2.5 pt-3.5 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setActionModal(null)}
                            className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                            disabled={isActioning}
                        >
                            {actionModal?.cancelLabel || t('invoices.cancel') || 'Hủy bỏ'}
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                if (!actionModal) return;
                                setIsActioning(true);
                                try {
                                    await actionModal.action();
                                } finally {
                                    setIsActioning(false);
                                    setActionModal(null);
                                }
                            }}
                            className={`h-9 px-4 text-xs font-semibold text-white rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 min-w-[104px] transition-colors cursor-pointer disabled:opacity-50 ${
                                actionModal?.confirmVariant === 'danger'
                                    ? 'bg-rose-600 hover:bg-rose-700'
                                    : actionModal?.confirmVariant === 'warning'
                                    ? 'bg-amber-600 hover:bg-amber-700'
                                    : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                            disabled={isActioning}
                        >
                            {isActioning ? (
                                <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>{t('invoices.processing') || 'Đang xử lý...'}</span>
                                </>
                            ) : (actionModal?.confirmLabel || t('invoices.confirmBtn') || 'Xác nhận')}
                        </button>
                    </div>
                </div>
            </Modal>
            <SerialSelectModal
                isOpen={serialModalOpen}
                onClose={() => {
                    setSerialModalOpen(false);
                    setEditingItemSerialIndex(null);
                }}
                alreadySelectedSerials={otherSelectedSerials}
                productId={
                    editingItemSerialIndex !== null
                        ? formData.items[editingItemSerialIndex]?.productId
                        : selectedProduct
                }
                productName={
                    editingItemSerialIndex !== null
                        ? (formData.items[editingItemSerialIndex]?.productName || formData.items[editingItemSerialIndex]?.customName || 'Sản phẩm')
                        : (isCustomProduct ? customName : (products.find((p: any) => p.id === selectedProduct)?.name || 'Sản phẩm'))
                }
                requiredQuantity={
                    editingItemSerialIndex !== null
                        ? (formData.items[editingItemSerialIndex]?.quantity || 1)
                        : qty
                }
                initialSelectedSerials={
                    editingItemSerialIndex !== null
                        ? (formData.items[editingItemSerialIndex]?.serials || [])
                        : currentSerials
                }
                onSave={handleSaveSerials}
            />
        </div>
    );
}
