import React from 'react';

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton-shimmer ${className}`} style={style} />;
}

export function StatCardSkeleton() {
  return (
    <div className="surface-card p-3.5 sm:p-4 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between">
        <Skeleton className="w-20 h-3" />
        <Skeleton className="w-6 h-6 rounded-md" />
      </div>
      <Skeleton className="w-28 h-6" />
      <Skeleton className="w-36 h-3" />
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="p-3 border-b border-white/[0.08] flex gap-4 bg-zinc-900/30">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3.5 flex-1" />
        ))}
      </div>
      <div className="p-3 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-4 items-center">
            {Array.from({ length: cols }).map((_, j) => (
              <Skeleton key={j} className="h-3.5 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="surface-card p-4 space-y-3">
      <div className="flex justify-between items-center">
        <div>
          <Skeleton className="w-28 h-4 mb-1" />
          <Skeleton className="w-40 h-3" />
        </div>
        <Skeleton className="w-24 h-6 rounded-md" />
      </div>
      <Skeleton className="w-full h-56 rounded-md" />
    </div>
  );
}
