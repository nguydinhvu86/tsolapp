import React from 'react';
import { prisma } from '@/lib/prisma';
import { getCompanyInfo } from '@/lib/companyInfo';
import { PurchasingReportClient } from './PurchasingReportClient';
import { requirePagePermission } from '@/lib/permissions';

export const metadata = { title: 'Báo Cáo Mua Hàng' };

export default async function PurchasingReportPage() {
    await requirePagePermission('PURCHASE_BILLS_VIEW');

    const [purchaseBills, purchasePayments, purchaseOrders, suppliers, companyInfo] = await Promise.all([
        prisma.purchaseBill.findMany({
            orderBy: { date: 'desc' },
            include: {
                supplier: { select: { name: true, id: true, code: true } },
                items: {
                    include: {
                        product: { select: { name: true, sku: true, unit: true } }
                    }
                }
            }
        }),
        prisma.purchasePayment.findMany({
            orderBy: { date: 'desc' },
            include: {
                supplier: { select: { name: true, id: true, code: true } },
                allocations: true
            }
        }),
        prisma.purchaseOrder.findMany({
            orderBy: { date: 'desc' },
            include: {
                supplier: { select: { name: true, id: true, code: true } },
                items: {
                    include: {
                        product: { select: { name: true, sku: true } }
                    }
                }
            }
        }),
        prisma.supplier.findMany({
            include: {
                bills: {
                    where: { status: { notIn: ['DRAFT', 'CANCELLED'] } }
                },
                payments: {
                    where: { status: { not: 'CANCELLED' } }
                }
            }
        }),
        getCompanyInfo(),
    ]);

    return (
        <div className="w-full pb-12">
            <PurchasingReportClient
                bills={purchaseBills}
                payments={purchasePayments}
                orders={purchaseOrders}
                suppliers={suppliers}
                companyInfo={companyInfo}
            />
        </div>
    );
}
