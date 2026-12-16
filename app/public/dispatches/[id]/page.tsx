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
    const dispatch = await prisma.dispatch.findUnique({
        where: { id: params.id },
    });
    const allowed = dispatch
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: dispatch.id,
              customerId: dispatch.customerId,
          })
        : false;
    return {
        title: allowed && dispatch?.title ? `${dispatch.title} | T-SOLUTION` : 'Công Văn & Thông Báo | T-SOLUTION',
    };
}

export default async function PublicDispatchPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const dispatch = await prisma.dispatch.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });

    if (!dispatch) return notFound();
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: dispatch.id,
        customerId: dispatch.customerId,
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
            docTypeLabel="Công văn & Thông báo"
            eyebrowEn="Official Dispatch & Notice"
            titleVi="CÔNG VĂN & THÔNG BÁO"
            docTitle={dispatch.title}
            statusLabel="Công văn chính thức"
            statusTone="emerald"
            recipientEyebrow="Kính gửi đối tác / khách hàng"
            recipientName={dispatch.customer?.name || '---'}
            recipientExtra={dispatch.title}
            metaFields={[
                { label: 'Ngày phát hành', value: formatDate(dispatch.createdAt) || '---' },
                { label: 'Định dạng', value: 'Văn bản A4 chuẩn' },
            ]}
            compName={compName}
            compAddress={settingsMap['COMPANY_ADDRESS']}
            compPhone={settingsMap['COMPANY_PHONE']}
            compEmail={settingsMap['COMPANY_EMAIL']}
            compTax={compTax}
            compLogo={settingsMap['COMPANY_LOGO'] || null}
            settingsMap={settingsMap}
            watermarkDocType="DISPATCH"
            sanitizedHtml={sanitizeHtml(formatCurrencyInHtml(dispatch.content))}
            isStaff={isStaff}
            pdfFilename={`CongVan_${dispatch.title}`}
        />
    );
}
