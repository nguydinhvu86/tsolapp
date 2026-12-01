'use client';

import React, { useState } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import {
    CustomerGroupDTO,
    createCustomerGroup,
    updateCustomerGroup,
    deleteCustomerGroup,
} from './referral-actions';
import { useToast } from '@/app/components/providers/ToastProvider';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import { FolderKanban, Plus, Edit3, Trash2, Check, Loader2, Tag, Users } from 'lucide-react';

const GROUP_COLOR_PRESETS = [
    '#059669', // Emerald
    '#2563eb', // Blue
    '#7c3aed', // Violet
    '#d97706', // Amber
    '#dc2626', // Red
    '#0891b2', // Cyan
    '#db2777', // Pink
    '#4f46e5', // Indigo
    '#475569', // Slate
];

interface CustomerGroupManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    groups: CustomerGroupDTO[];
    onGroupsChange: (nextGroups: CustomerGroupDTO[]) => void;
    canEdit: boolean;
    canDelete: boolean;
    onFilterByGroup?: (groupId: string) => void;
}

export function CustomerGroupManagerModal({
    isOpen,
    onClose,
    groups,
    onGroupsChange,
    canEdit,
    canDelete,
    onFilterByGroup,
}: CustomerGroupManagerModalProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [color, setColor] = useState(GROUP_COLOR_PRESETS[0]);
    const [defaultDiscount, setDefaultDiscount] = useState<string>('0');
    const [defaultCommissionRate, setDefaultCommissionRate] = useState<string>('0');
    const [description, setDescription] = useState('');
    const [saving, setSaving] = useState(false);

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setCode('');
        setColor(GROUP_COLOR_PRESETS[0]);
        setDefaultDiscount('0');
        setDefaultCommissionRate('0');
        setDescription('');
    };

    const startEdit = (g: CustomerGroupDTO) => {
        setEditingId(g.id);
        setName(g.name);
        setCode(g.code || '');
        setColor(g.color || GROUP_COLOR_PRESETS[0]);
        setDefaultDiscount(String(g.defaultDiscount || 0));
        setDefaultCommissionRate(String(g.defaultCommissionRate || 0));
        setDescription(g.description || '');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            toast.error('Vui lòng nhập tên nhóm khách hàng');
            return;
        }
        setSaving(true);
        try {
            if (editingId) {
                const updated = await updateCustomerGroup(editingId, {
                    code: code.trim() || null,
                    name: name.trim(),
                    color,
                    defaultDiscount: parseFloat(defaultDiscount) || 0,
                    defaultCommissionRate: parseFloat(defaultCommissionRate) || 0,
                    description: description.trim() || null,
                });
                onGroupsChange(groups.map((g) => (g.id === editingId ? updated : g)));
                toast.success('Đã cập nhật nhóm khách hàng');
            } else {
                const created = await createCustomerGroup({
                    code: code.trim() || null,
                    name: name.trim(),
                    color,
                    defaultDiscount: parseFloat(defaultDiscount) || 0,
                    defaultCommissionRate: parseFloat(defaultCommissionRate) || 0,
                    description: description.trim() || null,
                });
                onGroupsChange([...groups, created].sort((a, b) => a.name.localeCompare(b.name)));
                toast.success('Đã thêm nhóm khách hàng mới');
            }
            resetForm();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi lưu nhóm khách hàng');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (g: CustomerGroupDTO) => {
        const ok = await confirm({
            title: 'Xóa nhóm khách hàng?',
            message:
                g.customerCount > 0
                    ? `Nhóm "${g.name}" hiện đang có ${g.customerCount} khách hàng. Xóa nhóm sẽ đưa các khách hàng này về trạng thái "Chưa phân nhóm" (không xóa khách hàng).`
                    : `Bạn có chắc muốn xóa nhóm "${g.name}"?`,
            variant: 'danger',
            confirmText: 'Xóa nhóm',
        });
        if (!ok) return;

        try {
            await deleteCustomerGroup(g.id);
            onGroupsChange(groups.filter((item) => item.id !== g.id));
            if (editingId === g.id) resetForm();
            toast.success(`Đã xóa nhóm "${g.name}"`);
        } catch (err: any) {
            toast.error(err.message || 'Không thể xóa nhóm khách hàng');
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
                        <FolderKanban size={16} />
                    </div>
                    <div>
                        <div className="text-sm font-bold text-slate-900">Quản Lý Nhóm Khách Hàng</div>
                        <p className="text-[11px] font-normal text-slate-500 m-0">
                            Phân loại VIP, Đại lý, Dự án, Khách SME, Khách qua CTV để theo dõi &amp; báo cáo doanh số
                        </p>
                    </div>
                </div>
            }
            maxWidth="820px"
        >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Left: Form */}
                {canEdit && (
                    <form
                        onSubmit={handleSubmit}
                        className="md:col-span-5 bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-3 h-fit"
                    >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                {editingId ? <Edit3 size={13} className="text-amber-600" /> : <Plus size={13} className="text-emerald-600" />}
                                {editingId ? 'Chỉnh sửa nhóm' : 'Tạo nhóm mới'}
                            </span>
                            {editingId && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                                >
                                    Hủy sửa
                                </button>
                            )}
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Tên nhóm khách hàng <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="VD: Khách VIP, Đại lý, Dự án..."
                                className="w-full h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Mã nhóm</label>
                                <input
                                    type="text"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    placeholder="Tự sinh (NKH-001)"
                                    className="w-full h-[34px] px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Chiết khấu gợi ý (%)</label>
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step={0.5}
                                    value={defaultDiscount}
                                    onChange={(e) => setDefaultDiscount(e.target.value)}
                                    className="w-full h-[34px] px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Màu nhãn hiển thị</label>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {GROUP_COLOR_PRESETS.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setColor(c)}
                                        style={{ backgroundColor: c }}
                                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                                            color === c ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'opacity-80 hover:opacity-100'
                                        }`}
                                    >
                                        {color === c && <Check size={12} className="text-white stroke-[3]" />}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Mô tả / Chính sách nhóm</label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Ghi chú tiêu chí phân nhóm, ưu đãi..."
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 resize-none"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={saving}
                            className="w-full h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                            {saving ? <Loader2 size={14} className="animate-spin" /> : editingId ? <Check size={14} /> : <Plus size={14} />}
                            <span>{editingId ? 'Lưu thay đổi nhóm' : 'Thêm nhóm khách hàng'}</span>
                        </button>
                    </form>
                )}

                {/* Right: List */}
                <div className={`${canEdit ? 'md:col-span-7' : 'md:col-span-12'} space-y-2 max-h-[430px] overflow-y-auto pr-1`}>
                    <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                        <span className="font-semibold">Danh sách nhóm hiện có ({groups.length})</span>
                    </div>

                    {groups.length === 0 ? (
                        <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-400">
                            <Tag size={24} className="mx-auto mb-2 opacity-40" />
                            <p className="text-xs font-semibold text-slate-600">Chưa có nhóm khách hàng nào</p>
                            <p className="text-[11px] mt-0.5">Hãy tạo nhóm đầu tiên như VIP, Đại lý, Dự án, Khách CTV...</p>
                        </div>
                    ) : (
                        groups.map((g) => (
                            <div
                                key={g.id}
                                className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                                    editingId === g.id
                                        ? 'border-emerald-400 bg-emerald-50/40 shadow-2xs'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span
                                            className="w-3 h-3 rounded-full shrink-0"
                                            style={{ backgroundColor: g.color || '#059669' }}
                                        />
                                        <span className="text-xs font-bold text-slate-900 truncate">{g.name}</span>
                                        {g.code && (
                                            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                                {g.code}
                                            </span>
                                        )}
                                        {g.defaultDiscount > 0 && (
                                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                                CK {g.defaultDiscount}%
                                            </span>
                                        )}
                                    </div>
                                    {g.description && (
                                        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{g.description}</p>
                                    )}
                                    <div className="mt-1.5 flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (onFilterByGroup) {
                                                    onFilterByGroup(g.id);
                                                    onClose();
                                                }
                                            }}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                                        >
                                            <Users size={11} />
                                            <span>{g.customerCount} khách hàng</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => startEdit(g)}
                                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                                            title="Chỉnh sửa nhóm"
                                        >
                                            <Edit3 size={14} />
                                        </button>
                                    )}
                                    {canDelete && (
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(g)}
                                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                            title="Xóa nhóm"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </Modal>
    );
}
