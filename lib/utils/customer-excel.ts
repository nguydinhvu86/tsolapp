import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { ReportCompanyMeta } from './inventory-report-excel';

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
    bottom: { style: 'medium', color: { argb: 'FF0F766E' } },
    right: { style: 'thin', color: { argb: 'FF5EEAD4' } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: 'FF0F766E' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'double', color: { argb: 'FF0F766E' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } },
};

export interface ParsedCustomerImportRow {
    rowNumber: number;
    code: string;
    name: string;
    shortName: string;
    taxCode: string;
    groupName: string;
    contactName: string;
    phone: string;
    email: string;
    address: string;
    website: string;
    businessType: string;
    paymentTerms: string;
    creditLimit: number;
    bankAccount: string;
    bankName: string;
    internalNotes: string;
    validationError?: string;
}

function cellToString(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object' && val !== null) {
        if ('richText' in (val as any) && Array.isArray((val as any).richText)) {
            return (val as any).richText.map((r: any) => r.text || '').join('').trim();
        }
        if ('text' in (val as any)) return String((val as any).text || '').trim();
        if ('result' in (val as any)) return String((val as any).result ?? '').trim();
    }
    return String(val).trim();
}

function parseNumberCell(val: unknown, fallback = 0): number {
    if (val === null || val === undefined || val === '') return fallback;
    if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
    const str = String(val).trim();
    if (!str) return fallback;
    const cleaned = str
        .replace(/[^\d.,-]/g, '')
        .replace(/\.(?=\d{3}(\D|$))/g, '')
        .replace(/,/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : fallback;
}

function normalizeHeaderKey(raw: string): string {
    return raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

function formatDateTimeVi(d: Date) {
    return new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
}

/**
 * 1. TẢI FILE MẪU IMPORT KHÁCH HÀNG (CHUẨN EXCEL)
 */
export async function downloadCustomerImportTemplate() {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('DanhSachKhachHang', {
        views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
    });

    ws.columns = [
        { header: 'Mã KH (Tự sinh nếu trống)', key: 'code', width: 20 },
        { header: 'Tên khách hàng / Công ty (*)', key: 'name', width: 38 },
        { header: 'Tên viết tắt', key: 'shortName', width: 18 },
        { header: 'Mã số thuế', key: 'taxCode', width: 16 },
        { header: 'Nhóm khách hàng', key: 'groupName', width: 20 },
        { header: 'Người liên hệ', key: 'contactName', width: 22 },
        { header: 'Số điện thoại', key: 'phone', width: 16 },
        { header: 'Email', key: 'email', width: 26 },
        { header: 'Địa chỉ', key: 'address', width: 38 },
        { header: 'Loại hình (B2B/B2C)', key: 'businessType', width: 18 },
        { header: 'Điều khoản thanh toán', key: 'paymentTerms', width: 22 },
        { header: 'Hạn mức tín dụng (VNĐ)', key: 'creditLimit', width: 20 },
        { header: 'Số tài khoản NH', key: 'bankAccount', width: 18 },
        { header: 'Tên ngân hàng', key: 'bankName', width: 20 },
        { header: 'Ghi chú nội bộ', key: 'internalNotes', width: 28 },
    ];

    const hRow = ws.getRow(1);
    hRow.height = 28;
    for (let i = 1; i <= 15; i++) {
        const c = hRow.getCell(i);
        c.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        c.border = HEADER_BORDER;
    }

    const sampleRows = [
        {
            code: 'KH-001',
            name: 'CÔNG TY TNHH CÔNG NGHỆ ABC VIỆT NAM',
            shortName: 'ABC Tech',
            taxCode: '0312345678',
            groupName: 'Khách hàng VIP',
            contactName: 'Nguyễn Văn An',
            phone: '0901234567',
            email: 'an.nguyen@abctech.vn',
            address: '123 Nguyễn Thị Minh Khai, Quận 1, TP. Hồ Chí Minh',
            businessType: 'Doanh nghiệp',
            paymentTerms: 'Công nợ 30 ngày',
            creditLimit: 200000000,
            bankAccount: '1040058899',
            bankName: 'Vietcombank',
            internalNotes: 'Khách hàng chiến lược, ưu tiên giao hàng nhanh',
        },
        {
            code: '',
            name: 'CÔNG TY CỔ PHẦN THƯƠNG MẠI MINH PHÁT',
            shortName: 'Minh Phát',
            taxCode: '3701987654',
            groupName: 'Đại lý phân phối',
            contactName: 'Trần Thị Bích',
            phone: '0918765432',
            email: 'ketoan@minhphat.com.vn',
            address: 'Số 45 Đại lộ Bình Dương, Thủ Dầu Một, Bình Dương',
            businessType: 'Doanh nghiệp',
            paymentTerms: 'Thanh toán ngay',
            creditLimit: 50000000,
            bankAccount: '',
            bankName: '',
            internalNotes: 'Để trống Mã KH hệ thống sẽ tự sinh mã',
        },
        {
            code: 'KH-LE-01',
            name: 'Anh Lê Hoàng Nam',
            shortName: 'Anh Nam',
            taxCode: '',
            groupName: 'Khách lẻ',
            contactName: 'Lê Hoàng Nam',
            phone: '0987654321',
            email: 'hoangnam@gmail.com',
            address: '78 Lý Thường Kiệt, Quận Tân Bình, TP. HCM',
            businessType: 'Cá nhân',
            paymentTerms: 'Thanh toán khi nhận hàng',
            creditLimit: 0,
            bankAccount: '',
            bankName: '',
            internalNotes: '',
        },
    ];

    sampleRows.forEach((rowObj, idx) => {
        const r = ws.addRow(rowObj);
        r.height = 24;
        for (let i = 1; i <= 15; i++) {
            const c = r.getCell(i);
            c.font = { size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
            c.alignment = { vertical: 'middle', wrapText: true };
            c.border = THIN_BORDER;
            if (idx % 2 === 1) {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        }
        r.getCell(12).numFmt = '#,##0';
        r.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
    });

    // Sheet 2: Instructions
    const guide = wb.addWorksheet('HuongDan');
    guide.columns = [
        { header: 'Cột dữ liệu', key: 'col', width: 28 },
        { header: 'Bắt buộc', key: 'req', width: 12 },
        { header: 'Hướng dẫn nhập liệu', key: 'desc', width: 72 },
    ];
    const gh = guide.getRow(1);
    gh.height = 26;
    for (let i = 1; i <= 3; i++) {
        gh.getCell(i).font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        gh.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        gh.getCell(i).alignment = { horizontal: 'center', vertical: 'middle' };
    }

    const guideRows = [
        ['Mã KH', 'Không', 'Mã định danh duy nhất (VD: KH-001). Nếu để trống hệ thống sẽ tự sinh mã mới. Nếu trùng Mã KH đã có, hệ thống sẽ cảnh báo để bạn chọn Bỏ qua hoặc Cập nhật.'],
        ['Tên khách hàng / Công ty (*)', 'Có', 'Tên đầy đủ của khách hàng hoặc doanh nghiệp (bắt buộc).'],
        ['Mã số thuế', 'Không', 'Mã số thuế doanh nghiệp. Hệ thống tự kiểm tra trùng MST với khách hàng đang có.'],
        ['Nhóm khách hàng', 'Không', 'Tên nhóm khách hàng (VD: Khách hàng VIP, Đại lý, Khách lẻ...). Nếu nhóm chưa có sẽ tự động được tạo mới.'],
        ['Số điện thoại & Email', 'Không', 'Thông tin liên hệ chính. Hệ thống cũng tự đối chiếu trùng SĐT / Email để tránh tạo trùng hồ sơ khách hàng.'],
        ['Hạn mức tín dụng (VNĐ)', 'Không', 'Nhập số nguyên (VD: 100000000). Mặc định: 0.'],
    ];
    guideRows.forEach(([col, req, desc]) => {
        const r = guide.addRow({ col, req, desc });
        r.height = 24;
        for (let i = 1; i <= 3; i++) {
            r.getCell(i).font = { size: 9.5, name: 'Arial' };
            r.getCell(i).alignment = { vertical: 'middle', wrapText: true, horizontal: i === 2 ? 'center' : 'left' };
            r.getCell(i).border = THIN_BORDER;
        }
    });

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: XLSX_MIME }), 'Mau_Import_Khach_Hang_TSOL.xlsx');
}

/**
 * 2. XUẤT EXCEL DANH SÁCH KHÁCH HÀNG CHUẨN DOANH NGHIỆP (BỐ CỤC CHUYÊN NGHIỆP)
 */
export async function exportCustomersToExcel(params: {
    customers: any[];
    company?: ReportCompanyMeta;
    filterLabel?: string;
}) {
    const { customers, company, filterLabel } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = company?.name || 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('DanhSachKhachHang', {
        views: [{ showGridLines: true, state: 'frozen', ySplit: 9 }],
        pageSetup: {
            paperSize: 9,
            orientation: 'landscape',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
            printTitlesRow: '9:9',
        },
    });

    const colCount = 15;
    ws.columns = [
        { width: 6 },  // 1 STT
        { width: 15 }, // 2 Mã KH
        { width: 38 }, // 3 Tên KH
        { width: 18 }, // 4 Tên viết tắt
        { width: 16 }, // 5 MST
        { width: 18 }, // 6 Nhóm KH
        { width: 20 }, // 7 CTV / Giới thiệu
        { width: 20 }, // 8 Người liên hệ
        { width: 15 }, // 9 SĐT
        { width: 26 }, // 10 Email
        { width: 38 }, // 11 Địa chỉ
        { width: 10 }, // 12 Số HĐ
        { width: 19 }, // 13 Doanh thu
        { width: 19 }, // 14 Đã thanh toán
        { width: 19 }, // 15 Công nợ
    ];

    const compName = (company?.fullName || company?.name || 'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA').toUpperCase();
    const compContact = [
        company?.taxCode ? `MST: ${company.taxCode}` : '',
        company?.phone ? `ĐT: ${company.phone}` : '',
        company?.email ? `Email: ${company.email}` : '',
    ]
        .filter(Boolean)
        .join('  •  ');

    // Corporate Header
    ws.mergeCells(1, 1, 1, colCount);
    ws.getCell(1, 1).value = compName;
    ws.getCell(1, 1).font = { bold: true, size: 12, color: { argb: 'FF0F172A' }, name: 'Arial' };
    ws.getRow(1).height = 22;

    if (company?.address) {
        ws.mergeCells(2, 1, 2, colCount);
        ws.getCell(2, 1).value = `Địa chỉ: ${company.address}`;
        ws.getCell(2, 1).font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(2).height = 17;
    }

    if (compContact) {
        ws.mergeCells(3, 1, 3, colCount);
        ws.getCell(3, 1).value = compContact;
        ws.getCell(3, 1).font = { size: 9.5, color: { argb: 'FF475569' }, name: 'Arial' };
        ws.getRow(3).height = 17;
    }

    ws.getRow(4).height = 8;

    ws.mergeCells(5, 1, 5, colCount);
    const titleCell = ws.getCell(5, 1);
    titleCell.value = 'DANH SÁCH KHÁCH HÀNG & TỔNG HỢP DOANH THU - CÔNG NỢ';
    titleCell.font = { bold: true, size: 15, color: { argb: 'FF0F766E' }, name: 'Arial' };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(5).height = 28;

    ws.mergeCells(6, 1, 6, colCount);
    const subCell = ws.getCell(6, 1);
    subCell.value = `Thời điểm xuất báo cáo: ${formatDateTimeVi(new Date())}${filterLabel ? `  |  Bộ lọc: ${filterLabel}` : ''}  |  Tổng số: ${customers.length} khách hàng`;
    subCell.font = { italic: true, size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    subCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(6).height = 19;

    ws.getRow(7).height = 8;
    ws.getRow(8).height = 4;

    // Header Row (Row 9)
    const headers = [
        'STT', 'Mã KH', 'Tên Khách Hàng / Doanh Nghiệp', 'Tên Viết Tắt', 'Mã Số Thuế',
        'Nhóm KH', 'CTV / Giới Thiệu', 'Người Liên Hệ', 'Số Điện Thoại', 'Email',
        'Địa Chỉ', 'Số HĐ', 'Doanh Thu (VNĐ)', 'Đã Thanh Toán (VNĐ)', 'Công Nợ (VNĐ)'
    ];
    const hRow = ws.getRow(9);
    hRow.height = 28;
    headers.forEach((label, i) => {
        const colIdx = i + 1;
        const c = hRow.getCell(colIdx);
        c.value = label;
        c.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        const fillColor =
            colIdx === 13 ? 'FF1D4ED8' :
            colIdx === 14 ? 'FF047857' :
            colIdx === 15 ? 'FFB45309' : 'FF0F766E';
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } };
        c.border = HEADER_BORDER;
    });

    const dataStartRow = 10;
    let totalInv = 0;
    let totalRev = 0;
    let totalPaid = 0;
    let totalDebt = 0;

    customers.forEach((c, idx) => {
        const invCount = Number(c._count?.salesInvoices) || 0;
        const rev = Number(c.revenue) || 0;
        const paid = Number(c.paidAmount) || 0;
        const debt = Math.max(0, Number(c.totalDebt) || 0);

        totalInv += invCount;
        totalRev += rev;
        totalPaid += paid;
        totalDebt += debt;

        const r = ws.addRow([
            idx + 1,
            c.code || '',
            c.name || '',
            c.shortName || '',
            c.taxCode || '',
            c.group?.name || '',
            c.referrer?.name || '',
            c.contactName || '',
            c.phone || '',
            c.email || '',
            c.address || '',
            invCount,
            rev,
            paid,
            debt,
        ]);

        const nameLines = Math.max(1, Math.ceil((c.name || '').length / 34));
        const addrLines = Math.max(1, Math.ceil((c.address || '').length / 34));
        r.height = Math.max(24, Math.max(nameLines, addrLines) * 15 + 8);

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

        r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(1).font = { size: 9.5, name: 'Arial', color: { argb: 'FF64748B' } };
        r.getCell(2).font = { size: 9.5, name: 'Consolas', bold: true, color: { argb: 'FF0F172A' } };
        r.getCell(3).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF0F172A' } };
        r.getCell(5).font = { size: 9.5, name: 'Consolas', color: { argb: 'FF334155' } };
        r.getCell(9).font = { size: 9.5, name: 'Consolas', color: { argb: 'FF334155' } };
        r.getCell(12).alignment = { horizontal: 'center', vertical: 'middle' };
        r.getCell(12).numFmt = '#,##0';

        [13, 14, 15].forEach((col) => {
            r.getCell(col).numFmt = '#,##0';
            r.getCell(col).alignment = { horizontal: 'right', vertical: 'middle' };
        });
        r.getCell(13).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF1D4ED8' } };
        r.getCell(14).font = { size: 9.5, name: 'Arial', bold: true, color: { argb: 'FF047857' } };
        r.getCell(15).font = { size: 9.5, name: 'Arial', bold: debt > 0, color: { argb: debt > 0 ? 'FFB45309' : 'FF94A3B8' } };
    });

    const dataEndRow = dataStartRow + customers.length - 1;
    const totalRow = ws.addRow([
        `TỔNG CỘNG (${customers.length} KHÁCH HÀNG):`, '', '', '', '', '', '', '', '', '', '',
        customers.length > 0 ? { formula: `SUM(L${dataStartRow}:L${dataEndRow})`, result: totalInv } : 0,
        customers.length > 0 ? { formula: `SUM(M${dataStartRow}:M${dataEndRow})`, result: totalRev } : 0,
        customers.length > 0 ? { formula: `SUM(N${dataStartRow}:N${dataEndRow})`, result: totalPaid } : 0,
        customers.length > 0 ? { formula: `SUM(O${dataStartRow}:O${dataEndRow})`, result: totalDebt } : 0,
    ]);
    totalRow.height = 28;
    for (let i = 1; i <= colCount; i++) {
        const cell = totalRow.getCell(i);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDFA' } };
        cell.border = TOTAL_BORDER;
        cell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        cell.alignment = { horizontal: i === 12 ? 'center' : 'right', vertical: 'middle' };
    }
    ws.mergeCells(totalRow.number, 1, totalRow.number, 11);
    totalRow.getCell(12).numFmt = '#,##0';
    [13, 14, 15].forEach((c) => {
        totalRow.getCell(c).numFmt = '#,##0';
    });
    totalRow.getCell(13).font = { bold: true, size: 10.5, name: 'Arial', color: { argb: 'FF1D4ED8' } };
    totalRow.getCell(14).font = { bold: true, size: 10.5, name: 'Arial', color: { argb: 'FF047857' } };
    totalRow.getCell(15).font = { bold: true, size: 10.5, name: 'Arial', color: { argb: 'FFB45309' } };

    // Corporate 3-column signature block
    ws.addRow([]);
    const now = new Date();
    const dateRow = ws.addRow([]);
    ws.mergeCells(dateRow.number, 12, dateRow.number, 15);
    dateRow.getCell(12).value = `Ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`;
    dateRow.getCell(12).font = { italic: true, size: 9.5, name: 'Arial', color: { argb: 'FF334155' } };
    dateRow.getCell(12).alignment = { horizontal: 'center' };

    const roleRow = ws.addRow([]);
    const hintRow = ws.addRow([]);
    roleRow.height = 20;
    hintRow.height = 16;
    [
        { s: 1, e: 5, role: 'NGƯỜI LẬP BIỂU', hint: '(Ký, ghi rõ họ tên)' },
        { s: 6, e: 10, role: 'KẾ TOÁN CÔNG NỢ', hint: '(Ký, ghi rõ họ tên)' },
        { s: 11, e: 15, role: 'GIÁM ĐỐC', hint: '(Ký, đóng dấu, ghi rõ họ tên)' },
    ].forEach(({ s, e, role, hint }) => {
        ws.mergeCells(roleRow.number, s, roleRow.number, e);
        ws.mergeCells(hintRow.number, s, hintRow.number, e);
        roleRow.getCell(s).value = role;
        roleRow.getCell(s).font = { bold: true, size: 9.5, name: 'Arial', color: { argb: 'FF0F172A' } };
        roleRow.getCell(s).alignment = { horizontal: 'center', vertical: 'middle' };
        hintRow.getCell(s).value = hint;
        hintRow.getCell(s).font = { italic: true, size: 8.5, name: 'Arial', color: { argb: 'FF64748B' } };
        hintRow.getCell(s).alignment = { horizontal: 'center', vertical: 'middle' };
    });
    ws.addRow([]).height = 42;

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer], { type: XLSX_MIME }), `Danh_Sach_Khach_Hang_${dateTag}.xlsx`);
}

/**
 * 3. ĐỌC FILE EXCEL IMPORT KHÁCH HÀNG
 */
export async function parseCustomersFromExcel(file: File): Promise<ParsedCustomerImportRow[]> {
    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const ws = wb.getWorksheet('DanhSachKhachHang') || wb.worksheets[0];
    if (!ws) throw new Error('Không tìm thấy sheet dữ liệu trong file Excel.');

    // Auto-detect header row (supports both template Row 1 and exported corporate report Row 9!)
    let headerRowNum = 1;
    let colMap: Record<string, number> = {};

    for (let rNum = 1; rNum <= Math.min(12, ws.rowCount); rNum++) {
        const candidateRow = ws.getRow(rNum);
        const tempMap: Record<string, number> = {};
        candidateRow.eachCell((cell, colNumber) => {
            const key = normalizeHeaderKey(cellToString(cell.value));
            if (!key) return;
            if (key === 'makh' || key.includes('makhachhang') || key === 'code') tempMap.code = colNumber;
            else if (key.includes('tenkhachhang') || key.includes('tencongty') || key === 'name') tempMap.name = colNumber;
            else if (key.includes('tenviettat') || key === 'shortname') tempMap.shortName = colNumber;
            else if (key.includes('masothue') || key === 'mst' || key === 'taxcode') tempMap.taxCode = colNumber;
            else if (key.includes('nhom') || key === 'group') tempMap.groupName = colNumber;
            else if (key.includes('nguoilienhe') || key === 'contactname') tempMap.contactName = colNumber;
            else if (key.includes('dienthoai') || key === 'sdt' || key === 'phone') tempMap.phone = colNumber;
            else if (key.includes('email')) tempMap.email = colNumber;
            else if (key.includes('diachi') || key === 'address') tempMap.address = colNumber;
            else if (key.includes('website')) tempMap.website = colNumber;
            else if (key.includes('loaihinh') || key.includes('businesstype')) tempMap.businessType = colNumber;
            else if (key.includes('dieukhoan') || key.includes('paymentterms')) tempMap.paymentTerms = colNumber;
            else if (key.includes('hanmuc') || key.includes('creditlimit')) tempMap.creditLimit = colNumber;
            else if (key.includes('sotaikhoan') || key === 'bankaccount') tempMap.bankAccount = colNumber;
            else if (key.includes('nganhang') || key === 'bankname') tempMap.bankName = colNumber;
            else if (key.includes('ghichu') || key.includes('note')) tempMap.internalNotes = colNumber;
        });

        if (tempMap.name) {
            headerRowNum = rNum;
            colMap = tempMap;
            break;
        }
    }

    if (!colMap.name) {
        headerRowNum = 1;
        colMap = {
            code: 1, name: 2, shortName: 3, taxCode: 4, groupName: 5,
            contactName: 6, phone: 7, email: 8, address: 9, businessType: 10,
            paymentTerms: 11, creditLimit: 12, bankAccount: 13, bankName: 14, internalNotes: 15,
        };
    }

    const rows: ParsedCustomerImportRow[] = [];

    ws.eachRow((row, rowNumber) => {
        if (rowNumber <= headerRowNum) return;

        const getVal = (field: string) => (colMap[field] ? row.getCell(colMap[field]).value : undefined);

        const code = cellToString(getVal('code')).toUpperCase().replace(/\s+/g, '');
        const name = cellToString(getVal('name'));
        const phone = cellToString(getVal('phone'));
        const taxCode = cellToString(getVal('taxCode'));

        // Skip empty rows & footer total/signature rows from re-imported export sheets
        if (!name && !code && !phone && !taxCode) return;
        const normName = name.toUpperCase();
        if (normName.startsWith('TỔNG CỘNG') || normName.startsWith('NGƯỜI LẬP') || normName.startsWith('NGÀY ')) return;

        const email = cellToString(getVal('email'));
        let validationError: string | undefined;
        if (!name) {
            validationError = 'Thiếu tên khách hàng';
        } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            validationError = 'Email không hợp lệ';
        }

        rows.push({
            rowNumber,
            code,
            name,
            shortName: cellToString(getVal('shortName')),
            taxCode,
            groupName: cellToString(getVal('groupName')),
            contactName: cellToString(getVal('contactName')),
            phone,
            email,
            address: cellToString(getVal('address')),
            website: cellToString(getVal('website')),
            businessType: cellToString(getVal('businessType')),
            paymentTerms: cellToString(getVal('paymentTerms')),
            creditLimit: Math.max(0, parseNumberCell(getVal('creditLimit'), 0)),
            bankAccount: cellToString(getVal('bankAccount')),
            bankName: cellToString(getVal('bankName')),
            internalNotes: cellToString(getVal('internalNotes')),
            validationError,
        });
    });

    return rows;
}
