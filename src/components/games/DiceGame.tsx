import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface DiceGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function DiceGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: DiceGameProps) {
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [direction, setDirection] = useState<'over' | 'under'>('over');
  const [target, setTarget] = useState(60); // Over 60 => 40% win chance default!
  const [rolling, setRolling] = useState(false);
  const [lastRoll, setLastRoll] = useState<{ roll: number; won: boolean; payout: number; mult: number } | null>(null);
  const [error, setError] = useState('');

  const rawWinChance = direction === 'over' ? 100 - target : target;
  const edgeScalar = Math.min(0.99, Math.max(0.6, (winRate / 40) * 0.96));
  const estMultiplier = Math.max(1.05, Math.min(18.0, Math.floor(((100 * edgeScalar) / rawWinChance) * 100) / 100));
  const estPayout = (Number(betAmount) || 0) * estMultiplier;

  async function handleRoll() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    setRolling(true);
    try {
      const res = await apiRequest<{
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
      });
      if (res.won) sfx.win();
      else sfx.loss();
      setLastRoll({
        roll: res.roll,
        won: res.won,
        payout: res.payoutAmount,
        mult: res.multiplier,
      });
      onBalanceUpdate(res.user, res.fairness);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roll failed.');
    } finally {
      setRolling(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-5 sm:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-400">
            {lang === 'ar' ? 'نطاق النرد 0.00 – 99.99' : 'Roll range 0.00 – 99.99'}
          </div>
          <button
            type="button"
            onClick={() => onOpenFairness(null)}
            className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {100 - winRate}/{winRate} Fair
          </button>
        </div>

        {/* Big Result Readout */}
        <div className="text-center py-2">
          <div
            className={`font-mono-num text-5xl sm:text-6xl font-bold transition-colors ${
              !lastRoll ? 'text-slate-200' : lastRoll.won ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {lastRoll ? lastRoll.roll.toFixed(2) : `${target.toFixed(0)}.00`}
          </div>
          <div className="text-xs mt-1.5 text-slate-400">
            {lastRoll
              ? lastRoll.won
                ? `Won +${formatEgp(lastRoll.payout)} EGP (${lastRoll.mult.toFixed(2)}x)`
                : `Missed target (${direction === 'over' ? '>' : '<'} ${target})`
              : `Roll ${direction === 'over' ? 'over' : 'under'} ${target} to win ${estMultiplier.toFixed(2)}x`}
          </div>
        </div>

        {/* Slider Track with Colored Win Zone */}
        <div className="relative pt-8 pb-2">
          {lastRoll && (
            <div
              className={`absolute top-0 -translate-x-1/2 px-2 py-0.5 rounded-md font-mono-num text-[11px] font-bold border transition-all duration-300 ${
                lastRoll.won
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-red-500/20 border-red-400 text-red-300'
              }`}
              style={{ left: `${Math.max(4, Math.min(96, lastRoll.roll))}%` }}
            >
              {lastRoll.roll.toFixed(1)}
            </div>
          )}

          <div
            className="h-3.5 rounded-full overflow-hidden mb-1 flex border border-[#2B3C4D]"
            aria-hidden="true"
          >
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${target}%`,
                backgroundColor: direction === 'under' ? '#10B981' : '#EF4444',
                opacity: 0.72,
              }}
            />
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${100 - target}%`,
                backgroundColor: direction === 'over' ? '#10B981' : '#EF4444',
                opacity: 0.72,
              }}
            />
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="pb-slider relative -mt-3.5 z-10"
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
          <div className="rounded-xl bg-[#1E2B37] border border-[#2B3C4D] p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'المضاعف' : 'Multiplier'}</div>
            <div className="font-mono-num text-lg font-bold text-white mt-0.5">{estMultiplier.toFixed(2)}x</div>
          </div>
          <div className="rounded-xl bg-[#1E2B37] border border-[#2B3C4D] p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'فرصة الفوز' : 'Win Chance'}</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">{rawWinChance}%</div>
          </div>
          <div className="rounded-xl bg-[#1E2B37] border border-[#2B3C4D] p-3">
            <div className="text-[11px] text-slate-400">{lang === 'ar' ? 'الربح' : 'Payout'}</div>
            <div className="font-mono-num text-lg font-bold text-white mt-0.5 truncate">{formatEgp(estPayout)}</div>
          </div>
        </div>
      </div>

      {/* Bet & Direction Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Direction</label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
              <button
                type="button"
                onClick={() => { setDirection('under'); setTarget(40); }}
                className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                  direction === 'under' ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400'
                }`}
              >
                Under {direction === 'under' ? target : 40}
              </button>
              <button
                type="button"
                onClick={() => { setDirection('over'); setTarget(60); }}
                className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                  direction === 'over' ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400'
                }`}
              >
                Over {direction === 'over' ? target : 60}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">{lang === 'ar' ? 'الرهان (ج.م)' : 'Bet Amount (EGP)'}</label>
            <input
              type="number"
              min={minBet}
              max={maxBet}
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={rolling}
              onClick={handleRoll}
              className="w-full h-11 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer"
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
