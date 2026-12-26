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

interface DartPin {
  x: number;
  y: number;
  zone: string;
  mult: number;
  t: number;
}

// Standard clock-order tournament dartboard numbers starting at 12 o'clock (sector 0 = 20)
const BOARD_NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

export function DartsGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ zone: string; multiplier: number; payout: number } | null>(null);
  const [history, setHistory] = useState<Array<{ zone: string; mult: number }>>([]);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const simRef = useRef<{
    activeDart: DartPin | null;
    previousDarts: DartPin[];
    impactPulse: number;
    aiming: boolean;
  }>({
    activeDart: null,
    previousDarts: [],
    impactPulse: 0,
    aiming: true,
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
    let lastTime = performance.now();

    const drawDart = (dx: number, dy: number, t: number, cx: number, cy: number, isLatest: boolean) => {
      // Smooth deceleration in flight from lower-right camera perspective
      const e = 1 - Math.pow(1 - t, 3);
      const startX = cx + 95;
      const startY = cy + 165;
      const px = startX + (dx - startX) * e;
      const py = startY + (dy - startY) * e - Math.sin(e * Math.PI) * 48;
      const scale = 1.9 - e * 0.9;

      // Cast shadow on board surface proportional to height above board
      const distOffBoard = (1 - e) * 32;
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${0.25 + e * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(px + distOffBoard * 0.65, py + distOffBoard * 0.65, 3.5 * scale, 2 * scale, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(scale, scale);

      // Impact ring flash when pinned
      if (isLatest && t >= 0.98 && simRef.current.impactPulse > 0) {
        const pulseR = 6 + (1 - simRef.current.impactPulse) * 24;
        ctx.strokeStyle = `rgba(250, 204, 21, ${simRef.current.impactPulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Steel tip embedded at (0,0)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Tungsten brass barrel
      const barrelGrad = ctx.createLinearGradient(0, 0, 14, -18);
      barrelGrad.addColorStop(0, '#94a3b8');
      barrelGrad.addColorStop(0.5, '#facc15');
      barrelGrad.addColorStop(1, '#b45309');
      ctx.strokeStyle = barrelGrad;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(13, -17);
      ctx.stroke();

      // Shaft + Aero Flights
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(13, -17);
      ctx.lineTo(22, -28);
      ctx.stroke();

      ctx.fillStyle = isLatest ? '#ef4444' : '#38bdf8';
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(18, -23);
      ctx.lineTo(31, -26);
      ctx.lineTo(26, -34);
      ctx.lineTo(20, -37);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 360;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      const s = simRef.current;
      if (s.impactPulse > 0) s.impactPulse = Math.max(0, s.impactPulse - dt * 2.2);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const boardR = 132; // Active double-outer wire radius
      const surroundR = 166; // Outer black bristle catch-ring (matches dist 0.92..1.06 misses cleanly)

      // 1. Dark Catch-Ring Surround & Brass Rim
      const rimGrad = ctx.createRadialGradient(cx, cy, boardR, cx, cy, surroundR + 8);
      rimGrad.addColorStop(0, '#090d14');
      rimGrad.addColorStop(0.85, '#111827');
      rimGrad.addColorStop(1, '#291a10');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, surroundR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 2. 20 Regulation Bristle Wedges (Aligned to dist: 0.89 Double, 0.56 Triple)
      for (let i = 0; i < 20; i++) {
        const a0 = -Math.PI / 2 + (i * Math.PI * 2) / 20 - Math.PI / 20;
        const a1 = a0 + (Math.PI * 2) / 20;
        const even = i % 2 === 0;

        // Double Ring (0.79 .. 0.89)
        ctx.fillStyle = even ? '#dc2626' : '#059669';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, boardR * 0.89, a0, a1);
        ctx.closePath();
        ctx.fill();

        // Outer Single (0.56 .. 0.79)
        ctx.fillStyle = even ? '#0f172a' : '#f8f5eb';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, boardR * 0.79, a0, a1);
        ctx.closePath();
        ctx.fill();

        // Triple Ring (0.47 .. 0.56)
        ctx.fillStyle = even ? '#dc2626' : '#059669';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, boardR * 0.56, a0, a1);
        ctx.closePath();
        ctx.fill();

        // Inner Single (0.12 .. 0.47)
        ctx.fillStyle = even ? '#0f172a' : '#f8f5eb';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, boardR * 0.47, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Spider Wire Dividers (Radial + Concentric)
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = 1.1;
      for (const rr of [boardR * 0.89, boardR * 0.79, boardR * 0.56, boardR * 0.47]) {
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 20; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 20 - Math.PI / 20;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * boardR * 0.12, cy + Math.sin(ang) * boardR * 0.12);
        ctx.lineTo(cx + Math.cos(ang) * boardR * 0.89, cy + Math.sin(ang) * boardR * 0.89);
        ctx.stroke();
      }

      // 4. Outer & Inner Bullseye
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(cx, cy, boardR * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,232,240,0.8)';
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, boardR * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 5. Wire Sector Number Ring (20, 1, 18, 4...)
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, surroundR - 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 20; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 20;
        const nr = boardR + 17;
        ctx.fillText(`${BOARD_NUMBERS[i]}`, cx + Math.cos(ang) * nr, cy + Math.sin(ang) * nr);
      }

      // 6. Swaying Breathing Aim Reticle when ready to throw
      if (!s.activeDart || s.activeDart.t >= 1) {
        const aimX = cx + Math.sin(now * 0.0022) * 16 + Math.cos(now * 0.0041) * 8;
        const aimY = cy + Math.cos(now * 0.0027) * 14 + Math.sin(now * 0.0033) * 7;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(aimX, aimY, 10, 0, Math.PI * 2);
        ctx.moveTo(aimX - 15, aimY);
        ctx.lineTo(aimX + 15, aimY);
        ctx.moveTo(aimX, aimY - 15);
        ctx.lineTo(aimX, aimY + 15);
        ctx.stroke();
      }

      // 7. Previously Landed Darts in Board
      for (const prev of s.previousDarts) {
        drawDart(cx + prev.x * boardR, cy + prev.y * boardR, 1, cx, cy, false);
      }

      // 8. Active Thrown Dart Flight
      if (s.activeDart) {
        s.activeDart.t = Math.min(1, s.activeDart.t + dt * 3.1);
        drawDart(cx + s.activeDart.x * boardR, cy + s.activeDart.y * boardR, s.activeDart.t, cx, cy, true);
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function throwDart() {
    if (!user) return onNeedAuth();
    if (busy) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBusy(true);
    setError('');
    sfx.whoosh();

    try {
      const res = await apiRequest<{
        x: number;
        y: number;
        zone: string;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/darts/throw', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet }),
      });

      const s = simRef.current;
      if (s.activeDart) {
        s.previousDarts = [...s.previousDarts.slice(-1), s.activeDart];
      }
      s.activeDart = { x: res.x, y: res.y, zone: res.zone, mult: res.multiplier, t: 0 };

      timerRef.current = window.setTimeout(() => {
        s.impactPulse = 1;
        setLast({ zone: res.zone, multiplier: res.multiplier, payout: res.payoutAmount });
        setHistory((prev) => [{ zone: res.zone, mult: res.multiplier }, ...prev].slice(0, 6));
        if (res.multiplier >= 50) sfx.jackpot();
        else if (res.multiplier > 0) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
        setBusy(false);
      }, 360);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#1e1212] to-[#0b0808] border border-red-400/30 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-300/40 flex items-center justify-center">
            <Crosshair className="w-4 h-4 text-red-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Bullseye Darts</div>
            <div className="text-[10px] text-red-300/80 uppercase tracking-wider">Pro Tournament Board · Max 500×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
          {[
            ['Inner Bull', '500×'],
            ['Bullseye', '50×'],
            ['Triple Ring', '8×'],
            ['Double Ring', '3.2×'],
            ['Single Wedge', '1.4×'],
            ['Outer Rim', '0×'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 flex justify-between">
              <span className="text-slate-400">{k}</span>
              <span className="text-amber-300 font-bold">{v}</span>
            </div>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}
        <button
          type="button"
          onClick={throwDart}
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-gradient-to-b from-red-400 to-rose-700 text-white font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? 'IN FLIGHT...' : 'THROW DART'}
        </button>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[radial-gradient(circle_at_50%_45%,#2c1614_0%,#110b0c_65%,#070506_100%)] border border-red-400/25 p-5 sm:p-6 flex flex-col items-center justify-center gap-4 order-1 lg:order-2">
        <canvas ref={canvasRef} className="w-[320px] h-[320px] sm:w-[360px] sm:h-[360px]" />

        {last && (
          <div className="text-center animate-pb-pop-in">
            <div className="text-xs font-black tracking-[0.18em] text-amber-300">{last.zone}</div>
            <div className={`font-mono-num text-xl font-black ${last.multiplier > 0 ? 'text-emerald-300' : 'text-slate-400'}`}>
              {last.multiplier > 0 ? `+${formatEgp(last.payout)} EGP (${last.multiplier}×)` : 'Catch-Ring Miss — Throw Again'}
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {history.map((h, i) => (
              <span
                key={i}
                className={`px-2 py-0.5 rounded-md border font-mono-num text-[10px] font-bold ${
                  h.mult > 0 ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300' : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                {h.zone.split(' ')[0]} · {h.mult}×
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
