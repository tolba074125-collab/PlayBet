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
const SUIT_CLS = (s: string) => (s === 'H' || s === 'D' ? 'text-rose-600' : 'text-slate-900');

function DragonCrest() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 17C5 11.5 9 6 15.5 5L19 7.5L16.5 10.5C18.5 12 19 14.5 17.5 17C16 19.5 12.5 20 9.5 18.5" stroke="#fb7185" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 12.5C13.5 11 15 11 16 12.5" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="14.2" cy="8.2" r="1.1" fill="#fbbf24" />
    </svg>
  );
}

function TigerCrest() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 8L9.5 5.5L12 7L14.5 5.5L18 8V14.5C18 17.5 15.3 19.5 12 19.5C8.7 19.5 6 17.5 6 14.5V8Z" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 12H10.5M13.5 12H15M10.5 15.5L12 16.5L13.5 15.5" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FaceCard({
  card,
  revealed,
  side,
  highlight,
}: {
  card: Card | null;
  revealed: boolean;
  side: 'dragon' | 'tiger';
  highlight: boolean;
}) {
  const isDragon = side === 'dragon';
  const suitSym = card ? SUIT_SYM[card.suit] ?? card.suit : '';
  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-200">
        {isDragon ? <DragonCrest /> : <TigerCrest />}
        <span>{isDragon ? 'Dragon' : 'Tiger'}</span>
      </div>
      <div style={{ perspective: '900px' }}>
        <div
          className="relative w-28 h-40 transition-transform duration-500"
          style={{
            transformStyle: 'preserve-3d',
            transform: revealed && card ? 'rotateY(180deg) scale(1.04)' : 'rotateY(0deg)',
          }}
        >
          <div
            style={{ backfaceVisibility: 'hidden' }}
            className={`absolute inset-0 rounded-2xl border-2 p-2 shadow-2xl ${
              isDragon
                ? 'bg-gradient-to-br from-[#340d18] via-[#13070c] to-[#260912] border-rose-500/45'
                : 'bg-gradient-to-br from-[#332109] via-[#140e05] to-[#291a06] border-amber-400/45'
            }`}
          >
            <div
              className={`w-full h-full rounded-xl border flex items-center justify-center ${
                isDragon ? 'border-rose-400/30' : 'border-amber-300/30'
              }`}
              style={{
                backgroundImage: isDragon
                  ? 'repeating-linear-gradient(45deg, rgba(244,63,94,0.08) 0 4px, transparent 4px 10px)'
                  : 'repeating-linear-gradient(45deg, rgba(251,191,36,0.08) 0 4px, transparent 4px 10px)',
              }}
            >
              <div className="w-11 h-11 rounded-full bg-black/50 border border-white/15 flex items-center justify-center">
                {isDragon ? <DragonCrest /> : <TigerCrest />}
              </div>
            </div>
          </div>

          <div
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            className={`absolute inset-0 rounded-2xl border-2 bg-white p-2.5 flex flex-col justify-between shadow-2xl ${
              highlight ? 'border-amber-300 ring-2 ring-amber-300/60 shadow-[0_0_28px_rgba(251,191,36,0.65)]' : 'border-slate-300'
            }`}
          >
            {card && (
              <>
                <div className={`text-left leading-none ${SUIT_CLS(card.suit)}`}>
                  <div className="font-display text-lg font-black">{card.rank}</div>
                  <div className="text-sm">{suitSym}</div>
                </div>
                <div className={`text-center text-4xl leading-none ${SUIT_CLS(card.suit)}`}>
                  {suitSym}
                </div>
                <div className={`text-right leading-none rotate-180 ${SUIT_CLS(card.suit)}`}>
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

export function DragonTigerGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [side, setSide] = useState<'dragon' | 'tiger' | 'tie'>('dragon');
  const [busy, setBusy] = useState(false);
  const [showDragon, setShowDragon] = useState(false);
  const [showTiger, setShowTiger] = useState(false);
  const [showOutcome, setShowOutcome] = useState(false);
  const [res, setRes] = useState<{ dragon: Card; tiger: Card; winner: 'dragon' | 'tiger' | 'tie'; payout: number; won: boolean } | null>(null);
  const [road, setRoad] = useState<Array<'dragon' | 'tiger' | 'tie'>>([]);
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
    setShowDragon(false);
    setShowTiger(false);
    setShowOutcome(false);
    sfx.whoosh();

    try {
      const out = await apiRequest<{
        dragon: Card;
        tiger: Card;
        winner: 'dragon' | 'tiger' | 'tie';
        payoutAmount: number;
        won: boolean;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/dragontiger/deal', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, side }),
      });

      setRes({ dragon: out.dragon, tiger: out.tiger, winner: out.winner, payout: out.payoutAmount, won: out.won });

      const t1 = window.setTimeout(() => { setShowDragon(true); sfx.click(); }, 120);
      const t2 = window.setTimeout(() => { setShowTiger(true); sfx.click(); }, 440);
      const t3 = window.setTimeout(() => {
        setShowOutcome(true);
        setRoad((prev) => [out.winner, ...prev].slice(0, 12));
        if (out.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(out.user, out.fairness);
        onOpenFairness(out.fairness);
        setBusy(false);
      }, 780);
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
        <div className="grid grid-cols-3 gap-1.5">
          {([
            { id: 'dragon', label: 'Dragon', mult: '1.96×', cls: 'bg-rose-500/20 border-rose-400/50 text-rose-200' },
            { id: 'tie', label: 'Tie', mult: '11×', cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' },
            { id: 'tiger', label: 'Tiger', mult: '1.96×', cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200' },
          ] as const).map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              onClick={() => setSide(s.id)}
              className={`h-14 rounded-2xl border flex flex-col items-center justify-center cursor-pointer transition-all ${side === s.id ? `${s.cls} scale-[1.03]` : 'bg-white/[0.03] border-white/[0.08] text-slate-400'}`}
            >
              <span className="text-xs font-black">{s.label}</span>
              <span className="font-mono-num text-[10px] opacity-80">{s.mult}</span>
            </button>
          ))}
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={deal} disabled={busy} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">
          {busy ? 'DEALING...' : 'Deal Cards'}
        </button>
      </div>

      <div className="lg:col-span-8 pb-felt-table rounded-3xl p-6 min-h-[340px] flex flex-col items-center justify-center gap-6 order-1 lg:order-2">
        <div className="flex items-center gap-6 sm:gap-12">
          <FaceCard
            card={res?.dragon ?? null}
            revealed={showDragon}
            side="dragon"
            highlight={showOutcome && res?.winner === 'dragon'}
          />
          <div className={`w-11 h-11 rounded-2xl border border-amber-400/35 bg-black/45 flex items-center justify-center font-display text-sm font-black text-amber-300 transition-transform ${busy ? 'scale-115 border-amber-300' : ''}`}>
            VS
          </div>
          <FaceCard
            card={res?.tiger ?? null}
            revealed={showTiger}
            side="tiger"
            highlight={showOutcome && res?.winner === 'tiger'}
          />
        </div>
        <div className="h-8 flex items-center justify-center">
          {showOutcome && res && (
            <div className={`font-display text-xl font-black animate-pb-pop-in ${res.won ? 'text-emerald-300' : 'text-slate-300'}`}>
              {res.winner.toUpperCase()} {res.won ? `· +${formatEgp(res.payout)} EGP` : res.payout > 0 ? `· Half Back ${formatEgp(res.payout)}` : ''}
            </div>
          )}
        </div>
        {road.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {road.map((w, i) => (
              <span key={i} className={`w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center ${w === 'dragon' ? 'bg-rose-500 text-white' : w === 'tiger' ? 'bg-amber-400 text-amber-950' : 'bg-emerald-500 text-white'}`}>
                {w === 'dragon' ? 'D' : w === 'tiger' ? 'T' : '='}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
