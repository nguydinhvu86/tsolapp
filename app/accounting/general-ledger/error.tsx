'use client';

import { RouteErrorFallback } from '@/app/components/ui/RouteErrorFallback';

export default function ErrorBoundary({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return <RouteErrorFallback error={error} reset={reset} />;
}
