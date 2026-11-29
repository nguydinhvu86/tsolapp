'use server'

import { prisma } from '@/lib/prisma';
import { calculateWarrantyRemaining } from '@/lib/warranty';
import { parseFullSerialHistory } from '@/lib/inventory-serial';
import { signLocalFileUrl } from '@/lib/crypto';
import { headers } from 'next/headers';
import { checkRateLimit } from '@/lib/rate-limit';

export async function lookupPublicWarranty(serialNumber: string) {
    try {
        const hdrs = headers();
        const reqIp = (hdrs.get('x-forwarded-for') || hdrs.get('x-real-ip') || '127.0.0.1').split(',')[0].trim();
        const rl = checkRateLimit(`warranty_lookup:${reqIp}`, 20, 10 * 60 * 1000);
        if (!rl.allowed) {
            return {
                success: false,
                error: `Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau ${rl.retryAfterSeconds} giây.`
            };
        }

        const cleanSerial = (serialNumber || '').trim();
        if (!cleanSerial) {
            return { success: false, error: 'Vui lòng nhập số Serial hoặc IMEI cần tra cứu.' };
        }

        const record = await prisma.productSerial.findUnique({
            where: { serialNumber: cleanSerial },
            include: {
                product: {
                    select: {
                        name: true,
                        sku: true,
                        unit: true,
                        warrantyMonths: true,
                        description: true,
                    }
                },
                salesInvoice: {
                    select: {
                        date: true
                    }
                },
                serviceHistories: {
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!record) {
            return {
                success: false,
                error: `Không tìm thấy thông tin bảo hành cho số Serial/IMEI "${cleanSerial}" trên hệ thống chính hãng. Vui lòng kiểm tra lại chính xác từng ký tự hoặc liên hệ tổng đài hỗ trợ.`
            };
        }

        const warrantyMonths = record.product?.warrantyMonths ?? 12;
        const isNoWarranty = warrantyMonths === 0;

        // Ngày xuất hàng / ngày kích hoạt
        const exportDate = record.warrantyStartDate || record.salesInvoice?.date || (record.status === 'SOLD' ? record.updatedAt : null);
        const endDate = record.warrantyEndDate;

        const stats = calculateWarrantyRemaining(endDate, warrantyMonths);
        const analysis = parseFullSerialHistory(record);

        // Lấy thông tin công ty từ SystemSetting để khách hàng có thể liên hệ tại gốc
        const companySettings = await prisma.systemSetting.findMany({
            where: {
                key: {
                    in: ['COMPANY_NAME', 'COMPANY_PHONE', 'COMPANY_EMAIL', 'COMPANY_ADDRESS', 'COMPANY_WEBSITE', 'COMPANY_LOGO']
                }
            }
        });

        const settingsMap: Record<string, string> = {};
        companySettings.forEach(s => {
            settingsMap[s.key] = s.value;
        });

        return {
            success: true,
            data: {
                id: record.id,
                serialNumber: record.serialNumber,
                productName: record.product?.name || 'Sản phẩm chính hãng',
                sku: record.product?.sku || 'N/A',
                unit: record.product?.unit || 'Cái',
                description: record.product?.description || null,
                status: record.status, // "IN_STOCK", "SOLD", "UNDER_WARRANTY", "REPLACED", "DEFECTIVE"
                isNoWarranty,
                warrantyMonths,
                exportDate: exportDate ? exportDate.toISOString() : null,
                warrantyEndDate: endDate ? endDate.toISOString() : null,
                isWarrantyValid: stats.isValid,
                isExpired: stats.isExpired,
                daysRemaining: stats.daysRemaining,
                daysExpired: stats.daysExpired,
                warrantyDetailText: stats.detailText,
                warrantyBreakdownText: stats.breakdownText,
                warrantyBadgeText: stats.badgeText,
                // Thông tin mở rộng giám sát vòng đời
                currentServiceState: analysis.currentServiceState,
                serviceStateLabel: analysis.serviceStateLabel,
                serviceBadgeClass: analysis.serviceBadgeClass,
                warrantyCount: analysis.warrantyCount,
                lastReceivedDate: analysis.lastReceivedDate,
                lastReturnDate: analysis.lastReturnDate,
                latestAccessories: analysis.latestAccessories,
                latestAppearance: analysis.latestAppearance,
                latestDefectReason: analysis.latestDefectReason,
                latestRepairResult: analysis.latestRepairResult,
                replacementInfo: analysis.replacementInfo,
                historyItems: Array.isArray(analysis.historyItems)
                    ? analysis.historyItems.map(({ staffNotes: _staffNotes, ...pubItem }: any) => pubItem)
                    : [],
                supportContact: {
                    companyName: settingsMap['COMPANY_NAME'] || 'TRUNG TÂM BẢO HÀNH CHÍNH HÃNG',
                    phone: settingsMap['COMPANY_PHONE'] || '(0274) 999 2222',
                    email: settingsMap['COMPANY_EMAIL'] || 'support@trinhgiatelecom.vn',
                    address: settingsMap['COMPANY_ADDRESS'] || 'Số 147/80, Đường NTMK, Phường Phú Lợi, Tp. Hồ Chí Minh',
                    website: settingsMap['COMPANY_WEBSITE'] || 'trinhgiatelecom.vn',
                    logo: settingsMap['COMPANY_LOGO'] ? signLocalFileUrl(settingsMap['COMPANY_LOGO'], 7200) : null
                }
            }
        };
    } catch (err: any) {
        console.error('Lỗi khi tra cứu bảo hành public:', err);
        return { success: false, error: 'Đã xảy ra lỗi trong quá trình tra cứu. Vui lòng thử lại sau.' };
    }
}
