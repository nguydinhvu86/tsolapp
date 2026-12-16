import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/authOptions';
import { formatCurrencyInHtml } from '@/lib/utils';
import { formatDate } from '@/lib/utils/formatters';
import { canAccessPublicDoc } from '@/lib/public-access';
import { signBrandingSettings } from '@/lib/crypto';
import { sanitizeServerHtml as sanitizeHtml } from '@/lib/sanitize-server';
import { PublicRichDocumentPortal } from '@/app/public/_components/PublicRichDocumentPortal';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const handover = await prisma.handover.findUnique({
        where: { id: params.id },
    });
    const allowed = handover
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: handover.id,
              customerId: handover.customerId,
          })
        : false;
    return {
        title: allowed && handover?.title ? `${handover.title} | T-SOLUTION` : 'Biên Bản Bàn Giao | T-SOLUTION',
    };
}

export default async function PublicHandoverPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const handover = await prisma.handover.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });

    if (!handover) return notFound();
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: handover.id,
        customerId: handover.customerId,
    });
    if (!allowed) return notFound();

    const [session, settings] = await Promise.all([
        getServerSession(authOptions),
        prisma.systemSetting.findMany({
            where: {
                key: {
                    in: [
                        'COMPANY_NAME',
                        'COMPANY_FULL_NAME',
                        'COMPANY_ADDRESS',
                        'COMPANY_PHONE',
                        'COMPANY_EMAIL',
                        'COMPANY_TAX',
                        'COMPANY_TAX_CODE',
                        'COMPANY_LOGO',
                        'WATERMARK_ENABLED',
                        'WATERMARK_TYPE',
                        'WATERMARK_TEXT',
                        'WATERMARK_IMAGE_URL',
                        'WATERMARK_OPACITY',
                        'WATERMARK_ROTATION',
                        'WATERMARK_COLOR',
                        'WATERMARK_SIZE',
                        'WATERMARK_DOCUMENTS',
                    ],
                },
            },
        }),
    ]);

    const isStaff = Boolean(session?.user?.id && session.user.role !== 'CUSTOMER');
    const rawSettingsMap: Record<string, string> = {};
    settings.forEach((s) => (rawSettingsMap[s.key] = s.value));
    const settingsMap = signBrandingSettings(rawSettingsMap);

    const compName = settingsMap['COMPANY_FULL_NAME'] || settingsMap['COMPANY_NAME'] || 'T-SOLUTION';
    const compTax = settingsMap['COMPANY_TAX'] || settingsMap['COMPANY_TAX_CODE'] || '';

    return (
        <PublicRichDocumentPortal
            docTypeLabel="Biên bản bàn giao"
            eyebrowEn="Official Handover Minutes"
            titleVi="BIÊN BẢN BÀN GIAO"
            docTitle={handover.title}
            statusLabel="Biên bản xác nhận"
            statusTone="emerald"
            recipientEyebrow="Bên nhận bàn giao"
            recipientName={handover.customer?.name || '---'}
            recipientExtra={handover.title}
            metaFields={[
                { label: 'Ngày bàn giao', value: formatDate(handover.createdAt) || '---' },
                { label: 'Định dạng', value: 'Biên bản A4 chuẩn' },
            ]}
            compName={compName}
            compAddress={settingsMap['COMPANY_ADDRESS']}
            compPhone={settingsMap['COMPANY_PHONE']}
            compEmail={settingsMap['COMPANY_EMAIL']}
            compTax={compTax}
            compLogo={settingsMap['COMPANY_LOGO'] || null}
            settingsMap={settingsMap}
            watermarkDocType="HANDOVER"
            sanitizedHtml={sanitizeHtml(formatCurrencyInHtml(handover.content))}
            isStaff={isStaff}
            pdfFilename={`BienBanBanGiao_${handover.title}`}
        />
    );
}
