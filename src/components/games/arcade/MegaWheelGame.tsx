import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { MEGA_WHEEL_SEGMENTS } from '../../../lib/engines';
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

const SEG_COLORS: Record<number, string> = {
  1: '#334155',
  2: '#10b981',
  5: '#3b82f6',
  10: '#8b5cf6',
  20: '#f59e0b',
  40: '#f43f5e',
};

const SEG_STOPS: Record<number, [string, string, string]> = {
  1: ['#475569', '#334155', '#0f172a'],
  2: ['#6ee7b7', '#10b981', '#064e3b'],
  5: ['#93c5fd', '#2563eb', '#1e3a8a'],
  10: ['#c4b5fd', '#7c3aed', '#3b0764'],
  20: ['#fde047', '#d97706', '#78350f'],
  40: ['#fda4af', '#e11d48', '#881337'],
};

export function MegaWheelGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [picked, setPicked] = useState(2);
  const [spinning, setSpinning] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  const [result, setResult] = useState<{ landed: number; won: boolean; payout: number } | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const animRef = useRef({
    ang: 0,
    startAng: 0,
    targetAng: 0,
    startTime: 0,
    duration: 3600,
    spinning: false,
    lastPeg: -1,
    clackerKick: 0,
    landedIdx: -1,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const a = animRef.current;

      if (a.spinning) {
        const p = Math.min(1, (now - a.startTime) / a.duration);
        const ease = 1 - Math.pow(1 - p, 4);
        a.ang = a.startAng + (a.targetAng - a.startAng) * ease;
        const segAng = (Math.PI * 2) / MEGA_WHEEL_SEGMENTS.length;
        const pegIdx = Math.floor(a.ang / segAng);
        if (pegIdx !== a.lastPeg) {
          a.lastPeg = pegIdx;
          a.clackerKick = 1;
          if (p < 0.94) sfx.click();
        }
        if (p >= 1) a.spinning = false;
      }
      if (a.clackerKick > 0) a.clackerKick = Math.max(0, a.clackerKick - dt * 11);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 360;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const r = 152;
      const segAngle = (Math.PI * 2) / MEGA_WHEEL_SEGMENTS.length;

      // Studio Brass Rim & Chasing Bulbs
      const bezelGrad = ctx.createRadialGradient(cx, cy, r - 8, cx, cy, r + 16);
      bezelGrad.addColorStop(0, '#090d14');
      bezelGrad.addColorStop(0.85, '#1e293b');
      bezelGrad.addColorStop(1, '#090d14');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      const chase = Math.floor(now / 95) % 27;
      for (let b = 0; b < 27; b++) {
        const ba = (b / 27) * Math.PI * 2;
        const lit = a.spinning ? b % 3 === chase % 3 : b % 2 === chase % 2;
        ctx.fillStyle = lit ? '#fef08a' : '#451a03';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ba) * (r + 7.5), cy + Math.sin(ba) * (r + 7.5), lit ? 2.8 : 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rotating 54-Segment Wheel with Volumetric Radial Shading
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a.ang);
      MEGA_WHEEL_SEGMENTS.forEach((val, idx) => {
        const a0 = idx * segAngle - Math.PI / 2 - segAngle / 2;
        const a1 = a0 + segAngle;
        const isWinner = !a.spinning && a.landedIdx === idx;
        const [cLight, cMid, cDeep] = SEG_STOPS[val] || SEG_STOPS[1];
        const segGrad = ctx.createRadialGradient(0, 0, 32, 0, 0, r);
        segGrad.addColorStop(0, cDeep);
        segGrad.addColorStop(0.68, cMid);
        segGrad.addColorStop(1, cLight);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, a0, a1);
        ctx.closePath();
        ctx.fillStyle = segGrad;
        ctx.fill();
        ctx.strokeStyle = isWinner ? '#fde047' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = isWinner ? 2.4 : 0.9;
        ctx.stroke();

        // Brass Pin at segment edge
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(Math.cos(a0) * (r - 3), Math.sin(a0) * (r - 3), 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(a0 + segAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 8.5px ui-monospace, monospace';
        ctx.fillText(String(val), r - 9, 0);
        ctx.restore();
      });
      ctx.restore();

      // Center Studio Hub with Specular Bevel
      const hubGrad = ctx.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, 38);
      hubGrad.addColorStop(0, '#1e293b');
      hubGrad.addColorStop(1, '#060a10');
      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = result ? SEG_COLORS[result.landed] || '#fde047' : '#fde047';
      ctx.font = '900 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(result ? `${result.landed}×` : '54', cx, cy);

      // Springy Flapper Clacker at 12 o'clock
      ctx.save();
      ctx.translate(cx, 12);
      ctx.rotate(-a.clackerKick * 0.42);
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(-11, -3);
      ctx.lineTo(11, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [result]);

  async function spin() {
    if (!user) return onNeedAuth();
    if (spinning) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setError('');
    setResult(null);
    setSpinning(true);
    sfx.spin();
    try {
      const res = await apiRequest<{
        segmentIndex: number;
        landedValue: number;
        won: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/megawheel/spin', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, pickedValue: picked }),
      });

      const segAng = (Math.PI * 2) / MEGA_WHEEL_SEGMENTS.length;
      const a = animRef.current;
      const desiredMod = (-res.segmentIndex * segAng) % (Math.PI * 2);
      const curMod = a.ang % (Math.PI * 2);
      let delta = desiredMod - curMod;
      while (delta < 0) delta += Math.PI * 2;

      a.startAng = a.ang;
      a.targetAng = a.ang + Math.PI * 2 * 5 + delta;
      a.startTime = performance.now();
      a.duration = 3600;
      a.spinning = true;
      a.landedIdx = res.segmentIndex;

      timerRef.current = window.setTimeout(() => {
        a.spinning = false;
        setSpinning(false);
        setResult({ landed: res.landedValue, won: res.won, payout: res.payoutAmount });
        setHistory((prev) => [res.landedValue, ...prev].slice(0, 12));
        if (res.won && res.landedValue >= 20) sfx.jackpot();
        else if (res.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, 3650);
    } catch (e) {
      setSpinning(false);
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={spinning} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-300">Pick Segment</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 5, 10, 20, 40].map((v) => (
              <button
                key={v}
                type="button"
                disabled={spinning}
                onClick={() => setPicked(v)}
                className={`h-11 rounded-xl border font-mono-num text-sm font-black cursor-pointer transition-all ${picked === v ? 'border-white scale-[1.03] shadow-lg' : 'border-white/10 opacity-80'}`}
                style={{ backgroundColor: SEG_COLORS[v], color: '#fff' }}
              >
                {v}×
              </button>
            ))}
          </div>
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button type="button" onClick={spin} disabled={spinning} className="w-full h-12 rounded-2xl pb-btn-amber text-sm font-black cursor-pointer">
          {spinning ? 'SPINNING WHEEL...' : `Spin for ${picked}×`}
        </button>
      </div>

      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-6 min-h-[400px] flex flex-col items-center justify-center gap-4 order-1 lg:order-2">
        {history.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {history.map((val, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md font-mono-num text-[11px] font-black text-white border border-white/20"
                style={{ backgroundColor: SEG_COLORS[val] || '#334155' }}
              >
                {val}×
              </span>
            ))}
          </div>
        )}
        <canvas ref={canvasRef} className="w-[300px] h-[300px] sm:w-[360px] sm:h-[360px]" />
        {result && (
          <div className={`font-mono-num text-lg font-black animate-pb-pop-in ${result.won ? 'text-emerald-300' : 'text-slate-400'}`}>
            {result.won ? `HIT ${result.landed}×! +${formatEgp(result.payout)} EGP` : `Landed ${result.landed}× · Try Again`}
          </div>
        )}
      </div>
    </div>
  );
}
