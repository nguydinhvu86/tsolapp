'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/app/components/providers/ToastProvider';
import { Input } from '@/app/components/ui/Input';
import { Button } from '@/app/components/ui/Button';
import {
    Save,
    CheckCircle2,
    Building2,
    Fingerprint,
    Link as LinkIcon,
    FileText,
    Settings,
    UploadCloud,
    Radio,
    Sparkles,
    CheckSquare,
    Square,
    Eye,
    EyeOff,
    RotateCcw,
    Landmark,
    ShieldCheck,
    PhoneCall,
    Trash2,
    Image as ImageIcon,
    Type as TypeIcon,
    Search,
    Layers,
    AlertCircle,
    Hash,
    QrCode,
    RefreshCw,
} from 'lucide-react';
import { updateSystemSettings } from './actions';
import { VIETNAM_BANKS, buildVietQrImageUrl, findVietnamBankByBin } from '@/lib/bank-qr';

const DEFAULT_WATERMARK_DOCS =
    '["SALES_ESTIMATE","SALES_INVOICE","SALES_ORDER","SALES_PAYMENT","PURCHASE_ORDER","PURCHASE_BILL","PURCHASE_PAYMENT","CONTRACT","CONTRACT_APPENDIX","HANDOVER","SERIAL_HANDOVER","PAYMENT_REQUEST","DISPATCH","QUOTE"]';

const WATERMARK_DOCUMENT_GROUPS = [
    {
        id: 'sales',
        title: 'Bán Hàng & Khách Hàng (Sales & CRM)',
        desc: 'Báo giá, dự toán, đơn đặt hàng bán, hóa đơn, phiếu thu',
        accent: 'emerald',
        documents: [
            { key: 'QUOTE', label: 'Báo giá', sub: 'Mẫu báo giá gửi khách hàng' },
            { key: 'SALES_ESTIMATE', label: 'Bảng dự toán chi tiết', sub: 'Dự toán bán hàng / Báo giá chiết tính' },
            { key: 'SALES_ORDER', label: 'Đơn đặt hàng bán', sub: 'Đơn bán hàng xác nhận' },
            { key: 'SALES_INVOICE', label: 'Hóa đơn bán hàng', sub: 'Hóa đơn bán hàng / VAT' },
            { key: 'SALES_PAYMENT', label: 'Phiếu thu tiền bán hàng', sub: 'Chứng từ thanh toán bán hàng' },
        ],
    },
    {
        id: 'purchasing',
        title: 'Mua Hàng & Chi Phí (Purchasing & Bills)',
        desc: 'Đơn đặt hàng mua, hóa đơn đầu vào, phiếu chi',
        accent: 'blue',
        documents: [
            { key: 'PURCHASE_ORDER', label: 'Đơn đặt hàng mua', sub: 'Đơn mua hàng gửi nhà cung cấp' },
            { key: 'PURCHASE_BILL', label: 'Hóa đơn mua hàng / Chi phí', sub: 'Chi phí mua hàng / Nhập hàng' },
            { key: 'PURCHASE_PAYMENT', label: 'Phiếu chi mua hàng', sub: 'Chứng từ thanh toán mua hàng' },
        ],
    },
    {
        id: 'contracts_handovers',
        title: 'Hợp Đồng & Bàn Giao (Contracts & Handovers)',
        desc: 'Hợp đồng, phụ lục, biên bản bàn giao & bảng kê Serial',
        accent: 'indigo',
        documents: [
            { key: 'CONTRACT', label: 'Hợp đồng kinh tế', sub: 'Hợp đồng mua bán / Dịch vụ' },
            { key: 'CONTRACT_APPENDIX', label: 'Phụ lục hợp đồng', sub: 'Văn bản bổ sung / Thay đổi hợp đồng' },
            { key: 'HANDOVER', label: 'Biên bản bàn giao thiết bị', sub: 'Nghiệm thu & bàn giao tổng thể' },
            { key: 'SERIAL_HANDOVER', label: 'Biên bản bàn giao Serial / IMEI', sub: 'Biên bản xuất PDF bảng kê Serial' },
        ],
    },
    {
        id: 'administrative',
        title: 'Hành Chính & Kế Toán (Admin & Accounting)',
        desc: 'Đề nghị thanh toán, công văn văn bản đi',
        accent: 'amber',
        documents: [
            { key: 'PAYMENT_REQUEST', label: 'Giấy đề nghị thanh toán', sub: 'Phiếu đề nghị chi tiền nội bộ' },
            { key: 'DISPATCH', label: 'Công văn / Văn bản đi', sub: 'Công văn hành chính gửi đối tác' },
        ],
    },
];

const WATERMARK_COLOR_PRESETS = [
    { label: 'Đen', value: '#000000' },
    { label: 'Xám đậm', value: '#334155' },
    { label: 'Ngọc TSOL', value: '#059669' },
    { label: 'Xanh dương', value: '#0284c7' },
    { label: 'Đỏ đóng dấu', value: '#dc2626' },
];

function buildInitialFormState(initialSettings: Record<string, string>) {
    return {
        COMPANY_NAME: initialSettings.COMPANY_NAME || '',
        COMPANY_DISPLAY_NAME: initialSettings.COMPANY_DISPLAY_NAME || '',
        COMPANY_FULL_NAME: initialSettings.COMPANY_FULL_NAME || '',
        COMPANY_LOGO: initialSettings.COMPANY_LOGO || '',
        COMPANY_PHONE: initialSettings.COMPANY_PHONE || '',
        COMPANY_EMAIL: initialSettings.COMPANY_EMAIL || '',
        COMPANY_ADDRESS: initialSettings.COMPANY_ADDRESS || '',
        COMPANY_TAX: initialSettings.COMPANY_TAX || '',
        ESTIMATE_CODE_FORMAT: initialSettings.ESTIMATE_CODE_FORMAT || 'BG{SEQ}',
        INVOICE_CODE_FORMAT: initialSettings.INVOICE_CODE_FORMAT || 'INV{SEQ}',
        PUSHER_APP_ID: initialSettings.PUSHER_APP_ID || '',
        PUSHER_KEY: initialSettings.PUSHER_KEY || '',
        PUSHER_SECRET: initialSettings.PUSHER_SECRET || '',
        PUSHER_CLUSTER: initialSettings.PUSHER_CLUSTER || '',
        PBX_URL: initialSettings.PBX_URL || '',
        PBX_KEY: initialSettings.PBX_KEY || '',
        PBX_DOMAIN: initialSettings.PBX_DOMAIN || '',
        WATERMARK_ENABLED: initialSettings.WATERMARK_ENABLED || 'false',
        WATERMARK_TYPE: initialSettings.WATERMARK_TYPE || 'TEXT',
        WATERMARK_TEXT: initialSettings.WATERMARK_TEXT || 'BẢN SAO',
        WATERMARK_IMAGE_URL: initialSettings.WATERMARK_IMAGE_URL || '',
        WATERMARK_OPACITY: initialSettings.WATERMARK_OPACITY || '0.1',
        WATERMARK_ROTATION: initialSettings.WATERMARK_ROTATION || '-45',
        WATERMARK_COLOR: initialSettings.WATERMARK_COLOR || '#000000',
        WATERMARK_SIZE: initialSettings.WATERMARK_SIZE || '150',
        WATERMARK_DOCUMENTS: initialSettings.WATERMARK_DOCUMENTS || DEFAULT_WATERMARK_DOCS,
        BANK_INFO_ENABLED: initialSettings.BANK_INFO_ENABLED || 'false',
        BANK_INFO_CONTENT: initialSettings.BANK_INFO_CONTENT || 'Số tài khoản (Bank account): \nCTK: ',
        BANK_QR_ENABLED: initialSettings.BANK_QR_ENABLED || 'false',
        BANK_BIN: initialSettings.BANK_BIN || '',
        BANK_NAME: initialSettings.BANK_NAME || '',
        BANK_ACCOUNT_NUMBER: initialSettings.BANK_ACCOUNT_NUMBER || '',
        BANK_ACCOUNT_NAME: initialSettings.BANK_ACCOUNT_NAME || '',
    };
}

export function SettingsClient({ initialSettings }: { initialSettings: Record<string, string> }) {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'brand' | 'codes' | 'integrations' | 'documents'>('brand');

    const [formData, setFormData] = useState(() => buildInitialFormState(initialSettings));
    const [estStartSeq, setEstStartSeq] = useState(() => parseInt(initialSettings.ESTIMATE_START_SEQ || '1', 10) || 1);
    const [invStartSeq, setInvStartSeq] = useState(() => parseInt(initialSettings.INVOICE_START_SEQ || '1', 10) || 1);
    const [estPrefix, setEstPrefix] = useState(() => (initialSettings.ESTIMATE_CODE_FORMAT || 'BG{SEQ}').split('{')[0] || 'BG');
    const [estHasDate, setEstHasDate] = useState(() => (initialSettings.ESTIMATE_CODE_FORMAT || 'BG{SEQ}').includes('{MM}'));
    const [invPrefix, setInvPrefix] = useState(() => (initialSettings.INVOICE_CODE_FORMAT || 'INV{SEQ}').split('{')[0] || 'INV');
    const [invHasDate, setInvHasDate] = useState(() => (initialSettings.INVOICE_CODE_FORMAT || 'INV{SEQ}').includes('{MM}'));

    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [showPusherSecret, setShowPusherSecret] = useState(false);
    const [showPbxKey, setShowPbxKey] = useState(false);
    const [docSearch, setDocSearch] = useState('');
    const [qrPreviewVersion, setQrPreviewVersion] = useState(0);

    const settingsQrUrl = useMemo(() => {
        if (!formData.BANK_BIN?.trim() || !formData.BANK_ACCOUNT_NUMBER?.trim()) return '';
        return buildVietQrImageUrl({
            bankBin: formData.BANK_BIN,
            accountNumber: formData.BANK_ACCOUNT_NUMBER,
            accountName:
                formData.BANK_ACCOUNT_NAME ||
                formData.COMPANY_FULL_NAME ||
                formData.COMPANY_NAME ||
                '',
            template: 'qr_only',
        });
    }, [
        formData.BANK_BIN,
        formData.BANK_ACCOUNT_NUMBER,
        formData.BANK_ACCOUNT_NAME,
        formData.COMPANY_FULL_NAME,
        formData.COMPANY_NAME,
    ]);

    const handleGenerateQr = () => {
        if (!formData.BANK_BIN?.trim()) {
            toast.error('Vui lòng chọn ngân hàng trước khi tạo mã QR.');
            return;
        }
        if (!formData.BANK_ACCOUNT_NUMBER?.trim()) {
            toast.error('Vui lòng nhập số tài khoản ngân hàng trước khi tạo mã QR.');
            return;
        }
        setQrPreviewVersion((v) => v + 1);
        toast.success('Đã tạo mã QR thanh toán! Nhấn "Lưu Thay Đổi" để áp dụng lên Hóa đơn & Báo giá.');
    };

    // Track unsaved changes against initial baseline
    const [savedBaseline, setSavedBaseline] = useState(() => ({
        formData: buildInitialFormState(initialSettings),
        estStartSeq: parseInt(initialSettings.ESTIMATE_START_SEQ || '1', 10) || 1,
        invStartSeq: parseInt(initialSettings.INVOICE_START_SEQ || '1', 10) || 1,
        estPrefix: (initialSettings.ESTIMATE_CODE_FORMAT || 'BG{SEQ}').split('{')[0] || 'BG',
        estHasDate: (initialSettings.ESTIMATE_CODE_FORMAT || 'BG{SEQ}').includes('{MM}'),
        invPrefix: (initialSettings.INVOICE_CODE_FORMAT || 'INV{SEQ}').split('{')[0] || 'INV',
        invHasDate: (initialSettings.INVOICE_CODE_FORMAT || 'INV{SEQ}').includes('{MM}'),
    }));

    const isDirty = useMemo(() => {
        return (
            JSON.stringify(formData) !== JSON.stringify(savedBaseline.formData) ||
            estStartSeq !== savedBaseline.estStartSeq ||
            invStartSeq !== savedBaseline.invStartSeq ||
            estPrefix !== savedBaseline.estPrefix ||
            estHasDate !== savedBaseline.estHasDate ||
            invPrefix !== savedBaseline.invPrefix ||
            invHasDate !== savedBaseline.invHasDate
        );
    }, [formData, estStartSeq, invStartSeq, estPrefix, estHasDate, invPrefix, invHasDate, savedBaseline]);

    const handleResetChanges = () => {
        setFormData(savedBaseline.formData);
        setEstStartSeq(savedBaseline.estStartSeq);
        setInvStartSeq(savedBaseline.invStartSeq);
        setEstPrefix(savedBaseline.estPrefix);
        setEstHasDate(savedBaseline.estHasDate);
        setInvPrefix(savedBaseline.invPrefix);
        setInvHasDate(savedBaseline.invHasDate);
        toast.info('Đã hoàn tác các thay đổi chưa lưu.');
    };

    const selectedWatermarkDocs = useMemo(() => {
        try {
            const parsed = formData.WATERMARK_DOCUMENTS ? JSON.parse(formData.WATERMARK_DOCUMENTS) : [];
            return Array.isArray(parsed) ? (parsed as string[]) : [];
        } catch {
            return [];
        }
    }, [formData.WATERMARK_DOCUMENTS]);

    const allDocKeys = useMemo(
        () => WATERMARK_DOCUMENT_GROUPS.flatMap((g) => g.documents.map((d) => d.key)),
        []
    );

    const now = new Date();
    const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
    const currentYear = String(now.getFullYear());

    const formatCodeSample = (prefix: string, seq: number, hasDate: boolean) =>
        `${prefix || ''}${String(Math.max(1, seq)).padStart(4, '0')}${hasDate ? `/${currentMonth}/${currentYear}` : ''}`;

    const isPusherConfigured = Boolean(formData.PUSHER_APP_ID && formData.PUSHER_KEY && formData.PUSHER_CLUSTER);
    const isPbxConfigured = Boolean(formData.PBX_URL && formData.PBX_DOMAIN);
    const configuredIntegrationsCount = (isPusherConfigured ? 1 : 0) + (isPbxConfigured ? 1 : 0);

    const tabs = [
        {
            id: 'brand' as const,
            label: 'Thương hiệu & Công ty',
            icon: Building2,
            desc: 'Tên, logo, thông tin pháp lý',
            badge: formData.COMPANY_LOGO ? 'Đã có logo' : 'Cơ bản',
            badgeActive: Boolean(formData.COMPANY_FULL_NAME || formData.COMPANY_NAME),
        },
        {
            id: 'codes' as const,
            label: 'Tự động hóa Mã số',
            icon: Fingerprint,
            desc: 'Quy tắc sinh mã báo giá, hóa đơn',
            badge: formatCodeSample(estPrefix, estStartSeq, false),
            badgeActive: true,
        },
        {
            id: 'integrations' as const,
            label: 'Tích hợp API & PBX',
            icon: LinkIcon,
            desc: 'Pusher realtime, tổng đài thoại',
            badge: `${configuredIntegrationsCount}/2 kênh`,
            badgeActive: configuredIntegrationsCount > 0,
        },
        {
            id: 'documents' as const,
            label: 'In ấn & Dấu chìm',
            icon: FileText,
            desc: 'Thông tin tài khoản, watermark',
            badge:
                formData.WATERMARK_ENABLED === 'true'
                    ? `Bật • ${selectedWatermarkDocs.length}/${allDocKeys.length}`
                    : 'Đang tắt',
            badgeActive: formData.WATERMARK_ENABLED === 'true',
        },
    ];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setSaveSuccess(false);

        try {
            const finalEstimateFormat = `${estPrefix}{SEQ}${estHasDate ? '/{MM}/{YYYY}' : ''}`;
            const finalInvoiceFormat = `${invPrefix}{SEQ}${invHasDate ? '/{MM}/{YYYY}' : ''}`;

            const payload = {
                ...formData,
                ESTIMATE_CODE_FORMAT: finalEstimateFormat,
                INVOICE_CODE_FORMAT: finalInvoiceFormat,
                ESTIMATE_START_SEQ: estStartSeq.toString(),
                INVOICE_START_SEQ: invStartSeq.toString(),
            };

            await updateSystemSettings(payload);

            const nextFormData = {
                ...formData,
                ESTIMATE_CODE_FORMAT: finalEstimateFormat,
                INVOICE_CODE_FORMAT: finalInvoiceFormat,
            };
            setFormData(nextFormData);
            setSavedBaseline({
                formData: nextFormData,
                estStartSeq,
                invStartSeq,
                estPrefix,
                estHasDate,
                invPrefix,
                invHasDate,
            });
            setSaveSuccess(true);
            toast.success('Đã lưu cấu hình hệ thống thành công!');
            router.refresh();
            setTimeout(() => setSaveSuccess(false), 3500);
        } catch {
            toast.error('Có lỗi xảy ra khi lưu cấu hình!');
        } finally {
            setIsSaving(false);
        }
    };

    const toggleDoc = (key: string) => {
        const next = selectedWatermarkDocs.includes(key)
            ? selectedWatermarkDocs.filter((k) => k !== key)
            : [...selectedWatermarkDocs, key];
        setFormData((prev) => ({ ...prev, WATERMARK_DOCUMENTS: JSON.stringify(next) }));
    };

    const toggleGroup = (keys: string[]) => {
        const allInGroup = keys.every((k) => selectedWatermarkDocs.includes(k));
        const next = allInGroup
            ? selectedWatermarkDocs.filter((k) => !keys.includes(k))
            : Array.from(new Set([...selectedWatermarkDocs, ...keys]));
        setFormData((prev) => ({ ...prev, WATERMARK_DOCUMENTS: JSON.stringify(next) }));
    };

    const selectAllDocs = () => {
        setFormData((prev) => ({ ...prev, WATERMARK_DOCUMENTS: JSON.stringify(allDocKeys) }));
    };

    const deselectAllDocs = () => {
        setFormData((prev) => ({ ...prev, WATERMARK_DOCUMENTS: JSON.stringify([]) }));
    };

    const displayBrandName = formData.COMPANY_DISPLAY_NAME || formData.COMPANY_NAME || 'T-SOLUTION';
    const displayFullName = formData.COMPANY_FULL_NAME || formData.COMPANY_NAME || 'CÔNG TY TNHH GIẢI PHÁP CÔNG NGHỆ';
    const watermarkOpacityPct = Math.round(parseFloat(formData.WATERMARK_OPACITY || '0.1') * 100);

    return (
        <div className="w-full space-y-5 pb-10">
            {/* Full-Width Command Header */}
            <div className="w-full bg-white px-5 py-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shadow-2xs shrink-0">
                        <Settings className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                                Cài Đặt Hệ Thống
                            </h1>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                <Sparkles className="w-3 h-3" />
                                Cấu hình chung
                            </span>
                            {isDirty && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
                                    <AlertCircle className="w-3 h-3" />
                                    Có thay đổi chưa lưu
                                </span>
                            )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                            Quản lý nhận diện doanh nghiệp, quy tắc sinh mã chứng từ, tích hợp hệ thống và định dạng in ấn PDF / Public
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {saveSuccess && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-bold">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Đã lưu thành công</span>
                        </div>
                    )}
                    {isDirty && (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={handleResetChanges}
                            disabled={isSaving}
                            className="gap-1.5 text-xs"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Hoàn tác</span>
                        </Button>
                    )}
                    <Button
                        type="submit"
                        form="settings-form"
                        disabled={isSaving}
                        className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs px-5"
                    >
                        <Save className="w-4 h-4" />
                        <span>{isSaving ? 'Đang lưu...' : 'Lưu Thay Đổi'}</span>
                    </Button>
                </div>
            </div>

            {/* Full-Page Workspace Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)] gap-5 items-start">
                {/* Left Sticky Navigation Rail */}
                <aside className="w-full space-y-4 lg:sticky lg:top-4">
                    <div className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-xs space-y-1.5">
                        <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Danh mục thiết lập
                        </div>
                        {tabs.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`w-full flex items-start gap-3 p-3 rounded-xl text-left transition-all cursor-pointer ${
                                        isActive
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    <div
                                        className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                                            isActive ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`text-sm font-bold truncate ${
                                                    isActive ? 'text-white' : 'text-slate-900'
                                                }`}
                                            >
                                                {tab.label}
                                            </span>
                                        </div>
                                        <div
                                            className={`text-[11px] truncate mt-0.5 ${
                                                isActive ? 'text-emerald-100' : 'text-slate-500'
                                            }`}
                                        >
                                            {tab.desc}
                                        </div>
                                        <div className="mt-1.5">
                                            <span
                                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                                    isActive
                                                        ? 'bg-white/15 text-white'
                                                        : tab.badgeActive
                                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                                            : 'bg-slate-100 text-slate-500 border border-slate-200/70'
                                                }`}
                                            >
                                                {tab.badge}
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* System Status Summary Widget */}
                    <div className="hidden lg:block bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Tổng quan trạng thái
                            </span>
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="space-y-2 text-xs">
                            <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                <span className="text-slate-500">Nhận diện thương hiệu</span>
                                <span className="font-bold text-emerald-600">
                                    {formData.COMPANY_LOGO ? 'Đầy đủ' : 'Thiếu logo'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                <span className="text-slate-500">Thông tin TK ngân hàng</span>
                                <span
                                    className={`font-bold ${
                                        formData.BANK_INFO_ENABLED === 'true' ? 'text-emerald-600' : 'text-slate-400'
                                    }`}
                                >
                                    {formData.BANK_INFO_ENABLED === 'true' ? 'Đang bật' : 'Đang tắt'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                <span className="text-slate-500">QR thanh toán công ty</span>
                                <span
                                    className={`font-bold ${
                                        formData.BANK_QR_ENABLED === 'true' && settingsQrUrl
                                            ? 'text-emerald-600'
                                            : formData.BANK_QR_ENABLED === 'true'
                                                ? 'text-amber-600'
                                                : 'text-slate-400'
                                    }`}
                                >
                                    {formData.BANK_QR_ENABLED === 'true'
                                        ? settingsQrUrl
                                            ? 'Đang bật'
                                            : 'Thiếu STK'
                                        : 'Đang tắt'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                <span className="text-slate-500">Dấu chìm Watermark</span>
                                <span
                                    className={`font-bold ${
                                        formData.WATERMARK_ENABLED === 'true' ? 'text-emerald-600' : 'text-slate-400'
                                    }`}
                                >
                                    {formData.WATERMARK_ENABLED === 'true'
                                        ? `${selectedWatermarkDocs.length}/${allDocKeys.length} loại`
                                        : 'Đang tắt'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                <span className="text-slate-500">Pusher Realtime</span>
                                <span className={`font-bold ${isPusherConfigured ? 'text-emerald-600' : 'text-slate-400'}`}>
                                    {isPusherConfigured ? 'Đã kết nối' : 'Chưa cấu hình'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-1">
                                <span className="text-slate-500">Tổng đài Cloud PBX</span>
                                <span className={`font-bold ${isPbxConfigured ? 'text-emerald-600' : 'text-slate-400'}`}>
                                    {isPbxConfigured ? 'Đã kết nối' : 'Chưa cấu hình'}
                                </span>
                            </div>
                        </div>
                    </div>
                </aside>

                {/* Right Full-Width Form Workspace */}
                <div className="min-w-0 w-full">
                    <form id="settings-form" onSubmit={handleSubmit} className="space-y-5">
                        {/* ============================================================
                            TAB 1: THƯƠNG HIỆU & CÔNG TY
                           ============================================================ */}
                        {activeTab === 'brand' && (
                            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start animate-fade-in">
                                {/* Left: Brand & Legal Forms */}
                                <div className="xl:col-span-7 space-y-5">
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100">
                                            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                                                <Building2 className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h2 className="text-sm font-bold text-slate-900">
                                                    Nhận Diện Thương Hiệu &amp; Logo
                                                </h2>
                                                <p className="text-xs text-slate-500">
                                                    Hiển thị trên thanh điều hướng ứng dụng và đầu trang chứng từ xuất PDF
                                                </p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Input
                                                label="Tên hiển thị (Thương hiệu ngắn trên Header)"
                                                value={formData.COMPANY_DISPLAY_NAME || formData.COMPANY_NAME}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, COMPANY_DISPLAY_NAME: e.target.value })
                                                }
                                                required
                                                placeholder="Vd: T-SOLUTIONS"
                                            />
                                            <Input
                                                label="Tên đầy đủ pháp lý (Trên Báo cáo, Chứng từ)"
                                                value={formData.COMPANY_FULL_NAME || formData.COMPANY_NAME}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, COMPANY_FULL_NAME: e.target.value })
                                                }
                                                required
                                                placeholder="Vd: CÔNG TY TNHH GIẢI PHÁP T-SOL"
                                            />
                                        </div>

                                        {/* Logo Upload Box */}
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row items-center gap-5">
                                            {formData.COMPANY_LOGO ? (
                                                <div
                                                    className="preserve-light w-24 h-24 rounded-xl border border-slate-200 overflow-hidden p-2.5 shadow-2xs shrink-0 flex items-center justify-center"
                                                    style={{ backgroundColor: '#ffffff' }}
                                                >
                                                    <img
                                                        src={formData.COMPANY_LOGO}
                                                        alt="Logo"
                                                        className="w-full h-full object-contain"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="w-24 h-24 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center text-xs text-slate-400 bg-white shrink-0 gap-1">
                                                    <ImageIcon className="w-5 h-5" />
                                                    <span>Chưa có logo</span>
                                                </div>
                                            )}

                                            <div className="flex-1 text-center sm:text-left min-w-0">
                                                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                                                    Logo Doanh Nghiệp
                                                </div>
                                                <p className="text-xs text-slate-500 mb-3 leading-relaxed">
                                                    Khuyên dùng ảnh nền trong suốt (PNG / SVG) tỷ lệ 1:1 hoặc ngang, kích thước dưới 2MB.
                                                </p>
                                                <input
                                                    type="file"
                                                    id="logo-upload"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        setIsUploadingLogo(true);
                                                        try {
                                                            const form = new FormData();
                                                            form.append('file', file);
                                                            form.append('bucket', 'branding');
                                                            const res = await fetch('/api/upload', {
                                                                method: 'POST',
                                                                body: form,
                                                            });
                                                            if (!res.ok) throw new Error('Upload failed');
                                                            const data = await res.json();
                                                            setFormData((prev) => ({
                                                                ...prev,
                                                                COMPANY_LOGO: data.url,
                                                            }));
                                                            toast.success('Đã tải logo mới lên thành công!');
                                                        } catch {
                                                            toast.error('Lỗi khi tải ảnh lên!');
                                                        } finally {
                                                            setIsUploadingLogo(false);
                                                            if (e.target) e.target.value = '';
                                                        }
                                                    }}
                                                />
                                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                                    <Button
                                                        type="button"
                                                        variant="secondary"
                                                        onClick={() => document.getElementById('logo-upload')?.click()}
                                                        disabled={isUploadingLogo}
                                                        className="gap-2 text-xs"
                                                    >
                                                        <UploadCloud className="w-3.5 h-3.5" />
                                                        <span>
                                                            {isUploadingLogo ? 'Đang tải lên...' : 'Tải lên logo mới'}
                                                        </span>
                                                    </Button>
                                                    {formData.COMPANY_LOGO && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setFormData((prev) => ({ ...prev, COMPANY_LOGO: '' }))
                                                            }
                                                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200/80 transition-colors cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            <span>Xóa logo</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                                        <div className="pb-3 border-b border-slate-100">
                                            <h2 className="text-sm font-bold text-slate-900">
                                                Thông Tin Pháp Lý &amp; Liên Hệ
                                            </h2>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Tự động đồng bộ lên Báo giá, Hóa đơn, Đơn đặt hàng và Phiếu thu gửi khách hàng
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                            <Input
                                                label="Số điện thoại tổng đài"
                                                value={formData.COMPANY_PHONE}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, COMPANY_PHONE: e.target.value })
                                                }
                                                placeholder="Vd: 0909 123 456"
                                            />
                                            <Input
                                                label="Email liên hệ chính"
                                                type="email"
                                                value={formData.COMPANY_EMAIL}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, COMPANY_EMAIL: e.target.value })
                                                }
                                                placeholder="Vd: lienhe@company.com"
                                            />
                                            <Input
                                                label="Mã số thuế (MST)"
                                                value={formData.COMPANY_TAX}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, COMPANY_TAX: e.target.value })
                                                }
                                                placeholder="Vd: 0312345678"
                                            />
                                        </div>
                                        <Input
                                            label="Địa chỉ trụ sở chính"
                                            value={formData.COMPANY_ADDRESS}
                                            onChange={(e) =>
                                                setFormData({ ...formData, COMPANY_ADDRESS: e.target.value })
                                            }
                                            placeholder="Vd: Tầng 5, Tòa nhà Bitexco, Q.1, TP.HCM"
                                        />
                                    </div>
                                </div>

                                {/* Right: Sticky Live Letterhead Preview */}
                                <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-4">
                                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                                <Eye className="w-4 h-4 text-emerald-600" />
                                                Xem trước đầu trang chứng từ (A4)
                                            </span>
                                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/70">
                                                Live Preview
                                            </span>
                                        </div>

                                        {/* True White Paper Mockup */}
                                        <div
                                            className="preserve-light rounded-xl border border-slate-200 shadow-sm overflow-hidden"
                                            style={{ backgroundColor: '#ffffff', color: '#0f172a', colorScheme: 'light' }}
                                        >
                                            <div
                                                className="h-1.5 w-full"
                                                style={{ background: 'linear-gradient(90deg, #10b981, #14b8a6, #059669)' }}
                                            />
                                            <div className="p-5 space-y-4">
                                                <div
                                                    className="flex items-start justify-between gap-4 pb-4"
                                                    style={{ borderBottom: '1px solid #e2e8f0' }}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div
                                                            className="text-sm font-extrabold uppercase tracking-tight leading-snug"
                                                            style={{ color: '#0f172a' }}
                                                        >
                                                            {displayFullName}
                                                        </div>
                                                        <div
                                                            className="mt-1.5 space-y-0.5 text-[11px] leading-relaxed"
                                                            style={{ color: '#475569' }}
                                                        >
                                                            <div>
                                                                <strong style={{ color: '#334155' }}>Địa chỉ:</strong>{' '}
                                                                {formData.COMPANY_ADDRESS || 'Chưa cập nhật địa chỉ trụ sở'}
                                                            </div>
                                                            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                                                                <span>
                                                                    <strong style={{ color: '#334155' }}>ĐT:</strong>{' '}
                                                                    {formData.COMPANY_PHONE || '---'}
                                                                </span>
                                                                <span>
                                                                    <strong style={{ color: '#334155' }}>Email:</strong>{' '}
                                                                    {formData.COMPANY_EMAIL || '---'}
                                                                </span>
                                                            </div>
                                                            <div>
                                                                <strong style={{ color: '#334155' }}>MST:</strong>{' '}
                                                                <span className="font-mono font-semibold">
                                                                    {formData.COMPANY_TAX || '---'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    {formData.COMPANY_LOGO && (
                                                        <img
                                                            src={formData.COMPANY_LOGO}
                                                            alt="Logo preview"
                                                            className="max-h-12 max-w-[110px] object-contain shrink-0"
                                                        />
                                                    )}
                                                </div>

                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div
                                                            className="text-[10px] font-bold uppercase tracking-wider"
                                                            style={{ color: '#059669' }}
                                                        >
                                                            Báo Giá Trực Tuyến
                                                        </div>
                                                        <div
                                                            className="text-base font-extrabold"
                                                            style={{ color: '#0f172a' }}
                                                        >
                                                            BẢNG BÁO GIÁ
                                                        </div>
                                                    </div>
                                                    <div
                                                        className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold"
                                                        style={{
                                                            backgroundColor: '#f8fafc',
                                                            border: '1px solid #e2e8f0',
                                                            color: '#059669',
                                                        }}
                                                    >
                                                        {formatCodeSample(estPrefix, estStartSeq, estHasDate)}
                                                    </div>
                                                </div>

                                                <div className="space-y-1.5 pt-1">
                                                    <div className="h-2.5 rounded w-3/4" style={{ backgroundColor: '#f1f5f9' }} />
                                                    <div className="h-2.5 rounded w-1/2" style={{ backgroundColor: '#f1f5f9' }} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Mini ERP Sidebar Brand Preview */}
                                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div
                                                    className="preserve-light w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center p-1 shrink-0"
                                                    style={{ backgroundColor: '#ffffff' }}
                                                >
                                                    {formData.COMPANY_LOGO ? (
                                                        <img
                                                            src={formData.COMPANY_LOGO}
                                                            alt="App brand"
                                                            className="w-full h-full object-contain"
                                                        />
                                                    ) : (
                                                        <Building2 className="w-4 h-4 text-emerald-600" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-xs font-extrabold text-slate-900 truncate">
                                                        {displayBrandName}
                                                    </div>
                                                    <div className="text-[10px] text-slate-500">
                                                        Tên hiển thị trên Sidebar &amp; Tab trình duyệt
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                                                ERP Header
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ============================================================
                            TAB 2: TỰ ĐỘNG HÓA MÃ SỐ
                           ============================================================ */}
                        {activeTab === 'codes' && (
                            <div className="space-y-5 animate-fade-in">
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                                    {/* BÁO GIÁ */}
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/70 flex items-center justify-center text-blue-600 shrink-0">
                                                    <FileText className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-bold text-slate-900">
                                                        Cấu Trúc Mã Báo Giá (Estimate / Quote)
                                                    </h3>
                                                    <p className="text-xs text-slate-500">
                                                        Quy tắc sinh mã tự động khi nhân viên lập báo giá mới
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/70 shrink-0">
                                                {`${estPrefix}{SEQ}${estHasDate ? '/{MM}/{YYYY}' : ''}`}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Input
                                                label="Tiền tố chữ (Prefix)"
                                                value={estPrefix}
                                                onChange={(e) => setEstPrefix(e.target.value.toUpperCase())}
                                                placeholder="Vd: BG"
                                                required
                                            />
                                            <Input
                                                label="Số đếm bắt đầu"
                                                type="number"
                                                min={1}
                                                value={estStartSeq}
                                                onChange={(e) => setEstStartSeq(parseInt(e.target.value, 10) || 1)}
                                                required
                                            />
                                        </div>

                                        <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">
                                                    Đính kèm Tháng/Năm (/MM/YYYY)
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    Tự động thêm tháng và năm hiện tại vào đuôi mã số
                                                </div>
                                            </div>
                                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                                <input
                                                    type="checkbox"
                                                    className="sr-only peer"
                                                    checked={estHasDate}
                                                    onChange={(e) => setEstHasDate(e.target.checked)}
                                                />
                                                <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600" />
                                            </label>
                                        </div>

                                        {/* Live Sequence Preview */}
                                        <div className="p-4 rounded-xl bg-blue-50/40 border border-blue-200/70 space-y-2.5">
                                            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                                                <Hash className="w-3.5 h-3.5" />
                                                Chuỗi mã dự kiến sinh ra
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {[0, 1, 2].map((offset) => (
                                                    <span
                                                        key={offset}
                                                        className="font-mono text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white text-blue-700 border border-blue-200/80 shadow-2xs"
                                                    >
                                                        {formatCodeSample(estPrefix, estStartSeq + offset, estHasDate)}
                                                    </span>
                                                ))}
                                                <span className="text-xs text-slate-400 font-semibold">...</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* HÓA ĐƠN */}
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shrink-0">
                                                    <Fingerprint className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-bold text-slate-900">
                                                        Cấu Trúc Mã Hóa Đơn (Invoice)
                                                    </h3>
                                                    <p className="text-xs text-slate-500">
                                                        Quy tắc sinh mã tự động khi xuất hóa đơn bán hàng
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
                                                {`${invPrefix}{SEQ}${invHasDate ? '/{MM}/{YYYY}' : ''}`}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Input
                                                label="Tiền tố chữ (Prefix)"
                                                value={invPrefix}
                                                onChange={(e) => setInvPrefix(e.target.value.toUpperCase())}
                                                placeholder="Vd: INV"
                                                required
                                            />
                                            <Input
                                                label="Số đếm bắt đầu"
                                                type="number"
                                                min={1}
                                                value={invStartSeq}
                                                onChange={(e) => setInvStartSeq(parseInt(e.target.value, 10) || 1)}
                                                required
                                            />
                                        </div>

                                        <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">
                                                    Đính kèm Tháng/Năm (/MM/YYYY)
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    Tự động thêm tháng và năm hiện tại vào đuôi mã số
                                                </div>
                                            </div>
                                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                                <input
                                                    type="checkbox"
                                                    className="sr-only peer"
                                                    checked={invHasDate}
                                                    onChange={(e) => setInvHasDate(e.target.checked)}
                                                />
                                                <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600" />
                                            </label>
                                        </div>

                                        {/* Live Sequence Preview */}
                                        <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200/70 space-y-2.5">
                                            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                                                <Hash className="w-3.5 h-3.5" />
                                                Chuỗi mã dự kiến sinh ra
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {[0, 1, 2].map((offset) => (
                                                    <span
                                                        key={offset}
                                                        className="font-mono text-xs font-extrabold px-3 py-1.5 rounded-lg bg-white text-emerald-700 border border-emerald-200/80 shadow-2xs"
                                                    >
                                                        {formatCodeSample(invPrefix, invStartSeq + offset, invHasDate)}
                                                    </span>
                                                ))}
                                                <span className="text-xs text-slate-400 font-semibold">...</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3 text-xs text-slate-600">
                                    <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <p className="leading-relaxed">
                                        Thay đổi quy tắc sinh mã chỉ áp dụng cho các chứng từ được tạo <strong>từ thời điểm sau khi lưu</strong>, không làm thay đổi mã của các báo giá hoặc hóa đơn cũ đã phát hành.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* ============================================================
                            TAB 3: TÍCH HỢP API & PBX
                           ============================================================ */}
                        {activeTab === 'integrations' && (
                            <div className="space-y-5 animate-fade-in">
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                                    {/* Pusher */}
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200/70 flex items-center justify-center text-indigo-600 shrink-0">
                                                    <Radio className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-bold text-slate-900">
                                                        Pusher WebSocket (Thông Báo Realtime)
                                                    </h3>
                                                    <p className="text-xs text-slate-500">
                                                        Đẩy thông báo tức thời, nhắc việc và sự kiện cuộc gọi tới trình duyệt
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border ${
                                                    isPusherConfigured
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                                }`}
                                            >
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                        isPusherConfigured ? 'bg-emerald-500' : 'bg-slate-400'
                                                    }`}
                                                />
                                                {isPusherConfigured ? 'Đã cấu hình' : 'Chưa bật'}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Input
                                                label="Pusher App ID"
                                                value={formData.PUSHER_APP_ID}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, PUSHER_APP_ID: e.target.value })
                                                }
                                                placeholder="Vd: 1234567"
                                            />
                                            <Input
                                                label="Pusher Cluster"
                                                value={formData.PUSHER_CLUSTER}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, PUSHER_CLUSTER: e.target.value })
                                                }
                                                placeholder="Vd: ap1"
                                            />
                                            <Input
                                                label="Pusher Key"
                                                value={formData.PUSHER_KEY}
                                                onChange={(e) =>
                                                    setFormData({ ...formData, PUSHER_KEY: e.target.value })
                                                }
                                                placeholder="Vd: abcdef123456"
                                            />
                                            <div className="flex flex-col gap-2">
                                                <label className="text-sm font-medium">Pusher Secret</label>
                                                <div className="relative">
                                                    <input
                                                        type={showPusherSecret ? 'text' : 'password'}
                                                        value={formData.PUSHER_SECRET}
                                                        onChange={(e) =>
                                                            setFormData({ ...formData, PUSHER_SECRET: e.target.value })
                                                        }
                                                        placeholder="••••••••••••"
                                                        className="input w-full pr-10"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowPusherSecret((v) => !v)}
                                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                                        title={showPusherSecret ? 'Ẩn khóa bí mật' : 'Hiện khóa bí mật'}
                                                    >
                                                        {showPusherSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* PBX */}
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200/70 flex items-center justify-center text-purple-600 shrink-0">
                                                    <PhoneCall className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-bold text-slate-900">
                                                        Tổng Đài Thoại (Cloud PBX / VoiceCloud)
                                                    </h3>
                                                    <p className="text-xs text-slate-500">
                                                        Kết nối cổng Gateway VoIP hỗ trợ gọi trực tuyến WebRTC &amp; popup cuộc gọi
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border ${
                                                    isPbxConfigured
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                                }`}
                                            >
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                        isPbxConfigured ? 'bg-emerald-500' : 'bg-slate-400'
                                                    }`}
                                                />
                                                {isPbxConfigured ? 'Đã cấu hình' : 'Chưa bật'}
                                            </span>
                                        </div>

                                        <div className="space-y-4">
                                            <Input
                                                label="PBX Endpoint (URL)"
                                                value={formData.PBX_URL}
                                                onChange={(e) => setFormData({ ...formData, PBX_URL: e.target.value })}
                                                placeholder="Vd: portal.voicecloud.vn"
                                            />
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div className="flex flex-col gap-2">
                                                    <label className="text-sm font-medium">API Key</label>
                                                    <div className="relative">
                                                        <input
                                                            type={showPbxKey ? 'text' : 'password'}
                                                            value={formData.PBX_KEY}
                                                            onChange={(e) =>
                                                                setFormData({ ...formData, PBX_KEY: e.target.value })
                                                            }
                                                            placeholder="••••••••••••"
                                                            className="input w-full pr-10"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowPbxKey((v) => !v)}
                                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                                            title={showPbxKey ? 'Ẩn API Key' : 'Hiện API Key'}
                                                        >
                                                            {showPbxKey ? <EyeOff size={15} /> : <Eye size={15} />}
                                                        </button>
                                                    </div>
                                                </div>
                                                <Input
                                                    label="SIP Domain"
                                                    value={formData.PBX_DOMAIN}
                                                    onChange={(e) =>
                                                        setFormData({ ...formData, PBX_DOMAIN: e.target.value })
                                                    }
                                                    placeholder="Vd: company.incall.vn"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3 text-xs text-slate-600">
                                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <p className="leading-relaxed">
                                        Các khóa bí mật (<strong>Pusher Secret</strong>, <strong>PBX API Key</strong>) được mã hóa AES-256-GCM trước khi lưu vào cơ sở dữ liệu. Giữ nguyên dấu <code className="font-mono">********</code> nếu bạn không muốn thay đổi khóa hiện tại.
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* ============================================================
                            TAB 4: IN ẤN & DẤU CHÌM (FULL-PAGE WORKSPACE + LIVE A4 SHEET)
                           ============================================================ */}
                        {activeTab === 'documents' && (
                            <div className="space-y-5 animate-fade-in">
                                {/* Top Split: Controls (7 cols) + Live A4 White-Paper Preview (5 cols) */}
                                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                                    {/* Left Controls */}
                                    <div className="xl:col-span-7 space-y-5">
                                        {/* Bank Transfer Info Card */}
                                        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                                            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-slate-100">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/70 flex items-center justify-center text-sky-600 shrink-0">
                                                        <Landmark className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <h3 className="text-sm font-bold text-slate-900">
                                                                Thông Tin Tài Khoản Ngân Hàng
                                                            </h3>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                                    formData.BANK_INFO_ENABLED === 'true'
                                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                {formData.BANK_INFO_ENABLED === 'true'
                                                                    ? 'Đang hiển thị trên PDF'
                                                                    : 'Đang ẩn'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5">
                                                            Hiển thị khối thông tin chuyển khoản kèm nút sao chép nhanh ở cuối chứng từ &amp; PDF
                                                        </p>
                                                    </div>
                                                </div>

                                                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={formData.BANK_INFO_ENABLED === 'true'}
                                                        onChange={(e) =>
                                                            setFormData({
                                                                ...formData,
                                                                BANK_INFO_ENABLED: e.target.checked ? 'true' : 'false',
                                                            })
                                                        }
                                                    />
                                                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                                                </label>
                                            </div>

                                            {formData.BANK_INFO_ENABLED === 'true' && (
                                                <div className="space-y-2">
                                                    <textarea
                                                        value={formData.BANK_INFO_CONTENT}
                                                        onChange={(e) =>
                                                            setFormData({
                                                                ...formData,
                                                                BANK_INFO_CONTENT: e.target.value,
                                                            })
                                                        }
                                                        rows={5}
                                                        className="w-full p-3.5 text-sm font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors resize-y"
                                                        placeholder="Số tài khoản (Bank account): &#10;CTK: &#10;STK: &#10;BANK: ..."
                                                    />
                                                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                                                        <span>Hỗ trợ xuống dòng tự động, giữ nguyên định dạng trên bản in A4</span>
                                                        <span className="font-mono">
                                                            {formData.BANK_INFO_CONTENT.split('\n').length} dòng
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* Company Bank QR Payment Card */}
                                        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                                            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-slate-100">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shrink-0">
                                                        <QrCode className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <h3 className="text-sm font-bold text-slate-900">
                                                                Hiển Thị Mã QR Số Tài Khoản Công Ty
                                                            </h3>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                                    formData.BANK_QR_ENABLED === 'true'
                                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                {formData.BANK_QR_ENABLED === 'true'
                                                                    ? 'Đang bật trên Hóa đơn & Báo giá'
                                                                    : 'Đang tắt'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5">
                                                            Tạo mã VietQR và hiển thị bên khung phải mục Thông tin thanh toán &amp; chuyển khoản trên Hóa đơn bán hàng, Báo giá ERP
                                                        </p>
                                                    </div>
                                                </div>

                                                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={formData.BANK_QR_ENABLED === 'true'}
                                                        onChange={(e) =>
                                                            setFormData({
                                                                ...formData,
                                                                BANK_QR_ENABLED: e.target.checked ? 'true' : 'false',
                                                            })
                                                        }
                                                    />
                                                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                                                </label>
                                            </div>

                                            {formData.BANK_QR_ENABLED === 'true' && (
                                                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                                                    <div className="md:col-span-7 space-y-3">
                                                        <div>
                                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                                Tên ngân hàng <span className="text-rose-500">*</span>
                                                            </label>
                                                            <select
                                                                value={formData.BANK_BIN}
                                                                onChange={(e) => {
                                                                    const selectedBin = e.target.value;
                                                                    const bank = findVietnamBankByBin(selectedBin);
                                                                    setFormData({
                                                                        ...formData,
                                                                        BANK_BIN: selectedBin,
                                                                        BANK_NAME: bank
                                                                            ? `${bank.shortName} - ${bank.name}`
                                                                            : formData.BANK_NAME,
                                                                    });
                                                                }}
                                                                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                                                            >
                                                                <option value="">-- Chọn ngân hàng (VietQR) --</option>
                                                                {VIETNAM_BANKS.map((bank) => (
                                                                    <option key={bank.bin} value={bank.bin}>
                                                                        {bank.shortName} ({bank.bin}) — {bank.name}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>

                                                        <div>
                                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                                Số tài khoản ngân hàng <span className="text-rose-500">*</span>
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={formData.BANK_ACCOUNT_NUMBER}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        BANK_ACCOUNT_NUMBER: e.target.value.replace(/\s+/g, ''),
                                                                    })
                                                                }
                                                                placeholder="VD: 1040052222"
                                                                className="w-full h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                                Tên chủ tài khoản (hiển thị kèm QR)
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={formData.BANK_ACCOUNT_NAME}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        BANK_ACCOUNT_NAME: e.target.value,
                                                                    })
                                                                }
                                                                placeholder={
                                                                    formData.COMPANY_FULL_NAME ||
                                                                    formData.COMPANY_NAME ||
                                                                    'VD: CT TNHH GIAI PHAP DAO TAO TRINH GIA'
                                                                }
                                                                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                                                            />
                                                        </div>

                                                        <div className="pt-1 flex flex-wrap items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={handleGenerateQr}
                                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                                                            >
                                                                <RefreshCw className="w-3.5 h-3.5" />
                                                                <span>Tạo mã QR</span>
                                                            </button>
                                                            <span className="text-[11px] text-slate-400">
                                                                Chuẩn Napas VietQR — Quét được trên mọi app ngân hàng
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Live QR Preview Box */}
                                                    <div className="md:col-span-5 flex flex-col items-center justify-center p-4 rounded-xl bg-slate-50 border border-slate-200/90 text-center">
                                                        {settingsQrUrl ? (
                                                            <>
                                                                <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
                                                                    <img
                                                                        key={`${settingsQrUrl}-${qrPreviewVersion}`}
                                                                        src={settingsQrUrl}
                                                                        alt="Mã QR tài khoản công ty"
                                                                        className="w-36 h-36 object-contain"
                                                                    />
                                                                </div>
                                                                <div className="mt-2.5 space-y-0.5 max-w-full">
                                                                    <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                                                                        {findVietnamBankByBin(formData.BANK_BIN)?.shortName ||
                                                                            formData.BANK_NAME ||
                                                                            formData.BANK_BIN}
                                                                    </p>
                                                                    <p className="text-xs font-mono font-bold text-slate-900">
                                                                        {formData.BANK_ACCOUNT_NUMBER}
                                                                    </p>
                                                                    {(formData.BANK_ACCOUNT_NAME ||
                                                                        formData.COMPANY_FULL_NAME ||
                                                                        formData.COMPANY_NAME) && (
                                                                        <p className="text-[10px] text-slate-500 truncate max-w-[180px]">
                                                                            {formData.BANK_ACCOUNT_NAME ||
                                                                                formData.COMPANY_FULL_NAME ||
                                                                                formData.COMPANY_NAME}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </>
                                                        ) : (
                                                            <div className="py-6 px-3 flex flex-col items-center gap-2 text-slate-400">
                                                                <QrCode className="w-10 h-10 opacity-40" />
                                                                <p className="text-xs leading-relaxed">
                                                                    Chọn ngân hàng &amp; nhập số tài khoản để tạo mã QR xem trước
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* Watermark Styling Card */}
                                        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-slate-100">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shrink-0">
                                                        <Layers className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <h3 className="text-sm font-bold text-slate-900">
                                                                Dấu Chìm Văn Bản (Watermark)
                                                            </h3>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                                    formData.WATERMARK_ENABLED === 'true'
                                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                                        : 'bg-slate-100 text-slate-500 border-slate-200'
                                                                }`}
                                                            >
                                                                {formData.WATERMARK_ENABLED === 'true'
                                                                    ? 'Đang bật'
                                                                    : 'Đang tắt'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5">
                                                            In mờ logo hoặc tên doanh nghiệp chìm phía sau nội dung chứng từ bảo vệ bản quyền
                                                        </p>
                                                    </div>
                                                </div>

                                                <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={formData.WATERMARK_ENABLED === 'true'}
                                                        onChange={(e) =>
                                                            setFormData({
                                                                ...formData,
                                                                WATERMARK_ENABLED: e.target.checked ? 'true' : 'false',
                                                            })
                                                        }
                                                    />
                                                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                                                </label>
                                            </div>

                                            {formData.WATERMARK_ENABLED === 'true' && (
                                                <div className="space-y-5">
                                                    {/* Type Segmented Control + Size */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                        <div>
                                                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                                                                Loại dấu chìm
                                                            </label>
                                                            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setFormData({ ...formData, WATERMARK_TYPE: 'TEXT' })
                                                                    }
                                                                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                                                        formData.WATERMARK_TYPE === 'TEXT'
                                                                            ? 'bg-white text-emerald-700 shadow-xs'
                                                                            : 'text-slate-600 hover:text-slate-900'
                                                                    }`}
                                                                >
                                                                    <TypeIcon size={14} />
                                                                    <span>Văn bản (Chữ)</span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setFormData({ ...formData, WATERMARK_TYPE: 'IMAGE' })
                                                                    }
                                                                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                                                        formData.WATERMARK_TYPE === 'IMAGE'
                                                                            ? 'bg-white text-emerald-700 shadow-xs'
                                                                            : 'text-slate-600 hover:text-slate-900'
                                                                    }`}
                                                                >
                                                                    <ImageIcon size={14} />
                                                                    <span>Hình ảnh (Logo)</span>
                                                                </button>
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                                                                Kích thước (px)
                                                            </label>
                                                            <input
                                                                type="number"
                                                                value={formData.WATERMARK_SIZE}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        WATERMARK_SIZE: e.target.value,
                                                                    })
                                                                }
                                                                min="10"
                                                                max="1000"
                                                                className="input w-full font-mono"
                                                            />
                                                        </div>
                                                    </div>

                                                    {/* Content / Color or Image URL */}
                                                    {formData.WATERMARK_TYPE === 'TEXT' ? (
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                            <Input
                                                                label="Nội dung hiển thị"
                                                                value={formData.WATERMARK_TEXT}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        WATERMARK_TEXT: e.target.value,
                                                                    })
                                                                }
                                                                placeholder="VD: BẢN SAO, T-SOLUTION..."
                                                            />
                                                            <div>
                                                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                                                                    Màu chữ dấu chìm
                                                                </label>
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="color"
                                                                        value={formData.WATERMARK_COLOR}
                                                                        onChange={(e) =>
                                                                            setFormData({
                                                                                ...formData,
                                                                                WATERMARK_COLOR: e.target.value,
                                                                            })
                                                                        }
                                                                        className="h-10 w-12 p-1 border border-slate-200 rounded-xl cursor-pointer shrink-0"
                                                                    />
                                                                    <input
                                                                        type="text"
                                                                        value={formData.WATERMARK_COLOR}
                                                                        onChange={(e) =>
                                                                            setFormData({
                                                                                ...formData,
                                                                                WATERMARK_COLOR: e.target.value,
                                                                            })
                                                                        }
                                                                        className="input flex-1 font-mono uppercase text-xs"
                                                                        placeholder="#000000"
                                                                    />
                                                                </div>
                                                                <div className="flex items-center gap-1.5 mt-2">
                                                                    {WATERMARK_COLOR_PRESETS.map((preset) => (
                                                                        <button
                                                                            key={preset.value}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setFormData({
                                                                                    ...formData,
                                                                                    WATERMARK_COLOR: preset.value,
                                                                                })
                                                                            }
                                                                            title={preset.label}
                                                                            className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                                                                                formData.WATERMARK_COLOR.toLowerCase() ===
                                                                                preset.value
                                                                                    ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                                                                                    : 'border-slate-300'
                                                                            }`}
                                                                            style={{ backgroundColor: preset.value }}
                                                                        />
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            <div className="flex items-end gap-2">
                                                                <div className="flex-1">
                                                                    <Input
                                                                        label="Đường dẫn ảnh Logo (URL)"
                                                                        value={formData.WATERMARK_IMAGE_URL}
                                                                        onChange={(e) =>
                                                                            setFormData({
                                                                                ...formData,
                                                                                WATERMARK_IMAGE_URL: e.target.value,
                                                                            })
                                                                        }
                                                                        placeholder="https://... hoặc /uploads/logo.png"
                                                                    />
                                                                </div>
                                                                {formData.COMPANY_LOGO && (
                                                                    <Button
                                                                        type="button"
                                                                        variant="secondary"
                                                                        onClick={() =>
                                                                            setFormData({
                                                                                ...formData,
                                                                                WATERMARK_IMAGE_URL: formData.COMPANY_LOGO,
                                                                            })
                                                                        }
                                                                        className="text-xs shrink-0 h-[42px]"
                                                                    >
                                                                        Dùng Logo Công Ty
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Opacity & Rotation */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                                                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                                                            <div className="flex items-center justify-between mb-2">
                                                                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                                                    Độ mờ đục
                                                                </label>
                                                                <span className="font-mono text-xs font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/70">
                                                                    {watermarkOpacityPct}%
                                                                </span>
                                                            </div>
                                                            <input
                                                                type="range"
                                                                min="0.03"
                                                                max="0.5"
                                                                step="0.01"
                                                                value={formData.WATERMARK_OPACITY}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        WATERMARK_OPACITY: e.target.value,
                                                                    })
                                                                }
                                                                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                                                            />
                                                            <div className="flex justify-between text-[10px] text-slate-400 mt-1.5">
                                                                <span>Rất mờ (3%)</span>
                                                                <span>Tiêu chuẩn (10–15%)</span>
                                                                <span>Đậm (50%)</span>
                                                            </div>
                                                        </div>

                                                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                                                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
                                                                Góc xoay ({formData.WATERMARK_ROTATION || '-45'}°)
                                                            </label>
                                                            <select
                                                                value={formData.WATERMARK_ROTATION}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        WATERMARK_ROTATION: e.target.value,
                                                                    })
                                                                }
                                                                className="input w-full text-sm"
                                                            >
                                                                <option value="-45">-45° (Nghiêng chéo trái - Tiêu chuẩn)</option>
                                                                <option value="-30">-30° (Nghiêng chéo nhẹ)</option>
                                                                <option value="0">0° (Nằm ngang thẳng)</option>
                                                                <option value="30">30° (Nghiêng chéo phải nhẹ)</option>
                                                                <option value="45">45° (Nghiêng chéo phải)</option>
                                                                <option value="-90">-90° (Dọc thẳng đứng)</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Right: Sticky True White A4 Paper Live Preview */}
                                    <div className="xl:col-span-5 xl:sticky xl:top-4">
                                        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                                    <Eye className="w-4 h-4 text-emerald-600" />
                                                    Xem trước bản in A4 thực tế
                                                </span>
                                                <span className="text-[11px] font-mono text-slate-500 truncate max-w-[160px]">
                                                    {formData.WATERMARK_ENABLED === 'true'
                                                        ? formData.WATERMARK_TYPE === 'TEXT'
                                                            ? `"${formData.WATERMARK_TEXT || 'BẢN SAO'}" • ${watermarkOpacityPct}%`
                                                            : `Logo • ${watermarkOpacityPct}%`
                                                        : 'Không có dấu chìm'}
                                                </span>
                                            </div>

                                            {/* White A4 Paper Surface (always crisp white even in Dark Mode) */}
                                            <div
                                                className="preserve-light relative rounded-xl border border-slate-300/90 shadow-md overflow-hidden select-none min-h-[420px] flex flex-col justify-between"
                                                style={{
                                                    backgroundColor: '#ffffff',
                                                    color: '#0f172a',
                                                    colorScheme: 'light',
                                                }}
                                            >
                                                {/* Top Accent Strip */}
                                                <div
                                                    className="h-1.5 w-full relative z-[2]"
                                                    style={{
                                                        background: 'linear-gradient(90deg, #10b981, #14b8a6, #059669)',
                                                    }}
                                                />

                                                {/* Live Watermark Layer (z-0, strictly behind text) */}
                                                {formData.WATERMARK_ENABLED === 'true' && (
                                                    <div className="absolute inset-0 z-0 pointer-events-none flex items-center justify-center overflow-hidden p-4">
                                                        {formData.WATERMARK_TYPE === 'TEXT' ? (
                                                            <div
                                                                style={{
                                                                    color: formData.WATERMARK_COLOR || '#000000',
                                                                    opacity: parseFloat(formData.WATERMARK_OPACITY || '0.1'),
                                                                    transform: `rotate(${formData.WATERMARK_ROTATION || '-45'}deg)`,
                                                                    fontSize: `${Math.max(
                                                                        16,
                                                                        Math.min(parseInt(formData.WATERMARK_SIZE || '150', 10) * 0.28, 48)
                                                                    )}px`,
                                                                    fontWeight: 800,
                                                                    letterSpacing: '0.04em',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                {formData.WATERMARK_TEXT || 'BẢN SAO'}
                                                            </div>
                                                        ) : formData.WATERMARK_IMAGE_URL ? (
                                                            <img
                                                                src={formData.WATERMARK_IMAGE_URL}
                                                                alt="Watermark preview"
                                                                style={{
                                                                    maxHeight: `${Math.max(
                                                                        40,
                                                                        Math.min(parseInt(formData.WATERMARK_SIZE || '150', 10) * 0.7, 150)
                                                                    )}px`,
                                                                    maxWidth: '75%',
                                                                    objectFit: 'contain',
                                                                    opacity: parseFloat(formData.WATERMARK_OPACITY || '0.1'),
                                                                    transform: `rotate(${formData.WATERMARK_ROTATION || '-45'}deg)`,
                                                                }}
                                                            />
                                                        ) : (
                                                            <span
                                                                className="text-xs italic"
                                                                style={{ color: '#94a3b8' }}
                                                            >
                                                                Chưa nhập URL ảnh dấu chìm
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Document Foreground Content (z-2) */}
                                                <div className="relative z-[2] p-5 flex-1 flex flex-col justify-between gap-4">
                                                    <div className="space-y-4">
                                                        {/* Mini Company Header */}
                                                        <div
                                                            className="flex items-start justify-between gap-3 pb-3"
                                                            style={{ borderBottom: '1px solid #e2e8f0' }}
                                                        >
                                                            <div className="min-w-0">
                                                                <div
                                                                    className="text-xs font-extrabold uppercase truncate"
                                                                    style={{ color: '#0f172a' }}
                                                                >
                                                                    {displayFullName}
                                                                </div>
                                                                <div
                                                                    className="text-[10px] mt-0.5 truncate"
                                                                    style={{ color: '#64748b' }}
                                                                >
                                                                    {formData.COMPANY_ADDRESS || 'Địa chỉ công ty...'}
                                                                </div>
                                                            </div>
                                                            {formData.COMPANY_LOGO && (
                                                                <img
                                                                    src={formData.COMPANY_LOGO}
                                                                    alt="Logo"
                                                                    className="h-8 max-w-[80px] object-contain shrink-0"
                                                                />
                                                            )}
                                                        </div>

                                                        {/* Mini Title */}
                                                        <div className="flex items-end justify-between">
                                                            <div>
                                                                <div
                                                                    className="text-sm font-extrabold"
                                                                    style={{ color: '#0f172a' }}
                                                                >
                                                                    HÓA ĐƠN BÁN HÀNG
                                                                </div>
                                                                <div className="text-[10px]" style={{ color: '#64748b' }}>
                                                                    Khách hàng: Công ty Minh Họa ABC
                                                                </div>
                                                            </div>
                                                            <span
                                                                className="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
                                                                style={{
                                                                    backgroundColor: '#eff6ff',
                                                                    color: '#1d4ed8',
                                                                    border: '1px solid #bfdbfe',
                                                                }}
                                                            >
                                                                {formatCodeSample(invPrefix, invStartSeq, invHasDate)}
                                                            </span>
                                                        </div>

                                                        {/* Mini Items Table */}
                                                        <div
                                                            className="rounded-lg overflow-hidden text-[10px]"
                                                            style={{ border: '1px solid #e2e8f0' }}
                                                        >
                                                            <div
                                                                className="grid grid-cols-12 px-2.5 py-1.5 font-bold"
                                                                style={{
                                                                    backgroundColor: '#f1f5f9',
                                                                    color: '#334155',
                                                                    borderBottom: '1px solid #e2e8f0',
                                                                }}
                                                            >
                                                                <span className="col-span-6">Sản phẩm / Dịch vụ</span>
                                                                <span className="col-span-2 text-center">SL</span>
                                                                <span className="col-span-4 text-right">Thành tiền</span>
                                                            </div>
                                                            <div
                                                                className="grid grid-cols-12 px-2.5 py-1.5"
                                                                style={{ borderBottom: '1px solid #f1f5f9', color: '#0f172a' }}
                                                            >
                                                                <span className="col-span-6 truncate">Gói triển khai hệ thống ERP</span>
                                                                <span className="col-span-2 text-center">1</span>
                                                                <span className="col-span-4 text-right font-semibold tabular-nums">
                                                                    15.000.000 ₫
                                                                </span>
                                                            </div>
                                                            <div
                                                                className="grid grid-cols-12 px-2.5 py-1.5"
                                                                style={{ color: '#0f172a' }}
                                                            >
                                                                <span className="col-span-6 truncate">Dịch vụ bảo trì định kỳ</span>
                                                                <span className="col-span-2 text-center">12</span>
                                                                <span className="col-span-4 text-right font-semibold tabular-nums">
                                                                    6.000.000 ₫
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Live Bank Info Footer Preview */}
                                                    {((formData.BANK_INFO_ENABLED === 'true' &&
                                                        formData.BANK_INFO_CONTENT?.trim()) ||
                                                        (formData.BANK_QR_ENABLED === 'true' && settingsQrUrl)) && (
                                                        <div
                                                            className="rounded-lg p-2.5 text-[10px] leading-relaxed"
                                                            style={{
                                                                backgroundColor: '#f8fafc',
                                                                border: '1px solid #e2e8f0',
                                                                borderLeft: '3px solid #0284c7',
                                                                color: '#334155',
                                                            }}
                                                        >
                                                            <div className="flex items-center justify-between gap-2.5">
                                                                <div className="flex-1 min-w-0">
                                                                    <div
                                                                        className="font-bold uppercase text-[9px] mb-1"
                                                                        style={{ color: '#0f172a' }}
                                                                    >
                                                                        Thông tin thanh toán / chuyển khoản
                                                                    </div>
                                                                    {formData.BANK_INFO_ENABLED === 'true' &&
                                                                    formData.BANK_INFO_CONTENT?.trim() ? (
                                                                        <div className="whitespace-pre-line line-clamp-4">
                                                                            {formData.BANK_INFO_CONTENT}
                                                                        </div>
                                                                    ) : (
                                                                        <div className="space-y-0.5">
                                                                            <div>
                                                                                Ngân hàng:{' '}
                                                                                {findVietnamBankByBin(formData.BANK_BIN)
                                                                                    ?.shortName ||
                                                                                    formData.BANK_NAME ||
                                                                                    formData.BANK_BIN}
                                                                            </div>
                                                                            <div>STK: {formData.BANK_ACCOUNT_NUMBER}</div>
                                                                            {(formData.BANK_ACCOUNT_NAME ||
                                                                                formData.COMPANY_FULL_NAME) && (
                                                                                <div className="truncate">
                                                                                    CTK:{' '}
                                                                                    {formData.BANK_ACCOUNT_NAME ||
                                                                                        formData.COMPANY_FULL_NAME}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                {formData.BANK_QR_ENABLED === 'true' && settingsQrUrl && (
                                                                    <div
                                                                        className="shrink-0 flex flex-col items-center p-1 rounded-md"
                                                                        style={{
                                                                            backgroundColor: '#ffffff',
                                                                            border: '1px solid #cbd5e1',
                                                                        }}
                                                                    >
                                                                        <img
                                                                            src={settingsQrUrl}
                                                                            alt="VietQR Preview"
                                                                            className="w-14 h-14 object-contain"
                                                                        />
                                                                        <span
                                                                            className="text-[7px] font-bold mt-0.5"
                                                                            style={{ color: '#0f172a' }}
                                                                        >
                                                                            Quét QR CK
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div
                                                        className="flex items-center justify-between pt-2 text-[9px]"
                                                        style={{
                                                            borderTop: '1px dashed #e2e8f0',
                                                            color: '#94a3b8',
                                                        }}
                                                    >
                                                        <span>Đại diện khách hàng</span>
                                                        <span>Người lập chứng từ</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Full-Width Section: Document Applicability Matrix (2x2 Groups) */}
                                {formData.WATERMARK_ENABLED === 'true' && (
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h4 className="text-sm font-bold text-slate-900">
                                                        Nơi Cho Phép Xuất Hiện Dấu Chìm
                                                    </h4>
                                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                                        Đang áp dụng: {selectedWatermarkDocs.length} / {allDocKeys.length}{' '}
                                                        chứng từ
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-500 mt-0.5">
                                                    Chỉ những chứng từ được tích chọn bên dưới mới hiển thị dấu chìm khi in hoặc xem link public.
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <div className="relative">
                                                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                    <input
                                                        type="text"
                                                        value={docSearch}
                                                        onChange={(e) => setDocSearch(e.target.value)}
                                                        placeholder="Lọc loại chứng từ..."
                                                        className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 w-44"
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={selectAllDocs}
                                                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer border border-emerald-200"
                                                >
                                                    Chọn tất cả
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={deselectAllDocs}
                                                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer border border-slate-200"
                                                >
                                                    Bỏ chọn tất cả
                                                </button>
                                            </div>
                                        </div>

                                        {/* 2-Column Group Matrix */}
                                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                            {WATERMARK_DOCUMENT_GROUPS.map((group) => {
                                                const normalizedQuery = docSearch.trim().toLowerCase();
                                                const visibleDocs = normalizedQuery
                                                    ? group.documents.filter(
                                                          (d) =>
                                                              d.label.toLowerCase().includes(normalizedQuery) ||
                                                              d.sub.toLowerCase().includes(normalizedQuery)
                                                      )
                                                    : group.documents;

                                                if (visibleDocs.length === 0) return null;

                                                const groupKeys = group.documents.map((d) => d.key);
                                                const selectedInGroup = groupKeys.filter((k) =>
                                                    selectedWatermarkDocs.includes(k)
                                                ).length;
                                                const allSelected = selectedInGroup === groupKeys.length;

                                                return (
                                                    <div
                                                        key={group.id}
                                                        className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-3 flex flex-col"
                                                    >
                                                        <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-slate-200/70">
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 truncate">
                                                                        {group.title}
                                                                    </h5>
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200 shrink-0">
                                                                        {selectedInGroup}/{groupKeys.length}
                                                                    </span>
                                                                </div>
                                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                                    {group.desc}
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleGroup(groupKeys)}
                                                                className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 cursor-pointer shrink-0"
                                                            >
                                                                {allSelected ? 'Bỏ chọn nhóm' : 'Chọn cả nhóm'}
                                                            </button>
                                                        </div>

                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                            {visibleDocs.map((doc) => {
                                                                const isChecked = selectedWatermarkDocs.includes(doc.key);
                                                                return (
                                                                    <button
                                                                        key={doc.key}
                                                                        type="button"
                                                                        onClick={() => toggleDoc(doc.key)}
                                                                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer select-none ${
                                                                            isChecked
                                                                                ? 'bg-white border-emerald-500 shadow-2xs ring-1 ring-emerald-500/20'
                                                                                : 'bg-white/80 border-slate-200 hover:border-slate-300 text-slate-600'
                                                                        }`}
                                                                    >
                                                                        <div className="mt-0.5 shrink-0">
                                                                            {isChecked ? (
                                                                                <CheckSquare
                                                                                    size={16}
                                                                                    className="text-emerald-600"
                                                                                />
                                                                            ) : (
                                                                                <Square
                                                                                    size={16}
                                                                                    className="text-slate-400"
                                                                                />
                                                                            )}
                                                                        </div>
                                                                        <div className="min-w-0 flex-1">
                                                                            <div
                                                                                className={`text-xs font-bold leading-snug ${
                                                                                    isChecked
                                                                                        ? 'text-emerald-950'
                                                                                        : 'text-slate-700'
                                                                                }`}
                                                                            >
                                                                                {doc.label}
                                                                            </div>
                                                                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                                                                {doc.sub}
                                                                            </div>
                                                                        </div>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </form>
                </div>
            </div>
        </div>
    );
}
