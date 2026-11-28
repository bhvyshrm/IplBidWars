'use client';

import React, { useState } from 'react';
import { Player } from '@/lib/types';
import { formatCrores, cn } from '@/lib/utils';
import { RoleBadge, OverseasBadge } from '@/components/ui/Badge';
import { Search } from 'lucide-react';

interface SquadRosterTableProps {
  players: (Player & { boughtFor: number })[];
}

export function SquadRosterTable({ players }: SquadRosterTableProps) {
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [onlyOverseas, setOnlyOverseas] = useState(false);
  const [sortOrder, setSortOrder] = useState<'PRICE_DESC' | 'PRICE_ASC' | 'NAME'>('PRICE_DESC');

  // Filter & Search logic
  const filteredPlayers = players
    .filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.nationality.toLowerCase().includes(search.toLowerCase()) ||
        (p.subRole ?? '').toLowerCase().includes(search.toLowerCase());
      const matchesRole = selectedRole === 'ALL' || p.role === selectedRole;
      const matchesOverseas = !onlyOverseas || p.isOverseas;
      return matchesSearch && matchesRole && matchesOverseas;
    })
    .sort((a, b) => {
      if (sortOrder === 'PRICE_DESC') return b.boughtFor - a.boughtFor;
      if (sortOrder === 'PRICE_ASC') return a.boughtFor - b.boughtFor;
      return a.name.localeCompare(b.name);
    });

  const roles: { id: string; label: string }[] = [
    { id: 'ALL', label: 'All Players' },
    { id: 'Batter', label: 'Batters' },
    { id: 'Bowler', label: 'Bowlers' },
    { id: 'Spinner', label: 'Spinners' },
    { id: 'All-Rounder', label: 'All-Rounders' },
    { id: 'Wicketkeeper', label: 'Wicketkeepers' },
  ];

  return (
    <div className="bg-[#101520] border border-[#1E2838] rounded-2xl overflow-hidden">
      {/* Search & Filter Header */}
      <div className="p-4 sm:p-5 border-b border-[#1E2838] flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search squad by player name, style, or nationality..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[#0A0E15] border border-[#1E2838] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#CCFF00]"
          />
        </div>

        {/* Quick Filter Buttons & Sort */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Overseas Toggle */}
          <button
            onClick={() => setOnlyOverseas(!onlyOverseas)}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-mono font-medium border transition-all cursor-pointer',
              onlyOverseas
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                : 'bg-[#0A0E15] text-slate-400 border-[#1E2838] hover:text-white'
            )}
          >
            Only Overseas
          </button>

          {/* Sort Dropdown */}
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'PRICE_DESC' | 'PRICE_ASC' | 'NAME')}
            className="bg-[#0A0E15] border border-[#1E2838] rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-[#CCFF00] cursor-pointer"
          >
            <option value="PRICE_DESC">Price: High to Low</option>
            <option value="PRICE_ASC">Price: Low to High</option>
            <option value="NAME">Name: A to Z</option>
          </select>
        </div>
      </div>

      {/* Role Tabs */}
      <div className="px-4 py-2.5 bg-[#0C1018] border-b border-[#1E2838] flex items-center gap-1 overflow-x-auto text-xs">
        {roles.map((r) => (
          <button
            key={r.id}
            onClick={() => setSelectedRole(r.id)}
            className={cn(
              'px-3 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer',
              selectedRole === r.id
                ? 'bg-[#1E2838] text-white font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            )}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Roster Table / Card Grid */}
      {filteredPlayers.length === 0 ? (
        <div className="p-12 text-center text-slate-500 text-xs">
          No squad members match the selected filters.
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A0E15] text-slate-400 font-mono uppercase text-[10px] tracking-wider border-b border-[#1E2838]">
                <tr>
                  <th className="py-3 px-5">Player Profile</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Nationality</th>
                  <th className="py-3 px-4 text-center">Matches</th>
                  <th className="py-3 px-4 text-center">Key T20 Stat</th>
                  <th className="py-3 px-5 text-right">Acquired For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2838]">
                {filteredPlayers.map((p) => (
                  <tr key={p.id} className="hover:bg-[#161D2B]/60 transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#080B10] border border-[#1E2838] flex items-center justify-center font-bold text-slate-300">
                          {p.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-extrabold text-white text-sm flex items-center gap-2">
                            <span>{p.name}</span>
                            {p.isOverseas && <OverseasBadge size="xs" />}
                          </div>
                          <span className="text-[11px] text-slate-400">{p.subRole}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <RoleBadge role={p.role} size="sm" />
                    </td>

                    <td className="py-3 px-4 text-slate-300 font-medium">
                      {p.nationality}
                    </td>

                    <td className="py-3 px-4 text-center font-mono text-slate-300">
                      {p.stats?.matches ?? '—'}
                    </td>

                    <td className="py-3 px-4 text-center font-mono">
                      {!p.stats ? (
                        <span className="text-slate-500">—</span>
                      ) : p.role === 'Batter' || p.role === 'Wicketkeeper' ? (
                        <span className="text-[#CCFF00] font-bold">
                          {p.stats.runs ?? 0} runs @ {p.stats.strikeRate ?? 0} SR
                        </span>
                      ) : p.role === 'Bowler' ? (
                        <span className="text-sky-400 font-bold">
                          {p.stats.wickets ?? 0} wkts @ {p.stats.economy ?? 0} ER
                        </span>
                      ) : (
                        <span className="text-amber-400 font-bold">
                          {p.stats.runs ?? 0} R / {p.stats.wickets ?? 0} W
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-5 text-right font-mono font-extrabold text-[#CCFF00] text-sm">
                      {formatCrores(p.boughtFor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Grid View */}
          <div className="md:hidden divide-y divide-[#1E2838]">
            {filteredPlayers.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#080B10] border border-[#1E2838] flex items-center justify-center font-black text-slate-200 shrink-0">
                    {p.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-white text-sm truncate">{p.name}</span>
                      {p.isOverseas && <OverseasBadge size="xs" />}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <RoleBadge role={p.role} size="xs" />
                      <span className="text-[11px] text-slate-400">{p.nationality}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Bought For</span>
                  <span className="font-mono font-black text-[#CCFF00] text-sm">
                    {formatCrores(p.boughtFor)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
