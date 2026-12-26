import { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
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

const DIAL_TICKS = Array.from({ length: 24 }, (_, i) => {
  const rad = (i * 15 * Math.PI) / 180;
  const rInner = i % 3 === 0 ? 102 : 108;
  return {
    x1: 120 + rInner * Math.cos(rad),
    y1: 120 + rInner * Math.sin(rad),
    x2: 120 + 114 * Math.cos(rad),
    y2: 120 + 114 * Math.sin(rad),
    major: i % 3 === 0,
  };
});

export function CyberLockGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [digits, setDigits] = useState<1 | 2 | 3>(1);
  const [guess, setGuess] = useState('7');
  const [busy, setBusy] = useState(false);
  const [displayPin, setDisplayPin] = useState('?');
  const [last, setLast] = useState<{ target: number; won: boolean; nearWin: boolean; multiplier: number; payout: number } | null>(null);
  const [error, setError] = useState('');

  const maxVal = digits === 1 ? 9 : digits === 2 ? 99 : 999;
  const multLabel = digits === 1 ? '9.2×' : digits === 2 ? '92×' : '900×';
  const quickPins = digits === 1 ? ['0', '3', '7', '9'] : digits === 2 ? ['07', '24', '42', '88'] : ['007', '333', '777', '999'];

  async function crack() {
    if (!user) return onNeedAuth();
    if (busy) return;
    const cleanGuess = Math.max(0, Math.min(maxVal, Math.floor(Number(guess) || 0)));
    setBusy(true); setError(''); setLast(null); sfx.spin();

    const interval = window.setInterval(() => {
      setDisplayPin(String(Math.floor(Math.random() * (maxVal + 1))).padStart(digits, '0'));
    }, 55);

    try {
      const res = await apiRequest<{
        target: number;
        guess: number;
        won: boolean;
        nearWin: boolean;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/numberguess/crack', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, digits, guess: cleanGuess }),
      });

      window.setTimeout(() => {
        window.clearInterval(interval);
        setDisplayPin(String(res.target).padStart(digits, '0'));
        setLast({ target: res.target, won: res.won, nearWin: res.nearWin, multiplier: res.multiplier, payout: res.payoutAmount });
        if (res.won) sfx.jackpot();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 650);
    } catch (e) {
      window.clearInterval(interval);
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#0b1f1c] to-[#060f0e] border border-emerald-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center">
            <Lock className="w-4 h-4 text-emerald-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Cyber Lock</div>
            <div className="text-[10px] text-emerald-300/80 uppercase tracking-wider">Crack PIN · Max 900×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-3 gap-1.5">
          {([1, 2, 3] as Array<1 | 2 | 3>).map((d) => (
            <button
              key={d}
              type="button"
              disabled={busy}
              onClick={() => {
                setDigits(d);
                setGuess(d === 1 ? '7' : d === 2 ? '42' : '777');
                setDisplayPin('?'.repeat(d));
                setLast(null);
              }}
              className={`h-10 rounded-xl border text-[11px] font-black cursor-pointer ${
                digits === d ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100' : 'bg-black/35 border-white/10 text-slate-400'
              }`}
            >
              {d}D ({d === 1 ? '9.2×' : d === 2 ? '92×' : '900×'})
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Target PIN (0 – {maxVal})
          </label>
          <input
            type="number"
            min={0}
            max={maxVal}
            disabled={busy}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            className="w-full h-11 px-4 rounded-xl bg-black/50 border border-emerald-400/35 text-center font-mono-num text-lg font-black text-emerald-200 focus:outline-none focus:border-emerald-300"
          />
          <div className="grid grid-cols-4 gap-1">
            {quickPins.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={busy}
                onClick={() => setGuess(qp)}
                className="h-7 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono-num text-[11px] font-bold text-slate-300 hover:border-emerald-400/50 cursor-pointer"
              >
                {qp}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={crack}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-emerald-300 to-emerald-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {busy ? 'DECRYPTING...' : `CRACK FOR ${multLabel}`}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_50%,#0e332d_0%,#071412_65%,#040908_100%)] border border-emerald-400/25 p-6 min-h-[400px] flex flex-col items-center justify-center gap-6 order-1 lg:order-2">
        {/* Precision SVG Rotary Vault Tumbler */}
        <div
          className={`relative w-64 h-64 sm:w-72 sm:h-72 rounded-full border-2 flex items-center justify-center shadow-[0_0_60px_rgba(16,185,129,0.2)] transition-all duration-300 ${
            last?.won
              ? 'border-emerald-300 shadow-[0_0_70px_rgba(52,211,153,0.65)]'
              : last?.nearWin
                ? 'border-amber-400 shadow-[0_0_55px_rgba(251,191,36,0.5)]'
                : 'border-emerald-500/40'
          }`}
          style={{ background: 'radial-gradient(circle, #0e1e1b 0%, #050d0c 68%, #102a25 100%)' }}
        >
          <svg
            viewBox="0 0 240 240"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{
              transform: busy ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: busy ? 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)' : 'transform 300ms ease-out',
            }}
          >
            <circle cx="120" cy="120" r="96" fill="none" stroke="rgba(16,185,129,0.22)" strokeWidth="1.5" />
            <circle
              cx="120"
              cy="120"
              r="96"
              fill="none"
              stroke={last?.won ? '#6ee7b7' : '#10b981'}
              strokeWidth="3"
              strokeDasharray="110 490"
              strokeLinecap="round"
            />
            {DIAL_TICKS.map((t, i) => (
              <line
                key={i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={t.major ? '#34d399' : '#065f46'}
                strokeWidth={t.major ? '2.2' : '1.4'}
                strokeLinecap="round"
              />
            ))}
          </svg>

          <div className="flex flex-col items-center gap-2.5 z-10">
            {last?.won ? (
              <Unlock className="w-7 h-7 text-emerald-300 animate-pb-pop-in" />
            ) : (
              <Lock className={`w-6 h-6 ${last?.nearWin ? 'text-amber-300' : 'text-emerald-400/80'}`} />
            )}
            <div className="flex items-center gap-1.5">
              {displayPin.split('').map((ch, idx) => (
                <div
                  key={idx}
                  className="w-12 h-16 rounded-xl bg-black/80 border border-emerald-400/50 flex items-center justify-center font-mono-num text-3xl font-black text-emerald-200 shadow-inner"
                >
                  {ch}
                </div>
              ))}
            </div>
            <div className="text-[10px] font-mono-num tracking-[0.22em] text-slate-400 uppercase">
              Target: {String(guess || '0').padStart(digits, '0')}
            </div>
          </div>
        </div>

        {last && (
          <div className="text-center animate-pb-pop-in">
            <div className={`text-xs font-black tracking-[0.2em] ${last.won ? 'text-emerald-300' : last.nearWin ? 'text-amber-300' : 'text-rose-300'}`}>
              {last.won ? 'VAULT UNLOCKED!' : last.nearWin ? 'CLOSE · WITHIN ±2 DIGITS' : 'ACCESS DENIED'}
            </div>
            <div className="font-mono-num text-xl font-black text-white">
              {last.won ? `+${formatEgp(last.payout)} EGP (${last.multiplier}×)` : `Secret PIN was ${String(last.target).padStart(digits, '0')}`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
