import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AppConfig,
  PlaybetStoreData,
  PublicUser,
  SportMatch,
  TransactionRecord,
  UserRecord,
} from './types.ts';
import { roundMoney } from './engine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'playbet-store.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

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
      subtitle: 'Deposit directly via Vodafone Cash, back Premier League & Egyptian Premier League odds, or play instant arcade originals.',
      ctaLabel: 'Explore Casino',
      kickerAr: 'محفظة فودافون كاش الفورية',
      titleAr: 'مباريات مباشرة وألعاب أصلية عادلة 60/40',
      subtitleAr: 'أودع عبر فودافون كاش، راهن على الدوري الإنجليزي والمصري، أو العب ألعاب الكازينو الفورية.',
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

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function toPublicUser(u: UserRecord): PublicUser {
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
  const digits = crypto.randomInt(100000, 999999);
  return `PB-${digits}`;
}

function defaultStore(): PlaybetStoreData {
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

class PlaybetStore {
  public data: PlaybetStoreData;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    ensureDirs();
    this.data = this.load();
    this.syncEnvOwnerIfConfigured();
  }

  private load(): PlaybetStoreData {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PlaybetStoreData>;
        const base = defaultStore();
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
      }
    } catch (err) {
      console.error('Failed to read Playbet store, initializing defaults:', err);
    }
    const fresh = defaultStore();
    this.saveImmediate(fresh);
    return fresh;
  }

  private syncEnvOwnerIfConfigured(): void {
    const envEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
    const envPass = process.env.OWNER_PASSWORD;
    if (!envEmail || !envPass || envPass.length < 6) return;

    const existing = this.data.users.find((u) => u.identifier === envEmail);
    const { salt, hash } = hashPassword(envPass);
    if (existing) {
      existing.role = 'owner';
      existing.passwordSalt = salt;
      existing.passwordHash = hash;
    } else {
      this.data.users.push({
        id: crypto.randomUUID(),
        playerId: 'PB-000001',
        identifier: envEmail,
        displayName: 'Owner',
        phone: this.data.config.vodafoneCashNumber || '01000000000',
        role: 'owner',
        balanceEgp: 5000,
        passwordSalt: salt,
        passwordHash: hash,
        language: 'en',
        createdAt: new Date().toISOString(),
      });
    }
    this.saveImmediate(this.data);
  }

  public hasOwner(): boolean {
    return this.data.users.some((u) => u.role === 'owner');
  }

  public nextNonce(): number {
    this.data.nonceCounter += 1;
    return this.data.nonceCounter;
  }

  public addTransaction(
    user: UserRecord,
    type: TransactionRecord['type'],
    amountEgp: number,
    status: TransactionRecord['status'],
    title: string,
    meta?: string
  ): TransactionRecord {
    const tx: TransactionRecord = {
      id: `tx_${crypto.randomBytes(6).toString('hex')}`,
      userId: user.id,
      type,
      amountEgp: roundMoney(amountEgp),
      balanceAfterEgp: roundMoney(user.balanceEgp),
      status,
      title,
      meta,
      createdAt: new Date().toISOString(),
    };
    this.data.transactions.unshift(tx);
    if (this.data.transactions.length > 2000) {
      this.data.transactions.length = 2000;
    }
    return tx;
  }

  public save(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveImmediate(this.data);
    }, 50);
  }

  public saveImmediate(data: PlaybetStoreData = this.data): void {
    ensureDirs();
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  }
}

export const store = new PlaybetStore();

export function saveScreenshotDataUrl(dataUrl: string): string | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return null;
  ensureDirs();
  const filename = `receipt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  fs.writeFileSync(resolved, buf);
  return filename;
}
