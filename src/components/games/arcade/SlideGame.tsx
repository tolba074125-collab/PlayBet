import { useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { sfx } from '../../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../../types';
import { GameBetBar } from '../GameBetBar';

interface Props {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const TARGET_PRESETS = [1.5, 2, 3, 5, 10, 25];

function tileTierClass(v: number, hit: boolean): string {
  if (v >= 20) return hit ? 'bg-gradient-to-b from-amber-300/45 to-amber-900/70 border-amber-300 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.28)]' : 'bg-gradient-to-b from-amber-500/20 to-[#151821] border-amber-400/40 text-amber-200';
  if (v >= 5) return hit ? 'bg-gradient-to-b from-cyan-400/40 to-cyan-950/75 border-cyan-300 text-cyan-100' : 'bg-gradient-to-b from-cyan-500/18 to-[#121a26] border-cyan-400/35 text-cyan-200';
  if (hit) return 'bg-gradient-to-b from-emerald-500/35 to-emerald-950/70 border-emerald-400/65 text-emerald-200';
  return 'bg-gradient-to-b from-[#172130] to-[#0e141e] border-white/10 text-slate-300';
}

export function SlideGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [target, setTarget] = useState(2);
  const [strip, setStrip] = useState<number[]>([1.2, 1.8, 2.4, 1.1, 5.2, 1.4, 3.1, 1.0, 9.4, 2.0, 1.5, 4.3, 1.9, 12.1, 1.3]);
  const [offset, setOffset] = useState(0);
  const [sliding, setSliding] = useState(false);
  const [history, setHistory] = useState<Array<{ val: number; won: boolean }>>([]);
  const [result, setResult] = useState<{ val: number; won: boolean; payout: number } | null>(null);
  const [error, setError] = useState('');

  const estChance = Math.min(98, Math.max(0.9, 97 / target));

  async function play() {
    if (!user) return onNeedAuth();
    if (sliding) return;
    setError(''); setResult(null); setSliding(true); setOffset(0); sfx.click();
    try {
      const res = await apiRequest<{ resultMultiplier: number; won: boolean; strip: number[]; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/slide/play', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, targetMultiplier: target }),
      });
      setStrip(res.strip);
      requestAnimationFrame(() => requestAnimationFrame(() => setOffset(24 * 100)));
      window.setTimeout(() => {
        setSliding(false);
        setResult({ val: res.resultMultiplier, won: res.won, payout: res.payoutAmount });
        setHistory((prev) => [{ val: res.resultMultiplier, won: res.won }, ...prev].slice(0, 10));
        if (res.won) sfx.win(); else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, 2400);
    } catch (e) { setSliding(false); setError(e instanceof Error ? e.message : 'Error'); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={sliding} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Target Multiplier</span>
            <span className="font-mono-num text-emerald-400">{estChance.toFixed(1)}% chance</span>
          </div>
          <div className="pb-control-well rounded-2xl px-3 flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              min={1.2}
              max={100}
              disabled={sliding}
              value={target}
              onChange={(e) => setTarget(Math.max(1.2, Math.min(100, Number(e.target.value) || 2)))}
              className="w-full h-11 bg-transparent font-mono-num text-base font-black text-white focus:outline-none"
            />
            <span className="text-emerald-400 font-black">×</span>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {TARGET_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={sliding}
                onClick={() => setTarget(p)}
                className={`h-8 rounded-lg font-mono-num text-[11px] font-bold border cursor-pointer transition-colors ${
                  target === p ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200' : 'bg-white/[0.03] border-white/[0.07] text-slate-400 hover:text-white'
                }`}
              >
                {p}×
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between text-xs px-1 text-slate-400">
          <span>Target Payout</span>
          <span className="font-mono-num font-bold text-white">{formatEgp(bet * target)} EGP</span>
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button onClick={play} disabled={sliding} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">
          {sliding ? 'Sliding...' : 'Roll Slide'}
        </button>
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-5 sm:p-6 min-h-[340px] flex flex-col justify-between gap-5 overflow-hidden order-1 lg:order-2">
        <div className="flex items-center justify-between gap-2 min-h-[28px]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Live Multiplier Rail</span>
          {history.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {history.map((h, idx) => (
                <span
                  key={idx}
                  className={`px-2 py-0.5 rounded-md font-mono-num text-[11px] font-black border shrink-0 ${
                    h.val >= 10
                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                      : h.won
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-400'
                  }`}
                >
                  {h.val.toFixed(2)}×
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="relative w-full overflow-hidden rounded-2xl bg-[#070b11] border border-white/[0.08] py-8 shadow-inner">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-16 bg-gradient-to-r from-[#070b11] to-transparent z-20" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-16 bg-gradient-to-l from-[#070b11] to-transparent z-20" />
          <div className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-30 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[10px] border-t-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
          <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[10px] border-b-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
          <div className="pointer-events-none absolute top-4 bottom-4 left-1/2 -translate-x-1/2 w-[100px] rounded-2xl border-2 border-emerald-400/75 bg-emerald-400/[0.05] shadow-[0_0_26px_rgba(16,185,129,0.22)] z-10" />
          <div
            className="flex items-center gap-2 px-[calc(50%-46px)] relative z-20"
            style={{
              transform: `translate3d(-${offset}px, 0, 0)`,
              transition: sliding ? 'transform 2.3s cubic-bezier(0.12, 0.85, 0.16, 1)' : 'none',
            }}
          >
            {strip.map((v, i) => (
              <div
                key={i}
                className={`w-[92px] h-28 shrink-0 rounded-2xl border flex flex-col items-center justify-center font-mono-num text-lg font-black shadow-lg ${tileTierClass(v, v >= target)}`}
              >
                <span>{v.toFixed(2)}×</span>
                <span className="text-[9px] uppercase tracking-wider opacity-70 mt-1">
                  {v >= target ? 'Hit' : 'Below'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="h-12 flex items-center justify-center">
          {result ? (
            <div className="text-center animate-pb-pop-in">
              <div className={`font-mono-num text-2xl sm:text-3xl font-black leading-none ${result.won ? 'text-emerald-400' : 'text-rose-400'}`}>
                {result.val.toFixed(2)}×
              </div>
              <div className="text-xs text-slate-300 mt-1">
                {result.won ? `Won +${formatEgp(result.payout)} EGP` : `Below ${target.toFixed(2)}× target`}
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-400">Pick a target multiplier above and roll the rail</span>
          )}
        </div>
      </div>
    </div>
  );
}
