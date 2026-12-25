import { useState } from 'react';
import { ArrowLeft, Play, ShieldCheck } from 'lucide-react';
import type { AppConfig, FairnessLog, GameKey, Lang, PublicUser } from '../types';
import { CrashGame } from './games/CrashGame';
import { MinesGame } from './games/MinesGame';
import { DiceGame } from './games/DiceGame';
import { WheelCoinGame } from './games/WheelCoinGame';
import { BrickHouseSlotGame } from './games/BrickHouseSlotGame';
import { LimboGame } from './games/LimboGame';
import { PlinkoGame } from './games/PlinkoGame';
import { RouletteGame } from './games/RouletteGame';
import { BlackjackGame } from './games/BlackjackGame';
import { HiLoGame } from './games/HiLoGame';
import { TowerGame } from './games/TowerGame';
import { KenoGame } from './games/KenoGame';
import { BaccaratGame } from './games/BaccaratGame';
import { VideoPokerGame } from './games/VideoPokerGame';
import { ScratchGame } from './games/ScratchGame';

interface CasinoViewProps {
  config: AppConfig;
  lang: Lang;
  user: PublicUser | null;
  activeGame: GameKey | null;
  onSelectGame: (g: GameKey | null) => void;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (title: string, winRate: number, log: FairnessLog | null) => void;
}

type Category = 'all' | 'slots' | 'originals' | 'table' | 'instant';

interface GameMeta {
  key: GameKey;
  category: Exclude<Category, 'all'>;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  tag: string;
  image?: string;
}

const GAME_META: GameMeta[] = [
  {
    key: 'brickhouse',
    category: 'slots',
    titleEn: 'Brick House Bonanza',
    titleAr: 'بيت الطوب الذهبي',
    descEn: '243 ways · Mounted Bonus Wheel, Straw→Wood→Brick frames & 5,000× Grand.',
    descAr: '243 طريقة · عجلة البونص وترقية المنازل وجاكبوت 5,000×.',
    tag: 'Buy 100× / 200×',
    image: '/src/assets/images/game_brick_house_slot_1798110203638.jpg',
  },
  {
    key: 'crash',
    category: 'originals',
    titleEn: 'Crash Aviator',
    titleAr: 'كراش أفياتور',
    descEn: 'Climb the multiplier curve and cash out before crash.',
    descAr: 'اصعد مع المضاعف واسحب أرباحك قبل الانهيار.',
    tag: '60/40 Fair',
    image: '/src/assets/images/game_crash_jet_1798107792923.jpg',
  },
  {
    key: 'mines',
    category: 'originals',
    titleEn: 'Mines 5×5',
    titleAr: 'الألغام 5×5',
    descEn: 'Reveal safe emerald gems and avoid hidden bombs.',
    descAr: 'اكشف الجواهر الآمنة وتجنب القنابل المخفية.',
    tag: '60/40 Fair',
    image: '/src/assets/images/game_mines_gem_1798107794600.jpg',
  },
  {
    key: 'limbo',
    category: 'originals',
    titleEn: 'Limbo',
    titleAr: 'ليمبو',
    descEn: 'Pick any target multiplier up to 1,000× and beat the rocket.',
    descAr: 'اختر المضاعف المستهدف حتى 1000× وحقق الفوز.',
    tag: 'Up to 1000×',
    image: '/src/assets/images/game_limbo_rocket_1798110203031.jpg',
  },
  {
    key: 'plinko',
    category: 'originals',
    titleEn: 'Plinko',
    titleAr: 'بلينكو',
    descEn: '8, 12, or 16 pegged rows with Low / Med / High risk payouts.',
    descAr: 'لوحة بلينكو 8/12/16 صف مع مخاطرة قابلة للتعديل.',
    tag: 'Up to 1000×',
    image: '/src/assets/images/game_plinko_board_1798110204059.jpg',
  },
  {
    key: 'dice',
    category: 'originals',
    titleEn: 'Over / Under Dice',
    titleAr: 'النرد فوق / تحت',
    descEn: '0–100 slider · 40% default win chance at 2.40× payout.',
    descAr: 'شريط 0–100 · فرصة 40% بمضاعف 2.40×.',
    tag: '2.40× @ 40%',
    image: '/src/assets/images/game_dice_emerald_1798110204210.jpg',
  },
  {
    key: 'wheel',
    category: 'originals',
    titleEn: 'Lucky Wheel & Coin',
    titleAr: 'العجلة والعملة',
    descEn: 'Instant 10-segment wheel and fast coin flip arcade.',
    descAr: 'عجلة 10 خانات فورية ولعبة رمي العملة.',
    tag: '2.40× Instant',
    image: '/src/assets/images/game_wheel_coin_1798107794799.jpg',
  },
  {
    key: 'tower',
    category: 'originals',
    titleEn: 'Dragon Tower',
    titleAr: 'برج الجواهر',
    descEn: 'Climb 8 floors avoiding traps · Easy, Medium & Hard ladders.',
    descAr: 'اصعد 8 طوابق وتجنب الفخاخ واسحب أرباحك في أي وقت.',
    tag: '8 Floors',
  },
  {
    key: 'roulette',
    category: 'table',
    titleEn: 'European Roulette',
    titleAr: 'الروليت الأوروبي',
    descEn: 'Single-zero 37-pocket wheel with Red/Black, Dozens & Straight 36×.',
    descAr: 'عجلة أوروبية بصفر واحد مع جميع خيارات الرهان.',
    tag: '36× Straight',
    image: '/src/assets/images/game_roulette_wheel_1798110204582.jpg',
  },
  {
    key: 'blackjack',
    category: 'table',
    titleEn: 'Blackjack 21',
    titleAr: 'بلاك جاك 21',
    descEn: 'Classic Hit, Stand & Double Down table paying 3:2 on Blackjack.',
    descAr: 'طاولة بلاك جاك كلاسيكية مع السحب والمضاعفة.',
    tag: 'Pays 3:2',
    image: '/src/assets/images/game_blackjack_table_1798110206103.jpg',
  },
  {
    key: 'baccarat',
    category: 'table',
    titleEn: 'Baccarat',
    titleAr: 'باكاراه',
    descEn: 'Classic Punto Banco table · Player, Banker & 8:1 Tie with Bead Road.',
    descAr: 'طاولة باكاراه كلاسيكية مع سجل النتائج المباشر.',
    tag: 'Tie 8:1',
  },
  {
    key: 'videopoker',
    category: 'table',
    titleEn: 'Video Poker',
    titleAr: 'فيديو بوكر',
    descEn: 'Jacks or Better 5-card draw · Royal Flush pays 800×!',
    descAr: 'بوكر 5 أوراق مع تثبيت البطاقات · رويال فلاش 800×.',
    tag: '800× Royal',
  },
  {
    key: 'hilo',
    category: 'table',
    titleEn: 'Hi-Lo Cards',
    titleAr: 'أعلى أو أقل',
    descEn: 'Guess Higher, Lower, or Same Rank to build a massive streak.',
    descAr: 'خمن أعلى أو أقل أو نفس الرقم لمضاعفة أرباحك.',
    tag: 'Same 12×',
  },
  {
    key: 'keno',
    category: 'instant',
    titleEn: 'Keno 40',
    titleAr: 'كينو 40',
    descEn: 'Pick up to 10 lucky numbers and watch 10 balls draw live up to 1,000×.',
    descAr: 'اختر حتى 10 أرقام وشاهد السحب المباشر حتى 1,000×.',
    tag: 'Up to 1000×',
  },
  {
    key: 'scratch',
    category: 'instant',
    titleEn: 'Emerald Scratch',
    titleAr: 'بطاقات الكشط',
    descEn: 'Scratch the metallic foil with mouse or touch · Match 3 up to 100×.',
    descAr: 'اكشط البطاقة المعدنية وطابق 3 رموز حتى 100×.',
    tag: 'Match 3 · 100×',
  },
];

/** Rich custom vector preview banners for the 6 newly added classic games */
function GameCardArtwork({ gameKey }: { gameKey: GameKey }) {
  switch (gameKey) {
    case 'hilo':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0f3d2e] via-[#134e3b] to-[#0a1d24] flex items-center justify-center overflow-hidden">
          <div className="relative flex items-center gap-0 group-hover:scale-110 transition-transform duration-500">
            <div className="w-14 h-20 rounded-xl bg-white shadow-2xl border border-slate-300 -rotate-12 -mr-3 flex flex-col items-center justify-center text-red-600 font-display font-black">
              <span className="text-xl leading-none">K</span>
              <span className="text-lg leading-none">♥</span>
            </div>
            <div className="w-14 h-20 rounded-xl bg-white shadow-2xl border border-amber-300 rotate-12 -ml-3 flex flex-col items-center justify-center text-slate-900 font-display font-black">
              <span className="text-xl leading-none">A</span>
              <span className="text-lg leading-none">♠</span>
            </div>
          </div>
          <div className="absolute top-3 right-3 text-emerald-300/40 font-display text-3xl font-black">↑↓</div>
        </div>
      );
    case 'tower':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#1f1c3a] via-[#16283d] to-[#0a141f] flex items-center justify-center overflow-hidden">
          <div className="flex flex-col gap-1.5 w-32 group-hover:scale-110 transition-transform duration-500 -translate-y-2">
            {[
              ['bg-slate-700/70', 'bg-amber-400/90', 'bg-slate-700/70'],
              ['bg-emerald-500/80', 'bg-slate-700/70', 'bg-red-500/50'],
              ['bg-slate-700/70', 'bg-emerald-500/80', 'bg-slate-700/70'],
            ].map((row, r) => (
              <div key={r} className="grid grid-cols-3 gap-1.5">
                {row.map((cls, c) => (
                  <div key={c} className={`h-6 rounded-md ${cls} border border-white/20 shadow`} />
                ))}
              </div>
            ))}
          </div>
        </div>
      );
    case 'keno':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#2d124d] via-[#1e1e3f] to-[#0c1624] flex items-center justify-center overflow-hidden">
          <div className="grid grid-cols-4 gap-2 -translate-y-2 group-hover:scale-110 transition-transform duration-500">
            {[
              { n: '7', cls: 'from-amber-300 to-amber-600 text-amber-950' },
              { n: '14', cls: 'from-emerald-300 to-emerald-600 text-emerald-950' },
              { n: '21', cls: 'from-purple-300 to-purple-600 text-white' },
              { n: '33', cls: 'from-sky-300 to-sky-600 text-sky-950' },
            ].map((b) => (
              <div
                key={b.n}
                className={`w-10 h-10 rounded-full bg-gradient-to-br ${b.cls} font-mono-num text-xs font-black flex items-center justify-center shadow-xl border border-white/40`}
              >
                {b.n}
              </div>
            ))}
          </div>
        </div>
      );
    case 'baccarat':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0b4730] via-[#0d3b2d] to-[#071f17] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-3 -translate-y-2 group-hover:scale-110 transition-transform duration-500">
            <div className="w-12 h-16 rounded-lg bg-gradient-to-b from-sky-400 to-sky-700 border-2 border-sky-200 shadow-xl flex flex-col items-center justify-center">
              <span className="font-display text-lg font-black text-white">9</span>
              <span className="text-[8px] font-bold text-sky-100">P</span>
            </div>
            <span className="font-display text-xs font-black text-amber-300">VS</span>
            <div className="w-12 h-16 rounded-lg bg-gradient-to-b from-rose-400 to-rose-700 border-2 border-rose-200 shadow-xl flex flex-col items-center justify-center">
              <span className="font-display text-lg font-black text-white">8</span>
              <span className="text-[8px] font-bold text-rose-100">B</span>
            </div>
          </div>
        </div>
      );
    case 'videopoker':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#172554] via-[#1e1b4b] to-[#0a1326] flex items-center justify-center overflow-hidden">
          <div className="flex items-center -translate-y-2 group-hover:scale-110 transition-transform duration-500">
            {['10', 'J', 'Q', 'K', 'A'].map((r, i) => (
              <div
                key={r}
                style={{ transform: `rotate(${(i - 2) * 7}deg)` }}
                className="w-10 h-14 -mx-1.5 rounded-lg bg-white border border-amber-300 shadow-lg flex flex-col items-center justify-center text-red-600 font-display font-black text-xs"
              >
                <span>{r}</span>
                <span className="text-[11px] leading-none">♦</span>
              </div>
            ))}
          </div>
        </div>
      );
    case 'scratch':
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#064e3b] via-[#1f2937] to-[#3b1d0a] flex items-center justify-center overflow-hidden">
          <div className="w-36 h-20 rounded-xl bg-gradient-to-r from-slate-300 via-amber-200 to-slate-400 border-2 border-amber-300 shadow-2xl -rotate-6 -translate-y-2 flex items-center justify-center gap-2 group-hover:rotate-0 group-hover:scale-110 transition-all duration-500">
            <span className="font-display text-2xl font-black text-emerald-700">7</span>
            <span className="font-display text-2xl font-black text-emerald-700">7</span>
            <span className="font-display text-2xl font-black text-emerald-700">7</span>
          </div>
        </div>
      );
    default:
      return <div className="absolute inset-0 bg-[#16222D]" />;
  }
}

function getGameConfig(config: AppConfig, key: GameKey) {
  if (key === 'crash' || key === 'mines' || key === 'dice' || key === 'wheel') {
    return config.games[key];
  }
  return { enabled: true, winRate: config.games.crash.winRate, minBet: 5, maxBet: 10000 };
}

export function CasinoView({
  config,
  lang,
  user,
  activeGame,
  onSelectGame,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: CasinoViewProps) {
  const [category, setCategory] = useState<Category>('all');

  if (activeGame) {
    const meta = GAME_META.find((g) => g.key === activeGame) ?? GAME_META[0];
    const gCfg = getGameConfig(config, meta.key);
    const gameTitle = lang === 'ar' ? meta.titleAr : meta.titleEn;

    return (
      <div className="space-y-4 animate-pb-fade-up">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectGame(null)}
            className="min-h-[40px] px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            {lang === 'ar' ? 'العودة للكازينو' : 'All Games'}
          </button>
          <h2 className="font-display text-lg font-bold text-white truncate">{gameTitle}</h2>
          <button
            type="button"
            onClick={() => onOpenFairness(gameTitle, gCfg.winRate, null)}
            className="min-h-[40px] px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-medium text-emerald-400 flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'فحص العدالة' : 'Fairness'}</span>
          </button>
        </div>

        {!gCfg.enabled ? (
          <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-10 text-center space-y-2">
            <div className="text-lg font-bold text-white">Game Temporarily Paused</div>
            <p className="text-xs text-slate-400">The owner has temporarily disabled this game.</p>
          </div>
        ) : meta.key === 'brickhouse' ? (
          <BrickHouseSlotGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'crash' ? (
          <CrashGame
            lang={lang}
            user={user}
            winRate={gCfg.winRate}
            minBet={gCfg.minBet}
            maxBet={gCfg.maxBet}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'mines' ? (
          <MinesGame
            lang={lang}
            user={user}
            winRate={gCfg.winRate}
            minBet={gCfg.minBet}
            maxBet={gCfg.maxBet}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'dice' ? (
          <DiceGame
            lang={lang}
            user={user}
            winRate={gCfg.winRate}
            minBet={gCfg.minBet}
            maxBet={gCfg.maxBet}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'wheel' ? (
          <WheelCoinGame
            lang={lang}
            user={user}
            winRate={gCfg.winRate}
            minBet={gCfg.minBet}
            maxBet={gCfg.maxBet}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'limbo' ? (
          <LimboGame
            lang={lang}
            user={user}
            winRate={gCfg.winRate}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'plinko' ? (
          <PlinkoGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'roulette' ? (
          <RouletteGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'blackjack' ? (
          <BlackjackGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'hilo' ? (
          <HiLoGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'tower' ? (
          <TowerGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'keno' ? (
          <KenoGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'baccarat' ? (
          <BaccaratGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : meta.key === 'videopoker' ? (
          <VideoPokerGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        ) : (
          <ScratchGame
            lang={lang}
            user={user}
            onNeedAuth={onNeedAuth}
            onBalanceUpdate={onBalanceUpdate}
            onOpenFairness={(log) => onOpenFairness(gameTitle, gCfg.winRate, log)}
          />
        )}
      </div>
    );
  }

  const shownGames = GAME_META.filter((g) => category === 'all' || g.category === category);
  const featured = GAME_META[0];

  return (
    <div className="space-y-5 animate-pb-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'ar' ? 'الكازينو والألعاب الفورية' : 'Casino & Instant Games'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {lang === 'ar'
              ? '15 لعبة موثقة: بيت الطوب الذهبي، كراش، ألغام، برج الجواهر، بلينكو، كينو، بوكر، باكاراه، روليت، بلاك جاك والمزيد.'
              : '15 provably fair games: Brick House Bonanza, Crash, Mines, Dragon Tower, Plinko, Limbo, Keno, Baccarat, Video Poker, Hi-Lo, Scratch & more.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness('Playbet Originals', config.games.crash.winRate, null)}
          className="h-10 px-4 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-emerald-400 flex items-center gap-2 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          {lang === 'ar' ? 'فحص العدالة' : 'Fairness Check'}
        </button>
      </div>

      {/* Featured Spotlight: Brick House Bonanza */}
      {(category === 'all' || category === 'slots') && (
        <button
          type="button"
          onClick={() => onSelectGame(featured.key)}
          className="group relative w-full rounded-3xl overflow-hidden border border-amber-500/45 bg-[#121c26] min-h-[190px] sm:min-h-[215px] flex items-end text-start cursor-pointer shadow-xl"
        >
          <img
            src={featured.image}
            alt={featured.titleEn}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#091119]/95 via-[#091119]/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091119]/90 via-transparent to-transparent" />
          <div className="relative z-10 p-5 sm:p-7 max-w-xl space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300 tracking-wide uppercase">
              <span>{lang === 'ar' ? 'اللعبة المميزة' : 'Featured Video Slot'}</span>
              <span className="text-amber-300/40">•</span>
              <span>Mounted Wheel</span>
              <span className="text-amber-300/40">•</span>
              <span>Grand 5,000×</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              {lang === 'ar' ? featured.titleAr : featured.titleEn}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              {lang === 'ar' ? featured.descAr : featured.descEn}
            </p>
            <div className="pt-1 flex items-center gap-3">
              <span className="inline-flex h-10 px-5 rounded-xl bg-emerald-500 text-[#052218] font-bold text-xs items-center gap-1.5 group-hover:bg-emerald-400 transition-colors">
                <Play className="w-3.5 h-3.5 fill-current" />
                {lang === 'ar' ? 'العب الآن' : 'Play Slot'}
              </span>
              <span className="text-[11px] font-semibold text-amber-200">
                Buy Bonus: 100× / 200×
              </span>
            </div>
          </div>
        </button>
      )}

      {/* Category Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#16222D] border border-[#2B3C4D] overflow-x-auto max-w-full">
        {(
          [
            { id: 'all', label: lang === 'ar' ? 'الكل (15)' : 'All Games (15)' },
            { id: 'slots', label: lang === 'ar' ? 'سلوتس' : 'Video Slots' },
            { id: 'originals', label: lang === 'ar' ? 'الأصلية' : 'Originals (7)' },
            { id: 'table', label: lang === 'ar' ? 'طاولة وورق' : 'Table & Cards (5)' },
            { id: 'instant', label: lang === 'ar' ? 'فورية' : 'Instant Win (2)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === tab.id ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Games Grid (Photo & Illustrated Artwork Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {shownGames.map((game) => {
          const gCfg = getGameConfig(config, game.key);
          return (
            <button
              key={game.key}
              type="button"
              onClick={() => onSelectGame(game.key)}
              className="group relative aspect-[4/3] sm:aspect-[16/11] rounded-2xl bg-[#0F1923] border border-[#2B3C4D] hover:border-emerald-400/70 overflow-hidden text-start transition-all duration-300 shadow-lg cursor-pointer"
            >
              {game.image ? (
                <img
                  src={game.image}
                  alt={game.titleEn}
                  referrerPolicy="no-referrer"
                  className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 ${
                    !gCfg.enabled ? 'opacity-35 grayscale' : ''
                  }`}
                />
              ) : (
                <GameCardArtwork gameKey={game.key} />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#091119] via-[#091119]/40 to-transparent" />

              {!gCfg.enabled && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-bold text-amber-300 z-20">
                  Paused
                </div>
              )}

              <div className="relative z-10 h-full p-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-wide text-emerald-300 bg-black/55 backdrop-blur-sm border border-white/10 px-2 py-0.5 rounded-md">
                    {game.tag}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-white leading-tight drop-shadow">
                    {lang === 'ar' ? game.titleAr : game.titleEn}
                  </h3>
                  <p className="hidden sm:block text-[10px] text-slate-200/85 line-clamp-1">
                    {lang === 'ar' ? game.descAr : game.descEn}
                  </p>
                  <div className="pt-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-400 group-hover:text-emerald-300">
                    <Play className="w-3 h-3 fill-current" />
                    {gCfg.enabled ? (lang === 'ar' ? 'العب' : 'Play') : 'Disabled'}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
