import { format as dateFnsFormat } from 'date-fns';

export const formatMoney = (amount: number | null | undefined) => {
    if (amount === null || amount === undefined || isNaN(Number(amount))) return '0 ₫';
    const rounded = Math.round(Number(amount));
    const safeAmount = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0
    }).format(safeAmount);
};

/**
 * Returns YYYY-MM-DD in the runtime's local timezone (avoids UTC off-by-1-day shifts in GMT+7).
 */
export const getLocalDateString = (dateInput?: Date | string | null): string => {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

/**
 * Returns YYYY-MM-DDTHH:mm in the runtime's local timezone for datetime-local inputs.
 */
export const getLocalDateTimeString = (dateInput?: Date | string | null): string => {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${getLocalDateString(d)}T${hh}:${min}`;
};

/**
 * Normalizes Vietnamese text (strips diacritics, maps đ/Đ -> d, lowercases) for search/filter matching.
 */
export const normalizeVi = (str?: string | null): string => {
    if (!str) return '';
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
};

export const parseNumber = (val: string | number | null | undefined): number => {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (!val) return 0;
    const clean = String(val).replace(/\s/g, '').replace(/,/g, '.');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
};

export const formatTaxRate = (rate: number | string | null | undefined): string => {
    if (rate === null || rate === undefined || rate === '') return '0%';
    const num = typeof rate === 'string' ? parseFloat(rate) : rate;
    if (num === -1 || String(rate).toUpperCase() === 'KCT') return 'KCT';
    if (num === -2 || String(rate).toUpperCase() === 'KKKNT') return 'KKKNT';
    return `${num}%`;
};

/**
 * Computes sequential 1-based STT numbers for main line items only,
 * returning null for sub-items (isSubItem === true) so numbering goes 1, 2, 3...
 */
export function computeMainItemNumbers(items?: { isSubItem?: boolean | null }[] | null): (number | null)[] {
    let counter = 0;
    return (items || []).map((item) => (item?.isSubItem ? null : ++counter));
}

export const calcPreTaxPrice = (grossPrice: number, taxRate: number): number => {
    if (!grossPrice || isNaN(grossPrice)) return 0;
    if (taxRate <= 0) return Math.round(grossPrice);
    return Math.round(grossPrice / (1 + taxRate / 100));
};

export const calcTaxAmount = (preTaxAmount: number, taxRate: number): number => {
    if (!preTaxAmount || isNaN(preTaxAmount)) return 0;
    if (taxRate <= 0) return 0;
    return Math.round(preTaxAmount * (taxRate / 100));
};

export const formatDate = (dateString: string | Date | undefined | null) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return dateFnsFormat(date, 'dd/MM/yyyy');
};

export const formatDateTime = (dateString: string | Date | undefined | null) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';
    return dateFnsFormat(date, 'dd/MM/yyyy HH:mm');
};

/**
 * Escapes HTML characters in a plain text string to prevent XSS.
 */
export function escapeHtml(text: string): string {
    if (!text) return '';
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/**
 * Finds URLs in a mixed HTML/Text string and converts them to clickable <a> tags.
 * Safely ignores URLs that are already part of existing HTML tags (like href="..." or src="...").
 */
export function autoLinkHtml(htmlOrText: string): string {
    if (!htmlOrText) return '';

    // URL Regex: Matches http://, https://, or www.
    // We want to avoid trailing punctuation like dot or comma at the end of a URL.
    const urlRegex = /(?:https?:\/\/|www\.)[^\s<]+(?=[\s<]|$)/gi;

    const parts = htmlOrText.split(/(<[^>]+>)/g);
    let insideAnchor = false;

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];

        // If it's an HTML tag, pass through
        if (part.startsWith('<')) {
            const lowerPart = part.toLowerCase();
            if (lowerPart.startsWith('<a ') || lowerPart === '<a>') {
                insideAnchor = true;
            } else if (lowerPart === '</a>') {
                insideAnchor = false;
            }
            continue;
        }

        // If it's text and we aren't inside an existing <a> link
        if (!insideAnchor) {
            parts[i] = part.replace(urlRegex, (url) => {
                // Strip trailing punctuation often accidentally included in plain text URLs
                let cleanUrl = url;
                let trailingPunctuation = '';
                if (/[.,;!?\)]$/.test(cleanUrl)) {
                    trailingPunctuation = cleanUrl.charAt(cleanUrl.length - 1);
                    cleanUrl = cleanUrl.slice(0, -1);
                }

                const href = cleanUrl.toLowerCase().startsWith('www.') ? `https://${cleanUrl}` : cleanUrl;
                // Important: adding 'auto-linked' class or inline styles to make it identifiable
                return `<a href="${href}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: underline;">${cleanUrl}</a>${trailingPunctuation}`;
            });
        }
    }

    return parts.join('');
}

/**
 * Convenience function: Escapes plain text for XSS safety, then auto-links URLs, and returns an HTML string.
 * This is safe to use within dangerouslySetInnerHTML for raw text inputs like notes.
 */
export function autoLinkText(plainText: string): string {
    if (!plainText) return '';
    return autoLinkHtml(escapeHtml(plainText));
}

function readThreeDigitsVN(n: number, readZeroHundreds: boolean): string {
    const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const u = n % 10;
    let res = '';
    if (h > 0 || readZeroHundreds) {
        res += digits[h] + ' trăm ';
    }
    if (t > 1) {
        res += digits[t] + ' mươi ';
        if (u === 1) res += 'mốt ';
        else if (u === 4) res += 'tư ';
        else if (u === 5) res += 'lăm ';
        else if (u > 0) res += digits[u] + ' ';
    } else if (t === 1) {
        res += 'mười ';
        if (u === 5) res += 'lăm ';
        else if (u > 0) res += digits[u] + ' ';
    } else if (t === 0 && (h > 0 || readZeroHundreds)) {
        if (u > 0) res += 'lẻ ' + digits[u] + ' ';
    } else if (u > 0) {
        res += digits[u] + ' ';
    }
    return res.trim();
}

/**
 * Đọc số tiền sang chữ tiếng Việt chuẩn kế toán
 */
export function numberToVietnameseWords(num: number | null | undefined): string {
    if (num === null || num === undefined || isNaN(num)) return '';
    if (num === 0) return 'Không đồng chẵn';
    let n = Math.abs(Math.round(num));
    const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
    const groups: number[] = [];
    while (n > 0) {
        groups.push(n % 1000);
        n = Math.floor(n / 1000);
    }
    const words: string[] = [];
    for (let i = groups.length - 1; i >= 0; i--) {
        const g = groups[i];
        if (g > 0) {
            const readZeroHundreds = (i < groups.length - 1);
            let s = readThreeDigitsVN(g, readZeroHundreds);
            if (units[i]) s += ' ' + units[i];
            words.push(s);
        }
    }
    let res = words.join(' ').replace(/\s+/g, ' ').trim();
    if (res) {
        res = res.charAt(0).toUpperCase() + res.slice(1) + ' đồng chẵn';
    }
    return res;
}

