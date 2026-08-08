import React from 'react';

export function Skeleton({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton-shimmer ${className}`} style={style} />;
}

export function StatCardSkeleton() {
  return (
    <div className="glass-card p-4 sm:p-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 w-full">
        <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
        <div className="flex-1">
          <Skeleton className="w-20 h-3 mb-2" />
          <Skeleton className="w-28 h-6" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="glass-card overflow-hidden">
      <div className="p-4 border-b border-[rgba(255,255,255,0.06)] flex gap-4">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-4 flex-1" />
        ))}
      </div>
      <div className="p-4 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-4 items-center">
            {Array.from({ length: cols }).map((_, j) => (
              <Skeleton key={j} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <Skeleton className="w-32 h-4 mb-2" />
          <Skeleton className="w-48 h-3" />
        </div>
        <Skeleton className="w-28 h-7 rounded-lg" />
      </div>
      <Skeleton className="w-full h-64 rounded-xl" />
    </div>
  );
}
