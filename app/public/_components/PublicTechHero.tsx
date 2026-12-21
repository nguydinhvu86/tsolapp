import React from 'react';
import {
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Mail,
    MapPin,
    Phone,
    User,
    Hash,
} from 'lucide-react';
import type { StatusTone } from './PublicToolbar';
import { PublicScrollButton } from './PublicScrollButton';

export interface TechHeroMetaField {
    label: string;
    value: string;
}

export interface TechHeroProps {
    compName: string;
    compAddress?: string;
    compPhone?: string;
    compEmail?: string;
    compTax?: string;
    compLogo?: string | null;

    eyebrowEn: string;
    titleVi: string;
    code: string;
    statusLabel: string;
    statusTone: StatusTone;

    recipientEyebrow: string;
    recipientName: string;
    recipientAddress?: string;
    recipientPhone?: string;
    recipientTaxCode?: string;
    recipientExtra?: string;

    metaFields: TechHeroMetaField[];
    ownerLabel?: string;
    ownerName?: string;
    ownerEmail?: string;
    ownerPhone?: string;

    amountEyebrow?: string;
    amountValue?: string;
    amountSubline?: string;
    progressBar?: {
        percent: number;
        label: string;
        detail: string;
    };

    completedBadgeText?: string;
    primaryCta?: {
        label: string;
        targetId: string;
    };
    hideCompanyOnMobile?: boolean;
}

const HERO_BADGE_MAP: Record<StatusTone, string> = {
    emerald: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
    blue: 'bg-sky-400/20 text-sky-100 border-sky-300/40',
    teal: 'bg-teal-400/20 text-teal-100 border-teal-300/40',
    indigo: 'bg-indigo-400/20 text-indigo-100 border-indigo-300/40',
    amber: 'bg-amber-400/20 text-amber-100 border-amber-300/40',
    rose: 'bg-rose-400/20 text-rose-100 border-rose-300/40',
    slate: 'bg-white/10 text-emerald-100 border-white/20',
};

export function PublicTechHero({
    compName,
    compAddress,
    compPhone,
    compEmail,
    compTax,
    compLogo,
    eyebrowEn,
    titleVi,
    code,
    statusLabel,
    statusTone,
    recipientEyebrow,
    recipientName,
    recipientAddress,
    recipientPhone,
    recipientTaxCode,
    recipientExtra,
    metaFields,
    ownerLabel = 'Người phụ trách',
    ownerName,
    ownerEmail,
    ownerPhone,
    amountEyebrow,
    amountValue,
    amountSubline,
    progressBar,
    completedBadgeText,
    primaryCta,
    hideCompanyOnMobile = false,
}: TechHeroProps) {
    const hasAmountCol = Boolean(amountValue || primaryCta || completedBadgeText);

    return (
        <section
            className="relative rounded-2xl overflow-hidden shadow-[0_14px_40px_-14px_rgba(4,120,87,0.38)] border border-emerald-900/20 text-white"
            style={{
                background: 'linear-gradient(135deg, #022C22 0%, #064E3B 52%, #047857 100%)',
                color: '#ffffff',
            }}
        >
            {/* Precision Tech Grid Overlay */}
            <div
                className="absolute inset-0 pointer-events-none opacity-60"
                style={{
                    backgroundImage:
                        'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                }}
            />
            <div
                className="absolute -right-24 -top-24 w-80 h-80 rounded-full pointer-events-none"
                style={{
                    background: 'radial-gradient(circle, rgba(16,185,129,0.28) 0%, transparent 70%)',
                }}
            />

            <div className="relative z-10">
                {/* Top Brand + Title Row */}
                <div className="px-4 sm:px-6 md:px-7 pt-4 sm:pt-5 pb-4 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
                        {compLogo && (
                            <div
                                className="inline-flex items-center justify-center bg-white rounded-xl px-3 py-1.5 shadow-sm shrink-0 self-start"
                                style={{ backgroundColor: '#ffffff' }}
                            >
                                <img
                                    src={compLogo}
                                    alt={compName}
                                    className="h-7 sm:h-8 max-w-[130px] object-contain"
                                />
                            </div>
                        )}
                        <div className={`${hideCompanyOnMobile ? 'hidden md:block' : 'block'} min-w-0`}>
                            <h2
                                className="text-[14.5px] sm:text-[15.5px] font-bold uppercase tracking-tight text-white leading-snug"
                                style={{ color: '#ffffff' }}
                            >
                                {compName}
                            </h2>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[12px] text-emerald-100/85">
                                {compTax && (
                                    <span className="inline-flex items-center gap-1">
                                        <Hash size={11} className="text-emerald-300" />
                                        <span>MST: {compTax}</span>
                                    </span>
                                )}
                                {compPhone && (
                                    <span className="inline-flex items-center gap-1">
                                        <Phone size={11} className="text-emerald-300" />
                                        <span>{compPhone}</span>
                                    </span>
                                )}
                                {compEmail && (
                                    <span className="inline-flex items-center gap-1">
                                        <Mail size={11} className="text-emerald-300" />
                                        <span>{compEmail}</span>
                                    </span>
                                )}
                            </div>
                            {compAddress && (
                                <div className="mt-0.5 flex items-start gap-1 text-[12px] text-emerald-100/75">
                                    <MapPin size={11} className="text-emerald-300 shrink-0 mt-0.5" />
                                    <span>{compAddress}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="md:text-right shrink-0 space-y-1">
                        <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                            {eyebrowEn}
                        </div>
                        <h1
                            className="text-[21px] sm:text-[24px] font-bold tracking-tight text-white leading-tight"
                            style={{ color: '#ffffff' }}
                        >
                            {titleVi}
                        </h1>
                        <div className="flex flex-wrap md:justify-end items-center gap-2 pt-0.5">
                            {code && (
                                <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-md bg-white/10 border border-white/20 text-white tabular-nums">
                                    #{code}
                                </span>
                            )}
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${HERO_BADGE_MAP[statusTone]}`}
                            >
                                {statusTone === 'emerald' ? (
                                    <CheckCircle2 size={12} />
                                ) : statusTone === 'amber' || statusTone === 'rose' ? (
                                    <AlertTriangle size={12} />
                                ) : (
                                    <Clock size={12} />
                                )}
                                <span>{statusLabel}</span>
                            </span>
                        </div>
                    </div>
                </div>

                {/* Bottom Executive Strip */}
                <div className="px-4 sm:px-6 md:px-7 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-black/10 divide-y divide-white/10 md:divide-y-0">
                    {/* Col 1: Recipient / Counterparty */}
                    <div className={`${hasAmountCol ? 'md:col-span-4' : 'md:col-span-6'} min-w-0 space-y-1`}>
                        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                            <Building2 size={12} />
                            <span>{recipientEyebrow}</span>
                        </div>
                        <div className="text-[14.5px] font-bold text-white leading-snug">
                            {recipientName}
                        </div>
                        {recipientAddress && (
                            <div className="text-[12.5px] text-emerald-100/80 leading-relaxed line-clamp-2">
                                {recipientAddress}
                            </div>
                        )}
                        {(recipientPhone || recipientTaxCode || recipientExtra) && (
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-emerald-100/85 pt-0.5">
                                {recipientPhone && <span>ĐT: {recipientPhone}</span>}
                                {recipientTaxCode && <span className="tabular-nums">MST: {recipientTaxCode}</span>}
                                {recipientExtra && <span>{recipientExtra}</span>}
                            </div>
                        )}
                    </div>

                    {/* Col 2: Metadata & Specialist */}
                    <div
                        className={`${
                            hasAmountCol ? 'md:col-span-4' : 'md:col-span-6'
                        } pt-3.5 md:pt-0 md:border-l md:border-white/10 md:pl-5 space-y-2 text-[12.5px]`}
                    >
                        {metaFields.length > 0 && (
                            <div className="grid grid-cols-2 gap-3">
                                {metaFields.map((f, idx) => (
                                    <div key={idx} className="min-w-0">
                                        <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                                            {f.label}
                                        </div>
                                        <div className="font-semibold text-[13px] text-white tabular-nums mt-0.5 flex items-center gap-1.5 truncate">
                                            {idx === 0 && <Calendar size={12} className="text-emerald-300 shrink-0" />}
                                            <span className="truncate">{f.value}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {ownerName && (
                            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="text-[10.5px] uppercase tracking-wider text-emerald-300/85 font-medium">
                                        {ownerLabel}
                                    </div>
                                    <div className="font-semibold text-[13px] text-white truncate flex items-center gap-1.5 mt-0.5">
                                        <User size={12} className="text-emerald-300 shrink-0" />
                                        <span className="truncate">{ownerName}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {(ownerPhone || compPhone) && (
                                        <a
                                            href={`tel:${(ownerPhone || compPhone || '').replace(/[^0-9+]/g, '')}`}
                                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 transition-colors"
                                            title={`Gọi ${ownerPhone || compPhone}`}
                                        >
                                            <Phone size={13} />
                                        </a>
                                    )}
                                    {(ownerEmail || compEmail) && (
                                        <a
                                            href={`mailto:${ownerEmail || compEmail}`}
                                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 transition-colors"
                                            title={`Gửi email ${ownerEmail || compEmail}`}
                                        >
                                            <Mail size={13} />
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Col 3: Headline Amount & CTA */}
                    {hasAmountCol && (
                        <div className="pt-3.5 md:pt-0 md:col-span-4 md:border-l md:border-white/10 md:pl-5 flex flex-col md:items-end justify-center gap-2.5">
                            {amountValue && (
                                <div className="md:text-right w-full">
                                    {amountEyebrow && (
                                        <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                                            {amountEyebrow}
                                        </div>
                                    )}
                                    <div
                                        className="text-[23px] sm:text-[26px] font-bold tracking-tight text-white tabular-nums leading-tight mt-0.5"
                                        style={{ color: '#ffffff' }}
                                    >
                                        {amountValue}
                                    </div>
                                    {amountSubline && (
                                        <div className="text-[12px] text-emerald-100/80 tabular-nums mt-0.5">
                                            {amountSubline}
                                        </div>
                                    )}
                                    {progressBar && (
                                        <div className="mt-1.5 w-full">
                                            <div className="flex items-center justify-between text-[11px] text-emerald-200 mb-1">
                                                <span>{progressBar.label}</span>
                                                <span className="font-semibold tabular-nums">{progressBar.detail}</span>
                                            </div>
                                            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-emerald-300 transition-all duration-300"
                                                    style={{ width: `${Math.max(0, Math.min(100, progressBar.percent))}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {completedBadgeText ? (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400/20 border border-emerald-300/40 text-[12.5px] font-semibold text-emerald-100">
                                    <CheckCircle2 size={14} className="text-emerald-300 shrink-0" />
                                    <span>{completedBadgeText}</span>
                                </div>
                            ) : primaryCta ? (
                                <PublicScrollButton
                                    targetId={primaryCta.targetId}
                                    label={primaryCta.label}
                                    className="w-full md:w-auto justify-center bg-white hover:bg-emerald-50 text-emerald-900 shadow-md shadow-black/15 text-[12.5px]"
                                    style={{ backgroundColor: '#ffffff', color: '#064e3b' }}
                                />
                            ) : null}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
