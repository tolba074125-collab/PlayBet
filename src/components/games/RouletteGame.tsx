import { useState } from 'react';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface RouletteGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

type BetEntry = { key: string; type: string; value?: number; label: string; amount: number };

export function RouletteGame({
  lang,
  user,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: RouletteGameProps) {
  const [chip, setChip] = useState(25);
  const [bets, setBets] = useState<BetEntry[]>([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ num: number; color: string; payout: number; stake: number } | null>(null);
  const [recent, setRecent] = useState<Array<{ num: number; color: string }>>([
    { num: 17, color: 'black' },
    { num: 32, color: 'red' },
    { num: 0, color: 'green' },
    { num: 12, color: 'red' },
  ]);
  const [error, setError] = useState('');

  const totalStake = bets.reduce((s, b) => s + b.amount, 0);

  function addBet(type: string, label: string, value?: number) {
    if (spinning) return;
    sfx.click();
    const key = value !== undefined ? `${type}-${value}` : type;
    setBets((prev) => {
      const idx = prev.findIndex((b) => b.key === key);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], amount: next[idx].amount + chip };
        return next;
      }
      return [...prev, { key, type, value, label, amount: chip }];
    });
  }

  function amountFor(key: string): number {
    return bets.find((b) => b.key === key)?.amount ?? 0;
  }

  async function spinWheel() {
    if (!user) return onNeedAuth();
    if (bets.length === 0 || spinning) return;
    setError('');
    setSpinning(true);
    sfx.spin();

    try {
      const res = await apiRequest<{
        winningNumber: number;
        color: 'green' | 'red' | 'black';
        totalStake: number;
        totalPayout: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/roulette/spin', {
        method: 'POST',
        body: JSON.stringify({
          bets: bets.map((b) => ({ type: b.type, value: b.value, amount: b.amount })),
        }),
      });

      const pocketIdx = WHEEL_ORDER.indexOf(res.winningNumber);
      const degPerPocket = 360 / 37;
      const targetAngle = pocketIdx * degPerPocket + degPerPocket / 2;
      setRotation((prev) => prev + 1440 + (360 - targetAngle - (prev % 360)));

      setTimeout(() => {
        setResult({
          num: res.winningNumber,
          color: res.color,
          payout: res.totalPayout,
          stake: res.totalStake,
        });
        setRecent((prev) => [{ num: res.winningNumber, color: res.color }, ...prev].slice(0, 8));
        if (res.totalPayout > 0) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        setSpinning(false);
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roulette spin failed.');
      setSpinning(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {recent.map((r, i) => (
            <span
              key={`${r.num}-${i}`}
              className={`w-7 h-7 rounded-full flex items-center justify-center font-mono-num text-[11px] font-bold text-white shrink-0 ${
                r.color === 'green' ? 'bg-emerald-600' : r.color === 'red' ? 'bg-red-600' : 'bg-slate-800 border border-slate-600'
              }`}
            >
              {r.num}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* European Wheel */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-5 flex flex-col items-center justify-center space-y-3">
          <div className="relative w-56 h-56 sm:w-64 sm:h-64">
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[14px] border-t-amber-300" />
            <svg
              viewBox="0 0 220 220"
              className="w-full h-full drop-shadow-2xl"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: 'transform 1500ms cubic-bezier(0.14, 0.9, 0.24, 1)',
              }}
            >
              <circle cx="110" cy="110" r="106" fill="#1E2B37" stroke="#3B5166" strokeWidth="4" />
              {WHEEL_ORDER.map((num, idx) => {
                const a0 = ((idx * (360 / 37) - 90) * Math.PI) / 180;
                const a1 = (((idx + 1) * (360 / 37) - 90) * Math.PI) / 180;
                const x1 = 110 + 98 * Math.cos(a0);
                const y1 = 110 + 98 * Math.sin(a0);
                const x2 = 110 + 98 * Math.cos(a1);
                const y2 = 110 + 98 * Math.sin(a1);
                const mid = ((idx * (360 / 37) + 180 / 37 - 90) * Math.PI) / 180;
                const tx = 110 + 82 * Math.cos(mid);
                const ty = 110 + 82 * Math.sin(mid);
                const fill = num === 0 ? '#10B981' : RED_NUMS.has(num) ? '#DC2626' : '#0F172A';
                return (
                  <g key={num}>
                    <path d={`M 110 110 L ${x1} ${y1} A 98 98 0 0 1 ${x2} ${y2} Z`} fill={fill} stroke="#1E2B37" strokeWidth="0.8" />
                    <text
                      x={tx}
                      y={ty}
                      fill="#FFFFFF"
                      fontSize="6.5"
                      fontWeight="700"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${idx * (360 / 37) + 180 / 37} ${tx} ${ty})`}
                    >
                      {num}
                    </text>
                  </g>
                );
              })}
              <circle cx="110" cy="110" r="64" fill="#16222D" stroke="#3B5166" strokeWidth="3" />
              <circle cx="110" cy="110" r="18" fill="#1E2B37" stroke="#10B981" strokeWidth="2.5" />
            </svg>
          </div>
          <div className="text-sm font-semibold text-center">
            {result ? (
              <span className={result.payout > 0 ? 'text-emerald-400' : 'text-slate-300'}>
                Landed {result.num} ({result.color.toUpperCase()}) ·{' '}
                {result.payout > 0 ? `Won +${formatEgp(result.payout)} EGP` : `Lost ${formatEgp(result.stake)} EGP`}
              </span>
            ) : (
              <span className="text-slate-400">European Single-Zero Wheel (37 pockets)</span>
            )}
          </div>
        </div>

        {/* Betting Felt */}
        <div className="lg:col-span-7 rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Outside Bets */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {(
              [
                { type: 'red', label: 'Red', cls: 'bg-red-600/80 border-red-400/60' },
                { type: 'black', label: 'Black', cls: 'bg-slate-900 border-slate-600' },
                { type: 'odd', label: 'Odd', cls: 'bg-[#0F1923] border-[#2B3C4D]' },
                { type: 'even', label: 'Even', cls: 'bg-[#0F1923] border-[#2B3C4D]' },
                { type: 'low', label: '1–18', cls: 'bg-[#0F1923] border-[#2B3C4D]' },
                { type: 'high', label: '19–36', cls: 'bg-[#0F1923] border-[#2B3C4D]' },
              ] as const
            ).map((o) => {
              const amt = amountFor(o.type);
              return (
                <button
                  key={o.type}
                  type="button"
                  onClick={() => addBet(o.type, o.label)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold text-white flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform ${o.cls}`}
                >
                  <span>{o.label}</span>
                  {amt > 0 && <span className="font-mono-num text-[10px] text-amber-300">{amt}</span>}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['dozen1', 'dozen2', 'dozen3'] as const).map((dz, idx) => {
              const amt = amountFor(dz);
              return (
                <button
                  key={dz}
                  type="button"
                  onClick={() => addBet(dz, `${idx + 1}st 12`)}
                  className="h-10 rounded-xl bg-[#0F1923] border border-[#2B3C4D] hover:border-emerald-500/40 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {idx === 0 ? '1st 12 (3×)' : idx === 1 ? '2nd 12 (3×)' : '3rd 12 (3×)'}
                  {amt > 0 ? ` · ${amt}` : ''}
                </button>
              );
            })}
          </div>

          {/* Number Grid (0 + 1..36) */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => addBet('number', '0', 0)}
              className="w-full h-9 rounded-lg bg-emerald-600/80 border border-emerald-400/50 text-xs font-bold text-white cursor-pointer"
            >
              0 (36×){amountFor('number-0') > 0 ? ` · ${amountFor('number-0')} EGP` : ''}
            </button>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1">
              {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => {
                const isRed = RED_NUMS.has(n);
                const amt = amountFor(`number-${n}`);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => addBet('number', String(n), n)}
                    className={`h-9 rounded-lg border font-mono-num text-[11px] font-bold text-white relative cursor-pointer ${
                      isRed ? 'bg-red-700/70 border-red-500/40' : 'bg-slate-900 border-slate-700'
                    } ${amt > 0 ? 'ring-2 ring-amber-400' : ''}`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chip Selector & Spin */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2B3C4D]">
            <div className="flex gap-1.5">
              {[10, 25, 50, 100, 250].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChip(c)}
                  className={`h-9 px-3 rounded-lg font-mono-num text-xs font-bold border cursor-pointer ${
                    chip === c
                      ? 'bg-amber-400 border-amber-300 text-[#052218]'
                      : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={spinning || bets.length === 0}
                onClick={() => setBets([])}
                className="h-10 px-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-slate-300 hover:text-red-400 flex items-center gap-1 text-xs cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                disabled={spinning || bets.length === 0}
                onClick={spinWheel}
                className="h-10 px-5 rounded-xl font-bold text-xs text-[#052218] disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {spinning
                  ? 'Spinning...'
                  : `${lang === 'ar' ? 'تدوير' : 'Spin'} (${formatEgp(totalStake)})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
