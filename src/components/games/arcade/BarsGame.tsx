import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { BarsRisk } from '../../../lib/engines';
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

function VaultBullionIcon() {
  return (
    <svg width="30" height="22" viewBox="0 0 32 22" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bullionTop" x1="4" y1="3" x2="28" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <polygon points="7,3 25,3 29,17 3,17" fill="url(#bullionTop)" stroke="#fde68a" strokeWidth="1.2" />
      <polygon points="9,6 23,6 25.5,14 6.5,14" fill="#fbbf24" fillOpacity="0.45" />
      <line x1="10" y1="6.5" x2="18" y2="6.5" stroke="#fffbeb" strokeOpacity="0.8" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function BarsGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [risk, setRisk] = useState<BarsRisk>('medium');
  const [picks, setPicks] = useState<number[]>([2, 14, 21]);
  const [grid, setGrid] = useState<number[] | null>(null);
  const [revealedRows, setRevealedRows] = useState(5);
  const [result, setResult] = useState<{ mult: number; payout: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  function togglePick(idx: number) {
    if (busy) return;
    setGrid(null);
    setResult(null);
    setPicks((prev) =>
      prev.includes(idx) ? prev.filter((p) => p !== idx) : prev.length < 5 ? [...prev, idx] : prev,
    );
  }

  async function play() {
    if (!user) return onNeedAuth();
    if (picks.length === 0 || busy) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setBusy(true);
    setError('');
    setResult(null);
    setRevealedRows(0);
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        grid: number[];
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/bars/play', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, risk, picks }),
      });

      setGrid(res.grid);

      // Wave crack reveal row 1..5 across the 6x5 vault
      for (let r = 1; r <= 5; r++) {
        const t = window.setTimeout(() => {
          setRevealedRows(r);
          sfx.click();
        }, r * 110);
        timersRef.current.push(t);
      }

      const tDone = window.setTimeout(() => {
        setResult({ mult: res.multiplier, payout: res.payoutAmount });
        if (res.multiplier >= 5) sfx.jackpot();
        else if (res.multiplier >= 1) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 5 * 110 + 180);
      timersRef.current.push(tDone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setRevealedRows(5);
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="grid grid-cols-4 gap-1 pb-control-well p-1 rounded-2xl">
          {(['easy', 'medium', 'hard', 'expert'] as BarsRisk[]).map((r) => (
            <button
              key={r}
              type="button"
              disabled={busy}
              onClick={() => { setRisk(r); setGrid(null); setResult(null); }}
              className={`h-9 rounded-xl text-[11px] font-bold capitalize cursor-pointer ${risk === r ? 'bg-amber-400/20 text-amber-200 border border-amber-300/50' : 'text-slate-400 border border-transparent'}`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Selected vault cells</span>
          <span className="font-mono-num font-bold text-amber-300">{picks.length} / 5</span>
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={play} disabled={busy || picks.length === 0} className="w-full h-12 rounded-2xl pb-btn-amber text-sm font-black disabled:opacity-40 cursor-pointer">
          {busy ? 'CRACKING VAULT...' : 'Crack Vault Bars'}
        </button>
        {result && (
          <div className={`text-center font-mono-num text-sm font-black animate-pb-pop-in ${result.mult >= 1 ? 'text-emerald-300' : 'text-slate-400'}`}>
            {result.mult.toFixed(2)}× · Payout {formatEgp(result.payout)} EGP
          </div>
        )}
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-4 sm:p-6 flex flex-col items-center justify-center gap-3 order-1 lg:order-2">
        <div className="w-full max-w-xl flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
          <span>Bullion Vault Grid · 6×5</span>
          <span className="font-mono-num text-slate-300">Tap up to 5 doors</span>
        </div>
        <div className="grid grid-cols-6 gap-2 w-full max-w-xl">
          {Array.from({ length: 30 }, (_, i) => {
            const row = Math.floor(i / 6);
            const selected = picks.includes(i);
            const val = grid && row < revealedRows ? grid[i] : null;
            const high = val !== null && val >= 5;
            return (
              <button
                key={i}
                type="button"
                onClick={() => togglePick(i)}
                className={`aspect-square rounded-xl border font-mono-num text-xs sm:text-sm font-black flex items-center justify-center cursor-pointer transition-all relative overflow-hidden ${
                  selected && val !== null
                    ? high
                      ? 'bg-gradient-to-br from-amber-200 to-amber-500 text-amber-950 border-white shadow-[0_0_20px_rgba(251,191,36,0.65)] animate-pb-pop-in'
                      : 'bg-emerald-500/25 border-emerald-300 text-emerald-100 animate-pb-pop-in'
                    : selected
                      ? 'bg-gradient-to-br from-amber-500/25 to-amber-900/20 border-amber-300/80 text-amber-200 scale-[1.03] shadow-[0_0_14px_rgba(251,191,36,0.22)]'
                      : val !== null
                        ? 'bg-white/[0.03] border-white/[0.06] text-slate-500 animate-pb-pop-in'
                        : 'pb-tile-3d text-slate-500 hover:border-white/20'
                }`}
              >
                {val !== null ? (
                  <span>{val}×</span>
                ) : selected ? (
                  <VaultBullionIcon />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-white/[0.07] border border-white/[0.1]" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
