'use client';

import React, { useState, useMemo } from 'react';
import { Modal } from '@/app/components/ui/Modal';
import {
    CustomerReferrerDTO,
    ReferrerType,
    CommissionBasis,
    createCustomerReferrer,
    updateCustomerReferrer,
    deleteCustomerReferrer,
} from './referral-actions';
import { useToast } from '@/app/components/providers/ToastProvider';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import {
    UserPlus,
    Plus,
    Edit3,
    Trash2,
    Check,
    Loader2,
    Users,
    Phone,
    Building2,
    Landmark,
    Percent,
    Search,
    Copy,
} from 'lucide-react';

export const REFERRER_TYPE_META: Record<
    ReferrerType,
    { label: string; shortLabel: string; badgeClass: string }
> = {
    COLLABORATOR: {
        label: 'Cộng tác viên (CTV)',
        shortLabel: 'CTV',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    ACQUAINTANCE: {
        label: 'Người quen / KH giới thiệu',
        shortLabel: 'Người quen',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    PARTNER: {
        label: 'Đối tác / Đại lý',
        shortLabel: 'Đối tác',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    STAFF: {
        label: 'Nhân viên nội bộ',
        shortLabel: 'Nội bộ',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
};

interface CustomerReferrerManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    referrers: CustomerReferrerDTO[];
    onReferrersChange: (next: CustomerReferrerDTO[]) => void;
    users?: { id: string; name: string }[];
    canEdit: boolean;
    canDelete: boolean;
    onFilterByReferrer?: (referrerId: string) => void;
}

const emptyForm = {
    code: '',
    name: '',
    type: 'COLLABORATOR' as ReferrerType,
    phone: '',
    email: '',
    company: '',
    bankName: '',
    bankAccount: '',
    bankAccountName: '',
    commissionRate: '5',
    commissionBasis: 'PAID' as CommissionBasis,
    linkedUserId: '',
    notes: '',
};

export function CustomerReferrerManagerModal({
    isOpen,
    onClose,
    referrers,
    onReferrersChange,
    users = [],
    canEdit,
    canDelete,
    onFilterByReferrer,
}: CustomerReferrerManagerModalProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState('');
    const [filterType, setFilterType] = useState<string>('ALL');

    const filteredReferrers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return referrers.filter((r) => {
            if (filterType !== 'ALL' && r.type !== filterType) return false;
            if (!q) return true;
            return (
                r.name.toLowerCase().includes(q) ||
                (r.code && r.code.toLowerCase().includes(q)) ||
                (r.phone && r.phone.toLowerCase().includes(q)) ||
                (r.company && r.company.toLowerCase().includes(q))
            );
        });
    }, [referrers, search, filterType]);

    const resetForm = () => {
        setEditingId(null);
        setForm(emptyForm);
    };

    const startEdit = (r: CustomerReferrerDTO) => {
        setEditingId(r.id);
        setForm({
            code: r.code || '',
            name: r.name,
            type: r.type || 'COLLABORATOR',
            phone: r.phone || '',
            email: r.email || '',
            company: r.company || '',
            bankName: r.bankName || '',
            bankAccount: r.bankAccount || '',
            bankAccountName: r.bankAccountName || '',
            commissionRate: String(r.commissionRate ?? 0),
            commissionBasis: r.commissionBasis || 'PAID',
            linkedUserId: r.linkedUserId || '',
            notes: r.notes || '',
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) {
            toast.error('Vui lòng nhập tên người giới thiệu / CTV');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                code: form.code.trim() || null,
                name: form.name.trim(),
                type: form.type,
                phone: form.phone.trim() || null,
                email: form.email.trim() || null,
                company: form.company.trim() || null,
                bankName: form.bankName.trim() || null,
                bankAccount: form.bankAccount.trim() || null,
                bankAccountName: form.bankAccountName.trim() || null,
                commissionRate: parseFloat(form.commissionRate) || 0,
                commissionBasis: form.commissionBasis,
                linkedUserId: form.type === 'STAFF' ? form.linkedUserId || null : null,
                notes: form.notes.trim() || null,
            };

            if (editingId) {
                const updated = await updateCustomerReferrer(editingId, payload);
                onReferrersChange(referrers.map((item) => (item.id === editingId ? updated : item)));
                toast.success('Đã cập nhật thông tin người giới thiệu');
            } else {
                const created = await createCustomerReferrer(payload);
                onReferrersChange([...referrers, created].sort((a, b) => a.name.localeCompare(b.name)));
                toast.success('Đã thêm người giới thiệu / CTV mới');
            }
            resetForm();
        } catch (err: any) {
            toast.error(err.message || 'Lỗi lưu thông tin người giới thiệu');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (r: CustomerReferrerDTO) => {
        const ok = await confirm({
            title: 'Xóa người giới thiệu / CTV?',
            message:
                r.customerCount > 0
                    ? `"${r.name}" đang gắn với ${r.customerCount} khách hàng. Khi xóa, các khách hàng sẽ được giữ nguyên nhưng không còn gắn nguồn giới thiệu này (lịch sử chi hoa hồng liên quan cũng sẽ bị xóa).`
                    : `Bạn có chắc muốn xóa "${r.name}"?`,
            variant: 'danger',
            confirmText: 'Xóa',
        });
        if (!ok) return;

        try {
            await deleteCustomerReferrer(r.id);
            onReferrersChange(referrers.filter((item) => item.id !== r.id));
            if (editingId === r.id) resetForm();
            toast.success(`Đã xóa "${r.name}"`);
        } catch (err: any) {
            toast.error(err.message || 'Không thể xóa người giới thiệu');
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200">
                        <UserPlus size={16} />
                    </div>
                    <div>
                        <div className="text-sm font-bold text-slate-900">Quản Lý Người Giới Thiệu &amp; Cộng Tác Viên (CTV)</div>
                        <p className="text-[11px] font-normal text-slate-500 m-0">
                            Lưu thông tin liên hệ, tỷ lệ hoa hồng mặc định và tài khoản ngân hàng để đối soát chi trả
                        </p>
                    </div>
                </div>
            }
            maxWidth="980px"
        >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: Form */}
                {canEdit && (
                    <form
                        onSubmit={handleSubmit}
                        className="lg:col-span-5 bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2.5 h-fit"
                    >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                {editingId ? <Edit3 size={13} className="text-amber-600" /> : <Plus size={13} className="text-indigo-600" />}
                                {editingId ? 'Cập nhật CTV / Người giới thiệu' : 'Thêm CTV / Người giới thiệu'}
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

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Phân loại</label>
                                <select
                                    value={form.type}
                                    onChange={(e) => setForm({ ...form, type: e.target.value as ReferrerType })}
                                    className="w-full h-[34px] px-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                >
                                    <option value="COLLABORATOR">Cộng tác viên (CTV)</option>
                                    <option value="ACQUAINTANCE">Người quen / KH cũ</option>
                                    <option value="PARTNER">Đối tác / Đại lý</option>
                                    <option value="STAFF">Nhân viên nội bộ</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Mã định danh</label>
                                <input
                                    type="text"
                                    value={form.code}
                                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                                    placeholder="Tự sinh (CTV-001)"
                                    className="w-full h-[34px] px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                />
                            </div>
                        </div>

                        {form.type === 'STAFF' && users.length > 0 && (
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Liên kết tài khoản nhân viên</label>
                                <select
                                    value={form.linkedUserId}
                                    onChange={(e) => {
                                        const uid = e.target.value;
                                        const found = users.find((u) => u.id === uid);
                                        setForm({
                                            ...form,
                                            linkedUserId: uid,
                                            name: form.name || found?.name || '',
                                        });
                                    }}
                                    className="w-full h-[34px] px-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                >
                                    <option value="">-- Chọn nhân viên (tùy chọn) --</option>
                                    {users.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Họ tên / Đơn vị giới thiệu <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                placeholder="VD: Anh Nguyễn Văn A (Kỹ thuật IT)"
                                className="w-full h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600 font-semibold"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Số điện thoại / Zalo</label>
                                <input
                                    type="text"
                                    value={form.phone}
                                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                    placeholder="090..."
                                    className="w-full h-[34px] px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">Đơn vị / Công ty</label>
                                <input
                                    type="text"
                                    value={form.company}
                                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                                    placeholder="Nơi công tác..."
                                    className="w-full h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                                />
                            </div>
                        </div>

                        {/* Commission Rule Box */}
                        <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-200/80 space-y-2">
                            <div className="text-[11px] font-bold text-indigo-800 flex items-center gap-1">
                                <Percent size={12} /> Chính sách chia hoa hồng mặc định
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tỷ lệ hoa hồng (%)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        step={0.5}
                                        value={form.commissionRate}
                                        onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
                                        className="w-full h-[32px] px-2 text-xs font-mono font-bold text-indigo-700 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Cơ sở tính hoa hồng</label>
                                    <select
                                        value={form.commissionBasis}
                                        onChange={(e) => setForm({ ...form, commissionBasis: e.target.value as CommissionBasis })}
                                        className="w-full h-[32px] px-2 text-[11px] font-semibold bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
                                    >
                                        <option value="PAID">Trên Thực thu (đã TT)</option>
                                        <option value="REVENUE">Trên Doanh số hóa đơn</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Bank Info for Commission Payout */}
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                            <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                <Landmark size={12} className="text-emerald-600" /> Tài khoản nhận chuyển khoản hoa hồng
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    value={form.bankName}
                                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                                    placeholder="Ngân hàng (VD: Vietcombank)"
                                    className="w-full h-[32px] px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                                />
                                <input
                                    type="text"
                                    value={form.bankAccount}
                                    onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                                    placeholder="Số tài khoản"
                                    className="w-full h-[32px] px-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                                />
                            </div>
                            <input
                                type="text"
                                value={form.bankAccountName}
                                onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
                                placeholder="Tên chủ tài khoản (VD: NGUYEN VAN A)"
                                className="w-full h-[32px] px-2 text-xs uppercase bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Ghi chú thỏa thuận</label>
                            <textarea
                                rows={2}
                                value={form.notes}
                                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                placeholder="Ghi chú riêng về cách tính hoặc kỳ chốt hoa hồng..."
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600 resize-none"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={saving}
                            className="w-full h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                            {saving ? <Loader2 size={14} className="animate-spin" /> : editingId ? <Check size={14} /> : <Plus size={14} />}
                            <span>{editingId ? 'Lưu cập nhật' : 'Thêm người giới thiệu / CTV'}</span>
                        </button>
                    </form>
                )}

                {/* Right: Search & List */}
                <div className={`${canEdit ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col gap-2.5`}>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Tìm tên, mã, SĐT, đơn vị..."
                                className="w-full h-[34px] pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                            />
                        </div>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                        >
                            <option value="ALL">Tất cả phân loại ({referrers.length})</option>
                            <option value="COLLABORATOR">Cộng tác viên (CTV)</option>
                            <option value="ACQUAINTANCE">Người quen / KH cũ</option>
                            <option value="PARTNER">Đối tác / Đại lý</option>
                            <option value="STAFF">Nhân viên nội bộ</option>
                        </select>
                    </div>

                    <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                        {filteredReferrers.length === 0 ? (
                            <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400">
                                <UserPlus size={24} className="mx-auto mb-2 opacity-40" />
                                <p className="text-xs font-semibold text-slate-600">Chưa có người giới thiệu / CTV nào</p>
                                <p className="text-[11px] mt-0.5">Thêm danh sách CTV hoặc người quen giới thiệu để gắn vào khách hàng và tính hoa hồng.</p>
                            </div>
                        ) : (
                            filteredReferrers.map((r) => {
                                const meta = REFERRER_TYPE_META[r.type] || REFERRER_TYPE_META.COLLABORATOR;
                                return (
                                    <div
                                        key={r.id}
                                        className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                                            editingId === r.id
                                                ? 'border-indigo-400 bg-indigo-50/40 shadow-2xs'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-bold text-slate-900">{r.name}</span>
                                                {r.code && (
                                                    <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                                        {r.code}
                                                    </span>
                                                )}
                                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}>
                                                    {meta.shortLabel}
                                                </span>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                                                    HH {r.commissionRate}% ({r.commissionBasis === 'REVENUE' ? 'Doanh số' : 'Thực thu'})
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                                                {r.phone && (
                                                    <span className="inline-flex items-center gap-1 font-mono text-slate-700">
                                                        <Phone size={11} className="text-slate-400" />
                                                        {r.phone}
                                                    </span>
                                                )}
                                                {r.company && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Building2 size={11} className="text-slate-400" />
                                                        {r.company}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (onFilterByReferrer) {
                                                            onFilterByReferrer(r.id);
                                                            onClose();
                                                        }
                                                    }}
                                                    className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline cursor-pointer"
                                                >
                                                    <Users size={11} />
                                                    {r.customerCount} khách hàng
                                                </button>
                                            </div>

                                            {(r.bankAccount || r.bankName) && (
                                                <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/80">
                                                    <Landmark size={11} className="text-emerald-600 shrink-0" />
                                                    <span className="font-semibold">{r.bankName || 'NH'}</span>
                                                    <span className="font-mono font-bold text-slate-800">{r.bankAccount}</span>
                                                    {r.bankAccountName && <span className="text-slate-500">({r.bankAccountName})</span>}
                                                    {r.bankAccount && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(r.bankAccount || '');
                                                                toast.success('Đã sao chép STK', r.bankAccount || '');
                                                            }}
                                                            className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                                                            title="Sao chép số tài khoản"
                                                        >
                                                            <Copy size={11} />
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() => startEdit(r)}
                                                    className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                                                    title="Chỉnh sửa"
                                                >
                                                    <Edit3 size={14} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(r)}
                                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                                    title="Xóa"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}
