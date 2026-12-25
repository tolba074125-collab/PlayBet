import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  computeCrashPoint,
  computeDiceRoll,
  computeMinePositions,
  computeMinesMultiplier,
  computeWheelOrFlip,
  crashMultiplierAtElapsed,
  generateServerSeed,
  roundMoney,
  sha256,
} from './server/engine.ts';
import {
  generatePlayerId,
  hashPassword,
  saveScreenshotDataUrl,
  store,
  toPublicUser,
  UPLOADS_DIR,
  verifyPassword,
} from './server/store.ts';
import type { AppConfig, GameKey, SportsBetLeg, UserRecord } from './server/types.ts';
import {
  BRICKHOUSE_BUY_COSTS,
  computeBrickHouseSpin,
  computeLimboRound,
  computePlinkoDrop,
  computeRouletteSpin,
  createShuffledDeck,
  handTotal,
  type BrickHouseBuyMode,
  type Card,
  type PlinkoRisk,
  type RouletteBetInput,
} from './server/arcadeEngine.ts';

import {
  cardRankNumber,
  computeBaccaratDeal,
  computeKenoDraw,
  computeScratchCard,
  drawRandomCard,
  evaluatePokerHand,
  generateTowerTraps,
  hiloMultipliers,
  TOWER_FLOORS,
  towerConfig,
  towerMultiplierAtFloor,
  VIDEO_POKER_PAYTABLE,
  type KenoRisk,
  type TowerDifficulty,
} from './server/classicGamesEngine.ts';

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

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'playbet_session';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface SessionPayload {
  uid: string;
  role: 'player' | 'owner';
  exp: number;
}

function signSession(user: UserRecord): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySession(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${60 * 60 * 24 * 7}`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

interface AuthedRequest extends Request {
  user?: UserRecord;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE];
}

function requireCsrfIfCookie(req: Request, res: Response): boolean {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) return true;
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  const custom = req.headers['x-requested-with'];
  if (custom === 'Playbet') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) return true;
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Request verification failed.' });
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!requireCsrfIfCookie(req, res)) return;
  const payload = verifySession(extractToken(req));
  if (!payload) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const user = store.data.users.find((u) => u.id === payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account session expired.' });
    return;
  }
  req.user = user;
  next();
}

function requireOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'owner') {
      res.status(403).json({ error: 'Owner access required.' });
      return;
    }
    next();
  });
}

function isValidHexColor(str: unknown): str is string {
  return typeof str === 'string' && /^#[0-9A-Fa-f]{6}$/.test(str.trim());
}

function applySafeConfigPatch(current: AppConfig, patch: Record<string, unknown>): { next: AppConfig; changes: string[] } {
  const next: AppConfig = structuredClone(current);
  const changes: string[] = [];

  if (typeof patch.brandName === 'string' && patch.brandName.trim().length >= 2 && patch.brandName.trim().length <= 32) {
    next.brandName = patch.brandName.trim();
    changes.push(`Brand name set to "${next.brandName}"`);
  }
  if (typeof patch.brandTagline === 'string' && patch.brandTagline.trim().length <= 80) {
    next.brandTagline = patch.brandTagline.trim();
    changes.push(`Tagline updated`);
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
      changes.push(`Promo title updated`);
    }
    if (typeof pb.subtitle === 'string' && pb.subtitle.trim()) {
      next.promoBanner.subtitle = pb.subtitle.trim().slice(0, 220);
      changes.push(`Promo subtitle updated`);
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

function validateBetAmount(raw: unknown, gameKey: keyof AppConfig['games'], user: UserRecord): { amount?: number; error?: string } {
  const cfg = store.data.config.games[gameKey];
  if (!cfg.enabled) return { error: `${gameKey.toUpperCase()} is currently paused by the administrator.` };
  const amount = roundMoney(Number(raw));
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter a valid bet amount.' };
  if (amount < cfg.minBet) return { error: `Minimum bet is ${cfg.minBet} EGP.` };
  if (amount > cfg.maxBet) return { error: `Maximum bet is ${cfg.maxBet} EGP.` };
  if (amount > user.balanceEgp) return { error: 'Insufficient wallet balance. Deposit via Vodafone Cash.' };
  return { amount };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Lightweight live match clock progression (no DB write spam; saves lazily only when updated externally)
  setInterval(() => {
    for (const m of store.data.matches) {
      if (!m.isLive) continue;
      if (typeof m.minute === 'number' && m.minute < 90) {
        m.minute += 1;
      } else {
        m.minute = 12;
      }
    }
  }, 60000);

  // ---------------- Public Config ----------------
  app.get('/api/config', (_req, res) => {
    res.json({
      config: store.data.config,
      ownerClaimed: store.hasOwner(),
    });
  });

  // ---------------- Authentication ----------------
  app.post('/api/auth/register', (req, res) => {
    if (!requireCsrfIfCookie(req, res)) return;
    const { identifier, displayName, phone, password } = req.body ?? {};
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      res.status(400).json({ error: 'Enter a valid email address or phone number.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    if (store.data.users.some((u) => u.identifier === cleanId)) {
      res.status(409).json({ error: 'An account with this email or phone already exists.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 20) : cleanId.replace(/[^\d+]/g, '').slice(0, 20);
    const cleanName = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 40) : cleanId.split('@')[0];

    let playerId = generatePlayerId();
    while (store.data.users.some((u) => u.playerId === playerId)) playerId = generatePlayerId();

    const user: UserRecord = {
      id: crypto.randomUUID(),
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
    store.data.users.push(user);
    store.save();

    const token = signSession(user);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/bootstrap-owner', (req, res) => {
    if (!requireCsrfIfCookie(req, res)) return;
    if (store.hasOwner()) {
      res.status(403).json({ error: 'Owner account has already been claimed. Please sign in.' });
      return;
    }
    const { identifier, displayName, phone, password, vodafoneCashNumber } = req.body ?? {};
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      res.status(400).json({ error: 'Enter a valid owner email or phone number.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Owner password must be at least 6 characters.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    if (store.data.users.some((u) => u.identifier === cleanId)) {
      res.status(409).json({ error: 'That email or phone is already registered.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    if (typeof vodafoneCashNumber === 'string' && vodafoneCashNumber.replace(/\D/g, '').length >= 10) {
      store.data.config.vodafoneCashNumber = vodafoneCashNumber.replace(/[^\d+]/g, '').slice(0, 15);
    }

    const user: UserRecord = {
      id: crypto.randomUUID(),
      playerId: 'PB-000001',
      identifier: cleanId,
      displayName: typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 40) : 'Playbet Owner',
      phone: typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 20) : store.data.config.vodafoneCashNumber,
      role: 'owner',
      balanceEgp: 10000,
      passwordSalt: salt,
      passwordHash: hash,
      language: 'en',
      createdAt: new Date().toISOString(),
    };
    store.data.users.push(user);
    store.addTransaction(user, 'deposit', 10000, 'Completed', 'Owner Treasury Balance', 'Admin Setup');
    store.saveImmediate();

    const token = signSession(user);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: toPublicUser(user), config: store.data.config });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!requireCsrfIfCookie(req, res)) return;
    const { identifier, password } = req.body ?? {};
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Enter both email/phone and password.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    const user = store.data.users.find((u) => u.identifier === cleanId);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials. Please try again.' });
      return;
    }
    const token = signSession(user);
    setSessionCookie(res, token);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: toPublicUser(req.user!),
      config: store.data.config,
      ownerClaimed: store.hasOwner(),
    });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { displayName, phone, language } = req.body ?? {};
    if (typeof displayName === 'string' && displayName.trim().length >= 2) {
      user.displayName = displayName.trim().slice(0, 40);
    }
    if (typeof phone === 'string' && phone.trim().length >= 6) {
      user.phone = phone.trim().slice(0, 20);
    }
    if (language === 'en' || language === 'ar') {
      user.language = language;
    }
    store.save();
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Current and new passwords are required.' });
      return;
    }
    if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    store.save();
    res.json({ ok: true });
  });

  // ---------------- Wallet (Vodafone Cash Only) ----------------
  app.get('/api/wallet', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.user!.id;
    const requests = store.data.walletRequests
      .filter((r) => r.userId === uid)
      .slice(0, 60);
    const transactions = store.data.transactions
      .filter((t) => t.userId === uid)
      .slice(0, 100);
    res.json({
      user: toPublicUser(req.user!),
      vodafoneCashNumber: store.data.config.vodafoneCashNumber,
      vodafoneCashName: store.data.config.vodafoneCashName,
      minDepositEgp: store.data.config.minDepositEgp,
      minWithdrawEgp: store.data.config.minWithdrawEgp,
      requests,
      transactions,
    });
  });

  app.post('/api/wallet/deposit', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { amountEgp, phoneNumber, reference, screenshotDataUrl } = req.body ?? {};
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < store.data.config.minDepositEgp) {
      res.status(400).json({ error: `Minimum deposit is ${store.data.config.minDepositEgp} EGP.` });
      return;
    }
    if (amount > 250000) {
      res.status(400).json({ error: 'Single deposit limit is 250,000 EGP.' });
      return;
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      res.status(400).json({ error: 'Enter your sending Vodafone Cash phone number.' });
      return;
    }
    let screenshotFile: string | undefined;
    if (typeof screenshotDataUrl === 'string' && screenshotDataUrl.startsWith('data:image/')) {
      const saved = saveScreenshotDataUrl(screenshotDataUrl);
      if (!saved) {
        res.status(400).json({ error: 'Screenshot must be a PNG, JPG, or WebP under 5 MB.' });
        return;
      }
      screenshotFile = saved;
    }
    const cleanRef = typeof reference === 'string' ? reference.trim().slice(0, 100) : '';
    if (!cleanRef && !screenshotFile) {
      res.status(400).json({ error: 'Upload a transfer screenshot or enter a transaction reference.' });
      return;
    }

    const request = {
      id: `dep_${crypto.randomBytes(5).toString('hex')}`,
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
    store.data.walletRequests.unshift(request);
    store.addTransaction(user, 'deposit', amount, 'Pending', 'Vodafone Cash Deposit', `From ${cleanPhone}`);
    store.save();

    res.status(201).json({ request, user: toPublicUser(user) });
  });

  app.post('/api/wallet/withdraw', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { amountEgp, phoneNumber } = req.body ?? {};
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < store.data.config.minWithdrawEgp) {
      res.status(400).json({ error: `Minimum withdrawal is ${store.data.config.minWithdrawEgp} EGP.` });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Withdrawal amount exceeds your available balance.' });
      return;
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      res.status(400).json({ error: 'Enter your receiving Vodafone Cash phone number.' });
      return;
    }

    // Hold funds in escrow immediately
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const request = {
      id: `wd_${crypto.randomBytes(5).toString('hex')}`,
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
    store.data.walletRequests.unshift(request);
    store.addTransaction(user, 'withdrawal', -amount, 'Pending', 'Vodafone Cash Withdrawal', `To ${cleanPhone}`);
    store.save();

    res.status(201).json({ request, user: toPublicUser(user) });
  });

  // Safe authenticated receipt image route (owner or uploading user only)
  app.get('/api/uploads/:filename', requireAuth, (req: AuthedRequest, res) => {
    const filename = path.basename(req.params.filename);
    if (!/^receipt_\d+_[a-f0-9]+\.(png|jpg|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const ownerReq = store.data.walletRequests.find((r) => r.screenshotFile === filename);
    if (!ownerReq) {
      res.status(404).json({ error: 'Receipt not found.' });
      return;
    }
    if (req.user!.role !== 'owner' && ownerReq.userId !== req.user!.id) {
      res.status(403).json({ error: 'Not authorized to view this receipt.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File missing.' });
      return;
    }
    res.sendFile(resolved);
  });

  // ---------------- Owner Dashboard & Queue ----------------
  app.get('/api/owner/overview', requireOwner, (_req, res) => {
    const requests = store.data.walletRequests.slice(0, 150);
    const pendingDeposits = requests.filter((r) => r.kind === 'deposit' && r.status === 'Pending');
    const pendingWithdrawals = requests.filter((r) => r.kind === 'withdrawal' && r.status === 'Pending');
    const totalPlayers = store.data.users.filter((u) => u.role === 'player').length;
    const totalLiabilityEgp = roundMoney(
      store.data.users.reduce((sum, u) => sum + (u.role === 'player' ? u.balanceEgp : 0), 0)
    );
    const recentCasinoRounds = store.data.fairnessLogs.slice(0, 30);

    res.json({
      config: store.data.config,
      requests,
      stats: {
        pendingDepositsCount: pendingDeposits.length,
        pendingDepositsVolume: roundMoney(pendingDeposits.reduce((s, r) => s + r.amountEgp, 0)),
        pendingWithdrawalsCount: pendingWithdrawals.length,
        pendingWithdrawalsVolume: roundMoney(pendingWithdrawals.reduce((s, r) => s + r.amountEgp, 0)),
        totalPlayers,
        totalLiabilityEgp,
        totalRoundsPlayed: store.data.fairnessLogs.length,
        playerWinsCount: store.data.fairnessLogs.filter((l) => l.won).length,
      },
      recentCasinoRounds,
    });
  });

  app.post('/api/owner/requests/:id/action', requireOwner, (req: AuthedRequest, res) => {
    const { action, note } = req.body ?? {};
    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be approve or reject.' });
      return;
    }
    const wr = store.data.walletRequests.find((r) => r.id === req.params.id);
    if (!wr) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    if (wr.status !== 'Pending') {
      res.status(409).json({ error: `Request is already ${wr.status}.` });
      return;
    }
    const targetUser = store.data.users.find((u) => u.id === wr.userId);
    if (!targetUser) {
      res.status(404).json({ error: 'User record not found.' });
      return;
    }

    wr.updatedAt = new Date().toISOString();
    wr.ownerNote = typeof note === 'string' ? note.trim().slice(0, 120) : undefined;

    if (wr.kind === 'deposit') {
      if (action === 'approve') {
        wr.status = 'Approved';
        targetUser.balanceEgp = roundMoney(targetUser.balanceEgp + wr.amountEgp);
        store.addTransaction(targetUser, 'deposit', wr.amountEgp, 'Approved', 'Deposit Approved', `Vodafone Cash · ${wr.phoneNumber}`);
      } else {
        wr.status = 'Rejected';
        store.addTransaction(targetUser, 'deposit', wr.amountEgp, 'Rejected', 'Deposit Rejected', wr.ownerNote || 'Verification failed');
      }
    } else {
      if (action === 'approve') {
        wr.status = 'Completed';
        store.addTransaction(targetUser, 'withdrawal', -wr.amountEgp, 'Completed', 'Withdrawal Completed', `Sent to ${wr.phoneNumber}`);
      } else {
        wr.status = 'Rejected';
        // Refund escrowed amount back to player wallet
        targetUser.balanceEgp = roundMoney(targetUser.balanceEgp + wr.amountEgp);
        store.addTransaction(targetUser, 'refund', wr.amountEgp, 'Approved', 'Withdrawal Refunded', wr.ownerNote || 'Request rejected');
      }
    }

    store.save();
    res.json({ request: wr, playerBalanceEgp: targetUser.balanceEgp });
  });

  app.patch('/api/owner/config', requireOwner, (req, res) => {
    const { next, changes } = applySafeConfigPatch(store.data.config, (req.body ?? {}) as Record<string, unknown>);
    store.data.config = next;
    store.save();
    res.json({ config: store.data.config, changes });
  });

  // Owner-Only AI App Editor powered by Gemini Interactions API
  app.post('/api/owner/ai-edit', requireOwner, async (req: AuthedRequest, res) => {
    const { command } = req.body ?? {};
    if (typeof command !== 'string' || command.trim().length < 2) {
      res.status(400).json({ error: 'Enter an instruction for the AI App Editor.' });
      return;
    }

    const systemInstruction = [
      'You are the Playbet Owner Configuration Assistant.',
      'The owner sends natural-language commands in English or Arabic to update live app settings.',
      'Always respond with valid JSON matching the requested schema.',
      'Only include fields in `updates` that the owner explicitly asks to modify. Leave untouched fields omitted.',
      'Valid accent/bg/card colors must be 6-digit hex strings like #10B981, #0F1923, #1E2B37.',
      'Valid winRate values are integers between 5 and 90 representing player win percentage.',
      'When summarizing changes in `reply`, be concise, clear, and match the language (English or Arabic) of the owner command.',
    ].join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: `Current app config JSON:\n${JSON.stringify(store.data.config)}\n\nOwner command:\n${command.trim()}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string', description: 'Concise confirmation or answer to the owner.' },
              updates: {
                type: 'object',
                properties: {
                  brandName: { type: 'string' },
                  brandTagline: { type: 'string' },
                  accentColor: { type: 'string' },
                  bgColor: { type: 'string' },
                  cardColor: { type: 'string' },
                  vodafoneCashNumber: { type: 'string' },
                  vodafoneCashName: { type: 'string' },
                  minDepositEgp: { type: 'number' },
                  minWithdrawEgp: { type: 'number' },
                  promoBanner: {
                    type: 'object',
                    properties: {
                      enabled: { type: 'boolean' },
                      kicker: { type: 'string' },
                      title: { type: 'string' },
                      subtitle: { type: 'string' },
                      ctaLabel: { type: 'string' },
                      kickerAr: { type: 'string' },
                      titleAr: { type: 'string' },
                      subtitleAr: { type: 'string' },
                    },
                  },
                  games: {
                    type: 'object',
                    properties: {
                      crash: {
                        type: 'object',
                        properties: { enabled: { type: 'boolean' }, winRate: { type: 'number' } },
                      },
                      mines: {
                        type: 'object',
                        properties: { enabled: { type: 'boolean' }, winRate: { type: 'number' } },
                      },
                      dice: {
                        type: 'object',
                        properties: { enabled: { type: 'boolean' }, winRate: { type: 'number' } },
                      },
                      wheel: {
                        type: 'object',
                        properties: { enabled: { type: 'boolean' }, winRate: { type: 'number' } },
                      },
                    },
                  },
                },
              },
            },
            required: ['reply'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The AI editor returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { reply: string; updates?: Record<string, unknown> };
      const { next, changes } = applySafeConfigPatch(store.data.config, parsed.updates ?? {});
      store.data.config = next;
      store.save();

      res.json({
        reply: parsed.reply,
        changes,
        config: store.data.config,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to reach AI configuration service.';
      console.error('Owner AI Edit error:', message);
      res.status(502).json({
        error: 'AI editor failed to process that command. Check that GEMINI_API_KEY is configured in Settings > Secrets.',
      });
    }
  });

  // ---------------- Casino Games (Provably Fair 60/40) ----------------
  app.get('/api/games/fairness', requireAuth, (req: AuthedRequest, res) => {
    const logs = store.data.fairnessLogs
      .filter((l) => l.userId === req.user!.id)
      .slice(0, 40);
    res.json({ logs, config: store.data.config.games });
  });

  // 1. Crash (Aviator Style)
  app.post('/api/games/crash/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const check = validateBetAmount(req.body?.betAmount, 'crash', user);
    if (check.error || !check.amount) {
      res.status(400).json({ error: check.error });
      return;
    }

    // Cancel any stale active round as crashed
    for (const r of store.data.activeCrashRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'crashed';
    }

    const clientSeed = typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : `pb-${user.playerId}`;
    const winRatePct = store.data.config.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const crashPoint = computeCrashPoint(serverSeed, clientSeed, nonce, winRatePct);

    user.balanceEgp = roundMoney(user.balanceEgp - check.amount);
    const round = {
      id: `cr_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      betAmount: check.amount,
      crashPoint,
      startedAt: Date.now(),
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      status: 'active' as const,
    };
    store.data.activeCrashRounds.unshift(round);
    if (store.data.activeCrashRounds.length > 200) store.data.activeCrashRounds.length = 200;
    store.addTransaction(user, 'casino_bet', -check.amount, 'Settled', 'Crash Bet', `Nonce #${nonce}`);
    store.save();

    res.json({
      roundId: round.id,
      startedAt: round.startedAt,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/crash/tick', requireAuth, (req: AuthedRequest, res) => {
    const round = store.data.activeCrashRounds.find((r) => r.id === req.body?.roundId && r.userId === req.user!.id);
    if (!round) {
      res.status(404).json({ error: 'Round not found.' });
      return;
    }
    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (round.status === 'active' && liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: round.userId,
        game: 'crash' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({
        status: 'crashed',
        multiplier: round.crashPoint,
        crashPoint: round.crashPoint,
        fairness: log,
        user: toPublicUser(req.user!),
      });
      return;
    }
    res.json({
      status: round.status,
      multiplier: round.status === 'cashed_out' ? round.cashoutMultiplier : liveMultiplier,
      crashPoint: round.status === 'active' ? undefined : round.crashPoint,
      elapsedMs,
    });
  });

  app.post('/api/games/crash/cashout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = store.data.activeCrashRounds.find((r) => r.id === req.body?.roundId && r.userId === user.id);
    if (!round) {
      res.status(404).json({ error: 'Crash round not found.' });
      return;
    }
    if (round.status !== 'active') {
      res.status(409).json({ error: round.status === 'cashed_out' ? 'Already cashed out.' : 'Round already crashed.' });
      return;
    }

    const elapsedMs = Math.max(0, Date.now() - round.startedAt);
    const liveMultiplier = crashMultiplierAtElapsed(elapsedMs);
    if (liveMultiplier >= round.crashPoint) {
      round.status = 'crashed';
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'crash' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({ status: 'crashed', crashPoint: round.crashPoint, fairness: log, user: toPublicUser(user) });
      return;
    }

    round.status = 'cashed_out';
    round.cashoutMultiplier = liveMultiplier;
    const payout = roundMoney(round.betAmount * liveMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    store.addTransaction(user, 'casino_win', payout, 'Settled', `Crash Win (${liveMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'crash' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      status: 'cashed_out',
      cashoutMultiplier: liveMultiplier,
      crashPoint: round.crashPoint,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 2. Mines (5x5 Grid)
  app.post('/api/games/mines/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const check = validateBetAmount(req.body?.betAmount, 'mines', user);
    if (check.error || !check.amount) {
      res.status(400).json({ error: check.error });
      return;
    }
    const mineCount = Math.min(Math.max(Math.round(Number(req.body?.mineCount || 15)), 3), 20);
    const clientSeed = typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : `pb-${user.playerId}`;

    // Close any prior active mines round as forfeited
    for (const r of store.data.activeMinesRounds) {
      if (r.userId === user.id && r.status === 'active') r.status = 'exploded';
    }

    const winRatePct = store.data.config.games.mines.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const bombIndices = computeMinePositions(serverSeed, clientSeed, nonce, mineCount);

    user.balanceEgp = roundMoney(user.balanceEgp - check.amount);
    const round = {
      id: `mn_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      betAmount: check.amount,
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
    store.data.activeMinesRounds.unshift(round);
    if (store.data.activeMinesRounds.length > 200) store.data.activeMinesRounds.length = 200;
    store.addTransaction(user, 'casino_bet', -check.amount, 'Settled', `Mines Bet (${mineCount} bombs)`, `Nonce #${nonce}`);
    store.save();

    res.json({
      roundId: round.id,
      mineCount,
      serverSeedHash,
      clientSeed,
      nonce,
      winRatePct,
      nextMultiplier: computeMinesMultiplier(mineCount, 1, winRatePct),
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/mines/reveal', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = store.data.activeMinesRounds.find((r) => r.id === req.body?.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') {
      res.status(404).json({ error: 'No active Mines round found.' });
      return;
    }
    const index = Math.round(Number(req.body?.index));
    if (!Number.isInteger(index) || index < 0 || index > 24) {
      res.status(400).json({ error: 'Invalid tile index.' });
      return;
    }
    if (round.revealedIndices.includes(index)) {
      res.status(400).json({ error: 'Tile already revealed.' });
      return;
    }

    if (round.bombIndices.includes(index)) {
      round.status = 'exploded';
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'mines' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({
        status: 'exploded',
        hitBomb: index,
        bombIndices: round.bombIndices,
        revealedIndices: round.revealedIndices,
        fairness: log,
        user: toPublicUser(user),
      });
      return;
    }

    round.revealedIndices.push(index);
    round.currentMultiplier = computeMinesMultiplier(round.mineCount, round.revealedIndices.length, round.winRatePct);
    const maxSafe = 25 - round.mineCount;

    if (round.revealedIndices.length >= maxSafe) {
      // Auto cashout on clearing every gem!
      round.status = 'cashed_out';
      const payout = roundMoney(round.betAmount * round.currentMultiplier);
      round.payoutAmount = payout;
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `Mines Cleared (${round.currentMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'mines' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({
        status: 'cashed_out',
        revealedIndices: round.revealedIndices,
        bombIndices: round.bombIndices,
        currentMultiplier: round.currentMultiplier,
        payoutAmount: payout,
        fairness: log,
        user: toPublicUser(user),
      });
      return;
    }

    store.save();
    res.json({
      status: 'active',
      revealedIndices: round.revealedIndices,
      currentMultiplier: round.currentMultiplier,
      nextMultiplier: computeMinesMultiplier(round.mineCount, round.revealedIndices.length + 1, round.winRatePct),
      potentialPayout: roundMoney(round.betAmount * round.currentMultiplier),
    });
  });

  app.post('/api/games/mines/cashout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = store.data.activeMinesRounds.find((r) => r.id === req.body?.roundId && r.userId === user.id);
    if (!round || round.status !== 'active') {
      res.status(404).json({ error: 'No active Mines round found.' });
      return;
    }
    if (round.revealedIndices.length === 0) {
      res.status(400).json({ error: 'Reveal at least one safe tile before cashing out.' });
      return;
    }

    round.status = 'cashed_out';
    const payout = roundMoney(round.betAmount * round.currentMultiplier);
    round.payoutAmount = payout;
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    store.addTransaction(user, 'casino_win', payout, 'Settled', `Mines Cashout (${round.currentMultiplier.toFixed(2)}x)`, `Nonce #${round.nonce}`);
    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'mines' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      status: 'cashed_out',
      bombIndices: round.bombIndices,
      revealedIndices: round.revealedIndices,
      currentMultiplier: round.currentMultiplier,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 3. Dice (Over/Under)
  app.post('/api/games/dice/roll', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const check = validateBetAmount(req.body?.betAmount, 'dice', user);
    if (check.error || !check.amount) {
      res.status(400).json({ error: check.error });
      return;
    }
    const direction = req.body?.direction === 'under' ? 'under' : 'over';
    const target = Number(req.body?.target ?? 60);
    const clientSeed = typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : `pb-${user.playerId}`;

    const winRatePct = store.data.config.games.dice.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const result = computeDiceRoll(serverSeed, clientSeed, nonce, winRatePct, direction, target);
    user.balanceEgp = roundMoney(user.balanceEgp - check.amount);
    const payout = result.won ? roundMoney(check.amount * result.multiplier) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `Dice Win (${result.multiplier.toFixed(2)}x)`, `Rolled ${result.roll.toFixed(2)}`);
    } else {
      store.addTransaction(user, 'casino_bet', -check.amount, 'Settled', `Dice Roll (${direction} ${Math.round(target)})`, `Rolled ${result.roll.toFixed(2)}`);
    }

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'dice' as const,
      betAmount: check.amount,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      ...result,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 4. Lucky Wheel / Coin Flip
  app.post('/api/games/wheel/play', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const check = validateBetAmount(req.body?.betAmount, 'wheel', user);
    if (check.error || !check.amount) {
      res.status(400).json({ error: check.error });
      return;
    }
    const mode = req.body?.mode === 'coin' ? 'coin' : 'wheel';
    const choice = req.body?.choice === 'tails' ? 'tails' : 'heads';
    const clientSeed = typeof req.body?.clientSeed === 'string' && req.body.clientSeed.trim()
      ? req.body.clientSeed.trim().slice(0, 48)
      : `pb-${user.playerId}`;

    const winRatePct = store.data.config.games.wheel.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const result = computeWheelOrFlip(serverSeed, clientSeed, nonce, winRatePct, mode, choice);
    user.balanceEgp = roundMoney(user.balanceEgp - check.amount);
    const payout = result.won ? roundMoney(check.amount * result.multiplier) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `${mode === 'wheel' ? 'Lucky Wheel' : 'Coin Flip'} Win (${result.multiplier.toFixed(2)}x)`, `Nonce #${nonce}`);
    } else {
      store.addTransaction(user, 'casino_bet', -check.amount, 'Settled', `${mode === 'wheel' ? 'Lucky Wheel' : 'Coin Flip'} Bet`, `Nonce #${nonce}`);
    }

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'wheel' as const,
      betAmount: check.amount,
      payoutAmount: payout,
      multiplier: result.won ? result.multiplier : 0,
      won: result.won,
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      winRatePct,
      resultSummary: mode === 'wheel' ? `Segment #${result.segmentIndex + 1} (${result.won ? 'Emerald Win' : 'Slate House'})` : `Coin landed ${result.coinOutcome}`,
      createdAt: new Date().toISOString(),
    };
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      ...result,
      mode,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 5. Limbo
  app.post('/api/games/limbo/play', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 10 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const targetMultiplier = Number(req.body?.targetMultiplier ?? 2.0);
    const clientSeed = `pb-${user.playerId}`;
    const winRatePct = store.data.config.games.crash.winRate;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const result = computeLimboRound(serverSeed, clientSeed, nonce, winRatePct, targetMultiplier);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = result.won ? roundMoney(amount * result.payoutMult) : 0;
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `Limbo Win (${result.payoutMult.toFixed(2)}x)`, `Rolled ${result.resultMultiplier.toFixed(2)}x`);
    } else {
      store.addTransaction(user, 'casino_bet', -amount, 'Settled', `Limbo Bet (${result.payoutMult.toFixed(2)}x)`, `Crashed ${result.resultMultiplier.toFixed(2)}x`);
    }

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'limbo' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
  });

  // 6. Plinko
  app.post('/api/games/plinko/drop', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const rawRows = Number(req.body?.rows);
    const rows: 8 | 12 | 16 = rawRows === 12 ? 12 : rawRows === 16 ? 16 : 8;
    const rawRisk = req.body?.risk;
    const risk: PlinkoRisk = rawRisk === 'high' ? 'high' : rawRisk === 'low' ? 'low' : 'medium';

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const result = computePlinkoDrop(serverSeed, clientSeed, nonce, rows, risk);
    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    const payout = roundMoney(amount * result.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    const won = result.multiplier >= 1;
    store.addTransaction(
      user,
      won ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      `Plinko (${rows}r · ${risk}) ${result.multiplier}x`,
      `Bucket #${result.bucketIndex + 1}`
    );

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'plinko' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
  });

  // 7. European Roulette
  app.post('/api/games/roulette/spin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawBets = req.body?.bets;
    if (!Array.isArray(rawBets) || rawBets.length === 0 || rawBets.length > 40) {
      res.status(400).json({ error: 'Place at least one bet on the roulette table.' });
      return;
    }
    const validTypes = new Set(['red', 'black', 'odd', 'even', 'low', 'high', 'dozen1', 'dozen2', 'dozen3', 'number']);
    const bets: RouletteBetInput[] = [];
    let totalStake = 0;
    for (const b of rawBets) {
      const amt = roundMoney(Number(b?.amount));
      if (!validTypes.has(b?.type) || !Number.isFinite(amt) || amt < 5 || amt > 10000) {
        res.status(400).json({ error: 'Invalid roulette bet entry.' });
        return;
      }
      if (b.type === 'number') {
        const val = Math.round(Number(b.value));
        if (!Number.isInteger(val) || val < 0 || val > 36) {
          res.status(400).json({ error: 'Number bet must be between 0 and 36.' });
          return;
        }
        bets.push({ type: 'number', value: val, amount: amt });
      } else {
        bets.push({ type: b.type, amount: amt });
      }
      totalStake = roundMoney(totalStake + amt);
    }
    if (totalStake > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance for those chips.' });
      return;
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const result = computeRouletteSpin(serverSeed, clientSeed, nonce, bets);
    user.balanceEgp = roundMoney(user.balanceEgp - result.totalStake + result.totalPayout);
    const won = result.totalPayout > 0;
    store.addTransaction(
      user,
      won ? 'casino_win' : 'casino_bet',
      roundMoney(result.totalPayout - result.totalStake),
      'Settled',
      `Roulette → ${result.winningNumber} (${result.color})`,
      `Stake ${result.totalStake} EGP`
    );

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'roulette' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, fairness: log, user: toPublicUser(user) });
  });

  // 8. Blackjack
  function finalizeBlackjack(user: UserRecord, hand: ActiveBlackjackRound, outcome: 'player_win' | 'blackjack' | 'dealer_win' | 'push') {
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
      store.addTransaction(user, outcome === 'push' ? 'refund' : 'casino_win', payout, 'Settled', `Blackjack · ${label}`, `Nonce #${hand.nonce}`);
    }
    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'blackjack' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();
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

  app.post('/api/games/blackjack/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 10 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 10 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);

    const playerHand = [deck.pop()!, deck.pop()!];
    const dealerHand = [deck.pop()!, deck.pop()!];

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    store.addTransaction(user, 'casino_bet', -amount, 'Settled', 'Blackjack Hand', `Nonce #${nonce}`);

    const hand: ActiveBlackjackRound = {
      id: `bj_${crypto.randomBytes(5).toString('hex')}`,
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
      res.json(finalizeBlackjack(user, hand, dTotal === 21 ? 'push' : 'blackjack'));
      return;
    }

    activeBlackjack.set(hand.id, hand);
    store.save();

    res.json({
      handId: hand.id,
      status: 'active',
      playerHand,
      dealerHand: [dealerHand[0]], // hide hole card
      playerTotal: pTotal,
      dealerUpTotal: dealerHand[0].value === 11 ? 11 : dealerHand[0].value,
      canDouble: user.balanceEgp >= amount,
      serverSeedHash,
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/blackjack/hit', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const hand = activeBlackjack.get(String(req.body?.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') {
      res.status(404).json({ error: 'No active Blackjack hand found.' });
      return;
    }
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) {
      res.json(finalizeBlackjack(user, hand, 'dealer_win'));
      return;
    }
    if (pTotal === 21) {
      while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
      const dTotal = handTotal(hand.dealerHand);
      const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
      res.json(finalizeBlackjack(user, hand, outcome));
      return;
    }
    res.json({
      handId: hand.id,
      status: 'active',
      playerHand: hand.playerHand,
      dealerHand: [hand.dealerHand[0]],
      playerTotal: pTotal,
      dealerUpTotal: hand.dealerHand[0].value,
      canDouble: false,
    });
  });

  app.post('/api/games/blackjack/stand', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const hand = activeBlackjack.get(String(req.body?.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active') {
      res.status(404).json({ error: 'No active Blackjack hand found.' });
      return;
    }
    while (handTotal(hand.dealerHand) < 17) {
      hand.dealerHand.push(hand.deck.pop()!);
    }
    const pTotal = handTotal(hand.playerHand);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    res.json(finalizeBlackjack(user, hand, outcome));
  });

  app.post('/api/games/blackjack/double', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const hand = activeBlackjack.get(String(req.body?.handId || ''));
    if (!hand || hand.userId !== user.id || hand.status !== 'active' || hand.playerHand.length !== 2) {
      res.status(400).json({ error: 'Cannot double down on this hand.' });
      return;
    }
    if (user.balanceEgp < hand.betAmount) {
      res.status(400).json({ error: 'Insufficient balance to double down.' });
      return;
    }
    user.balanceEgp = roundMoney(user.balanceEgp - hand.betAmount);
    hand.betAmount = roundMoney(hand.betAmount * 2);
    hand.playerHand.push(hand.deck.pop()!);
    const pTotal = handTotal(hand.playerHand);
    if (pTotal > 21) {
      res.json(finalizeBlackjack(user, hand, 'dealer_win'));
      return;
    }
    while (handTotal(hand.dealerHand) < 17) hand.dealerHand.push(hand.deck.pop()!);
    const dTotal = handTotal(hand.dealerHand);
    const outcome = dTotal > 21 || pTotal > dTotal ? 'player_win' : pTotal === dTotal ? 'push' : 'dealer_win';
    res.json(finalizeBlackjack(user, hand, outcome));
  });

  // 9. Brick House Bonanza (5x3 · 243 Ways · Straw/Wood/Brick + Wheel Bonus)
  app.post('/api/games/brickhouse/spin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawBuy = req.body?.buyMode;
    const buyMode: BrickHouseBuyMode =
      rawBuy === 'freespins' || rawBuy === 'wheel' ? rawBuy : 'none';
    const baseBet = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(baseBet) || baseBet < 1 || baseBet > 1000) {
      res.status(400).json({ error: 'Base spin bet must be between 1 and 1,000 EGP.' });
      return;
    }

    const costMult = BRICKHOUSE_BUY_COSTS[buyMode];
    const totalCost = roundMoney(baseBet * costMult);
    if (totalCost > user.balanceEgp) {
      res.status(400).json({
        error:
          buyMode !== 'none'
            ? `Bonus Buy costs ${totalCost.toLocaleString()} EGP (${costMult}×). Insufficient balance.`
            : 'Insufficient wallet balance.',
      });
      return;
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();

    const outcome = computeBrickHouseSpin(serverSeed, clientSeed, nonce, buyMode);
    user.balanceEgp = roundMoney(user.balanceEgp - totalCost);
    const payout = roundMoney(baseBet * outcome.totalMult);
    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
    }

    const buyLabel =
      buyMode === 'wheel'
        ? ' · Buy Wheel'
        : buyMode === 'freespins'
          ? ' · Buy Free Spins'
          : '';
    store.addTransaction(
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
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'brickhouse' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      ...outcome,
      baseBet,
      totalCost,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 10. Hi-Lo Cards
  app.post('/api/games/hilo/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const firstCard = drawRandomCard(serverSeed, clientSeed, nonce, 0);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    store.addTransaction(user, 'casino_bet', -amount, 'Settled', 'Hi-Lo Bet', `Nonce #${nonce}`);
    const round: ActiveHiLoRound = {
      id: `hl_${crypto.randomBytes(5).toString('hex')}`,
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
    store.save();

    res.json({
      roundId: round.id,
      currentCard: firstCard,
      history: round.history,
      streak: 0,
      multiplier: 1,
      odds: hiloMultipliers(firstCard.rank),
      serverSeedHash,
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/hilo/guess', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = activeHiLo.get(String(req.body?.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') {
      res.status(404).json({ error: 'No active Hi-Lo round found.' });
      return;
    }
    const guess = req.body?.guess;
    if (guess !== 'higher' && guess !== 'lower' && guess !== 'same') {
      res.status(400).json({ error: 'Invalid Hi-Lo prediction.' });
      return;
    }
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
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'hilo' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({
        status: 'lost',
        nextCard,
        history: round.history,
        streak: round.streak,
        multiplier: 0,
        payoutAmount: 0,
        fairness: log,
        user: toPublicUser(user),
      });
      return;
    }

    round.streak += 1;
    round.multiplier = roundMoney(round.multiplier * stepMult);
    res.json({
      status: 'active',
      roundId: round.id,
      nextCard,
      history: round.history,
      streak: round.streak,
      multiplier: round.multiplier,
      stepMult,
      potentialPayout: roundMoney(round.betAmount * round.multiplier),
      odds: hiloMultipliers(nextCard.rank),
    });
  });

  app.post('/api/games/hilo/cashout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = activeHiLo.get(String(req.body?.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.streak === 0) {
      res.status(400).json({ error: 'Win at least one guess before cashing out.' });
      return;
    }
    round.status = 'done';
    activeHiLo.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    store.addTransaction(user, 'casino_win', payout, 'Settled', `Hi-Lo Cashout (${round.multiplier.toFixed(2)}×)`, `${round.streak} streak`);
    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'hilo' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();
    res.json({ status: 'cashed_out', payoutAmount: payout, multiplier: round.multiplier, fairness: log, user: toPublicUser(user) });
  });

  // 11. Tower / Dragon Stairs
  app.post('/api/games/tower/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    const difficulty: TowerDifficulty =
      req.body?.difficulty === 'easy' || req.body?.difficulty === 'hard' ? req.body.difficulty : 'medium';
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const traps = generateTowerTraps(serverSeed, clientSeed, nonce, difficulty);

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    store.addTransaction(user, 'casino_bet', -amount, 'Settled', `Tower (${difficulty})`, `Nonce #${nonce}`);

    const round: ActiveTowerRound = {
      id: `tw_${crypto.randomBytes(5).toString('hex')}`,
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
    store.save();

    res.json({
      roundId: round.id,
      difficulty,
      cols: towerConfig(difficulty).cols,
      floors: TOWER_FLOORS,
      ladder: Array.from({ length: TOWER_FLOORS }, (_, i) => towerMultiplierAtFloor(difficulty, i + 1)),
      serverSeedHash,
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/tower/pick', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = activeTower.get(String(req.body?.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') {
      res.status(404).json({ error: 'No active Tower round found.' });
      return;
    }
    const { cols } = towerConfig(round.difficulty);
    const col = Math.round(Number(req.body?.col));
    if (!Number.isInteger(col) || col < 0 || col >= cols) {
      res.status(400).json({ error: 'Invalid tile selection.' });
      return;
    }
    const floorIdx = round.picks.length;
    const hitTrap = round.traps[floorIdx].includes(col);
    round.picks.push(col);

    if (hitTrap) {
      round.status = 'done';
      activeTower.delete(round.id);
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'tower' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({ status: 'lost', picks: round.picks, traps: round.traps, floorIdx, payoutAmount: 0, fairness: log, user: toPublicUser(user) });
      return;
    }

    round.multiplier = towerMultiplierAtFloor(round.difficulty, round.picks.length);
    if (round.picks.length >= TOWER_FLOORS) {
      round.status = 'done';
      activeTower.delete(round.id);
      const payout = roundMoney(round.betAmount * round.multiplier);
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `Tower Top Floor (${round.multiplier.toFixed(2)}×)`, `Nonce #${round.nonce}`);
      const log = {
        id: `fl_${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        game: 'tower' as const,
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
      store.data.fairnessLogs.unshift(log);
      store.save();
      res.json({ status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
      return;
    }

    res.json({
      status: 'active',
      picks: round.picks,
      floorCleared: floorIdx,
      trapsOnFloor: round.traps[floorIdx],
      multiplier: round.multiplier,
      potentialPayout: roundMoney(round.betAmount * round.multiplier),
    });
  });

  app.post('/api/games/tower/cashout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = activeTower.get(String(req.body?.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active' || round.picks.length === 0) {
      res.status(400).json({ error: 'Clear at least one floor before cashing out.' });
      return;
    }
    round.status = 'done';
    activeTower.delete(round.id);
    const payout = roundMoney(round.betAmount * round.multiplier);
    user.balanceEgp = roundMoney(user.balanceEgp + payout);
    store.addTransaction(user, 'casino_win', payout, 'Settled', `Tower Cashout (${round.multiplier.toFixed(2)}×)`, `Floor ${round.picks.length}`);
    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'tower' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();
    res.json({ status: 'cashed_out', picks: round.picks, traps: round.traps, multiplier: round.multiplier, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
  });

  // 12. Keno 40
  app.post('/api/games/keno/play', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    const risk: KenoRisk = req.body?.risk === 'low' || req.body?.risk === 'high' ? req.body.risk : 'classic';
    const rawPicks = req.body?.picks;
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    if (!Array.isArray(rawPicks) || rawPicks.length < 1 || rawPicks.length > 10) {
      res.status(400).json({ error: 'Select between 1 and 10 numbers (1–40).' });
      return;
    }
    const picks = Array.from(new Set(rawPicks.map((n) => Math.round(Number(n))))).filter((n) => n >= 1 && n <= 40);
    if (picks.length === 0) {
      res.status(400).json({ error: 'Invalid Keno picks.' });
      return;
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const result = computeKenoDraw(serverSeed, clientSeed, nonce, picks, risk);
    const payout = roundMoney(amount * result.multiplier);

    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    store.addTransaction(
      user,
      payout >= amount ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      `Keno (${result.hits.length}/${picks.length} hits)`,
      `${result.multiplier}×`
    );

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'keno' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
  });

  // 13. Baccarat (Punto Banco)
  app.post('/api/games/baccarat/deal', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    const side = req.body?.side;
    if (side !== 'player' && side !== 'banker' && side !== 'tie') {
      res.status(400).json({ error: 'Choose Player, Banker, or Tie.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }

    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const result = computeBaccaratDeal(serverSeed, clientSeed, nonce, { side, amount });

    user.balanceEgp = roundMoney(user.balanceEgp - amount + result.payoutAmount);
    store.addTransaction(
      user,
      result.payoutAmount > 0 ? 'casino_win' : 'casino_bet',
      roundMoney(result.payoutAmount - amount),
      'Settled',
      `Baccarat (${result.winner.toUpperCase()})`,
      `P:${result.playerTotal} vs B:${result.bankerTotal}`
    );

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'baccarat' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, side, fairness: log, user: toPublicUser(user) });
  });

  // 14. Video Poker (Jacks or Better)
  app.post('/api/games/videopoker/deal', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 10000) {
      res.status(400).json({ error: 'Bet must be between 5 and 10,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const deck = createShuffledDeck(serverSeed, clientSeed, nonce);
    const hand = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];

    user.balanceEgp = roundMoney(user.balanceEgp - amount);
    store.addTransaction(user, 'casino_bet', -amount, 'Settled', 'Video Poker Deal', `Nonce #${nonce}`);

    const round: ActivePokerRound = {
      id: `vp_${crypto.randomBytes(5).toString('hex')}`,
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
    store.save();

    res.json({
      roundId: round.id,
      hand,
      previewHand: evaluatePokerHand(hand),
      paytable: VIDEO_POKER_PAYTABLE,
      serverSeedHash,
      user: toPublicUser(user),
    });
  });

  app.post('/api/games/videopoker/draw', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const round = activePoker.get(String(req.body?.roundId || ''));
    if (!round || round.userId !== user.id || round.status !== 'active') {
      res.status(404).json({ error: 'No active Video Poker hand found.' });
      return;
    }
    const holds: boolean[] = Array.isArray(req.body?.holds) ? req.body.holds : [false, false, false, false, false];
    const finalHand = round.hand.map((card, i) => (holds[i] ? card : round.deck.pop()!));
    const evaluation = evaluatePokerHand(finalHand);
    const payout = roundMoney(round.betAmount * evaluation.mult);

    round.status = 'done';
    activePoker.delete(round.id);

    if (payout > 0) {
      user.balanceEgp = roundMoney(user.balanceEgp + payout);
      store.addTransaction(user, 'casino_win', payout, 'Settled', `Video Poker · ${evaluation.label}`, `${evaluation.mult}×`);
    }

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'videopoker' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({
      hand: finalHand,
      evaluation,
      payoutAmount: payout,
      fairness: log,
      user: toPublicUser(user),
    });
  });

  // 15. Scratch Cards (Golden Emerald 3x3)
  app.post('/api/games/scratch/buy', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const amount = roundMoney(Number(req.body?.betAmount));
    if (!Number.isFinite(amount) || amount < 5 || amount > 5000) {
      res.status(400).json({ error: 'Ticket price must be between 5 and 5,000 EGP.' });
      return;
    }
    if (amount > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient wallet balance.' });
      return;
    }
    const clientSeed = `pb-${user.playerId}`;
    const serverSeed = generateServerSeed();
    const serverSeedHash = sha256(serverSeed);
    const nonce = store.nextNonce();
    const result = computeScratchCard(serverSeed, clientSeed, nonce);
    const payout = roundMoney(amount * result.multiplier);

    user.balanceEgp = roundMoney(user.balanceEgp - amount + payout);
    store.addTransaction(
      user,
      payout > 0 ? 'casino_win' : 'casino_bet',
      roundMoney(payout - amount),
      'Settled',
      result.won ? `Scratch Win (${result.multiplier}×)` : 'Scratch Ticket',
      `Nonce #${nonce}`
    );

    const log = {
      id: `fl_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      game: 'scratch' as const,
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
    store.data.fairnessLogs.unshift(log);
    store.save();

    res.json({ ...result, betAmount: amount, payoutAmount: payout, fairness: log, user: toPublicUser(user) });
  });

  // ---------------- Sports Betting ----------------
  app.get('/api/sports/matches', (_req, res) => {
    res.json({ matches: store.data.matches });
  });

  app.get('/api/sports/bets', requireAuth, (req: AuthedRequest, res) => {
    const bets = store.data.sportsBets
      .filter((b) => b.userId === req.user!.id)
      .slice(0, 60);
    res.json({ bets });
  });

  app.post('/api/sports/bets', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { stakeEgp, legs, betType } = req.body ?? {};
    const stake = roundMoney(Number(stakeEgp));
    if (!Number.isFinite(stake) || stake < 10) {
      res.status(400).json({ error: 'Minimum sportsbook stake is 10 EGP.' });
      return;
    }
    if (stake > user.balanceEgp) {
      res.status(400).json({ error: 'Insufficient balance for this stake.' });
      return;
    }
    if (!Array.isArray(legs) || legs.length === 0 || legs.length > 10) {
      res.status(400).json({ error: 'Select between 1 and 10 match outcomes.' });
      return;
    }

    // Re-verify odds strictly from server fixtures so clients cannot tamper with odds
    const verifiedLegs: SportsBetLeg[] = [];
    for (const leg of legs) {
      const match = store.data.matches.find((m) => m.id === leg.matchId);
      if (!match) {
        res.status(400).json({ error: 'Selected match is no longer available.' });
        return;
      }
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
      if (odds <= 1) {
        res.status(400).json({ error: 'Invalid market selection.' });
        return;
      }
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
    const totalOdds = mode === 'accumulator'
      ? Math.round(verifiedLegs.reduce((acc, l) => acc * l.odds, 1) * 100) / 100
      : verifiedLegs[0].odds;
    const legsToStore = mode === 'accumulator' ? verifiedLegs : [verifiedLegs[0]];
    const potentialPayoutEgp = roundMoney(stake * totalOdds);

    user.balanceEgp = roundMoney(user.balanceEgp - stake);
    const bet = {
      id: `sb_${crypto.randomBytes(5).toString('hex')}`,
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
    store.data.sportsBets.unshift(bet);
    store.addTransaction(
      user,
      'sports_bet',
      -stake,
      'Pending',
      mode === 'accumulator' ? `Parlay (${legsToStore.length} legs)` : legsToStore[0].matchLabel,
      `Odds ${totalOdds.toFixed(2)}`
    );
    store.save();

    res.status(201).json({ bet, user: toPublicUser(user) });
  });

  // Settle an open sports bet fairly against simulated match result
  app.post('/api/sports/bets/:id/settle', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const bet = store.data.sportsBets.find((b) => b.id === req.params.id && b.userId === user.id);
    if (!bet || bet.status !== 'Open') {
      res.status(404).json({ error: 'Open bet not found.' });
      return;
    }
    // Use implied probability damped by slight house margin for realistic settlement
    const impliedWinProb = Math.min(0.85, Math.max(0.05, 0.9 / bet.totalOdds));
    const r = crypto.randomInt(0, 10000) / 10000;
    const won = r < impliedWinProb;
    bet.status = won ? 'Won' : 'Lost';
    bet.settledAt = new Date().toISOString();
    if (won) {
      bet.payoutEgp = bet.potentialPayoutEgp;
      user.balanceEgp = roundMoney(user.balanceEgp + bet.payoutEgp);
      store.addTransaction(user, 'sports_win', bet.payoutEgp, 'Settled', `Sports Win (${bet.betType})`, `Odds ${bet.totalOdds.toFixed(2)}`);
    } else {
      store.addTransaction(user, 'sports_bet', 0, 'Settled', `Bet Settled Lost`, bet.betType);
    }
    store.save();
    res.json({ bet, user: toPublicUser(user) });
  });

  const httpServer = http.createServer(app);

  // ---------------- Static / Vite Middleware ----------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Playbet server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Playbet server:', err);
  process.exit(1);
});
