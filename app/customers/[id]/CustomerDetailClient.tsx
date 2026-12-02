'use client'

import { toast } from '@/app/components/providers/ToastProvider';
import { confirmModal } from '@/app/components/providers/ConfirmProvider';
import { formatDate, formatMoney } from '@/lib/utils/formatters';

import React, { useState } from 'react';
import { Card } from '@/app/components/ui/Card';
import { Table } from '@/app/components/ui/Table';
import { Button } from '@/app/components/ui/Button';
import { ArrowLeft, User, Users, Mail, Phone, MapPin, Building2, FileSpreadsheet, FileText, FileOutput, FilePlus2, Eye, Edit, FileStack, Plus, ShoppingCart, SearchCode, Ticket, HandCoins, Search, Target, UserCheck, Link as LinkIcon, Copy, Check, Briefcase, FolderOpen, MessageSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { TaskPanel } from '@/app/components/tasks/TaskPanel';
import { TagDisplay } from '@/app/components/ui/TagDisplay';
import { CustomerStatementPanel } from '@/app/components/customers/CustomerStatementPanel';
import { CustomerNotesPanel } from '@/app/components/customers/CustomerNotesPanel';
import { CustomerContactsPanel } from '@/app/components/customers/CustomerContactsPanel';
import { CustomerManagersPanel } from '@/app/components/customers/CustomerManagersPanel';
import { CustomerHistoryTimeline } from '@/app/components/customers/CustomerHistoryTimeline';
import { CustomerCallLogsPanel } from '@/app/components/customers/CustomerCallLogsPanel';
import { CustomerPortalSupportPanel } from '@/app/components/customers/CustomerPortalSupportPanel';
import { PORTAL_SUPPORT_PREFIX } from '@/lib/portal-support';
import { LifeBuoy } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { SendEmailModal } from '@/app/components/ui/modals/SendEmailModal';
import { Modal } from '@/app/components/ui/Modal';
import { Input } from '@/app/components/ui/Input';
import { sendDebtConfirmationEmail, updateCustomer, lookupCustomerTaxCode, checkCustomerDuplicate } from '../actions';
import { updateCustomerPassword } from './actions';
import { EmailLogTable } from '@/app/components/ui/EmailLogTable';
import { ClickToCallButton } from '@/app/components/ClickToCallButton';
import { Sparkles, Loader2, Building, CreditCard, Globe, CheckCircle2, AlertCircle, TrendingUp, ShieldCheck, Truck, Receipt, StickyNote } from 'lucide-react';

import { StatusBadge } from '@/app/components/ui/StatusBadge';
import { Pagination, usePagination } from '@/app/components/ui/Pagination';
import { SalesEstimateQuickViewDrawer } from '@/app/sales/estimates/SalesEstimateQuickViewDrawer';
import { SalesOrderQuickViewDrawer } from '@/app/sales/orders/SalesOrderQuickViewDrawer';
import { SalesInvoiceQuickViewDrawer } from '@/app/sales/invoices/SalesInvoiceQuickViewDrawer';
import { PaymentQuickViewDrawer } from '@/app/components/shared/PaymentQuickViewDrawer';
import { updateSalesEstimateStatus, convertEstimateToOrder, convertEstimateToInvoice } from '@/app/sales/estimates/actions';
import { updateSalesOrderStatus } from '@/app/sales/orders/actions';
import { updateSalesInvoiceStatus, approveSalesInvoice } from '@/app/sales/invoices/actions';

export function CustomerDetailClient({
    customer,
    tasks,
    users,
    emailTemplates = [],
    savedMenuOrder: _savedMenuOrder = "[]",
    customerGroups = [],
    customerReferrers = [],
}: {
    customer: any;
    tasks: any[];
    users: any[];
    emailTemplates?: any[];
    savedMenuOrder?: string;
    customerGroups?: { id: string; code: string | null; name: string; color: string }[];
    customerReferrers?: { id: string; code: string | null; name: string; type: string; commissionRate: number; commissionBasis: string }[];
}) {
    const router = useRouter();
    const { data: session } = useSession();
    const currentUserRole = session?.user?.role || 'USER';
    const currentUserId = session?.user?.id || '';
    const [activeTab, setActiveTab] = useState<'documents' | 'statement' | 'quotes' | 'contracts' | 'handovers' | 'payments' | 'appendices' | 'dispatches' | 'salesEstimates' | 'salesOrders' | 'salesInvoices' | 'salesPayments' | 'leads' | 'emailLogs' | 'callLogs' | 'contacts' | 'managers' | 'portalSupport'>('leads');
    const [searchQuery, setSearchQuery] = useState('');
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [quickViewEstimate, setQuickViewEstimate] = useState<any | null>(null);
    const [quickViewOrder, setQuickViewOrder] = useState<any | null>(null);
    const [quickViewInvoice, setQuickViewInvoice] = useState<any | null>(null);
    const [quickViewPayment, setQuickViewPayment] = useState<any | null>(null);
    const [activeEditTab, setActiveEditTab] = useState<'general' | 'contact' | 'financial' | 'notes'>('general');
    const [isLookingUpTax, setIsLookingUpTax] = useState(false);
    const [taxLookupMessage, setTaxLookupMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
    const [copiedPortalLink, setCopiedPortalLink] = useState(false);

    const handleCopyPortalLink = (e: React.MouseEvent) => {
        e.preventDefault();
        const link = window.location.origin + '/portal/login';
        navigator.clipboard.writeText(link);
        setCopiedPortalLink(true);
        setTimeout(() => setCopiedPortalLink(false), 2000);
    };

    const [editFormData, setEditFormData] = useState({ 
        code: customer?.code || '',
        name: customer?.name || '', 
        shortName: customer?.shortName || '',
        internationalName: customer?.internationalName || '',
        email: customer?.email || '', 
        phone: customer?.phone || '', 
        address: customer?.address || '', 
        billingAddress: customer?.billingAddress || '',
        shippingAddress: customer?.shippingAddress || '',
        taxCode: customer?.taxCode || '',
        taxStatus: customer?.taxStatus || '',
        contactName: customer?.contactName || '',
        website: customer?.website || '',
        businessType: customer?.businessType || '',
        bankAccount: customer?.bankAccount || '',
        bankName: customer?.bankName || '',
        bankBranch: customer?.bankBranch || '',
        paymentTerms: customer?.paymentTerms || '',
        creditLimit: customer?.creditLimit || 0,
        internalNotes: customer?.internalNotes || '',
        groupId: customer?.groupId || '',
        referrerId: customer?.referrerId || '',
        referralCommissionRate:
            customer?.referralCommissionRate !== null && customer?.referralCommissionRate !== undefined
                ? String(customer.referralCommissionRate)
                : '',
        referralNote: customer?.referralNote || ''
    });
    const [newPassword, setNewPassword] = useState('');
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
    const [duplicateWarnings, setDuplicateWarnings] = useState<{ field: string; message: string; duplicateEntity?: any }[]>([]);

    React.useEffect(() => {
        if (!isEditModalOpen) {
            setDuplicateWarnings([]);
            return;
        }
        const timer = setTimeout(async () => {
            if (!editFormData.taxCode?.trim() && !editFormData.email?.trim() && !editFormData.phone?.trim() && !editFormData.code?.trim()) {
                setDuplicateWarnings([]);
                return;
            }
            try {
                const res = await checkCustomerDuplicate({
                    code: editFormData.code,
                    taxCode: editFormData.taxCode,
                    email: editFormData.email,
                    phone: editFormData.phone
                }, customer.id);
                if (res.hasDuplicate) {
                    setDuplicateWarnings(res.duplicates);
                } else {
                    setDuplicateWarnings([]);
                }
            } catch (e) {
                // ignore
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [editFormData.taxCode, editFormData.email, editFormData.phone, editFormData.code, isEditModalOpen, customer.id]);

    const handleTaxLookup = async () => {
        if (!editFormData.taxCode?.trim()) {
            setTaxLookupMessage({ type: 'error', text: 'Vui lòng nhập Mã số thuế để tra cứu.' });
            return;
        }

        setIsLookingUpTax(true);
        setTaxLookupMessage(null);

        try {
            const res = await lookupCustomerTaxCode(editFormData.taxCode.trim());
            if (res.success && res.data) {
                const { name, shortName, internationalName, address, status, id } = res.data;
                setEditFormData(prev => ({
                    ...prev,
                    taxCode: id || prev.taxCode,
                    name: name || prev.name,
                    shortName: shortName || prev.shortName,
                    internationalName: internationalName || prev.internationalName,
                    address: address || prev.address,
                    billingAddress: prev.billingAddress || address || '',
                    taxStatus: status || 'NNT đang hoạt động'
                }));
                setTaxLookupMessage({
                    type: 'success',
                    text: `Đã tìm thấy: ${name}${status ? ` (${status})` : ''}`
                });
            } else {
                setTaxLookupMessage({
                    type: 'error',
                    text: res.message || 'Không tìm thấy thông tin doanh nghiệp với MST này.'
                });
            }
        } catch (error: any) {
            setTaxLookupMessage({
                type: 'error',
                text: error.message || 'Lỗi khi tra cứu mã số thuế.'
            });
        } finally {
            setIsLookingUpTax(false);
        }
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (duplicateWarnings.length > 0) {
            toast.error(`CẢNH BÁO TRÙNG LẶP DỮ LIỆU:\n\n${duplicateWarnings.map(w => `• ${w.message}`).join('\n')}\n\nVui lòng kiểm tra lại trước khi lưu.`);
            return;
        }
        setIsSubmittingEdit(true);
        try {
            await updateCustomer(customer.id, editFormData);
            setIsEditModalOpen(false);
            router.refresh();
        } catch (error: any) {
            toast.error(error.message || 'Lỗi hệ thống khi cập nhật thông tin.');
        } finally {
            setIsSubmittingEdit(false);
        }
    };

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const validEstimatesCount = customer.salesEstimates?.filter((e: any) => {
        if (['REJECTED', 'CANCELLED'].includes(e.status)) return false;
        if (!e.validUntil) return true;
        return new Date(e.validUntil) >= now;
    }).length || 0;

    const unpaidInvoicesCount = customer.salesInvoices?.filter((i: any) =>
        !['PAID', 'CANCELLED', 'DRAFT'].includes(i.status)
    ).length || 0;

    // Dynamically calculate exact debt ignoring CANCELLED and DRAFT invoices
    const validInvoices = customer.salesInvoices ? customer.salesInvoices.filter((i: any) => !['CANCELLED', 'DRAFT'].includes(i.status)) : [];

    const exactSales = validInvoices.reduce((sum: number, inv: any) => sum + (Number(inv.totalAmount) || 0), 0);
    const exactPayments = validInvoices.reduce((sum: number, inv: any) => sum + (Number(inv.paidAmount) || 0), 0);

    const computedDebt = exactSales - exactPayments;

    // Process sales payments with allocations
    const paymentsWithAllocations = React.useMemo(() => {
        return (customer.salesPayments || []).map((p: any) => {
            const allocated = (p.allocations || []).reduce((sum: number, a: any) => sum + (Number(a.amount) || 0), 0);
            const unallocated = Math.max(0, Number(p.amount) - allocated);
            return {
                ...p,
                allocatedAmount: allocated,
                unallocatedAmount: unallocated,
                hasUnallocated: p.status !== 'CANCELLED' && unallocated > 0.01
            };
        });
    }, [customer.salesPayments]);

    const unallocatedPayments = React.useMemo(() => paymentsWithAllocations.filter((p: any) => p.hasUnallocated), [paymentsWithAllocations]);
    const totalUnallocatedFunds = React.useMemo(() => unallocatedPayments.reduce((sum: number, p: any) => sum + p.unallocatedAmount, 0), [unallocatedPayments]);

    const portalSupportNotes = React.useMemo(
        () => (customer.notes || []).filter((n: any) => typeof n.content === 'string' && n.content.startsWith(PORTAL_SUPPORT_PREFIX)),
        [customer.notes]
    );
    const regularNotes = React.useMemo(
        () => (customer.notes || []).filter((n: any) => !(typeof n.content === 'string' && n.content.startsWith(PORTAL_SUPPORT_PREFIX))),
        [customer.notes]
    );
    const ccManagerEmails = React.useMemo(() => {
        const emailSet = new Set<string>();
        (customer.managers || []).forEach((m: any) => { if (m?.email) emailSet.add(m.email); });
        (users || []).forEach((u: any) => {
            if (u?.role === 'ADMIN' && u?.email) emailSet.add(u.email);
        });
        return Array.from(emailSet);
    }, [customer.managers, users]);

    const menuGroups = [
        {
            id: 'sales',
            label: 'Kinh doanh & Công nợ',
            icon: Briefcase,
            gridClass: 'lg:grid-cols-6',
            items: [
                { id: 'leads', name: 'Cơ hội Bán hàng', count: customer.leads?.length || 0, icon: Target },
                { id: 'salesEstimates', name: 'Báo Giá (ERP)', count: validEstimatesCount, icon: SearchCode },
                { id: 'salesOrders', name: 'Đơn Đặt Hàng', count: customer.salesOrders?.length || 0, icon: ShoppingCart },
                { id: 'salesInvoices', name: 'HĐ Bán & Nợ', count: unpaidInvoicesCount, icon: Ticket },
                {
                    id: 'salesPayments',
                    name: 'Thu Tiền',
                    count: customer.salesPayments?.length || 0,
                    icon: HandCoins,
                    unallocatedCount: unallocatedPayments.length,
                    unallocatedTotal: totalUnallocatedFunds
                },
                { id: 'statement', name: 'Sao Kê Công Nợ', count: '-', icon: FileSpreadsheet },
            ]
        },
        {
            id: 'documents',
            label: 'Hồ sơ & Chứng từ',
            icon: FolderOpen,
            gridClass: 'lg:grid-cols-7',
            items: [
                { id: 'documents', name: 'Tủ Hồ Sơ', count: regularNotes.length, icon: FileText },
                { id: 'contracts', name: 'Hợp Đồng', count: customer.contracts?.length || 0, icon: FileText },
                { id: 'appendices', name: 'Phụ Lục HĐ', count: customer.contracts?.reduce((acc: number, c: any) => acc + (c.appendices?.length || 0), 0) || 0, icon: FileStack },
                { id: 'quotes', name: 'Báo Giá', count: customer.quotes?.length || 0, icon: FileSpreadsheet },
                { id: 'handovers', name: 'Bàn Giao', count: customer.handovers?.length || 0, icon: FileOutput },
                { id: 'payments', name: 'Đề Nghị TT', count: customer.paymentRequests?.length || 0, icon: FilePlus2 },
                { id: 'dispatches', name: 'Công Văn', count: customer.dispatches?.length || 0, icon: Mail },
            ]
        },
        {
            id: 'crm',
            label: 'Liên hệ & CSKH',
            icon: MessageSquare,
            gridClass: 'lg:grid-cols-5',
            items: [
                { id: 'portalSupport', name: 'Yêu Cầu CSKH (Portal)', count: portalSupportNotes.length, icon: LifeBuoy },
                { id: 'contacts', name: 'Người Liên Hệ', count: customer.contacts?.length || 0, icon: Users },
                { id: 'managers', name: 'Người Phụ Trách', count: customer.managers?.length || 0, icon: UserCheck },
                { id: 'emailLogs', name: 'Lịch Sử Email', count: customer.emailLogs?.length || 0, icon: Mail },
                { id: 'callLogs', name: 'Calllogs PBX', count: customer.callLogs?.length || 0, icon: Phone },
            ]
        }
    ];

    const tabs = menuGroups.flatMap(g => g.items);
    const activeGroup = menuGroups.find(g => g.items.some(item => item.id === activeTab)) || menuGroups[0];
    const [lastTabByGroup, setLastTabByGroup] = useState<Record<string, string>>({
        sales: 'leads',
        documents: 'documents',
        crm: 'portalSupport'
    });

    const handleSelectTab = (groupId: string, tabId: string) => {
        setLastTabByGroup(prev => ({ ...prev, [groupId]: tabId }));
        setActiveTab(tabId as any);
    };

    const handleSelectGroup = (group: typeof menuGroups[number]) => {
        if (group.id === activeGroup.id) return;
        const targetTab = lastTabByGroup[group.id] || group.items[0].id;
        setActiveTab(targetTab as any);
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'DRAFT': return { bg: '#f1f5f9', color: '#64748b', text: 'Nháp' };
            case 'SENT': return { bg: '#dbeafe', color: '#3b82f6', text: 'Đã gửi' };
            case 'ACCEPTED': return { bg: '#dcfce7', color: '#16a34a', text: 'Đã duyệt' };
            case 'SIGNED': return { bg: '#dcfce7', color: '#16a34a', text: 'Đã ký' };
            case 'REJECTED': return { bg: '#fee2e2', color: '#ef4444', text: 'Từ chối' };
            case 'CANCELLED': return { bg: '#fee2e2', color: '#ef4444', text: 'Đã hủy' };
            default: return { bg: '#f1f5f9', color: '#64748b', text: status };
        }
    };

    const filteredCurrentList = React.useMemo(() => {
        const filterDocs = (docs: any[]) => {
            if (!docs) return [];
            if (!searchQuery) return docs;
            const q = searchQuery.toLowerCase();
            return docs.filter(doc =>
                doc.code?.toLowerCase().includes(q) ||
                doc.id?.toLowerCase().includes(q) ||
                doc.title?.toLowerCase().includes(q) ||
                doc.notes?.toLowerCase().includes(q) ||
                doc.tags?.toLowerCase().includes(q) ||
                getStatusColor(doc.status).text.toLowerCase().includes(q)
            );
        };

        const lists: Record<string, any[]> = {
            quotes: filterDocs(customer.quotes || []),
            contracts: filterDocs(customer.contracts || []),
            appendices: filterDocs(customer.contracts?.flatMap((c: any) => c.appendices || []) || []),
            dispatches: filterDocs(customer.dispatches || []),
            handovers: filterDocs(customer.handovers || []),
            payments: filterDocs(customer.paymentRequests || []),
            salesEstimates: filterDocs(customer.salesEstimates || []),
            salesOrders: filterDocs(customer.salesOrders || []),
            salesInvoices: filterDocs(customer.salesInvoices || []),
            salesPayments: filterDocs(paymentsWithAllocations),
            leads: filterDocs(customer.leads || []),
        };

        return lists[activeTab] || [];
    }, [activeTab, searchQuery, customer, paymentsWithAllocations]);

    const {
        paginatedItems: paginatedDocs,
        paginationProps: docsPaginationProps,
        setCurrentPage: setDocsPage
    } = usePagination(filteredCurrentList, 15, { scrollToTop: false });

    React.useEffect(() => {
        setDocsPage(1);
    }, [activeTab, searchQuery, setDocsPage]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Header / Back Navigation */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                <button 
                    onClick={() => router.push('/customers')} 
                    className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all flex items-center justify-center shadow-xs cursor-pointer"
                >
                    <ArrowLeft size={18} />
                </button>
                <div>
                    <h1 className="text-lg font-bold text-slate-900 tracking-tight m-0">
                        Chi tiết Khách hàng
                    </h1>
                    <p className="text-xs text-slate-500 m-0 mt-0.5">Quản lý hồ sơ, công nợ và chuỗi chứng từ liên kết.</p>
                </div>
            </div>

            {/* Customer Info Card (Executive Profile Header) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Top Identity & Actions Bar */}
                <div className="p-4 sm:px-6 sm:py-5 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/30 border-b border-slate-200/80">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                <Building2 size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                    <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200/90">
                                        {customer.code || 'KH-CHƯA CÓ'}
                                    </span>
                                    {customer.taxStatus && (
                                        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                                            customer.taxStatus.toLowerCase().includes('hoạt động')
                                                ? 'bg-emerald-50/70 text-emerald-700 border-emerald-200/80'
                                                : 'bg-amber-50 text-amber-700 border-amber-200/80'
                                        }`}>
                                            <ShieldCheck size={12} />
                                            {customer.taxStatus}
                                        </span>
                                    )}
                                    {customer.businessType && (
                                        <span className="text-[11px] font-medium px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-md border border-slate-200/80">
                                            {customer.businessType}
                                        </span>
                                    )}
                                    {customer.group && (
                                        <span
                                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200/90 shadow-2xs"
                                        >
                                            <span
                                                className="w-2 h-2 rounded-full shrink-0"
                                                style={{ backgroundColor: customer.group.color || '#059669' }}
                                            />
                                            <span>{customer.group.name}</span>
                                        </span>
                                    )}
                                    {customer.referrer && (
                                        <span
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-indigo-50/80 text-indigo-700 border border-indigo-200/80"
                                            title={customer.referralNote || `Người giới thiệu: ${customer.referrer.name}`}
                                        >
                                            <HandCoins size={12} />
                                            <span>CTV: {customer.referrer.name}</span>
                                        </span>
                                    )}
                                    <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-md border ${
                                            customer.password
                                                ? 'bg-blue-50 text-blue-700 border-blue-200/80'
                                                : 'bg-slate-50 text-slate-500 border-slate-200/80'
                                        }`}
                                        title={customer.lastLoginAt ? `Đăng nhập Portal gần nhất: ${formatDate(new Date(customer.lastLoginAt))}` : undefined}
                                    >
                                        <UserCheck size={12} />
                                        {customer.password ? 'Portal: Đã kích hoạt' : 'Portal: Chưa cấp MK'}
                                    </span>
                                </div>

                                <h2 className="text-base sm:text-lg font-bold m-0 text-slate-900 tracking-tight break-words leading-snug">
                                    {customer.name}
                                </h2>

                                {(customer.shortName || customer.internationalName || customer.website) && (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                                        {customer.shortName && (
                                            <span>
                                                Tên viết tắt: <strong className="text-slate-700 font-semibold">{customer.shortName}</strong>
                                            </span>
                                        )}
                                        {customer.internationalName && (
                                            <span>
                                                Tên quốc tế: <strong className="text-slate-700 font-medium">{customer.internationalName}</strong>
                                            </span>
                                        )}
                                        {customer.website && (
                                            <a
                                                href={customer.website.startsWith('http') ? customer.website : `https://${customer.website}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 hover:underline font-medium"
                                            >
                                                <Globe size={12} />
                                                <span>{customer.website}</span>
                                            </a>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Quick Action Buttons */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    setTaxLookupMessage(null);
                                    setActiveEditTab('general');
                                    setEditFormData({
                                        code: customer?.code || '',
                                        name: customer?.name || '',
                                        shortName: customer?.shortName || '',
                                        internationalName: customer?.internationalName || '',
                                        email: customer?.email || '',
                                        phone: customer?.phone || '',
                                        address: customer?.address || '',
                                        billingAddress: customer?.billingAddress || '',
                                        shippingAddress: customer?.shippingAddress || '',
                                        taxCode: customer?.taxCode || '',
                                        taxStatus: customer?.taxStatus || '',
                                        contactName: customer?.contactName || '',
                                        website: customer?.website || '',
                                        businessType: customer?.businessType || '',
                                        bankAccount: customer?.bankAccount || '',
                                        bankName: customer?.bankName || '',
                                        bankBranch: customer?.bankBranch || '',
                                        paymentTerms: customer?.paymentTerms || '',
                                        creditLimit: customer?.creditLimit || 0,
                                        internalNotes: customer?.internalNotes || '',
                                        groupId: customer?.groupId || '',
                                        referrerId: customer?.referrerId || '',
                                        referralCommissionRate:
                                            customer?.referralCommissionRate !== null && customer?.referralCommissionRate !== undefined
                                                ? String(customer.referralCommissionRate)
                                                : '',
                                        referralNote: customer?.referralNote || ''
                                    });
                                    setIsEditModalOpen(true);
                                }}
                                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl text-xs font-semibold transition-all shadow-2xs hover:shadow-xs hover:border-slate-300 cursor-pointer"
                                title="Sửa thông tin khách hàng"
                            >
                                <Edit size={14} className="text-amber-600 shrink-0" />
                                <span className="truncate">Sửa Hồ Sơ</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsPasswordModalOpen(true)}
                                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200/90 rounded-xl text-xs font-semibold transition-all shadow-2xs hover:shadow-xs hover:border-slate-300 cursor-pointer"
                                title="Cấp quyền đăng nhập Customer Portal"
                            >
                                <UserCheck size={14} className="text-blue-600 shrink-0" />
                                <span className="truncate">Tài khoản Portal</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleCopyPortalLink}
                                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 border rounded-xl text-xs font-semibold transition-all shadow-2xs hover:shadow-xs cursor-pointer ${
                                    copiedPortalLink
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-emerald-100'
                                        : 'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200/90 hover:border-slate-300'
                                }`}
                                title="Copy đường dẫn đăng nhập Portal"
                            >
                                {copiedPortalLink ? (
                                    <>
                                        <Check size={14} className="text-emerald-600 shrink-0" />
                                        <span className="truncate font-bold text-emerald-700">Đã chép link!</span>
                                    </>
                                ) : (
                                    <>
                                        <LinkIcon size={14} className="text-indigo-600 shrink-0" />
                                        <span className="truncate">Link Portal</span>
                                    </>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsEmailModalOpen(true)}
                                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition-all shadow-2xs hover:shadow-sm cursor-pointer"
                                title="Gửi Email"
                            >
                                <Mail size={14} className="text-white shrink-0" />
                                <span className="truncate">Gửi Email</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Body: Financial KPI Strip + Structured 3-Column Profile Details */}
                <div className="p-4 sm:px-6 sm:py-5 space-y-4">
                    {/* 4-Card Financial Summary Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <p className="m-0 text-[10px] font-bold uppercase tracking-wider text-slate-500">Tổng Doanh Số HĐ</p>
                                <p className="m-0 text-sm sm:text-base font-bold font-mono text-slate-900 mt-0.5 truncate">{formatMoney(exactSales)}</p>
                                <p className="m-0 text-[11px] text-slate-500 mt-0.5">{validInvoices.length} hóa đơn hợp lệ</p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                                <TrendingUp size={16} />
                            </div>
                        </div>

                        <div className="p-3 rounded-xl bg-teal-50/40 border border-teal-200/70 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <p className="m-0 text-[10px] font-bold uppercase tracking-wider text-teal-700">Đã Thanh Toán</p>
                                <p className="m-0 text-sm sm:text-base font-bold font-mono text-teal-700 mt-0.5 truncate">{formatMoney(exactPayments)}</p>
                                <p className="m-0 text-[11px] text-teal-600/90 mt-0.5">
                                    {exactSales > 0 ? `Đạt ${Math.min(100, Math.round((exactPayments / exactSales) * 100))}% doanh số` : 'Chưa phát sinh HĐ'}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-white border border-teal-200/80 flex items-center justify-center text-teal-600 shrink-0 shadow-2xs">
                                <CheckCircle2 size={16} />
                            </div>
                        </div>

                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                            computedDebt > 0
                                ? 'bg-rose-50/60 border-rose-200/90'
                                : 'bg-slate-50/70 border-slate-200/80'
                        }`}>
                            <div className="min-w-0">
                                <p className={`m-0 text-[10px] font-bold uppercase tracking-wider ${computedDebt > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                    Tổng Dư Nợ Hóa Đơn
                                </p>
                                <p className={`m-0 text-sm sm:text-base font-bold font-mono mt-0.5 truncate ${computedDebt > 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                                    {formatMoney(computedDebt)}
                                </p>
                                <p className={`m-0 text-[11px] mt-0.5 truncate ${
                                    Number(customer.creditLimit) > 0 && computedDebt > Number(customer.creditLimit)
                                        ? 'text-rose-700 font-semibold'
                                        : 'text-slate-500'
                                }`}>
                                    {Number(customer.creditLimit) > 0
                                        ? `Hạn mức: ${formatMoney(customer.creditLimit)}`
                                        : `${unpaidInvoicesCount} hóa đơn chưa tất toán`}
                                </p>
                            </div>
                            <div className={`w-9 h-9 rounded-xl bg-white border flex items-center justify-center shrink-0 shadow-2xs ${
                                computedDebt > 0 ? 'border-rose-200 text-rose-600' : 'border-slate-200/80 text-slate-400'
                            }`}>
                                <Receipt size={16} />
                            </div>
                        </div>

                        <div
                            onClick={() => {
                                if (unallocatedPayments.length > 0) setActiveTab('salesPayments');
                            }}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                                unallocatedPayments.length > 0
                                    ? 'bg-emerald-50/80 border-emerald-300 cursor-pointer hover:bg-emerald-100/70 shadow-2xs'
                                    : 'bg-slate-50/70 border-slate-200/80'
                            }`}
                            title={unallocatedPayments.length > 0 ? 'Bấm để xem các phiếu thu còn tiền chưa phân bổ hết' : undefined}
                        >
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <p className={`m-0 text-[10px] font-bold uppercase tracking-wider truncate ${
                                        unallocatedPayments.length > 0 ? 'text-emerald-700' : 'text-slate-500'
                                    }`}>
                                        Tiền Thu Chưa Phân Bổ
                                    </p>
                                </div>
                                <p className={`m-0 text-sm sm:text-base font-bold font-mono mt-0.5 truncate ${
                                    unallocatedPayments.length > 0 ? 'text-emerald-700' : 'text-slate-800'
                                }`}>
                                    {formatMoney(totalUnallocatedFunds)}
                                </p>
                                <p className={`m-0 text-[11px] mt-0.5 ${unallocatedPayments.length > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>
                                    {unallocatedPayments.length > 0 ? `${unallocatedPayments.length} phiếu thu còn dư` : 'Đã phân bổ hết'}
                                </p>
                            </div>
                            <div className={`w-9 h-9 rounded-xl bg-white border flex items-center justify-center shrink-0 shadow-2xs ${
                                unallocatedPayments.length > 0 ? 'border-emerald-300 text-emerald-600' : 'border-slate-200/80 text-slate-400'
                            }`}>
                                <HandCoins size={16} />
                            </div>
                        </div>
                    </div>

                    {/* 4-Column Balanced Profile Information (aligned 1-to-1 with Financial KPI cards above) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                        {/* Column 1: Pháp lý & Liên hệ chính */}
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                <Building2 size={14} className="text-emerald-600 shrink-0" />
                                <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Pháp Lý & Liên Hệ</h3>
                            </div>
                            <div className="space-y-2 text-xs">
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Mã số thuế</span>
                                    <span className="font-mono font-semibold text-slate-800 text-right break-all">{customer.taxCode || 'Chưa cập nhật'}</span>
                                </div>
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Người đại diện</span>
                                    <span className="font-semibold text-slate-800 text-right break-words">{customer.contactName || 'Chưa cập nhật'}</span>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Số điện thoại</span>
                                    <div className="flex items-center gap-1.5 justify-end">
                                        <span className="font-mono font-semibold text-slate-800">{customer.phone || 'Chưa cập nhật'}</span>
                                        {customer.phone && <ClickToCallButton phoneNumber={customer.phone} />}
                                    </div>
                                </div>
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Email</span>
                                    {customer.email ? (
                                        <a href={`mailto:${customer.email}`} className="font-semibold text-blue-600 hover:underline text-right break-all">
                                            {customer.email}
                                        </a>
                                    ) : (
                                        <span className="text-slate-400 italic text-right">Chưa cập nhật</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Column 2: Địa chỉ giao dịch */}
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                <MapPin size={14} className="text-blue-600 shrink-0" />
                                <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Địa Chỉ Giao Dịch</h3>
                            </div>
                            <div className="space-y-2.5 text-xs">
                                <div>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Trụ sở chính</span>
                                    <p className="m-0 mt-0.5 font-medium text-slate-800 leading-relaxed break-words">
                                        {customer.address || <span className="text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-200/50">
                                    <div>
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Xuất hóa đơn VAT</span>
                                        <p className="m-0 mt-0.5 font-medium text-slate-700 break-words">
                                            {customer.billingAddress || <span className="text-slate-400 italic font-normal">Theo trụ sở</span>}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                            <Truck size={11} className="text-slate-400" /> Giao nhận hàng
                                        </span>
                                        <p className="m-0 mt-0.5 font-medium text-slate-700 break-words">
                                            {customer.shippingAddress || <span className="text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Column 3: Tài chính & Ngân hàng */}
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5">
                            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                                <CreditCard size={14} className="text-indigo-600 shrink-0" />
                                <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600">Ngân Hàng & Điều Khoản</h3>
                            </div>
                            <div className="space-y-2 text-xs">
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Số tài khoản</span>
                                    <span className="font-mono font-semibold text-slate-800 text-right break-all">
                                        {customer.bankAccount || <span className="font-sans text-slate-400 italic font-normal">Chưa cập nhật</span>}
                                    </span>
                                </div>
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Ngân hàng</span>
                                    <span className="font-medium text-slate-800 text-right break-words">
                                        {customer.bankName
                                            ? `${customer.bankName}${customer.bankBranch ? ` - ${customer.bankBranch}` : ''}`
                                            : <span className="text-slate-400 italic">Chưa cập nhật</span>}
                                    </span>
                                </div>
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Điều khoản TT</span>
                                    <span className="font-medium text-slate-800 text-right break-words">
                                        {customer.paymentTerms || <span className="text-slate-400 italic">Chưa thiết lập</span>}
                                    </span>
                                </div>
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-slate-500 shrink-0">Hạn mức công nợ</span>
                                    <span className="font-mono font-semibold text-slate-800 text-right">
                                        {Number(customer.creditLimit) > 0 ? formatMoney(customer.creditLimit) : <span className="font-sans text-slate-400 italic font-normal">Không giới hạn</span>}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Column 4: Phân loại Nhóm KH & Nguồn giới thiệu / CTV */}
                        {(() => {
                            const ref = customer.referrer;
                            const isCustomRate =
                                customer.referralCommissionRate !== null &&
                                customer.referralCommissionRate !== undefined;
                            const effectiveRate = ref
                                ? isCustomRate
                                    ? Number(customer.referralCommissionRate)
                                    : Number(ref.commissionRate) || 0
                                : 0;
                            const basis = ref?.commissionBasis === 'REVENUE' ? 'REVENUE' : 'PAID';
                            const commissionBase = basis === 'REVENUE' ? exactSales : exactPayments;
                            const estimatedComm = ref ? Math.round((commissionBase * effectiveRate) / 100) : 0;
                            const refTypeLabel =
                                ref?.type === 'ACQUAINTANCE'
                                    ? 'Người quen'
                                    : ref?.type === 'PARTNER'
                                      ? 'Đối tác'
                                      : ref?.type === 'STAFF'
                                        ? 'Nội bộ'
                                        : 'CTV';

                            return (
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-2.5 flex flex-col justify-between">
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Users size={14} className="text-violet-600 shrink-0" />
                                                <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">
                                                    Phân Loại &amp; Nguồn CTV
                                                </h3>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setTaxLookupMessage(null);
                                                    setActiveEditTab('general');
                                                    setEditFormData({
                                                        code: customer?.code || '',
                                                        name: customer?.name || '',
                                                        shortName: customer?.shortName || '',
                                                        internationalName: customer?.internationalName || '',
                                                        email: customer?.email || '',
                                                        phone: customer?.phone || '',
                                                        address: customer?.address || '',
                                                        billingAddress: customer?.billingAddress || '',
                                                        shippingAddress: customer?.shippingAddress || '',
                                                        taxCode: customer?.taxCode || '',
                                                        taxStatus: customer?.taxStatus || '',
                                                        contactName: customer?.contactName || '',
                                                        website: customer?.website || '',
                                                        businessType: customer?.businessType || '',
                                                        bankAccount: customer?.bankAccount || '',
                                                        bankName: customer?.bankName || '',
                                                        bankBranch: customer?.bankBranch || '',
                                                        paymentTerms: customer?.paymentTerms || '',
                                                        creditLimit: customer?.creditLimit || 0,
                                                        internalNotes: customer?.internalNotes || '',
                                                        groupId: customer?.groupId || '',
                                                        referrerId: customer?.referrerId || '',
                                                        referralCommissionRate:
                                                            customer?.referralCommissionRate !== null && customer?.referralCommissionRate !== undefined
                                                                ? String(customer.referralCommissionRate)
                                                                : '',
                                                        referralNote: customer?.referralNote || ''
                                                    });
                                                    setIsEditModalOpen(true);
                                                }}
                                                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline shrink-0 cursor-pointer"
                                                title="Thiết lập hoặc thay đổi Nhóm KH & Người giới thiệu"
                                            >
                                                {customer.group || ref ? 'Thay đổi' : '+ Gán'}
                                            </button>
                                        </div>

                                        <div className="space-y-2 text-xs">
                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-slate-500 shrink-0">Nhóm KH</span>
                                                {customer.group ? (
                                                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 px-2 py-0.5 rounded-full bg-white border border-slate-200 shadow-2xs max-w-[170px]">
                                                        <span
                                                            className="w-2 h-2 rounded-full shrink-0"
                                                            style={{ backgroundColor: customer.group.color || '#059669' }}
                                                        />
                                                        <span className="truncate text-[11px]">{customer.group.name}</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400 italic text-right">Chưa phân nhóm</span>
                                                )}
                                            </div>

                                            <div className="flex items-start justify-between gap-3">
                                                <span className="text-slate-500 shrink-0">Người giới thiệu</span>
                                                {ref ? (
                                                    <div className="text-right min-w-0">
                                                        <div className="font-semibold text-slate-800 inline-flex items-center gap-1 flex-wrap justify-end">
                                                            <span className="truncate max-w-[130px]">{ref.name}</span>
                                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                                                                {refTypeLabel}
                                                            </span>
                                                        </div>
                                                        {ref.phone && (
                                                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">{ref.phone}</div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 italic text-right">Khách trực tiếp</span>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-slate-500 shrink-0">Mức hoa hồng</span>
                                                {ref ? (
                                                    <div className="flex items-center gap-1 justify-end">
                                                        <span className="font-mono font-bold text-indigo-700">{effectiveRate}%</span>
                                                        <span className="text-[11px] text-slate-500">
                                                            • {basis === 'REVENUE' ? 'Doanh số' : 'Thực thu'}
                                                        </span>
                                                        {isCustomRate && (
                                                            <span className="text-[9px] font-bold px-1 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                                                Riêng
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 italic text-right">Không áp dụng</span>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between gap-3">
                                                <span className="text-slate-500 shrink-0">HH tạm tính</span>
                                                {ref ? (
                                                    <span
                                                        className="font-mono font-bold text-amber-600 text-right"
                                                        title={`Tính theo ${basis === 'REVENUE' ? 'Doanh số HĐ' : 'Thực thu'} (${formatMoney(commissionBase)}) × ${effectiveRate}%`}
                                                    >
                                                        {formatMoney(estimatedComm)}
                                                    </span>
                                                ) : (
                                                    <span className="font-mono text-slate-400 text-right">0 ₫</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {customer.referralNote && (
                                        <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-500 italic line-clamp-2" title={customer.referralNote}>
                                            Ghi chú GT: {customer.referralNote}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>

                    {/* Optional Internal Notes Bar */}
                    {customer.internalNotes && (
                        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900">
                            <StickyNote size={15} className="text-amber-600 shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                                <span className="font-bold mr-1.5">Ghi chú nội bộ:</span>
                                <span className="whitespace-pre-wrap break-words">{customer.internalNotes}</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Unallocated Sales Payments Notification Banner */}
            {unallocatedPayments.length > 0 && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-50/90 via-teal-50/80 to-emerald-50/90 border border-emerald-200/90 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5 sm:mt-0">
                            <HandCoins size={18} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs sm:text-sm font-bold text-slate-900">
                                    Khách hàng có {unallocatedPayments.length} Phiếu Thu còn tiền chưa phân bổ hết
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono">
                                    Tổng dư: {formatMoney(totalUnallocatedFunds)}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 m-0 mt-0.5">
                                Các khoản thu này có thể tiếp tục phân bổ cấn trừ cho các hóa đơn hiện tại hoặc các hóa đơn phát sinh trong tương lai.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab('salesPayments')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                        <span>Xem & Phân Bổ Ngay</span>
                        <ArrowLeft className="rotate-180" size={13} />
                    </button>
                </div>
            )}

            {/* Navigation Menu (Balanced 2-Tier Full-Width Layout) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Tier 1: Category Groups (3 equal-width balanced tabs) */}
                <div className="bg-slate-50/70 border-b border-slate-200/80 p-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {menuGroups.map((group) => {
                        const isGroupActive = activeGroup.id === group.id;
                        const GroupIcon = group.icon;
                        const groupTotal = group.items.reduce((sum, item) => sum + (typeof item.count === 'number' ? item.count : 0), 0);
                        return (
                            <button
                                key={group.id}
                                type="button"
                                onClick={() => handleSelectGroup(group)}
                                className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs transition-all cursor-pointer outline-none ${
                                    isGroupActive
                                        ? 'bg-white border-emerald-500/50 text-emerald-800 font-bold shadow-2xs ring-1 ring-emerald-500/15'
                                        : 'bg-transparent border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70 font-semibold'
                                }`}
                            >
                                <span className="flex items-center gap-2 min-w-0 truncate">
                                    <GroupIcon size={15} className={`shrink-0 ${isGroupActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                                    <span className="truncate">{group.label}</span>
                                    {group.id === 'sales' && totalUnallocatedFunds > 0 && (
                                        <span className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse shrink-0">
                                            ⚡ Còn dư
                                        </span>
                                    )}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold min-w-[24px] text-center shrink-0 ${
                                    isGroupActive
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : groupTotal > 0
                                            ? 'bg-slate-200/80 text-slate-700'
                                            : 'bg-slate-200/50 text-slate-400'
                                }`}>
                                    {groupTotal}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Tier 2: Sub-tabs of the active group (evenly distributed full-width grid) */}
                <div className={`p-2 bg-white grid grid-cols-2 sm:grid-cols-3 ${activeGroup.gridClass} gap-2`}>
                    {activeGroup.items.map((tab) => {
                        const isActive = activeTab === tab.id;
                        const Icon = tab.icon;
                        const hasItems = typeof tab.count === 'number' && tab.count > 0;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => handleSelectTab(activeGroup.id, tab.id)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-all outline-none cursor-pointer min-w-0 ${
                                    isActive
                                        ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 font-bold shadow-2xs'
                                        : 'border-slate-200/80 bg-slate-50/40 text-slate-600 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300 font-medium'
                                }`}
                            >
                                <span className="flex items-center gap-2 min-w-0 flex-1">
                                    <Icon size={15} className={`shrink-0 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                                    <span className="truncate">{tab.name}</span>
                                    {tab.id === 'salesPayments' && totalUnallocatedFunds > 0 && (
                                        <span className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse shrink-0" title={`Còn ${formatMoney(totalUnallocatedFunds)} chưa phân bổ`}>
                                            ⚡
                                        </span>
                                    )}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold min-w-[22px] text-center shrink-0 ${
                                    isActive
                                        ? 'bg-emerald-200/80 text-emerald-900'
                                        : hasItems
                                            ? 'bg-slate-200/80 text-slate-700'
                                            : 'bg-slate-100 text-slate-400'
                                }`}>
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Responsive Grid: Sub Layout */}
            <div className="flex flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
                {/* Column: Content Area */}
                <div className="flex flex-col min-w-0 w-full">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-5">
                        <div>
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight m-0">
                                {tabs.find(t => t.id === activeTab)?.name}
                            </h3>
                            <p className="text-xs text-slate-500 m-0 mt-0.5">{activeTab === 'statement' ? 'Bảng đối chiếu công nợ chi tiết, hóa đơn bán hàng và phiếu thu theo kỳ.' : 'Danh sách dữ liệu và các chứng từ liên quan.'}</p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            {/* Contextual Quick Actions */}
                            {activeTab === 'quotes' && (
                                <Link href={`/quotes/new?customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Báo Giá</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'contracts' && (
                                <Link href={`/contracts/new?customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Soạn Hợp Đồng</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'appendices' && (
                                <Link href="/contract-appendices/new">
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Thêm Phụ Lục</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'dispatches' && (
                                <Link href={`/dispatches/new?customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Soạn Công Văn</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'handovers' && (
                                <Link href={`/handovers/new?customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Bàn Giao</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'payments' && (
                                <Link href={`/payment-requests/new?customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Đề Nghị TT</span>
                                    </button>
                                </Link>
                            )}
                            {/* New action buttons for sales tabs */}
                            {activeTab === 'salesEstimates' && (
                                <Link href={`/sales/estimates?action=new&customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Báo Giá</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'leads' && (
                                <Link href={`/sales/leads?action=new&customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Cơ Hội Mới</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'salesOrders' && (
                                <Link href={`/sales/orders?action=new&customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Đơn Đặt Hàng</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'salesInvoices' && (
                                <Link href={`/sales/invoices?action=new&customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo HĐ Bán & Nợ</span>
                                    </button>
                                </Link>
                            )}
                            {activeTab === 'salesPayments' && (
                                <Link href={`/sales/payments?action=new&customerId=${customer.id}`}>
                                    <button type="button" className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer whitespace-nowrap">
                                        <Plus size={14} strokeWidth={2.5} /> <span>Tạo Thu Tiền</span>
                                    </button>
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Content Logic */}
                    {activeTab === 'managers' ? (
                        <CustomerManagersPanel
                            customerId={customer.id}
                            managers={customer.managers || []}
                            users={users}
                            currentUserRole={currentUserRole}
                        />
                    ) : activeTab === 'portalSupport' ? (
                        <CustomerPortalSupportPanel
                            customerId={customer.id}
                            customerEmail={customer.email}
                            notes={portalSupportNotes}
                            ccManagerEmails={ccManagerEmails}
                        />
                    ) : activeTab === 'documents' ? (
                        <CustomerNotesPanel
                            customerId={customer.id}
                            notes={regularNotes}
                            currentUserId={currentUserId}
                            currentUserRole={currentUserRole}
                        />
                    ) : activeTab === 'contacts' ? (
                        <CustomerContactsPanel
                                            customerId={customer.id}
                            contacts={customer.contacts || []}
                        />
                    ) : activeTab === 'statement' ? (
                        <Card style={{ padding: '0', background: 'transparent', border: 'none', boxShadow: 'none' }}>
                            <CustomerStatementPanel customerId={customer.id} customerName={customer.name} />
                        </Card>
                    ) : activeTab === 'emailLogs' ? (
                        <EmailLogTable emailLogs={customer.emailLogs || []} />
                    ) : activeTab === 'callLogs' ? (
                        <CustomerCallLogsPanel logs={customer.callLogs || []} />
                    ) : (
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                            <div className="p-3.5 border-b border-slate-100 bg-slate-50/40">
                                <div className="relative">
                                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        placeholder="Tìm kiếm theo mã, tiêu đề, trạng thái hoặc thẻ..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 bg-white rounded-xl border border-slate-200/90 outline-none text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all shadow-2xs"
                                    />
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <Table>
                                    <thead className="whitespace-nowrap bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                        {activeTab === 'salesPayments' ? (
                                            <tr>
                                                <th className="py-3 px-4 font-bold">Mã Phiếu Thu</th>
                                                <th className="py-3 px-4 font-bold">Tổng Thu</th>
                                                <th className="py-3 px-4 font-bold">Đã Cấn Trừ HĐ</th>
                                                <th className="py-3 px-4 font-bold">Trạng Thái Phân Bổ</th>
                                                <th className="py-3 px-4 font-bold">Ngày Thu</th>
                                                <th className="py-3 px-4 font-bold">Trạng Thái</th>
                                                <th className="py-3 px-4 font-bold text-right" style={{ minWidth: '130px' }}>Thao tác</th>
                                            </tr>
                                        ) : (
                                            <tr>
                                                <th className="py-3 px-4 font-bold">Mã HS</th>
                                                <th className="py-3 px-4 font-bold">Tiêu đề</th>
                                                {activeTab === 'salesInvoices' && <th className="py-3 px-4 font-bold">Thẻ Quản Lý</th>}
                                                <th className="py-3 px-4 font-bold">Trạng thái</th>
                                                <th className="py-3 px-4 font-bold">Ngày tạo</th>
                                                <th className="py-3 px-4 font-bold text-right" style={{ width: '100px' }}>Thao tác</th>
                                            </tr>
                                        )}
                                    </thead>
                                    <tbody>
                                        {(() => {
                                            if (filteredCurrentList.length === 0) {
                                                return (
                                                    <tr>
                                                        <td colSpan={activeTab === 'salesPayments' ? 7 : (activeTab === 'salesInvoices' ? 6 : 5)} style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                                                                <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--background)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                                                                    {React.createElement(tabs.find(t => t.id === activeTab)?.icon || FileText, { size: 24 })}
                                                                </div>
                                                                <p style={{ margin: 0, fontSize: '0.9375rem' }}>Không tìm thấy {tabs.find(t => t.id === activeTab)?.name.toLowerCase()} nào.</p>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            }

                                            if (activeTab === 'salesPayments') {
                                                return paginatedDocs.map((doc: any) => (
                                                    <SalesPaymentRow key={doc.id} doc={doc} onQuickView={(d: any) => setQuickViewPayment({ ...d, customer })} />
                                                ));
                                            }

                                            return paginatedDocs.map((doc: any) => {
                                                if (activeTab.startsWith('sales')) {
                                                    const typeMap: any = {
                                                        salesEstimates: 'sales/estimates',
                                                        salesOrders: 'sales/orders',
                                                        salesInvoices: 'sales/invoices',
                                                        salesPayments: 'sales/payments'
                                                    };
                                                    const quickViewMap: any = {
                                                        salesEstimates: (d: any) => setQuickViewEstimate({ ...d, customer }),
                                                        salesOrders: (d: any) => setQuickViewOrder({ ...d, customer }),
                                                        salesInvoices: (d: any) => setQuickViewInvoice({ ...d, customer }),
                                                    };
                                                    return <SalesDocumentRow key={doc.id} doc={doc} type={typeMap[activeTab]} getStatusColor={getStatusColor} onQuickView={quickViewMap[activeTab]} />;
                                                }
                                                const typeMap: any = {
                                                    quotes: 'quotes',
                                                    contracts: 'contracts',
                                                    appendices: 'contract-appendices',
                                                    dispatches: 'dispatches',
                                                    handovers: 'handovers',
                                                    payments: 'payment-requests',
                                                    leads: 'sales/leads'
                                                };
                                                return <DocumentRow key={doc.id} doc={doc} type={typeMap[activeTab]} getStatusColor={getStatusColor} />;
                                            });
                                        })()}
                                    </tbody>
                                </Table>
                            </div>
                            <Pagination {...docsPaginationProps} pageSizeOptions={[15, 20, 50, 100]} />
                        </div>
                    )}
                </div>

                {/* Column 3: TaskPanel & Timeline */}
                <div className="w-full lg:col-span-2 xl:col-span-1" style={{ position: 'sticky', top: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <TaskPanel initialTasks={tasks} users={users} entityType="CUSTOMER" entityId={customer.id} />
                    <CustomerHistoryTimeline logs={customer.activityLogs || []} />
                </div>

            </div>

            <SendEmailModal
                isOpen={isEmailModalOpen}
                onClose={() => setIsEmailModalOpen(false)}
                templates={emailTemplates}
                moduleType="DEBT_CONFIRMATION"
                variablesData={{
                    customerName: customer.name,
                    customerEmail: customer.email || '',
                    totalDebt: formatMoney(computedDebt),
                }}
                onSend={async (emailData) => {
                    const res = await sendDebtConfirmationEmail(customer.id, emailData.to, emailData.subject, emailData.htmlBody);
                    if (res?.success) toast.success("Đã gửi email công nợ thành công!");
                    else toast.error("Lỗi khi gửi email: " + res?.error);
                }}
            />

            {/* Password Modal */}
            <Modal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
                title="Tài khoản Customer Portal"
                maxWidth="max-w-md"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <Button type="button" variant="secondary" onClick={() => setIsPasswordModalOpen(false)}>Hủy</Button>
                        <Button
                            type="button"
                            disabled={!newPassword || isUpdatingPassword || !customer.email}
                            onClick={async () => {
                                setIsUpdatingPassword(true);
                                const res = await updateCustomerPassword(customer.id, newPassword);
                                setIsUpdatingPassword(false);
                                if (res?.success) {
                                    toast.success("Đã cấp mật khẩu tài khoản thành công!");
                                    setNewPassword('');
                                    setIsPasswordModalOpen(false);
                                } else {
                                    toast.error("Lỗi: " + res?.error);
                                }
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            {isUpdatingPassword ? 'Đang lưu...' : 'Xác nhận tạo khẩu'}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-4">
                    <p className="text-sm text-slate-600 m-0">
                        Khách hàng sẽ sử dụng <strong>{customer.email || 'Email (chưa cấu hình)'}</strong> để đăng nhập.
                        <br />Link đăng nhập: <span className="font-semibold text-indigo-600">/portal/login</span>
                    </p>
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Mật khẩu mới</label>
                        <input
                            type="text"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Nhập mật khẩu cho khách hàng..."
                            className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>
            </Modal>

            {/* Edit Customer Modal */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                title={
                    <div>
                        <span>Cập Nhật Hồ Sơ Khách Hàng</span>
                        <p className="text-[11px] font-normal text-slate-500 mt-0.5 m-0">
                            Tra cứu tự động qua MST hoặc chỉnh sửa các trường chi tiết
                        </p>
                    </div>
                }
                maxWidth="850px"
                footer={
                    <div className="flex justify-end gap-2.5">
                        <Button variant="secondary" onClick={() => setIsEditModalOpen(false)} disabled={isSubmittingEdit}>
                            Hủy
                        </Button>
                        <Button
                            type="submit"
                            form="customerEditForm"
                            disabled={isSubmittingEdit}
                            className="bg-primary text-white hover:bg-primary-hover"
                        >
                            {isSubmittingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                        </Button>
                    </div>
                }
            >
                        {/* Tax Lookup Quick Bar */}
                        <div className="bg-indigo-50/70 border-b border-indigo-100 p-4 sm:px-6 -mx-4 -mt-4 sm:-mx-5 sm:-mt-5 mb-4">
                            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                                <div className="flex-1 flex items-center bg-white rounded-lg border border-indigo-200 px-3 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400">
                                    <Sparkles className="text-indigo-500 mr-2 shrink-0" size={18} />
                                    <input
                                        type="text"
                                        placeholder="Nhập Mã số thuế để tự động tra cứu..."
                                        value={editFormData.taxCode || ''}
                                        onChange={e => setEditFormData({ ...editFormData, taxCode: e.target.value })}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleTaxLookup(); } }}
                                        className="w-full bg-transparent border-none outline-none text-sm font-medium text-slate-800 placeholder-slate-400"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleTaxLookup}
                                    disabled={isLookingUpTax || !editFormData.taxCode?.trim()}
                                    className="btn bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 shadow-sm shrink-0 transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isLookingUpTax ? (
                                        <>
                                            <Loader2 className="animate-spin" size={16} />
                                            <span>Đang tra cứu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Search size={16} />
                                            <span>Tra cứu</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            {taxLookupMessage && (
                                <div className={`mt-2.5 p-2.5 rounded-lg text-xs font-medium flex items-center gap-2 ${
                                    taxLookupMessage.type === 'success' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'
                                }`}>
                                    {taxLookupMessage.type === 'success' ? <CheckCircle2 size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                                    <span>{taxLookupMessage.text}</span>
                                </div>
                            )}

                            {duplicateWarnings.length > 0 && (
                                <div className="mt-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col gap-1.5 shadow-2xs animate-pulse">
                                    <div className="font-bold flex items-center gap-1.5 text-rose-900">
                                        <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                        <span>PHÁT HIỆN TRÙNG LẶP DỮ LIỆU ({duplicateWarnings.length})</span>
                                    </div>
                                    {duplicateWarnings.map((w, idx) => (
                                        <div key={idx} className="text-rose-700 font-medium pl-5">
                                            • {w.message}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Tabs Header */}
                        <div className="flex border-b border-gray-200 px-6 bg-slate-50 gap-2 overflow-x-auto hide-scrollbar">
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('general')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'general' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <Building2 size={16} /> Thông Tin Chung & Thuế
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('contact')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'contact' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <Phone size={16} /> Liên Hệ & Địa Chỉ
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('financial')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'financial' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <CreditCard size={16} /> Tài Chính & Ngân Hàng
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveEditTab('notes')}
                                className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                                    activeEditTab === 'notes' ? 'border-indigo-600 text-indigo-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                <FileText size={16} /> Ghi Chú
                            </button>
                        </div>

                        {/* Form Body */}
                        <form id="customerEditForm" onSubmit={handleEditSubmit} style={{ padding: '1.5rem', overflowY: 'auto', maxHeight: 'calc(92vh - 240px)' }}>
                            {activeEditTab === 'general' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Mã Khách Hàng
                                                {duplicateWarnings.some(w => w.field === 'code') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={editFormData.code || ''}
                                                onChange={e => setEditFormData({ ...editFormData, code: e.target.value })}
                                                placeholder="KH-xxxx"
                                                className={`input w-full font-mono text-sm ${duplicateWarnings.some(w => w.field === 'code') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Mã Số Thuế
                                                {duplicateWarnings.some(w => w.field === 'taxCode') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={editFormData.taxCode || ''}
                                                onChange={e => setEditFormData({ ...editFormData, taxCode: e.target.value })}
                                                placeholder="0101248141"
                                                className={`input w-full font-mono text-sm ${duplicateWarnings.some(w => w.field === 'taxCode') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Trạng Thái MST</label>
                                            <input
                                                type="text"
                                                value={editFormData.taxStatus || ''}
                                                onChange={e => setEditFormData({ ...editFormData, taxStatus: e.target.value })}
                                                placeholder="NNT đang hoạt động"
                                                className="input w-full text-sm bg-gray-50"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                            Tên Khách Hàng / Công Ty <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={editFormData.name || ''}
                                            onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                                            placeholder="Tên đầy đủ theo đăng ký..."
                                            className="input w-full font-medium"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Tên Viết Tắt / Giao Dịch</label>
                                            <input
                                                type="text"
                                                value={editFormData.shortName || ''}
                                                onChange={e => setEditFormData({ ...editFormData, shortName: e.target.value })}
                                                placeholder="Tên viết tắt..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Tên Quốc Tế</label>
                                            <input
                                                type="text"
                                                value={editFormData.internationalName || ''}
                                                onChange={e => setEditFormData({ ...editFormData, internationalName: e.target.value })}
                                                placeholder="Tên tiếng Anh..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Ngành Nghề / Lĩnh Vực</label>
                                        <input
                                            type="text"
                                            value={editFormData.businessType || ''}
                                            onChange={e => setEditFormData({ ...editFormData, businessType: e.target.value })}
                                            placeholder="Lĩnh vực hoạt động..."
                                            className="input w-full text-sm"
                                        />
                                    </div>

                                    {/* Nhóm KH & Người Giới Thiệu / CTV */}
                                    <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
                                        <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                                            <HandCoins size={14} className="text-indigo-600" />
                                            <span>Phân Loại Nhóm &amp; Người Giới Thiệu / CTV</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Nhóm Khách Hàng</label>
                                                <select
                                                    value={editFormData.groupId || ''}
                                                    onChange={e => setEditFormData({ ...editFormData, groupId: e.target.value })}
                                                    className="input w-full text-sm bg-white"
                                                >
                                                    <option value="">-- Chưa phân nhóm --</option>
                                                    {customerGroups.map(g => (
                                                        <option key={g.id} value={g.id}>
                                                            {g.name} {g.code ? `(${g.code})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-700 mb-1">Người Giới Thiệu / CTV</label>
                                                <select
                                                    value={editFormData.referrerId || ''}
                                                    onChange={e => setEditFormData({ ...editFormData, referrerId: e.target.value })}
                                                    className="input w-full text-sm bg-white"
                                                >
                                                    <option value="">-- Khách trực tiếp --</option>
                                                    {customerReferrers.map(r => (
                                                        <option key={r.id} value={r.id}>
                                                            {r.name} (HH {r.commissionRate}%)
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                        {editFormData.referrerId && (
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-700 mb-1">% Hoa hồng riêng</label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={100}
                                                        step={0.5}
                                                        value={editFormData.referralCommissionRate ?? ''}
                                                        onChange={e => setEditFormData({ ...editFormData, referralCommissionRate: e.target.value })}
                                                        placeholder={`Mặc định: ${customerReferrers.find(r => r.id === editFormData.referrerId)?.commissionRate ?? 0}%`}
                                                        className="input w-full text-sm font-mono bg-white"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Ghi chú nguồn giới thiệu</label>
                                                    <input
                                                        type="text"
                                                        value={editFormData.referralNote || ''}
                                                        onChange={e => setEditFormData({ ...editFormData, referralNote: e.target.value })}
                                                        placeholder="Thỏa thuận hoa hồng / dự án giới thiệu..."
                                                        className="input w-full text-sm bg-white"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'contact' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Người Đại Diện / Liên Hệ</label>
                                            <input
                                                type="text"
                                                value={editFormData.contactName || ''}
                                                onChange={e => setEditFormData({ ...editFormData, contactName: e.target.value })}
                                                placeholder="Họ tên người liên hệ"
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Số Điện Thoại
                                                {duplicateWarnings.some(w => w.field === 'phone') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="text"
                                                value={editFormData.phone || ''}
                                                onChange={e => setEditFormData({ ...editFormData, phone: e.target.value })}
                                                placeholder="0987xxxxxx"
                                                className={`input w-full text-sm ${duplicateWarnings.some(w => w.field === 'phone') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">
                                                Email
                                                {duplicateWarnings.some(w => w.field === 'email') && <span className="text-rose-600 ml-1 font-bold lowercase">(trùng)</span>}
                                            </label>
                                            <input
                                                type="email"
                                                value={editFormData.email || ''}
                                                onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                                                placeholder="email@company.com"
                                                className={`input w-full text-sm ${duplicateWarnings.some(w => w.field === 'email') ? 'border-rose-400 bg-rose-50/30' : ''}`}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Website</label>
                                            <input
                                                type="text"
                                                value={editFormData.website || ''}
                                                onChange={e => setEditFormData({ ...editFormData, website: e.target.value })}
                                                placeholder="https://..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Trụ Sở</label>
                                        <input
                                            type="text"
                                            value={editFormData.address || ''}
                                            onChange={e => setEditFormData({ ...editFormData, address: e.target.value })}
                                            placeholder="Địa chỉ trụ sở..."
                                            className="input w-full text-sm"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Xuất Hóa Đơn</label>
                                            <input
                                                type="text"
                                                value={editFormData.billingAddress || ''}
                                                onChange={e => setEditFormData({ ...editFormData, billingAddress: e.target.value })}
                                                placeholder="Địa chỉ hóa đơn VAT..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Địa Chỉ Giao Nhận Hàng</label>
                                            <input
                                                type="text"
                                                value={editFormData.shippingAddress || ''}
                                                onChange={e => setEditFormData({ ...editFormData, shippingAddress: e.target.value })}
                                                placeholder="Địa chỉ kho / giao hàng..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'financial' && (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Tên Ngân Hàng</label>
                                            <input
                                                type="text"
                                                value={editFormData.bankName || ''}
                                                onChange={e => setEditFormData({ ...editFormData, bankName: e.target.value })}
                                                placeholder="Tên ngân hàng..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Số Tài Khoản</label>
                                            <input
                                                type="text"
                                                value={editFormData.bankAccount || ''}
                                                onChange={e => setEditFormData({ ...editFormData, bankAccount: e.target.value })}
                                                placeholder="Số tài khoản..."
                                                className="input w-full font-mono text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Chi Nhánh Ngân Hàng</label>
                                        <input
                                            type="text"
                                            value={editFormData.bankBranch || ''}
                                            onChange={e => setEditFormData({ ...editFormData, bankBranch: e.target.value })}
                                            placeholder="Chi nhánh..."
                                            className="input w-full text-sm"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Điều Khoản Thanh Toán</label>
                                            <input
                                                type="text"
                                                value={editFormData.paymentTerms || ''}
                                                onChange={e => setEditFormData({ ...editFormData, paymentTerms: e.target.value })}
                                                placeholder="Thanh toán ngay, gối đầu..."
                                                className="input w-full text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Hạn Mức Công Nợ (VNĐ)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1000"
                                                value={editFormData.creditLimit || ''}
                                                onChange={e => setEditFormData({ ...editFormData, creditLimit: parseFloat(e.target.value) || 0 })}
                                                placeholder="0"
                                                className="input w-full font-mono text-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeEditTab === 'notes' && (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1">Ghi Chú Nội Bộ</label>
                                        <textarea
                                            rows={5}
                                            value={editFormData.internalNotes || ''}
                                            onChange={e => setEditFormData({ ...editFormData, internalNotes: e.target.value })}
                                            placeholder="Ghi chú nội bộ..."
                                            className="input w-full text-sm"
                                            style={{ resize: 'vertical' }}
                                        />
                                    </div>
                                </div>
                            )}
                        </form>
            </Modal>

            <SalesEstimateQuickViewDrawer
                isOpen={!!quickViewEstimate}
                onClose={() => setQuickViewEstimate(null)}
                estimate={quickViewEstimate}
                onStatusChange={async (id, newStatus) => {
                    const res = await updateSalesEstimateStatus(id, newStatus);
                    if (res.success) {
                        setQuickViewEstimate((prev: any) => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
                        toast.success('Đã cập nhật trạng thái báo giá!');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể cập nhật trạng thái báo giá');
                    }
                }}
                onEdit={(est) => router.push(`/sales/estimates?edit=${est.id}`)}
                onCopy={(est) => router.push(`/sales/estimates?copy=${est.id}`)}
                onConvertToOrder={async (id) => {
                    const ok = await confirmModal('Chuyển báo giá này thành Đơn Đặt Hàng (SO)?');
                    if (!ok) return;
                    const res = await convertEstimateToOrder(id);
                    if (res.success) {
                        toast.success('Đã chuyển thành Đơn Đặt Hàng (SO) thành công!');
                        setActiveTab('salesOrders');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể chuyển thành đơn hàng');
                    }
                }}
                onConvertToInvoice={async (id) => {
                    const ok = await confirmModal('Chuyển báo giá này thành Hóa Đơn Bán Hàng (SI)?');
                    if (!ok) return;
                    const res = await convertEstimateToInvoice(id);
                    if (res.success) {
                        toast.success('Đã chuyển thành Hóa Đơn (SI) thành công!');
                        setActiveTab('salesInvoices');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể chuyển thành hóa đơn');
                    }
                }}
            />
            <SalesOrderQuickViewDrawer
                isOpen={!!quickViewOrder}
                onClose={() => setQuickViewOrder(null)}
                order={quickViewOrder}
                onStatusChange={async (id, newStatus) => {
                    const res = await updateSalesOrderStatus(id, newStatus);
                    if (res.success) {
                        setQuickViewOrder((prev: any) => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
                        toast.success('Đã cập nhật trạng thái đơn hàng!');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể cập nhật trạng thái đơn hàng');
                    }
                }}
                onEdit={(ord) => router.push(`/sales/orders?edit=${ord.id}`)}
            />
            <SalesInvoiceQuickViewDrawer
                isOpen={!!quickViewInvoice}
                onClose={() => setQuickViewInvoice(null)}
                invoice={quickViewInvoice}
                users={users}
                onStatusChange={async (id, newStatus) => {
                    const res = await updateSalesInvoiceStatus(id, newStatus);
                    if (res.success) {
                        setQuickViewInvoice((prev: any) => prev && prev.id === id ? { ...prev, status: newStatus } : prev);
                        toast.success('Đã cập nhật trạng thái hóa đơn!');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể cập nhật trạng thái hóa đơn');
                    }
                }}
                onApprove={async (id) => {
                    const ok = await confirmModal('Duyệt & Xuất Kho hóa đơn này? Hệ thống sẽ ghi nhận công nợ và xuất kho theo cấu hình.');
                    if (!ok) return;
                    const res = await approveSalesInvoice(id, currentUserId);
                    if (res.success) {
                        toast.success('Đã duyệt và xuất kho hóa đơn thành công!');
                        router.refresh();
                    } else {
                        toast.error(res.error || 'Không thể duyệt hóa đơn');
                    }
                }}
                onInvoiceUpdated={(updatedInv) => {
                    setQuickViewInvoice((prev: any) => prev && prev.id === updatedInv.id ? { ...prev, ...updatedInv } : prev);
                    router.refresh();
                }}
                onEdit={(inv) => router.push(`/sales/invoices?edit=${inv.id}`)}
                onCopy={(inv) => router.push(`/sales/invoices?copy=${inv.id}`)}
            />
            <PaymentQuickViewDrawer
                isOpen={!!quickViewPayment}
                onClose={() => setQuickViewPayment(null)}
                payment={quickViewPayment}
                mode="RECEIPT"
            />
        </div >
    );
}

function DocumentRow({ doc, type }: { doc: any, type: string, getStatusColor?: any }) {
    return (
        <tr className="hover:bg-slate-50/70 transition-colors">
            <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                <Link href={`/${type}/${doc.id}`} className="hover:text-emerald-600 hover:underline font-mono" style={{ color: 'inherit', textDecoration: 'none' }}>
                    #{doc.code || doc.id.slice(-6).toUpperCase()}
                </Link>
            </td>
            <td style={{ fontWeight: 500, color: '#0f172a' }}>
                <Link href={`/${type}/${doc.id}`} className="hover:text-emerald-600 hover:underline" style={{ color: 'inherit', textDecoration: 'none' }}>
                    {doc.title || doc.name}
                </Link>
            </td>
            <td>
                <StatusBadge status={doc.status} />
            </td>
            <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }} suppressHydrationWarning>{formatDate(new Date(doc.createdAt))}</td>
            <td>
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                    <Link href={`/${type}/${doc.id}`} className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-600 transition-all flex items-center justify-center border border-slate-200" title="Xem chi tiết & In">
                        <Eye size={15} />
                    </Link>
                </div>
            </td>
        </tr>
    );
}

export function SalesDocumentRow({ doc, type, onQuickView }: { doc: any, type: string, getStatusColor?: any, onQuickView?: (doc: any) => void }) {
    return (
        <tr className="hover:bg-slate-50/70 transition-colors">
            <td style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                {onQuickView ? (
                    <button type="button" onClick={() => onQuickView(doc)} className="hover:text-emerald-600 hover:underline font-mono cursor-pointer text-left">
                        #{doc.code}
                    </button>
                ) : (
                    <Link href={`/${type}/${doc.id}`} className="hover:text-emerald-600 hover:underline font-mono" style={{ color: 'inherit', textDecoration: 'none' }}>
                        #{doc.code}
                    </Link>
                )}
            </td>
            <td style={{ fontWeight: 500, color: '#0f172a' }}>
                {onQuickView ? (
                    <button type="button" onClick={() => onQuickView(doc)} className="hover:text-emerald-600 hover:underline block cursor-pointer text-left">
                        {doc.notes || 'Hồ sơ Bán Hàng'} - Trị giá: <span className="font-semibold">{formatMoney(doc.totalAmount || doc.amount || 0)}</span>
                    </button>
                ) : (
                    <Link href={`/${type}/${doc.id}`} className="hover:text-emerald-600 hover:underline block" style={{ color: 'inherit', textDecoration: 'none' }}>
                        {doc.notes || 'Hồ sơ Bán Hàng'} - Trị giá: <span className="font-semibold">{formatMoney(doc.totalAmount || doc.amount || 0)}</span>
                    </Link>
                )}
                {type !== 'sales/invoices' && doc.tags && (
                    <div style={{ marginTop: '0.375rem' }}>
                        <TagDisplay tagsString={doc.tags} />
                    </div>
                )}
            </td>
            {type === 'sales/invoices' && (
                <td>
                    <TagDisplay tagsString={doc.tags} />
                </td>
            )}
            <td>
                <StatusBadge status={doc.status} />
            </td>
            <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }} suppressHydrationWarning>{formatDate(new Date(doc.createdAt))}</td>
            <td>
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                    {onQuickView && (
                        <button type="button" onClick={() => onQuickView(doc)} className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-all flex items-center justify-center border border-emerald-200 cursor-pointer" title="Xem nhanh">
                            <Eye size={15} />
                        </button>
                    )}
                    <Link href={`/${type}/${doc.id}`} className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all flex items-center justify-center border border-slate-200" title="Tới phân hệ">
                        <FileText size={15} />
                    </Link>
                </div>
            </td>
        </tr>
    );
}

function SalesPaymentRow({ doc, onQuickView }: { doc: any, onQuickView?: (doc: any) => void }) {
    const isCancelled = doc.status === 'CANCELLED';
    const hasRemaining = !isCancelled && doc.unallocatedAmount > 0.01;

    return (
        <tr className={`hover:bg-slate-50/70 transition-colors ${hasRemaining ? 'bg-emerald-50/20' : ''}`}>
            <td className="py-3 px-4">
                <div className="flex flex-col">
                    {onQuickView ? (
                        <button type="button" onClick={() => onQuickView(doc)} className="hover:text-emerald-600 hover:underline font-mono font-bold text-slate-800 text-xs text-left cursor-pointer">
                            #{doc.code}
                        </button>
                    ) : (
                        <Link href={`/sales/payments/${doc.id}`} className="hover:text-emerald-600 hover:underline font-mono font-bold text-slate-800 text-xs">
                            #{doc.code}
                        </Link>
                    )}
                    <span className="text-[11px] text-slate-500 mt-0.5">
                        {doc.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt'}
                        {doc.reference ? ` • Ref: ${doc.reference}` : ''}
                    </span>
                </div>
            </td>
            <td className="py-3 px-4 font-bold text-slate-900 text-xs font-mono">
                {formatMoney(doc.amount)}
            </td>
            <td className="py-3 px-4 text-xs font-medium text-slate-700">
                <div className="flex flex-col">
                    <span className="font-semibold text-slate-800 font-mono">{formatMoney(doc.allocatedAmount)}</span>
                    <span className="text-[10px] text-slate-500">
                        {doc.allocations?.length ? `Cấn trừ ${doc.allocations.length} hóa đơn` : 'Chưa cấn trừ HĐ nào'}
                    </span>
                </div>
            </td>
            <td className="py-3 px-4">
                {isCancelled ? (
                    <span className="text-[11px] text-slate-400 font-medium italic">Đã hủy phiếu</span>
                ) : hasRemaining ? (
                    <div className="inline-flex flex-col items-start">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-2xs">
                            <HandCoins size={13} className="text-emerald-700 shrink-0" />
                            <span>Còn dư {formatMoney(doc.unallocatedAmount)}</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            Chờ phân bổ cho HĐ
                        </span>
                    </div>
                ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        <Check size={12} className="text-slate-500" />
                        <span>Đã phân bổ đủ 100%</span>
                    </span>
                )}
            </td>
            <td className="py-3 px-4 text-xs text-slate-600" suppressHydrationWarning>
                {formatDate(new Date(doc.date || doc.createdAt))}
            </td>
            <td className="py-3 px-4">
                <StatusBadge status={doc.status} />
            </td>
            <td className="py-3 px-4 text-right">
                <div className="flex items-center justify-end gap-1.5">
                    {hasRemaining && (
                        <Link 
                            href={`/sales/payments/${doc.id}?openAllocate=true`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-semibold shadow-2xs transition-all whitespace-nowrap cursor-pointer"
                            title="Tiếp tục phân bổ số tiền còn lại cho hóa đơn"
                        >
                            <Plus size={13} strokeWidth={2.5} />
                            <span>Phân bổ</span>
                        </Link>
                    )}
                    {onQuickView && (
                        <button
                            type="button"
                            onClick={() => onQuickView(doc)}
                            className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-all flex items-center justify-center border border-emerald-200 cursor-pointer"
                            title="Xem nhanh phiếu thu"
                        >
                            <Eye size={15} />
                        </button>
                    )}
                    <Link 
                        href={`/sales/payments/${doc.id}`} 
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all flex items-center justify-center border border-slate-200" 
                        title="Xem chi tiết phiếu thu"
                    >
                        <FileText size={15} />
                    </Link>
                </div>
            </td>
        </tr>
    );
}
