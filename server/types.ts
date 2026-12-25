export type UserRole = 'player' | 'owner';

export interface UserRecord {
  id: string;
  playerId: string;
  identifier: string; // email or phone normalized lowercase
  displayName: string;
  phone: string;
  role: UserRole;
  balanceEgp: number;
  passwordSalt: string;
  passwordHash: string;
  language: 'en' | 'ar';
  createdAt: string;
}

export interface PublicUser {
  id: string;
  playerId: string;
  identifier: string;
  displayName: string;
  phone: string;
  role: UserRole;
  balanceEgp: number;
  language: 'en' | 'ar';
  createdAt: string;
}

export type GameKey =
  | 'crash'
  | 'mines'
  | 'dice'
  | 'wheel'
  | 'limbo'
  | 'plinko'
  | 'roulette'
  | 'blackjack'
  | 'brickhouse'
  | 'hilo'
  | 'tower'
  | 'keno'
  | 'baccarat'
  | 'videopoker'
  | 'scratch';

export interface AppConfig {
  brandName: string;
  brandTagline: string;
  accentColor: string;
  bgColor: string;
  cardColor: string;
  vodafoneCashNumber: string;
  vodafoneCashName: string;
  minDepositEgp: number;
  minWithdrawEgp: number;
  promoBanner: {
    enabled: boolean;
    kicker: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    kickerAr: string;
    titleAr: string;
    subtitleAr: string;
  };
  games: {
    crash: { enabled: boolean; winRate: number; minBet: number; maxBet: number };
    mines: { enabled: boolean; winRate: number; minBet: number; maxBet: number };
    dice: { enabled: boolean; winRate: number; minBet: number; maxBet: number };
    wheel: { enabled: boolean; winRate: number; minBet: number; maxBet: number };
  };
}

export type TxType = 'deposit' | 'withdrawal' | 'casino_bet' | 'casino_win' | 'sports_bet' | 'sports_win' | 'refund';
export type TxStatus = 'Pending' | 'Approved' | 'Completed' | 'Rejected' | 'Settled';

export interface WalletRequest {
  id: string;
  userId: string;
  playerId: string;
  userName: string;
  kind: 'deposit' | 'withdrawal';
  amountEgp: number;
  phoneNumber: string;
  reference: string;
  screenshotFile?: string;
  status: 'Pending' | 'Approved' | 'Completed' | 'Rejected';
  ownerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TxType;
  amountEgp: number;
  balanceAfterEgp: number;
  status: TxStatus;
  title: string;
  meta?: string;
  createdAt: string;
}

export interface FairnessLog {
  id: string;
  userId: string;
  game: GameKey;
  betAmount: number;
  payoutAmount: number;
  multiplier: number;
  won: boolean;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  winRatePct: number;
  resultSummary: string;
  createdAt: string;
}

export interface ActiveCrashRound {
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

export interface ActiveMinesRound {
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

export interface SportMatch {
  id: string;
  league: 'Premier League' | 'La Liga' | 'Champions League' | 'Egyptian Premier League';
  leagueAr: string;
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  awayShort: string;
  isLive: boolean;
  minute?: number;
  homeScore: number;
  awayScore: number;
  kickoff: string;
  odds: {
    home: number;
    draw: number;
    away: number;
    over25: number;
    under25: number;
    bttsYes: number;
    bttsNo: number;
  };
}

export interface SportsBetLeg {
  matchId: string;
  matchLabel: string;
  league: string;
  market: '1X2' | 'O/U 2.5' | 'BTTS';
  selection: string;
  odds: number;
}

export interface SportsBetRecord {
  id: string;
  userId: string;
  playerId: string;
  betType: 'single' | 'accumulator';
  legs: SportsBetLeg[];
  stakeEgp: number;
  totalOdds: number;
  potentialPayoutEgp: number;
  status: 'Open' | 'Won' | 'Lost';
  payoutEgp: number;
  createdAt: string;
  settledAt?: string;
}

export interface PlaybetStoreData {
  config: AppConfig;
  users: UserRecord[];
  walletRequests: WalletRequest[];
  transactions: TransactionRecord[];
  fairnessLogs: FairnessLog[];
  activeCrashRounds: ActiveCrashRound[];
  activeMinesRounds: ActiveMinesRound[];
  sportsBets: SportsBetRecord[];
  matches: SportMatch[];
  nonceCounter: number;
}
