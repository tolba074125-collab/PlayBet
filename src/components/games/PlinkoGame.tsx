import { useEffect, useRef, useState } from 'react';
import { Play, ShieldCheck, Square, Zap } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

interface PlinkoGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

type PlinkoRows = 8 | 12 | 16;
type PlinkoRisk = 'low' | 'medium' | 'high';
type PlaySpeed = 'normal' | 'fast' | 'turbo';

interface DropResultItem {
  path: number[];
  bucketIndex: number;
  multiplier: number;
  payoutAmount: number;
}

interface SimBall {
  id: number;
  path: number[];
  bucketIndex: number;
  multiplier: number;
  payout: number;
  stake: number;
  stepIdx: number; // -1 = dropping into peg 0, 0..rows-1 = bouncing off peg row, rows = dropping into slot
  segT: number; // 0..1 progress along current arc
  segDur: number; // ms
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  hop: number;
  x: number;
  y: number;
  rights: number;
  trail: Array<{ x: number; y: number }>;
  hue: 'emerald' | 'amber' | 'rose';
  spawnDelay: number; // ms before entering board
  started: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface PegRipple {
  x: number;
  y: number;
  life: number; // 0..1
  color: string;
}

const TABLES: Record<PlinkoRisk, Record<PlinkoRows, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

const CANVAS_W = 760;
const CANVAS_H = 540;
const BOARD_CX = CANVAS_W / 2;

function getBoardGeometry(rows: PlinkoRows) {
  const topY = 74;
  const bottomY = 446;
  const boardSpan = rows === 16 ? 672 : rows === 12 ? 620 : 540;
  const colGap = boardSpan / (rows + 1);
  const rowGap = (bottomY - topY) / (rows - 1);
  const pegRadius = rows === 16 ? 4.2 : rows === 12 ? 5.2 : 6.4;
  const ballRadius = rows === 16 ? 7.2 : rows === 12 ? 8.8 : 10.6;
  const slotY = bottomY + Math.max(24, rowGap * 0.72);
  const slotH = 40;

  const pegAt = (r: number, c: number) => ({
    x: BOARD_CX + (c - (r + 2) / 2) * colGap,
    y: topY + r * rowGap,
  });

  const bucketX = (bucketIndex: number) => BOARD_CX + (bucketIndex - rows / 2) * colGap;

  return { topY, bottomY, colGap, rowGap, pegRadius, ballRadius, slotY, slotH, pegAt, bucketX };
}

function slotColor(normDist: number): { top: string; bot: string; glow: string; text: string } {
  if (normDist >= 0.85) {
    return { top: '#fb7185', bot: '#be123c', glow: 'rgba(244,63,94,0.85)', text: '#ffffff' };
  }
  if (normDist >= 0.62) {
    return { top: '#f97316', bot: '#b91c1c', glow: 'rgba(249,115,22,0.8)', text: '#ffffff' };
  }
  if (normDist >= 0.36) {
    return { top: '#fbbf24', bot: '#d97706', glow: 'rgba(245,158,11,0.75)', text: '#261402' };
  }
  if (normDist >= 0.16) {
    return { top: '#fcd34d', bot: '#ca8a04', glow: 'rgba(250,204,21,0.65)', text: '#261402' };
  }
  return { top: '#34d399', bot: '#047857', glow: 'rgba(16,185,129,0.75)', text: '#032116' };
}

export function PlinkoGame({
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: PlinkoGameProps) {
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const [betAmount, setBetAmount] = useState(25);
  const [rows, setRows] = useState<PlinkoRows>(12);
  const [risk, setRisk] = useState<PlinkoRisk>('medium');
  const [dropCount, setDropCount] = useState(1);
  const [dropCountInput, setDropCountInput] = useState('1');
  const [speed, setSpeed] = useState<PlaySpeed>('fast');

  // Auto play state
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoTotalRounds, setAutoTotalRounds] = useState(0); // 0 = infinite
  const [autoRemaining, setAutoRemaining] = useState(0);
  const [stopOnProfit, setStopOnProfit] = useState('');
  const [stopOnLoss, setStopOnLoss] = useState('');

  // Live HUD state (strictly real session values)
  const [recentDrops, setRecentDrops] = useState<Array<{ id: number; mult: number; payout: number }>>([]);
  const [activeBallCount, setActiveBallCount] = useState(0);
  const [sessionDrops, setSessionDrops] = useState(0);
  const [sessionNet, setSessionNet] = useState(0);
  const [lastBatchInfo, setLastBatchInfo] = useState<{ count: number; payout: number; best: number } | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Canvas & physics refs (zero React re-renders during 60fps loop!)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<SimBall[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const ripplesRef = useRef<PegRipple[]>([]);
  const pegFlashRef = useRef<Map<string, number>>(new Map());
  const bucketBounceRef = useRef<number[]>([]);
  const bucketFlashRef = useRef<number[]>([]);
  const nextBallIdRef = useRef(1);
  const lastSoundTimeRef = useRef(0);
  const lastPegSoundTimeRef = useRef(0);
  const rowsRef = useRef<PlinkoRows>(rows);
  const riskRef = useRef<PlinkoRisk>(risk);
  const reducedMotionRef = useRef(false);

  // Auto-play refs for clean loop control
  const autoRunningRef = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const autoRemainingRef = useRef(0);
  const autoStartNetRef = useRef(0);
  const sessionNetRef = useRef(0);
  const userRef = useRef<PublicUser | null>(user);
  const betRef = useRef(betAmount);
  const countRef = useRef(dropCount);
  const speedRef = useRef(speed);
  const stopProfitRef = useRef(stopOnProfit);
  const stopLossRef = useRef(stopOnLoss);
  const inFlightRef = useRef(false);

  rowsRef.current = rows;
  riskRef.current = risk;
  sessionNetRef.current = sessionNet;
  userRef.current = user;
  betRef.current = betAmount;
  countRef.current = dropCount;
  speedRef.current = speed;
  stopProfitRef.current = stopOnProfit;
  stopLossRef.current = stopOnLoss;

  useEffect(() => {
    reducedMotionRef.current =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Reset bucket spring arrays whenever rows change
  useEffect(() => {
    const len = rows + 1;
    bucketBounceRef.current = new Array(len).fill(0);
    bucketFlashRef.current = new Array(len).fill(0);
    ballsRef.current = [];
    particlesRef.current = [];
    ripplesRef.current = [];
    pegFlashRef.current.clear();
    setActiveBallCount(0);
  }, [rows]);

  // 60fps Canvas Physics & Rendering Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastTs = performance.now();
    let lastActiveReported = 0;

    const frame = (ts: number) => {
      const rawDt = ts - lastTs;
      lastTs = ts;
      const dt = Math.min(rawDt, 40); // clamp delta for tab switches

      const rCount = rowsRef.current;
      const rk = riskRef.current;
      const buckets = TABLES[rk][rCount];
      const geo = getBoardGeometry(rCount);

      if (bucketBounceRef.current.length !== buckets.length) {
        bucketBounceRef.current = new Array(buckets.length).fill(0);
        bucketFlashRef.current = new Array(buckets.length).fill(0);
      }

      // ---- 1. UPDATE PHYSICS ----
      const balls = ballsRef.current;
      const landedThisFrame: Array<{ mult: number; payout: number; stake: number; id: number }> = [];

      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (!b.started) {
          b.spawnDelay -= dt;
          if (b.spawnDelay <= 0) {
            b.started = true;
          } else {
            continue;
          }
        }

        b.segT += dt / b.segDur;

        if (b.segT >= 1) {
          // Arrived at end of segment
          b.x = b.endX;
          b.y = b.endY;

          if (b.stepIdx === rCount) {
            // HIT TARGET MULTIPLIER SLOT -> spark burst, spring slot, update feed, AND DISAPPEAR!
            const bi = b.bucketIndex;
            bucketBounceRef.current[bi] = 1;
            bucketFlashRef.current[bi] = 1;

            const centerDist = Math.abs(bi - (buckets.length - 1) / 2) / ((buckets.length - 1) / 2);
            const sc = slotColor(centerDist);

            if (!reducedMotionRef.current) {
              const pCount = b.multiplier >= 10 ? 18 : b.multiplier >= 2 ? 11 : 7;
              for (let p = 0; p < pCount; p++) {
                const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
                const spd = 1.4 + Math.random() * (b.multiplier >= 5 ? 5 : 3.2);
                particlesRef.current.push({
                  x: b.x + (Math.random() - 0.5) * 10,
                  y: geo.slotY + 2,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd - 0.5,
                  life: 1,
                  maxLife: 420 + Math.random() * 260,
                  color: b.multiplier >= 5 ? '#fde047' : sc.top,
                  size: b.multiplier >= 5 ? 3.5 : 2.6,
                });
              }
            }

            landedThisFrame.push({
              id: b.id,
              mult: b.multiplier,
              payout: b.payout,
              stake: b.stake,
            });

            // Throttled clean audio
            const now = performance.now();
            if (now - lastSoundTimeRef.current > 70) {
              lastSoundTimeRef.current = now;
              if (b.multiplier >= 10) sfx.jackpot();
              else if (b.multiplier >= 1) sfx.win();
              else sfx.click();
            }

            // REMOVE BALL IMMEDIATELY so it disappears into the target slot!
            balls.splice(i, 1);
            continue;
          }

          // Otherwise, ball hit a peg at row b.stepIdx + 1 (or entered row 0)
          const hitRow = b.stepIdx + 1;
          if (hitRow < rCount) {
            const dir = b.path[hitRow]; // 0 left, 1 right
            const pegColIndex = b.rights + 1; // index inside (r + 3) peg row
            const pegKey = `${hitRow}-${pegColIndex}`;
            pegFlashRef.current.set(pegKey, 1);

            ripplesRef.current.push({
              x: b.x,
              y: b.y,
              life: 1,
              color: b.hue === 'rose' ? '#fb7185' : b.hue === 'amber' ? '#fcd34d' : '#34d399',
            });

            const now = performance.now();
            if (now - lastPegSoundTimeRef.current > 95) {
              lastPegSoundTimeRef.current = now;
              sfx.click();
            }

            const nextRights = b.rights + dir;
            const speedMult = speedRef.current === 'turbo' ? 0.58 : speedRef.current === 'fast' ? 0.78 : 1;
            const baseDur = rCount === 16 ? 88 : rCount === 12 ? 108 : 132;

            b.stepIdx = hitRow;
            b.rights = nextRights;
            b.startX = b.x;
            b.startY = b.y;
            b.segT = 0;
            b.segDur = baseDur * speedMult;

            if (hitRow === rCount - 1) {
              // Final bounce directly into exact target bucket center!
              b.endX = geo.bucketX(b.bucketIndex);
              b.endY = geo.slotY + 10;
              b.hop = Math.max(12, geo.rowGap * 0.48);
              b.stepIdx = rCount; // next completion lands in slot
            } else {
              const nextY = geo.topY + (hitRow + 1) * geo.rowGap;
              const nextX = BOARD_CX + (nextRights - (hitRow + 1) / 2) * geo.colGap;
              b.endX = nextX;
              b.endY = nextY - geo.pegRadius - geo.ballRadius * 0.72;
              b.hop = Math.max(9, geo.rowGap * 0.34);
            }
          }
        } else {
          // Smooth parabolic gravity arc
          const t = b.segT;
          b.x = b.startX + (b.endX - b.startX) * t;
          b.y = b.startY + (b.endY - b.startY) * t - b.hop * 4 * t * (1 - t);
        }

        // Comet motion trail
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > (speedRef.current === 'turbo' ? 5 : 8)) {
          b.trail.shift();
        }
      }

      if (landedThisFrame.length > 0) {
        let deltaNet = 0;
        for (const item of landedThisFrame) {
          deltaNet += item.payout - item.stake;
        }
        setSessionDrops((prev) => prev + landedThisFrame.length);
        setSessionNet((prev) => Math.round((prev + deltaNet) * 100) / 100);
        setRecentDrops((prev) => [...landedThisFrame.reverse().map(({ id, mult, payout }) => ({ id, mult, payout })), ...prev].slice(0, 10));
      }

      if (balls.length !== lastActiveReported) {
        lastActiveReported = balls.length;
        setActiveBallCount(balls.length);
      }

      // Decay peg flashes
      for (const [k, v] of pegFlashRef.current.entries()) {
        const nv = v - dt / 260;
        if (nv <= 0) pegFlashRef.current.delete(k);
        else pegFlashRef.current.set(k, nv);
      }

      // Decay ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        ripplesRef.current[i].life -= dt / 290;
        if (ripplesRef.current[i].life <= 0) ripplesRef.current.splice(i, 1);
      }

      // Decay particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.16; // gravity
        pt.life -= dt / pt.maxLife;
        if (pt.life <= 0) particlesRef.current.splice(i, 1);
      }

      // Decay bucket springs & flashes
      for (let i = 0; i < bucketBounceRef.current.length; i++) {
        bucketBounceRef.current[i] = Math.max(0, bucketBounceRef.current[i] - dt / 260);
        bucketFlashRef.current[i] = Math.max(0, bucketFlashRef.current[i] - dt / 360);
      }

      // ---- 2. DRAW 2026 LUXURY STUDIO BOARD ----
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle architectural pyramid backdrop glow
      const pyGrad = ctx.createRadialGradient(BOARD_CX, 220, 30, BOARD_CX, 260, 420);
      pyGrad.addColorStop(0, rk === 'high' ? 'rgba(244,63,94,0.09)' : rk === 'medium' ? 'rgba(245,158,11,0.09)' : 'rgba(16,185,129,0.11)');
      pyGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pyGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle side guide rails framing the pyramid
      const leftTop = geo.pegAt(0, 0);
      const rightTop = geo.pegAt(0, 2);
      const leftBot = geo.pegAt(rCount - 1, 0);
      const rightBot = geo.pegAt(rCount - 1, rCount + 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftTop.x - 22, leftTop.y - 10);
      ctx.lineTo(leftBot.x - 16, geo.slotY - 2);
      ctx.moveTo(rightTop.x + 22, rightTop.y - 10);
      ctx.lineTo(rightBot.x + 16, geo.slotY - 2);
      ctx.stroke();

      // Brushed-metal top drop funnel chute
      const chuteGrad = ctx.createLinearGradient(BOARD_CX - 34, 8, BOARD_CX + 34, 38);
      chuteGrad.addColorStop(0, '#1e293b');
      chuteGrad.addColorStop(0.5, '#475569');
      chuteGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = chuteGrad;
      ctx.beginPath();
      ctx.moveTo(BOARD_CX - 38, 12);
      ctx.lineTo(BOARD_CX + 38, 12);
      ctx.lineTo(BOARD_CX + 18, 38);
      ctx.lineTo(BOARD_CX - 18, 38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Glowing slot lip
      ctx.fillStyle = rk === 'high' ? '#fb7185' : rk === 'medium' ? '#fbbf24' : '#34d399';
      ctx.fillRect(BOARD_CX - 16, 35, 32, 3);

      // Peg hit shockwave ripples
      for (const rip of ripplesRef.current) {
        const radius = geo.pegRadius + (1 - rip.life) * (rCount === 16 ? 16 : 21);
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color;
        ctx.globalAlpha = rip.life * 0.65;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Metallic 3D chrome pegs
      for (let r = 0; r < rCount; r++) {
        const pegCount = r + 3;
        for (let c = 0; c < pegCount; c++) {
          const p = geo.pegAt(r, c);
          const flash = pegFlashRef.current.get(`${r}-${c}`) ?? 0;

          // Contact shadow
          ctx.beginPath();
          ctx.arc(p.x, p.y + 2, geo.pegRadius + 0.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fill();

          if (flash > 0) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, geo.pegRadius + 4.5 * flash, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(253,224,71,${flash * 0.35})`;
            ctx.fill();
          }

          // Chrome sphere body
          const pg = ctx.createRadialGradient(
            p.x - geo.pegRadius * 0.32,
            p.y - geo.pegRadius * 0.34,
            0.5,
            p.x,
            p.y,
            geo.pegRadius
          );
          if (flash > 0.25) {
            pg.addColorStop(0, '#ffffff');
            pg.addColorStop(0.55, '#fef08a');
            pg.addColorStop(1, '#f59e0b');
          } else {
            pg.addColorStop(0, '#ffffff');
            pg.addColorStop(0.45, '#cbd5e1');
            pg.addColorStop(1, '#475569');
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, geo.pegRadius, 0, Math.PI * 2);
          ctx.fillStyle = pg;
          ctx.fill();
        }
      }

      // Springy 3D Multiplier Slots directly aligned below gaps
      const maxDist = (buckets.length - 1) / 2;
      const bw = Math.max(26, geo.colGap - 5);
      for (let i = 0; i < buckets.length; i++) {
        const m = buckets[i];
        const normDist = maxDist > 0 ? Math.abs(i - maxDist) / maxDist : 0;
        const sc = slotColor(normDist);
        const bounce = bucketBounceRef.current[i] ?? 0;
        const flash = bucketFlashRef.current[i] ?? 0;
        const pushY = Math.sin(bounce * Math.PI) * 9;
        const cx = geo.bucketX(i);
        const bx = cx - bw / 2;
        const by = geo.slotY + pushY;

        if (flash > 0) {
          ctx.save();
          ctx.shadowColor = sc.glow;
          ctx.shadowBlur = 22 * flash;
          ctx.fillStyle = sc.top;
          ctx.globalAlpha = flash * 0.55;
          roundRect(ctx, bx - 2, by - 2, bw + 4, geo.slotH + 4, 10);
          ctx.fill();
          ctx.restore();
        }

        // Bottom 3D lip shadow
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        roundRect(ctx, bx, by + 4, bw, geo.slotH, 8);
        ctx.fill();

        // Main slot cap gradient
        const sg = ctx.createLinearGradient(0, by, 0, by + geo.slotH);
        sg.addColorStop(0, flash > 0.2 ? '#ffffff' : sc.top);
        sg.addColorStop(1, sc.bot);
        ctx.fillStyle = sg;
        roundRect(ctx, bx, by, bw, geo.slotH, 8);
        ctx.fill();

        // Crisp top specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        roundRect(ctx, bx + 2, by + 1.5, bw - 4, 5, 4);
        ctx.fill();

        // Multiplier text
        ctx.fillStyle = flash > 0.3 ? '#032116' : sc.text;
        ctx.font = `900 ${rCount === 16 ? 10 : rCount === 12 ? 11.5 : 13}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = m >= 100 ? `${m}x` : `${m}×`;
        ctx.fillText(label, cx, by + geo.slotH / 2 + 1);
      }

      // Falling balls with luminous comet trails
      for (const b of balls) {
        if (!b.started) continue;
        const primary = b.hue === 'rose' ? '#fb7185' : b.hue === 'amber' ? '#fcd34d' : '#34d399';
        const deep = b.hue === 'rose' ? '#be123c' : b.hue === 'amber' ? '#b45309' : '#047857';

        // Trail
        if (b.trail.length > 1) {
          for (let ti = 0; ti < b.trail.length; ti++) {
            const tp = b.trail[ti];
            const ratio = (ti + 1) / b.trail.length;
            ctx.beginPath();
            ctx.arc(tp.x, tp.y, geo.ballRadius * ratio * 0.72, 0, Math.PI * 2);
            ctx.fillStyle = primary;
            ctx.globalAlpha = ratio * 0.28;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Glow halo
        const halo = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, geo.ballRadius * 2.1);
        halo.addColorStop(0, primary);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.arc(b.x, b.y, geo.ballRadius * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = halo;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Glossy 3D sphere
        const bg = ctx.createRadialGradient(
          b.x - geo.ballRadius * 0.34,
          b.y - geo.ballRadius * 0.34,
          1,
          b.x,
          b.y,
          geo.ballRadius
        );
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.45, primary);
        bg.addColorStop(1, deep);
        ctx.beginPath();
        ctx.arc(b.x, b.y, geo.ballRadius, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Landing spark bursts
      for (const pt of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * pt.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function spawnBalls(drops: DropResultItem[], stakePerBall: number, rCount: PlinkoRows, rk: PlinkoRisk) {
    const geo = getBoardGeometry(rCount);
    const speedMult = speedRef.current === 'turbo' ? 0.58 : speedRef.current === 'fast' ? 0.78 : 1;
    const staggerMs =
      drops.length >= 40 ? 42 : drops.length >= 15 ? 65 : drops.length >= 5 ? 95 : 110;
    const hue: SimBall['hue'] = rk === 'high' ? 'rose' : rk === 'medium' ? 'amber' : 'emerald';

    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const jitter = (Math.random() - 0.5) * 14;
      const startX = BOARD_CX + jitter;
      const startY = 30;
      const endX = BOARD_CX;
      const endY = geo.topY - geo.pegRadius - geo.ballRadius * 0.7;

      const ball: SimBall = {
        id: nextBallIdRef.current++,
        path: d.path,
        bucketIndex: d.bucketIndex,
        multiplier: d.multiplier,
        payout: d.payoutAmount,
        stake: stakePerBall,
        stepIdx: -1,
        segT: 0,
        segDur: 130 * speedMult,
        startX,
        startY,
        endX,
        endY,
        hop: 0,
        x: startX,
        y: startY,
        rights: 0,
        trail: [],
        hue,
        spawnDelay: i * staggerMs * speedMult,
        started: i === 0,
      };
      ballsRef.current.push(ball);
    }
    setActiveBallCount(ballsRef.current.length);
  }

  async function executeBatchDrop(isAuto = false): Promise<boolean> {
    const currentUser = userRef.current;
    if (!currentUser) {
      onNeedAuth();
      return false;
    }
    if (inFlightRef.current) return false;

    const bet = Math.max(5, Math.min(10000, Number(betRef.current) || 5));
    const count = Math.max(1, Math.min(100, Math.floor(Number(countRef.current) || 1)));
    const totalStake = bet * count;
    if (totalStake > currentUser.balanceEgp) {
      setError(
        lang === 'ar'
          ? `رصيدك غير كافٍ لإسقاط ${count} كرة (${formatEgp(totalStake)} ج.م)`
          : `Insufficient balance for ${count} ball${count > 1 ? 's' : ''} (${formatEgp(totalStake)} EGP).`
      );
      return false;
    }

    setError('');
    inFlightRef.current = true;
    if (!isAuto) setSubmitting(true);

    try {
      const res = await apiRequest<{
        drops: DropResultItem[];
        totalStake: number;
        totalPayout: number;
        bestMultiplier: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/plinko/drop-batch', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, rows: rowsRef.current, risk: riskRef.current, count }),
      });

      spawnBalls(res.drops, bet, rowsRef.current, riskRef.current);
      setLastBatchInfo({ count: res.drops.length, payout: res.totalPayout, best: res.bestMultiplier });
      setLastFairness(res.fairness);
      onBalanceUpdate(res.user, res.fairness);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plinko drop failed.');
      return false;
    } finally {
      inFlightRef.current = false;
      if (!isAuto) setSubmitting(false);
    }
  }

  function stopAuto() {
    autoRunningRef.current = false;
    setAutoRunning(false);
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }

  function scheduleNextAuto() {
    if (!autoRunningRef.current) return;

    // Check stop-on-profit / stop-on-loss
    const delta = sessionNetRef.current - autoStartNetRef.current;
    const profitTarget = Number(stopProfitRef.current);
    const lossLimit = Number(stopLossRef.current);
    if (stopProfitRef.current && Number.isFinite(profitTarget) && profitTarget > 0 && delta >= profitTarget) {
      stopAuto();
      return;
    }
    if (stopLossRef.current && Number.isFinite(lossLimit) && lossLimit > 0 && -delta >= lossLimit) {
      stopAuto();
      return;
    }

    if (autoTotalRounds > 0 && autoRemainingRef.current <= 0) {
      stopAuto();
      return;
    }

    const intervalMs =
      speedRef.current === 'turbo'
        ? Math.max(220, countRef.current * 30)
        : speedRef.current === 'fast'
          ? Math.max(420, countRef.current * 55)
          : Math.max(760, countRef.current * 85);

    autoTimerRef.current = window.setTimeout(async () => {
      if (!autoRunningRef.current) return;
      const ok = await executeBatchDrop(true);
      if (!ok) {
        stopAuto();
        return;
      }
      if (autoTotalRounds > 0) {
        autoRemainingRef.current = Math.max(0, autoRemainingRef.current - 1);
        setAutoRemaining(autoRemainingRef.current);
        if (autoRemainingRef.current <= 0) {
          stopAuto();
          return;
        }
      }
      scheduleNextAuto();
    }, intervalMs);
  }

  async function startAuto() {
    if (!user) return onNeedAuth();
    if (autoRunning) return stopAuto();
    setError('');
    autoRunningRef.current = true;
    setAutoRunning(true);
    autoStartNetRef.current = sessionNetRef.current;
    autoRemainingRef.current = autoTotalRounds;
    setAutoRemaining(autoTotalRounds);

    const ok = await executeBatchDrop(true);
    if (!ok) {
      stopAuto();
      return;
    }
    if (autoTotalRounds > 0) {
      autoRemainingRef.current = Math.max(0, autoTotalRounds - 1);
      setAutoRemaining(autoRemainingRef.current);
      if (autoRemainingRef.current <= 0) {
        stopAuto();
        return;
      }
    }
    scheduleNextAuto();
  }

  useEffect(() => {
    return () => {
      autoRunningRef.current = false;
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
    };
  }, []);

  function updateDropCount(raw: number) {
    const clamped = Math.max(1, Math.min(100, Math.floor(raw) || 1));
    setDropCount(clamped);
    setDropCountInput(String(clamped));
  }

  const totalStakeNow = Math.round(betAmount * dropCount * 100) / 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[335px_1fr] gap-4 items-start">
      {/* 2026 Studio Control Panel */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-4 order-2 lg:order-1">
        {/* Manual / Auto Switcher */}
        <div className="pb-control-well rounded-2xl p-1 grid grid-cols-2 gap-1">
          {(['manual', 'auto'] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={autoRunning && m !== 'auto'}
              onClick={() => { sfx.click(); setMode(m); }}
              className={`h-10 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer transition-all ${
                mode === m
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {m === 'manual' ? (lang === 'ar' ? 'يدوي' : 'Manual') : (lang === 'ar' ? 'تلقائي' : 'Auto')}
            </button>
          ))}
        </div>

        <GameBetBar
          lang={lang}
          user={user}
          betAmount={betAmount}
          minBet={5}
          maxBet={10000}
          disabled={autoRunning}
          onChangeBet={setBetAmount}
          onOpenDeposit={onOpenDeposit}
          label={lang === 'ar' ? 'الرهان لكل كرة' : 'Bet Per Ball'}
        />

        {/* Drop Any Amount At Once */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold tracking-wide text-slate-300">
              {lang === 'ar' ? 'عدد الكرات دفعة واحدة' : 'Balls at Once'}
            </span>
            <span className="font-mono-num text-[11px] font-bold text-amber-300">
              {formatEgp(totalStakeNow)} EGP
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="pb-control-well rounded-xl flex items-center px-2.5 w-20 shrink-0 focus-within:border-emerald-400/55">
              <input
                type="number"
                min={1}
                max={100}
                disabled={autoRunning}
                value={dropCountInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setDropCountInput(val);
                  const n = parseInt(val, 10);
                  if (Number.isFinite(n) && n >= 1) setDropCount(Math.min(100, n));
                }}
                onBlur={() => updateDropCount(Number(dropCountInput) || 1)}
                className="w-full h-10 bg-transparent font-mono-num text-sm font-extrabold text-white text-center focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-5 gap-1 flex-1">
              {[1, 5, 10, 25, 50].map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={autoRunning}
                  onClick={() => { sfx.click(); updateDropCount(c); }}
                  className={`h-10 rounded-xl font-mono-num text-[11px] font-bold border cursor-pointer transition-all disabled:opacity-40 ${
                    dropCount === c
                      ? 'bg-amber-400/20 border-amber-300/65 text-amber-200'
                      : 'bg-white/[0.03] border-white/[0.07] text-slate-400 hover:text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Rows & Risk */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'الصفوف' : 'Rows'}
            </label>
            <div className="pb-control-well rounded-xl p-1 grid grid-cols-3 gap-1">
              {([8, 12, 16] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={autoRunning}
                  onClick={() => { sfx.click(); setRows(r); }}
                  className={`h-9 rounded-lg text-xs font-mono-num font-bold cursor-pointer transition-all ${
                    rows === r
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              {lang === 'ar' ? 'المخاطرة' : 'Risk'}
            </label>
            <div className="pb-control-well rounded-xl p-1 grid grid-cols-3 gap-1">
              {(['low', 'medium', 'high'] as const).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  disabled={autoRunning}
                  onClick={() => { sfx.click(); setRisk(rk); }}
                  className={`h-9 rounded-lg text-[10px] font-bold capitalize cursor-pointer transition-all ${
                    risk === rk
                      ? rk === 'high'
                        ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                        : rk === 'medium'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {rk === 'medium' ? 'Med' : rk}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Auto Play Controls */}
        {mode === 'auto' && (
          <div className="rounded-2xl bg-white/[0.025] border border-white/[0.07] p-3.5 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                <span>{lang === 'ar' ? 'عدد الجولات' : 'Auto Rounds'}</span>
                <span className="font-mono-num text-emerald-300">
                  {autoTotalRounds === 0 ? '∞' : autoRunning ? `${autoRemaining} left` : autoTotalRounds}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[0, 10, 25, 50, 100].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={autoRunning}
                    onClick={() => { sfx.click(); setAutoTotalRounds(n); }}
                    className={`h-8 rounded-lg font-mono-num text-[11px] font-bold border cursor-pointer disabled:opacity-40 ${
                      autoTotalRounds === n
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-white'
                    }`}
                  >
                    {n === 0 ? '∞' : n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-slate-300">
                {lang === 'ar' ? 'السرعة' : 'Drop Speed'}
              </span>
              <div className="pb-control-well rounded-xl p-1 grid grid-cols-3 gap-1">
                {(['normal', 'fast', 'turbo'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => { sfx.click(); setSpeed(sp); }}
                    className={`h-8 rounded-lg text-[10px] font-bold uppercase tracking-wide cursor-pointer flex items-center justify-center gap-1 ${
                      speed === sp
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-300/45'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {sp === 'turbo' && <Zap className="w-3 h-3" />}
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'إيقاف عند ربح' : 'Stop on Profit'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={autoRunning}
                  placeholder="Optional"
                  value={stopOnProfit}
                  onChange={(e) => setStopOnProfit(e.target.value)}
                  className="w-full h-9 rounded-xl pb-control-well px-2.5 font-mono-num text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-400/50"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-slate-400">
                  {lang === 'ar' ? 'إيقاف عند خسارة' : 'Stop on Loss'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={autoRunning}
                  placeholder="Optional"
                  value={stopOnLoss}
                  onChange={(e) => setStopOnLoss(e.target.value)}
                  className="w-full h-9 rounded-xl pb-control-well px-2.5 font-mono-num text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-rose-400/50"
                />
              </div>
            </div>
          </div>
        )}

        {/* Primary Action CTA */}
        {mode === 'manual' ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => executeBatchDrop(false)}
            className="w-full h-13 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-55 flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {dropCount > 1
                ? lang === 'ar'
                  ? `أسقط ${dropCount} كرة`
                  : `DROP ${dropCount} BALLS`
                : lang === 'ar'
                  ? 'أسقط الكرة'
                  : 'DROP BALL'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={startAuto}
            className={`w-full h-13 rounded-2xl font-display font-black text-sm tracking-wide cursor-pointer flex items-center justify-center gap-2 transition-all ${
              autoRunning
                ? 'bg-gradient-to-b from-rose-500 to-rose-700 text-white border border-rose-300/40 shadow-[0_0_24px_-6px_rgba(244,63,94,0.75)]'
                : 'pb-btn-primary'
            }`}
          >
            {autoRunning ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>
              {autoRunning
                ? lang === 'ar'
                  ? 'إيقاف التلقائي'
                  : `STOP AUTO${autoTotalRounds > 0 ? ` (${autoRemaining})` : ''}`
                : lang === 'ar'
                  ? 'تشغيل اللعب التلقائي'
                  : 'START AUTO PLAY'}
            </span>
          </button>
        )}

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Session Stats Strip (real session values only) */}
        <div className="grid grid-cols-3 gap-2">
          <div className="pb-stat-strip rounded-xl p-2 text-center">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'نشط' : 'Active'}
            </div>
            <div className="font-mono-num text-xs font-extrabold text-amber-300 mt-0.5">{activeBallCount}</div>
          </div>
          <div className="pb-stat-strip rounded-xl p-2 text-center">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'الكرات' : 'Drops'}
            </div>
            <div className="font-mono-num text-xs font-extrabold text-white mt-0.5">{sessionDrops}</div>
          </div>
          <div className="pb-stat-strip rounded-xl p-2 text-center">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">
              {lang === 'ar' ? 'الصافي' : 'Net'}
            </div>
            <div className={`font-mono-num text-xs font-extrabold mt-0.5 ${sessionNet > 0 ? 'text-emerald-400' : sessionNet < 0 ? 'text-rose-400' : 'text-slate-300'}`}>
              {sessionNet > 0 ? '+' : ''}{sessionNet.toFixed(0)}
            </div>
          </div>
        </div>

        {lastFairness && (
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'تحقق من عدالة الإسقاط' : 'Verify last drop fairness'}</span>
          </button>
        )}
      </div>

      {/* 2026 Real-Physics Plinko Canvas Arena + Right Vertical Hit Feed */}
      <div className="rounded-3xl pb-stage-panel p-3 sm:p-5 order-1 lg:order-2 overflow-hidden">
        <div className="flex items-stretch gap-3">
          <div className="flex-1 min-w-0 relative">
            <canvas
              ref={canvasRef}
              className="w-full h-auto block select-none"
              style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
            />
            {lastBatchInfo && lastBatchInfo.count > 1 && (
              <div className="mt-2 flex items-center justify-center gap-3 text-xs font-semibold">
                <span className="text-slate-400">
                  {lastBatchInfo.count}× drop
                </span>
                <span className="text-amber-300 font-mono-num">
                  Best {lastBatchInfo.best}×
                </span>
                <span className="text-emerald-300 font-mono-num">
                  +{formatEgp(lastBatchInfo.payout)} EGP
                </span>
              </div>
            )}
          </div>

          {/* Vertical Stake-Style Multiplier Hit Feed */}
          <div className="hidden sm:flex flex-col gap-1.5 w-[64px] shrink-0 pt-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500 text-center pb-1">
              Hits
            </div>
            {recentDrops.length === 0 ? (
              <div className="text-[10px] text-slate-600 text-center pt-4">—</div>
            ) : (
              recentDrops.map((item) => {
                const cls =
                  item.mult >= 10
                    ? 'bg-gradient-to-b from-rose-500 to-rose-700 text-white border-rose-300/50 shadow-[0_0_12px_-3px_rgba(244,63,94,0.7)]'
                    : item.mult >= 2
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#261402] border-amber-200/60'
                      : item.mult >= 1
                        ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-[#032116] border-emerald-200/50'
                        : 'bg-white/[0.06] text-slate-300 border-white/10';
                return (
                  <div
                    key={item.id}
                    className={`h-8 rounded-lg border font-mono-num text-[11px] font-black flex items-center justify-center animate-pb-ball-pop ${cls}`}
                  >
                    {item.mult}×
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Mobile horizontal recent hit ribbon */}
        {recentDrops.length > 0 && (
          <div className="flex sm:hidden items-center gap-1.5 overflow-x-auto pt-3 mt-1 border-t border-white/[0.06]">
            {recentDrops.slice(0, 8).map((item) => (
              <span
                key={item.id}
                className={`shrink-0 px-2 py-1 rounded-lg font-mono-num text-[10px] font-black border ${
                  item.mult >= 10
                    ? 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                    : item.mult >= 2
                      ? 'bg-amber-400/20 border-amber-300/50 text-amber-200'
                      : item.mult >= 1
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : 'bg-white/[0.05] border-white/10 text-slate-400'
                }`}
              >
                {item.mult}×
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Helper for crisp rounded canvas slots
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
