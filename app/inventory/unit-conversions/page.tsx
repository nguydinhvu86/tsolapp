import React from 'react';
import UnitConversionClient from './UnitConversionClient';
import { requirePagePermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Đơn Vị Tính Đa Cấp & Quy Đổi | TSOL ERP',
    description: 'Cấu hình quy đổi đơn vị tính đa cấp cho sản phẩm'
};

export default async function UnitConversionPage() {
    await requirePagePermission('PRODUCTS_VIEW');
    return <UnitConversionClient />;
}
