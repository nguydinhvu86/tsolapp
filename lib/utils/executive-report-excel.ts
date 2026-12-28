import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { ReportCompanyMeta } from './inventory-report-excel';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
const TOTAL_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDFA' } };
const ZEBRA_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

function fmtDateVi(d?: string | Date) {
    if (!d) return '';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(dt);
}

function addHeader(
    ws: ExcelJS.Worksheet,
    colCount: number,
    company: ReportCompanyMeta | undefined,
    title: string,
    subtitle: string
) {
    const compName = (company?.fullName || company?.name || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
    ws.mergeCells(1, 1, 1, colCount);
    const r1 = ws.getCell(1, 1);
    r1.value = compName;
    r1.font = { bold: true, size: 12, color: { argb: 'FF0F172A' }, name: 'Arial' };
    ws.getRow(1).height = 22;

    if (company?.address) {
        ws.mergeCells(2, 1, 2, colCount);
        const r2 = ws.getCell(2, 1);
        r2.value = `Địa chỉ: ${company.address}`;
        r2.font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(2).height = 17;
    }

    const contact = [
        company?.taxCode ? `MST: ${company.taxCode}` : '',
        company?.phone ? `ĐT: ${company.phone}` : '',
        company?.email ? `Email: ${company.email}` : '',
    ]
        .filter(Boolean)
        .join('  •  ');
    if (contact) {
        ws.mergeCells(3, 1, 3, colCount);
        const r3 = ws.getCell(3, 1);
        r3.value = contact;
        r3.font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(3).height = 17;
    }

    ws.getRow(4).height = 8;

    ws.mergeCells(5, 1, 5, colCount);
    const t = ws.getCell(5, 1);
    t.value = title.toUpperCase();
    t.font = { bold: true, size: 15, color: { argb: 'FF0F766E' }, name: 'Arial' };
    t.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(5).height = 28;

    ws.mergeCells(6, 1, 6, colCount);
    const s = ws.getCell(6, 1);
    s.value = subtitle;
    s.font = { italic: true, size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    s.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(6).height = 19;

    ws.addRow([]);
}

function styleTableHeader(row: ExcelJS.Row, colCount: number) {
    row.height = 25;
    row.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    row.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let i = 1; i <= colCount; i++) {
        row.getCell(i).fill = HEADER_FILL;
        row.getCell(i).border = THIN_BORDER;
    }
}

function addSignatures(ws: ExcelJS.Worksheet, colCount: number) {
    ws.addRow([]);
    const now = new Date();
    const dRow = ws.addRow([]);
    const rightStart = Math.max(1, colCount - 1);
    ws.mergeCells(dRow.number, rightStart, dRow.number, colCount);
    dRow.getCell(rightStart).value = `Ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`;
    dRow.getCell(rightStart).font = { italic: true, size: 9.5, name: 'Arial', color: { argb: 'FF334155' } };
    dRow.getCell(rightStart).alignment = { horizontal: 'center' };

    const third = Math.max(2, Math.floor(colCount / 3));
    const slots = [
        { s: 1, e: third, role: 'NGƯỜI LẬP BÁO CÁO', hint: '(Ký, ghi rõ họ tên)' },
        { s: third + 1, e: Math.min(colCount - 1, third * 2), role: 'KẾ TOÁN TRƯỞNG', hint: '(Ký, ghi rõ họ tên)' },
        { s: Math.min(colCount, third * 2 + 1), e: colCount, role: 'GIÁM ĐỐC', hint: '(Ký, đóng dấu, ghi rõ họ tên)' },
    ];
    const rRole = ws.addRow([]);
    const rHint = ws.addRow([]);
    rRole.height = 20;
    rHint.height = 16;

    slots.forEach(({ s, e, role, hint }) => {
        if (s > e) return;
        if (e > s) {
            ws.mergeCells(rRole.number, s, rRole.number, e);
            ws.mergeCells(rHint.number, s, rHint.number, e);
        }
        rRole.getCell(s).value = role;
        rRole.getCell(s).font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        rRole.getCell(s).alignment = { horizontal: 'center', vertical: 'middle' };
        rHint.getCell(s).value = hint;
        rHint.getCell(s).font = { italic: true, size: 8.5, name: 'Arial', color: { argb: 'FF64748B' } };
        rHint.getCell(s).alignment = { horizontal: 'center', vertical: 'middle' };
    });
    ws.addRow([]).height = 42;
}

/**
 * EXECUTIVE SALES REVENUE MULTI-SHEET EXCEL REPORT
 */
export async function exportSalesExecutiveExcel(params: {
    company?: ReportCompanyMeta;
    startDate: string;
    endDate: string;
    kpis: {
        totalSales: number;
        totalPayments: number;
        totalDebt: number;
        totalExpenses: number;
        netCashflow: number;
        collectionRate: number;
        invoiceCount: number;
        paymentCount: number;
        estimateWinRate: number;
    };
    customers: any[];
    products: any[];
    invoices: any[];
}) {
    const { company, startDate, endDate, kpis, customers, products, invoices } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';
    wb.created = new Date();
    const periodStr = `Kỳ báo cáo: Từ ngày ${fmtDateVi(startDate)} đến ngày ${fmtDateVi(endDate)}`;

    // Sheet 1: Executive Overview
    const ws1 = wb.addWorksheet('TongQuan_DoanhThu', {
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    ws1.columns = [{ width: 6 }, { width: 32 }, { width: 20 }, { width: 20 }, { width: 20 }, { width: 16 }];
    addHeader(ws1, 6, company, 'BÁO CÁO PHÂN TÍCH DOANH THU & DÒNG TIỀN', periodStr);

    const kpiTitle = ws1.addRow(['I. CHỈ SỐ HIỆU SUẤT KINH DOANH CHÍNH (KPI)']);
    ws1.mergeCells(kpiTitle.number, 1, kpiTitle.number, 6);
    kpiTitle.font = { bold: true, size: 10.5, color: { argb: 'FF0F766E' }, name: 'Arial' };
    kpiTitle.height = 22;

    const kpiHeader = ws1.addRow(['STT', 'Chỉ tiêu tài chính', 'Giá trị (VNĐ)', 'Chỉ số phụ', 'Ghi chú', '']);
    ws1.mergeCells(kpiHeader.number, 5, kpiHeader.number, 6);
    styleTableHeader(kpiHeader, 6);

    const kpiRows = [
        [1, 'Tổng Doanh Thu (Hóa đơn xuất)', kpis.totalSales, `${kpis.invoiceCount} hóa đơn`, 'Không gồm hóa đơn nháp/hủy'],
        [2, 'Thực Thu Trong Kỳ', kpis.totalPayments, `${kpis.paymentCount} phiếu thu`, `Tỷ lệ thu hồi: ${kpis.collectionRate.toFixed(1)}%`],
        [3, 'Công Nợ Phải Thu (Khách hàng)', kpis.totalDebt, 'Dư nợ lũy kế', 'Tổng công nợ còn phải thu'],
        [4, 'Tổng Chi Phí Vận Hành', kpis.totalExpenses, '', 'Chi phí ghi nhận trong kỳ'],
        [5, 'Dòng Tiền Ròng (Thực Thu - Chi Phí)', kpis.netCashflow, `Tỷ lệ chốt BG: ${kpis.estimateWinRate.toFixed(1)}%`, 'Chênh lệch dòng tiền kinh doanh'],
    ];
    kpiRows.forEach((kr, idx) => {
        const r = ws1.addRow([kr[0], kr[1], kr[2], kr[3], kr[4], '']);
        ws1.mergeCells(r.number, 5, r.number, 6);
        r.height = 22;
        r.font = { size: 9.5, name: 'Arial', bold: idx === 0 || idx === 4 };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(3).numFmt = '#,##0';
        r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
        for (let i = 1; i <= 6; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) r.getCell(i).fill = ZEBRA_FILL;
        }
    });

    ws1.addRow([]);
    const topCustTitle = ws1.addRow(['II. TOP 10 KHÁCH HÀNG ĐÓNG GÓP DOANH THU CAO NHẤT']);
    ws1.mergeCells(topCustTitle.number, 1, topCustTitle.number, 6);
    topCustTitle.font = { bold: true, size: 10.5, color: { argb: 'FF0F766E' }, name: 'Arial' };
    topCustTitle.height = 22;

    const cHead = ws1.addRow(['STT', 'Tên Khách Hàng', 'Doanh Thu (VNĐ)', 'Thực Thu (VNĐ)', 'Công Nợ (VNĐ)', 'Tỷ trọng (%)']);
    styleTableHeader(cHead, 6);
    customers.slice(0, 10).forEach((c, idx) => {
        const share = kpis.totalSales > 0 ? ((c.totalSales || 0) / kpis.totalSales) * 100 : 0;
        const r = ws1.addRow([idx + 1, c.name, c.totalSales || 0, c.totalPaid || 0, c.currentDebt || 0, `${share.toFixed(1)}%`]);
        r.height = 21;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        [3, 4, 5].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right', vertical: 'middle' };
        });
        r.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        for (let i = 1; i <= 6; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) r.getCell(i).fill = ZEBRA_FILL;
        }
    });

    addSignatures(ws1, 6);

    // Sheet 2: Customers Full
    const ws2 = wb.addWorksheet('ChiTiet_KhachHang');
    ws2.columns = [{ width: 6 }, { width: 34 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }];
    addHeader(ws2, 6, company, 'CHI TIẾT DOANH THU & CÔNG NỢ KHÁCH HÀNG', periodStr);
    styleTableHeader(ws2.addRow(['STT', 'Khách Hàng', 'SĐT', 'Doanh Thu', 'Thực Thu', 'Công Nợ Hiện Tại']), 6);
    let cTotSales = 0, cTotPaid = 0, cTotDebt = 0;
    customers.forEach((c, idx) => {
        cTotSales += c.totalSales || 0;
        cTotPaid += c.totalPaid || 0;
        cTotDebt += c.currentDebt || 0;
        const r = ws2.addRow([idx + 1, c.name, c.phone || '-', c.totalSales || 0, c.totalPaid || 0, c.currentDebt || 0]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        [4, 5, 6].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 6; i++) r.getCell(i).border = THIN_BORDER;
    });
    const cFoot = ws2.addRow(['', 'TỔNG CỘNG', '', cTotSales, cTotPaid, cTotDebt]);
    ws2.mergeCells(cFoot.number, 1, cFoot.number, 3);
    cFoot.getCell(1).value = `TỔNG CỘNG (${customers.length} KHÁCH HÀNG):`;
    cFoot.getCell(1).alignment = { horizontal: 'right' };
    cFoot.font = { bold: true, size: 10, name: 'Arial' };
    [4, 5, 6].forEach((col) => {
        cFoot.getCell(col).numFmt = '#,##0';
        cFoot.getCell(col).alignment = { horizontal: 'right' };
    });
    for (let i = 1; i <= 6; i++) {
        cFoot.getCell(i).fill = TOTAL_FILL;
        cFoot.getCell(i).border = THIN_BORDER;
    }

    // Sheet 3: Products Full
    const ws3 = wb.addWorksheet('ChiTiet_SanPham');
    ws3.columns = [{ width: 6 }, { width: 16 }, { width: 38 }, { width: 10 }, { width: 12 }, { width: 18 }, { width: 20 }];
    addHeader(ws3, 7, company, 'CHI TIẾT DOANH THU THEO SẢN PHẨM & DỊCH VỤ', periodStr);
    styleTableHeader(ws3.addRow(['STT', 'Mã SKU', 'Tên Sản Phẩm / Dịch Vụ', 'ĐVT', 'SL Bán', 'Đơn Giá TB', 'Tổng Doanh Thu']), 7);
    let pTotQty = 0, pTotRev = 0;
    products.forEach((p, idx) => {
        pTotQty += p.totalQuantity || 0;
        pTotRev += p.totalRevenue || 0;
        const r = ws3.addRow([idx + 1, p.sku || '-', p.name, p.unit || '', p.totalQuantity || 0, Math.round(p.avgPrice || 0), p.totalRevenue || 0]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        r.getCell(4).alignment = { horizontal: 'center' };
        r.getCell(5).numFmt = '#,##0.##';
        r.getCell(5).alignment = { horizontal: 'right' };
        [6, 7].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 7; i++) r.getCell(i).border = THIN_BORDER;
    });
    const pFoot = ws3.addRow(['', '', 'TỔNG CỘNG', '', pTotQty, '', pTotRev]);
    ws3.mergeCells(pFoot.number, 1, pFoot.number, 4);
    pFoot.getCell(1).value = `TỔNG CỘNG (${products.length} MẶT HÀNG):`;
    pFoot.getCell(1).alignment = { horizontal: 'right' };
    pFoot.font = { bold: true, size: 10, name: 'Arial' };
    pFoot.getCell(5).numFmt = '#,##0.##';
    pFoot.getCell(7).numFmt = '#,##0';
    for (let i = 1; i <= 7; i++) {
        pFoot.getCell(i).fill = TOTAL_FILL;
        pFoot.getCell(i).border = THIN_BORDER;
    }

    // Sheet 4: Invoices Full
    const ws4 = wb.addWorksheet('ChiTiet_HoaDon');
    ws4.columns = [{ width: 6 }, { width: 18 }, { width: 14 }, { width: 32 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }];
    addHeader(ws4, 8, company, 'BẢNG KÊ HÓA ĐƠN BÁN HÀNG TRONG KỲ', periodStr);
    styleTableHeader(ws4.addRow(['STT', 'Số Hóa Đơn', 'Ngày Lập', 'Khách Hàng', 'Tổng Tiền', 'Đã Thu', 'Còn Nợ', 'Trạng Thái']), 8);
    let iTot = 0, iPaid = 0;
    invoices.forEach((inv, idx) => {
        const tot = Number(inv.totalAmount) || 0;
        const paid = Number(inv.paidAmount) || 0;
        iTot += tot;
        iPaid += paid;
        const r = ws4.addRow([idx + 1, inv.code, fmtDateVi(inv.date), inv.customer?.name || '-', tot, paid, Math.max(0, tot - paid), inv.status]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        [5, 6, 7].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 8; i++) r.getCell(i).border = THIN_BORDER;
    });
    const iFoot = ws4.addRow(['', '', '', 'TỔNG CỘNG', iTot, iPaid, Math.max(0, iTot - iPaid), '']);
    ws4.mergeCells(iFoot.number, 1, iFoot.number, 4);
    iFoot.getCell(1).value = `TỔNG CỘNG (${invoices.length} HÓA ĐƠN):`;
    iFoot.getCell(1).alignment = { horizontal: 'right' };
    iFoot.font = { bold: true, size: 10, name: 'Arial' };
    [5, 6, 7].forEach((col) => {
        iFoot.getCell(col).numFmt = '#,##0';
        iFoot.getCell(col).alignment = { horizontal: 'right' };
    });
    for (let i = 1; i <= 8; i++) {
        iFoot.getCell(i).fill = TOTAL_FILL;
        iFoot.getCell(i).border = THIN_BORDER;
    }

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Bao_Cao_Doanh_Thu_${startDate}_den_${endDate}.xlsx`);
}

/**
 * EXECUTIVE PURCHASING MULTI-SHEET EXCEL REPORT
 */
export async function exportPurchasingExecutiveExcel(params: {
    company?: ReportCompanyMeta;
    startDate: string;
    endDate: string;
    kpis: {
        totalPurchases: number;
        totalPayments: number;
        totalDebt: number;
        paymentRate: number;
        billCount: number;
        paymentCount: number;
        orderCount: number;
        totalOrdersValue: number;
    };
    suppliers: any[];
    products: any[];
    bills: any[];
}) {
    const { company, startDate, endDate, kpis, suppliers, products, bills } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';
    wb.created = new Date();
    const periodStr = `Kỳ báo cáo: Từ ngày ${fmtDateVi(startDate)} đến ngày ${fmtDateVi(endDate)}`;

    // Sheet 1: Overview
    const ws1 = wb.addWorksheet('TongQuan_MuaHang', {
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    ws1.columns = [{ width: 6 }, { width: 32 }, { width: 20 }, { width: 20 }, { width: 20 }, { width: 16 }];
    addHeader(ws1, 6, company, 'BÁO CÁO PHÂN TÍCH MUA HÀNG & CÔNG NỢ NCC', periodStr);

    const kpiTitle = ws1.addRow(['I. CHỈ SỐ MUA HÀNG & CÔNG NỢ CHÍNH']);
    ws1.mergeCells(kpiTitle.number, 1, kpiTitle.number, 6);
    kpiTitle.font = { bold: true, size: 10.5, color: { argb: 'FF0F766E' }, name: 'Arial' };
    kpiTitle.height = 22;

    const kHead = ws1.addRow(['STT', 'Chỉ tiêu mua hàng', 'Giá trị (VNĐ)', 'Số lượng', 'Ghi chú', '']);
    ws1.mergeCells(kHead.number, 5, kHead.number, 6);
    styleTableHeader(kHead, 6);

    const kRows = [
        [1, 'Tổng Giá Trị Mua Hàng (Hóa đơn đầu vào)', kpis.totalPurchases, `${kpis.billCount} hóa đơn`, 'Không gồm phiếu nháp/hủy'],
        [2, 'Tổng Chi Trả Nhà Cung Cấp', kpis.totalPayments, `${kpis.paymentCount} phiếu chi`, `Tỷ lệ thanh toán: ${kpis.paymentRate.toFixed(1)}%`],
        [3, 'Công Nợ Phải Trả Nhà Cung Cấp', kpis.totalDebt, 'Dư nợ lũy kế', 'Tổng công nợ còn phải thanh toán'],
        [4, 'Tổng Giá Trị Đơn Đặt Hàng (PO)', kpis.totalOrdersValue, `${kpis.orderCount} đơn PO`, 'Đơn đặt hàng phát sinh trong kỳ'],
    ];
    kRows.forEach((kr, idx) => {
        const r = ws1.addRow([kr[0], kr[1], kr[2], kr[3], kr[4], '']);
        ws1.mergeCells(r.number, 5, r.number, 6);
        r.height = 22;
        r.font = { size: 9.5, name: 'Arial', bold: idx === 0 };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(3).numFmt = '#,##0';
        r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
        for (let i = 1; i <= 6; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) r.getCell(i).fill = ZEBRA_FILL;
        }
    });

    ws1.addRow([]);
    const topSupTitle = ws1.addRow(['II. TOP 10 NHÀ CUNG CẤP CHIẾN LƯỢC']);
    ws1.mergeCells(topSupTitle.number, 1, topSupTitle.number, 6);
    topSupTitle.font = { bold: true, size: 10.5, color: { argb: 'FF0F766E' }, name: 'Arial' };
    topSupTitle.height = 22;

    styleTableHeader(ws1.addRow(['STT', 'Nhà Cung Cấp', 'Giá Trị Mua (VNĐ)', 'Đã Trả (VNĐ)', 'Công Nợ (VNĐ)', 'Tỷ trọng (%)']), 6);
    suppliers.slice(0, 10).forEach((s, idx) => {
        const share = kpis.totalPurchases > 0 ? ((s.totalPurchased || 0) / kpis.totalPurchases) * 100 : 0;
        const r = ws1.addRow([idx + 1, s.name, s.totalPurchased || 0, s.totalPaid || 0, s.currentDebt || 0, `${share.toFixed(1)}%`]);
        r.height = 21;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        [3, 4, 5].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right', vertical: 'middle' };
        });
        r.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        for (let i = 1; i <= 6; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) r.getCell(i).fill = ZEBRA_FILL;
        }
    });

    addSignatures(ws1, 6);

    // Sheet 2: Suppliers Full
    const ws2 = wb.addWorksheet('ChiTiet_NhaCungCap');
    ws2.columns = [{ width: 6 }, { width: 16 }, { width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }];
    addHeader(ws2, 6, company, 'CHI TIẾT MUA HÀNG & CÔNG NỢ NHÀ CUNG CẤP', periodStr);
    styleTableHeader(ws2.addRow(['STT', 'Mã NCC', 'Tên Nhà Cung Cấp', 'Mua Trong Kỳ', 'Đã Thanh Toán', 'Công Nợ Phải Trả']), 6);
    let sTotP = 0, sTotPaid = 0, sTotD = 0;
    suppliers.forEach((s, idx) => {
        sTotP += s.totalPurchased || 0;
        sTotPaid += s.totalPaid || 0;
        sTotD += s.currentDebt || 0;
        const r = ws2.addRow([idx + 1, s.code || '-', s.name, s.totalPurchased || 0, s.totalPaid || 0, s.currentDebt || 0]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        [4, 5, 6].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 6; i++) r.getCell(i).border = THIN_BORDER;
    });
    const sFoot = ws2.addRow(['', '', 'TỔNG CỘNG', sTotP, sTotPaid, sTotD]);
    ws2.mergeCells(sFoot.number, 1, sFoot.number, 3);
    sFoot.getCell(1).value = `TỔNG CỘNG (${suppliers.length} NCC):`;
    sFoot.getCell(1).alignment = { horizontal: 'right' };
    sFoot.font = { bold: true, size: 10, name: 'Arial' };
    [4, 5, 6].forEach((col) => {
        sFoot.getCell(col).numFmt = '#,##0';
        sFoot.getCell(col).alignment = { horizontal: 'right' };
    });
    for (let i = 1; i <= 6; i++) {
        sFoot.getCell(i).fill = TOTAL_FILL;
        sFoot.getCell(i).border = THIN_BORDER;
    }

    // Sheet 3: Purchased Products
    const ws3 = wb.addWorksheet('ChiTiet_HangNhap');
    ws3.columns = [{ width: 6 }, { width: 16 }, { width: 38 }, { width: 10 }, { width: 12 }, { width: 18 }, { width: 20 }];
    addHeader(ws3, 7, company, 'CHI TIẾT SẢN PHẨM & VẬT TƯ NHẬP MUA', periodStr);
    styleTableHeader(ws3.addRow(['STT', 'Mã SKU', 'Tên Sản Phẩm', 'ĐVT', 'SL Nhập', 'Giá Nhập TB', 'Tổng Giá Trị']), 7);
    let pQty = 0, pVal = 0;
    products.forEach((p, idx) => {
        pQty += p.totalQuantity || 0;
        pVal += p.totalValue || 0;
        const r = ws3.addRow([idx + 1, p.sku || '-', p.name, p.unit || '', p.totalQuantity || 0, Math.round(p.avgPrice || 0), p.totalValue || 0]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        r.getCell(4).alignment = { horizontal: 'center' };
        r.getCell(5).numFmt = '#,##0.##';
        r.getCell(5).alignment = { horizontal: 'right' };
        [6, 7].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 7; i++) r.getCell(i).border = THIN_BORDER;
    });
    const pFoot = ws3.addRow(['', '', 'TỔNG CỘNG', '', pQty, '', pVal]);
    ws3.mergeCells(pFoot.number, 1, pFoot.number, 4);
    pFoot.getCell(1).value = `TỔNG CỘNG (${products.length} MẶT HÀNG):`;
    pFoot.getCell(1).alignment = { horizontal: 'right' };
    pFoot.font = { bold: true, size: 10, name: 'Arial' };
    pFoot.getCell(5).numFmt = '#,##0.##';
    pFoot.getCell(7).numFmt = '#,##0';
    for (let i = 1; i <= 7; i++) {
        pFoot.getCell(i).fill = TOTAL_FILL;
        pFoot.getCell(i).border = THIN_BORDER;
    }

    // Sheet 4: Purchase Bills
    const ws4 = wb.addWorksheet('ChiTiet_HoaDonMua');
    ws4.columns = [{ width: 6 }, { width: 18 }, { width: 14 }, { width: 32 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }];
    addHeader(ws4, 8, company, 'BẢNG KÊ HÓA ĐƠN MUA HÀNG TRONG KỲ', periodStr);
    styleTableHeader(ws4.addRow(['STT', 'Số Chứng Từ', 'Ngày Lập', 'Nhà Cung Cấp', 'Tổng Tiền', 'Đã Trả', 'Còn Nợ', 'Trạng Thái']), 8);
    let bTot = 0, bPaid = 0;
    bills.forEach((b, idx) => {
        const tot = Number(b.totalAmount) || 0;
        const paid = Number(b.paidAmount) || 0;
        bTot += tot;
        bPaid += paid;
        const r = ws4.addRow([idx + 1, b.code, fmtDateVi(b.date), b.supplier?.name || '-', tot, paid, Math.max(0, tot - paid), b.status]);
        r.height = 20;
        r.font = { size: 9.5, name: 'Arial' };
        r.getCell(1).alignment = { horizontal: 'center' };
        [5, 6, 7].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right' };
        });
        for (let i = 1; i <= 8; i++) r.getCell(i).border = THIN_BORDER;
    });
    const bFoot = ws4.addRow(['', '', '', 'TỔNG CỘNG', bTot, bPaid, Math.max(0, bTot - bPaid), '']);
    ws4.mergeCells(bFoot.number, 1, bFoot.number, 4);
    bFoot.getCell(1).value = `TỔNG CỘNG (${bills.length} HÓA ĐƠN):`;
    bFoot.getCell(1).alignment = { horizontal: 'right' };
    bFoot.font = { bold: true, size: 10, name: 'Arial' };
    [5, 6, 7].forEach((col) => {
        bFoot.getCell(col).numFmt = '#,##0';
        bFoot.getCell(col).alignment = { horizontal: 'right' };
    });
    for (let i = 1; i <= 8; i++) {
        bFoot.getCell(i).fill = TOTAL_FILL;
        bFoot.getCell(i).border = THIN_BORDER;
    }

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Bao_Cao_Mua_Hang_${startDate}_den_${endDate}.xlsx`);
}
