'use client';

import React, { useState } from 'react';
import { MapPin, Sparkles, Shield } from 'lucide-react';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { getPublicFranchisePersonality } from '@/lib/ai/franchise-personalities';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';
import { BottomSheet } from '@/components/ui/BottomSheet';

interface FranchiseGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FranchiseGuideModal({
  isOpen,
  onClose,
}: FranchiseGuideModalProps) {
  const [selectedId, setSelectedId] = useState<string>(FRANCHISE_CATALOG[0].id);

  const selected =
    FRANCHISE_CATALOG.find((f) => f.id === selectedId) ?? FRANCHISE_CATALOG[0];
  const personality = getPublicFranchisePersonality(selected.id);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="FRANCHISE GUIDE"
      subtitle="10 Franchises • ₹100 Cr Purse Each • Unique AI Tendencies"
      accentColor={selected.primaryColor}
      maxWidthClass="sm:max-w-3xl"
    >
      <div className="space-y-4">
        {/* Compact 2-col on narrow mobile, 5-col on sm+ franchise selector */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {FRANCHISE_CATALOG.map((f) => {
            const active = f.id === selected.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedId(f.id)}
                className={`p-2.5 rounded-xl border-2 flex items-center sm:flex-col gap-2 sm:gap-1.5 text-left sm:text-center transition-all cursor-pointer min-h-[48px] ${
                  active
                    ? 'bg-white/10'
                    : 'bg-[#0B1E38] border-white/10 hover:border-white/30'
                }`}
                style={
                  active
                    ? {
                        borderColor: f.primaryColor,
                        boxShadow: `0 0 14px ${f.primaryColor}45`,
                      }
                    : undefined
                }
              >
                <FranchiseBadge
                  shortName={f.shortName}
                  primaryColor={f.primaryColor}
                  secondaryColor={f.secondaryColor}
                  textColor={f.textColor}
                  size="xs"
                  isActive={active}
                />
                <div className="min-w-0">
                  <span className="font-game font-black text-xs text-white block truncate">
                    {f.shortName}
                  </span>
                  <span className="text-[10px] text-white/60 block truncate max-w-[100px]">
                    {f.city}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Franchise Detail Card */}
        <div
          className="rounded-2xl p-4 sm:p-5 bg-[#0B1E38] border-2 space-y-3"
          style={{ borderColor: selected.primaryColor }}
        >
          <div className="flex items-center gap-3">
            <FranchiseBadge
              shortName={selected.shortName}
              primaryColor={selected.primaryColor}
              secondaryColor={selected.secondaryColor}
              textColor={selected.textColor}
              size="md"
              isActive={true}
            />
            <div className="min-w-0">
              <h3 className="font-display text-2xl sm:text-3xl text-white uppercase tracking-wide leading-none truncate">
                {selected.name}
              </h3>
              <p className="text-xs font-game text-[#FFC94A] mt-0.5 truncate">
                {selected.motto}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-game">
            <div className="bg-[#071B35] border border-white/12 rounded-xl p-3">
              <span className="text-[10px] text-white/50 uppercase flex items-center gap-1 mb-0.5">
                <MapPin className="w-3 h-3 text-[#35C5E8]" />
                HOME GROUND
              </span>
              <span className="font-bold text-white block">
                {selected.homeGround} ({selected.city})
              </span>
            </div>

            <div className="bg-[#071B35] border border-white/12 rounded-xl p-3">
              <span className="text-[10px] text-white/50 uppercase flex items-center gap-1 mb-0.5">
                <Shield className="w-3 h-3 text-[#B8F34A]" />
                AI STRATEGY STYLE
              </span>
              <span className="font-bold text-[#B8F34A] block">
                {personality?.personalityName ?? 'Balanced Tactical'}
              </span>
            </div>
          </div>

          {personality && (
            <div className="bg-[#071B35]/90 border border-white/10 rounded-xl p-3 space-y-2">
              <p className="text-xs text-white/80 leading-relaxed">
                {personality.shortDescription}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {personality.strategicTendencies.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 text-[10px] font-game font-bold px-2 py-0.5 rounded-md bg-[#101C32] border border-[#35C5E8]/30 text-[#35C5E8]"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
