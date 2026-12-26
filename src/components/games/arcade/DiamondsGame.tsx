import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { DiamondColor } from '../../../lib/engines';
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

const GEM_PALETTE: Record<DiamondColor, { top: string; mid: string; deep: string; glow: string }> = {
  ruby: { top: '#fecdd3', mid: '#f43f5e', deep: '#881337', glow: 'rgba(244,63,94,0.65)' },
  sapphire: { top: '#bae6fd', mid: '#3b82f6', deep: '#1e1b4b', glow: 'rgba(59,130,246,0.65)' },
  emerald: { top: '#a7f3d0', mid: '#10b981', deep: '#064e3b', glow: 'rgba(16,185,129,0.65)' },
  amber: { top: '#fef08a', mid: '#f59e0b', deep: '#78350f', glow: 'rgba(251,191,36,0.65)' },
  violet: { top: '#e9d5ff', mid: '#8b5cf6', deep: '#2e1065', glow: 'rgba(168,85,247,0.65)' },
  cyan: { top: '#cffafe', mid: '#06b6d4', deep: '#164e63', glow: 'rgba(34,211,238,0.65)' },
  rose: { top: '#fbcfe8', mid: '#d946ef', deep: '#701a75', glow: 'rgba(232,121,249,0.65)' },
};

function FacetedGem({ color, isMatch, hidden }: { color: DiamondColor; isMatch: boolean; hidden: boolean }) {
  const pal = GEM_PALETTE[color];
  return (
    <div
      style={{
        filter: isMatch ? `drop-shadow(0 0 18px ${pal.glow})` : undefined,
      }}
      className={`w-14 h-14 sm:w-20 sm:h-20 transition-all duration-300 flex items-center justify-center ${
        hidden ? 'opacity-20 scale-75' : isMatch ? 'scale-115 animate-pb-pop-in' : 'opacity-80 scale-95 animate-pb-pop-in'
      }`}
    >
      <svg viewBox="0 0 100 90" className="w-full h-full">
        {/* Crown + Pavilion brilliant-cut facets */}
        <polygon points="24,10 76,10 94,34 50,84 6,34" fill={pal.deep} stroke={isMatch ? '#ffffff' : pal.top} strokeWidth={isMatch ? '3' : '1.5'} />
        <polygon points="24,10 76,10 66,34 34,34" fill={pal.top} opacity="0.92" />
        <polygon points="24,10 34,34 6,34" fill={pal.mid} />
        <polygon points="76,10 94,34 66,34" fill={pal.mid} />
        <polygon points="34,34 66,34 50,84" fill={pal.mid} opacity="0.95" />
        <polygon points="6,34 34,34 50,84" fill={pal.deep} opacity="0.88" />
        <polygon points="66,34 94,34 50,84" fill={pal.deep} opacity="0.72" />
      </svg>
    </div>
  );
}

export function DiamondsGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [gems, setGems] = useState<DiamondColor[]>(['emerald', 'amber', 'sapphire', 'ruby', 'violet']);
  const [revealedCount, setRevealedCount] = useState(5);
  const [matched, setMatched] = useState<DiamondColor[]>([]);
  const [handName, setHandName] = useState('');
  const [mult, setMult] = useState(0);
  const [payout, setPayout] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  async function draw() {
    if (!user) return onNeedAuth();
    if (busy) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setBusy(true);
    setError('');
    setMatched([]);
    setHandName('');
    setRevealedCount(0);
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        gems: DiamondColor[];
        handName: string;
        multiplier: number;
        matchedColors: DiamondColor[];
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/diamonds/play', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });

      setGems(res.gems);
      for (let i = 1; i <= 5; i++) {
        const t = window.setTimeout(() => {
          setRevealedCount(i);
          sfx.gem();
        }, i * 110);
        timersRef.current.push(t);
      }

      const tDone = window.setTimeout(() => {
        setMatched(res.matchedColors);
        setHandName(res.handName);
        setMult(res.multiplier);
        setPayout(res.payoutAmount);
        if (res.multiplier >= 5) sfx.jackpot();
        else if (res.multiplier >= 1) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 5 * 110 + 180);
      timersRef.current.push(tDone);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setRevealedCount(5);
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={draw} disabled={busy} className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer">
          {busy ? 'SETTING GEMS...' : 'Deal 5 Diamonds'}
        </button>
        <div className="space-y-1 text-[11px] font-mono-num text-slate-300 border-t border-white/[0.06] pt-3">
          {[['5 of a Kind', '50×'], ['4 of a Kind', '5×'], ['Full House', '4×'], ['3 of a Kind', '3×'], ['Two Pair', '2×'], ['One Pair', '0.1×']].map(([l, m]) => (
            <div key={l} className="flex justify-between"><span>{l}</span><span className="text-emerald-300 font-bold">{m}</span></div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-6 min-h-[340px] flex flex-col items-center justify-center gap-8 order-1 lg:order-2">
        <div className="grid grid-cols-5 gap-2.5 sm:gap-5 w-full max-w-xl place-items-center">
          {gems.map((g, i) => {
            const hidden = i >= revealedCount;
            const isMatch = revealedCount >= 5 && matched.includes(g);
            return (
              <div key={i} className="flex flex-col items-center gap-2">
                <FacetedGem color={g} isMatch={isMatch} hidden={hidden} />
                <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                  {hidden ? '...' : g}
                </span>
              </div>
            );
          })}
        </div>
        <div className="min-h-[56px] flex items-center justify-center">
          {handName && (
            <div className="text-center animate-pb-pop-in">
              <div className="font-display text-2xl font-black text-white">{handName}</div>
              <div className={`font-mono-num text-sm font-bold mt-1 ${mult >= 1 ? 'text-emerald-300' : 'text-slate-400'}`}>
                {mult}× · Payout {formatEgp(payout)} EGP
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
