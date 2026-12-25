import crypto from 'crypto';

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hmacSha256(serverSeed: string, message: string): string {
  return crypto.createHmac('sha256', serverSeed).update(message).digest('hex');
}

export function generateServerSeed(): string {
  return crypto.randomBytes(24).toString('hex');
}

/**
 * Produces a deterministic uniform float in [0, 1) from (serverSeed, clientSeed, nonce, cursor).
 */
export function fairFloat(serverSeed: string, clientSeed: string, nonce: number, cursor = 0): number {
  const hash = hmacSha256(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
  // Use first 13 hex chars (52 bits) for IEEE 754 precision
  const intVal = parseInt(hash.slice(0, 13), 16);
  const maxVal = 0x10000000000000; // 2^52
  return intVal / maxVal;
}

/**
 * Crash (Aviator Style) 60/40 Engine:
 * Default winRatePct = 40 -> 60% of rounds crash strictly before 2.00x (1.00x to 1.99x),
 * 40% climb >= 2.00x with a natural heavy-tail distribution capped at 50.00x.
 */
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
    // House-favored zone (default 60%): crash between 1.00x and 1.98x
    // Mild curve so rounds still feel lively (some at 1.02x, some near 1.85x)
    const raw = 1.0 + Math.pow(rTail, 1.35) * 0.98;
    return Math.max(1.0, Math.min(1.99, Math.floor(raw * 100) / 100));
  }

  // Player-win zone (default 40%): >= 2.00x up to 50.00x
  const raw = 2.0 / Math.max(0.04, 1 - rTail * 0.96);
  return Math.min(50.0, Math.floor(raw * 100) / 100);
}

/**
 * Calculate live Crash multiplier given elapsed ms since takeoff.
 * Smooth exponential climb: 1.00x at t=0, ~2.00x at ~5.5s, ~5.00x at ~12.8s.
 */
export function crashMultiplierAtElapsed(elapsedMs: number): number {
  const t = Math.max(0, elapsedMs) / 1000;
  const m = Math.exp(0.125 * t);
  return Math.floor(Math.max(1.0, m) * 100) / 100;
}

/**
 * Generates deterministic mine indices for a 5x5 grid (0..24) using Fisher-Yates shuffle.
 */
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

/**
 * Computes Mines cashout multiplier scaled to the configured fair edge.
 * Default winRatePct = 40 gives an arcade RTP edge matching the 60/40 model.
 */
export function computeMinesMultiplier(mineCount: number, safeRevealed: number, winRatePct: number): number {
  if (safeRevealed <= 0) return 1.0;
  const total = 25;
  let prob = 1.0;
  for (let i = 0; i < safeRevealed; i++) {
    prob *= (total - mineCount - i) / (total - i);
  }
  // At default winRatePct=40, scale edge factor cleanly (0.94 house edge on combinatorial odds)
  // so every tile reveal meaningfully boosts payout while respecting fair risk/reward.
  const edgeFactor = Math.min(0.98, Math.max(0.75, 0.72 + (winRatePct / 100) * 0.52));
  const mult = edgeFactor / Math.max(prob, 0.0001);
  return Math.min(250, Math.max(1.01, Math.floor(mult * 100) / 100));
}

/**
 * Computes Dice Over/Under roll in [0.00, 99.99].
 * Calibrated payout for default 40% win chance = 2.40x (96% implied relative to 40% -> house edge clearly displayed).
 */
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
  // Base multiplier curve calibrated so 40% chance pays 2.40x when winRatePct = 40
  const edgeScalar = Math.min(0.99, Math.max(0.6, (winRatePct / 40) * 0.96));
  const multiplier = Math.max(1.05, Math.min(18.0, Math.floor(((100 * edgeScalar) / rawWinChance) * 100) / 100));

  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const roll = Math.floor(f * 10000) / 100; // 0.00 .. 99.99
  const won = direction === 'over' ? roll > clampedTarget : roll < clampedTarget;

  return { roll, won, multiplier, winChance: rawWinChance };
}

/**
 * Lucky Wheel (10 segments: 4 Emerald Win, 6 Slate House at 40% default)
 * and Coin Flip (strictly calibrated to winRatePct).
 */
export function computeWheelOrFlip(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  winRatePct: number,
  mode: 'wheel' | 'coin',
  choice: 'heads' | 'tails' = 'heads'
): { won: boolean; multiplier: number; segmentIndex: number; coinOutcome: 'heads' | 'tails'; rollPct: number } {
  const p = Math.min(Math.max(winRatePct, 5), 90) / 100;
  const f = fairFloat(serverSeed, clientSeed, nonce, 0);
  const f2 = fairFloat(serverSeed, clientSeed, nonce, 1);
  const won = f < p;
  const multiplier = mode === 'wheel' ? 2.4 : 2.4;

  // Wheel has 10 segments; winning segments are indices [0, 2, 5, 7]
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
