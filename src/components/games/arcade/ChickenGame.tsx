import { useEffect, useRef, useState } from 'react';
import { Flame, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { CHICKEN_LANES, chickenMultiplierAtLane, type ChickenRisk } from '../../../lib/engines';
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

interface TrafficCar {
  lane: number; // 1..CHICKEN_LANES
  y: number;
  speed: number;
  dir: 1 | -1;
  color: string;
  accent: string;
  kind: 'sedan' | 'sport' | 'truck' | 'police';
  len: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

const CAR_PALETTES = [
  { color: '#EF4444', accent: '#FEE2E2', kind: 'sport' as const, len: 74 },
  { color: '#FACC15', accent: '#FEF9C3', kind: 'sedan' as const, len: 68 },
  { color: '#3B82F6', accent: '#DBEAFE', kind: 'sedan' as const, len: 70 },
  { color: '#F97316', accent: '#FFEDD5', kind: 'truck' as const, len: 94 },
  { color: '#1E293B', accent: '#38BDF8', kind: 'police' as const, len: 72 },
  { color: '#A855F7', accent: '#F3E8FF', kind: 'sport' as const, len: 74 },
];

export function ChickenGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [risk, setRisk] = useState<ChickenRisk>('medium');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [lane, setLane] = useState(0);
  const [crashLane, setCrashLane] = useState<number | null>(null);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'active' | 'hit' | 'cashed'>('idle');
  const [payout, setPayout] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    lane: 0,
    visualLane: 0,
    hopT: 1,
    hopFrom: 0,
    hopTo: 0,
    status: 'idle' as 'idle' | 'active' | 'hit' | 'cashed',
    crashLane: null as number | null,
    risk: 'medium' as ChickenRisk,
    cameraX: 0,
    shake: 0,
    cars: [] as TrafficCar[],
    particles: [] as Particle[],
    crashCarY: -120,
    crashCarActive: false,
  });

  // Sync React state into canvas ref
  useEffect(() => {
    const s = stateRef.current;
    if (lane !== s.lane) {
      s.hopFrom = s.visualLane;
      s.hopTo = lane;
      s.hopT = 0;
      s.lane = lane;
    }
    s.status = status;
    s.crashLane = crashLane;
    s.risk = risk;
    if (status === 'hit' && crashLane !== null) {
      s.shake = 18;
      s.crashCarActive = true;
      s.crashCarY = 0;
      // Burst feathers & sparks!
      const colors = ['#FFFFFF', '#FEF08A', '#F97316', '#EF4444', '#CBD5E1'];
      for (let i = 0; i < 34; i++) {
        const ang = (Math.PI * 2 * i) / 34 + (Math.random() - 0.5) * 0.25;
        const spd = 70 + Math.random() * 210;
        s.particles.push({
          x: lane,
          y: 0.5,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 4 + Math.random() * 7,
          color: colors[i % colors.length],
          life: 0,
          maxLife: 0.65 + Math.random() * 0.45,
        });
      }
    } else if (status === 'cashed') {
      // Golden celebration confetti
      const colors = ['#FACC15', '#34D399', '#FFFFFF', '#FDE047'];
      for (let i = 0; i < 38; i++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const spd = 90 + Math.random() * 240;
        s.particles.push({
          x: lane,
          y: 0.45,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 4 + Math.random() * 6,
          color: colors[i % colors.length],
          life: 0,
          maxLife: 0.8 + Math.random() * 0.5,
        });
      }
    }
  }, [lane, status, crashLane, risk]);

  // Seed continuous ambient road traffic
  useEffect(() => {
    const cars: TrafficCar[] = [];
    for (let l = 1; l <= CHICKEN_LANES; l++) {
      const dir: 1 | -1 = l % 2 === 0 ? -1 : 1;
      const baseSpeed = 95 + (l % 4) * 32;
      for (let k = 0; k < 2; k++) {
        const pal = CAR_PALETTES[(l * 3 + k * 2) % CAR_PALETTES.length];
        cars.push({
          lane: l,
          y: k * 250 + (l * 47) % 180 - 80,
          speed: baseSpeed + k * 14,
          dir,
          color: pal.color,
          accent: pal.accent,
          kind: pal.kind,
          len: pal.len,
        });
      }
    }
    stateRef.current.cars = cars;
  }, []);

  // Main 60fps highway animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const drawCar = (
      x: number,
      y: number,
      w: number,
      len: number,
      car: TrafficCar,
      now: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      if (car.dir === -1) ctx.rotate(Math.PI);

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.roundRect(-w * 0.52 + 4, -len * 0.5 + 6, w * 1.04, len, 10);
      ctx.fill();

      // Glowing headlight beams ahead
      const hl = ctx.createLinearGradient(0, len * 0.45, 0, len * 0.45 + 64);
      hl.addColorStop(0, 'rgba(254,249,195,0.42)');
      hl.addColorStop(1, 'rgba(254,249,195,0)');
      ctx.fillStyle = hl;
      ctx.beginPath();
      ctx.moveTo(-w * 0.36, len * 0.46);
      ctx.lineTo(-w * 0.72, len * 0.46 + 64);
      ctx.lineTo(w * 0.72, len * 0.46 + 64);
      ctx.lineTo(w * 0.36, len * 0.46);
      ctx.closePath();
      ctx.fill();

      // Car body chassis
      const bg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.22, car.color);
      bg.addColorStop(0.55, car.accent);
      bg.addColorStop(0.85, car.color);
      bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -len / 2, w, len, car.kind === 'truck' ? 6 : 11);
      ctx.fill();
      ctx.stroke();

      if (car.kind === 'truck') {
        // Cargo box
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(-w * 0.46, -len * 0.46, w * 0.92, len * 0.64, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.2)';
        ctx.strokeRect(-w * 0.42, -len * 0.42, w * 0.84, len * 0.56);
        // Cab windshield
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-w * 0.38, len * 0.24, w * 0.76, len * 0.14, 3);
        ctx.fill();
      } else {
        // Roof & windshields
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-w * 0.36, -len * 0.26, w * 0.72, len * 0.52, 6);
        ctx.fill();
        ctx.fillStyle = car.color;
        ctx.beginPath();
        ctx.roundRect(-w * 0.3, -len * 0.14, w * 0.6, len * 0.28, 4);
        ctx.fill();

        if (car.kind === 'police') {
          const flash = Math.floor(now / 120) % 2 === 0;
          ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
          ctx.fillRect(-w * 0.26, -3, w * 0.24, 6);
          ctx.fillStyle = flash ? '#3b82f6' : '#ef4444';
          ctx.fillRect(w * 0.02, -3, w * 0.24, 6);
        }
      }

      // Headlights & Taillights
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-w * 0.38, len * 0.44, 8, 4);
      ctx.fillRect(w * 0.38 - 8, len * 0.44, 8, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-w * 0.38, -len * 0.48, 8, 4);
      ctx.fillRect(w * 0.38 - 8, -len * 0.48, 8, 4);

      ctx.restore();
    };

    const drawChicken = (
      cx: number,
      cy: number,
      jumpOffset: number,
      now: number,
      dead: boolean,
      crowned: boolean
    ) => {
      ctx.save();
      // Shadow stays flat on asphalt
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, dead ? 22 : 16 - jumpOffset * 0.12, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(cx, cy - jumpOffset);
      if (dead) {
        ctx.rotate(Math.PI * 0.46);
        ctx.scale(1.15, 0.72);
      } else {
        const bob = Math.sin(now * 0.008) * 1.6;
        ctx.translate(0, bob);
      }

      const flap = dead ? 0 : Math.sin(now * 0.018) * 5;

      // Little orange legs
      if (!dead) {
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, 10);
        ctx.lineTo(-8, 17);
        ctx.moveTo(6, 10);
        ctx.lineTo(8, 17);
        ctx.stroke();
      }

      // Flapping wing left
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-13, -1 + flap * 0.4, 7, 10, 0.4 + flap * 0.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Round plump white body
      const cg = ctx.createRadialGradient(-4, -8, 2, 0, 0, 20);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.7, '#F1F5F9');
      cg.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -1, 16, 14.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flapping wing right
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(12, 1 - flap * 0.4, 6.5, 9.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Red comb on head
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-3, -16, 4.2, 0, Math.PI * 2);
      ctx.arc(3, -17, 4.8, 0, Math.PI * 2);
      ctx.arc(9, -15, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Beak pointing right (toward finish line!)
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(13, -7);
      ctx.lineTo(24, -3);
      ctx.lineTo(13, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Expressive eyes (or X X if hit)
      if (dead) {
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(4, -10);
        ctx.lineTo(10, -4);
        ctx.moveTo(10, -10);
        ctx.lineTo(4, -4);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(8, -7, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(9, -8, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Golden crown when player cashes out!
      if (crowned) {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-9, -20);
        ctx.lineTo(-10, -32);
        ctx.lineTo(-3, -25);
        ctx.lineTo(0, -34);
        ctx.lineTo(4, -25);
        ctx.lineTo(11, -32);
        ctx.lineTo(9, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width));
      const H = Math.max(300, Math.round(rect.height));
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = stateRef.current;

      // Update chicken hop easing
      if (s.hopT < 1) {
        s.hopT = Math.min(1, s.hopT + dt * 4.5);
        const eased = 1 - Math.pow(1 - s.hopT, 3);
        s.visualLane = s.hopFrom + (s.hopTo - s.hopFrom) * eased;
      } else {
        s.visualLane = s.lane;
      }

      const laneW = Math.max(88, Math.min(126, W / 6.2));
      const totalRoadW = (CHICKEN_LANES + 2) * laneW;
      const targetCam = Math.max(0, Math.min(totalRoadW - W, (s.visualLane + 0.5) * laneW - W * 0.4));
      s.cameraX += (targetCam - s.cameraX) * Math.min(1, dt * 6);
      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 42);

      // Update moving cars along every lane
      for (const car of s.cars) {
        // Speed up traffic slightly in higher risk modes
        const riskBoost = s.risk === 'daredevil' ? 1.55 : s.risk === 'hard' ? 1.32 : s.risk === 'medium' ? 1.12 : 0.92;
        const playerOnLane = s.status === 'active' && s.lane >= car.lane && car.lane !== s.crashLane;
        const safePause = playerOnLane && Math.abs(car.y - H * 0.52) < 95 ? 0 : 1;
        car.y += car.dir * car.speed * riskBoost * safePause * dt;
        if (car.dir === 1 && car.y > H + car.len) car.y = -car.len - Math.random() * 140;
        if (car.dir === -1 && car.y < -car.len) car.y = H + car.len + Math.random() * 140;
      }

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life += dt;
        p.x += (p.vx * dt) / laneW;
        p.y += (p.vy * dt) / H;
        p.vy += 260 * dt;
        if (p.life >= p.maxLife) s.particles.splice(i, 1);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Translate world camera
      ctx.translate(-s.cameraX, 0);

      // 1. Safe start grassy sidewalk (column 0)
      const grassGrad = ctx.createLinearGradient(0, 0, laneW, 0);
      grassGrad.addColorStop(0, '#064e3b');
      grassGrad.addColorStop(0.75, '#047857');
      grassGrad.addColorStop(1, '#334155');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, 0, laneW, H);

      // Concrete curb on edge of grass
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(laneW - 10, 0, 10, H);
      for (let y = 0; y < H; y += 36) {
        ctx.fillStyle = Math.floor(y / 36) % 2 === 0 ? '#facc15' : '#1e293b';
        ctx.fillRect(laneW - 10, y, 10, 18);
      }

      // Start label
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('START', laneW * 0.48, H * 0.2);
      ctx.fillText('SAFE', laneW * 0.48, H * 0.85);
      ctx.restore();

      // 2. Asphalt Highway Lanes (1..CHICKEN_LANES)
      const scrollDash = (now * 0.04) % 44;
      for (let l = 1; l <= CHICKEN_LANES; l++) {
        const lx = l * laneW;
        const passed = s.lane >= l && !(s.status === 'hit' && s.crashLane === l);
        const isCrash = s.status === 'hit' && s.crashLane === l;

        // Deep textured asphalt
        const ag = ctx.createLinearGradient(lx, 0, lx + laneW, 0);
        ag.addColorStop(0, '#18202c');
        ag.addColorStop(0.5, isCrash ? '#4c1118' : passed ? '#113027' : '#242f40');
        ag.addColorStop(1, '#18202c');
        ctx.fillStyle = ag;
        ctx.fillRect(lx, 0, laneW, H);

        // Moving dashed lane stripe on right edge
        if (l < CHICKEN_LANES) {
          ctx.strokeStyle = 'rgba(250,204,21,0.52)';
          ctx.lineWidth = 3;
          ctx.setLineDash([22, 22]);
          ctx.lineDashOffset = l % 2 === 0 ? scrollDash : -scrollDash;
          ctx.beginPath();
          ctx.moveTo(lx + laneW, 0);
          ctx.lineTo(lx + laneW, H);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Crosswalk white bars under chicken path
        ctx.fillStyle = passed ? 'rgba(52,211,153,0.18)' : 'rgba(255,255,255,0.08)';
        for (let cy = H * 0.34; cy < H * 0.68; cy += 18) {
          ctx.fillRect(lx + 10, cy, laneW - 20, 8);
        }

        // Glowing multiplier manhole badge directly on the lane
        const mx = lx + laneW / 2;
        const my = H * 0.52;
        const r = 27;
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        if (isCrash) {
          ctx.fillStyle = 'rgba(239,68,68,0.85)';
          ctx.strokeStyle = '#fecaca';
        } else if (passed) {
          ctx.fillStyle = 'rgba(16,185,129,0.92)';
          ctx.strokeStyle = '#a7f3d0';
        } else if (s.lane + 1 === l && s.status === 'active') {
          ctx.fillStyle = 'rgba(245,158,11,0.88)';
          ctx.strokeStyle = '#fef08a';
        } else {
          ctx.fillStyle = 'rgba(15,23,42,0.85)';
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        }
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.stroke();

        const mVal = chickenMultiplierAtLane(s.risk, l);
        ctx.fillStyle = passed || isCrash || (s.lane + 1 === l && s.status === 'active') ? '#041b12' : '#fde047';
        ctx.font = '900 12px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${mVal}×`, mx, my);

        // Tire skid marks on crash lane
        if (isCrash) {
          ctx.strokeStyle = 'rgba(15,23,42,0.82)';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(mx - 14, 0);
          ctx.lineTo(mx - 14, my + 24);
          ctx.moveTo(mx + 14, 0);
          ctx.lineTo(mx + 14, my + 24);
          ctx.stroke();
        }
      }

      // 3. Golden Checkered Finish Zone (last column)
      const finishX = (CHICKEN_LANES + 1) * laneW;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(finishX, 0, laneW, H);
      for (let ry = 0; ry < H; ry += 22) {
        for (let rx = 0; rx < 2; rx++) {
          ctx.fillStyle = (Math.floor(ry / 22) + rx) % 2 === 0 ? '#facc15' : '#0f172a';
          ctx.fillRect(finishX + rx * 14, ry, 14, 22);
        }
      }
      ctx.fillStyle = '#facc15';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL', finishX + laneW * 0.62, H * 0.5);

      // 4. Draw live speeding cars (avoid placing live traffic directly over chicken on safe lanes)
      for (const car of s.cars) {
        const cx = car.lane * laneW + laneW / 2;
        if (s.status === 'active' && s.lane >= car.lane && Math.abs(car.y - H * 0.52) < 92) {
          // Stop safely behind barrier instead of clipping chicken
          continue;
        }
        drawCar(cx, car.y, Math.min(48, laneW * 0.46), car.len, car, now);
      }

      // Crash speeding car slamming straight through crash lane!
      if (s.status === 'hit' && s.crashLane !== null) {
        const cx = s.crashLane * laneW + laneW / 2;
        s.crashCarY += 560 * dt;
        const clampedY = Math.min(H * 0.48, s.crashCarY);
        drawCar(cx, clampedY, Math.min(52, laneW * 0.5), 82, {
          lane: s.crashLane,
          y: clampedY,
          speed: 0,
          dir: 1,
          color: '#dc2626',
          accent: '#fca5a5',
          kind: 'sport',
          len: 82,
        }, now);
      }

      // 5. Metallic top & bottom guardrails framing the highway
      ctx.fillStyle = '#475569';
      ctx.fillRect(laneW, 0, CHICKEN_LANES * laneW, 10);
      ctx.fillRect(laneW, H - 10, CHICKEN_LANES * laneW, 10);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(laneW, 2, CHICKEN_LANES * laneW, 3);
      ctx.fillRect(laneW, H - 8, CHICKEN_LANES * laneW, 3);

      // 6. Animated Articulated Chicken Character!
      const chickenX = (s.visualLane + 0.5) * laneW;
      const chickenY = H * 0.52;
      const jumpH = s.hopT < 1 ? Math.sin(s.hopT * Math.PI) * 34 : 0;
      drawChicken(chickenX, chickenY, jumpH, now, s.status === 'hit', s.status === 'cashed');

      // 7. Particles (feathers / golden confetti)
      for (const p of s.particles) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc((p.x + 0.5) * laneW, p.y * H, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function start() {
    if (!user) return onNeedAuth();
    setBusy(true);
    setError('');
    setCrashLane(null);
    if (!muted) sfx.click();
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/chicken/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, risk }),
      });
      setRoundId(res.roundId);
      setLane(0);
      setMult(1);
      setPayout(0);
      setStatus('active');
      stateRef.current.crashCarY = -100;
      stateRef.current.particles = [];
      onBalanceUpdate(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function cross() {
    if (!roundId || busy) return;
    setBusy(true);
    if (!muted) sfx.click();
    try {
      const res = await apiRequest<{
        status: string;
        lane: number;
        crashLane?: number;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user?: PublicUser;
      }>('/api/games/chicken/step', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      if (res.status === 'hit') {
        if (!muted) sfx.boom();
        setStatus('hit');
        setRoundId(null);
        setLane(res.lane);
        setCrashLane(res.crashLane ?? res.lane);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else if (res.status === 'cashed_out') {
        if (!muted) sfx.jackpot();
        setStatus('cashed');
        setRoundId(null);
        setLane(res.lane);
        setMult(res.multiplier ?? 1);
        setPayout(res.payoutAmount ?? 0);
        if (res.user) onBalanceUpdate(res.user, res.fairness);
      } else {
        if (!muted) sfx.coin();
        setLane(res.lane);
        setMult(res.multiplier ?? 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function cashout() {
    if (!roundId || lane === 0 || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/chicken/cashout', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      if (!muted) sfx.win();
      setStatus('cashed');
      setRoundId(null);
      setMult(res.multiplier);
      setPayout(res.payoutAmount);
      onBalanceUpdate(res.user, res.fairness);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  // Spacebar shortcut to hop forward!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        if (document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        if (status === 'active' && !busy) void cross();
        else if (status !== 'active' && !busy) void start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const nextMult = chickenMultiplierAtLane(risk, Math.min(CHICKEN_LANES, lane + 1));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Control Rail */}
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#17212e] to-[#0c121b] border border-amber-400/25 shadow-2xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center">
              <Flame className="w-4 h-4 text-amber-300" />
            </span>
            <div>
              <div className="font-display text-sm font-black text-white">Chicken Road</div>
              <div className="text-[10px] text-amber-300/80 font-semibold uppercase tracking-wider">Live Highway</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'active'} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Traffic Mode</div>
          <div className="grid grid-cols-4 gap-1 bg-black/40 p-1 rounded-2xl border border-white/10">
            {(['easy', 'medium', 'hard', 'daredevil'] as ChickenRisk[]).map((r) => (
              <button
                key={r}
                type="button"
                disabled={status === 'active'}
                onClick={() => setRisk(r)}
                className={`h-9 rounded-xl text-[10px] font-black capitalize cursor-pointer transition-all ${
                  risk === r
                    ? 'bg-gradient-to-b from-amber-300 to-orange-500 text-amber-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
            <div className="text-[10px] text-slate-400 uppercase">Current</div>
            <div className="font-mono-num text-lg font-black text-emerald-300">{mult.toFixed(2)}×</div>
          </div>
          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
            <div className="text-[10px] text-slate-400 uppercase">Next Lane</div>
            <div className="font-mono-num text-lg font-black text-amber-300">{nextMult.toFixed(2)}×</div>
          </div>
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'active' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={cross}
              disabled={busy}
              className="w-full h-13 rounded-2xl bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-700 text-[#032116] font-display text-base font-black shadow-[0_0_24px_rgba(16,185,129,0.5)] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
            >
              GO · LANE {lane + 1} ({nextMult}×)
            </button>
            <button
              type="button"
              onClick={cashout}
              disabled={busy || lane === 0}
              className="w-full h-11 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 font-black text-xs disabled:opacity-40 cursor-pointer shadow-lg"
            >
              CASH OUT · {formatEgp(bet * mult)} EGP
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="w-full h-13 rounded-2xl bg-gradient-to-b from-amber-300 via-orange-400 to-orange-600 text-[#230e02] font-display text-base font-black shadow-[0_0_24px_rgba(251,146,60,0.45)] hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
          >
            PLAY HIGHWAY
          </button>
        )}

        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Press Spacebar or tap GO to hop across traffic.</span>
        </div>
      </div>

      {/* 60fps Animated Highway Canvas Stage */}
      <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border-2 border-amber-400/35 bg-[#0d141d] shadow-[0_24px_60px_rgba(0,0,0,0.75)] order-1 lg:order-2 min-h-[360px] sm:min-h-[410px]">
        <canvas ref={canvasRef} className="block w-full h-[360px] sm:h-[420px]" />

        {/* Overlay HUD Pills */}
        <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between gap-2">
          <div className="px-3 py-1 rounded-full bg-black/70 border border-white/15 font-mono-num text-xs font-black text-white">
            Lane {lane}/{CHICKEN_LANES}
          </div>
          {status === 'hit' && (
            <div className="px-4 py-1.5 rounded-full bg-rose-600 border border-rose-200 font-display text-sm font-black text-white shadow-lg animate-pb-pop-in">
              SPLATTED!
            </div>
          )}
          {status === 'cashed' && (
            <div className="px-4 py-1.5 rounded-full bg-emerald-400 border border-emerald-100 font-mono-num text-sm font-black text-[#032116] shadow-lg animate-pb-pop-in">
              +{formatEgp(payout)} EGP ({mult}×)
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
