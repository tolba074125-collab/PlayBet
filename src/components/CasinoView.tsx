import { useState } from 'react';
import { ArrowLeft, Award, Play, Plus, Search, ShieldCheck, Trophy } from 'lucide-react';
import { formatEgp } from '../lib/api';
import { GAME_COVERS, GAME_COVER_CLASS } from '../lib/gameCovers';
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
import { NewGameArtwork } from './games/NewGameArtwork';
import { PumpGame } from './games/arcade/PumpGame';
import { CasesGame } from './games/arcade/CasesGame';
import { BarsGame } from './games/arcade/BarsGame';
import { DiamondsGame } from './games/arcade/DiamondsGame';
import { ChickenGame } from './games/arcade/ChickenGame';
import { SlideGame } from './games/arcade/SlideGame';
import { MegaWheelGame } from './games/arcade/MegaWheelGame';
import { TurboCoinGame } from './games/arcade/TurboCoinGame';
import { ShellCupsGame } from './games/arcade/ShellCupsGame';
import { PenaltyGame } from './games/arcade/PenaltyGame';
import { RpsGame } from './games/arcade/RpsGame';
import { DragonTigerGame } from './games/arcade/DragonTigerGame';
import { ThreeCardPokerGame } from './games/arcade/ThreeCardPokerGame';
import { CasinoWarGame } from './games/arcade/CasinoWarGame';
import { SicBoGame } from './games/arcade/SicBoGame';
import { ThemedSlotGame } from './games/arcade/ThemedSlotGame';
import { BalloonPopGame } from './games/batch2/BalloonPopGame';
import { GoldMineGame } from './games/batch2/GoldMineGame';
import { TreasureChestGame } from './games/batch2/TreasureChestGame';
import { OrbitLadderGame } from './games/batch2/OrbitLadderGame';
import { RoyalWheelGame } from './games/batch2/RoyalWheelGame';
import { DartsGame } from './games/batch2/DartsGame';
import { BowlingGame } from './games/batch2/BowlingGame';
import { HorseRaceGame } from './games/batch2/HorseRaceGame';
import { PrismSpinGame } from './games/batch2/PrismSpinGame';
import { CyberLockGame } from './games/batch2/CyberLockGame';
import { RoyalFlipGame } from './games/batch2/RoyalFlipGame';
import { LuckySevenGame } from './games/batch2/LuckySevenGame';
import { MeteorDropGame } from './games/batch2/MeteorDropGame';
import { CoinStackGame } from './games/batch2/CoinStackGame';

interface CasinoViewProps {
  config: AppConfig;
  lang: Lang;
  user: PublicUser | null;
  activeGame: GameKey | null;
  onSelectGame: (g: GameKey | null) => void;
  onNeedAuth: () => void;
  onOpenDeposit: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (title: string, winRate: number, log: FairnessLog | null) => void;
  fairnessHistory?: FairnessLog[];
}

type Category = 'all' | 'slots' | 'originals' | 'table' | 'instant';
type SortMode = 'featured' | 'maxMult' | 'az';

interface GameMeta {
  key: GameKey;
  category: Exclude<Category, 'all'>;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  maxMult: number;
  maxMultLabel: string;
  image?: string;
}

const GAME_META: GameMeta[] = [
  // Featured & Original 15
  {
    key: 'brickhouse',
    category: 'slots',
    titleEn: 'Brick House Bonanza',
    titleAr: 'بيت الطوب الذهبي',
    descEn: '243 ways · Big Bad Wolf blasts Straw, Wood & Brick houses for multipliers & random jackpots.',
    descAr: '243 طريقة · الذئب يفجّر بيوت القش والخشب والطوب بمضاعفات وجاكبوت عشوائي.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
    image: '/src/assets/images/game_brick_house_slot_1798110203638.jpg',
  },
  {
    key: 'cases',
    category: 'originals',
    titleEn: 'Vault Cases',
    titleAr: 'صناديق الخزنة',
    descEn: 'Spin obsidian mystery cases across 4 volatility tiers up to Vault King.',
    descAr: 'افتح صناديق الخزنة عبر 4 مستويات مخاطرة حتى مضاعف 10,000×.',
    maxMult: 10000,
    maxMultLabel: '10,000×',
  },
  {
    key: 'dragonspin',
    category: 'slots',
    titleEn: 'Dragon Gold',
    titleAr: 'ذهب التنين',
    descEn: 'Imperial 5×3 slot with Fireball Hold bonus multipliers up to 10,000×.',
    descAr: 'سلوت التنين الذهبي بمضاعفات نارية تصل إلى 10,000×.',
    maxMult: 10000,
    maxMultLabel: '10,000×',
  },
  {
    key: 'gemslot',
    category: 'slots',
    titleEn: 'Emerald Olympus',
    titleAr: 'زمرد أوليمبوس',
    descEn: 'Scatter-anywhere 5×3 gems slot with Zeus Lightning Strike multipliers.',
    descAr: 'سلوت الجواهر مع صواعق مضاعفات تصل إلى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
  },
  {
    key: 'pharaoh',
    category: 'slots',
    titleEn: "Pharaoh's Tomb",
    titleAr: 'كنز الفرعون',
    descEn: 'Golden Egyptian 5×3 slot with Scarab Wild multiplier bursts.',
    descAr: 'سلوت فرعوني فاخر بمضاعفات الجعران الذهبي حتى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
  },
  {
    key: 'sweetbomb',
    category: 'slots',
    titleEn: 'Sugar Rush 2026',
    titleAr: 'حلوى الانفجار',
    descEn: 'Glossy 5×3 candy slot packed with Sugar Bomb multipliers.',
    descAr: 'سلوت الحلوى الملونة مع قنابل مضاعفات حتى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
  },
  {
    key: 'bars',
    category: 'originals',
    titleEn: 'Gold Bars',
    titleAr: 'سبائك الذهب',
    descEn: 'Pick up to 5 bars on a 30-cell vault grid for huge hidden multipliers.',
    descAr: 'اختر حتى 5 سبائك على شبكة 30 خانة لاكتشاف المضاعفات المخفية.',
    maxMult: 3000,
    maxMultLabel: '3,000×',
  },
  {
    key: 'neonfruits',
    category: 'slots',
    titleEn: 'Neon 777',
    titleAr: 'نيون 777',
    descEn: 'Classic 3×3 luxury mechanical slot with blazing Neon Nudge multipliers.',
    descAr: 'سلوت 3×3 كلاسيكي بمضاعفات النيون السريعة.',
    maxMult: 2500,
    maxMultLabel: '2,500×',
  },
  {
    key: 'limbo',
    category: 'originals',
    titleEn: 'Limbo',
    titleAr: 'ليمبو',
    descEn: 'Pick any target multiplier up to 5,000× and beat the rocket.',
    descAr: 'اختر المضاعف المستهدف وحقق الفوز الفوري.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
    image: '/src/assets/images/game_limbo_rocket_1798110203031.jpg',
  },
  {
    key: 'plinko',
    category: 'originals',
    titleEn: 'Plinko',
    titleAr: 'بلينكو',
    descEn: '8, 12, or 16 pegged rows with multi-ball drops & Auto Play.',
    descAr: 'لوحة بلينكو 8/12/16 صف مع إسقاط متعدد ولعب تلقائي.',
    maxMult: 1000,
    maxMultLabel: '1,000×',
    image: '/src/assets/images/game_plinko_board_1798110204059.jpg',
  },
  {
    key: 'pump',
    category: 'originals',
    titleEn: 'Pump Balloon',
    titleAr: 'نفخ البالون',
    descEn: 'Inflate the balloon for rising multipliers — cash out before it pops!',
    descAr: 'انفخ البالون وارفع المضاعف واسحب أرباحك قبل الانفجار.',
    maxMult: 1000,
    maxMultLabel: '1,000×',
  },
  {
    key: 'chicken',
    category: 'originals',
    titleEn: 'Chicken Road',
    titleAr: 'طريق التحدي',
    descEn: 'Cross 8 blazing highway lanes across 4 difficulty ladders.',
    descAr: 'اعبر 8 مسارات سريعة واسحب أرباحك في أي لحظة.',
    maxMult: 1000,
    maxMultLabel: '1,000×',
  },
  {
    key: 'coinflip',
    category: 'instant',
    titleEn: 'Turbo Coin Flip',
    titleAr: 'رمي العملة المتتالي',
    descEn: 'Chain consecutive Heads/Tails wins up to 1,000× streak payout.',
    descAr: 'ضاعف أرباحك مع كل رمية عملة صحيحة متتالية.',
    maxMult: 1000,
    maxMultLabel: '1,000×',
  },
  {
    key: 'keno',
    category: 'instant',
    titleEn: 'Keno 40',
    titleAr: 'كينو 40',
    descEn: 'Pick up to 10 lucky numbers and watch 10 balls draw live.',
    descAr: 'اختر حتى 10 أرقام وشاهد السحب المباشر.',
    maxMult: 1000,
    maxMultLabel: '1,000×',
    image: '/src/assets/images/game_keno_spheres_1798222258440.jpg',
  },
  {
    key: 'videopoker',
    category: 'table',
    titleEn: 'Video Poker',
    titleAr: 'فيديو بوكر',
    descEn: 'Jacks or Better 5-card draw · Royal Flush pays 800×!',
    descAr: 'بوكر 5 أوراق مع تثبيت البطاقات · رويال فلاش 800×.',
    maxMult: 800,
    maxMultLabel: '800×',
    image: '/src/assets/images/game_videopoker_royal_1798222258818.jpg',
  },
  {
    key: 'tower',
    category: 'originals',
    titleEn: 'Dragon Tower',
    titleAr: 'برج الجواهر',
    descEn: 'Climb 8 floors avoiding traps · Easy, Medium & Hard ladders.',
    descAr: 'اصعد 8 طوابق وتجنب الفخاخ واسحب أرباحك في أي وقت.',
    maxMult: 300,
    maxMultLabel: '300×',
    image: '/src/assets/images/game_tower_dragon_1798222256690.jpg',
  },
  {
    key: 'mines',
    category: 'originals',
    titleEn: 'Mines 5×5',
    titleAr: 'الألغام 5×5',
    descEn: 'Reveal safe emerald gems and avoid hidden bombs.',
    descAr: 'اكشف الجواهر الآمنة وتجنب القنابل المخفية.',
    maxMult: 250,
    maxMultLabel: '250×',
    image: '/src/assets/images/game_mines_gem_1798107794600.jpg',
  },
  {
    key: 'sicbo',
    category: 'table',
    titleEn: 'Sic Bo',
    titleAr: 'سيك بو',
    descEn: 'Three-dice table with Big/Small, Sums & 180× exact triples.',
    descAr: 'طاولة 3 أحجار نرد بمضاعفات تصل إلى 180× للثلاثي.',
    maxMult: 180,
    maxMultLabel: '180×',
  },
  {
    key: 'slide',
    category: 'originals',
    titleEn: 'Slide',
    titleAr: 'سلايد',
    descEn: 'Pick your target multiplier and watch the glowing reel lock in.',
    descAr: 'اختر هدفك وشاهد شريط المضاعفات يتوقف عند النتيجة.',
    maxMult: 100,
    maxMultLabel: '100×',
  },
  {
    key: 'scratch',
    category: 'instant',
    titleEn: 'Emerald Scratch',
    titleAr: 'بطاقات الكشط',
    descEn: 'Scratch the metallic foil with mouse or touch · Match 3 prizes.',
    descAr: 'اكشط البطاقة المعدنية وطابق 3 رموز فورية.',
    maxMult: 100,
    maxMultLabel: '100×',
    image: '/src/assets/images/game_scratch_gold_1798222259781.jpg',
  },
  {
    key: 'crash',
    category: 'originals',
    titleEn: 'Crash Aviator',
    titleAr: 'كراش أفياتور',
    descEn: 'Climb the multiplier curve and cash out before crash.',
    descAr: 'اصعد مع المضاعف واسحب أرباحك قبل الانهيار.',
    maxMult: 50,
    maxMultLabel: '50×',
    image: '/src/assets/images/game_crash_jet_1798107792923.jpg',
  },
  {
    key: 'diamonds',
    category: 'originals',
    titleEn: 'Diamonds 5',
    titleAr: 'الألماس 5',
    descEn: 'Deal 5 faceted gems — match pairs, trips, or Five of a Kind.',
    descAr: 'طابق 5 جواهر متألقة للحصول على مضاعف حتى 50×.',
    maxMult: 50,
    maxMultLabel: '50×',
  },
  {
    key: 'jackpotwheel',
    category: 'instant',
    titleEn: 'Mega Wheel 54',
    titleAr: 'العجلة الكبرى 54',
    descEn: 'High-res 54-segment money wheel paying up to 41× on 40.',
    descAr: 'عجلة 54 خانة فورية بمضاعفات حتى 41×.',
    maxMult: 41,
    maxMultLabel: '41×',
  },
  {
    key: 'threecard',
    category: 'table',
    titleEn: '3-Card Poker',
    titleAr: 'بوكر 3 أوراق',
    descEn: 'Fast player vs dealer showdown · Mini Royal pays 40×.',
    descAr: 'مواجهة سريعة بثلاث أوراق · ميني رويال 40×.',
    maxMult: 40,
    maxMultLabel: '40×',
  },
  {
    key: 'roulette',
    category: 'table',
    titleEn: 'European Roulette',
    titleAr: 'الروليت الأوروبي',
    descEn: 'Single-zero 37-pocket wheel with Red/Black, Dozens & Straight 36×.',
    descAr: 'عجلة أوروبية بصفر واحد مع جميع خيارات الرهان.',
    maxMult: 36,
    maxMultLabel: '36×',
    image: '/src/assets/images/game_roulette_wheel_1798110204582.jpg',
  },
  {
    key: 'penalty',
    category: 'instant',
    titleEn: 'Penalty Shootout',
    titleAr: 'ركلات الترجيح',
    descEn: 'Beat the keeper across 5 shots for a 30× perfect streak.',
    descAr: 'سجل 5 ركلات ترجيح متتالية لمضاعف 30×.',
    maxMult: 30,
    maxMultLabel: '30×',
  },
  {
    key: 'dice',
    category: 'originals',
    titleEn: 'Over / Under Dice',
    titleAr: 'النرد فوق / تحت',
    descEn: 'Precision 0–100 slider with instant multiplier control.',
    descAr: 'شريط 0–100 دقيق مع تحكم كامل بالمضاعف.',
    maxMult: 18,
    maxMultLabel: '18×',
    image: '/src/assets/images/game_dice_emerald_1798110204210.jpg',
  },
  {
    key: 'hilo',
    category: 'table',
    titleEn: 'Hi-Lo Cards',
    titleAr: 'أعلى أو أقل',
    descEn: 'Guess Higher, Lower, or Same Rank to build a massive streak.',
    descAr: 'خمن أعلى أو أقل أو نفس الرقم لمضاعفة أرباحك.',
    maxMult: 12,
    maxMultLabel: '12×+',
    image: '/src/assets/images/game_hilo_cards_1798222257537.jpg',
  },
  {
    key: 'dragontiger',
    category: 'table',
    titleEn: 'Dragon Tiger',
    titleAr: 'التنين والنمر',
    descEn: 'Ultra-fast two-card battle with 11× Tie and live Bead Road.',
    descAr: 'مواجهة بطاقتين سريعة مع تعادل 11× وسجل النتائج.',
    maxMult: 11,
    maxMultLabel: '11×',
  },
  {
    key: 'war',
    category: 'table',
    titleEn: 'Casino War',
    titleAr: 'حرب البطاقات',
    descEn: 'Classic high-card duel against the dealer · War Tie pays 10×.',
    descAr: 'مبارزة أعلى بطاقة ضد الموزع · التعادل 10×.',
    maxMult: 10,
    maxMultLabel: '10×',
  },
  {
    key: 'baccarat',
    category: 'table',
    titleEn: 'Baccarat',
    titleAr: 'باكاراه',
    descEn: 'Classic Punto Banco table · Player, Banker & 9× Tie.',
    descAr: 'طاولة باكاراه كلاسيكية مع سجل النتائج المباشر.',
    maxMult: 9,
    maxMultLabel: '9×',
    image: '/src/assets/images/game_baccarat_table_1798222258320.jpg',
  },
  {
    key: 'cups',
    category: 'instant',
    titleEn: 'Shell Cups',
    titleAr: 'أكواب اللؤلؤة',
    descEn: 'Pick 1 of 3 obsidian cups to reveal the hidden golden pearl.',
    descAr: 'اختر الكوب الصحيح واكشف اللؤلؤة الذهبية.',
    maxMult: 2.88,
    maxMultLabel: '2.88×',
  },
  {
    key: 'blackjack',
    category: 'table',
    titleEn: 'Blackjack 21',
    titleAr: 'بلاك جاك 21',
    descEn: 'Classic Hit, Stand & Double Down table paying 3:2 on Blackjack.',
    descAr: 'طاولة بلاك جاك كلاسيكية مع السحب والمضاعفة.',
    maxMult: 2.5,
    maxMultLabel: '2.5×',
    image: '/src/assets/images/game_blackjack_table_1798110206103.jpg',
  },
  {
    key: 'wheel',
    category: 'originals',
    titleEn: 'Lucky Wheel & Coin',
    titleAr: 'العجلة والعملة',
    descEn: 'Instant 10-segment wheel and fast coin flip arcade.',
    descAr: 'عجلة 10 خانات فورية ولعبة رمي العملة.',
    maxMult: 2.4,
    maxMultLabel: '2.4×',
    image: '/src/assets/images/game_wheel_coin_1798107794799.jpg',
  },
  {
    key: 'rockpaper',
    category: 'instant',
    titleEn: 'RPS Arena',
    titleAr: 'حجر ورقة مقص',
    descEn: 'Instant Rock Paper Scissors duel paying 1.96× on win.',
    descAr: 'مواجهة سريعة حجر ورقة مقص بعائد فوري 1.96×.',
    maxMult: 1.96,
    maxMultLabel: '1.96×',
  },
  // 20 New 2026 Games (Batch 2 — 35 → 55 Total)
  {
    key: 'wheelofgold',
    category: 'instant',
    titleEn: 'Royal Wheel X',
    titleAr: 'العجلة الملكية X',
    descEn: 'Dual counter-rotating golden wheels multiplying up to 10,000×.',
    descAr: 'عجلتان ذهبيتان متعاكستان تضاعفان أرباحك حتى 10,000×.',
    maxMult: 10000,
    maxMultLabel: '10,000×',
  },
  {
    key: 'crystalrush',
    category: 'slots',
    titleEn: 'Crystal Rush 6×4',
    titleAr: 'اندفاع الكريستال',
    descEn: '6×4 scatter crystal cabinet with Crystal Cascade multipliers up to 10,000×.',
    descAr: 'سلوت كريستال 6×4 بمضاعفات متتالية حتى 10,000×.',
    maxMult: 10000,
    maxMultLabel: '10,000×',
    image: '/src/assets/images/slot_crystal_rush_1798227056006.jpg',
  },
  {
    key: 'aztecgold',
    category: 'slots',
    titleEn: 'Aztec Sun Gold',
    titleAr: 'ذهب الأزتك',
    descEn: 'Ancient temple 5×3 cabinet with Sun Medallion multiplier bursts.',
    descAr: 'سلوت الأزتك الذهبي بمضاعفات ميدالية الشمس حتى 10,000×.',
    maxMult: 10000,
    maxMultLabel: '10,000×',
    image: '/src/assets/images/slot_aztec_gold_1798227057697.jpg',
  },
  {
    key: 'pirateslot',
    category: 'slots',
    titleEn: 'Kraken Riches',
    titleAr: 'كنوز الكراكن',
    descEn: 'High-seas 5×3 luxury slot featuring Kraken Cannon multipliers.',
    descAr: 'سلوت القراصنة الفاخر مع مدفع الكراكن حتى 8,000×.',
    maxMult: 8000,
    maxMultLabel: '8,000×',
    image: '/src/assets/images/slot_kraken_riches_1798227056989.jpg',
  },
  {
    key: 'spartans',
    category: 'slots',
    titleEn: 'Spartan Valor',
    titleAr: 'شجاعة سبارتا',
    descEn: 'Bronze shield 5×3 slot packed with Shield Wall bonus strikes.',
    descAr: 'سلوت سبارتا البرونزي بمضاعفات جدار الدروع حتى 8,000×.',
    maxMult: 8000,
    maxMultLabel: '8,000×',
    image: '/src/assets/images/slot_spartan_valor_1798227057369.jpg',
  },
  {
    key: 'wolfhowl',
    category: 'slots',
    titleEn: 'Wolf Howl Night',
    titleAr: 'عواء الذئب',
    descEn: 'Moonlit forest 5×3 slot with Full Moon multiplier howling wins.',
    descAr: 'سلوت الذئب تحت ضوء القمر بمضاعفات تصل إلى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
    image: '/src/assets/images/slot_wolf_howl_1798227057321.jpg',
  },
  {
    key: 'cyberneon',
    category: 'slots',
    titleEn: 'Cyber Neon 2099',
    titleAr: 'سايبر نيون',
    descEn: 'Futuristic Tokyo 5×3 slot with Overclock neon multipliers.',
    descAr: 'سلوت مستقبلي بأضواء النيون ومضاعفات حتى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
    image: '/src/assets/images/slot_cyber_neon_1798227058400.jpg',
  },
  {
    key: 'rocketladder',
    category: 'originals',
    titleEn: 'Orbit Ladder',
    titleAr: 'سلم المدار',
    descEn: 'Ascend 10 plasma rungs across 3 risk modes up to 5,000×.',
    descAr: 'اصعد 10 درجات مدارية عبر 3 مستويات مخاطرة حتى 5,000×.',
    maxMult: 5000,
    maxMultLabel: '5,000×',
  },
  {
    key: 'goldmine',
    category: 'originals',
    titleEn: 'Gold Rush Mine',
    titleAr: 'منجم الذهب',
    descEn: 'Strike 10 subterranean gold veins with pickaxe animations up to 2,000×.',
    descAr: 'اضرب 10 عروق ذهبية وتجنب الانهيار حتى مضاعف 2,000×.',
    maxMult: 2000,
    maxMultLabel: '2,000×',
  },
  {
    key: 'numberguess',
    category: 'originals',
    titleEn: 'Cyber Lock',
    titleAr: 'القفل السيبراني',
    descEn: 'Rotary vault safe-cracker with 1, 2, or 3-digit PIN modes up to 900×.',
    descAr: 'اكسر رمز الخزنة من 1 أو 2 أو 3 أرقام حتى 900×.',
    maxMult: 900,
    maxMultLabel: '900×',
  },
  {
    key: 'balloonpop',
    category: 'instant',
    titleEn: 'Sky Balloon Pop',
    titleAr: 'فرقعة البالونات',
    descEn: 'Fire at 1 of 6 drifting sky balloons to reveal up to 500×.',
    descAr: 'صوّب نحو أحد البالونات الستة واكشف مضاعف حتى 500×.',
    maxMult: 500,
    maxMultLabel: '500×',
  },
  {
    key: 'darts',
    category: 'instant',
    titleEn: 'Bullseye Darts',
    titleAr: 'رمي السهام',
    descEn: '60fps regulation dartboard — Inner Bullseye pays 500×.',
    descAr: 'لوحة سهام حقيقية · إصابة المركز الداخلي تمنح 500×.',
    maxMult: 500,
    maxMultLabel: '500×',
  },
  {
    key: 'coincascade',
    category: 'originals',
    titleEn: 'Golden Coin Stack',
    titleAr: 'برج العملات الذهبية',
    descEn: 'Stack 10 balancing gold coins higher and higher up to 500×.',
    descAr: 'كوّم 10 عملات ذهبية متوازنة واسحب أرباحك حتى 500×.',
    maxMult: 500,
    maxMultLabel: '500×',
  },
  {
    key: 'luckyseven',
    category: 'table',
    titleEn: 'Triple Crystal Dice',
    titleAr: 'النرد الكريستالي الثلاثي',
    descEn: 'Roll 3 glossy crystal dice · Under, Over, Middle & 34× Triple.',
    descAr: 'ارمِ 3 أحجار نرد كريستالية · الثلاثي يدفع 34×.',
    maxMult: 34,
    maxMultLabel: '34×',
  },
  {
    key: 'bowling',
    category: 'instant',
    titleEn: 'Neon Bowling',
    titleAr: 'بولينج النيون',
    descEn: 'Cosmic alley bowling lane · Golden Strike pays 100×.',
    descAr: 'صالة بولينج مضيئة · الضربة الذهبية تدفع 100×.',
    maxMult: 100,
    maxMultLabel: '100×',
  },
  {
    key: 'treasurechest',
    category: 'originals',
    titleEn: 'Pirate Chests',
    titleAr: 'صناديق القراصنة',
    descEn: 'Dive 6 ocean depths picking brass chests with 2.5× bonus flashes.',
    descAr: 'اغص عبر 6 أعماق واختر الصندوق الرابح بمضاعفة مفاجئة.',
    maxMult: 70,
    maxMultLabel: '70×',
  },
  {
    key: 'colorwheel',
    category: 'instant',
    titleEn: 'Prism Spin',
    titleAr: 'عجلة المنشور',
    descEn: 'Fast 16-segment neon color wheel — Gold segment hits 15×.',
    descAr: 'عجلة ألوان نيون سريعة · الذهبي يمنح 15×.',
    maxMult: 15,
    maxMultLabel: '15×',
  },
  {
    key: 'spacecrash',
    category: 'originals',
    titleEn: 'Meteor Drop',
    titleAr: 'سقوط النيازك',
    descEn: 'Dodge falling meteors across 8 waves and 4 lanes up to 42×.',
    descAr: 'تجنب النيازك عبر 8 موجات و4 مسارات حتى 42×.',
    maxMult: 42,
    maxMultLabel: '42×',
  },
  {
    key: 'flipcard',
    category: 'table',
    titleEn: 'Royal Flip',
    titleAr: 'القلب الملكي',
    descEn: 'Luxury 3D velvet card flip · Red, Black or 22× Golden Joker.',
    descAr: 'اقلب الورقة المخملية ثلاثية الأبعاد · الجوكر يدفع 22×.',
    maxMult: 22,
    maxMultLabel: '22×',
  },
  {
    key: 'horserace',
    category: 'instant',
    titleEn: 'Derby Sprint',
    titleAr: 'سباق الخيول',
    descEn: 'Live 6-lane turf sprint with photo finish & odds up to 20×.',
    descAr: 'سباق خيول مباشر من 6 مسارات ومضاعفات حتى 20×.',
    maxMult: 20,
    maxMultLabel: '20×',
  },
];

function getGameConfig(config: AppConfig, key: GameKey) {
  if (key === 'crash' || key === 'mines' || key === 'dice' || key === 'wheel') {
    return config.games[key];
  }
  return { enabled: true, winRate: config.games.crash.winRate, minBet: 5, maxBet: 10000 };
}

function GameCoverImage({
  gameKey,
  alt,
  disabled,
}: {
  gameKey: GameKey;
  alt: string;
  disabled: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = GAME_COVERS[gameKey];
  if (!src || failed) {
    return <NewGameArtwork gameKey={gameKey} />;
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110 ${
        GAME_COVER_CLASS[gameKey] ?? ''
      } ${disabled ? 'opacity-35 grayscale' : ''}`}
    />
  );
}

export function CasinoView({
  config,
  lang,
  user,
  activeGame,
  onSelectGame,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
  fairnessHistory = [],
}: CasinoViewProps) {
  const [category, setCategory] = useState<Category>('all');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [lastFairnessLog, setLastFairnessLog] = useState<FairnessLog | null>(null);

  if (activeGame) {
    const meta = GAME_META.find((g) => g.key === activeGame) ?? GAME_META[0];
    const gCfg = getGameConfig(config, meta.key);
    const gameTitle = lang === 'ar' ? meta.titleAr : meta.titleEn;
    const commonProps = {
      lang,
      user,
      onNeedAuth,
      onOpenDeposit,
      onBalanceUpdate,
      // Record fairness log silently so gameplay is NEVER interrupted by a popup after each round.
      // Players can open the Provably Fair verifier anytime via the shield button.
      onOpenFairness: (log: FairnessLog | null) => {
        if (log) setLastFairnessLog(log);
      },
    };

    return (
      <div className="space-y-3 animate-pb-fade-up">
        <div className="flex items-center justify-between gap-2 pb-glass-panel rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2">
          <button
            type="button"
            onClick={() => onSelectGame(null)}
            className="h-9 px-2.5 sm:px-3.5 rounded-xl pb-btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'الألعاب' : 'All Games'}</span>
          </button>

          <div className="flex flex-col items-center text-center min-w-0 flex-1 px-1">
            <h2 className="font-display text-sm sm:text-base font-extrabold text-white truncate max-w-full tracking-tight leading-tight">
              {gameTitle}
            </h2>
            <div className="flex items-center gap-1 text-[10px] font-mono-num font-bold text-amber-300 leading-tight">
              <Trophy className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{meta.maxMultLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {user && (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="h-9 ps-2.5 sm:ps-3 pe-1 rounded-full pb-control-well hover:border-emerald-400/50 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <span className="font-mono-num text-[11px] sm:text-xs font-bold text-white whitespace-nowrap">
                  {formatEgp(user.balanceEgp)}
                </span>
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-400 text-[#032116] flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenFairness(gameTitle, gCfg.winRate, lastFairnessLog)}
              title={lang === 'ar' ? 'فحص العدالة' : 'Provably Fair'}
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-xl pb-btn-secondary text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className="hidden md:inline">{lang === 'ar' ? 'العدالة' : 'Fairness'}</span>
            </button>
          </div>
        </div>

        <div dir="ltr" className="text-start">
          {!gCfg.enabled ? (
            <div className="rounded-2xl pb-glass-panel p-10 text-center space-y-2">
              <div className="text-lg font-bold text-white">Game Temporarily Paused</div>
              <p className="text-xs text-slate-400">The owner has temporarily disabled this game.</p>
            </div>
          ) : meta.key === 'brickhouse' ? (
            <BrickHouseSlotGame {...commonProps} />
          ) : meta.key === 'crash' ? (
            <CrashGame {...commonProps} winRate={gCfg.winRate} minBet={gCfg.minBet} maxBet={gCfg.maxBet} />
          ) : meta.key === 'mines' ? (
            <MinesGame {...commonProps} winRate={gCfg.winRate} minBet={gCfg.minBet} maxBet={gCfg.maxBet} />
          ) : meta.key === 'dice' ? (
            <DiceGame {...commonProps} winRate={gCfg.winRate} minBet={gCfg.minBet} maxBet={gCfg.maxBet} />
          ) : meta.key === 'wheel' ? (
            <WheelCoinGame {...commonProps} winRate={gCfg.winRate} minBet={gCfg.minBet} maxBet={gCfg.maxBet} />
          ) : meta.key === 'limbo' ? (
            <LimboGame {...commonProps} winRate={gCfg.winRate} />
          ) : meta.key === 'plinko' ? (
            <PlinkoGame {...commonProps} />
          ) : meta.key === 'roulette' ? (
            <RouletteGame {...commonProps} />
          ) : meta.key === 'blackjack' ? (
            <BlackjackGame {...commonProps} />
          ) : meta.key === 'hilo' ? (
            <HiLoGame {...commonProps} />
          ) : meta.key === 'tower' ? (
            <TowerGame {...commonProps} />
          ) : meta.key === 'keno' ? (
            <KenoGame {...commonProps} />
          ) : meta.key === 'baccarat' ? (
            <BaccaratGame {...commonProps} />
          ) : meta.key === 'videopoker' ? (
            <VideoPokerGame {...commonProps} />
          ) : meta.key === 'scratch' ? (
            <ScratchGame {...commonProps} />
          ) : meta.key === 'pump' ? (
            <PumpGame {...commonProps} />
          ) : meta.key === 'cases' ? (
            <CasesGame {...commonProps} />
          ) : meta.key === 'bars' ? (
            <BarsGame {...commonProps} />
          ) : meta.key === 'diamonds' ? (
            <DiamondsGame {...commonProps} />
          ) : meta.key === 'chicken' ? (
            <ChickenGame {...commonProps} />
          ) : meta.key === 'slide' ? (
            <SlideGame {...commonProps} />
          ) : meta.key === 'jackpotwheel' ? (
            <MegaWheelGame {...commonProps} />
          ) : meta.key === 'coinflip' ? (
            <TurboCoinGame {...commonProps} />
          ) : meta.key === 'cups' ? (
            <ShellCupsGame {...commonProps} />
          ) : meta.key === 'penalty' ? (
            <PenaltyGame {...commonProps} />
          ) : meta.key === 'rockpaper' ? (
            <RpsGame {...commonProps} />
          ) : meta.key === 'dragontiger' ? (
            <DragonTigerGame {...commonProps} />
          ) : meta.key === 'threecard' ? (
            <ThreeCardPokerGame {...commonProps} />
          ) : meta.key === 'war' ? (
            <CasinoWarGame {...commonProps} />
          ) : meta.key === 'sicbo' ? (
            <SicBoGame {...commonProps} />
          ) : meta.key === 'balloonpop' ? (
            <BalloonPopGame {...commonProps} />
          ) : meta.key === 'goldmine' ? (
            <GoldMineGame {...commonProps} />
          ) : meta.key === 'treasurechest' ? (
            <TreasureChestGame {...commonProps} />
          ) : meta.key === 'rocketladder' ? (
            <OrbitLadderGame {...commonProps} />
          ) : meta.key === 'wheelofgold' ? (
            <RoyalWheelGame {...commonProps} />
          ) : meta.key === 'darts' ? (
            <DartsGame {...commonProps} />
          ) : meta.key === 'bowling' ? (
            <BowlingGame {...commonProps} />
          ) : meta.key === 'horserace' ? (
            <HorseRaceGame {...commonProps} />
          ) : meta.key === 'colorwheel' ? (
            <PrismSpinGame {...commonProps} />
          ) : meta.key === 'numberguess' ? (
            <CyberLockGame {...commonProps} />
          ) : meta.key === 'flipcard' ? (
            <RoyalFlipGame {...commonProps} />
          ) : meta.key === 'luckyseven' ? (
            <LuckySevenGame {...commonProps} />
          ) : meta.key === 'spacecrash' ? (
            <MeteorDropGame {...commonProps} />
          ) : meta.key === 'coincascade' ? (
            <CoinStackGame {...commonProps} />
          ) : (
            <ThemedSlotGame slotId={meta.key} {...commonProps} />
          )}
        </div>
      </div>
    );
  }

  const normQuery = searchQuery.trim().toLowerCase();
  const filtered = GAME_META.filter((g) => {
    const catMatch = category === 'all' || g.category === category;
    if (!catMatch) return false;
    if (!normQuery) return true;
    return (
      g.titleEn.toLowerCase().includes(normQuery) ||
      g.titleAr.toLowerCase().includes(normQuery) ||
      g.maxMultLabel.toLowerCase().includes(normQuery) ||
      g.category.toLowerCase().includes(normQuery)
    );
  });

  const shownGames = [...filtered].sort((a, b) => {
    if (sortMode === 'maxMult') return b.maxMult - a.maxMult;
    if (sortMode === 'az') return a.titleEn.localeCompare(b.titleEn);
    return 0;
  });

  const featured = GAME_META[0];
  const counts = {
    all: GAME_META.length,
    slots: GAME_META.filter((g) => g.category === 'slots').length,
    originals: GAME_META.filter((g) => g.category === 'originals').length,
    table: GAME_META.filter((g) => g.category === 'table').length,
    instant: GAME_META.filter((g) => g.category === 'instant').length,
  };

  // Real VIP tier progress computed strictly from actual settled bets in fairnessHistory
  const totalWagered = fairnessHistory.reduce((sum, l) => sum + (Number(l.betAmount) || 0), 0);
  const vipTiers = [
    { name: 'Bronze', target: 500 },
    { name: 'Silver', target: 2500 },
    { name: 'Gold', target: 10000 },
    { name: 'Platinum', target: 50000 },
    { name: 'Diamond', target: 200000 },
  ];
  const currentTierIdx = vipTiers.findIndex((t) => totalWagered < t.target);
  const nextTier = currentTierIdx === -1 ? vipTiers[vipTiers.length - 1] : vipTiers[currentTierIdx];
  const prevTarget = currentTierIdx > 0 ? vipTiers[currentTierIdx - 1].target : 0;
  const vipTierLabel = currentTierIdx === -1 ? 'Diamond' : currentTierIdx === 0 ? 'Unranked' : vipTiers[currentTierIdx - 1].name;
  const vipPct =
    currentTierIdx === -1
      ? 100
      : Math.min(100, Math.max(0, Math.round(((totalWagered - prevTarget) / (nextTier.target - prevTarget)) * 100)));

  return (
    <div className="space-y-5 animate-pb-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {lang === 'ar' ? 'الكازينو والألعاب الفورية' : 'Casino & Instant Games'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {lang === 'ar'
              ? `${GAME_META.length} لعبة فورية موثقة · مضاعفات تصل إلى 10,000× مع رسوم متحركة سلسة.`
              : `${GAME_META.length} provably fair instant games, slots & tables · Max multipliers up to 10,000×.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenFairness('Playbet Originals', config.games.crash.winRate, null)}
          className="h-10 px-4 rounded-xl pb-btn-secondary text-xs font-semibold text-emerald-300 flex items-center gap-2 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          {lang === 'ar' ? 'فحص العدالة' : 'Fairness Check'}
        </button>
      </div>

      {/* Featured Spotlight: Brick House Bonanza */}
      {(category === 'all' || category === 'slots') && !normQuery && (
        <button
          type="button"
          onClick={() => onSelectGame(featured.key)}
          className="group pb-card-interactive pb-card-sheen relative w-full rounded-3xl overflow-hidden border border-amber-300/35 bg-[#090e14] min-h-[200px] sm:min-h-[228px] flex items-end text-start cursor-pointer shadow-[0_28px_56px_-24px_rgba(0,0,0,0.9)]"
        >
          <img
            src={GAME_COVERS[featured.key]}
            alt={featured.titleEn}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070b10]/96 via-[#070b10]/72 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070b10]/90 via-transparent to-transparent" />
          <div className="relative z-10 p-5 sm:p-8 max-w-xl space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300 tracking-wider uppercase">
              <span>{lang === 'ar' ? 'اللعبة المميزة' : 'Featured Slot'}</span>
              <span className="opacity-45">·</span>
              <span>Wolf Blast</span>
              <span className="opacity-45">·</span>
              <span>Max {featured.maxMultLabel}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight tracking-tight">
              {lang === 'ar' ? featured.titleAr : featured.titleEn}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed">
              {lang === 'ar' ? featured.descAr : featured.descEn}
            </p>
            <div className="pt-1.5 flex items-center gap-4">
              <span className="inline-flex h-11 px-6 rounded-2xl pb-btn-primary font-display font-black text-xs tracking-wide items-center gap-2">
                <Play className="w-3.5 h-3.5 fill-current" />
                {lang === 'ar' ? 'العب الآن' : 'PLAY SLOT'}
              </span>
              <span className="text-xs font-semibold text-amber-200/90">
                Buy Bonus · 100× / 200×
              </span>
            </div>
          </div>
        </button>
      )}

      {/* Search + Category + Sort Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="pb-control-well inline-flex items-center gap-1 p-1 rounded-2xl overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: lang === 'ar' ? `الكل (${counts.all})` : `All (${counts.all})` },
              { id: 'originals', label: lang === 'ar' ? `الأصلية (${counts.originals})` : `Originals (${counts.originals})` },
              { id: 'slots', label: lang === 'ar' ? `سلوتس (${counts.slots})` : `Slots (${counts.slots})` },
              { id: 'table', label: lang === 'ar' ? `طاولة (${counts.table})` : `Table (${counts.table})` },
              { id: 'instant', label: lang === 'ar' ? `فورية (${counts.instant})` : `Instant (${counts.instant})` },
            ] as const
          ).map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="pb-control-well inline-flex items-center gap-1 p-1 rounded-2xl">
            {(
              [
                { id: 'featured', label: lang === 'ar' ? 'مميز' : 'Featured' },
                { id: 'maxMult', label: lang === 'ar' ? 'الأعلى' : 'Max Mult' },
                { id: 'az', label: 'A–Z' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSortMode(s.id)}
                className={`h-9 px-3 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                  sortMode === s.id
                    ? 'bg-amber-400/18 text-amber-200 border border-amber-300/40'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="pb-control-well rounded-2xl px-3.5 flex items-center gap-2 flex-1 sm:w-64 sm:flex-none focus-within:border-emerald-400/50 transition-colors">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? `ابحث في ${GAME_META.length} لعبة...` : `Search ${GAME_META.length} games...`}
              className="w-full h-11 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Real VIP Progress Bar */}
      {user && (
        <div className="pb-glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <span>{user.displayName}</span>
                <span className="text-[11px] font-semibold text-amber-300">· {vipTierLabel}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono-num">
                {formatEgp(totalWagered)} / {formatEgp(nextTier.target)} EGP {lang === 'ar' ? 'للمستوى التالي' : `to ${nextTier.name}`}
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-[180px] max-w-sm space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
              <span>{lang === 'ar' ? 'تقدم VIP' : 'VIP Progress'}</span>
              <span className="text-emerald-300 font-bold">{vipPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-500"
                style={{ width: `${vipPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* All 55 Games Grid with Staggered Smooth Entrances & Max Multiplier Readout */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {shownGames.map((game, idx) => {
          const gCfg = getGameConfig(config, game.key);
          return (
            <button
              key={game.key}
              type="button"
              onClick={() => onSelectGame(game.key)}
              style={{ animationDelay: `${Math.min(idx, 12) * 32}ms` }}
              className="group animate-pb-stagger pb-card-interactive pb-card-sheen relative aspect-[4/3] rounded-2xl bg-[#070b10] border border-white/[0.08] hover:border-emerald-400/60 overflow-hidden text-start shadow-[0_18px_36px_-18px_rgba(0,0,0,0.9)] cursor-pointer"
            >
              <GameCoverImage gameKey={game.key} alt={game.titleEn} disabled={!gCfg.enabled} />
              <div className="absolute inset-0 bg-gradient-to-t from-[#05080c] via-[#05080c]/40 to-transparent" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{ boxShadow: 'inset 0 0 0 1px rgba(52,211,153,0.45), inset 0 -44px 60px -30px rgba(16,185,129,0.28)' }}
              />

              {!gCfg.enabled && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-bold text-amber-300 z-20">
                  Paused
                </div>
              )}

              <div className="relative z-10 h-full p-3.5 sm:p-4 flex flex-col justify-end">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-mono-num font-bold tracking-wide text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                    Max {game.maxMultLabel}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                    {lang === 'ar' ? game.titleAr : game.titleEn}
                  </h3>
                  <div className="pt-0.5 flex items-center justify-between gap-2 text-[11px] text-white/85">
                    <span className="inline-flex items-center gap-1 font-bold group-hover:text-emerald-300 transition-colors">
                      <Play className="w-3 h-3 fill-current" />
                      {gCfg.enabled ? (lang === 'ar' ? 'العب' : 'Play') : 'Disabled'}
                    </span>
                    <span className="text-[10px] capitalize text-slate-400">{game.category}</span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {shownGames.length === 0 && (
        <div className="pb-stat-strip rounded-2xl p-8 text-center text-xs text-slate-400">
          {lang === 'ar' ? 'لا توجد ألعاب مطابقة لبحثك.' : 'No games match your search.'}
        </div>
      )}

      {/* Real Verified Bets Feed */}
      {fairnessHistory.length > 0 && (
        <div className="pb-glass-panel rounded-3xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
            <h3 className="font-display text-sm font-extrabold text-white">
              {lang === 'ar' ? 'أحدث رهاناتك الموثقة' : 'My Recent Verified Bets'}
            </h3>
            <span className="text-[11px] font-mono-num text-slate-400">
              {fairnessHistory.length} {lang === 'ar' ? 'جولة' : 'rounds'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-white/[0.05]">
                  <th className="py-2.5 px-4 text-start font-semibold">{lang === 'ar' ? 'اللعبة' : 'Game'}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{lang === 'ar' ? 'الرهان' : 'Bet'}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{lang === 'ar' ? 'المضاعف' : 'Mult'}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{lang === 'ar' ? 'العائد' : 'Payout'}</th>
                  <th className="py-2.5 px-4 text-end font-semibold">{lang === 'ar' ? 'فحص' : 'Verify'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {fairnessHistory.slice(0, 10).map((b) => (
                  <tr key={b.id} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-white uppercase">{b.game}</td>
                    <td className="py-2.5 px-3 text-end font-mono-num text-slate-300">{formatEgp(b.betAmount)}</td>
                    <td className={`py-2.5 px-3 text-end font-mono-num font-bold ${b.won ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {b.multiplier.toFixed(2)}×
                    </td>
                    <td className={`py-2.5 px-3 text-end font-mono-num font-bold ${b.won ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {b.won ? `+${formatEgp(b.payoutAmount)}` : '0.00'}
                    </td>
                    <td className="py-2.5 px-4 text-end">
                      <button
                        type="button"
                        onClick={() => onOpenFairness(b.game.toUpperCase(), b.winRatePct, b)}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
