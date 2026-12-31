import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { formatDate, formatTaxRate, computeMainItemNumbers } from '@/lib/utils/formatters';

export async function exportSalesEstimateExcel(
    estimate: any,
    settings?: Record<string, string>
) {
    const wb = new ExcelJS.Workbook();
    wb.creator = settings?.COMPANY_NAME || 'TSOL ERP';
    wb.lastModifiedBy = settings?.COMPANY_NAME || 'TSOL ERP';
    wb.created = new Date();
    wb.modified = new Date();

    const ws = wb.addWorksheet('BaoGia', {
        views: [{ showGridLines: true }],
        pageSetup: {
            paperSize: 9, // A4
            orientation: estimate.templateType === 'PROJECT_BREAKDOWN' ? 'landscape' : 'portrait',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
        },
    });

    let headers: string[] = [];
    let colCount = 7;
    let columnsConfig: any[] = [];

    if (estimate.templateType === 'PROJECT_BREAKDOWN') {
        headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Hãng SX', 'Bảo Hành', 'SL', 'ĐVT', 'Đ.Giá Vật Tư', 'Đ.Giá N.Công', 'Tiền Vật Tư', 'Tiền N.Công'];
        colCount = 10;
        columnsConfig = [
            { key: 'col1', width: 6 },
            { key: 'col2', width: 38 },
            { key: 'col3', width: 14 },
            { key: 'col4', width: 12 },
            { key: 'col5', width: 10 },
            { key: 'col6', width: 10 },
            { key: 'col7', width: 16 },
            { key: 'col8', width: 16 },
            { key: 'col9', width: 18 },
            { key: 'col10', width: 18 },
        ];
    } else if (estimate.templateType === 'DETAILED') {
        headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Bảo Hành', 'Hãng SX', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
        colCount = 9;
        columnsConfig = [
            { key: 'col1', width: 6 },
            { key: 'col2', width: 36 },
            { key: 'col3', width: 14 },
            { key: 'col4', width: 14 },
            { key: 'col5', width: 10 },
            { key: 'col6', width: 10 },
            { key: 'col7', width: 16 },
            { key: 'col8', width: 12 },
            { key: 'col9', width: 18 },
        ];
    } else if (estimate.templateType === 'WITH_IMAGES') {
        headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'Xuất Xứ', 'Bảo Hành', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
        colCount = 9;
        columnsConfig = [
            { key: 'col1', width: 6 },
            { key: 'col2', width: 36 },
            { key: 'col3', width: 14 },
            { key: 'col4', width: 14 },
            { key: 'col5', width: 10 },
            { key: 'col6', width: 10 },
            { key: 'col7', width: 16 },
            { key: 'col8', width: 12 },
            { key: 'col9', width: 18 },
        ];
    } else {
        headers = ['STT', 'Sản Phẩm / Dịch Vụ', 'SL', 'ĐVT', 'Đơn Giá (VNĐ)', 'Thuế', 'Thành Tiền (VNĐ)'];
        colCount = 7;
        columnsConfig = [
            { key: 'col1', width: 6 },
            { key: 'col2', width: 42 },
            { key: 'col3', width: 10 },
            { key: 'col4', width: 10 },
            { key: 'col5', width: 16 },
            { key: 'col6', width: 12 },
            { key: 'col7', width: 18 },
        ];
    }

    ws.columns = columnsConfig;

    const thinBorder = {
        top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    };

    const companyName = (
        settings?.COMPANY_FULL_NAME ||
        settings?.COMPANY_NAME ||
        settings?.COMPANY_DISPLAY_NAME ||
        'CÔNG TY TNHH GIẢI PHÁP ĐÀO TẠO TRỊNH GIA'
    ).toUpperCase();
    const companyAddress = settings?.COMPANY_ADDRESS || '';
    const companyPhone = settings?.COMPANY_PHONE || '';
    const companyEmail = settings?.COMPANY_EMAIL || '';
    const companyTax = settings?.COMPANY_TAX || settings?.COMPANY_TAX_CODE || '';
    const companyWebsite = settings?.COMPANY_WEBSITE || '';

    ws.mergeCells(1, 1, 1, colCount);
    const cellA1 = ws.getCell('A1');
    cellA1.value = companyName;
    cellA1.font = { bold: true, size: 12, color: { argb: 'FF0F172A' }, name: 'Arial' };
    cellA1.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    ws.getRow(1).height = 24;

    ws.mergeCells(2, 1, 2, colCount);
    const cellA2 = ws.getCell('A2');
    cellA2.value = companyAddress ? `Địa chỉ: ${companyAddress}` : '';
    cellA2.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    cellA2.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    ws.getRow(2).height = 20;

    ws.mergeCells(3, 1, 3, colCount);
    const cellA3 = ws.getCell('A3');
    const contactLine = [
        companyPhone ? `Điện thoại: ${companyPhone}` : '',
        companyEmail ? `Email: ${companyEmail}` : '',
        companyWebsite ? `Website: ${companyWebsite}` : '',
    ]
        .filter(Boolean)
        .join('    |    ');
    cellA3.value = contactLine;
    cellA3.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    cellA3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    ws.getRow(3).height = 18;

    ws.mergeCells(4, 1, 4, colCount);
    const cellA4 = ws.getCell('A4');
    cellA4.value = companyTax ? `Mã số thuế: ${companyTax}` : '';
    cellA4.font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
    cellA4.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    ws.getRow(4).height = 18;

    ws.addRow([]);
    ws.getRow(5).height = 12;

    const titleRowNumber = 6;
    ws.mergeCells(titleRowNumber, 1, titleRowNumber, colCount);
    const titleCell = ws.getCell(`A${titleRowNumber}`);
    titleCell.value = 'BẢNG BÁO GIÁ';
    titleCell.font = { bold: true, size: 16, color: { argb: 'FF0F172A' }, name: 'Arial' };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(titleRowNumber).height = 28;

    const subTitleRowNumber = 7;
    ws.mergeCells(subTitleRowNumber, 1, subTitleRowNumber, colCount);
    const subTitleCell = ws.getCell(`A${subTitleRowNumber}`);
    subTitleCell.value = `Số báo giá: ${estimate.code}    |    Ngày lập: ${formatDate(estimate.date)}${
        estimate.validUntil ? `    |    Hiệu lực đến: ${formatDate(estimate.validUntil)}` : ''
    }`;
    subTitleCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' }, name: 'Arial' };
    subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(subTitleRowNumber).height = 20;

    ws.addRow([]);
    ws.getRow(8).height = 12;

    const addInfoRow = (label: string, value: string, isBold = false) => {
        const row = ws.addRow([]);
        const rowNum = row.number;
        const lineCount = (value || '').split('\n').length;
        row.height = Math.max(22, lineCount * 18);

        ws.mergeCells(rowNum, 1, rowNum, 2);
        const labelCell = row.getCell(1);
        labelCell.value = label;
        labelCell.font = { bold: true, size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
        labelCell.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle', wrapText: true };

        ws.mergeCells(rowNum, 3, rowNum, colCount);
        const valCell = row.getCell(3);
        valCell.value = value;
        valCell.font = { bold: isBold, size: 10, color: { argb: 'FF0F172A' }, name: 'Arial' };
        valCell.alignment = { horizontal: 'left', vertical: lineCount > 1 ? 'top' : 'middle', wrapText: true };

        return row;
    };

    const leadDisplay = estimate.lead?.company || estimate.lead?.contactName || estimate.lead?.name || '';
    addInfoRow('Kính gửi (Khách hàng):', estimate.customer?.name || leadDisplay, true);

    const customerAddress = estimate.customer?.address || estimate.customer?.billingAddress;
    if (customerAddress) addInfoRow('Địa chỉ:', customerAddress);

    if (estimate.customer?.taxCode) addInfoRow('Mã số thuế:', estimate.customer.taxCode);

    const contactName = estimate.customer?.contactName || estimate.customer?.contacts?.[0]?.name || estimate.lead?.contactName;
    const contactPhone = estimate.customer?.phone || estimate.customer?.contacts?.[0]?.phone || estimate.lead?.phone;
    const contactEmail = estimate.customer?.email || estimate.customer?.contacts?.[0]?.email || estimate.lead?.email;
    const contactDetails = [
        contactName ? `Họ tên: ${contactName}` : '',
        contactPhone ? `Điện thoại: ${contactPhone}` : '',
        contactEmail ? `Email: ${contactEmail}` : '',
    ]
        .filter(Boolean)
        .join('    |    ');
    if (contactDetails) addInfoRow('Người liên hệ (KH):', contactDetails);

    const salespersonName = estimate.salesperson?.name || estimate.creator?.name;
    const salespersonEmail = estimate.salesperson?.email || estimate.creator?.email;
    const salespersonPhone = estimate.salesperson?.phone || estimate.creator?.phone;
    const salesDetails = [
        salespersonName ? `Họ tên: ${salespersonName}` : '',
        salespersonPhone ? `Điện thoại: ${salespersonPhone}` : '',
        salespersonEmail ? `Email: ${salespersonEmail}` : '',
    ]
        .filter(Boolean)
        .join('    |    ');
    if (salesDetails) addInfoRow('Người báo giá:', salesDetails);

    if (estimate.notes) addInfoRow('Ghi chú / Điều khoản:', estimate.notes);

    const emptyBeforeTable = ws.addRow([]);
    emptyBeforeTable.height = 10;

    const headerRow = ws.addRow(headers);
    headerRow.height = 26;
    headerRow.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' }, name: 'Arial' };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    for (let i = 1; i <= colCount; i++) {
        const cell = headerRow.getCell(i);
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF0F766E' },
        };
        cell.border = thinBorder;
    }

    const mainItemNumbers = computeMainItemNumbers(estimate.items || []);

    (estimate.items || []).forEach((item: any, index: number) => {
        let rowData: any[] = [];
        const itemName = item.customName || item.product?.name || 'Sản phẩm / Dịch vụ';
        const desc = item.description ? `\n${item.description}` : '';
        const fullTitle = item.isSubItem ? `   ↳ ${itemName}${desc}` : `${itemName}${desc}`;
        const taxDisplay = formatTaxRate(item.taxRate);
        const sttDisplay = item.isSubItem ? '-' : mainItemNumbers[index];

        if (estimate.templateType === 'PROJECT_BREAKDOWN') {
            const totalVatTu = (item.quantity || 0) * (item.unitPrice || 0);
            const totalNhanCong = (item.quantity || 0) * (item.laborPrice || 0);
            rowData = [
                sttDisplay,
                fullTitle,
                item.manufacture || item.product?.brand || '',
                item.warranty || item.product?.warranty || '',
                item.quantity || 0,
                item.unit || item.product?.unit || '',
                item.unitPrice || 0,
                item.laborPrice || 0,
                totalVatTu,
                totalNhanCong,
            ];
        } else if (estimate.templateType === 'DETAILED') {
            rowData = [
                sttDisplay,
                fullTitle,
                item.warranty || (typeof item.product?.warrantyMonths === 'number' && item.product.warrantyMonths > 0 ? `${item.product.warrantyMonths} tháng` : ''),
                item.manufacture || item.product?.brand || '',
                item.quantity || 0,
                item.unit || item.product?.unit || '',
                item.unitPrice || 0,
                taxDisplay,
                item.totalPrice || 0,
            ];
        } else if (estimate.templateType === 'WITH_IMAGES') {
            rowData = [
                sttDisplay,
                fullTitle,
                item.origin || '',
                item.warranty || item.product?.warranty || '',
                item.quantity || 0,
                item.unit || item.product?.unit || '',
                item.unitPrice || 0,
                taxDisplay,
                item.totalPrice || 0,
            ];
        } else {
            rowData = [
                sttDisplay,
                fullTitle,
                item.quantity || 0,
                item.unit || item.product?.unit || '',
                item.unitPrice || 0,
                taxDisplay,
                item.totalPrice || 0,
            ];
        }

        const row = ws.addRow(rowData);
        row.font = { size: 10, name: 'Arial', color: item.isSubItem ? { argb: 'FF475569' } : { argb: 'FF0F172A' } };
        row.alignment = { vertical: 'middle', wrapText: true };

        for (let i = 1; i <= colCount; i++) {
            row.getCell(i).border = thinBorder;
        }

        if (estimate.templateType === 'PROJECT_BREAKDOWN') {
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(5).numFmt = '#,##0.##';
            row.getCell(7).numFmt = '#,##0';
            row.getCell(8).numFmt = '#,##0';
            row.getCell(9).numFmt = '#,##0';
            row.getCell(10).numFmt = '#,##0';
        } else if (estimate.templateType === 'DETAILED' || estimate.templateType === 'WITH_IMAGES') {
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(5).numFmt = '#,##0.##';
            row.getCell(7).numFmt = '#,##0';
            row.getCell(9).numFmt = '#,##0';
        } else {
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(3).numFmt = '#,##0.##';
            row.getCell(5).numFmt = '#,##0';
            row.getCell(7).numFmt = '#,##0';
        }
    });

    const addSummary = (label: string, value: number, bold = false) => {
        const r = ws.addRow([]);
        r.height = 24;
        ws.mergeCells(r.number, 1, r.number, colCount - 1);
        r.getCell(1).value = label;
        r.getCell(colCount).value = value;

        const labelCell = r.getCell(1);
        labelCell.alignment = { horizontal: 'right', vertical: 'middle' };
        labelCell.font = { bold, size: bold ? 11 : 10, name: 'Arial', color: bold ? { argb: 'FF0F172A' } : { argb: 'FF334155' } };

        const valCell = r.getCell(colCount);
        valCell.numFmt = '#,##0';
        valCell.alignment = { horizontal: 'right', vertical: 'middle' };
        valCell.font = { bold, size: bold ? 11 : 10, name: 'Arial', color: bold ? { argb: 'FF0F172A' } : { argb: 'FF334155' } };

        if (bold) {
            for (let i = 1; i <= colCount; i++) {
                r.getCell(i).fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: 'FFF1F5F9' },
                };
            }
        }

        for (let i = 1; i <= colCount; i++) {
            r.getCell(i).border = thinBorder;
        }
        return r;
    };

    if (estimate.templateType === 'PROJECT_BREAKDOWN') {
        let sumVatTu = 0;
        let sumNhanCong = 0;
        (estimate.items || []).forEach((i: any) => {
            sumVatTu += (i.quantity || 0) * (i.unitPrice || 0);
            sumNhanCong += (i.quantity || 0) * (i.laborPrice || 0);
        });
        addSummary('Tổng Cộng Tiền Vật Tư:', sumVatTu);
        addSummary('Tổng Cộng Tiền Nhân Công:', sumNhanCong);
        addSummary('Tổng Cộng Trước Thuế:', sumVatTu + sumNhanCong);
        addSummary('Tiền Thuế (VAT):', estimate.taxAmount || 0);
        addSummary('TỔNG CỘNG THANH TOÁN:', estimate.totalAmount || 0, true);
    } else {
        addSummary('Tổng Tiền Trước Thuế:', estimate.subTotal || 0);
        addSummary('Tiền Thuế (VAT):', estimate.taxAmount || 0);
        addSummary('TỔNG CỘNG THANH TOÁN:', estimate.totalAmount || 0, true);
    }

    ws.addRow([]);
    ws.addRow([]);

    const payHeaderRow = ws.addRow(['THÔNG TIN THANH TOÁN / CHUYỂN KHOẢN:']);
    ws.mergeCells(payHeaderRow.number, 1, payHeaderRow.number, colCount);
    payHeaderRow.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF0F172A' }, name: 'Arial' };
    payHeaderRow.height = 20;

    if (settings?.BANK_INFO_CONTENT) {
        settings.BANK_INFO_CONTENT.split('\n').forEach((line: string) => {
            if (line.trim()) {
                const r = ws.addRow([line.trim()]);
                ws.mergeCells(r.number, 1, r.number, colCount);
                r.getCell(1).font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial' };
                r.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            }
        });
    } else {
        const r = ws.addRow(['Vui lòng chuyển khoản theo thông tin hợp đồng hoặc liên hệ bộ phận kế toán để được hỗ trợ.']);
        ws.mergeCells(r.number, 1, r.number, colCount);
        r.getCell(1).font = { size: 10, color: { argb: 'FF334155' }, name: 'Arial', italic: true };
    }

    ws.addRow([]);
    ws.addRow([]);

    const sigRow = ws.addRow([]);
    sigRow.height = 22;
    const mid = Math.floor(colCount / 2);

    ws.mergeCells(sigRow.number, 1, sigRow.number, mid);
    const khCell = sigRow.getCell(1);
    khCell.value = 'XÁC NHẬN CỦA KHÁCH HÀNG';
    khCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
    khCell.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(sigRow.number, mid + 1, sigRow.number, colCount);
    const ctCell = sigRow.getCell(mid + 1);
    ctCell.value = 'ĐẠI DIỆN CÔNG TY';
    ctCell.font = { bold: true, size: 10, name: 'Arial', color: { argb: 'FF0F172A' } };
    ctCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const subSigRow = ws.addRow([]);
    subSigRow.height = 18;
    ws.mergeCells(subSigRow.number, 1, subSigRow.number, mid);
    const subKh = subSigRow.getCell(1);
    subKh.value = '(Ký, ghi rõ họ tên)';
    subKh.font = { italic: true, size: 9, name: 'Arial', color: { argb: 'FF64748B' } };
    subKh.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells(subSigRow.number, mid + 1, subSigRow.number, colCount);
    const subCt = subSigRow.getCell(mid + 1);
    subCt.value = '(Ký, đóng dấu, ghi rõ họ tên)';
    subCt.font = { italic: true, size: 9, name: 'Arial', color: { argb: 'FF64748B' } };
    subCt.alignment = { horizontal: 'center', vertical: 'middle' };

    const spaceRow = ws.addRow([]);
    spaceRow.height = 40;

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Bao_Gia_${estimate.code}.xlsx`);
}
