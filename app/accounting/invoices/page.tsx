import React from 'react';
import { prisma } from '@/lib/prisma';
import InvoiceDashboardClient from './InvoiceDashboardClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';

export const metadata = { title: 'Hóa Đơn Đầu Vào (XML/Email)' };

export default async function AccountingInvoicesPage() {
    const session = await getServerSession(authOptions);
    if (!session) return null;

    const permissions = (session.user as any)?.permissions as string[] || [];
    const canView = permissions.includes('ACCOUNTING_VIEW') || permissions.includes('ACCOUNTING_VIEW_ALL') || (session.user as any)?.role === 'ADMIN';
    if (!canView) {
        const { redirect } = await import('next/navigation');
        redirect('/dashboard');
    }
    const [invoices, suppliers, products, warehouses] = await Promise.all([
        prisma.supplierInvoice.findMany({
            orderBy: { issueDate: 'desc' },
            include: {
                supplier: true,
                items: true
            }
        }),
        prisma.supplier.findMany({
            orderBy: { name: 'asc' },
            select: { id: true, code: true, name: true, taxCode: true }
        }),
        prisma.product.findMany({
            where: { isActive: true },
            orderBy: { name: 'asc' },
            select: { id: true, sku: true, name: true, unit: true, importPrice: true, salePrice: true, aliases: true, isActive: true }
        }),
        prisma.warehouse.findMany({
            orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
            select: { id: true, name: true, isDefault: true }
        })
    ]);

    return (
        <div>
            <InvoiceDashboardClient
                initialInvoices={invoices}
                suppliers={suppliers}
                products={products}
                warehouses={warehouses}
            />
        </div>
    );
}
