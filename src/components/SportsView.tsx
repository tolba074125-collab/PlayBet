import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Receipt,
  RefreshCw,
  Search,
  Trophy,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { formatCountdownShort, formatDateHeading } from '../lib/sportsFeed';
import { t } from '../lib/i18n';
import type {
  BetMarket,
  BetSlipLeg,
  Lang,
  PublicUser,
  SportLeague,
  SportMatch,
  SportsBetRecord,
} from '../types';
import { TeamBadge } from './TeamBadge';

interface SportsViewProps {
  matches: SportMatch[];
  matchesLoading?: boolean;
  matchesSource?: 'live' | 'fallback';
  matchesFetchedAt?: string | null;
  onRefreshMatches?: () => void;
  slipLegs: BetSlipLeg[];
  onToggleLeg: (leg: BetSlipLeg) => void;
  myBets: SportsBetRecord[];
  lang: Lang;
  user: PublicUser | null;
  initialView?: 'matches' | 'slips';
  onViewChange?: (view: 'matches' | 'slips') => void;
  onSettled: (user: PublicUser, bet: SportsBetRecord) => void;
  onNeedAuth?: () => void;
}

const LEAGUE_TABS: ReadonlyArray<'All' | SportLeague> = [
  'All',
  'Premier League',
  'La Liga',
  'Serie A',
  'Bundesliga',
  'Ligue 1',
];

const LEAGUE_AR: Record<SportLeague, string> = {
  'Premier League': 'الدوري الإنجليزي',
  'La Liga': 'الدوري الإسباني',
  'Serie A': 'الدوري الإيطالي',
  Bundesliga: 'الدوري الألماني',
  'Ligue 1': 'الدوري الفرنسي',
};

function MatchBadges({ label }: { label: string }) {
  const parts = label.split(/\s+vs\s+/i);
  if (parts.length < 2) return null;
  return (
    <span className="inline-flex items-center -space-x-1 shrink-0 me-1">
      <TeamBadge name={parts[0].trim()} size="xs" />
      <TeamBadge name={parts[1].trim()} size="xs" />
    </span>
  );
}

export function SportsView({
  matches,
  matchesLoading = false,
  matchesSource = 'live',
  matchesFetchedAt,
  onRefreshMatches,
  slipLegs,
  onToggleLeg,
  myBets,
  lang,
  user,
  initialView = 'matches',
  onViewChange,
  onSettled,
  onNeedAuth,
}: SportsViewProps) {
  const [view, setView] = useState<'matches' | 'slips'>(initialView);
  const [leagueFilter, setLeagueFilter] = useState<'All' | SportLeague>('All');
  const [dateWindow, setDateWindow] = useState<'48h' | 'week' | 'all'>('48h');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedMatchIds, setExpandedMatchIds] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // My Slips state
  const [slipFilter, setSlipFilter] = useState<'all' | 'open' | 'settled'>('all');
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkNotice, setCheckNotice] = useState<{
    id: string;
    kind: 'info' | 'win' | 'loss' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  function switchView(next: 'matches' | 'slips') {
    setView(next);
    onViewChange?.(next);
  }

  function toggleExpanded(matchId: string) {
    setExpandedMatchIds((prev) => ({ ...prev, [matchId]: !prev[matchId] }));
  }

  function isSelected(matchId: string, market: BetMarket, selection: string): boolean {
    return slipLegs.some(
      (l) => l.matchId === matchId && l.market === market && l.selection === selection
    );
  }

  function pick(m: SportMatch, market: BetMarket, selection: string, odds: number) {
    onToggleLeg({
      matchId: m.id,
      matchLabel: `${m.homeTeam} vs ${m.awayTeam}`,
      league: m.league,
      leagueFile: m.leagueFile,
      market,
      selection,
      odds,
      kickoff: m.kickoff,
      kickoffIso: m.kickoffIso,
    });
  }

  const baseLeagueMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return matches
      .filter((m) => {
        if (leagueFilter !== 'All' && m.league !== leagueFilter) return false;
        if (q) {
          const hay = `${m.homeTeam} ${m.awayTeam} ${m.homeShort} ${m.awayShort} ${m.league} ${m.round || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.kickoffIso || 0).getTime();
        const tb = new Date(b.kickoffIso || 0).getTime();
        return ta - tb;
      });
  }, [matches, leagueFilter, searchQuery]);

  const { filteredMatches, windowFallbackApplied } = useMemo(() => {
    if (dateWindow === 'all') {
      return { filteredMatches: baseLeagueMatches, windowFallbackApplied: false };
    }
    const maxDiff = dateWindow === '48h' ? 48 * 3600_000 : 7 * 86_400_000;
    const within = baseLeagueMatches.filter((m) => {
      if (!m.kickoffIso) return true;
      return new Date(m.kickoffIso).getTime() - nowMs <= maxDiff;
    });
    if (within.length > 0) {
      return { filteredMatches: within, windowFallbackApplied: false };
    }
    // If the selected league has no match in the next 48h (e.g. winter break), show its soonest upcoming matchday automatically
    return { filteredMatches: baseLeagueMatches.slice(0, 12), windowFallbackApplied: baseLeagueMatches.length > 0 };
  }, [baseLeagueMatches, dateWindow, nowMs]);

  const closestSpotlight = useMemo(() => baseLeagueMatches.slice(0, 3), [baseLeagueMatches]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, SportMatch[]>();
    for (const m of filteredMatches) {
      const key = m.dateKey || (m.kickoffIso ? m.kickoffIso.slice(0, 10) : 'upcoming');
      const existing = map.get(key);
      if (existing) existing.push(m);
      else map.set(key, [m]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredMatches]);

  const filteredBets = useMemo(() => {
    if (slipFilter === 'open') return myBets.filter((b) => b.status === 'Open');
    if (slipFilter === 'settled') return myBets.filter((b) => b.status !== 'Open');
    return myBets;
  }, [myBets, slipFilter]);

  const openBetsCount = myBets.filter((b) => b.status === 'Open').length;

  async function checkSlipResult(betId: string) {
    setCheckingId(betId);
    setCheckNotice(null);
    try {
      const res = await apiRequest<{ bet: SportsBetRecord; user: PublicUser }>(
        `/api/sports/bets/${betId}/settle`,
        { method: 'POST' }
      );
      onSettled(res.user, res.bet);
      setCheckNotice({
        id: betId,
        kind: res.bet.status === 'Won' ? 'win' : 'loss',
        text:
          res.bet.status === 'Won'
            ? lang === 'ar'
              ? `مبروك! ربحت القسيمة وتم إضافة ${formatEgp(res.bet.payoutEgp)} ج.م`
              : `Slip won! ${formatEgp(res.bet.payoutEgp)} EGP credited to your balance.`
            : lang === 'ar'
              ? 'انتهت المباريات ولم تحقق القسيمة شرط الفوز.'
              : 'All matches finished — slip settled as Lost.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check match result.';
      setCheckNotice({
        id: betId,
        kind: /not posted yet|waiting/i.test(msg) ? 'info' : 'err',
        text: msg,
      });
    } finally {
      setCheckingId(null);
    }
  }

  const fetchedLabel = matchesFetchedAt
    ? new Date(matchesFetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="space-y-4 animate-pb-fade-up">
      {/* Compact Pro Sportsbook Header (no image banner) */}
      <div className="rounded-2xl pb-glass-panel px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-emerald-400 shrink-0" />
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {t(lang, 'preMatch')}
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
              {matches.length} {lang === 'ar' ? 'مباراة قادمة' : 'fixtures'}
              {fetchedLabel ? ` · ${lang === 'ar' ? 'محدث' : 'Synced'} ${fetchedLabel}` : ''}
              {' · '}
              {matchesSource === 'live'
                ? lang === 'ar'
                  ? 'جدول حقيقي 2026-27'
                  : 'Real 2026-27 Schedule'
                : lang === 'ar'
                  ? 'وضع الاحتياط'
                  : 'Cached Schedule'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onRefreshMatches && (
              <button
                type="button"
                onClick={onRefreshMatches}
                disabled={matchesLoading}
                className="h-10 px-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] hover:border-emerald-500/50 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${matchesLoading ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
              <button
                type="button"
                onClick={() => switchView('matches')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'matches' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang === 'ar' ? 'المباريات' : 'Matches'}
              </button>
              <button
                type="button"
                onClick={() => switchView('slips')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  view === 'slips' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>
                  {t(lang, 'mySlips')}
                  {myBets.length > 0 ? ` (${openBetsCount || myBets.length})` : ''}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Filters Row (Matches view only) */}
        {view === 'matches' && (
          <div className="flex flex-col gap-2.5 pt-2 border-t border-[#2B3C4D]/70">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'ar' ? 'ابحث باسم الفريق أو البطولة...' : 'Search team, league, or matchday...'
                  }
                  className="w-full h-10 ps-9 pe-3 rounded-xl bg-[#0F1923] border border-[#2B3C4D] text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 transition-colors"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D] self-start sm:self-auto shrink-0">
                {(
                  [
                    { id: '48h', en: 'Closest (48h)', ar: 'الأقرب (48س)' },
                    { id: 'week', en: '7 Days', ar: '7 أيام' },
                    { id: 'all', en: 'All Upcoming', ar: 'كل القادم' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDateWindow(d.id)}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      dateWindow === d.id ? 'bg-[#1E2B37] text-emerald-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? d.ar : d.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {LEAGUE_TABS.map((lg) => (
                <button
                  key={lg}
                  type="button"
                  onClick={() => setLeagueFilter(lg)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    leagueFilter === lg
                      ? 'bg-emerald-500/15 border-emerald-400/55 text-emerald-300 font-semibold'
                      : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400 hover:text-white'
                  }`}
                >
                  {lg === 'All' ? t(lang, 'allLeagues') : lang === 'ar' ? LEAGUE_AR[lg] : lg}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* My Slips View */}
      {view === 'slips' ? (
        <div className="space-y-3">
          {!user ? (
            <div className="rounded-2xl pb-glass-panel p-8 text-center space-y-3">
              <Receipt className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'سجل الدخول لمراجعة قسائمك' : 'Sign in to check your placed slips'}
              </div>
              <p className="text-xs text-slate-400">
                {lang === 'ar'
                  ? 'جميع رهاناتك الرياضية محفوظة في حسابك وتظهر فور عودتك.'
                  : 'Every placed ticket is saved to your account and synced across devices.'}
              </p>
              {onNeedAuth && (
                <button
                  type="button"
                  onClick={onNeedAuth}
                  className="h-10 px-5 rounded-xl text-xs font-bold text-[#052218] cursor-pointer"
                  style={{ backgroundColor: 'var(--pb-accent)' }}
                >
                  {t(lang, 'signIn')}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
                  {(
                    [
                      { id: 'all', en: `All (${myBets.length})`, ar: `الكل (${myBets.length})` },
                      { id: 'open', en: `Open (${openBetsCount})`, ar: `مفتوحة (${openBetsCount})` },
                      {
                        id: 'settled',
                        en: `Settled (${myBets.length - openBetsCount})`,
                        ar: `منتهية (${myBets.length - openBetsCount})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSlipFilter(tab.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        slipFilter === tab.id ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? tab.ar : tab.en}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'تتم التسوية بناءً على النتيجة النهائية الحقيقية فقط'
                    : 'Settlement verifies official full-time scores'}
                </div>
              </div>

              {filteredBets.length === 0 ? (
                <div className="rounded-2xl pb-glass-panel p-8 text-center space-y-2">
                  <CalendarClock className="w-8 h-8 text-slate-500 mx-auto" />
                  <div className="text-sm font-semibold text-white">
                    {lang === 'ar' ? 'لا توجد قسائم في هذا التصنيف' : 'No slips in this view yet'}
                  </div>
                  <p className="text-xs text-slate-400">{t(lang, 'emptySlip')}</p>
                </div>
              ) : (
                filteredBets.map((bet) => {
                  const notice = checkNotice?.id === bet.id ? checkNotice : null;
                  const placedDate = new Date(bet.createdAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div key={bet.id} className="rounded-2xl pb-glass-panel p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-mono-num text-slate-400">
                          #{bet.id.slice(0, 8).toUpperCase()} · {bet.betType.toUpperCase()} ·{' '}
                          {bet.legs.length} {bet.legs.length === 1 ? 'leg' : 'legs'} · {placedDate}
                        </div>
                        <span
                          className={`font-semibold inline-flex items-center gap-1 ${
                            bet.status === 'Won'
                              ? 'text-emerald-400'
                              : bet.status === 'Lost'
                                ? 'text-red-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {bet.status === 'Won' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : bet.status === 'Lost' ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {bet.status === 'Open'
                            ? lang === 'ar'
                              ? 'مفتوحة · قبل المباراة'
                              : 'Open · Pre-Match'
                            : bet.status}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {bet.legs.map((leg, i) => (
                          <div
                            key={`${bet.id}-${i}`}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#0F1923] border border-[#2B3C4D]/70 rounded-xl px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-white font-bold">{leg.selection}</span>
                                <span className="text-slate-500">·</span>
                                <span className="text-emerald-300/90 font-medium">{leg.market}</span>
                                {leg.realScore && (
                                  <span className="font-mono-num text-[11px] font-bold text-slate-200">
                                    · FT {leg.realScore}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-slate-400 truncate">
                                <MatchBadges label={leg.matchLabel} />
                                <span className="truncate">
                                  {leg.matchLabel}
                                  {leg.league ? ` · ${leg.league}` : ''}
                                  {leg.kickoff ? ` · ${leg.kickoff}` : ''}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {leg.legResult === 'won' && (
                                <span className="text-[11px] font-bold text-emerald-400">WIN</span>
                              )}
                              {leg.legResult === 'lost' && (
                                <span className="text-[11px] font-bold text-red-400">LOSS</span>
                              )}
                              <span className="font-mono-num font-bold text-sm text-emerald-400">
                                {leg.odds.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {notice && (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                            notice.kind === 'win'
                              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                              : notice.kind === 'loss'
                                ? 'bg-red-500/12 border-red-500/35 text-red-300'
                                : notice.kind === 'info'
                                  ? 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                                  : 'bg-red-500/12 border-red-500/35 text-red-300'
                          }`}
                        >
                          {notice.text}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="text-slate-300 font-mono-num">
                          {lang === 'ar' ? 'الرهان' : 'Stake'}:{' '}
                          <span className="text-white font-semibold">
                            {formatEgp(bet.stakeEgp)} {t(lang, 'egp')}
                          </span>
                          {' · '}
                          {lang === 'ar' ? 'الاحتمال' : 'Odds'}:{' '}
                          <span className="text-white font-semibold">{bet.totalOdds.toFixed(2)}x</span>
                          {' · '}
                          {lang === 'ar' ? 'الربح' : 'Return'}:{' '}
                          <span className="text-emerald-400 font-bold">
                            {formatEgp(bet.status === 'Won' ? bet.payoutEgp : bet.potentialPayoutEgp)}{' '}
                            {t(lang, 'egp')}
                          </span>
                        </div>

                        {bet.status === 'Open' && (
                          <button
                            type="button"
                            disabled={checkingId === bet.id}
                            onClick={() => void checkSlipResult(bet.id)}
                            className="h-9 px-3.5 rounded-xl bg-[#0F1923] border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/15 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${checkingId === bet.id ? 'animate-spin' : ''}`}
                            />
                            {checkingId === bet.id
                              ? lang === 'ar'
                                ? 'جاري الفحص...'
                                : 'Checking FT...'
                              : t(lang, 'checkResult')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      ) : matchesLoading && matches.length === 0 ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl bg-[#16222D]/80 border border-[#2B3C4D]/60 animate-pulse"
            />
          ))}
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl pb-glass-panel p-8 text-center space-y-2">
          <Search className="w-7 h-7 text-slate-500 mx-auto" />
          <div className="text-sm font-semibold text-white">
            {lang === 'ar' ? 'لا توجد مباريات مطابقة للبحث' : 'No upcoming fixtures match your filter'}
          </div>
          <p className="text-xs text-slate-400">
            {lang === 'ar'
              ? 'جرّب اختيار جميع البطولات أو مسح البحث.'
              : 'Try switching to All Leagues or clearing your search.'}
          </p>
        </div>
      ) : (
        /* Date-grouped Pre-Match Sportsbook Table / Cards */
        <div className="space-y-5">
          {/* Closest Kickoffs Spotlight */}
          {closestSpotlight.length > 0 && !searchQuery.trim() && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{lang === 'ar' ? 'أقرب المباريات انطلاقاً' : 'Next Up · Closest Kickoffs'}</span>
                </div>
                {windowFallbackApplied && (
                  <span className="text-[11px] text-amber-300/90">
                    {lang === 'ar' ? 'أقرب جولة متاحة لهذه البطولة' : 'Showing nearest available matchday'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {closestSpotlight.map((m) => {
                  const cd = formatCountdownShort(m.kickoffIso, m.hasExactTime, nowMs, lang);
                  const invTotal = 1 / m.odds.home + 1 / m.odds.draw + 1 / m.odds.away || 1;
                  const pHome = Math.round(((1 / m.odds.home) / invTotal) * 100);
                  const pDraw = Math.round(((1 / m.odds.draw) / invTotal) * 100);
                  const pAway = Math.max(0, 100 - pHome - pDraw);

                  return (
                    <div
                      key={`spot-${m.id}`}
                      className="rounded-2xl pb-glass-panel hover:border-emerald-500/45 transition-colors p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 truncate">
                          {lang === 'ar' ? m.leagueAr : m.league}
                          {m.round ? ` · ${m.round}` : ''}
                        </span>
                        <span className={`font-mono-num font-bold whitespace-nowrap shrink-0 ${cd.urgent ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {cd.text}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamBadge name={m.homeTeam} short={m.homeShort} color={m.homeColor} size="sm" />
                            <span className="font-semibold text-xs text-white truncate">{m.homeTeam}</span>
                          </div>
                          <span className="font-mono-num text-[11px] text-slate-400">{pHome}%</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamBadge name={m.awayTeam} short={m.awayShort} color={m.awayColor} size="sm" />
                            <span className="font-semibold text-xs text-white truncate">{m.awayTeam}</span>
                          </div>
                          <span className="font-mono-num text-[11px] text-slate-400">{pAway}%</span>
                        </div>
                      </div>

                      {/* Win probability distribution bar */}
                      <div className="h-1 rounded-full overflow-hidden flex bg-white/[0.06]">
                        <div className="bg-emerald-400/80" style={{ width: `${pHome}%` }} />
                        <div className="bg-slate-400/50" style={{ width: `${pDraw}%` }} />
                        <div className="bg-sky-400/80" style={{ width: `${pAway}%` }} />
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { sel: 'Home', label: '1', odds: m.odds.home },
                            { sel: 'Draw', label: 'X', odds: m.odds.draw },
                            { sel: 'Away', label: '2', odds: m.odds.away },
                          ] as const
                        ).map((opt) => {
                          const active = isSelected(m.id, '1X2', opt.sel);
                          return (
                            <button
                              key={opt.sel}
                              type="button"
                              onClick={() => pick(m, '1X2', opt.sel, opt.odds)}
                              className={`h-10 rounded-xl px-2 flex items-center justify-between text-xs border transition-all cursor-pointer active:scale-95 ${
                                active
                                  ? 'border-emerald-300 text-[#052218] font-bold shadow-[0_0_14px_rgba(16,185,129,0.28)]'
                                  : 'bg-[#0F1923] border-[#2B3C4D] text-slate-200 hover:border-emerald-500/50'
                              }`}
                              style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                            >
                              <span className={`text-[10px] ${active ? 'text-[#052218]/80' : 'text-slate-400'}`}>{opt.label}</span>
                              <span className="font-mono-num font-bold">{opt.odds.toFixed(2)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {groupedByDate.map(([dateKey, dayMatches]) => (
            <section key={dateKey} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-emerald-400" />
                  <span>{formatDateHeading(dateKey, lang)}</span>
                </h2>
                <div className="hidden lg:grid lg:grid-cols-12 w-[56%] text-[10px] font-bold uppercase tracking-wider text-slate-500 text-center pe-11">
                  <span className="col-span-7 grid grid-cols-3 gap-1.5">
                    <span>1</span>
                    <span>X</span>
                    <span>2</span>
                  </span>
                  <span className="col-span-5 grid grid-cols-2 gap-1.5">
                    <span>O 2.5</span>
                    <span>U 2.5</span>
                  </span>
                </div>
                <span className="lg:hidden text-[11px] text-slate-400 font-mono-num">
                  {dayMatches.length} {dayMatches.length === 1 ? 'match' : 'matches'}
                </span>
              </div>

              <div className="space-y-2">
                {dayMatches.map((m) => {
                  const expanded = Boolean(expandedMatchIds[m.id]);
                  const timeLabel = m.hasExactTime && m.kickoffIso
                    ? new Date(m.kickoffIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'TBD';
                  const cd = formatCountdownShort(m.kickoffIso, m.hasExactTime, nowMs, lang);

                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl pb-glass-panel hover:border-emerald-500/40 transition-colors p-3.5 sm:p-4 space-y-3"
                    >
                      {/* Top Meta Row */}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="truncate">
                          {lang === 'ar' ? m.leagueAr : m.league}
                          {m.round ? ` · ${m.round}` : ''}
                        </span>
                        <span className={`font-mono-num font-semibold whitespace-nowrap shrink-0 ${cd.urgent ? 'text-emerald-300' : 'text-slate-300'}`}>
                          {timeLabel} · {cd.text}
                        </span>
                      </div>

                      {/* Teams + Desktop Market Grid */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                        {/* Matchup Column */}
                        <div className="lg:col-span-5 space-y-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamBadge
                              name={m.homeTeam}
                              short={m.homeShort}
                              color={m.homeColor}
                              size="md"
                            />
                            <span className="font-semibold text-sm text-white truncate">
                              {m.homeTeam}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamBadge
                              name={m.awayTeam}
                              short={m.awayShort}
                              color={m.awayColor}
                              size="md"
                            />
                            <span className="font-semibold text-sm text-white truncate">
                              {m.awayTeam}
                            </span>
                          </div>
                        </div>

                        {/* 1X2 Primary Odds */}
                        <div className="lg:col-span-4 grid grid-cols-3 gap-1.5">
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
                                onClick={() => pick(m, '1X2', item.sel, item.odds)}
                                className={`min-h-[44px] rounded-xl px-2.5 flex flex-col sm:flex-row items-center justify-center sm:justify-between text-xs border transition-all active:scale-95 cursor-pointer ${
                                  active
                                    ? 'border-emerald-300 text-[#052218] font-bold shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                                    : 'bg-[#0F1923] border-[#2B3C4D] text-slate-200 hover:border-emerald-500/50'
                                }`}
                                style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                              >
                                <span
                                  className={`text-[10px] sm:text-[11px] ${
                                    active ? 'text-[#052218]/80' : 'text-slate-400'
                                  }`}
                                >
                                  {item.label}
                                </span>
                                <span className="font-mono-num font-bold">
                                  {item.odds.toFixed(2)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Secondary O/U 2.5 + Expand Button */}
                        <div className="lg:col-span-3 flex items-center gap-1.5">
                          <div className="flex-1 grid grid-cols-2 gap-1.5">
                            {(
                              [
                                { market: 'O/U 2.5' as const, sel: 'Over 2.5', short: 'O2.5', odds: m.odds.over25 },
                                { market: 'O/U 2.5' as const, sel: 'Under 2.5', short: 'U2.5', odds: m.odds.under25 },
                              ]
                            ).map((item) => {
                              const active = isSelected(m.id, item.market, item.sel);
                              return (
                                <button
                                  key={item.sel}
                                  type="button"
                                  onClick={() => pick(m, item.market, item.sel, item.odds)}
                                  className={`min-h-[44px] rounded-xl px-2 flex flex-col items-center justify-center text-[11px] border transition-all active:scale-95 cursor-pointer ${
                                    active
                                      ? 'border-emerald-300 text-[#052218] font-bold shadow-[0_0_14px_rgba(16,185,129,0.25)]'
                                      : 'bg-[#16222D] border-[#2B3C4D] text-slate-300 hover:border-emerald-500/45'
                                  }`}
                                  style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                                >
                                  <span
                                    className={`text-[10px] leading-none ${
                                      active ? 'text-[#052218]/80' : 'text-slate-400'
                                    }`}
                                  >
                                    {item.short}
                                  </span>
                                  <span className="font-mono-num font-bold mt-0.5">
                                    {item.odds.toFixed(2)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleExpanded(m.id)}
                            aria-label="More markets"
                            title={lang === 'ar' ? 'أسواق إضافية' : 'More markets'}
                            className={`min-h-[44px] w-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              expanded
                                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                                : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400 hover:text-white hover:border-emerald-500/40'
                            }`}
                          >
                            {expanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Expandable Pre-Match Markets Drawer */}
                      {expanded && (
                        <div className="pt-3 border-t border-[#2B3C4D]/70 grid grid-cols-1 md:grid-cols-3 gap-3">
                          {/* BTTS */}
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-400">
                              {lang === 'ar' ? 'كلا الفريقين يسجل (BTTS)' : 'Both Teams to Score'}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {[
                                { sel: 'Yes', label: lang === 'ar' ? 'نعم' : 'Yes', odds: m.odds.bttsYes },
                                { sel: 'No', label: lang === 'ar' ? 'لا' : 'No', odds: m.odds.bttsNo },
                              ].map((opt) => {
                                const active = isSelected(m.id, 'BTTS', opt.sel);
                                return (
                                  <button
                                    key={opt.sel}
                                    type="button"
                                    onClick={() => pick(m, 'BTTS', opt.sel, opt.odds)}
                                    className={`h-10 rounded-xl px-3 flex items-center justify-between text-xs border cursor-pointer transition-all ${
                                      active
                                        ? 'border-emerald-300 text-[#052218] font-bold'
                                        : 'bg-[#0F1923] border-[#2B3C4D] text-slate-200 hover:border-emerald-500/45'
                                    }`}
                                    style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                                  >
                                    <span>{opt.label}</span>
                                    <span className="font-mono-num font-bold">{opt.odds.toFixed(2)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Double Chance */}
                          {m.odds.doubleChance && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-semibold text-slate-400">
                                {lang === 'ar' ? 'فرصة مزدوجة' : 'Double Chance'}
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {[
                                  { sel: '1X', odds: m.odds.doubleChance.homeDraw },
                                  { sel: '12', odds: m.odds.doubleChance.homeAway },
                                  { sel: 'X2', odds: m.odds.doubleChance.drawAway },
                                ].map((opt) => {
                                  const active = isSelected(m.id, 'DC', opt.sel);
                                  return (
                                    <button
                                      key={opt.sel}
                                      type="button"
                                      onClick={() => pick(m, 'DC', opt.sel, opt.odds)}
                                      className={`h-10 rounded-xl px-2 flex items-center justify-between text-xs border cursor-pointer transition-all ${
                                        active
                                          ? 'border-emerald-300 text-[#052218] font-bold'
                                          : 'bg-[#0F1923] border-[#2B3C4D] text-slate-200 hover:border-emerald-500/45'
                                      }`}
                                      style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                                    >
                                      <span>{opt.sel}</span>
                                      <span className="font-mono-num font-bold">{opt.odds.toFixed(2)}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Goals Lines 1.5 & 3.5 */}
                          {(m.odds.over15 || m.odds.over35) && (
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-semibold text-slate-400">
                                {lang === 'ar' ? 'أهداف إضافية' : 'Total Goals Lines'}
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-1.5">
                                {([
                                  { market: 'O/U 1.5', sel: 'Over 1.5', short: 'O 1.5', odds: m.odds.over15 },
                                  { market: 'O/U 1.5', sel: 'Under 1.5', short: 'U 1.5', odds: m.odds.under15 },
                                  { market: 'O/U 3.5', sel: 'Over 3.5', short: 'O 3.5', odds: m.odds.over35 },
                                  { market: 'O/U 3.5', sel: 'Under 3.5', short: 'U 3.5', odds: m.odds.under35 },
                                ] as Array<{ market: BetMarket; sel: string; short: string; odds: number | undefined }>)
                                  .filter((x): x is { market: BetMarket; sel: string; short: string; odds: number } => typeof x.odds === 'number')
                                  .map((opt) => {
                                    const active = isSelected(m.id, opt.market, opt.sel);
                                    return (
                                      <button
                                        key={opt.sel}
                                        type="button"
                                        onClick={() => pick(m, opt.market, opt.sel, opt.odds)}
                                        className={`h-9 rounded-lg px-2.5 flex items-center justify-between text-[11px] border cursor-pointer transition-all ${
                                          active
                                            ? 'border-emerald-300 text-[#052218] font-bold'
                                            : 'bg-[#0F1923] border-[#2B3C4D] text-slate-200 hover:border-emerald-500/45'
                                        }`}
                                        style={active ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                                      >
                                        <span>{opt.short}</span>
                                        <span className="font-mono-num font-bold">{opt.odds.toFixed(2)}</span>
                                      </button>
                                    );
                                  })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
