/**
 * Injects valid temporary pagination spacers before table rows (`tbody > tr`, `tfoot > tr:first-child`)
 * and `.no-break` / `.pdf-keep-together` blocks whenever an element would cross or land within
 * the bottom safety buffer of an A4 page.
 *
 * Why this is required over html2pdf.js's built-in pagebreak plugin:
 * 1. html2canvas renders Times New Roman glyphs & collapsed table borders ~1-3% taller than CSS layout,
 *    causing elements near the bottom edge of a page (like signature company names) to be sliced in half.
 * 2. html2pdf.js inserts `<div>` spacers even inside `<tbody>`, which is invalid HTML and breaks table grids.
 *    Here we insert valid `<tr data-pdf-spacer="true">` inside tables and `<div>` only between block siblings.
 */
export function applyPrePaginationSpacers(
    container: HTMLElement,
    innerWidthMm: number,
    innerHeightMm: number,
    doc: Document = document
): HTMLElement[] {
    const insertedSpacers: HTMLElement[] = [];
    const containerWidthPx = container.offsetWidth;
    if (!containerWidthPx || containerWidthPx <= 0) return insertedSpacers;

    const pxPageHeight = containerWidthPx * (innerHeightMm / innerWidthMm);
    // 36px (~9.5mm) safety buffer absorbs html2canvas serif font-metric & border expansion
    const bottomSafetyPx = 36;
    const maxAtomicHeight = pxPageHeight - bottomSafetyPx;

    const pushIfNeeded = (el: HTMLElement, isTableRow: boolean) => {
        const containerRect = container.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const elHeight = elRect.height;

        if (elHeight <= 0 || elHeight >= maxAtomicHeight) return;

        const relTop = elRect.top - containerRect.top;
        const relBottom = elRect.bottom - containerRect.top;
        if (relTop < 0) return;

        const startPage = Math.floor(relTop / pxPageHeight);
        const safePageBottom = (startPage + 1) * pxPageHeight - bottomSafetyPx;

        if (relBottom > safePageBottom) {
            const nextPageTop = (startPage + 1) * pxPageHeight;
            const spacerHeight = Math.ceil(nextPageTop - relTop + 4);

            if (spacerHeight > 0 && spacerHeight < pxPageHeight) {
                if (isTableRow) {
                    const tr = doc.createElement('tr');
                    tr.setAttribute('data-pdf-spacer', 'true');
                    tr.style.cssText = 'border:none !important;background:transparent !important;';
                    const td = doc.createElement('td');
                    td.colSpan = 20;
                    td.style.cssText = `height:${spacerHeight}px;padding:0 !important;margin:0 !important;border:none !important;background:#ffffff !important;`;
                    tr.appendChild(td);
                    el.parentNode?.insertBefore(tr, el);
                    insertedSpacers.push(tr);
                } else {
                    const spacer = doc.createElement('div');
                    spacer.setAttribute('data-pdf-spacer', 'true');
                    spacer.style.cssText = `display:block;width:100%;height:${spacerHeight}px;margin:0;padding:0;border:none;background:transparent;`;
                    el.parentNode?.insertBefore(spacer, el);
                    insertedSpacers.push(spacer);
                }
            }
        }
    };

    // Walk document in exact top-to-bottom DOM order: table body/footer rows + protected blocks
    const candidates = Array.from(
        container.querySelectorAll<HTMLElement>(
            'tbody > tr, tfoot > tr:first-child, .no-break, .pdf-keep-together'
        )
    );

    for (const el of candidates) {
        if (el.hasAttribute('data-pdf-spacer')) continue;

        const isTableRow = el.tagName === 'TR';
        if (!isTableRow) {
            const parentProtected = el.parentElement?.closest('.no-break, .pdf-keep-together');
            if (parentProtected && container.contains(parentProtected)) continue;
        }

        // For tfoot: measure entire tfoot height so the 3 total rows stay together cleanly when possible
        if (isTableRow && el.parentElement?.tagName === 'TFOOT') {
            const tfoot = el.parentElement;
            const containerRect = container.getBoundingClientRect();
            const tfootRect = tfoot.getBoundingClientRect();
            if (tfootRect.height > 0 && tfootRect.height < maxAtomicHeight) {
                const relTop = tfootRect.top - containerRect.top;
                const relBottom = tfootRect.bottom - containerRect.top;
                const startPage = Math.floor(relTop / pxPageHeight);
                const safePageBottom = (startPage + 1) * pxPageHeight - bottomSafetyPx;
                if (relTop >= 0 && relBottom > safePageBottom) {
                    const spacerHeight = Math.ceil((startPage + 1) * pxPageHeight - relTop + 4);
                    if (spacerHeight > 0 && spacerHeight < pxPageHeight) {
                        const tr = doc.createElement('tr');
                        tr.setAttribute('data-pdf-spacer', 'true');
                        tr.style.cssText = 'border:none !important;background:transparent !important;';
                        const td = doc.createElement('td');
                        td.colSpan = 20;
                        td.style.cssText = `height:${spacerHeight}px;padding:0 !important;margin:0 !important;border:none !important;background:#ffffff !important;`;
                        tr.appendChild(td);
                        tfoot.insertBefore(tr, el);
                        insertedSpacers.push(tr);
                    }
                }
                continue;
            }
        }

        pushIfNeeded(el, isTableRow);
    }

    return insertedSpacers;
}
