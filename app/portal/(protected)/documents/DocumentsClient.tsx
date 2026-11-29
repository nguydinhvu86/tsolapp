'use client';

import React, { useState, useMemo } from 'react';
import { Folder, ArrowUpRight } from 'lucide-react';
import PortalQuickDateFilter from '../components/PortalQuickDateFilter';
import PortalExportPdfButton from '../components/PortalExportPdfButton';
import PortalPagination, { usePortalPagination } from '../components/PortalPagination';
import PortalSortableHeader, { SortConfig } from '../components/PortalSortableHeader';

export interface DocumentItem {
    id: string;
    title: string;
    date: string;
    type: 'CONTRACT' | 'APPENDIX' | 'HANDOVER' | 'PAYMENT_REQUEST' | 'DISPATCH';
    typeLabel: string;
    status: string;
    statusLabel: string;
    statusColor: string;
    url: string;
}

interface DocumentsClientProps {
    initialDocuments: DocumentItem[];
    customerName: string;
}

const TYPE_BADGE: Record<DocumentItem['type'], string> = {
    CONTRACT: 'bg-indigo-100 text-indigo-700',
    APPENDIX: 'bg-violet-100 text-violet-700',
    HANDOVER: 'bg-teal-100 text-teal-700',
    PAYMENT_REQUEST: 'bg-amber-100 text-amber-800',
    DISPATCH: 'bg-sky-100 text-sky-700',
};

export default function DocumentsClient({ initialDocuments, customerName }: DocumentsClientProps) {
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [search, setSearch] = useState('');
    const [selectedType, setSelectedType] = useState('ALL');
    const [sort, setSort] = useState<SortConfig>({ key: 'date', direction: 'desc' });

    const handleSort = (key: string) => {
        setSort((prev) =>
            prev.key === key
                ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
                : { key, direction: 'desc' }
        );
    };

    const filteredDocuments = useMemo(() => {
        const list = initialDocuments.filter((doc) => {
            if (selectedType !== 'ALL' && doc.type !== selectedType) return false;
            if (search.trim() && !doc.title.toLowerCase().includes(search.toLowerCase().trim())) return false;
            if (from && doc.date.split('T')[0] < from) return false;
            if (to && doc.date.split('T')[0] > to) return false;
            return true;
        });

        return [...list].sort((a, b) => {
            const dir = sort.direction === 'asc' ? 1 : -1;
            switch (sort.key) {
                case 'title':
                    return a.title.localeCompare(b.title) * dir;
                case 'date':
                    return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;
                default:
                    return 0;
            }
        });
    }, [initialDocuments, selectedType, search, from, to, sort]);

    const pagination = usePortalPagination(filteredDocuments, 15);

    const counts = useMemo(() => {
        return {
            total: initialDocuments.length,
            CONTRACT: initialDocuments.filter((d) => d.type === 'CONTRACT').length,
            APPENDIX: initialDocuments.filter((d) => d.type === 'APPENDIX').length,
            HANDOVER: initialDocuments.filter((d) => d.type === 'HANDOVER').length,
            PAYMENT_REQUEST: initialDocuments.filter((d) => d.type === 'PAYMENT_REQUEST').length,
            DISPATCH: initialDocuments.filter((d) => d.type === 'DISPATCH').length,
        };
    }, [initialDocuments]);

    const handleResetFilter = () => {
        setFrom('');
        setTo('');
        setSearch('');
        setSelectedType('ALL');
        pagination.resetPage();
    };

    return (
        <div className="space-y-6 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-purple-100 text-purple-600 rounded-2xl flex items-center justify-center shadow-sm">
                        <Folder size={22} />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">Kho Tài Liệu Của Tôi</h1>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Lưu trữ đầy đủ Hợp đồng, Phụ lục, Biên bản bàn giao, Đề nghị thanh toán và Công văn.
                        </p>
                    </div>
                </div>

                <PortalExportPdfButton
                    targetId="portal-documents-print"
                    fileName={`Ho_so_tai_lieu_${customerName}`}
                />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 print:hidden">
                {[
                    { id: 'ALL', label: 'Tất cả hồ sơ', count: counts.total, color: 'text-slate-900', active: 'bg-purple-50 border-purple-300 ring-2 ring-purple-400/30' },
                    { id: 'CONTRACT', label: 'Hợp đồng', count: counts.CONTRACT, color: 'text-indigo-600', active: 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-400/30' },
                    { id: 'APPENDIX', label: 'Phụ lục HĐ', count: counts.APPENDIX, color: 'text-violet-600', active: 'bg-violet-50 border-violet-300 ring-2 ring-violet-400/30' },
                    { id: 'HANDOVER', label: 'Bàn giao', count: counts.HANDOVER, color: 'text-teal-600', active: 'bg-teal-50 border-teal-300 ring-2 ring-teal-400/30' },
                    { id: 'PAYMENT_REQUEST', label: 'Đề nghị TT', count: counts.PAYMENT_REQUEST, color: 'text-amber-700', active: 'bg-amber-50 border-amber-300 ring-2 ring-amber-400/30' },
                    { id: 'DISPATCH', label: 'Công văn', count: counts.DISPATCH, color: 'text-sky-600', active: 'bg-sky-50 border-sky-300 ring-2 ring-sky-400/30' },
                ].map((card) => (
                    <div
                        key={card.id}
                        onClick={() => { setSelectedType(selectedType === card.id && card.id !== 'ALL' ? 'ALL' : card.id); pagination.resetPage(); }}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm ${
                            selectedType === card.id ? card.active : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                    >
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 truncate">{card.label}</p>
                        <p className={`text-xl font-black font-mono ${card.color}`}>{card.count}</p>
                    </div>
                ))}
            </div>

            <PortalQuickDateFilter
                from={from}
                to={to}
                search={search}
                onFromChange={(v) => { setFrom(v); pagination.resetPage(); }}
                onToChange={(v) => { setTo(v); pagination.resetPage(); }}
                onSearchChange={(v) => { setSearch(v); pagination.resetPage(); }}
                onReset={handleResetFilter}
                placeholderSearch="Tìm theo tiêu đề hợp đồng, phụ lục, biên bản..."
            />

            <div id="portal-documents-print" className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:border-none print:shadow-none">
                <div className="hidden print:block p-6 border-b border-slate-800 text-center">
                    <h2 className="text-2xl font-black uppercase text-slate-900 mb-1">DANH SÁCH HỒ SƠ TÀI LIỆU KHÁCH HÀNG</h2>
                    <p className="text-base font-bold text-slate-800">Khách hàng: {customerName}</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold print:text-slate-800">
                                <PortalSortableHeader label="Tên Văn Bản / Hồ Sơ" sortKey="title" currentSort={sort} onSort={handleSort} className="px-5 py-3.5" />
                                <th className="px-4 py-3.5 w-40">Phân Loại</th>
                                <PortalSortableHeader label="Ngày Tạo" sortKey="date" currentSort={sort} onSort={handleSort} className="px-4 py-3.5 w-32" />
                                <th className="px-4 py-3.5 text-center w-32">Trạng Thái</th>
                                <th className="px-4 py-3.5 text-right w-28 print:hidden">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {pagination.paginatedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400 italic">
                                        Không tìm thấy tài liệu nào phù hợp.
                                    </td>
                                </tr>
                            ) : (
                                pagination.paginatedItems.map((doc) => (
                                    <tr key={doc.type + '-' + doc.id} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="px-5 py-3.5 font-bold text-slate-800">
                                            <a
                                                href={doc.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="hover:text-indigo-600 inline-flex items-center gap-1 group"
                                            >
                                                <span className="line-clamp-1">{doc.title}</span>
                                                <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 shrink-0 print:hidden" />
                                            </a>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${TYPE_BADGE[doc.type]}`}>
                                                {doc.typeLabel}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 font-medium font-mono text-xs">
                                            {new Date(doc.date).toLocaleDateString('vi-VN')}
                                        </td>
                                        <td className="px-4 py-3.5 text-center">
                                            <span className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${doc.statusColor}`}>
                                                {doc.statusLabel}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-right print:hidden">
                                            <a
                                                href={doc.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
                                            >
                                                Xem PDF &rarr;
                                            </a>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <PortalPagination
                    page={pagination.page}
                    totalPages={pagination.totalPages}
                    pageSize={pagination.pageSize}
                    totalItems={pagination.totalItems}
                    startIndex={pagination.startIndex}
                    endIndex={pagination.endIndex}
                    onPageChange={pagination.setPage}
                    onPageSizeChange={pagination.setPageSize}
                    itemLabel="tài liệu"
                />
            </div>
        </div>
    );
}
