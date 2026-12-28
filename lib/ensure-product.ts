import { findBestStrictProductMatch, MatchableProduct } from './product-matcher';

/**
 * Shared helper used across Sales (Estimates, Orders, Invoices) and Purchasing (Orders, Bills)
 * to map free-text custom items to existing canonical products via exact name, merged aliases,
 * or strict model match before creating a new product SKU.
 */
export async function ensureCustomProductsExistShared(
    tx: any,
    items: any[],
    context: 'PURCHASE' | 'SALES'
) {
    if (!items || items.length === 0) return;

    const needsLookup = items.some((item) => {
        if (item.saveToInventory === false || item.isOneTime === true) return false;
        const customName = (item.customName || item.productName || '').trim();
        return (!item.productId || item.productId === 'EXTERNAL') && customName.length > 0;
    });

    let allProducts: MatchableProduct[] = [];
    if (needsLookup) {
        allProducts = await tx.product.findMany({
            select: {
                id: true,
                sku: true,
                name: true,
                type: true,
                unit: true,
                importPrice: true,
                salePrice: true,
                aliases: true,
                isActive: true,
            },
        });
    }

    for (const item of items) {
        // Nếu người dùng chọn KHÔNG lưu vào kho (sản phẩm dùng 1 lần)
        if (item.saveToInventory === false || item.isOneTime === true) {
            item.productId = null;
            continue;
        }

        const customName = (item.customName || item.productName || '').trim();
        const isExternalOrCustom = (!item.productId || item.productId === 'EXTERNAL') && customName.length > 0;

        if (!isExternalOrCustom) continue;

        const matchResult = findBestStrictProductMatch(customName, allProducts);
        const product =
            matchResult.product && matchResult.ambiguousCandidates.length === 0
                ? matchResult.product
                : null;

        if (product) {
            item.productId = product.id;
            if (!item.unit && product.unit) item.unit = product.unit;

            if (context === 'SALES' && (product.salePrice || 0) === 0 && item.unitPrice > 0) {
                await tx.product.update({
                    where: { id: product.id },
                    data: { salePrice: item.unitPrice },
                });
                product.salePrice = item.unitPrice;
            } else if (context === 'PURCHASE' && (product.importPrice || 0) === 0 && item.unitPrice > 0) {
                await tx.product.update({
                    where: { id: product.id },
                    data: { importPrice: item.unitPrice },
                });
                product.importPrice = item.unitPrice;
            }
        } else {
            const count = await tx.product.count();
            let sku = `SP-${(count + 1).toString().padStart(6, '0')}`;
            let duplicateSku = await tx.product.findUnique({ where: { sku }, select: { id: true } });
            let step = 1;
            while (duplicateSku) {
                sku = `SP-${(count + 1 + step).toString().padStart(6, '0')}`;
                duplicateSku = await tx.product.findUnique({ where: { sku }, select: { id: true } });
                step++;
            }

            const salePrice = context === 'SALES' ? item.unitPrice || 0 : 0;
            const importPrice = context === 'PURCHASE' ? item.unitPrice || 0 : 0;
            const unit = item.unit && item.unit.trim() ? item.unit.trim() : 'Cái';
            const productType =
                item.isService === true || item.productType === 'SERVICE' ? 'SERVICE' : 'PRODUCT';

            const newProduct = await tx.product.create({
                data: {
                    sku,
                    name: customName,
                    type: productType,
                    unit,
                    taxRate: item.taxRate !== undefined ? item.taxRate : 0,
                    salePrice,
                    importPrice,
                    description: item.description || null,
                    isActive: true,
                },
            });

            allProducts.push({
                id: newProduct.id,
                sku: newProduct.sku,
                name: newProduct.name,
                type: newProduct.type,
                unit: newProduct.unit,
                importPrice: newProduct.importPrice,
                salePrice: newProduct.salePrice,
                aliases: null,
                isActive: true,
            });

            // Chỉ khởi tạo tồn kho nếu là Hàng hóa vật lý (không tạo tồn kho cho Dịch vụ)
            if (productType !== 'SERVICE') {
                const defaultWarehouse =
                    (await tx.warehouse.findFirst({ where: { isDefault: true } })) ||
                    (await tx.warehouse.findFirst());
                if (defaultWarehouse) {
                    const existingInv = await tx.inventory.findUnique({
                        where: {
                            productId_warehouseId: {
                                productId: newProduct.id,
                                warehouseId: defaultWarehouse.id,
                            },
                        },
                    });
                    if (!existingInv) {
                        await tx.inventory.create({
                            data: {
                                productId: newProduct.id,
                                warehouseId: defaultWarehouse.id,
                                quantity: 0,
                            },
                        });
                    }
                }
            }

            item.productId = newProduct.id;
            item.unit = unit;
        }
    }
}
