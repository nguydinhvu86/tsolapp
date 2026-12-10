'use client';
import { toast } from '@/app/components/providers/ToastProvider';

import React, { useEffect, useState } from 'react';
import { Card } from '@/app/components/ui/Card';
import { Input } from '@/app/components/ui/Input';
import { Button } from '@/app/components/ui/Button';
import { Save, CheckCircle2, UserCircle2, ShieldCheck, ShieldAlert, Upload, Wallet, CircleDollarSign, CalendarClock, Activity, ArrowRight, ListTodo, Smartphone, Laptop, Trash2, Loader2 } from 'lucide-react';
import { updateProfile } from './actions';
import { useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useConfirm } from '@/app/components/providers/ConfirmProvider';
import { formatMoney, formatDate } from '@/lib/utils/formatters';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { AvatarImage } from '@/app/components/ui/AvatarImage';

const compressImage = (file: File, maxWidth: number, maxHeight: number, quality: number = 0.8): Promise<File> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return reject(new Error('Canvas context failed'));
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {
                    if (!blob) return reject(new Error('Canvas to Blob failed'));
                    const newFile = new File([blob], file.name, { type: 'image/jpeg', lastModified: Date.now() });
                    resolve(newFile);
                }, 'image/jpeg', quality);
            };
            img.onerror = (error) => reject(error);
        };
        reader.onerror = (error) => reject(error);
    });
};

export function ProfileClient({ initialProfile, initialStats }: { initialProfile: any, initialStats: any }) {
    const router = useRouter();
    const confirm = useConfirm();
    const { update } = useSession();
    const [formData, setFormData] = useState({
        name: initialProfile.name || '',
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    const [isSaving, setIsSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [error, setError] = useState('');

    const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatar || '');
    const [isUploading, setIsUploading] = useState(false);

    // 2FA states
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(initialProfile.twoFactorEnabled || false);
    const [setup2Fa, setSetup2Fa] = useState<{ secret: string, uri: string } | null>(null);
    const [token2Fa, setToken2Fa] = useState('');
    const [isGenerating2Fa, setIsGenerating2Fa] = useState(false);
    const [isVerifying2Fa, setIsVerifying2Fa] = useState(false);

    // Disable 2FA states
    const [disablePassword, setDisablePassword] = useState('');
    const [showDisableForm, setShowDisableForm] = useState(false);

    // Trusted Devices states
    const [trustedDevices, setTrustedDevices] = useState<Array<{
        id: string;
        deviceName: string;
        platform: string;
        browser: string;
        ipAddress: string;
        createdAt: string;
        lastUsedAt: string;
        expiresAt: number;
    }>>([]);
    const [currentDeviceId, setCurrentDeviceId] = useState<string | null>(null);
    const [isLoadingDevices, setIsLoadingDevices] = useState(true);
    const [isTrustingDevice, setIsTrustingDevice] = useState(false);
    const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);

    const fetchTrustedDevices = async () => {
        setIsLoadingDevices(true);
        try {
            const res = await fetch('/api/auth/trusted-device', { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                setTrustedDevices(Array.isArray(data.devices) ? data.devices : []);
                setCurrentDeviceId(data.currentDeviceId || null);
            }
        } catch (err) {
            console.error('Error fetching trusted devices:', err);
        } finally {
            setIsLoadingDevices(false);
        }
    };

    useEffect(() => {
        fetchTrustedDevices();
    }, []);

    const handleTrustCurrentDevice = async () => {
        setIsTrustingDevice(true);
        try {
            const res = await fetch('/api/auth/trusted-device', { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Không thể tin cậy thiết bị này');
            if (data?.device?.id) {
                await update({ trustedDeviceId: data.device.id }).catch(() => {});
            }
            toast.success('Đã đánh dấu thiết bị này là tin cậy trong 90 ngày!');
            await fetchTrustedDevices();
        } catch (err: any) {
            toast.error(err?.message || 'Có lỗi xảy ra.');
        } finally {
            setIsTrustingDevice(false);
        }
    };

    const handleRevokeDevice = async (deviceId: string, deviceName: string) => {
        const isCurrent = deviceId === currentDeviceId;
        const ok = await confirm({
            title: 'Thu hồi thiết bị tin cậy',
            message: isCurrent
                ? `Bạn có chắc muốn gỡ tin cậy cho thiết bị hiện tại (${deviceName})? Lần truy cập sau sẽ yêu cầu đăng nhập lại.`
                : `Thu hồi quyền tin cậy cho thiết bị "${deviceName}"? Thiết bị đó sẽ bị đăng xuất khỏi hệ thống.`,
            confirmText: 'Thu hồi',
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (!ok) return;

        setRevokingDeviceId(deviceId);
        try {
            const res = await fetch(`/api/auth/trusted-device?deviceId=${encodeURIComponent(deviceId)}`, {
                method: 'DELETE',
            });
            if (!res.ok) throw new Error('Thu hồi thiết bị thất bại');
            toast.success(`Đã thu hồi thiết bị "${deviceName}".`);
            await fetchTrustedDevices();
        } catch (err: any) {
            toast.error(err?.message || 'Có lỗi xảy ra.');
        } finally {
            setRevokingDeviceId(null);
        }
    };

    const handleRevokeAllDevices = async () => {
        const ok = await confirm({
            title: 'Thu hồi tất cả thiết bị tin cậy',
            message: 'Tất cả thiết bị tin cậy và các phiên đăng nhập khác của tài khoản sẽ bị đăng xuất ngay lập tức. Bạn sẽ cần đăng nhập lại.',
            confirmText: 'Thu hồi tất cả',
            cancelText: 'Hủy bỏ',
            variant: 'danger',
        });
        if (!ok) return;

        setRevokingDeviceId('ALL');
        try {
            const res = await fetch('/api/auth/trusted-device?all=true', { method: 'DELETE' });
            if (!res.ok) throw new Error('Không thể thu hồi tất cả thiết bị');
            toast.success('Đã thu hồi tất cả thiết bị tin cậy.');
            await signOut({ callbackUrl: '/login' });
        } catch (err: any) {
            toast.error(err?.message || 'Có lỗi xảy ra.');
            setRevokingDeviceId(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setSaveSuccess(false);
        setError('');

        if (formData.newPassword) {
            if (formData.newPassword !== formData.confirmPassword) {
                setError('Mật khẩu xác nhận không khớp.');
                setIsSaving(false);
                return;
            }
            if (!formData.currentPassword) {
                setError('Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu mới.');
                setIsSaving(false);
                return;
            }
        }

        try {
            await updateProfile({
                name: formData.name,
                currentPassword: formData.currentPassword,
                newPassword: formData.newPassword
            });

            setSaveSuccess(true);
            setFormData(prev => ({ ...prev, currentPassword: '', newPassword: '', confirmPassword: '' })); // clear password fields
            router.refresh();
            setTimeout(() => setSaveSuccess(false), 3000);

        } catch (err: any) {
            setError(err.message || 'Có lỗi xảy ra khi cập nhật hồ sơ');
        } finally {
            setIsSaving(false);
        }
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        try {
            // Compress the image before uploading to bypass NGINX 413 Payload Too Large limits
            const compressedFile = await compressImage(file, 500, 500, 0.8);

            const formData = new FormData();
            formData.append('avatar', compressedFile);

            const res = await fetch('/api/users/avatar', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setAvatarUrl(data.url);
            await update({ avatar: data.url });
            router.refresh(); // Refresh session
        } catch (err: any) {
            toast.error(err.message || 'Upload thất bại (có thể do lỗi cấu hình mạng hoặc file không hỗ trợ)');
        } finally {
            setIsUploading(false);
            e.target.value = ''; // Reset input to allow re-uploading the same file
        }
    };

    const generate2FA = async () => {
        setIsGenerating2Fa(true);
        try {
            const res = await fetch('/api/users/2fa/generate', { method: 'POST' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setSetup2Fa({ secret: data.secret, uri: data.uri });
        } catch (err: any) {
            toast.error(err.message || 'Không thể tạo mã 2FA');
        } finally {
            setIsGenerating2Fa(false);
        }
    };

    const verifyAndEnable2FA = async () => {
        if (!token2Fa || !setup2Fa) return;
        setIsVerifying2Fa(true);
        try {
            const res = await fetch('/api/users/2fa/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ secret: setup2Fa.secret, token: token2Fa })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setTwoFactorEnabled(true);
            setSetup2Fa(null);
            setToken2Fa('');
            await update({ twoFactorEnabled: true });
            toast.success('Bật xác thực 2 yếu tố thành công!');
            router.refresh();
        } catch (err: any) {
            toast.error(err.message || 'Mã xác thực không hợp lệ');
        } finally {
            setIsVerifying2Fa(false);
        }
    };

    const disable2FA = async () => {
        if (!disablePassword) return toast.info('Vui lòng nhập mật khẩu để tắt 2FA');
        try {
            const res = await fetch('/api/users/2fa/disable', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: disablePassword })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setTwoFactorEnabled(false);
            setShowDisableForm(false);
            setDisablePassword('');
            await update({ twoFactorEnabled: false });
            toast.info('Đã tắt xác thực 2 yếu tố');
            router.refresh();
        } catch (err: any) {
            toast.error(err.message || 'Mật khẩu không đúng');
        }
    };

    return (
        <div className="flex flex-col lg:flex-row gap-6">
            {/* Left Column: Settings & Identity */}
            <div className="w-full lg:w-1/3 flex flex-col gap-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs">
                    <div className="flex items-center gap-4 mb-6 relative">
                        <div className="relative shrink-0">
                            <AvatarImage
                                src={avatarUrl}
                                name={initialProfile.name || initialProfile.email}
                                size={80}
                                className="border-2 border-slate-200"
                            />
                            <label className="absolute -bottom-1 -right-1 bg-white rounded-full p-1.5 cursor-pointer shadow-md border border-slate-200 hover:bg-slate-50 transition-colors" title="Tải ảnh lên">
                                {isUploading ? <CheckCircle2 size={16} className="text-primary" /> : <Upload size={16} className="text-slate-600" />}
                                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={isUploading} />
                            </label>
                        </div>
                        <div className="overflow-hidden">
                            <h2 className="text-lg font-bold text-slate-800 truncate mb-1" title={initialProfile.name || initialProfile.email}>{initialProfile.name || initialProfile.email}</h2>
                            <p className="text-sm text-slate-500 mb-1 truncate" title={initialProfile.email}>{initialProfile.email}</p>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                {initialProfile.role}
                            </span>
                        </div>
                    </div>

                    {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg mb-6 border border-red-100 text-sm">{error}</div>}

                    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                        <Input
                            label="Họ và tên hiển thị"
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                            required
                        />

                        <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-200 flex flex-col gap-4">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-800">Đổi Mật Khẩu</h3>
                                <p className="text-xs text-slate-500">Bỏ trống nếu không đổi</p>
                            </div>
                            <Input
                                type="password"
                                value={formData.currentPassword}
                                onChange={e => setFormData({ ...formData, currentPassword: e.target.value })}
                                placeholder="Mật khẩu hiện tại"
                            />
                            <Input
                                type="password"
                                value={formData.newPassword}
                                onChange={e => setFormData({ ...formData, newPassword: e.target.value })}
                                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                            />
                            <Input
                                type="password"
                                value={formData.confirmPassword}
                                onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })}
                                placeholder="Xác nhận mật khẩu mới"
                            />
                        </div>

                        <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-200 flex flex-col gap-4">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                                    {twoFactorEnabled ? <ShieldCheck size={18} className="text-emerald-600" /> : <ShieldAlert size={18} className="text-amber-500" />}
                                    Bảo mật 2 Lớp (2FA)
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">Dùng app Authenticator để bảo vệ tài khoản</p>
                            </div>

                            {!twoFactorEnabled && !setup2Fa && (
                                <Button type="button" onClick={generate2FA} disabled={isGenerating2Fa} className="w-full text-sm">
                                    {isGenerating2Fa ? 'Đang tạo...' : 'Thiết lập ngay'}
                                </Button>
                            )}

                            {!twoFactorEnabled && setup2Fa && (
                                <div className="bg-white p-4 rounded-lg border border-slate-200 flex flex-col items-center gap-4 shadow-sm">
                                    <p className="text-sm font-medium text-center text-slate-700">Quét mã QR bằng Authenticator</p>
                                    <div className="p-2 bg-white rounded-lg shadow-sm border border-slate-100">
                                        <QRCodeSVG value={setup2Fa.uri} size={140} />
                                    </div>
                                    <p className="text-xs text-slate-500 text-center">
                                        Hoặc nhập mã bí mật: <strong className="text-indigo-600 truncate block mt-1 select-all">{setup2Fa.secret}</strong>
                                    </p>
                                    <div className="flex gap-2 w-full mt-2">
                                        <input
                                            type="text"
                                            placeholder="Gồm 6 chữ số"
                                            value={token2Fa}
                                            onChange={e => setToken2Fa(e.target.value)}
                                            maxLength={6}
                                            className="flex-1 text-center font-bold tracking-widest text-lg border border-slate-300 rounded-lg outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                                        />
                                        <Button type="button" onClick={verifyAndEnable2FA} disabled={isVerifying2Fa || token2Fa.length < 6}>
                                            Xác nhận
                                        </Button>
                                    </div>
                                    <Button type="button" variant="secondary" onClick={() => setSetup2Fa(null)} className="w-full text-sm">Hủy bỏ</Button>
                                </div>
                            )}

                            {twoFactorEnabled && !showDisableForm && (
                                <Button type="button" variant="secondary" onClick={() => setShowDisableForm(true)} className="w-full text-sm !text-red-600 !border-red-200 hover:!bg-red-50">
                                    Tắt 2FA
                                </Button>
                            )}

                            {twoFactorEnabled && showDisableForm && (
                                <div className="flex flex-col gap-3">
                                    <Input
                                        type="password"
                                        placeholder="Nhập mật khẩu để tắt"
                                        value={disablePassword}
                                        onChange={e => setDisablePassword(e.target.value)}
                                    />
                                    <div className="flex gap-2">
                                        <Button type="button" onClick={disable2FA} disabled={!disablePassword} className="flex-1 text-sm bg-red-600 hover:bg-red-700 text-white border-transparent">
                                            Xác nhận Tắt
                                        </Button>
                                        <Button type="button" variant="secondary" onClick={() => setShowDisableForm(false)} className="px-3">Hủy</Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Trusted Devices Section */}
                        <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-200 flex flex-col gap-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                                        <Smartphone size={17} className="text-emerald-600 shrink-0" />
                                        Thiết Bị Tin Cậy (90 ngày)
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Duy trì đăng nhập tự động trên điện thoại / máy cá nhân mà không cần nhập lại mật khẩu.
                                    </p>
                                </div>
                            </div>

                            {isLoadingDevices ? (
                                <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                                    <Loader2 size={14} className="animate-spin" />
                                    <span>Đang tải danh sách thiết bị...</span>
                                </div>
                            ) : (
                                <>
                                    {!currentDeviceId ? (
                                        <button
                                            type="button"
                                            onClick={handleTrustCurrentDevice}
                                            disabled={isTrustingDevice}
                                            className="w-full py-2 px-3 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                                        >
                                            {isTrustingDevice ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={15} />}
                                            <span>{isTrustingDevice ? 'Đang lưu thiết bị...' : 'Tin cậy thiết bị hiện tại (90 ngày)'}</span>
                                        </button>
                                    ) : (
                                        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                            <span>Thiết bị này đang được tin cậy (tự động duy trì đăng nhập)</span>
                                        </div>
                                    )}

                                    {trustedDevices.length > 0 && (
                                        <div className="space-y-2 mt-1">
                                            {trustedDevices.map((dev) => {
                                                const isMobile = ['iPhone', 'iPad', 'Android'].includes(dev.platform);
                                                const isCurrent = dev.id === currentDeviceId;
                                                return (
                                                    <div
                                                        key={dev.id}
                                                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-slate-200 text-xs"
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                                                isCurrent ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                                                            }`}>
                                                                {isMobile ? <Smartphone size={15} /> : <Laptop size={15} />}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                                                    <span className="truncate">{dev.deviceName}</span>
                                                                    {isCurrent && (
                                                                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                                                            Thiết bị này
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                                                    IP: {dev.ipAddress} • Hạn: {formatDate(new Date(dev.expiresAt * 1000))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRevokeDevice(dev.id, dev.deviceName)}
                                                            disabled={revokingDeviceId === dev.id}
                                                            title="Thu hồi thiết bị này"
                                                            className="px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1 disabled:opacity-50"
                                                        >
                                                            <Trash2 size={12} />
                                                            <span>Gỡ</span>
                                                        </button>
                                                    </div>
                                                );
                                            })}

                                            {trustedDevices.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={handleRevokeAllDevices}
                                                    disabled={revokingDeviceId === 'ALL'}
                                                    className="w-full py-1.5 px-3 rounded-lg text-[11.5px] font-semibold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    {revokingDeviceId === 'ALL' ? 'Đang thu hồi...' : 'Thu hồi tất cả thiết bị tin cậy'}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="flex justify-end gap-3 mt-2 pt-4 border-t border-slate-100 items-center">
                            {saveSuccess && (
                                <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-semibold mr-auto">
                                    <CheckCircle2 size={15} /> Đã lưu hồ sơ
                                </div>
                            )}
                            <button
                                type="submit"
                                disabled={isSaving}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs shadow-indigo-200 transition-all cursor-pointer disabled:opacity-50"
                            >
                                <Save size={15} /> {isSaving ? 'Đang lưu...' : 'Lưu Thay Đổi'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Right Column: Dashboard & Real-time Stats */}
            {initialStats && (
                <div className="w-full lg:w-2/3 flex flex-col gap-6">
                    {/* Top KPI row */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-emerald-200 transition-all group">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Doanh thu cá nhân</span>
                                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                                    <Wallet size={16} />
                                </div>
                            </div>
                            <span className="text-xl font-bold font-mono text-emerald-700 break-words">{formatMoney(initialStats.revenue)}</span>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-rose-200 transition-all group">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Công nợ tồn</span>
                                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
                                    <CircleDollarSign size={16} />
                                </div>
                            </div>
                            <span className="text-xl font-bold font-mono text-rose-600 break-words">{formatMoney(initialStats.debt)}</span>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-indigo-200 transition-all group">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Tác vụ đang xử lý</span>
                                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
                                    <ListTodo size={16} />
                                </div>
                            </div>
                            <div className="flex items-baseline gap-1">
                                <span className="text-3xl font-bold font-mono text-slate-900">{initialStats.tasks?.length || 0}</span>
                                <span className="text-xs text-slate-400 font-medium">việc</span>
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-blue-200 transition-all group">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Hoạt động gần đây</span>
                                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                                    <Activity size={16} />
                                </div>
                            </div>
                            <div className="flex items-baseline gap-1">
                                <span className="text-3xl font-bold font-mono text-slate-900">{initialStats.activities?.length || 0}</span>
                                <span className="text-xs text-slate-400 font-medium">sự kiện</span>
                            </div>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                        {/* Tasks Section */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col max-h-[500px]">
                            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                                    <CalendarClock size={16} className="text-indigo-600" />
                                    Lịch trình & Nhiệm vụ
                                </h3>
                                <Link href="/tasks" className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                                    Xem tất cả <ArrowRight size={14} />
                                </Link>
                            </div>
                            <div className="overflow-y-auto p-4 flex flex-col gap-3 custom-scrollbar">
                                {(!initialStats.tasks || initialStats.tasks.length === 0) ? (
                                    <div className="text-center py-8 text-slate-400 text-sm">
                                        Không có nhiệm vụ nào đang chờ xử lý
                                    </div>
                                ) : (
                                    initialStats.tasks.map((task: any) => (
                                        <Link key={task.id} href={`/tasks/${task.id}`} className="block p-3 rounded-lg border border-slate-100 hover:border-indigo-200 hover:shadow-sm transition-all group">
                                            <div className="flex justify-between items-start mb-1.5">
                                                <h4 className="text-sm font-semibold text-slate-800 group-hover:text-indigo-700 line-clamp-1">{task.title}</h4>
                                                <span className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ml-2 ${task.priority === 'URGENT' ? 'bg-red-100 text-red-700' : task.priority === 'HIGH' ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'}`}>
                                                    {task.priority === 'URGENT' ? 'CẤP BÁCH' : task.priority === 'HIGH' ? 'CAO' : task.priority === 'MEDIUM' ? 'T.BÌNH' : 'THẤP'}
                                                </span>
                                            </div>
                                            {task.customer && (
                                                <p className="text-xs text-slate-500 mb-2 truncate">Khách hàng: {task.customer.name}</p>
                                            )}
                                            <div className="flex items-center gap-2 justify-between mt-2">
                                                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${task.status === 'TODO' ? 'bg-amber-100 text-amber-800' : task.status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                                                    {task.status === 'TODO' ? 'Cần làm' : task.status === 'IN_PROGRESS' ? 'Đang thực hiện' : 'Đang duyệt'}
                                                </span>
                                                {task.dueDate && (
                                                    <span className={`text-[11px] font-medium flex items-center gap-1.5 ${new Date(task.dueDate) < new Date() ? 'text-red-600' : 'text-slate-500'}`}>
                                                        Hạn: {formatDate(task.dueDate)}
                                                    </span>
                                                )}
                                            </div>
                                        </Link>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Activity Timeline */}
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col max-h-[500px]">
                            <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                                    <Activity size={16} className="text-blue-600" />
                                    Hoạt động gần đây
                                </h3>
                            </div>
                            <div className="overflow-y-auto p-5 custom-scrollbar">
                                {(!initialStats.activities || initialStats.activities.length === 0) ? (
                                    <div className="text-center py-8 text-slate-400 text-sm">
                                        Chưa có hoạt động nào được ghi nhận
                                    </div>
                                ) : (
                                    <div className="relative border-l border-slate-200 ml-3 space-y-6">
                                        {initialStats.activities.map((act: any) => (
                                            <div key={act.id} className="relative pl-6">
                                                <div className={`absolute w-3 h-3 rounded-full -left-[6.5px] top-1.5 border-2 border-white ${act.type === 'INVOICE' || act.type === 'ESTIMATE' ? 'bg-emerald-400' : act.type === 'CUSTOMER' ? 'bg-blue-400' : 'bg-indigo-400'}`} />
                                                <p className="text-xs font-medium text-slate-400 mb-1" suppressHydrationWarning>
                                                    {formatDate(act.date)}
                                                </p>
                                                <p className="text-sm text-slate-800 font-medium">
                                                    {act.action}
                                                    {act.entity && <span className="font-bold text-slate-900 ml-1">({act.entity})</span>}
                                                </p>
                                                {act.details && (
                                                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 bg-slate-50 rounded p-1.5 border border-slate-100 italic">
                                                        {act.details}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

