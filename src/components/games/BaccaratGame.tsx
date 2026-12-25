import { useState } from 'react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

interface BaccaratProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SUIT_META: Record<Card['suit'], { sym: string; color: string }> = {
  S: { sym: '♠', color: 'text-slate-900' },
  C: { sym: '♣', color: 'text-slate-900' },
  H: { sym: '♥', color: 'text-red-600' },
  D: { sym: '♦', color: 'text-red-600' },
};

function BaccCard({ card, delay }: { card: Card; delay: number }) {
  const s = SUIT_META[card.suit];
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-gradient-to-br from-white to-slate-200 border-2 border-slate-300 shadow-xl p-2 flex flex-col justify-between animate-pb-card-in"
    >
      <div className={`text-xs font-black leading-none ${s.color}`}>
        {card.rank} {s.sym}
      </div>
      <div className={`text-center text-2xl sm:text-3xl leading-none ${s.color}`}>{s.sym}</div>
      <div className={`text-xs font-black leading-none rotate-180 ${s.color}`}>
        {card.rank} {s.sym}
      </div>
    </div>
  );
}

export function BaccaratGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: BaccaratProps) {
  const [betAmount, setBetAmount] = useState(50);
  const [side, setSide] = useState<'player' | 'banker' | 'tie'>('player');
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [bankerHand, setBankerHand] = useState<Card[]>([]);
  const [playerTotal, setPlayerTotal] = useState<number | null>(null);
  const [bankerTotal, setBankerTotal] = useState<number | null>(null);
  const [winner, setWinner] = useState<'player' | 'banker' | 'tie' | null>(null);
  const [natural, setNatural] = useState(false);
  const [payout, setPayout] = useState<number>(0);
  const [road, setRoad] = useState<Array<'player' | 'banker' | 'tie'>>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  async function dealHand() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    setWinner(null);
    setNatural(false);
    setPlayerHand([]);
    setBankerHand([]);
    setPlayerTotal(null);
    setBankerTotal(null);

    try {
      const res = await apiRequest<{
        playerHand: Card[];
        bankerHand: Card[];
        playerTotal: number;
        bankerTotal: number;
        winner: 'player' | 'banker' | 'tie';
        natural: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/baccarat/deal', {
        method: 'POST',
        body: JSON.stringify({ betAmount, side }),
      });

      setPlayerHand(res.playerHand);
      setBankerHand(res.bankerHand);
      sfx.click();

      window.setTimeout(() => {
        setPlayerTotal(res.playerTotal);
        setBankerTotal(res.bankerTotal);
        setWinner(res.winner);
        setNatural(res.natural);
        setPayout(res.payoutAmount);
        setRoad((prev) => [...prev.slice(-17), res.winner]);
        setLastFairness(res.fairness);
        onBalanceUpdate(res.user, res.fairness);
        if (res.payoutAmount > betAmount) sfx.win();
        else if (res.payoutAmount === 0) sfx.loss();
        setBusy(false);
      }, 650);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Deal failed.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Green Felt Table */}
      <div className="rounded-3xl bg-gradient-to-b from-[#0b422e] via-[#0e4e36] to-[#082c1f] border-[3px] border-amber-500/40 p-5 sm:p-7 space-y-6 shadow-2xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Player Side */}
          <div
            className={`rounded-2xl p-4 border-2 transition-all text-center space-y-3 ${
              winner === 'player'
                ? 'bg-sky-500/15 border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.4)]'
                : 'bg-black/20 border-white/10'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <span className="font-display text-sm font-black tracking-widest text-sky-300">PLAYER</span>
              {playerTotal !== null && (
                <span className="font-mono-num text-sm font-black px-2 py-0.5 rounded bg-sky-500/30 text-white">
                  {playerTotal}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 min-h-[112px]">
              {playerHand.length === 0 ? (
                <div className="w-16 h-24 rounded-xl border-2 border-dashed border-white/20" />
              ) : (
                playerHand.map((c, i) => <BaccCard key={`${i}-${c.rank}-${c.suit}`} card={c} delay={i * 110} />)
              )}
            </div>
          </div>

          {/* Banker Side */}
          <div
            className={`rounded-2xl p-4 border-2 transition-all text-center space-y-3 ${
              winner === 'banker'
                ? 'bg-rose-500/15 border-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.4)]'
                : 'bg-black/20 border-white/10'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <span className="font-display text-sm font-black tracking-widest text-rose-300">BANKER</span>
              {bankerTotal !== null && (
                <span className="font-mono-num text-sm font-black px-2 py-0.5 rounded bg-rose-500/30 text-white">
                  {bankerTotal}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 min-h-[112px]">
              {bankerHand.length === 0 ? (
                <div className="w-16 h-24 rounded-xl border-2 border-dashed border-white/20" />
              ) : (
                bankerHand.map((c, i) => <BaccCard key={`${i}-${c.rank}-${c.suit}`} card={c} delay={i * 110 + 80} />)
              )}
            </div>
          </div>
        </div>

        {/* Result Banner */}
        <div className="text-center min-h-[28px]">
          {winner && (
            <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-black/50 border border-amber-300/60 text-sm font-display font-black text-amber-200 animate-bh-pop">
              <span>{natural ? 'NATURAL! ' : ''}{winner.toUpperCase()} {winner === 'tie' ? '' : 'WINS'}</span>
              {payout > 0 && <span className="text-emerald-300">· +{formatEgp(payout)} EGP</span>}
            </div>
          )}
        </div>

        {/* Betting Zones */}
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: 'player', label: 'PLAYER', sub: 'Pays 1:1', cls: 'border-sky-400 bg-sky-500/20 text-sky-200' },
              { id: 'tie', label: 'TIE', sub: 'Pays 8:1', cls: 'border-emerald-400 bg-emerald-500/20 text-emerald-200' },
              { id: 'banker', label: 'BANKER', sub: 'Pays 0.95:1', cls: 'border-rose-400 bg-rose-500/20 text-rose-200' },
            ] as const
          ).map((z) => (
            <button
              key={z.id}
              type="button"
              disabled={busy}
              onClick={() => { setSide(z.id); sfx.click(); }}
              className={`rounded-2xl border-2 py-3 px-2 text-center transition-all cursor-pointer ${
                side === z.id ? `${z.cls} scale-[1.03]` : 'border-white/15 bg-black/25 text-slate-300 hover:border-white/35'
              }`}
            >
              <div className="font-display text-sm sm:text-base font-black">{z.label}</div>
              <div className="text-[10px] font-semibold opacity-80">{z.sub}</div>
            </button>
          ))}
        </div>

        {/* Bead Road History */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {road.length === 0 ? (
              <span className="text-[11px] text-emerald-200/50">Bead Road will appear here</span>
            ) : (
              road.map((w, i) => (
                <span
                  key={i}
                  className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] font-black text-white shadow ${
                    w === 'player' ? 'bg-sky-500' : w === 'banker' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                >
                  {w === 'player' ? 'P' : w === 'banker' ? 'B' : 'T'}
                </span>
              ))
            )}
          </div>
          {lastFairness && (
            <button
              type="button"
              onClick={() => onOpenFairness(lastFairness)}
              className="text-[11px] font-semibold text-amber-200 hover:underline shrink-0 cursor-pointer"
            >
              Verify Hash
            </button>
          )}
        </div>
      </div>

      {/* Bet Controls */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={5}
            max={10000}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-28 h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white"
          />
          {[25, 50, 100, 250].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setBetAmount(v)}
              className="h-10 px-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs font-mono-num font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              {v}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={dealHand}
          className="h-12 px-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#052218] font-display font-black text-sm cursor-pointer"
        >
          {busy ? (lang === 'ar' ? 'جاري التوزيع...' : 'DEALING...') : lang === 'ar' ? 'وزّع الأوراق' : 'DEAL HAND'}
        </button>
      </div>
      {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
    </div>
  );
}
