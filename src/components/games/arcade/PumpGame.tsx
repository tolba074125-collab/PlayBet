import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Wind } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { pumpMultiplierAtStep, type PumpRisk } from '../../../lib/engines';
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

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  life: number;
}

export function PumpGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [risk, setRisk] = useState<PumpRisk>('high');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'active' | 'popped' | 'cashed'>('idle');
  const [busy, setBusy] = useState(false);
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stRef = useRef({
    step: 0,
    visualScale: 1,
    targetScale: 1,
    mult: 1,
    status: 'idle' as 'idle' | 'active' | 'popped' | 'cashed',
    pumpKick: 0,
    shards: [] as Shard[],
  });

  useEffect(() => {
    const s = stRef.current;
    if (step > s.step) s.pumpKick = 1;
    s.step = step;
    s.mult = mult;
    s.status = status;
    s.targetScale = 0.72 + Math.min(11, step) * 0.1;
    if (status === 'popped') {
      const cols = ['#fb7185', '#f43f5e', '#fde047', '#ffffff', '#f97316'];
      for (let i = 0; i < 48; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 290;
        s.shards.push({
          x: 0,
          y: -15,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 60,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 10,
          size: 5 + Math.random() * 11,
          color: cols[i % cols.length],
          life: 0,
        });
      }
    }
  }, [step, mult, status]);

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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(300, Math.round(rect.width));
      const H = Math.max(320, Math.round(rect.height));
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = stRef.current;
      s.visualScale += (s.targetScale - s.visualScale) * Math.min(1, dt * 8);
      s.pumpKick = Math.max(0, s.pumpKick - dt * 3.8);

      ctx.save();
      ctx.scale(dpr, dpr);

      // Rich industrial pressurized lab background
      const heat = Math.min(1, s.step / 10);
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bg.addColorStop(0, heat > 0.65 ? '#4c0519' : heat > 0.35 ? '#3b1f0b' : '#0b2f3d');
      bg.addColorStop(0.55, '#0b1420');
      bg.addColorStop(1, '#04070d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle radial grid rings
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let r = 60; r <= 320; r += 65) {
        ctx.beginPath();
        ctx.arc(W * 0.5, H * 0.42, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      const bx = W * 0.5;
      const by = H * 0.42;
      const pumpY = H - 62;

      // Air nozzle hose connecting compressor to balloon knot
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 120, pumpY + 8);
      ctx.quadraticCurveTo(bx - 40, pumpY + 26, bx, by + 90);
      ctx.stroke();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Pressure Nozzle Stand
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx - 30, pumpY - 12, 60, 28, 8);
      ctx.fill();
      ctx.stroke();

      // Animated Air Compressor Handle (left)
      const compX = bx - 135;
      const pistonDrop = s.pumpKick * 22;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(compX - 24, pumpY - 34, 48, 52, 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(compX, pumpY - 34);
      ctx.lineTo(compX, pumpY - 64 + pistonDrop);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(compX - 26, pumpY - 72 + pistonDrop, 52, 12, 6);
      ctx.fill();

      // Analog Pressure Gauge (right)
      const gx = bx + 135;
      const gy = pumpY - 18;
      const gr = 38;
      ctx.fillStyle = '#0b121c';
      ctx.strokeStyle = heat > 0.65 ? '#f43f5e' : '#facc15';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Colored arc track
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 10, Math.PI * 0.75, Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 10, Math.PI * 1.45, Math.PI * 1.9);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 10, Math.PI * 1.9, Math.PI * 2.25);
      ctx.stroke();

      // Needle
      const needleAng = Math.PI * 0.75 + heat * Math.PI * 1.5 + (s.status === 'active' ? Math.sin(now * 0.03) * 0.04 : 0);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(needleAng) * (gr - 11), gy + Math.sin(needleAng) * (gr - 11));
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();

      // 3D Glossy Latex Balloon
      if (s.status !== 'popped') {
        const wobble = s.status === 'active' ? Math.sin(now * 0.008) * 3 : 0;
        const shakeX = s.step >= 6 && s.status === 'active' ? (Math.random() - 0.5) * (s.step - 4) * 1.6 : 0;
        const rx = 56 * s.visualScale + wobble * 0.7;
        const ry = 66 * s.visualScale - wobble * 0.5;

        ctx.save();
        ctx.translate(bx + shakeX, by);

        // Ambient glow behind balloon
        const glowColor = heat > 0.65 ? 'rgba(244,63,94,0.62)' : heat > 0.35 ? 'rgba(249,115,22,0.52)' : 'rgba(16,185,129,0.5)';
        const glow = ctx.createRadialGradient(0, 0, rx * 0.4, 0, 0, rx * 1.8);
        glow.addColorStop(0, glowColor);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, rx * 1.8, 0, Math.PI * 2);
        ctx.fill();

        // Knot
        const baseColor = heat > 0.65 ? '#e11d48' : heat > 0.35 ? '#ea580c' : '#0d9488';
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.moveTo(-10, ry - 4);
        ctx.lineTo(10, ry - 4);
        ctx.lineTo(6, ry + 11);
        ctx.lineTo(-6, ry + 11);
        ctx.closePath();
        ctx.fill();

        // Balloon body
        const bGrad = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, rx * 0.08, 0, 0, ry * 1.15);
        if (heat > 0.65) {
          bGrad.addColorStop(0, '#ffe4e6');
          bGrad.addColorStop(0.32, '#fb7185');
          bGrad.addColorStop(0.75, '#be123c');
          bGrad.addColorStop(1, '#4c0519');
        } else if (heat > 0.35) {
          bGrad.addColorStop(0, '#fef3c7');
          bGrad.addColorStop(0.32, '#fb923c');
          bGrad.addColorStop(0.75, '#c2410c');
          bGrad.addColorStop(1, '#431407');
        } else {
          bGrad.addColorStop(0, '#ccfbf1');
          bGrad.addColorStop(0.32, '#2dd4bf');
          bGrad.addColorStop(0.75, '#0f766e');
          bGrad.addColorStop(1, '#042f2e');
        }
        ctx.fillStyle = bGrad;
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp specular reflection shine arc
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.36, -ry * 0.34, rx * 0.16, ry * 0.32, 0.45, 0, Math.PI * 2);
        ctx.fill();

        // Multiplier text right on balloon face
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 10;
        ctx.font = `900 ${Math.round(28 + s.visualScale * 10)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${s.mult.toFixed(2)}×`, 0, -2);
        ctx.shadowBlur = 0;

        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillText(`PRESSURE ${Math.min(100, s.step * 9)}%`, 0, 26);

        ctx.restore();
      } else {
        // Burst flash & title
        ctx.fillStyle = '#fda4af';
        ctx.font = '900 42px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('POPPED!', bx, by);
      }

      // Flying latex shards
      for (let i = s.shards.length - 1; i >= 0; i--) {
        const p = s.shards[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
        p.rot += p.vr * dt;
        const alpha = Math.max(0, 1 - p.life / 1.1);
        if (alpha <= 0) {
          s.shards.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(bx + p.x, by + p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function start() {
    if (!user) return onNeedAuth();
    setBusy(true); setError(''); sfx.click();
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/pump/start', {
        method: 'POST', body: JSON.stringify({ betAmount: bet, risk }),
      });
      stRef.current.shards = [];
      setRoundId(res.roundId); setStep(0); setMult(1); setPayout(0); setStatus('active');
      onBalanceUpdate(res.user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setBusy(false); }
  }

  async function inflate() {
    if (!roundId || busy) return;
    setBusy(true); sfx.inhale();
    try {
      const res = await apiRequest<{ status: string; step: number; multiplier?: number; payoutAmount?: number; fairness?: FairnessLog; user?: PublicUser }>('/api/games/pump/inflate', {
        method: 'POST', body: JSON.stringify({ roundId }),
      });
      if (res.status === 'popped') {
        sfx.boom(); setStatus('popped'); setRoundId(null); setStep(res.step);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else if (res.status === 'cashed_out') {
        sfx.jackpot(); setStatus('cashed'); setRoundId(null); setStep(res.step);
        setMult(res.multiplier ?? 1); setPayout(res.payoutAmount ?? 0);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
      } else {
        sfx.gem(); setStep(res.step); setMult(res.multiplier ?? 1);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setBusy(false); }
  }

  async function cashout() {
    if (!roundId || step === 0 || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/pump/cashout', {
        method: 'POST', body: JSON.stringify({ roundId }),
      });
      sfx.win(); setStatus('cashed'); setRoundId(null); setMult(res.multiplier); setPayout(res.payoutAmount);
      onBalanceUpdate(res.user, res.fairness);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setBusy(false); }
  }

  const nextMult = pumpMultiplierAtStep(risk, step + 1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#1a1627] to-[#0c0d16] border border-rose-400/25 shadow-2xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-300/40 flex items-center justify-center">
            <Wind className="w-4 h-4 text-rose-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Turbo Pump</div>
            <div className="text-[10px] text-rose-300/80 uppercase font-semibold tracking-wider">Pressurized Lab</div>
          </div>
        </div>
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'active'} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="grid grid-cols-4 gap-1 bg-black/40 p-1 rounded-2xl border border-white/10">
          {(['low', 'medium', 'high', 'expert'] as PumpRisk[]).map((r) => (
            <button
              key={r}
              type="button"
              disabled={status === 'active'}
              onClick={() => setRisk(r)}
              className={`h-9 rounded-xl text-[10px] font-black capitalize cursor-pointer ${
                risk === r ? 'bg-rose-500 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        {status === 'active' ? (
          <div className="space-y-2.5">
            <button type="button" onClick={inflate} disabled={busy} className="w-full h-13 rounded-2xl bg-gradient-to-b from-rose-400 to-red-600 text-white font-display text-base font-black shadow-[0_0_24px_rgba(244,63,94,0.45)] active:scale-[0.98] cursor-pointer">
              PUMP · NEXT {nextMult.toFixed(2)}×
            </button>
            <button type="button" onClick={cashout} disabled={busy || step === 0} className="w-full h-11 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 font-black text-xs disabled:opacity-40 cursor-pointer">
              CASH OUT · {formatEgp(bet * mult)} EGP
            </button>
          </div>
        ) : (
          <button type="button" onClick={start} disabled={busy} className="w-full h-13 rounded-2xl bg-gradient-to-b from-emerald-300 to-teal-600 text-[#032116] font-display text-base font-black shadow-[0_0_24px_rgba(45,212,191,0.4)] cursor-pointer">
            INFLATE BALLOON
          </button>
        )}
        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Watch the pressure gauge needle carefully.</span>
        </div>
      </div>

      <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border-2 border-rose-400/30 shadow-2xl order-1 lg:order-2 min-h-[360px] sm:min-h-[410px]">
        <canvas ref={canvasRef} className="block w-full h-[360px] sm:h-[420px]" />
        {status === 'cashed' && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-5 py-2 rounded-full bg-emerald-400 text-[#032116] font-mono-num text-base font-black shadow-2xl animate-pb-pop-in">
            +{formatEgp(payout)} EGP ({mult.toFixed(2)}×)
          </div>
        )}
      </div>
    </div>
  );
}
