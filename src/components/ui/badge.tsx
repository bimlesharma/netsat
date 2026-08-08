import React from 'react';

type BadgeVariant = 'online' | 'offline' | 'idle' | 'cyan' | 'purple' | 'amber' | 'neutral';

type Props = {
  variant?: BadgeVariant;
  children: React.ReactNode;
  icon?: React.ReactNode;
  dot?: boolean;
  className?: string;
};

const VARIANT_STYLES: Record<BadgeVariant, { bg: string; border: string; text: string; dotBg: string }> = {
  online: {
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.25)',
    text: '#34d399',
    dotBg: '#10b981',
  },
  offline: {
    bg: 'rgba(244, 63, 94, 0.12)',
    border: 'rgba(244, 63, 94, 0.25)',
    text: '#fda4af',
    dotBg: '#f43f5e',
  },
  idle: {
    bg: 'rgba(113, 113, 122, 0.15)',
    border: 'rgba(113, 113, 122, 0.25)',
    text: '#a1a1aa',
    dotBg: '#71717a',
  },
  cyan: {
    bg: 'rgba(45, 244, 255, 0.12)',
    border: 'rgba(45, 244, 255, 0.25)',
    text: '#2df4ff',
    dotBg: '#2df4ff',
  },
  purple: {
    bg: 'rgba(139, 92, 246, 0.12)',
    border: 'rgba(139, 92, 246, 0.25)',
    text: '#c084fc',
    dotBg: '#8b5cf6',
  },
  amber: {
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.25)',
    text: '#fcd34d',
    dotBg: '#f59e0b',
  },
  neutral: {
    bg: 'rgba(255, 255, 255, 0.05)',
    border: 'rgba(255, 255, 255, 0.08)',
    text: '#d4d4d8',
    dotBg: '#a1a1aa',
  },
};

export function Badge({ variant = 'neutral', children, icon, dot, className = '' }: Props) {
  const style = VARIANT_STYLES[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide ${className}`}
      style={{
        backgroundColor: style.bg,
        border: `1px solid ${style.border}`,
        color: style.text,
      }}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${variant === 'online' ? 'pulse-green' : variant === 'offline' ? 'pulse-red' : ''}`}
          style={{ backgroundColor: style.dotBg }}
        />
      )}
      {icon}
      <span>{children}</span>
    </span>
  );
}
