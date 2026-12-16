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
    const appendix = await prisma.contractAppendix.findUnique({
        where: { id: params.id },
        include: { contract: true },
    });
    const allowed = appendix
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: appendix.id,
              customerId: appendix.contract?.customerId,
          })
        : false;
    return {
        title: allowed && appendix?.title ? `${appendix.title} | T-SOLUTION` : 'Phụ Lục Hợp Đồng | T-SOLUTION',
    };
}

export default async function PublicAppendixPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const appendix = await prisma.contractAppendix.findUnique({
        where: { id: params.id },
        include: { contract: { include: { customer: true } } },
    });

    if (!appendix) return notFound();
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: appendix.id,
        customerId: appendix.contract?.customerId,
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
            docTypeLabel="Phụ lục hợp đồng"
            eyebrowEn="Contract Appendix Document"
            titleVi="PHỤ LỤC HỢP ĐỒNG"
            docTitle={appendix.title}
            statusLabel="Phụ lục đính kèm"
            statusTone="emerald"
            recipientEyebrow="Đối tác / Khách hàng"
            recipientName={appendix.contract?.customer?.name || 'Khách hàng'}
            recipientExtra={`Thuộc Hợp đồng: ${appendix.contract?.title || '---'}`}
            metaFields={[
                { label: 'Ngày lập', value: formatDate(appendix.createdAt) || '---' },
                { label: 'Tiêu đề', value: appendix.title },
            ]}
            compName={compName}
            compAddress={settingsMap['COMPANY_ADDRESS']}
            compPhone={settingsMap['COMPANY_PHONE']}
            compEmail={settingsMap['COMPANY_EMAIL']}
            compTax={compTax}
            compLogo={settingsMap['COMPANY_LOGO'] || null}
            settingsMap={settingsMap}
            watermarkDocType="CONTRACT_APPENDIX"
            sanitizedHtml={sanitizeHtml(formatCurrencyInHtml(appendix.content))}
            isStaff={isStaff}
            pdfFilename={`PhuLuc_${appendix.title}`}
        />
    );
}
