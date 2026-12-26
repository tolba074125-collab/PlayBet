import { useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { FlipPick } from '../../../lib/batch2Engines';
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

export function RoyalFlipGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [pick, setPick] = useState<FlipPick>('red');
  const [busy, setBusy] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [outcome, setOutcome] = useState<FlipPick | null>(null);
  const [last, setLast] = useState<{ won: boolean; mult: number; payout: number } | null>(null);
  const [history, setHistory] = useState<FlipPick[]>([]);
  const [error, setError] = useState('');

  async function flipCard() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setBusy(true); setError(''); setFlipped(false); setLast(null); sfx.whoosh();
    try {
      const res = await apiRequest<{
        outcome: FlipPick;
        won: boolean;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/flipcard/flip', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, pick }),
      });

      window.setTimeout(() => {
        setOutcome(res.outcome);
        setFlipped(true);
        setLast({ won: res.won, mult: res.multiplier, payout: res.payoutAmount });
        setHistory((h) => [res.outcome, ...h].slice(0, 10));
        if (res.won && res.outcome === 'joker') sfx.jackpot();
        else if (res.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 360);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); setBusy(false); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#2a1220] to-[#11070d] border border-rose-400/30 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-300/40 flex items-center justify-center">
            <Crown className="w-4 h-4 text-amber-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Royal Flip</div>
            <div className="text-[10px] text-rose-300/80 uppercase tracking-wider">Red · Black · Joker 22×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setPick('red')}
            className={`h-14 rounded-2xl border font-display text-xs font-black flex flex-col items-center justify-center cursor-pointer transition-all ${
              pick === 'red' ? 'bg-rose-600 border-white text-white scale-[1.03]' : 'bg-rose-950/50 border-rose-400/25 text-rose-200'
            }`}
          >
            <span>RED ♥</span>
            <span className="font-mono-num text-[10px] opacity-85">1.94×</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setPick('black')}
            className={`h-14 rounded-2xl border font-display text-xs font-black flex flex-col items-center justify-center cursor-pointer transition-all ${
              pick === 'black' ? 'bg-slate-200 border-white text-slate-950 scale-[1.03]' : 'bg-slate-900 border-white/20 text-slate-200'
            }`}
          >
            <span>BLACK ♠</span>
            <span className="font-mono-num text-[10px] opacity-85">1.94×</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setPick('joker')}
            className={`h-14 rounded-2xl border font-display text-xs font-black flex flex-col items-center justify-center cursor-pointer transition-all ${
              pick === 'joker' ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-white text-amber-950 scale-[1.03]' : 'bg-amber-950/40 border-amber-400/35 text-amber-200'
            }`}
          >
            <span>JOKER</span>
            <span className="font-mono-num text-[10px] opacity-85">22×</span>
          </button>
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={flipCard}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-rose-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {busy ? 'FLIPPING...' : 'FLIP CARD'}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#47192e_0%,#190b12_65%,#0a0508_100%)] border border-rose-400/25 p-6 min-h-[400px] flex flex-col items-center justify-between gap-6 order-1 lg:order-2">
        <div className="flex items-center gap-1.5 flex-wrap justify-center min-h-[28px]">
          {history.map((h, i) => (
            <span
              key={i}
              className={`w-6 h-6 rounded-full border text-[10px] font-black flex items-center justify-center ${
                h === 'joker'
                  ? 'bg-amber-400 border-white text-amber-950'
                  : h === 'red'
                    ? 'bg-rose-600 border-rose-200 text-white'
                    : 'bg-slate-900 border-slate-400 text-white'
              }`}
            >
              {h === 'joker' ? 'J' : h === 'red' ? '♥' : '♠'}
            </span>
          ))}
        </div>

        {/* 3D Velvet Card */}
        <div style={{ perspective: '1000px' }}>
          <div
            className="relative w-44 h-64 sm:w-52 sm:h-72 transition-transform duration-500"
            style={{
              transformStyle: 'preserve-3d',
              transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            }}
          >
            {/* Ornate Guilloché Card Back */}
            <div
              className="absolute inset-0 rounded-3xl border-2 border-amber-300/70 bg-gradient-to-br from-[#3b152a] via-[#1c0a15] to-[#3b152a] shadow-[0_24px_50px_rgba(0,0,0,0.8)] p-3"
              style={{ backfaceVisibility: 'hidden' }}
            >
              <div
                className="w-full h-full rounded-2xl border border-amber-300/40 flex flex-col items-center justify-center gap-2"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(45deg, rgba(251,191,36,0.08) 0 4px, transparent 4px 12px), repeating-linear-gradient(-45deg, rgba(244,63,94,0.08) 0 4px, transparent 4px 12px)',
                }}
              >
                <div className="w-16 h-16 rounded-full bg-black/50 border border-amber-300/50 flex items-center justify-center shadow-inner">
                  <Crown className="w-8 h-8 text-amber-300" />
                </div>
                <span className="font-display text-[11px] font-black tracking-[0.28em] text-amber-200/85">ROYALE</span>
              </div>
            </div>

            {/* Card Front with Corner Pips */}
            <div
              className={`absolute inset-0 rounded-3xl border-2 p-4 shadow-[0_24px_50px_rgba(0,0,0,0.8)] flex flex-col justify-between ${
                outcome === 'joker'
                  ? 'bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 border-white text-amber-950'
                  : outcome === 'red'
                    ? 'bg-gradient-to-br from-white via-rose-50 to-rose-100 border-rose-400 text-rose-600'
                    : 'bg-gradient-to-br from-white via-slate-50 to-slate-200 border-slate-500 text-slate-900'
              }`}
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            >
              <div className="text-left font-display text-lg font-black leading-none">
                {outcome === 'joker' ? 'J★' : outcome === 'red' ? '♥' : '♠'}
              </div>
              <div className="flex flex-col items-center justify-center gap-2">
                {outcome === 'joker' ? (
                  <>
                    <Sparkles className="w-14 h-14" />
                    <span className="font-display text-2xl font-black tracking-wider">JOKER</span>
                    <span className="font-mono-num text-xs font-black px-2 py-0.5 rounded bg-amber-950/15">22× JACKPOT</span>
                  </>
                ) : (
                  <>
                    <span className="text-7xl leading-none">{outcome === 'red' ? '♥' : '♠'}</span>
                    <span className="font-display text-lg font-black uppercase tracking-widest">{outcome}</span>
                  </>
                )}
              </div>
              <div className="text-right font-display text-lg font-black leading-none rotate-180">
                {outcome === 'joker' ? 'J★' : outcome === 'red' ? '♥' : '♠'}
              </div>
            </div>
          </div>
        </div>

        <div className="min-h-[42px] text-center">
          {last && (
            <div className="animate-pb-pop-in">
              <div className={`font-mono-num text-xl font-black ${last.won ? 'text-emerald-300' : 'text-slate-400'}`}>
                {last.won ? `WIN +${formatEgp(last.payout)} EGP (${last.mult}×)` : 'Wrong Suit — Flip Again'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
