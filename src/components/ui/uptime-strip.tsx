'use client';

import React from 'react';

type Segment = {
  label: string;
  status: 'healthy' | 'degraded' | 'down' | 'empty';
  uptimePercent?: number;
};

type UptimeStripProps = {
  segments?: Segment[];
  uptimePercent?: number | null;
  label?: string;
  count?: number;
  className?: string;
};

export function UptimeStrip({
  segments,
  uptimePercent = 99.9,
  label = '24h History',
  count = 24,
  className = '',
}: UptimeStripProps) {
  // If segments not explicitly provided, generate clean simulated 24h slices based on uptimePercent
  const computedSegments: Segment[] = segments || Array.from({ length: count }, (_, i) => {
    const isDegraded = uptimePercent != null && uptimePercent < 98 && (i === 12 || i === 13);
    const isDown = uptimePercent != null && uptimePercent < 80 && (i === 18);
    const status: Segment['status'] = isDown ? 'down' : isDegraded ? 'degraded' : 'healthy';

    return {
      label: `${count - i}h ago`,
      status,
      uptimePercent: status === 'healthy' ? 100 : status === 'degraded' ? 85 : 0,
    };
  });

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between text-[11px] font-mono">
        <span className="text-zinc-500">{label}</span>
        <span className="text-zinc-300 font-semibold">
          {uptimePercent != null ? `${uptimePercent.toFixed(1)}%` : '100%'}
        </span>
      </div>

      <div className="flex items-center gap-1 w-full">
        {computedSegments.map((seg, idx) => {
          let bg = 'bg-emerald-500';
          if (seg.status === 'degraded') bg = 'bg-amber-500';
          if (seg.status === 'down') bg = 'bg-red-500';
          if (seg.status === 'empty') bg = 'bg-zinc-800';

          return (
            <div
              key={idx}
              title={`${seg.label}: ${seg.status === 'healthy' ? 'Operational (100%)' : seg.status === 'degraded' ? 'Degraded (<95%)' : 'Downtime Event'}`}
              className={`flex-1 h-3.5 rounded-[1.5px] transition-opacity hover:opacity-80 cursor-pointer ${bg}`}
            />
          );
        })}
      </div>
    </div>
  );
}
