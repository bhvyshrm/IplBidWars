'use client';

import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle } from 'lucide-react';

interface ContextualHintProps {
  title: string;
  text: string;
  align?: 'left' | 'right' | 'center';
}

export function ContextualHint({
  title,
  text,
  align = 'center',
}: ContextualHintProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const alignmentClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
      ? 'right-0'
      : 'left-1/2 -translate-x-1/2';

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-label={`Help: ${title}`}
        className="w-4 h-4 rounded-full bg-white/10 hover:bg-[#35C5E8]/30 border border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3 h-3" />
      </button>

      {isOpen && (
        <div
          role="tooltip"
          className={`absolute bottom-full mb-2 ${alignmentClass} w-56 sm:w-64 z-50 rounded-xl bg-[#071B35] border-2 border-[#35C5E8]/70 p-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.9)] text-left pointer-events-auto`}
        >
          <p className="font-game font-black text-[11px] uppercase tracking-wider text-[#35C5E8] mb-0.5">
            {title}
          </p>
          <p className="font-sans text-[11px] text-white/85 leading-snug">
            {text}
          </p>
        </div>
      )}
    </div>
  );
}
