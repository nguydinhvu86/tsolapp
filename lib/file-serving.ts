import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { verifySignedFileToken } from '@/lib/crypto';
import fs from 'fs';
import path from 'path';

const PUBLIC_BUCKETS = new Set(['avatars', 'branding', 'company']);

export async function serveProtectedUploadFile(req: NextRequest, params: { path: string[] }) {
    try {
        const uploadsDir = path.resolve(process.cwd(), 'uploads_data');
        const publicUploadsDir = path.resolve(process.cwd(), 'public', 'uploads');

        // Path Traversal Security: reject empty paths, dot segments, slashes, backslashes, and null bytes
        const rawSegments = params.path || [];
        if (
            rawSegments.length === 0 ||
            rawSegments.some(
                segment => !segment || segment === '..' || segment === '.' || /[\\\/\0]/.test(segment)
            )
        ) {
            return new NextResponse('File Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
        const safeSegments = rawSegments;

        // Access Control: avatars/branding/company remain public; sensitive buckets require internal staff session OR valid HMAC ?ftok=
        const bucket = safeSegments[0];
        if (!PUBLIC_BUCKETS.has(bucket)) {
            const relPath = safeSegments.join('/');
            const ftok = req.nextUrl.searchParams.get('ftok');
            const hasValidToken = verifySignedFileToken(ftok, relPath);
            if (!hasValidToken) {
                const session = await getServerSession(authOptions);
                if (!session?.user?.id) {
                    return new NextResponse('Unauthorized', { status: 401, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
                }
                if (session.user.role === 'CUSTOMER') {
                    return new NextResponse('Forbidden', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
                }
            }
        }

        const uploadsPrefix = uploadsDir.toLowerCase() + path.sep;
        const publicPrefix = publicUploadsDir.toLowerCase() + path.sep;

        const targetPath = path.resolve(uploadsDir, ...safeSegments);
        const isInUploadsDir = targetPath.toLowerCase().startsWith(uploadsPrefix);
        let finalPath = targetPath;

        if (!isInUploadsDir || !fs.existsSync(finalPath) || fs.statSync(finalPath).isDirectory()) {
            const fallbackPath = path.resolve(publicUploadsDir, ...safeSegments);
            const isInPublicUploads = fallbackPath.toLowerCase().startsWith(publicPrefix);

            if (isInPublicUploads && fs.existsSync(fallbackPath) && !fs.statSync(fallbackPath).isDirectory()) {
                finalPath = fallbackPath;
            } else {
                return new NextResponse('File Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
            }
        }

        // Verify resolved real path cannot escape allowed directories via symlinks
        const realFinalPath = fs.realpathSync(finalPath);
        const realUploadsPrefix = fs.existsSync(uploadsDir) ? fs.realpathSync(uploadsDir).toLowerCase() + path.sep : uploadsPrefix;
        const realPublicPrefix = fs.existsSync(publicUploadsDir) ? fs.realpathSync(publicUploadsDir).toLowerCase() + path.sep : publicPrefix;
        const realLower = realFinalPath.toLowerCase();
        if (!realLower.startsWith(realUploadsPrefix) && !realLower.startsWith(realPublicPrefix)) {
            return new NextResponse('File Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }

        const stats = fs.statSync(finalPath);
        const fileBuffer = fs.readFileSync(finalPath);

        const ext = path.extname(finalPath).toLowerCase();
        let mimeType = 'application/octet-stream';

        switch (ext) {
            case '.png': mimeType = 'image/png'; break;
            case '.jpg':
            case '.jpeg': mimeType = 'image/jpeg'; break;
            case '.gif': mimeType = 'image/gif'; break;
            case '.webp': mimeType = 'image/webp'; break;
            case '.svg': mimeType = 'image/svg+xml'; break;
            case '.pdf': mimeType = 'application/pdf'; break;
            case '.xml': mimeType = 'application/xml; charset=utf-8'; break;
            case '.mp4': mimeType = 'video/mp4'; break;
            case '.webm': mimeType = 'video/webm'; break;
            case '.doc': mimeType = 'application/msword'; break;
            case '.docx': mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'; break;
            case '.xls': mimeType = 'application/vnd.ms-excel'; break;
            case '.xlsx': mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; break;
            case '.ppt': mimeType = 'application/vnd.ms-powerpoint'; break;
            case '.pptx': mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'; break;
            case '.txt': case '.csv': mimeType = 'text/plain; charset=utf-8'; break;
            case '.zip': mimeType = 'application/zip'; break;
            case '.rar': mimeType = 'application/vnd.rar'; break;
        }

        const headers = new Headers();
        headers.set('Content-Type', mimeType);
        headers.set('X-Content-Type-Options', 'nosniff');

        if (ext === '.svg' || ext === '.xml' || ext === '.html' || ext === '.htm') {
            headers.set('Content-Disposition', `attachment; filename="${encodeURIComponent(path.basename(finalPath))}"`);
            headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
        } else {
            headers.set('Content-Disposition', `inline; filename="${encodeURIComponent(path.basename(finalPath))}"`);
        }

        headers.set('Content-Length', stats.size.toString());
        headers.set('Cache-Control', PUBLIC_BUCKETS.has(bucket) ? 'public, max-age=3600' : 'private, no-store');

        return new NextResponse(fileBuffer, {
            status: 200,
            headers,
        });
    } catch (e) {
        console.error('Error serving protected file:', e);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
