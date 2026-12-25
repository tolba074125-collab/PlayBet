import { fairFloat, roundMoney } from './engine.ts';
import { createShuffledDeck, type Card } from './arcadeEngine.ts';

// ---------------- 1. Hi-Lo Cards ----------------
export function cardRankNumber(rank: string): number {
  if (rank === 'A') return 1;
  if (rank === 'J') return 11;
  if (rank === 'Q') return 12;
  if (rank === 'K') return 13;
  return Number(rank);
}

export function hiloMultipliers(currentRank: string): {
  higherMult: number;
  lowerMult: number;
  sameMult: number;
  higherChance: number;
  lowerChance: number;
} {
  const v = cardRankNumber(currentRank); // 1..13
  const higherCount = 13 - v;
  const lowerCount = v - 1;
  const edge = 0.96;
  const higherChance = higherCount > 0 ? Math.round((higherCount / 13) * 1000) / 10 : 0;
  const lowerChance = lowerCount > 0 ? Math.round((lowerCount / 13) * 1000) / 10 : 0;
  return {
    higherMult: higherCount > 0 ? Math.max(1.05, Math.floor((edge * (13 / higherCount)) * 100) / 100) : 0,
    lowerMult: lowerCount > 0 ? Math.max(1.05, Math.floor((edge * (13 / lowerCount)) * 100) / 100) : 0,
    sameMult: 12.0,
    higherChance,
    lowerChance,
  };
}

export function drawRandomCard(serverSeed: string, clientSeed: string, nonce: number, cursor: number): Card {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits: Array<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C'];
  const rIdx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor) * ranks.length);
  const sIdx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor + 1000) * suits.length);
  const rank = ranks[rIdx];
  const suit = suits[sIdx];
  const value = cardRankNumber(rank);
  return { rank, suit, value };
}

// ---------------- 2. Tower / Dragon Stairs ----------------
export type TowerDifficulty = 'easy' | 'medium' | 'hard';
export const TOWER_FLOORS = 8;

export function towerConfig(diff: TowerDifficulty): { cols: number; trapsPerFloor: number; stepMult: number } {
  if (diff === 'easy') return { cols: 4, trapsPerFloor: 1, stepMult: 1.29 }; // 3/4 safe
  if (diff === 'hard') return { cols: 3, trapsPerFloor: 2, stepMult: 2.88 }; // 1/3 safe
  return { cols: 3, trapsPerFloor: 1, stepMult: 1.44 }; // 2/3 safe (medium)
}

export function generateTowerTraps(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  diff: TowerDifficulty
): number[][] {
  const { cols, trapsPerFloor } = towerConfig(diff);
  const floors: number[][] = [];
  let cursor = 0;
  for (let f = 0; f < TOWER_FLOORS; f++) {
    const pool = Array.from({ length: cols }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    floors.push(pool.slice(0, trapsPerFloor));
  }
  return floors;
}

export function towerMultiplierAtFloor(diff: TowerDifficulty, floorCount: number): number {
  if (floorCount <= 0) return 1;
  const { stepMult } = towerConfig(diff);
  return Math.round(Math.pow(stepMult, floorCount) * 100) / 100;
}

// ---------------- 3. Keno 40 ----------------
export type KenoRisk = 'classic' | 'low' | 'high';

const KENO_PAYTABLES: Record<KenoRisk, Record<number, number[]>> = {
  classic: {
    1: [0, 3.8],
    2: [0, 1.8, 5.1],
    3: [0, 0, 2.8, 50],
    4: [0, 0, 1.7, 10, 100],
    5: [0, 0, 1.4, 4, 14, 390],
    6: [0, 0, 0, 3, 9, 180, 710],
    7: [0, 0, 0, 2, 7, 30, 400, 800],
    8: [0, 0, 0, 2, 4, 11, 67, 400, 900],
    9: [0, 0, 0, 2, 2.5, 5, 15, 100, 500, 1000],
    10: [0, 0, 0, 1.6, 2, 4, 7, 26, 100, 500, 1000],
  },
  low: {
    1: [0.5, 2.4],
    2: [0, 2.0, 3.8],
    3: [0, 1.1, 1.38, 26],
    4: [0, 0, 2.2, 7.9, 90],
    5: [0, 0, 1.5, 4.2, 13, 300],
    6: [0, 0, 1.1, 2, 6.2, 100, 700],
    7: [0, 0, 1.1, 1.6, 3.5, 15, 225, 700],
    8: [0, 0, 1.1, 1.5, 2, 5.5, 39, 100, 800],
    9: [0, 0, 1.1, 1.3, 1.7, 2.5, 7.5, 50, 250, 1000],
    10: [0, 0, 1.1, 1.2, 1.3, 1.8, 3.5, 13, 50, 250, 1000],
  },
  high: {
    1: [0, 3.96],
    2: [0, 0, 17.1],
    3: [0, 0, 0, 81.5],
    4: [0, 0, 0, 10, 259],
    5: [0, 0, 0, 4.5, 48, 450],
    6: [0, 0, 0, 0, 11, 350, 710],
    7: [0, 0, 0, 0, 7, 90, 400, 800],
    8: [0, 0, 0, 0, 5, 20, 270, 600, 900],
    9: [0, 0, 0, 0, 4, 11, 56, 500, 800, 1000],
    10: [0, 0, 0, 0, 3.5, 8, 13, 63, 500, 800, 1000],
  },
};

export function getKenoRow(risk: KenoRisk, pickCount: number): number[] {
  return KENO_PAYTABLES[risk][Math.min(10, Math.max(1, pickCount))] ?? [0];
}

export function computeKenoDraw(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  picks: number[],
  risk: KenoRisk
): { drawn: number[]; hits: number[]; multiplier: number; table: number[] } {
  const pool = Array.from({ length: 40 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(fairFloat(serverSeed, clientSeed, nonce, i) * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const drawn = pool.slice(0, 10);
  const pickSet = new Set(picks);
  const hits = drawn.filter((n) => pickSet.has(n));
  const table = getKenoRow(risk, picks.length);
  const multiplier = table[hits.length] ?? 0;
  return { drawn, hits, multiplier, table };
}

// ---------------- 4. Baccarat (Punto Banco) ----------------
function baccCardVal(c: Card): number {
  if (c.rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(c.rank)) return 0;
  return Number(c.rank);
}

function baccTotal(cards: Card[]): number {
  return cards.reduce((s, c) => s + baccCardVal(c), 0) % 10;
}

export interface BaccaratBetInput {
  side: 'player' | 'banker' | 'tie';
  amount: number;
}

export function computeBaccaratDeal(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  bet: BaccaratBetInput
): {
  playerHand: Card[];
  bankerHand: Card[];
  playerTotal: number;
  bankerTotal: number;
  winner: 'player' | 'banker' | 'tie';
  natural: boolean;
  payoutAmount: number;
  multiplier: number;
} {
  const deck = createShuffledDeck(serverSeed, clientSeed, nonce);
  const playerHand = [deck.pop()!, deck.pop()!];
  const bankerHand = [deck.pop()!, deck.pop()!];

  let pTotal = baccTotal(playerHand);
  let bTotal = baccTotal(bankerHand);
  const natural = pTotal >= 8 || bTotal >= 8;

  if (!natural) {
    let playerThirdVal: number | null = null;
    if (pTotal <= 5) {
      const c3 = deck.pop()!;
      playerHand.push(c3);
      playerThirdVal = baccCardVal(c3);
      pTotal = baccTotal(playerHand);
    }

    if (playerThirdVal === null) {
      if (bTotal <= 5) bankerHand.push(deck.pop()!);
    } else {
      const v = playerThirdVal;
      const draw =
        bTotal <= 2 ||
        (bTotal === 3 && v !== 8) ||
        (bTotal === 4 && v >= 2 && v <= 7) ||
        (bTotal === 5 && v >= 4 && v <= 7) ||
        (bTotal === 6 && (v === 6 || v === 7));
      if (draw) bankerHand.push(deck.pop()!);
    }
    bTotal = baccTotal(bankerHand);
  }

  const winner: 'player' | 'banker' | 'tie' =
    pTotal > bTotal ? 'player' : bTotal > pTotal ? 'banker' : 'tie';

  let multiplier = 0;
  if (winner === 'tie' && bet.side === 'tie') {
    multiplier = 9; // 8:1 + stake
  } else if (winner === 'tie' && (bet.side === 'player' || bet.side === 'banker')) {
    multiplier = 1; // push refund
  } else if (winner === 'player' && bet.side === 'player') {
    multiplier = 2; // 1:1
  } else if (winner === 'banker' && bet.side === 'banker') {
    multiplier = 1.95; // 0.95:1 commission
  }

  const payoutAmount = roundMoney(bet.amount * multiplier);
  return { playerHand, bankerHand, playerTotal: pTotal, bankerTotal: bTotal, winner, natural, payoutAmount, multiplier };
}

// ---------------- 5. Video Poker (Jacks or Better) ----------------
export const VIDEO_POKER_PAYTABLE: Array<{ id: string; label: string; mult: number }> = [
  { id: 'royal_flush', label: 'Royal Flush', mult: 800 },
  { id: 'straight_flush', label: 'Straight Flush', mult: 50 },
  { id: 'four_kind', label: 'Four of a Kind', mult: 25 },
  { id: 'full_house', label: 'Full House', mult: 9 },
  { id: 'flush', label: 'Flush', mult: 6 },
  { id: 'straight', label: 'Straight', mult: 4 },
  { id: 'three_kind', label: 'Three of a Kind', mult: 3 },
  { id: 'two_pair', label: 'Two Pair', mult: 2 },
  { id: 'jacks_better', label: 'Jacks or Better', mult: 1 },
];

function pokerRankVal(rank: string): number {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank);
}

export function evaluatePokerHand(hand: Card[]): { id: string; label: string; mult: number } {
  const ranks = hand.map((c) => pokerRankVal(c.rank)).sort((a, b) => a - b);
  const suits = hand.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);
  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) ?? 0) + 1));
  const freq = Array.from(counts.values()).sort((a, b) => b - a);

  const unique = Array.from(new Set(ranks));
  const isWheel = unique.length === 5 && unique[0] === 2 && unique[1] === 3 && unique[2] === 4 && unique[3] === 5 && unique[4] === 14;
  const isNormalStraight = unique.length === 5 && unique[4] - unique[0] === 4;
  const isStraight = isWheel || isNormalStraight;

  if (isFlush && isStraight && ranks[0] === 10 && ranks[4] === 14) {
    return { id: 'royal_flush', label: 'Royal Flush', mult: 800 };
  }
  if (isFlush && isStraight) return { id: 'straight_flush', label: 'Straight Flush', mult: 50 };
  if (freq[0] === 4) return { id: 'four_kind', label: 'Four of a Kind', mult: 25 };
  if (freq[0] === 3 && freq[1] === 2) return { id: 'full_house', label: 'Full House', mult: 9 };
  if (isFlush) return { id: 'flush', label: 'Flush', mult: 6 };
  if (isStraight) return { id: 'straight', label: 'Straight', mult: 4 };
  if (freq[0] === 3) return { id: 'three_kind', label: 'Three of a Kind', mult: 3 };
  if (freq[0] === 2 && freq[1] === 2) return { id: 'two_pair', label: 'Two Pair', mult: 2 };
  if (freq[0] === 2) {
    for (const [r, c] of counts.entries()) {
      if (c === 2 && r >= 11) return { id: 'jacks_better', label: 'Jacks or Better', mult: 1 };
    }
  }
  return { id: 'none', label: 'No Winning Hand', mult: 0 };
}

// ---------------- 6. Scratch Cards (Golden Emerald 3x3) ----------------
export type ScratchSym = 'gem' | 'crown' | 'seven' | 'bell' | 'star' | 'coin';

const SCRATCH_PRIZES: Array<{ sym: ScratchSym; mult: number; prob: number }> = [
  { sym: 'gem', mult: 100, prob: 0.002 },
  { sym: 'crown', mult: 25, prob: 0.008 },
  { sym: 'seven', mult: 10, prob: 0.025 },
  { sym: 'bell', mult: 5, prob: 0.055 },
  { sym: 'star', mult: 2.5, prob: 0.10 },
  { sym: 'coin', mult: 1.2, prob: 0.21 }, // total win chance = 40%!
];

export function computeScratchCard(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): { cells: ScratchSym[]; won: boolean; winningSym?: ScratchSym; multiplier: number } {
  const r = fairFloat(serverSeed, clientSeed, nonce, 0);
  let acc = 0;
  let winningSym: ScratchSym | undefined;
  let multiplier = 0;

  for (const p of SCRATCH_PRIZES) {
    acc += p.prob;
    if (r < acc) {
      winningSym = p.sym;
      multiplier = p.mult;
      break;
    }
  }

  const allSyms: ScratchSym[] = ['gem', 'crown', 'seven', 'bell', 'star', 'coin'];
  const cells: ScratchSym[] = [];

  if (winningSym) {
    // Place exactly 3 of the winning symbol + 6 non-tripling filler symbols
    cells.push(winningSym, winningSym, winningSym);
    const others = allSyms.filter((s) => s !== winningSym);
    const counts = new Map<ScratchSym, number>();
    let c = 1;
    while (cells.length < 9) {
      const idx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, c++) * others.length);
      const s = others[idx];
      if ((counts.get(s) ?? 0) < 2) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
        cells.push(s);
      }
    }
  } else {
    // Losing ticket: guarantee no symbol appears 3 times
    const counts = new Map<ScratchSym, number>();
    let c = 1;
    while (cells.length < 9) {
      const idx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, c++) * allSyms.length);
      const s = allSyms[idx];
      if ((counts.get(s) ?? 0) < 2) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
        cells.push(s);
      }
    }
  }

  // Shuffle cells deterministically
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(fairFloat(serverSeed, clientSeed, nonce, 40 + i) * (i + 1));
    const tmp = cells[i];
    cells[i] = cells[j];
    cells[j] = tmp;
  }

  return { cells, won: Boolean(winningSym), winningSym, multiplier };
}
