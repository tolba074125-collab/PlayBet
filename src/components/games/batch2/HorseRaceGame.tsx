import { useEffect, useRef, useState } from 'react';
import { Flag, Trophy } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { HORSE_COLORS, HORSE_NAMES, HORSE_ODDS } from '../../../lib/batch2Engines';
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

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SimState {
  phase: 'idle' | 'countdown' | 'running' | 'photo' | 'finished';
  startTime: number;
  durationMs: number;
  gateOpen: number;
  progress: number[];
  vel: number[];
  stridePhase: number[];
  waveSeeds: number[];
  finishRank: number[];
  winner: number;
  chosen: number;
  dust: DustParticle[];
  photoFlash: number;
  finishTimes: number[];
}

const RACE_DURATION_MS = 4200;

function drawGallopingHorse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  number: number,
  stride: number,
  speedNorm: number,
  isUserPick: boolean,
  isLeader: boolean,
  isIdle: boolean,
) {
  ctx.save();
  const bounce = isIdle ? Math.sin(stride * 0.35) * 0.8 : Math.sin(stride * 2) * (1.8 + speedNorm * 1.4);
  const tilt = isIdle ? 0 : Math.cos(stride * 2) * 0.045 * (0.4 + speedNorm);
  ctx.translate(x, y + bounce);
  ctx.rotate(tilt);

  // Turf shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(-2, 17 - bounce * 0.4, 21, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selection / Leader halo under hooves
  if (isUserPick) {
    ctx.strokeStyle = 'rgba(250,204,21,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-2, 17 - bounce * 0.4, 24, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Animated horse coat palette derived slightly darker for contrast
  const coatPalette = ['#7c2d12', '#1e293b', '#9a3412', '#451a03', '#b45309', '#3f3f46'];
  const coat = coatPalette[number % coatPalette.length];
  const coatHighlight = '#d6a276';

  const legSwing1 = isIdle ? 0.08 : Math.sin(stride) * 0.72 * (0.35 + speedNorm * 0.7);
  const legSwing2 = isIdle ? -0.06 : Math.sin(stride + Math.PI * 0.85) * 0.72 * (0.35 + speedNorm * 0.7);
  const hindSwing1 = isIdle ? -0.05 : Math.sin(stride + Math.PI * 0.3) * 0.68 * (0.35 + speedNorm * 0.7);
  const hindSwing2 = isIdle ? 0.07 : Math.sin(stride + Math.PI * 1.15) * 0.68 * (0.35 + speedNorm * 0.7);

  const drawLeg = (hipX: number, hipY: number, angle: number, shade: string) => {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);
    ctx.strokeStyle = shade;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(angle * 0.6) * 2, 7.5);
    ctx.lineTo(-Math.sin(Math.abs(angle)) * 3.5, 13.5);
    ctx.stroke();
    // White fetlock & dark hoof
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-Math.sin(Math.abs(angle)) * 3.5, 14, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Far-side legs (darker)
  drawLeg(-11, 3, hindSwing2, '#27130a');
  drawLeg(9, 3, legSwing2, '#27130a');

  // Flowing tail
  const tailWave = isIdle ? Math.sin(stride * 0.5) * 2 : Math.sin(stride * 1.6) * 4.5;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-15, -2);
  ctx.quadraticCurveTo(-24, -4 + tailWave * 0.5, -28 - speedNorm * 6, 3 + tailWave);
  ctx.stroke();

  // Muscular barrel / torso
  const bodyGrad = ctx.createLinearGradient(-15, -8, 12, 8);
  bodyGrad.addColorStop(0, coat);
  bodyGrad.addColorStop(0.55, coatHighlight);
  bodyGrad.addColorStop(1, coat);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(-1, 0, 15.5, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Near-side legs
  drawLeg(-10, 3, hindSwing1, coat);
  drawLeg(10, 3, legSwing1, coat);

  // Articulated neck & head
  const headBob = isIdle ? Math.sin(stride * 0.4) * 1 : Math.sin(stride + 0.6) * 2.4;
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(9, -3);
  ctx.lineTo(19, -13 + headBob * 0.5);
  ctx.lineTo(24, -12 + headBob * 0.6);
  ctx.lineTo(16, 2);
  ctx.closePath();
  ctx.fill();

  // Head & muzzle
  ctx.beginPath();
  ctx.moveTo(19, -14 + headBob * 0.6);
  ctx.lineTo(29, -8 + headBob);
  ctx.lineTo(27.5, -4.5 + headBob);
  ctx.lineTo(18, -8 + headBob * 0.6);
  ctx.closePath();
  ctx.fill();

  // Bridle & white blaze
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(27, -6.5 + headBob);
  ctx.lineTo(9, -7);
  ctx.stroke();

  // Saddlecloth with crisp racer number
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-9, -7.5, 13, 10, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#090d16';
  ctx.font = '900 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${number + 1}`, -2.5, -2.2);

  // Jockey torso (silk color) crouching forward
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(2, -10.5, 6.5, 4.2, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Jockey breeches & boot
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-2, -8);
  ctx.lineTo(4, -5);
  ctx.lineTo(1, -2);
  ctx.closePath();
  ctx.fill();

  // Jockey helmet + visor
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(8.5, -14.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Crown badge if currently leading
  if (isLeader && !isIdle) {
    ctx.fillStyle = '#fde047';
    ctx.font = '900 9px system-ui, sans-serif';
    ctx.fillText('1ST', -2, -21);
  }

  ctx.restore();
}

export function HorseRaceGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [pick, setPick] = useState(0);
  const [racing, setRacing] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState('IN STARTING STALLS');
  const [liveOrder, setLiveOrder] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [podium, setPodium] = useState<number[] | null>(null);
  const [result, setResult] = useState<{ winner: number; won: boolean; payout: number; mult: number } | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const simRef = useRef<SimState>({
    phase: 'idle',
    startTime: 0,
    durationMs: RACE_DURATION_MS,
    gateOpen: 0,
    progress: [0, 0, 0, 0, 0, 0],
    vel: [0, 0, 0, 0, 0, 0],
    stridePhase: [0, 1.1, 2.2, 3.3, 4.4, 5.5],
    waveSeeds: [0.3, 1.7, 2.5, 3.9, 5.1, 6.4],
    finishRank: [0, 1, 2, 3, 4, 5],
    winner: 0,
    chosen: 0,
    dust: [],
    photoFlash: 0,
    finishTimes: [0, 0, 0, 0, 0, 0],
  });

  useEffect(() => {
    simRef.current.chosen = pick;
  }, [pick]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let orderTick = 0;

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
      const skyH = 74;
      const railTop = skyH;
      const turfTop = skyH + 14;
      const turfBottom = H - 20;
      const laneH = (turfBottom - turfTop) / 6;
      const startX = 56;
      const finishX = W - 62;
      const trackSpan = Math.max(120, finishX - startX);

      // Physics & Multi-Phase Race Progression
      if (s.phase === 'countdown') {
        s.gateOpen = Math.min(1, s.gateOpen + dt * 6);
        for (let i = 0; i < 6; i++) s.stridePhase[i] += dt * 4;
      } else if (s.phase === 'running' || s.phase === 'photo') {
        s.gateOpen = 1;
        const elapsed = now - s.startTime;
        const t = Math.min(1.12, elapsed / s.durationMs);

        for (let i = 0; i < 6; i++) {
          const rankIdx = s.finishRank.indexOf(i); // 0 = winner, 1 = 2nd, ..., 5 = 6th
          const targetTotalTime = 1.0 + rankIdx * 0.032; // Winner crosses at t=1.0, others stagger cleanly behind
          const baseT = Math.min(1.06, t / targetTotalTime);

          // Multi-phase surge profile: early scramble -> mid-race tactical weave -> final furlong kick
          const wave =
            Math.sin(t * Math.PI * 3.2 + s.waveSeeds[i]) * 0.038 * Math.sin(t * Math.PI) +
            Math.cos(t * Math.PI * 5.0 + i * 1.4) * 0.018 * (1 - t);
          const kick = rankIdx === 0 ? Math.pow(Math.max(0, t - 0.55) / 0.45, 2) * 0.045 : 0;

          const prev = s.progress[i];
          const easeT = baseT < 0.15 ? (baseT * baseT) / 0.15 : baseT;
          const next = Math.min(1.04, Math.max(prev, easeT + wave + kick));
          s.vel[i] = (next - prev) / Math.max(0.008, dt);
          s.progress[i] = next;
          s.stridePhase[i] += dt * (11 + s.vel[i] * 38);

          // Emit turf clods & dust from rear hooves
          if (next < 1.02 && Math.random() < 0.55) {
            const hx = startX + Math.min(1.03, next) * trackSpan;
            const hy = turfTop + i * laneH + laneH * 0.54;
            s.dust.push({
              x: hx - 14 + (Math.random() - 0.5) * 6,
              y: hy + 13,
              vx: -45 - Math.random() * 55,
              vy: -18 - Math.random() * 28,
              size: 1.8 + Math.random() * 2.8,
              life: 0,
              maxLife: 0.42 + Math.random() * 0.25,
              color: Math.random() > 0.35 ? 'rgba(217, 249, 157, 0.55)' : 'rgba(120, 53, 15, 0.7)',
            });
          }
        }

        // Photo finish trigger when winner hits 1.0
        if (s.phase === 'running' && s.progress[s.winner] >= 1.0) {
          s.phase = 'photo';
          s.photoFlash = 1;
        }

        // Throttle live order HUD updates (~10Hz)
        if (now - orderTick > 100) {
          orderTick = now;
          const sorted = [0, 1, 2, 3, 4, 5].sort((a, b) => s.progress[b] - s.progress[a]);
          setLiveOrder(sorted);
        }
      } else {
        for (let i = 0; i < 6; i++) s.stridePhase[i] += dt * 3;
      }

      if (s.photoFlash > 0) s.photoFlash = Math.max(0, s.photoFlash - dt * 2.4);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Twilight Floodlit Stadium Sky & Grandstand Silhouettes
      const skyGrad = ctx.createLinearGradient(0, 0, 0, skyH);
      skyGrad.addColorStop(0, '#09111f');
      skyGrad.addColorStop(1, '#162c3f');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, skyH);

      // Stadium Roof & Crowd Tiers
      ctx.fillStyle = '#0c1829';
      ctx.fillRect(0, 26, W, skyH - 26);
      for (let gx = 16; gx < W; gx += 22) {
        // Grandstand crowd dots
        ctx.fillStyle = gx % 44 === 0 ? 'rgba(251,191,36,0.35)' : gx % 66 === 0 ? 'rgba(56,189,248,0.3)' : 'rgba(255,255,255,0.16)';
        ctx.fillRect(gx, 36 + (gx % 3) * 4, 5, 4);
        ctx.fillRect(gx + 8, 48 + ((gx + 2) % 3) * 3, 5, 4);
      }
      // Stadium floodlight towers
      for (const lx of [W * 0.18, W * 0.5, W * 0.82]) {
        const beam = ctx.createRadialGradient(lx, 12, 2, lx, 24, 95);
        beam.addColorStop(0, 'rgba(254,249,195,0.55)');
        beam.addColorStop(1, 'rgba(254,249,195,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.arc(lx, 24, 95, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lx - 10, 8, 20, 5);
      }

      // 2. White Top Track Rail + Distance Furlong Markers
      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, railTop, W, 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, railTop + 5, W, 3);
      const markers = [
        { pct: 0, label: 'START' },
        { pct: 0.25, label: '150m' },
        { pct: 0.5, label: '300m' },
        { pct: 0.75, label: '450m' },
        { pct: 1, label: 'FINISH' },
      ];
      for (const m of markers) {
        const mx = startX + m.pct * trackSpan;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(mx - 1, railTop + 1, 2, 12);
        ctx.fillStyle = m.pct === 1 ? '#fde047' : '#cbd5e1';
        ctx.font = '800 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(m.label, mx, railTop - 4);
      }

      // 3. Emerald Mowed Turf Lanes & Vertical Distance Guide Lines
      for (let i = 0; i < 6; i++) {
        const ly = turfTop + i * laneH;
        const g = ctx.createLinearGradient(0, ly, 0, ly + laneH);
        if (i % 2 === 0) {
          g.addColorStop(0, '#065f46');
          g.addColorStop(1, '#044e3a');
        } else {
          g.addColorStop(0, '#047857');
          g.addColorStop(1, '#065f46');
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, ly, W, laneH);

        // User-picked lane highlight ribbon
        if (i === s.chosen) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
          ctx.fillRect(0, ly, W, laneH);
        }

        // Lane divider line
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, ly + laneH);
        ctx.lineTo(W, ly + laneH);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Subtle vertical turf furlong lines
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (const pct of [0.25, 0.5, 0.75]) {
        const lx = startX + pct * trackSpan;
        ctx.beginPath();
        ctx.moveTo(lx, turfTop);
        ctx.lineTo(lx, turfBottom);
        ctx.stroke();
      }

      // 4. Checkered Finish Line + Photo-Finish Tower
      for (let y = turfTop; y < turfBottom; y += 12) {
        for (let k = 0; k < 2; k++) {
          ctx.fillStyle = (Math.floor((y - turfTop) / 12) + k) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(finishX + k * 7, y, 7, Math.min(12, turfBottom - y));
        }
      }
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(finishX, turfTop);
      ctx.lineTo(finishX, turfBottom);
      ctx.stroke();

      // 5. Mechanical 6-Stall Starting Gate
      for (let i = 0; i < 6; i++) {
        const ly = turfTop + i * laneH;
        // Gate box frame
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(10, ly + 4, 40, laneH - 8);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(10, ly + 4, 40, laneH - 8);

        // Stall silk badge
        ctx.fillStyle = HORSE_COLORS[i];
        ctx.beginPath();
        ctx.roundRect(14, ly + laneH * 0.5 - 8, 18, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.font = '900 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${i + 1}`, 23, ly + laneH * 0.5);

        // Swinging gate doors
        const doorAngle = s.gateOpen * 1.35;
        ctx.save();
        ctx.translate(50, ly + 5);
        ctx.rotate(-doorAngle);
        ctx.strokeStyle = s.gateOpen > 0.2 ? '#4ade80' : '#f87171';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, (laneH - 10) * 0.5);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Turf Dust & Clod Particles
      for (let i = s.dust.length - 1; i >= 0; i--) {
        const p = s.dust[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 65 * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          s.dust.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Determine Leader & Draw Articulated Galloping Horses
      let leaderIdx = 0;
      let maxProg = -1;
      for (let i = 0; i < 6; i++) {
        if (s.progress[i] > maxProg) {
          maxProg = s.progress[i];
          leaderIdx = i;
        }
      }

      for (let i = 0; i < 6; i++) {
        const ly = turfTop + i * laneH;
        const prog = s.phase === 'idle' ? 0 : s.progress[i];
        const hx = startX - 8 + prog * trackSpan;
        const hy = ly + laneH * 0.52;
        const speedNorm = Math.min(1, s.vel[i] * 3.2);
        drawGallopingHorse(
          ctx,
          hx,
          hy,
          HORSE_COLORS[i],
          i,
          s.stridePhase[i],
          speedNorm,
          i === s.chosen,
          i === leaderIdx && maxProg > 0.05,
          s.phase === 'idle' || s.phase === 'finished',
        );
      }

      // 8. Bottom White Rail
      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, turfBottom, W, H - turfBottom);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, turfBottom + 4, W, 3);

      // 9. Photo-Finish Camera Flash Overlay
      if (s.photoFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${s.photoFlash * 0.52})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function startRace() {
    if (!user) return onNeedAuth();
    if (racing) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setRacing(true);
    setResult(null);
    setPodium(null);
    setError('');
    setPhaseLabel('GATES LOCKED — LOADING...');
    sfx.click();

    const s = simRef.current;
    s.phase = 'idle';
    s.gateOpen = 0;
    s.progress = [0, 0, 0, 0, 0, 0];
    s.vel = [0, 0, 0, 0, 0, 0];
    s.dust = [];
    s.photoFlash = 0;

    try {
      const res = await apiRequest<{
        winner: number;
        speeds: number[];
        multiplier: number;
        won: boolean;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/horserace/race', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, pick }),
      });

      // Build deterministic finish ranking: winner is rank 0, rest ordered by server speeds desc
      const others = [0, 1, 2, 3, 4, 5]
        .filter((i) => i !== res.winner)
        .sort((a, b) => (res.speeds[b] ?? 0) - (res.speeds[a] ?? 0));
      const rankOrder = [res.winner, ...others];

      s.winner = res.winner;
      s.finishRank = rankOrder;
      s.waveSeeds = res.speeds.map((sp, i) => sp * 11 + i * 1.7);
      s.phase = 'countdown';
      setPhaseLabel('AND THEY ARE OFF!');
      sfx.whoosh();

      const tGate = window.setTimeout(() => {
        s.phase = 'running';
        s.startTime = performance.now();
        setPhaseLabel('FULL GALLOP — MID-RACE');
      }, 220);

      const tStretch = window.setTimeout(() => {
        setPhaseLabel('FINAL FURLONG SPRINT!');
      }, 2600);

      const tEnd = window.setTimeout(() => {
        s.phase = 'finished';
        setRacing(false);
        setPhaseLabel(`PHOTO FINISH: #${res.winner + 1} ${HORSE_NAMES[res.winner].toUpperCase()}`);
        setLiveOrder(rankOrder);
        setPodium(rankOrder.slice(0, 3));
        setResult({ winner: res.winner, won: res.won, payout: res.payoutAmount, mult: res.multiplier });
        if (res.won) sfx.jackpot();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, RACE_DURATION_MS + 320);

      timersRef.current.push(tGate, tStretch, tEnd);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setRacing(false);
      setPhaseLabel('IN STARTING STALLS');
      s.phase = 'idle';
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#0f261b] to-[#08120e] border border-emerald-400/30 p-5 space-y-3.5 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center">
            <Trophy className="w-4 h-4 text-emerald-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Derby Sprint</div>
            <div className="text-[10px] text-emerald-300/80 uppercase tracking-wider">6-Furlong Turf Championship</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={racing} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="space-y-1.5">
          {HORSE_NAMES.map((n, i) => {
            const isSelected = pick === i;
            const livePos = liveOrder.indexOf(i) + 1;
            return (
              <button
                key={n}
                type="button"
                disabled={racing}
                onClick={() => setPick(i)}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between text-xs cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-emerald-500/20 border-amber-300 text-white shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                    : 'bg-black/35 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span className="flex items-center gap-2 font-bold">
                  <span className="w-5 h-5 rounded-md font-mono-num text-[10px] font-black text-slate-950 flex items-center justify-center" style={{ backgroundColor: HORSE_COLORS[i] }}>
                    {i + 1}
                  </span>
                  <span>{n}</span>
                  {isSelected && <span className="text-[10px] font-black text-amber-300 uppercase">PICK</span>}
                </span>
                <span className="flex items-center gap-2 font-mono-num">
                  {(racing || podium) && (
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${livePos === 1 ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
                      P{livePos}
                    </span>
                  )}
                  <span className="font-black text-amber-300">{HORSE_ODDS[i].toFixed(1)}×</span>
                </span>
              </button>
            );
          })}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={startRace}
          disabled={racing}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-emerald-500 text-[#052218] font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98] disabled:opacity-60"
        >
          {racing ? 'RACE IN PROGRESS...' : `BACK #${pick + 1} (${HORSE_ODDS[pick].toFixed(1)}×)`}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-emerald-400/30 bg-[#051a12] shadow-2xl flex flex-col justify-between order-1 lg:order-2">
        {/* Live Race Call & Order Ticker */}
        <div className="px-4 py-2.5 bg-black/55 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-display font-black text-amber-300 tracking-wide">
            <Flag className="w-3.5 h-3.5 text-emerald-400" />
            <span>{phaseLabel}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-[11px]">
            {liveOrder.slice(0, 3).map((horseIdx, pos) => (
              <span
                key={horseIdx}
                className={`px-2 py-0.5 rounded-md border flex items-center gap-1 font-bold ${
                  pos === 0 ? 'bg-amber-400/20 border-amber-300 text-amber-200' : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: HORSE_COLORS[horseIdx] }} />
                <span>{pos + 1}. #{horseIdx + 1}</span>
              </span>
            ))}
          </div>
        </div>

        <canvas ref={canvasRef} className="block w-full h-[390px]" />

        {(podium || result) && (
          <div className="p-3.5 bg-black/75 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 animate-pb-pop-in">
            {podium && (
              <div className="flex items-center gap-2 text-xs font-mono-num">
                {podium.map((hIdx, pIdx) => (
                  <span key={hIdx} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10">
                    <span className={pIdx === 0 ? 'text-amber-300 font-black' : 'text-slate-400 font-bold'}>
                      {pIdx === 0 ? '1ST' : pIdx === 1 ? '2ND' : '3RD'}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: HORSE_COLORS[hIdx] }} />
                    <span className="text-white font-bold">#{hIdx + 1} {HORSE_NAMES[hIdx]}</span>
                  </span>
                ))}
              </div>
            )}
            {result && (
              <span className={`font-display text-sm sm:text-base font-black ${result.won ? 'text-amber-300' : 'text-slate-300'}`}>
                {result.won ? `WIN +${formatEgp(result.payout)} EGP (${result.mult}×)` : 'No payout — Pick next winner'}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
