import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  position?: 'right' | 'left' | 'bottom';
  className?: string;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  children,
  position = 'right',
  className,
}: DrawerProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const positionClasses = {
    right: 'inset-y-0 right-0 w-full sm:max-w-md border-l animate-in slide-in-from-right duration-200',
    left: 'inset-y-0 left-0 w-full sm:max-w-md border-r animate-in slide-in-from-left duration-200',
    bottom: 'inset-x-0 bottom-0 max-h-[85vh] border-t rounded-t-3xl animate-in slide-in-from-bottom duration-200',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div
        className={cn(
          'fixed z-10 flex flex-col bg-[#141821] border-[#242D3D] shadow-2xl text-[#F8FAFC]',
          positionClasses[position],
          className
        )}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#242D3D] bg-[#090B10]">
          <div className="font-bold text-[#F8FAFC] text-base tracking-wide">{title}</div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[#929BAA] hover:text-[#F8FAFC] hover:bg-[#1C2330] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
