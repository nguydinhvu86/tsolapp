// Lightweight in-memory sliding-window rate limiter for auth, 2FA, and public endpoints

interface RateBucket {
    count: number;
    resetAt: number;
}

const buckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 10000;

function pruneAndEvict(now: number) {
    if (buckets.size < MAX_BUCKETS) return;
    buckets.forEach((bucket, key) => {
        if (bucket.resetAt <= now) {
            buckets.delete(key);
        }
    });
    // Hard cap FIFO eviction if still at or above MAX_BUCKETS after pruning expired entries
    while (buckets.size >= MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey === undefined) break;
        buckets.delete(oldestKey);
    }
}

export function checkRateLimit(
    key: string,
    maxAttempts: number,
    windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
        if (!existing) {
            pruneAndEvict(now);
        }
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return {
            allowed: true,
            remaining: Math.max(0, maxAttempts - 1),
            retryAfterSeconds: Math.ceil(windowMs / 1000),
        };
    }

    existing.count += 1;
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

    return {
        allowed: existing.count <= maxAttempts,
        remaining: Math.max(0, maxAttempts - existing.count),
        retryAfterSeconds,
    };
}

export function resetRateLimit(key: string) {
    buckets.delete(key);
}
