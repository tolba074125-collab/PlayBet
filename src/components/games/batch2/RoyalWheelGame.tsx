import { useEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { ROYAL_INNER, ROYAL_OUTER } from '../../../lib/batch2Engines';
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

export function RoyalWheelGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [spinning, setSpinning] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  const [res, setRes] = useState<{ outer: number; inner: number; mult: number; payout: number } | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const wheelRef = useRef({
    outerAng: 0,
    innerAng: 0,
    outerStart: 0,
    outerTarget: 0,
    innerStart: 0,
    innerTarget: 0,
    startTime: 0,
    duration: 2800,
    active: false,
    lastOuterPeg: -1,
    clackerKick: 0,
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
      const w = wheelRef.current;

      if (w.active) {
        const p = Math.min(1, (now - w.startTime) / w.duration);
        const ease = 1 - Math.pow(1 - p, 4);
        w.outerAng = w.outerStart + (w.outerTarget - w.outerStart) * ease;
        w.innerAng = w.innerStart + (w.innerTarget - w.innerStart) * ease;

        const seg = (Math.PI * 2) / ROYAL_OUTER.length;
        const pegBucket = Math.floor(w.outerAng / seg);
        if (pegBucket !== w.lastOuterPeg) {
          w.lastOuterPeg = pegBucket;
          w.clackerKick = 1;
          if (p < 0.92) sfx.click();
        }
        if (p >= 1) w.active = false;
      }
      if (w.clackerKick > 0) w.clackerKick = Math.max(0, w.clackerKick - dt * 10);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const S = 360;
      if (canvas.width !== S * dpr || canvas.height !== S * dpr) {
        canvas.width = S * dpr;
        canvas.height = S * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, S, S);
      const cx = S / 2;
      const cy = S / 2;
      const R = 154;
      const rIn = 94;

      // Ambient Brass Outer Frame + Animated Chase Bulbs
      const frameGrad = ctx.createRadialGradient(cx, cy, R - 10, cx, cy, R + 16);
      frameGrad.addColorStop(0, '#120a02');
      frameGrad.addColorStop(1, '#3b2104');
      ctx.fillStyle = frameGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();

      const chaseIdx = Math.floor(now / 110) % 24;
      for (let b = 0; b < 24; b++) {
        const ang = (b / 24) * Math.PI * 2;
        const lit = w.active ? (b % 3 === chaseIdx % 3) : (b % 2 === chaseIdx % 2);
        ctx.fillStyle = lit ? '#fef08a' : '#78350f';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * (R + 7), cy + Math.sin(ang) * (R + 7), lit ? 3.2 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer Gold Prize Ring with Radial Shading
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(w.outerAng);
      ROYAL_OUTER.forEach((m, i) => {
        const a0 = (i * Math.PI * 2) / ROYAL_OUTER.length - Math.PI / 2;
        const a1 = a0 + (Math.PI * 2) / ROYAL_OUTER.length;
        const [cDeep, cLight] =
          m === 0
            ? ['#0f172a', '#334155']
            : m >= 25
              ? ['#78350f', '#f59e0b']
              : m >= 5
                ? ['#064e3b', '#10b981']
                : ['#1e293b', '#475569'];
        const segGrad = ctx.createRadialGradient(0, 0, rIn, 0, 0, R);
        segGrad.addColorStop(0, cDeep);
        segGrad.addColorStop(1, cLight);

        ctx.fillStyle = segGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, a0, a1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Brass Peg Pin on Divider
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(Math.cos(a0) * (R - 5), Math.sin(a0) * (R - 5), 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate((a0 + a1) / 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m === 0 ? '×0' : `${m}×`, R * 0.79, 0);
        ctx.restore();
      });
      ctx.restore();

      // Inner Counter-Rotating Boost Ring with Radial Depth
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(w.innerAng);
      ROYAL_INNER.forEach((m, i) => {
        const a0 = (i * Math.PI * 2) / ROYAL_INNER.length - Math.PI / 2;
        const a1 = a0 + (Math.PI * 2) / ROYAL_INNER.length;
        const [cDeep, cLight] =
          m >= 10
            ? ['#881337', '#f43f5e']
            : m >= 3
              ? ['#3b0764', '#8b5cf6']
              : ['#083344', '#06b6d4'];
        const inGrad = ctx.createRadialGradient(0, 0, 28, 0, 0, rIn);
        inGrad.addColorStop(0, cDeep);
        inGrad.addColorStop(1, cLight);

        ctx.fillStyle = inGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rIn, a0, a1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.save();
        ctx.rotate((a0 + a1) / 2);
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${m}×`, rIn * 0.7, 0);
        ctx.restore();
      });
      ctx.restore();

      // Center Crown Hub with Specular Shine
      const hubGrad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, 34);
      hubGrad.addColorStop(0, '#fef9c3');
      hubGrad.addColorStop(0.55, '#f59e0b');
      hubGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#451a03';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×', cx, cy + 1);

      // Springy Top Pointer Flapper
      ctx.save();
      ctx.translate(cx, 12);
      ctx.rotate(-w.clackerKick * 0.36);
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.lineTo(-11, -4);
      ctx.lineTo(11, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function spin() {
    if (!user) return onNeedAuth();
    if (spinning) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setSpinning(true);
    setRes(null);
    setError('');
    sfx.spin();

    try {
      const r = await apiRequest<{
        outerIdx: number;
        innerIdx: number;
        outerMult: number;
        innerMult: number;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/wheelofgold/spin', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });

      const segOuter = (Math.PI * 2) / ROYAL_OUTER.length;
      const segInner = (Math.PI * 2) / ROYAL_INNER.length;
      const w = wheelRef.current;

      const desiredOuterMod = (-(r.outerIdx + 0.5) * segOuter) % (Math.PI * 2);
      const curOuterMod = w.outerAng % (Math.PI * 2);
      let dOuter = desiredOuterMod - curOuterMod;
      while (dOuter < 0) dOuter += Math.PI * 2;

      const desiredInnerMod = (-(r.innerIdx + 0.5) * segInner) % (Math.PI * 2);
      const curInnerMod = w.innerAng % (Math.PI * 2);
      let dInner = desiredInnerMod - curInnerMod;
      while (dInner > 0) dInner -= Math.PI * 2;

      w.outerStart = w.outerAng;
      w.outerTarget = w.outerAng + Math.PI * 2 * 5 + dOuter;
      w.innerStart = w.innerAng;
      w.innerTarget = w.innerAng - Math.PI * 2 * 6 + dInner;
      w.startTime = performance.now();
      w.duration = 2800;
      w.active = true;

      timerRef.current = window.setTimeout(() => {
        w.active = false;
        setSpinning(false);
        setRes({ outer: r.outerMult, inner: r.innerMult, mult: r.multiplier, payout: r.payoutAmount });
        setHistory((prev) => [r.multiplier, ...prev].slice(0, 10));
        if (r.multiplier >= 25) sfx.jackpot();
        else if (r.multiplier > 0) sfx.win();
        else sfx.loss();
        onBalanceUpdate(r.user, r.fairness);
        onOpenFairness(r.fairness);
      }, 2860);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setSpinning(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#2b1e07] to-[#0f0a03] border border-amber-300/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center">
            <Crown className="w-4 h-4 text-amber-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Royal Wheel X</div>
            <div className="text-[10px] text-amber-300/80 uppercase tracking-wider">Dual-Ring · Max 10,000×</div>
          </div>
        </div>
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={spinning} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <p className="text-[11px] text-slate-300/85 leading-relaxed">
          Outer prize multiplies against Inner boost ring! Hit <strong className="text-amber-300">100× × 100×</strong> for the legendary 10,000× jackpot.
        </p>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button
          type="button"
          onClick={spin}
          disabled={spinning}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-200 to-amber-600 text-amber-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {spinning ? 'SPINNING DUAL RINGS...' : 'SPIN DUAL WHEEL'}
        </button>
      </div>
      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_50%,#3b2609_0%,#0c0803_72%)] border-2 border-amber-300/35 p-6 flex flex-col items-center justify-center gap-3 order-1 lg:order-2">
        {history.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {history.map((m, idx) => (
              <span
                key={idx}
                className={`px-2 py-0.5 rounded-md font-mono-num text-[11px] font-black border ${
                  m >= 10
                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                    : m > 0
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.04] border-white/10 text-slate-400'
                }`}
              >
                {m}×
              </span>
            ))}
          </div>
        )}
        <canvas ref={canvasRef} className="w-[310px] h-[310px] sm:w-[360px] sm:h-[360px]" />
        {res && (
          <div className={`font-mono-num text-xl font-black animate-pb-pop-in ${res.mult > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
            {res.outer}× × {res.inner}× = {res.mult}× {res.mult > 0 ? `(+${formatEgp(res.payout)} EGP)` : '· Spin Again'}
          </div>
        )}
      </div>
    </div>
  );
}
