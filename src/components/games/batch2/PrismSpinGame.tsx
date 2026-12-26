import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { PRISM_MULTS, PRISM_SEGMENTS, type PrismColor } from '../../../lib/batch2Engines';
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

const COLOR_HEX: Record<PrismColor, string> = {
  teal: '#14b8a6',
  violet: '#8b5cf6',
  amber: '#f59e0b',
  gold: '#fde047',
};

const COLOR_STOPS: Record<PrismColor, [string, string, string]> = {
  teal: ['#5eead4', '#0d9488', '#064e3b'],
  violet: ['#c4b5fd', '#7c3aed', '#3b0764'],
  amber: ['#fcd34d', '#d97706', '#78350f'],
  gold: ['#fef9c3', '#facc15', '#a16207'],
};

export function PrismSpinGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [pick, setPick] = useState<PrismColor>('teal');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<PrismColor[]>([]);
  const [last, setLast] = useState<{ landed: PrismColor; multiplier: number; payout: number; won: boolean } | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef({ angle: 0, startAngle: 0, targetAngle: 0, startTime: 0, duration: 1900, spinning: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;

    const draw = (now: number) => {
      const a = animRef.current;
      if (a.spinning) {
        const p = Math.min(1, (now - a.startTime) / a.duration);
        const ease = 1 - Math.pow(1 - p, 4);
        a.angle = a.startAngle + (a.targetAngle - a.startAngle) * ease;
        if (p >= 1) a.spinning = false;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 340;
      if (canvas.width !== size * dpr) { canvas.width = size * dpr; canvas.height = size * dpr; }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const R = 138;
      const step = (Math.PI * 2) / PRISM_SEGMENTS.length;

      // Ambient halo
      const halo = ctx.createRadialGradient(cx, cy, R - 18, cx, cy, R + 28);
      halo.addColorStop(0, `${COLOR_HEX[pick]}30`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a.angle);
      PRISM_SEGMENTS.forEach((seg, i) => {
        const a0 = i * step - Math.PI / 2 - step / 2;
        const a1 = a0 + step;
        const [cLight, cMid, cDeep] = COLOR_STOPS[seg];
        const segGrad = ctx.createRadialGradient(0, 0, 26, 0, 0, R);
        segGrad.addColorStop(0, cDeep);
        segGrad.addColorStop(0.68, cMid);
        segGrad.addColorStop(1, cLight);

        ctx.fillStyle = segGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, a0, a1);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#070b12';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Rim gem dot
        const mid = (a0 + a1) / 2;
        ctx.fillStyle = seg === 'gold' ? '#1e1b08' : 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(Math.cos(mid) * (R - 14), Math.sin(mid) * (R - 14), seg === 'gold' ? 4.5 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // Brushed Metallic Outer Ring + Studs
      const rimGrad = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      rimGrad.addColorStop(0, '#e2e8f0');
      rimGrad.addColorStop(0.5, '#475569');
      rimGrad.addColorStop(1, '#f8fafc');
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 2, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 16; i++) {
        const ang = i * ((Math.PI * 2) / 16);
        ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * (R + 2), cy + Math.sin(ang) * (R + 2), 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner Hub Bevel
      const hubGrad = ctx.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, 44);
      hubGrad.addColorStop(0, '#1e293b');
      hubGrad.addColorStop(1, '#070b14');
      ctx.fillStyle = hubGrad;
      ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COLOR_HEX[pick];
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${PRISM_MULTS[pick]}×`, cx, cy);

      // Metallic Gold Clapper Pointer
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - R + 11);
      ctx.lineTo(cx - 12, cy - R - 14);
      ctx.lineTo(cx + 12, cy - R - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [pick]);

  async function spin() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setBusy(true); setError(''); sfx.spin();
    try {
      const res = await apiRequest<{
        index: number;
        landed: PrismColor;
        multiplier: number;
        won: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/colorwheel/spin', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, pick }),
      });

      const step = (Math.PI * 2) / PRISM_SEGMENTS.length;
      const cur = animRef.current.angle % (Math.PI * 2);
      const targetSlot = -(res.index * step);
      let delta = targetSlot - cur;
      while (delta < 0) delta += Math.PI * 2;
      animRef.current = {
        startAngle: animRef.current.angle,
        angle: animRef.current.angle,
        targetAngle: animRef.current.angle + Math.PI * 2 * 5 + delta,
        startTime: performance.now(),
        duration: 1900,
        spinning: true,
      };

      window.setTimeout(() => {
        setLast({ landed: res.landed, multiplier: res.multiplier, payout: res.payoutAmount, won: res.won });
        setHistory((prev) => [res.landed, ...prev].slice(0, 12));
        if (res.won && res.multiplier >= 50) sfx.jackpot();
        else if (res.won) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 1950);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); setBusy(false); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#13192b] to-[#080b14] border border-teal-400/30 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-300/40 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-teal-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Prism Spin</div>
            <div className="text-[10px] text-teal-300/80 uppercase tracking-wider">16 Segments · Gold 15×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-2 gap-2">
          {(['teal', 'violet', 'amber', 'gold'] as PrismColor[]).map((c) => (
            <button
              key={c}
              type="button"
              disabled={busy}
              onClick={() => setPick(c)}
              className={`h-11 rounded-xl border font-display text-xs font-black uppercase flex items-center justify-between px-3 cursor-pointer transition-all ${
                pick === c ? 'border-white scale-[1.03] shadow-lg' : 'border-white/10 opacity-75'
              }`}
              style={{ backgroundColor: `${COLOR_HEX[c]}30`, color: c === 'gold' ? '#fde047' : '#fff' }}
            >
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLOR_HEX[c] }} />
                {c}
              </span>
              <span className="font-mono-num">{PRISM_MULTS[c]}×</span>
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={spin}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-teal-300 to-cyan-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {busy ? 'SPINNING...' : `SPIN FOR ${PRISM_MULTS[pick]}×`}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_50%,#14223a_0%,#080c14_70%)] border border-white/15 p-6 flex flex-col items-center justify-center gap-3 order-1 lg:order-2">
        {history.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {history.map((c, idx) => (
              <span
                key={idx}
                className="w-3.5 h-3.5 rounded-full border border-white/30"
                style={{ backgroundColor: COLOR_HEX[c] }}
                title={c}
              />
            ))}
          </div>
        )}
        <canvas ref={canvasRef} className="w-[300px] h-[300px] sm:w-[340px] sm:h-[340px]" />
        {last && (
          <div className="text-center animate-pb-pop-in">
            <div className="text-xs font-black tracking-[0.2em] uppercase" style={{ color: COLOR_HEX[last.landed] }}>
              LANDED {last.landed}
            </div>
            <div className={`font-mono-num text-xl font-black ${last.won ? 'text-emerald-300' : 'text-slate-400'}`}>
              {last.won ? `+${formatEgp(last.payout)} EGP (${last.multiplier}×)` : 'No Match — Spin Again'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
