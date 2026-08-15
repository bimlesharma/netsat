import React from 'react';
import { LucideIcon } from 'lucide-react';

type StatCardProps = {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  color?: string;
  subtitle?: string;
  badge?: React.ReactNode;
  trend?: string;
  onClick?: () => void;
  className?: string;
};

export function StatCard({
  label,
  value,
  icon: Icon,
  subtitle,
  badge,
  onClick,
  className = '',
}: StatCardProps) {
  return (
    <div
      onClick={onClick}
      className={`surface-card surface-card-hover p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 relative overflow-hidden ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase truncate">
          {label}
        </span>
        {Icon && (
          <div className="w-6 h-6 rounded-md bg-zinc-850 border border-white/[0.06] text-zinc-400 flex items-center justify-center shrink-0">
            <Icon size={13} />
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-zinc-100 truncate">
          {value}
        </p>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>

      {subtitle && (
        <p className="text-[11px] text-zinc-500 font-mono truncate">
          {subtitle}
        </p>
      )}
    </div>
  );
}
