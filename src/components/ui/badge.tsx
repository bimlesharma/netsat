import React from 'react';

type BadgeVariant = 'online' | 'offline' | 'idle' | 'neutral' | 'blue' | 'amber' | 'cyan' | 'purple';

type Props = {
  variant?: BadgeVariant;
  children: React.ReactNode;
  icon?: React.ReactNode;
  dot?: boolean;
  className?: string;
};

const VARIANT_STYLES: Record<BadgeVariant, { bg: string; border: string; text: string; dotBg: string }> = {
  online: {
    bg: 'rgba(16, 185, 129, 0.1)',
    border: 'rgba(16, 185, 129, 0.25)',
    text: '#10b981',
    dotBg: '#10b981',
  },
  offline: {
    bg: 'rgba(239, 68, 68, 0.1)',
    border: 'rgba(239, 68, 68, 0.25)',
    text: '#ef4444',
    dotBg: '#ef4444',
  },
  idle: {
    bg: 'rgba(255, 255, 255, 0.05)',
    border: 'rgba(255, 255, 255, 0.1)',
    text: '#a1a1aa',
    dotBg: '#71717a',
  },
  neutral: {
    bg: 'rgba(255, 255, 255, 0.04)',
    border: 'rgba(255, 255, 255, 0.08)',
    text: '#d4d4d8',
    dotBg: '#a1a1aa',
  },
  blue: {
    bg: 'rgba(59, 130, 246, 0.1)',
    border: 'rgba(59, 130, 246, 0.25)',
    text: '#60a5fa',
    dotBg: '#3b82f6',
  },
  cyan: {
    bg: 'rgba(59, 130, 246, 0.1)',
    border: 'rgba(59, 130, 246, 0.25)',
    text: '#60a5fa',
    dotBg: '#3b82f6',
  },
  purple: {
    bg: 'rgba(168, 85, 247, 0.1)',
    border: 'rgba(168, 85, 247, 0.25)',
    text: '#c084fc',
    dotBg: '#a855f7',
  },
  amber: {
    bg: 'rgba(245, 158, 11, 0.1)',
    border: 'rgba(245, 158, 11, 0.25)',
    text: '#f59e0b',
    dotBg: '#f59e0b',
  },
};

export function Badge({ variant = 'neutral', children, icon, dot, className = '' }: Props) {
  const style = VARIANT_STYLES[variant] || VARIANT_STYLES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium tracking-tight ${className}`}
      style={{
        backgroundColor: style.bg,
        border: `1px solid ${style.border}`,
        color: style.text,
      }}
    >
      {dot && (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: style.dotBg }}
        />
      )}
      {icon}
      <span>{children}</span>
    </span>
  );
}
