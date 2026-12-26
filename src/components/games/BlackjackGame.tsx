import { useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

interface BlackjackGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

function suitGlyph(s: Card['suit']) {
  if (s === 'H') return { glyph: '♥', red: true };
  if (s === 'D') return { glyph: '♦', red: true };
  if (s === 'C') return { glyph: '♣', red: false };
  return { glyph: '♠', red: false };
}

function PlayingCard({ card, hidden, index = 0 }: { card?: Card; hidden?: boolean; index?: number }) {
  if (hidden || !card) {
    return (
      <div
        style={{ animationDelay: `${index * 90}ms` }}
        className="w-18 h-26 sm:w-22 sm:h-32 rounded-2xl pb-card-back flex items-center justify-center animate-pb-card-in shrink-0"
      >
        <div className="w-7 h-7 rounded-full border border-amber-300/50 flex items-center justify-center">
          <span className="text-[11px] font-display font-black text-amber-300/90">P</span>
        </div>
      </div>
    );
  }
  const { glyph, red } = suitGlyph(card.suit);
  return (
    <div
      style={{ animationDelay: `${index * 90}ms` }}
      className="w-18 h-26 sm:w-22 sm:h-32 rounded-2xl pb-card-face p-2.5 flex flex-col justify-between animate-pb-card-in shrink-0 relative overflow-hidden"
    >
      {/* Subtle diagonal glass sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.55) 0%, transparent 45%)' }}
      />
      <div className={`relative text-sm sm:text-base font-black leading-none ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
        <div className="text-xs leading-none mt-0.5">{glyph}</div>
      </div>
      <div className={`relative text-3xl sm:text-4xl text-center leading-none ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {glyph}
      </div>
      <div className={`relative text-xs sm:text-sm font-black leading-none text-end rotate-180 ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </div>
    </div>
  );
}

export function BlackjackGame({
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: BlackjackGameProps) {
  const [betAmount, setBetAmount] = useState('50');
  const [handId, setHandId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'active' | 'done'>('idle');
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [playerTotal, setPlayerTotal] = useState(0);
  const [dealerTotal, setDealerTotal] = useState(0);
  const [canDouble, setCanDouble] = useState(false);
  const [outcomeLabel, setOutcomeLabel] = useState('');
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function applyState(res: {
    handId?: string;
    status: 'active' | 'done';
    playerHand: Card[];
    dealerHand: Card[];
    playerTotal: number;
    dealerTotal?: number;
    dealerUpTotal?: number;
    canDouble?: boolean;
    outcome?: string;
    label?: string;
    payoutAmount?: number;
    fairness?: FairnessLog;
    user?: PublicUser;
  }) {
    setPlayerHand(res.playerHand);
    setDealerHand(res.dealerHand);
    setPlayerTotal(res.playerTotal);
    setDealerTotal(res.dealerTotal ?? res.dealerUpTotal ?? 0);
    setCanDouble(Boolean(res.canDouble));
    if (res.status === 'active') {
      setHandId(res.handId ?? handId);
      setPhase('active');
      setOutcomeLabel('');
      setPayout(0);
    } else {
      setPhase('done');
      setHandId(null);
      setOutcomeLabel(res.label ?? '');
      setPayout(res.payoutAmount ?? 0);
      if (res.outcome === 'blackjack') sfx.jackpot();
      else if (res.outcome === 'player_win') sfx.win();
      else if (res.outcome === 'push') sfx.click();
      else sfx.loss();
    }
    if (res.user) onBalanceUpdate(res.user, res.fairness);
  }

  async function deal() {
    if (!user) return onNeedAuth();
    setError('');
    setBusy(true);
    sfx.click();
    try {
      const res = await apiRequest<Parameters<typeof applyState>[0]>('/api/games/blackjack/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: Number(betAmount) }),
      });
      applyState(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to deal hand.');
    } finally {
      setBusy(false);
    }
  }

  async function action(kind: 'hit' | 'stand' | 'double') {
    if (!handId || busy) return;
    setError('');
    setBusy(true);
    sfx.click();
    try {
      const res = await apiRequest<Parameters<typeof applyState>[0]>(`/api/games/blackjack/${kind}`, {
        method: 'POST',
        body: JSON.stringify({ handId }),
      });
      applyState(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400 font-medium">
          {lang === 'ar' ? 'البلاك جاك يدفع 3:2 · الموزع يتوقف على 17' : 'Blackjack pays 3:2 · Dealer stands on 17'}
        </span>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'العدالة' : 'Fairness'}</span>
        </button>
      </div>

      {/* 2026 Velvet Studio Blackjack Felt Table */}
      <div className="rounded-3xl pb-felt-table p-6 sm:p-9 min-h-[390px] flex flex-col justify-between overflow-hidden">
        {/* Decorative brass arc */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[250px] rounded-full border border-amber-300/12"
        />

        {/* Dealer Hand */}
        <div className="relative text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-100/75">
            <span>{lang === 'ar' ? 'الموزع' : 'Dealer'}</span>
            {dealerHand.length > 0 && (
              <span className="font-mono-num text-xs font-black px-2 py-0.5 rounded-lg bg-black/45 border border-white/15 text-white">
                {dealerTotal}{phase === 'active' ? '+' : ''}
              </span>
            )}
          </div>
          <div className="flex items-center justify-center -space-x-3 sm:-space-x-2 min-h-[118px]">
            {dealerHand.length > 0 ? (
              <>
                {dealerHand.map((c, i) => (
                  <PlayingCard key={`d-${i}-${c.rank}${c.suit}`} card={c} index={i} />
                ))}
                {phase === 'active' && dealerHand.length === 1 && <PlayingCard hidden index={1} />}
              </>
            ) : (
              <div className="w-18 h-26 sm:w-22 sm:h-32 rounded-2xl border border-dashed border-amber-200/20 flex items-center justify-center text-[10px] font-semibold uppercase tracking-widest text-emerald-100/35">
                {lang === 'ar' ? 'طاولة جاهزة' : 'Ready'}
              </div>
            )}
          </div>
        </div>

        {/* Center Engraved Rules / Result Banner */}
        <div className="relative text-center min-h-[44px] flex items-center justify-center">
          {outcomeLabel ? (
            <div
              className={`inline-flex items-center gap-2 px-5 py-2 rounded-2xl border animate-pb-ball-pop ${
                payout > 0
                  ? 'bg-emerald-500/20 border-emerald-300/65 text-emerald-200 shadow-[0_0_28px_-6px_rgba(16,185,129,0.55)]'
                  : 'bg-black/50 border-white/15 text-rose-200'
              }`}
            >
              {payout > 0 && <Sparkles className="w-4 h-4 text-amber-300" />}
              <span className="font-display text-lg font-black tracking-wide">
                {outcomeLabel}
                {payout > 0 ? ` · +${formatEgp(payout)} EGP` : ''}
              </span>
            </div>
          ) : (
            <div className="text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-200/30 select-none">
              BLACKJACK PAYS 3 TO 2 · INSURANCE 2 TO 1
            </div>
          )}
        </div>

        {/* Player Hand */}
        <div className="relative text-center space-y-3">
          <div className="flex items-center justify-center -space-x-3 sm:-space-x-2 min-h-[118px]">
            {playerHand.length > 0 ? (
              playerHand.map((c, i) => (
                <PlayingCard key={`p-${i}-${c.rank}${c.suit}`} card={c} index={i} />
              ))
            ) : (
              <div className="w-20 h-20 rounded-full border-2 border-amber-300/25 flex items-center justify-center">
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-200/45">
                  {lang === 'ar' ? 'رهان' : 'BET'}
                </span>
              </div>
            )}
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white">
            <span>{lang === 'ar' ? 'يدك' : 'Your Hand'}</span>
            {playerHand.length > 0 && (
              <span
                className={`font-mono-num text-xs font-black px-2 py-0.5 rounded-lg border ${
                  playerTotal === 21
                    ? 'bg-amber-400/25 border-amber-300/70 text-amber-200'
                    : playerTotal > 21
                      ? 'bg-rose-500/25 border-rose-400/70 text-rose-200'
                      : 'bg-black/45 border-white/15 text-emerald-300'
                }`}
              >
                {playerTotal}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-3">
        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {phase === 'active' ? (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => action('hit')}
              className="h-13 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-45"
            >
              {lang === 'ar' ? 'سحب' : 'HIT'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => action('stand')}
              className="h-13 rounded-2xl pb-btn-amber font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-45"
            >
              {lang === 'ar' ? 'توقف' : 'STAND'}
            </button>
            <button
              type="button"
              disabled={busy || !canDouble}
              onClick={() => action('double')}
              className="h-13 rounded-2xl pb-btn-secondary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-35"
            >
              {lang === 'ar' ? 'مضاعفة' : 'DOUBLE'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
            <GameBetBar
              lang={lang}
              user={user}
              betAmount={Number(betAmount) || 0}
              minBet={10}
              maxBet={10000}
              disabled={busy}
              onChangeBet={(n) => setBetAmount(String(n))}
              onOpenDeposit={onOpenDeposit}
            />
            <button
              type="button"
              disabled={busy}
              onClick={deal}
              className="md:w-56 h-13 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-50"
            >
              {busy
                ? lang === 'ar' ? 'جاري التوزيع...' : 'DEALING...'
                : lang === 'ar' ? 'توزيع الورق' : 'DEAL HAND'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
