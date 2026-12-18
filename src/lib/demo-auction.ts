import {
  compareSequentialPlayerOrder,
  DEFAULT_TIMER_SECONDS,
  getNextBidIncrement,
  INITIAL_PURSE_CRORES,
  INITIAL_PURSE_INR,
  isMainSetCode,
  MAIN_SET_CODES,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { AUCTION_PLAYER_CATALOG } from '@/lib/player-catalog';
import type {
  AuctionFranchiseState,
  AuctionStateSnapshot,
} from '@/lib/realtime/auction-types';
import type { Player } from '@/lib/types';
import { formatCrores } from '@/lib/utils';

function formatDemoTimeNow(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

function buildDemoOrderedCatalog(initialSetCode?: string): {
  startSetCode: string;
  catalog: Player[];
  randomizedStartIds: string[];
} {
  const bySet = new Map<string, Player[]>();
  for (const p of AUCTION_PLAYER_CATALOG) {
    const code = (p.setCode || 'A').toUpperCase();
    const list = bySet.get(code) ?? [];
    list.push(p);
    bySet.set(code, list);
  }
  const requested =
    initialSetCode && isMainSetCode(initialSetCode)
      ? initialSetCode.toUpperCase()
      : null;
  const startSetCode =
    requested && bySet.has(requested)
      ? requested
      : MAIN_SET_CODES.find((c) => bySet.has(c)) ?? 'A';

  const orderedCodes = [
    startSetCode,
    ...MAIN_SET_CODES.filter((c) => c !== startSetCode && bySet.has(c)),
  ];
  const catalog: Player[] = [];
  let randomizedStartIds: string[] = [];

  for (const code of orderedCodes) {
    const group = [...(bySet.get(code) ?? [])].sort(
      compareSequentialPlayerOrder
    );
    if (code === startSetCode) {
      randomizedStartIds = group.map((p) => p.id);
    }
    catalog.push(...group);
  }

  return { startSetCode, catalog, randomizedStartIds };
}

export function buildInitialDemoAuction(
  roomCode: string,
  userFranchiseId: string,
  initialSetCode?: string
): { auction: AuctionStateSnapshot; catalog: Player[] } {
  const { startSetCode, catalog, randomizedStartIds } =
    buildDemoOrderedCatalog(initialSetCode);
  const firstPlayer = catalog[0] ?? AUCTION_PLAYER_CATALOG[0];
  const franchises: AuctionFranchiseState[] = FRANCHISE_CATALOG.map((meta) => ({
    ...meta,
    initialPurse: INITIAL_PURSE_CRORES,
    initialPurseInr: INITIAL_PURSE_INR,
    purse: INITIAL_PURSE_CRORES,
    purseInr: INITIAL_PURSE_INR,
    spent: 0,
    spentInr: 0,
    totalSlots: 25,
    minSquad: 15,
    maxOverseas: MAX_OVERSEAS_PLAYERS,
    slotsFilled: 0,
    overseasFilled: 0,
    purchasedPlayers: [],
    participantId: meta.id === userFranchiseId ? 'demo-user' : null,
    managerName: meta.id === userFranchiseId ? 'You (Demo)' : null,
    isOnline: true,
  }));

  return {
    catalog,
    auction: {
      roomId: 'demo-room',
      roomCode,
      status: 'ACTIVE',
      currentSetCode: startSetCode,
      currentPlayerIndex: 0,
      currentPlayerId: firstPlayer.id,
      currentBid: null,
      previousBid: null,
      leadingFranchiseId: null,
      leadingParticipantId: null,
      bidIncrement: getNextBidIncrement(firstPlayer.basePrice),
      nextValidBid: firstPlayer.basePrice,
      timerDuration: DEFAULT_TIMER_SECONDS,
      remainingSeconds: DEFAULT_TIMER_SECONDS,
      hammerStage: 0,
      passedFranchiseIds: [],
      franchises,
      players: catalog.map((p, idx) => ({
        id: p.id,
        status: idx === 0 ? 'IN_AUCTION' : 'UPCOMING',
      })),
      setOrders: [
        {
          setCode: startSetCode,
          randomizedPlayerIds: randomizedStartIds,
          currentPosition: 0,
          status: 'active',
        },
      ],
      completedSetSummary: null,
      nextSetSummary: null,
      setOUnSoldLog: [],
      activity: [
        {
          id: `demo-open-${Date.now()}`,
          timestamp: formatDemoTimeNow(),
          type: 'LOT_OPEN',
          playerId: firstPlayer.id,
          playerName: firstPlayer.name,
          amount: firstPlayer.basePrice,
          message: `Demo opened for ${firstPlayer.name} (Set ${startSetCode}) at base price ${formatCrores(
            firstPlayer.basePrice
          )}.`,
        },
      ],
      lastOutcome: null,
      updatedAt: new Date().toISOString(),
    },
  };
}
