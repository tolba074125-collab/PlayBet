import { useEffect, useRef, useState } from 'react';
import { Bell, Coins, Crown, Gem, Sparkles, Star } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

type ScratchSym = 'gem' | 'crown' | 'seven' | 'bell' | 'star' | 'coin';

interface ScratchProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SYM_UI: Record<ScratchSym, { label: string; mult: string; color: string; render: () => React.ReactNode }> = {
  gem: { label: 'Emerald', mult: '100×', color: 'text-emerald-300', render: () => <Gem className="w-9 h-9 text-emerald-300" /> },
  crown: { label: 'Crown', mult: '25×', color: 'text-amber-300', render: () => <Crown className="w-9 h-9 text-amber-300" /> },
  seven: { label: 'Lucky 7', mult: '10×', color: 'text-rose-400', render: () => <span className="font-display text-4xl font-black text-rose-400">7</span> },
  bell: { label: 'Bell', mult: '5×', color: 'text-yellow-300', render: () => <Bell className="w-9 h-9 text-yellow-300" /> },
  star: { label: 'Star', mult: '2.5×', color: 'text-sky-300', render: () => <Star className="w-9 h-9 text-sky-300" /> },
  coin: { label: 'Coin', mult: '1.2×', color: 'text-amber-200', render: () => <Coins className="w-9 h-9 text-amber-200" /> },
};

export function ScratchGame({ lang, user, onNeedAuth, onBalanceUpdate, onOpenFairness }: ScratchProps) {
  const [betAmount, setBetAmount] = useState(20);
  const [ticket, setTicket] = useState<{
    cells: ScratchSym[];
    won: boolean;
    winningSym?: ScratchSym;
    multiplier: number;
    payoutAmount: number;
    fairness: FairnessLog;
    user: PublicUser;
  } | null>(null);
  const [scratched, setScratched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Paint shimmering metallic foil over the ticket canvas whenever a fresh ticket is bought
  useEffect(() => {
    if (!ticket || scratched) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.25, '#e2e8f0');
    grad.addColorStop(0.5, '#64748b');
    grad.addColorStop(0.75, '#f1f5f9');
    grad.addColorStop(1, '#475569');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(15,25,35,0.5)';
    ctx.font = 'bold 20px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCRATCH HERE TO REVEAL', w / 2, h / 2 - 4);
    ctx.font = 'bold 12px Manrope, sans-serif';
    ctx.fillText('Match 3 identical symbols to win up to 100×', w / 2, h / 2 + 18);
  }, [ticket, scratched]);

  function finishReveal() {
    if (!ticket || scratched) return;
    setScratched(true);
    onBalanceUpdate(ticket.user, ticket.fairness);
    if (ticket.won) sfx.win();
    else sfx.loss();
  }

  function scratchAt(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas || scratched) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fill();

    // Auto-complete when >55% of foil is scratched off
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] === 0) cleared++;
    }
    const pct = cleared / (pixels.length / 16);
    if (pct > 0.55) {
      finishReveal();
    }
  }

  async function buyTicket() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    setScratched(false);
    try {
      const res = await apiRequest<{
        cells: ScratchSym[];
        won: boolean;
        winningSym?: ScratchSym;
        multiplier: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/scratch/buy', {
        method: 'POST',
        body: JSON.stringify({ betAmount }),
      });
      setTicket(res);
      sfx.click();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to buy ticket.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4">
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">
            {lang === 'ar' ? 'سعر البطاقة (EGP)' : 'Ticket Price (EGP)'}
          </label>
          <input
            type="number"
            min={5}
            max={5000}
            value={betAmount}
            onChange={(e) => setBetAmount(Math.max(5, Number(e.target.value) || 0))}
            className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3 font-mono-num text-sm font-bold text-white"
          />
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 20, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setBetAmount(v)}
                className="h-8 rounded-lg bg-[#0F1923] border border-[#2B3C4D] text-xs font-mono-num font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={buyTicket}
          className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052218] font-display font-black text-sm cursor-pointer"
        >
          {ticket && !scratched ? 'BUY NEW TICKET' : 'BUY SCRATCH CARD'}
        </button>

        {ticket && !scratched && (
          <button
            type="button"
            onClick={finishReveal}
            className="w-full h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-bold text-xs cursor-pointer"
          >
            SCRATCH ALL
          </button>
        )}

        {/* Prize legend */}
        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
          {(Object.keys(SYM_UI) as ScratchSym[]).map((k) => (
            <div key={k} className="rounded-lg bg-[#0F1923] border border-[#2B3C4D] px-2.5 py-1.5 flex items-center justify-between">
              <span className="text-slate-300">3× {SYM_UI[k].label}</span>
              <span className={`font-mono-num font-bold ${SYM_UI[k].color}`}>{SYM_UI[k].mult}</span>
            </div>
          ))}
        </div>

        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
      </div>

      {/* Scratch Card Ticket */}
      <div className="rounded-3xl bg-gradient-to-br from-[#123326] via-[#182936] to-[#1e1b2e] border-2 border-amber-400/50 p-5 sm:p-7 flex flex-col items-center justify-center gap-4 shadow-2xl">
        <div className="flex items-center gap-2 text-amber-300 font-display font-black tracking-wide text-lg">
          <Sparkles className="w-5 h-5" />
          <span>GOLDEN EMERALD SCRATCH</span>
        </div>

        <div className="relative w-full max-w-[360px] aspect-square rounded-2xl overflow-hidden border-2 border-amber-300/60 bg-[#0F1923] shadow-2xl">
          {ticket ? (
            <>
              <div className="grid grid-cols-3 grid-rows-3 w-full h-full gap-1.5 p-2">
                {ticket.cells.map((sym, i) => {
                  const highlight = scratched && ticket.won && ticket.winningSym === sym;
                  return (
                    <div
                      key={i}
                      className={`rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                        highlight
                          ? 'bg-emerald-500/25 border-amber-300 shadow-[inset_0_0_20px_rgba(250,204,21,0.5)] animate-pb-ball-pop'
                          : 'bg-[#16222D] border-[#2B3C4D]'
                      }`}
                    >
                      {SYM_UI[sym].render()}
                      <span className="font-mono-num text-[10px] font-bold text-slate-300">
                        {SYM_UI[sym].mult}
                      </span>
                    </div>
                  );
                })}
              </div>
              {!scratched && (
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={360}
                  onMouseDown={(e) => { drawingRef.current = true; scratchAt(e.clientX, e.clientY); }}
                  onMouseMove={(e) => { if (drawingRef.current) scratchAt(e.clientX, e.clientY); }}
                  onMouseUp={() => { drawingRef.current = false; }}
                  onMouseLeave={() => { drawingRef.current = false; }}
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (t) scratchAt(t.clientX, t.clientY);
                  }}
                  onTouchMove={(e) => {
                    const t = e.touches[0];
                    if (t) scratchAt(t.clientX, t.clientY);
                  }}
                  className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
                />
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-slate-400">
              <Gem className="w-12 h-12 text-emerald-400/50 animate-pb-float" />
              <p className="text-sm font-semibold text-white">Buy a ticket to reveal</p>
              <p className="text-xs">Scratch with mouse or touch to match 3 symbols for up to 100×.</p>
            </div>
          )}
        </div>

        {scratched && ticket && (
          <div className="text-center space-y-1 animate-bh-pop">
            <div className={`font-display text-xl font-black ${ticket.won ? 'text-emerald-300' : 'text-slate-400'}`}>
              {ticket.won
                ? `WINNER! ${ticket.multiplier}× (+${formatEgp(ticket.payoutAmount)} EGP)`
                : 'No matching trio — try again!'}
            </div>
            <button
              type="button"
              onClick={() => onOpenFairness(ticket.fairness)}
              className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
            >
              Verify ticket hash
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
