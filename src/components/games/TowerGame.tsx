import { useState } from 'react';
import { Dices, Gem, ShieldCheck, Skull, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

type Difficulty = 'easy' | 'medium' | 'hard';

interface TowerProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function TowerGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: TowerProps) {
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
  const nextMult = activeFloor >= 0 && activeFloor < ladder.length ? ladder[activeFloor] : ladder[0];
  const currentFloorLabel = status === 'active' ? `${picks.length}/${floors}` : status === 'won' ? `${picks.length}/${floors}` : `0/${floors}`;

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
        sfx.boom();
      } else if (res.status === 'cashed_out') {
        setTraps(res.traps ?? []);
        setStatus('won');
        setRoundId(null);
        setMultiplier(res.multiplier);
        if (res.fairness) setLastFairness(res.fairness);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        sfx.jackpot();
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

  function pickRandom() {
    if (status !== 'active' || busy) return;
    const col = Math.floor(Math.random() * cols);
    pickTile(col);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-4 items-start">
      {/* Control Studio Sidebar */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-5">
        <GameBetBar
          lang={lang}
          user={user}
          betAmount={betAmount}
          minBet={5}
          maxBet={10000}
          disabled={status === 'active'}
          onChangeBet={setBetAmount}
          onOpenDeposit={onOpenDeposit}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold tracking-wide text-slate-300">
              {lang === 'ar' ? 'مستوى الصعوبة' : 'Difficulty'}
            </span>
            <span className="text-[11px] text-slate-400">
              {difficulty === 'easy'
                ? lang === 'ar' ? '٣ آمن / ١ فخ' : '3 safe · 1 trap'
                : difficulty === 'hard'
                  ? lang === 'ar' ? '١ آمن / ٢ فخ' : '1 safe · 2 traps'
                  : lang === 'ar' ? '٢ آمن / ١ فخ' : '2 safe · 1 trap'}
            </span>
          </div>
          <div className="pb-control-well rounded-2xl p-1 grid grid-cols-3 gap-1">
            {(['easy', 'medium', 'hard'] as const).map((d) => {
              const active = difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={status === 'active'}
                  onClick={() => {
                    sfx.click();
                    setDifficulty(d);
                    setCols(d === 'easy' ? 4 : 3);
                    const step = d === 'easy' ? 1.29 : d === 'hard' ? 2.88 : 1.44;
                    setLadder(Array.from({ length: 8 }, (_, i) => Math.round(Math.pow(step, i + 1) * 100) / 100));
                  }}
                  className={`h-10 rounded-xl text-xs font-bold capitalize cursor-pointer transition-all disabled:opacity-40 ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {lang === 'ar' ? (d === 'easy' ? 'سهل' : d === 'hard' ? 'صعب' : 'متوسط') : d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="pb-stat-strip rounded-2xl p-2.5 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'الطابق' : 'Floor'}
            </div>
            <div className="font-mono-num text-sm font-extrabold text-white mt-0.5">{currentFloorLabel}</div>
          </div>
          <div className="pb-stat-strip rounded-2xl p-2.5 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'الحالي' : 'Current'}
            </div>
            <div className="font-mono-num text-sm font-extrabold text-emerald-400 mt-0.5">
              {status === 'lost' ? '0.00×' : `${multiplier.toFixed(2)}×`}
            </div>
          </div>
          <div className="pb-stat-strip rounded-2xl p-2.5 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'التالي' : 'Next'}
            </div>
            <div className="font-mono-num text-sm font-extrabold text-amber-300 mt-0.5">
              {nextMult.toFixed(2)}×
            </div>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="space-y-2.5">
          {status !== 'active' ? (
            <button
              type="button"
              disabled={busy}
              onClick={startClimb}
              className="w-full h-13 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-50"
            >
              {status === 'idle'
                ? lang === 'ar' ? 'ابدأ التسلق' : 'START CLIMB'
                : lang === 'ar' ? 'العب مجدداً' : 'CLIMB AGAIN'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || picks.length === 0}
                onClick={cashOut}
                className="w-full h-13 rounded-2xl pb-btn-amber font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-35"
              >
                {lang === 'ar' ? 'سحب الأرباح' : 'CASH OUT'}{' '}
                {picks.length > 0 ? `· ${formatEgp(betAmount * multiplier)} EGP` : ''}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={pickRandom}
                className="w-full h-11 rounded-2xl pb-btn-secondary text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Dices className="w-4 h-4 text-emerald-400" />
                <span>{lang === 'ar' ? 'اختر عشوائياً' : 'Pick Random Tile'}</span>
              </button>
            </>
          )}
        </div>

        {status === 'won' && (
          <div className="rounded-2xl bg-emerald-500/14 border border-emerald-400/50 p-3.5 text-center animate-pb-win-glow">
            <div className="flex items-center justify-center gap-1.5 text-emerald-300 font-display text-base font-black">
              <Sparkles className="w-4 h-4" />
              <span>+{formatEgp(betAmount * multiplier)} EGP</span>
            </div>
            <div className="text-[11px] font-mono-num text-emerald-200/80 mt-0.5">
              {multiplier.toFixed(2)}× · {picks.length} {lang === 'ar' ? 'طوابق' : 'floors cleared'}
            </div>
          </div>
        )}
        {status === 'lost' && (
          <div className="rounded-2xl bg-rose-500/14 border border-rose-400/45 p-3.5 text-center text-sm font-bold text-rose-300">
            {lang === 'ar' ? `فخ في الطابق ${picks.length}` : `Trap triggered on floor ${picks.length}`}
          </div>
        )}
        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'تحقق من عدالة الجولة' : 'Verify climb fairness'}</span>
          </button>
        )}
      </div>

      {/* Architectural Obsidian Vault Tower Stage */}
      <div className="rounded-3xl pb-stage-panel p-4 sm:p-6 overflow-hidden">
        {/* Ambient crown glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[220px] rounded-full opacity-40"
          style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.38) 0%, transparent 70%)' }}
        />

        <div className="relative flex flex-col-reverse gap-2.5 max-w-[600px] mx-auto">
          {Array.from({ length: floors }, (_, fIdx) => {
            const isCurrent = fIdx === activeFloor;
            const isCleared = fIdx < picks.length;
            const pickedCol = picks[fIdx];
            const floorTraps = traps[fIdx] ?? [];
            const mult = ladder[fIdx];

            return (
              <div
                key={fIdx}
                className={`grid grid-cols-[72px_1fr] items-center gap-2.5 rounded-2xl p-1.5 transition-all duration-300 ${
                  isCurrent
                    ? 'bg-gradient-to-r from-amber-400/12 via-emerald-400/8 to-transparent ring-1 ring-amber-300/40 shadow-[0_0_28px_-10px_rgba(251,191,36,0.45)]'
                    : isCleared
                      ? 'bg-emerald-500/[0.04]'
                      : ''
                }`}
              >
                {/* Multiplier Rail */}
                <div className="text-end pe-1.5">
                  <div
                    className={`font-mono-num text-xs sm:text-sm font-black transition-colors ${
                      isCurrent ? 'text-amber-300' : isCleared ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    {mult?.toFixed(2)}×
                  </div>
                  <div className="text-[9px] font-mono-num text-slate-500 uppercase tracking-wider">
                    F{fIdx + 1}
                  </div>
                </div>

                {/* 3D Vault Tiles */}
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
                        className={`h-12 sm:h-13 rounded-xl flex items-center justify-center relative overflow-hidden transition-all duration-200 ${
                          revealGem
                            ? 'bg-gradient-to-b from-emerald-400/30 to-emerald-700/30 border border-emerald-300/80 shadow-[0_0_20px_rgba(16,185,129,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] animate-pb-ball-pop'
                            : revealTrap
                              ? isPicked
                                ? 'bg-gradient-to-b from-rose-500/40 to-rose-900/55 border border-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.55)] animate-pb-ball-pop'
                                : 'bg-rose-950/40 border border-rose-500/25 opacity-65'
                              : isCurrent
                                ? 'pb-tile-3d border-amber-300/55 cursor-pointer bg-gradient-to-b from-[#233240] to-[#131d27]'
                                : 'bg-white/[0.025] border border-white/[0.055]'
                        }`}
                      >
                        {revealGem && (
                          <div className="flex items-center gap-1.5 text-emerald-200 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]">
                            <Gem className="w-5 h-5" />
                          </div>
                        )}
                        {revealTrap && (
                          <Skull className={`w-5 h-5 ${isPicked ? 'text-rose-200 drop-shadow-[0_0_8px_rgba(251,113,133,0.9)]' : 'text-rose-400/65'}`} />
                        )}
                        {!revealGem && !revealTrap && isCurrent && (
                          <span className="w-2 h-2 rounded-full bg-amber-300/80 shadow-[0_0_10px_rgba(251,191,36,0.9)]" />
                        )}
                        {!revealGem && !revealTrap && !isCurrent && (
                          <span className="w-5 h-1 rounded-full bg-white/[0.05]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
