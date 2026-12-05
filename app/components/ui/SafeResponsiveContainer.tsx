'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveContainer as RechartsResponsiveContainer } from 'recharts';

type ResponsiveContainerProps = React.ComponentProps<typeof RechartsResponsiveContainer>;

/**
 * Drop-in replacement for Recharts 3.x ResponsiveContainer.
 *
 * Recharts 3.x initializes ResponsiveContainer with `initialDimension = { width: -1, height: -1 }`
 * and logs `The width(-1) and height(-1) of chart should be greater than 0` on the very first
 * render whenever both `width` and `height` are percentages (e.g. `width="100%" height="100%"`)
 * before its internal `useEffect` measures the DOM.
 *
 * This wrapper measures the host box on mount and via `ResizeObserver`, and only mounts the
 * inner Recharts ResponsiveContainer once positive pixel dimensions are known.
 */
export function SafeResponsiveContainer({
    width = '100%',
    height = '100%',
    minWidth,
    minHeight,
    maxHeight,
    aspect,
    id,
    className,
    style,
    onResize,
    children,
    ...rest
}: ResponsiveContainerProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const onResizeRef = useRef(onResize);
    onResizeRef.current = onResize;

    const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);

    useEffect(() => {
        const el = hostRef.current;
        if (!el) return;

        const updateSize = (rawW: number, rawH: number) => {
            let rw = typeof width === 'number' ? Math.round(width) : Math.round(rawW);
            let rh = typeof height === 'number' ? Math.round(height) : Math.round(rawH);

            if (aspect && aspect > 0) {
                if (rw > 0) {
                    rh = Math.round(rw / aspect);
                } else if (rh > 0) {
                    rw = Math.round(rh * aspect);
                }
                if (typeof maxHeight === 'number' && rh > maxHeight) {
                    rh = maxHeight;
                }
            }

            if (rw > 0 && rh > 0) {
                setMeasured((prev) => {
                    if (prev && prev.width === rw && prev.height === rh) return prev;
                    return { width: rw, height: rh };
                });
                onResizeRef.current?.(rw, rh);
            }
        };

        const rect = el.getBoundingClientRect();
        updateSize(rect.width, rect.height);

        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            updateSize(entry.contentRect.width, entry.contentRect.height);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [width, height, aspect, maxHeight]);

    return (
        <div
            ref={hostRef}
            id={id != null ? String(id) : undefined}
            className={typeof className === 'string' ? `recharts-responsive-container ${className}` : 'recharts-responsive-container'}
            style={{
                position: 'relative',
                width,
                height,
                minWidth: minWidth ?? 0,
                minHeight,
                maxHeight,
                ...style,
            }}
        >
            <div style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
                {measured ? (
                    <RechartsResponsiveContainer
                        width={measured.width}
                        height={measured.height}
                        initialDimension={measured}
                        {...rest}
                    >
                        {children}
                    </RechartsResponsiveContainer>
                ) : null}
            </div>
        </div>
    );
}

export { SafeResponsiveContainer as ResponsiveContainer };
