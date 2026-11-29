'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';

export async function updatePortalProfileAction(input: {
    phone?: string;
    contactName?: string;
    shippingAddress?: string;
}) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role !== 'CUSTOMER') {
            return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
        }

        const phone = (input.phone || '').trim().slice(0, 30);
        const contactName = (input.contactName || '').trim().slice(0, 120);
        const shippingAddress = (input.shippingAddress || '').trim().slice(0, 500);

        await prisma.customer.update({
            where: { id: session.user.id },
            data: {
                phone: phone || null,
                contactName: contactName || null,
                shippingAddress: shippingAddress || null,
            },
        });

        revalidatePath('/portal/profile');
        revalidatePath('/portal/dashboard');
        return { success: true };
    } catch (err: any) {
        console.error('Lỗi updatePortalProfileAction:', err);
        return { success: false, error: 'Không thể cập nhật thông tin. Vui lòng thử lại.' };
    }
}

export async function changePortalPasswordAction(input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id || session.user.role !== 'CUSTOMER') {
            return { success: false, error: 'Phiên đăng nhập không hợp lệ.' };
        }

        const { currentPassword, newPassword, confirmPassword } = input;
        if (!currentPassword || !newPassword || !confirmPassword) {
            return { success: false, error: 'Vui lòng nhập đầy đủ các trường mật khẩu.' };
        }
        if (newPassword.length < 6) {
            return { success: false, error: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' };
        }
        if (newPassword !== confirmPassword) {
            return { success: false, error: 'Xác nhận mật khẩu mới không khớp.' };
        }
        if (currentPassword === newPassword) {
            return { success: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
        }

        const customer = await prisma.customer.findUnique({
            where: { id: session.user.id },
            select: { id: true, password: true },
        });

        if (!customer || !customer.password) {
            return { success: false, error: 'Tài khoản chưa được thiết lập mật khẩu Portal.' };
        }

        const isValid = await bcrypt.compare(currentPassword, customer.password);
        if (!isValid) {
            return { success: false, error: 'Mật khẩu hiện tại không chính xác.' };
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await prisma.customer.update({
            where: { id: customer.id },
            data: { password: hashedPassword },
        });

        return { success: true };
    } catch (err: any) {
        console.error('Lỗi changePortalPasswordAction:', err);
        return { success: false, error: 'Lỗi hệ thống khi đổi mật khẩu.' };
    }
}
