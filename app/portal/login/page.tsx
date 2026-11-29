'use client';

import React, { useState, useEffect } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Mail, Lock, LogIn, AlertCircle, Building2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { getLayoutSettings } from '@/app/components/layout/actions';

export default function PortalLoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [brandName, setBrandName] = useState<string>('');
    const [logoUrl, setLogoUrl] = useState<string | null>(null);

    useEffect(() => {
        getLayoutSettings()
            .then((settings) => {
                if (settings?.name && settings.name !== 'ContractMgr') {
                    setBrandName(settings.name);
                }
                if (settings?.logo) {
                    setLogoUrl(settings.logo);
                }
            })
            .catch(() => { });
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        try {
            const res = await signIn('credentials', {
                redirect: false,
                email,
                password,
            });

            if (res?.error) {
                setError(res.error);
            } else {
                router.push('/portal/dashboard');
                router.refresh();
            }
        } catch (err: any) {
            setError(err.message || 'Đã xảy ra lỗi khi đăng nhập');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 w-full min-h-screen flex items-center justify-center p-4 sm:p-8 bg-[#07111a] overflow-y-auto font-sans">
            {/* Dynamic Emerald Mesh Background */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
                <div className="absolute -top-32 -right-32 w-[600px] h-[600px] bg-emerald-600/20 rounded-full blur-[110px] mix-blend-screen"></div>
                <div className="absolute -bottom-32 -left-32 w-[520px] h-[520px] bg-teal-500/20 rounded-full blur-[110px] mix-blend-screen"></div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[280px] bg-emerald-400/10 rounded-full blur-[120px] mix-blend-screen"></div>
            </div>

            {/* Enterprise Glass Card */}
            <div className="relative z-10 w-full max-w-[420px] bg-slate-900/65 backdrop-blur-2xl border border-white/10 rounded-[2rem] p-7 sm:p-10 shadow-[0_8px_32px_0_rgba(0,0,0,0.4)] transition-all duration-300">
                <div className="flex flex-col items-center mb-8">
                    {logoUrl ? (
                        <div className="w-16 h-16 bg-white rounded-2xl p-2 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20 border border-white/20 overflow-hidden">
                            <img src={logoUrl} alt={brandName || 'Logo'} className="w-full h-full object-contain" />
                        </div>
                    ) : (
                        <div className="w-16 h-16 bg-gradient-to-tr from-emerald-600 to-teal-400 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
                            <Building2 className="text-white" size={30} />
                        </div>
                    )}
                    {brandName && (
                        <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold uppercase tracking-wider mb-2">
                            {brandName}
                        </span>
                    )}
                    <h1 className="text-2xl font-bold text-white tracking-tight text-center">Cổng Khách Hàng</h1>
                    <p className="text-slate-400 mt-2 text-center text-sm leading-relaxed">
                        Đăng nhập để theo dõi dự án, đơn hàng, hóa đơn và lịch sử thanh toán của bạn.
                    </p>
                </div>

                {error && (
                    <div className="mb-6 p-3.5 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-300 flex items-start text-sm backdrop-blur-md">
                        <AlertCircle className="w-5 h-5 mr-2.5 flex-shrink-0 mt-0.5" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleLogin} className="space-y-5">
                    <div>
                        <label htmlFor="portal-email" className="block text-xs font-semibold text-slate-300 mb-2 uppercase tracking-wide">
                            Tài khoản Email
                        </label>
                        <div className="relative group">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors duration-200 group-focus-within:text-emerald-400 text-slate-500">
                                <Mail className="h-5 w-5" />
                            </div>
                            <input
                                id="portal-email"
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="block w-full pl-11 pr-4 py-3 bg-slate-900/60 border border-slate-700/60 rounded-xl focus:ring-2 focus:ring-emerald-500/60 focus:border-emerald-500 text-slate-100 placeholder-slate-500 outline-none transition-all duration-200 shadow-inner group-hover:border-slate-500"
                                placeholder="name@company.com"
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="portal-password" className="block text-xs font-semibold text-slate-300 mb-2 uppercase tracking-wide">
                            Mật khẩu
                        </label>
                        <div className="relative group">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors duration-200 group-focus-within:text-emerald-400 text-slate-500">
                                <Lock className="h-5 w-5" />
                            </div>
                            <input
                                id="portal-password"
                                type={showPassword ? 'text' : 'password'}
                                required
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="block w-full pl-11 pr-11 py-3 bg-slate-900/60 border border-slate-700/60 rounded-xl focus:ring-2 focus:ring-emerald-500/60 focus:border-emerald-500 text-slate-100 placeholder-slate-500 outline-none transition-all duration-200 shadow-inner group-hover:border-slate-500"
                                placeholder="••••••••"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(prev => !prev)}
                                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                            >
                                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full relative mt-2 flex justify-center items-center py-3.5 px-4 border border-transparent rounded-xl text-[15px] font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 focus:ring-emerald-500 transition-all duration-200 shadow-[0_0_20px_rgba(5,150,105,0.3)] hover:shadow-[0_0_28px_rgba(5,150,105,0.45)] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                    >
                        {isLoading ? (
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        ) : (
                            <LogIn className="mr-2 h-5 w-5" />
                        )}
                        {isLoading ? 'Đang đăng nhập...' : 'Đăng nhập Cổng Khách Hàng'}
                    </button>

                    <div className="mt-7 pt-5 border-t border-white/10 text-center">
                        <Link
                            href="/warranty"
                            className="inline-flex items-center justify-center gap-1.5 text-[13px] text-slate-400 hover:text-emerald-400 transition-colors duration-200 font-medium"
                        >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Tra cứu bảo hành thiết bị</span>
                        </Link>
                    </div>
                </form>
            </div>
        </div>
    );
}
