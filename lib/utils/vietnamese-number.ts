/**
 * Converts a Vietnamese Dong (VND) numeric amount into formal Vietnamese words
 * following standard Vietnamese accounting conventions.
 * Example: 25500000 -> "Hai mươi lăm triệu năm trăm nghìn đồng chẵn."
 */

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readThreeDigits(num: number, isFirstGroup: boolean): string {
    const hundreds = Math.floor(num / 100);
    const tens = Math.floor((num % 100) / 10);
    const units = num % 10;

    const parts: string[] = [];

    if (hundreds > 0 || !isFirstGroup) {
        parts.push(`${DIGITS[hundreds]} trăm`);
        if (tens === 0 && units > 0) {
            parts.push('lẻ');
        }
    }

    if (tens > 1) {
        parts.push(`${DIGITS[tens]} mươi`);
        if (units === 1) {
            parts.push('mốt');
        } else if (units === 4) {
            parts.push('tư');
        } else if (units === 5) {
            parts.push('lăm');
        } else if (units > 0) {
            parts.push(DIGITS[units]);
        }
    } else if (tens === 1) {
        parts.push('mười');
        if (units === 5) {
            parts.push('lăm');
        } else if (units > 0) {
            parts.push(DIGITS[units]);
        }
    } else if (units > 0) {
        parts.push(DIGITS[units]);
    }

    return parts.join(' ');
}

export function numberToVietnameseWords(amount: number): string {
    const rounded = Math.round(Math.abs(amount || 0));
    if (rounded === 0) {
        return 'Không đồng.';
    }

    const groups: number[] = [];
    let remaining = rounded;
    while (remaining > 0) {
        groups.push(remaining % 1000);
        remaining = Math.floor(remaining / 1000);
    }

    const words: string[] = [];
    for (let i = groups.length - 1; i >= 0; i--) {
        const groupVal = groups[i];
        if (groupVal === 0) continue;
        const isFirstGroup = words.length === 0;
        const groupText = readThreeDigits(groupVal, isFirstGroup);
        const scale = SCALES[i] || '';
        words.push(scale ? `${groupText} ${scale}` : groupText);
    }

    const prefix = amount < 0 ? 'Âm ' : '';
    const sentence = `${prefix}${words.join(' ')} đồng chẵn.`;
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
