import { useEffect, useRef, useState } from 'react';
import { Flame, Shield } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { METEOR_MULTS } from '../../../lib/batch2Engines';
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

interface RowResult {
  meteorLane: number;
  lane: number;
  hit: boolean;
}

interface SpaceParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FallingMeteor {
  lane: number;
  y: number;
  vy: number;
  rot: number;
  vr: number;
  hit: boolean;
  resolved: boolean;
}

export function MeteorDropGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [rows, setRows] = useState<RowResult[]>([]);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'hit' | 'won'>('idle');
  const [payout, setPayout] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hoverLane, setHoverLane] = useState<number | null>(null);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const simRef = useRef({
    shipLane: 1.5,
    targetLane: 1.5,
    bankAngle: 0,
    shipAlive: true,
    waveIndex: 0,
    shieldFlash: 0,
    shake: 0,
    stars: Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.15 + Math.random() * 0.45,
      r: 0.8 + Math.random() * 1.6,
    })),
    activeMeteor: null as FallingMeteor | null,
    particles: [] as SpaceParticle[],
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    simRef.current.waveIndex = rows.length;
    simRef.current.shipAlive = status !== 'hit';
  }, [rows.length, status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const drawFighter = (x: number, y: number, bank: number, now: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(bank);

      // Twin ion thruster flames
      const flameH = 14 + Math.sin(now * 0.045) * 5;
      for (const tx of [-9, 9]) {
        const fl = ctx.createLinearGradient(tx, 16, tx, 16 + flameH);
        fl.addColorStop(0, '#e0f2fe');
        fl.addColorStop(0.45, '#38bdf8');
        fl.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = fl;
        ctx.beginPath();
        ctx.moveTo(tx - 3.5, 16);
        ctx.lineTo(tx + 3.5, 16);
        ctx.lineTo(tx, 16 + flameH);
        ctx.closePath();
        ctx.fill();
      }

      // Outer delta wings
      ctx.fillStyle = '#0f766e';
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(24, 15);
      ctx.lineTo(10, 12);
      ctx.lineTo(7, 18);
      ctx.lineTo(-7, 18);
      ctx.lineTo(-10, 12);
      ctx.lineTo(-24, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central fuselage
      const hull = ctx.createLinearGradient(-8, -24, 8, 18);
      hull.addColorStop(0, '#f8fafc');
      hull.addColorStop(0.6, '#94a3b8');
      hull.addColorStop(1, '#334155');
      ctx.fillStyle = hull;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(8, 16);
      ctx.lineTo(-8, 16);
      ctx.closePath();
      ctx.fill();

      // Cockpit glass canopy
      const glass = ctx.createLinearGradient(0, -14, 0, 2);
      glass.addColorStop(0, '#bae6fd');
      glass.addColorStop(1, '#0284c7');
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.ellipse(0, -5, 3.6, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width));
      const H = 370;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = simRef.current;
      const padX = 56;
      const arenaW = W - padX - 18;
      const laneW = arenaW / 4;
      const laneCenter = (l: number) => padX + l * laneW + laneW / 2;
      const shipY = H - 56;

      // Update ship banking & glide
      const laneDiff = s.targetLane - s.shipLane;
      s.shipLane += laneDiff * Math.min(1, dt * 14);
      const desiredBank = Math.max(-0.42, Math.min(0.42, laneDiff * 0.45));
      s.bankAngle += (desiredBank - s.bankAngle) * Math.min(1, dt * 12);

      if (s.shieldFlash > 0) s.shieldFlash = Math.max(0, s.shieldFlash - dt * 2.5);
      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 3.5);

      ctx.save();
      ctx.scale(dpr, dpr);
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake * 14, (Math.random() - 0.5) * s.shake * 14);
      }

      // 1. Deep Space Starfield & Asteroid Nebula
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#07030b');
      bg.addColorStop(0.55, '#19080c');
      bg.addColorStop(1, '#2f0e08');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      for (const st of s.stars) {
        st.y = (st.y + dt * st.speed * (status === 'playing' ? 1.8 : 0.7)) % 1;
        ctx.fillStyle = `rgba(255, 247, 237, ${0.25 + st.r * 0.25})`;
        ctx.beginPath();
        ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Left Wave Multiplier Rail
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, padX - 8, H);
      for (let w = 0; w < 8; w++) {
        const wy = H - 30 - w * ((H - 52) / 7);
        const passed = rows.length > w;
        const current = status === 'playing' && rows.length === w;
        ctx.fillStyle = current ? '#fbbf24' : passed ? '#34d399' : '#64748b';
        ctx.font = current ? '900 11px ui-monospace, monospace' : '700 10px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${METEOR_MULTS[w]}×`, padX - 14, wy);
      }

      // 3. Four Flight Corridors
      for (let l = 0; l < 4; l++) {
        const lx = padX + l * laneW;
        const isTarget = hoverLane === l && status === 'playing' && !busy;
        ctx.fillStyle = isTarget ? 'rgba(52, 211, 153, 0.12)' : l % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(lx + 2, 10, laneW - 4, H - 20);
        ctx.strokeStyle = isTarget ? 'rgba(52, 211, 153, 0.65)' : 'rgba(251, 146, 60, 0.16)';
        ctx.lineWidth = isTarget ? 2 : 1;
        ctx.strokeRect(lx + 2, 10, laneW - 4, H - 20);

        // Lane label at top
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.font = '900 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`LANE ${l + 1}`, lx + laneW / 2, 24);
      }

      // 4. Falling Active Meteor with Fire Tail
      if (s.activeMeteor) {
        const m = s.activeMeteor;
        m.y += m.vy * dt;
        m.rot += m.vr * dt;
        const mx = laneCenter(m.lane);

        // Flame tail upward
        const tail = ctx.createLinearGradient(mx, m.y - 95, mx, m.y + 10);
        tail.addColorStop(0, 'rgba(249,115,22,0)');
        tail.addColorStop(0.55, 'rgba(249,115,22,0.55)');
        tail.addColorStop(1, 'rgba(254,240,138,0.95)');
        ctx.fillStyle = tail;
        ctx.beginPath();
        ctx.moveTo(mx - 20, m.y);
        ctx.lineTo(mx, m.y - 95);
        ctx.lineTo(mx + 20, m.y);
        ctx.closePath();
        ctx.fill();

        // Emit trail embers
        if (Math.random() < 0.75) {
          s.particles.push({
            x: mx + (Math.random() - 0.5) * 18,
            y: m.y - 12,
            vx: (Math.random() - 0.5) * 45,
            vy: -70 - Math.random() * 80,
            size: 2 + Math.random() * 3,
            life: 0,
            maxLife: 0.45,
            color: Math.random() > 0.4 ? '#fb923c' : '#fde047',
          });
        }

        // Rocky Jagged Asteroid Body
        ctx.save();
        ctx.translate(mx, m.y);
        ctx.rotate(m.rot);
        ctx.fillStyle = '#451a03';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const pts = 9;
        for (let p = 0; p < pts; p++) {
          const ang = (p / pts) * Math.PI * 2;
          const rad = 18 + (p % 2 === 0 ? 6 : -3);
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (p === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Magma core cracks
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-4, -3, 4, 0, Math.PI * 2);
        ctx.arc(6, 5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Impact / Pass check
        if (!m.resolved && m.y >= shipY - 10) {
          m.resolved = true;
          if (m.hit) {
            s.shake = 1;
            for (let k = 0; k < 42; k++) {
              const a = Math.random() * Math.PI * 2;
              const spd = 70 + Math.random() * 240;
              s.particles.push({
                x: mx,
                y: shipY,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                size: 2.5 + Math.random() * 5,
                life: 0,
                maxLife: 0.75,
                color: k % 3 === 0 ? '#ffffff' : k % 2 === 0 ? '#f43f5e' : '#fbbf24',
              });
            }
          } else {
            s.shieldFlash = 1;
          }
        }
        if (m.y > H + 80) {
          s.activeMeteor = null;
        }
      }

      // 5. Starfighter + Ion Shield Flash
      if (s.shipAlive) {
        const sx = laneCenter(s.shipLane);
        if (s.shieldFlash > 0) {
          ctx.strokeStyle = `rgba(52, 211, 153, ${s.shieldFlash * 0.9})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, shipY, 34 + (1 - s.shieldFlash) * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawFighter(sx, shipY, s.bankAngle, now);
      }

      // 6. Explosion & Thruster Particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          s.particles.splice(i, 1);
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

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [hoverLane, busy, rows.length, status]);

  async function start() {
    if (!user) return onNeedAuth();
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBusy(true);
    setError('');
    setRows([]);
    setMult(1);
    setPayout(0);
    simRef.current.activeMeteor = null;
    simRef.current.particles = [];
    simRef.current.shipAlive = true;
    simRef.current.targetLane = 1.5;

    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/spacecrash/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });
      setRoundId(res.roundId);
      setStatus('playing');
      sfx.click();
      onBalanceUpdate(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
    setBusy(false);
  }

  async function dodge(lane: number) {
    if (!roundId || busy || status !== 'playing') return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBusy(true);
    setError('');
    simRef.current.targetLane = lane;
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        status: 'safe' | 'hit' | 'cashed_out';
        meteorLane: number;
        lane: number;
        hit: boolean;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/spacecrash/dodge', {
        method: 'POST',
        body: JSON.stringify({ roundId, lane }),
      });

      simRef.current.activeMeteor = {
        lane: res.meteorLane,
        y: -25,
        vy: 660,
        rot: 0,
        vr: 6,
        hit: res.hit,
        resolved: false,
      };

      timerRef.current = window.setTimeout(() => {
        setRows((prev) => [...prev, { meteorLane: res.meteorLane, lane: res.lane, hit: res.hit }]);
        if (res.status === 'hit') {
          setStatus('hit');
          setRoundId(null);
          sfx.boom();
          onBalanceUpdate(res.user, res.fairness);
          if (res.fairness) onOpenFairness(res.fairness);
        } else if (res.status === 'cashed_out') {
          setMult(res.multiplier ?? mult);
          setPayout(res.payoutAmount ?? 0);
          setStatus('won');
          setRoundId(null);
          sfx.jackpot();
          onBalanceUpdate(res.user, res.fairness);
          if (res.fairness) onOpenFairness(res.fairness);
        } else {
          setMult(res.multiplier ?? mult);
          sfx.gem();
          onBalanceUpdate(res.user);
        }
        setBusy(false);
      }, 520);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  async function cashout() {
    if (!roundId || rows.length === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/spacecrash/cashout', {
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

  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (status !== 'playing' || busy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const padX = 56;
    const arenaW = rect.width - padX - 18;
    if (relX < padX || relX > padX + arenaW) return;
    const lane = Math.max(0, Math.min(3, Math.floor(((relX - padX) / arenaW) * 4)));
    void dodge(lane);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#29130f] to-[#100605] border border-orange-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-300/40 flex items-center justify-center">
            <Flame className="w-4 h-4 text-orange-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Meteor Drop</div>
            <div className="text-[10px] text-orange-300/80 uppercase tracking-wider">8 Asteroid Waves · Max 42×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'playing' || busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'playing' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((lane) => (
                <button
                  key={lane}
                  type="button"
                  disabled={busy}
                  onMouseEnter={() => setHoverLane(lane)}
                  onMouseLeave={() => setHoverLane(null)}
                  onClick={() => dodge(lane)}
                  className="h-12 rounded-xl bg-white/[0.08] hover:bg-emerald-500/25 border border-orange-300/40 hover:border-emerald-300 text-white font-display text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  L{lane + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={cashout}
              disabled={rows.length === 0 || busy}
              className="w-full h-12 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 disabled:opacity-40 text-slate-950 font-display text-sm font-black cursor-pointer"
            >
              {rows.length > 0 ? `ESCAPE · ${formatEgp(bet * mult)} EGP` : 'DODGE WAVE 1 FIRST'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-orange-300 to-red-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
          >
            {status === 'idle' ? 'ENTER ASTEROID BELT' : 'RELAUNCH SHIP'}
          </button>
        )}

        {(status === 'won' || status === 'hit') && (
          <div className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${status === 'won' ? 'bg-emerald-500/15 border-emerald-400/40' : 'bg-rose-500/15 border-rose-400/40'}`}>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {status === 'won' ? 'ESCAPED BELT!' : 'DIRECT METEOR IMPACT!'}
            </div>
            <div className={`font-mono-num text-2xl font-black ${status === 'won' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'won' ? `+${formatEgp(payout)} EGP (${mult}×)` : '0.00 EGP'}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-orange-400/30 bg-[#07030b] shadow-2xl flex flex-col order-1 lg:order-2">
        <div className="px-4 py-2.5 bg-black/60 border-b border-white/10 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-mono-num font-bold text-orange-200">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>WAVE {Math.min(8, rows.length + (status === 'playing' ? 1 : 0))} / 8</span>
          </div>
          <div className="font-mono-num font-black text-amber-300">{mult.toFixed(2)}× ACTIVE</div>
        </div>

        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          onMouseMove={(e) => {
            if (status !== 'playing') { setHoverLane(null); return; }
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            const padX = 56;
            const arenaW = rect.width - padX - 18;
            if (relX < padX || relX > padX + arenaW) setHoverLane(null);
            else setHoverLane(Math.max(0, Math.min(3, Math.floor(((relX - padX) / arenaW) * 4))));
          }}
          onMouseLeave={() => setHoverLane(null)}
          className={`block w-full h-[370px] ${status === 'playing' && !busy ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {/* Compact Wave Telemetry Log */}
        <div className="px-4 py-2.5 bg-black/75 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto">
          {METEOR_MULTS.map((m, idx) => {
            const past = rows[idx];
            return (
              <div
                key={m}
                className={`flex-1 min-w-[46px] rounded-lg py-1 text-center font-mono-num text-[10px] font-black border ${
                  past?.hit
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                    : past
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : status === 'playing' && rows.length === idx
                        ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                        : 'bg-white/[0.04] border-white/10 text-slate-500'
                }`}
              >
                {m}×
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
