import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { getSystemSettings } from './actions';
import { SettingsClient } from './SettingsClient';

export const metadata = { title: 'Cài Đặt Chung' };

export default async function SettingsPage() {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'ADMIN') {
        redirect('/dashboard');
    }

    const settings = await getSystemSettings();

    return (
        <div className="w-full">
            <SettingsClient initialSettings={settings} />
        </div>
    );
}
