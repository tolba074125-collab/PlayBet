import { useEffect, useState, type FormEvent } from 'react';
import {
  Dices,
  Flame,
  Gamepad2,
  Home,
  Languages,
  LogIn,
  Plus,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, formatEgp, setAuthToken } from './lib/api';
import { GAME_COVERS, HERO_STADIUM_BANNER } from './lib/gameCovers';
import { formatCountdownShort } from './lib/sportsFeed';
import { t } from './lib/i18n';
import type {
  AppConfig,
  BetSlipLeg,
  FairnessLog,
  GameKey,
  Lang,
  NavTab,
  OwnerStats,
  PublicUser,
  SportMatch,
  SportsBetRecord,
  TransactionRecord,
} from './types';
import { AuthModal } from './components/AuthModal';
import { BetSlipDrawer } from './components/BetSlipDrawer';
import { PlaybetLogo } from './components/PlaybetLogo';
import { TeamBadge } from './components/TeamBadge';
import { CasinoView } from './components/CasinoView';
import { DepositModal } from './components/DepositModal';
import { FairnessModal } from './components/FairnessModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { SportsView } from './components/SportsView';

const DEFAULT_CONFIG: AppConfig = {
  brandName: 'Playbet',
  brandTagline: 'Sportsbook & Instant Casino',
  accentColor: '#10B981',
  bgColor: '#0F1923',
  cardColor: '#1E2B37',
  vodafoneCashNumber: '010000000',
  vodafoneCashName: 'Playbet Treasury',
  minDepositEgp: 50,
  minWithdrawEgp: 100,
  promoBanner: {
    enabled: true,
    kicker: 'Pre-Match Football · Vodafone Cash',
    title: 'Real European Fixtures & Instant Originals',
    subtitle:
      'Back upcoming Premier League, La Liga, Serie A, Bundesliga & Ligue 1 pre-match odds or play instant arcade originals.',
    ctaLabel: 'Explore Casino',
    kickerAr: 'مباريات حقيقية قبل الانطلاق · فودافون كاش',
    titleAr: 'مباريات أوروبا الحقيقية وألعاب أصلية فورية',
    subtitleAr:
      'راهن قبل المباراة على الدوري الإنجليزي والإسباني والإيطالي والألماني والفرنسي أو العب ألعاب الكازينو الفورية.',
  },
  games: {
    crash: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
    mines: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
    dice: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
    wheel: { enabled: true, winRate: 40, minBet: 10, maxBet: 10000 },
  },
};

export default function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ownerClaimed, setOwnerClaimed] = useState(true);
  const [lang, setLang] = useState<Lang>('en');
  const [tab, setTab] = useState<NavTab>('home');
  const [activeGame, setActiveGame] = useState<GameKey | null>(null);

  const [matches, setMatches] = useState<SportMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesSource, setMatchesSource] = useState<'live' | 'fallback'>('live');
  const [matchesFetchedAt, setMatchesFetchedAt] = useState<string | null>(null);
  const [sportsView, setSportsView] = useState<'matches' | 'slips'>('matches');
  const [slipLegs, setSlipLegs] = useState<BetSlipLeg[]>([]);
  const [myBets, setMyBets] = useState<SportsBetRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [fairnessHistory, setFairnessHistory] = useState<FairnessLog[]>([]);
  const [pendingWalletCount, setPendingWalletCount] = useState(0);

  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'register' }>({
    open: false,
    mode: 'login',
  });
  const [depositModal, setDepositModal] = useState<{
    open: boolean;
    tab: 'deposit' | 'withdraw' | 'requests';
  }>({
    open: false,
    tab: 'deposit',
  });
  const [ownerSetupOpen, setOwnerSetupOpen] = useState(false);
  const [fairnessModal, setFairnessModal] = useState<{
    open: boolean;
    title: string;
    winRate: number;
    log: FairnessLog | null;
  }>({
    open: false,
    title: 'Playbet Originals',
    winRate: 40,
    log: null,
  });

  // Sync HTML dir/lang + theme CSS vars
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--pb-accent', config.accentColor || '#10B981');
    root.style.setProperty('--pb-bg', config.bgColor || '#0F1923');
    root.style.setProperty('--pb-surface', config.cardColor || '#1E2B37');
  }, [config]);

  async function loadUserData() {
    try {
      const [walletRes, betsRes, fairRes] = await Promise.all([
        apiRequest<{ user: PublicUser; transactions: TransactionRecord[] }>('/api/wallet'),
        apiRequest<{ bets: SportsBetRecord[] }>('/api/sports/bets'),
        apiRequest<{ logs: FairnessLog[] }>('/api/games/fairness'),
      ]);
      setUser(walletRes.user);
      setTransactions(walletRes.transactions);
      setMyBets(betsRes.bets);
      setFairnessHistory(fairRes.logs);
    } catch {
      // ignore partial sync errors
    }
  }

  useEffect(() => {
    if (user?.role !== 'owner') {
      setPendingWalletCount(0);
      return;
    }
    let active = true;
    async function pollOwnerQueue() {
      try {
        const res = await apiRequest<{ stats: OwnerStats }>('/api/owner/overview');
        if (!active) return;
        setPendingWalletCount(
          (res.stats?.pendingDepositsCount || 0) + (res.stats?.pendingWithdrawalsCount || 0)
        );
      } catch {
        // ignore transient poll error
      }
    }
    void pollOwnerQueue();
    const timer = window.setInterval(() => {
      void pollOwnerQueue();
    }, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.id, user?.role]);

  async function refreshMatches(forceRefresh = false) {
    setMatchesLoading(true);
    try {
      const matchesRes = await apiRequest<{
        matches: SportMatch[];
        source?: 'live' | 'fallback';
        fetchedAt?: string;
      }>(`/api/sports/matches${forceRefresh ? '?refresh=1' : ''}`);
      setMatches(matchesRes.matches);
      if (matchesRes.source) setMatchesSource(matchesRes.source);
      if (matchesRes.fetchedAt) setMatchesFetchedAt(matchesRes.fetchedAt);
    } catch {
      // keep existing fixtures on transient network failure
    } finally {
      setMatchesLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function boot() {
      setMatchesLoading(true);
      try {
        const [cfgRes, matchesRes] = await Promise.all([
          apiRequest<{ config: AppConfig; ownerClaimed: boolean }>('/api/config'),
          apiRequest<{
            matches: SportMatch[];
            source?: 'live' | 'fallback';
            fetchedAt?: string;
          }>('/api/sports/matches'),
        ]);
        if (!active) return;
        setConfig(cfgRes.config);
        setOwnerClaimed(cfgRes.ownerClaimed);
        setMatches(matchesRes.matches);
        if (matchesRes.source) setMatchesSource(matchesRes.source);
        if (matchesRes.fetchedAt) setMatchesFetchedAt(matchesRes.fetchedAt);
      } catch {
        // ignore boot config fallback
      } finally {
        if (active) setMatchesLoading(false);
      }

      try {
        const me = await apiRequest<{
          user: PublicUser;
          config: AppConfig;
          ownerClaimed: boolean;
        }>('/api/auth/me');
        if (!active) return;
        setUser(me.user);
        setConfig(me.config);
        setOwnerClaimed(me.ownerClaimed);
        if (me.user.language === 'ar' || me.user.language === 'en') {
          setLang(me.user.language);
        }
        await loadUserData();
      } catch {
        // not signed in
      }
    }
    void boot();
    return () => {
      active = false;
    };
  }, []);

  function handleAuthSuccess(u: PublicUser) {
    setUser(u);
    if (u.language === 'ar' || u.language === 'en') {
      setLang(u.language);
    }
    void loadUserData();
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setTransactions([]);
    setMyBets([]);
    setFairnessHistory([]);
  }

  function handleToggleLeg(leg: BetSlipLeg) {
    setSlipLegs((prev) => {
      const exact = prev.find(
        (l) =>
          l.matchId === leg.matchId &&
          l.market === leg.market &&
          l.selection === leg.selection
      );
      if (exact) {
        return prev.filter((l) => l !== exact);
      }
      const withoutSameMatchMarket = prev.filter(
        (l) => !(l.matchId === leg.matchId && l.market === leg.market)
      );
      return [...withoutSameMatchMarket, leg];
    });
  }

  function handleBalanceUpdate(updatedUser: PublicUser, log?: FairnessLog) {
    setUser(updatedUser);
    if (log) {
      setFairnessHistory((prev) => [log, ...prev].slice(0, 40));
    }
  }

  function openCasinoGame(game: GameKey) {
    setActiveGame(game);
    setTab('casino');
  }

  async function handleChangeLang(nextLang: Lang) {
    setLang(nextLang);
    if (user) {
      try {
        const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ language: nextLang }),
        });
        setUser(res.user);
      } catch {
        // ignore
      }
    }
  }

  const navItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t(lang, 'home'), icon: Home },
    { id: 'sports', label: t(lang, 'sports'), icon: Trophy },
    { id: 'casino', label: t(lang, 'casino'), icon: Dices },
    { id: 'settings', label: t(lang, 'settings'), icon: Settings },
  ];

  function openDeposit(tabKind: 'deposit' | 'withdraw' | 'requests' = 'deposit') {
    setDepositModal({ open: true, tab: tabKind });
  }

  return (
    <div
      className="min-h-screen flex flex-col text-white pb-20 md:pb-6"
      style={{ backgroundColor: 'var(--pb-bg)' }}
    >
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#2B3C4D] bg-[#0F1923]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('home');
                setActiveGame(null);
              }}
              className="flex items-center cursor-pointer shrink-0 hover:brightness-110 transition-all active:scale-[0.98]"
            >
              <PlaybetLogo brandName={config.brandName} tagline={config.brandTagline} size="md" compactMobile={Boolean(user)} />
            </button>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      if (item.id !== 'casino') setActiveGame(null);
                    }}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1E2B37] text-white border border-[#2B3C4D]'
                        : 'text-slate-400 hover:text-white hover:bg-[#16222D]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 justify-end">
            <PWAInstallButton lang={lang} variant="header" />

            <button
              type="button"
              onClick={() => void handleChangeLang(lang === 'en' ? 'ar' : 'en')}
              aria-label="Toggle language"
              className="h-9 px-2 sm:px-2.5 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-[11px] sm:text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{lang === 'en' ? 'AR' : 'EN'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => openDeposit('deposit')}
                  title={lang === 'ar' ? 'إيداع فوري' : 'Deposit & Cashier'}
                  className="group h-9 sm:h-10 ps-2.5 sm:ps-3 pe-1 sm:pe-1.5 rounded-xl bg-[#16222D]/95 border border-[#2B3C4D] hover:border-emerald-400/65 flex items-center gap-1.5 sm:gap-2.5 cursor-pointer transition-all shadow-md hover:shadow-[0_0_20px_rgba(16,185,129,0.2)] min-w-0"
                >
                  <span className="font-mono-num text-[11px] sm:text-sm font-bold text-white truncate">
                    {formatEgp(user.balanceEgp)}{' '}
                    <span className="text-[9px] sm:text-[10px] text-emerald-400">{t(lang, 'egp')}</span>
                  </span>
                  <span
                    className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-500 flex items-center justify-center text-[#052218] pb-plus-aura shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                  </span>
                </button>
                {user.role === 'owner' && (
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    title="Owner Panel"
                    className="relative inline-flex h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl bg-amber-400/15 border border-amber-400/35 hover:border-amber-300 text-amber-300 text-xs font-bold items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Owner</span>
                    {pendingWalletCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-amber-950 font-mono-num text-[10px] leading-none font-extrabold">
                        {pendingWalletCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAuthModal({ open: true, mode: 'login' })}
                  className="h-9 px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-white hover:bg-[#253645] flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{t(lang, 'signIn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModal({ open: true, mode: 'register' })}
                  className="h-9 px-3 rounded-xl text-xs font-bold text-[#052218] flex items-center gap-1.5 cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--pb-accent)' }}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(lang, 'register')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 space-y-6">
        {user?.role === 'owner' && pendingWalletCount > 0 && tab !== 'settings' && (
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="w-full rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex items-center justify-between gap-3 text-start cursor-pointer hover:bg-amber-500/20 transition-colors"
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-200">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {lang === 'ar'
                  ? `لديك ${pendingWalletCount} طلب إيداع/سحب بانتظار المراجعة`
                  : `${pendingWalletCount} pending deposit/withdrawal request(s) waiting for your approval`}
              </span>
            </div>
            <span className="px-3 py-1 rounded-lg bg-amber-400 text-amber-950 text-xs font-bold shrink-0">
              {lang === 'ar' ? 'فتح الطلبات' : 'Review'}
            </span>
          </button>
        )}

        {!ownerClaimed && !user && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-200">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'لم يتم تعيين حساب المالك بعد. يمكنك تفعيل لوحة المالك الآن.'
                  : 'No Owner account has been claimed yet. Set up your Owner treasury & panel.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOwnerSetupOpen(true)}
              className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold cursor-pointer"
            >
              {lang === 'ar' ? 'تفعيل المالك' : 'Claim Owner'}
            </button>
          </div>
        )}

        {tab === 'home' && (
          <HomeView
            config={config}
            lang={lang}
            matches={matches}
            slipLegs={slipLegs}
            onToggleLeg={handleToggleLeg}
            onGoCasino={() => {
              setActiveGame(null);
              setTab('casino');
            }}
            onOpenGame={openCasinoGame}
            onGoSports={() => setTab('sports')}
            onOpenDeposit={() => openDeposit('deposit')}
          />
        )}

        {tab === 'sports' && (
          <SportsView
            matches={matches}
            matchesLoading={matchesLoading}
            matchesSource={matchesSource}
            matchesFetchedAt={matchesFetchedAt}
            onRefreshMatches={() => void refreshMatches(true)}
            slipLegs={slipLegs}
            onToggleLeg={handleToggleLeg}
            myBets={myBets}
            lang={lang}
            user={user}
            initialView={sportsView}
            onViewChange={setSportsView}
            onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
            onSettled={(updatedUser, settledBet) => {
              setUser(updatedUser);
              setMyBets((prev) => prev.map((b) => (b.id === settledBet.id ? settledBet : b)));
            }}
          />
        )}

        {tab === 'casino' && (
          <CasinoView
            config={config}
            lang={lang}
            user={user}
            activeGame={activeGame}
            onSelectGame={setActiveGame}
            onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
            onOpenDeposit={() => openDeposit('deposit')}
            onBalanceUpdate={handleBalanceUpdate}
            fairnessHistory={fairnessHistory}
            onOpenFairness={(title, winRate, log) =>
              setFairnessModal({ open: true, title, winRate, log })
            }
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            config={config}
            lang={lang}
            onChangeLang={(next) => void handleChangeLang(next)}
            user={user}
            transactions={transactions}
            onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
            onOpenDeposit={() => openDeposit('deposit')}
            onUserUpdated={setUser}
            onConfigUpdated={setConfig}
            onLogout={() => void handleLogout()}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#2B3C4D] bg-[#0F1923]/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== 'casino') setActiveGame(null);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer transition-all ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-5 h-0.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
                )}
                <Icon className="w-[18px] h-[18px]" />
                <span>{item.label}</span>
                {item.id === 'settings' && user?.role === 'owner' && pendingWalletCount > 0 && (
                  <span className="absolute top-1.5 end-5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-amber-950 font-mono-num text-[9px] font-extrabold flex items-center justify-center">
                    {pendingWalletCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <BetSlipDrawer
        legs={slipLegs}
        onRemoveLeg={(matchId, market) =>
          setSlipLegs((prev) => prev.filter((l) => !(l.matchId === matchId && l.market === market)))
        }
        onClear={() => setSlipLegs([])}
        lang={lang}
        user={user}
        onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
        onOpenDeposit={() => openDeposit('deposit')}
        onViewMySlips={() => {
          setSportsView('slips');
          setTab('sports');
        }}
        onBetPlaced={(updatedUser, newBet) => {
          setUser(updatedUser);
          setMyBets((prev) => [newBet, ...prev]);
        }}
      />

      <DepositModal
        open={depositModal.open}
        onClose={() => setDepositModal((prev) => ({ ...prev, open: false }))}
        initialTab={depositModal.tab}
        config={config}
        lang={lang}
        user={user}
        onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
        onWalletSync={(updatedUser, txs) => {
          setUser(updatedUser);
          setTransactions(txs);
        }}
      />

      <AuthModal
        open={authModal.open}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        lang={lang}
        initialMode={authModal.mode}
        onSuccess={handleAuthSuccess}
      />

      <FairnessModal
        open={fairnessModal.open}
        onClose={() => setFairnessModal((prev) => ({ ...prev, open: false }))}
        log={fairnessModal.log}
        history={fairnessHistory}
        winRatePct={fairnessModal.winRate}
        gameTitle={fairnessModal.title}
        lang={lang}
      />

      {ownerSetupOpen && (
        <OwnerSetupModal
          lang={lang}
          defaultVfNumber={config.vodafoneCashNumber}
          onClose={() => setOwnerSetupOpen(false)}
          onSuccess={(u, cfg) => {
            setUser(u);
            setConfig(cfg);
            setOwnerClaimed(true);
            setOwnerSetupOpen(false);
            setTab('settings');
          }}
        />
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}

interface HomeViewProps {
  config: AppConfig;
  lang: Lang;
  matches: SportMatch[];
  slipLegs: BetSlipLeg[];
  onToggleLeg: (leg: BetSlipLeg) => void;
  onGoCasino: () => void;
  onOpenGame: (game: GameKey) => void;
  onGoSports: () => void;
  onOpenDeposit: () => void;
}

function HomeView({
  config,
  lang,
  matches,
  slipLegs,
  onToggleLeg,
  onGoCasino,
  onOpenGame,
  onGoSports,
  onOpenDeposit,
}: HomeViewProps) {
  const spotlightGames: {
    key: GameKey;
    titleEn: string;
    titleAr: string;
    tag: string;
    image: string;
  }[] = [
    {
      key: 'brickhouse',
      titleEn: 'Brick House Bonanza',
      titleAr: 'بيت الطوب الذهبي',
      tag: 'Max 5,000×',
      image: GAME_COVERS.brickhouse,
    },
    {
      key: 'crash',
      titleEn: 'Crash Aviator',
      titleAr: 'كراش أفياتور',
      tag: 'Max 50×',
      image: GAME_COVERS.crash,
    },
    {
      key: 'mines',
      titleEn: 'Mines 5×5',
      titleAr: 'الألغام 5×5',
      tag: 'Max 250×',
      image: GAME_COVERS.mines,
    },
    {
      key: 'plinko',
      titleEn: 'Plinko',
      titleAr: 'بلينكو',
      tag: 'Max 1,000×',
      image: GAME_COVERS.plinko,
    },
  ];

  const featuredMatches = matches.slice(0, 3);
  const isSelected = (matchId: string, selection: string) =>
    slipLegs.some((l) => l.matchId === matchId && l.market === '1X2' && l.selection === selection);

  return (
    <div className="space-y-6 animate-pb-fade-up">
      {/* Hero Promo Banner */}
      {config.promoBanner.enabled && (
        <section className="relative rounded-3xl overflow-hidden border border-emerald-500/25 bg-[#121D27] min-h-[225px] sm:min-h-[260px] flex items-end shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
          <img
            src={HERO_STADIUM_BANNER}
            alt={config.brandName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#081018]/96 via-[#09131D]/82 to-[#09131D]/25" />
          <div className="pointer-events-none absolute -bottom-16 -start-10 w-72 h-72 rounded-full bg-emerald-500/18 blur-3xl animate-pb-aura" />
          <div className="relative z-10 p-5 sm:p-8 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? config.promoBanner.kickerAr : config.promoBanner.kicker}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight">
              {lang === 'ar' ? config.promoBanner.titleAr : config.promoBanner.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-xl">
              {lang === 'ar' ? config.promoBanner.subtitleAr : config.promoBanner.subtitle}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onGoCasino}
                className="h-11 px-5 rounded-xl text-xs sm:text-sm font-bold text-[#052218] flex items-center gap-2 cursor-pointer pb-plus-aura"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                <Gamepad2 className="w-4 h-4" />
                {config.promoBanner.ctaLabel || (lang === 'ar' ? 'استكشف الكازينو' : 'Explore Casino')}
              </button>
              <button
                type="button"
                onClick={onOpenDeposit}
                className="h-11 px-4 rounded-xl bg-[#16232F]/90 hover:bg-[#1E2E3D] border border-emerald-500/35 text-xs sm:text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
              >
                <span className="w-5 h-5 rounded-md bg-emerald-500 text-[#052218] flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                </span>
                {lang === 'ar' ? 'إيداع فودافون كاش' : 'Deposit · Vodafone Cash'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Spotlight Casino Games */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-lg font-bold text-white">{t(lang, 'originals')}</h2>
          </div>
          <button
            type="button"
            onClick={onGoCasino}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            {t(lang, 'viewAll')} (55)
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {spotlightGames.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => onOpenGame(g.key)}
              className="group pb-card-interactive relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#16222D] border border-[#2B3C4D] hover:border-emerald-400/65 text-start cursor-pointer shadow-lg"
            >
              <img
                src={g.image}
                alt={g.titleEn}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#091119] via-[#091119]/40 to-transparent" />
              <div className="relative z-10 h-full p-3.5 flex flex-col justify-between">
                <span className="self-start text-[10px] font-bold text-emerald-300 bg-black/60 border border-white/10 px-2 py-0.5 rounded-md">
                  {g.tag}
                </span>
                <div>
                  <div className="font-display text-sm sm:text-base font-extrabold text-white">
                    {lang === 'ar' ? g.titleAr : g.titleEn}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-400">
                    {t(lang, 'play')} →
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Football */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-lg font-bold text-white">
              {t(lang, 'featuredMatches')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoSports}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            {t(lang, 'viewAll')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {featuredMatches.map((m) => {
            const cd = formatCountdownShort(m.kickoffIso, m.hasExactTime, Date.now(), lang);
            return (
            <div
              key={m.id}
              className="rounded-2xl pb-glass-panel pb-card-interactive p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="truncate">
                  {lang === 'ar' ? m.leagueAr : m.league}
                  {m.round ? ` · ${m.round}` : ''}
                </span>
                <span className={`font-mono-num font-semibold whitespace-nowrap shrink-0 ${cd.urgent ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {cd.text}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm font-bold text-white">
                <div className="flex items-center gap-2 min-w-0">
                  <TeamBadge name={m.homeTeam} short={m.homeShort} color={m.homeColor} size="sm" />
                  <span className="truncate">{m.homeTeam}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0 font-mono-num">vs</span>
                <div className="flex items-center justify-end gap-2 min-w-0">
                  <span className="truncate text-end">{m.awayTeam}</span>
                  <TeamBadge name={m.awayTeam} short={m.awayShort} color={m.awayColor} size="sm" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: m.homeShort, sel: 'Home', odds: m.odds.home },
                  { label: 'X', sel: 'Draw', odds: m.odds.draw },
                  { label: m.awayShort, sel: 'Away', odds: m.odds.away },
                ].map((opt) => {
                  const active = isSelected(m.id, opt.sel);
                  return (
                    <button
                      key={opt.sel}
                      type="button"
                      onClick={() =>
                        onToggleLeg({
                          matchId: m.id,
                          matchLabel: `${m.homeTeam} vs ${m.awayTeam}`,
                          league: m.league,
                          leagueFile: m.leagueFile,
                          market: '1X2',
                          selection: opt.sel,
                          odds: opt.odds,
                          kickoff: m.kickoff,
                          kickoffIso: m.kickoffIso,
                        })
                      }
                      className={`min-h-[42px] rounded-xl px-2 flex items-center justify-between text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-[#052218] shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                          : 'bg-[#0F1923] border border-[#2B3C4D] text-slate-200 hover:border-emerald-500/45'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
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
    </div>
  );
}

function OwnerSetupModal({
  lang,
  defaultVfNumber,
  onClose,
  onSuccess,
}: {
  lang: Lang;
  defaultVfNumber: string;
  onClose: () => void;
  onSuccess: (user: PublicUser, config: AppConfig) => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('Playbet Owner');
  const [vodafoneCashNumber, setVodafoneCashNumber] = useState(defaultVfNumber || '010000000');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser; config: AppConfig }>(
        '/api/auth/bootstrap-owner',
        {
          method: 'POST',
          body: JSON.stringify({
            identifier,
            displayName,
            phone: vodafoneCashNumber,
            vodafoneCashNumber,
            password,
          }),
        }
      );
      setAuthToken(res.token);
      onSuccess(res.user, res.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim owner account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2B3C4D]">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">
              {lang === 'ar' ? 'إعداد حساب المالك' : 'Claim Owner Panel'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-xl text-slate-400 hover:text-white hover:bg-[#16222D] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {lang === 'ar' ? 'اسم المالك' : 'Owner Display Name'}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {lang === 'ar' ? 'البريد الإلكتروني أو الهاتف' : 'Owner Email or Phone'}
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="owner@playbet.eg"
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {lang === 'ar' ? 'رقم فودافون كاش للاستلام' : 'Receiving Vodafone Cash Number'}
            </label>
            <input
              type="tel"
              required
              value={vodafoneCashNumber}
              onChange={(e) => setVodafoneCashNumber(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {lang === 'ar' ? 'كلمة المرور' : 'Password'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-bold text-sm cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Creating...' : lang === 'ar' ? 'إنشاء حساب المالك' : 'Activate Owner Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
