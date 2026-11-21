import React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold';
  size?: 'sm' | 'md' | 'lg' | 'compact';
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-bold tracking-wide transition-all duration-150 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-[0.98] cursor-pointer';

    const variants = {
      primary:
        'bg-gradient-to-r from-[#F5BD47] via-[#E5A93C] to-[#C98816] text-[#07090E] font-black hover:from-[#FFC95C] hover:to-[#D99522] shadow-[0_0_20px_rgba(229,169,60,0.28)] hover:shadow-[0_0_30px_rgba(229,169,60,0.45)] border border-[#FDE68A]/30',
      secondary:
        'bg-[#111722] text-slate-100 hover:bg-[#161E2C] border border-[#1E2838] hover:border-[#2A384E]',
      outline:
        'bg-transparent text-slate-200 border border-[#2A384E] hover:border-[#E5A93C] hover:text-[#E5A93C] hover:bg-[#E5A93C]/5',
      ghost:
        'bg-transparent text-slate-300 hover:text-white hover:bg-white/5',
      danger:
        'bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 hover:border-red-500/60',
      gold:
        'bg-gradient-to-r from-[#F5BD47] via-[#E5A93C] to-[#C98816] text-[#07090E] font-black hover:from-[#FFC95C] hover:to-[#D99522] shadow-[0_0_25px_rgba(229,169,60,0.3)] border border-[#FDE68A]/40',
    };

    const sizes = {
      compact: 'text-xs px-2.5 py-1.5 h-7 gap-1',
      sm: 'text-xs px-3.5 py-2 h-9 gap-1.5',
      md: 'text-sm px-5 py-2.5 h-11 gap-2',
      lg: 'text-base px-6 py-3.5 h-13 gap-2.5 font-extrabold',
    };

    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          baseStyles,
          variants[variant],
          sizes[size],
          fullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {leftIcon && <span className="shrink-0">{leftIcon}</span>}
        <span>{children}</span>
        {rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
