import { useState } from 'react';
import { ArrowDown, ArrowUp, Equal, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

interface HiLoOdds {
  higherMult: number;
  lowerMult: number;
  sameMult: number;
  higherChance: number;
  lowerChance: number;
}

interface HiLoProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SUIT_ICON: Record<Card['suit'], { sym: string; color: string }> = {
  S: { sym: '♠', color: 'text-slate-900' },
  C: { sym: '♣', color: 'text-slate-900' },
  H: { sym: '♥', color: 'text-red-600' },
  D: { sym: '♦', color: 'text-red-600' },
};

function PlayingCard({ card, size = 'lg', keySeed }: { card: Card; size?: 'lg' | 'sm'; keySeed?: string | number }) {
  const s = SUIT_ICON[card.suit];
  if (size === 'sm') {
    return (
      <div
        key={keySeed}
        className="w-10 h-14 rounded-lg bg-white border border-slate-300 shadow-md flex flex-col items-center justify-center shrink-0 animate-pb-card-in"
      >
        <span className={`font-display text-xs font-black leading-none ${s.color}`}>{card.rank}</span>
        <span className={`text-sm leading-none ${s.color}`}>{s.sym}</span>
      </div>
    );
  }
  return (
    <div
      key={keySeed}
      className="relative w-32 h-44 sm:w-36 sm:h-52 rounded-2xl bg-gradient-to-br from-white via-slate-50 to-slate-200 border-2 border-slate-300 shadow-[0_14px_32px_rgba(0,0,0,0.55)] p-3 flex flex-col justify-between animate-pb-card-in select-none"
    >
      <div className={`flex flex-col items-start leading-none ${s.color}`}>
        <span className="font-display text-2xl font-black">{card.rank}</span>
        <span className="text-xl">{s.sym}</span>
      </div>
      <div className={`text-center text-5xl sm:text-6xl leading-none ${s.color}`}>{s.sym}</div>
      <div className={`flex flex-col items-end leading-none rotate-180 ${s.color}`}>
        <span className="font-display text-2xl font-black">{card.rank}</span>
        <span className="text-xl">{s.sym}</span>
      </div>
    </div>
  );
}

export function HiLoGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: HiLoProps) {
  const [betAmount, setBetAmount] = useState(20);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [currentCard, setCurrentCard] = useState<Card | null>(null);
  const [history, setHistory] = useState<Card[]>([]);
  const [streak, setStreak] = useState(0);
  const [multiplier, setMultiplier] = useState(1);
  const [odds, setOdds] = useState<HiLoOdds | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  async function startRound() {
    if (!user) return onNeedAuth();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        roundId: string;
        currentCard: Card;
        history: Card[];
        streak: number;
        multiplier: number;
        odds: HiLoOdds;
        user: PublicUser;
      }>('/api/games/hilo/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount }),
      });
      setRoundId(res.roundId);
      setCurrentCard(res.currentCard);
      setHistory(res.history);
      setStreak(0);
      setMultiplier(1);
      setOdds(res.odds);
      setStatusMsg(lang === 'ar' ? 'اختر أعلى أو أقل أو نفس الرقم' : 'Predict the next card!');
      onBalanceUpdate(res.user);
      sfx.click();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Hi-Lo.');
    } finally {
      setBusy(false);
    }
  }

  async function makeGuess(guess: 'higher' | 'lower' | 'same') {
    if (!roundId || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        status: 'active' | 'lost';
        nextCard: Card;
        history: Card[];
        streak: number;
        multiplier: number;
        odds?: HiLoOdds;
        stepMult?: number;
        fairness?: FairnessLog;
        user?: PublicUser;
      }>('/api/games/hilo/guess', {
        method: 'POST',
        body: JSON.stringify({ roundId, guess }),
      });
      setCurrentCard(res.nextCard);
      setHistory(res.history);
      if (res.status === 'lost') {
        setRoundId(null);
        setOdds(null);
        setStreak(0);
        setMultiplier(0);
        setStatusMsg(`Missed on ${res.nextCard.rank}! Start a new streak.`);
        if (res.fairness) setLastFairness(res.fairness);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        sfx.loss();
      } else {
        setStreak(res.streak);
        setMultiplier(res.multiplier);
        if (res.odds) setOdds(res.odds);
        setStatusMsg(`Correct! ×${res.stepMult?.toFixed(2)} — Streak ${res.streak}`);
        sfx.gem();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Guess failed.');
    } finally {
      setBusy(false);
    }
  }

  async function cashOut() {
    if (!roundId || streak === 0 || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        payoutAmount: number;
        multiplier: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/hilo/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      setRoundId(null);
      setOdds(null);
      setLastFairness(res.fairness);
      setStatusMsg(`Cashed out +${formatEgp(res.payoutAmount)} EGP (${res.multiplier.toFixed(2)}×)!`);
      onBalanceUpdate(res.user, res.fairness);
      sfx.win();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Cashout failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
      {/* Controls Panel */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'قيمة الرهان (EGP)' : 'Bet Amount (EGP)'}
          </label>
          <input
            type="number"
            min={5}
            max={10000}
            disabled={Boolean(roundId)}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white outline-none focus:border-emerald-500 disabled:opacity-50"
          />
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 25, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                disabled={Boolean(roundId)}
                onClick={() => setBetAmount(v)}
                className="h-8 rounded-lg bg-[#0F1923] border border-[#2B3C4D] text-xs font-mono-num font-semibold text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {!roundId ? (
          <button
            type="button"
            disabled={busy}
            onClick={startRound}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052218] font-display text-sm font-black cursor-pointer transition-colors"
          >
            {lang === 'ar' ? 'ابدأ الجولة' : 'DEAL FIRST CARD'}
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={busy || !odds || odds.higherMult === 0}
              onClick={() => makeGuess('higher')}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 px-3.5 flex items-center justify-between text-white font-bold text-xs cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <ArrowUp className="w-4 h-4" /> HIGHER
              </span>
              <span className="font-mono-num">
                {odds && odds.higherMult > 0 ? `${odds.higherMult.toFixed(2)}× (${odds.higherChance}%)` : '—'}
              </span>
            </button>
            <button
              type="button"
              disabled={busy || !odds || odds.lowerMult === 0}
              onClick={() => makeGuess('lower')}
              className="w-full h-12 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-35 px-3.5 flex items-center justify-between text-white font-bold text-xs cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <ArrowDown className="w-4 h-4" /> LOWER
              </span>
              <span className="font-mono-num">
                {odds && odds.lowerMult > 0 ? `${odds.lowerMult.toFixed(2)}× (${odds.lowerChance}%)` : '—'}
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => makeGuess('same')}
              className="w-full h-11 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-35 px-3.5 flex items-center justify-between text-white font-bold text-xs cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <Equal className="w-4 h-4" /> SAME RANK
              </span>
              <span className="font-mono-num">12.00×</span>
            </button>

            <button
              type="button"
              disabled={busy || streak === 0}
              onClick={cashOut}
              className="w-full h-12 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-35 text-amber-950 font-display font-black text-sm cursor-pointer transition-colors"
            >
              CASH OUT {streak > 0 ? `(${formatEgp(betAmount * multiplier)} EGP)` : ''}
            </button>
          </div>
        )}

        {errorMsg && <p className="text-xs text-red-400 font-medium">{errorMsg}</p>}
        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
          >
            Verify last hand hash
          </button>
        )}
      </div>

      {/* Felt Stage */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0e3528] via-[#102b24] to-[#0d1c22] border border-[#2B3C4D] p-5 flex flex-col justify-between min-h-[380px] gap-4">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-emerald-300 font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>{statusMsg || 'Ace (1) lowest · King (13) highest'}</span>
          </div>
          <div className="font-mono-num text-sm font-black text-amber-300">
            {multiplier > 0 ? `${multiplier.toFixed(2)}×` : '0.00×'}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center flex-1 gap-4">
          {currentCard ? (
            <PlayingCard card={currentCard} keySeed={history.length} />
          ) : (
            <div className="w-32 h-44 sm:w-36 sm:h-52 rounded-2xl bg-gradient-to-br from-emerald-900 to-slate-900 border-2 border-emerald-400/40 shadow-2xl flex items-center justify-center animate-pb-float">
              <span className="font-display text-3xl font-black text-emerald-400/70">HI·LO</span>
            </div>
          )}
        </div>

        {/* Streak History Ribbon */}
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
            Card History ({history.length})
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 min-h-[60px]">
            {history.length === 0 ? (
              <span className="text-xs text-slate-500">Deal to begin your streak</span>
            ) : (
              history.slice(-10).map((c, i) => <PlayingCard key={i} card={c} size="sm" keySeed={`${i}-${c.rank}`} />)
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
