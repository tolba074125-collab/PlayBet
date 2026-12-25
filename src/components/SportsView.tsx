import { useState } from 'react';
import { CheckCircle2, Trophy } from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { t } from '../lib/i18n';
import type { BetSlipLeg, Lang, PublicUser, SportMatch, SportsBetRecord } from '../types';

interface SportsViewProps {
  matches: SportMatch[];
  slipLegs: BetSlipLeg[];
  onToggleLeg: (leg: BetSlipLeg) => void;
  myBets: SportsBetRecord[];
  lang: Lang;
  user: PublicUser | null;
  onSettled: (user: PublicUser, bet: SportsBetRecord) => void;
}

const LEAGUES = [
  'All',
  'Egyptian Premier League',
  'Premier League',
  'La Liga',
  'Champions League',
] as const;

export function SportsView({
  matches,
  slipLegs,
  onToggleLeg,
  myBets,
  lang,
  user,
  onSettled,
}: SportsViewProps) {
  const [leagueFilter, setLeagueFilter] = useState<(typeof LEAGUES)[number]>('All');
  const [modeFilter, setModeFilter] = useState<'all' | 'live' | 'upcoming' | 'bets'>('all');
  const [settlingId, setSettlingId] = useState<string | null>(null);

  const filteredMatches = matches.filter((m) => {
    if (leagueFilter !== 'All' && m.league !== leagueFilter) return false;
    if (modeFilter === 'live' && !m.isLive) return false;
    if (modeFilter === 'upcoming' && m.isLive) return false;
    return true;
  });

  function isSelected(matchId: string, market: BetSlipLeg['market'], selection: string): boolean {
    return slipLegs.some(
      (l) => l.matchId === matchId && l.market === market && l.selection === selection
    );
  }

  async function settleBet(betId: string) {
    setSettlingId(betId);
    try {
      const res = await apiRequest<{ bet: SportsBetRecord; user: PublicUser }>(
        `/api/sports/bets/${betId}/settle`,
        { method: 'POST' }
      );
      onSettled(res.user, res.bet);
    } finally {
      setSettlingId(null);
    }
  }

  return (
    <div className="space-y-5 animate-pb-fade-up">
      {/* Compact Sports Hero Header */}
      <div className="relative rounded-2xl overflow-hidden bg-[#1E2B37] border border-[#2B3C4D]">
        <img
          src="/src/assets/images/hero_stadium_banner_1798107792291.jpg"
          alt="Stadium floodlights"
          referrerPolicy="no-referrer"
          className="w-full h-36 sm:h-44 object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1923] via-[#0F1923]/60 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end p-5">
          <div className="text-xs font-medium text-emerald-400">
            {lang === 'ar' ? 'كرة القدم المباشرة والقادمة' : 'Live & Upcoming Football'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
            {lang === 'ar' ? 'مراهنات المباريات' : 'Sportsbook Markets'}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            {lang === 'ar'
              ? 'أسواق الفوز/التعادل · أكثر/أقل من 2.5 هدف · كلا الفريقين يسجل'
              : '1X2 Full Time · Over/Under 2.5 Goals · Both Teams to Score'}
          </p>
        </div>
      </div>

      {/* Mode Segmented Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#16222D] border border-[#2B3C4D]">
          {(
            [
              { id: 'all', label: lang === 'ar' ? 'الكل' : 'All' },
              { id: 'live', label: t(lang, 'liveNow') },
              { id: 'upcoming', label: t(lang, 'upcoming') },
              { id: 'bets', label: `${t(lang, 'myBets')}${myBets.length ? ` (${myBets.length})` : ''}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                modeFilter === tab.id ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {modeFilter !== 'bets' && (
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1">
            {LEAGUES.map((lg) => (
              <button
                key={lg}
                type="button"
                onClick={() => setLeagueFilter(lg)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  leagueFilter === lg
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#16222D] border-[#2B3C4D] text-slate-400 hover:text-white'
                }`}
              >
                {lg === 'All' ? t(lang, 'allLeagues') : lg}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* My Placed Bets View */}
      {modeFilter === 'bets' ? (
        <div className="space-y-3">
          {!user ? (
            <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-8 text-center text-sm text-slate-300">
              {lang === 'ar' ? 'سجل الدخول لعرض رهاناتك الرياضية.' : 'Sign in to view your placed sports bets.'}
            </div>
          ) : myBets.length === 0 ? (
            <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-8 text-center space-y-2">
              <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'لا توجد رهانات حتى الآن' : 'No sports bets placed yet'}
              </div>
              <p className="text-xs text-slate-400">{t(lang, 'emptySlip')}</p>
            </div>
          ) : (
            myBets.map((bet) => (
              <div
                key={bet.id}
                className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-mono-num">
                    {bet.betType.toUpperCase()} · {bet.legs.length} {bet.legs.length === 1 ? 'leg' : 'legs'} · {new Date(bet.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span
                    className={`font-semibold ${
                      bet.status === 'Won'
                        ? 'text-emerald-400'
                        : bet.status === 'Lost'
                        ? 'text-red-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {bet.status}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {bet.legs.map((leg, i) => (
                    <div key={`${bet.id}-${i}`} className="flex items-center justify-between text-xs bg-[#0F1923] rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <span className="text-white font-medium">{leg.selection}</span>
                        <span className="text-slate-500 mx-1.5">·</span>
                        <span className="text-slate-400">{leg.matchLabel} ({leg.market})</span>
                      </div>
                      <span className="font-mono-num font-semibold text-emerald-400 ms-2">{leg.odds.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="text-slate-300 font-mono-num">
                    Stake: {formatEgp(bet.stakeEgp)} {t(lang, 'egp')} · Odds: {bet.totalOdds.toFixed(2)}x · Return:{' '}
                    <span className="text-emerald-400 font-semibold">
                      {formatEgp(bet.status === 'Won' ? bet.payoutEgp : bet.potentialPayoutEgp)} {t(lang, 'egp')}
                    </span>
                  </div>
                  {bet.status === 'Open' && (
                    <button
                      type="button"
                      disabled={settlingId === bet.id}
                      onClick={() => settleBet(bet.id)}
                      className="h-9 px-3.5 rounded-lg bg-[#0F1923] border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/15 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {settlingId === bet.id
                        ? 'Settling...'
                        : lang === 'ar' ? 'تسوية النتيجة' : 'Settle Match'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* High-Density Sportsbook Cards Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filteredMatches.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3.5 hover:border-[#394f65] transition-colors"
            >
              {/* Match Header */}
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="truncate">{lang === 'ar' ? m.leagueAr : m.league}</span>
                <span className={`font-mono-num whitespace-nowrap shrink-0 ${m.isLive ? 'text-emerald-400 font-semibold' : ''}`}>
                  {m.isLive ? `${m.minute}' · LIVE` : m.kickoff}
                </span>
              </div>

              {/* Teams & Score */}
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-6 rounded bg-[#0F1923] border border-[#2B3C4D] flex items-center justify-center font-mono-num text-[10px] font-semibold text-slate-300 shrink-0">
                      {m.homeShort}
                    </span>
                    <span className="font-semibold text-sm text-white truncate">{m.homeTeam}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-6 rounded bg-[#0F1923] border border-[#2B3C4D] flex items-center justify-center font-mono-num text-[10px] font-semibold text-slate-300 shrink-0">
                      {m.awayShort}
                    </span>
                    <span className="font-semibold text-sm text-white truncate">{m.awayTeam}</span>
                  </div>
                </div>
                {m.isLive && (
                  <div className="flex flex-col items-end font-mono-num text-base font-bold text-white space-y-0.5 shrink-0">
                    <span>{m.homeScore}</span>
                    <span>{m.awayScore}</span>
                  </div>
                )}
              </div>

              {/* 1X2 Market */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { sel: 'Home', label: '1', odds: m.odds.home },
                    { sel: 'Draw', label: 'X', odds: m.odds.draw },
                    { sel: 'Away', label: '2', odds: m.odds.away },
                  ] as const
                ).map((item) => {
                  const active = isSelected(m.id, '1X2', item.sel);
                  return (
                    <button
                      key={item.sel}
                      type="button"
                      onClick={() =>
                        onToggleLeg({
                          matchId: m.id,
                          matchLabel: `${m.homeTeam} vs ${m.awayTeam}`,
                          league: m.league,
                          market: '1X2',
                          selection: item.sel,
                          odds: item.odds,
                        })
                      }
                      className={`min-h-[44px] rounded-xl px-3 flex items-center justify-between text-xs border transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-400 text-[#052218] font-bold'
                          : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:border-emerald-500/50'
                      }`}
                      style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                    >
                      <span className={active ? 'text-[#052218]/80' : 'text-slate-400'}>{item.label}</span>
                      <span className="font-mono-num font-bold">{item.odds.toFixed(2)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Secondary Markets: O/U 2.5 & BTTS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                {(
                  [
                    { market: 'O/U 2.5' as const, sel: 'Over 2.5', short: 'O 2.5', odds: m.odds.over25 },
                    { market: 'O/U 2.5' as const, sel: 'Under 2.5', short: 'U 2.5', odds: m.odds.under25 },
                    { market: 'BTTS' as const, sel: 'Yes', short: 'BTTS Y', odds: m.odds.bttsYes },
                    { market: 'BTTS' as const, sel: 'No', short: 'BTTS N', odds: m.odds.bttsNo },
                  ]
                ).map((item) => {
                  const active = isSelected(m.id, item.market, item.sel);
                  return (
                    <button
                      key={`${item.market}-${item.sel}`}
                      type="button"
                      onClick={() =>
                        onToggleLeg({
                          matchId: m.id,
                          matchLabel: `${m.homeTeam} vs ${m.awayTeam}`,
                          league: m.league,
                          market: item.market,
                          selection: item.sel,
                          odds: item.odds,
                        })
                      }
                      className={`min-h-[36px] rounded-lg px-2.5 flex items-center justify-between text-[11px] border transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-400 text-[#052218] font-bold'
                          : 'bg-[#16222D] border-[#2B3C4D] text-slate-300 hover:border-emerald-500/40'
                      }`}
                      style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                    >
                      <span className={active ? 'text-[#052218]/80' : 'text-slate-400'}>{item.short}</span>
                      <span className="font-mono-num font-semibold">{item.odds.toFixed(2)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
