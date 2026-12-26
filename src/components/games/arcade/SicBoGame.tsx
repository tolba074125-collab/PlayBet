import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { SicBoBetType } from '../../../lib/engines';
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

const BET_OPTS: Array<{ id: SicBoBetType; label: string; mult: string }> = [
  { id: 'big', label: 'Big 11–17', mult: '1.98×' },
  { id: 'small', label: 'Small 4–10', mult: '1.98×' },
  { id: 'odd', label: 'Odd', mult: '1.98×' },
  { id: 'even', label: 'Even', mult: '1.98×' },
  { id: 'sum9', label: 'Sum 9', mult: '7×' },
  { id: 'sum10', label: 'Sum 10', mult: '6.5×' },
  { id: 'sum11', label: 'Sum 11', mult: '6.5×' },
  { id: 'sum12', label: 'Sum 12', mult: '7×' },
  { id: 'anytriple', label: 'Any Triple', mult: '30×' },
  { id: 'sum4', label: 'Sum 4', mult: '60×' },
  { id: 'triple1', label: '1-1-1', mult: '180×' },
  { id: 'triple6', label: '6-6-6', mult: '180×' },
];

const PIP_POS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function PipDie({ val, bounceStyle }: { val: number; bounceStyle: string }) {
  const pips = PIP_POS[val] ?? PIP_POS[1];
  return (
    <div
      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-1 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-[0_14px_26px_rgba(0,0,0,0.65)] transition-transform duration-200 ${bounceStyle}`}
    >
      <div className="relative w-full h-full rounded-[12px] bg-gradient-to-br from-white via-slate-50 to-slate-200 border border-white/80 overflow-hidden flex items-center justify-center">
        <div className="absolute top-1 left-1.5 right-4 h-1.5 rounded-full bg-white/80 blur-[0.4px]" />
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {pips.map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy + 1.5} r="9.5" fill="rgba(255,255,255,0.5)" />
              <circle cx={cx} cy={cy} r="9" fill={val === 1 || val === 4 ? '#e11d48' : '#0f172a'} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function SicBoGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [betType, setBetType] = useState<SicBoBetType>('big');
  const [dice, setDice] = useState<[number, number, number]>([4, 5, 6]);
  const [rolling, setRolling] = useState(false);
  const [history, setHistory] = useState<Array<{ total: number; won: boolean }>>([]);
  const [res, setRes] = useState<{ total: number; won: boolean; multiplier: number; payout: number } | null>(null);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  async function roll() {
    if (!user) return onNeedAuth();
    if (rolling) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setRolling(true);
    setError('');
    setRes(null);
    sfx.spin();

    // Tumble random pip faces while the shaker dome vibrates
    const cycleId = window.setInterval(() => {
      setDice([
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
      ]);
    }, 85);
    timersRef.current.push(cycleId);

    try {
      const out = await apiRequest<{
        dice: [number, number, number];
        total: number;
        won: boolean;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/sicbo/roll', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, betType }),
      });

      const stopTimer = window.setTimeout(() => {
        window.clearInterval(cycleId);
        setRolling(false);
        setDice(out.dice);
        setRes({ total: out.total, won: out.won, multiplier: out.multiplier, payout: out.payoutAmount });
        setHistory((prev) => [{ total: out.total, won: out.won }, ...prev].slice(0, 10));
        if (out.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(out.user, out.fairness);
        onOpenFairness(out.fairness);
      }, 720);
      timersRef.current.push(stopTimer);
    } catch (e) {
      window.clearInterval(cycleId);
      setRolling(false);
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={rolling} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={roll} disabled={rolling} className="w-full h-12 rounded-2xl pb-btn-amber text-sm font-black cursor-pointer">
          {rolling ? 'SHAKING DOME...' : 'Roll 3 Dice'}
        </button>
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-5 sm:p-6 space-y-5 order-1 lg:order-2">
        {history.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Sums</span>
            <div className="flex items-center gap-1.5">
              {history.map((h, i) => (
                <span
                  key={i}
                  className={`w-6 h-6 rounded-md font-mono-num text-[11px] font-black flex items-center justify-center border ${
                    h.won ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' : 'bg-white/[0.04] border-white/10 text-slate-400'
                  }`}
                >
                  {h.total}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Illuminated Glass Shaker Cloche Dome */}
        <div className="relative mx-auto max-w-md rounded-t-[7rem] rounded-b-3xl bg-gradient-to-b from-white/[0.08] via-white/[0.02] to-black/65 border-2 border-amber-300/35 px-6 pt-8 pb-6 shadow-[inset_0_12px_32px_rgba(255,255,255,0.08),0_20px_50px_rgba(0,0,0,0.65)]">
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 w-24 h-2 rounded-full bg-amber-300/40" />
          <div className={`flex items-center justify-center gap-4 sm:gap-5 ${rolling ? 'animate-pb-shake-hard' : ''}`}>
            {dice.map((d, i) => (
              <PipDie key={i} val={d} bounceStyle={rolling ? 'scale-105 rotate-12' : 'animate-pb-pop-in'} />
            ))}
          </div>
          <div className="mt-4 h-3 rounded-full bg-gradient-to-r from-amber-700 via-amber-300 to-amber-700 shadow-lg" />
        </div>

        <div className="min-h-[32px] flex items-center justify-center">
          {res && (
            <div className={`text-center font-mono-num text-lg font-black animate-pb-pop-in ${res.won ? 'text-emerald-300' : 'text-slate-400'}`}>
              Total {res.total} · {res.won ? `WIN ${res.multiplier}× (+${formatEgp(res.payout)} EGP)` : 'House Round'}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {BET_OPTS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={rolling}
              onClick={() => setBetType(opt.id)}
              className={`h-14 rounded-2xl border flex flex-col items-center justify-center cursor-pointer transition-all ${betType === opt.id ? 'bg-amber-400/20 border-amber-300 text-amber-200 scale-[1.03]' : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:border-emerald-400/45'}`}
            >
              <span className="text-xs font-bold">{opt.label}</span>
              <span className="font-mono-num text-[10px] text-emerald-300">{opt.mult}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
