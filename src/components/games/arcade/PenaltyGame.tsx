import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { PENALTY_MULTS } from '../../../lib/engines';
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

// Goal target normalized positions inside the 3D goal frame
const TARGETS = [
  { x: 0.17, y: 0.28, label: 'TL' },
  { x: 0.50, y: 0.22, label: 'TC' },
  { x: 0.83, y: 0.28, label: 'TR' },
  { x: 0.19, y: 0.72, label: 'BL' },
  { x: 0.81, y: 0.72, label: 'BR' },
];

export function PenaltyGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [mult, setMult] = useState(1);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef({
    shotT: 1,
    activeShot: false,
    ballFrom: { x: 0.5, y: 0.92 },
    ballTo: { x: 0.5, y: 0.3 },
    keeperTarget: { x: 0.5, y: 0.56 },
    keeperCur: { x: 0.5, y: 0.56 },
    scored: false,
    netRipple: 0,
    flash: '' as '' | 'goal' | 'save',
  });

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
      const H = Math.max(320, Math.round(rect.height));
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const a = animRef.current;
      if (a.activeShot && a.shotT < 1) {
        a.shotT = Math.min(1, a.shotT + dt * 2.2);
      }
      a.netRipple = Math.max(0, a.netRipple - dt * 2.2);
      a.keeperCur.x += (a.keeperTarget.x - a.keeperCur.x) * Math.min(1, dt * 8);
      a.keeperCur.y += (a.keeperTarget.y - a.keeperCur.y) * Math.min(1, dt * 8);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Night Floodlit Stadium Sky
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.56);
      sky.addColorStop(0, '#040814');
      sky.addColorStop(0.65, '#0c1c34');
      sky.addColorStop(1, '#132e3c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.58);

      // Stadium floodlight cones
      for (const lx of [W * 0.14, W * 0.86]) {
        const cone = ctx.createRadialGradient(lx, 18, 6, lx, H * 0.25, W * 0.42);
        cone.addColorStop(0, 'rgba(255,255,230,0.45)');
        cone.addColorStop(0.28, 'rgba(186,230,253,0.16)');
        cone.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(lx, 18, W * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crowd bokeh lights
      for (let i = 0; i < 42; i++) {
        const bx = ((i * 73) % 100) * 0.01 * W;
        const by = H * 0.28 + ((i * 19) % 24) * 0.01 * H;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(254,240,138,0.22)' : i % 2 === 0 ? 'rgba(56,189,248,0.18)' : 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Lush Striped Emerald Pitch
      const pitchY = H * 0.56;
      const pitchGrad = ctx.createLinearGradient(0, pitchY, 0, H);
      pitchGrad.addColorStop(0, '#065f46');
      pitchGrad.addColorStop(0.5, '#047857');
      pitchGrad.addColorStop(1, '#064e3b');
      ctx.fillStyle = pitchGrad;
      ctx.fillRect(0, pitchY, W, H - pitchY);

      // Perspective mowed grass stripes
      for (let i = 0; i < 7; i++) {
        const topX = W * 0.1 + (i * W * 0.8) / 7;
        const stripeW = (W * 0.8) / 7;
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(16,185,129,0.12)';
          ctx.beginPath();
          ctx.moveTo(topX, pitchY);
          ctx.lineTo(topX + stripeW, pitchY);
          ctx.lineTo(topX + stripeW + (i - 3) * 44, H);
          ctx.lineTo(topX + (i - 3) * 44, H);
          ctx.closePath();
          ctx.fill();
        }
      }

      // White goal line & penalty spot
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(W * 0.08, pitchY + 2);
      ctx.lineTo(W * 0.92, pitchY + 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(W * 0.5, H * 0.88, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3. 3D Perspective Goal Frame & Waving Net
      const gX = W * 0.16;
      const gW = W * 0.68;
      const gY = H * 0.18;
      const gH = pitchY - gY;

      // Net dark interior
      ctx.fillStyle = 'rgba(4,12,24,0.45)';
      ctx.fillRect(gX + 8, gY + 8, gW - 16, gH - 8);

      // Waving diamond net mesh
      ctx.strokeStyle = a.flash === 'goal' ? 'rgba(110,231,183,0.75)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      const wave = a.netRipple * Math.sin(now * 0.03) * 8;
      for (let nx = gX; nx <= gX + gW; nx += 22) {
        ctx.beginPath();
        ctx.moveTo(nx, gY);
        ctx.quadraticCurveTo(nx + wave, gY + gH * 0.5, nx, gY + gH);
        ctx.stroke();
      }
      for (let ny = gY; ny <= gY + gH; ny += 18) {
        ctx.beginPath();
        ctx.moveTo(gX, ny);
        ctx.quadraticCurveTo(gX + gW * 0.5, ny + wave * 0.7, gX + gW, ny);
        ctx.stroke();
      }

      // Glossy steel goalposts & crossbar
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(gX, gY + gH);
      ctx.lineTo(gX, gY);
      ctx.lineTo(gX + gW, gY);
      ctx.lineTo(gX + gW, gY + gH);
      ctx.stroke();

      // 4. Target Reticles (when round active & ready to shoot)
      if (roundId && !busy) {
        TARGETS.forEach((tg) => {
          const tx = gX + tg.x * gW;
          const ty = gY + tg.y * gH;
          const pulse = 1 + Math.sin(now * 0.008) * 0.08;
          ctx.save();
          ctx.translate(tx, ty);
          ctx.scale(pulse, pulse);
          ctx.strokeStyle = 'rgba(250,204,21,0.92)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(250,204,21,0.18)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#fde047';
          ctx.fill();
          ctx.restore();
        });
      }

      // 5. Animated Diving Goalkeeper Silhouette
      const kx = gX + a.keeperCur.x * gW;
      const ky = gY + a.keeperCur.y * gH;
      const tilt = (a.keeperCur.x - 0.5) * 1.4;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(tilt);

      // Arms & bright neon gloves
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(-42, -32);
      ctx.moveTo(10, -14);
      ctx.lineTo(42, -32);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-44, -34, 8, 0, Math.PI * 2);
      ctx.arc(44, -34, 8, 0, Math.PI * 2);
      ctx.fill();

      // Jersey torso
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -24, 32, 42, 8);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -34, 11, 0, Math.PI * 2);
      ctx.fill();

      // Shorts & legs
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-14, 18, 28, 16);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-8, 34);
      ctx.lineTo(-16, 62);
      ctx.moveTo(8, 34);
      ctx.lineTo(16, 62);
      ctx.stroke();
      ctx.restore();

      // 6. Spinning 3D Soccer Ball Flying Toward Target
      const ease = 1 - Math.pow(1 - a.shotT, 2.5);
      const bxNorm = a.ballFrom.x + (a.ballTo.x - a.ballFrom.x) * ease;
      const byNorm = a.ballFrom.y + (a.ballTo.y - a.ballFrom.y) * ease - Math.sin(ease * Math.PI) * 0.12;
      const ballX = a.activeShot ? bxNorm * W : W * 0.5;
      const ballY = a.activeShot ? byNorm * H : H * 0.87;
      const ballR = a.activeShot ? 22 - ease * 10 : 22;

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(ballX, Math.min(H * 0.9, ballY + ballR * 0.9), ballR * 0.9, ballR * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ball body
      ctx.save();
      ctx.translate(ballX, ballY);
      ctx.rotate(a.activeShot ? a.shotT * Math.PI * 5 : 0);
      const ballG = ctx.createRadialGradient(-ballR * 0.3, -ballR * 0.3, 2, 0, 0, ballR);
      ballG.addColorStop(0, '#FFFFFF');
      ballG.addColorStop(0.7, '#E2E8F0');
      ballG.addColorStop(1, '#64748B');
      ctx.fillStyle = ballG;
      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fill();

      // Classic pentagon panels
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * ballR * 0.55, Math.sin(ang) * ballR * 0.55, ballR * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [roundId, busy]);

  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!roundId || busy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    // Map click to nearest goal corner reticle
    let best = 0;
    let bestDist = Infinity;
    TARGETS.forEach((tg, idx) => {
      const tx = 0.16 + tg.x * 0.68;
      const ty = 0.18 + tg.y * 0.38;
      const d = Math.hypot(nx - tx, ny - ty);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    });
    void kick(best);
  }

  async function start() {
    if (!user) return onNeedAuth();
    setError(''); setMsg(''); sfx.click();
    animRef.current = {
      shotT: 1,
      activeShot: false,
      ballFrom: { x: 0.5, y: 0.87 },
      ballTo: { x: 0.5, y: 0.3 },
      keeperTarget: { x: 0.5, y: 0.56 },
      keeperCur: { x: 0.5, y: 0.56 },
      scored: false,
      netRipple: 0,
      flash: '',
    };
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/penalty/start', {
        method: 'POST', body: JSON.stringify({ betAmount: bet }),
      });
      setRoundId(res.roundId); setStep(0); setMult(1);
      onBalanceUpdate(res.user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
  }

  async function kick(zone: number) {
    if (!roundId || busy) return;
    setBusy(true); sfx.whoosh();
    try {
      const res = await apiRequest<{ status: string; keeperZone: number; step?: number; multiplier?: number; payoutAmount?: number; fairness?: FairnessLog; user?: PublicUser }>('/api/games/penalty/kick', {
        method: 'POST', body: JSON.stringify({ roundId, zone }),
      });
      const tg = TARGETS[zone] ?? TARGETS[0];
      const kg = TARGETS[res.keeperZone] ?? TARGETS[1];
      const scored = res.status !== 'saved';
      animRef.current.shotT = 0;
      animRef.current.activeShot = true;
      animRef.current.ballFrom = { x: 0.5, y: 0.87 };
      animRef.current.ballTo = { x: 0.16 + tg.x * 0.68, y: 0.18 + tg.y * 0.38 };
      animRef.current.keeperTarget = { x: kg.x, y: Math.min(0.76, kg.y + 0.12) };
      animRef.current.scored = scored;
      animRef.current.flash = scored ? 'goal' : 'save';
      if (scored) animRef.current.netRipple = 1;

      window.setTimeout(() => {
        if (res.status === 'saved') {
          sfx.loss(); setRoundId(null); setMsg('SAVED BY KEEPER!');
          if (res.user) onBalanceUpdate(res.user, res.fairness);
          if (res.fairness) onOpenFairness(res.fairness);
        } else if (res.status === 'cashed_out') {
          sfx.jackpot(); setRoundId(null); setStep(res.step ?? 5); setMult(res.multiplier ?? 30);
          setMsg(`5/5 PERFECT! +${formatEgp(res.payoutAmount ?? 0)} EGP`);
          if (res.user) onBalanceUpdate(res.user, res.fairness);
        } else {
          sfx.win(); setStep(res.step ?? step + 1); setMult(res.multiplier ?? 1.9);
          setMsg(`GOAL! ${res.multiplier}×`);
        }
        setBusy(false);
      }, 480);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  async function cashout() {
    if (!roundId || step === 0 || busy) return;
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/penalty/cashout', {
        method: 'POST', body: JSON.stringify({ roundId }),
      });
      sfx.win(); setRoundId(null); setMsg(`Cashed +${formatEgp(res.payoutAmount)} EGP (${res.multiplier}×)`);
      onBalanceUpdate(res.user, res.fairness);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#0f241c] to-[#08120e] border border-emerald-400/25 shadow-2xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center">
            <Trophy className="w-4 h-4 text-emerald-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Penalty Shootout</div>
            <div className="text-[10px] text-emerald-300/80 uppercase font-semibold tracking-wider">Night Stadium</div>
          </div>
        </div>
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={Boolean(roundId)} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />
        <div className="grid grid-cols-5 gap-1 text-[10px] font-mono-num">
          {PENALTY_MULTS.map((m, i) => (
            <div key={m} className={`py-1.5 rounded-lg text-center border font-bold ${step > i ? 'bg-emerald-400 text-[#032116] border-emerald-200' : 'bg-black/40 border-white/10 text-slate-400'}`}>{m}×</div>
          ))}
        </div>
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        {roundId ? (
          <div className="space-y-2">
            <div className="grid grid-cols-5 gap-1">
              {TARGETS.map((tg, idx) => (
                <button
                  key={tg.label}
                  type="button"
                  disabled={busy}
                  onClick={() => kick(idx)}
                  className="h-9 rounded-lg bg-amber-400/15 hover:bg-amber-400/30 border border-amber-300/40 text-amber-200 text-[10px] font-black cursor-pointer"
                >
                  {tg.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={cashout} disabled={step === 0 || busy} className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 font-black text-sm disabled:opacity-40 cursor-pointer">
              Cash Out · {formatEgp(bet * mult)} EGP
            </button>
          </div>
        ) : (
          <button type="button" onClick={start} className="w-full h-12 rounded-2xl bg-gradient-to-b from-emerald-300 to-emerald-600 text-[#032116] font-display text-base font-black shadow-[0_0_24px_rgba(16,185,129,0.45)] cursor-pointer">
            KICK OFF
          </button>
        )}
      </div>

      <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border-2 border-emerald-400/30 shadow-2xl order-1 lg:order-2 min-h-[360px] sm:min-h-[410px]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={`block w-full h-[360px] sm:h-[420px] ${roundId && !busy ? 'cursor-crosshair' : ''}`}
        />
        {msg && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-5 py-1.5 rounded-full bg-black/80 border border-amber-300/70 font-display text-base font-black text-amber-200 shadow-2xl animate-pb-pop-in">
            {msg}
          </div>
        )}
        {roundId && !busy && !msg && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/65 border border-white/15 text-[11px] font-bold text-amber-200">
            Click a yellow target inside the goal!
          </div>
        )}
      </div>
    </div>
  );
}
