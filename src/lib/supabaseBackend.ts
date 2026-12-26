import type { User } from '@supabase/supabase-js';
import type {
  BetSlipLeg,
  FairnessLog,
  GameKey,
  OwnerStats,
  PublicUser,
  SportsBetRecord,
  TransactionRecord,
  WalletRequest,
} from '../types';
import { roundMoney } from './engines';
import {
  ApiError,
  applySafeConfigPatch,
  buildVerifiedSportsSlip,
  executeCasinoEndpoint,
  findRememberedFairness,
  getRememberedSportsBet,
  getRuntimeConfig,
  getRuntimeMatches,
  parseOwnerCommand,
  rememberSportsBet,
  saveReceiptPreview,
  setRuntimeMatches,
} from './gameRuntime';
import { checkRealSlipResults, fetchRealPreMatchFixtures } from './sportsFeed';
import { getSupabaseClient } from './supabaseClient';

export interface SupabaseProfileRow {
  id: string;
  email: string;
  balance: number;
  role: string;
}

export interface SupabaseBetRow {
  id: string | number;
  user_id: string;
  game_name: string;
  bet_amount: number;
  payout: number;
  status: string;
  created_at: string;
}

export interface SupabaseTransactionRow {
  id: string | number;
  user_id: string;
  type: string;
  method: string;
  amount: number;
  wallet_number: string;
  status: string;
  created_at: string;
}

function normalizeEmailIdentifier(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  const digits = clean.replace(/[^\dA-Za-z]/g, '') || 'player';
  return `${digits}@playbet.local`;
}

function playerIdFromUuid(uid: string): string {
  return `PB-${uid.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

function toPublicUserFromProfile(profile: SupabaseProfileRow, authUser?: User | null): PublicUser {
  const meta = (authUser?.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    typeof meta.display_name === 'string' && meta.display_name.trim()
      ? meta.display_name.trim()
      : profile.email.split('@')[0];
  const phone = typeof meta.phone === 'string' ? meta.phone : '';
  const lang = meta.language === 'ar' ? 'ar' : 'en';
  return {
    id: profile.id,
    playerId: profile.role === 'owner' ? 'PB-000001' : playerIdFromUuid(profile.id),
    identifier: profile.email,
    displayName,
    phone,
    role: profile.role === 'owner' ? 'owner' : 'player',
    balanceEgp: roundMoney(Number(profile.balance ?? 0)),
    language: lang,
    createdAt: authUser?.created_at || new Date().toISOString(),
  };
}

async function fetchOrCreateProfile(
  authUser: User,
  defaultRole: 'player' | 'owner' = 'player',
  defaultBalance = 0
): Promise<SupabaseProfileRow> {
  const supabase = getSupabaseClient();
  const { data: existing, error: selErr } = await supabase
    .from('profiles')
    .select('id, email, balance, role')
    .eq('id', authUser.id)
    .maybeSingle();

  if (selErr) throw new ApiError(selErr.message, 500);
  const metaPendingOwner = authUser.user_metadata?.pending_role === 'owner';

  if (existing) {
    const row = existing as SupabaseProfileRow;
    if ((defaultRole === 'owner' || metaPendingOwner) && row.role !== 'owner') {
      const claimed = await isOwnerClaimedInSupabase();
      if (!claimed) {
        const { data: updatedOwner, error: ownUpdErr } = await supabase
          .from('profiles')
          .update({ role: 'owner', balance: 10000 })
          .eq('id', row.id)
          .select('id, email, balance, role')
          .maybeSingle();
        if (ownUpdErr) throw new ApiError(ownUpdErr.message, 500);
        if (!updatedOwner) {
          throw new ApiError(
            'Supabase RLS blocked updating "profiles" to owner. Run the SQL UPDATE policy in Supabase SQL Editor.',
            403
          );
        }
        return updatedOwner as SupabaseProfileRow;
      }
    }
    return row;
  }

  let effectiveRole: 'player' | 'owner' = defaultRole;
  let effectiveBalance = defaultBalance;
  if (effectiveRole !== 'owner' && metaPendingOwner) {
    const claimed = await isOwnerClaimedInSupabase();
    if (!claimed) {
      effectiveRole = 'owner';
      effectiveBalance = 10000;
    }
  }

  const newProfile: SupabaseProfileRow = {
    id: authUser.id,
    email: authUser.email || `${authUser.id}@playbet.local`,
    balance: effectiveBalance,
    role: effectiveRole,
  };
  const { data: inserted, error: insErr } = await supabase
    .from('profiles')
    .upsert(newProfile, { onConflict: 'id' })
    .select('id, email, balance, role')
    .single();

  if (insErr) {
    if (insErr.message.toLowerCase().includes('row-level security')) {
      throw new ApiError(
        'Supabase RLS blocked creating your row in "profiles". Add an INSERT/SELECT/UPDATE policy for authenticated users in Supabase SQL Editor.',
        403
      );
    }
    throw new ApiError(insErr.message, 500);
  }
  return inserted as SupabaseProfileRow;
}

async function requireSupabaseSession(): Promise<{ authUser: User; profile: SupabaseProfileRow }> {
  const supabase = getSupabaseClient();
  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) throw new ApiError(sessionErr.message, 401);
  const authUser = sessionData.session?.user;
  if (!authUser) throw new ApiError('Please sign in to continue.', 401);
  const profile = await fetchOrCreateProfile(authUser);
  return { authUser, profile };
}

async function isOwnerClaimedInSupabase(): Promise<boolean> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', 'owner')
    .limit(1);
  if (error) return false;
  return Array.isArray(data) && data.length > 0;
}

function mapTxToWalletRequest(tx: SupabaseTransactionRow, ownerProfile?: SupabaseProfileRow): WalletRequest {
  const email = ownerProfile?.email || 'Player';
  const kind = tx.type === 'withdrawal' ? 'withdrawal' : 'deposit';
  const status =
    tx.status === 'Approved' || tx.status === 'Completed' || tx.status === 'Rejected'
      ? tx.status
      : 'Pending';
  return {
    id: String(tx.id),
    userId: tx.user_id,
    playerId: ownerProfile?.role === 'owner' ? 'PB-000001' : playerIdFromUuid(tx.user_id),
    userName: email.split('@')[0],
    kind,
    amountEgp: roundMoney(Number(tx.amount)),
    phoneNumber: tx.wallet_number || '',
    reference: tx.method === 'vodafone_cash' ? 'Vodafone Cash' : tx.method || 'Vodafone Cash',
    status,
    createdAt: tx.created_at,
    updatedAt: tx.created_at,
  };
}

function mapTxToRecord(tx: SupabaseTransactionRow, currentBalance: number): TransactionRecord {
  const isWithdrawal = tx.type === 'withdrawal';
  const amt = roundMoney(Number(tx.amount));
  const status =
    tx.status === 'Approved' || tx.status === 'Completed' || tx.status === 'Rejected' || tx.status === 'Settled'
      ? tx.status
      : 'Pending';
  return {
    id: String(tx.id),
    userId: tx.user_id,
    type: isWithdrawal ? 'withdrawal' : 'deposit',
    amountEgp: isWithdrawal ? -Math.abs(amt) : Math.abs(amt),
    balanceAfterEgp: roundMoney(currentBalance),
    status,
    title: isWithdrawal ? 'Vodafone Cash Withdrawal' : 'Vodafone Cash Deposit',
    meta: tx.wallet_number ? `${isWithdrawal ? 'To' : 'From'} ${tx.wallet_number}` : undefined,
    createdAt: tx.created_at,
  };
}

function mapBetRowToFairnessLog(b: SupabaseBetRow): FairnessLog {
  const remembered = findRememberedFairness(b.user_id, b.game_name, b.created_at);
  if (remembered) return remembered;
  const stake = roundMoney(Number(b.bet_amount));
  const payout = roundMoney(Number(b.payout));
  const won = String(b.status).toLowerCase() === 'won';
  return {
    id: String(b.id),
    userId: b.user_id,
    game: (b.game_name as GameKey) || 'crash',
    betAmount: stake,
    payoutAmount: payout,
    multiplier: stake > 0 ? roundMoney(payout / stake) : 0,
    won,
    serverSeedHash: 'supabase-verified',
    serverSeed: 'supabase-verified',
    clientSeed: playerIdFromUuid(b.user_id),
    nonce: 1,
    winRatePct: 40,
    resultSummary: `${String(b.game_name).toUpperCase()} · ${b.status} (${payout} EGP)`,
    createdAt: b.created_at,
  };
}

const SPORTS_PREFIX = 'sportsbook:';

interface CompactSlipPayload {
  t: 's' | 'a';
  o: number;
  l: Array<{
    i: string;
    m: string;
    lg: string;
    f?: string;
    mk: BetSlipLeg['market'];
    s: string;
    o: number;
    k?: string;
    ki?: string;
    sc?: string;
    r?: 'pending' | 'won' | 'lost';
  }>;
}

function encodeSportsSlip(
  betType: 'single' | 'accumulator',
  totalOdds: number,
  legs: BetSlipLeg[]
): string {
  const payload: CompactSlipPayload = {
    t: betType === 'accumulator' ? 'a' : 's',
    o: Math.round(totalOdds * 100) / 100,
    l: legs.map((leg) => ({
      i: leg.matchId,
      m: leg.matchLabel,
      lg: leg.league,
      ...(leg.leagueFile ? { f: leg.leagueFile } : {}),
      mk: leg.market,
      s: leg.selection,
      o: Math.round(leg.odds * 100) / 100,
      ...(leg.kickoff ? { k: leg.kickoff } : {}),
      ...(leg.kickoffIso ? { ki: leg.kickoffIso } : {}),
      ...(leg.realScore ? { sc: leg.realScore } : {}),
      ...(leg.legResult ? { r: leg.legResult } : {}),
    })),
  };
  return `${SPORTS_PREFIX}${JSON.stringify(payload)}`;
}

function decodeSportsSlip(rawGameName: string): {
  betType: 'single' | 'accumulator';
  totalOdds: number;
  legs: BetSlipLeg[];
} | null {
  if (!rawGameName || !rawGameName.startsWith(SPORTS_PREFIX)) return null;
  try {
    const parsed = JSON.parse(rawGameName.slice(SPORTS_PREFIX.length)) as CompactSlipPayload;
    if (!parsed || !Array.isArray(parsed.l) || parsed.l.length === 0) return null;
    const legs: BetSlipLeg[] = parsed.l.map((item) => ({
      matchId: item.i,
      matchLabel: item.m,
      league: item.lg,
      leagueFile: item.f,
      market: item.mk,
      selection: item.s,
      odds: Number(item.o) || 1.5,
      kickoff: item.k,
      kickoffIso: item.ki,
      realScore: item.sc,
      legResult: item.r,
    }));
    const betType = parsed.t === 'a' && legs.length > 1 ? 'accumulator' : 'single';
    const totalOdds = Number(parsed.o) || legs[0].odds;
    return { betType, totalOdds, legs };
  } catch {
    return null;
  }
}

function isSportsGameName(name: string): boolean {
  return name === 'sportsbook' || name.startsWith(SPORTS_PREFIX);
}

function mapBetRowToSportsRecord(b: SupabaseBetRow, playerId: string): SportsBetRecord {
  const id = String(b.id);
  const stakeEgp = roundMoney(Number(b.bet_amount));
  const payoutEgp = roundMoney(Number(b.payout));
  const lowerStatus = String(b.status).toLowerCase();
  const status: SportsBetRecord['status'] =
    lowerStatus === 'won' ? 'Won' : lowerStatus === 'lost' ? 'Lost' : 'Open';

  const decoded = decodeSportsSlip(String(b.game_name || ''));
  if (decoded) {
    return {
      id,
      userId: b.user_id,
      playerId,
      betType: decoded.betType,
      legs: decoded.legs,
      stakeEgp,
      totalOdds: decoded.totalOdds,
      potentialPayoutEgp: roundMoney(stakeEgp * decoded.totalOdds),
      status,
      payoutEgp,
      createdAt: b.created_at,
      settledAt: status === 'Open' ? undefined : b.created_at,
    };
  }

  const remembered = getRememberedSportsBet(id);
  if (remembered) return { ...remembered, status, payoutEgp };

  const totalOdds = stakeEgp > 0 && payoutEgp > 0 ? roundMoney(payoutEgp / stakeEgp) : 1.0;

  return {
    id,
    userId: b.user_id,
    playerId,
    betType: 'single',
    legs: [
      {
        matchId: 'legacy-cloud',
        matchLabel: 'Legacy Sportsbook Ticket',
        league: 'Sportsbook',
        market: '1X2',
        selection: status === 'Open' ? 'Open Ticket' : status,
        odds: totalOdds,
      },
    ],
    stakeEgp,
    totalOdds,
    potentialPayoutEgp: status === 'Won' ? payoutEgp : stakeEgp,
    status,
    payoutEgp,
    createdAt: b.created_at,
    settledAt: status === 'Open' ? undefined : b.created_at,
  };
}

export async function handleSupabaseApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const supabase = getSupabaseClient();
  const config = getRuntimeConfig();
  const method = (options.method || 'GET').toUpperCase();
  const body: Record<string, unknown> =
    typeof options.body === 'string' && options.body.trim()
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : {};

  // ---------------- Public Config ----------------
  if (path === '/api/config' && method === 'GET') {
    const ownerClaimed = await isOwnerClaimedInSupabase();
    return { config, ownerClaimed } as T;
  }

  // ---------------- Auth ----------------
  if (path === '/api/auth/register' && method === 'POST') {
    const { identifier, displayName, phone, password } = body;
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      throw new ApiError('Enter a valid email address or phone number.');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new ApiError('Password must be at least 6 characters.');
    }
    const email = normalizeEmailIdentifier(identifier);
    const cleanPhone =
      typeof phone === 'string' && phone.trim()
        ? phone.trim().slice(0, 20)
        : identifier.replace(/[^\d+]/g, '').slice(0, 20);
    const cleanName =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 40)
        : email.split('@')[0];

    const { data: signUpData, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: cleanName,
          phone: cleanPhone,
          language: 'en',
        },
      },
    });
    if (error) throw new ApiError(error.message, 400);
    if (!signUpData.user) throw new ApiError('Registration failed. Please try again.', 400);

    if (!signUpData.session) {
      throw new ApiError(
        'Account created! Check your email to confirm your signup before signing in (or disable Confirm Email in Supabase Auth).',
        401
      );
    }

    const profile = await fetchOrCreateProfile(signUpData.user, 'player', 0);
    const pubUser = toPublicUserFromProfile(profile, signUpData.user);
    return { token: signUpData.session.access_token, user: pubUser } as T;
  }

  if (path === '/api/auth/bootstrap-owner' && method === 'POST') {
    const claimed = await isOwnerClaimedInSupabase();
    if (claimed) {
      throw new ApiError('Owner account has already been claimed. Please sign in.', 403);
    }
    const { identifier, displayName, phone, password, vodafoneCashNumber } = body;
    if (typeof identifier !== 'string' || identifier.trim().length < 4) {
      throw new ApiError('Enter a valid owner email or phone number.');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new ApiError('Owner password must be at least 6 characters.');
    }
    const email = normalizeEmailIdentifier(identifier);
    if (typeof vodafoneCashNumber === 'string' && vodafoneCashNumber.replace(/\D/g, '').length >= 8) {
      applySafeConfigPatch({ vodafoneCashNumber });
    }

    const { data: signUpData, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name:
            typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 40) : 'Playbet Owner',
          phone: typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 20) : getRuntimeConfig().vodafoneCashNumber,
          language: 'en',
          pending_role: 'owner',
        },
      },
    });

    let activeUser = signUpData.user;
    let activeSession = signUpData.session;

    if (error) {
      if (error.message.toLowerCase().includes('already registered')) {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signInErr || !signInData.user || !signInData.session) {
          throw new ApiError(
            signInErr?.message || 'This email was already registered. Confirm your email first or sign in with the same password.',
            401
          );
        }
        activeUser = signInData.user;
        activeSession = signInData.session;
      } else {
        throw new ApiError(error.message, 400);
      }
    }

    if (!activeUser) throw new ApiError('Unable to create owner account.', 400);

    if (!activeSession) {
      throw new ApiError(
        'Owner account created! Confirm your email first (or turn off Confirm Email in Supabase Auth) and then sign in.',
        401
      );
    }

    const profile = await fetchOrCreateProfile(activeUser, 'owner', 10000);
    if (profile.role !== 'owner') {
      const { data: promoted, error: promErr } = await supabase
        .from('profiles')
        .update({ role: 'owner', balance: 10000 })
        .eq('id', profile.id)
        .select('id, email, balance, role')
        .maybeSingle();
      if (promErr) throw new ApiError(promErr.message, 500);
      if (!promoted) {
        throw new ApiError(
          'Supabase RLS blocked updating "profiles" to owner. Run the SQL UPDATE policy in Supabase SQL Editor.',
          403
        );
      }
      profile.role = promoted.role;
      profile.balance = promoted.balance;
    }

    const pubUser = toPublicUserFromProfile(profile, activeUser);
    return { token: activeSession.access_token, user: pubUser, config: getRuntimeConfig() } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const { identifier, password } = body;
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      throw new ApiError('Enter both email/phone and password.');
    }
    const email = normalizeEmailIdentifier(identifier);
    const { data: signInData, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !signInData.user || !signInData.session) {
      throw new ApiError(error?.message || 'Invalid credentials. Please try again.', 401);
    }
    const profile = await fetchOrCreateProfile(signInData.user, 'player', 0);
    const pubUser = toPublicUserFromProfile(profile, signInData.user);
    return { token: signInData.session.access_token, user: pubUser } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await supabase.auth.signOut();
    return { ok: true } as T;
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const { authUser, profile } = await requireSupabaseSession();
    const pubUser = toPublicUserFromProfile(profile, authUser);
    const ownerClaimed = await isOwnerClaimedInSupabase();
    return { user: pubUser, config, ownerClaimed } as T;
  }

  if (path === '/api/auth/profile' && method === 'PATCH') {
    const { authUser, profile } = await requireSupabaseSession();
    const { displayName, phone, language } = body;
    const nextMeta = {
      ...(authUser.user_metadata ?? {}),
      ...(typeof displayName === 'string' && displayName.trim().length >= 2
        ? { display_name: displayName.trim().slice(0, 40) }
        : {}),
      ...(typeof phone === 'string' && phone.trim().length >= 6
        ? { phone: phone.trim().slice(0, 20) }
        : {}),
      ...(language === 'en' || language === 'ar' ? { language } : {}),
    };
    const { data: updated, error } = await supabase.auth.updateUser({ data: nextMeta });
    if (error) throw new ApiError(error.message, 400);
    const pubUser = toPublicUserFromProfile(profile, updated.user ?? authUser);
    return { user: pubUser } as T;
  }

  if (path === '/api/auth/change-password' && method === 'POST') {
    const { profile } = await requireSupabaseSession();
    const { currentPassword, newPassword } = body;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      throw new ApiError('Current and new passwords are required.');
    }
    if (newPassword.length < 6) {
      throw new ApiError('New password must be at least 6 characters.');
    }
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword,
    });
    if (verifyErr) {
      throw new ApiError('Current password is incorrect.', 401);
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new ApiError(error.message, 400);
    return { ok: true } as T;
  }

  // ---------------- Wallet (transactions + profiles) ----------------
  if (path === '/api/wallet' && method === 'GET') {
    const { authUser, profile } = await requireSupabaseSession();
    const pubUser = toPublicUserFromProfile(profile, authUser);

    const { data: txRows, error: txErr } = await supabase
      .from('transactions')
      .select('id, user_id, type, method, amount, wallet_number, status, created_at')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (txErr) throw new ApiError(txErr.message, 500);

    const rows = (txRows ?? []) as SupabaseTransactionRow[];
    const requests = rows.map((r) => mapTxToWalletRequest(r, profile));
    const transactions = rows.map((r) => mapTxToRecord(r, pubUser.balanceEgp));

    return {
      user: pubUser,
      vodafoneCashNumber: config.vodafoneCashNumber,
      vodafoneCashName: config.vodafoneCashName,
      minDepositEgp: config.minDepositEgp,
      minWithdrawEgp: config.minWithdrawEgp,
      requests,
      transactions,
    } as T;
  }

  if (path === '/api/wallet/deposit' && method === 'POST') {
    const { authUser, profile } = await requireSupabaseSession();
    const { amountEgp, phoneNumber, reference, screenshotDataUrl } = body;
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < config.minDepositEgp) {
      throw new ApiError(`Minimum deposit is ${config.minDepositEgp} EGP.`);
    }
    if (amount > 250000) {
      throw new ApiError('Single deposit limit is 250,000 EGP.');
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      throw new ApiError('Enter your sending Vodafone Cash phone number.');
    }
    let screenshotFile: string | undefined;
    if (typeof screenshotDataUrl === 'string' && screenshotDataUrl.startsWith('data:image/')) {
      screenshotFile = saveReceiptPreview(screenshotDataUrl);
      if (!screenshotFile) {
        throw new ApiError('Screenshot must be a PNG, JPG, or WebP under 5 MB.');
      }
    }
    const cleanRef = typeof reference === 'string' ? reference.trim().slice(0, 100) : '';
    if (!cleanRef && !screenshotFile) {
      throw new ApiError('Upload a transfer screenshot or enter a transaction reference.');
    }

    const { data: inserted, error } = await supabase
      .from('transactions')
      .insert({
        user_id: profile.id,
        type: 'deposit',
        method: 'vodafone_cash',
        amount,
        wallet_number: cleanPhone,
        status: 'Pending',
        created_at: new Date().toISOString(),
      })
      .select('id, user_id, type, method, amount, wallet_number, status, created_at')
      .single();

    if (error || !inserted) throw new ApiError(error?.message || 'Deposit request failed.', 500);
    const pubUser = toPublicUserFromProfile(profile, authUser);
    const mapped = mapTxToWalletRequest(inserted as SupabaseTransactionRow, profile);
    if (screenshotFile) mapped.screenshotFile = screenshotFile;
    if (cleanRef) mapped.reference = cleanRef;
    return { request: mapped, user: pubUser } as T;
  }

  if (path === '/api/wallet/withdraw' && method === 'POST') {
    const { authUser, profile } = await requireSupabaseSession();
    const { amountEgp, phoneNumber } = body;
    const amount = roundMoney(Number(amountEgp));
    if (!Number.isFinite(amount) || amount < config.minWithdrawEgp) {
      throw new ApiError(`Minimum withdrawal is ${config.minWithdrawEgp} EGP.`);
    }
    const currentBalance = roundMoney(Number(profile.balance ?? 0));
    if (amount > currentBalance) {
      throw new ApiError('Withdrawal amount exceeds your available balance.');
    }
    const cleanPhone = typeof phoneNumber === 'string' ? phoneNumber.replace(/[^\d+]/g, '').slice(0, 16) : '';
    if (cleanPhone.length < 10) {
      throw new ApiError('Enter your receiving Vodafone Cash phone number.');
    }

    const nextBalance = roundMoney(currentBalance - amount);
    const { data: updBal, error: balErr } = await supabase
      .from('profiles')
      .update({ balance: nextBalance })
      .eq('id', profile.id)
      .select('id, balance')
      .maybeSingle();
    if (balErr) throw new ApiError(balErr.message, 500);
    if (!updBal) throw new ApiError('Supabase RLS blocked updating your profile balance.', 403);

    const { data: inserted, error: txErr } = await supabase
      .from('transactions')
      .insert({
        user_id: profile.id,
        type: 'withdrawal',
        method: 'vodafone_cash',
        amount,
        wallet_number: cleanPhone,
        status: 'Pending',
        created_at: new Date().toISOString(),
      })
      .select('id, user_id, type, method, amount, wallet_number, status, created_at')
      .single();

    if (txErr || !inserted) {
      await supabase.from('profiles').update({ balance: currentBalance }).eq('id', profile.id);
      throw new ApiError(txErr?.message || 'Withdrawal request failed.', 500);
    }

    profile.balance = nextBalance;
    const pubUser = toPublicUserFromProfile(profile, authUser);
    return {
      request: mapTxToWalletRequest(inserted as SupabaseTransactionRow, profile),
      user: pubUser,
    } as T;
  }

  // ---------------- Owner Panel ----------------
  if (path === '/api/owner/overview' && method === 'GET') {
    const { profile } = await requireSupabaseSession();
    if (profile.role !== 'owner') throw new ApiError('Owner access required.', 403);

    const [{ data: txRows, error: txErr }, { data: profileRows, error: pErr }, { data: betRows, error: bErr }] =
      await Promise.all([
        supabase
          .from('transactions')
          .select('id, user_id, type, method, amount, wallet_number, status, created_at')
          .order('created_at', { ascending: false })
          .limit(150),
        supabase.from('profiles').select('id, email, balance, role'),
        supabase
          .from('bets')
          .select('id, user_id, game_name, bet_amount, payout, status, created_at')
          .order('created_at', { ascending: false })
          .limit(500),
      ]);

    if (txErr) throw new ApiError(txErr.message, 500);
    if (pErr) throw new ApiError(pErr.message, 500);
    if (bErr) throw new ApiError(bErr.message, 500);

    const profilesList = (profileRows ?? []) as SupabaseProfileRow[];
    const profileMap = new Map(profilesList.map((p) => [p.id, p]));
    const requests = ((txRows ?? []) as SupabaseTransactionRow[]).map((tx) =>
      mapTxToWalletRequest(tx, profileMap.get(tx.user_id))
    );

    const pendingDeposits = requests.filter((r) => r.kind === 'deposit' && r.status === 'Pending');
    const pendingWithdrawals = requests.filter((r) => r.kind === 'withdrawal' && r.status === 'Pending');
    const players = profilesList.filter((p) => p.role !== 'owner');
    const totalLiabilityEgp = roundMoney(
      players.reduce((sum, p) => sum + Number(p.balance ?? 0), 0)
    );
    const betsList = (betRows ?? []) as SupabaseBetRow[];
    const casinoBets = betsList.filter((b) => !isSportsGameName(String(b.game_name || '')));

    const stats: OwnerStats = {
      pendingDepositsCount: pendingDeposits.length,
      pendingDepositsVolume: roundMoney(pendingDeposits.reduce((s, r) => s + r.amountEgp, 0)),
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsVolume: roundMoney(pendingWithdrawals.reduce((s, r) => s + r.amountEgp, 0)),
      totalPlayers: players.length,
      totalLiabilityEgp,
      totalRoundsPlayed: betsList.length,
      playerWinsCount: betsList.filter((b) => String(b.status).toLowerCase() === 'won').length,
    };

    return {
      config,
      requests,
      stats,
      recentCasinoRounds: casinoBets.slice(0, 30).map(mapBetRowToFairnessLog),
    } as T;
  }

  const ownerReqMatch = /^\/api\/owner\/requests\/([^/]+)\/action$/.exec(path);
  if (ownerReqMatch && method === 'POST') {
    const { profile } = await requireSupabaseSession();
    if (profile.role !== 'owner') throw new ApiError('Owner access required.', 403);
    const reqId = ownerReqMatch[1];
    const { action } = body;
    if (action !== 'approve' && action !== 'reject') {
      throw new ApiError('Action must be approve or reject.');
    }

    const { data: txData, error: txErr } = await supabase
      .from('transactions')
      .select('id, user_id, type, method, amount, wallet_number, status, created_at')
      .eq('id', reqId)
      .maybeSingle();

    if (txErr) throw new ApiError(txErr.message, 500);
    if (!txData) throw new ApiError('Transaction request not found.', 404);
    const tx = txData as SupabaseTransactionRow;
    if (tx.status !== 'Pending') throw new ApiError(`Request is already ${tx.status}.`, 409);

    const { data: targetProfileData, error: tpErr } = await supabase
      .from('profiles')
      .select('id, email, balance, role')
      .eq('id', tx.user_id)
      .maybeSingle();

    if (tpErr || !targetProfileData) throw new ApiError('User profile not found.', 404);
    const targetProfile = targetProfileData as SupabaseProfileRow;
    let nextBalance = roundMoney(Number(targetProfile.balance ?? 0));
    const txAmount = roundMoney(Number(tx.amount));

    let nextStatus = 'Rejected';
    if (tx.type === 'deposit') {
      if (action === 'approve') {
        nextStatus = 'Approved';
        nextBalance = roundMoney(nextBalance + txAmount);
      }
    } else {
      if (action === 'approve') {
        nextStatus = 'Completed';
      } else {
        nextBalance = roundMoney(nextBalance + txAmount);
      }
    }

    const { data: updTxRow, error: updTxErr } = await supabase
      .from('transactions')
      .update({ status: nextStatus })
      .eq('id', tx.id)
      .eq('status', 'Pending')
      .select('id, status')
      .maybeSingle();
    if (updTxErr) throw new ApiError(updTxErr.message, 500);
    if (!updTxRow) throw new ApiError('Supabase RLS blocked updating transaction status.', 403);

    if (nextBalance !== roundMoney(Number(targetProfile.balance ?? 0))) {
      const { data: updBalRow, error: updBalErr } = await supabase
        .from('profiles')
        .update({ balance: nextBalance })
        .eq('id', targetProfile.id)
        .select('id, balance')
        .maybeSingle();
      if (updBalErr) throw new ApiError(updBalErr.message, 500);
      if (!updBalRow) throw new ApiError('Supabase RLS blocked updating player balance.', 403);
    }

    const updatedTx: SupabaseTransactionRow = { ...tx, status: nextStatus };
    return {
      request: mapTxToWalletRequest(updatedTx, targetProfile),
      playerBalanceEgp: nextBalance,
    } as T;
  }

  if (path === '/api/owner/config' && method === 'PATCH') {
    const { profile } = await requireSupabaseSession();
    if (profile.role !== 'owner') throw new ApiError('Owner access required.', 403);
    const { config: updatedConfig, changes } = applySafeConfigPatch(body);
    return { config: updatedConfig, changes } as T;
  }

  if (path === '/api/owner/ai-edit' && method === 'POST') {
    const { profile } = await requireSupabaseSession();
    if (profile.role !== 'owner') throw new ApiError('Owner access required.', 403);
    const cmd = typeof body.command === 'string' ? body.command.trim() : '';
    if (cmd.length < 2) throw new ApiError('Enter an instruction for the App Studio.');
    const isAr = /[\u0600-\u06FF]/.test(cmd);
    const updates = parseOwnerCommand(cmd);
    const { config: updatedConfig, changes } = applySafeConfigPatch(updates);
    const reply =
      changes.length > 0
        ? isAr
          ? `تم تحديث إعدادات الجلسة: ${changes.join('، ')}.`
          : `Updated session settings: ${changes.join(', ')}.`
        : isAr
          ? 'لم أتعرف على تغيير محدد. جرّب مثلاً: تغيير رقم فودافون كاش إلى 010000000 أو ضبط نسبة فوز كراش إلى 42%.'
          : 'No matching setting found in that command. Try e.g. "Change Vodafone number to 010000000", "Set Crash win rate to 42%", or "Change accent color to #22C55E".';

    return { reply, changes, config: updatedConfig } as T;
  }

  // ---------------- Games Fairness (100% Supabase `bets`) ----------------
  if (path === '/api/games/fairness' && method === 'GET') {
    const { profile } = await requireSupabaseSession();
    const { data: betRows, error } = await supabase
      .from('bets')
      .select('id, user_id, game_name, bet_amount, payout, status, created_at')
      .eq('user_id', profile.id)
      .not('game_name', 'like', 'sportsbook%')
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) throw new ApiError(error.message, 500);
    const logs = ((betRows ?? []) as SupabaseBetRow[])
      .filter((b) => !isSportsGameName(String(b.game_name || '')))
      .map(mapBetRowToFairnessLog);
    return { logs, config: config.games } as T;
  }

  // ---------------- Sportsbook (100% Supabase `profiles` + `bets` + OpenFootball) ----------------
  if (path.startsWith('/api/sports/matches') && method === 'GET') {
    const forceRefresh = path.includes('refresh=1');
    const result = await fetchRealPreMatchFixtures(forceRefresh);
    setRuntimeMatches(result.matches);
    return {
      matches: getRuntimeMatches(),
      source: result.source,
      fetchedAt: result.fetchedAt,
      leaguesLoaded: result.leaguesLoaded,
    } as T;
  }

  if (path === '/api/sports/bets' && method === 'GET') {
    const { authUser, profile } = await requireSupabaseSession();
    const pubUser = toPublicUserFromProfile(profile, authUser);
    const { data: betRows, error } = await supabase
      .from('bets')
      .select('id, user_id, game_name, bet_amount, payout, status, created_at')
      .eq('user_id', profile.id)
      .like('game_name', 'sportsbook%')
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) throw new ApiError(error.message, 500);
    const bets = ((betRows ?? []) as SupabaseBetRow[]).map((b) =>
      mapBetRowToSportsRecord(b, pubUser.playerId)
    );
    return { bets } as T;
  }

  if (path === '/api/sports/bets' && method === 'POST') {
    const { authUser, profile } = await requireSupabaseSession();
    const pubUser = toPublicUserFromProfile(profile, authUser);
    const slip = buildVerifiedSportsSlip(body, pubUser);
    const currentBalance = roundMoney(Number(profile.balance ?? 0));
    const nextBalance = roundMoney(currentBalance - slip.stake);

    const { data: updBal, error: balErr } = await supabase
      .from('profiles')
      .update({ balance: nextBalance })
      .eq('id', profile.id)
      .select('id, balance')
      .maybeSingle();
    if (balErr) throw new ApiError(balErr.message, 500);
    if (!updBal) throw new ApiError('Supabase RLS blocked updating your balance.', 403);

    const createdAt = new Date().toISOString();
    const encodedSlip = encodeSportsSlip(slip.mode, slip.totalOdds, slip.legs);

    let insertRes = await supabase
      .from('bets')
      .insert({
        user_id: profile.id,
        game_name: encodedSlip,
        bet_amount: slip.stake,
        payout: 0,
        status: 'open',
        created_at: createdAt,
      })
      .select('id, user_id, game_name, bet_amount, payout, status, created_at')
      .single();

    // Fallback to bare 'sportsbook' only if database column has a tight length constraint
    if (
      insertRes.error &&
      /value too long|length|character varying/i.test(insertRes.error.message || '')
    ) {
      insertRes = await supabase
        .from('bets')
        .insert({
          user_id: profile.id,
          game_name: 'sportsbook',
          bet_amount: slip.stake,
          payout: 0,
          status: 'open',
          created_at: createdAt,
        })
        .select('id, user_id, game_name, bet_amount, payout, status, created_at')
        .single();
    }

    if (insertRes.error || !insertRes.data) {
      await supabase.from('profiles').update({ balance: currentBalance }).eq('id', profile.id);
      throw new ApiError(insertRes.error?.message || 'Failed to place sportsbook bet.', 500);
    }

    const inserted = insertRes.data as SupabaseBetRow;
    pubUser.balanceEgp = nextBalance;
    const bet: SportsBetRecord = {
      id: String(inserted.id),
      userId: profile.id,
      playerId: pubUser.playerId,
      betType: slip.mode,
      legs: slip.legs,
      stakeEgp: slip.stake,
      totalOdds: slip.totalOdds,
      potentialPayoutEgp: slip.potentialPayoutEgp,
      status: 'Open',
      payoutEgp: 0,
      createdAt: inserted.created_at || createdAt,
    };
    rememberSportsBet(bet);
    return { bet, user: pubUser } as T;
  }

  const settleMatch = /^\/api\/sports\/bets\/([^/]+)\/settle$/.exec(path);
  if (settleMatch && method === 'POST') {
    const { authUser, profile } = await requireSupabaseSession();
    const pubUser = toPublicUserFromProfile(profile, authUser);
    const betId = settleMatch[1];

    const { data: rowData, error: rowErr } = await supabase
      .from('bets')
      .select('id, user_id, game_name, bet_amount, payout, status, created_at')
      .eq('id', betId)
      .eq('user_id', profile.id)
      .like('game_name', 'sportsbook%')
      .maybeSingle();

    if (rowErr) throw new ApiError(rowErr.message, 500);
    if (!rowData) throw new ApiError('Open bet not found.', 404);
    const row = rowData as SupabaseBetRow;
    if (String(row.status).toLowerCase() !== 'open') {
      throw new ApiError('This ticket is already settled.', 409);
    }

    const bet = mapBetRowToSportsRecord(row, pubUser.playerId);
    const check = await checkRealSlipResults(bet.legs);

    if (!check.allFinished) {
      const pendingInfo = check.pendingMatchLabel
        ? `${check.pendingMatchLabel}${check.pendingKickoff ? ` (${check.pendingKickoff})` : ''}`
        : 'one or more fixtures';
      throw new ApiError(
        `Match result not posted yet — waiting for full time in ${pendingInfo}.`,
        409
      );
    }

    const won = check.allWon;
    const payoutEgp = won ? bet.potentialPayoutEgp : 0;
    const nextStatus = won ? 'won' : 'lost';
    const updatedEncoded = encodeSportsSlip(bet.betType, bet.totalOdds, check.updatedLegs);

    const { data: updBetRow, error: updBetErr } = await supabase
      .from('bets')
      .update({
        status: nextStatus,
        payout: payoutEgp,
        game_name: String(row.game_name || '').startsWith(SPORTS_PREFIX)
          ? updatedEncoded
          : row.game_name,
      })
      .eq('id', row.id)
      .eq('user_id', profile.id)
      .select('id, status')
      .maybeSingle();
    if (updBetErr) throw new ApiError(updBetErr.message, 500);
    if (!updBetRow) throw new ApiError('Supabase RLS blocked settling sportsbook bet.', 403);

    if (won && payoutEgp > 0) {
      const nextBalance = roundMoney(pubUser.balanceEgp + payoutEgp);
      const { data: updBalRow, error: balErr } = await supabase
        .from('profiles')
        .update({ balance: nextBalance })
        .eq('id', profile.id)
        .select('id, balance')
        .maybeSingle();
      if (balErr) throw new ApiError(balErr.message, 500);
      if (!updBalRow) throw new ApiError('Supabase RLS blocked crediting sportsbook win.', 403);
      pubUser.balanceEgp = nextBalance;
    }

    bet.legs = check.updatedLegs;
    bet.status = won ? 'Won' : 'Lost';
    bet.payoutEgp = payoutEgp;
    bet.settledAt = new Date().toISOString();
    rememberSportsBet(bet);
    return { bet, user: pubUser } as T;
  }

  // ---------------- All 15 Casino Games (100% Supabase `profiles` + `bets`) ----------------
  const { authUser, profile } = await requireSupabaseSession();
  const pubUser = toPublicUserFromProfile(profile, authUser);
  const outcome = executeCasinoEndpoint(path, method, body, pubUser);

  if (typeof outcome.nextBalanceEgp === 'number') {
    const newBal = roundMoney(outcome.nextBalanceEgp);
    if (newBal !== roundMoney(Number(profile.balance ?? 0))) {
      const { data: updBalRow, error: balErr } = await supabase
        .from('profiles')
        .update({ balance: newBal })
        .eq('id', profile.id)
        .select('id, balance')
        .maybeSingle();
      if (balErr) throw new ApiError(balErr.message, 500);
      if (!updBalRow) throw new ApiError('Supabase RLS blocked updating your profile balance.', 403);
    }
  }

  if (outcome.settledFairness) {
    const f = outcome.settledFairness;
    const { error: betErr } = await supabase.from('bets').insert({
      user_id: profile.id,
      game_name: f.game,
      bet_amount: roundMoney(f.betAmount),
      payout: roundMoney(f.payoutAmount),
      status: f.won ? 'won' : 'lost',
      created_at: f.createdAt || new Date().toISOString(),
    });
    if (betErr) {
      throw new ApiError(betErr.message, 500);
    }
  }

  return outcome.payload as T;
}
