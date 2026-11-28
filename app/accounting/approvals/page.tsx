import React from 'react';
import ApprovalCenterClient from './ApprovalCenterClient';
import { requirePagePermission } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export const metadata = {
    title: 'Trung Tâm Phê Duyệt Chi Tiêu Đa Cấp | TSOL ERP',
    description: 'Quy trình phê duyệt chi tiêu đa cấp theo hạn mức ngân sách'
};

export default async function ApprovalsPage() {
    await requirePagePermission(['ACCOUNTING_VIEW', 'PURCHASE_BILLS_VIEW', 'PURCHASE_PAYMENTS_VIEW', 'SALES_EXPENSES_VIEW']);
    return <ApprovalCenterClient />;
}
