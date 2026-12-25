import type {
  AppConfig,
  BetSlipLeg,
  GameKey,
} from '../types';
import {
  generateServerSeed,
  generateUuid,
  hashPassword,
  randomBytesHex,
  randomIntRange,
  sha256,
  verifyPassword,
} from './fairCrypto';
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
  addTransaction,
  generatePlayerId,
  getSessionUserId,
  loadLocalStore,
  saveLocalStore,
  saveScreenshotDataUrl,
  setSessionUserId,
  toPublicUser,
  type PlaybetLocalStoreData,
  type StoredUserRecord,
} from './localStore';

export class LocalApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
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

const activeBlackjack = new Map<string, ActiveBlackjackRound>();
const activeHiLo = new Map<string, ActiveHiLoRound>();
const activeTower = new Map<string, ActiveTowerRound>();
const activePoker = new Map<string, ActivePokerRound>();

function nextNonce(data: PlaybetLocalStoreData): number {
  data.nonceCounter += 1;
  return data.nonceCounter;
}

function hasOwner(data: PlaybetLocalStoreData): boolean {
  return data.users.some((u) => u.role === 'owner');
}

function requireUser(data: PlaybetLocalStoreData, tokenUid: string | null): StoredUserRecord {
  const uid = tokenUid || getSessionUserId();
  if (!uid) throw new LocalApiError('Please sign in to continue.', 401);
  const user = data.users.find((u) => u.id === uid);
  if (!user) throw new LocalApiError('Account session expired.', 401);
  return user;
}

function requireOwnerUser(data: PlaybetLocalStoreData, tokenUid: string | null): StoredUserRecord {
  const user = requireUser(data, tokenUid);
  if (user.role !== 'owner') throw new LocalApiError('Owner access required.', 403);
  return user;
}

function isValidHexColor(str: unknown): str is string {
  return typeof str === 'string' && /^#[0-9A-Fa-f]{6}$/.test(str.trim());
}

function applySafeConfigPatch(
  current: AppConfig,
  patch: Record<string, unknown>
): { next: AppConfig; changes: string[] } {
  const next: AppConfig = structuredClone(current);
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
    if (cleaned.length >= 10) {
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

  return { next, changes };
}

function validateBetAmount(
  data: PlaybetLocalStoreData,
  raw: unknown,
  gameKey: keyof AppConfig['games'],
  user: StoredUserRecord
): number {
  const cfg = data.config.games[gameKey];
  if (!cfg.enabled) {
    throw new LocalApiError(`${gameKey.toUpperCase()} is currently paused by the administrator.`);
  }
  const amount = roundMoney(Number(raw));
  if (!Number.isFinite(amount) || amount <= 0) throw new LocalApiError('Enter a valid bet amount.');
  if (amount < cfg.minBet) throw new LocalApiError(`Minimum bet is ${cfg.minBet} EGP.`);
  if (amount > cfg.maxBet) throw new LocalApiError(`Maximum bet is ${cfg.maxBet} EGP.`);
  if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance. Deposit via Vodafone Cash.');
  return amount;
}

function parseOwnerCommand(command: string): Record<string, unknown> {
  const lower = command.toLowerCase();
  const updates: Record<string, unknown> = {};

  // Vodafone Cash number
  const phoneMatch = command.match(/(?:\+?2?01[0125]\d{8}|\b0\d{9,13}\b)/);
  if (phoneMatch && /(vodafone|number|wallet|cash|رقم|فودافون|محفظة)/i.test(command)) {
    updates.vodafoneCashNumber = phoneMatch[0];
  } else if (phoneMatch && command.trim().length < 24) {
    updates.vodafoneCashNumber = phoneMatch[0];
  }

  // Accent / Theme Hex colors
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

  // Games enable/disable & winRate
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

  // Min deposit / withdraw
  const depMatch = command.match(/(?:min\s*deposit|الحد الأدنى للإيداع)[^\d]{0,10}(\d+)/i);
  if (depMatch) updates.minDepositEgp = Number(depMatch[1]);
  const wdMatch = command.match(/(?:min\s*withdraw\w*|الحد الأدنى للسحب)[^\d]{0,10}(\d+)/i);
  if (wdMatch) updates.minWithdrawEgp = Number(wdMatch[1]);

  // Promo banner visibility or headline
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

export async function handleLocalApi<T>(
  path: string,
  options: RequestInit = {},
  tokenUid: string | null = null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body: Record<string, unknown> =
    typeof options.body === 'string' && options.body.trim()
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : {};

  const data = loadLocalStore();

  // ---------------- Public Config ----------------
  if (path === '/api/config' && method === 'GET') {
    return { config: data.config, ownerClaimed: hasOwner(data) } as T;
  }

  // ---------------- Auth ----------------
  if (path === '/api/auth/register' && method === 'POST') {
    const { identifier, displayName, phone, password } = body;
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      throw new LocalApiError('Enter a valid email address or phone number.');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new LocalApiError('Password must be at least 6 characters.');
    }
    const cleanId = identifier.trim().toLowerCase();
    if (data.users.some((u) => u.identifier === cleanId)) {
      throw new LocalApiError('An account with this email or phone already exists.', 409);
    }
    const { salt, hash } = hashPassword(password);
    const cleanPhone =
      typeof phone === 'string' && phone.trim()
        ? phone.trim().slice(0, 20)
        : cleanId.replace(/[^\d+]/g, '').slice(0, 20);
    const cleanName =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 40)
        : cleanId.split('@')[0];

    let playerId = generatePlayerId();
    while (data.users.some((u) => u.playerId === playerId)) playerId = generatePlayerId();

    const user: StoredUserRecord = {
      id: generateUuid(),
      playerId,
      identifier: cleanId,
      displayName: cleanName,
      phone: cleanPhone || '01000000000',
      role: 'player',
      balanceEgp: 0,
      passwordSalt: salt,
      passwordHash: hash,
      language: 'en',
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    saveLocalStore(data);
    setSessionUserId(user.id);
    return { token: user.id, user: toPublicUser(user) } as T;
  }

  if (path === '/api/auth/bootstrap-owner' && method === 'POST') {
    if (hasOwner(data)) {
      throw new LocalApiError('Owner account has already been claimed. Please sign in.', 403);
    }
    const { identifier, displayName, phone, password, vodafoneCashNumber } = body;
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      throw new LocalApiError('Enter a valid owner email or phone number.');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new LocalApiError('Owner password must be at least 6 characters.');
    }
    const cleanId = identifier.trim().toLowerCase();
    if (data.users.some((u) => u.identifier === cleanId)) {
      throw new LocalApiError('That email or phone is already registered.', 409);
    }
    const { salt, hash } = hashPassword(password);
    if (typeof vodafoneCashNumber === 'string' && vodafoneCashNumber.replace(/\D/g, '').length >= 10) {
      data.config.vodafoneCashNumber = vodafoneCashNumber.replace(/[^\d+]/g, '').slice(0, 15);
    }

    const user: StoredUserRecord = {
      id: generateUuid(),
      playerId: 'PB-000001',
      identifier: cleanId,
      displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 40) : 'Playbet Owner',
      phone: typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 20) : data.config.vodafoneCashNumber,
      role: 'owner',
      balanceEgp: 10000,
      passwordSalt: salt,
      passwordHash: hash,
      language: 'en',
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    addTransaction(data, user, 'deposit', 10000, 'Completed', 'Owner Treasury Balance', 'Admin Setup');
    saveLocalStore(data);
    setSessionUserId(user.id);
    return { token: user.id, user: toPublicUser(user), config: data.config } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const { identifier, password } = body;
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      throw new LocalApiError('Enter both email/phone and password.');
    }
    const cleanId = identifier.trim().toLowerCase();
    const user = data.users.find((u) => u.identifier === cleanId);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      throw new LocalApiError('Invalid credentials. Please try again.', 401);
    }
    setSessionUserId(user.id);
    return { token: user.id, user: toPublicUser(user) } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    setSessionUserId(null);
    return { ok: true } as T;
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const user = requireUser(data, tokenUid);
    return {
      user: toPublicUser(user),
      config: data.config,
      ownerClaimed: hasOwner(data),
    } as T;
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    const user = requireUser(data, tokenUid);
    const { displayName, phone, language } = body;
    if (typeof displayName === 'string' && displayName.trim().length >= 2) {
      user.displayName = displayName.trim().slice(0, 40);
    }
    if (typeof phone === 'string' && phone.trim().length >= 6) {
      user.phone = phone.trim().slice(0, 20);
    }
    if (language === 'en' || language === 'ar') {
      user.language = language;
    }
    saveLocalStore(data);
    return { user: toPublicUser(user) } as T;
  }

  if (path === '/api/auth/change-password' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const { currentPassword, newPassword } = body;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      throw new LocalApiError('Current and new passwords are required.');
    }
    if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      throw new LocalApiError('Current password is incorrect.', 401);
    }
    if (newPassword.length < 6) {
      throw new LocalApiError('New password must be at least 6 characters.');
    }
    const { salt, hash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    saveLocalStore(data);
    return { ok: true } as T;
  }

  // ---------------- Wallet ----------------
  if (path === '/api/wallet' && method === 'GET') {
    const user = requireUser(data, tokenUid);
    const requests = data.walletRequests.filter((r) => r.userId === user.id).slice(0, 60);
    const transactions = data.transactions.filter((tx) => tx.userId === user.id).slice(0, 100);
    return {
      user: toPublicUser(user),
      vodafoneCashNumber: data.config.vodafoneCashNumber,
      vodafoneCashName: data.config.vodafoneCashName,
      minDepositEgp: data.config.minDepositEgp,
      minWithdrawEgp: data.config.minWithdrawEgp,
      requests,
      transactions,
    } as T;
  }

  if (path === '/api/wallet/deposit' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const { amountEgp, phoneNumber, reference, screenshotDataUrl } = body;
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < data.config.minDepositEgp) {
      throw new LocalApiError(`Minimum deposit is ${data.config.minDepositEgp} EGP.`);
    }
    if (amount > 250000) {
      throw new LocalApiError('Single deposit limit is 250,000 EGP.');
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      throw new LocalApiError('Enter your sending Vodafone Cash phone number.');
    }
    let screenshotFile: string | undefined;
    if (typeof screenshotDataUrl === 'string' && screenshotDataUrl.startsWith('data:image/')) {
      const saved = saveScreenshotDataUrl(screenshotDataUrl);
      if (!saved) {
        throw new LocalApiError('Screenshot must be a PNG, JPG, or WebP under 5 MB.');
      }
      screenshotFile = saved;
    }
    const cleanRef = typeof reference === 'string' ? reference.trim().slice(0, 100) : '';
    if (!cleanRef && !screenshotFile) {
      throw new LocalApiError('Upload a transfer screenshot or enter a transaction reference.');
    }

    const request = {
      id: `dep_${randomBytesHex(5)}`,
      userId: user.id,
      playerId: user.playerId,
      userName: user.displayName,
      kind: 'deposit' as const,
      amountEgp: amount,
      phoneNumber: cleanPhone,
      reference: cleanRef || 'Screenshot attached',
      screenshotFile,
      status: 'Pending' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    data.walletRequests.unshift(request);
    addTransaction(data, user, 'deposit', amount, 'Pending', 'Vodafone Cash Deposit', `From ${cleanPhone}`);
    saveLocalStore(data);
    return { request, user: toPublicUser(user) } as T;
  }

  if (path === '/api/wallet/withdraw' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const { amountEgp, phoneNumber } = body;
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < data.config.minWithdrawEgp) {
      throw new LocalApiError(`Minimum withdrawal is ${data.config.minWithdrawEgp} EGP.`);
    }
    if (amount > user.balanceEgp) {
      throw new LocalApiError('Withdrawal amount exceeds your available balance.');
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      throw new LocalApiError('Enter your receiving Vodafone Cash phone number.');
    }

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const request = {
      id: `wd_${randomBytesHex(5)}`,
      userId: user.id,
      playerId: user.playerId,
      userName: user.displayName,
      kind: 'withdrawal' as const,
      amountEgp: amount,
      phoneNumber: cleanPhone,
      reference: 'Escrow held pending transfer',
      status: 'Pending' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    data.walletRequests.unshift(request);
    addTransaction(data, user, 'withdrawal', -amount, 'Pending', 'Vodafone Cash Withdrawal', `To ${cleanPhone}`);
    saveLocalStore(data);
    return { request, user: toPublicUser(user) } as T;
  }

  // ---------------- Owner Panel ----------------
  if (path === '/api/owner/overview' && method === 'GET') {
    requireOwnerUser(data, tokenUid);
    const requests = data.walletRequests.slice(0, 150);
    const pendingDeposits = requests.filter((r) => r.kind === 'deposit' && r.status === 'Pending');
    const pendingWithdrawals = requests.filter((r) => r.kind === 'withdrawal' && r.status === 'Pending');
    const totalPlayers = data.users.filter((u) => u.role === 'player').length;
    const totalLiabilityEgp = roundMoney(
      data.users.reduce((sum, u) => sum + (u.role === 'player' ? u.balanceEgp : 0), 0)
    );
    return {
      config: data.config,
      requests,
      stats: {
        pendingDepositsCount: pendingDeposits.length,
        pendingDepositsVolume: roundMoney(pendingDeposits.reduce((s, r) => s + r.amountEgp, 0)),
        pendingWithdrawalsCount: pendingWithdrawals.length,
        pendingWithdrawalsVolume: roundMoney(pendingWithdrawals.reduce((s, r) => s + r.amountEgp, 0)),
        totalPlayers,
        totalLiabilityEgp,
        totalRoundsPlayed: data.fairnessLogs.length,
        playerWinsCount: data.fairnessLogs.filter((l) => l.won).length,
      },
      recentCasinoRounds: data.fairnessLogs.slice(0, 30),
    } as T;
  }

  const ownerReqMatch = /^\/api\/owner\/requests\/([^/]+)\/action$/.exec(path);
  if (ownerReqMatch && method === 'POST') {
    requireOwnerUser(data, tokenUid);
    const reqId = ownerReqMatch[1];
    const { action, note } = body;
    if (action !== 'approve' && action !== 'reject') {
      throw new LocalApiError('Action must be approve or reject.');
    }
    const wr = data.walletRequests.find((r) => r.id === reqId);
    if (!wr) throw new LocalApiError('Request not found.', 404);
    if (wr.status !== 'Pending') throw new LocalApiError(`Request is already ${wr.status}.`, 409);
    const targetUser = data.users.find((u) => u.id === wr.userId);
    if (!targetUser) throw new LocalApiError('User record not found.', 404);

    wr.updatedAt = new Date().toISOString();
    wr.ownerNote = typeof note === 'string' ? note.trim().slice(0, 120) : undefined;

    if (wr.kind === 'deposit') {
      if (action === 'approve') {
        wr.status = 'Approved';
        targetUser.balanceEgp = roundMoney(targetUser.balanceEgp + wr.amountEgp);
        addTransaction(data, targetUser, 'deposit', wr.amountEgp, 'Approved', 'Deposit Approved', `Vodafone Cash · ${wr.phoneNumber}`);
      } else {
        wr.status = 'Rejected';
        addTransaction(data, targetUser, 'deposit', wr.amountEgp, 'Rejected', 'Deposit Rejected', wr.ownerNote || 'Verification failed');
      }
    } else {
      if (action === 'approve') {
        wr.status = 'Completed';
        addTransaction(data, targetUser, 'withdrawal', -wr.amountEgp, 'Completed', 'Withdrawal Completed', `Sent to ${wr.phoneNumber}`);
      } else {
        wr.status = 'Rejected';
        targetUser.balanceEgp = roundMoney(targetUser.balanceEgp + wr.amountEgp);
        addTransaction(data, targetUser, 'refund', wr.amountEgp, 'Approved', 'Withdrawal Refunded', wr.ownerNote || 'Request rejected');
      }
    }

    saveLocalStore(data);
    return { request: wr, playerBalanceEgp: targetUser.balanceEgp } as T;
  }

  if (path === '/api/owner/config' && method === 'PATCH') {
    requireOwnerUser(data, tokenUid);
    const { next, changes } = applySafeConfigPatch(data.config, body);
    data.config = next;
    saveLocalStore(data);
    return { config: data.config, changes } as T;
  }

  if (path === '/api/owner/ai-edit' && method === 'POST') {
    requireOwnerUser(data, tokenUid);
    const cmd = typeof body.command === 'string' ? body.command.trim() : '';
    if (cmd.length < 2) throw new LocalApiError('Enter an instruction for the App Studio.');
    const isAr = /[\u0600-\u06FF]/.test(cmd);
    const updates = parseOwnerCommand(cmd);
    const { next, changes } = applySafeConfigPatch(data.config, updates);
    data.config = next;
    saveLocalStore(data);

    const reply =
      changes.length > 0
        ? isAr
          ? `تم تحديث الإعدادات وحفظها محلياً: ${changes.join('، ')}.`
          : `Updated and saved locally: ${changes.join(', ')}.`
        : isAr
          ? 'لم أتعرف على تغيير محدد. جرّب مثلاً: تغيير رقم فودافون كاش إلى 01091032654 أو ضبط نسبة فوز كراش إلى 42%.'
          : 'No matching setting found in that command. Try e.g. "Change Vodafone number to 01091032654", "Set Crash win rate to 42%", or "Change accent color to #22C55E".';

    return { reply, changes, config: data.config } as T;
  }

  // ---------------- Casino Fairness ----------------
  if (path === '/api/games/fairness' && method === 'GET') {
    const user = requireUser(data, tokenUid);
    const logs = data.fairnessLogs.filter((l) => l.userId === user.id).slice(0, 40);
    return { logs, config: data.config.games } as T;
  }

  // ---------------- 1. Crash ----------------
  if (path === '/api/games/crash/start' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = validateBetAmount(data, body.betAmount, 'crash', user);
    for (const r of data.activeCrashRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'crashed';
    }
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;
    const winRatePct = data.config.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const crashPoint = computeCrashPoint(serverSeed, clientSeed, nonce, winRatePct);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round = {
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
      status: 'active' as const,
    };
    data.activeCrashRounds.unshift(round);
    if (data.activeCrashRounds.length > 200) data.activeCrashRounds.length = 200;
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', 'Crash Bet', `Nonce #${nonce}`);
    saveLocalStore(data);
    return {
      roundId: round.id,
      startedAt: round.startedAt,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/crash/tick' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = data.activeCrashRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round) throw new LocalApiError('Round not found.', 404);
    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (round.status === 'active' && liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: round.userId,
        game: 'crash' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return {
        status: 'crashed',
        multiplier: round.crashPoint,
        crashPoint: round.crashPoint,
        fairness: log,
        user: toPublicUser(user),
      } as T;
    }
    return {
      status: round.status,
      multiplier: round.status === 'cashed_out' ? round.cashoutMultiplier : liveMultiplier,
      crashPoint: round.status === 'active' ? undefined : round.crashPoint,
      elapsedMs,
    } as T;
  }

  if (path === '/api/games/crash/cashout' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = data.activeCrashRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round) throw new LocalApiError('Crash round not found.', 404);
    if (round.status !== 'active') {
      throw new LocalApiError(round.status === 'cashed_out' ? 'Already cashed out.' : 'Round already crashed.', 409);
    }

    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'crash' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return { status: 'crashed', crashPoint: round.crashPoint, fairness: log, user: toPublicUser(user) } as T;
    }

    round.status = 'cashed_out';
    round.cashoutMultiplier = liveMultiplier;
    const payout = roundMoney(round.betAmount * liveMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    addTransaction(data, user, 'casino_win', payout, 'Settled', `Crash Win (${liveMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'crash' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return {
      status: 'cashed_out',
      cashoutMultiplier: liveMultiplier,
      crashPoint: round.crashPoint,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    } as T;
  }

  // ---------------- 2. Mines ----------------
  if (path === '/api/games/mines/start' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = validateBetAmount(data, body.betAmount, 'mines', user);
    const mineCount = Math.min(Math.max(Math.round(Number(body.mineCount || 15)), 3), 20);
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    for (const r of data.activeMinesRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'exploded';
    }

    const winRatePct = data.config.games.mines.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const bombIndices = computeMinePositions(serverSeed, clientSeed, nonce, mineCount);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const round = {
      id: `mn_${randomBytesHex(5)}`,
      userId: user.id,
      betAmount: amount,
      mineCount,
      bombIndices,
      revealedIndices: [] as number[],
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      currentMultiplier: 1.0,
      status: 'active' as const,
      createdAt: new Date().toISOString(),
    };
    data.activeMinesRounds.unshift(round);
    if (data.activeMinesRounds.length > 200) data.activeMinesRounds.length = 200;
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', `Mines Bet (${mineCount} bombs)`, `Nonce #${nonce}`);
    saveLocalStore(data);
    return {
      roundId: round.id,
      mineCount,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      nextMultiplier: computeMinesMultiplier(mineCount, 1, winRatePct),
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/mines/reveal' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = data.activeMinesRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') throw new LocalApiError('No active Mines round found.', 404);
    const index = Math.round(Number(body.index));
    if (!Number.isInteger(index) || index < 0 || index > 24) throw new LocalApiError('Invalid tile index.');
    if (round.revealedIndices.includes(index)) throw new LocalApiError('Tile already revealed.');

    if (round.bombIndices.includes(index)) {
      round.status = 'exploded';
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'mines' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return {
        status: 'exploded',
        hitBomb: index,
        bombIndices: round.bombIndices,
        revealedIndices: round.revealedIndices,
        fairness: log,
        user: toPublicUser(user),
      } as T;
    }

    round.revealedIndices.push(index);
    round.currentMultiplier = computeMinesMultiplier(round.mineCount, round.revealedIndices.length, round.winRatePct);
    const maxSafe = 25 - round.mineCount;

    if (round.revealedIndices.length >= maxSafe) {
      round.status = 'cashed_out';
      const payout = roundMoney(round.betAmount * round.currentMultiplier);
      round.payoutAmount = payout;
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `Mines Cleared (${round.currentMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'mines' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return {
        status: 'cashed_out',
        revealedIndices: round.revealedIndices,
        bombIndices: round.bombIndices,
        currentMultiplier: round.currentMultiplier,
        payoutAmount: payout,
        fairness: log,
        user: toPublicUser(user),
      } as T;
    }

    saveLocalStore(data);
    return {
      status: 'active',
      revealedIndices: round.revealedIndices,
      currentMultiplier: round.currentMultiplier,
      nextMultiplier: computeMinesMultiplier(round.mineCount, round.revealedIndices.length + 1, round.winRatePct),
      potentialPayout: roundMoney(round.betAmount * round.currentMultiplier),
    } as T;
  }

  if (path === '/api/games/mines/cashout' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = data.activeMinesRounds.find((r) => r.id === body.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') throw new LocalApiError('No active Mines round found.', 404);
    if (round.revealedIndices.length === 0) throw new LocalApiError('Reveal at least one safe tile before cashing out.');

    round.status = 'cashed_out';
    const payout = roundMoney(round.betAmount * round.currentMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    addTransaction(data, user, 'casino_win', payout, 'Settled', `Mines Cashout (${round.currentMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'mines' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return {
      status: 'cashed_out',
      bombIndices: round.bombIndices,
      revealedIndices: round.revealedIndices,
      currentMultiplier: round.currentMultiplier,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    } as T;
  }

  // ---------------- 3. Dice ----------------
  if (path === '/api/games/dice/roll' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = validateBetAmount(data, body.betAmount, 'dice', user);
    const direction = body.direction === 'under' ? 'under' : 'over';
    const target = Number(body.target ?? 60);
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    const winRatePct = data.config.games.dice.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const result = computeDiceRoll(serverSeed, clientSeed, nonce, winRatePct, direction, target);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = result.won ? roundMoney(amount * result.multiplier) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `Dice Win (${result.multiplier.toFixed(2)}x)`, `Rolled ${result.roll.toFixed(2)}`);
    } else {
      addTransaction(data, user, 'casino_bet', -amount, 'Settled', `Dice Roll (${direction} ${Math.round(target)})`, `Rolled ${result.roll.toFixed(2)}`);
    }

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'dice' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 4. Wheel & Coin ----------------
  if (path === '/api/games/wheel/play' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = validateBetAmount(data, body.betAmount, 'wheel', user);
    const mode = body.mode === 'coin' ? 'coin' : 'wheel';
    const choice = body.choice === 'tails' ? 'tails' : 'heads';
    const clientSeed =
      typeof body.clientSeed === 'string' && body.clientSeed.trim()
        ? body.clientSeed.trim().slice(0, 48)
        : `pb-${user.playerId}`;

    const winRatePct = data.config.games.wheel.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const result = computeWheelOrFlip(serverSeed, clientSeed, nonce, winRatePct, mode, choice);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = result.won ? roundMoney(amount * result.multiplier) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `${mode === 'wheel' ? 'Lucky Wheel' : 'Coin Flip'} Win (${result.multiplier.toFixed(2)}x)`, `Nonce #${nonce}`);
    } else {
      addTransaction(data, user, 'casino_bet', -amount, 'Settled', `${mode === 'wheel' ? 'Lucky Wheel' : 'Coin Flip'} Bet`, `Nonce #${nonce}`);
    }

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'wheel' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, mode, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 5. Limbo ----------------
  if (path === '/api/games/limbo/play' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) throw new LocalApiError('Bet must be between 10 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const targetMultiplier = Number(body.targetMultiplier ?? 2.0);
    const clientSeed = `pb-${user.playerId}`;
    const winRatePct = data.config.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const result = computeLimboRound(serverSeed, clientSeed, nonce, winRatePct, targetMultiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = result.won ? roundMoney(amount * result.payoutMult) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `Limbo Win (${result.payoutMult.toFixed(2)}x)`, `Rolled ${result.resultMultiplier.toFixed(2)}x`);
    } else {
      addTransaction(data, user, 'casino_bet', -amount, 'Settled', `Limbo Bet (${result.payoutMult.toFixed(2)}x)`, `Crashed ${result.resultMultiplier.toFixed(2)}x`);
    }

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'limbo' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 6. Plinko ----------------
  if (path === '/api/games/plinko/drop' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const rawRows = Number(body.rows);
    const rows: 8 | 12 | 16 = rawRows === 12 ? 12 : rawRows === 16 ? 16 : 8;
    const rawRisk = body.risk;
    const risk: PlinkoRisk = rawRisk === 'high' ? 'high' : rawRisk === 'low' ? 'low' : 'medium';

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const result = computePlinkoDrop(serverSeed, clientSeed, nonce, rows, risk);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = roundMoney(amount * result.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const won = result.multiplier >= 1;
    addTransaction(
      data,
      user,
      won ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      `Plinko (${rows}r · ${risk}) ${result.multiplier}x`,
      `Bucket #${result.bucketIndex + 1}`
    );

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'plinko' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 7. Roulette ----------------
  if (path === '/api/games/roulette/spin' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const rawBets = body.bets;
    if (!Array.isArray(rawBets) || rawBets.length === 0 || rawBets.length > 40) {
      throw new LocalApiError('Place at least one bet on the roulette table.');
    }
    const validTypes = new Set(['red', 'black', 'odd', 'even', 'low', 'high', 'dozen1', 'dozen2', 'dozen3', 'number']);
    const bets: RouletteBetInput[] = [];
    let totalStake = 0;
    for (const b of rawBets) {
      const entry = b as Record<string, unknown>;
      const amt = roundMoney(Number(entry?.amount));
      if (!validTypes.has(String(entry?.type)) || !Number.isFinite(amt) || amt < 5 || amt > 10000) {
        throw new LocalApiError('Invalid roulette bet entry.');
      }
      if (entry.type === 'number') {
        const val = Math.round(Number(entry.value));
        if (!Number.isInteger(val) || val < 0 || val > 36) throw new LocalApiError('Number bet must be between 0 and 36.');
        bets.push({ type: 'number', value: val, amount: amt });
      } else {
        bets.push({ type: entry.type as RouletteBetInput['type'], amount: amt });
      }
      totalStake = roundMoney(totalStake + amt);
    }
    if (totalStake > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance for those chips.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const result = computeRouletteSpin(serverSeed, clientSeed, nonce, bets);
    user.balanceEgp = roundMoney(user.balanceEgp - result.totalStake + result.totalPayout);
    const won = result.totalPayout > 0;
    addTransaction(
      data,
      user,
      won ? 'casino_win' : 'casino_bet',
      roundMoney(result.totalPayout - result.totalStake),
      'Settled',
      `Roulette → ${result.winningNumber} (${result.color})`,
      `Stake ${result.totalStake} EGP`
    );

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'roulette' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 8. Blackjack ----------------
  function finalizeBlackjack(
    user: StoredUserRecord,
    hand: ActiveBlackjackRound,
    outcome: 'player_win' | 'blackjack' | 'dealer_win' | 'push'
  ) {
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
      addTransaction(data, user, outcome === 'push' ? 'refund' : 'casino_win', payout, 'Settled', `Blackjack · ${label}`, `Nonce #${hand.nonce}`);
    }
    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'blackjack' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    activeBlackjack.delete(hand.id);
    return {
      status: 'done',
      outcome,
      label,
      playerHand: hand.playerHand,
      dealerHand: hand.dealerHand,
      playerTotal: handTotal(hand.playerHand),
      dealerTotal: handTotal(hand.dealerHand),
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    };
  }

  if (path === '/api/games/blackjack/start' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) throw new LocalApiError('Bet must be between 10 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);

    const playerHand = [deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!];

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', 'Blackjack Hand', `Nonce #${nonce}`);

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
      return finalizeBlackjack(user, hand, dTotal === 21 ? 'push' : 'blackjack') as T;
    }

    activeBlackjack.set(hand.id, hand);
    saveLocalStore(data);
    return {
      handId: hand.id,
      status: 'active',
      playerHand,
      dealerHand: [dealerHand[0]],
      playerTotal: pTotal,
      dealerUpTotal: dealerHand[0].value,
      canDouble: user.balanceEgp >= amount,
      serverSeedHash,
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/blackjack/hit' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') throw new LocalApiError('No active Blackjack hand found.', 404);
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) return finalizeBlackjack(user, hand, 'dealer_win') as T;
    if (pTotal === 21) {
      while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
      const dTotal = handTotal(hand.dealerHand);
      const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
      return finalizeBlackjack(user, hand, outcome) as T;
    }
    return {
      handId: hand.id,
      status: 'active',
      playerHand: hand.playerHand,
      dealerHand: [hand.dealerHand[0]],
      playerTotal: pTotal,
      dealerUpTotal: hand.dealerHand[0].value,
      canDouble: false,
    } as T;
  }

  if (path === '/api/games/blackjack/stand' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') throw new LocalApiError('No active Blackjack hand found.', 404);
    while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    return finalizeBlackjack(user, hand, outcome) as T;
  }

  if (path === '/api/games/blackjack/double' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const hand = activeBlackjack.get(String(body.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active' || hand.playerHand.length !== 2) {
      throw new LocalApiError('Cannot double down on this hand.');
    }
    if (user.balanceEgp < hand.betAmount) throw new LocalApiError('Insufficient balance to double down.');
    user.balanceEgp = roundMoney(user.balanceEgp - hand.betAmount);
    hand.betAmount = roundMoney(hand.betAmount * 2);
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) return finalizeBlackjack(user, hand, 'dealer_win') as T;
    while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    return finalizeBlackjack(user, hand, outcome) as T;
  }

  // ---------------- 9. Brick House Bonanza ----------------
  if (path === '/api/games/brickhouse/spin' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const rawBuy = body.buyMode;
    const buyMode: BrickHouseBuyMode = rawBuy === 'freespins' || rawBuy === 'wheel' ? rawBuy : 'none';
    const baseBet = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(baseBet) || baseBet < 1 || baseBet > 1000) {
      throw new LocalApiError('Base spin bet must be between 1 and 1,000 EGP.');
    }
    const costMult = BRICKHOUSE_BUY_COSTS[buyMode];
    const totalCost = roundMoney(baseBet * costMult);
    if (totalCost > user.balanceEgp) {
      throw new LocalApiError(
        buyMode !== 'none'
          ? `Bonus Buy costs ${totalCost.toLocaleString()} EGP (${costMult}×). Insufficient balance.`
          : 'Insufficient wallet balance.'
      );
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);

    const outcome = computeBrickHouseSpin(serverSeed, clientSeed, nonce, buyMode);
    user.balanceEgp = roundMoney(user.balanceEgp - totalCost);
    const payout = roundMoney(baseBet * outcome.totalMult);
    if (payout > 0) user.balanceEgp = roundMoney(user.balanceEgp + payout);

    const buyLabel =
      buyMode === 'wheel' ? ' · Buy Wheel' : buyMode === 'freespins' ? ' · Buy Free Spins' : '';
    addTransaction(
      data,
      user,
      payout >= totalCost ? 'casino_win' : 'casino_bet',
      roundMoney(payout - totalCost),
      'Settled',
      `Brick House Bonanza${buyLabel}`,
      `${outcome.totalMult.toFixed(2)}× (${payout} EGP)`
    );

    const summary = outcome.triggeredWheel
      ? outcome.wheelFeature === 'jackpot'
        ? `Wheel Jackpot: ${outcome.wheelInstantJackpot?.toUpperCase()} (${outcome.totalMult.toFixed(1)}x)`
        : `Wheel → ${outcome.wheelFeature?.replace('_', ' ')} (${outcome.reveals.length} houses · ${outcome.totalMult.toFixed(1)}x)`
      : outcome.triggeredFreeSpins
        ? `Free Spins: ${outcome.reveals.length} houses blown down → ${outcome.totalMult.toFixed(1)}x`
        : `${outcome.wayWins.length} ways → ${outcome.winMult.toFixed(2)}x`;

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'brickhouse' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return {
      ...outcome,
      baseBet,
      totalCost,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    } as T;
  }

  // ---------------- 10. Hi-Lo ----------------
  if (path === '/api/games/hilo/start' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const firstCard = drawRandomCard(serverSeed, clientSeed, nonce, 0);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', 'Hi-Lo Bet', `Nonce #${nonce}`);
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
    saveLocalStore(data);
    return {
      roundId: round.id,
      currentCard: firstCard,
      history: round.history,
      streak: 0,
      multiplier: 1,
      odds: hiloMultipliers(firstCard.rank),
      serverSeedHash,
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/hilo/guess' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = activeHiLo.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new LocalApiError('No active Hi-Lo round found.', 404);
    const guess = body.guess;
    if (guess !== 'higher' && guess !== 'lower' && guess !== 'same') throw new LocalApiError('Invalid Hi-Lo prediction.');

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
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'hilo' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return {
        status: 'lost',
        nextCard,
        history: round.history,
        streak: round.streak,
        multiplier: 0,
        payoutAmount: 0,
        fairness: log,
        user: toPublicUser(user),
      } as T;
    }

    round.streak += 1;
    round.multiplier = roundMoney(round.multiplier * stepMult);
    return {
      status: 'active',
      roundId: round.id,
      nextCard,
      history: round.history,
      streak: round.streak,
      multiplier: round.multiplier,
      stepMult,
      potentialPayout: roundMoney(round.betAmount * round.multiplier),
      odds: hiloMultipliers(nextCard.rank),
    } as T;
  }

  if (path === '/api/games/hilo/cashout' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = activeHiLo.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.streak === 0) {
      throw new LocalApiError('Win at least one guess before cashing out.');
    }
    round.status = 'done';
    activeHiLo.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    addTransaction(data, user, 'casino_win', payout, 'Settled', `Hi-Lo Cashout (${round.multiplier.toFixed(2)}×)`, `${round.streak} streak`);
    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'hilo' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { status: 'cashed_out', payoutAmount: payout, multiplier: round.multiplier, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 11. Tower ----------------
  if (path === '/api/games/tower/start' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    const difficulty: TowerDifficulty = body.difficulty === 'easy' || body.difficulty === 'hard' ? body.difficulty : 'medium';
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const traps = generateTowerTraps(serverSeed, clientSeed, nonce, difficulty);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', `Tower (${difficulty})`, `Nonce #${nonce}`);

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
    saveLocalStore(data);
    return {
      roundId: round.id,
      difficulty,
      cols: towerConfig(difficulty).cols,
      floors: TOWER_FLOORS,
      ladder: Array.from({ length: TOWER_FLOORS }, (_, i) => towerMultiplierAtFloor(difficulty, i + 1)),
      serverSeedHash,
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/tower/pick' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = activeTower.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new LocalApiError('No active Tower round found.', 404);
    const { cols } = towerConfig(round.difficulty);
    const col = Math.round(Number(body.col));
    if (!Number.isInteger(col) || col < 0 || col >= cols) throw new LocalApiError('Invalid tile selection.');

    const floorIdx = round.picks.length;
    const hitTrap = round.traps[floorIdx].includes(col);
    round.picks.push(col);

    if (hitTrap) {
      round.status = 'done';
      activeTower.delete(round.id);
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'tower' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return { status: 'lost', picks: round.picks, traps: round.traps, floorIdx, payoutAmount: 0, fairness: log, user: toPublicUser(user) } as T;
    }

    round.multiplier = towerMultiplierAtFloor(round.difficulty, round.picks.length);
    if (round.picks.length >= TOWER_FLOORS) {
      round.status = 'done';
      activeTower.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `Tower Top Floor (${round.multiplier.toFixed(2)}×)`, `Nonce #${round.nonce}`);
      const log = {
        id: `fl_${randomBytesHex(5)}`,
        userId: user.id,
        game: 'tower' as GameKey,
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
      data.fairnessLogs.unshift(log);
      saveLocalStore(data);
      return { status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
    }

    return {
      status: 'active',
      picks: round.picks,
      floorCleared: floorIdx,
      trapsOnFloor: round.traps[floorIdx],
      multiplier: round.multiplier,
      potentialPayout: roundMoney(round.betAmount * round.multiplier),
    } as T;
  }

  if (path === '/api/games/tower/cashout' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = activeTower.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.picks.length === 0) {
      throw new LocalApiError('Clear at least one floor before cashing out.');
    }
    round.status = 'done';
    activeTower.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    addTransaction(data, user, 'casino_win', payout, 'Settled', `Tower Cashout (${round.multiplier.toFixed(2)}×)`, `Floor ${round.picks.length}`);
    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'tower' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 12. Keno ----------------
  if (path === '/api/games/keno/play' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    const risk: KenoRisk = body.risk === 'low' || body.risk === 'high' ? body.risk : 'classic';
    const rawPicks = body.picks;
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');
    if (!Array.isArray(rawPicks) || rawPicks.length < 1 || rawPicks.length > 10) {
      throw new LocalApiError('Select between 1 and 10 numbers (1–40).');
    }
    const picks = Array.from(new Set(rawPicks.map((n) => Math.round(Number(n))))).filter((n) => n >= 1 && n <= 40);
    if (picks.length === 0) throw new LocalApiError('Invalid Keno picks.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const result = computeKenoDraw(serverSeed, clientSeed, nonce, picks, risk);
    const payout = roundMoney(amount * result.multiplier);

    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    addTransaction(
      data,
      user,
      payout >= amount ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      `Keno (${result.hits.length}/${picks.length} hits)`,
      `${result.multiplier}×`
    );

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'keno' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 13. Baccarat ----------------
  if (path === '/api/games/baccarat/deal' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    const side = body.side;
    if (side !== 'player' && side !== 'banker' && side !== 'tie') throw new LocalApiError('Choose Player, Banker, or Tie.');
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const result = computeBaccaratDeal(serverSeed, clientSeed, nonce, { side, amount });

    user.balanceEgp = roundMoney(user.balanceEgp - amount + result.payoutAmount);
    addTransaction(
      data,
      user,
      result.payoutAmount > 0 ? 'casino_win' : 'casino_bet',
      roundMoney(result.payoutAmount - amount),
      'Settled',
      `Baccarat (${result.winner.toUpperCase()})`,
      `P:${result.playerTotal} vs B:${result.bankerTotal}`
    );

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'baccarat' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, side, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- 14. Video Poker ----------------
  if (path === '/api/games/videopoker/deal' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) throw new LocalApiError('Bet must be between 5 and 10,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);
    const hand = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    addTransaction(data, user, 'casino_bet', -amount, 'Settled', 'Video Poker Deal', `Nonce #${nonce}`);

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
    saveLocalStore(data);
    return {
      roundId: round.id,
      hand,
      previewHand: evaluatePokerHand(hand),
      paytable: VIDEO_POKER_PAYTABLE,
      serverSeedHash,
      user: toPublicUser(user),
    } as T;
  }

  if (path === '/api/games/videopoker/draw' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const round = activePoker.get(String(body.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') throw new LocalApiError('No active Video Poker hand found.', 404);
    const holds: boolean[] = Array.isArray(body.holds) ? (body.holds as boolean[]) : [false, false, false, false, false];
    const finalHand = round.hand.map((card, i) => (holds[i] ? card : round.deck.pop()!));
    const evaluation = evaluatePokerHand(finalHand);
    const payout = roundMoney(round.betAmount * evaluation.mult);

    round.status = 'done';
    activePoker.delete(round.id);

    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      addTransaction(data, user, 'casino_win', payout, 'Settled', `Video Poker · ${evaluation.label}`, `${evaluation.mult}×`);
    }

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'videopoker' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return {
      hand: finalHand,
      evaluation,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    } as T;
  }

  // ---------------- 15. Scratch ----------------
  if (path === '/api/games/scratch/buy' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const amount = roundMoney(Number(body.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 5000) throw new LocalApiError('Ticket price must be between 5 and 5,000 EGP.');
    if (amount > user.balanceEgp) throw new LocalApiError('Insufficient wallet balance.');

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = nextNonce(data);
    const result = computeScratchCard(serverSeed, clientSeed, nonce);
    const payout = roundMoney(amount * result.multiplier);

    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    addTransaction(
      data,
      user,
      payout > 0 ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      result.won ? `Scratch Win (${result.multiplier}×)` : 'Scratch Ticket',
      `Nonce #${nonce}`
    );

    const log = {
      id: `fl_${randomBytesHex(5)}`,
      userId: user.id,
      game: 'scratch' as GameKey,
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
    data.fairnessLogs.unshift(log);
    saveLocalStore(data);
    return { ...result, betAmount: amount, payoutAmount: payout, fairness: log, user: toPublicUser(user) } as T;
  }

  // ---------------- Sportsbook ----------------
  if (path === '/api/sports/matches' && method === 'GET') {
    return { matches: data.matches } as T;
  }

  if (path === '/api/sports/bets' && method === 'GET') {
    const user = requireUser(data, tokenUid);
    const bets = data.sportsBets.filter((b) => b.userId === user.id).slice(0, 60);
    return { bets } as T;
  }

  if (path === '/api/sports/bets' && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const { stakeEgp, legs, betType } = body;
    const stake = roundMoney(Number(stakeEgp));
    if (!Number.isFinite(stake) || stake < 10) throw new LocalApiError('Minimum sportsbook stake is 10 EGP.');
    if (stake > user.balanceEgp) throw new LocalApiError('Insufficient balance for this stake.');
    if (!Array.isArray(legs) || legs.length === 0 || legs.length > 10) {
      throw new LocalApiError('Select between 1 and 10 match outcomes.');
    }

    const verifiedLegs: BetSlipLeg[] = [];
    for (const rawLeg of legs) {
      const leg = rawLeg as BetSlipLeg;
      const match = data.matches.find((m) => m.id === leg.matchId);
      if (!match) throw new LocalApiError('Selected match is no longer available.');
      let odds = 0;
      if (leg.market === '1X2') {
        if (leg.selection === 'Home') odds = match.odds.home;
        else if (leg.selection === 'Draw') odds = match.odds.draw;
        else if (leg.selection === 'Away') odds = match.odds.away;
      } else if (leg.market === 'O/U 2.5') {
        if (leg.selection === 'Over 2.5') odds = match.odds.over25;
        else if (leg.selection === 'Under 2.5') odds = match.odds.under25;
      } else if (leg.market === 'BTTS') {
        if (leg.selection === 'Yes') odds = match.odds.bttsYes;
        else if (leg.selection === 'No') odds = match.odds.bttsNo;
      }
      if (odds <= 1) throw new LocalApiError('Invalid market selection.');
      verifiedLegs.push({
        matchId: match.id,
        matchLabel: `${match.homeTeam} vs ${match.awayTeam}`,
        league: match.league,
        market: leg.market,
        selection: leg.selection,
        odds,
      });
    }

    const mode: 'single' | 'accumulator' = betType === 'accumulator' && verifiedLegs.length > 1 ? 'accumulator' : 'single';
    const totalOdds =
      mode === 'accumulator'
        ? Math.round(verifiedLegs.reduce((acc, l) => acc * l.odds, 1) * 100) / 100
        : verifiedLegs[0].odds;
    const legsToStore = mode === 'accumulator' ? verifiedLegs : [verifiedLegs[0]];
    const potentialPayoutEgp = roundMoney(stake * totalOdds);

    user.balanceEgp = roundMoney(user.balanceEgp - stake);
    const bet = {
      id: `sb_${randomBytesHex(5)}`,
      userId: user.id,
      playerId: user.playerId,
      betType: mode,
      legs: legsToStore,
      stakeEgp: stake,
      totalOdds,
      potentialPayoutEgp,
      status: 'Open' as const,
      payoutEgp: 0,
      createdAt: new Date().toISOString(),
    };
    data.sportsBets.unshift(bet);
    addTransaction(
      data,
      user,
      'sports_bet',
      -stake,
      'Pending',
      mode === 'accumulator' ? `Parlay (${legsToStore.length} legs)` : legsToStore[0].matchLabel,
      `Odds ${totalOdds.toFixed(2)}`
    );
    saveLocalStore(data);
    return { bet, user: toPublicUser(user) } as T;
  }

  const settleMatch = /^\/api\/sports\/bets\/([^/]+)\/settle$/.exec(path);
  if (settleMatch && method === 'POST') {
    const user = requireUser(data, tokenUid);
    const betId = settleMatch[1];
    const bet = data.sportsBets.find((b) => b.id === betId && b.userId === user.id);
    if (!bet || bet.status !== 'Open') throw new LocalApiError('Open bet not found.', 404);
    const impliedWinProb = Math.min(0.85, Math.max(0.05, 0.9 / bet.totalOdds));
    const r = randomIntRange(0, 10000) / 10000;
    const won = r < impliedWinProb;
    bet.status = won ? 'Won' : 'Lost';
    bet.settledAt = new Date().toISOString();
    if (won) {
      bet.payoutEgp = bet.potentialPayoutEgp;
      user.balanceEgp = roundMoney(user.balanceEgp + bet.payoutEgp);
      addTransaction(data, user, 'sports_win', bet.payoutEgp, 'Settled', `Sports Win (${bet.betType})`, `Odds ${bet.totalOdds.toFixed(2)}`);
    } else {
      addTransaction(data, user, 'sports_bet', 0, 'Settled', 'Bet Settled Lost', bet.betType);
    }
    saveLocalStore(data);
    return { bet, user: toPublicUser(user) } as T;
  }

  throw new LocalApiError(`Unknown endpoint: ${method} ${path}`, 404);
}
