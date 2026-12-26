import { useState } from 'react';
import { Shield, Sparkles } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import { CASE_TABLES, type CasePrize, type CaseTier } from '../../../lib/engines';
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

const RARITY_STYLE: Record<
  CasePrize['rarity'],
  { card: string; strip: string; mult: string; label: string; glow: string }
> = {
  common: {
    card: 'bg-gradient-to-b from-[#1a2230] to-[#0f141d] border-slate-600/35',
    strip: 'bg-slate-400',
    mult: 'text-slate-100',
    label: 'text-slate-400',
    glow: '',
  },
  uncommon: {
    card: 'bg-gradient-to-b from-[#102d25] to-[#081713] border-emerald-400/45',
    strip: 'bg-emerald-400',
    mult: 'text-emerald-200',
    label: 'text-emerald-300/80',
    glow: 'shadow-[0_0_24px_-6px_rgba(16,185,129,0.5)]',
  },
  rare: {
    card: 'bg-gradient-to-b from-[#102744] to-[#081322] border-sky-400/50',
    strip: 'bg-sky-400',
    mult: 'text-sky-200',
    label: 'text-sky-300/80',
    glow: 'shadow-[0_0_24px_-6px_rgba(56,189,248,0.5)]',
  },
  epic: {
    card: 'bg-gradient-to-b from-[#331438] to-[#16081a] border-fuchsia-400/55',
    strip: 'bg-fuchsia-400',
    mult: 'text-fuchsia-200',
    label: 'text-fuchsia-300/85',
    glow: 'shadow-[0_0_26px_-6px_rgba(232,121,249,0.55)]',
  },
  legendary: {
    card: 'bg-gradient-to-b from-[#3b2507] via-[#261604] to-[#120b02] border-amber-300/75',
    strip: 'bg-gradient-to-r from-amber-200 via-yellow-300 to-orange-400',
    mult: 'text-amber-200',
    label: 'text-amber-300',
    glow: 'shadow-[0_0_32px_-4px_rgba(251,191,36,0.65)]',
  },
};

function formatOddsPct(weight: number, table: CasePrize[]): string {
  const total = table.reduce((s, p) => s + p.weight, 0);
  const pct = (weight / total) * 100;
  if (pct < 0.01) return `${pct.toFixed(3)}%`;
  if (pct < 1) return `${pct.toFixed(2)}%`;
  return `${pct.toFixed(1)}%`;
}

export function CasesGame({ lang, user, onNeedAuth, onOpenDeposit, onBalanceUpdate, onOpenFairness }: Props) {
  const [bet, setBet] = useState(50);
  const [tier, setTier] = useState<CaseTier>('medium');
  const [reel, setReel] = useState<CasePrize[]>(() =>
    CASE_TABLES.medium.concat(CASE_TABLES.medium, CASE_TABLES.medium, CASE_TABLES.medium)
  );
  const [offset, setOffset] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState<number | null>(null);
  const [result, setResult] = useState<{ prize: CasePrize; payout: number } | null>(null);
  const [error, setError] = useState('');

  async function openCase() {
    if (!user) return onNeedAuth();
    if (spinning) return;
    setError('');
    setResult(null);
    setLanded(null);
    setSpinning(true);
    setOffset(0);
    sfx.click();
    try {
      const res = await apiRequest<{
        prize: CasePrize;
        reel: CasePrize[];
        winningIndex: number;
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/cases/open', {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, tier }),
      });
      setReel(res.reel);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setOffset(res.winningIndex * 124);
        });
      });
      window.setTimeout(() => {
        setSpinning(false);
        setLanded(res.winningIndex);
        setResult({ prize: res.prize, payout: res.payoutAmount });
        if (res.prize.mult >= 25) sfx.jackpot();
        else if (res.prize.mult >= 1) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);
      }, 2900);
    } catch (e) {
      setSpinning(false);
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  const activeTable = CASE_TABLES[tier];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
      {/* Reel Arena — shown first on mobile so players feel immediate comfort */}
      <div className="lg:col-span-8 pb-stage-panel rounded-3xl p-4 sm:p-6 min-h-[290px] sm:min-h-[360px] flex flex-col items-center justify-center gap-5 overflow-hidden order-1 lg:order-2">
        <div className="w-full flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span className="capitalize">{tier} Vault</span>
          </div>
          <div className="text-[11px] font-mono-num text-amber-300/90 font-semibold">
            {lang === 'ar' ? 'أقصى جائزة' : 'Top Drop'}: {activeTable[activeTable.length - 1].mult.toLocaleString()}×
          </div>
        </div>

        {/* Clean Spinner Track — top/bottom pointers NEVER cut through card text */}
        <div className="relative w-full overflow-hidden rounded-2xl bg-[#070b11] border border-white/[0.08] py-8 shadow-inner">
          {/* Side edge fades */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-20 bg-gradient-to-r from-[#070b11] to-transparent z-20" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-20 bg-gradient-to-l from-[#070b11] to-transparent z-20" />

          {/* Top & Bottom Precision Pointer Chevrons (zero line overlap over numbers!) */}
          <div className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
            <div className="w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[10px] border-t-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
          </div>
          <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
            <div className="w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[10px] border-b-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
          </div>

          {/* Center Window Target Frame (sits behind/around card cleanly) */}
          <div className="pointer-events-none absolute top-5 bottom-5 left-1/2 -translate-x-1/2 w-[122px] rounded-2xl border-2 border-amber-300/65 bg-amber-300/[0.04] shadow-[0_0_30px_rgba(251,191,36,0.22)] z-10" />

          <div
            className="flex items-center gap-2 px-[calc(50%-58px)] relative z-20"
            style={{
              transform: `translate3d(-${offset}px, 0, 0)`,
              transition: spinning ? 'transform 2.8s cubic-bezier(0.1, 0.85, 0.14, 1)' : 'none',
            }}
          >
            {reel.map((item, i) => {
              const rs = RARITY_STYLE[item.rarity];
              const isWinner = landed === i && !spinning;
              return (
                <div
                  key={i}
                  className={`relative w-[116px] h-[118px] shrink-0 rounded-2xl border overflow-hidden flex flex-col items-center justify-center p-2.5 transition-all duration-300 ${rs.card} ${
                    isWinner ? `scale-[1.06] ring-2 ring-amber-300 ${rs.glow}` : ''
                  }`}
                >
                  <div className={`absolute top-0 inset-x-0 h-1.5 ${rs.strip}`} />
                  <span className={`font-mono-num text-lg sm:text-xl font-black tracking-tight ${rs.mult}`}>
                    {item.mult >= 1000 ? `${(item.mult / 1000).toFixed(item.mult % 1000 === 0 ? 0 : 1)}K×` : `${item.mult}×`}
                  </span>
                  <span className={`text-[11px] font-bold mt-1.5 truncate max-w-full ${rs.label}`}>
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Clean Result Banner */}
        <div className="min-h-[56px] flex flex-col items-center justify-center text-center">
          {result ? (
            <div className="animate-pb-pop-in space-y-1">
              <div className="inline-flex items-center gap-1.5 font-display text-xl sm:text-2xl font-black text-white">
                {result.prize.mult >= 10 && <Sparkles className="w-5 h-5 text-amber-300" />}
                <span>
                  {result.prize.label} · {result.prize.mult.toLocaleString()}×
                </span>
              </div>
              <div
                className={`font-mono-num text-sm font-bold ${
                  result.prize.mult >= 1 ? 'text-emerald-300' : result.prize.mult > 0 ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {result.prize.mult > 0 ? `+${formatEgp(result.payout)} EGP` : 'No Win — Try Again'}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {spinning
                ? lang === 'ar' ? 'جارٍ فتح الصندوق...' : 'Spinning vault reel...'
                : lang === 'ar' ? 'اختر المستوى واضغط فتح الصندوق' : 'Choose a vault risk tier and spin to reveal your drop.'}
            </p>
          )}
        </div>
      </div>

      {/* Controls & Transparent Odds Table */}
      <div className="lg:col-span-4 pb-glass-panel rounded-3xl p-4 sm:p-5 space-y-4 order-2 lg:order-1">
        <GameBetBar lang={lang} user={user} betAmount={bet} disabled={spinning} onChangeBet={setBet} onOpenDeposit={onOpenDeposit} />

        <div className="grid grid-cols-4 gap-1 pb-control-well p-1 rounded-2xl">
          {(['easy', 'medium', 'hard', 'expert'] as CaseTier[]).map((t) => (
            <button
              key={t}
              type="button"
              disabled={spinning}
              onClick={() => {
                setTier(t);
                setOffset(0);
                setLanded(null);
                setResult(null);
                setReel(CASE_TABLES[t].concat(CASE_TABLES[t], CASE_TABLES[t], CASE_TABLES[t]));
              }}
              className={`h-9 rounded-xl text-[11px] font-bold capitalize cursor-pointer transition-all ${
                tier === t
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                  : 'text-slate-400 border border-transparent hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">{error}</div>}

        <button
          type="button"
          onClick={openCase}
          disabled={spinning}
          className="w-full h-12 rounded-2xl pb-btn-primary text-sm font-black cursor-pointer"
        >
          {spinning ? 'Opening Vault...' : 'Open Case'}
        </button>

        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
            Vault Contents & Odds
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[10px]">
            {activeTable.map((p) => {
              const rs = RARITY_STYLE[p.rarity];
              return (
                <div
                  key={p.label}
                  className={`relative overflow-hidden rounded-xl border px-2 py-2 text-center ${rs.card}`}
                >
                  <div className={`absolute top-0 inset-x-0 h-1 ${rs.strip}`} />
                  <div className={`font-bold truncate ${rs.label}`}>{p.label}</div>
                  <div className={`font-mono-num text-xs font-black ${rs.mult}`}>
                    {p.mult.toLocaleString()}×
                  </div>
                  <div className="font-mono-num text-[9px] text-slate-400 mt-0.5">
                    {formatOddsPct(p.weight, activeTable)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
