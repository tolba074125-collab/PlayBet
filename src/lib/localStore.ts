import type {
  AppConfig,
  FairnessLog,
  PublicUser,
  SportMatch,
  SportsBetRecord,
  TransactionRecord,
  UserRole,
  WalletRequest,
  Lang,
} from '../types';
import { randomBytesHex, randomIntRange } from './fairCrypto';
import { roundMoney } from './engines';

export interface StoredUserRecord {
  id: string;
  playerId: string;
  identifier: string;
  displayName: string;
  phone: string;
  role: UserRole;
  balanceEgp: number;
  passwordSalt: string;
  passwordHash: string;
  language: Lang;
  createdAt: string;
}

export interface CrashRoundRecord {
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

export interface MinesRoundRecord {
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

export interface PlaybetLocalStoreData {
  config: AppConfig;
  users: StoredUserRecord[];
  walletRequests: WalletRequest[];
  transactions: TransactionRecord[];
  fairnessLogs: FairnessLog[];
  activeCrashRounds: CrashRoundRecord[];
  activeMinesRounds: MinesRoundRecord[];
  sportsBets: SportsBetRecord[];
  matches: SportMatch[];
  nonceCounter: number;
}

const STORE_KEY = 'playbet_local_store_v1';
const SESSION_KEY = 'playbet_session_uid_v1';
const RECEIPTS_KEY = 'playbet_receipts_v1';

export function getInitialConfig(): AppConfig {
  return {
    brandName: 'Playbet',
    brandTagline: 'Sportsbook & Instant Casino',
    accentColor: '#10B981',
    bgColor: '#0F1923',
    cardColor: '#1E2B37',
    vodafoneCashNumber: '01091032654',
    vodafoneCashName: 'Playbet Treasury',
    minDepositEgp: 50,
    minWithdrawEgp: 100,
    promoBanner: {
      enabled: true,
      kicker: 'Vodafone Cash Instant Wallet',
      title: 'Live Football & 60/40 Provably Fair Originals',
      subtitle:
        'Deposit directly via Vodafone Cash, back Premier League & Egyptian Premier League odds, or play instant arcade originals.',
      ctaLabel: 'Explore Casino',
      kickerAr: 'محفظة فودافون كاش الفورية',
      titleAr: 'مباريات مباشرة وألعاب أصلية عادلة 60/40',
      subtitleAr:
        'أودع عبر فودافون كاش، راهن على الدوري الإنجليزي والمصري، أو العب ألعاب الكازينو الفورية.',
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
  return [
    {
      id: 'm-epl-1',
      league: 'Egyptian Premier League',
      leagueAr: 'الدوري المصري الممتاز',
      homeTeam: 'Al Ahly',
      awayTeam: 'Zamalek',
      homeShort: 'AHL',
      awayShort: 'ZAM',
      isLive: true,
      minute: 62,
      homeScore: 1,
      awayScore: 1,
      kickoff: 'Live · Cairo Stadium',
      odds: { home: 2.05, draw: 3.15, away: 3.65, over25: 1.88, under25: 1.92, bttsYes: 1.62, bttsNo: 2.25 },
    },
    {
      id: 'm-epl-2',
      league: 'Egyptian Premier League',
      leagueAr: 'الدوري المصري الممتاز',
      homeTeam: 'Pyramids FC',
      awayTeam: 'Al Masry',
      homeShort: 'PYR',
      awayShort: 'MAS',
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: 'Today · 21:00',
      odds: { home: 1.72, draw: 3.55, away: 4.9, over25: 1.95, under25: 1.85, bttsYes: 1.9, bttsNo: 1.88 },
    },
    {
      id: 'm-pl-1',
      league: 'Premier League',
      leagueAr: 'الدوري الإنجليزي الممتاز',
      homeTeam: 'Arsenal',
      awayTeam: 'Manchester City',
      homeShort: 'ARS',
      awayShort: 'MCI',
      isLive: true,
      minute: 38,
      homeScore: 1,
      awayScore: 0,
      kickoff: 'Live · Emirates',
      odds: { home: 2.28, draw: 3.4, away: 2.95, over25: 1.78, under25: 2.05, bttsYes: 1.68, bttsNo: 2.15 },
    },
    {
      id: 'm-pl-2',
      league: 'Premier League',
      leagueAr: 'الدوري الإنجليزي الممتاز',
      homeTeam: 'Liverpool',
      awayTeam: 'Chelsea',
      homeShort: 'LIV',
      awayShort: 'CHE',
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: 'Today · 22:30',
      odds: { home: 1.64, draw: 4.1, away: 4.85, over25: 1.6, under25: 2.32, bttsYes: 1.65, bttsNo: 2.2 },
    },
    {
      id: 'm-ll-1',
      league: 'La Liga',
      leagueAr: 'الدوري الإسباني',
      homeTeam: 'Real Madrid',
      awayTeam: 'Barcelona',
      homeShort: 'RMA',
      awayShort: 'BAR',
      isLive: true,
      minute: 74,
      homeScore: 2,
      awayScore: 1,
      kickoff: 'Live · Bernabéu',
      odds: { home: 1.58, draw: 4.2, away: 5.1, over25: 1.38, under25: 3.05, bttsYes: 1.42, bttsNo: 2.8 },
    },
    {
      id: 'm-ll-2',
      league: 'La Liga',
      leagueAr: 'الدوري الإسباني',
      homeTeam: 'Atletico Madrid',
      awayTeam: 'Sevilla',
      homeShort: 'ATM',
      awayShort: 'SEV',
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: 'Tomorrow · 19:30',
      odds: { home: 1.54, draw: 3.95, away: 6.2, over25: 2.02, under25: 1.8, bttsYes: 2.08, bttsNo: 1.74 },
    },
    {
      id: 'm-ucl-1',
      league: 'Champions League',
      leagueAr: 'دوري أبطال أوروبا',
      homeTeam: 'Bayern Munich',
      awayTeam: 'Paris SG',
      homeShort: 'BAY',
      awayShort: 'PSG',
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: 'Tomorrow · 22:00',
      odds: { home: 1.92, draw: 3.8, away: 3.55, over25: 1.55, under25: 2.45, bttsYes: 1.52, bttsNo: 2.48 },
    },
    {
      id: 'm-ucl-2',
      league: 'Champions League',
      leagueAr: 'دوري أبطال أوروبا',
      homeTeam: 'Inter Milan',
      awayTeam: 'AC Milan',
      homeShort: 'INT',
      awayShort: 'ACM',
      isLive: false,
      homeScore: 0,
      awayScore: 0,
      kickoff: 'Thu · 22:00',
      odds: { home: 2.1, draw: 3.3, away: 3.45, over25: 1.94, under25: 1.86, bttsYes: 1.82, bttsNo: 1.98 },
    },
  ];
}

function defaultStore(): PlaybetLocalStoreData {
  return {
    config: getInitialConfig(),
    users: [],
    walletRequests: [],
    transactions: [],
    fairnessLogs: [],
    activeCrashRounds: [],
    activeMinesRounds: [],
    sportsBets: [],
    matches: getInitialMatches(),
    nonceCounter: 1000,
  };
}

export function loadLocalStore(): PlaybetLocalStoreData {
  const base = defaultStore();
  if (typeof window === 'undefined' || !window.localStorage) return base;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) {
      saveLocalStore(base);
      return base;
    }
    const parsed = JSON.parse(raw) as Partial<PlaybetLocalStoreData>;
    return {
      ...base,
      ...parsed,
      config: {
        ...base.config,
        ...(parsed.config ?? {}),
        promoBanner: {
          ...base.config.promoBanner,
          ...(parsed.config?.promoBanner ?? {}),
        },
        games: {
          crash: { ...base.config.games.crash, ...(parsed.config?.games?.crash ?? {}) },
          mines: { ...base.config.games.mines, ...(parsed.config?.games?.mines ?? {}) },
          dice: { ...base.config.games.dice, ...(parsed.config?.games?.dice ?? {}) },
          wheel: { ...base.config.games.wheel, ...(parsed.config?.games?.wheel ?? {}) },
        },
      },
      matches: parsed.matches && parsed.matches.length > 0 ? parsed.matches : getInitialMatches(),
    };
  } catch {
    return base;
  }
}

export function saveLocalStore(data: PlaybetLocalStoreData): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch {
    // Trim oldest logs if localStorage approaches quota
    try {
      const trimmed: PlaybetLocalStoreData = {
        ...data,
        transactions: data.transactions.slice(0, 500),
        fairnessLogs: data.fairnessLogs.slice(0, 200),
        activeCrashRounds: data.activeCrashRounds.slice(0, 30),
        activeMinesRounds: data.activeMinesRounds.slice(0, 30),
      };
      window.localStorage.setItem(STORE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage failure
    }
  }
}

export function getSessionUserId(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setSessionUserId(uid: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (uid) window.localStorage.setItem(SESSION_KEY, uid);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function toPublicUser(u: StoredUserRecord): PublicUser {
  return {
    id: u.id,
    playerId: u.playerId,
    identifier: u.identifier,
    displayName: u.displayName,
    phone: u.phone,
    role: u.role,
    balanceEgp: roundMoney(u.balanceEgp),
    language: u.language,
    createdAt: u.createdAt,
  };
}

export function generatePlayerId(): string {
  return `PB-${randomIntRange(100000, 999999)}`;
}

export function addTransaction(
  data: PlaybetLocalStoreData,
  user: StoredUserRecord,
  type: TransactionRecord['type'],
  amountEgp: number,
  status: TransactionRecord['status'],
  title: string,
  meta?: string
): TransactionRecord {
  const tx: TransactionRecord = {
    id: `tx_${randomBytesHex(6)}`,
    userId: user.id,
    type,
    amountEgp: roundMoney(amountEgp),
    balanceAfterEgp: roundMoney(user.balanceEgp),
    status,
    title,
    meta,
    createdAt: new Date().toISOString(),
  };
  data.transactions.unshift(tx);
  if (data.transactions.length > 1000) {
    data.transactions.length = 1000;
  }
  return tx;
}

export function saveScreenshotDataUrl(dataUrl: string): string | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `receipt_${Date.now()}_${randomBytesHex(6)}.${ext}`;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(RECEIPTS_KEY);
      const map: Record<string, string> = raw ? JSON.parse(raw) : {};
      map[filename] = dataUrl;
      const keys = Object.keys(map);
      if (keys.length > 25) {
        for (const k of keys.slice(0, keys.length - 25)) {
          delete map[k];
        }
      }
      window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(map));
    } catch {
      // Fallback: if single image exceeds quota, clear old receipts and retry once
      try {
        window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify({ [filename]: dataUrl }));
      } catch {
        return null;
      }
    }
  }
  return filename;
}

export function getReceiptDataUrl(filename: string | undefined): string | null {
  if (!filename) return null;
  if (filename.startsWith('data:image/')) return filename;
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(RECEIPTS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[filename] ?? null;
  } catch {
    return null;
  }
}
