import React from 'react';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { PurchasingReportClient } from './PurchasingReportClient';
import { requirePagePermission } from '@/lib/permissions';

export default async function PurchasingReportPage() {
    await requirePagePermission('PURCHASE_BILLS_VIEW');

    const purchaseBills = await prisma.purchaseBill.findMany({
        orderBy: { date: 'asc' },
        include: {
            supplier: { select: { name: true, id: true, code: true } },
            items: {
                include: {
                    product: { select: { name: true, sku: true, unit: true } }
                }
            }
        }
    });

    const purchasePayments = await prisma.purchasePayment.findMany({
        orderBy: { date: 'asc' },
        include: {
            supplier: { select: { name: true, id: true, code: true } },
            allocations: true
        }
    });

    const purchaseOrders = await prisma.purchaseOrder.findMany({
        orderBy: { date: 'asc' },
        include: {
            supplier: { select: { name: true, id: true, code: true } },
            items: {
                include: {
                    product: { select: { name: true, sku: true } }
                }
            }
        }
    });

    const suppliers = await prisma.supplier.findMany({
        include: {
            bills: {
                where: { status: { notIn: ['DRAFT', 'CANCELLED'] } }
            },
            payments: {
                where: { status: { not: 'CANCELLED' } }
            }
        }
    });

    return (
        <PurchasingReportClient
            bills={purchaseBills}
            payments={purchasePayments}
            orders={purchaseOrders}
            suppliers={suppliers}
        />
    );
}
