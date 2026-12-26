import { useEffect, useRef, useState } from 'react';
import { Coins } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { COIN_STACK_MULTS } from '../../../lib/batch2Engines';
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

interface PhysicsCoin {
  level: number;
  offset: number;
  y: number;
  vy: number;
  vx: number;
  rot: number;
  vr: number;
  landed: boolean;
  toppled: boolean;
  mult: number;
}

export function CoinStackGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [stackCount, setStackCount] = useState(0);
  const [toppledIdx, setToppledIdx] = useState<number | null>(null);
  const [mult, setMult] = useState(1);
  const [status, setStatus] = useState<'idle' | 'playing' | 'toppled' | 'won'>('idle');
  const [payout, setPayout] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const simRef = useRef({
    coins: [] as PhysicsCoin[],
    toppled: false,
    cranePhase: 0,
    flashRing: 0,
    status: 'idle' as 'idle' | 'playing' | 'toppled' | 'won',
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    simRef.current.status = status;
  }, [status]);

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
      const H = 335;
      if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
        canvas.width = W * dpr;
        canvas.height = H * dpr;
      }

      const s = simRef.current;
      s.cranePhase += dt * (s.status === 'playing' ? 2.4 : 0.9);
      if (s.flashRing > 0) s.flashRing = Math.max(0, s.flashRing - dt * 2.5);

      const cx = W * 0.5;
      const pedestalY = H - 38;
      const coinH = 19;
      const coinW = 112;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Vault Chamber Backdrop
      const bg = ctx.createRadialGradient(cx, H * 0.65, 30, cx, H * 0.5, W * 0.72);
      bg.addColorStop(0, '#44300c');
      bg.addColorStop(0.6, '#1a1306');
      bg.addColorStop(1, '#090702');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Overhead Magnetic Crane Rail & Oscillating Dropper
      ctx.fillStyle = '#292524';
      ctx.fillRect(30, 18, W - 60, 8);
      const craneX = cx + Math.sin(s.cranePhase) * 44;
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.roundRect(craneX - 24, 14, 48, 20, 6);
      ctx.fill();
      // Dropper jaws
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(craneX - 18, 34);
      ctx.lineTo(craneX - 12, 46);
      ctx.moveTo(craneX + 18, 34);
      ctx.lineTo(craneX + 12, 46);
      ctx.stroke();

      // Hovering next coin ready in crane jaws
      if (s.status === 'playing' && !s.coins.some((c) => !c.landed && !c.toppled)) {
        const nextGrad = ctx.createLinearGradient(craneX - 48, 42, craneX + 48, 42);
        nextGrad.addColorStop(0, '#b45309');
        nextGrad.addColorStop(0.5, '#fef08a');
        nextGrad.addColorStop(1, '#b45309');
        ctx.fillStyle = nextGrad;
        ctx.beginPath();
        ctx.roundRect(craneX - 46, 44, 92, 16, 8);
        ctx.fill();
      }

      // 2. Heavy Granite Vault Pedestal
      const pedGrad = ctx.createLinearGradient(cx - 96, pedestalY, cx + 96, pedestalY + 22);
      pedGrad.addColorStop(0, '#57534e');
      pedGrad.addColorStop(0.5, '#78716c');
      pedGrad.addColorStop(1, '#292524');
      ctx.fillStyle = pedGrad;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 96, pedestalY, 192, 22, 11);
      ctx.fill();
      ctx.stroke();

      // Compute center-of-mass sway for stacked coins
      const cumOffset = s.coins.reduce((acc, c) => acc + (c.landed && !c.toppled ? c.offset : 0), 0);
      const sway = s.toppled ? 0 : Math.sin(now * 0.004) * Math.min(8, Math.abs(cumOffset) * 0.14);

      // 3. Update & Draw Gold Coins
      for (let i = 0; i < s.coins.length; i++) {
        const c = s.coins[i];
        const targetY = pedestalY - (i + 1) * (coinH - 2);

        if (s.toppled) {
          c.y += c.vy * dt;
          c.vy += 680 * dt;
          c.offset += c.vx * dt;
          c.rot += c.vr * dt;
          if (c.y > H - 18) {
            c.y = H - 18;
            c.vy *= -0.45;
            c.vx *= 0.8;
            c.vr *= 0.7;
          }
        } else if (!c.landed) {
          c.vy += 1250 * dt;
          c.y += c.vy * dt;
          if (c.y >= targetY) {
            c.y = targetY;
            c.vy = 0;
            c.landed = true;
            s.flashRing = 1;
          }
        } else {
          c.y = targetY;
        }

        const heightFactor = (i + 1) / Math.max(1, s.coins.length);
        const drawX = cx + c.offset + (c.landed && !s.toppled ? sway * heightFactor : 0);
        const drawRot = s.toppled ? c.rot : c.offset * 0.004 + sway * heightFactor * 0.01;

        ctx.save();
        ctx.translate(drawX, c.y);
        ctx.rotate(drawRot);

        const grad = ctx.createLinearGradient(-coinW / 2, 0, coinW / 2, 0);
        if (c.toppled) {
          grad.addColorStop(0, '#9f1239');
          grad.addColorStop(0.5, '#fb7185');
          grad.addColorStop(1, '#881337');
        } else {
          grad.addColorStop(0, '#b45309');
          grad.addColorStop(0.32, '#fef08a');
          grad.addColorStop(0.65, '#f59e0b');
          grad.addColorStop(1, '#92400e');
        }
        ctx.fillStyle = grad;
        ctx.strokeStyle = c.toppled ? '#fecdd3' : '#fef9c3';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-coinW / 2, 0, coinW, coinH, 9);
        ctx.fill();
        ctx.stroke();

        // Rim grooves & multiplier label on coin edge
        ctx.fillStyle = c.toppled ? '#fff1f2' : '#451a03';
        ctx.font = '900 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${c.mult}×`, 0, coinH / 2 + 0.5);

        ctx.restore();
      }

      // Impact landing shine flash
      if (s.flashRing > 0 && s.coins.length > 0) {
        const topC = s.coins[s.coins.length - 1];
        ctx.strokeStyle = `rgba(254, 240, 138, ${s.flashRing})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx + topC.offset, topC.y + coinH / 2, 62 + (1 - s.flashRing) * 24, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  async function start() {
    if (!user) return onNeedAuth();
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBusy(true);
    setError('');
    setStackCount(0);
    setToppledIdx(null);
    setMult(1);
    setPayout(0);
    simRef.current.coins = [];
    simRef.current.toppled = false;

    try {
      const res = await apiRequest<{ roundId: string; user: PublicUser }>('/api/games/coincascade/start', {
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

  async function dropCoin() {
    if (!roundId || busy || status !== 'playing') return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBusy(true);
    setError('');
    sfx.coin();

    try {
      const res = await apiRequest<{
        status: 'stacked' | 'toppled' | 'cashed_out';
        toppled: boolean;
        offset: number;
        level: number;
        multiplier?: number;
        payoutAmount?: number;
        fairness?: FairnessLog;
        user: PublicUser;
      }>('/api/games/coincascade/drop', {
        method: 'POST',
        body: JSON.stringify({ roundId }),
      });

      const s = simRef.current;
      const idx = s.coins.length;
      const coinMult = COIN_STACK_MULTS[Math.min(COIN_STACK_MULTS.length - 1, idx)];
      const newCoin: PhysicsCoin = {
        level: res.level,
        offset: res.offset,
        y: 44,
        vy: 120,
        vx: (res.offset >= 0 ? 1 : -1) * (80 + Math.random() * 140),
        rot: 0,
        vr: (res.offset >= 0 ? 1 : -1) * (4 + Math.random() * 5),
        landed: false,
        toppled: res.toppled,
        mult: coinMult,
      };
      s.coins.push(newCoin);

      timerRef.current = window.setTimeout(() => {
        setStackCount(s.coins.length);
        if (res.status === 'toppled') {
          s.toppled = true;
          // Give entire stack scatter velocity
          s.coins.forEach((c, ci) => {
            c.toppled = true;
            const dir = ci % 2 === 0 ? 1 : -1;
            c.vx = dir * (90 + Math.random() * 160);
            c.vy = -80 - Math.random() * 120;
            c.vr = dir * (4 + Math.random() * 6);
          });
          setToppledIdx(idx);
          setStatus('toppled');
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
      }, 340);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
      setBusy(false);
    }
  }

  async function cashout() {
    if (!roundId || stackCount === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ multiplier: number; payoutAmount: number; fairness: FairnessLog; user: PublicUser }>('/api/games/coincascade/cashout', {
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

  const nextMult = COIN_STACK_MULTS[Math.min(COIN_STACK_MULTS.length - 1, stackCount)];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 rounded-3xl bg-gradient-to-b from-[#2b200a] to-[#120d04] border border-amber-400/35 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center">
            <Coins className="w-4 h-4 text-amber-300" />
          </span>
          <div>
            <div className="font-display text-sm font-black text-white">Golden Coin Stack</div>
            <div className="text-[10px] text-amber-300/80 uppercase tracking-wider">10 Coins · Max 500×</div>
          </div>
        </div>

        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={status === 'playing' || busy} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        {status === 'playing' ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={dropCoin}
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-200 to-amber-500 text-amber-950 font-display text-sm font-black shadow-xl cursor-pointer active:scale-[0.98]"
            >
              {busy ? 'DROPPING COIN...' : `DROP COIN #${stackCount + 1} (${nextMult}×)`}
            </button>
            <button
              type="button"
              onClick={cashout}
              disabled={stackCount === 0 || busy}
              className="w-full h-11 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 disabled:opacity-40 text-slate-950 font-display text-xs font-black cursor-pointer"
            >
              {stackCount > 0 ? `BANK ${formatEgp(bet * mult)} EGP` : 'STACK 1 COIN FIRST'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-amber-300 to-orange-600 text-amber-950 font-display text-base font-black shadow-xl cursor-pointer active:scale-[0.98]"
          >
            {status === 'idle' ? 'START TOWER' : 'STACK AGAIN'}
          </button>
        )}

        {(status === 'won' || status === 'toppled') && (
          <div className={`rounded-2xl border p-3.5 text-center animate-pb-pop-in ${status === 'won' ? 'bg-emerald-500/15 border-emerald-400/40' : 'bg-rose-500/15 border-rose-400/40'}`}>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">
              {status === 'won' ? 'TOWER BANKED!' : 'TOWER TOPPLED!'}
            </div>
            <div className={`font-mono-num text-2xl font-black ${status === 'won' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {status === 'won' ? `+${formatEgp(payout)} EGP (${mult}×)` : '0.00 EGP'}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 rounded-3xl overflow-hidden border-2 border-amber-300/25 bg-[#090702] shadow-2xl flex flex-col justify-between order-1 lg:order-2">
        <div className="px-4 py-2.5 bg-black/55 border-b border-white/10 flex items-center justify-between">
          <span className="font-mono-num text-xs font-black text-amber-200 tracking-wider">STACK HEIGHT {stackCount} / 10</span>
          <span className="font-mono-num text-lg font-black text-amber-300">{mult.toFixed(2)}×</span>
        </div>

        <canvas ref={canvasRef} className="block w-full h-[335px]" />

        <div className="p-3 bg-black/70 border-t border-white/10 grid grid-cols-5 sm:grid-cols-10 gap-1">
          {COIN_STACK_MULTS.map((m, i) => (
            <div
              key={m}
              className={`rounded-lg py-1.5 text-center font-mono-num text-[10px] font-black border ${
                toppledIdx === i
                  ? 'bg-rose-500/35 border-rose-300 text-rose-100'
                  : stackCount > i && toppledIdx === null
                    ? 'bg-emerald-500/35 border-emerald-300 text-emerald-100'
                    : status === 'playing' && stackCount === i
                      ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                      : 'bg-black/40 border-white/10 text-slate-500'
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
