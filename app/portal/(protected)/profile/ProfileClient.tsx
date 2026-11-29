'use client';

import React, { useState } from 'react';
import {
    UserCog,
    Building2,
    Lock,
    Save,
    Users,
    Landmark,
    CheckCircle2,
    AlertCircle,
    Eye,
    EyeOff,
    ShieldCheck,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { updatePortalProfileAction, changePortalPasswordAction } from './actions';

interface CustomerProfileData {
    id: string;
    code: string | null;
    name: string;
    shortName: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    billingAddress: string | null;
    shippingAddress: string | null;
    taxCode: string | null;
    contactName: string | null;
    website: string | null;
    bankAccount: string | null;
    bankName: string | null;
    bankBranch: string | null;
    paymentTerms: string | null;
    creditLimit: number | null;
    lastLoginAt: string | null;
    contacts: { id: string; name: string; position: string | null; phone: string | null; email: string | null }[];
    managers: { id: string; name: string; email: string }[];
}

export default function ProfileClient({ customer }: { customer: CustomerProfileData }) {
    const [phone, setPhone] = useState(customer.phone || '');
    const [contactName, setContactName] = useState(customer.contactName || '');
    const [shippingAddress, setShippingAddress] = useState(customer.shippingAddress || customer.address || '');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPasswords, setShowPasswords] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingProfile(true);
        setProfileMsg(null);
        const res = await updatePortalProfileAction({ phone, contactName, shippingAddress });
        if (res.success) {
            setProfileMsg({ type: 'success', text: 'Đã cập nhật thông tin liên hệ & giao hàng thành công!' });
        } else {
            setProfileMsg({ type: 'error', text: res.error || 'Có lỗi xảy ra.' });
        }
        setSavingProfile(false);
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingPassword(true);
        setPasswordMsg(null);
        const res = await changePortalPasswordAction({ currentPassword, newPassword, confirmPassword });
        if (res.success) {
            setPasswordMsg({ type: 'success', text: 'Đổi mật khẩu thành công! Mật khẩu mới có hiệu lực từ lần đăng nhập tới.' });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } else {
            setPasswordMsg({ type: 'error', text: res.error || 'Không thể đổi mật khẩu.' });
        }
        setSavingPassword(false);
    };

    return (
        <div className="space-y-6 pb-8">
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
                    <UserCog size={22} />
                </div>
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Hồ Sơ Doanh Nghiệp & Bảo Mật</h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Quản lý thông tin tài khoản khách hàng, địa chỉ giao nhận và mật khẩu truy cập Portal.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Left Column: Legal Info + Editable Contact + Contacts List */}
                <div className="xl:col-span-7 space-y-6">
                    {/* Read-only Legal Company Profile */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                <Building2 size={18} className="text-emerald-600" />
                                Thông Tin Pháp Lý & Chính Sách
                            </h2>
                            {customer.code && (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                                    {customer.code}
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Tên doanh nghiệp</span>
                                <strong className="text-sm text-slate-900">{customer.name}</strong>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Email tài khoản Portal</span>
                                <strong className="text-slate-800 break-all">{customer.email || '—'}</strong>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Mã số thuế</span>
                                <strong className="font-mono text-slate-800">{customer.taxCode || '—'}</strong>
                            </div>
                            <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Địa chỉ xuất hóa đơn</span>
                                <span className="font-medium text-slate-800">{customer.billingAddress || customer.address || '—'}</span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Hạn mức công nợ</span>
                                <strong className="font-mono text-emerald-700">
                                    {customer.creditLimit && customer.creditLimit > 0 ? formatCurrency(customer.creditLimit) : 'Theo hợp đồng'}
                                </strong>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">Điều khoản thanh toán</span>
                                <strong className="text-slate-800">{customer.paymentTerms || 'Tiêu chuẩn'}</strong>
                            </div>
                        </div>

                        {(customer.bankAccount || customer.bankName) && (
                            <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 text-xs flex items-start gap-2.5">
                                <Landmark size={16} className="text-indigo-600 mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-bold text-slate-800">Tài khoản ngân hàng đăng ký</p>
                                    <p className="text-slate-600 mt-0.5">
                                        STK: <strong className="font-mono">{customer.bankAccount || '—'}</strong>
                                        {customer.bankName ? ` • ${customer.bankName}` : ''}
                                        {customer.bankBranch ? ` (${customer.bankBranch})` : ''}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Editable Contact & Shipping Form */}
                    <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                        <div className="pb-3 border-b border-slate-100">
                            <h2 className="text-base font-bold text-slate-900">Cập Nhật Liên Hệ & Địa Chỉ Giao Hàng</h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Bạn có thể tự cập nhật người nhận hàng, SĐT liên hệ và địa chỉ giao hàng mặc định.
                            </p>
                        </div>

                        {profileMsg && (
                            <div
                                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                                    profileMsg.type === 'success'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                }`}
                            >
                                {profileMsg.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                                <span>{profileMsg.text}</span>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">Người liên hệ chính</label>
                                <input
                                    type="text"
                                    value={contactName}
                                    onChange={(e) => setContactName(e.target.value)}
                                    placeholder="Họ và tên người đại diện / nhận hàng"
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">Số điện thoại liên hệ</label>
                                <input
                                    type="text"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="09xx xxx xxx"
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">Địa chỉ giao hàng mặc định</label>
                                <textarea
                                    rows={2}
                                    value={shippingAddress}
                                    onChange={(e) => setShippingAddress(e.target.value)}
                                    placeholder="Nhập địa chỉ nhận hàng / kho hàng..."
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingProfile}
                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
                            >
                                <Save size={15} />
                                <span>{savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                            </button>
                        </div>
                    </form>
                </div>

                {/* Right Column: Change Password + Contacts */}
                <div className="xl:col-span-5 space-y-6">
                    {/* Change Password Card */}
                    <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                <Lock size={18} className="text-emerald-600" />
                                Đổi Mật Khẩu Đăng Nhập
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowPasswords(!showPasswords)}
                                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                                {showPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
                                {showPasswords ? 'Ẩn' : 'Hiện'}
                            </button>
                        </div>

                        {passwordMsg && (
                            <div
                                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                                    passwordMsg.type === 'success'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-rose-50 border-rose-200 text-rose-800'
                                }`}
                            >
                                {passwordMsg.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                                <span>{passwordMsg.text}</span>
                            </div>
                        )}

                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu hiện tại</label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    required
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Xác nhận mật khẩu mới</label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={savingPassword}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                            <ShieldCheck size={15} />
                            <span>{savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</span>
                        </button>
                    </form>

                    {/* Contacts Directory */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-3">
                        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
                            <Users size={18} className="text-indigo-600" />
                            Danh Sách Người Liên Hệ ({customer.contacts.length})
                        </h2>
                        {customer.contacts.length === 0 ? (
                            <p className="text-xs text-slate-400 italic py-4 text-center">
                                Chưa có danh sách người liên hệ phụ được lưu trữ.
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {customer.contacts.map((c) => (
                                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                                        <p className="font-bold text-slate-900">
                                            {c.name}
                                            {c.position && <span className="ml-1.5 text-[10px] font-semibold text-slate-500">({c.position})</span>}
                                        </p>
                                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-slate-600 mt-1">
                                            {c.phone && <span className="font-mono">{c.phone}</span>}
                                            {c.email && <span>{c.email}</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
