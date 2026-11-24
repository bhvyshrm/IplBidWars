'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { audioManager } from '@/lib/audio-manager';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold' | 'orange';
  size?: 'sm' | 'md' | 'lg' | 'compact';
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  disableSound?: boolean;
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
      disableSound = false,
      children,
      disabled,
      onClick,
      onMouseEnter,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-bold tracking-wide transition-all duration-150 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7F36B] disabled:opacity-40 disabled:cursor-not-allowed select-none active:scale-[0.98] cursor-pointer';

    const variants = {
      primary:
        'bg-[#C7F36B] text-[#090B10] font-black hover:bg-[#D5F785] shadow-[0_0_20px_rgba(199,243,107,0.3)] hover:shadow-[0_0_28px_rgba(199,243,107,0.5)] border border-[#DCF996]',
      secondary:
        'bg-[#141821] text-[#F8FAFC] hover:bg-[#1C2330] border border-[#242D3D] hover:border-[#323D52]',
      outline:
        'bg-transparent text-[#F8FAFC] border border-[#242D3D] hover:border-[#C7F36B] hover:text-[#C7F36B] hover:bg-[#C7F36B]/5',
      ghost:
        'bg-transparent text-[#929BAA] hover:text-[#F8FAFC] hover:bg-white/5',
      danger:
        'bg-[#FF5D68]/20 text-[#FF5D68] border border-[#FF5D68]/40 hover:bg-[#FF5D68]/30 hover:border-[#FF5D68]/70',
      orange:
        'bg-[#FF9F43] text-[#090B10] font-black hover:bg-[#FFB266] shadow-[0_0_20px_rgba(255,159,67,0.3)] hover:shadow-[0_0_28px_rgba(255,159,67,0.5)] border border-[#FFBF80]',
      gold:
        'bg-[#F5C451] text-[#090B10] font-black hover:bg-[#F7D175] shadow-[0_0_20px_rgba(245,196,81,0.3)] hover:shadow-[0_0_28px_rgba(245,196,81,0.5)] border border-[#F9DC90]',
    };

    const sizes = {
      compact: 'text-xs px-2.5 py-1.5 h-7 gap-1',
      sm: 'text-xs px-3.5 py-2 h-9 gap-1.5',
      md: 'text-sm px-5 py-2.5 h-11 gap-2',
      lg: 'text-base px-6 py-3.5 h-12 gap-2.5 font-extrabold',
    };

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!disabled && !disableSound) {
        audioManager.playSound('button-click');
      }
      onClick?.(e);
    };

    const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!disabled && !disableSound) {
        audioManager.playSound('button-hover');
      }
      onMouseEnter?.(e);
    };

    return (
      <button
        ref={ref}
        disabled={disabled}
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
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
