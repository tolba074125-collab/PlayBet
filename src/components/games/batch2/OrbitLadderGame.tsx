import { useEffect, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { ladderMultAtRung, type LadderRisk } from '../../../lib/batch2Engines';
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

interface ExhaustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

export function OrbitLadderGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [risk, setRisk] = useState<LadderRisk>('turbo');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [rung, setRung] = useState(0);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'failed' | 'won'>('idle');
  const [payout, setPayout] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef({
    visualRung: 0,
    targetRung: 0,
    status: 'idle' as 'idle' | 'playing' | 'failed' | 'won',
    risk: 'turbo' as LadderRisk,
    thrustFlash: 0,
    particles: [] as ExhaustParticle[],
    stars: Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.7 + Math.random() * 1.4,
    })),
  });

  useEffect(() => {
    simRef.current.targetRung = rung;
    simRef.current.status = status;
    simRef.current.risk = risk;
  }, [rung, status, risk]);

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

      const s = simRef.current;
      s.visualRung += (s.targetRung - s.visualRung) * Math.min(1, dt * 8.5);
      if (s.thrustFlash > 0) s.thrustFlash = Math.max(0, s.thrustFlash - dt * 2.8);

      const cx = W * 0.5;
      const topPad = 24;
      const botPad = H - 24;
      const stepH = (botPad - topPad) / 10;
      const yForRung = (r: number) => botPad - r * stepH;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Stratosphere -> Deep Orbit Atmospheric Gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#040212');
      bg.addColorStop(0.5, '#130b33');
      bg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Twinkling Starfield
      for (const st of s.stars) {
        const tw = 0.25 + 0.55 * Math.abs(Math.sin(now * 0.002 + st.x * 12));
        ctx.fillStyle = `rgba(224, 242, 254, ${tw})`;
        ctx.beginPath();
        ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Twin Vertical Elevator Rails
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 88, topPad);
      ctx.lineTo(cx - 88, botPad);
      ctx.moveTo(cx + 88, topPad);
      ctx.lineTo(cx + 88, botPad);
      ctx.stroke();

      // 3. Ten Illuminated Plasma Rungs
      for (let r = 1; r <= 10; r++) {
        const ry = yForRung(r);
        const m = ladderMultAtRung(s.risk, r);
        const cleared = rung >= r && s.status !== 'failed';
        const crashed = s.status === 'failed' && rung === r;
        const nextUp = s.status === 'playing' && rung + 1 === r;

        ctx.fillStyle = crashed
          ? 'rgba(225, 29, 72, 0.35)'
          : cleared
            ? 'rgba(16, 185, 129, 0.25)'
            : nextUp
              ? 'rgba(34, 211, 238, 0.25)'
              : 'rgba(15, 23, 42, 0.55)';
        ctx.strokeStyle = crashed
          ? '#fb7185'
          : cleared
            ? '#34d399'
            : nextUp
              ? '#22d3ee'
              : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = nextUp ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(cx - 82, ry - 12, 164, 24, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = crashed ? '#fecdd3' : cleared ? '#a7f3d0' : nextUp ? '#ffffff' : '#94a3b8';
        ctx.font = '800 10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`RUNG ${r}`, cx - 70, ry);

        ctx.textAlign = 'right';
        ctx.fillStyle = crashed ? '#fda4af' : cleared ? '#6ee7b7' : '#fde047';
        ctx.font = '900 11px ui-monospace, monospace';
        ctx.fillText(`${m.toFixed(2)}×`, cx + 70, ry);
      }

      // 4. Exhaust & Explosion Particles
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
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Rocket Pod Vehicle ascending rails
      const rocketY = yForRung(s.visualRung);
      const podX = cx - 124;

      if (s.status === 'playing' || s.thrustFlash > 0) {
        s.particles.push({
          x: podX + (Math.random() - 0.5) * 6,
          y: rocketY + 14,
          vx: (Math.random() - 0.5) * 28,
          vy: 55 + Math.random() * 60,
          r: 2.5 + Math.random() * 2.5,
          life: 0,
          maxLife: 0.45,
          color: Math.random() > 0.4 ? '#38bdf8' : '#c084fc',
        });
      }

      ctx.save();
      ctx.translate(podX, rocketY);
      if (s.status === 'failed') ctx.rotate(0.55);

      // Horizontal laser tether from rocket pod to current rung bar
      ctx.strokeStyle = s.status === 'failed' ? 'rgba(244,63,94,0.6)' : 'rgba(56,189,248,0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(42, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      // Pod wings
      ctx.fillStyle = s.status === 'failed' ? '#be123c' : '#7c3aed';
      ctx.beginPath();
      ctx.moveTo(-13, 12);
      ctx.lineTo(0, -4);
      ctx.lineTo(13, 12);
      ctx.closePath();
      ctx.fill();

      // Hull
      const hull = ctx.createLinearGradient(-7, -18, 7, 14);
      hull.addColorStop(0, '#f8fafc');
      hull.addColorStop(1, '#94a3b8');
      ctx.fillStyle = hull;
      ctx.beginPath();
      ctx.ellipse(0, -2, 7.5, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Viewport
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [rung]);

  function emitBurst(failed: boolean) {
    const canvas = canvasRef.current;
    const W = canvas ? canvas.getBoundingClientRect().width : 520;
    const podX = W * 0.5 - 124;
    const topPad = 24;
    const botPad = 380 - 24;
    const stepH = (botPad - topPad) / 10;
    const py = botPad - simRef.current.visualRung * stepH;

    for (let i = 0; i < (failed ? 32 : 16); i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * (failed ? 180 : 100);
      simRef.current.particles.push({
        x: podX,
        y: py,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2 + Math.random() * 4,
        life: 0,
        maxLife: 0.65,
        color: failed ? (i % 2 === 0 ? '#f43f5e' : '#fbbf24') : '#22d3ee',
      });
    }
  }

  async function launch() {
    if (!user) return onNeedAuth();
    setBusy(true);
    setError('');
    setPayout(0);
    simRef.current.particles = [];
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/rocketladder/start', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, risk }),
      });
      setRoundId(res.roundId);
      setRung(0);
      setMult(1);
      setStatus('playing');
      sfx.click();
      onBalanceUpdate(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
    setBusy(false);
  }

  async function climb() {
    if (!roundId || busy) return;
    setBusy(true);
    setError('');
    simRef.current.thrustFlash = 1;
    sfx.whoosh();
    try {
      const res = await apiRequest<{
        status: 'safe' | 'failed' | 'cashed_out';
        rung: number;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/rocketladder/climb', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });
      emitBurst(res.status === 'failed');
      if (res.status === 'failed') {
        setRung(res.rung);
        setStatus('failed');
        setRoundId(null);
        sfx.boom();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else if (res.status === 'cashed_out') {
        setRung(res.rung);
        setMult(res.multiplier ?? mult);
        setPayout(res.payoutAmount ?? 0);
        setStatus('won');
        setRoundId(null);
        sfx.jackpot();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else {
        setRung(res.rung);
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
    if (!roundId || rung === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/rocketladder/cashout', {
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#170f2e] to-[#080614] border border-violet-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-300/40 flex items-center justify-center">
            <Rocket className="w-4 h-4 text-violet-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Orbit Ladder</div>
            <div className="text-[10px] text-violet-300/80 uppercase tracking-wider">10 Orbital Rungs · Max 5,000×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'playing' || busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-3 gap-1.5">
          {(['standard', 'turbo', 'extreme'] as LadderRisk[]).map((r) => (
            <button
              key={r}
              type="button"
              disabled={status === 'playing'}
              onClick={() => setRisk(r)}
              className={`h-9 rounded-xl text-[11px] font-black uppercase border cursor-pointer disabled:opacity-50 ${
                risk === r
                  ? r === 'extreme'
                    ? 'bg-rose-500/25 border-rose-300 text-rose-200'
                    : r === 'turbo'
                      ? 'bg-violet-500/25 border-violet-300 text-violet-200'
                      : 'bg-cyan-500/25 border-cyan-300 text-cyan-200'
                  : 'bg-black/35 border-white/10 text-slate-400'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'playing' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={climb}
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-gradient-to-b from-fuchsia-300 to-violet-700 text-white font-display text-sm font-black shadow-xl cursor-pointer active:scale-[0.98]"
            >
              {busy ? 'THRUSTING...' : `ASCEND TO RUNG ${rung + 1}`}
            </button>
            <button
              type="button"
              onClick={cashout}
              disabled={rung === 0 || busy}
              className="w-full h-11 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 disabled:opacity-40 text-slate-950 font-display text-xs font-black cursor-pointer"
            >
              {rung > 0 ? `EJECT & CASH OUT ${formatEgp(bet * mult)}` : 'CLIMB 1 RUNG FIRST'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={launch}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-violet-300 to-fuchsia-600 text-slate-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
          >
            {status === 'idle' ? 'LAUNCH POD' : 'RELAUNCH POD'}
          </button>
        )}

        {(status === 'won' || status === 'failed') && (
          <div className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${status === 'won' ? 'bg-emerald-500/15 border-emerald-400/40' : 'bg-rose-500/15 border-rose-400/40'}`}>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {status === 'won' ? 'SAFE ORBIT EXIT' : `THRUSTER FAIL AT RUNG ${rung}`}
            </div>
            <div className={`font-mono-num text-2xl font-black ${status === 'won' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'won' ? `+${formatEgp(payout)} EGP (${mult}×)` : '0.00 EGP'}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-violet-400/30 bg-[#040212] shadow-2xl flex flex-col justify-between order-1 lg:order-2">
        <div className="px-4 py-2.5 bg-black/55 border-b border-white/10 flex items-center justify-between text-xs font-mono-num">
          <span className="text-violet-200 font-bold">ALTITUDE RUNG {rung} / 10</span>
          <span className="text-cyan-300 font-black text-base">{mult.toFixed(2)}×</span>
        </div>
        <canvas ref={canvasRef} className="block w-full h-[380px]" />
      </div>
    </div>
  );
}
