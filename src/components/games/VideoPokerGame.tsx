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

interface PayEntry {
  id: string;
  label: string;
  mult: number;
}

const DEFAULT_PAYTABLE: PayEntry[] = [
  { id: 'royal_flush', label: 'Royal Flush', mult: 800 },
  { id: 'straight_flush', label: 'Straight Flush', mult: 50 },
  { id: 'four_kind', label: 'Four of a Kind', mult: 25 },
  { id: 'full_house', label: 'Full House', mult: 9 },
  { id: 'flush', label: 'Flush', mult: 6 },
  { id: 'straight', label: 'Straight', mult: 4 },
  { id: 'three_kind', label: 'Three of a Kind', mult: 3 },
  { id: 'two_pair', label: 'Two Pair', mult: 2 },
  { id: 'jacks_better', label: 'Jacks or Better', mult: 1 },
];

const SUIT_META: Record<Card['suit'], { sym: string; color: string }> = {
  S: { sym: '♠', color: 'text-slate-900' },
  C: { sym: '♣', color: 'text-slate-900' },
  H: { sym: '♥', color: 'text-rose-600' },
  D: { sym: '♦', color: 'text-rose-600' },
};

interface VideoPokerProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function VideoPokerGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: VideoPokerProps) {
  const [betAmount, setBetAmount] = useState(20);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [hand, setHand] = useState<Card[]>([]);
  const [holds, setHolds] = useState<boolean[]>([false, false, false, false, false]);
  const [paytable, setPaytable] = useState<PayEntry[]>(DEFAULT_PAYTABLE);
  const [activeWinId, setActiveWinId] = useState<string>('none');
  const [resultLabel, setResultLabel] = useState<string>('');
  const [payout, setPayout] = useState<number>(0);
  const [dealKey, setDealKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  async function deal() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    setActiveWinId('none');
    setResultLabel('');
    setPayout(0);
    setHolds([false, false, false, false, false]);

    try {
      const res = await apiRequest<{
        roundId: string;
        hand: Card[];
        previewHand: PayEntry;
        paytable: PayEntry[];
        user: PublicUser;
      }>('/api/games/videopoker/deal', {
        method: 'POST',
        body: JSON.stringify({ betAmount }),
      });
      setRoundId(res.roundId);
      setHand(res.hand);
      setPaytable(res.paytable);
      setActiveWinId(res.previewHand.id);
      setDealKey((k) => k + 1);
      onBalanceUpdate(res.user);
      sfx.click();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Deal failed.');
    } finally {
      setBusy(false);
    }
  }

  async function draw() {
    if (!roundId || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        hand: Card[];
        evaluation: PayEntry;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/videopoker/draw', {
        method: 'POST',
        body: JSON.stringify({ roundId, holds }),
      });
      setRoundId(null);
      setHand(res.hand);
      setActiveWinId(res.evaluation.id);
      setResultLabel(res.evaluation.label);
      setPayout(res.payoutAmount);
      setDealKey((k) => k + 1);
      setLastFairness(res.fairness);
      onBalanceUpdate(res.user, res.fairness);
      if (res.payoutAmount >= betAmount * 9) sfx.jackpot();
      else if (res.payoutAmount > 0) sfx.win();
      else sfx.loss();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Draw failed.');
    } finally {
      setBusy(false);
    }
  }

  function toggleHold(i: number) {
    if (!roundId || busy) return;
    setHolds((prev) => {
      const copy = [...prev];
      copy[i] = !copy[i];
      return copy;
    });
    sfx.click();
  }

  return (
    <div className="space-y-4">
      {/* 2026 Luxury Obsidian & Brass Digital Poker Cabinet */}
      <div className="rounded-3xl pb-stage-panel p-5 sm:p-7 space-y-6 overflow-hidden border border-amber-300/20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[520px] h-[200px] opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.35) 0%, transparent 70%)' }}
        />

        {/* Dynamic Live Paytable */}
        <div className="relative grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
          {paytable.map((row) => {
            const hit = activeWinId === row.id;
            const liveWin = Math.round(betAmount * row.mult);
            return (
              <div
                key={row.id}
                className={`rounded-xl px-2 py-2 border text-center transition-all ${
                  hit
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-200 text-[#261402] shadow-[0_0_22px_rgba(251,191,36,0.55)] scale-[1.03]'
                    : 'bg-white/[0.03] border-white/[0.07] text-slate-300'
                }`}
              >
                <div className={`text-[9px] font-bold leading-tight truncate ${hit ? 'text-[#261402]' : 'text-slate-400'}`}>
                  {row.label}
                </div>
                <div className={`font-mono-num text-xs font-black mt-0.5 ${hit ? 'text-[#261402]' : 'text-amber-300'}`}>
                  {row.mult}×
                </div>
                <div className={`font-mono-num text-[9px] ${hit ? 'text-[#261402]/80 font-bold' : 'text-slate-500'}`}>
                  {liveWin >= 1000 ? `${(liveWin / 1000).toFixed(liveWin % 1000 === 0 ? 0 : 1)}k` : liveWin}
                </div>
              </div>
            );
          })}
        </div>

        {/* Status / Result Banner */}
        <div className="relative text-center min-h-[34px] flex items-center justify-center">
          {resultLabel ? (
            <div
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl border animate-pb-ball-pop ${
                payout > 0
                  ? 'bg-emerald-500/18 border-emerald-400/60 text-emerald-200 shadow-[0_0_24px_-6px_rgba(16,185,129,0.55)]'
                  : 'bg-white/[0.04] border-white/10 text-slate-400'
              }`}
            >
              {payout > 0 && <Sparkles className="w-4 h-4 text-amber-300" />}
              <span className="font-display text-base sm:text-lg font-black">
                {resultLabel} {payout > 0 ? `· +${formatEgp(payout)} EGP` : ''}
              </span>
            </div>
          ) : roundId ? (
            <span className="text-xs font-bold tracking-[0.14em] text-amber-200 uppercase">
              {lang === 'ar' ? 'اضغط على الأوراق للاحتفاظ بها ثم اسحب البدائل' : 'Tap cards to HOLD, then press DRAW'}
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-400">
              {lang === 'ar' ? 'جاكس أور بيتر · ٥ أوراق' : 'Jacks or Better · 5-Card Draw Video Poker'}
            </span>
          )}
        </div>

        {/* 5-Card Linen Rack */}
        <div className="relative grid grid-cols-5 gap-2 sm:gap-3.5 max-w-2xl mx-auto">
          {hand.length === 0
            ? [0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="aspect-[2.5/3.6] rounded-2xl pb-card-back flex items-center justify-center"
                >
                  <div className="w-8 h-8 rounded-full border border-amber-300/45 flex items-center justify-center">
                    <span className="font-display text-xs font-black text-amber-300/80">P</span>
                  </div>
                </div>
              ))
            : hand.map((c, i) => {
                const s = SUIT_META[c.suit];
                const held = holds[i];
                return (
                  <button
                    key={`${dealKey}-${i}`}
                    type="button"
                    disabled={!roundId || busy}
                    onClick={() => toggleHold(i)}
                    className={`relative aspect-[2.5/3.6] rounded-2xl pb-card-face p-1.5 sm:p-2.5 flex flex-col justify-between transition-all cursor-pointer animate-pb-card-in overflow-hidden ${
                      held
                        ? '-translate-y-2.5 ring-2 ring-amber-300 shadow-[0_18px_30px_-10px_rgba(251,191,36,0.55)]'
                        : 'hover:-translate-y-1'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.55) 0%, transparent 45%)' }}
                    />
                    <div className={`relative text-start text-xs sm:text-base font-black leading-none ${s.color}`}>
                      {c.rank}
                      <div className="text-[11px] sm:text-sm mt-0.5">{s.sym}</div>
                    </div>
                    <div className={`relative text-center text-2xl sm:text-4xl leading-none ${s.color}`}>{s.sym}</div>
                    <div className={`relative text-end text-xs sm:text-base font-black leading-none rotate-180 ${s.color}`}>
                      {c.rank}
                    </div>
                    {/* Integrated bottom HOLD lock bar */}
                    {held && (
                      <div className="absolute inset-x-0 bottom-0 h-5 sm:h-6 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500 text-[#261402] text-[9px] sm:text-[10px] font-black tracking-[0.18em] flex items-center justify-center shadow-inner">
                        {lang === 'ar' ? 'ثابت' : 'HELD'}
                      </div>
                    )}
                  </button>
                );
              })}
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-3xl pb-glass-panel p-5 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
        <div className="space-y-2">
          <GameBetBar
            lang={lang}
            user={user}
            betAmount={betAmount}
            minBet={5}
            maxBet={10000}
            disabled={Boolean(roundId)}
            onChangeBet={setBetAmount}
            onOpenDeposit={onOpenDeposit}
          />
          {lastFairness && (
            <button
              type="button"
              onClick={() => onOpenFairness(lastFairness)}
              className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تحقق من عدالة اليد' : 'Verify draw fairness'}</span>
            </button>
          )}
        </div>
        {!roundId ? (
          <button
            type="button"
            disabled={busy}
            onClick={deal}
            className="h-13 px-9 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-45"
          >
            {lang === 'ar' ? 'وزّع الأوراق' : 'DEAL CARDS'}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={draw}
            className="h-13 px-9 rounded-2xl pb-btn-amber font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-45"
          >
            {lang === 'ar' ? 'اسحب البدائل' : 'DRAW CARDS'}
          </button>
        )}
      </div>
      {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
    </div>
  );
}
