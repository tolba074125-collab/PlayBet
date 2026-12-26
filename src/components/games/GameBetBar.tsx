import { Plus } from 'lucide-react';
import { formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { Lang, PublicUser } from '../../types';

interface GameBetBarProps {
  lang: Lang;
  user: PublicUser | null;
  betAmount: number;
  minBet?: number;
  maxBet?: number;
  disabled?: boolean;
  onChangeBet: (next: number) => void;
  onOpenDeposit?: () => void;
  label?: string;
  presets?: number[];
}

export function GameBetBar({
  lang,
  user,
  betAmount,
  minBet = 5,
  maxBet = 10000,
  disabled = false,
  onChangeBet,
  onOpenDeposit,
  label,
  presets = [20, 50, 100, 500],
}: GameBetBarProps) {
  const safeVal = Number.isFinite(betAmount) ? betAmount : minBet;
  const maxAllowed = user ? Math.min(maxBet, Math.max(minBet, Math.floor(user.balanceEgp))) : maxBet;
  const lowBalance = Boolean(user && safeVal > user.balanceEgp);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold tracking-wide text-slate-300">
          {label || (lang === 'ar' ? 'قيمة الرهان' : 'Bet Amount')}
        </span>

        {user && (
          <div className="flex items-center gap-2">
            <span className={`font-mono-num text-[11px] ${lowBalance ? 'text-amber-300 font-bold' : 'text-slate-400'}`}>
              {formatEgp(user.balanceEgp)} <span className="text-[10px] opacity-70">{lang === 'ar' ? 'ج.م' : 'EGP'}</span>
            </span>
            {onOpenDeposit && (
              <button
                type="button"
                onClick={onOpenDeposit}
                title={lang === 'ar' ? 'إيداع فوري' : 'Quick Deposit'}
                className="w-6 h-6 rounded-full bg-emerald-400 text-[#032116] flex items-center justify-center pb-plus-aura cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Unified 2026 recessed input well with inline multiplier segment */}
      <div className="pb-control-well rounded-2xl p-1 flex items-center gap-1 focus-within:border-emerald-400/55 transition-colors">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 ps-2.5">
          <span className="text-[10px] font-bold tracking-wider text-emerald-400/80 select-none shrink-0">
            EGP
          </span>
          <input
            type="number"
            disabled={disabled}
            min={minBet}
            max={maxBet}
            value={safeVal}
            onChange={(e) => onChangeBet(Math.max(0, Number(e.target.value) || 0))}
            className="w-full min-w-0 h-11 bg-transparent font-mono-num text-base font-extrabold text-white disabled:opacity-50 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0 pe-0.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              sfx.click();
              onChangeBet(Math.max(minBet, Math.round(safeVal / 2)));
            }}
            className="h-9 min-w-[40px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] text-xs font-mono-num font-bold text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              sfx.click();
              onChangeBet(Math.min(maxBet, Math.max(minBet, Math.round(safeVal * 2))));
            }}
            className="h-9 min-w-[40px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] text-xs font-mono-num font-bold text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
          >
            2×
          </button>
          {user && (
            <button
              type="button"
              disabled={disabled || user.balanceEgp < minBet}
              onClick={() => {
                sfx.click();
                onChangeBet(maxAllowed);
              }}
              className="h-9 px-2.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-400/25 text-[11px] font-bold tracking-wide text-emerald-300 hover:text-emerald-200 disabled:opacity-40 cursor-pointer transition-colors"
            >
              {lang === 'ar' ? 'الكل' : 'MAX'}
            </button>
          )}
        </div>
      </div>

      {/* Crisp segmented quick-chip presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {presets.map((p) => {
          const active = safeVal === p;
          return (
            <button
              key={p}
              type="button"
              disabled={disabled}
              onClick={() => {
                sfx.click();
                onChangeBet(p);
              }}
              className={`h-9 rounded-xl font-mono-num text-xs font-bold transition-all cursor-pointer disabled:opacity-40 border ${
                active
                  ? 'bg-emerald-500/18 border-emerald-400/60 text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              {p}
            </button>
          );
        })}
      </div>

      {lowBalance && onOpenDeposit && (
        <button
          type="button"
          onClick={onOpenDeposit}
          className="w-full h-10 rounded-xl bg-emerald-500/12 border border-emerald-400/35 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            {lang === 'ar' ? 'رصيدك غير كافٍ — اضغط + للإيداع عبر فودافون كاش' : 'Low balance — tap + to top up via Vodafone Cash'}
          </span>
        </button>
      )}
    </div>
  );
}
