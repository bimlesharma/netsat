'use client';

import React from 'react';
import { LucideIcon, RefreshCw } from 'lucide-react';

type PageHeaderProps = {
  title: string;
  subtitle: string;
  icon?: LucideIcon;
  lastUpdated?: Date | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  children?: React.ReactNode;
  badge?: React.ReactNode;
};

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  onRefresh,
  isRefreshing = false,
  children,
  badge,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 mb-2.5 border-b border-white/[0.06] shrink-0 z-10">
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          {Icon && (
            <div className="w-5.5 h-5.5 rounded bg-zinc-800 border border-white/[0.08] text-zinc-300 flex items-center justify-center shrink-0">
              <Icon size={13} />
            </div>
          )}
          <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white truncate">
            {title}
          </h1>
          {badge}
        </div>
        <p className="text-[11.5px] text-zinc-500 font-mono truncate">
          {subtitle}
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {children}
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="btn-interactive inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-xs font-mono font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh data"
          >
            <RefreshCw size={11} className={isRefreshing ? 'animate-spin text-zinc-400' : 'text-zinc-400'} />
            <span>Refresh</span>
          </button>
        )}
      </div>
    </div>
  );
}
