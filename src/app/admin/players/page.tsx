'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { TopNavigation } from '@/components/layout/TopNavigation';
import { Footer } from '@/components/layout/Footer';
import { StadiumIllustration } from '@/components/game/StadiumIllustration';
import { CartoonPlayerArt } from '@/components/game/CartoonPlayerArt';
import { MAIN_SET_CODES } from '@/lib/auction-rules';
import {
  checkAdminSessionApi,
  createPlayerApi,
  fetchPlayersApi,
  loginAdminSessionApi,
  logoutAdminSessionApi,
  updatePlayerApi,
  uploadPlayerImageApi,
} from '@/lib/api/players-client';
import type { PublicPlayerRecord } from '@/lib/services/player-service';
import type { PlayerCategoryRole } from '@/db/schema';
import {
  PLAYER_ROLES,
  STANDARD_BASE_PRICE_TIERS,
} from '@/lib/validation/players';
import { formatCrores } from '@/lib/utils';
import {
  AlertCircle,
  Activity,
  CheckCircle2,
  Edit3,
  Globe,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';

interface PlayerFormState {
  fullName: string;
  nationality: string;
  age: string;
  primaryRole: PlayerCategoryRole;
  battingStyle: string;
  bowlingStyle: string;
  basePrice: string;
  previousFranchise: string;
  profileImageUrl: string;
  isAvailable: boolean;
}

const EMPTY_FORM: PlayerFormState = {
  fullName: '',
  nationality: 'India',
  age: '',
  primaryRole: 'Batter',
  battingStyle: 'Right-hand bat',
  bowlingStyle: '',
  basePrice: '1.00',
  previousFranchise: '',
  profileImageUrl: '',
  isAvailable: true,
};

function playerToFormState(p: PublicPlayerRecord): PlayerFormState {
  return {
    fullName: p.fullName,
    nationality: p.nationality,
    age: p.age !== null ? String(p.age) : '',
    primaryRole: p.primaryRole,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle ?? '',
    basePrice: p.basePrice.toFixed(2),
    previousFranchise: p.previousFranchise ?? '',
    profileImageUrl: p.profileImageUrl ?? '',
    isAvailable: p.isAvailable,
  };
}

export default function AdminPlayersPage() {
  const [players, setPlayers] = useState<PublicPlayerRecord[]>([]);
  const [totalPlayers, setTotalPlayers] = useState<number>(0);
  const [availableCount, setAvailableCount] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const pageSize = 25;
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin auth state
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [adminKeyInput, setAdminKeyInput] = useState<string>('');
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [nationalityFilter, setNationalityFilter] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<PlayerCategoryRole | ''>('');
  const [setFilter, setSetFilter] = useState<string>('');
  const [cappedFilter, setCappedFilter] = useState<'Capped' | 'Uncapped' | ''>('');
  const [priceTierFilter, setPriceTierFilter] = useState<'Premium' | 'Established' | 'Emerging' | ''>('');
  const [showAvailableOnly, setShowAvailableOnly] = useState<boolean>(false);

  // Modal & form state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingPlayer, setEditingPlayer] = useState<PublicPlayerRecord | null>(
    null
  );
  const [formState, setFormState] = useState<PlayerFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const loadPlayers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchPlayersApi({
        search: searchQuery || undefined,
        nationality: nationalityFilter || undefined,
        role: roleFilter || undefined,
        setCode: setFilter || undefined,
        cappedStatus: cappedFilter || undefined,
        priceTier: priceTierFilter || undefined,
        availableOnly: showAvailableOnly || undefined,
        page,
        limit: pageSize,
      });
      setPlayers(res.players);
      setTotalPlayers(res.total);
      setAvailableCount(res.availableCount);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load player pool.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    searchQuery,
    nationalityFilter,
    roleFilter,
    setFilter,
    cappedFilter,
    priceTierFilter,
    showAvailableOnly,
    page,
  ]);

  useEffect(() => {
    checkAdminSessionApi()
      .then((res) => setIsAdmin(res.authenticated))
      .catch(() => setIsAdmin(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPlayers();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadPlayers]);

  const distinctNationalities = useMemo(() => {
    const set = new Set<string>();
    players.forEach((p) => set.add(p.nationality));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [players]);

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKeyInput.trim() || isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      const res = await loginAdminSessionApi(adminKeyInput.trim());
      setIsAdmin(res.authenticated);
      setAdminKeyInput('');
      showNotice('success', 'Administrator session unlocked.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleAdminLock = async () => {
    await logoutAdminSessionApi();
    setIsAdmin(false);
    showNotice('success', 'Administrator session locked.');
  };

  const openAddModal = () => {
    setEditingPlayer(null);
    setFormState(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (player: PublicPlayerRecord) => {
    setEditingPlayer(player);
    setFormState(playerToFormState(player));
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);

    try {
      const payload = {
        fullName: formState.fullName,
        nationality: formState.nationality,
        age: formState.age.trim() ? Number(formState.age) : null,
        primaryRole: formState.primaryRole,
        battingStyle: formState.battingStyle,
        bowlingStyle: formState.bowlingStyle.trim() || null,
        basePrice: Number(formState.basePrice),
        previousFranchise: formState.previousFranchise.trim() || null,
        profileImageUrl: formState.profileImageUrl.trim() || null,
        isAvailable: formState.isAvailable,
      };

      if (editingPlayer) {
        await updatePlayerApi(editingPlayer.id, payload);
        showNotice('success', `Updated ${payload.fullName}.`);
      } else {
        await createPlayerApi(payload);
        showNotice('success', `Added ${payload.fullName} to the player pool.`);
      }

      setIsModalOpen(false);
      await loadPlayers();
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to save player.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingImage(true);
    try {
      const uploaded = await uploadPlayerImageApi(file);
      setFormState((s) => ({
        ...s,
        profileImageUrl: uploaded.url,
      }));
      showNotice(
        'success',
        `Uploaded image to Neon Object Storage (${uploaded.key}).`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to upload image.'
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleToggleAvailability = async (player: PublicPlayerRecord) => {
    if (!isAdmin || togglingId) return;
    setTogglingId(player.id);
    try {
      const next = !player.isAvailable;
      await updatePlayerApi(player.id, { isAvailable: next });
      showNotice(
        'success',
        `${player.fullName} marked as ${next ? 'Available' : 'Unavailable'}.`
      );
      await loadPlayers();
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Unable to update availability.'
      );
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#101C32] text-white">
      <StadiumIllustration showCrowd={true} showPitch={true} />
      <TopNavigation showDemoBadge={false} />

      <main className="relative z-10 flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full space-y-6">
        {/* Header & Admin Auth Gate */}
        <div className="game-card-elevated p-6 border-2 border-[#35C5E8]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-game font-black uppercase bg-[#35C5E8]/20 text-[#35C5E8] border border-[#35C5E8]/40">
                PLAYER DATABASE ADMINISTRATION
              </span>
              <span className="text-xs font-numbers font-bold text-[#B8F34A]">
                {availableCount} Eligible for Auction
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white">
              PLAYER POOL MANAGER
            </h1>
            <p className="text-xs sm:text-sm text-white/70 mt-1">
              Browse, filter, and administer the master player pool used when initializing new auction sessions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              href="/admin/ops"
              className="arcade-btn arcade-btn-dark px-3.5 py-2.5 text-xs flex items-center justify-center gap-1.5 text-[#35C5E8] border-[#35C5E8]/40"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>OPS MONITOR</span>
            </Link>
            {isAdmin ? (
              <>
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#B8F34A]/15 border border-[#B8F34A]/40 text-xs font-game font-bold text-[#B8F34A]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>ADMIN UNLOCKED</span>
                </div>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="arcade-btn arcade-btn-green px-4 py-2.5 text-xs flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4 text-[#071B35]" />
                  <span>ADD PLAYER</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdminLock}
                  className="arcade-btn arcade-btn-dark px-3.5 py-2.5 text-xs flex items-center justify-center gap-1.5 text-white/75"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>LOCK</span>
                </button>
              </>
            ) : (
              <form
                onSubmit={handleAdminUnlock}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#071B35]/90 p-2 rounded-2xl border border-white/15"
              >
                <div className="flex items-center gap-2 px-2">
                  <Lock className="w-4 h-4 text-[#FFC94A] shrink-0" />
                  <input
                    type="password"
                    value={adminKeyInput}
                    onChange={(e) => setAdminKeyInput(e.target.value)}
                    placeholder="Admin access key"
                    aria-label="Administrator access key"
                    className="bg-transparent text-xs font-game text-white placeholder:text-white/40 outline-none w-44"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="arcade-btn arcade-btn-orange px-3.5 py-2 text-xs flex items-center justify-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{isAuthenticating ? 'VERIFYING...' : 'UNLOCK ADMIN'}</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Status Banner */}
        {banner && (
          <div
            role="status"
            className={`p-3.5 rounded-2xl border text-xs font-game font-bold flex items-center gap-2 ${
              banner.type === 'error'
                ? 'bg-[#FF5D68]/20 border-[#FF5D68]/50 text-[#FF5D68]'
                : 'bg-[#B8F34A]/15 border-[#B8F34A]/50 text-[#B8F34A]'
            }`}
          >
            {banner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
        )}

        {/* Search & Filter Controls */}
        <div className="game-card p-4 border border-white/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-3 relative">
            <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or ID..."
              aria-label="Search by player name"
              className="w-full bg-[#071B35] border border-white/15 rounded-xl pl-10 pr-3 py-2 text-xs font-game text-white placeholder:text-white/40 focus:border-[#35C5E8] outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={setFilter}
              onChange={(e) => {
                setSetFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by auction set"
              className="w-full bg-[#071B35] border border-white/15 rounded-xl px-3 py-2 text-xs font-game text-white focus:border-[#35C5E8] outline-none"
            >
              <option value="">All Sets (A–P)</option>
              {MAIN_SET_CODES.map((code) => (
                <option key={code} value={code}>
                  Set {code}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={nationalityFilter}
              onChange={(e) => {
                setNationalityFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by nationality"
              className="w-full bg-[#071B35] border border-white/15 rounded-xl px-3 py-2 text-xs font-game text-white focus:border-[#35C5E8] outline-none"
            >
              <option value="">All Nationalities</option>
              <option value="Indian">Indian Players</option>
              <option value="Overseas">Overseas Players</option>
              {distinctNationalities.map((nat) => (
                <option key={nat} value={nat}>
                  {nat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as PlayerCategoryRole | '');
                setPage(1);
              }}
              aria-label="Filter by player category"
              className="w-full bg-[#071B35] border border-white/15 rounded-xl px-3 py-2 text-xs font-game text-white focus:border-[#35C5E8] outline-none"
            >
              <option value="">All Roles</option>
              {PLAYER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={priceTierFilter}
              onChange={(e) => {
                setPriceTierFilter(
                  e.target.value as 'Premium' | 'Established' | 'Emerging' | ''
                );
                setPage(1);
              }}
              aria-label="Filter by base price tier"
              className="w-full bg-[#071B35] border border-white/15 rounded-xl px-3 py-2 text-xs font-game text-white focus:border-[#35C5E8] outline-none"
            >
              <option value="">All Price Tiers</option>
              <option value="Premium">₹2 Cr (Premium)</option>
              <option value="Established">₹1 Cr (Established)</option>
              <option value="Emerging">₹50 L (Emerging)</option>
            </select>
          </div>

          <div className="lg:col-span-1 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                setCappedFilter((prev) =>
                  prev === '' ? 'Capped' : prev === 'Capped' ? 'Uncapped' : ''
                )
              }
              title="Cycle Capped / Uncapped filter"
              className="px-2 py-2 rounded-xl bg-[#071B35] border border-white/15 text-[10px] font-game font-bold text-white/80 hover:text-white cursor-pointer"
            >
              {cappedFilter || 'All'}
            </button>

            <button
              type="button"
              onClick={loadPlayers}
              className="p-2 rounded-xl bg-[#071B35] border border-white/15 text-white/70 hover:text-white cursor-pointer"
              title="Refresh list"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
          <div className="lg:col-span-12 flex items-center justify-between text-[11px] font-game text-white/60 pt-1 border-t border-white/10">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showAvailableOnly}
                onChange={(e) => {
                  setShowAvailableOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-[#B8F34A] w-3.5 h-3.5"
              />
              <span>Available Only</span>
            </label>
            <span>
              Showing {players.length} of {totalPlayers} matching players (Page {page} of{' '}
              {Math.max(1, Math.ceil(totalPlayers / pageSize))})
            </span>
          </div>
        </div>

        {/* Players Table */}
        <div className="game-card border border-white/15 overflow-hidden">
          {loadError ? (
            <div className="p-8 text-center text-[#FF5D68] text-sm font-game">
              {loadError}
            </div>
          ) : isLoading ? (
            <div className="p-10 text-center text-white/70 text-xs font-game flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-[#35C5E8]" />
              <span>LOADING PLAYER DATABASE...</span>
            </div>
          ) : players.length === 0 ? (
            <div className="p-10 text-center text-white/60 text-xs font-game">
              No players match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#071B35] border-b border-white/15 text-[10px] font-game font-black uppercase tracking-wider text-white/60">
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-3">Nationality</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Styles</th>
                    <th className="py-3 px-3">Base Price</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xs">
                  {players.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-white/[0.03] transition-colors ${
                        !p.isAvailable ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-10 rounded-lg bg-[#071B35] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
                            <CartoonPlayerArt
                              name={p.fullName}
                              role={p.primaryRole}
                              playerCode={p.playerCode}
                              playerTier={p.playerTier}
                              cappedStatus={p.cappedStatus}
                              avatarConfig={p.avatarConfig}
                              profileImageUrl={p.profileImageUrl}
                              size="xs"
                              isOverseas={p.isOverseas}
                            />
                          </div>
                          <div>
                            <div className="font-game font-black text-sm text-white">
                              {p.fullName}
                            </div>
                            <div className="text-[10px] font-numbers text-white/60 flex items-center gap-1.5 mt-0.5">
                              {p.playerCode && (
                                <span className="text-[#FFC94A] font-bold">{p.playerCode}</span>
                              )}
                              <span>• Set {p.setCode}</span>
                              <span>• {p.cappedStatus}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 font-game">
                          <span>{p.nationality}</span>
                          {p.isOverseas && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#35C5E8]/15 text-[#35C5E8] border border-[#35C5E8]/35">
                              <Globe className="w-2.5 h-2.5" />
                              OS
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md bg-white/10 font-game font-bold text-[11px] text-white">
                          {p.primaryRole}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-white/75">
                        <div>{p.battingStyle}</div>
                        {p.bowlingStyle && (
                          <div className="text-[11px] text-white/50">
                            {p.bowlingStyle}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-numbers font-black text-[#FFC94A]">
                        {formatCrores(p.basePrice)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-game font-black uppercase ${
                            p.isAvailable
                              ? 'bg-[#B8F34A]/15 text-[#B8F34A] border border-[#B8F34A]/40'
                              : 'bg-[#FF5D68]/15 text-[#FF5D68] border border-[#FF5D68]/40'
                          }`}
                        >
                          {p.isAvailable ? 'Available' : 'Unavailable'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              className="px-2.5 py-1 rounded-lg bg-[#071B35] border border-white/20 hover:border-[#35C5E8] text-xs font-game font-bold text-white/85 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 text-[#35C5E8]" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={togglingId === p.id}
                              onClick={() => handleToggleAvailability(p)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-game font-bold inline-flex items-center gap-1 cursor-pointer ${
                                p.isAvailable
                                  ? 'bg-[#FF5D68]/10 border-[#FF5D68]/40 text-[#FF5D68] hover:bg-[#FF5D68]/20'
                                  : 'bg-[#B8F34A]/10 border-[#B8F34A]/40 text-[#B8F34A] hover:bg-[#B8F34A]/20'
                              }`}
                            >
                              {p.isAvailable ? (
                                <>
                                  <UserX className="w-3 h-3" />
                                  <span>Disable</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3" />
                                  <span>Enable</span>
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-game text-white/40 inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>Admin Only</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {totalPlayers > pageSize && (
            <div className="px-4 py-3 bg-[#071B35] border-t border-white/15 flex items-center justify-between text-xs font-game">
              <span className="text-white/65">
                Page {page} of {Math.max(1, Math.ceil(totalPlayers / pageSize))} ({totalPlayers} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-[#101C32] border border-white/15 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= Math.ceil(totalPlayers / pageSize)}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-[#101C32] border border-white/15 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Add / Edit Player Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="game-card-elevated w-full max-w-lg border-2 border-[#35C5E8]/60 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#071B35] border-b border-white/15 flex items-center justify-between">
              <h2 className="font-display text-2xl uppercase tracking-wide text-white">
                {editingPlayer ? 'EDIT PLAYER' : 'ADD NEW PLAYER'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#101C32] border border-white/20 text-white/75 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={formState.fullName}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, fullName: e.target.value }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>

                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Nationality *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={formState.nationality}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        nationality: e.target.value,
                      }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Primary Role *
                  </label>
                  <select
                    value={formState.primaryRole}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        primaryRole: e.target.value as PlayerCategoryRole,
                      }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  >
                    {PLAYER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Base Price (Cr) *
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.1"
                    max="50"
                    required
                    list="base-price-tiers"
                    value={formState.basePrice}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, basePrice: e.target.value }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                  <datalist id="base-price-tiers">
                    {STANDARD_BASE_PRICE_TIERS.map((tier) => (
                      <option key={tier} value={tier.toFixed(2)} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Age (Optional)
                  </label>
                  <input
                    type="number"
                    min={14}
                    max={55}
                    value={formState.age}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, age: e.target.value }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Batting Style *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.battingStyle}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        battingStyle: e.target.value,
                      }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>

                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Bowling Style (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.bowlingStyle}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        bowlingStyle: e.target.value,
                      }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Previous Franchise (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.previousFranchise}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        previousFranchise: e.target.value,
                      }))
                    }
                    className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                  />
                </div>

                <div>
                  <label className="block font-game font-bold uppercase text-white/70 mb-1">
                    Profile Image URL (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="https://... or upload to Neon Storage"
                      value={formState.profileImageUrl}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          profileImageUrl: e.target.value,
                        }))
                      }
                      className="w-full bg-[#071B35] border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-[#35C5E8]"
                    />
                    <label className="arcade-btn arcade-btn-cyan px-3 py-2 text-[11px] shrink-0 cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploadingImage ? 'UPLOADING...' : 'UPLOAD'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                        onChange={handleImageFileSelect}
                        disabled={isUploadingImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-game font-bold text-white/85 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formState.isAvailable}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, isAvailable: e.target.checked }))
                  }
                  className="accent-[#B8F34A] w-4 h-4"
                />
                <span>Available for Auction Pool</span>
              </label>

              <div className="pt-3 border-t border-white/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="arcade-btn arcade-btn-dark px-4 py-2 text-xs"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="arcade-btn arcade-btn-green px-5 py-2 text-xs"
                >
                  {isSaving
                    ? 'SAVING...'
                    : editingPlayer
                    ? 'SAVE CHANGES'
                    : 'ADD PLAYER'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
