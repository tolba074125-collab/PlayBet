import { useEffect, useRef, useState } from 'react';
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

export function ShellCupsGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [phase, setPhase] = useState<'idle' | 'shuffling' | 'revealed'>('idle');
  // slots[cupId] = horizontal slot index (0, 1, 2)
  const [slots, setSlots] = useState<[number, number, number]>([0, 1, 2]);
  const [revealed, setRevealed] = useState<{ winningCup: number; pickedCup: number; won: boolean; payout: number } | null>(null);
  const [error, setError] = useState('');
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  async function pickCup(cup: number) {
    if (!user) return onNeedAuth();
    if (phase === 'shuffling') return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setError('');
    setRevealed(null);
    setPhase('shuffling');
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        winningCup: number;
        pickedCup: number;
        won: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/cups/play', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, cup }),
      });

      // Choreography: 6 brisk physical horizontal slot swaps before lifting!
      const swapPairs: Array<[number, number]> = [
        [0, 1],
        [1, 2],
        [0, 2],
        [0, 1],
        [1, 2],
        [0, 2],
      ];

      let currentSlots: [number, number, number] = [0, 1, 2];
      swapPairs.forEach(([cA, cB], idx) => {
        const t = window.setTimeout(() => {
          const next: [number, number, number] = [...currentSlots] as [number, number, number];
          const tmp = next[cA];
          next[cA] = next[cB];
          next[cB] = tmp;
          currentSlots = next;
          setSlots(next);
          sfx.click();
        }, idx * 145);
        timersRef.current.push(t);
      });

      const finishTimer = window.setTimeout(() => {
        setSlots([0, 1, 2]);
        setPhase('revealed');
        setRevealed({
          winningCup: res.winningCup,
          pickedCup: res.pickedCup,
          won: res.won,
          payout: res.payoutAmount,
        });
        if (res.won) sfx.jackpot();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, swapPairs.length * 145 + 160);
      timersRef.current.push(finishTimer);
    } catch (e) {
      setPhase('idle');
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={phase === 'shuffling'} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <p className="text-xs text-slate-300 leading-relaxed">
          Tap any ornate shell cup on the velvet table. Cups execute a rapid shuffle before lifting to reveal the glowing golden pearl for <strong className="text-emerald-300">2.88×</strong>.
        </p>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-6 min-h-[360px] flex flex-col items-center justify-between gap-6 order-1 lg:order-2 bg-[radial-gradient(circle_at_50%_60%,#0a3326_0%,#061813_65%,#030908_100%)] border border-emerald-400/25">
        <div className="text-[11px] font-mono-num uppercase tracking-[0.22em] text-emerald-300/80 font-bold">
          {phase === 'shuffling' ? 'SHUFFLING SHELLS...' : phase === 'revealed' ? 'CUPS LIFTED' : 'SELECT A CUP TO PLAY'}
        </div>

        {/* Velvet Table Stage with Horizontally Swapping Cups */}
        <div className="relative w-full max-w-md h-52 flex items-end justify-center">
          {/* Felt Table Elliptical Rim */}
          <div className="pointer-events-none absolute bottom-2 inset-x-4 h-12 rounded-full bg-gradient-to-b from-emerald-900/50 to-black/70 border border-amber-300/20 shadow-[inset_0_4px_16px_rgba(0,0,0,0.6)]" />

          {[0, 1, 2].map((cup) => {
            const slotIdx = slots[cup];
            const offsetPct = (slotIdx - 1) * 112; // -112%, 0%, +112% spacing
            const isPearl = revealed?.winningCup === cup;
            const isPicked = revealed?.pickedCup === cup;
            const lifted = phase === 'revealed';

            return (
              <div
                key={cup}
                style={{
                  transform: `translateX(${offsetPct}%)`,
                  transition: 'transform 135ms cubic-bezier(0.34, 1.25, 0.64, 1)',
                }}
                className="absolute bottom-6 w-24 sm:w-28 flex flex-col items-center justify-end h-44"
              >
                {/* Golden Pearl underneath */}
                <div className="absolute bottom-1 flex items-center justify-center z-0">
                  {lifted && isPearl ? (
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-100 via-amber-400 to-orange-600 shadow-[0_0_28px_rgba(251,191,36,0.95)] border border-white/60 animate-pb-pop-in" />
                  ) : (
                    <div className="w-16 h-3 rounded-full bg-black/55 blur-[1px]" />
                  )}
                </div>

                {/* Sculpted Ornate Casino Cup */}
                <button
                  type="button"
                  disabled={phase === 'shuffling'}
                  onClick={() => pickCup(cup)}
                  style={{
                    transform: lifted
                      ? isPearl || isPicked
                        ? 'translateY(-64px) rotate(-6deg)'
                        : 'translateY(-44px)'
                      : undefined,
                  }}
                  className={`group relative z-10 w-20 sm:w-24 h-28 rounded-t-[2.6rem] rounded-b-xl border-2 shadow-2xl transition-transform duration-300 flex flex-col items-center justify-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    isPicked
                      ? 'bg-gradient-to-b from-emerald-400 via-emerald-700 to-emerald-950 border-emerald-200 text-white'
                      : 'bg-gradient-to-b from-slate-500 via-slate-800 to-slate-950 border-amber-300/35 text-amber-100 group-hover:border-amber-300 hover:-translate-y-2'
                  }`}
                >
                  <span className="w-5 h-1.5 rounded-full bg-amber-300/60" />
                  <span className="font-display text-2xl font-black drop-shadow">{cup + 1}</span>
                  <span className="w-12 h-1 rounded-full bg-white/15" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="h-8 flex items-center justify-center">
          {revealed && (
            <div className={`font-display text-lg sm:text-xl font-black animate-pb-pop-in ${revealed.won ? 'text-amber-300' : 'text-slate-300'}`}>
              {revealed.won ? `FOUND THE PEARL! +${formatEgp(revealed.payout)} EGP (2.88×)` : `Pearl was under Cup #${revealed.winningCup + 1}`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
