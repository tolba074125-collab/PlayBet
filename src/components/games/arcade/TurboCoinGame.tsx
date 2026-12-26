import { useEffect, useRef, useState } from 'react';
import { Crown, Gem } from 'lucide-react';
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

export function TurboCoinGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [mult, setMult] = useState(1);
  const [side, setSide] = useState<'heads' | 'tails'>('heads');
  const [flipping, setFlipping] = useState(false);
  const [spinDeg, setSpinDeg] = useState(0);
  const [history, setHistory] = useState<Array<{ outcome: 'heads' | 'tails'; won: boolean }>>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function start() {
    if (!user) return onNeedAuth();
    setError(''); setMsg(''); setHistory([]); setFlipping(false); sfx.click();
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/coinflip/start', {
        method: 'POST', body: JSON.stringify({ betAmount: bet }),
      });
      setRoundId(res.roundId); setStep(0); setMult(1);
      onBalanceUpdate(res.user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
  }

  async function flip(choice: 'heads' | 'tails') {
    if (!roundId || flipping) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setFlipping(true);
    setError('');
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        status: string;
        outcome: 'heads' | 'tails';
        step?: number;
        multiplier?: number;
        history: Array<{ outcome: 'heads' | 'tails'; won: boolean }>;
        fairness?: FairnessLog;
        user?: PublicUser;
      }>('/api/games/coinflip/flip', {
        method: 'POST',
        body: JSON.stringify({ roundId, choice }),
      });

      // Exact 3D rotation target: even multiples of 180deg = HEADS (0deg), odd = TAILS (180deg)
      const currentTurns = Math.floor(spinDeg / 360) * 360;
      const targetFace = res.outcome === 'heads' ? 0 : 180;
      setSpinDeg(currentTurns + 360 * 5 + targetFace);

      timerRef.current = window.setTimeout(() => {
        setFlipping(false);
        setSide(res.outcome);
        setHistory(res.history);
        if (res.status === 'lost') {
          sfx.loss();
          setRoundId(null);
          setMsg(`Landed ${res.outcome.toUpperCase()} — Streak ended`);
          if (res.user) onBalanceUpdate(res.user, res.fairness);
          if (res.fairness) onOpenFairness(res.fairness);
        } else {
          sfx.win();
          setStep(res.step ?? 1);
          setMult(res.multiplier ?? 1.96);
          setMsg(`Win! Streak ×${res.multiplier?.toFixed(2)}`);
        }
      }, 820);
    } catch (e) {
      setFlipping(false);
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  async function cashout() {
    if (!roundId || step === 0 || flipping) return;
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/coinflip/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      sfx.win();
      setRoundId(null);
      setMsg(`Cashed out +${formatEgp(res.payoutAmount)} EGP (${res.multiplier.toFixed(2)}×)`);
      onBalanceUpdate(res.user, res.fairness);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={Boolean(roundId)} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        {roundId ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => flip('heads')} disabled={flipping} className="h-12 rounded-2xl pb-btn-amber text-xs font-black cursor-pointer">Heads (Crown)</button>
              <button type="button" onClick={() => flip('tails')} disabled={flipping} className="h-12 rounded-2xl pb-btn-primary text-xs font-black cursor-pointer">Tails (Gem)</button>
            </div>
            <button type="button" onClick={cashout} disabled={step === 0 || flipping} className="w-full h-11 rounded-2xl pb-btn-secondary text-xs font-bold disabled:opacity-40 cursor-pointer">
              Cash Out · {formatEgp(bet * mult)} EGP
            </button>
          </div>
        ) : (
          <button type="button" onClick={start} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">Start Flip Streak</button>
        )}
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-6 min-h-[360px] flex flex-col items-center justify-center gap-6 order-1 lg:order-2">
        <div className="relative flex flex-col items-center" style={{ perspective: '900px' }}>
          <div
            className="relative w-36 h-36 sm:w-40 sm:h-40 transition-transform"
            style={{
              transformStyle: 'preserve-3d',
              transform: `${flipping ? 'translateY(-36px) scale(1.12)' : 'translateY(0) scale(1)'} rotateY(${spinDeg}deg)`,
              transitionDuration: flipping ? '800ms' : '400ms',
              transitionTimingFunction: 'cubic-bezier(0.22, 0.9, 0.35, 1)',
            }}
          >
            {/* Front: HEADS (Crown Gold) */}
            <div
              style={{ backfaceVisibility: 'hidden' }}
              className="absolute inset-0 rounded-full border-4 border-amber-100 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-700 text-amber-950 shadow-[0_0_40px_rgba(251,191,36,0.45)] flex flex-col items-center justify-center"
            >
              <Crown className="w-14 h-14" />
              <span className="font-display text-sm font-black uppercase mt-1">HEADS</span>
            </div>

            {/* Back: TAILS (Gem Emerald) */}
            <div
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
              className="absolute inset-0 rounded-full border-4 border-emerald-200 bg-gradient-to-br from-emerald-300 via-emerald-500 to-teal-900 text-white shadow-[0_0_40px_rgba(16,185,129,0.45)] flex flex-col items-center justify-center"
            >
              <Gem className="w-14 h-14" />
              <span className="font-display text-sm font-black uppercase mt-1">TAILS</span>
            </div>
          </div>

          {/* Ground Contact Shadow */}
          <div
            className={`mt-4 h-3 rounded-full bg-black/55 blur-[2px] transition-all duration-500 ${
              flipping ? 'w-20 opacity-45' : 'w-32 opacity-80'
            }`}
          />
        </div>

        <div className="font-mono-num text-2xl font-black text-emerald-300">
          {mult.toFixed(2)}× · Streak {step} {flipping ? '' : `(${side.toUpperCase()})`}
        </div>
        {msg && <div className="text-sm font-bold text-white animate-pb-pop-in">{msg}</div>}
        {history.length > 0 && (
          <div className="flex flex-wrap gap-1.5 justify-center">
            {history.map((h, i) => (
              <span key={i} className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${h.won ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35' : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'}`}>
                {h.outcome}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
