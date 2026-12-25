import { useState } from 'react';
import { Gem, Skull } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

type Difficulty = 'easy' | 'medium' | 'hard';

interface TowerProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function TowerGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: TowerProps) {
  const [betAmount, setBetAmount] = useState(20);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [cols, setCols] = useState(3);
  const [floors] = useState(8);
  const [ladder, setLadder] = useState<number[]>([1.44, 2.07, 2.99, 4.30, 6.19, 8.92, 12.84, 18.49]);
  const [picks, setPicks] = useState<number[]>([]);
  const [traps, setTraps] = useState<number[][]>([]);
  const [multiplier, setMultiplier] = useState(1);
  const [status, setStatus] = useState<'idle' | 'active' | 'won' | 'lost'>('idle');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  const activeFloor = status === 'active' ? picks.length : -1;

  async function startClimb() {
    if (!user) return onNeedAuth();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        roundId: string;
        cols: number;
        ladder: number[];
        user: PublicUser;
      }>('/api/games/tower/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount, difficulty }),
      });
      setRoundId(res.roundId);
      setCols(res.cols);
      setLadder(res.ladder);
      setPicks([]);
      setTraps([]);
      setMultiplier(1);
      setStatus('active');
      onBalanceUpdate(res.user);
      sfx.click();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Tower.');
    } finally {
      setBusy(false);
    }
  }

  async function pickTile(col: number) {
    if (!roundId || status !== 'active' || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        status: 'active' | 'lost' | 'cashed_out';
        picks: number[];
        traps?: number[][];
        trapsOnFloor?: number[];
        multiplier: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user?: PublicUser;
      }>('/api/games/tower/pick', {
        method: 'POST',
        body: JSON.stringify({ roundId, col }),
      });
      setPicks(res.picks);
      if (res.status === 'lost') {
        setTraps(res.traps ?? []);
        setStatus('lost');
        setRoundId(null);
        setMultiplier(0);
        if (res.fairness) setLastFairness(res.fairness);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        sfx.loss();
      } else if (res.status === 'cashed_out') {
        setTraps(res.traps ?? []);
        setStatus('won');
        setRoundId(null);
        setMultiplier(res.multiplier);
        if (res.fairness) setLastFairness(res.fairness);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        sfx.win();
      } else {
        setMultiplier(res.multiplier);
        if (res.trapsOnFloor) {
          setTraps((prev) => {
            const copy = [...prev];
            copy[res.picks.length - 1] = res.trapsOnFloor!;
            return copy;
          });
        }
        sfx.gem();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Pick failed.');
    } finally {
      setBusy(false);
    }
  }

  async function cashOut() {
    if (!roundId || picks.length === 0 || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        traps: number[][];
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/tower/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      setTraps(res.traps);
      setStatus('won');
      setRoundId(null);
      setMultiplier(res.multiplier);
      setLastFairness(res.fairness);
      onBalanceUpdate(res.user, res.fairness);
      sfx.win();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Cashout failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'قيمة الرهان (EGP)' : 'Bet Amount (EGP)'}
          </label>
          <input
            type="number"
            min={5}
            max={10000}
            disabled={status === 'active'}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white outline-none focus:border-emerald-500 disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Difficulty</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                disabled={status === 'active'}
                onClick={() => {
                  setDifficulty(d);
                  setCols(d === 'easy' ? 4 : 3);
                  const step = d === 'easy' ? 1.29 : d === 'hard' ? 2.88 : 1.44;
                  setLadder(Array.from({ length: 8 }, (_, i) => Math.round(Math.pow(step, i + 1) * 100) / 100));
                }}
                className={`h-10 rounded-xl text-xs font-bold capitalize border cursor-pointer transition-colors ${
                  difficulty === d
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400 hover:text-white'
                } disabled:opacity-40`}
              >
                {d}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            {difficulty === 'easy'
              ? '3 safe / 1 trap per floor'
              : difficulty === 'hard'
                ? '1 safe / 2 traps per floor'
                : '2 safe / 1 trap per floor'}
          </p>
        </div>

        {status !== 'active' ? (
          <button
            type="button"
            disabled={busy}
            onClick={startClimb}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052218] font-display font-black text-sm cursor-pointer transition-colors"
          >
            {status === 'idle' ? 'START CLIMB' : 'PLAY AGAIN'}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || picks.length === 0}
            onClick={cashOut}
            className="w-full h-12 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-35 text-amber-950 font-display font-black text-sm cursor-pointer transition-colors"
          >
            CASH OUT {picks.length > 0 ? `(${formatEgp(betAmount * multiplier)} EGP)` : ''}
          </button>
        )}

        {status === 'won' && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/50 p-3 text-center text-sm font-bold text-emerald-300">
            Won {formatEgp(betAmount * multiplier)} EGP ({multiplier.toFixed(2)}×)!
          </div>
        )}
        {status === 'lost' && (
          <div className="rounded-xl bg-red-500/15 border border-red-400/50 p-3 text-center text-sm font-bold text-red-300">
            Trap hit on floor {picks.length}!
          </div>
        )}
        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
          >
            Verify climb hash
          </button>
        )}
      </div>

      {/* Tower Grid (rendered top floor -> bottom floor) */}
      <div className="rounded-2xl bg-gradient-to-b from-[#1a2234] via-[#131d28] to-[#0f1923] border border-[#2B3C4D] p-4 flex flex-col-reverse gap-2">
        {Array.from({ length: floors }, (_, fIdx) => {
          const isCurrent = fIdx === activeFloor;
          const isCleared = fIdx < picks.length;
          const pickedCol = picks[fIdx];
          const floorTraps = traps[fIdx] ?? [];

          return (
            <div key={fIdx} className="grid grid-cols-[66px_1fr] items-center gap-2">
              <div
                className={`font-mono-num text-xs font-bold text-right pr-1 ${
                  isCurrent ? 'text-amber-300' : isCleared ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                {ladder[fIdx]?.toFixed(2)}×
              </div>
              <div className={`grid gap-2 ${cols === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                {Array.from({ length: cols }, (_, cIdx) => {
                  const isPicked = isCleared && pickedCol === cIdx;
                  const isTrap = floorTraps.includes(cIdx);
                  const revealTrap = (isCleared || status === 'lost' || status === 'won') && isTrap;
                  const revealGem = isPicked && !isTrap;

                  return (
                    <button
                      key={cIdx}
                      type="button"
                      disabled={!isCurrent || busy}
                      onClick={() => pickTile(cIdx)}
                      className={`h-11 rounded-xl border-2 flex items-center justify-center transition-all duration-200 ${
                        revealGem
                          ? 'bg-emerald-500/25 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.5)] animate-pb-ball-pop'
                          : revealTrap
                            ? isPicked
                              ? 'bg-red-500/35 border-red-400 animate-pb-ball-pop'
                              : 'bg-red-950/50 border-red-700/50 opacity-75'
                            : isCurrent
                              ? 'bg-[#243445] border-amber-400/70 hover:bg-[#2f455c] hover:scale-[1.03] cursor-pointer shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                              : 'bg-[#16222d] border-[#253342]'
                      }`}
                    >
                      {revealGem && <Gem className="w-5 h-5 text-emerald-300" />}
                      {revealTrap && <Skull className={`w-5 h-5 ${isPicked ? 'text-red-300' : 'text-red-400/70'}`} />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
