import { useRef, useState } from 'react';
import { ShieldCheck, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

type KenoRisk = 'classic' | 'low' | 'high';

interface KenoProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function KenoGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: KenoProps) {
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
            if (res.payoutAmount >= betAmount * 5) sfx.jackpot();
            else if (res.payoutAmount >= betAmount) sfx.win();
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
    <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-4 items-start">
      {/* Control Studio Panel */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-5">
        <GameBetBar
          lang={lang}
          user={user}
          betAmount={betAmount}
          minBet={5}
          maxBet={10000}
          disabled={busy}
          onChangeBet={setBetAmount}
          onOpenDeposit={onOpenDeposit}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold tracking-wide text-slate-300">
              {lang === 'ar' ? 'مستوى المخاطرة' : 'Risk Mode'}
            </span>
            <span className="font-mono-num text-[11px] text-emerald-300 font-bold">
              {picks.length}/10 {lang === 'ar' ? 'أرقام' : 'selected'}
            </span>
          </div>
          <div className="pb-control-well rounded-2xl p-1 grid grid-cols-3 gap-1">
            {(['low', 'classic', 'high'] as const).map((r) => (
              <button
                key={r}
                type="button"
                disabled={busy}
                onClick={() => { sfx.click(); setRisk(r); }}
                className={`h-10 rounded-xl text-xs font-bold capitalize cursor-pointer transition-all ${
                  risk === r
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {lang === 'ar' ? (r === 'low' ? 'منخفض' : r === 'high' ? 'عالي' : 'كلاسيك') : r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={autoPick}
            className="h-11 rounded-2xl pb-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Shuffle className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === 'ar' ? 'اختيار عشوائي' : 'Auto Pick'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setPicks([]); setDrawn([]); setHits([]); setResultMult(null); }}
            className="h-11 rounded-2xl pb-btn-secondary hover:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'مسح' : 'Clear'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={busy || picks.length === 0}
          onClick={playDraw}
          className="w-full h-13 rounded-2xl pb-btn-primary disabled:opacity-40 font-display font-black text-sm tracking-wide cursor-pointer"
        >
          {busy
            ? lang === 'ar' ? 'جاري السحب...' : 'DRAWING BALLS...'
            : lang === 'ar' ? `اسحب ١٠ كرات (${picks.length}/10)` : `DRAW 10 BALLS (${picks.length}/10)`}
        </button>

        {resultMult !== null && (
          <div
            className={`rounded-2xl border p-3.5 text-center animate-pb-ball-pop ${
              resultMult >= 1
                ? 'bg-emerald-500/14 border-emerald-400/55 text-emerald-200 animate-pb-win-glow'
                : 'bg-white/[0.03] border-white/10 text-slate-300'
            }`}
          >
            <div className="flex items-center justify-center gap-1.5 font-display text-base font-black">
              {resultMult >= 1 && <Sparkles className="w-4 h-4 text-amber-300" />}
              <span>{resultMult}× · {formatEgp(betAmount * resultMult)} EGP</span>
            </div>
            <div className="text-[11px] font-mono-num opacity-80 mt-0.5">
              {hits.length}/{picks.length} {lang === 'ar' ? 'إصابات' : 'hits matched'}
            </div>
          </div>
        )}
        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'تحقق من عدالة السحب' : 'Verify draw fairness'}</span>
          </button>
        )}
      </div>

      {/* 2026 Luxury Studio Keno Arena */}
      <div className="rounded-3xl pb-stage-panel p-4 sm:p-6 space-y-5">
        {/* Live Drawn Spheres Tray */}
        <div className="pb-control-well rounded-2xl p-3 flex items-center justify-between gap-3">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 shrink-0">
            {lang === 'ar' ? 'الكرات المسحوبة' : 'Drawn Balls'}
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto min-h-[32px]">
            {drawn.length === 0 ? (
              <span className="text-xs text-slate-500">
                {lang === 'ar' ? 'اختر حتى ١٠ أرقام ثم اضغط اسحب' : 'Select 1–10 tiles then press Draw'}
              </span>
            ) : (
              drawn.map((n) => {
                const isHit = pickSet.has(n);
                return (
                  <span
                    key={n}
                    className={`w-8 h-8 shrink-0 pb-ball-3d flex items-center justify-center font-mono-num text-[11px] font-black animate-pb-ball-pop ${
                      isHit
                        ? 'bg-gradient-to-br from-amber-300 to-emerald-500 text-[#032116]'
                        : 'bg-gradient-to-br from-slate-600 to-slate-800 text-white'
                    }`}
                  >
                    {n}
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* 40 Ceramic Beveled Number Tiles */}
        <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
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
                className={`aspect-square rounded-2xl font-mono-num text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center justify-center relative ${
                  isHit
                    ? 'bg-gradient-to-br from-amber-300 via-emerald-300 to-emerald-500 border border-amber-200 text-[#032116] shadow-[0_0_24px_rgba(251,191,36,0.65),inset_0_1px_0_rgba(255,255,255,0.6)] scale-[1.04] animate-pb-ball-pop'
                    : isDrawn
                      ? 'bg-rose-950/50 border border-rose-500/40 text-rose-300 animate-pb-ball-pop'
                      : picked
                        ? 'bg-gradient-to-b from-purple-500/45 to-purple-800/50 border border-purple-300/80 text-white shadow-[0_4px_0_#2a1242,0_0_16px_-4px_rgba(168,85,247,0.6),inset_0_1px_0_rgba(255,255,255,0.3)] -translate-y-0.5'
                        : 'pb-tile-3d text-slate-200'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>

        {/* Highlighted Payout Ladder */}
        {table.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            {table.map((mult, idx) => {
              const active = resultMult !== null && hits.length === idx;
              return (
                <div
                  key={idx}
                  className={`shrink-0 rounded-xl px-3 py-2 border text-center min-w-[60px] transition-all ${
                    active
                      ? 'bg-emerald-500/22 border-emerald-300 text-emerald-100 shadow-[0_0_18px_-6px_rgba(16,185,129,0.65)]'
                      : 'pb-stat-strip text-slate-400'
                  }`}
                >
                  <div className="text-[9px] font-bold uppercase tracking-wider">{idx} Hits</div>
                  <div className={`font-mono-num text-xs font-black mt-0.5 ${active ? 'text-amber-300' : 'text-white'}`}>
                    {mult}×
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
