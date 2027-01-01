'use client'

import React, { useState, useTransition } from 'react';
import { formatMoney } from '@/lib/utils/formatters';
import { exportToExcel } from '@/lib/utils/export';
import { 
    FileText, TrendingUp, TrendingDown, DollarSign, 
    Download, RefreshCw, BarChart3, PieChart, ArrowRight, CheckCircle2 
} from 'lucide-react';
import { getFinancialReportsData } from '../actions';

interface Props {
    initialData: any;
}

export default function ReportsClient({ initialData }: Props) {
    const [data, setData] = useState(initialData);
    const [year, setYear] = useState<number>(initialData.year || new Date().getFullYear());
    const [activeTab, setActiveTab] = useState<'PL' | 'CASH_FLOW' | 'TRIAL_BALANCE' | 'VAT_01'>('PL');
    const [isPending, startTransition] = useTransition();

    const formatVND = (val: number) => formatMoney(val);
    const formatSignedVND = (val: number, sign: '+' | '-' = '-') => {
        const num = Number(val) || 0;
        if (Math.abs(num) === 0) return '0 ₫';
        return sign === '+' && num > 0 ? `+${formatMoney(num)}` : `-${formatMoney(Math.abs(num))}`;
    };

    const handleYearChange = (newYear: number) => {
        setYear(newYear);
        startTransition(async () => {
            const res = await getFinancialReportsData(newYear);
            setData(res);
        });
    };

    const handleExportExcel = () => {
        const plRows = [
            { 'Chỉ tiêu': '1. Doanh thu bán hàng và cung cấp dịch vụ', 'Số tiền (VNĐ)': data.pl.grossRevenue },
            { 'Chỉ tiêu': '2. Các khoản giảm trừ doanh thu (Chiết khấu)', 'Số tiền (VNĐ)': data.pl.discountTotal },
            { 'Chỉ tiêu': '3. Doanh thu thuần về bán hàng và cung cấp dịch vụ', 'Số tiền (VNĐ)': data.pl.netRevenue },
            { 'Chỉ tiêu': '4. Giá vốn hàng bán (COGS)', 'Số tiền (VNĐ)': data.pl.cogs },
            { 'Chỉ tiêu': '5. Lợi nhuận gộp về bán hàng (3 - 4)', 'Số tiền (VNĐ)': data.pl.grossProfit },
            { 'Chỉ tiêu': '6. Chi phí bán hàng & Quản lý doanh nghiệp', 'Số tiền (VNĐ)': data.pl.totalOperatingExpenses },
            { 'Chỉ tiêu': '7. Chi phí lương & nhân sự (Lương, BHXH)', 'Số tiền (VNĐ)': data.pl.totalPersonnelExpenses },
            { 'Chỉ tiêu': '8. Lợi nhuận thuần từ hoạt động kinh doanh (EBIT)', 'Số tiền (VNĐ)': data.pl.netProfit }
        ];

        const cfRows = [
            { 'Dòng tiền lưu chuyển': '1. Tiền thu từ bán hàng, cung cấp dịch vụ', 'Số tiền (VNĐ)': data.cashFlow.cfReceiptsFromCustomers },
            { 'Dòng tiền lưu chuyển': '2. Tiền chi trả cho người cung cấp hàng hóa/dịch vụ', 'Số tiền (VNĐ)': -data.cashFlow.cfPaymentsToSuppliers },
            { 'Dòng tiền lưu chuyển': '3. Tiền chi trả cho người lao động (Lương)', 'Số tiền (VNĐ)': -data.cashFlow.cfPaymentsToEmployees },
            { 'Dòng tiền lưu chuyển': '4. Tiền chi cho hoạt động kinh doanh khác', 'Số tiền (VNĐ)': -data.cashFlow.cfOperatingExpenses },
            { 'Dòng tiền lưu chuyển': '5. Lưu chuyển tiền thuần từ hoạt động kinh doanh', 'Số tiền (VNĐ)': data.cashFlow.netOperatingCashFlow }
        ];

        if (activeTab === 'PL') {
            exportToExcel(plRows, `Bao_Cao_Ket_Qua_Kinh_Doanh_${year}`);
        } else if (activeTab === 'CASH_FLOW') {
            exportToExcel(cfRows, `Bao_Cao_Luu_Chuyen_Tien_Te_${year}`);
        } else if (activeTab === 'TRIAL_BALANCE') {
            const tbRows = (data.trialBalance || []).map((r: any) => ({
                'Mã TK': r.code,
                'Tên tài khoản': r.name,
                'Phát sinh Nợ': r.periodDebit,
                'Phát sinh Có': r.periodCredit,
                'Dư cuối Nợ': r.closingDebit,
                'Dư cuối Có': r.closingCredit,
            }));
            exportToExcel(tbRows, `Bang_Can_Doi_So_Phat_Sinh_${year}`);
        } else {
            const vatRows = [
                { 'Chỉ tiêu (01/GTGT)': 'Tổng doanh thu hàng hóa, dịch vụ bán ra', 'Số tiền (VNĐ)': data.vat01?.outputRevenue || 0 },
                { 'Chỉ tiêu (01/GTGT)': 'Thuế GTGT đầu ra phải nộp', 'Số tiền (VNĐ)': data.vat01?.outputVat || 0 },
                { 'Chỉ tiêu (01/GTGT)': 'Tổng giá trị hàng hóa, dịch vụ mua vào', 'Số tiền (VNĐ)': data.vat01?.inputPurchaseValue || 0 },
                { 'Chỉ tiêu (01/GTGT)': 'Thuế GTGT đầu vào được khấu trừ', 'Số tiền (VNĐ)': data.vat01?.inputVat || 0 },
                { 'Chỉ tiêu (01/GTGT)': 'Thuế GTGT còn phải nộp / (khấu trừ chuyển kỳ sau)', 'Số tiền (VNĐ)': data.vat01?.netVatPayable || 0 },
            ];
            exportToExcel(vatRows, `Bang_Ke_Thue_GTGT_01_${year}`);
        }
    };

    return (
        <div className="space-y-6 w-full mx-auto pb-12">
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                            <BarChart3 className="w-5 h-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                                Báo Cáo Tài Chính & Hiệu Quả Kinh Doanh
                            </h1>
                            <p className="text-xs text-slate-500">
                                Báo cáo kết quả kinh doanh (P&L) và Lưu chuyển tiền tệ (Cash Flow Statement)
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    {/* Year Selector */}
                    <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                        {[year - 1, year, year + 1].filter((y, idx, arr) => arr.indexOf(y) === idx).map((y) => (
                            <button
                                key={y}
                                onClick={() => handleYearChange(y)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                                    year === y
                                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                                }`}
                            >
                                Năm {y}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={() => handleYearChange(year)}
                        disabled={isPending}
                        className="p-2 text-slate-600 hover:bg-slate-100 rounded-xl transition border border-slate-200"
                    >
                        <RefreshCw className={`w-4 h-4 ${isPending ? 'animate-spin text-indigo-500' : ''}`} />
                    </button>

                    <button
                        onClick={handleExportExcel}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-600/20 transition"
                    >
                        <Download className="w-4 h-4" />
                        Xuất Excel Báo Cáo
                    </button>
                </div>
            </div>

            {/* Tab Switcher */}
            <div className="flex flex-wrap bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm gap-1">
                <button
                    onClick={() => setActiveTab('PL')}
                    className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold rounded-xl transition-all ${
                        activeTab === 'PL'
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                    <TrendingUp className="w-4 h-4" />
                    Kết Quả Kinh Doanh (P&L)
                </button>
                <button
                    onClick={() => setActiveTab('CASH_FLOW')}
                    className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold rounded-xl transition-all ${
                        activeTab === 'CASH_FLOW'
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                    <DollarSign className="w-4 h-4" />
                    Lưu Chuyển Tiền Tệ
                </button>
                <button
                    onClick={() => setActiveTab('TRIAL_BALANCE')}
                    className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold rounded-xl transition-all ${
                        activeTab === 'TRIAL_BALANCE'
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                    <BarChart3 className="w-4 h-4" />
                    Cân Đối Phát Sinh & Tài Sản
                </button>
                <button
                    onClick={() => setActiveTab('VAT_01')}
                    className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-bold rounded-xl transition-all ${
                        activeTab === 'VAT_01'
                            ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                >
                    <FileText className="w-4 h-4" />
                    Bảng Kê GTGT (01/GTGT)
                </button>
            </div>

            {/* Tab 1: P&L Statement */}
            {activeTab === 'PL' && (
                <div className="space-y-6">
                    {/* 3 Key Metrics Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                            <span className="text-xs font-semibold text-slate-500 uppercase">Doanh Thu Thuần</span>
                            <div className="text-2xl font-black text-slate-900 mt-2">
                                {formatVND(data.pl.netRevenue)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">Đã trừ chiết khấu giảm giá</div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                            <span className="text-xs font-semibold text-indigo-600 uppercase">Lợi Nhuận Gộp</span>
                            <div className="text-2xl font-black text-indigo-600 mt-2">
                                {formatVND(data.pl.grossProfit)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Tỷ suất lợi nhuận gộp: <span className="font-bold text-slate-800">{data.pl.grossMargin.toFixed(1)}%</span>
                            </div>
                        </div>

                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                            <span className="text-xs font-semibold text-emerald-600 uppercase">Lợi Nhuận Thuần (EBIT)</span>
                            <div className={`text-2xl font-black mt-2 ${
                                data.pl.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}>
                                {data.pl.netProfit >= 0 ? '+' : ''}{formatVND(data.pl.netProfit)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                                Tỷ suất lợi nhuận ròng: <span className="font-bold text-slate-800">{data.pl.netMargin.toFixed(1)}%</span>
                            </div>
                        </div>
                    </div>

                    {/* Standard P&L Table */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-4 bg-slate-50/70 border-b border-slate-200">
                            <h3 className="text-sm font-bold text-slate-900 uppercase">
                                Báo Cáo Kết Quả Hoạt Động Kinh Doanh (Năm {year})
                            </h3>
                            <p className="text-[11px] text-slate-500 italic">Đơn vị tính: VNĐ • Tính theo doanh thu và chi phí phát sinh trong kỳ</p>
                        </div>

                        <div className="overflow-x-auto w-full">
                            <table className="w-full text-left text-xs min-w-[550px]">
                                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                    <th className="py-3 px-4 w-12 text-center">STT</th>
                                    <th className="py-3 px-4">Chỉ Tiêu Tài Chính</th>
                                    <th className="py-3 px-4 text-right">Năm {year} (VNĐ)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-sans">
                                <tr>
                                    <td className="py-3 px-4 text-center font-bold text-slate-400">1</td>
                                    <td className="py-3 px-4 font-semibold text-slate-800">
                                        Doanh thu bán hàng và cung cấp dịch vụ
                                    </td>
                                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                                        {formatVND(data.pl.grossRevenue)}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center text-slate-400">2</td>
                                    <td className="py-3 px-4 text-slate-600 pl-8">
                                        Các khoản giảm trừ doanh thu (Chiết khấu thương mại)
                                    </td>
                                    <td className="py-3 px-4 text-right text-slate-600">
                                        {formatSignedVND(data.pl.discountTotal, '-')}
                                    </td>
                                </tr>
                                <tr className="bg-slate-50/50 font-bold">
                                    <td className="py-3 px-4 text-center">3</td>
                                    <td className="py-3 px-4 text-slate-900">
                                        Doanh thu thuần về bán hàng và cung cấp dịch vụ (1 - 2)
                                    </td>
                                    <td className="py-3 px-4 text-right text-indigo-600 text-sm">
                                        {formatVND(data.pl.netRevenue)}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center text-slate-400">4</td>
                                    <td className="py-3 px-4 text-slate-700">
                                        Giá vốn hàng bán (COGS - Hóa đơn mua hàng hóa, nguyên vật liệu)
                                    </td>
                                    <td className="py-3 px-4 text-right text-rose-600 font-medium">
                                        {formatSignedVND(data.pl.cogs, '-')}
                                    </td>
                                </tr>
                                <tr className="bg-indigo-50/30 font-bold">
                                    <td className="py-3 px-4 text-center text-indigo-600">5</td>
                                    <td className="py-3 px-4 text-indigo-950">
                                        Lợi nhuận gộp về bán hàng và cung cấp dịch vụ (3 - 4)
                                    </td>
                                    <td className="py-3 px-4 text-right text-indigo-700 text-sm">
                                        {formatVND(data.pl.grossProfit)}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center text-slate-400">6</td>
                                    <td className="py-3 px-4 text-slate-700">
                                        Chi phí bán hàng & Quản lý doanh nghiệp (Vận hành, tiếp khách, văn phòng...)
                                    </td>
                                    <td className="py-3 px-4 text-right text-rose-600 font-medium">
                                        {formatSignedVND(data.pl.totalOperatingExpenses, '-')}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center text-slate-400">7</td>
                                    <td className="py-3 px-4 text-slate-700">
                                        Chi phí nhân sự & Lao động (Lương, phụ cấp, bảo hiểm công ty đóng)
                                    </td>
                                    <td className="py-3 px-4 text-right text-rose-600 font-medium">
                                        {formatSignedVND(data.pl.totalPersonnelExpenses, '-')}
                                    </td>
                                </tr>
                                <tr className="bg-emerald-50 font-black border-t-2 border-emerald-500">
                                    <td className="py-4 px-4 text-center text-emerald-700 text-sm">8</td>
                                    <td className="py-4 px-4 text-emerald-950 text-sm uppercase">
                                        Lợi nhuận thuần từ hoạt động kinh doanh (EBIT / Net Profit) (5 - 6 - 7)
                                    </td>
                                    <td className={`py-4 px-4 text-right text-base font-black ${
                                        data.pl.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                    }`}>
                                        {data.pl.netProfit > 0 ? `+${formatVND(data.pl.netProfit)}` : formatVND(data.pl.netProfit)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab 2: Cash Flow Statement */}
            {activeTab === 'CASH_FLOW' && (
                <div className="space-y-6">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-4 bg-slate-50/70 border-b border-slate-200">
                            <h3 className="text-sm font-bold text-slate-900 uppercase">
                                Báo Cáo Lưu Chuyển Tiền Tệ Trực Tiếp (Năm {year})
                            </h3>
                            <p className="text-[11px] text-slate-500 italic">Đơn vị tính: VNĐ • Dòng tiền thực thu - thực chi thực tế qua quỹ & tài khoản</p>
                        </div>

                        <div className="overflow-x-auto w-full">
                            <table className="w-full text-left text-xs min-w-[550px]">
                                <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                    <th className="py-3 px-4 w-12 text-center">STT</th>
                                    <th className="py-3 px-4">Dòng Tiền Lưu Chuyển Từ Hoạt Động Kinh Doanh</th>
                                    <th className="py-3 px-4 text-right">Số Tiền (VNĐ)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-sans">
                                <tr>
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">1</td>
                                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                                        Tiền thu từ bán hàng, cung cấp dịch vụ và doanh thu khác
                                    </td>
                                    <td className="py-3.5 px-4 text-right font-bold text-emerald-600">
                                        {formatSignedVND(data.cashFlow.cfReceiptsFromCustomers, '+')}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">2</td>
                                    <td className="py-3.5 px-4 text-slate-700">
                                        Tiền chi trả cho người cung cấp hàng hóa và dịch vụ
                                    </td>
                                    <td className="py-3.5 px-4 text-right font-medium text-rose-600">
                                        {formatSignedVND(data.cashFlow.cfPaymentsToSuppliers, '-')}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">3</td>
                                    <td className="py-3.5 px-4 text-slate-700">
                                        Tiền chi trả cho người lao động (Chi trả lương thực tế)
                                    </td>
                                    <td className="py-3.5 px-4 text-right font-medium text-rose-600">
                                        {formatSignedVND(data.cashFlow.cfPaymentsToEmployees, '-')}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">4</td>
                                    <td className="py-3.5 px-4 text-slate-700">
                                        Tiền chi khác cho hoạt động kinh doanh (Chi phí văn phòng, quản lý...)
                                    </td>
                                    <td className="py-3.5 px-4 text-right font-medium text-rose-600">
                                        {formatSignedVND(data.cashFlow.cfOperatingExpenses, '-')}
                                    </td>
                                </tr>
                                <tr className="bg-purple-50 font-black border-t-2 border-purple-500">
                                    <td className="py-4 px-4 text-center text-purple-700 text-sm">5</td>
                                    <td className="py-4 px-4 text-purple-950 text-sm uppercase">
                                        Lưu chuyển tiền thuần từ hoạt động kinh doanh (Net Operating Cash Flow)
                                    </td>
                                    <td className={`py-4 px-4 text-right text-base font-black ${
                                        data.cashFlow.netOperatingCashFlow >= 0 ? 'text-purple-700 dark:text-purple-300' : 'text-amber-600 dark:text-amber-400'
                                    }`}>
                                        {data.cashFlow.netOperatingCashFlow > 0 ? `+${formatVND(data.cashFlow.netOperatingCashFlow)}` : formatVND(data.cashFlow.netOperatingCashFlow)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab 3: Trial Balance & Balance Sheet Summary */}
            {activeTab === 'TRIAL_BALANCE' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <span className="text-xs font-bold text-slate-500 uppercase">Tổng Tài Sản (TK Đầu 1-2)</span>
                            <div className="text-xl font-black text-emerald-700 mt-1">{formatVND(data.balanceSheet?.totalAssets || 0)}</div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <span className="text-xs font-bold text-slate-500 uppercase">Tổng Nợ Phải Trả (TK Đầu 3)</span>
                            <div className="text-xl font-black text-rose-600 mt-1">{formatVND(data.balanceSheet?.totalLiabilities || 0)}</div>
                        </div>
                        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                            <span className="text-xs font-bold text-slate-500 uppercase">Vốn Chủ Sở Hữu (TK Đầu 4)</span>
                            <div className="text-xl font-black text-indigo-700 mt-1">{formatVND(data.balanceSheet?.totalEquity || 0)}</div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">
                                Bảng Cân Đối Số Phát Sinh Tài Khoản — Năm {year}
                            </h3>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Chế độ: {data.accountingStandard === 'TT133' ? 'TT 133/2016/TT-BTC' : 'TT 99/2025/TT-BTC'}
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                    <tr>
                                        <th className="py-3 px-4 text-left font-bold">Mã TK</th>
                                        <th className="py-3 px-4 text-left font-bold">Tên Tài Khoản</th>
                                        <th className="py-3 px-4 text-right font-bold">Phát Sinh Nợ</th>
                                        <th className="py-3 px-4 text-right font-bold">Phát Sinh Có</th>
                                        <th className="py-3 px-4 text-right font-bold">Dư Cuối Nợ</th>
                                        <th className="py-3 px-4 text-right font-bold">Dư Cuối Có</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(data.trialBalance || []).length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="py-8 text-center text-slate-400">
                                                Chưa có phát sinh bút toán sổ cái trong năm {year}.
                                            </td>
                                        </tr>
                                    ) : (data.trialBalance || []).map((row: any) => (
                                        <tr key={row.code} className="hover:bg-slate-50/70">
                                            <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">{row.code}</td>
                                            <td className="py-2.5 px-4 text-slate-800 font-medium">{row.name}</td>
                                            <td className="py-2.5 px-4 text-right font-mono">{formatVND(row.periodDebit)}</td>
                                            <td className="py-2.5 px-4 text-right font-mono">{formatVND(row.periodCredit)}</td>
                                            <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">{row.closingDebit > 0 ? formatVND(row.closingDebit) : '-'}</td>
                                            <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-600">{row.closingCredit > 0 ? formatVND(row.closingCredit) : '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab 4: VAT 01/GTGT Summary */}
            {activeTab === 'VAT_01' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-slate-100">
                        <h3 className="text-sm font-bold text-slate-900">
                            Bảng Kê Tổng Hợp Thuế GTGT (Đối chiếu Mẫu 01/GTGT) — Năm {year}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Tổng hợp thuế GTGT đầu ra (Hóa đơn bán hàng) và thuế GTGT đầu vào (Hóa đơn mua hàng) phục vụ đối chiếu nội bộ.
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <tr>
                                    <th className="py-3 px-4 text-center w-14">STT</th>
                                    <th className="py-3 px-4 text-left">Chỉ tiêu thuế GTGT</th>
                                    <th className="py-3 px-4 text-right">Giá trị (VNĐ)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                <tr>
                                    <td className="py-3 px-4 text-center font-bold text-slate-400">1</td>
                                    <td className="py-3 px-4 font-medium text-slate-800">Tổng doanh thu hàng hóa, dịch vụ bán ra (chưa thuế)</td>
                                    <td className="py-3 px-4 text-right font-mono font-semibold">{formatVND(data.vat01?.outputRevenue || 0)}</td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center font-bold text-slate-400">2</td>
                                    <td className="py-3 px-4 font-medium text-slate-800">Thuế GTGT đầu ra phát sinh (TK 3331)</td>
                                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">{formatVND(data.vat01?.outputVat || 0)}</td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center font-bold text-slate-400">3</td>
                                    <td className="py-3 px-4 font-medium text-slate-800">Tổng giá trị hàng hóa, dịch vụ mua vào (chưa thuế)</td>
                                    <td className="py-3 px-4 text-right font-mono font-semibold">{formatVND(data.vat01?.inputPurchaseValue || 0)}</td>
                                </tr>
                                <tr>
                                    <td className="py-3 px-4 text-center font-bold text-slate-400">4</td>
                                    <td className="py-3 px-4 font-medium text-slate-800">Thuế GTGT đầu vào được khấu trừ (TK 133)</td>
                                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatVND(data.vat01?.inputVat || 0)}</td>
                                </tr>
                                <tr className="bg-amber-50/70 font-bold border-t-2 border-amber-400">
                                    <td className="py-3.5 px-4 text-center text-amber-800">5</td>
                                    <td className="py-3.5 px-4 text-amber-950 uppercase">
                                        {(data.vat01?.netVatPayable || 0) >= 0
                                            ? 'Thuế GTGT dự kiến phải nộp trong kỳ (2 - 4)'
                                            : 'Thuế GTGT còn được khấu trừ chuyển kỳ sau'}
                                    </td>
                                    <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-amber-800">
                                        {formatVND(Math.abs(data.vat01?.netVatPayable || 0))}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
