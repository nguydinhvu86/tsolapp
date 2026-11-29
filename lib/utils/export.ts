import * as XLSX from 'xlsx';

/**
 * Neutralizes CSV/Excel formula injection (DDE / spreadsheet macro formulas)
 * by prefixing string values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.
 */
export function sanitizeExportCell(value: any): any {
    if (typeof value === 'string' && value.length > 0) {
        const firstChar = value.charAt(0);
        if (
            firstChar === '=' ||
            firstChar === '+' ||
            firstChar === '-' ||
            firstChar === '@' ||
            firstChar === '\t' ||
            firstChar === '\r'
        ) {
            return `'${value}`;
        }
    }
    return value;
}

function sanitizeExportRow(row: Record<string, any>): Record<string, any> {
    if (!row || typeof row !== 'object') return row;
    const sanitized: Record<string, any> = {};
    for (const [key, val] of Object.entries(row)) {
        sanitized[key] = sanitizeExportCell(val);
    }
    return sanitized;
}

/**
 * Downloads an array of objects as an Excel file.
 * @param data Array of objects representing rows in the Excel sheet
 * @param filename Name of the downloaded file (without extension)
 */
export const exportToExcel = (data: any[], filename: string) => {
    if (!data || data.length === 0) {
        alert("Không có dữ liệu để xuất.");
        return;
    }
    const sanitizedData = data.map((row) => sanitizeExportRow(row));
    const worksheet = XLSX.utils.json_to_sheet(sanitizedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
    XLSX.writeFile(workbook, `${filename}.xlsx`);
};

/**
 * Trigger a print action on the browser which allows saving as PDF.
 * This is a lightweight alternative to full PDF generation libraries,
 * which relies on browser's native print-to-PDF capabilities.
 */
export const exportToPDF = () => {
    window.print();
};
