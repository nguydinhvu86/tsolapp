import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/authOptions';
import { redirect } from 'next/navigation';
import { createTsolBridgeClient, getTsolBridgeConfigStatus } from '@/lib/tsolBridgeClient';
import LiveChatClient from './LiveChatClient';

export const dynamic = 'force-dynamic';

export default async function LiveChatPage({
    searchParams,
}: {
    searchParams: { [key: string]: string | undefined };
}) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) redirect('/login');

    const user = session.user as any;
    if (user.role === 'CUSTOMER') {
        redirect('/portal/dashboard');
    }

    const perms: string[] = Array.isArray(user.permissions) ? user.permissions : [];
    const canEditConfig = user.role === 'ADMIN' || perms.includes('SETTINGS_EDIT') || perms.includes('ADMIN');
    const agentName = user.name || user.email || 'ERP Agent';

    const status = await getTsolBridgeConfigStatus();
    const initialSessionId = searchParams?.session ? parseInt(searchParams.session, 10) : 0;
    const initialVisitorId = searchParams?.visitor ? parseInt(searchParams.visitor, 10) : 0;
    const initialTab = searchParams?.tab === 'visitors'
        ? 'visitors'
        : searchParams?.tab === 'config' || !status.configured
            ? 'config'
            : 'chat';

    let initialEmbedUrl: string | null = null;
    if (status.configured) {
        const client = await createTsolBridgeClient();
        if (client) {
            initialEmbedUrl = client.buildEmbedUrl({
                agentName,
                sessionId: !isNaN(initialSessionId) && initialSessionId > 0 ? initialSessionId : undefined,
            });
        }
    }

    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://inside.tsol.vn').replace(/\/+$/, '');

    return (
        <LiveChatClient
            initialConfigured={status.configured}
            initialBaseUrl={status.baseUrl}
            initialSource={status.source}
            initialEmbedUrl={initialEmbedUrl}
            initialTab={initialTab}
            initialSessionId={!isNaN(initialSessionId) && initialSessionId > 0 ? initialSessionId : null}
            initialVisitorId={!isNaN(initialVisitorId) && initialVisitorId > 0 ? initialVisitorId : null}
            agentName={agentName}
            canEditConfig={canEditConfig}
            webhookUrl={`${appOrigin}/api/webhooks/tsol-livechat`}
            allowedOrigin={appOrigin}
        />
    );
}
