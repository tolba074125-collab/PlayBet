import { useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

interface Card {
  rank: string;
  suit: 'S' | 'H' | 'D' | 'C';
  value: number;
}

interface BaccaratProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SUIT_META: Record<Card['suit'], { sym: string; color: string }> = {
  S: { sym: '♠', color: 'text-slate-900' },
  C: { sym: '♣', color: 'text-slate-900' },
  H: { sym: '♥', color: 'text-rose-600' },
  D: { sym: '♦', color: 'text-rose-600' },
};

function BaccCard({ card, delay }: { card: Card; delay: number }) {
  const s = SUIT_META[card.suit];
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="w-16 h-24 sm:w-20 sm:h-28 rounded-2xl pb-card-face p-2 flex flex-col justify-between animate-pb-card-in relative overflow-hidden shrink-0"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.55) 0%, transparent 45%)' }}
      />
      <div className={`relative text-xs sm:text-sm font-black leading-none ${s.color}`}>
        {card.rank}
        <span className="ms-0.5 text-[11px]">{s.sym}</span>
      </div>
      <div className={`relative text-center text-2xl sm:text-3xl leading-none ${s.color}`}>{s.sym}</div>
      <div className={`relative text-xs sm:text-sm font-black leading-none rotate-180 ${s.color}`}>
        {card.rank}
      </div>
    </div>
  );
}

export function BaccaratGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: BaccaratProps) {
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

  const pWins = road.filter((r) => r === 'player').length;
  const bWins = road.filter((r) => r === 'banker').length;
  const tWins = road.filter((r) => r === 'tie').length;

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
      {/* VIP Macau Velvet Studio Table */}
      <div className="rounded-3xl pb-felt-table p-5 sm:p-7 space-y-6 overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          {/* Sapphire Player Pedestal */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border transition-all text-center space-y-3 ${
              winner === 'player'
                ? 'bg-sky-500/18 border-sky-300/80 shadow-[0_0_32px_-6px_rgba(56,189,248,0.55)]'
                : 'bg-black/28 border-sky-400/20'
            }`}
          >
            <div className="flex items-center justify-center gap-2.5">
              <span className="font-display text-sm font-black tracking-[0.18em] text-sky-300">
                {lang === 'ar' ? 'اللاعب' : 'PLAYER'}
              </span>
              {playerTotal !== null && (
                <span className="font-mono-num text-sm font-black px-2.5 py-0.5 rounded-lg bg-sky-500/30 border border-sky-300/40 text-white">
                  {playerTotal}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 min-h-[112px]">
              {playerHand.length === 0 ? (
                <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-2xl border border-dashed border-sky-200/25 flex items-center justify-center text-[10px] font-bold text-sky-200/35">
                  P
                </div>
              ) : (
                playerHand.map((c, i) => <BaccCard key={`${i}-${c.rank}-${c.suit}`} card={c} delay={i * 110} />)
              )}
            </div>
          </div>

          {/* Ruby Banker Pedestal */}
          <div
            className={`rounded-2xl p-4 sm:p-5 border transition-all text-center space-y-3 ${
              winner === 'banker'
                ? 'bg-rose-500/18 border-rose-300/80 shadow-[0_0_32px_-6px_rgba(244,63,94,0.55)]'
                : 'bg-black/28 border-rose-400/20'
            }`}
          >
            <div className="flex items-center justify-center gap-2.5">
              <span className="font-display text-sm font-black tracking-[0.18em] text-rose-300">
                {lang === 'ar' ? 'المصرف' : 'BANKER'}
              </span>
              {bankerTotal !== null && (
                <span className="font-mono-num text-sm font-black px-2.5 py-0.5 rounded-lg bg-rose-500/30 border border-rose-300/40 text-white">
                  {bankerTotal}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center gap-2 min-h-[112px]">
              {bankerHand.length === 0 ? (
                <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-2xl border border-dashed border-rose-200/25 flex items-center justify-center text-[10px] font-bold text-rose-200/35">
                  B
                </div>
              ) : (
                bankerHand.map((c, i) => <BaccCard key={`${i}-${c.rank}-${c.suit}`} card={c} delay={i * 110 + 80} />)
              )}
            </div>
          </div>
        </div>

        {/* Center Winner Announcement */}
        <div className="text-center min-h-[38px] flex items-center justify-center">
          {winner && (
            <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-2xl bg-black/55 border border-amber-300/55 text-sm font-display font-black text-amber-200 animate-bh-pop shadow-[0_0_24px_-6px_rgba(245,158,11,0.5)]">
              {natural && <Sparkles className="w-4 h-4 text-amber-300" />}
              <span>
                {natural ? 'NATURAL · ' : ''}
                {winner.toUpperCase()} {winner === 'tie' ? '' : 'WINS'}
              </span>
              {payout > 0 && <span className="text-emerald-300 font-mono-num">· +{formatEgp(payout)} EGP</span>}
            </div>
          )}
        </div>

        {/* Tactile Betting Zones */}
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'player',
                label: lang === 'ar' ? 'اللاعب' : 'PLAYER',
                sub: '1 : 1',
                activeCls: 'border-sky-300 bg-sky-500/25 text-white shadow-[0_0_20px_-6px_rgba(56,189,248,0.6)]',
              },
              {
                id: 'tie',
                label: lang === 'ar' ? 'تعادل' : 'TIE',
                sub: '8 : 1',
                activeCls: 'border-emerald-300 bg-emerald-500/25 text-white shadow-[0_0_20px_-6px_rgba(16,185,129,0.6)]',
              },
              {
                id: 'banker',
                label: lang === 'ar' ? 'المصرف' : 'BANKER',
                sub: '0.95 : 1',
                activeCls: 'border-rose-300 bg-rose-500/25 text-white shadow-[0_0_20px_-6px_rgba(244,63,94,0.6)]',
              },
            ] as const
          ).map((z) => {
            const active = side === z.id;
            return (
              <button
                key={z.id}
                type="button"
                disabled={busy}
                onClick={() => { setSide(z.id); sfx.click(); }}
                className={`rounded-2xl border py-3.5 px-2 text-center transition-all cursor-pointer active:scale-[0.98] ${
                  active ? z.activeCls : 'border-white/12 bg-black/30 text-slate-300 hover:border-white/30'
                }`}
              >
                <div className="font-display text-sm sm:text-base font-black tracking-wide">{z.label}</div>
                <div className="font-mono-num text-[11px] font-semibold opacity-80 mt-0.5">{z.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Ceramic Bead Road + Session Tally */}
        <div className="rounded-2xl bg-black/30 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
            {road.length === 0 ? (
              <span className="text-[11px] text-emerald-100/45">
                {lang === 'ar' ? 'سجل الجولات سيظهر هنا' : 'Bead road updates after each deal'}
              </span>
            ) : (
              road.map((w, i) => (
                <span
                  key={i}
                  className={`w-6 h-6 shrink-0 pb-ball-3d flex items-center justify-center text-[10px] font-black text-white ${
                    w === 'player' ? 'bg-sky-500' : w === 'banker' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                >
                  {w === 'player' ? 'P' : w === 'banker' ? 'B' : 'T'}
                </span>
              ))
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono-num font-bold shrink-0">
            <span className="text-sky-300">P {pWins}</span>
            <span className="text-rose-300">B {bWins}</span>
            <span className="text-emerald-300">T {tWins}</span>
            {lastFairness && (
              <button
                type="button"
                onClick={() => onOpenFairness(lastFairness)}
                className="text-amber-200 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تحقق' : 'Verify'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="rounded-3xl pb-glass-panel p-5 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
        <GameBetBar
          lang={lang}
          user={user}
          betAmount={betAmount}
          minBet={5}
          maxBet={10000}
          disabled={busy}
          onChangeBet={setBetAmount}
          onOpenDeposit={onOpenDeposit}
          presets={[25, 50, 100, 250]}
        />
        <button
          type="button"
          disabled={busy}
          onClick={dealHand}
          className="h-13 px-9 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-45"
        >
          {busy ? (lang === 'ar' ? 'جاري التوزيع...' : 'DEALING...') : lang === 'ar' ? 'وزّع الأوراق' : 'DEAL HAND'}
        </button>
      </div>
      {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
    </div>
  );
}
