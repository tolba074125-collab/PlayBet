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
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, formatEgp, setAuthToken } from './lib/api';
import { t } from './lib/i18n';
import type {
  AppConfig,
  BetSlipLeg,
  FairnessLog,
  GameKey,
  Lang,
  NavTab,
  PublicUser,
  SportMatch,
  SportsBetRecord,
  TransactionRecord,
} from './types';
import { AuthModal } from './components/AuthModal';
import { BetSlipDrawer } from './components/BetSlipDrawer';
import { CasinoView } from './components/CasinoView';
import { FairnessModal } from './components/FairnessModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { SportsView } from './components/SportsView';
import { WalletView } from './components/WalletView';

const DEFAULT_CONFIG: AppConfig = {
  brandName: 'Playbet',
  brandTagline: 'Sportsbook & Instant Casino',
  accentColor: '#10B981',
  bgColor: '#0F1923',
  cardColor: '#1E2B37',
  vodafoneCashNumber: '01091032654',
  vodafoneCashName: 'Playbet Treasury',
  minDepositEgp: 50,
  minWithdrawEgp: 100,
  promoBanner: {
    enabled: true,
    kicker: 'Vodafone Cash Instant Wallet',
    title: 'Live Football & 60/40 Provably Fair Originals',
    subtitle:
      'Deposit directly via Vodafone Cash, back Premier League & Egyptian Premier League odds, or play instant arcade originals.',
    ctaLabel: 'Explore Casino',
    kickerAr: 'محفظة فودافون كاش الفورية',
    titleAr: 'مباريات مباشرة وألعاب أصلية عادلة 60/40',
    subtitleAr:
      'أودع عبر فودافون كاش، راهن على الدوري الإنجليزي والمصري، أو العب ألعاب الكازينو الفورية.',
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
  const [slipLegs, setSlipLegs] = useState<BetSlipLeg[]>([]);
  const [myBets, setMyBets] = useState<SportsBetRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [fairnessHistory, setFairnessHistory] = useState<FairnessLog[]>([]);

  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'register' }>({
    open: false,
    mode: 'login',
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
    let active = true;
    async function boot() {
      try {
        const [cfgRes, matchesRes] = await Promise.all([
          apiRequest<{ config: AppConfig; ownerClaimed: boolean }>('/api/config'),
          apiRequest<{ matches: SportMatch[] }>('/api/sports/matches'),
        ]);
        if (!active) return;
        setConfig(cfgRes.config);
        setOwnerClaimed(cfgRes.ownerClaimed);
        setMatches(matchesRes.matches);
      } catch {
        // ignore boot config fallback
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
    { id: 'wallet', label: t(lang, 'wallet'), icon: Wallet },
    { id: 'settings', label: t(lang, 'settings'), icon: Settings },
  ];

  return (
    <div
      className="min-h-screen flex flex-col text-white pb-20 md:pb-6"
      style={{ backgroundColor: 'var(--pb-bg)' }}
    >
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#2B3C4D] bg-[#0F1923]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => {
                setTab('home');
                setActiveGame(null);
              }}
              className="flex items-center gap-2.5 text-start cursor-pointer shrink-0"
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#052218] font-display font-black text-lg shadow-lg"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                P
              </div>
              <div className="leading-tight">
                <div className="font-display font-extrabold text-base tracking-tight text-white">
                  {config.brandName}
                </div>
                <div className="hidden sm:block text-[10px] text-slate-400">
                  {config.brandTagline}
                </div>
              </div>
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

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} variant="header" />

            <button
              type="button"
              onClick={() => void handleChangeLang(lang === 'en' ? 'ar' : 'en')}
              aria-label="Toggle language"
              className="h-9 px-2.5 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-400" />
              <span>{lang === 'en' ? 'AR' : 'EN'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTab('wallet')}
                  className="h-9 px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] hover:border-emerald-500/50 flex items-center gap-2 cursor-pointer"
                >
                  <span className="font-mono-num text-xs sm:text-sm font-bold text-white">
                    {formatEgp(user.balanceEgp)}{' '}
                    <span className="text-[10px] text-emerald-400">{t(lang, 'egp')}</span>
                  </span>
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center text-[#052218]"
                    style={{ backgroundColor: 'var(--pb-accent)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                </button>
                {user.role === 'owner' && (
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    title="Owner Panel"
                    className="hidden sm:inline-flex h-9 px-2.5 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-bold items-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Owner
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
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
            onGoWallet={() => setTab('wallet')}
          />
        )}

        {tab === 'sports' && (
          <SportsView
            matches={matches}
            slipLegs={slipLegs}
            onToggleLeg={handleToggleLeg}
            myBets={myBets}
            lang={lang}
            user={user}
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
            onBalanceUpdate={handleBalanceUpdate}
            onOpenFairness={(title, winRate, log) =>
              setFairnessModal({ open: true, title, winRate, log })
            }
          />
        )}

        {tab === 'wallet' && (
          <WalletView
            config={config}
            lang={lang}
            user={user}
            onNeedAuth={() => setAuthModal({ open: true, mode: 'login' })}
            onWalletSync={(updatedUser, txs) => {
              setUser(updatedUser);
              setTransactions(txs);
            }}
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
            onUserUpdated={setUser}
            onConfigUpdated={setConfig}
            onLogout={() => void handleLogout()}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#2B3C4D] bg-[#0F1923]/95 backdrop-blur-md">
        <div className="grid grid-cols-5 h-16">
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
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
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
        onBetPlaced={(updatedUser, newBet) => {
          setUser(updatedUser);
          setMyBets((prev) => [newBet, ...prev]);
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
  onGoWallet: () => void;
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
  onGoWallet,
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
      tag: '5,000× Grand',
      image: '/src/assets/images/game_brick_house_slot_1798110203638.jpg',
    },
    {
      key: 'crash',
      titleEn: 'Crash Aviator',
      titleAr: 'كراش أفياتور',
      tag: '60/40 Fair',
      image: '/src/assets/images/game_crash_jet_1798107792923.jpg',
    },
    {
      key: 'mines',
      titleEn: 'Mines 5×5',
      titleAr: 'الألغام 5×5',
      tag: '60/40 Fair',
      image: '/src/assets/images/game_mines_gem_1798107794600.jpg',
    },
    {
      key: 'plinko',
      titleEn: 'Plinko',
      titleAr: 'بلينكو',
      tag: 'Up to 1000×',
      image: '/src/assets/images/game_plinko_board_1798110204059.jpg',
    },
  ];

  const featuredMatches = matches.slice(0, 3);
  const isSelected = (matchId: string, selection: string) =>
    slipLegs.some((l) => l.matchId === matchId && l.market === '1X2' && l.selection === selection);

  return (
    <div className="space-y-6 animate-pb-fade-up">
      {/* Hero Promo Banner */}
      {config.promoBanner.enabled && (
        <section className="relative rounded-3xl overflow-hidden border border-[#2B3C4D] bg-[#16222D] min-h-[220px] sm:min-h-[250px] flex items-end shadow-2xl">
          <img
            src="/src/assets/images/hero_stadium_banner_1798107792291.jpg"
            alt={config.brandName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#091119]/95 via-[#091119]/80 to-[#091119]/30" />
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
                className="h-11 px-5 rounded-xl text-xs sm:text-sm font-bold text-[#052218] flex items-center gap-2 cursor-pointer hover:brightness-110 transition-all"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                <Gamepad2 className="w-4 h-4" />
                {config.promoBanner.ctaLabel || (lang === 'ar' ? 'استكشف الكازينو' : 'Explore Casino')}
              </button>
              <button
                type="button"
                onClick={onGoWallet}
                className="h-11 px-4 rounded-xl bg-[#1E2B37]/90 hover:bg-[#253645] border border-[#2B3C4D] text-xs sm:text-sm font-semibold text-white flex items-center gap-2 cursor-pointer"
              >
                <Wallet className="w-4 h-4 text-emerald-400" />
                {lang === 'ar' ? 'فودافون كاش' : 'Vodafone Cash'}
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
            {t(lang, 'viewAll')} (15)
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {spotlightGames.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => onOpenGame(g.key)}
              className="group relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#16222D] border border-[#2B3C4D] hover:border-emerald-400/60 text-start cursor-pointer shadow-lg"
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
          {featuredMatches.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="truncate">{lang === 'ar' ? m.leagueAr : m.league}</span>
                {m.isLive ? (
                  <span className="text-emerald-400 font-bold">LIVE {m.minute}&apos;</span>
                ) : (
                  <span>{m.kickoff}</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-sm font-bold text-white">
                <span className="truncate">{m.homeTeam}</span>
                {m.isLive ? (
                  <span className="font-mono-num text-emerald-400 shrink-0">
                    {m.homeScore} - {m.awayScore}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">vs</span>
                )}
                <span className="truncate text-end">{m.awayTeam}</span>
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
                          market: '1X2',
                          selection: opt.sel,
                          odds: opt.odds,
                        })
                      }
                      className={`h-10 rounded-xl px-2 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500 text-[#052218]'
                          : 'bg-[#0F1923] border border-[#2B3C4D] text-slate-200 hover:border-emerald-500/40'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="font-mono-num font-bold">{opt.odds.toFixed(2)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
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
  const [vodafoneCashNumber, setVodafoneCashNumber] = useState(defaultVfNumber || '01091032654');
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
