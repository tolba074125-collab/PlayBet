import type { FairnessLog, GameKey, PublicUser } from '../types';
import {
  CHEST_MULTS,
  COIN_STACK_MULTS,
  computeBalloonPop,
  computeBatch2SlotSpin,
  computeBowlingRoll,
  computeChestLevel,
  computeCoinStackDrop,
  computeColorWheel,
  computeCyberLock,
  computeDartThrow,
  computeGoldMineCrashStep,
  computeHorseRace,
  computeLadderFailRung,
  computeLuckySeven,
  computeMeteorRow,
  computeRoyalFlip,
  computeWheelOfGold,
  GOLD_MINE_MULTS,
  HORSE_NAMES,
  ladderMultAtRung,
  METEOR_MULTS,
  type Batch2SlotId,
  type FlipPick,
  type LadderRisk,
  type PrismColor,
  type TripleDiceBet,
} from './batch2Engines';
import { roundMoney } from './engines';
import { generateServerSeed, randomBytesHex, sha256 } from './fairCrypto';
import { ApiError, rememberFairnessLog, type CasinoActionOutcome } from './gameRuntime';

interface BaseRound {
  id: string;
  userId: string;
  betAmount: number;
  step: number;
  multiplier: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

const activeGoldMine = new Map<string, BaseRound & { crashStep: number }>();
const activeChests = new Map<string, BaseRound>();
const activeLadder = new Map<string, BaseRound & { risk: LadderRisk; failRung: number }>();
const activeMeteor = new Map<string, BaseRound>();
const activeCoinStack = new Map<string, BaseRound>();

function validateBet(raw: unknown, user: PublicUser, min = 5, max = 10000): number {
  const amount = roundMoney(Number(raw));
  if (!Number.isFinite(amount) || amount < min || amount > max) {
    throw new ApiError(`Bet must be between ${min} and ${max.toLocaleString()} EGP.`);
  }
  if (amount > user.balanceEgp) {
    throw new ApiError('Insufficient balance. Tap + to deposit via Vodafone Cash.');
  }
  return amount;
}

function logRound(
  userId: string,
  game: GameKey,
  betAmount: number,
  payoutAmount: number,
  multiplier: number,
  won: boolean,
  serverSeedHash: string,
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  summary: string
): FairnessLog {
  const log: FairnessLog = {
    id: `fl_${randomBytesHex(5)}`,
    userId,
    game,
    betAmount,
    payoutAmount,
    multiplier,
    won,
    serverSeedHash,
    serverSeed,
    clientSeed,
    nonce,
    winRatePct: 0,
    resultSummary: summary,
    createdAt: new Date().toISOString(),
  };
  rememberFairnessLog(log);
  return log;
}

function startMeta(user: PublicUser, nextNonce: () => number) {
  const serverSeed = generateServerSeed();
  return {
    id: `r2_${randomBytesHex(5)}`,
    serverSeed,
    serverSeedHash: sha256(serverSeed),
    clientSeed: `pb-${user.playerId}`,
    nonce: nextNonce(),
  };
}

export function executeBatch2GameEndpoint(
  path: string,
  method: string,
  body: Record<string, unknown>,
  user: PublicUser,
  nextNonce: () => number
): CasinoActionOutcome | null {
  if (method !== 'POST') return null;

  // 1. Sky Balloon Pop
  if (path === '/api/games/balloonpop/pop') {
    const amount = validateBet(body.betAmount, user);
    const chosen = Number(body.chosen ?? 0);
    const m = startMeta(user, nextNonce);
    const res = computeBalloonPop(m.serverSeed, m.clientSeed, m.nonce, chosen);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'balloonpop', amount, payout, res.multiplier, res.multiplier >= 1, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `Balloon #${res.chosen + 1} → ${res.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 2. Gold Rush Mine
  if (path === '/api/games/goldmine/start') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    const crashStep = computeGoldMineCrashStep(m.serverSeed, m.clientSeed, m.nonce);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    activeGoldMine.set(m.id, { ...m, userId: user.id, betAmount: amount, step: 0, multiplier: 1, crashStep });
    return { nextBalanceEgp: user.balanceEgp, payload: { roundId: m.id, serverSeedHash: m.serverSeedHash, user } };
  }
  if (path === '/api/games/goldmine/dig') {
    const r = activeGoldMine.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id) throw new ApiError('No active dig round.');
    const nextStep = r.step + 1;
    if (nextStep === r.crashStep) {
      activeGoldMine.delete(r.id);
      const log = logRound(user.id, 'goldmine', r.betAmount, 0, 0, false, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Cave-in at depth ${nextStep}`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'collapsed', step: nextStep, fairness: log, user } };
    }
    r.step = nextStep;
    r.multiplier = GOLD_MINE_MULTS[Math.min(GOLD_MINE_MULTS.length - 1, nextStep - 1)];
    if (nextStep >= GOLD_MINE_MULTS.length) {
      activeGoldMine.delete(r.id);
      const payout = roundMoney(r.betAmount * r.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = logRound(user.id, 'goldmine', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Motherlode! ${r.multiplier}×`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'cashed_out', step: r.step, multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
    }
    return { nextBalanceEgp: user.balanceEgp, payload: { status: 'safe', step: r.step, multiplier: r.multiplier, user } };
  }
  if (path === '/api/games/goldmine/cashout') {
    const r = activeGoldMine.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id || r.step === 0) throw new ApiError('Nothing to cash out.');
    activeGoldMine.delete(r.id);
    const payout = roundMoney(r.betAmount * r.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = logRound(user.id, 'goldmine', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Dug depth ${r.step} → ${r.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
  }

  // 3. Pirate Treasure Chests
  if (path === '/api/games/treasurechest/start') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    activeChests.set(m.id, { ...m, userId: user.id, betAmount: amount, step: 0, multiplier: 1 });
    return { nextBalanceEgp: user.balanceEgp, payload: { roundId: m.id, user } };
  }
  if (path === '/api/games/treasurechest/open') {
    const r = activeChests.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id) throw new ApiError('No active chest run.');
    const pick = Math.max(0, Math.min(2, Number(body.pick ?? 0)));
    const res = computeChestLevel(r.serverSeed, r.clientSeed, r.nonce, r.step, pick);
    if (res.hit) {
      activeChests.delete(r.id);
      const log = logRound(user.id, 'treasurechest', r.betAmount, 0, 0, false, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Mimic trap at depth ${r.step + 1}`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'bomb', bombIndex: res.bombIndex, pick, level: r.step, fairness: log, user } };
    }
    r.step += 1;
    r.multiplier = res.multiplier;
    if (r.step >= CHEST_MULTS.length) {
      activeChests.delete(r.id);
      const payout = roundMoney(r.betAmount * r.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = logRound(user.id, 'treasurechest', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Cleared cove → ${r.multiplier}×`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'cashed_out', bombIndex: res.bombIndex, bonusMult: res.bonusMult, pick, level: r.step, multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
    }
    return { nextBalanceEgp: user.balanceEgp, payload: { status: 'safe', bombIndex: res.bombIndex, bonusMult: res.bonusMult, pick, level: r.step, multiplier: r.multiplier, user } };
  }
  if (path === '/api/games/treasurechest/cashout') {
    const r = activeChests.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id || r.step === 0) throw new ApiError('Open a chest first.');
    activeChests.delete(r.id);
    const payout = roundMoney(r.betAmount * r.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = logRound(user.id, 'treasurechest', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Looted ${r.step} chests → ${r.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
  }

  // 4. Orbit Ladder
  if (path === '/api/games/rocketladder/start') {
    const amount = validateBet(body.betAmount, user);
    const riskRaw = String(body.risk || 'turbo');
    const risk: LadderRisk = riskRaw === 'standard' || riskRaw === 'extreme' ? riskRaw : 'turbo';
    const m = startMeta(user, nextNonce);
    const failRung = computeLadderFailRung(m.serverSeed, m.clientSeed, m.nonce, risk);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    activeLadder.set(m.id, { ...m, userId: user.id, betAmount: amount, step: 0, multiplier: 1, risk, failRung });
    return { nextBalanceEgp: user.balanceEgp, payload: { roundId: m.id, user } };
  }
  if (path === '/api/games/rocketladder/climb') {
    const r = activeLadder.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id) throw new ApiError('No active climb.');
    const next = r.step + 1;
    if (next === r.failRung) {
      activeLadder.delete(r.id);
      const log = logRound(user.id, 'rocketladder', r.betAmount, 0, 0, false, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Thruster fail at rung ${next}`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'failed', rung: next, fairness: log, user } };
    }
    r.step = next;
    r.multiplier = ladderMultAtRung(r.risk, next);
    if (next >= 10) {
      activeLadder.delete(r.id);
      const payout = roundMoney(r.betAmount * r.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = logRound(user.id, 'rocketladder', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Orbit reached! ${r.multiplier}×`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'cashed_out', rung: next, multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
    }
    return { nextBalanceEgp: user.balanceEgp, payload: { status: 'safe', rung: next, multiplier: r.multiplier, user } };
  }
  if (path === '/api/games/rocketladder/cashout') {
    const r = activeLadder.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id || r.step === 0) throw new ApiError('Climb at least 1 rung.');
    activeLadder.delete(r.id);
    const payout = roundMoney(r.betAmount * r.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = logRound(user.id, 'rocketladder', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Exited rung ${r.step} → ${r.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
  }

  // 5. Royal Wheel X
  if (path === '/api/games/wheelofgold/spin') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    const res = computeWheelOfGold(m.serverSeed, m.clientSeed, m.nonce);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'wheelofgold', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `${res.outerMult}× × ${res.innerMult}× = ${res.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 6. Bullseye Darts
  if (path === '/api/games/darts/throw') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    const res = computeDartThrow(m.serverSeed, m.clientSeed, m.nonce);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'darts', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `${res.zone} → ${res.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 7. Neon Bowling
  if (path === '/api/games/bowling/roll') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    const res = computeBowlingRoll(m.serverSeed, m.clientSeed, m.nonce);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'bowling', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `${res.label} → ${res.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 8. Derby Sprint
  if (path === '/api/games/horserace/race') {
    const amount = validateBet(body.betAmount, user);
    const pick = Number(body.pick ?? 0);
    const m = startMeta(user, nextNonce);
    const res = computeHorseRace(m.serverSeed, m.clientSeed, m.nonce, pick);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'horserace', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `Winner: ${HORSE_NAMES[res.winner]} (Pick: ${HORSE_NAMES[res.chosen]})`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 9. Prism Spin
  if (path === '/api/games/colorwheel/spin') {
    const amount = validateBet(body.betAmount, user);
    const raw = String(body.pick || 'teal');
    const pick: PrismColor = raw === 'violet' || raw === 'amber' || raw === 'gold' ? raw : 'teal';
    const m = startMeta(user, nextNonce);
    const res = computeColorWheel(m.serverSeed, m.clientSeed, m.nonce, pick);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'colorwheel', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `Landed ${res.landed.toUpperCase()} (Pick ${pick.toUpperCase()})`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 10. Cyber Lock
  if (path === '/api/games/numberguess/crack') {
    const amount = validateBet(body.betAmount, user);
    const digitsRaw = Number(body.digits ?? 1);
    const digits: 1 | 2 | 3 = digitsRaw === 3 ? 3 : digitsRaw === 2 ? 2 : 1;
    const guess = Number(body.guess ?? 0);
    const m = startMeta(user, nextNonce);
    const res = computeCyberLock(m.serverSeed, m.clientSeed, m.nonce, digits, guess);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'numberguess', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `PIN ${res.target} vs ${res.guess}`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 11. Royal Flip
  if (path === '/api/games/flipcard/flip') {
    const amount = validateBet(body.betAmount, user);
    const raw = String(body.pick || 'red');
    const pick: FlipPick = raw === 'black' || raw === 'joker' ? raw : 'red';
    const m = startMeta(user, nextNonce);
    const res = computeRoyalFlip(m.serverSeed, m.clientSeed, m.nonce, pick);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'flipcard', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `Card ${res.outcome.toUpperCase()} (Pick ${pick.toUpperCase()})`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 12. Triple Crystal Dice
  if (path === '/api/games/luckyseven/roll') {
    const amount = validateBet(body.betAmount, user);
    const raw = String(body.betType || 'over');
    const betType: TripleDiceBet = raw === 'under' || raw === 'middle' || raw === 'triple' ? raw : 'over';
    const m = startMeta(user, nextNonce);
    const res = computeLuckySeven(m.serverSeed, m.clientSeed, m.nonce, betType);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = logRound(user.id, 'luckyseven', amount, payout, res.multiplier, res.won, m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce, `${res.dice.join('-')} (Sum ${res.sum})`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, payoutAmount: payout, fairness: log, user } };
  }

  // 13. Meteor Drop
  if (path === '/api/games/spacecrash/start') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    activeMeteor.set(m.id, { ...m, userId: user.id, betAmount: amount, step: 0, multiplier: 1 });
    return { nextBalanceEgp: user.balanceEgp, payload: { roundId: m.id, user } };
  }
  if (path === '/api/games/spacecrash/dodge') {
    const r = activeMeteor.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id) throw new ApiError('No active meteor run.');
    const lane = Math.max(0, Math.min(3, Number(body.lane ?? 0)));
    const res = computeMeteorRow(r.serverSeed, r.clientSeed, r.nonce, r.step, lane);
    if (res.hit) {
      activeMeteor.delete(r.id);
      const log = logRound(user.id, 'spacecrash', r.betAmount, 0, 0, false, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Hit meteor row ${r.step + 1}`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'hit', ...res, fairness: log, user } };
    }
    r.step += 1;
    r.multiplier = res.multiplier;
    if (r.step >= METEOR_MULTS.length) {
      activeMeteor.delete(r.id);
      const payout = roundMoney(r.betAmount * r.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = logRound(user.id, 'spacecrash', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Survived all 8 waves → ${r.multiplier}×`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'cashed_out', ...res, row: r.step, payoutAmount: payout, fairness: log, user } };
    }
    return { nextBalanceEgp: user.balanceEgp, payload: { status: 'safe', ...res, row: r.step, user } };
  }
  if (path === '/api/games/spacecrash/cashout') {
    const r = activeMeteor.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id || r.step === 0) throw new ApiError('Dodge a wave first.');
    activeMeteor.delete(r.id);
    const payout = roundMoney(r.betAmount * r.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = logRound(user.id, 'spacecrash', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Escaped wave ${r.step} → ${r.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
  }

  // 14. Golden Coin Stack
  if (path === '/api/games/coincascade/start') {
    const amount = validateBet(body.betAmount, user);
    const m = startMeta(user, nextNonce);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    activeCoinStack.set(m.id, { ...m, userId: user.id, betAmount: amount, step: 0, multiplier: 1 });
    return { nextBalanceEgp: user.balanceEgp, payload: { roundId: m.id, user } };
  }
  if (path === '/api/games/coincascade/drop') {
    const r = activeCoinStack.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id) throw new ApiError('No active stack.');
    const res = computeCoinStackDrop(r.serverSeed, r.clientSeed, r.nonce, r.step);
    if (res.toppled) {
      activeCoinStack.delete(r.id);
      const log = logRound(user.id, 'coincascade', r.betAmount, 0, 0, false, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Toppled at coin ${r.step + 1}`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'toppled', ...res, fairness: log, user } };
    }
    r.step += 1;
    r.multiplier = res.multiplier;
    if (r.step >= COIN_STACK_MULTS.length) {
      activeCoinStack.delete(r.id);
      const payout = roundMoney(r.betAmount * r.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = logRound(user.id, 'coincascade', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Perfect tower! ${r.multiplier}×`);
      return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { status: 'cashed_out', ...res, level: r.step, payoutAmount: payout, fairness: log, user } };
    }
    return { nextBalanceEgp: user.balanceEgp, payload: { status: 'stacked', ...res, level: r.step, user } };
  }
  if (path === '/api/games/coincascade/cashout') {
    const r = activeCoinStack.get(String(body.roundId || ''));
    if (!r || r.userId !== user.id || r.step === 0) throw new ApiError('Stack a coin first.');
    activeCoinStack.delete(r.id);
    const payout = roundMoney(r.betAmount * r.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = logRound(user.id, 'coincascade', r.betAmount, payout, r.multiplier, true, r.serverSeedHash, r.serverSeed, r.clientSeed, r.nonce, `Stacked ${r.step} coins → ${r.multiplier}×`);
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { multiplier: r.multiplier, payoutAmount: payout, fairness: log, user } };
  }

  // 15–20. Six New Luxury Themed Slots
  if (path === '/api/games/b2-slot/spin') {
    const isBuyBonus = Boolean(body.isBuyBonus);
    const baseBet = validateBet(body.betAmount, user);
    const cost = isBuyBonus ? roundMoney(baseBet * 100) : baseBet;
    if (user.balanceEgp < cost) {
      throw new Error(isBuyBonus ? `Insufficient balance for Buy Bonus (${cost.toLocaleString()} EGP needed)` : 'Insufficient balance');
    }
    const raw = String(body.slotId || 'crystalrush');
    const valid: Batch2SlotId[] = ['crystalrush', 'wolfhowl', 'pirateslot', 'aztecgold', 'cyberneon', 'spartans'];
    const slotId: Batch2SlotId = valid.includes(raw as Batch2SlotId) ? (raw as Batch2SlotId) : 'crystalrush';
    const m = startMeta(user, nextNonce);
    const res = computeBatch2SlotSpin(m.serverSeed, m.clientSeed, m.nonce, slotId, isBuyBonus);
    const payout = roundMoney(baseBet * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - cost + payout);
    const log = logRound(
      user.id, slotId, cost, payout, res.multiplier, res.multiplier >= 1,
      m.serverSeedHash, m.serverSeed, m.clientSeed, m.nonce,
      `${slotId.toUpperCase()}${isBuyBonus ? ' [BUY BONUS]' : ''} → ${res.multiplier}×${res.bonusLabel ? ` (${res.bonusLabel})` : ''}`
    );
    return { nextBalanceEgp: user.balanceEgp, settledFairness: log, payload: { ...res, slotId, isBuyBonus, cost, payoutAmount: payout, fairness: log, user } };
  }

  return null;
}
