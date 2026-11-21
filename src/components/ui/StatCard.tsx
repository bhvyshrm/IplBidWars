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
        'bg-[#131924] border border-[#1E2838] rounded-xl p-4 flex flex-col justify-between hover:border-[#2A384E] transition-colors',
        className
      )}
    >
      <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
        <span>{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div>
        <div
          className="text-2xl font-extrabold tracking-tight tabular-nums"
          style={{ color: accentColor || '#F8FAFC' }}
        >
          {value}
        </div>
        {subValue && (
          <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
            {subValue}
          </div>
        )}
      </div>
    </div>
  );
}
