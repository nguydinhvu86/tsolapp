import { NextRequest } from 'next/server';
import { serveProtectedUploadFile } from '@/lib/file-serving';

export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) {
    return serveProtectedUploadFile(req, params);
}
