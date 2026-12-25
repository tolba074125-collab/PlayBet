import { useState } from 'react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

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
  H: { sym: '♥', color: 'text-red-600' },
  D: { sym: '♦', color: 'text-red-600' },
};

interface VideoPokerProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function VideoPokerGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: VideoPokerProps) {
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
      if (res.payoutAmount > 0) sfx.win();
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
      <div className="rounded-3xl bg-gradient-to-b from-[#17213d] via-[#122038] to-[#0b1324] border-2 border-amber-400/40 p-4 sm:p-6 space-y-5 shadow-2xl">
        {/* Classic Glowing Paytable Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
          {paytable.map((row) => {
            const hit = activeWinId === row.id;
            return (
              <div
                key={row.id}
                className={`rounded-lg p-1.5 border text-center transition-all ${
                  hit
                    ? 'bg-amber-400 border-amber-200 text-amber-950 shadow-[0_0_16px_rgba(250,204,21,0.75)]'
                    : 'bg-black/40 border-white/10 text-slate-300'
                }`}
              >
                <div className="text-[9px] font-bold leading-tight truncate">{row.label}</div>
                <div className={`font-mono-num text-xs font-black ${hit ? 'text-amber-950' : 'text-amber-300'}`}>
                  {row.mult}×
                </div>
              </div>
            );
          })}
        </div>

        {/* Result Banner */}
        <div className="text-center min-h-[26px]">
          {resultLabel ? (
            <span
              className={`font-display text-lg font-black ${
                payout > 0 ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {resultLabel} {payout > 0 ? `· +${formatEgp(payout)} EGP` : ''}
            </span>
          ) : roundId ? (
            <span className="text-xs font-bold tracking-wider text-amber-200 uppercase">
              Tap cards to HOLD, then press DRAW
            </span>
          ) : (
            <span className="text-xs font-semibold text-slate-400">
              Jacks or Better · 5-Card Draw Video Poker
            </span>
          )}
        </div>

        {/* 5-Card Rack */}
        <div className="grid grid-cols-5 gap-2 sm:gap-3.5 max-w-2xl mx-auto">
          {hand.length === 0
            ? [0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="aspect-[2.5/3.6] rounded-xl bg-gradient-to-br from-indigo-900 to-slate-900 border-2 border-indigo-400/40 flex items-center justify-center"
                >
                  <span className="font-display text-lg font-black text-indigo-300/40">PB</span>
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
                    className={`relative aspect-[2.5/3.6] rounded-xl bg-gradient-to-br from-white to-slate-200 border-2 p-1.5 sm:p-2.5 flex flex-col justify-between transition-all cursor-pointer animate-pb-card-in ${
                      held
                        ? 'border-amber-400 -translate-y-2 shadow-[0_10px_22px_rgba(250,204,21,0.5)]'
                        : 'border-slate-300 hover:-translate-y-1 shadow-xl'
                    }`}
                  >
                    {held && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-400 text-amber-950 text-[9px] font-black px-2 py-0.5 rounded-full shadow">
                        HOLD
                      </span>
                    )}
                    <div className={`text-left text-xs sm:text-base font-black leading-none ${s.color}`}>
                      {c.rank}
                      <div className="text-[11px] sm:text-sm">{s.sym}</div>
                    </div>
                    <div className={`text-center text-2xl sm:text-4xl leading-none ${s.color}`}>{s.sym}</div>
                    <div className={`text-right text-xs sm:text-base font-black leading-none rotate-180 ${s.color}`}>
                      {c.rank}
                    </div>
                  </button>
                );
              })}
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={5}
            max={10000}
            disabled={Boolean(roundId)}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-28 h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white disabled:opacity-50"
          />
          {lastFairness && (
            <button
              type="button"
              onClick={() => onOpenFairness(lastFairness)}
              className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
            >
              Verify Hash
            </button>
          )}
        </div>
        {!roundId ? (
          <button
            type="button"
            disabled={busy}
            onClick={deal}
            className="h-12 px-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052218] font-display font-black text-sm cursor-pointer"
          >
            {lang === 'ar' ? 'وزّع' : 'DEAL CARDS'}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={draw}
            className="h-12 px-8 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-display font-black text-sm cursor-pointer"
          >
            {lang === 'ar' ? 'اسحب البدائل' : 'DRAW'}
          </button>
        )}
      </div>
      {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
    </div>
  );
}
