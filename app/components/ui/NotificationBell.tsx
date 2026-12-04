'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Bell, Check, Info, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getUnreadNotifications, markAsRead, markAllAsRead } from '@/app/notifications/actions';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

export function NotificationBell() {
    const { data: session } = useSession();
    const router = useRouter();
    const [notifications, setNotifications] = useState<any[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const fetchNotifications = async () => {
        if (!session?.user?.id) return;
        try {
            const data = await getUnreadNotifications(session.user.id);
            setNotifications(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Lỗi khi tải thông báo:', error);
            setNotifications([]);
        }
    };

    useEffect(() => {
        if (!session?.user?.id) return;
        fetchNotifications();

        // Polling every 30 seconds
        const interval = setInterval(fetchNotifications, 30000);
        return () => clearInterval(interval);
    }, [session?.user?.id]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleNotificationClick = async (notif: any) => {
        await markAsRead(notif.id);
        setNotifications(prev => prev.filter(n => n.id !== notif.id));
        setIsOpen(false);
        if (notif.link) {
            router.push(notif.link);
        }
    };

    const handleMarkAllRead = async () => {
        if (!session?.user?.id) return;
        await markAllAsRead(session.user.id);
        setNotifications([]);
        setIsOpen(false);
    };

    if (!session?.user?.id) return null;

    const unreadCount = notifications?.length || 0;

    return (
        <div style={{ position: 'relative' }} ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-label="Thông báo"
                aria-expanded={isOpen}
                aria-haspopup="true"
                title={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
                style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    width: '36px', height: '36px', borderRadius: '50%',
                    position: 'relative',
                    transition: 'background 0.2s',
                    color: 'var(--text-main)'
                }}
                className="hover:bg-slate-100"
            >
                <Bell size={19} />
                {unreadCount > 0 && (
                    <span
                        className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white leading-none shadow-xs"
                    >
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div
                    className="fixed sm:absolute left-3 right-3 top-14 sm:top-full sm:left-auto sm:right-0 sm:mt-2 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden"
                >
                    <div style={{ padding: '1rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--background)' }}>
                        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Thông báo</h4>
                        {unreadCount > 0 && (
                            <button type="button" onClick={handleMarkAllRead} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Check size={14} /> Đọc tất cả
                            </button>
                        )}
                    </div>

                    <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                        {unreadCount === 0 ? (
                            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                Không có thông báo mới.
                            </div>
                        ) : (
                            notifications.map(n => {
                                let Icon = Info;
                                let colorClass = 'text-blue-500';
                                let bgClass = 'bg-blue-50';

                                switch (n.type) {
                                    case 'SUCCESS':
                                        Icon = CheckCircle;
                                        colorClass = 'text-emerald-600';
                                        bgClass = 'bg-emerald-50';
                                        break;
                                    case 'WARNING':
                                        Icon = AlertTriangle;
                                        colorClass = 'text-amber-500';
                                        bgClass = 'bg-amber-50';
                                        break;
                                    case 'ERROR':
                                        Icon = XCircle;
                                        colorClass = 'text-rose-500';
                                        bgClass = 'bg-rose-50';
                                        break;
                                }

                                return (
                                    <div
                                        key={n.id}
                                        onClick={() => handleNotificationClick(n)}
                                        style={{ padding: '1rem', borderBottom: '1px solid var(--border)', cursor: 'pointer', transition: 'background 0.2s', display: 'flex', gap: '12px', alignItems: 'flex-start' }}
                                        className="hover:bg-slate-50"
                                    >
                                        <div className={`shrink-0 p-2 rounded-full ${bgClass} ${colorClass}`}>
                                            <Icon size={16} />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.2rem' }}>
                                                {n.title || 'Thông báo mới'}
                                            </div>
                                            <div style={{ fontSize: '0.85rem', marginBottom: '0.35rem', lineHeight: 1.4, color: 'var(--text-muted)' }}>
                                                {n.message}
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                                {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: vi })}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
