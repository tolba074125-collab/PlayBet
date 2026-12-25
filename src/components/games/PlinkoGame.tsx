import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface PlinkoGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const TABLES: Record<'low' | 'medium' | 'high', Record<8 | 12 | 16, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

export function PlinkoGame({
  lang,
  user,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: PlinkoGameProps) {
  const [betAmount, setBetAmount] = useState('25');
  const [rows, setRows] = useState<8 | 12 | 16>(12);
  const [risk, setRisk] = useState<'low' | 'medium' | 'high'>('medium');
  const [busy, setBusy] = useState(false);
  const [ballPos, setBallPos] = useState<{ row: number; col: number } | null>(null);
  const [hitBucket, setHitBucket] = useState<number | null>(null);
  const [lastDrop, setLastDrop] = useState<{ mult: number; payout: number } | null>(null);
  const [error, setError] = useState('');

  const buckets = TABLES[risk][rows];

  function pegCoords(r: number, c: number) {
    // r goes 0..rows (rows+1 levels), centered inside viewBox 420 x 300
    const topY = 24;
    const bottomY = 248;
    const y = topY + (r / rows) * (bottomY - topY);
    const totalCols = rows + 2;
    const maxW = 360;
    const spacing = maxW / totalCols;
    const rowWidth = (c + 2) * spacing;
    void rowWidth;
    const x = 210 + (c - r / 2) * spacing;
    return { x, y };
  }

  async function dropBall() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setError('');
    setBusy(true);
    setHitBucket(null);
    sfx.click();

    try {
      const res = await apiRequest<{
        path: number[];
        bucketIndex: number;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/plinko/drop', {
        method: 'POST',
        body: JSON.stringify({ betAmount: Number(betAmount), rows, risk }),
      });

      let r = 0;
      let c = 0;
      setBallPos({ row: 0, col: 0 });
      const step = () => {
        if (r < res.path.length) {
          c += res.path[r];
          r += 1;
          setBallPos({ row: r, col: c });
          setTimeout(step, rows === 16 ? 70 : 95);
        } else {
          setHitBucket(res.bucketIndex);
          setLastDrop({ mult: res.multiplier, payout: res.payoutAmount });
          if (res.multiplier >= 1) sfx.win();
          else sfx.loss();
          onBalanceUpdate(res.user, res.fairness);
          setBusy(false);
        }
      };
      setTimeout(step, 90);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plinko drop failed.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">
          {lastDrop
            ? `Landed ${lastDrop.mult}× → +${formatEgp(lastDrop.payout)} EGP`
            : `${rows} Rows · ${risk.toUpperCase()} Risk`}
        </span>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Fairness
        </button>
      </div>

      {/* Peg Board */}
      <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-3 sm:p-5 overflow-x-auto">
        <svg viewBox="0 0 420 296" className="w-full max-w-xl mx-auto block">
          {/* Pegs */}
          {Array.from({ length: rows }, (_, r) =>
            Array.from({ length: r + 3 }, (_, c) => {
              const p = pegCoords(r, c - 1);
              return (
                <circle
                  key={`${r}-${c}`}
                  cx={p.x}
                  cy={p.y}
                  r={rows === 16 ? 2.6 : 3.4}
                  fill="#64748B"
                />
              );
            })
          )}

          {/* Falling Ball */}
          {ballPos && (() => {
            const p = pegCoords(ballPos.row, ballPos.col);
            return (
              <circle
                cx={p.x}
                cy={p.y - 4}
                r={rows === 16 ? 5 : 6.5}
                fill="#10B981"
                stroke="#FFFFFF"
                strokeWidth="2"
                style={{ transition: 'cx 80ms linear, cy 80ms linear' }}
              />
            );
          })()}

          {/* Multiplier Buckets */}
          {buckets.map((m, i) => {
            const centerDist = Math.abs(i - (buckets.length - 1) / 2) / ((buckets.length - 1) / 2);
            const fill =
              hitBucket === i
                ? '#10B981'
                : centerDist > 0.72
                ? '#EF4444'
                : centerDist > 0.35
                ? '#F59E0B'
                : '#334155';
            const totalW = 360;
            const bw = totalW / buckets.length;
            const bx = 30 + i * bw + 1.5;
            return (
              <g key={i}>
                <rect
                  x={bx}
                  y={262}
                  width={Math.max(10, bw - 3)}
                  height={26}
                  rx={5}
                  fill={fill}
                  opacity={hitBucket === i ? 1 : 0.85}
                />
                <text
                  x={bx + Math.max(10, bw - 3) / 2}
                  y={278}
                  textAnchor="middle"
                  fill={hitBucket === i ? '#052218' : '#F8FAFC'}
                  fontSize={buckets.length > 13 ? '7.5' : '9'}
                  fontWeight="700"
                >
                  {m}x
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Bet (EGP)</label>
            <input
              type="number"
              min={5}
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-semibold text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Rows</label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
              {([8, 12, 16] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={busy}
                  onClick={() => { setRows(r); setHitBucket(null); setBallPos(null); }}
                  className={`h-9 rounded-lg text-xs font-mono-num font-semibold cursor-pointer ${
                    rows === r ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Risk</label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
              {(['low', 'medium', 'high'] as const).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  disabled={busy}
                  onClick={() => { setRisk(rk); setHitBucket(null); }}
                  className={`h-9 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                    risk === rk ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {rk === 'medium' ? 'Med' : rk}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={dropBall}
            className="h-11 rounded-xl font-bold text-sm text-[#052218] disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {busy ? 'Dropping...' : lang === 'ar' ? 'إسقاط الكرة' : 'Drop Ball'}
          </button>
        </div>
      </div>
    </div>
  );
}
