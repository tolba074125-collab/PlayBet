import { useState } from 'react';
import { ChevronUp, Plus, Receipt, Trash2, X } from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { t } from '../lib/i18n';
import type { BetSlipLeg, Lang, PublicUser, SportsBetRecord } from '../types';
import { TeamBadge } from './TeamBadge';

interface BetSlipDrawerProps {
  legs: BetSlipLeg[];
  onRemoveLeg: (matchId: string, market: string) => void;
  onClear: () => void;
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onViewMySlips?: () => void;
  onBetPlaced: (user: PublicUser, bet: SportsBetRecord) => void;
}

const QUICK_STAKES = [25, 50, 100, 250, 500];

export function BetSlipDrawer({
  legs,
  onRemoveLeg,
  onClear,
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onViewMySlips,
  onBetPlaced,
}: BetSlipDrawerProps) {
  const [open, setOpen] = useState(false);
  const [betType, setBetType] = useState<'single' | 'accumulator'>('accumulator');
  const [stake, setStake] = useState('50');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (legs.length === 0) return null;

  const effectiveType = legs.length > 1 ? betType : 'single';
  const activeLegs = effectiveType === 'accumulator' ? legs : [legs[0]];
  const totalOdds =
    effectiveType === 'accumulator'
      ? Math.round(activeLegs.reduce((acc, l) => acc * l.odds, 1) * 100) / 100
      : activeLegs[0].odds;
  const stakeNum = Math.max(0, Number(stake) || 0);
  const potentialReturn = stakeNum * totalOdds;

  async function placeBet() {
    if (!user) {
      onNeedAuth();
      return;
    }
    setFeedback(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ bet: SportsBetRecord; user: PublicUser }>('/api/sports/bets', {
        method: 'POST',
        body: JSON.stringify({
          betType: effectiveType,
          stakeEgp: stakeNum,
          legs: activeLegs,
        }),
      });
      onBetPlaced(res.user, res.bet);
      setFeedback({
        kind: 'ok',
        text:
          lang === 'ar'
            ? `تم تسجيل الرهان (#${res.bet.id.slice(0, 6).toUpperCase()}) · ربح محتمل ${formatEgp(res.bet.potentialPayoutEgp)} ج.م`
            : `Slip placed (#${res.bet.id.slice(0, 6).toUpperCase()}) · Potential return ${formatEgp(res.bet.potentialPayoutEgp)} EGP`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to place bet.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Compact floating trigger above bottom navigation bar */}
      {!open && (
        <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-md lg:left-auto lg:translate-x-0 lg:right-6 lg:bottom-6 lg:w-80 animate-pb-fade-up">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="w-full h-12 px-4 rounded-xl pb-plus-aura border border-emerald-300/40 flex items-center justify-between text-[#052218] font-semibold text-sm active:scale-[0.98] transition-transform cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            <div className="flex items-center gap-2.5">
              <Receipt className="w-4 h-4" />
              <span>{t(lang, 'betSlip')}</span>
              <span className="font-mono-num text-xs bg-[#052218]/20 px-2 py-0.5 rounded-md">
                {legs.length}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono-num">
              <span>{totalOdds.toFixed(2)}x</span>
              <ChevronUp className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Expanded Bottom Sheet / Side Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end lg:items-center lg:justify-end bg-black/75 backdrop-blur-md animate-pb-backdrop">
          <div className="w-full max-w-md lg:h-full lg:rounded-none rounded-t-3xl pb-glass-panel border-t lg:border-t-0 lg:border-s border-[#2B3C4D] flex flex-col max-h-[85vh] lg:max-h-full animate-pb-modal-pop shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#2B3C4D]">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  {t(lang, 'betSlip')} ({legs.length})
                </h3>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => { onClear(); setOpen(false); }}
                  aria-label="Clear slip"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (feedback?.kind === 'ok') {
                      onClear();
                      setFeedback(null);
                    }
                    setOpen(false);
                  }}
                  aria-label="Close"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {legs.length > 1 && (
              <div className="px-5 pt-3.5">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0F1923]">
                  <button
                    type="button"
                    onClick={() => setBetType('single')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      effectiveType === 'single' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t(lang, 'single')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBetType('accumulator')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      effectiveType === 'accumulator' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t(lang, 'accumulator')}
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {legs.map((leg, idx) => {
                const inactiveSingle = effectiveType === 'single' && idx > 0;
                return (
                  <div
                    key={`${leg.matchId}-${leg.market}`}
                    className={`rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5 flex items-start justify-between gap-3 ${
                      inactiveSingle ? 'opacity-45' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400">
                        {leg.league} · {leg.market}
                        {leg.kickoff ? ` · ${leg.kickoff}` : ''}
                      </div>
                      <div className="text-sm font-semibold text-white truncate mt-0.5">
                        {leg.selection}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate mt-0.5">
                        {(() => {
                          const parts = leg.matchLabel.split(/\s+vs\s+/i);
                          if (parts.length < 2) return null;
                          return (
                            <span className="inline-flex items-center -space-x-1 shrink-0">
                              <TeamBadge name={parts[0].trim()} size="xs" />
                              <TeamBadge name={parts[1].trim()} size="xs" />
                            </span>
                          );
                        })()}
                        <span className="truncate">{leg.matchLabel}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-sm font-bold text-emerald-400">
                        {leg.odds.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveLeg(leg.matchId, leg.market)}
                        aria-label="Remove selection"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400 hover:bg-[#1E2B37] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-5 border-t border-[#2B3C4D] bg-[#131d27]/95 space-y-3.5 pb-safe">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{t(lang, 'stake')}</span>
                  {user && (
                    <div className="flex items-center gap-1.5">
                      <span className={`font-mono-num ${stakeNum > user.balanceEgp ? 'text-amber-300 font-bold' : 'text-slate-400'}`}>
                        {t(lang, 'balance')}: {formatEgp(user.balanceEgp)} {t(lang, 'egp')}
                      </span>
                      {onOpenDeposit && (
                        <button
                          type="button"
                          onClick={() => { setOpen(false); onOpenDeposit(); }}
                          title={lang === 'ar' ? 'إيداع فوري' : 'Quick Deposit'}
                          className="w-6 h-6 rounded-md bg-emerald-500 text-[#052218] flex items-center justify-center pb-plus-aura cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min={10}
                  step="5"
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-semibold text-white focus:outline-none focus:border-emerald-400 transition-colors"
                />
                <div className="flex gap-1.5 mt-2">
                  {QUICK_STAKES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setStake(String(q))}
                      className={`flex-1 h-8 rounded-lg border text-xs font-mono-num cursor-pointer transition-colors ${
                        stakeNum === q
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                          : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:text-white hover:border-emerald-500/50'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                {user && stakeNum > user.balanceEgp && onOpenDeposit && (
                  <button
                    type="button"
                    onClick={() => { setOpen(false); onOpenDeposit(); }}
                    className="w-full h-9 mt-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {lang === 'ar' ? 'رصيدك غير كافٍ — أودع الآن' : 'Low balance — Tap + to deposit via Vodafone Cash'}
                    </span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-slate-300">
                  <span>{t(lang, 'totalOdds')}</span>
                  <span className="font-mono-num font-bold text-white">{totalOdds.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">{t(lang, 'potentialReturn')}</span>
                  <span className="font-mono-num text-lg font-bold text-emerald-400">
                    {formatEgp(potentialReturn)} {t(lang, 'egp')}
                  </span>
                </div>
              </div>

              {feedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium space-y-2 ${
                    feedback.kind === 'ok'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border border-red-500/30'
                  }`}
                >
                  <div>{feedback.text}</div>
                  {feedback.kind === 'ok' && onViewMySlips && (
                    <button
                      type="button"
                      onClick={() => {
                        onClear();
                        setFeedback(null);
                        setOpen(false);
                        onViewMySlips();
                      }}
                      className="w-full h-9 rounded-lg bg-emerald-500 text-[#052218] font-bold text-xs cursor-pointer"
                    >
                      {lang === 'ar' ? 'عرض قسائمي الآن' : 'View My Slips'}
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={loading || stakeNum < 10 || feedback?.kind === 'ok'}
                onClick={placeBet}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {loading
                  ? lang === 'ar' ? 'جاري التأكيد...' : 'Placing bet...'
                  : `${t(lang, 'placeBet')} · ${formatEgp(stakeNum)} ${t(lang, 'egp')}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
