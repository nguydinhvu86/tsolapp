export interface MatchableProduct {
    id: string;
    sku: string;
    name: string;
    type?: string | null;
    unit?: string | null;
    importPrice?: number;
    salePrice?: number;
    aliases?: string | null;
    isActive?: boolean;
    inventories?: { warehouseId: string; quantity: number; warehouse?: { id: string; name: string } }[];
}

export interface ProductMatchResult {
    product: MatchableProduct | null;
    matchType: 'EXACT_NAME' | 'EXACT_ALIAS' | 'EXACT_SKU' | 'EXACT_MODEL' | 'NONE';
    ambiguousCandidates: MatchableProduct[];
    warning?: string;
}

export interface DuplicateProductGroup {
    id: string;
    reason: 'EXACT_NORMALIZED' | 'SAME_MODEL' | 'SIMILAR_NAME';
    reasonLabel: string;
    confidence: 'HIGH' | 'MEDIUM';
    products: MatchableProduct[];
}

/**
 * Safely parses Product.aliases JSON string into a clean string array.
 */
export function parseProductAliases(raw?: string | null): string[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return Array.from(
                new Set(
                    parsed
                        .map((item) => (typeof item === 'string' ? item.trim() : ''))
                        .filter(Boolean)
                )
            );
        }
    } catch {
        // Fallback if stored as newline/semicolon separated text
        return Array.from(
            new Set(
                raw
                    .split(/[\n;|]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
            )
        );
    }
    return [];
}

/**
 * Serializes deduplicated aliases to JSON string (or null if empty).
 */
export function serializeProductAliases(aliases: string[]): string | null {
    const cleaned = Array.from(new Set(aliases.map((a) => a.trim()).filter(Boolean)));
    return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}

/**
 * Normalizes product name/text for exact comparison (case-insensitive, collapsed spaces).
 */
export function normalizeProductText(text?: string | null): string {
    return (text || '')
        .normalize('NFC')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Removes Vietnamese diacritics for loose keyword comparisons.
 */
export function stripVietnameseDiacritics(text?: string | null): string {
    return normalizeProductText(text)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
}

/**
 * Fully canonical key stripping accents, punctuation, and extra spaces.
 */
export function canonicalNameKey(text?: string | null): string {
    return stripVietnameseDiacritics(text)
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

const NON_MODEL_UNIT_REGEX =
    /^(?:\d+(?:MP|GB|TB|MB|KB|MHZ|GHZ|W|KW|V|VA|KVA|A|MA|MM|CM|M|KM|INCH|PORT|PORTS|CH|K|HZ|DBI|DB|KG|G|L|ML|PCS|CAI|BO|HOP|THUNG|CUON|MET|C|F|BIT|PK|U|CORE|CORES|CAL|CALS|USER|USERS|YR|YRS|YEAR|YEARS|MTH|MONTH|MONTHS|PACK|P|G)|(?:32|64)-?BIT|X(?:86|64)|(?:2|4|8)K|(?:720|1080|2160)P|WIN(?:7|8|10|11)|CAT[56]A?|CAT5E|WIFI[567]|POE\+?)$/i;
const PURE_YEAR_OR_NUMBER_REGEX = /^(?:\d+|20\d{2}|19\d{2})$/;

const SOFTWARE_LICENSE_REGEX = /\b(?:ban quyen|phan mem|license|lic|software|pms|integration|goi cuoc|gia han|subscription)\b/i;
const HARDWARE_DEVICE_REGEX = /\b(?:thiet bi|tong dai|dien thoai|cong mang|chuyen mach|switch|router|camera|dau ghi|may tinh|laptop|may in|man hinh|bo phat|access point|ap|gateway)\b/i;

function isSoftwareVsHardwareMismatch(nameA: string, nameB: string): boolean {
    const a = stripVietnameseDiacritics(nameA);
    const b = stripVietnameseDiacritics(nameB);
    const aIsSoft = SOFTWARE_LICENSE_REGEX.test(a);
    const bIsSoft = SOFTWARE_LICENSE_REGEX.test(b);
    const aIsHardOnly = HARDWARE_DEVICE_REGEX.test(a) && !aIsSoft;
    const bIsHardOnly = HARDWARE_DEVICE_REGEX.test(b) && !bIsSoft;
    return (aIsSoft && bIsHardOnly) || (bIsSoft && aIsHardOnly);
}

/**
 * Extracts technical model / part-number tokens from a product name or SKU.
 * Examples:
 *  - "Bộ điện thoại bàn cố định dùng dây, hiệu Yealink, model: SIP-T30" -> ["SIP-T30", "T30"]
 *  - "Điện thoại IP Yealink SIP-T30P" -> ["SIP-T30P", "T30P"]
 */
export function extractModelTokens(text?: string | null): string[] {
    if (!text) return [];
    const upper = stripVietnameseDiacritics(text).toUpperCase();
    const rawTokens = upper.match(/[A-Z0-9]+(?:[-/][A-Z0-9]+)*/g) || [];
    const models = new Set<string>();

    for (const token of rawTokens) {
        if (!(/[A-Z]/.test(token) && /\d/.test(token))) continue;
        if (token.length < 2) continue;
        if (NON_MODEL_UNIT_REGEX.test(token)) continue;
        if (PURE_YEAR_OR_NUMBER_REGEX.test(token)) continue;
        if (/^(?:SP|TSOL|HH|VT)-\d{4,}$/i.test(token)) continue;

        models.add(token);

        if (token.includes('-')) {
            const parts = token.split('-').filter(Boolean);
            const last = parts[parts.length - 1];
            if (last && last.length >= 2 && /[A-Z]/.test(last) && /\d/.test(last) && !NON_MODEL_UNIT_REGEX.test(last)) {
                models.add(last);
            }
        }
    }

    return Array.from(models);
}

function getCoreModelCodes(text?: string | null): string[] {
    if (!text) return [];
    const upper = stripVietnameseDiacritics(text).toUpperCase();
    const rawTokens = upper.match(/[A-Z0-9]+(?:[-/][A-Z0-9]+)*/g) || [];
    const codes: string[] = [];

    for (const token of rawTokens) {
        if (!(/[A-Z]/.test(token) && /\d/.test(token))) continue;
        if (token.length < 2) continue;
        if (NON_MODEL_UNIT_REGEX.test(token)) continue;
        if (PURE_YEAR_OR_NUMBER_REGEX.test(token)) continue;
        if (/^(?:SP|TSOL|HH|VT)-\d{4,}$/i.test(token)) continue;
        codes.push(token);
    }
    return codes;
}

/**
 * Checks whether two product descriptions have conflicting technical model numbers
 * (e.g., "Yealink SIP-T30" vs "Yealink SIP-T30P", or "Cat6" vs "Cat6A").
 */
export function detectModelConflict(sourceName: string, candidateName: string, candidateSku?: string): string | null {
    const srcTokens = extractModelTokens(sourceName);
    const candTokens = extractModelTokens(`${candidateName} ${candidateSku || ''}`);

    if (srcTokens.length === 0 || candTokens.length === 0) {
        return null;
    }

    const candSet = new Set(candTokens);
    const hasExactOverlap = srcTokens.some((t) => candSet.has(t));

    const srcCore = getCoreModelCodes(sourceName);
    const candCore = getCoreModelCodes(`${candidateName} ${candidateSku || ''}`);

    for (const s of srcCore) {
        const sParts = s.split('-');
        const sTail = sParts[sParts.length - 1];
        for (const c of candCore) {
            const cParts = c.split('-');
            const cTail = cParts[cParts.length - 1];

            if (s === c || sTail === cTail) continue;

            if (
                c.startsWith(s) ||
                s.startsWith(c) ||
                cTail.startsWith(sTail) ||
                sTail.startsWith(cTail)
            ) {
                return `Cảnh báo khác model: "${s}" ≠ "${c}"`;
            }
        }
    }

    if (!hasExactOverlap && srcCore.length > 0 && candCore.length > 0) {
        return `Cảnh báo khác model: "${srcCore[0]}" ≠ "${candCore[0]}"`;
    }

    return null;
}

/**
 * Strictly matches an invoice/quote line item against existing catalog products (including aliases).
 * NEVER uses loose substring `contains` (which falsely matched SIP-T30 -> SIP-T30P).
 */
export function findBestStrictProductMatch(
    invoiceItemName: string,
    products: MatchableProduct[]
): ProductMatchResult {
    const normQuery = normalizeProductText(invoiceItemName);
    const canonQuery = canonicalNameKey(invoiceItemName);
    if (!normQuery || !products || products.length === 0) {
        return { product: null, matchType: 'NONE', ambiguousCandidates: [] };
    }

    const activeProducts = products.filter((p) => p.isActive !== false);
    const pool = activeProducts.length > 0 ? activeProducts : products;

    // 1. Exact normalized full name match
    const exactNameMatches = pool.filter(
        (p) => normalizeProductText(p.name) === normQuery || canonicalNameKey(p.name) === canonQuery
    );
    if (exactNameMatches.length === 1) {
        return { product: exactNameMatches[0], matchType: 'EXACT_NAME', ambiguousCandidates: [] };
    }
    if (exactNameMatches.length > 1) {
        return {
            product: exactNameMatches[0],
            matchType: 'EXACT_NAME',
            ambiguousCandidates: exactNameMatches,
            warning: `Có ${exactNameMatches.length} sản phẩm trùng tên trong kho, vui lòng kiểm tra lại.`,
        };
    }

    // 2. Exact Alias match (merged old names / SKUs saved on canonical Master product)
    const exactAliasMatches = pool.filter((p) => {
        const aliases = parseProductAliases(p.aliases);
        return aliases.some(
            (alias) => normalizeProductText(alias) === normQuery || canonicalNameKey(alias) === canonQuery
        );
    });
    if (exactAliasMatches.length === 1) {
        return { product: exactAliasMatches[0], matchType: 'EXACT_ALIAS', ambiguousCandidates: [] };
    }

    // 3. Exact SKU match (ignoring generic auto-SKUs like SP-000001)
    const srcModels = extractModelTokens(invoiceItemName);
    const srcModelsSet = new Set(srcModels);
    const exactSkuMatches = pool.filter((p) => {
        const skuUpper = stripVietnameseDiacritics(p.sku).toUpperCase();
        if (!skuUpper || /^(?:SP|TSOL|HH|VT)-\d{4,}$/i.test(skuUpper)) return false;
        if (skuUpper === stripVietnameseDiacritics(invoiceItemName).toUpperCase()) return true;
        return srcModelsSet.has(skuUpper) && !detectModelConflict(invoiceItemName, p.name, p.sku);
    });
    if (exactSkuMatches.length === 1) {
        return { product: exactSkuMatches[0], matchType: 'EXACT_SKU', ambiguousCandidates: [] };
    }

    // 4. Strict exact model token match (with ZERO model conflict & brand/word compatibility)
    if (srcModels.length > 0) {
        const srcWords = new Set(
            stripVietnameseDiacritics(invoiceItemName)
                .split(/[^a-z0-9]+/)
                .filter((w) => w.length >= 3)
        );

        const modelMatches = pool.filter((p) => {
            if (detectModelConflict(invoiceItemName, p.name, p.sku)) return false;
            const candModels = extractModelTokens(`${p.name} ${p.sku}`);
            const hasModelMatch = candModels.some((m) => srcModelsSet.has(m));
            if (!hasModelMatch) return false;

            const candWords = stripVietnameseDiacritics(`${p.name} ${p.sku}`)
                .split(/[^a-z0-9]+/)
                .filter((w) => w.length >= 3);
            const sharedWords = candWords.filter((w) => srcWords.has(w));
            return sharedWords.length >= 2 || candModels.some((m) => m.length >= 4 && srcModelsSet.has(m));
        });

        if (modelMatches.length === 1) {
            return { product: modelMatches[0], matchType: 'EXACT_MODEL', ambiguousCandidates: [] };
        }
        if (modelMatches.length > 1) {
            return {
                product: null,
                matchType: 'NONE',
                ambiguousCandidates: modelMatches,
                warning: `Tìm thấy ${modelMatches.length} sản phẩm cùng model, vui lòng chọn thủ công.`,
            };
        }
    }

    return { product: null, matchType: 'NONE', ambiguousCandidates: [] };
}

/**
 * Computes Dice coefficient similarity on word tokens + character bigrams (0..1).
 */
export function computeNameSimilarity(a: string, b: string): number {
    const ka = canonicalNameKey(a);
    const kb = canonicalNameKey(b);
    if (!ka || !kb) return 0;
    if (ka === kb) return 1;

    const wordsA = new Set(ka.split(' ').filter((w) => w.length >= 2));
    const wordsB = new Set(kb.split(' ').filter((w) => w.length >= 2));
    if (wordsA.size === 0 || wordsB.size === 0) return 0;

    let intersection = 0;
    wordsA.forEach((w) => {
        if (wordsB.has(w)) intersection += 1;
    });
    const wordDice = (2 * intersection) / (wordsA.size + wordsB.size);

    const bigrams = (s: string) => {
        const res = new Map<string, number>();
        for (let i = 0; i < s.length - 1; i++) {
            const bg = s.slice(i, i + 2);
            res.set(bg, (res.get(bg) || 0) + 1);
        }
        return res;
    };
    const bgA = bigrams(ka);
    const bgB = bigrams(kb);
    let bgOverlap = 0;
    bgA.forEach((count, key) => {
        if (bgB.has(key)) bgOverlap += Math.min(count, bgB.get(key)!);
    });
    const bigramDice =
        ka.length > 1 && kb.length > 1
            ? (2 * bgOverlap) / (ka.length - 1 + (kb.length - 1))
            : 0;

    return wordDice * 0.6 + bigramDice * 0.4;
}

/**
 * Automatically scans the catalog and clusters potential duplicate products.
 * Strictly guards against grouping different model variants (e.g. T30 vs T30P).
 */
export function detectDuplicateProductGroups(products: MatchableProduct[]): DuplicateProductGroup[] {
    if (!products || products.length < 2) return [];

    const assignedIds = new Set<string>();
    const groups: DuplicateProductGroup[] = [];

    // Tier 1: Exact canonical normalized name (ignoring case, accents, punctuation, extra spaces)
    const byCanon = new Map<string, MatchableProduct[]>();
    for (const p of products) {
        const key = canonicalNameKey(p.name);
        if (!key) continue;
        if (!byCanon.has(key)) byCanon.set(key, []);
        byCanon.get(key)!.push(p);
    }

    byCanon.forEach((list, key) => {
        if (list.length >= 2) {
            list.forEach((p) => assignedIds.add(p.id));
            groups.push({
                id: `exact_${key}`,
                reason: 'EXACT_NORMALIZED',
                reasonLabel: 'Trùng tên chuẩn hóa',
                confidence: 'HIGH',
                products: list,
            });
        }
    });

    // Tier 2: Same technical model code (strictly without model conflict like T30 vs T30P)
    const remaining1 = products.filter((p) => !assignedIds.has(p.id));
    const visitedModel = new Set<string>();

    for (let i = 0; i < remaining1.length; i++) {
        const a = remaining1[i];
        if (visitedModel.has(a.id)) continue;
        const modelsA = extractModelTokens(`${a.name} ${a.sku}`);
        if (modelsA.length === 0) continue;
        const setA = new Set(modelsA);

        const cluster: MatchableProduct[] = [a];
        for (let j = i + 1; j < remaining1.length; j++) {
            const b = remaining1[j];
            if (visitedModel.has(b.id)) continue;
            if ((a.type || 'PRODUCT') !== (b.type || 'PRODUCT')) continue;
            if (isSoftwareVsHardwareMismatch(a.name, b.name)) continue;
            if (detectModelConflict(`${a.name} ${a.sku}`, b.name, b.sku)) continue;

            const modelsB = extractModelTokens(`${b.name} ${b.sku}`);
            const hasSharedModel = modelsB.some((m) => setA.has(m));
            if (hasSharedModel) {
                cluster.push(b);
            }
        }

        if (cluster.length >= 2) {
            cluster.forEach((p) => {
                visitedModel.add(p.id);
                assignedIds.add(p.id);
            });
            groups.push({
                id: `model_${a.id}`,
                reason: 'SAME_MODEL',
                reasonLabel: `Cùng mã model (${modelsA[0]})`,
                confidence: 'HIGH',
                products: cluster,
            });
        }
    }

    // Tier 3: High text similarity (>= 0.72) without conflicting models
    const remaining2 = products.filter((p) => !assignedIds.has(p.id));
    const visitedSim = new Set<string>();

    for (let i = 0; i < remaining2.length; i++) {
        const a = remaining2[i];
        if (visitedSim.has(a.id)) continue;

        const cluster: MatchableProduct[] = [a];
        for (let j = i + 1; j < remaining2.length; j++) {
            const b = remaining2[j];
            if (visitedSim.has(b.id)) continue;
            if ((a.type || 'PRODUCT') !== (b.type || 'PRODUCT')) continue;
            if (isSoftwareVsHardwareMismatch(a.name, b.name)) continue;
            if (detectModelConflict(`${a.name} ${a.sku}`, b.name, b.sku)) continue;

            const sim = computeNameSimilarity(a.name, b.name);
            if (sim >= 0.72) {
                cluster.push(b);
            }
        }

        if (cluster.length >= 2) {
            cluster.forEach((p) => {
                visitedSim.add(p.id);
                assignedIds.add(p.id);
            });
            groups.push({
                id: `sim_${a.id}`,
                reason: 'SIMILAR_NAME',
                reasonLabel: 'Tên sản phẩm tương tự cao',
                confidence: 'MEDIUM',
                products: cluster,
            });
        }
    }

    return groups;
}

/**
 * Returns top similar existing products to warn the user while typing a new product name or SKU.
 */
export function findSimilarProductsForWarning(
    name: string,
    sku: string,
    products: MatchableProduct[],
    excludeId?: string
): { product: MatchableProduct; reason: string }[] {
    const cleanName = (name || '').trim();
    const cleanSku = (sku || '').trim();
    if (cleanName.length < 3 && cleanSku.length < 2) return [];

    const canonName = canonicalNameKey(cleanName);
    const upperSku = stripVietnameseDiacritics(cleanSku).toUpperCase();
    const inputModels = new Set(extractModelTokens(`${cleanName} ${cleanSku}`));

    const hits: { product: MatchableProduct; reason: string; score: number }[] = [];

    for (const p of products) {
        if (excludeId && p.id === excludeId) continue;

        if (upperSku && stripVietnameseDiacritics(p.sku).toUpperCase() === upperSku) {
            hits.push({ product: p, reason: 'Trùng mã SKU', score: 100 });
            continue;
        }

        if (canonName && canonicalNameKey(p.name) === canonName) {
            hits.push({ product: p, reason: 'Trùng tên sản phẩm', score: 95 });
            continue;
        }

        const aliases = parseProductAliases(p.aliases);
        if (
            canonName &&
            aliases.some(
                (al) => canonicalNameKey(al) === canonName || (upperSku && stripVietnameseDiacritics(al).toUpperCase() === upperSku)
            )
        ) {
            hits.push({ product: p, reason: 'Trùng tên cũ / bí danh đã gộp', score: 92 });
            continue;
        }

        if (detectModelConflict(`${cleanName} ${cleanSku}`, p.name, p.sku)) {
            continue;
        }

        if (inputModels.size > 0) {
            const pModels = extractModelTokens(`${p.name} ${p.sku}`);
            const shared = pModels.find((m) => inputModels.has(m));
            if (shared) {
                hits.push({ product: p, reason: `Cùng mã model (${shared})`, score: 85 });
                continue;
            }
        }

        if (cleanName.length >= 4) {
            const sim = computeNameSimilarity(cleanName, p.name);
            if (sim >= 0.72) {
                hits.push({ product: p, reason: `Tên tương tự (${Math.round(sim * 100)}%)`, score: sim * 80 });
            }
        }
    }

    return hits
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map(({ product, reason }) => ({ product, reason }));
}
