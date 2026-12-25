import { useState } from 'react';
import { Bomb, Gem, ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface MinesGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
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
        sfx.loss();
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* 5x5 Tactile Grid */}
      <div className="lg:col-span-7 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-4 sm:p-5">
        <div className="flex items-center justify-between text-xs mb-3">
          <div className="text-slate-300 font-medium">
            {phase === 'active'
              ? `Current: ${currentMult.toFixed(2)}x · Next: ${nextMult.toFixed(2)}x`
              : phase === 'cashed_out'
              ? `Won +${formatEgp(payout)} EGP (${currentMult.toFixed(2)}x)`
              : phase === 'exploded'
              ? 'Boom! Bomb revealed.'
              : `${25 - mineCount} safe gems · ${mineCount} hidden bombs`}
          </div>
          <button
            type="button"
            onClick={() => onOpenFairness(null)}
            className="text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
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
            return (
              <button
                key={i}
                type="button"
                disabled={phase !== 'active' || isGem}
                onClick={() => revealTile(i)}
                aria-label={`Tile ${i + 1}`}
                className={`aspect-square rounded-xl border flex items-center justify-center transition-all duration-150 active:scale-95 ${
                  isHit
                    ? 'bg-red-500/25 border-red-400 text-red-400'
                    : isBomb
                    ? 'bg-red-950/40 border-red-500/30 text-red-400/75'
                    : isGem
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#1E2B37] border-[#2B3C4D] hover:bg-[#253646] hover:border-emerald-500/40 cursor-pointer disabled:cursor-default'
                }`}
              >
                {isGem && <Gem className="w-6 h-6 sm:w-7 sm:h-7" />}
                {isBomb && <Bomb className="w-5 h-5 sm:w-6 sm:h-6" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Sidebar */}
      <div className="lg:col-span-5 rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 sm:p-5 space-y-4">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            {lang === 'ar' ? 'قيمة الرهان (ج.م)' : 'Bet Amount (EGP)'}
          </label>
          <input
            type="number"
            disabled={phase === 'active'}
            min={minBet}
            max={maxBet}
            value={betAmount}
            onChange={(e) => setBetAmount(e.target.value)}
            className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
          />
        </div>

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
                className={`h-10 rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                  mineCount === c
                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                    : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {phase === 'active' ? (
          <button
            type="button"
            disabled={revealed.length === 0}
            onClick={cashOut}
            className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: '#F59E0B' }}
          >
            {revealed.length === 0
              ? lang === 'ar' ? 'اختر مربعاً آمناً أولاً' : 'Pick a safe tile first'
              : `${lang === 'ar' ? 'سحب الأرباح' : 'Cash Out'} · ${formatEgp((Number(betAmount) || 0) * currentMult)} EGP`}
          </button>
        ) : (
          <button
            type="button"
            onClick={startRound}
            className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {lang === 'ar' ? 'ابدأ لعبة جديدة' : 'Start Mines Round'}
          </button>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          {lang === 'ar'
            ? 'الوضع الافتراضي 15 لغم يمنحك 10 جواهر آمنة (فرصة 40% في أول ضغطة / 60% للمنصة). يمكنك تغيير عدد الألغام في أي وقت.'
            : 'Default 15 mines places 10 safe gems (40% first-pick win chance / 60% house). Cash out after any safe gem.'}
        </p>
      </div>
    </div>
  );
}
