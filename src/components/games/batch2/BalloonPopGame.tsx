import { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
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

const BALLOON_PALETTE = [
  { hi: '#fecdd3', mid: '#f43f5e', dark: '#9f1239' },
  { hi: '#bae6fd', mid: '#0ea5e9', dark: '#0369a1' },
  { hi: '#fef08a', mid: '#f59e0b', dark: '#b45309' },
  { hi: '#a7f3d0', mid: '#10b981', dark: '#047857' },
  { hi: '#ddd6fe', mid: '#8b5cf6', dark: '#5b21b6' },
  { hi: '#fbcfe8', mid: '#ec4899', dark: '#9d174d' },
];

interface BurstShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DartShot {
  targetIdx: number;
  tx: number;
  ty: number;
  t: number;
  active: boolean;
}

export function BalloonPopGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [busy, setBusy] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState<{
    chosen: number;
    multipliers: number[];
    multiplier: number;
    payout: number;
    poppedBomb: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const simRef = useRef({
    hovered: null as number | null,
    round: null as { chosen: number; multipliers: number[]; multiplier: number; poppedBomb: boolean } | null,
    dart: null as DartShot | null,
    shards: [] as BurstShard[],
    clouds: [
      { x: 0.15, y: 0.18, s: 1.0, spd: 0.012 },
      { x: 0.58, y: 0.12, s: 0.85, spd: 0.008 },
      { x: 0.82, y: 0.78, s: 1.1, spd: 0.01 },
    ],
    centers: Array.from({ length: 6 }, () => ({ x: 0, y: 0, r: 38 })),
  });

  useEffect(() => {
    simRef.current.hovered = hovered;
  }, [hovered]);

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

    const drawCloud = (cx: number, cy: number, s: number) => {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 24 * s, cy + 5 * s, 28 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 26 * s, cy + 6 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width));
      const H = 390;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = simRef.current;
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Vibrant Sky Gradient + Sun Halo
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#074375');
      sky.addColorStop(0.52, '#1875b8');
      sky.addColorStop(1, '#5fb2e6');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const sun = ctx.createRadialGradient(W - 60, 46, 6, W - 60, 46, 120);
      sun.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      sun.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(W - 60, 46, 120, 0, Math.PI * 2);
      ctx.fill();

      // Drifting Clouds
      for (const cl of s.clouds) {
        cl.x = (cl.x + dt * cl.spd) % 1.2;
        drawCloud((cl.x - 0.1) * W, cl.y * H, cl.s);
      }

      // 2. Six Floating Wind-Swaying Balloons (2x3 Grid)
      const cols = 3;
      const padX = Math.max(66, W * 0.18);
      const spanX = W - padX * 2;
      const colW = spanX / (cols - 1);

      for (let i = 0; i < 6; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const swayX = Math.sin(now * 0.0018 + i * 1.3) * 7;
        const bobY = Math.cos(now * 0.0022 + i * 1.9) * 8;
        const bx = padX + col * colW + swayX;
        const by = (row === 0 ? 102 : 244) + bobY;
        const rx = 34;
        const ry = 42;
        s.centers[i] = { x: bx, y: by, r: 44 };

        const rev = s.round;
        const isPicked = rev && rev.chosen === i;
        const mult = rev ? rev.multipliers[i] : null;
        const pal = BALLOON_PALETTE[i];

        if (rev && isPicked) {
          // Burst Prize Badge floating in sky
          ctx.save();
          ctx.translate(bx, by);
          ctx.fillStyle = mult && mult >= 25 ? '#facc15' : mult && mult >= 1 ? '#10b981' : mult && mult > 0 ? '#bae6fd' : '#e11d48';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(-42, -32, 84, 64, 16);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = mult === 0 ? '#ffffff' : '#062019';
          ctx.font = '900 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(mult === 0 ? 'EMPTY POP' : 'HIT!', 0, -13);
          ctx.font = '900 20px ui-monospace, monospace';
          ctx.fillText(`${mult}×`, 0, 10);
          ctx.restore();
        } else {
          // Curved String
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(bx, by + ry + 6);
          ctx.quadraticCurveTo(bx - swayX * 1.4, by + ry + 26, bx + swayX * 0.6, by + ry + 48);
          ctx.stroke();

          // Balloon Knot
          ctx.fillStyle = pal.dark;
          ctx.beginPath();
          ctx.moveTo(bx - 5, by + ry + 7);
          ctx.lineTo(bx + 5, by + ry + 7);
          ctx.lineTo(bx, by + ry - 2);
          ctx.closePath();
          ctx.fill();

          // Glossy 3D Latex Sphere
          ctx.save();
          ctx.globalAlpha = rev ? 0.68 : 1;
          const bGrad = ctx.createRadialGradient(bx - rx * 0.35, by - ry * 0.35, 3, bx, by, ry * 1.15);
          bGrad.addColorStop(0, pal.hi);
          bGrad.addColorStop(0.42, pal.mid);
          bGrad.addColorStop(1, pal.dark);
          ctx.fillStyle = bGrad;
          ctx.strokeStyle = s.hovered === i ? '#ffffff' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = s.hovered === i ? 3 : 1.5;
          ctx.beginPath();
          ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Specular Highlight
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.ellipse(bx - 12, by - 14, 6, 13, 0.45, 0, Math.PI * 2);
          ctx.fill();

          // Label / Revealed Value
          ctx.fillStyle = '#ffffff';
          ctx.font = rev ? '900 16px ui-monospace, monospace' : '900 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(rev ? `${mult}×` : `#${i + 1}`, bx, by);

          // Target Crosshair on Hover
          if (!rev && s.hovered === i) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(bx, by, 22, 0, Math.PI * 2);
            ctx.moveTo(bx - 28, by);
            ctx.lineTo(bx + 28, by);
            ctx.moveTo(bx, by - 28);
            ctx.lineTo(bx, by + 28);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 3. Flying Dart Arrow Shot
      if (s.dart && s.dart.active) {
        s.dart.t = Math.min(1, s.dart.t + dt * 4.8);
        const e = 1 - Math.pow(1 - s.dart.t, 2);
        const sx = W * 0.5;
        const sy = H + 10;
        const dx = sx + (s.dart.tx - sx) * e;
        const dy = sy + (s.dart.ty - sy) * e;
        const ang = Math.atan2(s.dart.ty - sy, s.dart.tx - sx);

        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(ang);
        ctx.scale(1.6 - e * 0.7, 1.6 - e * 0.7);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-2, -4);
        ctx.lineTo(-2, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(-28, -7);
        ctx.lineTo(-24, 0);
        ctx.lineTo(-28, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (s.dart.t >= 1) {
          s.dart.active = false;
        }
      }

      // 4. Popped Latex Shards & Confetti Burst
      for (let i = s.shards.length - 1; i >= 0; i--) {
        const p = s.shards[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.rot += p.vr * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          s.shards.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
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

  async function popBalloon(index: number) {
    if (!user) return onNeedAuth();
    if (busy) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);

    setBusy(true);
    setError('');
    setRound(null);
    simRef.current.round = null;
    sfx.whoosh();

    const targetCenter = simRef.current.centers[index] ?? { x: 200, y: 150 };
    simRef.current.dart = { targetIdx: index, tx: targetCenter.x, ty: targetCenter.y, t: 0, active: true };

    try {
      const res = await apiRequest<{
        chosen: number;
        multipliers: number[];
        multiplier: number;
        poppedBomb: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/balloonpop/pop', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, chosen: index }),
      });

      timerRef.current = window.setTimeout(() => {
        const pal = BALLOON_PALETTE[res.chosen];
        const center = simRef.current.centers[res.chosen] ?? targetCenter;
        for (let k = 0; k < (res.multiplier >= 25 ? 42 : 24); k++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 70 + Math.random() * 220;
          simRef.current.shards.push({
            x: center.x,
            y: center.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 60,
            size: 5 + Math.random() * 7,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 12,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.25,
            color: k % 3 === 0 ? '#fde047' : k % 2 === 0 ? pal.mid : '#ffffff',
          });
        }

        const out = {
          chosen: res.chosen,
          multipliers: res.multipliers,
          multiplier: res.multiplier,
          payout: res.payoutAmount,
          poppedBomb: res.poppedBomb,
        };
        simRef.current.round = out;
        setRound(out);
        if (res.multiplier >= 25) sfx.jackpot();
        else if (res.multiplier >= 1) sfx.win();
        else if (res.multiplier > 0) sfx.coin();
        else sfx.boom();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 240);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      simRef.current.dart = null;
      setBusy(false);
    }
  }

  function findBalloonAt(clientX: number, clientY: number, rect: DOMRect): number | null {
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = 0; i < 6; i++) {
      const c = simRef.current.centers[i];
      if (Math.hypot(x - c.x, y - c.y) <= c.r) return i;
    }
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#0d2238] to-[#07111e] border border-sky-400/30 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-300/40 flex items-center justify-center">
            <Crosshair className="w-4 h-4 text-sky-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Sky Balloon Pop</div>
            <div className="text-[10px] text-sky-300/80 uppercase tracking-wider">Dart Shooting Gallery · Max 500×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-6 gap-1.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              disabled={busy}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => popBalloon(i)}
              className="h-10 rounded-xl border border-white/15 bg-black/35 hover:border-sky-300 text-xs font-black text-white cursor-pointer"
              style={{ borderBottomColor: BALLOON_PALETTE[i].mid, borderBottomWidth: 3 }}
            >
              #{i + 1}
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={() => popBalloon(Math.floor(Math.random() * 6))}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-sky-300 to-blue-600 text-slate-950 font-display text-sm font-black shadow-xl cursor-pointer active:scale-[0.98]"
        >
          {busy ? 'FIRING DART...' : 'QUICK RANDOM SHOT'}
        </button>

        {round && (
          <div
            className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${
              round.multiplier >= 1
                ? 'bg-emerald-500/15 border-emerald-400/40'
                : round.multiplier > 0
                  ? 'bg-amber-500/15 border-amber-400/35'
                  : 'bg-rose-500/15 border-rose-400/35'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {round.poppedBomb ? 'EMPTY POP!' : round.multiplier >= 25 ? 'SKY JACKPOT!' : 'BALLOON HIT'}
            </div>
            <div className={`font-mono-num text-2xl font-black ${round.multiplier >= 1 ? 'text-emerald-300' : round.multiplier > 0 ? 'text-amber-300' : 'text-rose-300'}`}>
              {round.multiplier}×
            </div>
            {round.payout > 0 && (
              <div className="font-mono-num text-xs font-bold text-white/90">+{formatEgp(round.payout)} EGP</div>
            )}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-sky-300/30 bg-[#074375] shadow-2xl flex flex-col order-1 lg:order-2">
        <div className="px-4 py-2.5 bg-slate-950/45 border-b border-white/15 flex items-center justify-between text-xs text-white">
          <span className="font-bold">Tap any drifting balloon on stage to fire your dart</span>
          <span className="font-mono-num text-amber-300 font-bold">MAX 500×</span>
        </div>
        <canvas
          ref={canvasRef}
          onMouseMove={(e) => setHovered(findBalloonAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => {
            if (busy) return;
            const hit = findBalloonAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
            if (hit !== null) void popBalloon(hit);
          }}
          className={`block w-full h-[390px] ${hovered !== null && !busy ? 'cursor-crosshair' : 'cursor-pointer'}`}
        />
      </div>
    </div>
  );
}
