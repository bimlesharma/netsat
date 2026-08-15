'use client';

import React, { useState, useEffect } from 'react';
import { LucideIcon, Clock, RefreshCw } from 'lucide-react';
import { formatIST } from '@/lib/time';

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
  lastUpdated,
  onRefresh,
  isRefreshing = false,
  children,
  badge,
}: PageHeaderProps) {
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const update = () => setCurrentTime(formatIST(new Date(), 'HH:mm:ss'));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-3 border-b border-white/[0.08] shrink-0 z-20">
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          {Icon && (
            <div className="w-6 h-6 rounded-md bg-zinc-800/80 border border-white/[0.08] text-zinc-300 flex items-center justify-center shrink-0">
              <Icon size={14} />
            </div>
          )}
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-white truncate">
            {title}
          </h1>
          {badge}
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400 flex-wrap">
          <span className="truncate">{subtitle}</span>
          {currentTime && (
            <>
              <span className="text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400 bg-zinc-900/60 border border-white/[0.06] px-1.5 py-0.5 rounded">
                <Clock size={11} className="text-zinc-500" />
                {currentTime} IST
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {children}
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="btn-interactive inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh data"
          >
            <RefreshCw size={12} className={isRefreshing ? 'animate-spin text-zinc-400' : 'text-zinc-400'} />
            <span>Refresh</span>
          </button>
        )}
      </div>
    </div>
  );
}
