'use client';
import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export interface PaginationProps {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    itemsPerPage: number;
    onItemsPerPageChange: (items: number) => void;
    totalItems: number;
    pageSizeOptions?: number[];
}

export function Pagination({
    currentPage,
    totalPages,
    onPageChange,
    itemsPerPage,
    onItemsPerPageChange,
    totalItems,
    pageSizeOptions = [15, 20, 25, 50, 100]
}: PaginationProps) {
    if (totalItems === 0) return null;

    return (
        <div className="flex flex-col sm:flex-row items-center justify-between border-t border-slate-200/80 px-3 py-2.5 sm:px-6 sm:py-3 bg-slate-50/40 rounded-b-xl gap-2.5 sm:gap-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-y-1.5 text-xs text-slate-500">
                <span className="mr-2 hidden sm:inline font-medium">Hiển thị</span>
                <select
                    className="border border-slate-300 rounded-md text-xs py-1 px-2 focus:ring-1 focus:ring-primary focus:border-primary outline-none text-slate-700 bg-white cursor-pointer font-medium shadow-xs"
                    value={itemsPerPage}
                    onChange={(e) => {
                        const val = parseInt(e.target.value);
                        onItemsPerPageChange(val);
                    }}
                >
                    {pageSizeOptions.map((opt) => (
                        <option key={opt} value={opt}>{opt} dòng</option>
                    ))}
                    <option value={999999}>Tất cả</option>
                </select>
                <span className="ml-2.5 sm:ml-3 font-normal whitespace-nowrap">
                    Đang xem <span className="font-semibold text-slate-800 font-mono">{Math.min((currentPage - 1) * itemsPerPage + 1, totalItems)}</span> - <span className="font-semibold text-slate-800 font-mono">{Math.min(currentPage * itemsPerPage, totalItems)}</span> / <span className="font-semibold text-slate-800 font-mono">{totalItems}</span>
                </span>
            </div>

            <div className="flex items-center space-x-1.5">
                <button
                    type="button"
                    onClick={() => onPageChange(1)}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-500 bg-white hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                    title="Trang đầu"
                >
                    <ChevronsLeft size={15} />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-500 bg-white hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                    title="Trang trước"
                >
                    <ChevronLeft size={15} />
                </button>

                <div className="px-3 text-xs font-semibold font-mono text-slate-700 select-none bg-white py-1 rounded-md border border-slate-200 shadow-xs">
                    {currentPage} / {totalPages > 0 ? totalPages : 1}
                </div>

                <button
                    type="button"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-500 bg-white hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                    title="Trang sau"
                >
                    <ChevronRight size={15} />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange(totalPages)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="p-1.5 rounded-md border border-slate-200 text-slate-500 bg-white hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                    title="Trang cuối"
                >
                    <ChevronsRight size={15} />
                </button>
            </div>
        </div>
    );
}

// Hook hỗ trợ chia trang
export function usePagination<T>(
    items: T[],
    defaultItemsPerPage: number = 25,
    options?: { scrollToTop?: boolean }
) {
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(defaultItemsPerPage);

    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);

    // Reset current page if it goes out of bounds when items change or filter changes
    React.useEffect(() => {
        if (currentPage > totalPages && totalPages > 0) {
            setCurrentPage(1);
        }
    }, [totalItems, itemsPerPage, totalPages, currentPage]);

    const paginatedItems = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        return items.slice(startIndex, endIndex);
    }, [items, currentPage, itemsPerPage]);

    const handlePageChange = (page: number) => {
        if (page >= 1 && page <= totalPages) {
            setCurrentPage(page);
            if (options?.scrollToTop !== false) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }
    };

    const handleItemsPerPageChange = (items: number) => {
        setItemsPerPage(items);
        setCurrentPage(1); // Reset back to first page when changing page size
    };

    return {
        paginatedItems,
        setCurrentPage,
        paginationProps: {
            currentPage,
            totalPages,
            totalItems,
            itemsPerPage,
            onPageChange: handlePageChange,
            onItemsPerPageChange: handleItemsPerPageChange,
        }
    };
}
