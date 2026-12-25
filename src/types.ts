export type UserRole = 'player' | 'owner';
export type Lang = 'en' | 'ar';
export type NavTab = 'home' | 'sports' | 'casino' | 'wallet' | 'settings';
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

export interface PublicUser {
  id: string;
  playerId: string;
  identifier: string;
  displayName: string;
  phone: string;
  role: UserRole;
  balanceEgp: number;
  language: Lang;
  createdAt: string;
}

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
  type: 'deposit' | 'withdrawal' | 'casino_bet' | 'casino_win' | 'sports_bet' | 'sports_win' | 'refund';
  amountEgp: number;
  balanceAfterEgp: number;
  status: 'Pending' | 'Approved' | 'Completed' | 'Rejected' | 'Settled';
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

export interface BetSlipLeg {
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
  legs: BetSlipLeg[];
  stakeEgp: number;
  totalOdds: number;
  potentialPayoutEgp: number;
  status: 'Open' | 'Won' | 'Lost';
  payoutEgp: number;
  createdAt: string;
  settledAt?: string;
}

export interface OwnerStats {
  pendingDepositsCount: number;
  pendingDepositsVolume: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsVolume: number;
  totalPlayers: number;
  totalLiabilityEgp: number;
  totalRoundsPlayed: number;
  playerWinsCount: number;
}
