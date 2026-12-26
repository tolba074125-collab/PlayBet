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

function FlipPokerCard({ card, revealed, glow }: { card: Card | null; revealed: boolean; glow?: boolean }) {
  const red = card ? card.suit === 'H' || card.suit === 'D' : false;
  const suitSym = card ? SUIT_SYM[card.suit] ?? card.suit : '';
  return (
    <div style={{ perspective: '900px' }}>
      <div
        className="relative w-20 h-28 sm:w-24 sm:h-34 transition-transform duration-400"
        style={{
          transformStyle: 'preserve-3d',
          transform: revealed && card ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
      >
        <div
          style={{ backfaceVisibility: 'hidden' }}
          className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#0f2f26] via-[#061511] to-[#0f2f26] border-2 border-emerald-500/40 p-1.5 shadow-xl"
        >
          <div
            className="w-full h-full rounded-xl border border-emerald-400/25 flex items-center justify-center"
            style={{
              backgroundImage: 'repeating-linear-gradient(45deg, rgba(16,185,129,0.08) 0 4px, transparent 4px 10px)',
            }}
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-amber-300/75" fill="none" aria-hidden="true">
              <polygon points="12,3 20,12 12,21 4,12" stroke="currentColor" strokeWidth="1.6" fill="rgba(16,185,129,0.18)" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            </svg>
          </div>
        </div>
        <div
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          className={`absolute inset-0 rounded-2xl bg-white border-2 p-2 shadow-2xl flex flex-col justify-between ${
            glow ? 'border-amber-300 ring-2 ring-amber-300/50 shadow-[0_0_24px_rgba(251,191,36,0.55)]' : 'border-slate-300'
          } ${red ? 'text-rose-600' : 'text-slate-900'}`}
        >
          {card && (
            <>
              <div className="text-left leading-none">
                <div className="font-display text-sm sm:text-base font-black">{card.rank}</div>
                <div className="text-xs">{suitSym}</div>
              </div>
              <div className="text-center text-2xl sm:text-3xl leading-none">{suitSym}</div>
              <div className="text-right leading-none rotate-180">
                <div className="font-display text-sm sm:text-base font-black">{card.rank}</div>
                <div className="text-xs">{suitSym}</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ThreeCardPokerGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [busy, setBusy] = useState(false);
  const [revealCount, setRevealCount] = useState(0); // 1..3 player, 4..6 dealer, 7 outcome
  const [res, setRes] = useState<{
    playerCards: Card[];
    dealerCards: Card[];
    playerHand: string;
    dealerHand: string;
    outcome: 'win' | 'lose' | 'push';
    multiplier: number;
    payout: number;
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
    setRevealCount(0);
    sfx.whoosh();

    try {
      const out = await apiRequest<{
        playerCards: Card[];
        dealerCards: Card[];
        playerHand: string;
        dealerHand: string;
        outcome: 'win' | 'lose' | 'push';
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/threecard/deal', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });

      setRes({ ...out, payout: out.payoutAmount });

      // Sequential 6-card deal & flip cadence
      for (let step = 1; step <= 6; step++) {
        const t = window.setTimeout(() => {
          setRevealCount(step);
          sfx.click();
        }, step * 140);
        timersRef.current.push(t);
      }

      const tDone = window.setTimeout(() => {
        setRevealCount(7);
        if (out.outcome === 'win') sfx.win();
        else if (out.outcome === 'lose') sfx.loss();
        onBalanceUpdate(out.user, out.fairness);
        onOpenFairness(out.fairness);
        setBusy(false);
      }, 6 * 140 + 240);
      timersRef.current.push(tDone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={deal} disabled={busy} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">
          {busy ? 'DEALING HAND...' : 'Deal 3-Card Hand'}
        </button>
        <div className="space-y-1 text-[11px] font-mono-num text-slate-300 border-t border-white/[0.06] pt-3">
          {[['Mini Royal', '40×'], ['Straight Flush', '30×'], ['Three of a Kind', '20×'], ['Straight', '6×'], ['Flush', '4×'], ['Pair / Win', '2×']].map(([l, m]) => (
            <div key={l} className="flex justify-between"><span>{l}</span><span className="text-amber-300 font-bold">{m}</span></div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 pb-felt-table rounded-3xl p-6 min-h-[360px] flex flex-col items-center justify-center gap-6 order-1 lg:order-2">
        <div className="text-center space-y-2">
          <div className="text-xs font-bold text-slate-300 uppercase">Dealer {revealCount >= 6 && res ? `· ${res.dealerHand}` : ''}</div>
          <div className="flex items-center gap-2.5 justify-center">
            {[0, 1, 2].map((i) => (
              <FlipPokerCard key={i} card={res?.dealerCards[i] ?? null} revealed={revealCount >= 4 + i} glow={revealCount >= 7 && res?.outcome === 'lose'} />
            ))}
          </div>
        </div>
        <div className="h-8 flex items-center justify-center">
          {revealCount >= 7 && res && (
            <div className={`font-display text-xl font-black animate-pb-pop-in ${res.outcome === 'win' ? 'text-emerald-300' : res.outcome === 'push' ? 'text-amber-300' : 'text-rose-400'}`}>
              {res.outcome === 'win' ? `WIN ${res.multiplier}× · +${formatEgp(res.payout)} EGP` : res.outcome === 'push' ? 'PUSH · Refunded' : 'DEALER WINS'}
            </div>
          )}
        </div>
        <div className="text-center space-y-2">
          <div className="flex items-center gap-2.5 justify-center">
            {[0, 1, 2].map((i) => (
              <FlipPokerCard key={i} card={res?.playerCards[i] ?? null} revealed={revealCount >= 1 + i} glow={revealCount >= 7 && res?.outcome === 'win'} />
            ))}
          </div>
          <div className="text-xs font-bold text-emerald-300 uppercase">Player {revealCount >= 3 && res ? `· ${res.playerHand}` : ''}</div>
        </div>
      </div>
    </div>
  );
}
