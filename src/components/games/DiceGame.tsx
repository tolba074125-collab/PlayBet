import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

import { GameBetBar } from './GameBetBar';

interface DiceGameProps {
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

const CHANCE_PRESETS = [25, 40, 50, 75];

export function DiceGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: DiceGameProps) {
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [direction, setDirection] = useState<'over' | 'under'>('over');
  const [target, setTarget] = useState(60); // Over 60 => 40% win chance default!
  const [rolling, setRolling] = useState(false);
  const [scrambleVal, setScrambleVal] = useState<number | null>(null);
  const [lastRoll, setLastRoll] = useState<{ roll: number; won: boolean; payout: number; mult: number } | null>(null);
  const [history, setHistory] = useState<Array<{ roll: number; won: boolean }>>([]);
  const [error, setError] = useState('');

  const rawWinChance = direction === 'over' ? 100 - target : target;
  const edgeScalar = Math.min(0.99, Math.max(0.6, (winRate / 40) * 0.96));
  const estMultiplier = Math.max(1.05, Math.min(18.0, Math.floor(((100 * edgeScalar) / rawWinChance) * 100) / 100));
  const estPayout = (Number(betAmount) || 0) * estMultiplier;

  function applyChancePreset(chance: number) {
    const next = direction === 'over' ? 100 - chance : chance;
    setTarget(Math.max(5, Math.min(95, next)));
  }

  async function handleRoll() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    setRolling(true);
    sfx.click();

    // Snappy 220ms scramble roll feel
    const scrambleTimer = window.setInterval(() => {
      setScrambleVal(Math.round(Math.random() * 9999) / 100);
    }, 38);

    try {
      const [res] = await Promise.all([
        apiRequest<{
          roll: number;
          won: boolean;
          multiplier: number;
          payoutAmount: number;
          fairness: FairnessLog;
          user: PublicUser;
        }>('/api/games/dice/roll', {
          method: 'POST',
          body: JSON.stringify({
            betAmount: Number(betAmount),
            direction,
            target,
          }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 220)),
      ]);
      window.clearInterval(scrambleTimer);
      setScrambleVal(null);
      if (res.won) sfx.win();
      else sfx.loss();
      setLastRoll({
        roll: res.roll,
        won: res.won,
        payout: res.payoutAmount,
        mult: res.multiplier,
      });
      setHistory((prev) => [{ roll: res.roll, won: res.won }, ...prev].slice(0, 7));
      onBalanceUpdate(res.user, res.fairness);
    } catch (err) {
      window.clearInterval(scrambleTimer);
      setScrambleVal(null);
      setError(err instanceof Error ? err.message : 'Roll failed.');
    } finally {
      setRolling(false);
    }
  }

  const displayNumber =
    scrambleVal !== null ? scrambleVal.toFixed(2) : lastRoll ? lastRoll.roll.toFixed(2) : `${target.toFixed(0)}.00`;

  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl pb-stage-panel p-5 sm:p-6 space-y-5 transition-shadow ${
          lastRoll?.won && !rolling ? 'animate-pb-win-glow border-emerald-400/70' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {history.length > 0 ? (
              history.map((h, i) => (
                <span
                  key={`${h.roll}-${i}`}
                  className={`font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                    h.won
                      ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                      : 'bg-red-500/15 border-red-400/35 text-red-300'
                  }`}
                >
                  {h.roll.toFixed(1)}
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400">
                {lang === 'ar' ? 'نطاق النرد 0.00 – 99.99' : 'Roll range 0.00 – 99.99'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenFairness(null)}
            className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {100 - winRate}/{winRate} Fair
          </button>
        </div>

        {/* Big Result Readout */}
        <div className="text-center py-2">
          <div
            className={`font-mono-num text-5xl sm:text-6xl font-bold transition-colors ${
              rolling
                ? 'text-amber-300'
                : !lastRoll
                  ? 'text-slate-200'
                  : lastRoll.won
                    ? 'text-emerald-400 drop-shadow-[0_0_22px_rgba(16,185,129,0.5)] animate-bh-pop'
                    : 'text-red-400'
            }`}
          >
            {displayNumber}
          </div>
          <div className="text-xs mt-1.5 text-slate-400">
            {rolling
              ? lang === 'ar'
                ? 'جارٍ الرمي...'
                : 'Rolling...'
              : lastRoll
                ? lastRoll.won
                  ? `Won +${formatEgp(lastRoll.payout)} EGP (${lastRoll.mult.toFixed(2)}×)`
                  : `Missed target (${direction === 'over' ? '>' : '<'} ${target})`
                : `Roll ${direction === 'over' ? 'over' : 'under'} ${target} to win ${estMultiplier.toFixed(2)}×`}
          </div>
        </div>

        {/* Slider Track with Colored Win Zone */}
        <div className="relative pt-8 pb-2">
          {lastRoll && !rolling && (
            <div
              className={`absolute top-0 -translate-x-1/2 px-2 py-0.5 rounded-md font-mono-num text-[11px] font-bold border transition-all duration-300 shadow-lg ${
                lastRoll.won
                  ? 'bg-emerald-500/25 border-emerald-300 text-emerald-200'
                  : 'bg-red-500/25 border-red-300 text-red-200'
              }`}
              style={{ left: `${Math.max(5, Math.min(95, lastRoll.roll))}%` }}
            >
              {lastRoll.roll.toFixed(1)}
            </div>
          )}

          <div
            className="h-4 rounded-full overflow-hidden mb-1 flex border border-white/[0.09] shadow-inner"
            aria-hidden="true"
          >
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${target}%`,
                backgroundColor: direction === 'under' ? '#10B981' : '#EF4444',
                opacity: 0.78,
              }}
            />
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${100 - target}%`,
                backgroundColor: direction === 'over' ? '#10B981' : '#EF4444',
                opacity: 0.78,
              }}
            />
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="pb-slider relative -mt-4 z-10"
            style={{ background: 'transparent' }}
            aria-label="Target number"
          />

          <div className="flex justify-between font-mono-num text-[11px] text-slate-500 mt-1">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>

        {/* Stat Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl pb-stat-strip p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'المضاعف' : 'Multiplier'}</div>
            <div className="font-mono-num text-lg font-bold text-white mt-0.5">{estMultiplier.toFixed(2)}×</div>
          </div>
          <div className="rounded-xl pb-stat-strip p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'فرصة الفوز' : 'Win Chance'}</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">{rawWinChance}%</div>
          </div>
          <div className="rounded-xl pb-stat-strip p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'الربح' : 'Payout'}</div>
            <div className="font-mono-num text-lg font-bold text-white mt-0.5 truncate">{formatEgp(estPayout)}</div>
          </div>
        </div>
      </div>

      {/* Bet & Direction Controls */}
      <div className="rounded-2xl pb-glass-panel p-4 sm:p-5 space-y-4">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Quick Win Chance Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-400">
            {lang === 'ar' ? 'نسبة فوز سريعة' : 'Quick Win Chance'}
          </span>
          <div className="flex items-center gap-1.5">
            {CHANCE_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={rolling}
                onClick={() => applyChancePreset(c)}
                className={`h-8 px-3 rounded-lg font-mono-num text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  rawWinChance === c
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {c}%
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4 items-end">
          <GameBetBar
            lang={lang}
            user={user}
            betAmount={Number(betAmount) || minBet}
            minBet={minBet}
            maxBet={maxBet}
            disabled={rolling}
            onChangeBet={(n) => setBetAmount(String(n))}
            onOpenDeposit={onOpenDeposit}
          />

          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl pb-control-well">
              <button
                type="button"
                onClick={() => {
                  setDirection('under');
                  setTarget(40);
                }}
                className={`h-10 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  direction === 'under' ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/35' : 'text-slate-400'
                }`}
              >
                Under {direction === 'under' ? target : 40}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirection('over');
                  setTarget(60);
                }}
                className={`h-10 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  direction === 'over' ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/35' : 'text-slate-400'
                }`}
              >
                Over {direction === 'over' ? target : 60}
              </button>
            </div>
            <button
              type="button"
              disabled={rolling}
              onClick={handleRoll}
              className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: 'var(--pb-accent)' }}
            >
              {rolling ? 'Rolling...' : lang === 'ar' ? 'ارمِ النرد' : 'Roll Dice'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

