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
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 p-4 sm:p-5 md:rounded-[1.25rem] md:border md:border-[rgba(45,244,255,0.15)] bg-[#09090c]/95 backdrop-blur-3xl shadow-[0_0_50px_rgba(45,244,255,0.05)] shrink-0 relative z-20">
      <div>
        <div className="flex items-center gap-2.5 mb-1">
          {Icon && (
            <div className="p-1.5 rounded-lg bg-[rgba(45,244,255,0.08)] border border-[rgba(45,244,255,0.18)] text-primary">
              <Icon size={20} />
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        <div className="flex items-center gap-3 text-xs sm:text-sm text-muted-foreground">
          <span>{subtitle}</span>
          {currentTime && (
            <>
              <span className="text-[#3f3f46]">·</span>
              <span className="flex items-center gap-1 text-[#a1a1aa] font-mono text-xs">
                <Clock size={12} className="text-primary" />
                {currentTime} IST
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        {children}
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="btn-interactive flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(45,244,255,0.25)] text-[#a1a1aa] hover:text-foreground transition-all cursor-pointer disabled:opacity-50"
            title="Refresh telemetry"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin text-primary' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}
      </div>
    </div>
  );
}
