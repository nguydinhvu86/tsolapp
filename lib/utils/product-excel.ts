import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface ParsedProductImportRow {
    rowNumber: number;
    sku: string;
    name: string;
    type: 'PRODUCT' | 'SERVICE';
    groupName: string;
    unit: string;
    importPrice: number;
    salePrice: number;
    taxRate: number;
    warrantyMonths: number;
    minStockLevel: number;
    description: string;
    notes: string;
    validationError?: string;
}

function parseNumberCell(val: unknown, fallback = 0): number {
    if (val === null || val === undefined || val === '') return fallback;
    if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
    const str = String(val).trim();
    if (!str) return fallback;
    // Strip currency symbols, spaces, thousand separators (commas or dots when followed by 3 digits)
    const cleaned = str
        .replace(/[^\d.,-]/g, '')
        .replace(/\.(?=\d{3}(\D|$))/g, '')
        .replace(/,/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : fallback;
}

function parseTaxRateCell(val: unknown): number {
    if (val === null || val === undefined || val === '') return 0;
    const str = String(val).trim().toUpperCase();
    if (str === 'KCT' || str === '-1' || str.includes('KHÔNG CHỊU')) return -1;
    const num = parseNumberCell(str.replace('%', ''), 0);
    if ([-1, 0, 5, 8, 10].includes(num)) return num;
    return Math.max(0, Math.min(100, num));
}

function parseTypeCell(val: unknown): 'PRODUCT' | 'SERVICE' {
    const str = String(val || '').trim().toLowerCase();
    if (
        str === 'service' ||
        str.includes('dịch vụ') ||
        str.includes('dich vu') ||
        str.includes('bản quyền') ||
        str.includes('ban quyen') ||
        str === 'dv'
    ) {
        return 'SERVICE';
    }
    return 'PRODUCT';
}

function parseWarrantyCell(val: unknown): number {
    if (val === null || val === undefined || val === '') return 12;
    const str = String(val).trim().toUpperCase();
    if (str === 'KBH' || str === '0' || str.includes('KHÔNG')) return 0;
    const num = Math.round(parseNumberCell(str, 12));
    return Math.max(0, Math.min(120, num));
}

function cellToString(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object' && val !== null) {
        if ('richText' in (val as any) && Array.isArray((val as any).richText)) {
            return (val as any).richText.map((r: any) => r.text || '').join('').trim();
        }
        if ('text' in (val as any)) {
            return String((val as any).text || '').trim();
        }
        if ('result' in (val as any)) {
            return String((val as any).result ?? '').trim();
        }
    }
    return String(val).trim();
}

export async function downloadProductImportTemplate() {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('DanhSachSanPham', {
        views: [{ state: 'frozen', ySplit: 1 }],
    });

    const columns = [
        { header: 'Mã SKU (*)', key: 'sku', width: 18 },
        { header: 'Tên sản phẩm / Dịch vụ (*)', key: 'name', width: 38 },
        { header: 'Loại (PRODUCT/SERVICE)', key: 'type', width: 22 },
        { header: 'Nhóm sản phẩm', key: 'groupName', width: 22 },
        { header: 'Đơn vị tính (*)', key: 'unit', width: 15 },
        { header: 'Giá nhập (VNĐ)', key: 'importPrice', width: 16 },
        { header: 'Giá bán (VNĐ) (*)', key: 'salePrice', width: 18 },
        { header: 'Thuế GTGT (%)', key: 'taxRate', width: 14 },
        { header: 'Bảo hành (tháng)', key: 'warrantyMonths', width: 16 },
        { header: 'Tồn tối thiểu', key: 'minStockLevel', width: 14 },
        { header: 'Mô tả / Thông số kỹ thuật', key: 'description', width: 34 },
        { header: 'Ghi chú nội bộ', key: 'notes', width: 26 },
    ];
    ws.columns = columns;

    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'medium', color: { argb: 'FF0F766E' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
    });

    const sampleRows = [
        {
            sku: 'YEA-T30P',
            name: 'Điện thoại IP Yealink SIP-T30P (PoE)',
            type: 'PRODUCT',
            groupName: 'Điện thoại IP',
            unit: 'Cái',
            importPrice: 850000,
            salePrice: 1150000,
            taxRate: 8,
            warrantyMonths: 12,
            minStockLevel: 5,
            description: 'Hỗ trợ 1 tài khoản SIP, màn hình LCD 2.3 inch, tích hợp nguồn PoE',
            notes: 'Hàng nhập chính hãng, gắn serial khi xuất',
        },
        {
            sku: 'CAP-CAT6-AMP',
            name: 'Cáp mạng Cat6 Commscope (Thùng 305m)',
            type: 'PRODUCT',
            groupName: 'Vật tư mạng',
            unit: 'Thùng',
            importPrice: 2100000,
            salePrice: 2650000,
            taxRate: 10,
            warrantyMonths: 0,
            minStockLevel: 3,
            description: 'Cáp đồng nguyên chất 23AWG, lõi chữ thập chống nhiễu',
            notes: 'Không bảo hành (KBH)',
        },
        {
            sku: 'DV-CAIDAT-ERP',
            name: 'Dịch vụ triển khai & cài đặt hệ thống ERP',
            type: 'SERVICE',
            groupName: 'Dịch vụ CNTT',
            unit: 'Gói',
            importPrice: 0,
            salePrice: 15000000,
            taxRate: 8,
            warrantyMonths: 12,
            minStockLevel: 0,
            description: 'Khảo sát, cấu hình, đào tạo vận hành và hỗ trợ kỹ thuật 12 tháng',
            notes: 'Dịch vụ không quản tồn kho',
        },
    ];

    sampleRows.forEach((rowData) => {
        const row = ws.addRow(rowData);
        row.height = 24;
        row.font = { size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        row.alignment = { vertical: 'middle', wrapText: true };
        row.getCell(6).numFmt = '#,##0';
        row.getCell(7).numFmt = '#,##0';
        row.eachCell((cell) => {
            cell.border = {
                top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            };
        });
    });

    // Sheet 2: Instructions
    const guide = wb.addWorksheet('HuongDan');
    guide.columns = [
        { header: 'Cột dữ liệu', key: 'col', width: 28 },
        { header: 'Bắt buộc', key: 'req', width: 12 },
        { header: 'Hướng dẫn nhập liệu', key: 'desc', width: 72 },
    ];
    const gHeader = guide.getRow(1);
    gHeader.height = 26;
    gHeader.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    gHeader.eachCell((c) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const guideRows = [
        ['Mã SKU (*)', 'Có', 'Mã định danh duy nhất của sản phẩm/dịch vụ (tự động viết HOA). Nếu trùng mã đã có, hệ thống sẽ cảnh báo để bạn chọn Bỏ qua hoặc Cập nhật đè.'],
        ['Tên sản phẩm / Dịch vụ (*)', 'Có', 'Tên đầy đủ của mặt hàng. Nếu trùng tên với mặt hàng đã có, hệ thống cũng sẽ cảnh báo để bạn xử lý.'],
        ['Loại (PRODUCT/SERVICE)', 'Không', 'Nhập PRODUCT (hoặc "Sản phẩm") cho hàng vật lý quản tồn kho; nhập SERVICE (hoặc "Dịch vụ") cho dịch vụ/bản quyền. Mặc định: PRODUCT.'],
        ['Nhóm sản phẩm', 'Không', 'Tên nhóm hàng. Nếu nhóm chưa tồn tại trong hệ thống sẽ tự động được tạo mới.'],
        ['Đơn vị tính (*)', 'Có', 'VD: Cái, Bộ, Chiếc, Thùng, Gói, Bản quyền... Mặc định: Cái.'],
        ['Giá nhập (VNĐ)', 'Không', 'Nhập số nguyên (VD: 850000). Mặc định: 0.'],
        ['Giá bán (VNĐ) (*)', 'Có', 'Nhập số nguyên (VD: 1150000). Mặc định: 0.'],
        ['Thuế GTGT (%)', 'Không', 'Nhập 0, 5, 8, 10 hoặc KCT (Không chịu thuế). Mặc định: 0.'],
        ['Bảo hành (tháng)', 'Không', 'Nhập số tháng bảo hành (VD: 12, 24, 36) hoặc 0 / KBH nếu không bảo hành. Mặc định: 12.'],
        ['Tồn tối thiểu', 'Không', 'Ngưỡng cảnh báo tồn kho thấp cho sản phẩm vật lý. Mặc định: 0.'],
        ['Mô tả / Thông số kỹ thuật', 'Không', 'Thông số chi tiết của sản phẩm/dịch vụ.'],
        ['Ghi chú nội bộ', 'Không', 'Ghi chú dành cho nhân viên kho / kỹ thuật.'],
    ];
    guideRows.forEach(([col, req, desc]) => {
        const r = guide.addRow({ col, req, desc });
        r.height = 24;
        r.font = { size: 10, name: 'Arial' };
        r.alignment = { vertical: 'middle', wrapText: true };
        r.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), 'Mau_Import_San_Pham_TSOL.xlsx');
}

export async function exportProductsToExcel(
    products: any[],
    options?: { canViewImportPrice?: boolean; filename?: string }
) {
    const canViewImportPrice = options?.canViewImportPrice ?? true;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TSOL ERP';
    wb.created = new Date();

    const ws = wb.addWorksheet('DanhSachSanPham', {
        views: [{ state: 'frozen', ySplit: 1 }],
    });

    const columns: Partial<ExcelJS.Column>[] = [
        { header: 'Mã SKU (*)', key: 'sku', width: 18 },
        { header: 'Tên sản phẩm / Dịch vụ (*)', key: 'name', width: 38 },
        { header: 'Loại (PRODUCT/SERVICE)', key: 'type', width: 20 },
        { header: 'Nhóm sản phẩm', key: 'groupName', width: 22 },
        { header: 'Đơn vị tính (*)', key: 'unit', width: 14 },
    ];
    if (canViewImportPrice) {
        columns.push({ header: 'Giá nhập (VNĐ)', key: 'importPrice', width: 16 });
    }
    columns.push(
        { header: 'Giá bán (VNĐ) (*)', key: 'salePrice', width: 18 },
        { header: 'Thuế GTGT (%)', key: 'taxRate', width: 14 },
        { header: 'Bảo hành (tháng)', key: 'warrantyMonths', width: 16 },
        { header: 'Tồn tối thiểu', key: 'minStockLevel', width: 14 },
        { header: 'Tổng tồn kho', key: 'totalStock', width: 14 },
        { header: 'Mô tả / Thông số kỹ thuật', key: 'description', width: 34 },
        { header: 'Ghi chú nội bộ', key: 'notes', width: 26 }
    );

    ws.columns = columns;

    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    headerRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'medium', color: { argb: 'FF0F766E' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
    });

    products.forEach((p, idx) => {
        const totalStock = (p.inventories || []).reduce(
            (sum: number, inv: any) => sum + (Number(inv.quantity) || 0),
            0
        );
        const rowObj: Record<string, any> = {
            sku: p.sku || '',
            name: p.name || '',
            type: (p.type || 'PRODUCT').toUpperCase(),
            groupName: p.group?.name || '',
            unit: p.unit || 'Cái',
            salePrice: Number(p.salePrice) || 0,
            taxRate: p.taxRate === -1 ? 'KCT' : (Number(p.taxRate) || 0),
            warrantyMonths: p.warrantyMonths !== undefined && p.warrantyMonths !== null ? p.warrantyMonths : 12,
            minStockLevel: Number(p.minStockLevel) || 0,
            totalStock: (p.type || '').toUpperCase() === 'SERVICE' ? '-' : totalStock,
            description: p.description || '',
            notes: p.notes || '',
        };
        if (canViewImportPrice) {
            rowObj.importPrice = Number(p.importPrice) || 0;
        }

        const row = ws.addRow(rowObj);
        row.height = 22;
        row.font = { size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
        row.alignment = { vertical: 'middle', wrapText: true };

        if (canViewImportPrice) {
            row.getCell('importPrice').numFmt = '#,##0';
            row.getCell('importPrice').alignment = { horizontal: 'right', vertical: 'middle' };
        }
        row.getCell('salePrice').numFmt = '#,##0';
        row.getCell('salePrice').alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell('type').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('unit').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('taxRate').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('warrantyMonths').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('minStockLevel').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('totalStock').alignment = { horizontal: 'center', vertical: 'middle' };

        row.eachCell((cell) => {
            cell.border = {
                top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            };
            if (idx % 2 === 1) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        });
    });

    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), options?.filename || `Danh_Muc_San_Pham_${todayStr}.xlsx`);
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

export async function parseProductsFromExcel(file: File): Promise<ParsedProductImportRow[]> {
    const arrayBuffer = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const ws = wb.getWorksheet('DanhSachSanPham') || wb.worksheets[0];
    if (!ws) {
        throw new Error('Không tìm thấy sheet dữ liệu trong file Excel.');
    }

    // Detect header column indices flexibly
    const headerRow = ws.getRow(1);
    const colMap: Record<string, number> = {};

    headerRow.eachCell((cell, colNumber) => {
        const key = normalizeHeaderKey(cellToString(cell.value));
        if (!key) return;
        if (key.includes('sku') || key === 'ma' || key.includes('masanpham') || key.includes('mahang')) {
            colMap.sku = colNumber;
        } else if (key.includes('tensanpham') || key.includes('tenmathang') || key === 'ten' || key === 'name') {
            colMap.name = colNumber;
        } else if (key.includes('loai') || key === 'type') {
            colMap.type = colNumber;
        } else if (key.includes('nhom') || key.includes('group') || key.includes('danhmuc')) {
            colMap.groupName = colNumber;
        } else if (key.includes('donvi') || key === 'dvt' || key === 'unit') {
            colMap.unit = colNumber;
        } else if (key.includes('gianhap') || key.includes('importprice') || key.includes('giavon')) {
            colMap.importPrice = colNumber;
        } else if (key.includes('giaban') || key.includes('saleprice') || key === 'gia') {
            colMap.salePrice = colNumber;
        } else if (key.includes('thue') || key.includes('vat') || key.includes('tax')) {
            colMap.taxRate = colNumber;
        } else if (key.includes('baohanh') || key.includes('warranty')) {
            colMap.warrantyMonths = colNumber;
        } else if (key.includes('tontoithieu') || key.includes('minstock') || key.includes('dinhmuc')) {
            colMap.minStockLevel = colNumber;
        } else if (key.includes('mota') || key.includes('thongso') || key.includes('desc')) {
            colMap.description = colNumber;
        } else if (key.includes('ghichu') || key.includes('note')) {
            colMap.notes = colNumber;
        }
    });

    // Fallback to standard template positional mapping if headers weren't matched
    if (!colMap.sku && !colMap.name) {
        colMap.sku = 1;
        colMap.name = 2;
        colMap.type = 3;
        colMap.groupName = 4;
        colMap.unit = 5;
        colMap.importPrice = 6;
        colMap.salePrice = 7;
        colMap.taxRate = 8;
        colMap.warrantyMonths = 9;
        colMap.minStockLevel = 10;
        colMap.description = 11;
        colMap.notes = 12;
    }

    const rows: ParsedProductImportRow[] = [];

    ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        const getVal = (field: string) => (colMap[field] ? row.getCell(colMap[field]).value : undefined);

        const sku = cellToString(getVal('sku')).toUpperCase().replace(/\s+/g, '');
        const name = cellToString(getVal('name'));

        // Skip completely empty rows
        if (!sku && !name) return;

        const type = parseTypeCell(getVal('type'));
        const groupName = cellToString(getVal('groupName'));
        const unit = cellToString(getVal('unit')) || 'Cái';
        const importPrice = Math.max(0, parseNumberCell(getVal('importPrice'), 0));
        const salePrice = Math.max(0, parseNumberCell(getVal('salePrice'), 0));
        const taxRate = parseTaxRateCell(getVal('taxRate'));
        const warrantyMonths = parseWarrantyCell(getVal('warrantyMonths'));
        const minStockLevel = type === 'SERVICE' ? 0 : Math.max(0, Math.round(parseNumberCell(getVal('minStockLevel'), 0)));
        const description = cellToString(getVal('description'));
        const notes = cellToString(getVal('notes'));

        let validationError: string | undefined;
        if (!sku) {
            validationError = 'Thiếu mã SKU';
        } else if (!name) {
            validationError = 'Thiếu tên sản phẩm / dịch vụ';
        }

        rows.push({
            rowNumber,
            sku,
            name,
            type,
            groupName,
            unit,
            importPrice,
            salePrice,
            taxRate,
            warrantyMonths,
            minStockLevel,
            description,
            notes,
            validationError,
        });
    });

    return rows;
}
