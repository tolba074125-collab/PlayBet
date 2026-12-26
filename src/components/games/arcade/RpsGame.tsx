import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { RpsChoice } from '../../../lib/engines';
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

function RpsEmblem({ kind, tone = 'emerald', size = 54 }: { kind: RpsChoice | 'mystery'; tone?: 'emerald' | 'rose' | 'neutral'; size?: number }) {
  const accent = tone === 'emerald' ? '#34d399' : tone === 'rose' ? '#fb7185' : '#cbd5e1';
  const accentDeep = tone === 'emerald' ? '#047857' : tone === 'rose' ? '#be123c' : '#334155';

  if (kind === 'rock') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`rk-${tone}`} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor={accentDeep} />
          </linearGradient>
        </defs>
        <path
          d="M17 27C17 21.5 21 17 26.5 17H39C44.5 17 48 21 48 26.5V39.5C48 45.8 43 50 36.5 50H26C20.5 50 17 46 17 40.5V27Z"
          fill={`url(#rk-${tone})`}
          stroke={accent}
          strokeWidth="2.2"
        />
        <path d="M23 17V29M30 17V29M37 17V28M43 19V28" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M17 31H34C36.8 31 39 33.2 39 36C39 38.8 36.8 41 34 41H22" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M23 44.5H40" stroke="white" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'paper') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`pp-${tone}`} x1="14" y1="8" x2="50" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="50%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <rect x="16" y="12" width="32" height="40" rx="5" fill={`url(#pp-${tone})`} stroke={accent} strokeWidth="2.2" />
        <path d="M23 22H41M23 29H41M23 36H34" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="40" cy="43" r="5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="40" cy="43" r="2" fill="#fef3c7" />
      </svg>
    );
  }

  if (kind === 'scissors') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={`sc-${tone}`} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        <path d="M18 14L43 44L38 48L14 19C12.8 17.5 14 14 18 14Z" fill={`url(#sc-${tone})`} stroke={accent} strokeWidth="2" />
        <path d="M46 14L21 44L26 48L50 19C51.2 17.5 50 14 46 14Z" fill={`url(#sc-${tone})`} stroke={accent} strokeWidth="2" />
        <circle cx="20" cy="47" r="6" fill="#0f172a" stroke={accent} strokeWidth="2.4" />
        <circle cx="44" cy="47" r="6" fill="#0f172a" stroke={accent} strokeWidth="2.4" />
        <circle cx="32" cy="31" r="3" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="#0f172a" stroke="#fb7185" strokeOpacity="0.65" strokeWidth="2" />
      <polygon points="32,18 44,25 44,39 32,46 20,39 20,25" fill="#1e293b" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="5" fill="#fb7185" fillOpacity="0.85" />
    </svg>
  );
}

export function RpsGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [busy, setBusy] = useState(false);
  const [pumpBeat, setPumpBeat] = useState<number>(0); // 0=idle, 1=ROCK, 2=PAPER, 3=SCISSORS, 4=clash
  const [selectedChoice, setSelectedChoice] = useState<RpsChoice>('rock');
  const [result, setResult] = useState<{ player: RpsChoice; house: RpsChoice; outcome: 'win' | 'draw' | 'lose'; payout: number } | null>(null);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  async function play(choice: RpsChoice) {
    if (!user) return onNeedAuth();
    if (busy) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setBusy(true);
    setError('');
    setResult(null);
    setSelectedChoice(choice);
    setPumpBeat(1);
    sfx.click();

    try {
      const res = await apiRequest<{
        houseChoice: RpsChoice;
        playerChoice: RpsChoice;
        outcome: 'win' | 'draw' | 'lose';
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/rps/play', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, choice }),
      });

      const t2 = window.setTimeout(() => { setPumpBeat(2); sfx.click(); }, 180);
      const t3 = window.setTimeout(() => { setPumpBeat(3); sfx.click(); }, 360);
      const t4 = window.setTimeout(() => {
        setPumpBeat(4);
        setResult({ player: res.playerChoice, house: res.houseChoice, outcome: res.outcome, payout: res.payoutAmount });
        if (res.outcome === 'win') sfx.win();
        else if (res.outcome === 'lose') sfx.loss();
        else sfx.whoosh();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 540);
      timersRef.current.push(t2, t3, t4);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setPumpBeat(0);
      setBusy(false);
    }
  }

  const pumpWord = pumpBeat === 1 ? 'ROCK...' : pumpBeat === 2 ? 'PAPER...' : pumpBeat === 3 ? 'SCISSORS!' : 'SHOWDOWN';
  const playerKind: RpsChoice = busy ? 'rock' : result ? result.player : selectedChoice;
  const houseKind: RpsChoice | 'mystery' = busy ? 'rock' : result ? result.house : 'mystery';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Select Throw</span>
            <span className="font-mono-num text-emerald-400">1.96× Win</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['rock', 'paper', 'scissors'] as RpsChoice[]).map((c) => (
              <button
                key={c}
                type="button"
                disabled={busy}
                onClick={() => play(c)}
                className={`h-20 rounded-2xl pb-tile-3d flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
                  selectedChoice === c ? 'ring-2 ring-emerald-400/75 bg-emerald-500/10' : 'hover:border-white/20'
                }`}
              >
                <RpsEmblem kind={c} tone={selectedChoice === c ? 'emerald' : 'neutral'} size={34} />
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-200">{c}</span>
              </button>
            ))}
          </div>
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-6 min-h-[340px] flex flex-col items-center justify-center gap-7 order-1 lg:order-2 relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background: 'radial-gradient(circle at 28% 50%, rgba(16,185,129,0.16), transparent 44%), radial-gradient(circle at 72% 50%, rgba(244,63,94,0.16), transparent 44%)',
          }}
        />
        <div className="relative z-10 font-mono-num text-xs font-black tracking-[0.25em] text-amber-300/90 uppercase">
          {busy ? pumpWord : result ? 'CLASH RESOLVED' : 'CHOOSE YOUR THROW'}
        </div>

        <div className="relative z-10 flex items-center gap-5 sm:gap-12">
          <div className="text-center space-y-2.5">
            <div
              style={{
                transform: busy
                  ? `translateY(${pumpBeat % 2 === 1 ? -14 : 6}px) rotate(${pumpBeat % 2 === 1 ? -10 : 6}deg)`
                  : result
                    ? 'translateX(6px) scale(1.05)'
                    : 'none',
                transition: 'transform 130ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border flex items-center justify-center shadow-2xl bg-gradient-to-br from-[#0e231e] to-[#070f0e] ${
                result?.outcome === 'win'
                  ? 'border-emerald-300 shadow-[0_0_32px_rgba(16,185,129,0.45)]'
                  : 'border-emerald-400/45'
              }`}
            >
              <RpsEmblem kind={playerKind} tone="emerald" size={64} />
            </div>
            <div className="text-[11px] font-black tracking-widest text-emerald-300 uppercase">You</div>
          </div>

          <div
            className={`w-12 h-12 rounded-2xl border border-amber-400/35 bg-[#0c141d]/90 flex items-center justify-center font-display text-sm font-black tracking-wider transition-transform ${
              busy ? 'scale-125 text-amber-200 border-amber-300/70' : 'text-amber-300'
            }`}
          >
            VS
          </div>

          <div className="text-center space-y-2.5">
            <div
              style={{
                transform: busy
                  ? `translateY(${pumpBeat % 2 === 1 ? -14 : 6}px) rotate(${pumpBeat % 2 === 1 ? 10 : -6}deg)`
                  : result
                    ? 'translateX(-6px) scale(1.05)'
                    : 'none',
                transition: 'transform 130ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border flex items-center justify-center shadow-2xl bg-gradient-to-br from-[#231019] to-[#0d080c] ${
                result?.outcome === 'lose'
                  ? 'border-rose-300 shadow-[0_0_32px_rgba(244,63,94,0.45)]'
                  : 'border-rose-400/45'
              }`}
            >
              <RpsEmblem kind={houseKind} tone="rose" size={64} />
            </div>
            <div className="text-[11px] font-black tracking-widest text-rose-300 uppercase">House</div>
          </div>
        </div>

        <div className="relative z-10 h-8 flex items-center justify-center">
          {result && (
            <div className={`font-display text-2xl font-black animate-pb-pop-in ${result.outcome === 'win' ? 'text-emerald-300' : result.outcome === 'draw' ? 'text-amber-300' : 'text-rose-400'}`}>
              {result.outcome === 'win' ? `WIN · +${formatEgp(result.payout)} EGP (1.96×)` : result.outcome === 'draw' ? 'DRAW · Refunded' : 'HOUSE WINS'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
