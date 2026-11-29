'use client';


import { toast } from '@/app/components/providers/ToastProvider';
import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/app/components/ui/Card';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Button } from '@/app/components/ui/Button';
import { Modal } from '@/app/components/ui/Modal';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { SearchableSelect } from '@/app/components/ui/SearchableSelect';
import { Plus, Edit2, Trash2, Save, X, Printer, PackageCheck, Search, Calendar, LayoutList, FolderClock, CheckCircle2, XCircle, FileText, ChevronUp, ChevronDown, Eye, Link as LinkIcon, Download, Check, ArrowRightLeft, ArrowUpDown, GripVertical, BarChart3, TrendingUp, DollarSign } from 'lucide-react';
import { submitSalesOrder, updateSalesOrderStatus, deleteSalesOrder, updateSalesOrder, convertOrderToInvoice } from './actions';
import { formatMoney, formatDate, formatTaxRate, calcPreTaxPrice, calcTaxAmount } from '@/lib/utils/formatters';
import { TaxRateSelect, TaxBadge } from '@/app/components/ui/TaxRateSelect';
import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { SalesOrderQuickViewDrawer } from './SalesOrderQuickViewDrawer';
import Link from 'next/link';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend } from 'recharts';
import {
    AnalyticsTimeFilter,
    TimeFilterValue,
    defaultTimeFilterValue,
    matchTimeFilter,
    getTimeFilterLabel
} from '@/app/components/analytics/AnalyticsTimeFilter';
import { forceUnlockScroll } from '@/lib/utils/scrollLock';

export default function SalesOrderClient({ initialOrders, customers, products, nextCode, initialAction, initialCustomerId, users, currentUserId, isAdminOrManager, projects }: any) {
    const router = useRouter();
    const [orders, setOrders] = useState(initialOrders);
    const [isFormOpen, setIsFormOpen] = useState(initialAction === 'new');
    const [quickViewOrder, setQuickViewOrder] = useState<any | null>(null);

    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const editId = urlParams.get('edit');
        if (editId) {
            const orderToEdit = orders.find((o: any) => o.id === editId);
            if (orderToEdit) {
                handleEdit(orderToEdit);
                window.history.replaceState({}, '', '/sales/orders');
            }
        }
    }, [orders]);

    // Convert to Invoice state
    const [convertModalId, setConvertModalId] = useState<string | null>(null);
    const [isConverting, setIsConverting] = useState(false);

    // Generic Action Modal State
    const [actionModal, setActionModal] = useState<{ isOpen: boolean, title: string, message: React.ReactNode, action: () => Promise<void> } | null>(null);
    const [isActioning, setIsActioning] = useState(false);

    const cleanUrlActionParams = () => {
        if (typeof window === 'undefined') return;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('action') || url.searchParams.has('edit') || url.searchParams.has('customerId')) {
                url.searchParams.delete('action');
                url.searchParams.delete('edit');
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
        if (!isFormOpen && !actionModal && !convertModalId) {
            forceUnlockScroll();
        }
    }, [isFormOpen, actionModal, convertModalId]);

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
    const [sortBy, setSortBy] = useState('date_desc');
    const [isChartCollapsed, setIsChartCollapsed] = useState(false);
    const [analyticsTimeFilter, setAnalyticsTimeFilter] = useState<TimeFilterValue>(defaultTimeFilterValue);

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
        date: getLocalDateStr(new Date()),
        notes: '',
        status: 'DRAFT',
        subTotal: 0,
        taxAmount: 0,
        totalAmount: 0,
        projectId: '',
        items: []
    });

    const handleOpenCreate = () => {
        setFormData({
            code: nextCode,
            customerId: '',
            date: getLocalDateStr(new Date()),
            notes: '',
            status: 'DRAFT',
            subTotal: 0,
            taxAmount: 0,
            totalAmount: 0,
            projectId: '',
            items: []
        });
        setQty(1);
        setPrice(0);
        setSelectedProduct('');
        setIsFormOpen(true);
    };

    const handleEdit = (order: any) => {
        const mappedItems = order.items ? order.items.map((i: any) => ({
            productId: i.productId,
            productName: i.product?.name || i.productName || '',
            description: i.description,
            unit: i.product?.unit || i.unit || '',
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate || 0,
            taxAmount: i.taxAmount || 0,
            totalPrice: i.totalPrice,
            isSubItem: i.isSubItem || false
        })) : [];

        const calcSubTotal = mappedItems.reduce((acc: number, curr: any) => acc + (curr.quantity * curr.unitPrice), 0);
        const calcTaxAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.taxAmount, 0);
        const calcTotalAmount = mappedItems.reduce((acc: number, curr: any) => acc + curr.totalPrice, 0);

        setFormData({
            id: order.id,
            code: order.code || '',
            customerId: order.customerId || '',
            date: order.date ? getLocalDateStr(new Date(order.date)) : getLocalDateStr(new Date()),
            notes: order.notes || '',
            status: order.status || 'DRAFT',
            subTotal: calcSubTotal,
            taxAmount: calcTaxAmount,
            totalAmount: calcTotalAmount,
            projectId: order.projectId || '',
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

    // Quick Item state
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
    const [isSubItem, setIsSubItem] = useState(false);
    const [isPriceInclusiveVat, setIsPriceInclusiveVat] = useState(false);

    const handleProductSelect = (pid: string) => {
        const prod = products.find((p: any) => p.id === pid);
        setSelectedProduct(pid);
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
                saveToInventory: isCustomProduct ? saveToInventory : true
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
        setQty(1);
        setPrice(0);
        setIsSubItem(false);
        setSaveToInventory(true);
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

        const newItems = [...(formData.items || [])];
        const [movedItem] = newItems.splice(draggedItemIndex, 1);
        newItems.splice(targetIndex, 0, movedItem);

        setFormData((prev: any) => ({
            ...prev,
            items: newItems
        }));
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const handleItemDragEnd = () => {
        setDraggedItemIndex(null);
        setDragOverItemIndex(null);
    };

    const moveItem = (index: number, direction: 'up' | 'down') => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        const items = formData.items || [];
        if (targetIndex < 0 || targetIndex >= items.length) return;
        const newItems = [...items];
        const [movedItem] = newItems.splice(index, 1);
        newItems.splice(targetIndex, 0, movedItem);
        setFormData((prev: any) => ({
            ...prev,
            items: newItems
        }));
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
            setSaveToInventory(item.saveToInventory !== false);
            setUseInventoryDescription(false);
            setCustomDescription(item.description || '');
        }
        setPrice(item.unitPrice);
        setQty(item.quantity);
        setIsSubItem(item.isSubItem || false);

        handleRemoveItem(index);
    };

    const handleSave = async () => {
        if (!formData.customerId || formData.items.length === 0) {
            toast.warning('Vui lòng chọn khách hàng và ít nhất 1 sản phẩm');
            return;
        }

        let res;
        if (formData.id) {
            res = await updateSalesOrder(formData.id, formData);
        } else {
            res = await submitSalesOrder('system', formData);
        }

        if (res.success) {
            toast.success('Lưu thành công!');
            cleanUrlActionParams();
            forceUnlockScroll();
            setIsFormOpen(false);
            router.refresh();
        } else {
            toast.error('Lỗi: ' + res.error);
        }
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        setActionModal({
            isOpen: true,
            title: 'Chuyển Trạng Thái',
            message: `Bạn có chắc chắn muốn chuyển trạng thái đơn hàng sang "${newStatus}"?`,
            action: async () => {
                const res = await updateSalesOrderStatus(id, newStatus);
                if (res.success) {
                    setOrders(orders.map((o: any) => o.id === id ? { ...o, status: newStatus } : o));
                } else toast.error(res.error);
            }
        });
    };

    const handleDelete = async (id: string) => {
        setActionModal({
            isOpen: true,
            title: 'Xóa Đơn Đặt Hàng',
            message: 'Hành động này sẽ Xóa đơn đặt hàng này hoàn toàn (không thể phục hồi). Bạn chắc chắn chứ?',
            action: async () => {
                const res = await deleteSalesOrder(id);
                if (res.success) {
                    setOrders(orders.filter((o: any) => o.id !== id));
                } else toast.error(res.error);
            }
        });
    };

    const handleConfirmConvert = async () => {
        if (!convertModalId) return;
        setIsConverting(true);
        const res = await convertOrderToInvoice(convertModalId);
        if (res.success) {
            toast.success("Đã tạo Hóa Đơn thành công!");
            router.push('/sales/invoices');
        } else {
            toast.error(res.error);
            setIsConverting(false);
            setConvertModalId(null);
        }
    };

    const baseFilteredOrders = useMemo(() => {
        let result = orders;

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter((o: any) =>
                o.code?.toLowerCase().includes(query) ||
                o.customer?.name?.toLowerCase().includes(query)
            );
        }

        if (dateFrom) result = result.filter((o: any) => o.date >= dateFrom);
        if (dateTo) result = result.filter((o: any) => o.date <= dateTo);

        return result;
    }, [orders, searchQuery, dateFrom, dateTo]);

    const stats = useMemo(() => {
        return {
            ALL: {
                count: baseFilteredOrders.length,
                amount: baseFilteredOrders.reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
            },
            DRAFT: {
                count: baseFilteredOrders.filter((o: any) => o.status === 'DRAFT').length,
                amount: baseFilteredOrders.filter((o: any) => o.status === 'DRAFT').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
            },
            CONFIRMED: {
                count: baseFilteredOrders.filter((o: any) => o.status === 'CONFIRMED').length,
                amount: baseFilteredOrders.filter((o: any) => o.status === 'CONFIRMED').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
            },
            COMPLETED: {
                count: baseFilteredOrders.filter((o: any) => o.status === 'COMPLETED').length,
                amount: baseFilteredOrders.filter((o: any) => o.status === 'COMPLETED').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
            },
            CANCELLED: {
                count: baseFilteredOrders.filter((o: any) => o.status === 'CANCELLED').length,
                amount: baseFilteredOrders.filter((o: any) => o.status === 'CANCELLED').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
            }
        };
    }, [baseFilteredOrders]);

    const orderAnalytics = useMemo(() => {
        const timeFilteredOrders = orders.filter((o: any) => matchTimeFilter(o.date || o.createdAt, analyticsTimeFilter));
        const draft = timeFilteredOrders.filter((o: any) => o.status === 'DRAFT');
        const confirmed = timeFilteredOrders.filter((o: any) => o.status === 'CONFIRMED');
        const completed = timeFilteredOrders.filter((o: any) => o.status === 'COMPLETED');
        const cancelled = timeFilteredOrders.filter((o: any) => o.status === 'CANCELLED');

        const statusChartData = [
            { name: 'Bản Dự Thảo', count: draft.length, amount: draft.reduce((s: number, o: any) => s + (o.totalAmount || 0), 0), color: '#f59e0b' },
            { name: 'Chốt Đơn', count: confirmed.length, amount: confirmed.reduce((s: number, o: any) => s + (o.totalAmount || 0), 0), color: '#3b82f6' },
            { name: 'Hoàn Thành', count: completed.length, amount: completed.reduce((s: number, o: any) => s + (o.totalAmount || 0), 0), color: '#10b981' },
            { name: 'Đã Hủy', count: cancelled.length, amount: cancelled.reduce((s: number, o: any) => s + (o.totalAmount || 0), 0), color: '#ef4444' }
        ].filter(d => d.count > 0);

        const customerMap: Record<string, { name: string; amount: number; count: number }> = {};
        timeFilteredOrders.forEach((o: any) => {
            if (o.status !== 'CANCELLED') {
                const cName = o.customer?.name || 'Khách vãng lai';
                if (!customerMap[cName]) {
                    customerMap[cName] = { name: cName, amount: 0, count: 0 };
                }
                customerMap[cName].amount += (o.totalAmount || 0);
                customerMap[cName].count++;
            }
        });

        const topCustomers = Object.values(customerMap)
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 5);

        const totalValidCount = timeFilteredOrders.length - cancelled.length;
        const completionRate = totalValidCount > 0 
            ? Math.round((completed.length / totalValidCount) * 100) 
            : 0;

        return {
            totalCount: timeFilteredOrders.length,
            statusChartData,
            topCustomers,
            completionRate
        };
    }, [orders, analyticsTimeFilter]);

    const statsCards = [
        { id: 'ALL', label: 'Tất Cả', count: stats.ALL.count, amount: stats.ALL.amount, colorClass: 'stat-card-purple', icon: LayoutList },
        { id: 'DRAFT', label: 'Bản Dự Thảo', count: stats.DRAFT.count, amount: stats.DRAFT.amount, colorClass: 'stat-card-amber', icon: FileText },
        { id: 'CONFIRMED', label: 'Chốt Đơn', count: stats.CONFIRMED.count, amount: stats.CONFIRMED.amount, colorClass: 'stat-card-blue', icon: FolderClock },
        { id: 'COMPLETED', label: 'Hoàn Thành', count: stats.COMPLETED.count, amount: stats.COMPLETED.amount, colorClass: 'stat-card-green', icon: CheckCircle2 },
        { id: 'CANCELLED', label: 'Đã Hủy', count: stats.CANCELLED.count, amount: stats.CANCELLED.amount, colorClass: 'stat-card-red', icon: XCircle },
    ];

    const filteredOrders = useMemo(() => {
        let result = baseFilteredOrders;

        if (statusFilter !== 'ALL') {
            result = result.filter((o: any) => o.status === statusFilter);
        }

        result.sort((a: any, b: any) => {
            if (sortBy === 'date_desc') return new Date(b.date).getTime() - new Date(a.date).getTime();
            if (sortBy === 'date_asc') return new Date(a.date).getTime() - new Date(b.date).getTime();
            if (sortBy === 'amount_desc') return b.totalAmount - a.totalAmount;
            if (sortBy === 'amount_asc') return a.totalAmount - b.totalAmount;
            if (sortBy === 'code_asc') return (a.code || '').localeCompare(b.code || '');
            if (sortBy === 'code_desc') return (b.code || '').localeCompare(a.code || '');
            return 0;
        });

        return result;
    }, [baseFilteredOrders, statusFilter, sortBy]);

    const { paginatedItems, paginationProps } = usePagination(filteredOrders, 15);

    return (
        <>
            <div className="flex flex-col gap-5">
                {/* Standard ERP Header Bar */}
                <PageHeader
                    badge="BÁN HÀNG &amp; ĐƠN ĐẶT HÀNG (SO)"
                    tagline="Quản lý theo dõi tiến trình và trạng thái các đơn đặt hàng"
                    title="Đơn Đặt Hàng Bán"
                    count={orders.length}
                    actions={
                        <Button
                            onClick={handleOpenCreate}
                            className="btn btn-primary gap-2 h-[36px] px-3.5 text-xs font-bold rounded-lg shadow-sm flex items-center"
                        >
                            <Plus size={15} className="stroke-[2.5]" />
                            <span>Tạo Đơn Đặt Hàng Mới</span>
                        </Button>
                    }
                />

                {/* Filter Cards */}
                <div className="flex flex-wrap gap-3 mb-5">
                    {statsCards.map(stat => (
                        <div
                            key={stat.id}
                            onClick={() => setStatusFilter(stat.id)}
                            className={`stat-card ${stat.colorClass} cursor-pointer flex-1 min-w-[150px] transition-all hover:-translate-y-0.5 ${statusFilter === stat.id ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                        >
                            <div className="flex justify-between items-start mb-1.5">
                                <span className="stat-title text-[10px] font-bold uppercase tracking-wider">{stat.label}</span>
                                <div className="stat-icon p-1.5 rounded-full flex items-center justify-center">
                                    <stat.icon size={15} />
                                </div>
                            </div>
                            <div className="stat-info">
                                <span className="stat-value text-2xl font-bold">{stat.count}</span>
                            </div>
                            {stat.amount > 0 && (
                                <div className="mt-1.5 text-[11px] font-semibold opacity-85 break-words whitespace-nowrap overflow-hidden text-ellipsis">
                                    {formatMoney(stat.amount)}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* Sales Orders Analytics Dashboard */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden mb-5">
                    <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-2xs">
                                <BarChart3 className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <span>Phân Tích Tiến Trình Đơn Đặt Hàng Bán (SO)</span>
                                    <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700">
                                        Tỷ lệ hoàn tất: {orderAnalytics.completionRate}%
                                    </span>
                                </h3>
                                <p className="text-[11px] text-slate-400 hidden sm:block">
                                    Trực quan hóa tỷ trọng các trạng thái đơn hàng và khách hàng đặt giá trị cao nhất
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <AnalyticsTimeFilter value={analyticsTimeFilter} onChange={setAnalyticsTimeFilter} />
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

                    {!isChartCollapsed && (
                        <div className="p-4 sm:p-5">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                {/* Chart 1 (5 cols): Tỷ lệ trạng thái đơn hàng */}
                                <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                        <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                                            Cơ Cấu Trạng Thái Đơn Hàng
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-semibold">{orderAnalytics.totalCount} đơn</span>
                                    </div>

                                    <div className="min-h-[208px] w-full flex flex-col sm:flex-row items-center gap-3 pt-1">
                                        {orderAnalytics.statusChartData.length > 0 ? (
                                            <>
                                                <div className="relative w-[160px] h-[160px] shrink-0 flex items-center justify-center">
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <PieChart>
                                                            <Pie
                                                                data={orderAnalytics.statusChartData}
                                                                cx="50%"
                                                                cy="50%"
                                                                startAngle={90}
                                                                endAngle={-270}
                                                                innerRadius="62%"
                                                                outerRadius="88%"
                                                                paddingAngle={orderAnalytics.statusChartData.length > 1 ? 2 : 0}
                                                                dataKey="count"
                                                                stroke="none"
                                                                isAnimationActive={false}
                                                            >
                                                                {orderAnalytics.statusChartData.map((entry: any, index: number) => (
                                                                    <Cell key={"status-cell-" + index} fill={entry.color} />
                                                                ))}
                                                            </Pie>
                                                            <RechartsTooltip
                                                                formatter={(value: any, _name: any, item: any) => [
                                                                    value + " đơn (" + formatMoney(item?.payload?.amount || 0) + ")",
                                                                    item?.payload?.name || 'Số lượng'
                                                                ]}
                                                            />
                                                        </PieChart>
                                                    </ResponsiveContainer>
                                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                                        <span className="text-[9px] uppercase font-bold text-slate-400">Hoàn tất</span>
                                                        <span className="text-sm font-black font-mono text-emerald-600">
                                                            {orderAnalytics.completionRate}%
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="flex-1 w-full space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
                                                    {orderAnalytics.statusChartData.map((entry: any, idx: number) => {
                                                        const pct = orderAnalytics.totalCount > 0 ? Math.round((entry.count / orderAnalytics.totalCount) * 100) : 0;
                                                        return (
                                                            <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white border border-slate-200/70 text-[11px]">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                                                                    <span className="font-semibold text-slate-700 truncate">{entry.name}</span>
                                                                </div>
                                                                <span className="font-mono font-bold text-slate-900 shrink-0">
                                                                    {entry.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full text-center text-xs text-slate-400 italic py-10">Chưa có dữ liệu đơn hàng</div>
                                        )}
                                    </div>
                                </div>

                                {/* Chart 2 (7 cols): Top khách hàng đặt mua nhiều nhất */}
                                <div className="lg:col-span-7 p-4 rounded-xl bg-slate-50/60 border border-slate-200/80 flex flex-col justify-between">
                                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70">
                                        <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                                            Top Khách Hàng Đặt Mua Giá Trị Cao Nhất
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-semibold">5 đối tác lớn nhất</span>
                                    </div>

                                    <div className="h-52 w-full flex flex-col justify-around space-y-2">
                                        {orderAnalytics.topCustomers.length > 0 ? (
                                            orderAnalytics.topCustomers.map((cust: any, idx: number) => {
                                                const maxAmt = orderAnalytics.topCustomers[0]?.amount || 1;
                                                const pct = Math.min(100, Math.max(5, Math.round((cust.amount / maxAmt) * 100)));
                                                return (
                                                    <div key={idx} className="space-y-1">
                                                        <div className="flex items-center justify-between text-xs">
                                                            <span className="font-bold text-slate-800 truncate max-w-[260px]" title={cust.name}>
                                                                {idx + 1}. {cust.name}
                                                            </span>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <span className="text-[10px] text-slate-400">{cust.count} đơn</span>
                                                                <span className="font-mono font-bold text-blue-600">
                                                                    {formatMoney(cust.amount)}
                                                                </span>
                                                            </div>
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
                                                Chưa có dữ liệu đặt hàng
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
                {/* Filter Ribbon */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3 mb-5 flex gap-3 items-center flex-wrap">
                    <div className="flex-1 relative min-w-[200px]">
                        <input
                            type="text"
                            placeholder="Tìm theo Mã SO, Tên khách hàng..."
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
                            title="Từ ngày"
                        />
                        <span className="text-slate-400">-</span>
                        <input
                            type="date"
                            className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 bg-white shadow-xs"
                            value={dateTo}
                            onChange={e => setDateTo(e.target.value)}
                            title="Đến ngày"
                        />
                    </div>

                    {/* Employee Filter */}
                    {isAdminOrManager && users && users.length > 0 && (
                        <div className="shrink-0 min-w-[180px] w-full sm:w-auto">
                            <select
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-700 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 cursor-pointer shadow-xs"
                                defaultValue={typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('employeeId') || '' : ''}
                                onChange={(e) => {
                                    const newEmployeeId = e.target.value;
                                    const params = new URLSearchParams(window.location.search);
                                    if (newEmployeeId) {
                                        params.set('employeeId', newEmployeeId);
                                    } else {
                                        params.delete('employeeId');
                                    }
                                    window.location.href = `/sales/orders?${params.toString()}`;
                                }}
                            >
                                <option value="">Lọc: Tất cả nhân viên</option>
                                {users.map((u: any) => (
                                    <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex items-center gap-2 min-w-[180px]">
                        <select
                            className="border border-slate-300 px-2.5 py-1.5 rounded-lg text-xs outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10 w-full bg-white cursor-pointer shadow-xs"
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value)}
                        >
                            <option value="date_desc">Ngày (Mới nhất)</option>
                            <option value="date_asc">Ngày (Cũ nhất)</option>
                            <option value="amount_desc">Tổng Tiền (Cao → Thấp)</option>
                            <option value="amount_asc">Tổng Tiền (Thấp → Cao)</option>
                            <option value="code_asc">Mã SO (A-Z)</option>
                            <option value="code_desc">Mã SO (Z-A)</option>
                        </select>
                    </div>
                </div>

                <div className="overflow-x-auto pb-2">
                    <Table>
                        <thead className="bg-slate-50/80 border-b border-slate-200">
                            <tr>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('code')}>
                                    <div className="flex items-center gap-1">
                                        Mã SO {sortBy === 'code_asc' ? <ChevronUp size={13} /> : sortBy === 'code_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('date')}>
                                    <div className="flex items-center gap-1">
                                        Ngày Lập {sortBy === 'date_asc' ? <ChevronUp size={13} /> : sortBy === 'date_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-left font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">Khách Hàng</th>
                                <th className="text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3 cursor-pointer hover:text-primary transition-colors select-none" onClick={() => handleSort('amount')}>
                                    <div className="flex items-center justify-end gap-1">
                                        Tổng Tiền {sortBy === 'amount_asc' ? <ChevronUp size={13} /> : sortBy === 'amount_desc' ? <ChevronDown size={13} /> : <ArrowUpDown size={13} className="opacity-30" />}
                                    </div>
                                </th>
                                <th className="text-center font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">Trạng Thái</th>
                                <th className="text-right font-bold text-[11px] text-slate-600 uppercase tracking-wider py-3 px-3">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.map((o: any) => (
                                <tr key={o.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="py-3 px-3">
                                        <div className="flex items-center gap-1.5">
                                            <PackageCheck size={15} className="text-emerald-600" />
                                            <button
                                                type="button"
                                                onClick={() => setQuickViewOrder(o)}
                                                className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline transition-colors block text-xs text-left cursor-pointer"
                                                title="Xem nhanh Đơn Đặt Hàng"
                                            >
                                                {o.code}
                                            </button>
                                        </div>
                                    </td>
                                    <td className="py-3 px-3 text-slate-600 text-xs" suppressHydrationWarning>{formatDate(new Date(o.date))}</td>
                                    <td className="py-3 px-3">
                                        {o.customerId ? (
                                            <Link href={`/customers/${o.customerId}`} className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline transition-colors block text-xs">
                                                {o.customer?.name}
                                            </Link>
                                        ) : (
                                            <span className="text-xs text-slate-800">{o.customer?.name}</span>
                                        )}
                                    </td>
                                    <td className="py-3 px-3 text-right font-bold text-xs text-slate-900">{formatMoney(o.totalAmount)}</td>
                                    <td className="py-3 px-3 text-center">
                                        <StatusBadge status={o.status} />
                                    </td>
                                    <td className="py-3 px-3 text-right">
                                        <div className="flex justify-end items-center gap-1.5">
                                            <div className="flex items-center gap-0.5">
                                                {o.status === 'DRAFT' && (
                                                    <button onClick={() => handleEdit(o)} title="Chỉnh sửa" className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors cursor-pointer">
                                                        <Edit2 size={14} />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setQuickViewOrder(o)}
                                                    title="Xem nhanh Đơn Đặt Hàng"
                                                    className="h-[21px] px-2 text-[10px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded inline-flex items-center gap-1 shadow-2xs transition-all cursor-pointer shrink-0"
                                                >
                                                    <Eye size={13} />
                                                    <span>Xem nhanh</span>
                                                </button>
                                                <Link href={`/sales/orders/${o.id}`} title="Xem chi tiết" className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors block">
                                                    <FileText size={14} />
                                                </Link>
                                                <Link href={`/print/sales/order/${o.id}`} target="_blank" title="Tải PDF / In ấn" className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors block">
                                                    <Download size={14} />
                                                </Link>
                                                <Link href={`/public/sales/order/${o.id}`} target="_blank" title="Link xem Public" className="p-1 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-md transition-colors block">
                                                    <LinkIcon size={14} />
                                                </Link>
                                                {o.status === 'DRAFT' && (
                                                    <button onClick={() => handleDelete(o.id)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer" title="Xóa">
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>

                                            {o.status === 'DRAFT' && (
                                                <button onClick={() => handleStatusChange(o.id, 'CONFIRMED')} title="Chốt Đơn" className="h-6 px-2 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50/90 border border-emerald-200/80 hover:bg-emerald-100 transition-colors flex items-center gap-1 rounded-md shrink-0 cursor-pointer">
                                                    Chốt Đơn
                                                </button>
                                            )}
                                            {o.status === 'CONFIRMED' && (
                                                <button onClick={() => handleStatusChange(o.id, 'COMPLETED')} className="h-6 px-2 text-[10.5px] font-semibold text-indigo-700 bg-indigo-50/90 border border-indigo-200/80 hover:bg-indigo-100 transition-colors flex items-center gap-1 rounded-md shrink-0 cursor-pointer" title="Hoàn Thành">
                                                    <PackageCheck size={12} /> Xong
                                                </button>
                                            )}
                                            {(o.status === 'DRAFT' || o.status === 'CONFIRMED') && (
                                                <button onClick={() => setConvertModalId(o.id)} className="h-6 px-2 text-[10.5px] font-semibold text-amber-700 bg-amber-50/90 border border-amber-200/80 hover:bg-amber-100 transition-colors flex items-center gap-1 rounded-md shrink-0 cursor-pointer" title="Tạo Hóa Đơn Tự Động">
                                                    <ArrowRightLeft size={11} /> Lên HĐ
                                                </button>
                                            )}
                                        </div>
                                    </td>
                            </tr>
                        ))}
                        {paginatedItems.length === 0 && (
                            <tr><td colSpan={6} className="py-8 text-center text-gray-500">Chưa có đơn đặt hàng nào khớp bộ lọc</td></tr>
                        )}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-gray-800">
                            <td colSpan={3} className="py-4 px-4 text-right">
                                Tổng Cộng ({filteredOrders.length} Đơn Hàng):
                            </td>
                            <td className="py-4 text-right text-primary">
                                {formatMoney(filteredOrders.reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0))}
                            </td>
                            <td colSpan={2}></td>
                        </tr>
                    </tfoot>
                </Table>
                </div>
                <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />
            </div>

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }}
                confirmBeforeClose={formData.items.length > 0 || Boolean(formData.customerId) || Boolean(formData.notes)}
                title={formData.id ? "Sửa Đơn Đặt Hàng" : "Tạo Đơn Đặt Hàng Mới"}
                maxWidth="1000px"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <Button onClick={() => { setIsFormOpen(false); cleanUrlActionParams(); forceUnlockScroll(); }} variant="secondary" className="px-4 h-[34px] text-xs border-slate-200 shadow-2xs text-slate-700 font-semibold bg-white hover:bg-slate-50 flex justify-center items-center cursor-pointer">Hủy</Button>
                        <Button onClick={handleSave} className="flex items-center justify-center gap-1.5 px-6 h-[34px] text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 shadow-2xs transition-all text-white rounded-lg cursor-pointer">
                            <Save size={14} /> Lưu Đơn Hàng
                        </Button>
                    </div>
                }
            >
                <div className="flex flex-col gap-4 py-1">
                    <div>
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Thông tin chung</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Mã Đơn</label>
                                <input
                                    type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                    value={formData.code}
                                    onChange={e => setFormData({ ...formData, code: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Khách Hàng (*)</label>
                                <SearchableSelect
                                    options={(customers || []).map((c: any) => ({ value: c.id, label: c.name || c.email || "Khách hàng" }))}
                                    value={formData.customerId || ''}
                                    onChange={val => setFormData({ ...formData, customerId: val })}
                                    placeholder="-- Chọn KH --"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày Lập Đơn</label>
                                <input
                                    type="date" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                    value={formData.date}
                                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Dự Án Lắp Đặt (Tùy chọn)</label>
                                <SearchableSelect
                                    options={(projects || []).map((p: any) => ({ value: p.id, label: p.name || p.title || p.code || "Dự án" }))}
                                    value={formData.projectId || ''}
                                    onChange={val => setFormData({ ...formData, projectId: val })}
                                    placeholder="-- Chọn Dự án --"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Hiệu Lực Đến</label>
                                <input
                                    type="date" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white"
                                    value={formData.validUntil || ''}
                                    onChange={e => setFormData({ ...formData, validUntil: e.target.value })}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Ghi chú</label>
                                <textarea
                                    rows={3}
                                    className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400 resize-y"
                                    value={formData.notes || ''}
                                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                    placeholder="Ghi chú thêm..."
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
                                    <label className={`flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold px-2 py-0.5 rounded-md border select-none transition-all ${saveToInventory ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70' : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70'}`}>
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
                            <div className="flex flex-wrap gap-2.5 items-end mb-2">
                                <div className="flex-1 min-w-[150px]">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Tên Sản Phẩm</label>
                                    {!isCustomProduct ? (
                                        <SearchableSelect
                                            options={(products || []).map((p: any) => ({ value: p.id, label: `${p.sku || p.code || "SP"} - ${p.name || ""}` }))}
                                            value={selectedProduct || ''}
                                            onChange={handleProductSelect}
                                            placeholder="-- Chọn Sản Phẩm --"
                                        />
                                    ) : (
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white placeholder:text-slate-400" placeholder="Nhập tên dịch vụ/sản phẩm..." value={customName} onChange={e => setCustomName(e.target.value)} />
                                    )}
                                </div>
                                {isCustomProduct && (
                                    <div className="w-20 shrink-0">
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">ĐVT</label>
                                        <input type="text" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-slate-900 bg-white text-center" placeholder="Đơn vị" value={customUnit} onChange={e => setCustomUnit(e.target.value)} />
                                    </div>
                                )}
                                <div className="w-36 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                                        {isPriceInclusiveVat ? 'Đ.giá (gồm VAT)' : 'Đơn giá'}
                                    </label>
                                    <input type="number" step="any" min="0" className={`w-full h-[34px] border rounded-lg px-2.5 py-1 text-xs outline-none transition-all text-slate-900 bg-white ${isPriceInclusiveVat ? 'border-emerald-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-emerald-50/20 font-semibold text-emerald-800' : 'border-slate-200 focus:border-primary focus:ring-1 focus:ring-primary/20'}`} value={price} onChange={e => setPrice(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-24 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Thuế suất</label>
                                    <TaxRateSelect
                                        value={customTaxRate}
                                        onChange={(val) => setCustomTaxRate(val)}
                                    />
                                </div>
                                <div className="w-16 shrink-0">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">SL</label>
                                    <input type="number" step="any" min="0.0001" className="w-full h-[34px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all text-center text-slate-900 bg-white" value={qty} onChange={e => setQty(parseFloat(e.target.value) || 0)} />
                                </div>
                                <div className="w-20 shrink-0 flex flex-col items-center justify-center">
                                    <label className="block text-[10px] font-semibold text-slate-400 mb-1 uppercase tracking-wide text-center">T/Phần bộ?</label>
                                    <div className="h-[34px] flex items-center justify-center">
                                        <input type="checkbox" className="w-4 h-4 outline-none cursor-pointer accent-emerald-600 rounded" checked={isSubItem} onChange={e => setIsSubItem(e.target.checked)} />
                                    </div>
                                </div>
                                <Button onClick={handleAddItem} variant="secondary" className="shrink-0 h-[34px] px-4 border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 shadow-2xs font-semibold text-xs rounded-lg flex items-center justify-center">Thêm</Button>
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
                                <textarea rows={2} className={`w-full border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all resize-none text-xs text-slate-900 bg-white placeholder:text-slate-400`} placeholder="Ghi chú thêm thông số, tính năng cho sản phẩm này..." value={customDescription} onChange={e => setCustomDescription(e.target.value)}></textarea>
                            </div>

                            {formData.items.length > 0 && (
                                <div className="border border-slate-200 rounded-xl overflow-x-auto mt-2">
                                    <table className="w-full min-w-[600px] text-xs bg-white text-left">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <tr>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-16">STT</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider">Sản Phẩm</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-16">SL</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-28">Đ.Giá</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-20">Thuế</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-right w-32">Thành Tiền</th>
                                                <th className="p-2.5 font-bold text-[11px] uppercase tracking-wider text-center w-10"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {formData.items.map((item: any, i: number) => {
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
                                                                    : item.isSubItem 
                                                                        ? 'bg-slate-50/50 hover:bg-slate-50' 
                                                                        : 'hover:bg-slate-50/80'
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
                                                                        disabled={i === formData.items.length - 1}
                                                                        onClick={() => moveItem(i, 'down')}
                                                                        className="p-0.5 hover:text-emerald-600 disabled:opacity-20 cursor-pointer"
                                                                        title="Di chuyển xuống"
                                                                    >
                                                                        <ChevronDown size={10} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="p-2.5 text-slate-800" style={item.isSubItem ? { paddingLeft: '1.5rem' } : {}}>
                                                            <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                                                                {item.isSubItem && <span className="text-slate-400">↳</span>}
                                                                <span className={item.isSubItem ? 'text-slate-600 font-medium' : ''}>{item.productName || item.customName}</span>
                                                                {item.saveToInventory === false && (
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200" title="Sản phẩm dùng 1 lần cho đơn hàng này, không lưu vào kho">
                                                                        ⚡ Dùng 1 lần
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {item.description && <div className="text-[11px] text-slate-500 mt-0.5 max-w-sm whitespace-pre-wrap">{item.description}</div>}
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
                                                                <button type="button" onClick={() => handleEditItem(i)} className="text-blue-600 hover:text-blue-800 p-1 hover:bg-blue-50 rounded transition-colors" title="Sửa dòng này"><Edit2 size={14} /></button>
                                                                <button type="button" onClick={() => handleRemoveItem(i)} className="text-rose-500 hover:text-rose-700 p-1 hover:bg-rose-50 rounded transition-colors" title="Xóa"><Trash2 size={14} /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                        <tfoot className="bg-slate-50 border-t border-slate-200 text-slate-700 text-xs">
                                            <tr>
                                                <td colSpan={5} className="p-2.5 text-right">Tổng tiền trước thuế:</td>
                                                <td className="p-2.5 text-right font-medium font-mono">{formatMoney(formData.subTotal || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                            <tr>
                                                <td colSpan={5} className="p-2.5 text-right">Tổng tiền thuế:</td>
                                                <td className="p-2.5 text-right font-medium text-slate-500 font-mono">{formatMoney(formData.taxAmount || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                            <tr className="border-t border-slate-200">
                                                <td colSpan={5} className="p-2.5 text-right font-bold text-xs">Tổng Cộng:</td>
                                                <td className="p-2.5 text-right font-bold text-emerald-700 text-sm font-mono">{formatMoney(formData.totalAmount || 0)}</td>
                                                <td className="p-2.5"></td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            </Modal>
            {/* Convert Modal */}
            <Modal isOpen={!!convertModalId} onClose={() => !isConverting && setConvertModalId(null)} title="Xác nhận Lên Hóa Đơn">
                <div className="space-y-4 font-sans">
                    <p className="text-[13px] text-slate-600 leading-relaxed m-0">
                        Bạn có chắc chắn muốn chuyển dữ liệu từ Đơn Đặt Hàng này thành <strong className="text-slate-900">Hóa Đơn</strong> không? Các thông tin chi tiết sẽ được tự động sao chép sang Hóa Đơn mới.
                    </p>

                    <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80">
                        <div className="w-9 h-9 rounded-lg bg-white text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 shadow-2xs">
                            <ArrowRightLeft size={18} />
                        </div>
                        <div className="text-xs text-slate-700 leading-relaxed">
                            <strong className="block text-slate-900 font-bold mb-0.5">Cập nhật tự động</strong>
                            Đơn đặt hàng này sẽ tự động chuyển thành trạng thái <strong className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-700 font-bold">"Hoàn Thành"</strong> sau quá trình khởi tạo thành công.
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

            <SalesOrderQuickViewDrawer
                isOpen={!!quickViewOrder}
                onClose={() => setQuickViewOrder(null)}
                order={quickViewOrder}
                onStatusChange={(id: string, newStatus: string) => handleStatusChange(id, newStatus)}
                onEdit={(ord: any) => {
                    setQuickViewOrder(null);
                    handleEdit(ord);
                }}
                onConvertToInvoice={(id: string) => {
                    setQuickViewOrder(null);
                    setConvertModalId(id);
                }}
                onOrderLoaded={(updated: any) => {
                    setOrders((prev: any[]) => prev.map((o: any) => o.id === updated.id ? updated : o));
                }}
            />
        </>
    );
}
