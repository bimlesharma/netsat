import React from 'react';
import { LucideIcon } from 'lucide-react';

type StatCardProps = {
  label: string;
  value: string | number;
  icon: LucideIcon;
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
  color = '#2df4ff',
  subtitle,
  badge,
  onClick,
  className = '',
}: StatCardProps) {
  return (
    <div
      onClick={onClick}
      className={`glass-card glass-card-hover p-4 sm:p-5 flex items-center justify-between gap-4 relative overflow-hidden ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Top micro accent gradient */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-70"
        style={{
          background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
        }}
      />

      <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
        <div
          className="p-2.5 sm:p-3 rounded-xl shrink-0 transition-transform duration-200"
          style={{
            backgroundColor: `${color}14`,
            border: `1px solid ${color}25`,
            color: color,
          }}
        >
          <Icon size={20} className="shrink-0" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase mb-0.5 truncate">
            {label}
          </p>
          <div className="flex items-baseline gap-2">
            <p
              className="text-xl sm:text-2xl font-extrabold tracking-tight truncate"
              style={{ color }}
            >
              {value}
            </p>
          </div>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground font-normal truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {badge && <div className="shrink-0">{badge}</div>}
    </div>
  );
}
