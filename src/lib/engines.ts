import { hmacSha256 } from './fairCrypto';

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function fairFloat(serverSeed: string, clientSeed: string, nonce: number, cursor = 0): number {
  const hash = hmacSha256(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
  const intVal = parseInt(hash.slice(0, 13), 16);
  const maxVal = 0x10000000000000;
  return intVal / maxVal;
}

// ---------------- Core Originals (Crash, Mines, Dice, Wheel) ----------------
export function computeCrashPoint(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number
): number {
  const p = Math.min(Math.max(winRatePct, 5), 90) / 100;
  const r = fairFloat(serverSeed, clientSeed, nonce, 0);
  const rTail = fairFloat(serverSeed, clientSeed, nonce, 1);

  if (r >= p) {
    const raw = 1.0 + Math.pow(rTail, 1.35) * 0.98;
    return Math.max(1.0, Math.min(1.99, Math.floor(raw * 100) / 100));
  }

  const raw = 2.0 / Math.max(0.04, 1 - rTail * 0.96);
  return Math.min(50.0, Math.floor(raw * 100) / 100);
}

export function crashMultiplierAtElapsed(elapsedMs: number): number {
  const t = Math.max(0, elapsedMs) / 1000;
  const m = Math.exp(0.125 * t);
  return Math.floor(Math.max(1.0, m) * 100) / 100;
}

export function computeMinePositions(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  mineCount: number
): number[] {
  const safeMineCount = Math.min(Math.max(Math.round(mineCount), 1), 24);
  const cells = Array.from({ length: 25 }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const f = fairFloat(serverSeed, clientSeed, nonce, i);
    const j = Math.floor(f * (i + 1));
    const tmp = cells[i];
    cells[i] = cells[j];
    cells[j] = tmp;
  }
  return cells.slice(0, safeMineCount).sort((a, b) => a - b);
}

export function computeMinesMultiplier(mineCount: number, safeRevealed: number, winRatePct: number): number {
  if (safeRevealed <= 0) return 1.0;
  const total = 25;
  let prob = 1.0;
  for (let i = 0; i < safeRevealed; i++) {
    prob *= (total - mineCount - i) / (total - i);
  }
  const edgeFactor = Math.min(0.98, Math.max(0.75, 0.72 + (winRatePct / 100) * 0.52));
  const mult = edgeFactor / Math.max(prob, 0.0001);
  return Math.min(250, Math.max(1.01, Math.floor(mult * 100) / 100));
}

export function computeDiceRoll(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number,
  direction: 'over' | 'under',
  target: number
): { roll: number; won: boolean; multiplier: number; winChance: number } {
  const clampedTarget = Math.min(Math.max(Math.round(target), 5), 95);
  const rawWinChance = direction === 'over' ? 100 - clampedTarget : clampedTarget;
  const edgeScalar = Math.min(0.99, Math.max(0.6, (winRatePct / 40) * 0.96));
  const multiplier = Math.max(1.05, Math.min(18.0, Math.floor(((100 * edgeScalar) / rawWinChance) * 100) / 100));

  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const roll = Math.floor(f * 10000) / 100;
  const won = direction === 'over' ? roll > clampedTarget : roll < clampedTarget;

  return { roll, won, multiplier, winChance: rawWinChance };
}

export function computeWheelOrFlip(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number,
  _mode: 'wheel' | 'coin',
  choice: 'heads' | 'tails' = 'heads'
): { won: boolean; multiplier: number; segmentIndex: number; coinOutcome: 'heads' | 'tails'; rollPct: number } {
  const p = Math.min(Math.max(winRatePct, 5), 90) / 100;
  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const f2 = fairFloat(serverSeed, clientSeed, nonce, 1);
  const won = f < p;
  const multiplier = 2.4;

  const winSegments = [0, 2, 5, 7];
  const loseSegments = [1, 3, 4, 6, 8, 9];
  const segmentIndex = won
    ? winSegments[Math.floor(f2 * winSegments.length)]
    : loseSegments[Math.floor(f2 * loseSegments.length)];

  const coinOutcome: 'heads' | 'tails' = won ? choice : choice === 'heads' ? 'tails' : 'heads';

  return {
    won,
    multiplier,
    segmentIndex,
    coinOutcome,
    rollPct: Math.floor(f * 10000) / 100,
  };
}

// ---------------- Limbo, Plinko, Roulette, Blackjack ----------------
export function computeLimboRound(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number,
  targetMultiplier: number
): { resultMultiplier: number; won: boolean; winChance: number; payoutMult: number } {
  const target = Math.max(1.01, Math.min(1000, Math.round(targetMultiplier * 100) / 100));
  const edge = Math.min(0.99, Math.max(0.75, 0.72 + (winRatePct / 100) * 0.6));
  const r = Math.max(0.0001, fairFloat(serverSeed, clientSeed, nonce, 0));
  const rawResult = Math.max(1.0, Math.floor((edge / r) * 100) / 100);
  const resultMultiplier = Math.min(5000, rawResult);
  const won = resultMultiplier >= target;
  const winChance = Math.min(98, Math.max(0.09, Math.round((edge / target) * 100 * 100) / 100));
  return { resultMultiplier, won, winChance, payoutMult: target };
}

export type PlinkoRisk = 'low' | 'medium' | 'high';

const PLINKO_MULTIPLIERS: Record<PlinkoRisk, Record<8 | 12 | 16, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

export function getPlinkoTable(rows: 8 | 12 | 16, risk: PlinkoRisk): number[] {
  return PLINKO_MULTIPLIERS[risk][rows];
}

export function computePlinkoDrop(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  rows: 8 | 12 | 16,
  risk: PlinkoRisk
): { path: number[]; bucketIndex: number; multiplier: number; table: number[] } {
  const path: number[] = [];
  let rights = 0;
  for (let i = 0; i < rows; i++) {
    const f = fairFloat(serverSeed, clientSeed, nonce, i);
    const dir = f >= 0.5 ? 1 : 0;
    path.push(dir);
    rights += dir;
  }
  const table = getPlinkoTable(rows, risk);
  const multiplier = table[rights] ?? 0.5;
  return { path, bucketIndex: rights, multiplier, table };
}

export const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type RouletteBetType =
  | 'red'
  | 'black'
  | 'odd'
  | 'even'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3'
  | 'number';

export interface RouletteBetInput {
  type: RouletteBetType;
  value?: number;
  amount: number;
}

export function computeRouletteSpin(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  bets: RouletteBetInput[]
): { winningNumber: number; color: 'green' | 'red' | 'black'; totalStake: number; totalPayout: number } {
  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const winningNumber = Math.floor(f * 37);
  const color: 'green' | 'red' | 'black' =
    winningNumber === 0 ? 'green' : ROULETTE_RED.has(winningNumber) ? 'red' : 'black';

  let totalStake = 0;
  let totalPayout = 0;

  for (const b of bets) {
    totalStake = roundMoney(totalStake + b.amount);
    let winMult = 0;
    switch (b.type) {
      case 'red':
        if (color === 'red') winMult = 2;
        break;
      case 'black':
        if (color === 'black') winMult = 2;
        break;
      case 'odd':
        if (winningNumber > 0 && winningNumber % 2 === 1) winMult = 2;
        break;
      case 'even':
        if (winningNumber > 0 && winningNumber % 2 === 0) winMult = 2;
        break;
      case 'low':
        if (winningNumber >= 1 && winningNumber <= 18) winMult = 2;
        break;
      case 'high':
        if (winningNumber >= 19 && winningNumber <= 36) winMult = 2;
        break;
      case 'dozen1':
        if (winningNumber >= 1 && winningNumber <= 12) winMult = 3;
        break;
      case 'dozen2':
        if (winningNumber >= 13 && winningNumber <= 24) winMult = 3;
        break;
      case 'dozen3':
        if (winningNumber >= 25 && winningNumber <= 36) winMult = 3;
        break;
      case 'number':
        if (b.value === winningNumber) winMult = 36;
        break;
    }
    if (winMult > 0) {
      totalPayout = roundMoney(totalPayout + b.amount * winMult);
    }
  }

  return { winningNumber, color, totalStake, totalPayout };
}

export interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS: Array<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C'];

export function createShuffledDeck(serverSeed: string, clientSeed: string, nonce: number): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      const value =
        rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank);
      deck.push({ rank, suit, value });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const f = fairFloat(serverSeed, clientSeed, nonce, i);
    const j = Math.floor(f * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function handTotal(cards: Card[]): number {
  let total = cards.reduce((s, c) => s + c.value, 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

// ---------------- Brick House Bonanza ----------------
export type BrickHouseSymbol =
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | 'trowel'
  | 'wheelbarrow'
  | 'pig_green'
  | 'pig_blue'
  | 'pig_red'
  | 'wild'
  | 'bank'
  | 'wheel';

export type BrickHouseBuyMode = 'none' | 'freespins' | 'wheel';
export type BrickHouseWheelFeature = 'mega_bank' | 'windmill' | 'brick_house' | 'jackpot';
export type BrickHouseJackpot = 'mini' | 'minor' | 'major' | 'grand';

export const BRICKHOUSE_JACKPOTS: Record<BrickHouseJackpot, number> = {
  mini: 15,
  minor: 50,
  major: 250,
  grand: 5000,
};

export const BRICKHOUSE_BUY_COSTS: Record<BrickHouseBuyMode, number> = {
  none: 1,
  freespins: 100,
  wheel: 200,
};

export interface BrickHouseWayWin {
  symbol: BrickHouseSymbol;
  reels: number;
  ways: number;
  mult: number;
  positions: Array<{ col: number; row: number }>;
}

export interface BrickHouseFrame {
  col: number;
  row: number;
  tier: 1 | 2 | 3;
}

export interface BrickHouseReveal extends BrickHouseFrame {
  prizeMult: number;
  jackpot?: BrickHouseJackpot;
}

export interface BrickHouseSpinStep {
  spinNumber: number;
  totalSpins: number;
  grid: BrickHouseSymbol[][];
  wayWins: BrickHouseWayWin[];
  winMult: number;
  framesAfter: BrickHouseFrame[];
  extraSpinAwarded: boolean;
  note?: string;
}

export interface BrickHouseOutcome {
  grid: BrickHouseSymbol[][];
  wayWins: BrickHouseWayWin[];
  winMult: number;
  bankCount: number;
  wheelCount: number;
  triggeredFreeSpins: boolean;
  triggeredWheel: boolean;
  wheelFeature?: BrickHouseWheelFeature;
  wheelInstantJackpot?: BrickHouseJackpot;
  wheelInstantMult: number;
  preFrames: BrickHouseFrame[];
  freeSpinSteps: BrickHouseSpinStep[];
  reveals: BrickHouseReveal[];
  freeSpinsTotalMult: number;
  totalMult: number;
  buyMode: BrickHouseBuyMode;
  costMult: number;
}

interface SymDef {
  id: BrickHouseSymbol;
  weight: number;
  pay3: number;
  pay4: number;
  pay5: number;
}

const BH_SYMBOLS: SymDef[] = [
  { id: '10', weight: 18, pay3: 0.1, pay4: 0.25, pay5: 0.6 },
  { id: 'J', weight: 17, pay3: 0.1, pay4: 0.25, pay5: 0.6 },
  { id: 'Q', weight: 16, pay3: 0.15, pay4: 0.35, pay5: 0.8 },
  { id: 'K', weight: 15, pay3: 0.15, pay4: 0.35, pay5: 0.9 },
  { id: 'A', weight: 14, pay3: 0.2, pay4: 0.45, pay5: 1.1 },
  { id: 'trowel', weight: 12, pay3: 0.3, pay4: 0.75, pay5: 1.8 },
  { id: 'wheelbarrow', weight: 11, pay3: 0.4, pay4: 0.9, pay5: 2.2 },
  { id: 'pig_green', weight: 9, pay3: 0.6, pay4: 1.4, pay5: 3.5 },
  { id: 'pig_blue', weight: 7.5, pay3: 0.9, pay4: 2.2, pay5: 5.5 },
  { id: 'pig_red', weight: 6, pay3: 1.4, pay4: 3.5, pay5: 9.0 },
  { id: 'wild', weight: 5, pay3: 0, pay4: 0, pay5: 0 },
  { id: 'bank', weight: 6.5, pay3: 0, pay4: 0, pay5: 0 },
  { id: 'wheel', weight: 3.5, pay3: 0, pay4: 0, pay5: 0 },
];

const BH_BY_ID = new Map<BrickHouseSymbol, SymDef>(BH_SYMBOLS.map((s) => [s.id, s]));

function pickBhSymbol(f: number, col: number, inFreeSpins: boolean, bankBoost = 1): BrickHouseSymbol {
  const pool = BH_SYMBOLS.filter((s) => {
    if (s.id === 'wild' && col === 0) return false;
    if (s.id === 'wheel' && inFreeSpins) return false;
    return true;
  }).map((s) => (s.id === 'bank' && bankBoost !== 1 ? { ...s, weight: s.weight * bankBoost } : s));
  const total = pool.reduce((sum, s) => sum + s.weight, 0);
  let target = f * total;
  for (const s of pool) {
    target -= s.weight;
    if (target <= 0) return s.id;
  }
  return pool[0].id;
}

function generateBhGrid(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  cursorStart: number,
  inFreeSpins: boolean,
  bankBoost = 1
): BrickHouseSymbol[][] {
  const grid: BrickHouseSymbol[][] = [];
  let cursor = cursorStart;
  for (let col = 0; col < 5; col++) {
    const reel: BrickHouseSymbol[] = [];
    for (let row = 0; row < 3; row++) {
      const f = fairFloat(serverSeed, clientSeed, nonce, cursor++);
      reel.push(pickBhSymbol(f, col, inFreeSpins, bankBoost));
    }
    grid.push(reel);
  }
  return grid;
}

function evaluate243Ways(grid: BrickHouseSymbol[][]): {
  wayWins: BrickHouseWayWin[];
  winMult: number;
} {
  const firstReelSyms = new Set<BrickHouseSymbol>();
  for (let r = 0; r < 3; r++) {
    const s = grid[0][r];
    if (s !== 'bank' && s !== 'wheel' && s !== 'wild') {
      firstReelSyms.add(s);
    }
  }

  const wayWins: BrickHouseWayWin[] = [];
  let winMult = 0;

  firstReelSyms.forEach((sym) => {
    let reels = 0;
    let ways = 1;
    const positions: Array<{ col: number; row: number }> = [];

    for (let col = 0; col < 5; col++) {
      const hits: Array<{ col: number; row: number }> = [];
      for (let row = 0; row < 3; row++) {
        const cell = grid[col][row];
        if (cell === sym || cell === 'wild') {
          hits.push({ col, row });
        }
      }
      if (hits.length === 0) break;
      reels++;
      ways *= hits.length;
      positions.push(...hits);
    }

    if (reels >= 3) {
      const def = BH_BY_ID.get(sym);
      if (!def) return;
      const basePay = reels === 5 ? def.pay5 : reels === 4 ? def.pay4 : def.pay3;
      const mult = roundMoney(basePay * ways);
      if (mult > 0) {
        wayWins.push({ symbol: sym, reels, ways, mult, positions });
        winMult = roundMoney(winMult + mult);
      }
    }
  });

  return { wayWins, winMult };
}

function countSymbol(grid: BrickHouseSymbol[][], sym: BrickHouseSymbol): number {
  let n = 0;
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[c][r] === sym) n++;
    }
  }
  return n;
}

function snapshotFrames(map: Map<string, 1 | 2 | 3>): BrickHouseFrame[] {
  const out: BrickHouseFrame[] = [];
  map.forEach((tier, key) => {
    const [col, row] = key.split('-').map(Number);
    out.push({ col, row, tier });
  });
  return out;
}

function upgradeCell(map: Map<string, 1 | 2 | 3>, col: number, row: number, minTier: 1 | 2 | 3 = 1): 'added' | 'upgraded' | 'max' {
  const key = `${col}-${row}`;
  const prev = map.get(key);
  if (!prev) {
    map.set(key, minTier);
    return 'added';
  }
  const nextTier = Math.min(3, Math.max(prev + 1, minTier)) as 1 | 2 | 3;
  if (nextTier > prev) {
    map.set(key, nextTier);
    return 'upgraded';
  }
  return 'max';
}

function pickRandomJackpot(roll: number): BrickHouseJackpot {
  if (roll > 0.996) return 'grand';
  if (roll > 0.96) return 'major';
  if (roll > 0.78) return 'minor';
  return 'mini';
}

export function computeBrickHouseSpin(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  buyMode: BrickHouseBuyMode = 'none'
): BrickHouseOutcome {
  const costMult = BRICKHOUSE_BUY_COSTS[buyMode];
  const grid = generateBhGrid(serverSeed, clientSeed, nonce, 0, false);
  let cursor = 30;

  if (buyMode === 'freespins') {
    const allCells: Array<[number, number]> = [];
    for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) allCells.push([c, r]);
    for (let i = allCells.length - 1; i > 0; i--) {
      const j = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (i + 1));
      const tmp = allCells[i];
      allCells[i] = allCells[j];
      allCells[j] = tmp;
    }
    const targetBanks = 6 + (fairFloat(serverSeed, clientSeed, nonce, cursor++) > 0.75 ? 1 : 0);
    for (let i = 0; i < targetBanks; i++) {
      const [c, r] = allCells[i];
      grid[c][r] = 'bank';
    }
  } else if (buyMode === 'wheel') {
    const cols = [0, 2, 4];
    cols.forEach((c) => {
      const r = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
      grid[c][r] = 'wheel';
    });
  }

  const baseEval = evaluate243Ways(grid);
  const bankCount = countSymbol(grid, 'bank');
  const wheelCount = countSymbol(grid, 'wheel');

  const triggeredWheel = buyMode === 'wheel' || wheelCount >= 3;
  const triggeredFreeSpins = !triggeredWheel && (buyMode === 'freespins' || bankCount >= 6);

  let wheelFeature: BrickHouseWheelFeature | undefined;
  let wheelInstantJackpot: BrickHouseJackpot | undefined;
  let wheelInstantMult = 0;
  let playFreeSpins = triggeredFreeSpins;

  const frameMap = new Map<string, 1 | 2 | 3>();

  if (triggeredWheel) {
    const wr = fairFloat(serverSeed, clientSeed, nonce, cursor++);
    if (wr < 0.28) wheelFeature = 'mega_bank';
    else if (wr < 0.56) wheelFeature = 'windmill';
    else if (wr < 0.80) wheelFeature = 'brick_house';
    else wheelFeature = 'jackpot';

    if (wheelFeature === 'jackpot') {
      wheelInstantJackpot = pickRandomJackpot(fairFloat(serverSeed, clientSeed, nonce, cursor++));
      wheelInstantMult = BRICKHOUSE_JACKPOTS[wheelInstantJackpot];
      playFreeSpins = false;
    } else {
      playFreeSpins = true;
      if (wheelFeature === 'mega_bank') {
        const size = fairFloat(serverSeed, clientSeed, nonce, cursor++) > 0.65 ? 3 : 2;
        const startCol = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (5 - size + 1));
        const startRow = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (3 - size + 1));
        for (let c = startCol; c < startCol + size; c++) {
          for (let r = startRow; r < startRow + size; r++) {
            upgradeCell(frameMap, c, r, 1);
          }
        }
      } else if (wheelFeature === 'windmill') {
        const marks = 6 + Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 4);
        for (let i = 0; i < marks; i++) {
          const c = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 5);
          const r = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
          const tier: 1 | 2 = fairFloat(serverSeed, clientSeed, nonce, cursor++) > 0.6 ? 2 : 1;
          upgradeCell(frameMap, c, r, tier);
        }
      } else if (wheelFeature === 'brick_house') {
        const marks = 6 + Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
        for (let i = 0; i < marks; i++) {
          const c = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 5);
          const r = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
          upgradeCell(frameMap, c, r, 3);
        }
      }
    }
  } else if (playFreeSpins) {
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        if (grid[c][r] === 'bank') {
          upgradeCell(frameMap, c, r, 1);
        }
      }
    }
  }

  const preFrames = snapshotFrames(frameMap);
  const freeSpinSteps: BrickHouseSpinStep[] = [];
  const reveals: BrickHouseReveal[] = [];
  let freeSpinsTotalMult = 0;

  if (playFreeSpins) {
    let totalSpins = 6;
    const maxSpinsCap = 12;
    const isBrickHouseFeature = wheelFeature === 'brick_house';
    const bankBoost = isBrickHouseFeature ? 2.6 : 1;

    for (let spin = 1; spin <= totalSpins; spin++) {
      const sGrid = generateBhGrid(serverSeed, clientSeed, nonce, cursor, true, bankBoost);
      cursor += 16;

      let added = 0;
      let upgraded = 0;
      let banksHit = 0;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 3; r++) {
          if (sGrid[c][r] === 'bank') {
            banksHit++;
            const res = upgradeCell(frameMap, c, r, isBrickHouseFeature ? 3 : 1);
            if (res === 'added') added++;
            else if (res === 'upgraded') upgraded++;
          }
        }
      }

      let extraSpinAwarded = false;
      if (banksHit >= 3 && totalSpins < maxSpinsCap) {
        totalSpins += 1;
        extraSpinAwarded = true;
      }

      const evalRes = evaluate243Ways(sGrid);
      freeSpinsTotalMult = roundMoney(freeSpinsTotalMult + evalRes.winMult);

      const notes: string[] = [];
      if (added > 0) notes.push(isBrickHouseFeature ? `+${added} Brick` : `+${added} Straw`);
      if (upgraded > 0) notes.push(isBrickHouseFeature ? `${upgraded} Instant Brick` : `${upgraded} Upgraded`);
      if (extraSpinAwarded) notes.push('+1 Spin');

      freeSpinSteps.push({
        spinNumber: spin,
        totalSpins,
        grid: sGrid,
        wayWins: evalRes.wayWins,
        winMult: evalRes.winMult,
        framesAfter: snapshotFrames(frameMap),
        extraSpinAwarded,
        note: notes.join(' · ') || undefined,
      });
    }

    frameMap.forEach((tier, key) => {
      const [col, row] = key.split('-').map(Number);
      const roll = fairFloat(serverSeed, clientSeed, nonce, cursor++);
      const jpRoll = fairFloat(serverSeed, clientSeed, nonce, cursor++);
      let prizeMult = 1;
      let jackpot: BrickHouseJackpot | undefined;

      if (tier === 1) {
        if (jpRoll > 0.985) {
          jackpot = 'mini';
          prizeMult = BRICKHOUSE_JACKPOTS.mini;
        } else {
          prizeMult = Math.round((0.8 + roll * 3.2) * 10) / 10;
        }
      } else if (tier === 2) {
        if (jpRoll > 0.97) {
          jackpot = 'minor';
          prizeMult = BRICKHOUSE_JACKPOTS.minor;
        } else if (jpRoll > 0.93) {
          jackpot = 'mini';
          prizeMult = BRICKHOUSE_JACKPOTS.mini;
        } else {
          prizeMult = Math.round((4.5 + roll * 13.5) * 10) / 10;
        }
      } else {
        if (jpRoll > 0.997) {
          jackpot = 'grand';
          prizeMult = BRICKHOUSE_JACKPOTS.grand;
        } else if (jpRoll > 0.965) {
          jackpot = 'major';
          prizeMult = BRICKHOUSE_JACKPOTS.major;
        } else if (jpRoll > 0.90) {
          jackpot = 'minor';
          prizeMult = BRICKHOUSE_JACKPOTS.minor;
        } else {
          prizeMult = Math.round((12 + roll * 48) * 10) / 10;
        }
      }

      reveals.push({ col, row, tier, prizeMult, jackpot });
      freeSpinsTotalMult = roundMoney(freeSpinsTotalMult + prizeMult);
    });
  }

  const totalMult = roundMoney(baseEval.winMult + wheelInstantMult + freeSpinsTotalMult);

  return {
    grid,
    wayWins: baseEval.wayWins,
    winMult: baseEval.winMult,
    bankCount,
    wheelCount,
    triggeredFreeSpins: playFreeSpins,
    triggeredWheel,
    wheelFeature,
    wheelInstantJackpot,
    wheelInstantMult,
    preFrames,
    freeSpinSteps,
    reveals,
    freeSpinsTotalMult,
    totalMult,
    buyMode,
    costMult,
  };
}

// ---------------- Hi-Lo, Tower, Keno, Baccarat, Video Poker, Scratch ----------------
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
  const v = cardRankNumber(currentRank);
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
  const rIdx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor) * RANKS.length);
  const sIdx = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor + 1000) * SUITS.length);
  const rank = RANKS[rIdx];
  const suit = SUITS[sIdx];
  return { rank, suit, value: cardRankNumber(rank) };
}

export type TowerDifficulty = 'easy' | 'medium' | 'hard';
export const TOWER_FLOORS = 8;

export function towerConfig(diff: TowerDifficulty): { cols: number; trapsPerFloor: number; stepMult: number } {
  if (diff === 'easy') return { cols: 4, trapsPerFloor: 1, stepMult: 1.29 };
  if (diff === 'hard') return { cols: 3, trapsPerFloor: 2, stepMult: 2.88 };
  return { cols: 3, trapsPerFloor: 1, stepMult: 1.44 };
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

function baccCardVal(c: Card): number {
  if (c.rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(c.rank)) return 0;
  return Number(c.rank);
}

function baccTotal(cards: Card[]): number {
  return cards.reduce((s, c) => s + baccCardVal(c), 0) % 10;
}

export function computeBaccaratDeal(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  bet: { side: 'player' | 'banker' | 'tie'; amount: number }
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
  if (winner === 'tie' && bet.side === 'tie') multiplier = 9;
  else if (winner === 'tie' && (bet.side === 'player' || bet.side === 'banker')) multiplier = 1;
  else if (winner === 'player' && bet.side === 'player') multiplier = 2;
  else if (winner === 'banker' && bet.side === 'banker') multiplier = 1.95;

  const payoutAmount = roundMoney(bet.amount * multiplier);
  return { playerHand, bankerHand, playerTotal: pTotal, bankerTotal: bTotal, winner, natural, payoutAmount, multiplier };
}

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
  const isWheel =
    unique.length === 5 &&
    unique[0] === 2 &&
    unique[1] === 3 &&
    unique[2] === 4 &&
    unique[3] === 5 &&
    unique[4] === 14;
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

export type ScratchSym = 'gem' | 'crown' | 'seven' | 'bell' | 'star' | 'coin';

const SCRATCH_PRIZES: Array<{ sym: ScratchSym; mult: number; prob: number }> = [
  { sym: 'gem', mult: 100, prob: 0.002 },
  { sym: 'crown', mult: 25, prob: 0.008 },
  { sym: 'seven', mult: 10, prob: 0.025 },
  { sym: 'bell', mult: 5, prob: 0.055 },
  { sym: 'star', mult: 2.5, prob: 0.10 },
  { sym: 'coin', mult: 1.2, prob: 0.21 },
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

  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(fairFloat(serverSeed, clientSeed, nonce, 40 + i) * (i + 1));
    const tmp = cells[i];
    cells[i] = cells[j];
    cells[j] = tmp;
  }

  return { cells, won: Boolean(winningSym), winningSym, multiplier };
}
