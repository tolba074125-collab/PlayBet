import { useEffect, useRef, useState } from 'react';
import { Bell, Coins, Crown, Gem, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import { GameBetBar } from './GameBetBar';

type ScratchSym = 'gem' | 'crown' | 'seven' | 'bell' | 'star' | 'coin';

interface ScratchProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const SYM_UI: Record<ScratchSym, { label: string; mult: string; color: string; glow: string; render: () => React.ReactNode }> = {
  gem: {
    label: 'Emerald',
    mult: '100×',
    color: 'text-emerald-300',
    glow: 'from-emerald-500/25 to-emerald-950/60',
    render: () => <Gem className="w-10 h-10 text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.75)]" />,
  },
  crown: {
    label: 'Crown',
    mult: '25×',
    color: 'text-amber-300',
    glow: 'from-amber-400/25 to-amber-950/60',
    render: () => <Crown className="w-10 h-10 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]" />,
  },
  seven: {
    label: 'Lucky 7',
    mult: '10×',
    color: 'text-rose-400',
    glow: 'from-rose-500/25 to-rose-950/60',
    render: () => <span className="font-display text-4xl font-black text-rose-400 drop-shadow-[0_0_12px_rgba(251,113,133,0.7)]">7</span>,
  },
  bell: {
    label: 'Bell',
    mult: '5×',
    color: 'text-yellow-300',
    glow: 'from-yellow-400/20 to-yellow-950/60',
    render: () => <Bell className="w-9 h-9 text-yellow-300" />,
  },
  star: {
    label: 'Star',
    mult: '2.5×',
    color: 'text-sky-300',
    glow: 'from-sky-400/20 to-sky-950/60',
    render: () => <Star className="w-9 h-9 text-sky-300" />,
  },
  coin: {
    label: 'Coin',
    mult: '1.2×',
    color: 'text-amber-200',
    glow: 'from-amber-300/18 to-amber-950/60',
    render: () => <Coins className="w-9 h-9 text-amber-200" />,
  },
};

export function ScratchGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: ScratchProps) {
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
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Paint brushed gold-foil metallic sheen over the canvas when a fresh ticket is issued
  useEffect(() => {
    if (!ticket || scratched) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#92400e');
    grad.addColorStop(0.22, '#fcd34d');
    grad.addColorStop(0.45, '#b45309');
    grad.addColorStop(0.68, '#fef3c7');
    grad.addColorStop(0.85, '#d97706');
    grad.addColorStop(1, '#78350f');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric foil embossing lines
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h, h);
      ctx.stroke();
    }

    // Embossed central frame
    ctx.strokeStyle = 'rgba(69,26,3,0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.fillStyle = 'rgba(69,26,3,0.82)';
    ctx.font = '900 22px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCRATCH GOLD FOIL', w / 2, h / 2 - 6);
    ctx.font = '700 12px Manrope, sans-serif';
    ctx.fillText('Match 3 symbols to win up to 100×', w / 2, h / 2 + 18);
  }, [ticket, scratched]);

  function finishReveal() {
    if (!ticket || scratched) return;
    setScratched(true);
    setProgress(100);
    onBalanceUpdate(ticket.user, ticket.fairness);
    if (ticket.won && ticket.multiplier >= 25) sfx.jackpot();
    else if (ticket.won) sfx.win();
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
    ctx.arc(x, y, 32, 0, Math.PI * 2);
    ctx.fill();

    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] === 0) cleared++;
    }
    const pct = Math.min(100, Math.round((cleared / (pixels.length / 16)) * 100));
    setProgress(pct);
    if (pct >= 55) {
      finishReveal();
    }
  }

  async function buyTicket() {
    if (!user) return onNeedAuth();
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    setScratched(false);
    setProgress(0);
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
    <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-4 items-start">
      {/* Controls & Prize Table */}
      <div className="rounded-3xl pb-glass-panel p-5 space-y-5">
        <GameBetBar
          lang={lang}
          user={user}
          betAmount={betAmount}
          minBet={5}
          maxBet={5000}
          disabled={busy}
          onChangeBet={setBetAmount}
          onOpenDeposit={onOpenDeposit}
          label={lang === 'ar' ? 'سعر البطاقة' : 'Ticket Price'}
          presets={[10, 20, 50, 100]}
        />

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={buyTicket}
            className="w-full h-13 rounded-2xl pb-btn-primary font-display font-black text-sm tracking-wide cursor-pointer disabled:opacity-50"
          >
            {ticket && !scratched
              ? lang === 'ar' ? 'بطاقة جديدة' : 'BUY NEW TICKET'
              : lang === 'ar' ? 'اشترِ بطاقة كشط' : 'BUY SCRATCH CARD'}
          </button>

          {ticket && !scratched && (
            <button
              type="button"
              onClick={finishReveal}
              className="w-full h-11 rounded-2xl pb-btn-amber font-display font-black text-xs tracking-wide cursor-pointer"
            >
              {lang === 'ar' ? 'اكشط الكل فوراً' : 'REVEAL ALL'}
            </button>
          )}
        </div>

        {/* Prize Legend */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'ar' ? 'جوائز مطابقة ٣ رموز' : 'Match 3 Payouts'}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {(Object.keys(SYM_UI) as ScratchSym[]).map((k) => (
              <div key={k} className="pb-stat-strip rounded-xl px-2.5 py-2 flex items-center justify-between">
                <span className="text-slate-300 font-medium">3× {SYM_UI[k].label}</span>
                <span className={`font-mono-num font-black ${SYM_UI[k].color}`}>{SYM_UI[k].mult}</span>
              </div>
            ))}
          </div>
        </div>

        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
      </div>

      {/* 2026 Gold-Foil Luxury Ticket Stage */}
      <div className="rounded-3xl pb-stage-panel p-5 sm:p-8 flex flex-col items-center justify-center gap-5 border border-amber-300/20 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[480px] h-[220px] opacity-40"
          style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.32) 0%, transparent 70%)' }}
        />

        <div className="relative flex items-center gap-2 text-amber-300 font-display font-black tracking-wide text-lg sm:text-xl">
          <Sparkles className="w-5 h-5" />
          <span>{lang === 'ar' ? 'بطاقة الزمرد الذهبية' : 'GOLDEN EMERALD SCRATCH'}</span>
        </div>

        {/* Ticket Progress Meter */}
        {ticket && !scratched && (
          <div className="relative w-full max-w-[360px] space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200/80">
              <span>{lang === 'ar' ? 'تقدم الكشط' : 'Foil cleared'}</span>
              <span className="font-mono-num">{progress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round((progress / 55) * 100))}%` }}
              />
            </div>
          </div>
        )}

        {/* Recessed Gold-Trimmed Ticket Frame */}
        <div className="relative w-full max-w-[360px] aspect-square rounded-3xl p-2 bg-gradient-to-br from-amber-300/50 via-amber-700/30 to-emerald-500/30 shadow-[0_26px_54px_-18px_rgba(0,0,0,0.92)]">
          <div className="relative w-full h-full rounded-[20px] overflow-hidden bg-[#070b10]">
            {ticket ? (
              <>
                <div className="grid grid-cols-3 grid-rows-3 w-full h-full gap-2 p-2.5">
                  {ticket.cells.map((sym, i) => {
                    const ui = SYM_UI[sym];
                    const highlight = scratched && ticket.won && ticket.winningSym === sym;
                    return (
                      <div
                        key={i}
                        className={`rounded-2xl border bg-gradient-to-b flex flex-col items-center justify-center gap-1 transition-all ${ui.glow} ${
                          highlight
                            ? 'border-amber-300 ring-2 ring-amber-300/70 shadow-[0_0_24px_rgba(251,191,36,0.55)] animate-pb-ball-pop'
                            : 'border-white/10'
                        }`}
                      >
                        {ui.render()}
                        <span className="font-mono-num text-[10px] font-black text-white/90">
                          {ui.mult}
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
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 text-slate-400">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/12 border border-emerald-400/25 flex items-center justify-center animate-pb-float">
                  <Gem className="w-9 h-9 text-emerald-300" />
                </div>
                <p className="text-sm font-bold text-white">
                  {lang === 'ar' ? 'اشترِ بطاقة للبدء' : 'Buy a ticket to reveal'}
                </p>
                <p className="text-xs text-slate-400 max-w-[220px]">
                  {lang === 'ar'
                    ? 'امسح الرقائق الذهبية بإصبعك أو الماوس لمطابقة ٣ رموز.'
                    : 'Brush off the gold foil with mouse or touch to match 3 symbols.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {scratched && ticket && (
          <div className="relative text-center space-y-2 animate-bh-pop">
            <div
              className={`inline-flex items-center gap-2 px-5 py-2 rounded-2xl border font-display text-lg font-black ${
                ticket.won
                  ? 'bg-emerald-500/18 border-emerald-400/60 text-emerald-200 animate-pb-win-glow'
                  : 'bg-white/[0.04] border-white/10 text-slate-300'
              }`}
            >
              {ticket.won && <Sparkles className="w-4 h-4 text-amber-300" />}
              <span>
                {ticket.won
                  ? `${ticket.multiplier}× · +${formatEgp(ticket.payoutAmount)} EGP`
                  : lang === 'ar' ? 'لا يوجد تطابق — حاول مجدداً' : 'No matching trio — try again'}
              </span>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onOpenFairness(ticket.fairness)}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تحقق من عدالة البطاقة' : 'Verify ticket fairness'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
