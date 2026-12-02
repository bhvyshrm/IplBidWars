'use client';

import React, { useState } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ShieldCheck,
  Sparkles,
  Users,
  MessageSquareText,
} from 'lucide-react';
import type {
  AuctionActivityItem,
  AuctionFranchiseState,
  SoloAiInsight,
} from '@/lib/realtime/auction-types';
import { formatCrores } from '@/lib/utils';

interface SoloAiInsightPanelProps {
  insight: SoloAiInsight;
  playerName: string;
  primaryRole: string;
  userFranchise?: AuctionFranchiseState;
  activity?: AuctionActivityItem[];
}

const CONFIDENCE_STYLES: Record<
  SoloAiInsight['confidenceLevel'],
  { label: string; badgeClass: string }
> = {
  high: {
    label: 'High Confidence',
    badgeClass: 'bg-[#B8F34A]/20 text-[#B8F34A] border-[#B8F34A]/45',
  },
  medium: {
    label: 'Medium Confidence',
    badgeClass: 'bg-[#35C5E8]/20 text-[#35C5E8] border-[#35C5E8]/45',
  },
  low: {
    label: 'Catalog Baseline',
    badgeClass: 'bg-[#FFC94A]/20 text-[#FFC94A] border-[#FFC94A]/45',
  },
};

export function SoloAiInsightPanel({
  insight,
  playerName,
  primaryRole,
  userFranchise,
  activity = [],
}: SoloAiInsightPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'intel' | 'fit' | 'decisions'>(
    'intel'
  );
  const conf = CONFIDENCE_STYLES[insight.confidenceLevel];

  const missingCriticalBadges: string[] = [];
  if (insight.humanSquadNeeds?.missingWicketkeeper) {
    missingCriticalBadges.push('Need WK');
  }
  if (insight.humanSquadNeeds?.missingPaceOption) {
    missingCriticalBadges.push('Need Pace');
  }
  if (insight.humanSquadNeeds?.missingSpinOption) {
    missingCriticalBadges.push('Need Spin');
  }

  const aiDecisions = activity.filter(
    (evt) => evt.isAi && evt.metadata?.reasons && evt.metadata.reasons.length > 0
  );

  return (
    <section
      aria-label="Cricket Intelligence Scout Insight"
      className="w-full game-card p-3 sm:p-4 border-2 border-[#35C5E8]/40 bg-[#0B203D]/95 select-none"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#35C5E8]/15 border border-[#35C5E8]/40 flex items-center justify-center shrink-0">
            <Brain className="w-4 h-4 text-[#35C5E8]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-game font-black text-xs text-white uppercase tracking-wider">
                CRICKET SCOUT
              </span>
              <span
                className={`text-[9px] font-game font-black uppercase px-1.5 py-0.5 rounded border ${conf.badgeClass}`}
              >
                {conf.label}
              </span>
            </div>
            <p className="text-[10px] font-game text-white/60 truncate">
              {playerName} • {primaryRole}
              {insight.bowlingCategory !== 'none'
                ? ` (${insight.bowlingCategory})`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className="font-numbers font-black text-sm text-[#B8F34A] leading-none">
              {insight.overallQualityScore}
            </div>
            <div className="text-[8px] font-game uppercase text-white/45">
              EVAL /100
            </div>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-white/60" />
          ) : (
            <ChevronDown className="w-4 h-4 text-white/60" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2.5">
          {/* 3-Tab Mode Selector */}
          <div
            role="tablist"
            aria-label="Scout Panel Sections"
            className="grid grid-cols-3 gap-1 p-1 bg-[#071B35] rounded-xl border border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'intel'}
              onClick={() => setActiveTab('intel')}
              className={`py-1 px-1.5 rounded-lg font-game font-black text-[9px] uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                activeTab === 'intel'
                  ? 'bg-[#35C5E8] text-[#071B35]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Sparkles className="w-2.5 h-2.5" />
              INTEL
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fit'}
              onClick={() => setActiveTab('fit')}
              className={`py-1 px-1.5 rounded-lg font-game font-black text-[9px] uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                activeTab === 'fit'
                  ? 'bg-[#B8F34A] text-[#071B35]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Users className="w-2.5 h-2.5" />
              TEAM FIT
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'decisions'}
              onClick={() => setActiveTab('decisions')}
              className={`py-1 px-1.5 rounded-lg font-game font-black text-[9px] uppercase flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                activeTab === 'decisions'
                  ? 'bg-[#FFC94A] text-[#071B35]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <MessageSquareText className="w-2.5 h-2.5" />
              AI WHY ({aiDecisions.length})
            </button>
          </div>

          {activeTab === 'intel' && (
            <div className="space-y-2.5" role="tabpanel">
              {!insight.hasVerifiedStats && (
                <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFC94A]/10 border border-[#FFC94A]/30 text-[10px] font-game text-[#FFC94A]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Match statistics unavailable in catalog. Using verified role, style, capped status, and base-price data only.
                  </span>
                </div>
              )}

              {/* Expanded Discipline Scores */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    Batting
                  </div>
                  <div className="font-numbers font-black text-xs text-white">
                    {insight.battingScore}
                  </div>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    Bowling
                  </div>
                  <div className="font-numbers font-black text-xs text-white">
                    {insight.bowlingScore}
                  </div>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    All-Round
                  </div>
                  <div className="font-numbers font-black text-xs text-[#FFC94A]">
                    {insight.allRoundScore}
                  </div>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    Recent Form
                  </div>
                  <div className="font-numbers font-black text-xs text-white">
                    {insight.recentFormScore !== null
                      ? insight.recentFormScore
                      : 'N/A'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    Versatility
                  </div>
                  <div className="font-numbers font-black text-xs text-[#35C5E8]">
                    {insight.versatilityScore}
                  </div>
                </div>
                <div className="rounded-lg bg-[#071B35]/85 border border-white/10 px-2 py-1.5 text-center">
                  <div className="text-[8px] font-game text-white/50 uppercase">
                    Scarcity
                  </div>
                  <div
                    className={`font-numbers font-black text-xs ${
                      insight.scarcity.isRoleScarce
                        ? 'text-[#FF8138]'
                        : 'text-white'
                    }`}
                  >
                    {insight.scarcity.scarcityScore}
                  </div>
                </div>
              </div>

              {/* Data Completeness Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[9px] font-game">
                  <span className="text-white/55 uppercase">
                    Data Completeness
                  </span>
                  <span className="font-numbers font-bold text-[#35C5E8]">
                    {Math.round(insight.dataCompleteness * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#071B35] overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-[#35C5E8] rounded-full transition-all"
                    style={{
                      width: `${Math.round(insight.dataCompleteness * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Strengths & Limitations */}
              {insight.strengths.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[9px] font-game font-black uppercase text-[#B8F34A]">
                    Strengths
                  </span>
                  <ul className="space-y-0.5 text-[10px] text-white/75">
                    {insight.strengths.slice(0, 3).map((s) => (
                      <li key={s}>+ {s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {insight.concerns.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[9px] font-game font-black uppercase text-[#FF8138]">
                    Limitations
                  </span>
                  <ul className="space-y-0.5 text-[10px] text-white/65">
                    {insight.concerns.slice(0, 2).map((c) => (
                      <li key={c}>- {c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'fit' && (
            <div className="space-y-2.5" role="tabpanel">
              {/* Human Squad Fit */}
              {userFranchise && insight.humanSquadNeeds && (
                <div className="rounded-xl bg-[#071B35]/90 border border-[#B8F34A]/35 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-game font-black text-[10px] uppercase text-[#B8F34A] flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      YOUR {userFranchise.shortName} FIT
                    </span>
                    <span className="font-numbers font-black text-xs text-white">
                      {insight.humanSquadNeeds.roleNeedScoreForCurrentPlayer}/100 Need
                    </span>
                  </div>

                  <p className="text-[10px] text-white/80 leading-snug">
                    {insight.humanSquadNeeds.recommendedFitSummary ??
                      insight.scarcity.reason}
                  </p>

                  <div className="flex items-center justify-between text-[10px] font-numbers text-white/65 pt-1 border-t border-white/10">
                    <span>Purse: {formatCrores(userFranchise.purse)}</span>
                    <span>
                      Squad: {userFranchise.slotsFilled}/{userFranchise.totalSlots}
                    </span>
                    {insight.humanSquadNeeds.expectedRoleFit && (
                      <span className="uppercase font-game font-bold text-[#35C5E8] text-[9px]">
                        {insight.humanSquadNeeds.expectedRoleFit.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  {missingCriticalBadges.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {missingCriticalBadges.map((badge) => (
                        <span
                          key={badge}
                          className="text-[8px] font-game font-black uppercase px-1.5 py-0.5 rounded bg-[#FF8138]/15 border border-[#FF8138]/40 text-[#FF8138]"
                        >
                          {badge}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Non-sensitive Public AI Rivals Composition & General Gaps */}
              {insight.aiPublicSquadFits &&
                insight.aiPublicSquadFits.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-game font-black text-[9px] uppercase text-white/60">
                        AI RIVALS PUBLIC ROSTER GAPS
                      </span>
                      <span className="text-[8px] font-game text-white/40">
                        Public state only
                      </span>
                    </div>
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                      {insight.aiPublicSquadFits.map((ai) => {
                        const needs: string[] = [];
                        if (ai.missingWicketkeeper) needs.push('WK');
                        if (ai.missingPaceOption) needs.push('Pace');
                        if (ai.missingSpinOption) needs.push('Spin');
                        return (
                          <div
                            key={ai.franchiseId}
                            className="rounded-lg bg-[#071B35]/75 border border-white/10 px-2 py-1.5 flex items-center justify-between gap-2 text-[10px]"
                          >
                            <div className="min-w-0">
                              <span className="font-game font-black text-white">
                                {ai.shortName}
                              </span>
                              <span className="text-white/50 ml-1.5 font-numbers">
                                {ai.slotsFilled}P • OS {ai.overseasFilled}/8
                              </span>
                            </div>
                            <span className="text-[9px] font-game text-[#FFC94A] truncate max-w-[120px]">
                              {needs.length > 0
                                ? `Needs: ${needs.join(', ')}`
                                : 'Balanced core'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>
          )}

          {activeTab === 'decisions' && (
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5" role="tabpanel">
              {aiDecisions.length === 0 ? (
                <p className="text-[10px] font-game text-white/50 text-center py-4">
                  AI explanations appear here cleanly after each AI bid or pass decision.
                </p>
              ) : (
                aiDecisions.slice(0, 8).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-xl bg-[#071B35]/85 border border-white/12 p-2 text-left space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[9px]">
                      <span className="font-game font-black text-[#FFC94A] uppercase truncate">
                        {evt.metadata?.headline ?? evt.message}
                      </span>
                      <span className="font-numbers text-white/45 shrink-0">
                        {evt.timestamp}
                      </span>
                    </div>
                    <ul className="space-y-0.5 text-[10px] text-white/75 leading-snug">
                      {evt.metadata?.reasons?.map((reason, idx) => (
                        <li key={idx}>• {reason}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
