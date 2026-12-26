import { useEffect, useRef, useState } from 'react';
import { Flame, Pickaxe } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { GOLD_MINE_MULTS } from '../../../lib/batch2Engines';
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

interface MineParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  life: number;
  maxLife: number;
  kind: 'spark' | 'gold' | 'rock' | 'dust';
}

interface Boulder {
  x: number;
  y: number;
  vy: number;
  r: number;
  rot: number;
}

export function GoldMineGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [depth, setDepth] = useState(0);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'collapsed' | 'won'>('idle');
  const [busy, setBusy] = useState(false);
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef({
    depth: 0,
    status: 'idle' as 'idle' | 'playing' | 'collapsed' | 'won',
    pickAngle: -0.35,
    swingT: 0,
    swinging: false,
    shake: 0,
    particles: [] as MineParticle[],
    boulders: [] as Boulder[],
  });

  useEffect(() => {
    simRef.current.depth = depth;
    simRef.current.status = status;
  }, [depth, status]);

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
      const W = Math.max(320, Math.round(rect.width));
      const H = 330;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = simRef.current;
      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3.5);
      if (s.swinging) {
        s.swingT = Math.min(1, s.swingT + dt * 5.2);
        // Backswing then fast snap into ore wall
        s.pickAngle = s.swingT < 0.35
          ? -0.35 - (s.swingT / 0.35) * 0.9
          : -1.25 + ((s.swingT - 0.35) / 0.65) * 1.85;
        if (s.swingT >= 1) {
          s.swinging = false;
          s.pickAngle = -0.35;
        }
      } else {
        s.pickAngle = -0.35 + Math.sin(now * 0.003) * 0.04;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake * 14, (Math.random() - 0.5) * s.shake * 14);
      }

      // 1. Underground Cavern Backdrop
      const cavGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 25, W * 0.5, H * 0.5, W * 0.72);
      cavGrad.addColorStop(0, '#36220f');
      cavGrad.addColorStop(0.6, '#180f08');
      cavGrad.addColorStop(1, '#090604');
      ctx.fillStyle = cavGrad;
      ctx.fillRect(0, 0, W, H);

      // 2. Mine Timber Frame + Warm Oil Lanterns
      ctx.fillStyle = '#2d1a0d';
      ctx.fillRect(0, 0, 22, H);
      ctx.fillRect(W - 22, 0, 22, H);
      ctx.fillRect(0, 0, W, 18);

      for (const lx of [52, W - 52]) {
        const sway = Math.sin(now * 0.002 + lx) * 2.5;
        const glow = ctx.createRadialGradient(lx + sway, 46, 2, lx + sway, 46, 72);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx + sway, 46, 72, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#78716c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, 18);
        ctx.lineTo(lx + sway, 36);
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.roundRect(lx + sway - 6, 36, 12, 16, 4);
        ctx.fill();
      }

      // 3. Sculpted Rock Ore Formation with Deepening Gold Veins
      const cx = W * 0.5;
      const cy = H * 0.54;
      const rockR = 88;

      ctx.save();
      ctx.translate(cx, cy);
      const rockGrad = ctx.createRadialGradient(-24, -28, 12, 0, 0, rockR + 14);
      rockGrad.addColorStop(0, '#57534e');
      rockGrad.addColorStop(0.55, '#292524');
      rockGrad.addColorStop(1, '#0c0a09');
      ctx.fillStyle = rockGrad;
      ctx.strokeStyle = s.status === 'collapsed' ? '#f43f5e' : 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const verts = 11;
      for (let i = 0; i < verts; i++) {
        const ang = (i / verts) * Math.PI * 2;
        const rad = rockR + (i % 2 === 0 ? 8 : -7);
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad * 0.92;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Molten Gold Seams inside rock face (brighten & widen with depth)
      if (s.status !== 'collapsed') {
        const glowAlpha = 0.45 + Math.min(0.55, s.depth * 0.06);
        ctx.strokeStyle = `rgba(253, 224, 71, ${glowAlpha})`;
        ctx.lineWidth = 3 + s.depth * 0.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-64, -12);
        ctx.lineTo(-22, -26);
        ctx.lineTo(4, 4);
        ctx.lineTo(42, -16);
        ctx.lineTo(66, 8);
        ctx.stroke();

        ctx.lineWidth = 2 + s.depth * 0.4;
        ctx.beginPath();
        ctx.moveTo(-30, -52);
        ctx.lineTo(-6, -12);
        ctx.lineTo(-14, 34);
        ctx.lineTo(28, 56);
        ctx.stroke();

        // Embedded shining gold nuggets
        const nuggets = [
          [-22, -26, 6 + s.depth * 0.5],
          [4, 4, 8 + s.depth * 0.6],
          [42, -16, 5 + s.depth * 0.45],
          [-14, 34, 5 + s.depth * 0.4],
        ];
        for (const [nx, ny, nr] of nuggets) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(nx, ny, nr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 4. Articulated Forged Pickaxe Swinging into Ore Face
      ctx.save();
      ctx.translate(cx + 58, cy + 16);
      ctx.rotate(s.pickAngle);
      // Hickory handle
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.lineTo(-16, -42);
      ctx.stroke();
      // Steel pick head
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-46, -24);
      ctx.quadraticCurveTo(-16, -46, 12, -30);
      ctx.stroke();
      ctx.restore();

      // 5. Falling Boulders on Collapse
      for (const b of s.boulders) {
        b.y = Math.min(H - b.r, b.y + b.vy * dt);
        b.vy += 480 * dt;
        b.rot += dt * 3;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = '#44403c';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 6. Sparks, Flying Gold Nuggets & Rock Chips
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'dust' ? 20 : 340) * dt;
        p.rot += p.vr * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          s.particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.kind === 'gold') {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.8);
        } else if (p.kind === 'spark') {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.kind === 'dust' ? '#a8a29e' : '#57534e';
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        }
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  function spawnStrikeFx(collapsed: boolean) {
    const canvas = canvasRef.current;
    const W = canvas ? canvas.getBoundingClientRect().width : 520;
    const cx = W * 0.5;
    const cy = 330 * 0.54;
    const s = simRef.current;
    s.swinging = true;
    s.swingT = 0;
    s.shake = collapsed ? 1.2 : 0.45;

    if (collapsed) {
      for (let i = 0; i < 8; i++) {
        s.boulders.push({
          x: cx + (Math.random() - 0.5) * 190,
          y: -20 - Math.random() * 70,
          vy: 140 + Math.random() * 140,
          r: 14 + Math.random() * 14,
          rot: Math.random() * Math.PI,
        });
      }
      for (let i = 0; i < 32; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 180;
        s.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 40,
          size: 5 + Math.random() * 8,
          rot: Math.random() * Math.PI,
          vr: 5,
          life: 0,
          maxLife: 0.9,
          kind: i % 2 === 0 ? 'dust' : 'rock',
        });
      }
    } else {
      for (let i = 0; i < 24; i++) {
        const a = -Math.PI + Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 210;
        s.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 80,
          size: i % 3 === 0 ? 7 : 3.2,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 12,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.25,
          kind: i % 3 === 0 ? 'gold' : i % 2 === 0 ? 'spark' : 'rock',
        });
      }
    }
  }

  async function startDig() {
    if (!user) return onNeedAuth();
    setBusy(true);
    setError('');
    setPayout(0);
    simRef.current.boulders = [];
    simRef.current.particles = [];
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/goldmine/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });
      setRoundId(res.roundId);
      setDepth(0);
      setMult(1);
      setStatus('playing');
      sfx.click();
      onBalanceUpdate(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
    setBusy(false);
  }

  async function digDeeper() {
    if (!roundId || busy) return;
    setBusy(true);
    setError('');
    sfx.whoosh();
    try {
      const res = await apiRequest<{
        status: 'safe' | 'collapsed' | 'cashed_out';
        step: number;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/goldmine/dig', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      spawnStrikeFx(res.status === 'collapsed');
      if (res.status === 'collapsed') {
        setDepth(res.step);
        setStatus('collapsed');
        setRoundId(null);
        sfx.boom();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else if (res.status === 'cashed_out') {
        setDepth(res.step);
        setMult(res.multiplier ?? mult);
        setPayout(res.payoutAmount ?? 0);
        setStatus('won');
        setRoundId(null);
        sfx.jackpot();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else {
        setDepth(res.step);
        setMult(res.multiplier ?? mult);
        sfx.gem();
        onBalanceUpdate(res.user);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
    setBusy(false);
  }

  async function cashout() {
    if (!roundId || depth === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/goldmine/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      setMult(res.multiplier);
      setPayout(res.payoutAmount);
      setStatus('won');
      setRoundId(null);
      sfx.win();
      onBalanceUpdate(res.user, res.fairness);
      onOpenFairness(res.fairness);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
    setBusy(false);
  }

  const nextMult = GOLD_MINE_MULTS[Math.min(GOLD_MINE_MULTS.length - 1, depth)];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#2b1d11] to-[#120b06] border border-amber-500/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center">
            <Pickaxe className="w-4 h-4 text-amber-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Gold Rush Mine</div>
            <div className="text-[10px] text-amber-300/80 uppercase tracking-wider">10 Gold Veins · Max 2,000×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'playing' || busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'playing' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={digDeeper}
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-orange-600 text-amber-950 font-display text-sm font-black shadow-xl cursor-pointer active:scale-[0.98]"
            >
              {busy ? 'SWINGING PICKAXE...' : `STRIKE VEIN ${depth + 1} (${nextMult}×)`}
            </button>
            <button
              type="button"
              onClick={cashout}
              disabled={depth === 0 || busy}
              className="w-full h-11 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 disabled:opacity-40 text-slate-950 font-display text-xs font-black cursor-pointer"
            >
              {depth > 0 ? `BANK ${formatEgp(bet * mult)} EGP` : 'DIG AT LEAST 1 VEIN'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={startDig}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-600 text-amber-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
          >
            {status === 'idle' ? 'ENTER MINE SHAFT' : 'DIG AGAIN'}
          </button>
        )}

        {(status === 'won' || status === 'collapsed') && (
          <div className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${status === 'won' ? 'bg-emerald-500/15 border-emerald-400/40' : 'bg-rose-500/15 border-rose-400/40'}`}>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {status === 'won' ? 'GOLD BANKED' : `CAVE-IN AT DEPTH ${depth}`}
            </div>
            <div className={`font-mono-num text-2xl font-black ${status === 'won' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'won' ? `+${formatEgp(payout)} EGP (${mult}×)` : '0.00 EGP'}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-amber-400/30 bg-[#090604] shadow-2xl flex flex-col justify-between order-1 lg:order-2">
        <div className="px-4 py-2.5 bg-black/55 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300">
            <Flame className="w-4 h-4 animate-pulse" />
            <span className="font-mono-num text-xs font-black tracking-wider">SHAFT DEPTH {depth} / 10</span>
          </div>
          <div className="font-mono-num text-base sm:text-lg font-black text-amber-200">
            {status === 'collapsed' ? 'TUNNEL COLLAPSED' : `${mult.toFixed(2)}×`}
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onClick={() => {
            if (status === 'playing' && !busy) void digDeeper();
          }}
          className={`block w-full h-[330px] ${status === 'playing' && !busy ? 'cursor-pointer' : 'cursor-default'}`}
        />

        <div className="p-3 bg-black/70 border-t border-white/10 grid grid-cols-5 sm:grid-cols-10 gap-1.5">
          {GOLD_MINE_MULTS.map((m, i) => {
            const step = i + 1;
            const cleared = depth >= step && status !== 'collapsed';
            const crashedHere = status === 'collapsed' && depth === step;
            const active = status === 'playing' && depth + 1 === step;
            return (
              <div
                key={m}
                className={`rounded-xl py-1.5 text-center font-mono-num text-[10px] font-black border transition-all ${
                  crashedHere
                    ? 'bg-rose-600/40 border-rose-400 text-rose-100'
                    : cleared
                      ? 'bg-emerald-500/35 border-emerald-300 text-emerald-100'
                      : active
                        ? 'bg-amber-400 text-amber-950 border-white shadow-[0_0_12px_rgba(251,191,36,0.75)]'
                        : 'bg-black/45 border-white/10 text-slate-400'
                }`}
              >
                {m >= 1000 ? `${m / 1000}K×` : `${m}×`}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
