'use client';

import React, { useEffect, useState } from 'react';
import { User, Volume2, VolumeX, Sliders, Check, Shield } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useAudio } from '@/context/AudioContext';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { FranchiseBadge } from '@/components/game/FranchiseBadge';

const PROFILE_NAME_KEY = 'ipl_bidwars_manager_name';
const PROFILE_TEAM_KEY = 'ipl_bidwars_favorite_franchise';

export function getSavedManagerProfile(): {
  managerName: string;
  favoriteFranchiseId: string;
} {
  if (typeof window === 'undefined') {
    return { managerName: 'Captain', favoriteFranchiseId: 'csk' };
  }
  try {
    return {
      managerName: localStorage.getItem(PROFILE_NAME_KEY) || 'Captain',
      favoriteFranchiseId: localStorage.getItem(PROFILE_TEAM_KEY) || 'csk',
    };
  } catch {
    return { managerName: 'Captain', favoriteFranchiseId: 'csk' };
  }
}

interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFranchiseGuide?: () => void;
}

export function ProfileSettingsModal({
  isOpen,
  onClose,
  onOpenFranchiseGuide,
}: ProfileSettingsModalProps) {
  const { settings, toggleMute, setIsSettingsOpen, playSound } = useAudio();
  const [managerName, setManagerName] = useState('Captain');
  const [favoriteFranchiseId, setFavoriteFranchiseId] = useState('csk');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const saved = getSavedManagerProfile();
    setManagerName(saved.managerName);
    setFavoriteFranchiseId(saved.favoriteFranchiseId);
    setSavedNotice(false);
  }, [isOpen]);

  const isMuted =
    settings.masterMuted || (!settings.musicEnabled && !settings.sfxEnabled);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = managerName.trim() || 'Captain';
    try {
      localStorage.setItem(PROFILE_NAME_KEY, cleaned);
      localStorage.setItem(PROFILE_TEAM_KEY, favoriteFranchiseId);
    } catch {
      // ignore storage errors
    }
    playSound('selection');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="MANAGER PROFILE & SETTINGS"
      subtitle="Default nickname, favorite franchise, and audio controls"
      accentColor="#B8F34A"
      maxWidthClass="sm:max-w-lg"
    >
      <div className="space-y-4">
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label
              htmlFor="profile-manager-name"
              className="block font-game text-[11px] font-black uppercase text-white/75 mb-1.5 tracking-wider"
            >
              DEFAULT MANAGER NAME
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#35C5E8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="profile-manager-name"
                type="text"
                minLength={2}
                maxLength={30}
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                placeholder="e.g. Captain"
                className="w-full bg-[#0B1E38] border-2 border-white/15 focus:border-[#B8F34A] rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-game font-bold text-white outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block font-game text-[11px] font-black uppercase text-white/75 mb-1.5 tracking-wider">
              FAVORITE FRANCHISE
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {FRANCHISE_CATALOG.map((f) => {
                const active = f.id === favoriteFranchiseId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      playSound('selection');
                      setFavoriteFranchiseId(f.id);
                    }}
                    className={`p-2 rounded-xl border-2 flex flex-col items-center gap-1 cursor-pointer transition-all ${
                      active
                        ? 'bg-white/10'
                        : 'bg-[#0B1E38] border-white/10 hover:border-white/30'
                    }`}
                    style={active ? { borderColor: f.primaryColor } : undefined}
                  >
                    <FranchiseBadge
                      shortName={f.shortName}
                      primaryColor={f.primaryColor}
                      secondaryColor={f.secondaryColor}
                      textColor={f.textColor}
                      size="xs"
                      isActive={active}
                    />
                    <span className="font-game font-black text-[10px] text-white">
                      {f.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="arcade-btn arcade-btn-green w-full py-3 text-xs sm:text-sm min-h-[46px] flex items-center justify-center gap-2"
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4 text-[#071B35]" />
                <span>PROFILE SAVED</span>
              </>
            ) : (
              <span>SAVE PROFILE</span>
            )}
          </button>
        </form>

        {/* Audio Quick Controls */}
        <div className="pt-3 border-t border-white/12 space-y-2.5">
          <span className="block font-game text-[11px] font-black uppercase text-white/65 tracking-wider">
            AUDIO &amp; GAME EXTRAS
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => toggleMute()}
              className="arcade-btn arcade-btn-dark py-2.5 px-3 text-xs min-h-[44px] flex items-center justify-center gap-2"
            >
              {isMuted ? (
                <>
                  <VolumeX className="w-4 h-4 text-[#FF5D68]" />
                  <span>UNMUTE SOUND</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-[#B8F34A]" />
                  <span>MUTE SOUND</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('modal-open');
                onClose();
                setIsSettingsOpen(true);
              }}
              className="arcade-btn arcade-btn-dark py-2.5 px-3 text-xs min-h-[44px] flex items-center justify-center gap-2 text-[#35C5E8]"
            >
              <Sliders className="w-4 h-4" />
              <span>SOUND MIXER</span>
            </button>
          </div>

          {onOpenFranchiseGuide && (
            <button
              type="button"
              onClick={() => {
                playSound('button-click');
                onClose();
                onOpenFranchiseGuide();
              }}
              className="arcade-btn arcade-btn-dark w-full py-2.5 px-3 text-xs min-h-[44px] flex items-center justify-center gap-2 text-[#FFC94A]"
            >
              <Shield className="w-4 h-4" />
              <span>VIEW FRANCHISE GUIDE</span>
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
