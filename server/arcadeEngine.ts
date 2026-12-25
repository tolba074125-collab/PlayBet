import { fairFloat, roundMoney } from './engine.ts';

// ---------------- 1. Limbo ----------------
export function computeLimboRound(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number,
  targetMultiplier: number
): { resultMultiplier: number; won: boolean; winChance: number; payoutMult: number } {
  const target = Math.max(1.01, Math.min(1000, Math.round(targetMultiplier * 100) / 100));
  // House edge calibrated around 4% at default winRatePct=40
  const edge = Math.min(0.99, Math.max(0.75, 0.72 + (winRatePct / 100) * 0.6)); // 0.96 at 40%
  const r = Math.max(0.0001, fairFloat(serverSeed, clientSeed, nonce, 0));
  const rawResult = Math.max(1.0, Math.floor(((edge / r) * 100)) / 100);
  const resultMultiplier = Math.min(5000, rawResult);
  const won = resultMultiplier >= target;
  const winChance = Math.min(98, Math.max(0.09, Math.round(((edge / target) * 100) * 100) / 100));
  return { resultMultiplier, won, winChance, payoutMult: target };
}

// ---------------- 2. Plinko ----------------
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
    const dir = f >= 0.5 ? 1 : 0; // 1 = right, 0 = left
    path.push(dir);
    rights += dir;
  }
  const table = getPlinkoTable(rows, risk);
  const multiplier = table[rights] ?? 0.5;
  return { path, bucketIndex: rights, multiplier, table };
}

// ---------------- 3. European Roulette ----------------
export const ROULETTE_RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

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
  value?: number; // for 'number' 0..36
  amount: number;
}

export function computeRouletteSpin(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  bets: RouletteBetInput[]
): { winningNumber: number; color: 'green' | 'red' | 'black'; totalStake: number; totalPayout: number } {
  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const winningNumber = Math.floor(f * 37); // 0..36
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

// ---------------- 4. Blackjack ----------------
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

// ---------------- 5. Brick House Bonanza (5x3 · 243 Ways) ----------------
// Features:
//   - 243 ways to win (left-to-right consecutive reels, Wolf Wild on reels 2-5)
//   - 6+ Golden Money Bank Scatters -> 6 Free Spins with Straw (1) -> Wood (2) -> Brick (3) frames
//   - 3+ Banks during Free Spins -> +1 extra free spin
//   - Wolf Blow-Down at end reveals multipliers & fixed jackpots (MINI / MINOR / MAJOR / GRAND)
//   - 3+ Bonus Wheel Scatters -> Wheel Bonus: Mega Bank, Windmill, Brick House, or Random Jackpot
//   - Buy Bonus: 'freespins' (100x) and 'wheel' (200x)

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
  tier: 1 | 2 | 3; // 1=Straw, 2=Wood, 3=Brick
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
  { id: 'wild', weight: 5, pay3: 0, pay4: 0, pay5: 0 }, // Wolf Wild on reels 2-5
  { id: 'bank', weight: 6.5, pay3: 0, pay4: 0, pay5: 0 }, // Golden Money Bank Scatter
  { id: 'wheel', weight: 3.5, pay3: 0, pay4: 0, pay5: 0 }, // Bonus Wheel Scatter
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

  // Guarantee scatter placement for Bonus Buy options
  if (buyMode === 'freespins') {
    const allCells: Array<[number, number]> = [];
    for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) allCells.push([c, r]);
    // Shuffle deterministically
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
        // Oversized 2x2 or 3x3 bank cluster pre-marked on the grid
        const size = fairFloat(serverSeed, clientSeed, nonce, cursor++) > 0.65 ? 3 : 2;
        const startCol = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (5 - size + 1));
        const startRow = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * (3 - size + 1));
        for (let c = startCol; c < startCol + size; c++) {
          for (let r = startRow; r < startRow + size; r++) {
            upgradeCell(frameMap, c, r, 1);
          }
        }
      } else if (wheelFeature === 'windmill') {
        // Windmill rolls across grid leaving Straw & Wood spots
        const marks = 6 + Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 4);
        for (let i = 0; i < marks; i++) {
          const c = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 5);
          const r = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
          const tier: 1 | 2 = fairFloat(serverSeed, clientSeed, nonce, cursor++) > 0.6 ? 2 : 1;
          upgradeCell(frameMap, c, r, tier);
        }
      } else if (wheelFeature === 'brick_house') {
        // Immediate Brick tier upgrades on 6-8 spots + boosted piggies that lock instant Brick!
        const marks = 6 + Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
        for (let i = 0; i < marks; i++) {
          const c = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 5);
          const r = Math.floor(fairFloat(serverSeed, clientSeed, nonce, cursor++) * 3);
          upgradeCell(frameMap, c, r, 3);
        }
      }
    }
  } else if (playFreeSpins) {
    // Triggering bank scatters leave initial Straw frames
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
            // In Brick House feature, every piggy hit creates an INSTANT Tier-3 Brick frame!
            const res = upgradeCell(frameMap, c, r, isBrickHouseFeature ? 3 : 1);
            if (res === 'added') added++;
            else if (res === 'upgraded') upgraded++;
          }
        }
      }

      // Re-trigger rule: 3+ bank scatters awards +1 extra free spin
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

    // Wolf Blow-Down reveals cash multiplier or jackpot behind every Straw / Wood / Brick house
    frameMap.forEach((tier, key) => {
      const [col, row] = key.split('-').map(Number);
      const roll = fairFloat(serverSeed, clientSeed, nonce, cursor++);
      const jpRoll = fairFloat(serverSeed, clientSeed, nonce, cursor++);
      let prizeMult = 1;
      let jackpot: BrickHouseJackpot | undefined;

      if (tier === 1) {
        // Straw House
        if (jpRoll > 0.985) {
          jackpot = 'mini';
          prizeMult = BRICKHOUSE_JACKPOTS.mini;
        } else {
          prizeMult = Math.round((0.8 + roll * 3.2) * 10) / 10;
        }
      } else if (tier === 2) {
        // Wood House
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
        // Brick House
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

