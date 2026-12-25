import { useRef, useState } from 'react';
import { Shuffle, Trash2 } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

type KenoRisk = 'classic' | 'low' | 'high';

interface KenoProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function KenoGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: KenoProps) {
  const [betAmount, setBetAmount] = useState(20);
  const [risk, setRisk] = useState<KenoRisk>('classic');
  const [picks, setPicks] = useState<number[]>([3, 7, 14, 21, 28]);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [hits, setHits] = useState<number[]>([]);
  const [table, setTable] = useState<number[]>([]);
  const [resultMult, setResultMult] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);
  const timerRef = useRef<number[]>([]);

  function togglePick(num: number) {
    if (busy) return;
    setDrawn([]);
    setHits([]);
    setResultMult(null);
    setPicks((prev) => {
      if (prev.includes(num)) return prev.filter((x) => x !== num);
      if (prev.length >= 10) return prev;
      return [...prev, num].sort((a, b) => a - b);
    });
    sfx.click();
  }

  function autoPick() {
    if (busy) return;
    const pool = Array.from({ length: 40 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = pool[i];
      pool[i] = pool[j];
      pool[j] = t;
    }
    setPicks(pool.slice(0, 6).sort((a, b) => a - b));
    setDrawn([]);
    setHits([]);
    setResultMult(null);
    sfx.click();
  }

  async function playDraw() {
    if (!user) return onNeedAuth();
    if (picks.length === 0 || busy) return;
    timerRef.current.forEach((id) => window.clearTimeout(id));
    timerRef.current = [];
    setErrorMsg(null);
    setBusy(true);
    setDrawn([]);
    setHits([]);
    setResultMult(null);

    try {
      const res = await apiRequest<{
        drawn: number[];
        hits: number[];
        multiplier: number;
        table: number[];
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/keno/play', {
        method: 'POST',
        body: JSON.stringify({ betAmount, risk, picks }),
      });

      setTable(res.table);
      setLastFairness(res.fairness);

      // Animate each of the 10 Keno balls popping sequentially!
      res.drawn.forEach((num, idx) => {
        const tid = window.setTimeout(() => {
          setDrawn((prev) => [...prev, num]);
          if (picks.includes(num)) {
            setHits((prev) => [...prev, num]);
            sfx.gem();
          } else {
            sfx.click();
          }
          if (idx === res.drawn.length - 1) {
            setResultMult(res.multiplier);
            onBalanceUpdate(res.user, res.fairness);
            if (res.payoutAmount >= betAmount) sfx.win();
            else sfx.loss();
            setBusy(false);
          }
        }, 140 * (idx + 1));
        timerRef.current.push(tid);
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Keno draw failed.');
      setBusy(false);
    }
  }

  const pickSet = new Set(picks);
  const drawnSet = new Set(drawn);
  const hitSet = new Set(hits);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4">
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'قيمة الرهان (EGP)' : 'Bet Amount (EGP)'}
          </label>
          <input
            type="number"
            min={5}
            max={10000}
            disabled={busy}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white outline-none focus:border-emerald-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Risk Level</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['low', 'classic', 'high'] as const).map((r) => (
              <button
                key={r}
                type="button"
                disabled={busy}
                onClick={() => setRisk(r)}
                className={`h-9 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                  risk === r
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={autoPick}
            className="h-10 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 hover:border-emerald-500/50 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" /> Auto Pick
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setPicks([]); setDrawn([]); setHits([]); setResultMult(null); }}
            className="h-10 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 hover:border-red-500/50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        <button
          type="button"
          disabled={busy || picks.length === 0}
          onClick={playDraw}
          className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#052218] font-display font-black text-sm cursor-pointer"
        >
          {busy ? 'DRAWING...' : `DRAW 10 BALLS (${picks.length}/10)`}
        </button>

        {resultMult !== null && (
          <div
            className={`rounded-xl border p-3 text-center text-sm font-bold ${
              resultMult >= 1
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300'
            }`}
          >
            {hits.length}/{picks.length} Hits · {resultMult}× ({formatEgp(betAmount * resultMult)} EGP)
          </div>
        )}
        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
          >
            Verify draw hash
          </button>
        )}
      </div>

      {/* 40-Number Interactive Keno Board */}
      <div className="rounded-2xl bg-[#16222D] border border-[#2B3C4D] p-4 space-y-4">
        <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
          {Array.from({ length: 40 }, (_, i) => {
            const n = i + 1;
            const picked = pickSet.has(n);
            const isDrawn = drawnSet.has(n);
            const isHit = hitSet.has(n);

            return (
              <button
                key={n}
                type="button"
                disabled={busy}
                onClick={() => togglePick(n)}
                className={`aspect-square rounded-xl font-mono-num text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer flex items-center justify-center ${
                  isHit
                    ? 'bg-gradient-to-br from-amber-300 to-emerald-500 border-amber-200 text-[#052218] shadow-[0_0_16px_rgba(250,204,21,0.65)] scale-105 animate-pb-ball-pop'
                    : isDrawn
                      ? 'bg-slate-800 border-slate-500 text-rose-400 animate-pb-ball-pop'
                      : picked
                        ? 'bg-purple-600/35 border-purple-400 text-white shadow-[0_0_10px_rgba(168,85,247,0.35)]'
                        : 'bg-[#0F1923] border-[#253445] text-slate-300 hover:border-emerald-400/50'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>

        {/* Payout Ladder Strip */}
        {table.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            {table.map((mult, idx) => (
              <div
                key={idx}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 border text-center min-w-[54px] ${
                  resultMult !== null && hits.length === idx
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400'
                }`}
              >
                <div className="text-[9px] font-bold">{idx} Hits</div>
                <div className="font-mono-num text-xs font-extrabold text-white">{mult}×</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
