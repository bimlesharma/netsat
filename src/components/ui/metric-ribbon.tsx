'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';

export type MetricItem = {
  label: string;
  value: string | number;
  subvalue?: string;
  icon?: LucideIcon;
  dotColor?: string;
  badge?: React.ReactNode;
};

type MetricRibbonProps = {
  metrics: MetricItem[];
  className?: string;
};

export function MetricRibbon({ metrics, className = '' }: MetricRibbonProps) {
  return (
    <div
      className={`h-8 px-2.5 bg-[#111114] border border-white/[0.08] rounded-md flex items-center divide-x divide-white/[0.06] overflow-x-auto custom-scrollbar shrink-0 text-xs font-mono ${className}`}
    >
      {metrics.map((m, idx) => {
        const Icon = m.icon;
        return (
          <div
            key={idx}
            className={`flex items-center gap-1.5 whitespace-nowrap px-3 first:pl-0.5 last:pr-0.5 min-w-0`}
          >
            {m.dotColor && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: m.dotColor }}
              />
            )}
            {Icon && <Icon size={12} className="text-zinc-500 shrink-0" />}
            <span className="text-zinc-500 text-[11px] truncate">{m.label}:</span>
            <span className="text-zinc-100 font-semibold truncate">{m.value}</span>
            {m.subvalue && (
              <span className="text-zinc-500 text-[10px] hidden sm:inline truncate">
                {m.subvalue}
              </span>
            )}
            {m.badge}
          </div>
        );
      })}
    </div>
  );
}
