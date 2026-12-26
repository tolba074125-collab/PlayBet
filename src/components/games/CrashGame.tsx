import { useEffect, useRef, useState } from 'react';
import { Rocket, ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

import { GameBetBar } from './GameBetBar';

interface CrashGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const AUTO_TARGETS = [0, 1.5, 2, 3, 5];

function getRocketCoords(mult: number, w: number, h: number) {
  const progress = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(5.5));
  const startX = 36;
  const startY = h - 32;
  const endX = startX + progress * (w - 86);
  const endY = startY - Math.pow(progress, 1.15) * (h - 76);
  const ctrlX = startX + (endX - startX) * 0.58;
  const ctrlY = startY;
  // Tangent at t=1 for quadratic bezier is (end - ctrl)
  const dx = endX - ctrlX;
  const dy = endY - ctrlY;
  const angleDeg = progress > 0.02 ? (Math.atan2(dy, dx) * 180) / Math.PI : -25;
  return { progress, startX, startY, ctrlX, ctrlY, endX, endY, angleDeg };
}

export function CrashGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: CrashGameProps) {
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [autoTarget, setAutoTarget] = useState<number>(0);
  const [phase, setPhase] = useState<'idle' | 'flying' | 'cashed_out' | 'crashed'>('idle');
  const [multiplier, setMultiplier] = useState(1.0);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [lastCrash, setLastCrash] = useState<number | null>(null);
  const [lastPayout, setLastPayout] = useState(0);
  const [recentCrashes, setRecentCrashes] = useState<number[]>([1.34, 2.86, 1.18, 4.12, 1.62, 1.44]);
  const [error, setError] = useState('');
  const [seedHash, setSeedHash] = useState('');
  const [stageSize, setStageSize] = useState({ w: 600, h: 272 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoFiredRef = useRef(false);
  const autoTargetRef = useRef(0);
  const activeRoundIdRef = useRef<string | null>(null);

  useEffect(() => {
    autoTargetRef.current = autoTarget;
  }, [autoTarget]);

  // Track stage size for SVG rocket overlay alignment
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({ w: el.clientWidth || 600, h: el.clientHeight || 272 });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Stop loops on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Draw live curve on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 272;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, w, h);

    // Subtle gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = h - (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const { startX, startY, ctrlX, ctrlY, endX, endY } = getRocketCoords(multiplier, w, h);

    if (phase !== 'idle') {
      const accent =
        phase === 'crashed'
          ? '#EF4444'
          : multiplier >= 5
            ? '#C084FC'
            : multiplier >= 2.5
              ? '#FBBF24'
              : '#10B981';

      // Area fill under curve
      const grad = ctx.createLinearGradient(0, endY, 0, startY);
      grad.addColorStop(
        0,
        phase === 'crashed'
          ? 'rgba(239,68,68,0.24)'
          : multiplier >= 5
            ? 'rgba(192,132,252,0.28)'
            : multiplier >= 2.5
              ? 'rgba(251,191,36,0.26)'
              : 'rgba(16,185,129,0.28)'
      );
      grad.addColorStop(1, 'rgba(16,185,129,0.0)');

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.lineTo(endX, startY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Soft outer glow stroke
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Crisp main trajectory stroke
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }, [multiplier, phase]);

  function stopLoops() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  async function cashOutWithId(targetRoundId: string, curMult: number) {
    stopLoops();
    try {
      const res = await apiRequest<{
        status: 'cashed_out' | 'crashed';
        cashoutMultiplier?: number;
        crashPoint: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/crash/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId: targetRoundId }),
      });
      if (res.status === 'cashed_out') {
        sfx.win();
        setMultiplier(res.cashoutMultiplier ?? curMult);
        setLastPayout(res.payoutAmount ?? 0);
        setLastCrash(res.crashPoint);
        setPhase('cashed_out');
        setRecentCrashes((prev) => [res.crashPoint, ...prev].slice(0, 7));
        onBalanceUpdate(res.user, res.fairness);
      } else {
        sfx.loss();
        setMultiplier(res.crashPoint);
        setLastCrash(res.crashPoint);
        setPhase('crashed');
        setRecentCrashes((prev) => [res.crashPoint, ...prev].slice(0, 7));
        onBalanceUpdate(res.user, res.fairness);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cashout failed.');
    }
  }

  async function startRound() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    stopLoops();
    autoFiredRef.current = false;
    const bet = Number(betAmount);
    try {
      const res = await apiRequest<{
        roundId: string;
        startedAt: number;
        serverSeedHash: string;
        user: PublicUser;
      }>('/api/games/crash/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });
      sfx.click();
      onBalanceUpdate(res.user);
      activeRoundIdRef.current = res.roundId;
      setRoundId(res.roundId);
      setSeedHash(res.serverSeedHash);
      setLastCrash(null);
      setLastPayout(0);
      setMultiplier(1.0);
      setPhase('flying');
      startTimeRef.current = Date.now();

      const animate = () => {
        const elapsedSec = (Date.now() - startTimeRef.current) / 1000;
        const m = Math.max(1.0, Math.floor(Math.exp(0.125 * elapsedSec) * 100) / 100);
        setMultiplier(m);

        const target = autoTargetRef.current;
        if (target >= 1.5 && m >= target && !autoFiredRef.current && activeRoundIdRef.current) {
          autoFiredRef.current = true;
          void cashOutWithId(activeRoundIdRef.current, m);
          return;
        }
        rafRef.current = requestAnimationFrame(animate);
      };
      rafRef.current = requestAnimationFrame(animate);

      pollRef.current = setInterval(async () => {
        try {
          const tick = await apiRequest<{
            status: 'active' | 'cashed_out' | 'crashed';
            crashPoint?: number;
            fairness?: FairnessLog;
            user?: PublicUser;
          }>('/api/games/crash/tick', {
            method: 'POST',
            body: JSON.stringify({ roundId: res.roundId }),
          });
          if (tick.status === 'crashed') {
            stopLoops();
            sfx.loss();
            const cp = tick.crashPoint ?? 1.0;
            setMultiplier(cp);
            setLastCrash(cp);
            setPhase('crashed');
            setRecentCrashes((prev) => [cp, ...prev].slice(0, 7));
            if (tick.user) onBalanceUpdate(tick.user, tick.fairness);
          }
        } catch {
          // ignore transient poll hiccup
        }
      }, 280);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start round.');
    }
  }

  function cashOut() {
    if (!roundId || phase !== 'flying' || autoFiredRef.current) return;
    autoFiredRef.current = true;
    void cashOutWithId(roundId, multiplier);
  }

  const rocket = getRocketCoords(multiplier, stageSize.w, stageSize.h);
  const potentialReturn = (Number(betAmount) || 0) * multiplier;
  const potentialProfit = Math.max(0, potentialReturn - (Number(betAmount) || 0));

  const multColorClass =
    phase === 'crashed'
      ? 'text-red-400 drop-shadow-[0_0_24px_rgba(239,68,68,0.45)]'
      : phase === 'cashed_out'
        ? 'text-emerald-400 drop-shadow-[0_0_26px_rgba(16,185,129,0.55)] animate-bh-pop'
        : multiplier >= 5
          ? 'text-purple-300 drop-shadow-[0_0_24px_rgba(192,132,252,0.5)]'
          : multiplier >= 2.5
            ? 'text-amber-300 drop-shadow-[0_0_22px_rgba(251,191,36,0.45)]'
            : multiplier >= 1.5
              ? 'text-emerald-400 drop-shadow-[0_0_18px_rgba(16,185,129,0.4)]'
              : 'text-white';

  return (
    <div className="space-y-4">
      {/* Recent Crash Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {recentCrashes.map((val, i) => (
            <span
              key={`${val}-${i}`}
              className={`font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 transition-transform ${
                val >= 5
                  ? 'bg-purple-500/15 border-purple-400/40 text-purple-200'
                  : val >= 2
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
              }`}
            >
              {val.toFixed(2)}×
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="h-8 px-3 rounded-lg pb-control-well text-xs font-medium text-slate-300 hover:text-emerald-400 flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {100 - winRate}/{winRate} Fair
        </button>
      </div>

      {/* Main Live Chart Stage */}
      <div
        ref={stageRef}
        className={`relative h-64 sm:h-72 rounded-2xl pb-stage-panel overflow-hidden transition-shadow ${
          phase === 'cashed_out' ? 'animate-pb-win-glow border-emerald-400/70' : ''
        }`}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {/* Live Rocket Sprite positioned on the trajectory tip */}
        {phase !== 'idle' && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10"
            style={{
              left: `${rocket.endX}px`,
              top: `${rocket.endY}px`,
              transform: `translate(-50%, -50%) rotate(${rocket.angleDeg + 45}deg)`,
            }}
          >
            {phase === 'flying' && (
              <span
                className="absolute -bottom-2 -left-2 w-5 h-5 rounded-full blur-[4px] opacity-85"
                style={{
                  background:
                    multiplier >= 5
                      ? 'radial-gradient(circle, #f5d0fe, #a855f7, transparent)'
                      : 'radial-gradient(circle, #fef08a, #f97316, transparent)',
                }}
              />
            )}
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center border shadow-lg ${
                phase === 'crashed'
                  ? 'bg-red-500/30 border-red-400 text-red-300'
                  : multiplier >= 5
                    ? 'bg-purple-500/30 border-purple-300 text-purple-100'
                    : multiplier >= 2.5
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                      : 'bg-emerald-500/25 border-emerald-300 text-white'
              }`}
            >
              <Rocket className="w-5 h-5" />
            </div>
          </div>
        )}

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <div className={`font-mono-num text-5xl sm:text-6xl font-bold tracking-tight transition-colors ${multColorClass}`}>
            {multiplier.toFixed(2)}×
          </div>
          <div className="text-xs font-medium mt-2 text-slate-300">
            {phase === 'idle' &&
              (lang === 'ar'
                ? 'جاهز للإقلاع · اختر هدف السحب التلقائي أو اسحب يدوياً'
                : 'Ready for takeoff · Cash out manually or set auto-target')}
            {phase === 'flying' && (
              <span className="text-amber-300 font-semibold font-mono-num">
                {lang === 'ar'
                  ? `الربح الحالي: +${formatEgp(potentialProfit)} ج.م`
                  : `Live profit: +${formatEgp(potentialProfit)} EGP`}
              </span>
            )}
            {phase === 'cashed_out' && (
              <span className="text-emerald-400 font-semibold">
                {lang === 'ar'
                  ? `ربحت ${formatEgp(lastPayout)} ج.م`
                  : `Cashed out +${formatEgp(lastPayout)} EGP`}
                {lastCrash ? ` · Round crashed at ${lastCrash.toFixed(2)}×` : ''}
              </span>
            )}
            {phase === 'crashed' && (
              <span className="text-red-400 font-semibold">
                {lang === 'ar' ? `انهارت عند ${lastCrash?.toFixed(2)}×` : `Crashed at ${lastCrash?.toFixed(2)}×`}
              </span>
            )}
          </div>
        </div>
        {seedHash && (
          <div className="absolute bottom-2.5 start-3 end-3 flex items-center justify-between text-[10px] font-mono-num text-slate-500 truncate">
            <span className="truncate">Hash: {seedHash.slice(0, 28)}...</span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="rounded-2xl pb-glass-panel p-4 sm:p-5 space-y-3.5">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Quick Auto-Cashout Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-400">
            {lang === 'ar' ? 'سحب تلقائي عند' : 'Auto Cashout'}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {AUTO_TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                disabled={phase === 'flying'}
                onClick={() => setAutoTarget(t)}
                className={`h-8 px-3 rounded-lg font-mono-num text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                  autoTarget === t
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {t === 0 ? 'Off' : `${t}×`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_230px] gap-4 items-end">
          <GameBetBar
            lang={lang}
            user={user}
            betAmount={Number(betAmount) || minBet}
            minBet={minBet}
            maxBet={maxBet}
            disabled={phase === 'flying'}
            onChangeBet={(n) => setBetAmount(String(n))}
            onOpenDeposit={onOpenDeposit}
          />

          <div>
            {phase === 'flying' ? (
              <button
                type="button"
                onClick={cashOut}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] cursor-pointer shadow-[0_0_26px_rgba(245,158,11,0.5)] flex flex-col items-center justify-center leading-tight"
                style={{ backgroundColor: '#F59E0B' }}
              >
                <span>{lang === 'ar' ? 'سحب الآن' : 'Cash Out'} · {formatEgp(potentialReturn)}</span>
                <span className="text-[10px] font-mono-num opacity-85">+{formatEgp(potentialProfit)} EGP</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startRound}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {lang === 'ar' ? 'ابدأ الجولة' : 'Place Bet & Launch'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

