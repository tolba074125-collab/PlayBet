import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

interface BlackjackGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

function suitGlyph(s: Card['suit']) {
  if (s === 'H') return { glyph: '♥', red: true };
  if (s === 'D') return { glyph: '♦', red: true };
  if (s === 'C') return { glyph: '♣', red: false };
  return { glyph: '♠', red: false };
}

function PlayingCard({ card, hidden }: { card?: Card; hidden?: boolean }) {
  if (hidden || !card) {
    return (
      <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-gradient-to-br from-[#1E2B37] to-[#0F1923] border-2 border-[#3B5166] flex items-center justify-center shadow-lg">
        <div className="w-10 h-16 rounded-lg border border-emerald-500/30 bg-emerald-500/5" />
      </div>
    );
  }
  const { glyph, red } = suitGlyph(card.suit);
  return (
    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-white border border-slate-200 p-2 flex flex-col justify-between shadow-xl animate-pb-fade-up">
      <div className={`text-sm font-bold leading-none ${red ? 'text-red-600' : 'text-slate-900'}`}>
        {card.rank}
        <span className="ms-0.5">{glyph}</span>
      </div>
      <div className={`text-2xl text-center leading-none ${red ? 'text-red-600' : 'text-slate-900'}`}>
        {glyph}
      </div>
      <div className={`text-xs font-bold leading-none text-end ${red ? 'text-red-600' : 'text-slate-900'}`}>
        {card.rank}
      </div>
    </div>
  );
}

export function BlackjackGame({
  lang,
  user,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: BlackjackGameProps) {
  const [betAmount, setBetAmount] = useState('50');
  const [handId, setHandId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'active' | 'done'>('idle');
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [playerTotal, setPlayerTotal] = useState(0);
  const [dealerTotal, setDealerTotal] = useState(0);
  const [canDouble, setCanDouble] = useState(false);
  const [outcomeLabel, setOutcomeLabel] = useState('');
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function applyState(res: {
    handId?: string;
    status: 'active' | 'done';
    playerHand: Card[];
    dealerHand: Card[];
    playerTotal: number;
    dealerTotal?: number;
    dealerUpTotal?: number;
    canDouble?: boolean;
    outcome?: string;
    label?: string;
    payoutAmount?: number;
    fairness?: FairnessLog;
    user?: PublicUser;
  }) {
    setPlayerHand(res.playerHand);
    setDealerHand(res.dealerHand);
    setPlayerTotal(res.playerTotal);
    setDealerTotal(res.dealerTotal ?? res.dealerUpTotal ?? 0);
    setCanDouble(Boolean(res.canDouble));
    if (res.status === 'active') {
      setHandId(res.handId ?? handId);
      setPhase('active');
      setOutcomeLabel('');
      setPayout(0);
    } else {
      setPhase('done');
      setHandId(null);
      setOutcomeLabel(res.label ?? '');
      setPayout(res.payoutAmount ?? 0);
      if (res.outcome === 'player_win' || res.outcome === 'blackjack') sfx.win();
      else if (res.outcome === 'push') sfx.click();
      else sfx.loss();
    }
    if (res.user) onBalanceUpdate(res.user, res.fairness);
  }

  async function deal() {
    if (!user) return onNeedAuth();
    setError('');
    setBusy(true);
    sfx.click();
    try {
      const res = await apiRequest<Parameters<typeof applyState>[0]>('/api/games/blackjack/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: Number(betAmount) }),
      });
      applyState(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to deal hand.');
    } finally {
      setBusy(false);
    }
  }

  async function action(kind: 'hit' | 'stand' | 'double') {
    if (!handId || busy) return;
    setError('');
    setBusy(true);
    sfx.click();
    try {
      const res = await apiRequest<Parameters<typeof applyState>[0]>(`/api/games/blackjack/${kind}`, {
        method: 'POST',
        body: JSON.stringify({ handId }),
      });
      applyState(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">
          Blackjack pays 3:2 · Dealer stands on 17
        </span>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="text-slate-400 hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Fairness
        </button>
      </div>

      {/* Felt Table */}
      <div className="rounded-2xl bg-gradient-to-b from-[#113328] to-[#0F1923] border border-emerald-500/25 p-5 sm:p-8 space-y-8 min-h-[340px] flex flex-col justify-between">
        {/* Dealer Zone */}
        <div className="text-center space-y-2.5">
          <div className="text-xs font-semibold text-emerald-200/80">
            Dealer {dealerHand.length > 0 ? `(${dealerTotal}${phase === 'active' ? '+' : ''})` : ''}
          </div>
          <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
            {dealerHand.length > 0 ? (
              <>
                {dealerHand.map((c, i) => (
                  <PlayingCard key={`d-${i}`} card={c} />
                ))}
                {phase === 'active' && dealerHand.length === 1 && <PlayingCard hidden />}
              </>
            ) : (
              <div className="text-xs text-emerald-200/45">Place a bet and press Deal</div>
            )}
          </div>
        </div>

        {/* Center Result Banner */}
        {outcomeLabel && (
          <div className="text-center">
            <span className={`font-display text-xl font-bold ${payout > 0 ? 'text-emerald-400' : 'text-red-300'}`}>
              {outcomeLabel}
              {payout > 0 ? ` · +${formatEgp(payout)} EGP` : ''}
            </span>
          </div>
        )}

        {/* Player Zone */}
        <div className="text-center space-y-2.5">
          <div className="flex items-center justify-center gap-2.5 min-h-[112px]">
            {playerHand.map((c, i) => (
              <PlayingCard key={`p-${i}`} card={c} />
            ))}
          </div>
          <div className="text-xs font-semibold text-white">
            Your Hand {playerHand.length > 0 ? `(${playerTotal})` : ''}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {phase === 'active' ? (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => action('hit')}
              className="h-12 rounded-xl font-bold text-sm text-[#052218] cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--pb-accent)' }}
            >
              Hit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => action('stand')}
              className="h-12 rounded-xl font-bold text-sm bg-amber-400 text-[#052218] cursor-pointer disabled:opacity-50"
            >
              Stand
            </button>
            <button
              type="button"
              disabled={busy || !canDouble}
              onClick={() => action('double')}
              className="h-12 rounded-xl font-bold text-sm bg-[#0F1923] border border-[#3B5166] text-white cursor-pointer disabled:opacity-40"
            >
              Double
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="number"
              min={10}
              max={10000}
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              className="flex-1 h-12 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={deal}
              className="sm:w-52 h-12 rounded-xl font-bold text-sm text-[#052218] cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--pb-accent)' }}
            >
              {busy ? 'Dealing...' : lang === 'ar' ? 'توزيع الورق' : 'Deal Hand'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
