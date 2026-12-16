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
    const paymentRequest = await prisma.paymentRequest.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });
    const allowed = paymentRequest
        ? await canAccessPublicDoc({
              token: searchParams?.token,
              entityId: paymentRequest.id,
              customerId: paymentRequest.customerId,
          })
        : false;
    const title =
        allowed && paymentRequest?.title
            ? `${paymentRequest.title} | T-SOLUTION`
            : 'Đề Nghị Thanh Toán | T-SOLUTION';
    const description =
        allowed && paymentRequest?.customer?.name
            ? `Đề nghị thanh toán trực tuyến cho khách hàng ${paymentRequest.customer.name} - T-SOLUTION`
            : 'Chi tiết đề nghị thanh toán trực tuyến - T-SOLUTION';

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

export default async function PublicPaymentRequestPage({
    params,
    searchParams,
}: {
    params: { id: string };
    searchParams?: { token?: string };
}) {
    const paymentRequest = await prisma.paymentRequest.findUnique({
        where: { id: params.id },
        include: { customer: true },
    });

    if (!paymentRequest) return notFound();
    const allowed = await canAccessPublicDoc({
        token: searchParams?.token,
        entityId: paymentRequest.id,
        customerId: paymentRequest.customerId,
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
            docTypeLabel="Đề nghị thanh toán"
            eyebrowEn="Official Payment Request"
            titleVi="ĐỀ NGHỊ THANH TOÁN"
            docTitle={paymentRequest.title}
            statusLabel="Chứng từ đề nghị"
            statusTone="amber"
            recipientEyebrow="Kính gửi khách hàng"
            recipientName={paymentRequest.customer?.name || '---'}
            recipientExtra={paymentRequest.title}
            metaFields={[
                { label: 'Ngày phát hành', value: formatDate(paymentRequest.createdAt) || '---' },
                { label: 'Định dạng', value: 'Chứng từ A4 chuẩn' },
            ]}
            compName={compName}
            compAddress={settingsMap['COMPANY_ADDRESS']}
            compPhone={settingsMap['COMPANY_PHONE']}
            compEmail={settingsMap['COMPANY_EMAIL']}
            compTax={compTax}
            compLogo={settingsMap['COMPANY_LOGO'] || null}
            settingsMap={settingsMap}
            watermarkDocType="PAYMENT_REQUEST"
            sanitizedHtml={sanitizeHtml(formatCurrencyInHtml(paymentRequest.content))}
            isStaff={isStaff}
            pdfFilename={`DeNghiThanhToan_${paymentRequest.title}`}
        />
    );
}
