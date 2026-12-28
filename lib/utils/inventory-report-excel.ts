import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface ReportCompanyMeta {
    name?: string;
    fullName?: string;
    address?: string;
    phone?: string;
    email?: string;
    taxCode?: string;
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const HEADER_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: 'FF0F766E' } },
    left: { style: 'thin', color: { argb: 'FF5EEAD4' } },
    bottom: { style: 'thin', color: { argb: 'FF5EEAD4' } },
    right: { style: 'thin', color: { argb: 'FF5EEAD4' } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: 'FF0F766E' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'double', color: { argb: 'FF0F766E' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
};

const HEADER_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F766E' },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF115E59' },
};

const TOTAL_FILL: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF0FDFA' },
};

function formatDateVi(d: string | Date) {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d || '');
    return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(dt);
}

function formatDateTimeVi(d: string | Date) {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d || '');
    return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(dt);
}

function addCorporateHeader(
    ws: ExcelJS.Worksheet,
    colCount: number,
    company: ReportCompanyMeta | undefined,
    title: string,
    subtitle: string,
    filterLine?: string
) {
    const compName = (company?.fullName || company?.name || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
    const compAddr = company?.address || '';
    const compContact = [
        company?.taxCode ? `MST: ${company.taxCode}` : '',
        company?.phone ? `ĐT: ${company.phone}` : '',
        company?.email ? `Email: ${company.email}` : '',
    ]
        .filter(Boolean)
        .join('  •  ');

    ws.mergeCells(1, 1, 1, colCount);
    const r1 = ws.getCell(1, 1);
    r1.value = compName;
    r1.font = { bold: true, size: 12, color: { argb: 'FF0F172A' }, name: 'Arial' };
    r1.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(1).height = 22;

    if (compAddr) {
        ws.mergeCells(2, 1, 2, colCount);
        const r2 = ws.getCell(2, 1);
        r2.value = `Địa chỉ: ${compAddr}`;
        r2.font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(2).height = 17;
    }

    if (compContact) {
        ws.mergeCells(3, 1, 3, colCount);
        const r3 = ws.getCell(3, 1);
        r3.value = compContact;
        r3.font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(3).height = 17;
    }

    ws.getRow(4).height = 8;

    ws.mergeCells(5, 1, 5, colCount);
    const titleCell = ws.getCell(5, 1);
    titleCell.value = title.toUpperCase();
    titleCell.font = { bold: true, size: 15, color: { argb: 'FF0F766E' }, name: 'Arial' };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(5).height = 28;

    ws.mergeCells(6, 1, 6, colCount);
    const subCell = ws.getCell(6, 1);
    subCell.value = subtitle;
    subCell.font = { italic: true, size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    subCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(6).height = 19;

    if (filterLine) {
        ws.mergeCells(7, 1, 7, colCount);
        const fCell = ws.getCell(7, 1);
        fCell.value = filterLine;
        fCell.font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        fCell.alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getRow(7).height = 18;
    }

    ws.addRow([]);
}

function addCorporateSignatures(ws: ExcelJS.Worksheet, colCount: number) {
    ws.addRow([]);
    const now = new Date();
    const dateRow = ws.addRow([]);
    const rightStart = Math.max(1, colCount - 2);
    ws.mergeCells(dateRow.number, rightStart, dateRow.number, colCount);
    const dCell = dateRow.getCell(rightStart);
    dCell.value = `Ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`;
    dCell.font = { italic: true, size: 9.5, name: 'Arial', color: { argb: 'FF334155' } };
    dCell.alignment = { horizontal: 'center', vertical: 'middle' };
    dateRow.height = 18;

    const third = Math.max(2, Math.floor(colCount / 3));
    const c1Start = 1;
    const c1End = third;
    const c2Start = c1End + 1;
    const c2End = Math.min(colCount - 1, c2Start + third - 1);
    const c3Start = c2End + 1;
    const c3End = colCount;

    const roleRow = ws.addRow([]);
    roleRow.height = 20;
    const hintRow = ws.addRow([]);
    hintRow.height = 16;

    const slots = [
        { s: c1Start, e: c1End, role: 'NGƯỜI LẬP BIỂU', hint: '(Ký, ghi rõ họ tên)' },
        { s: c2Start, e: c2End, role: 'THỦ KHO', hint: '(Ký, ghi rõ họ tên)' },
        { s: c3Start, e: c3End, role: 'GIÁM ĐỐC / KẾ TOÁN TRƯỞNG', hint: '(Ký, đóng dấu, ghi rõ họ tên)' },
    ];

    slots.forEach(({ s, e, role, hint }) => {
        if (s > e) return;
        if (e > s) {
            ws.mergeCells(roleRow.number, s, roleRow.number, e);
            ws.mergeCells(hintRow.number, s, hintRow.number, e);
        }
        const rc = roleRow.getCell(s);
        rc.value = role;
        rc.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        rc.alignment = { horizontal: 'center', vertical: 'middle' };

        const hc = hintRow.getCell(s);
        hc.value = hint;
        hc.font = { italic: true, size: 8.5, name: 'Arial', color: { argb: 'FF64748B' } };
        hc.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const spacer = ws.addRow([]);
    spacer.height = 42;
}

/**
 * 1. BÁO CÁO TỔNG HỢP TỒN KHO & GIÁ TRỊ
 */
export async function exportStockValuationExcel(params: {
    rows: any[];
    company?: ReportCompanyMeta;
    warehouseName?: string;
    groupName?: string;
}) {
    const { rows, company, warehouseName, groupName } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('TonKhoGiaTri', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    const colCount = 9;
    ws.columns = [
        { width: 6 },  // STT
        { width: 18 }, // SKU
        { width: 36 }, // Tên SP
        { width: 18 }, // Nhóm
        { width: 10 }, // ĐVT
        { width: 16 }, // Giá vốn
        { width: 13 }, // Tổng tồn
        { width: 18 }, // Thành tiền
        { width: 15 }, // Trạng thái
    ];

    addCorporateHeader(
        ws,
        colCount,
        company,
        'BÁO CÁO TỔNG HỢP TỒN KHO & GIÁ TRỊ',
        `Thời điểm lập báo cáo: ${formatDateTimeVi(new Date())}`,
        `Kho: ${warehouseName || 'Tất cả kho'}  |  Nhóm hàng: ${groupName || 'Tất cả nhóm'}`
    );

    const headerRow = ws.addRow(['STT', 'Mã SKU', 'Tên Sản Phẩm', 'Nhóm SP', 'ĐVT', 'Giá Vốn (VNĐ)', 'Tổng Tồn', 'Thành Tiền (VNĐ)', 'Trạng Thái']);
    headerRow.height = 26;
    headerRow.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let i = 1; i <= colCount; i++) {
        headerRow.getCell(i).fill = HEADER_FILL;
        headerRow.getCell(i).border = THIN_BORDER;
    }

    let totalQty = 0;
    let totalVal = 0;

    rows.forEach((v, idx) => {
        const qty = Number(v.qty) || 0;
        const val = Number(v.totalValue) || 0;
        const isLow = qty <= (Number(v.minStockLevel) || 0);
        totalQty += qty;
        totalVal += val;

        const r = ws.addRow([
            idx + 1,
            v.sku,
            v.name,
            v.groupName || '-',
            v.unit || 'Cái',
            Number(v.price) || 0,
            qty,
            val,
            isLow ? 'CẦN NHẬP' : 'ĐẠT CHUẨN',
        ]);
        r.height = 22;
        r.font = { size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        r.alignment = { vertical: 'middle', wrapText: true };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(2).font = { size: 9.5, name: 'Consolas', bold: true };
        r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(6).numFmt = '#,##0';
        r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(7).numFmt = '#,##0.##';
        r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(7).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: isLow ? 'FFDC2626' : 'FF0F172A' } };
        r.getCell(8).numFmt = '#,##0';
        r.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(8).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF0F766E' } };
        r.getCell(9).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(9).font = { size: 9, name: 'Arial', bold: true, color: { argb: isLow ? 'FFDC2626' : 'FF059669' } };

        for (let i = 1; i <= colCount; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) {
                r.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        }
    });

    const totalRow = ws.addRow(['', '', 'TỔNG CỘNG', '', '', '', totalQty, totalVal, `${rows.length} mặt hàng`]);
    ws.mergeCells(totalRow.number, 1, totalRow.number, 6);
    totalRow.getCell(1).value = 'TỔNG CỘNG GIÁ TRỊ TỒN KHO:';
    totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
    totalRow.height = 26;
    totalRow.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
    totalRow.getCell(7).numFmt = '#,##0.##';
    totalRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    totalRow.getCell(8).numFmt = '#,##0';
    totalRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
    totalRow.getCell(8).font = { bold: true, size: 10.5, name: 'Arial', color: { argb: 'FF0F766E' } };
    totalRow.getCell(9).alignment = { horizontal: 'center', vertical: 'middle' };
    for (let i = 1; i <= colCount; i++) {
        totalRow.getCell(i).fill = TOTAL_FILL;
        totalRow.getCell(i).border = THIN_BORDER;
    }

    addCorporateSignatures(ws, colCount);

    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: XLSX_MIME }), `Bao_Cao_Ton_Kho_Gia_Tri_${today}.xlsx`);
}

/**
 * 2. BÁO CÁO TỔNG HỢP XUẤT - NHẬP - TỒN KHO (CHUẨN S12-DN: ĐỦ SỐ LƯỢNG & GIÁ TRỊ)
 */
export async function exportInOutBalanceExcel(params: {
    rows: any[];
    startDate: string;
    endDate: string;
    company?: ReportCompanyMeta;
    warehouseName?: string;
    groupName?: string;
}) {
    const { rows, startDate, endDate, company, warehouseName, groupName } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('XuatNhapTon', {
        views: [{ showGridLines: true, state: 'frozen', ySplit: 10 }],
        pageSetup: {
            paperSize: 9, // A4
            orientation: 'landscape',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
            printTitlesRow: '9:10',
        },
    });

    const colCount = 14;
    ws.columns = [
        { width: 6 },  // 1 STT
        { width: 18 }, // 2 SKU
        { width: 38 }, // 3 Tên SP
        { width: 18 }, // 4 Nhóm
        { width: 9 },  // 5 ĐVT
        { width: 16 }, // 6 Đơn giá vốn
        { width: 11 }, // 7 Đầu kỳ SL
        { width: 18 }, // 8 Đầu kỳ GT
        { width: 11 }, // 9 Nhập SL
        { width: 18 }, // 10 Nhập GT
        { width: 11 }, // 11 Xuất SL
        { width: 18 }, // 12 Xuất GT
        { width: 11 }, // 13 Cuối kỳ SL
        { width: 19 }, // 14 Cuối kỳ GT
    ];

    addCorporateHeader(
        ws,
        colCount,
        company,
        'BÁO CÁO TỔNG HỢP XUẤT - NHẬP - TỒN KHO',
        `Kỳ báo cáo: Từ ngày ${formatDateVi(startDate)} đến ngày ${formatDateVi(endDate)}`,
        `Kho: ${warehouseName || 'Tất cả kho'}  |  Nhóm hàng: ${groupName || 'Tất cả nhóm'}  |  Đơn vị tính giá trị: VNĐ`
    );

    // 2-tier grouped header (Row 9 & Row 10)
    const h1 = ws.addRow([
        'STT', 'Mã SKU', 'Tên Sản Phẩm / Hàng Hóa', 'Nhóm Hàng', 'ĐVT', 'Đơn Giá Vốn',
        'TỒN ĐẦU KỲ', '', 'NHẬP TRONG KỲ', '', 'XUẤT TRONG KỲ', '', 'TỒN CUỐI KỲ', ''
    ]);
    const h2 = ws.addRow([
        '', '', '', '', '', '',
        'Số lượng', 'Giá trị (VNĐ)', 'Số lượng', 'Giá trị (VNĐ)', 'Số lượng', 'Giá trị (VNĐ)', 'Số lượng', 'Giá trị (VNĐ)'
    ]);

    h1.height = 25;
    h2.height = 22;

    // Color palette per header group (executive accounting look)
    const groupHeaderColors: Record<number, { top: string; sub: string }> = {
        7: { top: 'FF334155', sub: 'FF475569' },  // Tồn đầu kỳ (Slate)
        8: { top: 'FF334155', sub: 'FF475569' },
        9: { top: 'FF047857', sub: 'FF059669' },  // Nhập trong kỳ (Emerald)
        10: { top: 'FF047857', sub: 'FF059669' },
        11: { top: 'FFBE123C', sub: 'FFE11D48' }, // Xuất trong kỳ (Rose)
        12: { top: 'FFBE123C', sub: 'FFE11D48' },
        13: { top: 'FF1D4ED8', sub: 'FF2563EB' }, // Tồn cuối kỳ (Blue/Indigo)
        14: { top: 'FF1D4ED8', sub: 'FF2563EB' },
    };

    // Style every header cell explicitly BEFORE merging
    for (let i = 1; i <= colCount; i++) {
        const c1 = h1.getCell(i);
        const c2 = h2.getCell(i);
        const colors = groupHeaderColors[i] || { top: 'FF0F766E', sub: 'FF0F766E' };

        c1.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        c1.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.top } };
        c1.border = HEADER_BORDER;

        c2.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        c2.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.sub } };
        c2.border = HEADER_BORDER;
    }

    // Merge vertical for columns 1..6 and horizontal for 4 XNT groups
    for (let c = 1; c <= 6; c++) {
        ws.mergeCells(h1.number, c, h2.number, c);
    }
    ws.mergeCells(h1.number, 7, h1.number, 8);
    ws.mergeCells(h1.number, 9, h1.number, 10);
    ws.mergeCells(h1.number, 11, h1.number, 12);
    ws.mergeCells(h1.number, 13, h1.number, 14);

    const dataStartRow = h2.number + 1;
    const totals = {
        openQty: 0, openVal: 0,
        inQty: 0, inVal: 0,
        outQty: 0, outVal: 0,
        closeQty: 0, closeVal: 0,
    };

    rows.forEach((row, idx) => {
        const unitCost = Number(row.unitCost) || 0;
        const openQty = Number(row.openingBalance) || 0;
        const openVal = Number(row.openingValue ?? openQty * unitCost) || 0;
        const inQty = Number(row.totalIn) || 0;
        const inVal = Number(row.inValue ?? inQty * unitCost) || 0;
        const outQty = Number(row.totalOut) || 0;
        const outVal = Number(row.outValue ?? outQty * unitCost) || 0;
        const closeQty = Number(row.closingBalance) || 0;
        const closeVal = Number(row.closingValue ?? closeQty * unitCost) || 0;

        totals.openQty += openQty;
        totals.openVal += openVal;
        totals.inQty += inQty;
        totals.inVal += inVal;
        totals.outQty += outQty;
        totals.outVal += outVal;
        totals.closeQty += closeQty;
        totals.closeVal += closeVal;

        const r = ws.addRow([
            idx + 1,
            row.sku || '',
            row.name || '',
            row.groupName || '-',
            row.unit || 'Cái',
            unitCost,
            openQty,
            openVal,
            inQty,
            inVal,
            outQty,
            outVal,
            closeQty,
            closeVal,
        ]);

        // Dynamic row height so long Vietnamese product names never clip
        const nameLines = Math.max(1, Math.ceil((row.name || '').length / 34));
        r.height = Math.max(24, nameLines * 15 + 8);

        const isZebra = idx % 2 === 1;
        for (let i = 1; i <= colCount; i++) {
            const cell = r.getCell(i);
            cell.font = { size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
            cell.alignment = { vertical: 'middle', wrapText: true };
            cell.border = THIN_BORDER;
            if (isZebra) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        }

        // Column-specific formatting
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(1).font = { size: 9.5, name: 'Arial', color: { argb: 'FF64748B' } };

        r.getCell(2).font = { size: 9.5, name: 'Consolas', bold: true, color: { argb: 'FF0F172A' } };
        r.getCell(3).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF0F172A' } };
        r.getCell(4).font = { size: 9, name: 'Arial', color: { argb: 'FF475569' } };
        r.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

        [6, 8, 10, 12, 14].forEach((c) => {
            r.getCell(c).numFmt = '#,##0';
            r.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' };
        });
        [7, 9, 11, 13].forEach((c) => {
            r.getCell(c).numFmt = '#,##0.##';
            r.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' };
        });

        r.getCell(9).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF047857' } };
        r.getCell(11).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FFBE123C' } };
        r.getCell(13).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF1D4ED8' } };
        r.getCell(14).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF0F766E' } };
        // Subtle tint on Closing Stock columns
        r.getCell(13).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? 'FFEFF6FF' : 'FFF8FAFC' } };
        r.getCell(14).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? 'FFECFDF5' : 'FFF0FDFA' } };
    });

    const dataEndRow = dataStartRow + rows.length - 1;
    const colLetters: Record<number, string> = {
        7: 'G', 8: 'H', 9: 'I', 10: 'J', 11: 'K', 12: 'L', 13: 'M', 14: 'N',
    };

    const totalRow = ws.addRow([
        `TỔNG CỘNG (${rows.length} MẶT HÀNG):`, '', '', '', '', '',
        rows.length > 0 ? { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, result: totals.openQty } : 0,
        rows.length > 0 ? { formula: `SUM(H${dataStartRow}:H${dataEndRow})`, result: totals.openVal } : 0,
        rows.length > 0 ? { formula: `SUM(I${dataStartRow}:I${dataEndRow})`, result: totals.inQty } : 0,
        rows.length > 0 ? { formula: `SUM(J${dataStartRow}:J${dataEndRow})`, result: totals.inVal } : 0,
        rows.length > 0 ? { formula: `SUM(K${dataStartRow}:K${dataEndRow})`, result: totals.outQty } : 0,
        rows.length > 0 ? { formula: `SUM(L${dataStartRow}:L${dataEndRow})`, result: totals.outVal } : 0,
        rows.length > 0 ? { formula: `SUM(M${dataStartRow}:M${dataEndRow})`, result: totals.closeQty } : 0,
        rows.length > 0 ? { formula: `SUM(N${dataStartRow}:N${dataEndRow})`, result: totals.closeVal } : 0,
    ]);
    totalRow.height = 28;

    for (let i = 1; i <= colCount; i++) {
        const cell = totalRow.getCell(i);
        cell.fill = TOTAL_FILL;
        cell.border = TOTAL_BORDER;
        cell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        cell.alignment = { horizontal: i <= 6 ? 'right' : 'right', vertical: 'middle' };
    }
    ws.mergeCells(totalRow.number, 1, totalRow.number, 6);

    [7, 9, 11, 13].forEach((c) => {
        totalRow.getCell(c).numFmt = '#,##0.##';
    });
    [8, 10, 12, 14].forEach((c) => {
        totalRow.getCell(c).numFmt = '#,##0';
    });
    totalRow.getCell(9).font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF047857' } };
    totalRow.getCell(11).font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FFBE123C' } };
    totalRow.getCell(13).font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF1D4ED8' } };
    totalRow.getCell(14).font = { bold: true, size: 10.5, name: 'Arial', color: { argb: 'FF0F766E' } };
    void colLetters;

    addCorporateSignatures(ws, colCount);

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: XLSX_MIME }), `Bao_Cao_Xuat_Nhap_Ton_${startDate}_den_${endDate}.xlsx`);
}

/**
 * 3. SỔ CHI TIẾT VẬT TƯ (THẺ KHO)
 */
export async function exportStockLedgerExcel(params: {
    rows: any[];
    productLabel: string;
    openingBalance: number;
    startDate: string;
    endDate: string;
    company?: ReportCompanyMeta;
    warehouseName?: string;
}) {
    const { rows, productLabel, openingBalance, startDate, endDate, company, warehouseName } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';

    const ws = wb.addWorksheet('TheKho', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    const colCount = 7;
    ws.columns = [
        { width: 6 },  // STT
        { width: 18 }, // Ngày/Giờ
        { width: 18 }, // Mã phiếu
        { width: 24 }, // Diễn giải
        { width: 26 }, // Ghi chú
        { width: 12 }, // Biến động
        { width: 12 }, // Tồn cuối
    ];

    addCorporateHeader(
        ws,
        colCount,
        company,
        'SỔ CHI TIẾT VẬT TƯ (THẺ KHO)',
        `Mặt hàng: ${productLabel}  |  Kỳ: ${formatDateVi(startDate)} - ${formatDateVi(endDate)}`,
        `Kho: ${warehouseName || 'Tất cả kho'}`
    );

    const headerRow = ws.addRow(['STT', 'Ngày / Giờ', 'Mã Phiếu', 'Diễn Giải Nghiệp Vụ', 'Ghi Chú', 'Biến Động', 'Tồn Sau GD']);
    headerRow.height = 25;
    headerRow.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let i = 1; i <= colCount; i++) {
        headerRow.getCell(i).fill = HEADER_FILL;
        headerRow.getCell(i).border = THIN_BORDER;
    }

    // Opening balance row
    const openRow = ws.addRow(['', '', '', 'SỐ DƯ TỒN ĐẦU KỲ', '', '', openingBalance]);
    openRow.height = 22;
    openRow.font = { bold: true, italic: true, size: 9.5, name: 'Arial', color: { argb: 'FF334155' } };
    openRow.getCell(7).numFmt = '#,##0.##';
    openRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    for (let i = 1; i <= colCount; i++) {
        openRow.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        openRow.getCell(i).border = THIN_BORDER;
    }

    let totalIn = 0;
    let totalOut = 0;

    rows.forEach((row, idx) => {
        const ch = Number(row.change) || 0;
        if (ch > 0) totalIn += ch;
        else if (ch < 0) totalOut += Math.abs(ch);

        const r = ws.addRow([
            idx + 1,
            formatDateTimeVi(row.date),
            row.code,
            row.type,
            row.notes || '',
            ch,
            Number(row.runningBalance) || 0,
        ]);
        r.height = 21;
        r.font = { size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        r.alignment = { vertical: 'middle', wrapText: true };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(3).font = { size: 9.5, name: 'Consolas', bold: true };
        r.getCell(6).numFmt = '+#,##0.##;-#,##0.##;0';
        r.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(6).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: ch > 0 ? 'FF059669' : ch < 0 ? 'FFDC2626' : 'FF64748B' } };
        r.getCell(7).numFmt = '#,##0.##';
        r.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(7).font = { size: 9.5, name: 'Arial', bold: true };

        for (let i = 1; i <= colCount; i++) {
            r.getCell(i).border = THIN_BORDER;
        }
    });

    const closing = rows.length > 0 ? rows[rows.length - 1].runningBalance : openingBalance;
    const closeRow = ws.addRow(['', '', '', `CỘNG PHÁT SINH (Nhập: +${totalIn} / Xuất: -${totalOut}) — TỒN CUỐI KỲ`, '', totalIn - totalOut, closing]);
    ws.mergeCells(closeRow.number, 1, closeRow.number, 5);
    closeRow.getCell(1).value = `CỘNG PHÁT SINH (Nhập: +${totalIn}  |  Xuất: -${totalOut}) — TỒN CUỐI KỲ:`;
    closeRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
    closeRow.height = 24;
    closeRow.font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F766E' } };
    closeRow.getCell(6).numFmt = '+#,##0.##;-#,##0.##;0';
    closeRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
    closeRow.getCell(7).numFmt = '#,##0.##';
    closeRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
    for (let i = 1; i <= colCount; i++) {
        closeRow.getCell(i).fill = TOTAL_FILL;
        closeRow.getCell(i).border = THIN_BORDER;
    }

    addCorporateSignatures(ws, colCount);

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `The_Kho_${startDate}_den_${endDate}.xlsx`);
}

/**
 * 4. BÁO CÁO LỊCH SỬ GIAO DỊCH KHO
 */
export async function exportInventoryTransactionsExcel(params: {
    rows: any[];
    startDate: string;
    endDate: string;
    company?: ReportCompanyMeta;
    warehouseName?: string;
    typeLabel?: string;
}) {
    const { rows, startDate, endDate, company, warehouseName, typeLabel } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';

    const ws = wb.addWorksheet('LichSuGiaoDich', {
        views: [{ showGridLines: true }],
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    const colCount = 8;
    ws.columns = [
        { width: 6 },  // STT
        { width: 18 }, // Ngày
        { width: 18 }, // Mã phiếu
        { width: 16 }, // Loại
        { width: 18 }, // Từ kho
        { width: 18 }, // Đến kho
        { width: 42 }, // Chi tiết SP
        { width: 18 }, // Người lập
    ];

    addCorporateHeader(
        ws,
        colCount,
        company,
        'BÁO CÁO LỊCH SỬ GIAO DỊCH KHO',
        `Kỳ báo cáo: Từ ngày ${formatDateVi(startDate)} đến ngày ${formatDateVi(endDate)}`,
        `Loại phiếu: ${typeLabel || 'Tất cả'}  |  Kho: ${warehouseName || 'Tất cả kho'}`
    );

    const headerRow = ws.addRow(['STT', 'Ngày / Giờ', 'Mã Phiếu', 'Loại Phiếu', 'Từ Kho', 'Đến Kho', 'Chi Tiết Hàng Hóa', 'Người Lập']);
    headerRow.height = 25;
    headerRow.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let i = 1; i <= colCount; i++) {
        headerRow.getCell(i).fill = HEADER_FILL;
        headerRow.getCell(i).border = THIN_BORDER;
    }

    rows.forEach((t, idx) => {
        const typeStr =
            t.type === 'IN' ? 'Nhập kho' :
            t.type === 'OUT' ? 'Xuất kho' :
            t.type === 'TRANSFER' ? 'Chuyển kho' : 'Điều chỉnh';
        const itemsText = (t.items || []).map((i: any) => `• ${i.product?.name || ''} (SL: ${i.quantity})`).join('\n');

        const r = ws.addRow([
            idx + 1,
            formatDateTimeVi(t.date),
            t.code,
            typeStr,
            t.fromWarehouse?.name || '-',
            t.toWarehouse?.name || '-',
            itemsText,
            t.creator?.name || '-',
        ]);
        r.height = Math.max(22, (t.items?.length || 1) * 16 + 6);
        r.font = { size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        r.alignment = { vertical: 'middle', wrapText: true };
        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(3).font = { size: 9.5, name: 'Consolas', bold: true };
        r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

        for (let i = 1; i <= colCount; i++) {
            r.getCell(i).border = THIN_BORDER;
            if (idx % 2 === 1) {
                r.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        }
    });

    addCorporateSignatures(ws, colCount);

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Bao_Cao_Giao_Dich_Kho_${startDate}_den_${endDate}.xlsx`);
}
