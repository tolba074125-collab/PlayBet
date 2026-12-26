import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

interface LimboGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const TARGET_PRESETS = [1.5, 2, 5, 10, 50];

export function LimboGame({
  lang,
  user,
  winRate,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: LimboGameProps) {
  const [betAmount, setBetAmount] = useState('50');
  const [target, setTarget] = useState('2.00');
  const [displayMult, setDisplayMult] = useState(1.0);
  const [state, setState] = useState<'idle' | 'rolling' | 'win' | 'loss'>('idle');
  const [payout, setPayout] = useState(0);
  const [history, setHistory] = useState<Array<{ val: number; won: boolean }>>([
    { val: 2.84, won: true },
    { val: 1.41, won: false },
    { val: 5.12, won: true },
    { val: 1.19, won: false },
  ]);
  const [error, setError] = useState('');

  const targetNum = Math.max(1.01, Math.min(1000, Number(target) || 2.0));
  const edge = Math.min(0.99, Math.max(0.75, 0.72 + (winRate / 100) * 0.6));
  const winChance = Math.min(98, Math.max(0.09, Math.round((edge / targetNum) * 10000) / 100));
  const barPct = Math.min(100, Math.max(0, (Math.log(Math.max(1, displayMult)) / Math.log(Math.max(1.5, targetNum * 1.4))) * 100));
  const targetLinePct = Math.min(92, Math.max(12, (Math.log(targetNum) / Math.log(Math.max(1.5, targetNum * 1.4))) * 100));

  async function play() {
    if (!user) return onNeedAuth();
    setError('');
    setState('rolling');
    sfx.click();
    try {
      const res = await apiRequest<{
        resultMultiplier: number;
        won: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/limbo/play', {
        method: 'POST',
        body: JSON.stringify({
          betAmount: Number(betAmount),
          targetMultiplier: targetNum,
        }),
      });

      const start = performance.now();
      const dur = 420;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / dur);
        const cur = 1 + (res.resultMultiplier - 1) * Math.pow(p, 2);
        setDisplayMult(Math.floor(cur * 100) / 100);
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          setDisplayMult(res.resultMultiplier);
          setPayout(res.payoutAmount);
          setState(res.won ? 'win' : 'loss');
          setHistory((prev) => [{ val: res.resultMultiplier, won: res.won }, ...prev].slice(0, 8));
          if (res.won) sfx.win();
          else sfx.loss();
          onBalanceUpdate(res.user, res.fairness);
        }
      };
      requestAnimationFrame(tick);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play Limbo.');
      setState('idle');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {history.map((h, i) => (
            <span
              key={`${h.val}-${i}`}
              className={`font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
                h.won
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
              }`}
            >
              {h.val.toFixed(2)}×
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Fairness
        </button>
      </div>

      <div
        className={`rounded-3xl pb-stage-panel p-8 sm:p-10 flex flex-col items-center justify-center min-h-[260px] text-center relative overflow-hidden transition-shadow ${
          state === 'win' ? 'animate-pb-win-glow border-emerald-400/70' : ''
        }`}
      >
        {/* Glowing Vertical Launch Progress Meter */}
        <div className="absolute right-4 sm:right-6 top-6 bottom-6 w-3.5 rounded-full pb-control-well overflow-hidden">
          <div
            className="absolute inset-x-0 bottom-0 transition-all duration-100 rounded-full"
            style={{
              height: `${barPct}%`,
              background:
                state === 'win'
                  ? 'linear-gradient(180deg, #6ee7b7, #10b981)'
                  : state === 'loss'
                    ? 'linear-gradient(180deg, #fb7185, #e11d48)'
                    : 'linear-gradient(180deg, #fde047, #10b981)',
            }}
          />
          <span
            className="absolute inset-x-0 h-[2px] bg-white shadow-[0_0_8px_#fff]"
            style={{ bottom: `${targetLinePct}%` }}
            title={`Target ${targetNum.toFixed(2)}×`}
          />
        </div>

        <div
          className={`font-mono-num text-6xl sm:text-7xl font-bold tracking-tight transition-colors ${
            state === 'win'
              ? 'text-emerald-400 drop-shadow-[0_0_26px_rgba(16,185,129,0.55)] animate-pb-ball-pop'
              : state === 'loss'
                ? 'text-red-400'
                : state === 'rolling'
                  ? 'text-amber-300'
                  : 'text-white'
          }`}
        >
          {displayMult.toFixed(2)}×
        </div>
        <div className="text-sm text-slate-300 mt-3">
          {state === 'win'
            ? `Win! +${formatEgp(payout)} EGP`
            : state === 'loss'
              ? `Below target ${targetNum.toFixed(2)}×`
              : state === 'rolling'
                ? 'Climbing...'
                : `Beat ${targetNum.toFixed(2)}× to win ${formatEgp((Number(betAmount) || 0) * targetNum)} EGP`}
        </div>
      </div>

      <div className="rounded-2xl pb-glass-panel p-4 space-y-4">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Quick Target Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-400">
            {lang === 'ar' ? 'أهداف سريعة' : 'Quick Targets'}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {TARGET_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={state === 'rolling'}
                onClick={() => setTarget(p.toFixed(2))}
                className={`h-8 px-3 rounded-lg font-mono-num text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  Math.abs(targetNum - p) < 0.01
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {p}×
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <GameBetBar
              lang={lang}
              user={user}
              betAmount={Number(betAmount) || 0}
              minBet={5}
              disabled={state === 'rolling'}
              onChangeBet={(n) => setBetAmount(String(n))}
              onOpenDeposit={onOpenDeposit}
            />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Target Multiplier</label>
            <input
              type="number"
              step="0.1"
              min={1.01}
              max={1000}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full h-12 rounded-xl pb-control-well focus:border-emerald-400 focus:outline-none px-3 font-mono-num text-base font-bold text-white transition-colors"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Win Chance</label>
            <div className="h-12 rounded-xl pb-control-well px-3 flex items-center font-mono-num text-sm font-bold text-emerald-400">
              {winChance}%
            </div>
          </div>
          <button
            type="button"
            disabled={state === 'rolling'}
            onClick={play}
            className="lg:col-span-2 h-12 rounded-xl font-bold text-sm text-[#052218] disabled:opacity-60 cursor-pointer pb-plus-aura active:scale-[0.98] transition-all"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {lang === 'ar' ? 'العب الآن' : 'Bet Limbo'}
          </button>
        </div>
      </div>
    </div>
  );
}

