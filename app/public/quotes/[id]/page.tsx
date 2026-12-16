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
import { PublicViewTracker } from '@/app/components/ui/PublicViewTracker';
import { PublicRichDocumentPortal } from '@/app/public/_components/PublicRichDocumentPortal';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}): Promise<Metadata> {
    const quote = await prisma.quote.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });
    const allowed = quote
        ? await canAccessPublicDoc({ token: searchParams?.token, entityId: quote.id, customerId: quote.customerId })
        : false;
    const title = allowed && quote?.title ? `${quote.title} | T-SOLUTION` : 'Báo Giá | T-SOLUTION';
    const description =
        allowed && quote?.customer?.name
            ? `Báo giá trực tuyến cho khách hàng ${quote.customer.name} - T-SOLUTION`
            : 'Chi tiết báo giá trực tuyến - T-SOLUTION';

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            images: [
                {
                    url: 'https://inside.tsol.vn/og-image.jpg',
                    secureUrl: 'https://inside.tsol.vn/og-image.jpg',
                    width: 1200,
                    height: 630,
                    type: 'image/jpeg',
                    alt: 'T-SOLUTION Business Software',
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: ['https://inside.tsol.vn/og-image.jpg'],
        },
    };
}

export default async function PublicQuotePage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const quote = await prisma.quote.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });

    if (!quote) return notFound();
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: quote.id,
        customerId: quote.customerId,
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
            docTypeLabel="Báo giá"
            eyebrowEn="Official Quotation Document"
            titleVi="BẢNG BÁO GIÁ"
            docTitle={quote.title}
            statusLabel="Văn bản chính thức"
            statusTone="emerald"
            recipientEyebrow="Kính gửi khách hàng"
            recipientName={quote.customer?.name || '---'}
            recipientExtra={quote.title}
            metaFields={[
                { label: 'Ngày phát hành', value: formatDate(quote.createdAt) || '---' },
                { label: 'Định dạng', value: 'Văn bản A4 chuẩn' },
            ]}
            compName={compName}
            compAddress={settingsMap['COMPANY_ADDRESS']}
            compPhone={settingsMap['COMPANY_PHONE']}
            compEmail={settingsMap['COMPANY_EMAIL']}
            compTax={compTax}
            compLogo={settingsMap['COMPANY_LOGO'] || null}
            settingsMap={settingsMap}
            watermarkDocType="QUOTE"
            sanitizedHtml={sanitizeHtml(formatCurrencyInHtml(quote.content))}
            isStaff={isStaff}
            pdfFilename={`BaoGia_${quote.title}`}
            tracker={
                !isStaff ? (
                    <PublicViewTracker entityType="QUOTE" entityId={quote.id} token={searchParams?.token} />
                ) : undefined
            }
        />
    );
}
