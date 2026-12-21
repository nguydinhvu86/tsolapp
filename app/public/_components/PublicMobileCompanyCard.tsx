import React from 'react';
import { Building2, Hash, Mail, MapPin, Phone } from 'lucide-react';

interface PublicMobileCompanyCardProps {
    compName: string;
    compLogo?: string | null;
    compTax?: string;
    compPhone?: string;
    compEmail?: string;
    compAddress?: string;
}

/**
 * Rich TSOL emerald-branded supplier/provider company card shown only on Mobile (< 768px)
 * at the bottom of public quotes & invoices so the top header stays concise.
 */
export function PublicMobileCompanyCard({
    compName,
    compLogo,
    compTax,
    compPhone,
    compEmail,
    compAddress,
}: PublicMobileCompanyCardProps) {
    return (
        <section
            className="md:hidden relative rounded-2xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(4,120,87,0.4)] border border-emerald-900/20 text-white"
            style={{
                background: 'linear-gradient(135deg, #022C22 0%, #064E3B 55%, #047857 100%)',
                color: '#ffffff',
            }}
        >
            {/* Subtle Tech Grid Overlay */}
            <div
                className="absolute inset-0 pointer-events-none opacity-50"
                style={{
                    backgroundImage:
                        'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                }}
            />
            <div
                className="absolute -right-16 -bottom-16 w-48 h-48 rounded-full pointer-events-none"
                style={{
                    background: 'radial-gradient(circle, rgba(16,185,129,0.28) 0%, transparent 70%)',
                }}
            />

            <div className="relative z-10">
                {/* Header Strip */}
                <div className="px-4 py-2.5 border-b border-white/10 bg-black/10 flex items-center gap-2">
                    <Building2 size={13} className="text-emerald-300 shrink-0" />
                    <h4
                        className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-200"
                        style={{ color: '#a7f3d0' }}
                    >
                        Thông Tin Đơn Vị Cung Cấp
                    </h4>
                </div>

                {/* Body */}
                <div className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                        {compLogo && (
                            <div
                                className="inline-flex items-center justify-center bg-white rounded-xl px-2.5 py-1.5 shadow-sm shrink-0"
                                style={{ backgroundColor: '#ffffff' }}
                            >
                                <img
                                    src={compLogo}
                                    alt={compName}
                                    className="h-7 max-w-[100px] object-contain"
                                />
                            </div>
                        )}
                        <div className="min-w-0">
                            <div
                                className="text-[13.5px] font-bold uppercase tracking-tight text-white leading-snug"
                                style={{ color: '#ffffff' }}
                            >
                                {compName}
                            </div>
                            {compTax && (
                                <div className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-emerald-200/90 tabular-nums">
                                    <Hash size={11} className="text-emerald-300 shrink-0" />
                                    <span>MST: {compTax}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-2.5 border-t border-white/10 space-y-2 text-[12.5px] text-emerald-50/95">
                        {compPhone && (
                            <a
                                href={`tel:${compPhone.replace(/[^0-9+]/g, '')}`}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
                            >
                                <Phone size={13} className="text-emerald-300 shrink-0" />
                                <span className="font-semibold text-white">{compPhone}</span>
                            </a>
                        )}
                        {compEmail && (
                            <a
                                href={`mailto:${compEmail}`}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition-colors"
                            >
                                <Mail size={13} className="text-emerald-300 shrink-0" />
                                <span className="font-medium text-white break-all">{compEmail}</span>
                            </a>
                        )}
                        {compAddress && (
                            <div className="flex items-start gap-2.5 px-3 py-2 rounded-xl bg-black/15 border border-white/10">
                                <MapPin size={13} className="text-emerald-300 shrink-0 mt-0.5" />
                                <span className="leading-relaxed text-emerald-100/90">{compAddress}</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
