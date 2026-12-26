import type { FairnessLog, GameKey, PublicUser } from '../types';
import {
  CHICKEN_LANES,
  chickenMultiplierAtLane,
  computeBarsRound,
  computeCaseOpen,
  computeCasinoWar,
  computeChickenCrashLane,
  computeCoinFlipStreakStep,
  computeDiamondsDraw,
  computeDragonTiger,
  computeMegaWheelSpin,
  computePenaltyKick,
  computePumpPopStep,
  computeRpsRound,
  computeShellCups,
  computeSicBo,
  computeSlideRound,
  computeThemedSlotSpin,
  computeThreeCardPoker,
  PENALTY_MULTS,
  PUMP_MAX_STEPS,
  pumpMultiplierAtStep,
  roundMoney,
  type BarsRisk,
  type CaseTier,
  type ChickenRisk,
  type PumpRisk,
  type RpsChoice,
  type SicBoBetType,
  type ThemedSlotId,
} from './engines';
import { generateServerSeed, randomBytesHex, sha256 } from './fairCrypto';
import { ApiError, rememberFairnessLog, type CasinoActionOutcome } from './gameRuntime';

interface ActivePumpRound {
  id: string;
  userId: string;
  betAmount: number;
  risk: PumpRisk;
  step: number;
  popStep: number;
  multiplier: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

interface ActiveChickenRound {
  id: string;
  userId: string;
  betAmount: number;
  risk: ChickenRisk;
  lane: number;
  crashLane: number;
  multiplier: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

interface ActiveCoinFlipRound {
  id: string;
  userId: string;
  betAmount: number;
  step: number;
  multiplier: number;
  history: Array<{ choice: 'heads' | 'tails'; outcome: 'heads' | 'tails'; won: boolean }>;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

interface ActivePenaltyRound {
  id: string;
  userId: string;
  betAmount: number;
  step: number;
  multiplier: number;
  history: Array<{ zone: number; keeperZone: number; scored: boolean }>;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

const activePump = new Map<string, ActivePumpRound>();
const activeChicken = new Map<string, ActiveChickenRound>();
const activeCoinFlip = new Map<string, ActiveCoinFlipRound>();
const activePenalty = new Map<string, ActivePenaltyRound>();

function validateQuickBet(raw: unknown, user: PublicUser, min = 5, max = 10000): number {
  const amount = roundMoney(Number(raw));
  if (!Number.isFinite(amount) || amount < min || amount > max) {
    throw new ApiError(`Bet must be between ${min} and ${max.toLocaleString()} EGP.`);
  }
  if (amount > user.balanceEgp) {
    throw new ApiError('Insufficient wallet balance. Tap + to deposit via Vodafone Cash.');
  }
  return amount;
}

function makeLog(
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
  resultSummary: string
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
    resultSummary,
    createdAt: new Date().toISOString(),
  };
  rememberFairnessLog(log);
  return log;
}

export function executeNewGameEndpoint(
  path: string,
  method: string,
  body: Record<string, unknown>,
  user: PublicUser,
  nextNonce: () => number
): CasinoActionOutcome | null {
  if (method !== 'POST') return null;

  // ---------------- 16. Pump Balloon ----------------
  if (path === '/api/games/pump/start') {
    const amount = validateQuickBet(body.betAmount, user);
    const risk: PumpRisk =
      body.risk === 'low' || body.risk === 'medium' || body.risk === 'expert' ? body.risk : 'high';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const popStep = computePumpPopStep(serverSeed, clientSeed, nonce, risk);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActivePumpRound = {
      id: `pm_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      risk,
      step: 0,
      popStep,
      multiplier: 1,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
    };
    activePump.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        risk,
        maxSteps: PUMP_MAX_STEPS,
        nextMultiplier: pumpMultiplierAtStep(risk, 1),
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/pump/inflate') {
    const round = activePump.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id) throw new ApiError('No active Pump round.', 404);
    const nextStep = round.step + 1;
    if (nextStep >= round.popStep) {
      activePump.delete(round.id);
      const log = makeLog(
        user.id, 'pump', round.betAmount, 0, 0, false,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Popped at pump #${nextStep} (${round.risk})`
      );
      return {
        settledFairness: log,
        payload: { status: 'popped', step: nextStep, fairness: log, user },
      };
    }
    round.step = nextStep;
    round.multiplier = pumpMultiplierAtStep(round.risk, nextStep);
    if (nextStep >= PUMP_MAX_STEPS) {
      activePump.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = makeLog(
        user.id, 'pump', round.betAmount, payout, round.multiplier, true,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Max pump ${PUMP_MAX_STEPS} @ ${round.multiplier}x`
      );
      return {
        nextBalanceEgp: user.balanceEgp,
        settledFairness: log,
        payload: { status: 'cashed_out', step: nextStep, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
      };
    }
    return {
      payload: {
        status: 'active',
        step: nextStep,
        multiplier: round.multiplier,
        nextMultiplier: pumpMultiplierAtStep(round.risk, nextStep + 1),
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
      },
    };
  }

  if (path === '/api/games/pump/cashout') {
    const round = activePump.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.step === 0) throw new ApiError('Pump at least once first.');
    activePump.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = makeLog(
      user.id, 'pump', round.betAmount, payout, round.multiplier, true,
      round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
      `Cashed out at pump #${round.step} @ ${round.multiplier}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', step: round.step, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 17. Vault Cases ----------------
  if (path === '/api/games/cases/open') {
    const amount = validateQuickBet(body.betAmount, user);
    const tier: CaseTier =
      body.tier === 'easy' || body.tier === 'hard' || body.tier === 'expert' ? body.tier : 'medium';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeCaseOpen(serverSeed, clientSeed, nonce, tier);
    const payout = roundMoney(amount * res.prize.mult);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'cases', amount, payout, res.prize.mult, res.prize.mult >= 1,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${tier.toUpperCase()} case → ${res.prize.label} (${res.prize.mult}x)`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 18. Gold Bars ----------------
  if (path === '/api/games/bars/play') {
    const amount = validateQuickBet(body.betAmount, user);
    const risk: BarsRisk =
      body.risk === 'easy' || body.risk === 'hard' || body.risk === 'expert' ? body.risk : 'medium';
    const picks = Array.isArray(body.picks) ? body.picks.map((p) => Math.round(Number(p))) : [];
    if (picks.length < 1 || picks.length > 5) throw new ApiError('Pick between 1 and 5 vault tiles.');
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeBarsRound(serverSeed, clientSeed, nonce, risk, picks);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'bars', amount, payout, res.multiplier, res.multiplier >= 1,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `Bars (${risk}, ${picks.length} picks) → ${res.multiplier}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 19. Diamonds 5 ----------------
  if (path === '/api/games/diamonds/play') {
    const amount = validateQuickBet(body.betAmount, user);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeDiamondsDraw(serverSeed, clientSeed, nonce);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'diamonds', amount, payout, res.multiplier, res.multiplier >= 1,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${res.handName} (${res.multiplier}x)`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 20. Chicken Road ----------------
  if (path === '/api/games/chicken/start') {
    const amount = validateQuickBet(body.betAmount, user);
    const risk: ChickenRisk =
      body.risk === 'easy' || body.risk === 'hard' || body.risk === 'daredevil' ? body.risk : 'medium';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const crashLane = computeChickenCrashLane(serverSeed, clientSeed, nonce, risk);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActiveChickenRound = {
      id: `ch_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      risk,
      lane: 0,
      crashLane,
      multiplier: 1,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
    };
    activeChicken.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        risk,
        lanes: CHICKEN_LANES,
        ladder: Array.from({ length: CHICKEN_LANES }, (_, i) => chickenMultiplierAtLane(risk, i + 1)),
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/chicken/step') {
    const round = activeChicken.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id) throw new ApiError('No active Chicken Road run.', 404);
    const nextLane = round.lane + 1;
    if (nextLane >= round.crashLane) {
      activeChicken.delete(round.id);
      const log = makeLog(
        user.id, 'chicken', round.betAmount, 0, 0, false,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Hit on lane ${nextLane} (${round.risk})`
      );
      return {
        settledFairness: log,
        payload: { status: 'hit', lane: nextLane, crashLane: round.crashLane, fairness: log, user },
      };
    }
    round.lane = nextLane;
    round.multiplier = chickenMultiplierAtLane(round.risk, nextLane);
    if (nextLane >= CHICKEN_LANES) {
      activeChicken.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = makeLog(
        user.id, 'chicken', round.betAmount, payout, round.multiplier, true,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Crossed all ${CHICKEN_LANES} lanes @ ${round.multiplier}x`
      );
      return {
        nextBalanceEgp: user.balanceEgp,
        settledFairness: log,
        payload: { status: 'cashed_out', lane: nextLane, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
      };
    }
    return {
      payload: {
        status: 'active',
        lane: nextLane,
        multiplier: round.multiplier,
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
      },
    };
  }

  if (path === '/api/games/chicken/cashout') {
    const round = activeChicken.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.lane === 0) throw new ApiError('Cross at least 1 lane first.');
    activeChicken.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = makeLog(
      user.id, 'chicken', round.betAmount, payout, round.multiplier, true,
      round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
      `Cashed at lane ${round.lane} @ ${round.multiplier}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', lane: round.lane, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 21. Slide ----------------
  if (path === '/api/games/slide/play') {
    const amount = validateQuickBet(body.betAmount, user);
    const target = Number(body.targetMultiplier ?? 2);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeSlideRound(serverSeed, clientSeed, nonce, target);
    const payout = res.won ? roundMoney(amount * res.target) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'slide', amount, payout, res.won ? res.target : 0, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `Slid ${res.resultMultiplier.toFixed(2)}x vs ${res.target.toFixed(2)}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 22. Mega Wheel 54 ----------------
  if (path === '/api/games/megawheel/spin') {
    const amount = validateQuickBet(body.betAmount, user);
    const picked = [1, 2, 5, 10, 20, 40].includes(Number(body.pickedValue)) ? Number(body.pickedValue) : 2;
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeMegaWheelSpin(serverSeed, clientSeed, nonce, picked);
    const payout = res.won ? roundMoney(amount * res.multiplier) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'jackpotwheel', amount, payout, res.multiplier, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `Landed ${res.landedValue}x (picked ${picked}x)`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 23. Turbo Coin Flip (Streak) ----------------
  if (path === '/api/games/coinflip/start') {
    const amount = validateQuickBet(body.betAmount, user);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActiveCoinFlipRound = {
      id: `cf_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      step: 0,
      multiplier: 1,
      history: [],
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
    };
    activeCoinFlip.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: { roundId: round.id, serverSeedHash, user },
    };
  }

  if (path === '/api/games/coinflip/flip') {
    const round = activeCoinFlip.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id) throw new ApiError('No active Coin Flip streak.', 404);
    const choice: 'heads' | 'tails' = body.choice === 'tails' ? 'tails' : 'heads';
    const res = computeCoinFlipStreakStep(round.serverSeed, round.clientSeed, round.nonce, round.step, choice);
    round.history.push({ choice, outcome: res.outcome, won: res.won });
    if (!res.won) {
      activeCoinFlip.delete(round.id);
      const log = makeLog(
        user.id, 'coinflip', round.betAmount, 0, 0, false,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Lost flip #${round.step + 1} (${res.outcome})`
      );
      return {
        settledFairness: log,
        payload: { status: 'lost', outcome: res.outcome, history: round.history, fairness: log, user },
      };
    }
    round.step += 1;
    round.multiplier = res.multiplier;
    return {
      payload: {
        status: 'active',
        outcome: res.outcome,
        step: round.step,
        multiplier: round.multiplier,
        nextMultiplier: Math.min(1000, Math.floor(Math.pow(1.96, round.step + 1) * 100) / 100),
        history: round.history,
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
      },
    };
  }

  if (path === '/api/games/coinflip/cashout') {
    const round = activeCoinFlip.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.step === 0) throw new ApiError('Win at least 1 flip first.');
    activeCoinFlip.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = makeLog(
      user.id, 'coinflip', round.betAmount, payout, round.multiplier, true,
      round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
      `Cashed ${round.step}-flip streak @ ${round.multiplier}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 24. Shell Cups ----------------
  if (path === '/api/games/cups/play') {
    const amount = validateQuickBet(body.betAmount, user);
    const picked = Math.min(2, Math.max(0, Math.round(Number(body.cup ?? 0))));
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeShellCups(serverSeed, clientSeed, nonce, picked);
    const payout = res.won ? roundMoney(amount * res.multiplier) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'cups', amount, payout, res.multiplier, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `Cup #${picked + 1} vs Pearl #${res.winningCup + 1}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, pickedCup: picked, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 25. Penalty Shootout ----------------
  if (path === '/api/games/penalty/start') {
    const amount = validateQuickBet(body.betAmount, user);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActivePenaltyRound = {
      id: `pn_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      step: 0,
      multiplier: 1,
      history: [],
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
    };
    activePenalty.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: { roundId: round.id, mults: PENALTY_MULTS, serverSeedHash, user },
    };
  }

  if (path === '/api/games/penalty/kick') {
    const round = activePenalty.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id) throw new ApiError('No active shootout.', 404);
    const zone = Math.min(4, Math.max(0, Math.round(Number(body.zone ?? 0))));
    const res = computePenaltyKick(round.serverSeed, round.clientSeed, round.nonce, round.step, zone);
    round.history.push({ zone, keeperZone: res.keeperZone, scored: res.scored });
    if (!res.scored) {
      activePenalty.delete(round.id);
      const log = makeLog(
        user.id, 'penalty', round.betAmount, 0, 0, false,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Saved on kick #${round.step + 1}`
      );
      return {
        settledFairness: log,
        payload: { status: 'saved', keeperZone: res.keeperZone, history: round.history, fairness: log, user },
      };
    }
    round.step += 1;
    round.multiplier = res.multiplier;
    if (round.step >= PENALTY_MULTS.length) {
      activePenalty.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log = makeLog(
        user.id, 'penalty', round.betAmount, payout, round.multiplier, true,
        round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
        `Scored 5/5 penalties @ ${round.multiplier}x`
      );
      return {
        nextBalanceEgp: user.balanceEgp,
        settledFairness: log,
        payload: { status: 'cashed_out', keeperZone: res.keeperZone, step: round.step, multiplier: round.multiplier, payoutAmount: payout, history: round.history, fairness: log, user },
      };
    }
    return {
      payload: {
        status: 'active',
        keeperZone: res.keeperZone,
        step: round.step,
        multiplier: round.multiplier,
        history: round.history,
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
      },
    };
  }

  if (path === '/api/games/penalty/cashout') {
    const round = activePenalty.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.step === 0) throw new ApiError('Score at least 1 goal first.');
    activePenalty.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log = makeLog(
      user.id, 'penalty', round.betAmount, payout, round.multiplier, true,
      round.serverSeedHash, round.serverSeed, round.clientSeed, round.nonce,
      `Cashed ${round.step} goals @ ${round.multiplier}x`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 26. Rock Paper Scissors ----------------
  if (path === '/api/games/rps/play') {
    const amount = validateQuickBet(body.betAmount, user);
    const choice: RpsChoice =
      body.choice === 'paper' || body.choice === 'scissors' ? body.choice : 'rock';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeRpsRound(serverSeed, clientSeed, nonce, choice);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'rockpaper', amount, payout, res.multiplier, res.outcome === 'win',
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${choice} vs ${res.houseChoice} → ${res.outcome.toUpperCase()}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, playerChoice: choice, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 27. Dragon Tiger ----------------
  if (path === '/api/games/dragontiger/deal') {
    const amount = validateQuickBet(body.betAmount, user);
    const side: 'dragon' | 'tiger' | 'tie' =
      body.side === 'tiger' || body.side === 'tie' ? body.side : 'dragon';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeDragonTiger(serverSeed, clientSeed, nonce, side);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'dragontiger', amount, payout, res.multiplier, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `D:${res.dragon.rank}${res.dragon.suit} vs T:${res.tiger.rank}${res.tiger.suit} → ${res.winner.toUpperCase()}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, betSide: side, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 28. Three Card Poker ----------------
  if (path === '/api/games/threecard/deal') {
    const amount = validateQuickBet(body.betAmount, user);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeThreeCardPoker(serverSeed, clientSeed, nonce);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'threecard', amount, payout, res.multiplier, res.outcome === 'win',
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${res.playerHand} vs ${res.dealerHand} (${res.outcome})`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 29. Casino War ----------------
  if (path === '/api/games/war/deal') {
    const amount = validateQuickBet(body.betAmount, user);
    const betTie = Boolean(body.betTie);
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeCasinoWar(serverSeed, clientSeed, nonce, betTie);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'war', amount, payout, res.multiplier, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `P:${res.playerCard.rank} vs D:${res.dealerCard.rank} → ${res.winner.toUpperCase()}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, betTie, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 30. Sic Bo ----------------
  if (path === '/api/games/sicbo/roll') {
    const amount = validateQuickBet(body.betAmount, user);
    const betType = String(body.betType || 'big') as SicBoBetType;
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeSicBo(serverSeed, clientSeed, nonce, betType);
    const payout = roundMoney(amount * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const log = makeLog(
      user.id, 'sicbo', amount, payout, res.multiplier, res.won,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${res.dice.join('-')} (Total ${res.total}) · ${betType}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, betType, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 31–35. Five Themed Slots ----------------
  if (path === '/api/games/themed-slot/spin') {
    const isBuyBonus = Boolean(body.isBuyBonus);
    const baseBet = validateQuickBet(body.betAmount, user);
    const cost = isBuyBonus ? roundMoney(baseBet * 100) : baseBet;
    if (user.balanceEgp < cost) {
      throw new Error(isBuyBonus ? `Insufficient balance for Buy Bonus (${cost.toLocaleString()} EGP needed)` : 'Insufficient balance');
    }
    const rawId = String(body.slotId || 'gemslot');
    const validIds: ThemedSlotId[] = ['gemslot', 'pharaoh', 'neonfruits', 'dragonspin', 'sweetbomb'];
    const slotId: ThemedSlotId = validIds.includes(rawId as ThemedSlotId) ? (rawId as ThemedSlotId) : 'gemslot';
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const res = computeThemedSlotSpin(serverSeed, clientSeed, nonce, slotId, isBuyBonus);
    const payout = roundMoney(baseBet * res.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - cost + payout);
    const log = makeLog(
      user.id, slotId, cost, payout, res.multiplier, res.multiplier >= 1,
      serverSeedHash, serverSeed, clientSeed, nonce,
      `${slotId.toUpperCase()}${isBuyBonus ? ' [BUY BONUS]' : ''} → ${res.multiplier}x${res.bonusLabel ? ` (${res.bonusLabel})` : ''}`
    );
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...res, slotId, isBuyBonus, cost, payoutAmount: payout, fairness: log, user },
    };
  }

  return null;
}
