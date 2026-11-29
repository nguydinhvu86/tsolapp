'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/Button';
import { Input } from '@/app/components/ui/Input';
import { ShieldAlert, CheckCircle2, ArrowLeft, KeyRound, Building2, ShieldCheck } from 'lucide-react';
import { requestPasswordReset } from '../auth/actions';

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('');
    const [status, setStatus] = useState<'IDLE' | 'LOADING' | 'SUCCESS' | 'ERROR'>('IDLE');
    const [message, setMessage] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('LOADING');
        setMessage('');

        const res = await requestPasswordReset(email);

        if (res.success) {
            setStatus('SUCCESS');
            setMessage(res.message || 'Thành công.');
        } else {
            setStatus('ERROR');
            setMessage(res.error || 'Đã xảy ra lỗi.');
        }
    };

    return (
        <div
            className="font-sans"
            style={{
                display: 'flex', minHeight: '100vh', width: '100%',
                backgroundColor: '#f8fafc',
                alignItems: 'center', justifyContent: 'center', padding: '1rem'
            }}
        >
            <div style={{
                width: '100%', maxWidth: '440px',
                padding: '2.5rem', borderRadius: '24px',
                background: 'white',
                boxShadow: '0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02)',
                border: '1px solid rgba(226,232,240,0.9)',
            }}>
                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                    <div style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: '56px', height: '56px', borderRadius: '16px',
                        background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        color: 'white', marginBottom: '1.25rem',
                        boxShadow: '0 8px 16px rgba(5, 150, 105, 0.25)',
                    }}>
                        <KeyRound size={26} />
                    </div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#0f172a', letterSpacing: '-0.02em' }}>
                        Khôi phục mật khẩu
                    </h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem', fontWeight: 500, lineHeight: 1.5 }}>
                        Nhập email của bạn và chúng tôi sẽ gửi hướng dẫn đặt lại mật khẩu.
                    </p>
                </div>

                {status === 'SUCCESS' ? (
                    <div style={{ textAlign: 'center', animation: 'fadeIn 0.5s ease-out' }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1.25rem',
                            background: '#ecfdf5', color: '#065f46', borderRadius: '12px', marginBottom: '1.75rem',
                            fontSize: '0.9rem', fontWeight: 500, border: '1px solid #a7f3d0', textAlign: 'left'
                        }}>
                            <CheckCircle2 size={22} className="min-w-[22px] text-emerald-600" />
                            <p style={{ margin: 0 }}>{message}</p>
                        </div>
                        <Link href="/login" style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                            color: '#059669', fontWeight: 600, textDecoration: 'none', transition: 'color 0.2s'
                        }} className="hover:underline">
                            <ArrowLeft size={16} /> Quay lại trang đăng nhập
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', animation: 'fadeIn 0.3s ease-out' }}>
                        {status === 'ERROR' && (
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem',
                                background: '#fef2f2', color: '#b91c1c', borderRadius: '12px',
                                fontSize: '0.875rem', fontWeight: 500, border: '1px solid #fecaca'
                            }}>
                                <ShieldAlert size={18} className="shrink-0" />
                                <span>{message}</span>
                            </div>
                        )}

                        <div>
                            <label htmlFor="forgot-email" style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>
                                Email đã đăng ký
                            </label>
                            <Input
                                id="forgot-email"
                                type="email"
                                placeholder="name@company.com"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                disabled={status === 'LOADING'}
                                style={{
                                    width: '100%', padding: '0.8rem 1rem', borderRadius: '12px',
                                    border: '1px solid #cbd5e1', fontSize: '0.95rem',
                                    transition: 'all 0.2s', outline: 'none', backgroundColor: '#f8fafc'
                                }}
                            />
                        </div>

                        <Button type="submit" disabled={status === 'LOADING'} style={{
                            marginTop: '0.25rem', padding: '0.9rem', fontSize: '0.95rem', fontWeight: 600,
                            borderRadius: '12px', background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                            color: 'white', border: 'none', cursor: 'pointer', transition: 'transform 0.1s, box-shadow 0.2s',
                            boxShadow: '0 4px 14px rgba(5, 150, 105, 0.28)',
                            transform: status === 'LOADING' ? 'scale(0.98)' : 'scale(1)'
                        }}>
                            {status === 'LOADING' ? 'Đang gửi yêu cầu...' : 'Gửi link khôi phục'}
                        </Button>

                        <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
                            <Link href="/login" style={{
                                display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                                color: '#475569', fontWeight: 600, fontSize: '0.875rem', textDecoration: 'none'
                            }} className="hover:text-emerald-600 transition-colors">
                                <ArrowLeft size={16} /> Quay về Đăng nhập
                            </Link>
                        </div>
                    </form>
                )}

                <div className="mt-7 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold">
                    <Link href="/portal/login" className="inline-flex items-center gap-1.5 text-slate-500 hover:text-emerald-600 transition-colors">
                        <Building2 size={14} />
                        <span>Cổng Khách Hàng</span>
                    </Link>
                    <span className="text-slate-300" aria-hidden="true">•</span>
                    <Link href="/warranty" className="inline-flex items-center gap-1.5 text-slate-500 hover:text-emerald-600 transition-colors">
                        <ShieldCheck size={14} />
                        <span>Tra cứu bảo hành</span>
                    </Link>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
                input:focus { border-color: #059669 !important; background-color: white !important; box-shadow: 0 0 0 4px rgba(5, 150, 105, 0.12) !important; }
            `}} />
        </div>
    );
}
