'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
    Ruler, 
    Plus, 
    Search, 
    Edit2, 
    Trash2, 
    Star, 
    Package, 
    Check, 
    AlertCircle, 
    RefreshCw,
    Layers,
    ArrowUpRight
} from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { Modal } from '@/app/components/ui/Modal';
import { PageHeader } from '@/app/components/ui/PageHeader';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { toast } from '@/app/components/providers/ToastProvider';
import { getUnits, createUnit, updateUnit, deleteUnit } from './actions';

export default function UnitClient() {
    const [units, setUnits] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_USE' | 'UNUSED' | 'DEFAULT'>('ALL');

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUnit, setEditingUnit] = useState<any | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isDefault, setIsDefault] = useState(false);
    const [syncProducts, setSyncProducts] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Delete modal
    const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await getUnits();
            setUnits(data);
        } catch (error) {
            toast.error('Không thể tải danh sách đơn vị tính!');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleOpenCreate = () => {
        setEditingUnit(null);
        setName('');
        setDescription('');
        setIsDefault(false);
        setSyncProducts(true);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (unit: any) => {
        setEditingUnit(unit);
        setName(unit.name);
        setDescription(unit.description || '');
        setIsDefault(!!unit.isDefault);
        setSyncProducts(true);
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanName = name.trim();
        if (!cleanName) {
            toast.error('Vui lòng nhập tên đơn vị tính!');
            return;
        }

        setIsSubmitting(true);
        try {
            if (editingUnit) {
                await updateUnit(editingUnit.id, {
                    name: cleanName,
                    description: description.trim(),
                    isDefault
                }, syncProducts);
                toast.success(`Đã cập nhật đơn vị tính "${cleanName}" thành công!`);
            } else {
                await createUnit({
                    name: cleanName,
                    description: description.trim(),
                    isDefault
                });
                toast.success(`Đã thêm mới đơn vị tính "${cleanName}" thành công!`);
            }
            setIsModalOpen(false);
            await loadData();
        } catch (error: any) {
            toast.error(error.message || 'Có lỗi xảy ra khi lưu đơn vị tính!');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSetDefault = async (unit: any) => {
        if (unit.isDefault) return;
        try {
            await updateUnit(unit.id, {
                name: unit.name,
                description: unit.description,
                isDefault: true
            }, false);
            toast.success(`Đã đặt "${unit.name}" làm đơn vị tính mặc định!`);
            await loadData();
        } catch (error: any) {
            toast.error(error.message || 'Không thể đặt mặc định!');
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setIsDeleting(true);
        try {
            await deleteUnit(deleteTarget.id);
            toast.success(`Đã xóa đơn vị tính "${deleteTarget.name}"!`);
            setDeleteTarget(null);
            await loadData();
        } catch (error: any) {
            toast.error(error.message || 'Không thể xóa đơn vị tính!');
        } finally {
            setIsDeleting(false);
        }
    };

    const filteredUnits = units.filter(u => {
        if (statusFilter === 'IN_USE' && !(u.productCount > 0)) return false;
        if (statusFilter === 'UNUSED' && (u.productCount > 0)) return false;
        if (statusFilter === 'DEFAULT' && !u.isDefault) return false;

        if (!searchTerm) return true;
        const q = searchTerm.toLowerCase();
        return u.name.toLowerCase().includes(q) || (u.description && u.description.toLowerCase().includes(q));
    });

    const { paginatedItems: paginatedUnits, paginationProps, setCurrentPage } = usePagination(filteredUnits, 15);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, statusFilter, setCurrentPage]);

    const defaultUnit = units.find(u => u.isDefault);
    const inUseUnitsCount = units.filter(u => (u.productCount || 0) > 0).length;
    const totalProductsCount = units.reduce((acc, u) => acc + (u.productCount || 0), 0);

    return (
        <div className="space-y-5 w-full pb-8">
            {/* Standard Full-Width ERP Header */}
            <PageHeader
                badge="KHO VẬN & HÀNG HÓA"
                categoryColor="emerald"
                tagline="Quy chuẩn danh mục đơn vị đo lường cho sản phẩm, dịch vụ và hàng hóa trong toàn hệ thống"
                title="Quản Lý Đơn Vị Tính"
                itemCount={units.length}
                itemLabel="đơn vị"
                actions={
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <button
                            type="button"
                            onClick={loadData}
                            disabled={loading}
                            className="h-9 px-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all shadow-2xs cursor-pointer"
                            title="Tải lại danh sách"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            <span>Làm mới</span>
                        </button>
                        <Link
                            href="/inventory/unit-conversions"
                            className="h-9 px-3.5 bg-teal-50 hover:bg-teal-100/80 text-teal-800 border border-teal-200/80 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all shadow-2xs"
                        >
                            <Layers size={14} />
                            <span>Quy Đổi Đa Cấp</span>
                        </Link>
                        <button
                            type="button"
                            onClick={handleOpenCreate}
                            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs shadow-emerald-600/20 transition-all cursor-pointer"
                        >
                            <Plus size={15} strokeWidth={2.5} />
                            <span>Thêm Đơn Vị Tính</span>
                        </button>
                    </div>
                }
            />

            {/* Quick Stats Banner (4 Balanced Full-Width KPI Cards) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Tổng Đơn Vị Tính</p>
                        <h3 className="text-2xl font-extrabold font-mono text-slate-900 mt-1 leading-none">{units.length}</h3>
                        <p className="text-xs text-slate-500 mt-1.5 truncate">Sẵn sàng áp dụng cho kho & bán hàng</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <Ruler size={20} />
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/30 via-white to-white shadow-2xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Đơn Vị Mặc Định</p>
                        <h3 className="text-2xl font-extrabold text-emerald-700 mt-1 leading-none truncate">{defaultUnit?.name || 'Cái'}</h3>
                        <p className="text-xs text-emerald-600 mt-1.5 truncate">Tự động chọn khi tạo sản phẩm mới</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        <Star size={20} className="fill-emerald-600" />
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/30 via-white to-white shadow-2xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">Đơn Vị Đang Dùng</p>
                        <h3 className="text-2xl font-extrabold font-mono text-teal-700 mt-1 leading-none">
                            {inUseUnitsCount} <span className="text-sm font-semibold text-slate-400">/ {units.length}</span>
                        </h3>
                        <p className="text-xs text-teal-600 mt-1.5 truncate">Đã gắn với danh mục sản phẩm</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center shrink-0">
                        <Check size={20} />
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/30 via-white to-white shadow-2xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Sản Phẩm Đang Sử Dụng</p>
                        <h3 className="text-2xl font-extrabold font-mono text-blue-700 mt-1 leading-none">{totalProductsCount}</h3>
                        <p className="text-xs text-blue-600 mt-1.5 truncate">Sản phẩm & dịch vụ trong danh mục</p>
                    </div>
                    <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                        <Package size={20} />
                    </div>
                </div>
            </div>

            {/* Unified Filter, Search & Units Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Filter & Search Bar */}
                <div className="p-4 border-b border-slate-200/80 bg-slate-50/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                        <div className="relative w-full sm:flex-1 sm:max-w-md">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Tìm kiếm theo tên đơn vị tính, mô tả..."
                                className="w-full h-10 pl-10 pr-4 bg-white border border-slate-200/90 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition-all shadow-2xs"
                            />
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
                            {[
                                { id: 'ALL', label: 'Tất cả', count: units.length },
                                { id: 'IN_USE', label: 'Đang dùng', count: inUseUnitsCount },
                                { id: 'UNUSED', label: 'Chưa dùng', count: units.length - inUseUnitsCount },
                                { id: 'DEFAULT', label: 'Mặc định', count: defaultUnit ? 1 : 0 },
                            ].map((f) => {
                                const active = statusFilter === f.id;
                                return (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setStatusFilter(f.id as any)}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                            active
                                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                                : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    >
                                        <span>{f.label}</span>
                                        <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold font-mono ${
                                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {f.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="text-xs sm:text-[13px] text-slate-600 font-medium shrink-0">
                        Hiển thị <span className="font-bold text-slate-900 font-mono">{filteredUnits.length}</span> / <span className="font-mono">{units.length}</span> đơn vị
                    </div>
                </div>

                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                    {loading ? (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center text-slate-500 text-xs">
                            <div className="flex items-center justify-center gap-2">
                                <RefreshCw size={16} className="animate-spin text-emerald-600" />
                                <span>Đang tải danh sách đơn vị tính...</span>
                            </div>
                        </div>
                    ) : paginatedUnits.length === 0 ? (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                            <Ruler size={24} className="mx-auto text-slate-400 mb-2" />
                            <p className="font-semibold text-slate-700 text-xs">
                                {searchTerm || statusFilter !== 'ALL'
                                    ? 'Không tìm thấy đơn vị tính nào phù hợp với bộ lọc hiện tại.'
                                    : 'Chưa có đơn vị tính nào trong hệ thống.'}
                            </p>
                        </div>
                    ) : (
                        paginatedUnits.map((u, idx) => {
                            const rowNumber = (paginationProps.currentPage - 1) * paginationProps.itemsPerPage + idx + 1;
                            const canDeleteUnit = !u.isDefault && !(u.productCount > 0);
                            const statusBadge = u.isDefault
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : u.productCount > 0
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200';
                            const statusLabel = u.isDefault
                                ? 'Mặc định'
                                : u.productCount > 0
                                    ? 'Đang dùng'
                                    : 'Chưa dùng';

                            return (
                                <div
                                    key={`m-${u.id}`}
                                    className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEdit(u)}
                                                className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                            >
                                                <Ruler size={13} className="text-slate-400 shrink-0" />
                                                <span className="truncate">{u.name}</span>
                                            </button>
                                            <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                                {u.description || (
                                                    <span className="text-slate-400 font-normal italic">Chưa có mô tả</span>
                                                )}
                                            </p>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge}`}>
                                            {statusLabel}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                        <div className="min-w-0">
                                            <span className="text-slate-400 block">Số SP đang dùng</span>
                                            {u.productCount > 0 ? (
                                                <Link
                                                    href={`/inventory/products?search=${encodeURIComponent(u.name)}`}
                                                    className="font-mono font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                                                >
                                                    <span>{u.productCount} SP</span>
                                                    <ArrowUpRight size={11} />
                                                </Link>
                                            ) : (
                                                <span className="font-mono font-bold text-slate-500 block truncate">0 SP</span>
                                            )}
                                        </div>
                                        <div className="text-right min-w-0">
                                            <span className="text-slate-400 block">Phân loại</span>
                                            <span className={`font-bold block truncate ${u.isDefault ? 'text-emerald-700' : 'text-slate-600'}`}>
                                                {u.isDefault ? 'Đang mặc định' : 'Đơn vị thường'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                        <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                            #{rowNumber} • {u.createdAt ? new Date(u.createdAt).toLocaleDateString('vi-VN') : '-'}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                            {!u.isDefault && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSetDefault(u)}
                                                    className="px-2 py-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200 font-semibold cursor-pointer"
                                                >
                                                    Đặt mặc định
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEdit(u)}
                                                className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                            >
                                                Chỉnh sửa
                                            </button>
                                            {canDeleteUnit && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(u)}
                                                    className="px-2 py-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 font-semibold cursor-pointer inline-flex items-center"
                                                    title="Xóa đơn vị tính"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Units Table */}
                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[820px]">
                        <thead>
                            <tr className="bg-slate-50/90 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                                <th className="py-3.5 px-5 w-14 text-center">#</th>
                                <th className="py-3.5 px-4 min-w-[200px]">Tên Đơn Vị Tính</th>
                                <th className="py-3.5 px-4 min-w-[260px]">Mô Tả / Ghi Chú</th>
                                <th className="py-3.5 px-4 text-center min-w-[160px]">Số SP Đang Dùng</th>
                                <th className="py-3.5 px-4 text-center min-w-[150px]">Trạng Thái</th>
                                <th className="py-3.5 px-4 min-w-[140px]">Ngày Tạo</th>
                                <th className="py-3.5 px-5 text-right min-w-[120px]">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="py-14 text-center text-slate-500 text-sm">
                                        <div className="flex items-center justify-center gap-2.5">
                                            <RefreshCw size={18} className="animate-spin text-emerald-600" />
                                            <span>Đang tải danh sách đơn vị tính...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : paginatedUnits.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-14 text-center text-slate-500 text-sm">
                                        {searchTerm || statusFilter !== 'ALL' ? (
                                            <div>Không tìm thấy đơn vị tính nào phù hợp với bộ lọc hiện tại.</div>
                                        ) : (
                                            <div>Chưa có đơn vị tính nào trong hệ thống. Hãy bấm &quot;Thêm Đơn Vị Tính&quot; để tạo mới!</div>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                paginatedUnits.map((u, idx) => {
                                    const rowNumber = (paginationProps.currentPage - 1) * paginationProps.itemsPerPage + idx + 1;
                                    return (
                                        <tr key={u.id} className={`hover:bg-slate-50/80 transition-colors ${u.isDefault ? 'bg-emerald-50/20' : ''}`}>
                                            <td className="py-3.5 px-5 text-center text-slate-500 font-mono text-xs font-medium">
                                                {rowNumber}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="flex items-center gap-2.5 flex-wrap">
                                                    <span className="font-bold text-slate-900 text-sm bg-slate-100/90 hover:bg-slate-200/80 px-3 py-1 rounded-lg border border-slate-200/80 transition-colors">
                                                        {u.name}
                                                    </span>
                                                    {u.isDefault && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                            <Star size={11} className="fill-amber-500 text-amber-500" /> Mặc định
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4 text-sm text-slate-700">
                                                {u.description || <span className="text-slate-400 italic text-xs">Chưa có mô tả</span>}
                                            </td>
                                            <td className="py-3.5 px-4 text-center">
                                                {u.productCount > 0 ? (
                                                    <Link
                                                        href={`/inventory/products?search=${encodeURIComponent(u.name)}`}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                                                        title={`Xem các sản phẩm có đơn vị tính ${u.name}`}
                                                    >
                                                        <Package size={13} />
                                                        <span className="font-mono">{u.productCount} SP</span>
                                                        <ArrowUpRight size={12} className="opacity-70" />
                                                    </Link>
                                                ) : (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-slate-500 bg-slate-100/80">
                                                        0 SP
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-center">
                                                {u.isDefault ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-semibold text-xs">
                                                        <Check size={13} className="text-emerald-600" /> Đang mặc định
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSetDefault(u)}
                                                        className="text-slate-600 hover:text-amber-700 hover:bg-amber-50 border border-transparent hover:border-amber-200 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                                                    >
                                                        Đặt mặc định
                                                    </button>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 text-slate-600 text-[13px] font-mono">
                                                {u.createdAt ? new Date(u.createdAt).toLocaleDateString('vi-VN') : '-'}
                                            </td>
                                            <td className="py-3.5 px-5 text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEdit(u)}
                                                        className="w-8 h-8 inline-flex items-center justify-center text-blue-600 hover:text-blue-800 hover:bg-blue-50 border border-transparent hover:border-blue-200 rounded-lg transition-all cursor-pointer"
                                                        title="Chỉnh sửa đơn vị tính"
                                                    >
                                                        <Edit2 size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget(u)}
                                                        disabled={u.isDefault || u.productCount > 0}
                                                        className={`w-8 h-8 inline-flex items-center justify-center rounded-lg transition-all ${
                                                            u.isDefault || u.productCount > 0
                                                                ? 'text-slate-300 cursor-not-allowed'
                                                                : 'text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 cursor-pointer'
                                                        }`}
                                                        title={
                                                            u.isDefault
                                                                ? 'Không thể xóa đơn vị tính mặc định'
                                                                : (u.productCount > 0 ? `Đang có ${u.productCount} sản phẩm sử dụng đơn vị này` : 'Xóa đơn vị tính')
                                                        }
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <Pagination {...paginationProps} pageSizeOptions={[15, 20, 50, 100]} />
            </div>

            {/* Modal Create / Edit */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUnit ? `Chỉnh Sửa Đơn Vị Tính: ${editingUnit.name}` : 'Thêm Mới Đơn Vị Tính'}
                maxWidth="550px"
            >
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block mb-1 text-xs font-bold text-slate-700 uppercase tracking-wider">
                            Tên Đơn Vị Tính <span className="text-rose-500">*</span>
                        </label>
                        <Input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="VD: Cái, Bộ, Hộp, Mét, Cuộn, Kg, Lít..."
                            required
                            autoFocus
                            className="h-10 text-xs font-semibold rounded-xl"
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                            Tên ngắn gọn, chuẩn quy cách hiển thị trên hóa đơn, báo giá và bảng kê sản phẩm.
                        </p>
                    </div>

                    <div>
                        <label className="block mb-1 text-xs font-bold text-slate-700 uppercase tracking-wider">
                            Mô Tả / Ghi Chú (Tùy chọn)
                        </label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={3}
                            placeholder="Ghi chú quy cách hoặc phạm vi sử dụng của đơn vị tính này..."
                            className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all resize-none"
                        />
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isDefault}
                                onChange={(e) => setIsDefault(e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                            />
                            <span className="text-xs font-semibold text-slate-700">
                                Đặt làm đơn vị tính mặc định khi tạo sản phẩm mới
                            </span>
                        </label>

                        {editingUnit && editingUnit.productCount > 0 && (
                            <label className="flex items-start gap-2.5 cursor-pointer bg-amber-50/70 p-3 rounded-xl border border-amber-200/80">
                                <input
                                    type="checkbox"
                                    checked={syncProducts}
                                    onChange={(e) => setSyncProducts(e.target.checked)}
                                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 mt-0.5 cursor-pointer"
                                />
                                <div className="text-xs text-amber-900 leading-relaxed">
                                    <span className="font-bold">Tự động cập nhật tên mới</span> cho toàn bộ <strong>{editingUnit.productCount} sản phẩm</strong> đang sử dụng đơn vị tính cũ &quot;{editingUnit.name}&quot;.
                                </div>
                            </label>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsModalOpen(false)}
                            disabled={isSubmitting}
                            className="h-10 px-4 text-xs font-semibold"
                        >
                            Hủy
                        </Button>
                        <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="h-10 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs"
                        >
                            {isSubmitting ? 'Đang lưu...' : (editingUnit ? 'Lưu Thay Đổi' : 'Tạo Đơn Vị Tính')}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Delete Confirmation Modal */}
            <Modal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                title="Xác Nhận Xóa Đơn Vị Tính"
                maxWidth="450px"
            >
                <div className="p-6 space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                        <AlertCircle size={24} />
                    </div>
                    <div className="text-center">
                        <h4 className="text-base font-bold text-slate-800">
                            Xóa đơn vị tính &quot;{deleteTarget?.name}&quot;?
                        </h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            Hành động này không thể hoàn tác. Đơn vị tính sẽ bị xóa vĩnh viễn khỏi danh mục hệ thống.
                        </p>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setDeleteTarget(null)}
                            disabled={isDeleting}
                            className="h-9 px-4 text-xs font-semibold"
                        >
                            Hủy
                        </Button>
                        <Button
                            type="button"
                            onClick={confirmDelete}
                            disabled={isDeleting}
                            className="h-9 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs"
                        >
                            {isDeleting ? 'Đang xóa...' : 'Xác Nhận Xóa'}
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
