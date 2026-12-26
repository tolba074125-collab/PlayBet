import { useEffect, useRef, useState } from 'react';
import { Anchor, Gem, Skull } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { CHEST_MULTS } from '../../../lib/batch2Engines';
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

interface LootParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  color: string;
}

function ChestSvg({ state }: { state: 'closed' | 'gold' | 'bonus' | 'bomb' }) {
  const isOpen = state !== 'closed';
  return (
    <svg viewBox="0 0 110 92" className="w-20 h-16 sm:w-24 sm:h-20 mx-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]">
      <rect x="14" y="42" width="82" height="42" rx="8" fill="#5c3416" stroke="#f59e0b" strokeWidth="4" />
      <rect x="14" y="58" width="82" height="8" fill="#d97706" />
      {isOpen && state !== 'bomb' && (
        <ellipse cx="55" cy="40" rx="34" ry="14" fill={state === 'bonus' ? '#fde047' : '#34d399'} opacity="0.78" />
      )}
      <g transform={isOpen ? 'translate(0,-18) rotate(-14 14 42)' : ''}>
        <path d="M14 42 Q14 14 55 14 Q96 14 96 42 Z" fill={state === 'bomb' ? '#4c1d24' : '#783f1a'} stroke="#fbbf24" strokeWidth="4" />
        <rect x="49" y="14" width="12" height="28" fill="#fbbf24" />
      </g>
      <rect x="47" y="40" width="16" height="18" rx="4" fill="#fde047" stroke="#78350f" strokeWidth="2.5" />
      <circle cx="55" cy="49" r="3" fill="#451a03" />
    </svg>
  );
}

export function TreasureChestGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'bomb' | 'won'>('idle');
  const [lastReveal, setLastReveal] = useState<{ bombIndex: number; pick: number; bonusMult: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [payout, setPayout] = useState(0);
  const [error, setError] = useState('');

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxRef = useRef({
    bubbles: Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 2 + Math.random() * 4.5,
      spd: 0.04 + Math.random() * 0.08,
    })),
    bursts: [] as LootParticle[],
  });

  useEffect(() => {
    const canvas = bgCanvasRef.current;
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
      const W = Math.max(300, Math.round(rect.width));
      const H = Math.max(320, Math.round(rect.height));
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const fx = fxRef.current;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      // Underwater Sunbeams (caustic light rays from surface)
      for (let i = 0; i < 4; i++) {
        const rx = W * (0.15 + i * 0.24) + Math.sin(now * 0.0008 + i) * 28;
        const ray = ctx.createLinearGradient(rx, 0, rx + 50, H * 0.9);
        ray.addColorStop(0, 'rgba(94, 234, 212, 0.14)');
        ray.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(rx - 22, 0);
        ctx.lineTo(rx + 28, 0);
        ctx.lineTo(rx + 90, H);
        ctx.lineTo(rx - 10, H);
        ctx.closePath();
        ctx.fill();
      }

      // Rising Sea Bubbles
      for (const b of fx.bubbles) {
        b.y -= dt * b.spd;
        if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); }
        const bx = b.x * W + Math.sin(now * 0.003 + b.y * 10) * 6;
        const by = b.y * H;
        ctx.strokeStyle = 'rgba(153, 246, 228, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Coin / Trap Loot Burst Particles
      for (let i = fx.bursts.length - 1; i >= 0; i--) {
        const p = fx.bursts[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        const alpha = Math.max(0, 1 - p.life / 0.85);
        if (alpha <= 0) {
          fx.bursts.splice(i, 1);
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

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  function spawnChestBurst(pickIdx: number, kind: 'gold' | 'bonus' | 'bomb') {
    const canvas = bgCanvasRef.current;
    const W = canvas ? canvas.getBoundingClientRect().width : 540;
    const H = canvas ? canvas.getBoundingClientRect().height : 420;
    const cx = W * (0.2 + pickIdx * 0.3);
    const cy = H * 0.5;
    const count = kind === 'bonus' ? 36 : 22;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI + Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 200;
      fxRef.current.bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 90,
        r: 2.5 + Math.random() * 4,
        life: 0,
        color: kind === 'bomb' ? (i % 2 === 0 ? '#f43f5e' : '#fb923c') : kind === 'bonus' ? '#fde047' : '#34d399',
      });
    }
  }

  async function startDive() {
    if (!user) return onNeedAuth();
    setBusy(true); setError(''); setPayout(0); setLastReveal(null);
    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/treasurechest/start', {
        method: 'POST', body: JSON.stringify({ betAmount: bet }),
      });
      setRoundId(res.roundId);
      setLevel(0);
      setMult(1);
      setStatus('playing');
      sfx.click();
      onBalanceUpdate(res.user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    setBusy(false);
  }

  async function openChest(pick: number) {
    if (!roundId || busy || status !== 'playing') return;
    setBusy(true); setError('');
    try {
      const res = await apiRequest<{
        status: 'safe' | 'bomb' | 'cashed_out';
        bombIndex: number;
        bonusMult?: number;
        pick: number;
        level: number;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/treasurechest/open', {
        method: 'POST', body: JSON.stringify({ roundId, pick }),
      });
      setLastReveal({ bombIndex: res.bombIndex, pick: res.pick, bonusMult: res.bonusMult ?? 1 });
      if (res.status === 'bomb') {
        spawnChestBurst(res.pick, 'bomb');
        setStatus('bomb');
        setRoundId(null);
        sfx.boom();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else if (res.status === 'cashed_out') {
        spawnChestBurst(res.pick, (res.bonusMult ?? 1) > 1 ? 'bonus' : 'gold');
        setLevel(res.level);
        setMult(res.multiplier ?? mult);
        setPayout(res.payoutAmount ?? 0);
        setStatus('won');
        setRoundId(null);
        sfx.jackpot();
        onBalanceUpdate(res.user, res.fairness);
        if (res.fairness) onOpenFairness(res.fairness);
      } else {
        spawnChestBurst(res.pick, (res.bonusMult ?? 1) > 1 ? 'bonus' : 'gold');
        setLevel(res.level);
        setMult(res.multiplier ?? mult);
        if ((res.bonusMult ?? 1) > 1) sfx.jackpot();
        else sfx.coin();
        onBalanceUpdate(res.user);
        window.setTimeout(() => setLastReveal(null), 650);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    setBusy(false);
  }

  async function cashout() {
    if (!roundId || level === 0 || busy) return;
    setBusy(true); setError('');
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/treasurechest/cashout', {
        method: 'POST', body: JSON.stringify({ roundId }),
      });
      setMult(res.multiplier);
      setPayout(res.payoutAmount);
      setStatus('won');
      setRoundId(null);
      sfx.win();
      onBalanceUpdate(res.user, res.fairness);
      onOpenFairness(res.fairness);
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    setBusy(false);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#082c36] to-[#04141a] border border-teal-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-300/40 flex items-center justify-center">
            <Anchor className="w-4 h-4 text-teal-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Pirate Chests</div>
            <div className="text-[10px] text-teal-300/80 uppercase tracking-wider">6 Depths · 2.5× Surprise Bonus</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'playing' || busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'playing' ? (
          <button
            type="button"
            onClick={cashout}
            disabled={level === 0 || busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-emerald-400 to-teal-600 disabled:opacity-40 text-slate-950 font-display text-sm font-black shadow-xl cursor-pointer"
          >
            {level > 0 ? `CLAIM ${formatEgp(bet * mult)} EGP` : 'OPEN 1 OF 3 CHESTS'}
          </button>
        ) : (
          <button
            type="button"
            onClick={startDive}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-orange-600 text-amber-950 font-display text-base font-black shadow-xl cursor-pointer"
          >
            {status === 'idle' ? 'START DIVE' : 'DIVE AGAIN'}
          </button>
        )}

        {(status === 'won' || status === 'bomb') && (
          <div className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${status === 'won' ? 'bg-emerald-500/15 border-emerald-400/40' : 'bg-rose-500/15 border-rose-400/40'}`}>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {status === 'won' ? 'TREASURE CLAIMED' : 'MIMIC TRAP!'}
            </div>
            <div className={`font-mono-num text-2xl font-black ${status === 'won' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'won' ? `+${formatEgp(payout)} EGP` : '0.00 EGP'}
            </div>
            {status === 'won' && <div className="text-xs font-mono-num text-amber-300 font-bold">{mult}×</div>}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl relative overflow-hidden border border-teal-300/30 bg-[radial-gradient(ellipse_at_50%_0%,#0f5c6e_0%,#062c3b_55%,#03131b_100%)] p-5 sm:p-8 min-h-[420px] flex flex-col justify-between order-1 lg:order-2">
        <canvas ref={bgCanvasRef} className="pointer-events-none absolute inset-0 w-full h-full z-0" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="text-xs font-black tracking-[0.18em] text-teal-200 uppercase">
            Depth {Math.min(6, level + (status === 'playing' ? 1 : 0))} / 6
          </div>
          <div className="font-mono-num text-xl font-black text-amber-300">
            {mult.toFixed(2)}×
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-3 sm:gap-6 py-8">
          {[0, 1, 2].map((i) => {
            let state: 'closed' | 'gold' | 'bonus' | 'bomb' = 'closed';
            if (lastReveal) {
              if (i === lastReveal.bombIndex) state = 'bomb';
              else if (i === lastReveal.pick) state = lastReveal.bonusMult > 1 ? 'bonus' : 'gold';
            }
            return (
              <button
                key={i}
                type="button"
                disabled={status !== 'playing' || busy || Boolean(lastReveal)}
                onClick={() => openChest(i)}
                className={`rounded-3xl p-4 border transition-all cursor-pointer disabled:cursor-default backdrop-blur-sm ${
                  state === 'bomb'
                    ? 'bg-rose-500/20 border-rose-400/60'
                    : state === 'bonus'
                      ? 'bg-amber-400/25 border-amber-300 scale-105'
                      : state === 'gold'
                        ? 'bg-emerald-500/25 border-emerald-300 scale-105'
                        : 'bg-white/[0.04] border-teal-200/20 hover:border-amber-300/60 hover:-translate-y-1.5'
                }`}
              >
                <ChestSvg state={state} />
                <div className="mt-2 flex items-center justify-center gap-1 text-xs font-black text-white">
                  {state === 'bomb' ? (
                    <><Skull className="w-3.5 h-3.5 text-rose-400" /> TRAP</>
                  ) : state === 'bonus' ? (
                    <><Gem className="w-3.5 h-3.5 text-amber-300" /> 2.5× BONUS!</>
                  ) : state === 'gold' ? (
                    <><Gem className="w-3.5 h-3.5 text-emerald-300" /> LOOT!</>
                  ) : (
                    `CHEST ${i + 1}`
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="relative z-10 grid grid-cols-6 gap-1.5">
          {CHEST_MULTS.map((m, i) => (
            <div
              key={m}
              className={`rounded-xl py-2 text-center font-mono-num text-[11px] font-black border ${
                level > i
                  ? 'bg-emerald-500/35 border-emerald-300 text-emerald-100'
                  : status === 'playing' && level === i
                    ? 'bg-amber-400 text-amber-950 border-white shadow-lg'
                    : 'bg-black/40 border-white/10 text-slate-400'
              }`}
            >
              {m}×
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
