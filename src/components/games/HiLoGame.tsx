import { useState } from 'react';
import { ArrowDown, ArrowUp, Equal, ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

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
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SUIT_ICON: Record<Card['suit'], { sym: string; color: string }> = {
  S: { sym: '♠', color: 'text-slate-900' },
  C: { sym: '♣', color: 'text-slate-900' },
  H: { sym: '♥', color: 'text-rose-600' },
  D: { sym: '♦', color: 'text-rose-600' },
};

function PlayingCard({ card, size = 'lg', keySeed }: { card: Card; size?: 'lg' | 'sm'; keySeed?: string | number }) {
  const s = SUIT_ICON[card.suit];
  if (size === 'sm') {
    return (
      <div
        key={keySeed}
        className="w-10 h-14 rounded-xl pb-card-face flex flex-col items-center justify-center shrink-0 animate-pb-card-in"
      >
        <span className={`font-display text-xs font-black leading-none ${s.color}`}>{card.rank}</span>
        <span className={`text-sm leading-none mt-0.5 ${s.color}`}>{s.sym}</span>
      </div>
    );
  }
  return (
    <div
      key={keySeed}
      className="relative w-36 h-52 sm:w-40 sm:h-56 rounded-3xl pb-card-face p-3.5 flex flex-col justify-between animate-pb-card-in select-none overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.6) 0%, transparent 46%)' }}
      />
      <div className={`relative flex flex-col items-start leading-none ${s.color}`}>
        <span className="font-display text-3xl font-black">{card.rank}</span>
        <span className="text-xl">{s.sym}</span>
      </div>
      <div className={`relative text-center text-6xl leading-none ${s.color}`}>{s.sym}</div>
      <div className={`relative flex flex-col items-end leading-none rotate-180 ${s.color}`}>
        <span className="font-display text-3xl font-black">{card.rank}</span>
        <span className="text-xl">{s.sym}</span>
      </div>
    </div>
  );
}

export function HiLoGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: HiLoProps) {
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
      setStatusMsg(lang === 'ar' ? 'اختر أعلى أو أقل أو نفس الرقم' : 'Predict the next card in the deck');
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
        setStatusMsg(lang === 'ar' ? `خسرت على ${res.nextCard.rank}` : `Missed on ${res.nextCard.rank} — deal a new streak`);
        if (res.fairness) setLastFairness(res.fairness);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        sfx.boom();
      } else {
        setStreak(res.streak);
        setMultiplier(res.multiplier);
        if (res.odds) setOdds(res.odds);
        setStatusMsg(
          lang === 'ar'
            ? `صحيح! ×${res.stepMult?.toFixed(2)} · سلسلة ${res.streak}`
            : `Hit! ×${res.stepMult?.toFixed(2)} · Streak ${res.streak}`,
        );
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
      setStatusMsg(
        lang === 'ar'
          ? `تم السحب +${formatEgp(res.payoutAmount)} ج.م (${res.multiplier.toFixed(2)}×)`
          : `Cashed out +${formatEgp(res.payoutAmount)} EGP (${res.multiplier.toFixed(2)}×)`,
      );
      onBalanceUpdate(res.user, res.fairness);
      sfx.win();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Cashout failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-4 items-start">
      {/* Studio Control Sidebar */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-4">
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

        {!roundId ? (
          <button
            type="button"
            disabled={busy}
            onClick={startRound}
            className="w-full h-13 rounded-2xl pb-btn-primary font-display text-sm font-black tracking-wide cursor-pointer disabled:opacity-50"
          >
            {lang === 'ar' ? 'ابدأ الجولة' : 'DEAL FIRST CARD'}
          </button>
        ) : (
          <div className="space-y-2.5">
            {/* HIGHER button with live win probability progress bar */}
            <button
              type="button"
              disabled={busy || !odds || odds.higherMult === 0}
              onClick={() => makeGuess('higher')}
              className="relative w-full h-13 rounded-2xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/50 disabled:opacity-35 px-4 flex items-center justify-between text-white font-bold text-xs cursor-pointer transition-all overflow-hidden"
            >
              {odds && odds.higherChance > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 start-0 bg-emerald-400/18 transition-all duration-300"
                  style={{ width: `${odds.higherChance}%` }}
                />
              )}
              <span className="relative flex items-center gap-2 font-display text-sm font-black text-emerald-200">
                <ArrowUp className="w-4 h-4" />
                {lang === 'ar' ? 'أعلى' : 'HIGHER'}
              </span>
              <span className="relative font-mono-num text-xs font-extrabold text-white">
                {odds && odds.higherMult > 0 ? `${odds.higherMult.toFixed(2)}× · ${odds.higherChance}%` : '—'}
              </span>
            </button>

            {/* LOWER button with live win probability progress bar */}
            <button
              type="button"
              disabled={busy || !odds || odds.lowerMult === 0}
              onClick={() => makeGuess('lower')}
              className="relative w-full h-13 rounded-2xl bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/50 disabled:opacity-35 px-4 flex items-center justify-between text-white font-bold text-xs cursor-pointer transition-all overflow-hidden"
            >
              {odds && odds.lowerChance > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 start-0 bg-sky-400/18 transition-all duration-300"
                  style={{ width: `${odds.lowerChance}%` }}
                />
              )}
              <span className="relative flex items-center gap-2 font-display text-sm font-black text-sky-200">
                <ArrowDown className="w-4 h-4" />
                {lang === 'ar' ? 'أقل' : 'LOWER'}
              </span>
              <span className="relative font-mono-num text-xs font-extrabold text-white">
                {odds && odds.lowerMult > 0 ? `${odds.lowerMult.toFixed(2)}× · ${odds.lowerChance}%` : '—'}
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => makeGuess('same')}
              className="w-full h-11 rounded-2xl bg-purple-500/18 hover:bg-purple-500/28 border border-purple-400/45 disabled:opacity-35 px-4 flex items-center justify-between text-purple-100 font-bold text-xs cursor-pointer transition-all"
            >
              <span className="flex items-center gap-2">
                <Equal className="w-4 h-4" />
                {lang === 'ar' ? 'نفس الرقم' : 'SAME RANK'}
              </span>
              <span className="font-mono-num font-black text-purple-200">12.00×</span>
            </button>

            <button
              type="button"
              disabled={busy || streak === 0}
              onClick={cashOut}
              className="w-full h-13 rounded-2xl pb-btn-amber disabled:opacity-35 font-display font-black text-sm tracking-wide cursor-pointer"
            >
              {lang === 'ar' ? 'سحب الأرباح' : 'CASH OUT'}{' '}
              {streak > 0 ? `· ${formatEgp(betAmount * multiplier)} EGP` : ''}
            </button>
          </div>
        )}

        {errorMsg && <p className="text-xs text-rose-400 font-medium">{errorMsg}</p>}
        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'تحقق من عدالة السلسلة' : 'Verify streak fairness'}</span>
          </button>
        )}
      </div>

      {/* Velvet Studio Hero Card Stage */}
      <div className="rounded-3xl pb-felt-table p-6 flex flex-col justify-between min-h-[420px] gap-6 overflow-hidden">
        {/* Top Status Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-100/90 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">{statusMsg || (lang === 'ar' ? 'الآس (1) الأقل · الملك (13) الأعلى' : 'Ace (1) lowest · King (13) highest')}</span>
          </div>
          <div className="pb-stat-strip rounded-xl px-3 py-1.5 flex items-center gap-2.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              {lang === 'ar' ? 'السلسلة' : 'Streak'} {streak}
            </span>
            <span className="font-mono-num text-sm font-black text-amber-300">
              {multiplier > 0 ? `${multiplier.toFixed(2)}×` : '0.00×'}
            </span>
          </div>
        </div>

        {/* Floating Deck Stack + Active Hero Card */}
        <div className="flex items-center justify-center flex-1 gap-6 sm:gap-10">
          {/* Decorative stacked deck */}
          <div className="hidden sm:block relative w-28 h-40">
            <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-2xl pb-card-back opacity-50" />
            <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-2xl pb-card-back opacity-75" />
            <div className="relative w-full h-full rounded-2xl pb-card-back flex items-center justify-center">
              <span className="font-display text-xs font-black tracking-[0.22em] text-amber-300/80 -rotate-12">
                DECK
              </span>
            </div>
          </div>

          {currentCard ? (
            <PlayingCard card={currentCard} keySeed={history.length} />
          ) : (
            <div className="w-36 h-52 sm:w-40 sm:h-56 rounded-3xl pb-card-back flex flex-col items-center justify-center gap-2 animate-pb-float">
              <ArrowUp className="w-6 h-6 text-emerald-300/80" />
              <span className="font-display text-2xl font-black tracking-wider text-amber-200">HI·LO</span>
              <ArrowDown className="w-6 h-6 text-sky-300/80" />
            </div>
          )}
        </div>

        {/* History Ribbon */}
        <div className="rounded-2xl bg-black/30 border border-white/10 p-3 space-y-2">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-emerald-100/60 font-semibold">
            <span>{lang === 'ar' ? 'سجل البطاقات' : 'Card History'}</span>
            <span className="font-mono-num">{history.length}</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-h-[58px]">
            {history.length === 0 ? (
              <span className="text-xs text-emerald-100/40">
                {lang === 'ar' ? 'ابدأ السلسلة لعرض البطاقات' : 'Deal first card to start your streak'}
              </span>
            ) : (
              history.slice(-10).map((c, i) => <PlayingCard key={i} card={c} size="sm" keySeed={`${i}-${c.rank}`} />)
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
