import { useState } from 'react';
import { Crown, Gem, ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

import { GameBetBar } from './GameBetBar';

interface WheelCoinGameProps {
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

// 10 segments: 4 Emerald Win segments (indices 0,2,5,7 => 40%) and 6 Slate House segments (60%)
const WIN_INDICES = new Set([0, 2, 5, 7]);
const SEGMENTS = Array.from({ length: 10 }, (_, i) => ({
  index: i,
  isWin: WIN_INDICES.has(i),
}));

const BEZEL_STUDS = Array.from({ length: 16 }, (_, i) => {
  const rad = ((i * (360 / 16) - 90) * Math.PI) / 180;
  return { x: 100 + 96 * Math.cos(rad), y: 100 + 96 * Math.sin(rad) };
});

export function WheelCoinGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: WheelCoinGameProps) {
  const [mode, setMode] = useState<'wheel' | 'coin'>('wheel');
  const [choice, setChoice] = useState<'heads' | 'tails'>('heads');
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [rotation, setRotation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ won: boolean; payout: number; coin?: 'heads' | 'tails'; seg?: number } | null>(null);
  const [recent, setRecent] = useState<boolean[]>([]);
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
          setRecent((prev) => [res.won, ...prev].slice(0, 8));
          onBalanceUpdate(res.user, res.fairness);
          setBusy(false);
        }, 1200);
      } else {
        setTimeout(() => {
          if (res.won) sfx.win();
          else sfx.loss();
          setOutcome({ won: res.won, payout: res.payoutAmount, coin: res.coinOutcome });
          setRecent((prev) => [res.won, ...prev].slice(0, 8));
          onBalanceUpdate(res.user, res.fairness);
          setBusy(false);
        }, 720);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play round.');
      setBusy(false);
    }
  }

  const shownSide = outcome?.coin ?? choice;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl pb-control-well">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMode('wheel');
              setOutcome(null);
            }}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'wheel' ? 'bg-emerald-500/18 text-white border border-emerald-400/35' : 'text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'عجلة الحظ' : 'Lucky Wheel'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMode('coin');
              setOutcome(null);
            }}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'coin' ? 'bg-emerald-500/18 text-white border border-emerald-400/35' : 'text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'رمي العملة' : 'Coin Flip'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {recent.length > 0 && (
            <div className="flex items-center gap-1">
              {recent.map((won, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center border ${
                    won
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-slate-800 border-slate-600/60 text-slate-400'
                  }`}
                >
                  {won ? 'W' : 'L'}
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => onOpenFairness(null)}
            className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {100 - winRate}/{winRate} Fair
          </button>
        </div>
      </div>

      {/* Stage */}
      <div
        className={`rounded-2xl pb-stage-panel p-6 flex flex-col items-center justify-center min-h-[310px] space-y-5 transition-shadow ${
          outcome?.won && !busy ? 'animate-pb-win-glow border-emerald-400/70' : ''
        }`}
      >
        {mode === 'wheel' ? (
          <div className="relative w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center">
            {/* Pointer Triangle */}
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-amber-300 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]" />
            {/* Outer Gold Bezel with 16 Studs */}
            <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full pointer-events-none z-10">
              <circle cx="100" cy="100" r="96" fill="none" stroke="url(#wcGoldRim)" strokeWidth="7" />
              <defs>
                <linearGradient id="wcGoldRim" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef9c3" />
                  <stop offset="45%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
              </defs>
              {BEZEL_STUDS.map((s, idx) => (
                <circle
                  key={idx}
                  cx={s.x}
                  cy={s.y}
                  r={idx % 2 === 0 ? 2.4 : 1.7}
                  fill={idx % 2 === 0 ? '#fef9c3' : '#fde047'}
                  opacity={busy ? 1 : 0.85}
                />
              ))}
            </svg>
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full drop-shadow-2xl p-[6px]"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: 'transform 1200ms cubic-bezier(0.12, 0.92, 0.22, 1)',
              }}
            >
              <defs>
                <radialGradient id="wcWinGrad" cx="50%" cy="50%" r="55%">
                  <stop offset="22%" stopColor="#047857" />
                  <stop offset="72%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#6ee7b7" />
                </radialGradient>
                <radialGradient id="wcHouseGrad" cx="50%" cy="50%" r="55%">
                  <stop offset="22%" stopColor="#090e16" />
                  <stop offset="75%" stopColor="#131d2b" />
                  <stop offset="100%" stopColor="#1e293b" />
                </radialGradient>
                <radialGradient id="wcHubGrad" cx="40%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#05080d" />
                </radialGradient>
              </defs>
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
                      fill={seg.isWin ? 'url(#wcWinGrad)' : 'url(#wcHouseGrad)'}
                      stroke="#06090e"
                      strokeWidth="2.2"
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={seg.isWin ? '#031d14' : '#64748B'}
                      fontSize="11"
                      fontWeight="900"
                    >
                      {seg.isWin ? '2.4×' : '0×'}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="100" r="22" fill="url(#wcHubGrad)" stroke="#f59e0b" strokeWidth="3.5" />
              <circle cx="100" cy="100" r="8" fill="#10B981" />
            </svg>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5">
            <div
              className={`relative w-40 h-40 rounded-full border-[5px] flex flex-col items-center justify-center shadow-[0_18px_40px_rgba(0,0,0,0.65),inset_0_4px_10px_rgba(255,255,255,0.3)] transition-all ${
                busy ? 'animate-pb-flip' : ''
              } ${
                shownSide === 'tails'
                  ? 'bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900 border-slate-200 text-white'
                  : 'bg-gradient-to-b from-amber-300 via-amber-500 to-amber-800 border-amber-100 text-amber-950'
              }`}
            >
              <span className="absolute inset-2 rounded-full border border-white/30 pointer-events-none" />
              {shownSide === 'heads' ? (
                <Crown className="w-10 h-10 mb-1 drop-shadow" />
              ) : (
                <Gem className="w-10 h-10 mb-1 text-emerald-300 drop-shadow" />
              )}
              <span className="font-display text-lg font-black uppercase tracking-wider leading-none">
                {shownSide}
              </span>
              <span className="font-mono-num text-[11px] font-bold mt-1 opacity-80">2.40×</span>
            </div>

            <div className="grid grid-cols-2 gap-2 w-56">
              {(['heads', 'tails'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  disabled={busy}
                  onClick={() => setChoice(side)}
                  className={`h-10 rounded-xl text-xs font-semibold border capitalize cursor-pointer transition-colors ${
                    choice === side
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-white/[0.05] border-white/[0.1] text-slate-300'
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
                Win! +{formatEgp(outcome.payout)} EGP (2.40×)
              </span>
            ) : (
              <span className="text-slate-300">
                House round ({mode === 'coin' ? `landed ${outcome.coin}` : `segment #${(outcome.seg ?? 0) + 1}`}). Try again!
              </span>
            )
          ) : (
            <span className="text-slate-400">Provably fair · 2.40× instant payout</span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-2xl pb-glass-panel p-4 sm:p-5 space-y-3.5">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-4 items-end">
          <GameBetBar
            lang={lang}
            user={user}
            betAmount={Number(betAmount) || minBet}
            minBet={minBet}
            maxBet={maxBet}
            disabled={busy}
            onChangeBet={(n) => setBetAmount(String(n))}
            onOpenDeposit={onOpenDeposit}
          />
          <button
            type="button"
            disabled={busy}
            onClick={handlePlay}
            className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {busy
              ? mode === 'wheel'
                ? 'Spinning...'
                : 'Flipping...'
              : mode === 'wheel'
                ? lang === 'ar'
                  ? 'تدوير العجلة'
                  : 'Spin Wheel (2.4×)'
                : lang === 'ar'
                  ? 'رمي العملة'
                  : 'Flip Coin (2.4×)'}
          </button>
        </div>
      </div>
    </div>
  );
}

