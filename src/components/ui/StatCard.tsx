import React from 'react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon?: React.ReactNode;
  accentColor?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  subValue,
  icon,
  accentColor,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        'bg-[#141821] border border-[#242D3D] rounded-2xl p-4 flex flex-col justify-between hover:border-[#323D52] transition-colors',
        className
      )}
    >
      <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[#929BAA] mb-2">
        <span>{label}</span>
        {icon && <span className="text-[#929BAA]">{icon}</span>}
      </div>
      <div>
        <div
          className="text-2xl font-black tracking-tight tabular-nums"
          style={{ color: accentColor || '#F8FAFC' }}
        >
          {value}
        </div>
        {subValue && (
          <div className="text-xs text-[#929BAA] mt-1 flex items-center gap-1">
            {subValue}
          </div>
        )}
      </div>
    </div>
  );
}
