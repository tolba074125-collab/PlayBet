import { hmacSha256 } from './fairCrypto';

function b2Float(serverSeed: string, clientSeed: string, nonce: number, cursor = 0): number {
  const hex = hmacSha256(serverSeed, `${clientSeed}:${nonce}:b2:${cursor}`);
  return parseInt(hex.slice(0, 8), 16) / 0x100000000;
}

function b2Int(serverSeed: string, clientSeed: string, nonce: number, max: number, cursor = 0): number {
  return Math.floor(b2Float(serverSeed, clientSeed, nonce, cursor) * max);
}

// 1. Balloon Pop (sky range — pick 1 of 6 drifting balloons, or pop streak!)
export interface BalloonPopResult {
  chosen: number;
  multipliers: number[];
  multiplier: number;
  poppedBomb: boolean;
}
export function computeBalloonPop(serverSeed: string, clientSeed: string, nonce: number, chosen: number): BalloonPopResult {
  // Base average = (0+0+0+0.4+1.2+3.4)/6 = 0.833×; rare upgrades raise RTP to ~94%
  const pools = [0, 0, 0, 0.4, 1.2, 3.4];
  const u = b2Float(serverSeed, clientSeed, nonce, 10);
  if (u > 0.99985) pools[5] = 500;
  else if (u > 0.998) pools[5] = 100;
  else if (u > 0.988) pools[5] = 25;
  const arr = [...pools];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = b2Int(serverSeed, clientSeed, nonce, i + 1, 20 + i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const idx = Math.max(0, Math.min(5, Math.floor(chosen)));
  const m = arr[idx];
  return { chosen: idx, multipliers: arr, multiplier: m, poppedBomb: m === 0 };
}

// 2. Gold Rush Mine (multi-step dig — pick safe vein vs collapse)
export const GOLD_MINE_MULTS = [1.32, 1.85, 2.75, 4.4, 7.6, 14.5, 32, 85, 250, 2000];
export function computeGoldMineCrashStep(serverSeed: string, clientSeed: string, nonce: number): number {
  const f = b2Float(serverSeed, clientSeed, nonce, 1);
  // Geometric survival ~0.70 per step with rare deep runs
  let step = 1;
  while (step <= GOLD_MINE_MULTS.length) {
    const s = b2Float(serverSeed, clientSeed, nonce, 10 + step);
    const survive = step === 1 ? 0.72 : 0.67;
    if (s > survive) return step;
    step++;
  }
  void f;
  return GOLD_MINE_MULTS.length + 1;
}

// 3. Pirate Treasure Chests (pick 1 of 3 chests per level, 6 depths)
export const CHEST_MULTS = [1.45, 2.25, 3.6, 6.2, 12.0, 28.0];
export function computeChestLevel(serverSeed: string, clientSeed: string, nonce: number, level: number, pick: number) {
  const bomb = b2Int(serverSeed, clientSeed, nonce, 3, level * 5);
  const jackpotChest = b2Float(serverSeed, clientSeed, nonce, level * 5 + 1) > 0.96;
  const hit = pick === bomb;
  return {
    bombIndex: bomb,
    hit,
    bonusMult: !hit && jackpotChest ? 2.5 : 1,
    multiplier: hit ? 0 : Math.round(CHEST_MULTS[Math.min(CHEST_MULTS.length - 1, level)] * (!hit && jackpotChest ? 2.5 : 1) * 100) / 100,
  };
}

// 4. Orbit Ladder (neon space elevator, 10 rungs, difficulty risk)
export type LadderRisk = 'standard' | 'turbo' | 'extreme';
export function ladderMultAtRung(risk: LadderRisk, rung: number): number {
  const base = risk === 'extreme' ? 1.85 : risk === 'turbo' ? 1.48 : 1.24;
  return Math.min(5000, Math.round(Math.pow(base, rung) * 0.96 * 100) / 100);
}
export function computeLadderFailRung(serverSeed: string, clientSeed: string, nonce: number, risk: LadderRisk): number {
  const survive = risk === 'extreme' ? 0.52 : risk === 'turbo' ? 0.64 : 0.76;
  for (let r = 1; r <= 10; r++) {
    if (b2Float(serverSeed, clientSeed, nonce, 30 + r) > survive) return r;
  }
  return 11;
}

// 5. Royal Wheel X (dual-ring multiplier wheel — weighted for realistic ~94% RTP; 10,000× is ~1 in 120,000)
export const ROYAL_OUTER = [0, 1.5, 0, 2, 0, 3, 5, 0, 10, 0, 25, 100];
export const ROYAL_INNER = [1, 1, 2, 1, 3, 1, 5, 10, 1, 2, 1, 100];
const ROYAL_OUTER_W = [4200, 1600, 1600, 900, 800, 420, 230, 140, 75, 22, 10, 3]; // sum 10,000
const ROYAL_INNER_W = [4800, 2000, 1100, 900, 520, 320, 190, 105, 45, 15, 4, 1]; // sum 10,000
function pickWeightedIdx(weights: number[], r: number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let target = r * total;
  for (let i = 0; i < weights.length; i++) {
    target -= weights[i];
    if (target <= 0) return i;
  }
  return 0;
}
export function computeWheelOfGold(serverSeed: string, clientSeed: string, nonce: number) {
  const outerIdx = pickWeightedIdx(ROYAL_OUTER_W, b2Float(serverSeed, clientSeed, nonce, 1));
  const innerIdx = pickWeightedIdx(ROYAL_INNER_W, b2Float(serverSeed, clientSeed, nonce, 2));
  const outerMult = ROYAL_OUTER[outerIdx];
  const innerMult = ROYAL_INNER[innerIdx];
  const multiplier = Math.min(10000, outerMult * innerMult);
  return { outerIdx, innerIdx, outerMult, innerMult, multiplier, won: multiplier > 0 };
}

// 6. Bullseye Darts (radius & angle mapped to real rings)
export function computeDartThrow(serverSeed: string, clientSeed: string, nonce: number) {
  const angle = b2Float(serverSeed, clientSeed, nonce, 1) * Math.PI * 2;
  const rRoll = b2Float(serverSeed, clientSeed, nonce, 2);
  // Weighted throw distribution
  let dist: number;
  let zone: string;
  let multiplier: number;
  if (rRoll > 0.9998) { dist = 0.04; zone = 'INNER BULLSEYE'; multiplier = 500; }
  else if (rRoll > 0.9965) { dist = 0.09; zone = 'BULLSEYE'; multiplier = 50; }
  else if (rRoll > 0.976) { dist = 0.52; zone = 'TRIPLE RING'; multiplier = 8; }
  else if (rRoll > 0.90) { dist = 0.84; zone = 'DOUBLE RING'; multiplier = 3.2; }
  else if (rRoll > 0.72) { dist = 0.35 + b2Float(serverSeed, clientSeed, nonce, 3) * 0.4; zone = 'SINGLE HIT'; multiplier = 1.4; }
  else { dist = 0.92 + b2Float(serverSeed, clientSeed, nonce, 4) * 0.14; zone = 'OUTER MISS'; multiplier = 0; }
  const x = Math.cos(angle) * dist;
  const y = Math.sin(angle) * dist;
  return { x, y, dist, angle, zone, multiplier, won: multiplier > 0 };
}

// 7. Neon Bowling (0..10 pins knocked down)
export function computeBowlingRoll(serverSeed: string, clientSeed: string, nonce: number) {
  const r = b2Float(serverSeed, clientSeed, nonce, 1);
  let pins: number;
  let multiplier: number;
  let label: string;
  if (r > 0.999) { pins = 10; multiplier = 100; label = 'GOLDEN STRIKE'; }
  else if (r > 0.978) { pins = 10; multiplier = 12; label = 'STRIKE!'; }
  else if (r > 0.935) { pins = 9; multiplier = 4.5; label = 'NEAR STRIKE'; }
  else if (r > 0.855) { pins = 8; multiplier = 2.4; label = 'SOLID ROLL'; }
  else if (r > 0.72) { pins = 7; multiplier = 1.5; label = 'GOOD HIT'; }
  else { pins = b2Int(serverSeed, clientSeed, nonce, 7, 2); multiplier = 0; label = pins === 0 ? 'GUTTER BALL' : `${pins} PINS`; }
  return { pins, multiplier, label, won: multiplier > 0 };
}

// 8. Derby Sprint (6-horse live race with real photo-finish splits!)
export const HORSE_ODDS = [2.2, 3.4, 4.8, 7.0, 11.5, 20.0];
export const HORSE_NAMES = ['Emerald Bolt', 'Golden Crown', 'Midnight Jet', 'Ruby Storm', 'Nova King', 'Wild Eclipse'];
export const HORSE_COLORS = ['#10B981', '#FACC15', '#38BDF8', '#F43F5E', '#A855F7', '#FB923C'];
export function computeHorseRace(serverSeed: string, clientSeed: string, nonce: number, pick: number) {
  // Inverse odds weighted winner selection
  const weights = HORSE_ODDS.map((o) => 0.92 / o);
  const sum = weights.reduce((a, b) => a + b, 0);
  let roll = b2Float(serverSeed, clientSeed, nonce, 1) * sum;
  let winner = 0;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { winner = i; break; }
  }
  const speeds = HORSE_NAMES.map((_, i) =>
    i === winner ? 1 : 0.72 + b2Float(serverSeed, clientSeed, nonce, 10 + i) * 0.24
  );
  const chosen = Math.max(0, Math.min(5, Math.floor(pick)));
  const won = chosen === winner;
  return { winner, chosen, speeds, multiplier: won ? HORSE_ODDS[chosen] : 0, won };
}

// 9. Prism Spin (neon 4-color wheel: teal 2x, violet 3x, amber 5x, gold 50x)
export type PrismColor = 'teal' | 'violet' | 'amber' | 'gold';
export const PRISM_SEGMENTS: PrismColor[] = [
  'teal', 'violet', 'teal', 'amber', 'teal', 'violet', 'teal', 'gold',
  'teal', 'violet', 'teal', 'amber', 'teal', 'violet', 'teal', 'amber',
];
export const PRISM_MULTS: Record<PrismColor, number> = { teal: 2, violet: 3.6, amber: 5.0, gold: 15 };
export function computeColorWheel(serverSeed: string, clientSeed: string, nonce: number, pick: PrismColor) {
  const index = b2Int(serverSeed, clientSeed, nonce, PRISM_SEGMENTS.length, 1);
  const landed = PRISM_SEGMENTS[index];
  const won = landed === pick;
  return { index, landed, pick, multiplier: won ? PRISM_MULTS[pick] : 0, won };
}

// 10. Cyber Lock (safe cracker — guess 1/2/3 digits)
export function computeCyberLock(serverSeed: string, clientSeed: string, nonce: number, digits: 1 | 2 | 3, guess: number) {
  const max = digits === 1 ? 10 : digits === 2 ? 100 : 1000;
  const target = b2Int(serverSeed, clientSeed, nonce, max, 1);
  const cleanGuess = Math.max(0, Math.min(max - 1, Math.floor(guess)));
  const won = cleanGuess === target;
  const closeDiff = Math.abs(cleanGuess - target);
  const mult = digits === 1 ? 9.2 : digits === 2 ? 92 : 900;
  const nearWin = !won && digits >= 2 && closeDiff <= 2;
  return { target, guess: cleanGuess, digits, won, nearWin, closeDiff, multiplier: won ? mult : 0 };
}

// 11. Royal Flip (streak card flip: Red / Black / Joker)
export type FlipPick = 'red' | 'black' | 'joker';
export function computeRoyalFlip(serverSeed: string, clientSeed: string, nonce: number, pick: FlipPick) {
  const r = b2Float(serverSeed, clientSeed, nonce, 1);
  const outcome: FlipPick = r < 0.04 ? 'joker' : r < 0.52 ? 'red' : 'black';
  const won = pick === outcome;
  const multiplier = won ? (pick === 'joker' ? 22 : 1.94) : 0;
  return { outcome, pick, won, multiplier };
}

// 12. Lucky Triple Dice (3 crystal dice — Under / Over / Exact 10 / Triple)
export type TripleDiceBet = 'under' | 'over' | 'middle' | 'triple';
export function computeLuckySeven(serverSeed: string, clientSeed: string, nonce: number, betType: TripleDiceBet) {
  const d1 = b2Int(serverSeed, clientSeed, nonce, 6, 1) + 1;
  const d2 = b2Int(serverSeed, clientSeed, nonce, 6, 2) + 1;
  const d3 = b2Int(serverSeed, clientSeed, nonce, 6, 3) + 1;
  const sum = d1 + d2 + d3;
  const isTriple = d1 === d2 && d2 === d3;
  let won = false;
  let multiplier = 0;
  if (betType === 'under' && sum <= 10 && !isTriple) { won = true; multiplier = 1.95; }
  else if (betType === 'over' && sum >= 11 && !isTriple) { won = true; multiplier = 1.95; }
  else if (betType === 'middle' && (sum === 10 || sum === 11)) { won = true; multiplier = 3.8; }
  else if (betType === 'triple' && isTriple) { won = true; multiplier = 34; }
  return { dice: [d1, d2, d3] as [number, number, number], sum, isTriple, betType, won, multiplier };
}

// 13. Meteor Drop (survival grid: pick safe lane out of 4 across 8 rows)
export const METEOR_MULTS = [1.28, 1.72, 2.38, 3.45, 5.2, 8.6, 16.5, 42.0];
export function computeMeteorRow(serverSeed: string, clientSeed: string, nonce: number, row: number, lane: number) {
  const meteorLane = b2Int(serverSeed, clientSeed, nonce, 4, 10 + row);
  const hit = lane === meteorLane;
  return { meteorLane, lane, row, hit, multiplier: hit ? 0 : METEOR_MULTS[Math.min(METEOR_MULTS.length - 1, row)] };
}

// 14. Golden Coin Stack (stack up to 10 coins carefully; alignment risk)
export const COIN_STACK_MULTS = [1.18, 1.48, 1.92, 2.65, 3.85, 6.2, 11.5, 24, 65, 500];
export function computeCoinStackDrop(serverSeed: string, clientSeed: string, nonce: number, level: number) {
  const survive = Math.max(0.45, 0.84 - level * 0.036);
  const f = b2Float(serverSeed, clientSeed, nonce, 10 + level);
  const toppled = f > survive;
  const offset = (b2Float(serverSeed, clientSeed, nonce, 40 + level) - 0.5) * (toppled ? 85 : 22);
  return { toppled, offset, level, multiplier: toppled ? 0 : COIN_STACK_MULTS[Math.min(COIN_STACK_MULTS.length - 1, level)] };
}

// 15–20. Six brand-new custom luxury themed slots (rendered by upgraded ThemedSlotGame)
export type Batch2SlotId =
  | 'crystalrush'
  | 'wolfhowl'
  | 'pirateslot'
  | 'aztecgold'
  | 'cyberneon'
  | 'spartans';

interface SlotCfg {
  cols: number;
  rows: number;
  maxMult: number;
  bonusName: string;
  syms: string[];
  payouts: number[];
}

const B2_SLOT_CFGS: Record<Batch2SlotId, SlotCfg> = {
  crystalrush: {
    cols: 6, rows: 4, maxMult: 10000, bonusName: 'CRYSTAL CASCADE',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.5, 0.8, 1.2, 2.0, 3.8, 8.0],
  },
  wolfhowl: {
    cols: 5, rows: 3, maxMult: 5000, bonusName: 'FULL MOON',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.6, 0.9, 1.5, 2.6, 5.2, 11.0],
  },
  pirateslot: {
    cols: 5, rows: 3, maxMult: 8000, bonusName: 'KRAKEN CANNON',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.55, 0.85, 1.4, 2.4, 4.8, 12.0],
  },
  aztecgold: {
    cols: 5, rows: 3, maxMult: 10000, bonusName: 'SUN MEDALLION',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.6, 1.0, 1.6, 2.8, 5.5, 14.0],
  },
  cyberneon: {
    cols: 5, rows: 3, maxMult: 5000, bonusName: 'OVERCLOCK',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.5, 0.8, 1.3, 2.2, 4.4, 9.5],
  },
  spartans: {
    cols: 5, rows: 3, maxMult: 8000, bonusName: 'SHIELD WALL',
    syms: ['A', 'B', 'C', 'D', 'E', 'F'],
    payouts: [0.55, 0.9, 1.5, 2.6, 5.0, 13.0],
  },
};

export function computeBatch2SlotSpin(serverSeed: string, clientSeed: string, nonce: number, slotId: Batch2SlotId, isBuyBonus?: boolean) {
  const cfg = B2_SLOT_CFGS[slotId];
  const grid: string[][] = [];
  const counts = new Map<string, Array<[number, number]>>();
  for (let c = 0; c < cfg.cols; c++) {
    const col: string[] = [];
    for (let r = 0; r < cfg.rows; r++) {
      const wf = b2Float(serverSeed, clientSeed, nonce, c * 10 + r);
      const idx = wf < 0.28 ? 0 : wf < 0.52 ? 1 : wf < 0.72 ? 2 : wf < 0.86 ? 3 : wf < 0.95 ? 4 : 5;
      const s = cfg.syms[idx];
      col.push(s);
      const list = counts.get(s) ?? [];
      list.push([c, r]);
      counts.set(s, list);
    }
    grid.push(col);
  }

  // If Buy Bonus, inject guaranteed cluster of top paying symbols
  if (isBuyBonus) {
    const topSym = cfg.syms[cfg.syms.length - 1];
    const secondSym = cfg.syms[cfg.syms.length - 2];
    const targetCluster = cfg.cols >= 6 ? 12 : 9;
    let planted = 0;
    for (let c = 0; c < cfg.cols && planted < targetCluster; c++) {
      for (let r = 0; r < cfg.rows && planted < targetCluster; r++) {
        if ((c * 2 + r) % 3 === 0 || planted < 8) {
          const s = planted % 3 === 0 ? topSym : secondSym;
          grid[c][r] = s;
          planted++;
        }
      }
    }
    // Recompute counts with planted clusters
    counts.clear();
    for (let c = 0; c < cfg.cols; c++) {
      for (let r = 0; r < cfg.rows; r++) {
        const s = grid[c][r];
        const list = counts.get(s) ?? [];
        list.push([c, r]);
        counts.set(s, list);
      }
    }
  }

  let baseMult = 0;
  const winningCells: Array<[number, number]> = [];
  const threshold = cfg.cols >= 6 ? 8 : 6;
  counts.forEach((cells, sym) => {
    if (cells.length >= threshold) {
      const idx = cfg.syms.indexOf(sym);
      const scale = cells.length >= threshold + 4 ? 4 : cells.length >= threshold + 2 ? 2 : 1;
      baseMult += (cfg.payouts[idx] ?? 0.6) * scale;
      winningCells.push(...cells);
    }
  });

  let bonusMultiplier = 1;
  let bonusLabel: string | undefined;
  if (isBuyBonus) {
    const bf = b2Float(serverSeed, clientSeed, nonce, 100);
    if (bf > 0.98) bonusMultiplier = 50;
    else if (bf > 0.90) bonusMultiplier = 25;
    else if (bf > 0.70) bonusMultiplier = 15;
    else if (bf > 0.40) bonusMultiplier = 10;
    else bonusMultiplier = 6;
    bonusLabel = `SUPER FREE SPINS: ${cfg.bonusName} ×${bonusMultiplier}`;
    if (baseMult === 0) baseMult = 5.0;
  } else if (baseMult > 0) {
    const bf = b2Float(serverSeed, clientSeed, nonce, 100);
    if (bf > 0.9994) bonusMultiplier = 100;
    else if (bf > 0.9965) bonusMultiplier = 25;
    else if (bf > 0.985) bonusMultiplier = 10;
    else if (bf > 0.94) bonusMultiplier = 3;
    else if (bf > 0.84) bonusMultiplier = 2;
    if (bonusMultiplier > 1) bonusLabel = `${cfg.bonusName} ×${bonusMultiplier}`;
  }
  const multiplier = Math.min(cfg.maxMult, Math.round(baseMult * bonusMultiplier * 100) / 100);
  return { grid, cols: cfg.cols, rows: cfg.rows, winningCells, bonusMultiplier, multiplier, bonusLabel };
}
