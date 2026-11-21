import React from 'react';
import { cn } from '@/lib/utils';
import { PlayerRole } from '@/lib/types';
import { Globe } from 'lucide-react';

interface BadgeProps {
  children?: React.ReactNode;
  variant?: 'default' | 'lime' | 'gold' | 'red' | 'blue' | 'purple' | 'slate';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function Badge({
  children,
  variant = 'default',
  size = 'sm',
  className,
}: BadgeProps) {
  const variants = {
    default: 'bg-slate-800/80 text-slate-300 border-slate-700',
    lime: 'bg-[#CCFF00]/15 text-[#CCFF00] border-[#CCFF00]/30 font-semibold',
    gold: 'bg-amber-500/15 text-amber-400 border-amber-500/30 font-semibold',
    red: 'bg-rose-500/15 text-rose-400 border-rose-500/30 font-semibold',
    blue: 'bg-sky-500/15 text-sky-400 border-sky-500/30 font-semibold',
    purple: 'bg-purple-500/15 text-purple-300 border-purple-500/30 font-semibold',
    slate: 'bg-slate-800 text-slate-400 border-slate-700',
  };

  const sizes = {
    xs: 'text-[10px] px-1.5 py-0.5 rounded',
    sm: 'text-xs px-2.5 py-1 rounded-md',
    md: 'text-sm px-3 py-1.5 rounded-lg',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-mono font-medium tracking-wide uppercase border shrink-0',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </span>
  );
}

export function RoleBadge({ role, size = 'sm' }: { role: PlayerRole; size?: 'xs' | 'sm' | 'md' }) {
  const roleConfig: Record<PlayerRole, { variant: BadgeProps['variant']; label: string }> = {
    Batter: { variant: 'blue', label: 'Batter' },
    Bowler: { variant: 'purple', label: 'Bowler' },
    'All-Rounder': { variant: 'lime', label: 'All-Rounder' },
    Wicketkeeper: { variant: 'gold', label: 'Wicketkeeper' },
  };

  const config = roleConfig[role] || { variant: 'default', label: role };

  return (
    <Badge variant={config.variant} size={size}>
      {config.label}
    </Badge>
  );
}

export function OverseasBadge({ size = 'sm' }: { size?: 'xs' | 'sm' | 'md' }) {
  return (
    <Badge variant="blue" size={size} className="gap-1 bg-sky-950/60 text-sky-300 border-sky-800/60">
      <Globe className="w-3 h-3 text-sky-400" />
      <span>Overseas</span>
    </Badge>
  );
}

export function StatusBadge({ status }: { status: 'UPCOMING' | 'IN_AUCTION' | 'SOLD' | 'UNSOLD' }) {
  switch (status) {
    case 'IN_AUCTION':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#CCFF00]/20 text-[#CCFF00] border border-[#CCFF00]/40 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-[#CCFF00]" />
          LIVE ON BLOCK
        </span>
      );
    case 'SOLD':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
          SOLD
        </span>
      );
    case 'UNSOLD':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
          UNSOLD
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800/80 text-slate-400 border border-slate-700">
          IN QUEUE
        </span>
      );
  }
}
