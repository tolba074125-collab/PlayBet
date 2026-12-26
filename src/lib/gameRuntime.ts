import type {
  AppConfig,
  BetSlipLeg,
  FairnessLog,
  GameKey,
  PublicUser,
  SportMatch,
  SportsBetRecord,
} from '../types';
import {
  BRICKHOUSE_BUY_COSTS,
  cardRankNumber,
  computeBaccaratDeal,
  computeBrickHouseSpin,
  computeCrashPoint,
  computeDiceRoll,
  computeKenoDraw,
  computeLimboRound,
  computeMinePositions,
  computeMinesMultiplier,
  computePlinkoDrop,
  computeRouletteSpin,
  computeScratchCard,
  computeWheelOrFlip,
  crashMultiplierAtElapsed,
  createShuffledDeck,
  drawRandomCard,
  evaluatePokerHand,
  generateTowerTraps,
  handTotal,
  hiloMultipliers,
  roundMoney,
  TOWER_FLOORS,
  towerConfig,
  towerMultiplierAtFloor,
  VIDEO_POKER_PAYTABLE,
  type BrickHouseBuyMode,
  type Card,
  type KenoRisk,
  type PlinkoRisk,
  type RouletteBetInput,
  type TowerDifficulty,
} from './engines';
import {
  generateServerSeed,
  randomBytesHex,
  randomIntRange,
  sha256,
} from './fairCrypto';
import {
  getFallbackRealMatches,
  isMatchPreMatchOpen,
  leagueFileForName,
} from './sportsFeed';
import { executeNewGameEndpoint } from './newGamesRuntime';
import { executeBatch2GameEndpoint } from './batch2Runtime';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function getInitialConfig(): AppConfig {
  return {
    brandName: 'Playbet',
    brandTagline: 'Sportsbook & Instant Casino',
    accentColor: '#10B981',
    bgColor: '#0F1923',
    cardColor: '#1E2B37',
    vodafoneCashNumber: '010000000',
    vodafoneCashName: 'Playbet Treasury',
    minDepositEgp: 50,
    minWithdrawEgp: 100,
    promoBanner: {
      enabled: true,
      kicker: 'Pre-Match Football · Vodafone Cash',
      title: 'Real European Fixtures & Instant Originals',
      subtitle:
        'Back upcoming Premier League, La Liga, Serie A, Bundesliga & Ligue 1 pre-match odds or play instant arcade originals.',
      ctaLabel: 'Explore Casino',
      kickerAr: 'مباريات حقيقية قبل الانطلاق · فودافون كاش',
      titleAr: 'مباريات أوروبا الحقيقية وألعاب أصلية فورية',
      subtitleAr:
        'راهن قبل المباراة على الدوري الإنجليزي والإسباني والإيطالي والألماني والفرنسي أو العب ألعاب الكازينو الفورية.',
    },
    games: {
      crash: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
      mines: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
      dice: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
      wheel: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
    },
  };
}

export function getInitialMatches(): SportMatch[] {
  return getFallbackRealMatches();
}

let runtimeConfig: AppConfig = getInitialConfig();
let runtimeMatches: SportMatch[] = getFallbackRealMatches();
let nonceCounter = 1000;

function nextNonce(): number {
  nonceCounter += 1;
  return nonceCounter;
}

export function getRuntimeConfig(): AppConfig {
  return runtimeConfig;
}

export function getRuntimeMatches(): SportMatch[] {
  return runtimeMatches;
}

export function setRuntimeMatches(next: SportMatch[]): void {
  if (Array.isArray(next) && next.length > 0) {
    runtimeMatches = next;
  }
}

const memoryReceipts = new Map<string, string>();
const memoryFairnessByKey = new Map<string, FairnessLog>();
const memorySportsBets = new Map<string, SportsBetRecord>();

export function saveReceiptPreview(dataUrl: string): string | undefined {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  if (!dataUrl.startsWith('data:image/') || dataUrl.length > 7_500_000) return undefined;
  const filename = `rcpt_${randomBytesHex(6)}`;
  memoryReceipts.set(filename, dataUrl);
  if (memoryReceipts.size > 25) {
    const oldest = memoryReceipts.keys().next().value;
    if (oldest) memoryReceipts.delete(oldest);
  }
  return filename;
}

export function getReceiptPreview(screenshotFile: string | undefined): string | null {
  if (!screenshotFile) return null;
  if (screenshotFile.startsWith('data:image/')) return screenshotFile;
  return memoryReceipts.get(screenshotFile) || null;
}

export function rememberFairnessLog(log: FairnessLog): void {
  memoryFairnessByKey.set(`${log.userId}:${log.game}:${log.createdAt}`, log);
  if (memoryFairnessByKey.size > 200) {
    const oldest = memoryFairnessByKey.keys().next().value;
    if (oldest) memoryFairnessByKey.delete(oldest);
  }
}

export function findRememberedFairness(userId: string, game: string, createdAt: string): FairnessLog | undefined {
  return memoryFairnessByKey.get(`${userId}:${game}:${createdAt}`);
}

export function rememberSportsBet(bet: SportsBetRecord): void {
  memorySportsBets.set(bet.id, bet);
  if (memorySportsBets.size > 200) {
    const oldest = memorySportsBets.keys().next().value;
    if (oldest) memorySportsBets.delete(oldest);
  }
}

export function getRememberedSportsBet(betId: string): SportsBetRecord | undefined {
  return memorySportsBets.get(betId);
}

function isValidHexColor(str: unknown): str is string {
  return typeof str === 'string' && /^#[0-9A-Fa-f]{6}$/.test(str.trim());
}

export function applySafeConfigPatch(
  patch: Record<string, unknown>
): { config: AppConfig; changes: string[] } {
  const next: AppConfig = structuredClone(runtimeConfig);
  const changes: string[] = [];

  if (typeof patch.brandName === 'string' && patch.brandName.trim().length >= 2 && patch.brandName.trim().length <= 32) {
    next.brandName = patch.brandName.trim();
    changes.push(`Brand name set to "${next.brandName}"`);
  }
  if (typeof patch.brandTagline === 'string' && patch.brandTagline.trim().length <= 80) {
    next.brandTagline = patch.brandTagline.trim();
    changes.push('Tagline updated');
  }
  if (isValidHexColor(patch.accentColor)) {
    next.accentColor = patch.accentColor.trim();
    changes.push(`Accent color set to ${next.accentColor}`);
  }
  if (isValidHexColor(patch.bgColor)) {
    next.bgColor = patch.bgColor.trim();
    changes.push(`Background color set to ${next.bgColor}`);
  }
  if (isValidHexColor(patch.cardColor)) {
    next.cardColor = patch.cardColor.trim();
    changes.push(`Card surface color set to ${next.cardColor}`);
  }
  if (typeof patch.vodafoneCashNumber === 'string') {
    const cleaned = patch.vodafoneCashNumber.replace(/[^\d+]/g, '').slice(0, 15);
    if (cleaned.length >= 8) {
      next.vodafoneCashNumber = cleaned;
      changes.push(`Vodafone Cash number set to ${cleaned}`);
    }
  }
  if (typeof patch.vodafoneCashName === 'string' && patch.vodafoneCashName.trim().length >= 2 && patch.vodafoneCashName.trim().length <= 48) {
    next.vodafoneCashName = patch.vodafoneCashName.trim();
    changes.push(`Wallet holder name set to "${next.vodafoneCashName}"`);
  }
  if (typeof patch.minDepositEgp === 'number' && Number.isFinite(patch.minDepositEgp)) {
    next.minDepositEgp = Math.max(10, Math.min(10000, Math.round(patch.minDepositEgp)));
    changes.push(`Min deposit set to ${next.minDepositEgp} EGP`);
  }
  if (typeof patch.minWithdrawEgp === 'number' && Number.isFinite(patch.minWithdrawEgp)) {
    next.minWithdrawEgp = Math.max(10, Math.min(50000, Math.round(patch.minWithdrawEgp)));
    changes.push(`Min withdrawal set to ${next.minWithdrawEgp} EGP`);
  }

  if (patch.promoBanner && typeof patch.promoBanner === 'object') {
    const pb = patch.promoBanner as Record<string, unknown>;
    if (typeof pb.enabled === 'boolean') {
      next.promoBanner.enabled = pb.enabled;
      changes.push(`Promo banner ${pb.enabled ? 'enabled' : 'hidden'}`);
    }
    if (typeof pb.kicker === 'string' && pb.kicker.trim()) next.promoBanner.kicker = pb.kicker.trim().slice(0, 60);
    if (typeof pb.title === 'string' && pb.title.trim()) {
      next.promoBanner.title = pb.title.trim().slice(0, 90);
      changes.push('Promo title updated');
    }
    if (typeof pb.subtitle === 'string' && pb.subtitle.trim()) {
      next.promoBanner.subtitle = pb.subtitle.trim().slice(0, 220);
      changes.push('Promo subtitle updated');
    }
    if (typeof pb.ctaLabel === 'string' && pb.ctaLabel.trim()) next.promoBanner.ctaLabel = pb.ctaLabel.trim().slice(0, 32);
    if (typeof pb.kickerAr === 'string' && pb.kickerAr.trim()) next.promoBanner.kickerAr = pb.kickerAr.trim().slice(0, 60);
    if (typeof pb.titleAr === 'string' && pb.titleAr.trim()) next.promoBanner.titleAr = pb.titleAr.trim().slice(0, 90);
    if (typeof pb.subtitleAr === 'string' && pb.subtitleAr.trim()) next.promoBanner.subtitleAr = pb.subtitleAr.trim().slice(0, 220);
  }

  if (patch.games && typeof patch.games === 'object') {
    const gPatch = patch.games as Record<string, unknown>;
    (['crash', 'mines', 'dice', 'wheel'] as Array<keyof AppConfig['games']>).forEach((key) => {
      const entry = gPatch[key];
      if (!entry || typeof entry !== 'object') return;
      const e = entry as Record<string, unknown>;
      if (typeof e.enabled === 'boolean') {
        next.games[key].enabled = e.enabled;
        changes.push(`${key.toUpperCase()} ${e.enabled ? 'enabled' : 'disabled'}`);
      }
      if (typeof e.winRate === 'number' && Number.isFinite(e.winRate)) {
        next.games[key].winRate = Math.max(5, Math.min(90, Math.round(e.winRate)));
        changes.push(`${key.toUpperCase()} win rate set to ${next.games[key].winRate}%`);
      }
      if (typeof e.minBet === 'number' && Number.isFinite(e.minBet)) {
        next.games[key].minBet = Math.max(1, Math.min(5000, Math.round(e.minBet)));
      }
      if (typeof e.maxBet === 'number' && Number.isFinite(e.maxBet)) {
        next.games[key].maxBet = Math.max(next.games[key].minBet, Math.min(100000, Math.round(e.maxBet)));
      }
    });
  }

  runtimeConfig = next;
  return { config: runtimeConfig, changes };
}

export function parseOwnerCommand(command: string): Record<string, unknown> {
  const lower = command.toLowerCase();
  const updates: Record<string, unknown> = {};

  const phoneMatch = command.match(/(?:\+?2?01[0125]\d{8}|\b0\d{8,13}\b)/);
  if (phoneMatch && /(vodafone|number|wallet|cash|رقم|فودافون|محفظة)/i.test(command)) {
    updates.vodafoneCashNumber = phoneMatch[0];
  } else if (phoneMatch && command.trim().length < 24) {
    updates.vodafoneCashNumber = phoneMatch[0];
  }

  const hexMatch = command.match(/#[0-9A-Fa-f]{6}/);
  const namedColors: Record<string, string> = {
    emerald: '#10B981',
    green: '#22C55E',
    أخضر: '#10B981',
    blue: '#3B82F6',
    أزرق: '#3B82F6',
    gold: '#F59E0B',
    amber: '#F59E0B',
    ذهبي: '#F59E0B',
    red: '#EF4444',
    أحمر: '#EF4444',
    purple: '#8B5CF6',
    بنفسجي: '#8B5CF6',
  };
  let detectedColor = hexMatch?.[0];
  if (!detectedColor) {
    for (const [name, hex] of Object.entries(namedColors)) {
      if (lower.includes(name)) {
        detectedColor = hex;
        break;
      }
    }
  }
  if (detectedColor) {
    if (/(background|bg|خلفية)/i.test(command)) updates.bgColor = detectedColor;
    else if (/(card|surface|بطاق|كروت)/i.test(command)) updates.cardColor = detectedColor;
    else updates.accentColor = detectedColor;
  }

  const gameAliases: Array<{ key: keyof AppConfig['games']; patterns: RegExp }> = [
    { key: 'crash', patterns: /(crash|aviator|كراش|الطيار)/i },
    { key: 'mines', patterns: /(mines|ألغام|الغام)/i },
    { key: 'dice', patterns: /(dice|نرد)/i },
    { key: 'wheel', patterns: /(wheel|coin|عجلة|عملة)/i },
  ];

  const matchedGames = gameAliases.filter((g) => g.patterns.test(command)).map((g) => g.key);
  const targetGames: Array<keyof AppConfig['games']> =
    matchedGames.length > 0
      ? matchedGames
      : /(all games|every game|كل الألعاب|جميع الألعاب|win rate|win%|نسبة الفوز)/i.test(command)
        ? ['crash', 'mines', 'dice', 'wheel']
        : [];

  if (targetGames.length > 0) {
    const gamesPatch: Record<string, Record<string, unknown>> = {};
    const disable = /(disable|pause|stop|turn off|off|إيقاف|ايقاف|تعطيل)/i.test(command);
    const enable = /(enable|resume|start|turn on|activate|تشغيل|تفعيل)/i.test(command);
    const rateMatch = command.match(/(\d{1,2})\s*%/) || command.match(/(?:rate|chance|نسبة)[^\d]{0,12}(\d{1,2})/i);

    for (const gKey of targetGames) {
      gamesPatch[gKey] = {};
      if (disable) gamesPatch[gKey].enabled = false;
      else if (enable) gamesPatch[gKey].enabled = true;
      if (rateMatch) gamesPatch[gKey].winRate = Number(rateMatch[1]);
    }
    updates.games = gamesPatch;
  }

  const depMatch = command.match(/(?:min\s*deposit|الحد الأدنى للإيداع)[^\d]{0,10}(\d+)/i);
  if (depMatch) updates.minDepositEgp = Number(depMatch[1]);
  const wdMatch = command.match(/(?:min\s*withdraw\w*|الحد الأدنى للسحب)[^\d]{0,10}(\d+)/i);
  if (wdMatch) updates.minWithdrawEgp = Number(wdMatch[1]);

  if (/(hide|disable)\s*(?:the\s*)?(?:promo|banner)|إخفاء البنر/i.test(command)) {
    updates.promoBanner = { enabled: false };
  } else if (/(show|enable)\s*(?:the\s*)?(?:promo|banner)|إظهار البنر/i.test(command)) {
    updates.promoBanner = { enabled: true };
  }

  const quoteMatch = command.match(/["“”'«]([^"“”'»]{3,85})["”'»]/);
  if (quoteMatch) {
    if (/(brand|name|اسم التطبيق)/i.test(command)) updates.brandName = quoteMatch[1];
    else if (/(banner|headline|title|عنوان)/i.test(command)) updates.promoBanner = { title: quoteMatch[1] };
  }

  return updates;
}

interface CrashRoundRecord {
  id: string;
  userId: string;
  betAmount: number;
  crashPoint: number;
  startedAt: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  winRatePct: number;
  status: 'active' | 'cashed_out' | 'crashed';
  cashoutMultiplier?: number;
  payoutAmount?: number;
}

interface MinesRoundRecord {
  id: string;
  userId: string;
  betAmount: number;
  mineCount: number;
  bombIndices: number[];
  revealedIndices: number[];
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  winRatePct: number;
  currentMultiplier: number;
  status: 'active' | 'cashed_out' | 'exploded';
  payoutAmount?: number;
  createdAt: string;
}

interface ActiveBlackjackRound {
  id: string;
  userId: string;
  betAmount: number;
  deck: Card[];
  playerHand: Card[];
  dealerHand: Card[];
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  status: 'active' | 'done';
}

interface ActiveHiLoRound {
  id: string;
  userId: string;
  betAmount: number;
  currentCard: Card;
  history: Card[];
  streak: number;
  multiplier: number;
  cursor: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  status: 'active' | 'done';
}

interface ActiveTowerRound {
  id: string;
  userId: string;
  betAmount: number;
  difficulty: TowerDifficulty;
  traps: number[][];
  picks: number[];
  multiplier: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  status: 'active' | 'done';
}

interface ActivePokerRound {
  id: string;
  userId: string;
  betAmount: number;
  deck: Card[];
  hand: Card[];
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  status: 'active' | 'done';
}

const activeCrashRounds: CrashRoundRecord[] = [];
const activeMinesRounds: MinesRoundRecord[] = [];
const activeBlackjack = new Map<string, ActiveBlackjackRound>();
const activeHiLo = new Map<string, ActiveHiLoRound>();
const activeTower = new Map<string, ActiveTowerRound>();
const activePoker = new Map<string, ActivePokerRound>();

function validateBetAmount(raw: unknown, gameKey: keyof AppConfig['games'], user: PublicUser): number {
  const cfg = runtimeConfig.games[gameKey];
  if (!cfg.enabled) {
    throw new ApiError(`${gameKey.toUpperCase()} is currently paused by the administrator.`);
  }
  const amount = roundMoney(Number(raw));
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('Enter a valid bet amount.');
  if (amount < cfg.minBet) throw new ApiError(`Minimum bet is ${cfg.minBet} EGP.`);
  if (amount > cfg.maxBet) throw new ApiError(`Maximum bet is ${cfg.maxBet} EGP.`);
  if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance. Deposit via Vodafone Cash.');
  return amount;
}

export interface CasinoActionOutcome {
  payload: Record<string, unknown>;
  nextBalanceEgp?: number;
  settledFairness?: FairnessLog;
}

export function executeCasinoEndpoint(
  path: string,
  method: string,
  body: Record<string, unknown>,
  authUser: PublicUser
): CasinoActionOutcome {
  const user: PublicUser = { ...authUser };

  // ---------------- 1. Crash ----------------
  if (path === '/api/games/crash/start' && method === 'POST') {
    const amount = validateBetAmount(body.betAmount, 'crash', user);
    for (const r of activeCrashRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'crashed';
    }
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;
    const winRatePct = runtimeConfig.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const crashPoint = computeCrashPoint(serverSeed, clientSeed, nonce, winRatePct);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: CrashRoundRecord = {
      id: `cr_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      crashPoint,
      startedAt: Date.now(),
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      status: 'active',
    };
    activeCrashRounds.unshift(round);
    if (activeCrashRounds.length > 200) activeCrashRounds.length = 200;
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        startedAt: round.startedAt,
        serverSeedHash,
        clientSeed,
        nonce,
        winRatePct,
        user,
      },
    };
  }

  if (path === '/api/games/crash/tick' && method === 'POST') {
    const round = activeCrashRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round) throw new ApiError('Round not found.', 404);
    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (round.status === 'active' && liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: round.userId,
        game: 'crash',
        betAmount: round.betAmount,
        payoutAmount: 0,
        multiplier: 0,
        won: false,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: round.winRatePct,
        resultSummary: `Crashed at ${round.crashPoint.toFixed(2)}x`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        settledFairness: log,
        payload: {
          status: 'crashed',
          multiplier: round.crashPoint,
          crashPoint: round.crashPoint,
          fairness: log,
          user,
        },
      };
    }
    return {
      payload: {
        status: round.status,
        multiplier: round.status === 'cashed_out' ? round.cashoutMultiplier : liveMultiplier,
        crashPoint: round.status === 'active' ? undefined : round.crashPoint,
        elapsedMs,
      },
    };
  }

  if (path === '/api/games/crash/cashout' && method === 'POST') {
    const round = activeCrashRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round) throw new ApiError('Crash round not found.', 404);
    if (round.status !== 'active') {
      throw new ApiError(round.status === 'cashed_out' ? 'Already cashed out.' : 'Round already crashed.', 409);
    }
    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'crash',
        betAmount: round.betAmount,
        payoutAmount: 0,
        multiplier: 0,
        won: false,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: round.winRatePct,
        resultSummary: `Crashed at ${round.crashPoint.toFixed(2)}x`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        settledFairness: log,
        payload: { status: 'crashed', crashPoint: round.crashPoint, fairness: log, user },
      };
    }

    round.status = 'cashed_out';
    round.cashoutMultiplier = liveMultiplier;
    const payout = roundMoney(round.betAmount * liveMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'crash',
      betAmount: round.betAmount,
      payoutAmount: payout,
      multiplier: liveMultiplier,
      won: true,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      winRatePct: round.winRatePct,
      resultSummary: `Cashed at ${liveMultiplier.toFixed(2)}x (crash ${round.crashPoint.toFixed(2)}x)`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        status: 'cashed_out',
        cashoutMultiplier: liveMultiplier,
        crashPoint: round.crashPoint,
        payoutAmount: payout,
        fairness: log,
        user,
      },
    };
  }

  // ---------------- 2. Mines ----------------
  if (path === '/api/games/mines/start' && method === 'POST') {
    const amount = validateBetAmount(body.betAmount, 'mines', user);
    const mineCount = Math.min(Math.max(Math.round(Number(body.mineCount || 15)), 3), 20);
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    for (const r of activeMinesRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'exploded';
    }

    const winRatePct = runtimeConfig.games.mines.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const bombIndices = computeMinePositions(serverSeed, clientSeed, nonce, mineCount);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: MinesRoundRecord = {
      id: `mn_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      mineCount,
      bombIndices,
      revealedIndices: [],
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      currentMultiplier: 1.0,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    activeMinesRounds.unshift(round);
    if (activeMinesRounds.length > 200) activeMinesRounds.length = 200;
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        mineCount,
        serverSeedHash,
        clientSeed,
        nonce,
        winRatePct,
        nextMultiplier: computeMinesMultiplier(mineCount, 1, winRatePct),
        user,
      },
    };
  }

  if (path === '/api/games/mines/reveal' && method === 'POST') {
    const round = activeMinesRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') throw new ApiError('No active Mines round found.', 404);
    const index = Math.round(Number(body.index));
    if (!Number.isInteger(index) || index < 0 || index > 24) throw new ApiError('Invalid tile index.');
    if (round.revealedIndices.includes(index)) throw new ApiError('Tile already revealed.');

    if (round.bombIndices.includes(index)) {
      round.status = 'exploded';
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'mines',
        betAmount: round.betAmount,
        payoutAmount: 0,
        multiplier: 0,
        won: false,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: round.winRatePct,
        resultSummary: `Hit bomb at tile #${index + 1} (${round.revealedIndices.length} safe)`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        settledFairness: log,
        payload: {
          status: 'exploded',
          hitBomb: index,
          bombIndices: round.bombIndices,
          revealedIndices: round.revealedIndices,
          fairness: log,
          user,
        },
      };
    }

    round.revealedIndices.push(index);
    round.currentMultiplier = computeMinesMultiplier(round.mineCount, round.revealedIndices.length, round.winRatePct);
    const maxSafe = 25 - round.mineCount;

    if (round.revealedIndices.length >= maxSafe) {
      round.status = 'cashed_out';
      const payout = roundMoney(round.betAmount * round.currentMultiplier);
      round.payoutAmount = payout;
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'mines',
        betAmount: round.betAmount,
        payoutAmount: payout,
        multiplier: round.currentMultiplier,
        won: true,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: round.winRatePct,
        resultSummary: `Cleared all ${maxSafe} gems at ${round.currentMultiplier.toFixed(2)}x`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        nextBalanceEgp: user.balanceEgp,
        settledFairness: log,
        payload: {
          status: 'cashed_out',
          revealedIndices: round.revealedIndices,
          bombIndices: round.bombIndices,
          currentMultiplier: round.currentMultiplier,
          payoutAmount: payout,
          fairness: log,
          user,
        },
      };
    }

    return {
      payload: {
        status: 'active',
        revealedIndices: round.revealedIndices,
        currentMultiplier: round.currentMultiplier,
        nextMultiplier: computeMinesMultiplier(round.mineCount, round.revealedIndices.length + 1, round.winRatePct),
        potentialPayout: roundMoney(round.betAmount * round.currentMultiplier),
      },
    };
  }

  if (path === '/api/games/mines/cashout' && method === 'POST') {
    const round = activeMinesRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') throw new ApiError('No active Mines round found.', 404);
    if (round.revealedIndices.length === 0) throw new ApiError('Reveal at least one safe tile before cashing out.');

    round.status = 'cashed_out';
    const payout = roundMoney(round.betAmount * round.currentMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'mines',
      betAmount: round.betAmount,
      payoutAmount: payout,
      multiplier: round.currentMultiplier,
      won: true,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      winRatePct: round.winRatePct,
      resultSummary: `Cashed out with ${round.revealedIndices.length} gems at ${round.currentMultiplier.toFixed(2)}x`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        status: 'cashed_out',
        bombIndices: round.bombIndices,
        revealedIndices: round.revealedIndices,
        currentMultiplier: round.currentMultiplier,
        payoutAmount: payout,
        fairness: log,
        user,
      },
    };
  }

  // ---------------- 3. Dice ----------------
  if (path === '/api/games/dice/roll' && method === 'POST') {
    const amount = validateBetAmount(body.betAmount, 'dice', user);
    const direction = body.direction === 'under' ? 'under' : 'over';
    const target = Number(body.target ?? 60);
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    const winRatePct = runtimeConfig.games.dice.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const result = computeDiceRoll(serverSeed, clientSeed, nonce, winRatePct, direction, target);
    const payout = result.won ? roundMoney(amount * result.multiplier) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'dice',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.won ? result.multiplier : 0,
      won: result.won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct,
      resultSummary: `Rolled ${result.roll.toFixed(2)} (${direction} ${Math.round(target)})`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 4. Wheel & Coin ----------------
  if (path === '/api/games/wheel/play' && method === 'POST') {
    const amount = validateBetAmount(body.betAmount, 'wheel', user);
    const mode = body.mode === 'coin' ? 'coin' : 'wheel';
    const choice = body.choice === 'tails' ? 'tails' : 'heads';
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    const winRatePct = runtimeConfig.games.wheel.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const result = computeWheelOrFlip(serverSeed, clientSeed, nonce, winRatePct, mode, choice);
    const payout = result.won ? roundMoney(amount * result.multiplier) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'wheel',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.won ? result.multiplier : 0,
      won: result.won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct,
      resultSummary:
        mode === 'wheel'
          ? `Segment #${result.segmentIndex + 1} (${result.won ? 'Emerald Win' : 'Slate House'})`
          : `Coin landed ${result.coinOutcome}`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, mode, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 5. Limbo ----------------
  if (path === '/api/games/limbo/play' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) throw new ApiError('Bet must be between 10 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const targetMultiplier = Number(body.targetMultiplier ?? 2.0);
    const clientSeed = `pb-${user.playerId}`;
    const winRatePct = runtimeConfig.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const result = computeLimboRound(serverSeed, clientSeed, nonce, winRatePct, targetMultiplier);
    const payout = result.won ? roundMoney(amount * result.payoutMult) : 0;
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'limbo',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.won ? result.payoutMult : 0,
      won: result.won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct,
      resultSummary: `Result ${result.resultMultiplier.toFixed(2)}x vs ${result.payoutMult.toFixed(2)}x target`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 6. Plinko ----------------
  if (path === '/api/games/plinko/drop' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const rawRows = Number(body.rows);
    const rows: 8 | 12 | 16 = rawRows === 12 ? 12 : rawRows === 16 ? 16 : 8;
    const rawRisk = body.risk;
    const risk: PlinkoRisk = rawRisk === 'high' ? 'high' : rawRisk === 'low' ? 'low' : 'medium';

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const result = computePlinkoDrop(serverSeed, clientSeed, nonce, rows, risk);
    const payout = roundMoney(amount * result.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    const won = result.multiplier >= 1;

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'plinko',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.multiplier,
      won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 40,
      resultSummary: `${rows} rows (${risk}) → ${result.multiplier}x bucket`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, payoutAmount: payout, fairness: log, user },
    };
  }

  if (path === '/api/games/plinko/drop-batch' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    const rawCount = Math.floor(Number(body.count));
    if (!Number.isFinite(rawCount) || rawCount < 1 || rawCount > 100) {
      throw new ApiError('Ball count must be between 1 and 100.');
    }
    const totalStake = roundMoney(amount * rawCount);
    if (totalStake > user.balanceEgp) {
      throw new ApiError(`Insufficient wallet balance for ${rawCount} balls (${totalStake.toFixed(2)} EGP).`);
    }

    const rawRows = Number(body.rows);
    const rows: 8 | 12 | 16 = rawRows === 12 ? 12 : rawRows === 16 ? 16 : 8;
    const rawRisk = body.risk;
    const risk: PlinkoRisk = rawRisk === 'high' ? 'high' : rawRisk === 'low' ? 'low' : 'medium';

    const clientSeed = `pb-${user.playerId}`;
    const drops: Array<{ path: number[]; bucketIndex: number; multiplier: number; payoutAmount: number }> = [];
    let totalPayout = 0;
    let bestMult = 0;
    let lastLog: FairnessLog | null = null;

    for (let i = 0; i < rawCount; i++) {
      const serverSeed = generateServerSeed();
      const serverSeedHash = sha256(serverSeed);
      const nonce = nextNonce();
      const result = computePlinkoDrop(serverSeed, clientSeed, nonce, rows, risk);
      const payout = roundMoney(amount * result.multiplier);
      totalPayout = roundMoney(totalPayout + payout);
      if (result.multiplier > bestMult) bestMult = result.multiplier;
      drops.push({
        path: result.path,
        bucketIndex: result.bucketIndex,
        multiplier: result.multiplier,
        payoutAmount: payout,
      });

      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'plinko',
        betAmount: amount,
        payoutAmount: payout,
        multiplier: result.multiplier,
        won: result.multiplier >= 1,
        serverSeedHash,
        serverSeed,
        clientSeed,
        nonce,
        winRatePct: 40,
        resultSummary: `${rows} rows (${risk}) → ${result.multiplier}x bucket`,
        createdAt: new Date().toISOString(),
      };
      lastLog = log;
    }

    user.balanceEgp = roundMoney(user.balanceEgp - totalStake + totalPayout);
    const summaryMult = totalStake > 0 ? Math.round((totalPayout / totalStake) * 100) / 100 : 0;
    const batchLog: FairnessLog = lastLog
      ? {
          ...lastLog,
          betAmount: totalStake,
          payoutAmount: totalPayout,
          multiplier: summaryMult,
          won: totalPayout >= totalStake,
          resultSummary:
            rawCount === 1
              ? lastLog.resultSummary
              : `${rawCount}× balls (${rows} rows, ${risk}) · Best ${bestMult}× · Net ${totalPayout >= totalStake ? '+' : ''}${roundMoney(totalPayout - totalStake)} EGP`,
        }
      : {
          id: `fl_${randomBytesHex(5)}`,
          userId: user.id,
          game: 'plinko',
          betAmount: totalStake,
          payoutAmount: totalPayout,
          multiplier: summaryMult,
          won: totalPayout >= totalStake,
          serverSeedHash: sha256(generateServerSeed()),
          serverSeed: '',
          clientSeed,
          nonce: nextNonce(),
          winRatePct: 40,
          resultSummary: `${rawCount}× balls`,
          createdAt: new Date().toISOString(),
        };
    rememberFairnessLog(batchLog);

    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: batchLog,
      payload: {
        drops,
        totalStake,
        totalPayout,
        bestMultiplier: bestMult,
        fairness: batchLog,
        user,
      },
    };
  }

  // ---------------- 7. Roulette ----------------
  if (path === '/api/games/roulette/spin' && method === 'POST') {
    const rawBets = body.bets;
    if (!Array.isArray(rawBets) || rawBets.length === 0 || rawBets.length > 40) {
      throw new ApiError('Place at least one bet on the roulette table.');
    }
    const validTypes = new Set(['red', 'black', 'odd', 'even', 'low', 'high', 'dozen1', 'dozen2', 'dozen3', 'number']);
    const bets: RouletteBetInput[] = [];
    let totalStake = 0;
    for (const b of rawBets) {
      const entry = b as Record<string, unknown>;
      const amt = roundMoney(Number(entry?.amount));
      if (!validTypes.has(String(entry?.type)) || !Number.isFinite(amt) || amt < 5 || amt > 10000) {
        throw new ApiError('Invalid roulette bet entry.');
      }
      if (entry.type === 'number') {
        const val = Math.round(Number(entry.value));
        if (!Number.isInteger(val) || val < 0 || val > 36) throw new ApiError('Number bet must be between 0 and 36.');
        bets.push({ type: 'number', value: val, amount: amt });
      } else {
        bets.push({ type: entry.type as RouletteBetInput['type'], amount: amt });
      }
      totalStake = roundMoney(totalStake + amt);
    }
    if (totalStake > user.balanceEgp) throw new ApiError('Insufficient wallet balance for those chips.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const result = computeRouletteSpin(serverSeed, clientSeed, nonce, bets);
    user.balanceEgp = roundMoney(user.balanceEgp - result.totalStake + result.totalPayout);
    const won = result.totalPayout > 0;

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'roulette',
      betAmount: result.totalStake,
      payoutAmount: result.totalPayout,
      multiplier: result.totalStake > 0 ? roundMoney(result.totalPayout / result.totalStake) : 0,
      won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 48,
      resultSummary: `Pocket ${result.winningNumber} (${result.color})`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, fairness: log, user },
    };
  }

  // ---------------- 8. Blackjack ----------------
  function finalizeBlackjack(
    hand: ActiveBlackjackRound,
    outcome: 'player_win' | 'blackjack' | 'dealer_win' | 'push'
  ): CasinoActionOutcome {
    hand.status = 'done';
    let payout = 0;
    let label = 'Push';
    if (outcome === 'blackjack') {
      payout = roundMoney(hand.betAmount * 2.5);
      label = 'Blackjack 3:2';
    } else if (outcome === 'player_win') {
      payout = roundMoney(hand.betAmount * 2);
      label = 'Player Win';
    } else if (outcome === 'push') {
      payout = hand.betAmount;
      label = 'Push (Refund)';
    } else {
      label = 'Dealer Win';
    }
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
    }
    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'blackjack',
      betAmount: hand.betAmount,
      payoutAmount: payout,
      multiplier: hand.betAmount > 0 ? roundMoney(payout / hand.betAmount) : 0,
      won: outcome === 'player_win' || outcome === 'blackjack',
      serverSeedHash: hand.serverSeedHash,
      serverSeed: hand.serverSeed,
      clientSeed: hand.clientSeed,
      nonce: hand.nonce,
      winRatePct: 49,
      resultSummary: `${label} (P:${handTotal(hand.playerHand)} vs D:${handTotal(hand.dealerHand)})`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    activeBlackjack.delete(hand.id);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        status: 'done',
        outcome,
        label,
        playerHand: hand.playerHand,
        dealerHand: hand.dealerHand,
        playerTotal: handTotal(hand.playerHand),
        dealerTotal: handTotal(hand.dealerHand),
        payoutAmount: payout,
        fairness: log,
        user,
      },
    };
  }

  if (path === '/api/games/blackjack/start' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) throw new ApiError('Bet must be between 10 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);

    const playerHand = [deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!];

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const hand: ActiveBlackjackRound = {
      id: `bj_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      deck,
      playerHand,
      dealerHand,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      status: 'active',
    };

    const pTotal = handTotal(playerHand);
    const dTotal = handTotal(dealerHand);
    if (pTotal === 21) {
      return finalizeBlackjack(hand, dTotal === 21 ? 'push' : 'blackjack');
    }

    activeBlackjack.set(hand.id, hand);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        handId: hand.id,
        status: 'active',
        playerHand,
        dealerHand: [dealerHand[0]],
        playerTotal: pTotal,
        dealerUpTotal: dealerHand[0].value,
        canDouble: user.balanceEgp >= amount,
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/blackjack/hit' && method === 'POST') {
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') throw new ApiError('No active Blackjack hand found.', 404);
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) return finalizeBlackjack(hand, 'dealer_win');
    if (pTotal === 21) {
      while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
      const dTotal = handTotal(hand.dealerHand);
      const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
      return finalizeBlackjack(hand, outcome);
    }
    return {
      payload: {
        handId: hand.id,
        status: 'active',
        playerHand: hand.playerHand,
        dealerHand: [hand.dealerHand[0]],
        playerTotal: pTotal,
        dealerUpTotal: hand.dealerHand[0].value,
        canDouble: false,
      },
    };
  }

  if (path === '/api/games/blackjack/stand' && method === 'POST') {
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') throw new ApiError('No active Blackjack hand found.', 404);
    while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    return finalizeBlackjack(hand, outcome);
  }

  if (path === '/api/games/blackjack/double' && method === 'POST') {
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active' || hand.playerHand.length !== 2) {
      throw new ApiError('Cannot double down on this hand.');
    }
    if (user.balanceEgp < hand.betAmount) throw new ApiError('Insufficient balance to double down.');
    user.balanceEgp = roundMoney(user.balanceEgp - hand.betAmount);
    hand.betAmount = roundMoney(hand.betAmount * 2);
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) return finalizeBlackjack(hand, 'dealer_win');
    while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    return finalizeBlackjack(hand, outcome);
  }

  // ---------------- 9. Brick House Bonanza (Gale & Gables) ----------------
  if (path === '/api/games/brickhouse/settle' && method === 'POST') {
    const betAmount = roundMoney(Number(body.betAmount));
    const payoutAmount = roundMoney(Number(body.payoutAmount ?? 0));
    const summary = String(body.summary || 'Brick House Bonanza (Gale & Gables)');
    if (!Number.isFinite(betAmount) || betAmount < 1) {
      throw new ApiError('Invalid bet amount.');
    }
    if (betAmount > user.balanceEgp) {
      throw new ApiError('Insufficient balance.');
    }
    user.balanceEgp = roundMoney(user.balanceEgp - betAmount + payoutAmount);

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'brickhouse',
      betAmount,
      payoutAmount,
      multiplier: betAmount > 0 ? roundMoney(payoutAmount / betAmount) : 0,
      won: payoutAmount > betAmount,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 96,
      resultSummary: summary,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        payoutAmount,
        fairness: log,
        user,
      },
    };
  }

  if (path === '/api/games/brickhouse/spin' && method === 'POST') {
    const rawBuy = body.buyMode;
    const buyMode: BrickHouseBuyMode = rawBuy === 'freespins' || rawBuy === 'wheel' ? rawBuy : 'none';
    const baseBet = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(baseBet) || baseBet < 1 || baseBet > 1000) {
      throw new ApiError('Base spin bet must be between 1 and 1,000 EGP.');
    }
    const costMult = BRICKHOUSE_BUY_COSTS[buyMode];
    const totalCost = roundMoney(baseBet * costMult);
    if (totalCost > user.balanceEgp) {
      throw new ApiError(
        buyMode !== 'none'
          ? `Bonus Buy costs ${totalCost.toLocaleString()} EGP (${costMult}×). Insufficient balance.`
          : 'Insufficient wallet balance.'
      );
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();

    const outcome = computeBrickHouseSpin(serverSeed, clientSeed, nonce, buyMode);
    const payout = roundMoney(baseBet * outcome.totalMult);
    user.balanceEgp = roundMoney(user.balanceEgp - totalCost + payout);

    const summary = outcome.triggeredWheel
      ? outcome.wheelFeature === 'jackpot'
        ? `Wheel Jackpot: ${outcome.wheelInstantJackpot?.toUpperCase()} (${outcome.totalMult.toFixed(1)}x)`
        : `Wheel → ${outcome.wheelFeature?.replace('_', ' ')} (${outcome.reveals.length} houses · ${outcome.totalMult.toFixed(1)}x)`
      : outcome.triggeredFreeSpins
        ? `Free Spins: ${outcome.reveals.length} houses blown down → ${outcome.totalMult.toFixed(1)}x`
        : `${outcome.wayWins.length} ways → ${outcome.winMult.toFixed(2)}x`;

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'brickhouse',
      betAmount: totalCost,
      payoutAmount: payout,
      multiplier: totalCost > 0 ? roundMoney(payout / totalCost) : 0,
      won: payout > totalCost,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 40,
      resultSummary: summary,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        ...outcome,
        baseBet,
        totalCost,
        payoutAmount: payout,
        fairness: log,
        user,
      },
    };
  }

  // ---------------- 10. Hi-Lo ----------------
  if (path === '/api/games/hilo/start' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const firstCard = drawRandomCard(serverSeed, clientSeed, nonce, 0);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActiveHiLoRound = {
      id: `hl_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      currentCard: firstCard,
      history: [firstCard],
      streak: 0,
      multiplier: 1,
      cursor: 1,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      status: 'active',
    };
    activeHiLo.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        currentCard: firstCard,
        history: round.history,
        streak: 0,
        multiplier: 1,
        odds: hiloMultipliers(firstCard.rank),
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/hilo/guess' && method === 'POST') {
    const round = activeHiLo.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new ApiError('No active Hi-Lo round found.', 404);
    const guess = body.guess;
    if (guess !== 'higher' && guess !== 'lower' && guess !== 'same') throw new ApiError('Invalid Hi-Lo prediction.');

    const prevVal = cardRankNumber(round.currentCard.rank);
    const odds = hiloMultipliers(round.currentCard.rank);
    const nextCard = drawRandomCard(round.serverSeed, round.clientSeed, round.nonce, round.cursor++);
    const nextVal = cardRankNumber(nextCard.rank);

    let won = false;
    let stepMult = 1;
    if (guess === 'higher' && nextVal > prevVal) {
      won = true;
      stepMult = odds.higherMult;
    } else if (guess === 'lower' && nextVal < prevVal) {
      won = true;
      stepMult = odds.lowerMult;
    } else if (guess === 'same' && nextVal === prevVal) {
      won = true;
      stepMult = odds.sameMult;
    }

    round.currentCard = nextCard;
    round.history.push(nextCard);

    if (!won) {
      round.status = 'done';
      activeHiLo.delete(round.id);
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'hilo',
        betAmount: round.betAmount,
        payoutAmount: 0,
        multiplier: 0,
        won: false,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: 45,
        resultSummary: `Missed on ${nextCard.rank} after ${round.streak} streak`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        settledFairness: log,
        payload: {
          status: 'lost',
          nextCard,
          history: round.history,
          streak: round.streak,
          multiplier: 0,
          payoutAmount: 0,
          fairness: log,
          user,
        },
      };
    }

    round.streak += 1;
    round.multiplier = roundMoney(round.multiplier * stepMult);
    return {
      payload: {
        status: 'active',
        roundId: round.id,
        nextCard,
        history: round.history,
        streak: round.streak,
        multiplier: round.multiplier,
        stepMult,
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
        odds: hiloMultipliers(nextCard.rank),
      },
    };
  }

  if (path === '/api/games/hilo/cashout' && method === 'POST') {
    const round = activeHiLo.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.streak === 0) {
      throw new ApiError('Win at least one guess before cashing out.');
    }
    round.status = 'done';
    activeHiLo.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'hilo',
      betAmount: round.betAmount,
      payoutAmount: payout,
      multiplier: round.multiplier,
      won: true,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      winRatePct: 45,
      resultSummary: `Cashed out ${round.streak} streak @ ${round.multiplier.toFixed(2)}x`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', payoutAmount: payout, multiplier: round.multiplier, fairness: log, user },
    };
  }

  // ---------------- 11. Tower ----------------
  if (path === '/api/games/tower/start' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    const difficulty: TowerDifficulty = body.difficulty === 'easy' || body.difficulty === 'hard' ? body.difficulty : 'medium';
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const traps = generateTowerTraps(serverSeed, clientSeed, nonce, difficulty);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round: ActiveTowerRound = {
      id: `tw_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      difficulty,
      traps,
      picks: [],
      multiplier: 1,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      status: 'active',
    };
    activeTower.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        difficulty,
        cols: towerConfig(difficulty).cols,
        floors: TOWER_FLOORS,
        ladder: Array.from({ length: TOWER_FLOORS }, (_, i) => towerMultiplierAtFloor(difficulty, i + 1)),
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/tower/pick' && method === 'POST') {
    const round = activeTower.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new ApiError('No active Tower round found.', 404);
    const { cols } = towerConfig(round.difficulty);
    const col = Math.round(Number(body.col));
    if (!Number.isInteger(col) || col < 0 || col >= cols) throw new ApiError('Invalid tile selection.');

    const floorIdx = round.picks.length;
    const hitTrap = round.traps[floorIdx].includes(col);
    round.picks.push(col);

    if (hitTrap) {
      round.status = 'done';
      activeTower.delete(round.id);
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'tower',
        betAmount: round.betAmount,
        payoutAmount: 0,
        multiplier: 0,
        won: false,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: 45,
        resultSummary: `Hit trap on floor ${floorIdx + 1}`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        settledFairness: log,
        payload: { status: 'lost', picks: round.picks, traps: round.traps, floorIdx, payoutAmount: 0, fairness: log, user },
      };
    }

    round.multiplier = towerMultiplierAtFloor(round.difficulty, round.picks.length);
    if (round.picks.length >= TOWER_FLOORS) {
      round.status = 'done';
      activeTower.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      const log: FairnessLog = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'tower',
        betAmount: round.betAmount,
        payoutAmount: payout,
        multiplier: round.multiplier,
        won: true,
        serverSeedHash: round.serverSeedHash,
        serverSeed: round.serverSeed,
        clientSeed: round.clientSeed,
        nonce: round.nonce,
        winRatePct: 45,
        resultSummary: `Cleared all ${TOWER_FLOORS} floors @ ${round.multiplier.toFixed(2)}x`,
        createdAt: new Date().toISOString(),
      };
      rememberFairnessLog(log);
      return {
        nextBalanceEgp: user.balanceEgp,
        settledFairness: log,
        payload: { status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
      };
    }

    return {
      payload: {
        status: 'active',
        picks: round.picks,
        floorCleared: floorIdx,
        trapsOnFloor: round.traps[floorIdx],
        multiplier: round.multiplier,
        potentialPayout: roundMoney(round.betAmount * round.multiplier),
      },
    };
  }

  if (path === '/api/games/tower/cashout' && method === 'POST') {
    const round = activeTower.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.picks.length === 0) {
      throw new ApiError('Clear at least one floor before cashing out.');
    }
    round.status = 'done';
    activeTower.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'tower',
      betAmount: round.betAmount,
      payoutAmount: payout,
      multiplier: round.multiplier,
      won: true,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      winRatePct: 45,
      resultSummary: `Cashed out floor ${round.picks.length} @ ${round.multiplier.toFixed(2)}x`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 12. Keno ----------------
  if (path === '/api/games/keno/play' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    const risk: KenoRisk = body.risk === 'low' || body.risk === 'high' ? body.risk : 'classic';
    const rawPicks = body.picks;
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');
    if (!Array.isArray(rawPicks) || rawPicks.length < 1 || rawPicks.length > 10) {
      throw new ApiError('Select between 1 and 10 numbers (1–40).');
    }
    const picks = Array.from(new Set(rawPicks.map((n) => Math.round(Number(n))))).filter((n) => n >= 1 && n <= 40);
    if (picks.length === 0) throw new ApiError('Invalid Keno picks.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const result = computeKenoDraw(serverSeed, clientSeed, nonce, picks, risk);
    const payout = roundMoney(amount * result.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'keno',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.multiplier,
      won: payout > amount,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 40,
      resultSummary: `${result.hits.length} hits on ${picks.length} picks (${risk}) → ${result.multiplier}x`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, payoutAmount: payout, fairness: log, user },
    };
  }

  // ---------------- 13. Baccarat ----------------
  if (path === '/api/games/baccarat/deal' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    const side = body.side;
    if (side !== 'player' && side !== 'banker' && side !== 'tie') throw new ApiError('Choose Player, Banker, or Tie.');
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const result = computeBaccaratDeal(serverSeed, clientSeed, nonce, { side, amount });
    user.balanceEgp = roundMoney(user.balanceEgp - amount + result.payoutAmount);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'baccarat',
      betAmount: amount,
      payoutAmount: result.payoutAmount,
      multiplier: result.multiplier,
      won: result.payoutAmount > amount,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 49,
      resultSummary: `${result.winner.toUpperCase()} wins (P:${result.playerTotal} vs B:${result.bankerTotal})`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, side, fairness: log, user },
    };
  }

  // ---------------- 14. Video Poker ----------------
  if (path === '/api/games/videopoker/deal' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new ApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);
    const hand = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];
    user.balanceEgp = roundMoney(user.balanceEgp - amount);

    const round: ActivePokerRound = {
      id: `vp_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      deck,
      hand,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      status: 'active',
    };
    activePoker.set(round.id, round);
    return {
      nextBalanceEgp: user.balanceEgp,
      payload: {
        roundId: round.id,
        hand,
        previewHand: evaluatePokerHand(hand),
        paytable: VIDEO_POKER_PAYTABLE,
        serverSeedHash,
        user,
      },
    };
  }

  if (path === '/api/games/videopoker/draw' && method === 'POST') {
    const round = activePoker.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new ApiError('No active Video Poker hand found.', 404);
    const holds: boolean[] = Array.isArray(body.holds) ? (body.holds as boolean[]) : [false, false, false, false, false];
    const finalHand = round.hand.map((card, i) => (holds[i] ? card : round.deck.pop()!));
    const evaluation = evaluatePokerHand(finalHand);
    const payout = roundMoney(round.betAmount * evaluation.mult);

    round.status = 'done';
    activePoker.delete(round.id);
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
    }

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'videopoker',
      betAmount: round.betAmount,
      payoutAmount: payout,
      multiplier: evaluation.mult,
      won: evaluation.mult > 0,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.serverSeed,
      clientSeed: round.clientSeed,
      nonce: round.nonce,
      winRatePct: 45,
      resultSummary: `${evaluation.label} (${evaluation.mult}x)`,
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: {
        hand: finalHand,
        evaluation,
        payoutAmount: payout,
        fairness: log,
        user,
      },
    };
  }

  // ---------------- 15. Scratch ----------------
  if (path === '/api/games/scratch/buy' && method === 'POST') {
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 5000) throw new ApiError('Ticket price must be between 5 and 5,000 EGP.');
    if (amount > user.balanceEgp) throw new ApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce();
    const result = computeScratchCard(serverSeed, clientSeed, nonce);
    const payout = roundMoney(amount * result.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);

    const log: FairnessLog = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'scratch',
      betAmount: amount,
      payoutAmount: payout,
      multiplier: result.multiplier,
      won: result.won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct: 40,
      resultSummary: result.won ? `3× ${result.winningSym} → ${result.multiplier}x` : 'No matching trio',
      createdAt: new Date().toISOString(),
    };
    rememberFairnessLog(log);
    return {
      nextBalanceEgp: user.balanceEgp,
      settledFairness: log,
      payload: { ...result, betAmount: amount, payoutAmount: payout, fairness: log, user },
    };
  }

  const newGameResult = executeNewGameEndpoint(path, method, body, user, nextNonce);
  if (newGameResult) return newGameResult;

  const batch2Result = executeBatch2GameEndpoint(path, method, body, user, nextNonce);
  if (batch2Result) return batch2Result;

  throw new ApiError(`Unknown endpoint: ${method} ${path}`, 404);
}

export function buildVerifiedSportsSlip(
  body: Record<string, unknown>,
  user: PublicUser
): {
  stake: number;
  mode: 'single' | 'accumulator';
  legs: BetSlipLeg[];
  totalOdds: number;
  potentialPayoutEgp: number;
} {
  const stake = roundMoney(Number(body.stakeEgp));
  if (!Number.isFinite(stake) || stake < 10) throw new ApiError('Minimum sportsbook stake is 10 EGP.');
  if (stake > user.balanceEgp) throw new ApiError('Insufficient balance for this stake.');
  const legs = body.legs;
  if (!Array.isArray(legs) || legs.length === 0 || legs.length > 10) {
    throw new ApiError('Select between 1 and 10 match outcomes.');
  }

  const verifiedLegs: BetSlipLeg[] = [];
  for (const rawLeg of legs) {
    const leg = rawLeg as BetSlipLeg;
    const match = runtimeMatches.find((m) => m.id === leg.matchId);
    if (!match) throw new ApiError('Selected match is no longer available. Refresh fixtures and try again.');
    if (!isMatchPreMatchOpen(match)) {
      throw new ApiError(`Pre-match betting is closed for ${match.homeTeam} vs ${match.awayTeam}.`);
    }
    let odds = 0;
    if (leg.market === '1X2') {
      if (leg.selection === 'Home') odds = match.odds.home;
      else if (leg.selection === 'Draw') odds = match.odds.draw;
      else if (leg.selection === 'Away') odds = match.odds.away;
    } else if (leg.market === 'O/U 2.5') {
      if (leg.selection === 'Over 2.5') odds = match.odds.over25;
      else if (leg.selection === 'Under 2.5') odds = match.odds.under25;
    } else if (leg.market === 'O/U 1.5') {
      if (leg.selection === 'Over 1.5') odds = match.odds.over15 ?? 0;
      else if (leg.selection === 'Under 1.5') odds = match.odds.under15 ?? 0;
    } else if (leg.market === 'O/U 3.5') {
      if (leg.selection === 'Over 3.5') odds = match.odds.over35 ?? 0;
      else if (leg.selection === 'Under 3.5') odds = match.odds.under35 ?? 0;
    } else if (leg.market === 'BTTS') {
      if (leg.selection === 'Yes') odds = match.odds.bttsYes;
      else if (leg.selection === 'No') odds = match.odds.bttsNo;
    } else if (leg.market === 'DC') {
      if (leg.selection === '1X') odds = match.odds.doubleChance?.homeDraw ?? 0;
      else if (leg.selection === '12') odds = match.odds.doubleChance?.homeAway ?? 0;
      else if (leg.selection === 'X2') odds = match.odds.doubleChance?.drawAway ?? 0;
    }
    if (odds <= 1) throw new ApiError('Invalid market selection.');
    verifiedLegs.push({
      matchId: match.id,
      matchLabel: `${match.homeTeam} vs ${match.awayTeam}`,
      league: match.league,
      leagueFile: match.leagueFile || leagueFileForName(match.league),
      market: leg.market,
      selection: leg.selection,
      odds,
      kickoff: match.kickoff,
      kickoffIso: match.kickoffIso,
    });
  }

  const mode: 'single' | 'accumulator' =
    body.betType === 'accumulator' && verifiedLegs.length > 1 ? 'accumulator' : 'single';
  const totalOdds =
    mode === 'accumulator'
      ? Math.round(verifiedLegs.reduce((acc, l) => acc * l.odds, 1) * 100) / 100
      : verifiedLegs[0].odds;
  const legsToStore = mode === 'accumulator' ? verifiedLegs : [verifiedLegs[0]];
  const potentialPayoutEgp = roundMoney(stake * totalOdds);

  return { stake, mode, legs: legsToStore, totalOdds, potentialPayoutEgp };
}

export function rollSportsSettlementOutcome(totalOdds: number): boolean {
  const impliedWinProb = Math.min(0.85, Math.max(0.05, 0.9 / totalOdds));
  const r = randomIntRange(0, 10000) / 10000;
  return r < impliedWinProb;
}
