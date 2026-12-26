import { useEffect, useRef, useState } from 'react';
import { CircleDot } from 'lucide-react';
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

interface PinState {
  baseX: number;
  baseY: number;
  row: number;
  col: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  va: number;
  knocked: boolean;
  hitTime: number;
}

interface ImpactSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

function createInitialPins(): PinState[] {
  const pins: PinState[] = [];
  // Standard 10-pin triangle (row 0 = headpin #1 nearest bowler, row 3 = back row #7-#10)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col <= row; col++) {
      const bx = (col - row / 2) * 28;
      const by = 112 - row * 15;
      pins.push({
        baseX: bx,
        baseY: by,
        row,
        col,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        va: 0,
        knocked: false,
        hitTime: 0,
      });
    }
  }
  return pins;
}

export function BowlingGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [rolling, setRolling] = useState(false);
  const [pinDiagram, setPinDiagram] = useState<boolean[]>(Array(10).fill(true));
  const [res, setRes] = useState<{ label: string; pins: number; mult: number; payout: number } | null>(null);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const sim = useRef({
    phase: 'idle' as 'idle' | 'rolling' | 'impact' | 'settled',
    ballT: 0,
    ballSpin: 0,
    hookSide: 1,
    downCount: 0,
    impactDone: false,
    sweepY: 0,
    pins: createInitialPins(),
    sparks: [] as ImpactSpark[],
    knockOrder: [] as number[],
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width));
      const H = 380;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = sim.current;
      const cx = W * 0.5;
      const topHalfW = Math.min(115, W * 0.19);
      const botHalfW = Math.min(265, W * 0.42);
      const deckY = 48;
      const foulY = H - 24;

      // Advance simulation physics
      if (s.phase === 'rolling') {
        s.ballT = Math.min(1.06, s.ballT + dt * 0.92);
        s.ballSpin += dt * 16;

        // Trigger realistic pin scatter as ball enters headpin pocket (t ~ 0.86)
        if (!s.impactDone && s.ballT >= 0.86) {
          s.impactDone = true;
          s.phase = 'impact';
          const isGolden = s.downCount === 10;
          for (let i = 0; i < 10; i++) {
            const willFall = s.knockOrder.includes(i);
            const p = s.pins[i];
            if (willFall) {
              p.knocked = true;
              const sideDir = p.baseX === 0 ? s.hookSide : Math.sign(p.baseX);
              p.vx = sideDir * (75 + Math.random() * 140) + (Math.random() - 0.5) * 60;
              p.vy = -55 - Math.random() * 110;
              p.va = sideDir * (5 + Math.random() * 8);
            }
          }
          // Pocket impact sparks
          const hitY = deckY + 72;
          for (let k = 0; k < (isGolden ? 34 : 18); k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 210;
            s.sparks.push({
              x: cx + s.hookSide * 8,
              y: hitY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 35,
              life: 0,
              color: isGolden ? (k % 2 === 0 ? '#fde047' : '#ffffff') : (k % 2 === 0 ? '#e879f9' : '#38bdf8'),
            });
          }
        }
      } else if (s.phase === 'impact') {
        s.ballT = Math.min(1.18, s.ballT + dt * 0.72);
        s.ballSpin += dt * 11;
      }

      // Update pin scatter kinematics
      for (const p of s.pins) {
        if (p.knocked) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy += 120 * dt;
          p.angle += p.va * dt;
          p.va *= 0.95;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Cosmic Alley Interior & Overhead Neon Arch
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#09061e');
      bg.addColorStop(0.45, '#140c36');
      bg.addColorStop(1, '#070514');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Pin deck dark housing mask
      ctx.fillStyle = '#050412';
      ctx.beginPath();
      ctx.roundRect(cx - topHalfW - 22, 12, (topHalfW + 22) * 2, 108, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,121,249,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Overhead neon score sign strip
      ctx.fillStyle = s.downCount === 10 && s.impactDone ? '#fde047' : '#38bdf8';
      ctx.font = '900 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        s.phase === 'idle'
          ? 'READY ON APPROACH'
          : s.impactDone
            ? s.downCount === 10
              ? 'STRIKE! 10 / 10 PINS'
              : `${s.downCount} PINS DOWN`
            : 'BALL IN MOTION...',
        cx,
        29,
      );

      // 2. Perspective Maple Lane Surface
      const laneGrad = ctx.createLinearGradient(0, deckY, 0, H);
      laneGrad.addColorStop(0, '#9a622a');
      laneGrad.addColorStop(0.35, '#d69754');
      laneGrad.addColorStop(1, '#e7b174');
      ctx.fillStyle = laneGrad;
      ctx.beginPath();
      ctx.moveTo(cx - topHalfW, deckY);
      ctx.lineTo(cx + topHalfW, deckY);
      ctx.lineTo(cx + botHalfW, H);
      ctx.lineTo(cx - botHalfW, H);
      ctx.closePath();
      ctx.fill();

      // Perspective wooden board plank lines (10 planks)
      ctx.strokeStyle = 'rgba(84,45,10,0.22)';
      ctx.lineWidth = 1;
      for (let b = -4; b <= 4; b++) {
        const ratio = b / 5;
        ctx.beginPath();
        ctx.moveTo(cx + topHalfW * ratio, deckY);
        ctx.lineTo(cx + botHalfW * ratio, H);
        ctx.stroke();
      }

      // Glossy center oil reflection sheen
      const oil = ctx.createLinearGradient(cx - 50, 0, cx + 50, 0);
      oil.addColorStop(0, 'rgba(255,255,255,0)');
      oil.addColorStop(0.5, 'rgba(255,255,255,0.16)');
      oil.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = oil;
      ctx.beginPath();
      ctx.moveTo(cx - topHalfW * 0.4, deckY);
      ctx.lineTo(cx + topHalfW * 0.4, deckY);
      ctx.lineTo(cx + botHalfW * 0.45, H);
      ctx.lineTo(cx - botHalfW * 0.45, H);
      ctx.closePath();
      ctx.fill();

      // Lane Targeting Chevrons (Arrows)
      ctx.strokeStyle = 'rgba(120,53,15,0.55)';
      ctx.lineWidth = 2;
      for (let a = -2; a <= 2; a++) {
        const yArrow = H * 0.66 - Math.abs(a) * 8;
        const tArrow = (yArrow - deckY) / (H - deckY);
        const halfHere = topHalfW + (botHalfW - topHalfW) * tArrow;
        const ax = cx + (a / 3.4) * halfHere;
        ctx.beginPath();
        ctx.moveTo(ax - 5, yArrow + 5);
        ctx.lineTo(ax, yArrow - 4);
        ctx.lineTo(ax + 5, yArrow + 5);
        ctx.stroke();
      }

      // Foul Line
      const foulT = (foulY - deckY) / (H - deckY);
      const foulHalf = topHalfW + (botHalfW - topHalfW) * foulT;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - foulHalf, foulY);
      ctx.lineTo(cx + foulHalf, foulY);
      ctx.stroke();

      // 3. Glowing Neon Gutters
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx - topHalfW - 6, deckY);
      ctx.lineTo(cx - botHalfW - 10, H);
      ctx.stroke();
      ctx.strokeStyle = '#a855f7';
      ctx.beginPath();
      ctx.moveTo(cx + topHalfW + 6, deckY);
      ctx.lineTo(cx + botHalfW + 10, H);
      ctx.stroke();

      // 4. Sculpted Bowling Pins (draw back row -> front row for proper overlap)
      for (let idx = 9; idx >= 0; idx--) {
        const p = s.pins[idx];
        const px = cx + p.baseX + p.x;
        const py = p.baseY + p.y;
        const depthScale = 0.84 + p.row * 0.055;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.angle);
        ctx.scale(depthScale, depthScale);

        // Pin shadow
        if (!p.knocked) {
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(0, 1, 7, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bottle silhouette
        const pinGrad = ctx.createLinearGradient(-6, 0, 6, 0);
        pinGrad.addColorStop(0, '#cbd5e1');
        pinGrad.addColorStop(0.35, '#ffffff');
        pinGrad.addColorStop(1, '#94a3b8');
        ctx.fillStyle = pinGrad;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.bezierCurveTo(-7.5, -8, -6, -15, -2.5, -21);
        ctx.lineTo(-2.8, -28);
        ctx.arc(0, -28, 2.8, Math.PI, 0, false);
        ctx.lineTo(2.5, -21);
        ctx.bezierCurveTo(6, -15, 7.5, -8, 4, 0);
        ctx.closePath();
        ctx.fill();

        // Red neck stripes
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-2.7, -23.5, 5.4, 1.8);
        ctx.fillRect(-2.6, -20.5, 5.2, 1.8);
        ctx.restore();
      }

      // 5. Rolling Ball with Hook Trajectory + Spinning Finger Holes
      const bt = Math.min(1.05, s.ballT);
      // Slight hook curve toward 1-3 pocket
      const hookOffset = bt < 0.55 ? (bt / 0.55) * 28 * s.hookSide : (28 - ((bt - 0.55) / 0.45) * 21) * s.hookSide;
      const bx = cx + hookOffset * (1 - bt * 0.45);
      const by = H - 36 - bt * (H - 134);
      const br = 26 - bt * 14.5;

      // Ball shadow
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(bx + 3, by + br * 0.72, br * 0.95, br * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy Marble Ball Gradient
      const bGrad = ctx.createRadialGradient(bx - br * 0.32, by - br * 0.34, 2, bx, by, br);
      bGrad.addColorStop(0, '#f5d0fe');
      bGrad.addColorStop(0.4, '#c026d3');
      bGrad.addColorStop(0.85, '#581c87');
      bGrad.addColorStop(1, '#1e0b36');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();

      // Spinning finger holes
      const holeAngle = s.ballSpin;
      const hxOff = Math.cos(holeAngle) * br * 0.34;
      const hyOff = Math.sin(holeAngle) * br * 0.25;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.arc(bx + hxOff, by + hyOff, br * 0.12, 0, Math.PI * 2);
      ctx.arc(bx + hxOff + br * 0.22, by + hyOff - br * 0.1, br * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // 6. Pocket Collision Sparks
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.life += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 180 * dt;
        const alpha = Math.max(0, 1 - sp.life / 0.55);
        if (alpha <= 0) {
          s.sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function roll() {
    if (!user) return onNeedAuth();
    if (rolling) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);

    setRolling(true);
    setRes(null);
    setError('');
    setPinDiagram(Array(10).fill(true));
    sfx.whoosh();

    const s = sim.current;
    s.phase = 'rolling';
    s.ballT = 0;
    s.ballSpin = 0;
    s.hookSide = Math.random() > 0.5 ? 1 : -1;
    s.downCount = 0;
    s.impactDone = false;
    s.pins = createInitialPins();
    s.sparks = [];
    s.knockOrder = [];

    try {
      const r = await apiRequest<{
        pins: number;
        multiplier: number;
        label: string;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/bowling/roll', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });

      s.downCount = r.pins;
      // Front-to-back natural pin knock order (0 = headpin first)
      const naturalOrder = [0, 1, 2, 4, 3, 5, 7, 8, 6, 9];
      s.knockOrder = naturalOrder.slice(0, r.pins);

      timerRef.current = window.setTimeout(() => {
        s.phase = 'settled';
        setRolling(false);
        const standing = Array.from({ length: 10 }, (_, idx) => !s.knockOrder.includes(idx));
        setPinDiagram(standing);
        setRes({ label: r.label, pins: r.pins, mult: r.multiplier, payout: r.payoutAmount });
        if (r.multiplier >= 12) sfx.jackpot();
        else if (r.multiplier > 0) sfx.win();
        else sfx.loss();
        onBalanceUpdate(r.user, r.fairness);
        onOpenFairness(r.fairness);
      }, 1350);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setRolling(false);
      s.phase = 'idle';
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#1e123c] to-[#0a0618] border border-fuchsia-400/30 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-300/40 flex items-center justify-center">
            <CircleDot className="w-4 h-4 text-fuchsia-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Neon Bowling</div>
            <div className="text-[10px] text-fuchsia-300/80 uppercase tracking-wider">Cosmic Alley · Max 100×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={rolling} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        {/* Live 10-Pin Overhead Deck Status */}
        <div className="rounded-2xl bg-black/45 border border-white/10 p-3 flex flex-col items-center gap-1.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Pin Deck Map</div>
          {[
            [6, 7, 8, 9],
            [3, 4, 5],
            [1, 2],
            [0],
          ].map((row, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-2.5">
              {row.map((pinIdx) => {
                const up = pinDiagram[pinIdx];
                return (
                  <span
                    key={pinIdx}
                    className={`w-3.5 h-3.5 rounded-full border transition-all ${
                      up ? 'bg-white border-rose-500 shadow-[0_0_6px_rgba(255,255,255,0.7)]' : 'bg-slate-800 border-slate-700 opacity-35 scale-75'
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
          {[['Golden Strike', '100×'], ['Strike (10)', '12×'], ['9 Pins', '4.5×'], ['8 Pins', '2.4×']].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 flex justify-between">
              <span className="text-slate-400">{k}</span>
              <span className="text-fuchsia-300 font-bold">{v}</span>
            </div>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button
          type="button"
          onClick={roll}
          disabled={rolling}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-fuchsia-300 to-purple-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98] disabled:opacity-60"
        >
          {rolling ? 'THROWING HOOK...' : 'ROLL BALL'}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-fuchsia-400/30 bg-[#070514] shadow-2xl flex flex-col order-1 lg:order-2">
        <canvas ref={canvasRef} className="block w-full h-[380px]" />
        {res && (
          <div className="p-3.5 bg-black/80 border-t border-white/10 text-center animate-pb-pop-in">
            <span className={`font-display text-base font-black ${res.mult > 0 ? 'text-amber-300' : 'text-slate-300'}`}>
              {res.label} ({res.pins}/10) {res.mult > 0 ? `· +${formatEgp(res.payout)} EGP (${res.mult}×)` : '— Try another frame'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
