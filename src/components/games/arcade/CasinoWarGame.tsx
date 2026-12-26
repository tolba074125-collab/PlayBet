import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { Card } from '../../../lib/engines';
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

const SUIT_SYM: Record<string, string> = { H: '♥', D: '♦', C: '♣', S: '♠' };

function CrossedBlades({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M5 5L19 19M19 5L5 19" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M18 15L23 20M10 15L5 20" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="14" r="2.2" fill="#fbbf24" />
    </svg>
  );
}

function DuelCard({
  card,
  revealed,
  label,
  winner,
  accent,
}: {
  card: Card | null;
  revealed: boolean;
  label: string;
  winner: boolean;
  accent: string;
}) {
  const red = card ? card.suit === 'H' || card.suit === 'D' : false;
  const suitSym = card ? SUIT_SYM[card.suit] ?? card.suit : '';
  return (
    <div className="text-center space-y-2.5">
      <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">{label}</div>
      <div style={{ perspective: '900px' }}>
        <div
          className="relative w-28 h-40 transition-transform duration-500"
          style={{
            transformStyle: 'preserve-3d',
            transform: revealed && card ? 'rotateY(180deg) scale(1.03)' : 'rotateY(0deg)',
          }}
        >
          {/* Card Back */}
          <div
            style={{ backfaceVisibility: 'hidden' }}
            className={`absolute inset-0 rounded-2xl border-2 p-2 bg-gradient-to-br from-[#0e2a23] via-[#071512] to-[#0e2a23] shadow-2xl ${accent}`}
          >
            <div
              className="w-full h-full rounded-xl border border-emerald-400/30 flex items-center justify-center"
              style={{
                backgroundImage: 'repeating-linear-gradient(45deg, rgba(16,185,129,0.08) 0 4px, transparent 4px 10px)',
              }}
            >
              <div className="w-11 h-11 rounded-full bg-black/50 border border-amber-400/35 flex items-center justify-center">
                <CrossedBlades size={22} />
              </div>
            </div>
          </div>

          {/* Card Front */}
          <div
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            className={`absolute inset-0 rounded-2xl border-2 bg-white p-2.5 shadow-2xl flex flex-col justify-between ${
              winner ? 'border-amber-300 ring-2 ring-amber-300/60 shadow-[0_0_28px_rgba(251,191,36,0.55)]' : 'border-slate-300'
            } ${red ? 'text-rose-600' : 'text-slate-900'}`}
          >
            {card && (
              <>
                <div className="text-left leading-none">
                  <div className="font-display text-lg font-black">{card.rank}</div>
                  <div className="text-sm">{suitSym}</div>
                </div>
                <div className="text-center text-4xl leading-none">{suitSym}</div>
                <div className="text-right leading-none rotate-180">
                  <div className="font-display text-lg font-black">{card.rank}</div>
                  <div className="text-sm">{suitSym}</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CasinoWarGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [betTie, setBetTie] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [showDealer, setShowDealer] = useState(false);
  const [showOutcome, setShowOutcome] = useState(false);
  const [res, setRes] = useState<{
    playerCard: Card;
    dealerCard: Card;
    winner: 'player' | 'dealer' | 'tie';
    payout: number;
    multiplier: number;
  } | null>(null);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  async function deal() {
    if (!user) return onNeedAuth();
    if (busy) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setBusy(true);
    setError('');
    setShowPlayer(false);
    setShowDealer(false);
    setShowOutcome(false);
    sfx.whoosh();

    try {
      const out = await apiRequest<{
        playerCard: Card;
        dealerCard: Card;
        winner: 'player' | 'dealer' | 'tie';
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/war/deal', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, betTie }),
      });

      setRes({ ...out, payout: out.payoutAmount });

      const t1 = window.setTimeout(() => {
        setShowPlayer(true);
        sfx.click();
      }, 120);

      const t2 = window.setTimeout(() => {
        setShowDealer(true);
        sfx.click();
      }, 420);

      const t3 = window.setTimeout(() => {
        setShowOutcome(true);
        if (out.multiplier > 1) sfx.win();
        else if (out.multiplier === 0) sfx.loss();
        onBalanceUpdate(out.user, out.fairness);
        onOpenFairness(out.fairness);
        setBusy(false);
      }, 760);

      timersRef.current.push(t1, t2, t3);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="grid grid-cols-2 gap-1.5 pb-control-well p-1 rounded-2xl">
          <button
            type="button"
            disabled={busy}
            onClick={() => setBetTie(false)}
            className={`h-10 rounded-xl text-xs font-black cursor-pointer ${!betTie ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50' : 'text-slate-400 border border-transparent'}`}
          >
            High Card (2×)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setBetTie(true)}
            className={`h-10 rounded-xl text-xs font-black cursor-pointer ${betTie ? 'bg-amber-400/20 text-amber-200 border border-amber-300/50' : 'text-slate-400 border border-transparent'}`}
          >
            War Tie (10×)
          </button>
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={deal} disabled={busy} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">
          {busy ? 'DRAWING CARDS...' : 'Draw for War'}
        </button>
      </div>

      <div className="lg:col-span-8 pb-felt-table rounded-3xl p-6 min-h-[340px] flex flex-col items-center justify-center gap-6 order-1 lg:order-2">
        <div className="flex items-center gap-6 sm:gap-12">
          <DuelCard
            card={res?.playerCard ?? null}
            revealed={showPlayer}
            label="Player"
            winner={showOutcome && res?.winner === 'player'}
            accent="border-emerald-400/40"
          />
          <div className={`w-12 h-12 rounded-2xl border border-amber-400/35 bg-black/45 flex items-center justify-center transition-transform ${busy ? 'scale-120 border-amber-300' : ''}`}>
            <CrossedBlades size={24} />
          </div>
          <DuelCard
            card={res?.dealerCard ?? null}
            revealed={showDealer}
            label="Dealer"
            winner={showOutcome && res?.winner === 'dealer'}
            accent="border-rose-400/40"
          />
        </div>
        <div className="h-8 flex items-center justify-center">
          {showOutcome && res && (
            <div className={`font-display text-xl font-black animate-pb-pop-in ${res.multiplier > 1 ? 'text-emerald-300' : res.multiplier === 1 ? 'text-amber-300' : 'text-rose-400'}`}>
              {res.multiplier > 1 ? `WON ${res.multiplier}× · +${formatEgp(res.payout)} EGP` : res.multiplier === 1 ? 'WAR TIE · Refunded' : `${res.winner.toUpperCase()} WINS`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
