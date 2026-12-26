import { useState, useEffect, useRef } from 'react';
import { Play, RotateCw, ShieldCheck, Sparkles, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import { apiRequest, formatEgp } from '../../../lib/api';
import type { ThemedSlotId, ThemedSlotResult } from '../../../lib/engines';
import type { Batch2SlotId } from '../../../lib/batch2Engines';
import { sfx } from '../../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../../types';
import { GameBetBar } from '../GameBetBar';
import { SlotSymbolArt, type CabinetTheme } from './SlotSymbolArt';

type AnySlotId = ThemedSlotId | Batch2SlotId;

interface Props {
  slotId: AnySlotId;
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

interface SlotSymbolDef {
  code: string;
  name: string;
  icon: string;
  bgGrad: string;
  borderCol: string;
  glowCol: string;
  payoutBadge: string;
}

interface SlotThemeCfg {
  nameEn: string;
  nameAr: string;
  subtitleEn: string;
  subtitleAr: string;
  endpoint: '/api/games/themed-slot/spin' | '/api/games/b2-slot/spin';
  cabinetTheme: CabinetTheme;
  cabinetBg: string;
  frameBorder: string;
  accentHex: string;
  accentGlow: string;
  btnGrad: string;
  btnText: string;
  maxMult: string;
  cols: number;
  rows: number;
  featureName: string;
  buyBonusTitle: string;
  buyBonusDesc: string;
  symbols: SlotSymbolDef[];
}

const ALL_THEMES: Record<AnySlotId, SlotThemeCfg> = {
  gemslot: {
    nameEn: 'Emerald Olympus',
    nameAr: 'زمرد أوليمبوس',
    subtitleEn: 'Zeus Scatter Multipliers',
    subtitleAr: 'مضاعفات صواعق زيوس',
    endpoint: '/api/games/themed-slot/spin',
    cabinetTheme: 'olympus',
    cabinetBg: 'from-[#071d33] via-[#09152b] to-[#030812]',
    frameBorder: 'border-cyan-400/80',
    accentHex: '#38BDF8',
    accentGlow: 'rgba(56,189,248,0.4)',
    btnGrad: 'from-cyan-400 via-sky-500 to-blue-700',
    btnText: 'text-slate-950',
    maxMult: '5,000×',
    cols: 5,
    rows: 3,
    featureName: 'Zeus Lightning Strike',
    buyBonusTitle: 'Buy Zeus Free Spins',
    buyBonusDesc: 'Guaranteed 10 Free Spins with Zeus Lightning Multipliers up to 500×!',
    symbols: [
      { code: 'A', name: 'Thunderbolt', icon: '', bgGrad: '', borderCol: '', glowCol: '#38bdf8', payoutBadge: '500×' },
      { code: 'B', name: 'Zeus Crown', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '250×' },
      { code: 'C', name: 'Sapphire', icon: '', bgGrad: '', borderCol: '', glowCol: '#60a5fa', payoutBadge: '100×' },
      { code: 'D', name: 'Chalice', icon: '', bgGrad: '', borderCol: '', glowCol: '#34d399', payoutBadge: '50×' },
      { code: 'E', name: 'Amphora', icon: '', bgGrad: '', borderCol: '', glowCol: '#a78bfa', payoutBadge: '25×' },
      { code: 'F', name: 'Aegis Shield', icon: '', bgGrad: '', borderCol: '', glowCol: '#818cf8', payoutBadge: '15×' },
    ],
  },
  pharaoh: {
    nameEn: "Pharaoh's Tomb",
    nameAr: 'كنز الفرعون',
    subtitleEn: 'Golden Scarab Chamber',
    subtitleAr: 'غرفة الجعران الذهبي',
    endpoint: '/api/games/themed-slot/spin',
    cabinetTheme: 'pharaoh',
    cabinetBg: 'from-[#201606] via-[#120e07] to-[#070604]',
    frameBorder: 'border-amber-400/35',
    accentHex: '#FACC15',
    accentGlow: 'rgba(250,204,21,0.32)',
    btnGrad: 'from-amber-300 via-amber-500 to-amber-700',
    btnText: 'text-amber-950',
    maxMult: '5,000×',
    cols: 5,
    rows: 3,
    featureName: 'Scarab Wild Bursts',
    buyBonusTitle: 'Buy Pharaoh Gold Bonus',
    buyBonusDesc: 'Instant 10 Free Spins with Expanding Scarab Wilds on all reels!',
    symbols: [
      { code: 'A', name: 'Gold Scarab', icon: '', bgGrad: '', borderCol: '', glowCol: '#fde047', payoutBadge: '500×' },
      { code: 'B', name: 'Pharaoh Mask', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '250×' },
      { code: 'C', name: 'Eye of Horus', icon: '', bgGrad: '', borderCol: '', glowCol: '#2dd4bf', payoutBadge: '100×' },
      { code: 'D', name: 'Golden Ankh', icon: '', bgGrad: '', borderCol: '', glowCol: '#fbbf24', payoutBadge: '50×' },
      { code: 'E', name: 'Canopic Jar', icon: '', bgGrad: '', borderCol: '', glowCol: '#fb923c', payoutBadge: '25×' },
      { code: 'F', name: 'Pyramid', icon: '', bgGrad: '', borderCol: '', glowCol: '#d97706', payoutBadge: '15×' },
    ],
  },
  neonfruits: {
    nameEn: 'Neon 777',
    nameAr: 'نيون 777',
    subtitleEn: 'Classic Vegas Mechanical',
    subtitleAr: 'سلوت فيغاس الكلاسيكي',
    endpoint: '/api/games/themed-slot/spin',
    cabinetTheme: 'neon',
    cabinetBg: 'from-[#260922] via-[#13081f] to-[#08040d]',
    frameBorder: 'border-fuchsia-400/35',
    accentHex: '#E879F9',
    accentGlow: 'rgba(232,121,249,0.32)',
    btnGrad: 'from-fuchsia-400 via-pink-500 to-rose-600',
    btnText: 'text-white',
    maxMult: '2,500×',
    cols: 3,
    rows: 3,
    featureName: 'Neon Nudge Multiplier',
    buyBonusTitle: 'Buy 777 Super Spins',
    buyBonusDesc: 'Instant 3×3 Super Spins with center Flaming 777 Lock!',
    symbols: [
      { code: 'A', name: 'Triple 7', icon: '', bgGrad: '', borderCol: '', glowCol: '#f43f5e', payoutBadge: '250×' },
      { code: 'B', name: 'Golden Bell', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '100×' },
      { code: 'C', name: 'Cherries', icon: '', bgGrad: '', borderCol: '', glowCol: '#ef4444', payoutBadge: '50×' },
      { code: 'D', name: 'Emerald Star', icon: '', bgGrad: '', borderCol: '', glowCol: '#10b981', payoutBadge: '30×' },
      { code: 'E', name: 'Gold Bar', icon: '', bgGrad: '', borderCol: '', glowCol: '#fde047', payoutBadge: '20×' },
      { code: 'F', name: 'Prism Cut', icon: '', bgGrad: '', borderCol: '', glowCol: '#e879f9', payoutBadge: '10×' },
    ],
  },
  dragonspin: {
    nameEn: 'Dragon Gold',
    nameAr: 'ذهب التنين',
    subtitleEn: 'Imperial Fireball Hold',
    subtitleAr: 'ذهب التنين الناري',
    endpoint: '/api/games/themed-slot/spin',
    cabinetTheme: 'dragon',
    cabinetBg: 'from-[#29090d] via-[#170809] to-[#080304]',
    frameBorder: 'border-red-400/35',
    accentHex: '#F87171',
    accentGlow: 'rgba(248,113,113,0.32)',
    btnGrad: 'from-amber-400 via-orange-500 to-red-700',
    btnText: 'text-white',
    maxMult: '10,000×',
    cols: 5,
    rows: 3,
    featureName: 'Hold & Win Fireball',
    buyBonusTitle: 'Buy Dragon Respin Bonus',
    buyBonusDesc: 'Instant Fireball Hold & Win Bonus with 6+ locked golden dragon orbs!',
    symbols: [
      { code: 'A', name: 'Dragon Seal', icon: '', bgGrad: '', borderCol: '', glowCol: '#ef4444', payoutBadge: '1,000×' },
      { code: 'B', name: 'Crimson Lantern', icon: '', bgGrad: '', borderCol: '', glowCol: '#f43f5e', payoutBadge: '400×' },
      { code: 'C', name: 'Gold Coin', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '150×' },
      { code: 'D', name: 'Jade Fan', icon: '', bgGrad: '', borderCol: '', glowCol: '#10b981', payoutBadge: '75×' },
      { code: 'E', name: 'Lotus Gem', icon: '', bgGrad: '', borderCol: '', glowCol: '#e879f9', payoutBadge: '35×' },
      { code: 'F', name: 'Fireball Orb', icon: '', bgGrad: '', borderCol: '', glowCol: '#fb923c', payoutBadge: '20×' },
    ],
  },
  sweetbomb: {
    nameEn: 'Sugar Rush 2026',
    nameAr: 'حلوى الانفجار',
    subtitleEn: 'Candy Multiplier Bombs',
    subtitleAr: 'قنابل الحلوى المتفجرة',
    endpoint: '/api/games/themed-slot/spin',
    cabinetTheme: 'sweet',
    cabinetBg: 'from-[#280b29] via-[#130b24] to-[#070410]',
    frameBorder: 'border-pink-400/35',
    accentHex: '#F472B6',
    accentGlow: 'rgba(244,114,182,0.32)',
    btnGrad: 'from-pink-400 via-rose-500 to-purple-600',
    btnText: 'text-white',
    maxMult: '5,000×',
    cols: 5,
    rows: 3,
    featureName: 'Sugar Multiplier Bomb',
    buyBonusTitle: 'Buy Candy Bomb Free Spins',
    buyBonusDesc: 'Instant 10 Free Spins with exploding 2×–100× Sugar Multiplier Bombs!',
    symbols: [
      { code: 'A', name: 'Sugar Bomb', icon: '', bgGrad: '', borderCol: '', glowCol: '#f472b6', payoutBadge: '500×' },
      { code: 'B', name: 'Berry Prism', icon: '', bgGrad: '', borderCol: '', glowCol: '#e879f9', payoutBadge: '200×' },
      { code: 'C', name: 'Plum Cut', icon: '', bgGrad: '', borderCol: '', glowCol: '#c084fc', payoutBadge: '100×' },
      { code: 'D', name: 'Ruby Heart', icon: '', bgGrad: '', borderCol: '', glowCol: '#fb7185', payoutBadge: '50×' },
      { code: 'E', name: 'Gold Star', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '30×' },
      { code: 'F', name: 'Sky Drop', icon: '', bgGrad: '', borderCol: '', glowCol: '#38bdf8', payoutBadge: '15×' },
    ],
  },
  crystalrush: {
    nameEn: 'Crystal Rush 6×4',
    nameAr: 'اندفاع الكريستال',
    subtitleEn: '6×4 Neon Prism Grid',
    subtitleAr: 'شبكة الكريستال 6×4',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'crystal',
    cabinetBg: 'from-[#081a2b] via-[#0c1129] to-[#040610]',
    frameBorder: 'border-sky-400/35',
    accentHex: '#7DD3FC',
    accentGlow: 'rgba(125,211,252,0.32)',
    btnGrad: 'from-sky-300 via-indigo-500 to-blue-700',
    btnText: 'text-slate-950',
    maxMult: '10,000×',
    cols: 6,
    rows: 4,
    featureName: 'Prism Cascade Tumbling',
    buyBonusTitle: 'Buy 6×4 Prism Spins',
    buyBonusDesc: 'Instant 10 Mega Spins on the giant 6×4 grid with chain reaction multipliers!',
    symbols: [
      { code: 'A', name: 'White Prism', icon: '', bgGrad: '', borderCol: '', glowCol: '#e2e8f0', payoutBadge: '1,000×' },
      { code: 'B', name: 'Sapphire', icon: '', bgGrad: '', borderCol: '', glowCol: '#60a5fa', payoutBadge: '400×' },
      { code: 'C', name: 'Amethyst', icon: '', bgGrad: '', borderCol: '', glowCol: '#c084fc', payoutBadge: '200×' },
      { code: 'D', name: 'Emerald', icon: '', bgGrad: '', borderCol: '', glowCol: '#34d399', payoutBadge: '100×' },
      { code: 'E', name: 'Ruby', icon: '', bgGrad: '', borderCol: '', glowCol: '#f87171', payoutBadge: '50×' },
      { code: 'F', name: 'Topaz', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '25×' },
    ],
  },
  wolfhowl: {
    nameEn: 'Wolf Howl Night',
    nameAr: 'عواء الذئب',
    subtitleEn: 'Midnight Aurora Wilds',
    subtitleAr: 'أضواء الشفق والذئاب',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'wolf',
    cabinetBg: 'from-[#07211d] via-[#091424] to-[#030710]',
    frameBorder: 'border-emerald-400/35',
    accentHex: '#34D399',
    accentGlow: 'rgba(52,211,153,0.32)',
    btnGrad: 'from-emerald-400 via-teal-500 to-cyan-700',
    btnText: 'text-slate-950',
    maxMult: '5,000×',
    cols: 5,
    rows: 3,
    featureName: 'Moonlight Howl Wilds',
    buyBonusTitle: 'Buy Wolf Moon Bonus',
    buyBonusDesc: 'Instant 10 Free Spins under the Full Moon with multiplier howling wolf wilds!',
    symbols: [
      { code: 'A', name: 'Alpha Crest', icon: '', bgGrad: '', borderCol: '', glowCol: '#34d399', payoutBadge: '500×' },
      { code: 'B', name: 'Silver Moon', icon: '', bgGrad: '', borderCol: '', glowCol: '#e2e8f0', payoutBadge: '250×' },
      { code: 'C', name: 'North Star', icon: '', bgGrad: '', borderCol: '', glowCol: '#2dd4bf', payoutBadge: '100×' },
      { code: 'D', name: 'Ice Crystal', icon: '', bgGrad: '', borderCol: '', glowCol: '#38bdf8', payoutBadge: '50×' },
      { code: 'E', name: 'Pack Shield', icon: '', bgGrad: '', borderCol: '', glowCol: '#818cf8', payoutBadge: '25×' },
      { code: 'F', name: 'Ridge Peak', icon: '', bgGrad: '', borderCol: '', glowCol: '#4ade80', payoutBadge: '15×' },
    ],
  },
  pirateslot: {
    nameEn: 'Kraken Riches',
    nameAr: 'كنوز الكراكن',
    subtitleEn: 'Deep Sea Galleon Vault',
    subtitleAr: 'سفينة الكراكن الغارقة',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'pirate',
    cabinetBg: 'from-[#061f29] via-[#09141f] to-[#03070d]',
    frameBorder: 'border-teal-400/35',
    accentHex: '#2DD4BF',
    accentGlow: 'rgba(45,212,191,0.32)',
    btnGrad: 'from-teal-300 via-cyan-500 to-emerald-700',
    btnText: 'text-slate-950',
    maxMult: '8,000×',
    cols: 5,
    rows: 3,
    featureName: 'Kraken Trident Strike',
    buyBonusTitle: 'Buy Kraken Deep Dive',
    buyBonusDesc: 'Instant 10 Free Spins with Kraken Tentacle wild multipliers up to 200×!',
    symbols: [
      { code: 'A', name: 'Trident', icon: '', bgGrad: '', borderCol: '', glowCol: '#2dd4bf', payoutBadge: '800×' },
      { code: 'B', name: 'Doubloon', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '350×' },
      { code: 'C', name: 'Corsair Crest', icon: '', bgGrad: '', borderCol: '', glowCol: '#cbd5e1', payoutBadge: '150×' },
      { code: 'D', name: 'Depth Orb', icon: '', bgGrad: '', borderCol: '', glowCol: '#38bdf8', payoutBadge: '75×' },
      { code: 'E', name: 'Compass Star', icon: '', bgGrad: '', borderCol: '', glowCol: '#fbbf24', payoutBadge: '35×' },
      { code: 'F', name: 'Abyss Chalice', icon: '', bgGrad: '', borderCol: '', glowCol: '#60a5fa', payoutBadge: '20×' },
    ],
  },
  aztecgold: {
    nameEn: 'Aztec Sun Gold',
    nameAr: 'ذهب الأزتك',
    subtitleEn: 'Sun Medallion Chamber',
    subtitleAr: 'غرفة قرص الشمس',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'aztec',
    cabinetBg: 'from-[#241806] via-[#14170c] to-[#060704]',
    frameBorder: 'border-yellow-400/35',
    accentHex: '#FACC15',
    accentGlow: 'rgba(250,204,21,0.32)',
    btnGrad: 'from-yellow-300 via-amber-500 to-orange-700',
    btnText: 'text-amber-950',
    maxMult: '10,000×',
    cols: 5,
    rows: 3,
    featureName: 'Solar Medallion Bursts',
    buyBonusTitle: 'Buy Sun God Bonus',
    buyBonusDesc: 'Instant 10 Free Spins with glowing Solar Medallion multipliers!',
    symbols: [
      { code: 'A', name: 'Sun Medallion', icon: '', bgGrad: '', borderCol: '', glowCol: '#fde047', payoutBadge: '1,000×' },
      { code: 'B', name: 'Jade Crown', icon: '', bgGrad: '', borderCol: '', glowCol: '#34d399', payoutBadge: '400×' },
      { code: 'C', name: 'Serpent Jade', icon: '', bgGrad: '', borderCol: '', glowCol: '#2dd4bf', payoutBadge: '180×' },
      { code: 'D', name: 'Gold Relic', icon: '', bgGrad: '', borderCol: '', glowCol: '#fbbf24', payoutBadge: '90×' },
      { code: 'E', name: 'Temple Urn', icon: '', bgGrad: '', borderCol: '', glowCol: '#fb923c', payoutBadge: '40×' },
      { code: 'F', name: 'Step Pyramid', icon: '', bgGrad: '', borderCol: '', glowCol: '#a8a29e', payoutBadge: '20×' },
    ],
  },
  cyberneon: {
    nameEn: 'Cyber Neon 2099',
    nameAr: 'سايبر نيون',
    subtitleEn: 'Holographic Overclock Grid',
    subtitleAr: 'شبكة الهولوجرام 2099',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'cyber',
    cabinetBg: 'from-[#0b162b] via-[#150c2b] to-[#040610]',
    frameBorder: 'border-cyan-400/35',
    accentHex: '#22D3EE',
    accentGlow: 'rgba(34,211,238,0.32)',
    btnGrad: 'from-cyan-400 via-sky-500 to-indigo-600',
    btnText: 'text-slate-950',
    maxMult: '5,000×',
    cols: 5,
    rows: 3,
    featureName: 'Overclock Multipliers',
    buyBonusTitle: 'Buy Cyber Overclock',
    buyBonusDesc: 'Instant 10 Free Spins with high-voltage glitch multipliers up to 250×!',
    symbols: [
      { code: 'A', name: 'AI Core', icon: '', bgGrad: '', borderCol: '', glowCol: '#22d3ee', payoutBadge: '500×' },
      { code: 'B', name: 'Neon Prism', icon: '', bgGrad: '', borderCol: '', glowCol: '#e879f9', payoutBadge: '250×' },
      { code: 'C', name: 'Quantum Shield', icon: '', bgGrad: '', borderCol: '', glowCol: '#c084fc', payoutBadge: '100×' },
      { code: 'D', name: 'Synth Star', icon: '', bgGrad: '', borderCol: '', glowCol: '#60a5fa', payoutBadge: '50×' },
      { code: 'E', name: 'Laser Blade', icon: '', bgGrad: '', borderCol: '', glowCol: '#f43f5e', payoutBadge: '30×' },
      { code: 'F', name: 'Holo Orb', icon: '', bgGrad: '', borderCol: '', glowCol: '#2dd4bf', payoutBadge: '15×' },
    ],
  },
  spartans: {
    nameEn: 'Spartan Valor',
    nameAr: 'شجاعة سبارتا',
    subtitleEn: 'Shield Wall Colosseum',
    subtitleAr: 'جدار الدروع في الكولوسيوم',
    endpoint: '/api/games/b2-slot/spin',
    cabinetTheme: 'spartan',
    cabinetBg: 'from-[#281109] via-[#170d08] to-[#080403]',
    frameBorder: 'border-orange-400/35',
    accentHex: '#FB923C',
    accentGlow: 'rgba(251,146,60,0.32)',
    btnGrad: 'from-amber-300 via-orange-500 to-red-800',
    btnText: 'text-amber-950',
    maxMult: '8,000×',
    cols: 5,
    rows: 3,
    featureName: 'Spartan Shield Wall',
    buyBonusTitle: 'Buy Spartan War Bonus',
    buyBonusDesc: 'Instant 10 Free Spins with locked bronze Shield Wall multiplier strikes!',
    symbols: [
      { code: 'A', name: 'King Crest', icon: '', bgGrad: '', borderCol: '', glowCol: '#fde047', payoutBadge: '800×' },
      { code: 'B', name: 'Lambda Shield', icon: '', bgGrad: '', borderCol: '', glowCol: '#fb923c', payoutBadge: '350×' },
      { code: 'C', name: 'War Seal', icon: '', bgGrad: '', borderCol: '', glowCol: '#f87171', payoutBadge: '150×' },
      { code: 'D', name: 'Victory Urn', icon: '', bgGrad: '', borderCol: '', glowCol: '#facc15', payoutBadge: '75×' },
      { code: 'E', name: 'Chalice', icon: '', bgGrad: '', borderCol: '', glowCol: '#cbd5e1', payoutBadge: '35×' },
      { code: 'F', name: 'Drachma', icon: '', bgGrad: '', borderCol: '', glowCol: '#fbbf24', payoutBadge: '20×' },
    ],
  },
};

export function ThemedSlotGame({
  slotId,
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: Props) {
  const theme = ALL_THEMES[slotId];
  const [bet, setBet] = useState(50);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [autoSpinsLeft, setAutoSpinsLeft] = useState(0);
  const autoSpinRef = useRef<number>(0);

  const [grid, setGrid] = useState<string[][]>(() =>
    Array.from({ length: theme.cols }, (_, c) =>
      Array.from({ length: theme.rows }, (__, r) => String.fromCharCode(65 + ((c * 2 + r) % 6)))
    )
  );
  const [winSet, setWinSet] = useState<Set<string>>(new Set());
  const [lastWin, setLastWin] = useState<{
    mult: number;
    payout: number;
    bonus?: string;
    isBuyBonus?: boolean;
  } | null>(null);
  const [error, setError] = useState('');

  // Keep auto-spin ref in sync
  useEffect(() => {
    autoSpinRef.current = autoSpinsLeft;
  }, [autoSpinsLeft]);

  // Execute a standard spin or a buy bonus spin
  async function executeSpin(isBuy: boolean = false) {
    if (!user) {
      setAutoSpinsLeft(0);
      return onNeedAuth();
    }
    if (spinning) return;

    const cost = isBuy ? bet * 100 : bet;
    if (user.balanceEgp < cost) {
      setAutoSpinsLeft(0);
      setError(
        lang === 'ar'
          ? `رصيدك غير كافٍ (${cost.toLocaleString()} ج.م مطلوب). برجاء الإيداع أولاً.`
          : `Insufficient balance (${cost.toLocaleString()} EGP required). Please deposit first.`
      );
      if (onOpenDeposit) onOpenDeposit();
      return;
    }

    setError('');
    setSpinning(true);
    setWinSet(new Set());
    setLastWin(null);
    if (soundEnabled) {
      if (isBuy) sfx.jackpot();
      else sfx.spin();
    }

    // Scramble effect
    const scramble = window.setInterval(() => {
      setGrid(
        Array.from({ length: theme.cols }, () =>
          Array.from({ length: theme.rows }, () => String.fromCharCode(65 + Math.floor(Math.random() * 6)))
        )
      );
    }, turbo ? 50 : 70);

    try {
      const res = await apiRequest<
        ThemedSlotResult & {
          payoutAmount: number;
          isBuyBonus?: boolean;
          fairness: FairnessLog;
          user: PublicUser;
        }
      >(theme.endpoint, {
        method: 'POST',
        body: JSON.stringify({ betAmount: bet, slotId, isBuyBonus: isBuy }),
      });

      window.setTimeout(() => {
        window.clearInterval(scramble);
        setGrid(res.grid);
        setSpinning(false);
        const ws = new Set(res.winningCells.map(([c, r]) => `${c}-${r}`));
        setWinSet(ws);
        setLastWin({
          mult: res.multiplier,
          payout: res.payoutAmount,
          bonus: res.bonusLabel,
          isBuyBonus: isBuy,
        });

        if (soundEnabled) {
          if (res.multiplier >= 25 || isBuy) sfx.jackpot();
          else if (res.multiplier > 0) sfx.win();
          else sfx.loss();
        }

        onBalanceUpdate(res.user, res.fairness);
        onOpenFairness(res.fairness);

        // Continue Auto-Spins if queued
        if (!isBuy && autoSpinRef.current > 1) {
          setAutoSpinsLeft((prev) => prev - 1);
          window.setTimeout(() => {
            if (autoSpinRef.current > 0) {
              executeSpin(false);
            }
          }, turbo ? 400 : 800);
        } else {
          setAutoSpinsLeft(0);
        }
      }, turbo ? 280 : 650);
    } catch (e) {
      window.clearInterval(scramble);
      setSpinning(false);
      setAutoSpinsLeft(0);
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  function handleAutoSpin(count: number) {
    if (autoSpinsLeft > 0) {
      setAutoSpinsLeft(0);
    } else {
      setAutoSpinsLeft(count);
      executeSpin(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Control Panel — Left column on desktop, below on mobile */}
      <div
        className={`lg:col-span-4 rounded-3xl bg-gradient-to-b ${theme.cabinetBg} border-2 ${theme.frameBorder} shadow-[0_20px_50px_rgba(0,0,0,0.85)] p-4 sm:p-5 space-y-4 order-2 lg:order-1`}
      >
        {/* Title & Max Payout Badge */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
          <div>
            <div className="font-display text-base sm:text-lg font-black text-white flex items-center gap-1.5">
              <span>{lang === 'ar' ? theme.nameAr : theme.nameEn}</span>
            </div>
            <div
              className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1"
              style={{ color: theme.accentHex }}
            >
              <span>{theme.featureName}</span>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-black/60 border border-amber-300/40 font-mono-num text-xs font-black text-amber-300 shadow">
            MAX {theme.maxMult}
          </span>
        </div>

        {/* Bet Selection Bar */}
        <GameBetBar
          lang={lang}
          user={user}
          betAmount={bet}
          disabled={spinning || autoSpinsLeft > 0}
          onChangeBet={setBet}
          onOpenDeposit={onOpenDeposit}
        />

        {/* Primary Spin Action & Turbo Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTurbo((v) => !v)}
            className={`h-13 px-4 rounded-2xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
              turbo
                ? 'bg-amber-400 border-amber-100 text-amber-950 shadow-[0_0_18px_rgba(251,191,36,0.6)]'
                : 'bg-black/40 border-white/15 text-slate-300 hover:text-white'
            }`}
            title="Turbo Spin Mode"
          >
            <Zap className={`w-4 h-4 ${turbo ? 'fill-current' : ''}`} />
            Turbo
          </button>

          <button
            type="button"
            onClick={() => executeSpin(false)}
            disabled={spinning || autoSpinsLeft > 0}
            className={`flex-1 h-13 rounded-2xl bg-gradient-to-b ${theme.btnGrad} ${theme.btnText} font-display text-base font-black flex items-center justify-center gap-2 shadow-[0_10px_30px_rgba(0,0,0,0.6)] hover:brightness-110 active:scale-[0.98] disabled:opacity-50 cursor-pointer transition-transform`}
          >
            <RotateCw className={`w-5 h-5 stroke-[2.8] ${spinning ? 'animate-spin' : ''}`} />
            <span>
              {spinning
                ? lang === 'ar'
                  ? 'جاري الدوران...'
                  : 'SPINNING...'
                : lang === 'ar'
                ? 'دوران'
                : 'SPIN'}
            </span>
          </button>
        </div>

        {/* BUY BONUS FEATURE BUTTON */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowBuyModal(true)}
            disabled={spinning || autoSpinsLeft > 0}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 border border-amber-200/70 text-amber-950 font-display text-xs sm:text-sm font-black flex items-center justify-between px-4 shadow-[0_10px_24px_-10px_rgba(251,191,36,0.6)] hover:brightness-105 active:scale-[0.98] disabled:opacity-50 cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 fill-amber-950" />
              <span>{lang === 'ar' ? 'شراء ميزة المكافأة' : 'BUY BONUS FEATURE'}</span>
            </div>
            <span className="font-mono-num font-black px-2 py-0.5 rounded-lg bg-black/20 text-black text-xs">
              {formatEgp(bet * 100)} EGP
            </span>
          </button>
        </div>

        {/* Auto Spin & Utility Row */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400">Auto:</span>
            {[10, 25, 50].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => handleAutoSpin(cnt)}
                disabled={spinning && autoSpinsLeft === 0}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono-num font-bold transition-all cursor-pointer ${
                  autoSpinsLeft === cnt
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'bg-black/35 text-slate-300 hover:bg-black/60'
                }`}
              >
                {autoSpinsLeft > 0 && autoSpinsLeft === cnt ? `Stop (${autoSpinsLeft})` : `${cnt}×`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="p-2 rounded-xl bg-black/35 text-slate-300 hover:text-white cursor-pointer"
            title={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-300 animate-pb-pop-in">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 text-[10px] text-slate-400 border-t border-white/[0.08] pt-3">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            {lang === 'ar'
              ? 'ألعاب عادلة ومثبتة برمجياً 100% · مضاعفات فورية وحماية كاملة'
              : '100% Provably Fair · Instant Multipliers · Certified Cryptographic RNG'}
          </span>
        </div>
      </div>

      {/* Luxury Themed Slot Cabinet Arena */}
      <div
        className={`lg:col-span-8 relative rounded-3xl overflow-hidden border ${theme.frameBorder} bg-gradient-to-br ${theme.cabinetBg} shadow-[0_24px_70px_rgba(0,0,0,0.9)] p-4 sm:p-6 min-h-[420px] sm:min-h-[490px] flex flex-col items-center justify-between gap-4 order-1 lg:order-2`}
      >
        {/* Dynamic theme ambient glow */}
        <div
          className="pointer-events-none absolute inset-0 opacity-45 transition-opacity duration-700"
          style={{
            background: `radial-gradient(ellipse 75% 65% at 50% 15%, ${theme.accentGlow} 0%, transparent 75%)`,
          }}
        />

        {/* Top Cabinet Header */}
        <div className="relative z-10 w-full flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-xs sm:text-sm font-black tracking-wider text-white uppercase">
              {lang === 'ar' ? theme.nameAr : theme.nameEn}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-[11px] font-semibold" style={{ color: theme.accentHex }}>
              {theme.featureName}
            </span>
          </div>

          <div className="font-mono-num text-[11px] font-bold text-slate-400">
            {theme.cols}×{theme.rows} · Max {theme.maxMult}
          </div>
        </div>

        {/* Reel Grid Window with Bespoke Vector Casino Emblems */}
        <div
          className="relative z-10 w-full max-w-2xl rounded-3xl p-3 sm:p-4 bg-[#060910]/90 border border-white/[0.12] shadow-[inset_0_4px_30px_rgba(0,0,0,0.95)] grid gap-2 sm:gap-2.5"
          style={{ gridTemplateColumns: `repeat(${theme.cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: theme.rows }, (_, r) =>
            Array.from({ length: theme.cols }, (__, c) => {
              const token = grid[c]?.[r] ?? 'A';
              const symIdx =
                token === 'A' ? 0 : token === 'B' ? 1 : token === 'C' ? 2 : token === 'D' ? 3 : token === 'E' ? 4 : 5;
              const sym = theme.symbols[symIdx] ?? theme.symbols[0];
              const isWin = winSet.has(`${c}-${r}`);

              return (
                <div
                  key={`${c}-${r}`}
                  className={`aspect-square rounded-2xl relative flex flex-col items-center justify-center p-1.5 border transition-all duration-200 select-none overflow-hidden ${
                    isWin
                      ? 'scale-[1.04] ring-2 ring-amber-300 border-amber-200 z-20 animate-pb-pop-in'
                      : spinning
                        ? 'opacity-70 blur-[0.7px] scale-95 border-white/[0.06]'
                        : 'border-white/[0.1] hover:border-white/25'
                  }`}
                  style={{
                    background: isWin
                      ? `radial-gradient(circle at 50% 35%, ${sym.glowCol}38 0%, #0d1420 80%)`
                      : `linear-gradient(160deg, ${sym.glowCol}1c 0%, #0b111c 58%, #070a12 100%)`,
                    boxShadow: isWin
                      ? `0 0 28px -4px ${sym.glowCol}, inset 0 1px 0 rgba(255,255,255,0.28)`
                      : 'inset 0 1px 0 rgba(255,255,255,0.08)',
                  }}
                >
                  <SlotSymbolArt theme={theme.cabinetTheme} code={sym.code} accent={sym.glowCol} />
                  <span className="font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-200/90 mt-1 leading-none truncate max-w-full">
                    {sym.name}
                  </span>
                  {isWin && (
                    <span className="absolute top-1 end-1 px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 font-mono-num text-[8px] font-black leading-none shadow">
                      WIN
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Live Win Feedback & Celebration Banner */}
        <div className="relative z-10 w-full min-h-[50px] flex items-center justify-center">
          {lastWin ? (
            <div className="w-full text-center animate-pb-pop-in p-3 rounded-2xl bg-black/75 border border-amber-300/35 shadow-2xl space-y-1">
              {lastWin.bonus && (
                <div
                  className="text-xs sm:text-sm font-black tracking-widest uppercase flex items-center justify-center gap-1.5"
                  style={{ color: theme.accentHex }}
                >
                  <Sparkles className="w-4 h-4 fill-current" />
                  <span>{lastWin.bonus}</span>
                </div>
              )}
              <div
                className={`font-mono-num text-xl sm:text-2xl font-black flex items-center justify-center gap-2 ${
                  lastWin.mult >= 20 ? 'text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]' : 'text-emerald-300'
                }`}
              >
                {lastWin.mult > 0 && <Trophy className="w-5 h-5 shrink-0" />}
                <span>
                  {lastWin.mult > 0
                    ? `${lastWin.mult >= 50 ? 'JACKPOT WIN' : lastWin.mult >= 20 ? 'MEGA WIN' : 'WIN'} ${lastWin.mult.toFixed(
                        2
                      )}× · +${formatEgp(lastWin.payout)} EGP`
                    : lang === 'ar'
                      ? 'حظ أوفر في الجولة القادمة!'
                      : 'Better luck next spin!'}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400/80 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 fill-current text-emerald-400" />
              <span>
                {spinning
                  ? lang === 'ar'
                    ? 'البكرات تدور الآن...'
                    : 'Reels Spinning...'
                  : lang === 'ar'
                  ? 'اضغط دوران أو اشترِ المكافأة للبدء'
                  : 'Press SPIN or BUY BONUS to play'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Buy Bonus Feature Confirmation Modal */}
      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-pb-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#090e17] border-2 border-amber-400 p-6 shadow-[0_0_50px_rgba(251,191,36,0.5)] space-y-5 animate-pb-pop-in text-center relative overflow-hidden">
            {/* Ambient beam */}
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full opacity-30"
              style={{ background: `radial-gradient(circle, ${theme.accentHex} 0%, transparent 70%)` }}
            />

            <div className="space-y-1">
              <div className="inline-flex p-3 rounded-2xl bg-amber-400/20 text-amber-300 mb-1">
                <Sparkles className="w-8 h-8 fill-current" />
              </div>
              <h3 className="font-display text-xl font-black text-white">{theme.buyBonusTitle}</h3>
              <p className="text-xs text-slate-300 leading-relaxed px-2">{theme.buyBonusDesc}</p>
            </div>

            <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-2">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Base Bet:</span>
                <span className="font-mono-num font-bold text-white">{formatEgp(bet)} EGP</span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Feature Cost:</span>
                <span className="font-mono-num font-bold text-amber-300">100× Base Bet</span>
              </div>
              <div className="border-t border-white/10 pt-2 flex justify-between text-sm font-black">
                <span className="text-white">Total Buy Price:</span>
                <span className="font-mono-num text-amber-300 text-base">{formatEgp(bet * 100)} EGP</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowBuyModal(false)}
                className="flex-1 h-12 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer transition-colors"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBuyModal(false);
                  executeSpin(true);
                }}
                className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-500 hover:brightness-110 text-amber-950 font-display text-sm font-black shadow-[0_0_25px_rgba(251,191,36,0.7)] cursor-pointer transition-transform active:scale-[0.98]"
              >
                {lang === 'ar' ? 'تأكيد وشراء' : 'CONFIRM & BUY'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
