import { useState } from 'react';
import { Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';

interface RouletteGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const CHIPS = [
  { val: 10, cls: 'bg-gradient-to-b from-slate-500 to-slate-700 text-white' },
  { val: 25, cls: 'bg-gradient-to-b from-emerald-400 to-emerald-700 text-[#022116]' },
  { val: 50, cls: 'bg-gradient-to-b from-sky-400 to-blue-700 text-white' },
  { val: 100, cls: 'bg-gradient-to-b from-rose-400 to-rose-700 text-white' },
  { val: 250, cls: 'bg-gradient-to-b from-amber-300 to-amber-600 text-[#2b1702]' },
];

type BetEntry = { key: string; type: string; value?: number; label: string; amount: number };

export function RouletteGame({
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: RouletteGameProps) {
  const [chip, setChip] = useState(25);
  const [bets, setBets] = useState<BetEntry[]>([]);
  const [lastBets, setLastBets] = useState<BetEntry[]>([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ num: number; color: string; payout: number; stake: number } | null>(null);
  const [recent, setRecent] = useState<Array<{ num: number; color: string }>>([]);
  const [error, setError] = useState('');

  const totalStake = bets.reduce((s, b) => s + b.amount, 0);

  function addBet(type: string, label: string, value?: number) {
    if (spinning) return;
    sfx.click();
    const key = value !== undefined ? `${type}-${value}` : type;
    setBets((prev) => {
      const idx = prev.findIndex((b) => b.key === key);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], amount: next[idx].amount + chip };
        return next;
      }
      return [...prev, { key, type, value, label, amount: chip }];
    });
  }

  function doubleBets() {
    if (spinning || bets.length === 0) return;
    sfx.click();
    setBets((prev) => prev.map((b) => ({ ...b, amount: b.amount * 2 })));
  }

  function rebet() {
    if (spinning || lastBets.length === 0) return;
    sfx.click();
    setBets(lastBets.map((b) => ({ ...b })));
  }

  function amountFor(key: string): number {
    return bets.find((b) => b.key === key)?.amount ?? 0;
  }

  async function spinWheel() {
    if (!user) return onNeedAuth();
    if (bets.length === 0 || spinning) return;
    setError('');
    setSpinning(true);
    setLastBets(bets.map((b) => ({ ...b })));
    sfx.spin();

    try {
      const res = await apiRequest<{
        winningNumber: number;
        color: 'green' | 'red' | 'black';
        totalStake: number;
        totalPayout: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/roulette/spin', {
        method: 'POST',
        body: JSON.stringify({
          bets: bets.map((b) => ({ type: b.type, value: b.value, amount: b.amount })),
        }),
      });

      const pocketIdx = WHEEL_ORDER.indexOf(res.winningNumber);
      const degPerPocket = 360 / 37;
      const targetAngle = pocketIdx * degPerPocket + degPerPocket / 2;
      setRotation((prev) => prev + 1440 + (360 - targetAngle - (prev % 360)));

      setTimeout(() => {
        setResult({
          num: res.winningNumber,
          color: res.color,
          payout: res.totalPayout,
          stake: res.totalStake,
        });
        setRecent((prev) => [{ num: res.winningNumber, color: res.color }, ...prev].slice(0, 12));
        if (res.totalPayout > 0) sfx.win();
        else sfx.loss();
        onBalanceUpdate(res.user, res.fairness);
        setSpinning(false);
      }, 1550);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roulette spin failed.');
      setSpinning(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Recent Spins Ribbon */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 min-h-[30px]">
          {recent.length === 0 ? (
            <span className="text-xs text-slate-500">
              {lang === 'ar' ? 'ستظهر النتائج الأخيرة هنا بعد كل دورة' : 'European Single-Zero · Recent spins appear here'}
            </span>
          ) : (
            recent.map((r, i) => (
              <span
                key={`${r.num}-${i}`}
                className={`w-7 h-7 pb-ball-3d flex items-center justify-center font-mono-num text-[11px] font-black text-white shrink-0 ${
                  r.color === 'green'
                    ? 'bg-emerald-500'
                    : r.color === 'red'
                      ? 'bg-rose-600'
                      : 'bg-slate-800 border border-white/15'
                } ${i === 0 ? 'ring-2 ring-amber-300/80 scale-105' : 'opacity-85'}`}
              >
                {r.num}
              </span>
            ))
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness(null)}
          className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'العدالة' : 'Fairness'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Luxury Brushed-Gold Studio Wheel */}
        <div className="lg:col-span-5 rounded-3xl pb-stage-panel p-6 flex flex-col items-center justify-center space-y-5 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-16 h-48 opacity-45"
            style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.22) 0%, transparent 65%)' }}
          />

          <div className="relative w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center">
            {/* Outer brushed-gold bezel halo */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-300/35 via-amber-700/20 to-black p-1 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.95),0_0_40px_-12px_rgba(245,158,11,0.25)]">
              <div className="w-full h-full rounded-full bg-[#070b10]" />
            </div>

            {/* Golden pointer */}
            <div
              className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)]"
              style={{
                width: 0,
                height: 0,
                borderLeft: '10px solid transparent',
                borderRight: '10px solid transparent',
                borderTop: '16px solid #fcd34d',
              }}
            />

            <svg
              viewBox="0 0 220 220"
              className="relative z-10 w-[94%] h-[94%] drop-shadow-2xl"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: 'transform 1550ms cubic-bezier(0.14, 0.9, 0.22, 1)',
              }}
            >
              <defs>
                <linearGradient id="rl-gold-rim" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#b45309" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
                <radialGradient id="rl-hub" cx="40%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#05080c" />
                </radialGradient>
              </defs>
              <circle cx="110" cy="110" r="106" fill="url(#rl-hub)" stroke="url(#rl-gold-rim)" strokeWidth="4" />
              {WHEEL_ORDER.map((num, idx) => {
                const a0 = ((idx * (360 / 37) - 90) * Math.PI) / 180;
                const a1 = (((idx + 1) * (360 / 37) - 90) * Math.PI) / 180;
                const x1 = 110 + 98 * Math.cos(a0);
                const y1 = 110 + 98 * Math.sin(a0);
                const x2 = 110 + 98 * Math.cos(a1);
                const y2 = 110 + 98 * Math.sin(a1);
                const mid = ((idx * (360 / 37) + 180 / 37 - 90) * Math.PI) / 180;
                const tx = 110 + 83 * Math.cos(mid);
                const ty = 110 + 83 * Math.sin(mid);
                const isWinner = !spinning && result?.num === num;
                const fill = num === 0 ? '#059669' : RED_NUMS.has(num) ? '#be123c' : '#0f172a';
                return (
                  <g key={num}>
                    <path
                      d={`M 110 110 L ${x1} ${y1} A 98 98 0 0 1 ${x2} ${y2} Z`}
                      fill={fill}
                      stroke={isWinner ? '#fde68a' : '#d4af37'}
                      strokeOpacity={isWinner ? 1 : 0.35}
                      strokeWidth={isWinner ? 1.8 : 0.6}
                    />
                    <text
                      x={tx}
                      y={ty}
                      fill={isWinner ? '#fef08a' : '#f8fafc'}
                      fontSize="6.6"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${idx * (360 / 37) + 180 / 37} ${tx} ${ty})`}
                    >
                      {num}
                    </text>
                  </g>
                );
              })}
              {/* Inner wood/obsidian turret */}
              <circle cx="110" cy="110" r="64" fill="url(#rl-hub)" stroke="url(#rl-gold-rim)" strokeWidth="2.4" />
              <circle cx="110" cy="110" r="46" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              {/* Brass cross spinner */}
              <line x1="76" y1="110" x2="144" y2="110" stroke="url(#rl-gold-rim)" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="110" y1="76" x2="110" y2="144" stroke="url(#rl-gold-rim)" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="110" cy="110" r="14" fill="url(#rl-gold-rim)" stroke="#070b10" strokeWidth="2" />
              <circle cx="110" cy="110" r="6" fill="#070b10" />
            </svg>
          </div>

          {/* Winning Number Readout */}
          <div className="min-h-[58px] flex items-center justify-center w-full">
            {result ? (
              <div
                className={`flex items-center gap-3 px-4 py-2 rounded-2xl border animate-pb-ball-pop ${
                  result.payout > 0
                    ? 'bg-emerald-500/14 border-emerald-400/50 shadow-[0_0_24px_-6px_rgba(16,185,129,0.5)]'
                    : 'bg-white/[0.04] border-white/10'
                }`}
              >
                <span
                  className={`w-10 h-10 pb-ball-3d flex items-center justify-center font-mono-num text-base font-black text-white ${
                    result.color === 'green' ? 'bg-emerald-500' : result.color === 'red' ? 'bg-rose-600' : 'bg-slate-800 border border-white/20'
                  }`}
                >
                  {result.num}
                </span>
                <div className="text-start">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {result.color}
                  </div>
                  <div className={`font-mono-num text-sm font-black ${result.payout > 0 ? 'text-emerald-300' : 'text-slate-300'}`}>
                    {result.payout > 0 ? `+${formatEgp(result.payout)} EGP` : `-${formatEgp(result.stake)} EGP`}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center">
                {lang === 'ar' ? 'اختر الفيشة وضع رهانك على الطاولة' : 'Select a chip and tap the felt to place your bets'}
              </p>
            )}
          </div>
        </div>

        {/* Rich Emerald Studio Felt Table */}
        <div className="lg:col-span-7 rounded-3xl pb-felt-table p-4 sm:p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Outside Bets */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {(
              [
                { type: 'red', label: lang === 'ar' ? 'أحمر' : 'Red', cls: 'bg-rose-700/80 border-rose-400/50 hover:bg-rose-600/90' },
                { type: 'black', label: lang === 'ar' ? 'أسود' : 'Black', cls: 'bg-[#0b1016]/90 border-white/20 hover:bg-[#131b25]' },
                { type: 'odd', label: lang === 'ar' ? 'فردي' : 'Odd', cls: 'bg-black/25 border-white/15 hover:bg-black/40' },
                { type: 'even', label: lang === 'ar' ? 'زوجي' : 'Even', cls: 'bg-black/25 border-white/15 hover:bg-black/40' },
                { type: 'low', label: '1–18', cls: 'bg-black/25 border-white/15 hover:bg-black/40' },
                { type: 'high', label: '19–36', cls: 'bg-black/25 border-white/15 hover:bg-black/40' },
              ] as const
            ).map((o) => {
              const amt = amountFor(o.type);
              return (
                <button
                  key={o.type}
                  type="button"
                  onClick={() => addBet(o.type, o.label)}
                  className={`min-h-[48px] rounded-xl border text-xs font-bold text-white flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-all relative ${o.cls} ${
                    amt > 0 ? 'ring-2 ring-amber-300/90' : ''
                  }`}
                >
                  <span>{o.label}</span>
                  {amt > 0 && <span className="font-mono-num text-[10px] font-black text-amber-300">{amt}</span>}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['dozen1', 'dozen2', 'dozen3'] as const).map((dz, idx) => {
              const amt = amountFor(dz);
              return (
                <button
                  key={dz}
                  type="button"
                  onClick={() => addBet(dz, `${idx + 1}st 12`)}
                  className={`h-10 rounded-xl bg-black/25 border text-xs font-bold text-emerald-50 cursor-pointer hover:bg-black/40 transition-all ${
                    amt > 0 ? 'border-amber-300 ring-1 ring-amber-300/70' : 'border-white/15'
                  }`}
                >
                  {idx === 0 ? '1st 12' : idx === 1 ? '2nd 12' : '3rd 12'}
                  {amt > 0 ? ` · ${amt}` : ' · 3×'}
                </button>
              );
            })}
          </div>

          {/* Number Grid (0 + 1..36) */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => addBet('number', '0', 0)}
              className={`w-full h-10 rounded-xl bg-emerald-600/85 hover:bg-emerald-500/90 border border-emerald-300/45 text-xs font-black text-white cursor-pointer transition-all ${
                amountFor('number-0') > 0 ? 'ring-2 ring-amber-300' : ''
              }`}
            >
              0 · 36×{amountFor('number-0') > 0 ? ` (${amountFor('number-0')} EGP)` : ''}
            </button>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
              {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => {
                const isRed = RED_NUMS.has(n);
                const amt = amountFor(`number-${n}`);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => addBet('number', String(n), n)}
                    className={`h-10 rounded-lg border font-mono-num text-xs font-extrabold text-white relative cursor-pointer transition-all active:scale-95 ${
                      isRed
                        ? 'bg-rose-700/80 border-rose-400/35 hover:bg-rose-600'
                        : 'bg-[#0b1016]/85 border-white/15 hover:bg-[#17212e]'
                    } ${amt > 0 ? 'ring-2 ring-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.45)]' : ''}`}
                  >
                    {n}
                    {amt > 0 && (
                      <span className="absolute -top-1.5 -end-1 px-1 rounded-full bg-amber-300 text-[#261402] text-[8px] font-black leading-tight">
                        {amt}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Tactile Chips & Action Deck */}
          <div className="space-y-3 pt-3 border-t border-white/12">
            {user && totalStake > user.balanceEgp && onOpenDeposit && (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="w-full h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/40 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {lang === 'ar' ? 'رصيدك غير كافٍ — أودع عبر فودافون كاش' : 'Low balance — tap + to top up via Vodafone Cash'}
                </span>
              </button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* 3D Chip Tray */}
              <div className="flex items-center gap-2">
                {CHIPS.map((c) => {
                  const selected = chip === c.val;
                  return (
                    <button
                      key={c.val}
                      type="button"
                      onClick={() => { sfx.click(); setChip(c.val); }}
                      className={`w-11 h-11 sm:w-12 sm:h-12 pb-chip-3d font-mono-num text-[11px] font-black flex items-center justify-center cursor-pointer ${c.cls} ${
                        selected ? '-translate-y-1.5 scale-105 ring-2 ring-amber-200' : 'opacity-80 hover:opacity-100 hover:-translate-y-0.5'
                      }`}
                    >
                      {c.val}
                    </button>
                  );
                })}
                {user && onOpenDeposit && (
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    title={lang === 'ar' ? 'إيداع فوري' : 'Quick Deposit'}
                    className="h-10 px-2.5 rounded-full bg-black/35 border border-white/15 hover:border-emerald-400/50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="font-mono-num text-[11px] font-bold text-white">
                      {formatEgp(user.balanceEgp)}
                    </span>
                    <span className="w-6 h-6 rounded-full bg-emerald-400 text-[#032116] flex items-center justify-center pb-plus-aura">
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  </button>
                )}
              </div>

              {/* Action Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {bets.length === 0 && lastBets.length > 0 && (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={rebet}
                    className="h-11 px-3 rounded-xl pb-btn-secondary flex items-center gap-1 text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {lang === 'ar' ? 'إعادة' : 'Rebet'}
                  </button>
                )}
                {bets.length > 0 && (
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={doubleBets}
                    className="h-11 px-3 rounded-xl pb-btn-secondary text-xs font-mono-num font-black cursor-pointer"
                  >
                    2×
                  </button>
                )}
                <button
                  type="button"
                  disabled={spinning || bets.length === 0}
                  onClick={() => setBets([])}
                  className="h-11 px-3 rounded-xl pb-btn-secondary hover:text-rose-300 flex items-center gap-1 text-xs font-semibold cursor-pointer disabled:opacity-35"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'مسح' : 'Clear'}</span>
                </button>
                <button
                  type="button"
                  disabled={spinning || bets.length === 0}
                  onClick={spinWheel}
                  className="h-11 px-5 rounded-xl pb-btn-primary font-display font-black text-xs tracking-wide cursor-pointer disabled:opacity-45"
                >
                  {spinning
                    ? lang === 'ar' ? 'جاري التدوير...' : 'SPINNING...'
                    : `${lang === 'ar' ? 'تدوير' : 'SPIN'} · ${formatEgp(totalStake)}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
