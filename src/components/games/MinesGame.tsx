import { useState } from 'react';
import { Bomb, Dices, Gem, ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

import { GameBetBar } from './GameBetBar';

interface MinesGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function MinesGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: MinesGameProps) {
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [mineCount, setMineCount] = useState(15); // 15/25 = 60% bomb ratio default!
  const [phase, setPhase] = useState<'idle' | 'active' | 'exploded' | 'cashed_out'>('idle');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [bombs, setBombs] = useState<number[]>([]);
  const [hitBomb, setHitBomb] = useState<number | null>(null);
  const [currentMult, setCurrentMult] = useState(1.0);
  const [nextMult, setNextMult] = useState(1.0);
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');
  const [busyIndex, setBusyIndex] = useState<number | null>(null);

  async function startRound() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    try {
      const res = await apiRequest<{
        roundId: string;
        nextMultiplier: number;
        user: PublicUser;
      }>('/api/games/mines/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: Number(betAmount), mineCount }),
      });
      sfx.click();
      onBalanceUpdate(res.user);
      setRoundId(res.roundId);
      setRevealed([]);
      setBombs([]);
      setHitBomb(null);
      setCurrentMult(1.0);
      setNextMult(res.nextMultiplier);
      setPayout(0);
      setPhase('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Mines.');
    }
  }

  async function revealTile(idx: number) {
    if (phase !== 'active' || !roundId || revealed.includes(idx) || busyIndex !== null) return;
    setBusyIndex(idx);
    try {
      const res = await apiRequest<{
        status: 'active' | 'exploded' | 'cashed_out';
        revealedIndices: number[];
        bombIndices?: number[];
        hitBomb?: number;
        currentMultiplier?: number;
        nextMultiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user?: PublicUser;
      }>('/api/games/mines/reveal', {
        method: 'POST',
        body: JSON.stringify({ roundId, index: idx }),
      });
      setRevealed(res.revealedIndices);
      if (res.status === 'exploded') {
        sfx.boom();
        setBombs(res.bombIndices ?? []);
        setHitBomb(res.hitBomb ?? idx);
        setPhase('exploded');
        if (res.user) onBalanceUpdate(res.user, res.fairness);
      } else if (res.status === 'cashed_out') {
        sfx.win();
        setBombs(res.bombIndices ?? []);
        setCurrentMult(res.currentMultiplier ?? 1);
        setPayout(res.payoutAmount ?? 0);
        setPhase('cashed_out');
        if (res.user) onBalanceUpdate(res.user, res.fairness);
      } else {
        sfx.gem();
        setCurrentMult(res.currentMultiplier ?? 1);
        setNextMult(res.nextMultiplier ?? 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tile reveal failed.');
    } finally {
      setBusyIndex(null);
    }
  }

  function pickRandomTile() {
    if (phase !== 'active' || busyIndex !== null) return;
    const available: number[] = [];
    for (let i = 0; i < 25; i++) {
      if (!revealed.includes(i)) available.push(i);
    }
    if (available.length === 0) return;
    const idx = available[Math.floor(Math.random() * available.length)];
    void revealTile(idx);
  }

  async function cashOut() {
    if (phase !== 'active' || !roundId || revealed.length === 0) return;
    try {
      const res = await apiRequest<{
        bombIndices: number[];
        currentMultiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/mines/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      sfx.win();
      setBombs(res.bombIndices);
      setCurrentMult(res.currentMultiplier);
      setPayout(res.payoutAmount);
      setPhase('cashed_out');
      onBalanceUpdate(res.user, res.fairness);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cashout failed.');
    }
  }

  const remainingTiles = Math.max(1, 25 - revealed.length);
  const safeRemaining = Math.max(0, 25 - mineCount - revealed.length);
  const safePct = Math.round((safeRemaining / remainingTiles) * 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* 5x5 Tactile Grid */}
      <div
        className={`lg:col-span-7 rounded-2xl pb-stage-panel p-4 sm:p-5 space-y-3.5 transition-shadow ${
          phase === 'cashed_out' ? 'animate-pb-win-glow border-emerald-400/70' : ''
        }`}
      >
        {/* Top Live Stat Cards */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl pb-stat-strip px-3 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'جواهر' : 'Gems'}
            </div>
            <div className="font-mono-num text-base font-bold text-emerald-400">
              {revealed.length}/{25 - mineCount}
            </div>
          </div>
          <div className="rounded-xl pb-stat-strip px-3 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'التالي' : 'Next'}
            </div>
            <div className="font-mono-num text-base font-bold text-amber-300">
              {phase === 'active' ? `${nextMult.toFixed(2)}×` : `${currentMult.toFixed(2)}×`}
            </div>
          </div>
          <div className="rounded-xl pb-stat-strip px-3 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'نسبة الأمان' : 'Safe %'}
            </div>
            <div className="font-mono-num text-base font-bold text-white">{safePct}%</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs px-0.5">
          <div className="text-slate-300 font-medium">
            {phase === 'active'
              ? `Current: ${currentMult.toFixed(2)}× · Potential: ${formatEgp((Number(betAmount) || 0) * currentMult)} EGP`
              : phase === 'cashed_out'
                ? `Won +${formatEgp(payout)} EGP (${currentMult.toFixed(2)}×)`
                : phase === 'exploded'
                  ? 'Boom! Bomb revealed.'
                  : `${25 - mineCount} safe gems · ${mineCount} hidden bombs`}
          </div>
          <button
            type="button"
            onClick={() => onOpenFairness(null)}
            className="text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {100 - winRate}/{winRate} Fair
          </button>
        </div>

        <div className="grid grid-cols-5 gap-2 sm:gap-2.5 max-w-md mx-auto">
          {Array.from({ length: 25 }, (_, i) => {
            const isGem = revealed.includes(i);
            const isBomb = bombs.includes(i);
            const isHit = hitBomb === i;
            const isBusy = busyIndex === i;
            return (
              <button
                key={i}
                type="button"
                disabled={phase !== 'active' || isGem || busyIndex !== null}
                onClick={() => revealTile(i)}
                aria-label={`Tile ${i + 1}`}
                className={`aspect-square rounded-xl border flex items-center justify-center transition-all duration-150 ${
                  isHit
                    ? 'bg-gradient-to-b from-red-500/40 to-red-900/60 border-red-300 text-red-200 shadow-[0_0_24px_rgba(239,68,68,0.65)] animate-pb-ball-pop'
                    : isBomb
                      ? 'bg-red-950/50 border-red-500/35 text-red-400/80'
                      : isGem
                        ? 'bg-gradient-to-b from-emerald-400/30 to-emerald-900/50 border-emerald-300 text-emerald-200 shadow-[0_0_22px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] animate-pb-ball-pop'
                        : isBusy
                          ? 'bg-[#2a3f52] border-emerald-400/80 scale-95 animate-pulse'
                          : 'bg-gradient-to-b from-[#243444] to-[#16222e] border-[#32465a] shadow-[0_4px_0_#0b131b,inset_0_1px_0_rgba(255,255,255,0.08)] hover:from-[#2b3f52] hover:border-emerald-400/65 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none cursor-pointer disabled:cursor-default disabled:hover:translate-y-0'
                }`}
              >
                {isGem && <Gem className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]" />}
                {isBomb && <Bomb className="w-5 h-5 sm:w-6 sm:h-6" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Sidebar */}
      <div className="lg:col-span-5 rounded-2xl pb-glass-panel p-4 sm:p-5 space-y-4">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <GameBetBar
          lang={lang}
          user={user}
          betAmount={Number(betAmount) || minBet}
          minBet={minBet}
          maxBet={maxBet}
          disabled={phase === 'active'}
          onChangeBet={(n) => setBetAmount(String(n))}
          onOpenDeposit={onOpenDeposit}
        />

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-400">{lang === 'ar' ? 'عدد الألغام' : 'Mines Count'}</span>
            <span className="font-mono-num text-white font-semibold">
              {mineCount} ({Math.round(((25 - mineCount) / 25) * 100)}% safe 1st pick)
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[5, 10, 15, 20].map((c) => (
              <button
                key={c}
                type="button"
                disabled={phase === 'active'}
                onClick={() => setMineCount(c)}
                className={`h-11 rounded-xl text-xs font-mono-num font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  mineCount === c
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {phase === 'active' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busyIndex !== null}
              onClick={pickRandomTile}
              className="w-full h-11 rounded-xl font-semibold text-xs text-slate-100 pb-btn-secondary flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Dices className="w-4 h-4 text-emerald-400" />
              {lang === 'ar' ? 'اختر مربعاً عشوائياً' : 'Pick Random Tile'}
            </button>
            <button
              type="button"
              disabled={revealed.length === 0}
              onClick={cashOut}
              className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-[0_0_24px_rgba(245,158,11,0.45)]"
              style={{ backgroundColor: '#F59E0B' }}
            >
              {revealed.length === 0
                ? lang === 'ar'
                  ? 'اختر مربعاً آمناً أولاً'
                  : 'Pick a safe tile first'
                : `${lang === 'ar' ? 'سحب الأرباح' : 'Cash Out'} · ${formatEgp((Number(betAmount) || 0) * currentMult)} EGP`}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startRound}
            className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {lang === 'ar' ? 'ابدأ لعبة جديدة' : 'Start Mines Round'}
          </button>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          {lang === 'ar'
            ? 'اختر عدد الألغام والمكافآت كما تحب واسحب أرباحك بعد أي جوهرة آمنة · أقصى مضاعف 250×.'
            : 'Choose your mine count to tune volatility and cash out after any safe gem · Max Multiplier 250×.'}
        </p>
      </div>
    </div>
  );
}

