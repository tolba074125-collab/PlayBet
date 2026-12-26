import { useEffect, useRef, useState } from 'react';
import { Dices } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { TripleDiceBet } from '../../../lib/batch2Engines';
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

const PIP_POS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

function CrystalDie({ value, rolling, triple, tilt }: { value: number; rolling: boolean; triple: boolean; tilt: number }) {
  const pips = PIP_POS[value] ?? PIP_POS[1];
  return (
    <div
      style={{
        transform: rolling ? `translateY(-8px) scale(0.95) rotate(${tilt}deg)` : 'translateY(0) scale(1) rotate(0deg)',
        transition: 'transform 140ms cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}
      className={`w-24 h-24 sm:w-28 sm:h-28 rounded-3xl p-1.5 relative shadow-[0_20px_40px_rgba(0,0,0,0.65)] ${
        triple
          ? 'bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 shadow-[0_0_40px_rgba(251,191,36,0.85)]'
          : 'bg-gradient-to-br from-cyan-100 via-sky-300 to-blue-600'
      }`}
    >
      <div
        className={`w-full h-full rounded-[20px] border relative overflow-hidden ${
          triple
            ? 'bg-gradient-to-br from-amber-100 to-amber-300 border-amber-50/70'
            : 'bg-gradient-to-br from-white via-sky-50 to-sky-200 border-white/80'
        }`}
      >
        <div className="absolute top-1.5 left-2 right-6 h-2.5 rounded-full bg-white/75 blur-[0.5px]" />
        <svg viewBox="0 0 100 100" className="w-full h-full">
          {pips.map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy + 1.5} r="9.5" fill="rgba(255,255,255,0.45)" />
              <circle cx={cx} cy={cy} r="9" fill={triple ? '#451a03' : '#0f172a'} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

const BET_OPTS: Array<{ id: TripleDiceBet; label: string; desc: string; mult: string }> = [
  { id: 'under', label: 'UNDER 10', desc: 'Sum 3–10', mult: '1.95×' },
  { id: 'over', label: 'OVER 11', desc: 'Sum 11–18', mult: '1.95×' },
  { id: 'middle', label: 'MIDDLE', desc: 'Sum 10 or 11', mult: '3.8×' },
  { id: 'triple', label: 'TRIPLE', desc: 'All 3 match', mult: '34×' },
];

export function LuckySevenGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [betType, setBetType] = useState<TripleDiceBet>('over');
  const [dice, setDice] = useState<[number, number, number]>([6, 4, 5]);
  const [rolling, setRolling] = useState(false);
  const [history, setHistory] = useState<Array<{ sum: number; won: boolean }>>([]);
  const [last, setLast] = useState<{ sum: number; isTriple: boolean; won: boolean; mult: number; payout: number } | null>(null);
  const [error, setError] = useState('');
  const scrambleRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrambleRef.current) window.clearInterval(scrambleRef.current);
    };
  }, []);

  async function roll() {
    if (!user) return onNeedAuth();
    if (rolling) return;
    setRolling(true); setError(''); setLast(null); sfx.spin();

    if (scrambleRef.current) window.clearInterval(scrambleRef.current);
    scrambleRef.current = window.setInterval(() => {
      setDice([
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
        1 + Math.floor(Math.random() * 6),
      ]);
    }, 70);

    try {
      const res = await apiRequest<{
        dice: [number, number, number];
        sum: number;
        isTriple: boolean;
        won: boolean;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/luckyseven/roll', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, betType }),
      });

      window.setTimeout(() => {
        if (scrambleRef.current) {
          window.clearInterval(scrambleRef.current);
          scrambleRef.current = null;
        }
        setDice(res.dice);
        setLast({ sum: res.sum, isTriple: res.isTriple, won: res.won, mult: res.multiplier, payout: res.payoutAmount });
        setHistory((prev) => [{ sum: res.sum, won: res.won }, ...prev].slice(0, 10));
        setRolling(false);
        if (res.won && res.isTriple) sfx.jackpot();
        else if (res.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, 520);
    } catch (e) {
      if (scrambleRef.current) {
        window.clearInterval(scrambleRef.current);
        scrambleRef.current = null;
      }
      setError(e instanceof Error ? e.message : 'Error');
      setRolling(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#0b1f33] to-[#060f1a] border border-cyan-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-300/40 flex items-center justify-center">
            <Dices className="w-4 h-4 text-cyan-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Triple Crystal Dice</div>
            <div className="text-[10px] text-cyan-300/80 uppercase tracking-wider">3 Dice · Triple 34×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={rolling} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-2 gap-2">
          {BET_OPTS.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={rolling}
              onClick={() => setBetType(o.id)}
              className={`rounded-xl p-2.5 border text-start cursor-pointer transition-all ${
                betType === o.id
                  ? o.id === 'triple'
                    ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                    : 'bg-cyan-500/25 border-cyan-300 text-white'
                  : 'bg-black/40 border-white/10 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-[11px] font-black">{o.label}</span>
                <span className="font-mono-num text-[11px] font-black text-amber-300">{o.mult}</span>
              </div>
              <div className="text-[10px] opacity-75">{o.desc}</div>
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={roll}
          disabled={rolling}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-cyan-300 to-blue-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {rolling ? 'ROLLING...' : 'ROLL 3 DICE'}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#113759_0%,#081929_65%,#040a12_100%)] border border-cyan-300/25 p-6 min-h-[400px] flex flex-col items-center justify-between gap-5 order-1 lg:order-2">
        <div className="w-full flex items-center justify-between min-h-[24px]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-200/75">Crystal Dice Arena</span>
          {history.length > 0 && (
            <div className="flex items-center gap-1.5">
              {history.map((h, i) => (
                <span
                  key={i}
                  className={`w-6 h-6 rounded-md font-mono-num text-[11px] font-black flex items-center justify-center border ${
                    h.won ? 'bg-emerald-500/25 border-emerald-400/55 text-emerald-200' : 'bg-white/[0.05] border-white/10 text-slate-400'
                  }`}
                >
                  {h.sum}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 sm:gap-6">
          {dice.map((v, i) => (
            <CrystalDie key={i} value={v} rolling={rolling} triple={Boolean(last?.isTriple)} tilt={i === 0 ? -9 : i === 2 ? 9 : -4} />
          ))}
        </div>

        <div className="text-center min-h-[82px]">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-cyan-200/80">Total Sum</div>
          <div className="font-mono-num text-5xl font-black text-white">{dice[0] + dice[1] + dice[2]}</div>
          {last && (
            <div className={`mt-1.5 font-mono-num text-lg font-black animate-pb-pop-in ${last.won ? 'text-emerald-300' : 'text-slate-400'}`}>
              {last.won ? `+${formatEgp(last.payout)} EGP (${last.mult}×)` : 'No Hit — Roll Again'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
