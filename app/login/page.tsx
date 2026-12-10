'use client';

import React, { useEffect, useState } from 'react';
import { signIn, useSession } from 'next-auth/react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { ShieldAlert, Eye, EyeOff, Building2, ShieldCheck, Smartphone, Loader2 } from 'lucide-react';

function getSafeCallbackUrl(): string {
    if (typeof window === 'undefined') return '/';
    try {
        const params = new URLSearchParams(window.location.search);
        const cb = params.get('callbackUrl');
        if (!cb) return '/';
        if (cb.startsWith('/') && !cb.startsWith('//') && !cb.startsWith('/login')) {
            return cb;
        }
        const parsed = new URL(cb);
        if (parsed.origin === window.location.origin && !parsed.pathname.startsWith('/login')) {
            return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
    } catch {
        // Ignore malformed callbackUrl
    }
    return '/';
}

export default function LoginPage() {
    const { update } = useSession();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [token, setToken] = useState('');
    const [showTwoFactor, setShowTwoFactor] = useState(false);
    const [trustDevice, setTrustDevice] = useState(false);
    const [autoLoggingIn, setAutoLoggingIn] = useState(false);
    const [trustedDeviceName, setTrustedDeviceName] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Automatically log back in if this device carries a valid HttpOnly trusted-device cookie
    useEffect(() => {
        let cancelled = false;

        async function tryTrustedDeviceAutoLogin() {
            try {
                const statusRes = await fetch('/api/auth/trusted-device', { cache: 'no-store' });
                if (!statusRes.ok) return;
                const statusData = await statusRes.json();
                if (cancelled) return;

                if (statusData?.authenticated) {
                    window.location.assign(getSafeCallbackUrl());
                    return;
                }

                if (statusData?.canAutoLogin) {
                    setAutoLoggingIn(true);
                    setTrustedDeviceName(statusData.deviceName || '');
                    const res = await signIn('credentials', {
                        redirect: false,
                        trustedDeviceLogin: 'true',
                    });
                    if (cancelled) return;
                    if (!res?.error) {
                        window.location.assign(getSafeCallbackUrl());
                        return;
                    }
                    setAutoLoggingIn(false);
                }
            } catch {
                if (!cancelled) setAutoLoggingIn(false);
            }
        }

        tryTrustedDeviceAutoLogin();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const payload: any = {
                redirect: false,
                email,
                password,
                trustDevice: trustDevice ? 'true' : 'false',
            };

            if (token) {
                payload.token = token;
            }

            const res = await signIn('credentials', payload);

            if (res?.error) {
                if (res.error === '2FA_REQUIRED') {
                    setShowTwoFactor(true);
                    setError('Tài khoản đã bật xác thực 2 yếu tố, vui lòng nhập mã.');
                } else {
                    setError(res.error);
                }
                setLoading(false);
            } else {
                if (trustDevice) {
                    try {
                        const trustRes = await fetch('/api/auth/trusted-device', { method: 'POST' });
                        if (trustRes.ok) {
                            const trustData = await trustRes.json();
                            if (trustData?.device?.id) {
                                await update({ trustedDeviceId: trustData.device.id }).catch(() => {});
                            }
                        }
                    } catch {
                        // Best-effort device cookie registration
                    }
                }
                window.location.assign(getSafeCallbackUrl());
            }
        } catch (err) {
            setError('Đã xảy ra lỗi hệ thống.');
            setLoading(false);
        }
    };

    return (
        <div
            className="font-sans"
            style={{
                display: 'flex', minHeight: '100vh', width: '100%',
                backgroundColor: '#f8fafc'
            }}
        >
            {/* Left Side - Branding/Decoration */}
            <div style={{
                flex: 1,
                backgroundColor: '#0f172a',
                position: 'relative',
                display: 'none',
                flexDirection: 'column',
                justifyContent: 'center',
                padding: '4rem',
                color: 'white',
                overflow: 'hidden'
            }} className="md-flex tech-bg">
                {/* Tech Grid Background */}
                <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)',
                    backgroundSize: '24px 24px', opacity: 0.2, zIndex: 0
                }} />

                {/* Animated Glowing Orbs */}
                <div className="orb-1" style={{
                    position: 'absolute', top: '-10%', left: '-10%', width: '500px', height: '500px',
                    background: 'radial-gradient(circle, rgba(5,150,105,0.4) 0%, rgba(5,150,105,0) 70%)',
                    borderRadius: '50%', zIndex: 1, filter: 'blur(40px)'
                }} />
                <div className="orb-2" style={{
                    position: 'absolute', bottom: '-20%', right: '-10%', width: '600px', height: '600px',
                    background: 'radial-gradient(circle, rgba(20,184,166,0.3) 0%, rgba(20,184,166,0) 70%)',
                    borderRadius: '50%', zIndex: 1, filter: 'blur(50px)'
                }} />

                <div style={{ position: 'relative', zIndex: 10, maxWidth: '580px' }}>
                    <div style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: '64px', height: '64px', borderRadius: '16px',
                        background: 'linear-gradient(135deg, rgba(5,150,105,0.35) 0%, rgba(4,120,87,0.5) 100%)',
                        backdropFilter: 'blur(10px)',
                        WebkitBackdropFilter: 'blur(10px)', marginBottom: '2rem',
                        boxShadow: '0 8px 32px rgba(5,150,105,0.25)', border: '1px solid rgba(52,211,153,0.3)',
                        fontSize: '1.5rem', fontWeight: 800, color: 'white', letterSpacing: '-0.02em',
                    }}>
                        ERP
                    </div>
                    <h1 className="glow-text" style={{
                        fontSize: 'clamp(2.25rem, 3.2vw, 3.25rem)', fontWeight: 800, lineHeight: 1.15, marginBottom: '1.5rem',
                        letterSpacing: '-0.025em',
                        color: '#ffffff'
                    }}>
                        Quản Lý &amp; Vận Hành <br />
                        <span style={{ color: '#34d399' }}>Doanh Nghiệp</span>
                    </h1>
                    <p style={{
                        fontSize: '1.125rem', color: '#cbd5e1', lineHeight: 1.65, fontWeight: 400,
                        maxWidth: '90%'
                    }}>
                        Hệ thống điều hành doanh nghiệp toàn diện. Tối ưu hóa quy trình nghiệp vụ, số hóa tài liệu và kết nối với khách hàng.
                    </p>
                </div>
            </div>

            {/* Right Side - Login Form */}
            <div className="flex-1 flex items-center justify-center p-4 sm:p-8 relative bg-white min-w-0">
                <div className="w-full max-w-[440px] p-6 sm:p-10 rounded-3xl bg-white relative z-10 border border-slate-200/70 shadow-[0_20px_40px_rgba(0,0,0,0.04),0_1px_3px_rgba(0,0,0,0.02)]">
                    <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-600 text-white font-extrabold text-sm tracking-tight shadow-md shadow-emerald-600/20 mb-4 lg:hidden">
                            ERP
                        </div>
                        <h2 style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#0f172a', letterSpacing: '-0.02em' }}>
                            Chào mừng trở lại!
                        </h2>
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9375rem', fontWeight: 500 }}>
                            Vui lòng đăng nhập để truy cập hệ thống nội bộ
                        </p>
                    </div>

                    {autoLoggingIn && (
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem',
                            background: '#ecfdf5', color: '#047857', borderRadius: '12px', marginBottom: '1.25rem',
                            fontSize: '0.85rem', fontWeight: 600, border: '1px solid #a7f3d0'
                        }}>
                            <Loader2 size={18} className="shrink-0 animate-spin" />
                            <span>
                                Đang tự động đăng nhập trên thiết bị tin cậy{trustedDeviceName ? ` (${trustedDeviceName})` : ''}...
                            </span>
                        </div>
                    )}

                    {error && (
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem',
                            background: '#fef2f2', color: '#b91c1c', borderRadius: '12px', marginBottom: '1.5rem',
                            fontSize: '0.875rem', fontWeight: 500, border: '1px solid #fecaca'
                        }}>
                            <ShieldAlert size={18} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        <div>
                            <label htmlFor="login-email" style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>
                                Email truy cập
                            </label>
                            <Input
                                id="login-email"
                                type="email"
                                placeholder="name@company.com"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={{
                                    width: '100%', padding: '0.8rem 1rem', borderRadius: '12px',
                                    border: '1px solid #cbd5e1', fontSize: '0.95rem',
                                    transition: 'all 0.2s', outline: 'none', backgroundColor: '#f8fafc'
                                }}
                            />
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                <label htmlFor="login-password" style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155' }}>
                                    Mật khẩu
                                </label>
                                <Link href="/forgot-password" style={{ fontSize: '0.8125rem', color: '#059669', textDecoration: 'none', fontWeight: 600 }} className="hover:underline">
                                    Quên mật khẩu?
                                </Link>
                            </div>
                            <div style={{ position: 'relative' }}>
                                <Input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="••••••••"
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    style={{
                                        width: '100%', padding: '0.8rem 2.75rem 0.8rem 1rem', borderRadius: '12px',
                                        border: '1px solid #cbd5e1', fontSize: '0.95rem',
                                        transition: 'all 0.2s', outline: 'none', backgroundColor: '#f8fafc'
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    style={{
                                        position: 'absolute',
                                        right: '0.75rem',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#64748b',
                                        cursor: 'pointer',
                                        padding: '0.25rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                    className="hover:text-emerald-600 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        {showTwoFactor && (
                            <div style={{ animation: 'fadeUp 0.3s ease-out forwards' }}>
                                <label htmlFor="login-2fa" style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>
                                    Mã xác thực (2FA)
                                </label>
                                <Input
                                    id="login-2fa"
                                    type="text"
                                    placeholder="Ví dụ: 123456"
                                    value={token}
                                    onChange={(e) => setToken(e.target.value)}
                                    maxLength={6}
                                    required={showTwoFactor}
                                    style={{
                                        width: '100%', padding: '0.8rem 1rem', borderRadius: '12px',
                                        border: '1px solid #059669', fontSize: '1rem',
                                        transition: 'all 0.2s', outline: 'none', backgroundColor: '#f8fafc',
                                        letterSpacing: '0.2rem', textAlign: 'center', fontWeight: 'bold'
                                    }}
                                />
                                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.5rem', textAlign: 'center' }}>
                                    Lấy mã 6 chữ số từ ứng dụng Authenticator của bạn
                                </p>
                            </div>
                        )}

                        <label
                            htmlFor="login-trust-device"
                            className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                                trustDevice
                                    ? 'bg-emerald-50/70 border-emerald-300'
                                    : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <input
                                id="login-trust-device"
                                type="checkbox"
                                checked={trustDevice}
                                onChange={(e) => setTrustDevice(e.target.checked)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600 shrink-0"
                            />
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                                    <Smartphone size={14} className={trustDevice ? 'text-emerald-600 shrink-0' : 'text-slate-500 shrink-0'} />
                                    <span>Tin cậy thiết bị này (90 ngày)</span>
                                </div>
                                <p className="text-[11.5px] text-slate-500 mt-0.5 leading-snug">
                                    Không hỏi lại mật khẩu và mã 2FA khi mở lại ứng dụng trên điện thoại / máy cá nhân này.
                                </p>
                            </div>
                        </label>

                        <Button type="submit" disabled={loading || autoLoggingIn} style={{
                            marginTop: '0.5rem', padding: '0.9rem', fontSize: '0.95rem', fontWeight: 600,
                            borderRadius: '12px', background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                            color: 'white', border: 'none', cursor: 'pointer', transition: 'transform 0.1s, box-shadow 0.2s',
                            boxShadow: '0 4px 14px rgba(5, 150, 105, 0.28)',
                            transform: loading ? 'scale(0.98)' : 'scale(1)'
                        }}>
                            {loading ? 'Đang xác thực...' : 'Đăng nhập'}
                        </Button>
                    </form>

                    {/* Public Portal & Warranty Footer Links */}
                    <div className="mt-7 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold">
                        <Link href="/portal/login" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-emerald-600 transition-colors">
                            <Building2 size={14} />
                            <span>Cổng Khách Hàng</span>
                        </Link>
                        <span className="text-slate-300" aria-hidden="true">•</span>
                        <Link href="/warranty" className="inline-flex items-center gap-1.5 text-slate-600 hover:text-emerald-600 transition-colors">
                            <ShieldCheck size={14} />
                            <span>Tra cứu bảo hành</span>
                        </Link>
                    </div>

                    <div style={{ marginTop: '1.25rem', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8' }}>
                        &copy; {new Date().getFullYear()} ERP System
                    </div>
                </div>
            </div>
            <style dangerouslySetInnerHTML={{
                __html: `
                @media (min-width: 1024px) {
                    .md-flex { display: flex !important; }
                }
                
                .tech-bg {
                    background: radial-gradient(circle at 50% 50%, #1e293b 0%, #0f172a 100%);
                }
                
                .glow-text {
                    text-shadow: 0 0 40px rgba(16, 185, 129, 0.28);
                }
                
                input:focus {
                    border-color: #059669 !important;
                    background-color: white !important;
                    box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.12) !important;
                }
                
                @keyframes fadeUp {
                    from { opacity: 0; transform: translateY(20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                
                .orb-1 {
                    animation: float 20s infinite ease-in-out alternate;
                }
                
                .orb-2 {
                    animation: float 25s infinite ease-in-out alternate-reverse;
                }
                
                @keyframes float {
                    0% { transform: translate(0, 0) scale(1); }
                    33% { transform: translate(50px, -50px) scale(1.1); }
                    66% { transform: translate(-30px, 40px) scale(0.9); }
                    100% { transform: translate(0, 0) scale(1); }
                }
            `}} />
        </div>
    );
}
