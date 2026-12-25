import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface WheelCoinGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

// 10 segments: 4 Emerald Win segments (indices 0,2,5,7 => 40%) and 6 Slate House segments (60%)
const WIN_INDICES = new Set([0, 2, 5, 7]);
const SEGMENTS = Array.from({ length: 10 }, (_, i) => ({
  index: i,
  isWin: WIN_INDICES.has(i),
}));

export function WheelCoinGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: WheelCoinGameProps) {
  const [mode, setMode] = useState<'wheel' | 'coin'>('wheel');
  const [choice, setChoice] = useState<'heads' | 'tails'>('heads');
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [rotation, setRotation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ won: boolean; payout: number; coin?: 'heads' | 'tails'; seg?: number } | null>(null);
  const [error, setError] = useState('');

  async function handlePlay() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    setBusy(true);
    sfx.spin();
    try {
      const res = await apiRequest<{
        won: boolean;
        multiplier: number;
        segmentIndex: number;
        coinOutcome: 'heads' | 'tails';
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/wheel/play', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          choice,
          betAmount: Number(betAmount),
        }),
      });

      if (mode === 'wheel') {
        const segAngle = 360 / 10;
        const targetCenter = res.segmentIndex * segAngle + segAngle / 2;
        const nextRot = rotation + 1440 + (360 - targetCenter - (rotation % 360));
        setRotation(nextRot);
        setTimeout(() => {
          if (res.won) sfx.win();
          else sfx.loss();
          setOutcome({ won: res.won, payout: res.payoutAmount, seg: res.segmentIndex });
          onBalanceUpdate(res.user, res.fairness);
          setBusy(false);
        }, 1200);
      } else {
        setTimeout(() => {
          if (res.won) sfx.win();
          else sfx.loss();
          setOutcome({ won: res.won, payout: res.payoutAmount, coin: res.coinOutcome });
          onBalanceUpdate(res.user, res.fairness);
          setBusy(false);
        }, 720);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play round.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
          <button
            type="button"
            disabled={busy}
            onClick={() => { setMode('wheel'); setOutcome(null); }}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'wheel' ? 'bg-[#1E2B37] text-white' : 'text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'عجلة الحظ' : 'Lucky Wheel'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setMode('coin'); setOutcome(null); }}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'coin' ? 'bg-[#1E2B37] text-white' : 'text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'رمي العملة' : 'Coin Flip'}
          </button>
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

      {/* Stage */}
      <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-6 flex flex-col items-center justify-center min-h-[300px] space-y-5">
        {mode === 'wheel' ? (
          <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
            {/* Pointer Triangle */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[16px] border-t-white drop-shadow" />
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full drop-shadow-2xl"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: 'transform 1200ms cubic-bezier(0.12, 0.92, 0.22, 1)',
              }}
            >
              {SEGMENTS.map((seg) => {
                const startAngle = ((seg.index * 36 - 90) * Math.PI) / 180;
                const endAngle = (((seg.index + 1) * 36 - 90) * Math.PI) / 180;
                const x1 = 100 + 92 * Math.cos(startAngle);
                const y1 = 100 + 92 * Math.sin(startAngle);
                const x2 = 100 + 92 * Math.cos(endAngle);
                const y2 = 100 + 92 * Math.sin(endAngle);
                const mid = ((seg.index * 36 + 18 - 90) * Math.PI) / 180;
                const tx = 100 + 62 * Math.cos(mid);
                const ty = 100 + 62 * Math.sin(mid);
                return (
                  <g key={seg.index}>
                    <path
                      d={`M 100 100 L ${x1} ${y1} A 92 92 0 0 1 ${x2} ${y2} Z`}
                      fill={seg.isWin ? '#10B981' : '#1E2B37'}
                      stroke="#0F1923"
                      strokeWidth="2.5"
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={seg.isWin ? '#052218' : '#64748B'}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {seg.isWin ? '2.4x' : '0x'}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="100" r="20" fill="#0F1923" stroke="#2B3C4D" strokeWidth="3" />
              <circle cx="100" cy="100" r="6" fill="#10B981" />
            </svg>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5">
            <div
              className={`w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center shadow-2xl transition-colors ${
                busy ? 'animate-pb-flip' : ''
              } ${
                outcome?.coin === 'tails'
                  ? 'bg-[#1E2B37] border-slate-400 text-slate-100'
                  : 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
              }`}
            >
              <span className="font-display text-2xl font-bold uppercase tracking-wide">
                {(outcome?.coin ?? choice)}
              </span>
              <span className="font-mono-num text-xs mt-0.5 opacity-80">2.40x</span>
            </div>

            <div className="grid grid-cols-2 gap-2 w-56">
              {(['heads', 'tails'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  disabled={busy}
                  onClick={() => setChoice(side)}
                  className={`h-10 rounded-xl text-xs font-semibold border capitalize cursor-pointer ${
                    choice === side
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                      : 'bg-[#1E2B37] border-[#2B3C4D] text-slate-300'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-sm font-medium text-center">
          {outcome ? (
            outcome.won ? (
              <span className="text-emerald-400 font-bold">
                Win! +{formatEgp(outcome.payout)} EGP (2.40x)
              </span>
            ) : (
              <span className="text-slate-300">
                House round ({mode === 'coin' ? `landed ${outcome.coin}` : `segment #${(outcome.seg ?? 0) + 1}`}). Try again!
              </span>
            )
          ) : (
            <span className="text-slate-400">
              {winRate}% win rate · 2.40x instant payout
            </span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="number"
            disabled={busy}
            min={minBet}
            max={maxBet}
            value={betAmount}
            onChange={(e) => setBetAmount(e.target.value)}
            className="flex-1 h-12 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handlePlay}
            className="sm:w-52 h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {busy
              ? mode === 'wheel' ? 'Spinning...' : 'Flipping...'
              : mode === 'wheel'
              ? lang === 'ar' ? 'تدوير العجلة' : 'Spin Wheel (2.4x)'
              : lang === 'ar' ? 'رمي العملة' : 'Flip Coin (2.4x)'}
          </button>
        </div>
      </div>
    </div>
  );
}
