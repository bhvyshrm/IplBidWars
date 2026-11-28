import React from 'react';
import { cn } from '@/lib/utils';
import { PlayerRole } from '@/lib/types';
import { Globe } from 'lucide-react';

interface BadgeProps {
  children?: React.ReactNode;
  variant?: 'default' | 'lime' | 'orange' | 'gold' | 'red' | 'blue' | 'purple' | 'slate';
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
    default: 'bg-[#1C2330] text-[#929BAA] border-[#242D3D]',
    lime: 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/30 font-bold',
    orange: 'bg-[#FF9F43]/15 text-[#FF9F43] border-[#FF9F43]/30 font-bold',
    gold: 'bg-[#F5C451]/15 text-[#F5C451] border-[#F5C451]/30 font-bold',
    red: 'bg-[#FF5D68]/15 text-[#FF5D68] border-[#FF5D68]/30 font-bold',
    blue: 'bg-sky-500/15 text-sky-400 border-sky-500/30 font-bold',
    purple: 'bg-purple-500/15 text-purple-300 border-purple-500/30 font-bold',
    slate: 'bg-[#141821] text-[#929BAA] border-[#242D3D]',
  };

  const sizes = {
    xs: 'text-[10px] px-1.5 py-0.5 rounded-md',
    sm: 'text-xs px-2.5 py-1 rounded-lg',
    md: 'text-sm px-3 py-1.5 rounded-xl',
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
    Wicketkeeper: { variant: 'orange', label: 'Wicketkeeper' },
    Spinner: { variant: 'gold', label: 'Spinner' },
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
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#C7F36B]/20 text-[#C7F36B] border border-[#C7F36B]/40 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-[#C7F36B]" />
          LIVE ON BLOCK
        </span>
      );
    case 'SOLD':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#FF9F43]/20 text-[#FF9F43] border border-[#FF9F43]/40">
          SOLD
        </span>
      );
    case 'UNSOLD':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#FF5D68]/20 text-[#FF5D68] border border-[#FF5D68]/40">
          UNSOLD
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#1C2330] text-[#929BAA] border border-[#242D3D]">
          IN QUEUE
        </span>
      );
  }
}
