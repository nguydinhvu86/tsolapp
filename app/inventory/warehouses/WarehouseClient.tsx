'use client'


import { toast } from '@/app/components/providers/ToastProvider';
import React, { useState } from 'react';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { Table } from '@/app/components/ui/Table';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { Modal } from '@/app/components/ui/Modal';
import { Plus, Edit, Home } from 'lucide-react';
import { createWarehouse, updateWarehouse } from '../actions';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/app/i18n/LanguageContext';

export default function WarehouseClient({ initialWarehouses }: { initialWarehouses: any[] }) {
    const router = useRouter();
    const { t } = useTranslation();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingNode, setEditingNode] = useState<any>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [name, setName] = useState('');
    const [location, setLocation] = useState('');
    const [isDefault, setIsDefault] = useState(false);

    const { paginatedItems, paginationProps } = usePagination(initialWarehouses, 15);

    const openCreateModal = () => {
        setEditingNode(null);
        setName('');
        setLocation('');
        setIsDefault(initialWarehouses.length === 0);
        setIsModalOpen(true);
    };

    const openEditModal = (w: any) => {
        setEditingNode(w);
        setName(w.name);
        setLocation(w.location || '');
        setIsDefault(w.isDefault);
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setIsSaving(true);
            const data = { name, location, isDefault };
            if (editingNode) {
                await updateWarehouse(editingNode.id, data);
            } else {
                await createWarehouse(data);
            }
            setIsModalOpen(false);
            router.refresh();
        } catch (error: any) {
            toast.error(error.message || t('warehouses.genericError'));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                        <Home size={20} />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                            Danh Sách Kho Hàng
                        </h1>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                            Quản lý các kho lưu trữ và vị trí hàng hóa ({initialWarehouses.length} kho)
                        </p>
                    </div>
                </div>

                <div>
                    <Button onClick={openCreateModal} className="flex items-center gap-2 text-xs font-semibold px-4 py-2.5 shadow-xs">
                        <Plus size={15} /> {t('warehouses.addBtn')}
                    </Button>
                </div>
            </div>

            {/* Table Container */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Mobile Card View (< 768px) */}
                <div className="md:hidden space-y-2.5 p-3 pb-2 bg-slate-50/40">
                    {paginatedItems.map((w) => (
                        <div
                            key={`m-${w.id}`}
                            className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <button
                                        type="button"
                                        onClick={() => openEditModal(w)}
                                        className="font-mono font-bold text-xs text-slate-900 hover:text-emerald-700 flex items-center gap-1.5 cursor-pointer max-w-full"
                                    >
                                        <Home size={13} className="text-slate-400 shrink-0" />
                                        <span className="truncate">{w.name}</span>
                                    </button>
                                    <p className="text-xs font-semibold text-slate-800 truncate mt-1">
                                        {w.location || (
                                            <span className="text-slate-400 font-normal italic">Chưa cập nhật vị trí</span>
                                        )}
                                    </p>
                                </div>
                                <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                                        w.isDefault
                                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                                    }`}
                                >
                                    {w.isDefault ? t('warehouses.defaultLabel') : t('warehouses.secondaryLabel')}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                <div className="min-w-0">
                                    <span className="text-slate-400 block">{t('warehouses.colLocation')}</span>
                                    <span className="font-semibold text-slate-800 block truncate">
                                        {w.location || '-'}
                                    </span>
                                </div>
                                <div className="text-right min-w-0">
                                    <span className="text-slate-400 block">{t('warehouses.colType')}</span>
                                    <span className={`font-bold block truncate ${w.isDefault ? 'text-blue-700' : 'text-slate-600'}`}>
                                        {w.isDefault ? t('warehouses.defaultLabel') : t('warehouses.secondaryLabel')}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                <span className="text-slate-400 font-mono whitespace-nowrap" suppressHydrationWarning>
                                    {w.createdAt
                                        ? new Date(w.createdAt).toLocaleDateString('vi-VN')
                                        : (w.isDefault ? t('warehouses.defaultLabel') : t('warehouses.secondaryLabel'))}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                    <button
                                        type="button"
                                        onClick={() => openEditModal(w)}
                                        className="px-2 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                                    >
                                        Chỉnh sửa
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                    {paginatedItems.length === 0 && (
                        <div className="bg-white rounded-xl border border-slate-200 py-10 px-4 text-center">
                            <Home size={24} className="mx-auto text-slate-400 mb-2" />
                            <p className="font-semibold text-slate-700 text-xs">{t('warehouses.noWarehouses')}</p>
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left text-xs whitespace-nowrap min-w-[700px]">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">{t('warehouses.colName')}</th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px]">{t('warehouses.colLocation')}</th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px] text-center">{t('warehouses.colType')}</th>
                                <th className="px-4 py-3.5 font-bold uppercase tracking-wider text-[11px] text-right w-[100px]">{t('warehouses.colActions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedItems.length > 0 ? paginatedItems.map((w) => (
                                <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="px-4 py-3.5 font-semibold text-slate-900 text-xs">{w.name}</td>
                                    <td className="px-4 py-3.5 text-slate-500 text-xs">{w.location || '-'}</td>
                                    <td className="px-4 py-3.5 text-center">
                                        {w.isDefault ? (
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider">
                                                <Home size={11} /> {t('warehouses.defaultLabel')}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 text-xs font-medium">{t('warehouses.secondaryLabel')}</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3.5 text-right">
                                        <button 
                                            onClick={() => openEditModal(w)} 
                                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                            title={t('warehouses.modalTitleEdit')}
                                        >
                                            <Edit size={15} />
                                        </button>
                                    </td>
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan={4} className="text-center py-12 text-slate-400 font-medium text-xs">
                                        {t('warehouses.noWarehouses')}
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

            {/* Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingNode ? t('warehouses.modalTitleEdit') : t('warehouses.modalTitleAdd')}
                maxWidth="max-w-lg"
                footer={
                    <div className="flex gap-2 justify-end">
                        <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} className="text-xs">{t('warehouses.btnCancel')}</Button>
                        <Button type="submit" form="warehouseForm" disabled={isSaving} className="text-xs font-semibold">
                            {isSaving ? t('warehouses.btnSaving') : t('warehouses.btnSave')}
                        </Button>
                    </div>
                }
            >
                <form id="warehouseForm" onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block mb-1.5 font-bold text-xs text-slate-700 uppercase tracking-wider">{t('warehouses.formNameLabel')}</label>
                                <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder={t('warehouses.formNamePlaceholder')} className="h-9.5 text-xs" />
                            </div>

                            <div>
                                <label className="block mb-1.5 font-bold text-xs text-slate-700 uppercase tracking-wider">{t('warehouses.formLocationLabel')}</label>
                                <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('warehouses.formLocationPlaceholder')} className="h-9.5 text-xs" />
                            </div>

                            <label className="flex items-center gap-2 cursor-pointer mt-2 pt-2 border-t border-slate-100">
                                <input
                                    type="checkbox"
                                    checked={isDefault}
                                    onChange={(e) => setIsDefault(e.target.checked)}
                                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                                />
                                <span className="font-semibold text-xs text-slate-700">{t('warehouses.formSetDefaultLabel')}</span>
                            </label>
                            {isDefault && <p className="text-[11px] text-slate-400 ml-6">{t('warehouses.formSetDefaultHint')}</p>}

                                            </form>
            </Modal>
        </div>
    );
}
