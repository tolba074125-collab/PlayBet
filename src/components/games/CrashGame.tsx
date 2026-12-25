import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface CrashGameProps {
  lang: Lang;
  user: PublicUser | null;
  winRate: number;
  minBet: number;
  maxBet: number;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

export function CrashGame({
  lang,
  user,
  winRate,
  minBet,
  maxBet,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: CrashGameProps) {
  const [betAmount, setBetAmount] = useState(String(Math.max(minBet, 50)));
  const [phase, setPhase] = useState<'idle' | 'flying' | 'cashed_out' | 'crashed'>('idle');
  const [multiplier, setMultiplier] = useState(1.0);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [lastCrash, setLastCrash] = useState<number | null>(null);
  const [lastPayout, setLastPayout] = useState(0);
  const [recentCrashes, setRecentCrashes] = useState<number[]>([1.34, 2.86, 1.18, 4.12, 1.62, 1.44]);
  const [error, setError] = useState('');
  const [seedHash, setSeedHash] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
    const h = canvas.clientHeight || 260;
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

    const progress = Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(5.5));
    const endX = 36 + progress * (w - 86);
    const endY = h - 32 - Math.pow(progress, 1.15) * (h - 76);

    if (phase !== 'idle') {
      const accent = phase === 'crashed' ? '#EF4444' : '#10B981';

      // Area fill under curve
      const grad = ctx.createLinearGradient(0, endY, 0, h - 32);
      grad.addColorStop(0, phase === 'crashed' ? 'rgba(239,68,68,0.22)' : 'rgba(16,185,129,0.26)');
      grad.addColorStop(1, 'rgba(16,185,129,0.0)');

      ctx.beginPath();
      ctx.moveTo(36, h - 32);
      ctx.quadraticCurveTo(36 + (endX - 36) * 0.58, h - 32, endX, endY);
      ctx.lineTo(endX, h - 32);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Main glowing trajectory stroke
      ctx.beginPath();
      ctx.moveTo(36, h - 32);
      ctx.quadraticCurveTo(36 + (endX - 36) * 0.58, h - 32, endX, endY);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Rocket tip marker
      ctx.beginPath();
      ctx.arc(endX, endY, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = accent;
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

  async function startRound() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setError('');
    stopLoops();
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
      setRoundId(res.roundId);
      setSeedHash(res.serverSeedHash);
      setLastCrash(null);
      setLastPayout(0);
      setMultiplier(1.0);
      setPhase('flying');
      startTimeRef.current = Date.now();

      const animate = () => {
        const elapsedSec = (Date.now() - startTimeRef.current) / 1000;
        const m = Math.floor(Math.exp(0.125 * elapsedSec) * 100) / 100;
        setMultiplier(Math.max(1.0, m));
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

  async function cashOut() {
    if (!roundId || phase !== 'flying') return;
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
        body: JSON.stringify({ roundId }),
      });
      if (res.status === 'cashed_out') {
        sfx.win();
        setMultiplier(res.cashoutMultiplier ?? multiplier);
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

  return (
    <div className="space-y-4">
      {/* Recent Crash Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {recentCrashes.map((val, i) => (
            <span
              key={`${val}-${i}`}
              className={`font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
                val >= 2
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400'
              }`}
            >
              {val.toFixed(2)}x
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="h-8 px-3 rounded-lg bg-[#0F1923] border border-[#2B3C4D] text-xs font-medium text-slate-300 hover:text-emerald-400 flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {100 - winRate}/{winRate} Fair
        </button>
      </div>

      {/* Main Live Chart Stage */}
      <div className="relative h-64 sm:h-72 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          <div
            className={`font-mono-num text-5xl sm:text-6xl font-bold tracking-tight ${
              phase === 'crashed'
                ? 'text-red-400'
                : phase === 'cashed_out'
                ? 'text-emerald-400'
                : 'text-white'
            }`}
          >
            {multiplier.toFixed(2)}x
          </div>
          <div className="text-xs font-medium mt-2 text-slate-300">
            {phase === 'idle' && (lang === 'ar' ? 'جاهز للإقلاع · 60% تنهار قبل 2.00x' : 'Ready for takeoff · 60% crash before 2.00x')}
            {phase === 'flying' && (lang === 'ar' ? 'اضغط سحب الأرباح قبل الانهيار' : 'Cash out before it crashes')}
            {phase === 'cashed_out' && (
              <span className="text-emerald-400 font-semibold">
                {lang === 'ar'
                  ? `ربحت ${formatEgp(lastPayout)} ج.م`
                  : `Cashed out +${formatEgp(lastPayout)} EGP`}
                {lastCrash ? ` · Round crashed at ${lastCrash.toFixed(2)}x` : ''}
              </span>
            )}
            {phase === 'crashed' && (
              <span className="text-red-400 font-semibold">
                {lang === 'ar' ? `انهارت عند ${lastCrash?.toFixed(2)}x` : `Crashed at ${lastCrash?.toFixed(2)}x`}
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
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3">
        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span>{lang === 'ar' ? 'قيمة الرهان (ج.م)' : 'Bet Amount (EGP)'}</span>
              <span className="font-mono-num">
                {minBet} – {maxBet}
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="number"
                disabled={phase === 'flying'}
                min={minBet}
                max={maxBet}
                value={betAmount}
                onChange={(e) => setBetAmount(e.target.value)}
                className="flex-1 h-12 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={phase === 'flying'}
                onClick={() => setBetAmount(String(Math.max(minBet, Math.round((Number(betAmount) || 50) / 2))))}
                className="h-12 px-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs font-mono-num text-slate-300 hover:text-white cursor-pointer"
              >
                ½
              </button>
              <button
                type="button"
                disabled={phase === 'flying'}
                onClick={() => setBetAmount(String(Math.min(maxBet, Math.round((Number(betAmount) || 50) * 2))))}
                className="h-12 px-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs font-mono-num text-slate-300 hover:text-white cursor-pointer"
              >
                2×
              </button>
            </div>
          </div>

          <div className="sm:w-52 flex items-end">
            {phase === 'flying' ? (
              <button
                type="button"
                onClick={cashOut}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] cursor-pointer"
                style={{ backgroundColor: '#F59E0B' }}
              >
                {lang === 'ar' ? 'سحب' : 'Cash Out'} · {formatEgp((Number(betAmount) || 0) * multiplier)}
              </button>
            ) : (
              <button
                type="button"
                onClick={startRound}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.98] cursor-pointer"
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
