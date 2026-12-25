import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Info,
  Minus,
  Plus,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import { sfx } from '../../lib/sound';
import type { FairnessLog, Lang, PublicUser } from '../../types';
import {
  BrickHouseSymbolArt,
  WheelHouseIcon,
  WheelPiggyIcon,
  WheelWindmillIcon,
  type BrickHouseSymbol,
} from './BrickHouseArt';

interface WayWin {
  symbol: BrickHouseSymbol;
  reels: number;
  ways: number;
  mult: number;
  positions: Array<{ col: number; row: number }>;
}

interface FrameCell {
  col: number;
  row: number;
  tier: 1 | 2 | 3;
}

interface RevealCell extends FrameCell {
  prizeMult: number;
  jackpot?: 'mini' | 'minor' | 'major' | 'grand';
}

interface SpinStep {
  spinNumber: number;
  totalSpins: number;
  grid: BrickHouseSymbol[][];
  wayWins: WayWin[];
  winMult: number;
  framesAfter: FrameCell[];
  extraSpinAwarded: boolean;
  note?: string;
}

type WheelFeature = 'mega_bank' | 'windmill' | 'brick_house' | 'jackpot';

interface SpinResponse {
  grid: BrickHouseSymbol[][];
  wayWins: WayWin[];
  winMult: number;
  bankCount: number;
  wheelCount: number;
  triggeredFreeSpins: boolean;
  triggeredWheel: boolean;
  wheelFeature?: WheelFeature;
  wheelInstantJackpot?: 'mini' | 'minor' | 'major' | 'grand';
  wheelInstantMult: number;
  preFrames: FrameCell[];
  freeSpinSteps: SpinStep[];
  reveals: RevealCell[];
  freeSpinsTotalMult: number;
  totalMult: number;
  buyMode: 'none' | 'freespins' | 'wheel';
  costMult: number;
  baseBet: number;
  totalCost: number;
  payoutAmount: number;
  fairness: FairnessLog;
  user: PublicUser;
}

interface BrickHouseSlotGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

interface UpgradePulseMeta {
  seq: number;
  label: string;
}

const BET_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const STRIP_POOL: BrickHouseSymbol[] = [
  '10', 'pig_green', 'K', 'bank', 'Q', 'trowel', 'A', 'pig_red', 'J', 'wheelbarrow', 'wild', 'pig_blue', 'wheel',
];

const INITIAL_GRID: BrickHouseSymbol[][] = [
  ['trowel', 'wheel', 'J'],
  ['wheel', 'J', 'pig_red'],
  ['pig_green', 'pig_green', 'pig_blue'],
  ['pig_green', 'pig_green', 'A'],
  ['wheel', 'J', 'A'],
];

const BOKEH_PARTICLES = [
  { left: '6%', bottom: '4%', size: 8, delay: '0s', dur: '7.2s', color: 'rgba(253,224,71,0.5)' },
  { left: '16%', bottom: '12%', size: 13, delay: '1.1s', dur: '8s', color: 'rgba(16,185,129,0.42)' },
  { left: '28%', bottom: '6%', size: 7, delay: '2.3s', dur: '6.6s', color: 'rgba(254,240,138,0.55)' },
  { left: '43%', bottom: '2%', size: 10, delay: '0.6s', dur: '8.4s', color: 'rgba(251,146,60,0.4)' },
  { left: '57%', bottom: '8%', size: 9, delay: '3.2s', dur: '7.1s', color: 'rgba(253,224,71,0.46)' },
  { left: '72%', bottom: '5%', size: 14, delay: '1.7s', dur: '7.9s', color: 'rgba(16,185,129,0.38)' },
  { left: '84%', bottom: '14%', size: 8, delay: '4.1s', dur: '6.3s', color: 'rgba(254,249,195,0.52)' },
  { left: '93%', bottom: '7%', size: 6, delay: '2.9s', dur: '6.8s', color: 'rgba(56,189,248,0.38)' },
];

/** Deterministic radial golden coin & star burst vectors (no Math.random inside render) */
const COIN_BURST_VECTORS = Array.from({ length: 20 }).map((_, i) => {
  const angle = (i / 20) * Math.PI * 2 + (i % 2 === 0 ? 0.1 : -0.1);
  const dist = 78 + (i % 4) * 32;
  return {
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * dist - 28),
    delay: `${(i % 5) * 35}ms`,
    isStar: i % 3 === 0,
    size: i % 4 === 0 ? 18 : 13,
  };
});

/** 12 jewel-toned wedges matching Brick House Bonanza */
interface WheelWedge {
  feature: WheelFeature;
  jackpot?: 'mini' | 'minor' | 'major' | 'grand';
  kind: 'house' | 'bank' | 'windmill' | 'grand' | 'major' | 'minor' | 'mini';
  gradInner: string;
  gradOuter: string;
  sparkColor: string;
  label?: string;
}

const WHEEL_WEDGES: WheelWedge[] = [
  { feature: 'brick_house', kind: 'house', gradInner: '#7c2d12', gradOuter: '#fb923c', sparkColor: '#fed7aa' },
  { feature: 'mega_bank', kind: 'bank', gradInner: '#854d0e', gradOuter: '#fde047', sparkColor: '#fef9c3' },
  { feature: 'jackpot', jackpot: 'minor', kind: 'minor', gradInner: '#0c4a6e', gradOuter: '#38bdf8', sparkColor: '#bae6fd', label: 'MINOR' },
  { feature: 'windmill', kind: 'windmill', gradInner: '#155e75', gradOuter: '#22d3ee', sparkColor: '#cffafe' },
  { feature: 'jackpot', jackpot: 'mini', kind: 'mini', gradInner: '#14532d', gradOuter: '#4ade80', sparkColor: '#bbf7d0', label: 'MINI' },
  { feature: 'jackpot', jackpot: 'grand', kind: 'grand', gradInner: '#881337', gradOuter: '#f43f5e', sparkColor: '#fecdd3', label: 'GRAND' },
  { feature: 'windmill', kind: 'windmill', gradInner: '#164e63', gradOuter: '#06b6d4', sparkColor: '#cffafe' },
  { feature: 'mega_bank', kind: 'bank', gradInner: '#713f12', gradOuter: '#facc15', sparkColor: '#fef08a' },
  { feature: 'jackpot', jackpot: 'major', kind: 'major', gradInner: '#4c1d95', gradOuter: '#c084fc', sparkColor: '#f3e8ff', label: 'MAJOR' },
  { feature: 'jackpot', jackpot: 'mini', kind: 'mini', gradInner: '#064e3b', gradOuter: '#34d399', sparkColor: '#a7f3d0', label: 'MINI' },
  { feature: 'mega_bank', kind: 'bank', gradInner: '#92400e', gradOuter: '#fbbf24', sparkColor: '#fef9c3' },
  { feature: 'windmill', kind: 'windmill', gradInner: '#075985', gradOuter: '#38bdf8', sparkColor: '#e0f2fe' },
];

const BULB_COUNT = 32;

const JACKPOT_MULT = {
  grand: 5000,
  major: 250,
  minor: 50,
  mini: 15,
} as const;

const FEATURE_META: Record<WheelFeature, { title: string; badge: string }> = {
  mega_bank: { title: 'MEGA BANK', badge: 'Oversized 2×2 / 3×3 Banks' },
  windmill: { title: 'WINDMILL', badge: 'Rolling Trail Marks' },
  brick_house: { title: 'BRICK HOUSE', badge: 'More Piggies · Instant Brick!' },
  jackpot: { title: 'JACKPOT!', badge: 'Instant Fixed Prize' },
};

function frameClass(tier: 1 | 2 | 3) {
  if (tier === 1) return 'bh-frame-straw';
  if (tier === 2) return 'bh-frame-wood';
  return 'bh-frame-brick';
}

function frameBadgeText(tier: 1 | 2 | 3) {
  return tier === 1 ? 'STRAW' : tier === 2 ? 'WOOD' : 'BRICK';
}

function frameBadgeStyle(tier: 1 | 2 | 3) {
  if (tier === 1) return 'bg-yellow-300 text-amber-950 border-white/80';
  if (tier === 2) return 'bg-amber-400 text-amber-950 border-amber-100';
  return 'bg-red-600 text-amber-50 border-orange-200';
}

function jackpotBadgeStyle(jp: 'mini' | 'minor' | 'major' | 'grand') {
  if (jp === 'grand') return 'from-rose-500 via-red-600 to-rose-950 border-amber-200 text-amber-100';
  if (jp === 'major') return 'from-purple-500 via-fuchsia-600 to-purple-950 border-purple-200 text-purple-100';
  if (jp === 'minor') return 'from-sky-400 via-blue-600 to-sky-950 border-sky-200 text-sky-100';
  return 'from-emerald-400 via-green-600 to-emerald-950 border-emerald-200 text-emerald-100';
}

function winTierLabel(mult: number) {
  if (mult >= 100) return 'MEGA WIN';
  if (mult >= 25) return 'BIG WIN';
  if (mult >= 10) return 'SUPER WIN';
  return 'WIN';
}

/** Isolated 60fps rolling counter so win rollups NEVER re-render the reels, wheel, or SVG icons */
function RollingWinAmount({ target }: { target: number }) {
  const [val, setVal] = useState(target);
  const valRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (target <= 0) {
      valRef.current = 0;
      setVal(0);
      return;
    }
    const startVal = valRef.current;
    const duration = Math.min(680, Math.max(240, Math.abs(target - startVal) > 500 ? 640 : 340));
    const startTime = performance.now();

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = startVal + (target - startVal) * eased;
      valRef.current = next;
      setVal(next);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        valRef.current = target;
        setVal(target);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target]);

  return <>{formatEgp(val)}</>;
}

/** Pre-built constant spinning strips — never rebuilt when adjacent reels stop */
const SPIN_STRIP_NODES = [0, 1, 2, 3, 4].map((col) => {
  const symbols = STRIP_POOL.slice(col, col + 6).concat(STRIP_POOL.slice(col, col + 6));
  return (
    <div
      key={col}
      className="absolute inset-x-0 top-0 h-[200%] flex flex-col animate-bh-reel-scroll opacity-90 will-change-transform"
    >
      {symbols.map((sym, idx) => (
        <div key={idx} className="flex-1 flex items-center justify-center p-1.5">
          <div className="w-[86%] h-[86%]">
            <BrickHouseSymbolArt symbol={sym} />
          </div>
        </div>
      ))}
    </div>
  );
});

export function BrickHouseSlotGame({
  lang,
  user,
  onNeedAuth,
  onBalanceUpdate,
  onOpenFairness,
}: BrickHouseSlotGameProps) {
  const [betIdx, setBetIdx] = useState(3); // 10 EGP default
  const baseBet = BET_STEPS[betIdx];

  const [grid, setGrid] = useState<BrickHouseSymbol[][]>(INITIAL_GRID);
  const [spinningReels, setSpinningReels] = useState<boolean[]>([false, false, false, false, false]);
  const [anticipationReels, setAnticipationReels] = useState<boolean[]>([false, false, false, false, false]);
  const [settledReels, setSettledReels] = useState<number[]>([0, 0, 0, 0, 0]);
  const [busy, setBusy] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [confirmBuy, setConfirmBuy] = useState<null | 'freespins' | 'wheel'>(null);

  const [phase, setPhase] = useState<'idle' | 'base_spin' | 'wheel' | 'free_spins' | 'blow_down' | 'summary'>('idle');
  const [frames, setFrames] = useState<FrameCell[]>([]);
  const [upgradePulses, setUpgradePulses] = useState<Record<string, UpgradePulseMeta>>({});
  const [revealedMap, setRevealedMap] = useState<Record<string, RevealCell>>({});
  const [winningKeys, setWinningKeys] = useState<Set<string>>(new Set());
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [lastWinEgp, setLastWinEgp] = useState<number>(0);
  const [lastWinMult, setLastWinMult] = useState<number>(0);
  const [sessionBestEgp, setSessionBestEgp] = useState<number>(0);
  const [floatingWin, setFloatingWin] = useState<{ amount: number; mult: number; seq: number } | null>(null);
  const [freeSpinCounter, setFreeSpinCounter] = useState<{ cur: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  // Impact juice state (cabinet shake, screen flash, coin fountain, wolf wind gust)
  const [shakeSeq, setShakeSeq] = useState(0);
  const [flashSeq, setFlashSeq] = useState(0);
  const [coinBurstSeq, setCoinBurstSeq] = useState(0);
  const [windGustSeq, setWindGustSeq] = useState(0);

  // Mounted Bonus Wheel & Manual Free Spins state
  const [wheelRotation, setWheelRotation] = useState(0);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelAwaitingSpin, setWheelAwaitingSpin] = useState(false);
  const [fsAwaitingSpin, setFsAwaitingSpin] = useState(false);
  const [fsAuto, setFsAuto] = useState(false);
  const [winningWedgeIdx, setWinningWedgeIdx] = useState<number | null>(null);

  // Celebratory pop-ups
  const [popup, setPopup] = useState<{
    type: 'feature' | 'freespins' | 'extraspin' | 'jackpot';
    title: string;
    subtitle?: string;
    amount?: number;
  } | null>(null);

  const mountedRef = useRef(true);
  const upgradeSeqRef = useRef(0);
  const winSeqRef = useRef(0);
  const quickStopRef = useRef(false);
  const fsAutoRef = useRef(false);
  const wheelSpinResolverRef = useRef<(() => void) | null>(null);
  const fsSpinResolverRef = useRef<(() => void) | null>(null);
  const prevFramesRef = useRef<Map<string, 1 | 2 | 3>>(new Map());
  const timersRef = useRef<number[]>([]);
  const actionRef = useRef<() => void>(() => {});

  useEffect(() => {
    fsAutoRef.current = fsAuto;
    // If player enables Auto FS while paused waiting for a tap, start right away!
    if (fsAuto && fsSpinResolverRef.current) {
      const resolve = fsSpinResolverRef.current;
      fsSpinResolverRef.current = null;
      setFsAwaitingSpin(false);
      resolve();
    }
  }, [fsAuto]);

  useEffect(() => {
    mountedRef.current = true;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      actionRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      wheelSpinResolverRef.current = null;
      fsSpinResolverRef.current = null;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const sleep = (ms: number) =>
    new Promise<void>((res) => {
      const id = window.setTimeout(res, ms);
      timersRef.current.push(id);
    });

  const triggerJuice = (opts: { shake?: boolean; flash?: boolean; coins?: boolean }) => {
    if (opts.shake) setShakeSeq((s) => s + 1);
    if (opts.flash) setFlashSeq((s) => s + 1);
    if (opts.coins) setCoinBurstSeq((s) => s + 1);
  };

  const frameLookup = useMemo(() => {
    const map = new Map<string, 1 | 2 | 3>();
    frames.forEach((f) => map.set(`${f.col}-${f.row}`, f.tier));
    return map;
  }, [frames]);

  const houseCounts = useMemo(() => {
    let straw = 0;
    let wood = 0;
    let brick = 0;
    for (const f of frames) {
      if (f.tier === 1) straw += 1;
      else if (f.tier === 2) wood += 1;
      else brick += 1;
    }
    return { straw, wood, brick };
  }, [frames]);

  const applyFramesWithUpgradePulse = (nextFrames: FrameCell[]) => {
    const prevMap = prevFramesRef.current;
    const nextMap = new Map<string, 1 | 2 | 3>();
    const newlyUpgraded: Record<string, UpgradePulseMeta> = {};
    let hadUpgrade = false;
    let upgradedToBrick = false;

    for (const f of nextFrames) {
      const key = `${f.col}-${f.row}`;
      nextMap.set(key, f.tier);
      const prevTier = prevMap.get(key);
      if (prevTier === undefined || f.tier > prevTier) {
        upgradeSeqRef.current += 1;
        const label =
          prevTier === undefined
            ? f.tier === 3
              ? 'BRICK!'
              : f.tier === 2
                ? 'WOOD!'
                : 'LOCKED'
            : f.tier === 3
              ? 'BRICK UP!'
              : 'UPGRADE!';
        newlyUpgraded[key] = { seq: upgradeSeqRef.current, label };
        hadUpgrade = true;
        if (f.tier === 3) upgradedToBrick = true;
      }
    }

    prevFramesRef.current = nextMap;
    setFrames(nextFrames);

    if (hadUpgrade) {
      setUpgradePulses((prev) => ({ ...prev, ...newlyUpgraded }));
      if (upgradedToBrick) triggerJuice({ shake: true });
      if (!muted) sfx.gem();
    }
  };

  const resetFrames = () => {
    prevFramesRef.current = new Map();
    setFrames([]);
    setUpgradePulses({});
  };

  const showFloatingWin = (amount: number, mult: number) => {
    if (amount <= 0) return;
    winSeqRef.current += 1;
    const seq = winSeqRef.current;
    setFloatingWin({ amount, mult, seq });
    const id = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setFloatingWin((cur) => (cur && cur.seq === seq ? null : cur));
    }, 1150);
    timersRef.current.push(id);
  };

  const highlightWinCells = (wins: WayWin[]) => {
    const s = new Set<string>();
    wins.forEach((w) => w.positions.forEach((p) => s.add(`${p.col}-${p.row}`)));
    setWinningKeys(s);
  };

  async function animateReelsTo(targetGrid: BrickHouseSymbol[][], fast = false, alreadySpinning = false) {
    if (!alreadySpinning) {
      setSpinningReels([true, true, true, true, true]);
    }
    setAnticipationReels([false, false, false, false, false]);

    let wheelsSeen = 0;
    let banksSeen = 0;
    const isFast = fast || turbo;
    const stopDelays = isFast ? [120, 175, 230, 285, 340] : [270, 405, 540, 690, 860];

    for (let col = 0; col < 5; col++) {
      if (!quickStopRef.current) {
        await sleep(col === 0 ? stopDelays[0] : stopDelays[col] - stopDelays[col - 1]);
      } else {
        await sleep(30);
      }
      if (!mountedRef.current) return;

      let landedBonusSymbol = false;
      for (let r = 0; r < 3; r++) {
        if (targetGrid[col][r] === 'wheel') {
          wheelsSeen++;
          landedBonusSymbol = true;
        }
        if (targetGrid[col][r] === 'bank') {
          banksSeen++;
          landedBonusSymbol = true;
        }
      }

      setGrid((prev) => {
        const next = prev.map((c) => [...c]);
        next[col] = [...targetGrid[col]];
        return next;
      });
      setSpinningReels((prev) => {
        const next = [...prev];
        next[col] = false;
        return next;
      });
      setSettledReels((prev) => {
        const next = [...prev];
        next[col] += 1;
        return next;
      });
      if (!muted) sfx.click();
      if (landedBonusSymbol && !isFast && !quickStopRef.current) {
        triggerJuice({ shake: false });
      }

      if (!isFast && !quickStopRef.current && col < 4 && (wheelsSeen >= 2 || banksSeen >= 5)) {
        setAnticipationReels((prev) => {
          const next = [...prev];
          next[col + 1] = true;
          return next;
        });
        await sleep(360);
      }
    }
    setAnticipationReels([false, false, false, false, false]);
  }

  function scheduleWheelTicks(durationMs: number) {
    if (muted) return;
    let elapsed = 100;
    let gap = 68;
    while (elapsed < durationMs - 240) {
      const id = window.setTimeout(() => {
        if (mountedRef.current && !muted) sfx.click();
      }, elapsed);
      timersRef.current.push(id);
      elapsed += gap;
      gap = Math.min(390, gap * 1.13);
    }
  }

  function handlePlayerSpinWheel() {
    if (!wheelAwaitingSpin) return;
    setWheelAwaitingSpin(false);
    if (wheelSpinResolverRef.current) {
      const resolve = wheelSpinResolverRef.current;
      wheelSpinResolverRef.current = null;
      resolve();
    }
  }

  async function waitForPlayerWheelSpin() {
    setWheelAwaitingSpin(true);
    setStatusBanner(lang === 'ar' ? 'اضغط على العجلة للدوران!' : 'TAP THE WHEEL TO SPIN!');
    if (!muted) sfx.gem();
    await new Promise<void>((resolve) => {
      wheelSpinResolverRef.current = resolve;
    });
  }

  async function spinMountedWheel(feature: WheelFeature, jackpot?: 'mini' | 'minor' | 'major' | 'grand') {
    const segAngle = 360 / WHEEL_WEDGES.length; // 30°
    let targetIdx = WHEEL_WEDGES.findIndex((w) =>
      feature === 'jackpot' && jackpot ? w.jackpot === jackpot : w.feature === feature
    );
    if (targetIdx < 0) targetIdx = 0;

    const wedgeCenterFromTop = targetIdx * segAngle + segAngle / 2;
    const desiredMod = (180 - wedgeCenterFromTop + 360) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const targetRot = wheelRotation + 360 * 7 + delta;

    setWinningWedgeIdx(null);
    setWheelSpinning(true);
    setStatusBanner('SPINNING BONUS WHEEL...');
    if (!muted) sfx.spin();

    // Single rAF ensures the browser commits the starting angle without noticeable tap delay
    await new Promise<void>((res) => requestAnimationFrame(() => res()));
    if (!mountedRef.current) return;

    setWheelRotation(targetRot);
    scheduleWheelTicks(4050);

    await sleep(4280);
    if (!mountedRef.current) return;
    setWheelSpinning(false);
    setWinningWedgeIdx(targetIdx);
    triggerJuice({ shake: true, flash: true, coins: true });
    if (!muted) sfx.win();
  }

  async function runSpin(buyMode: 'none' | 'freespins' | 'wheel' = 'none') {
    if (!user) {
      onNeedAuth();
      return;
    }
    if (busy) {
      // Allow quick-stop tap while base reels are spinning
      if (phase === 'base_spin' && spinningReels.some(Boolean)) {
        quickStopRef.current = true;
      }
      return;
    }
    quickStopRef.current = false;
    setErrorMsg(null);
    setConfirmBuy(null);
    setPopup(null);
    setFloatingWin(null);
    setWinningWedgeIdx(null);
    setBusy(true);
    setWinningKeys(new Set());
    setRevealedMap({});
    resetFrames();
    setFreeSpinCounter(null);
    setLastWinEgp(0);
    setLastWinMult(0);
    setStatusBanner(
      buyMode === 'wheel'
        ? 'WHEEL BONUS INCOMING...'
        : buyMode === 'freespins'
          ? 'FREE SPINS INCOMING...'
          : 'SPINNING...'
    );
    setPhase('base_spin');
    // Start reels spinning INSTANTLY on click — don't wait for the network response!
    setSpinningReels([true, true, true, true, true]);
    setAnticipationReels([false, false, false, false, false]);

    try {
      const spinStartMs = performance.now();
      const res = await apiRequest<SpinResponse>('/api/games/brickhouse/spin', {
        method: 'POST',
        body: JSON.stringify({ betAmount: baseBet, buyMode }),
      });

      if (!mountedRef.current) return;
      setLastFairness(res.fairness);

      // Keep a snappy minimum spin blur if the server returned super fast
      const elapsed = performance.now() - spinStartMs;
      if (elapsed < 120 && !quickStopRef.current && !turbo) {
        await sleep(120 - elapsed);
        if (!mountedRef.current) return;
      }

      await animateReelsTo(res.grid, false, true);
      if (!mountedRef.current) return;

      if (res.wayWins.length > 0) {
        const wayWinEgp = res.winMult * res.baseBet;
        highlightWinCells(res.wayWins);
        setLastWinMult(res.winMult);
        setLastWinEgp(wayWinEgp);
        showFloatingWin(wayWinEgp, res.winMult);
        if (res.winMult >= 10) triggerJuice({ shake: true, coins: true });
        setStatusBanner(`${res.wayWins.length} WAYS · ${res.winMult.toFixed(2)}×`);
        if (!muted) sfx.win();
      }

      if (res.triggeredWheel && res.wheelFeature) {
        // Drop the full wheel down prominently immediately after buying or triggering!
        if (buyMode === 'wheel') {
          setPhase('wheel');
          await sleep(220);
        } else {
          await sleep(240);
          if (!mountedRef.current) return;
          setPhase('wheel');
          await sleep(240);
        }
        if (!mountedRef.current) return;

        // Wait for the PLAYER HIMSELF to tap/click to spin the wheel!
        await waitForPlayerWheelSpin();
        if (!mountedRef.current) return;

        await spinMountedWheel(res.wheelFeature, res.wheelInstantJackpot);
        if (!mountedRef.current) return;
        await sleep(550);
        if (!mountedRef.current) return;

        if (res.wheelFeature === 'jackpot' && res.wheelInstantJackpot) {
          setPopup({
            type: 'jackpot',
            title: `${res.wheelInstantJackpot.toUpperCase()} JACKPOT!`,
            subtitle: `${res.totalMult.toFixed(0)}× Base Bet`,
            amount: res.payoutAmount,
          });
          setLastWinMult(res.totalMult);
          setLastWinEgp(res.payoutAmount);
          if (res.payoutAmount > 0) setSessionBestEgp((prev) => Math.max(prev, res.payoutAmount));
          setStatusBanner(`${res.wheelInstantJackpot.toUpperCase()} JACKPOT · +${formatEgp(res.payoutAmount)} EGP`);
          await sleep(2500);
          if (!mountedRef.current) return;
          setPopup(null);
          onBalanceUpdate(res.user, res.fairness);
          setPhase('summary');
          setBusy(false);
          return;
        }

        setPopup({
          type: 'feature',
          title: FEATURE_META[res.wheelFeature].title,
          subtitle: FEATURE_META[res.wheelFeature].badge,
        });
        await sleep(1650);
        if (!mountedRef.current) return;
      }

      if (res.triggeredFreeSpins && res.freeSpinSteps.length > 0) {
        triggerJuice({ flash: true });
        setPopup({
          type: 'freespins',
          title: '6 FREE SPINS AWARDED',
          subtitle: res.wheelFeature ? FEATURE_META[res.wheelFeature].title : 'Straw → Wood → Brick Upgrades',
        });
        await sleep(1450);
        if (!mountedRef.current) return;
        setPopup(null);

        setWinningKeys(new Set());
        setPhase('free_spins');
        applyFramesWithUpgradePulse(res.preFrames);

        let runningMult = res.winMult;
        for (const step of res.freeSpinSteps) {
          if (!mountedRef.current) return;

          // Update remaining count (including this spin ready to be spun)
          const leftBeforeTap = step.totalSpins - step.spinNumber + 1;
          setFreeSpinCounter({ cur: step.spinNumber - 1, total: step.totalSpins });

          // Wait for the PLAYER to manually spin each Free Spin (unless Auto FS is toggled on)
          if (!fsAutoRef.current) {
            setFsAwaitingSpin(true);
            setStatusBanner(
              lang === 'ar'
                ? `اضغط Spin للفّة المجانية ${step.spinNumber}/${step.totalSpins} (${leftBeforeTap} متبقية)`
                : `TAP SPIN · FREE SPIN ${step.spinNumber} / ${step.totalSpins}`
            );
            await new Promise<void>((resolve) => {
              fsSpinResolverRef.current = resolve;
            });
            if (!mountedRef.current) return;
            setFsAwaitingSpin(false);
          }

          quickStopRef.current = false;
          setWinningKeys(new Set());
          setFreeSpinCounter({ cur: step.spinNumber, total: step.totalSpins });
          await animateReelsTo(step.grid, true);
          if (!mountedRef.current) return;

          // Stationary overlay frames lock and upgrade strictly in place
          applyFramesWithUpgradePulse(step.framesAfter);

          if (step.extraSpinAwarded) {
            triggerJuice({ flash: true, coins: true });
            setPopup({
              type: 'extraspin',
              title: '+1 SPIN AWARDED',
              subtitle: '3+ Golden Banks!',
            });
            if (!muted) sfx.win();
            await sleep(880);
            if (!mountedRef.current) return;
            setPopup(null);
          }

          if (step.wayWins.length > 0) {
            highlightWinCells(step.wayWins);
            runningMult += step.winMult;
            const stepWinEgp = step.winMult * res.baseBet;
            setLastWinMult(runningMult);
            setLastWinEgp(runningMult * res.baseBet);
            showFloatingWin(stepWinEgp, step.winMult);
            if (step.winMult >= 10) triggerJuice({ coins: true });
            if (!muted) sfx.win();
          }
          setStatusBanner(
            step.note
              ? `SPIN ${step.spinNumber}/${step.totalSpins} · ${step.note}`
              : `FREE SPINS LEFT ${step.totalSpins - step.spinNumber}`
          );
          await sleep(
            fsAutoRef.current
              ? step.note || step.wayWins.length > 0
                ? turbo ? 420 : 680
                : turbo ? 240 : 400
              : 320
          );
        }

        // Dramatic Wolf Blow-Down with Wind Gust sweep!
        setWinningKeys(new Set());
        setPhase('blow_down');
        setStatusBanner('WOLF BLOW-DOWN! Revealing Houses...');
        setWindGustSeq((s) => s + 1);
        triggerJuice({ shake: true, flash: true });
        await sleep(650);

        const nextReveals: Record<string, RevealCell> = {};
        for (const rev of res.reveals) {
          if (!mountedRef.current) return;
          nextReveals[`${rev.col}-${rev.row}`] = rev;
          setRevealedMap({ ...nextReveals });
          runningMult += rev.prizeMult;
          setLastWinMult(runningMult);
          setLastWinEgp(runningMult * res.baseBet);
          if (rev.jackpot || rev.prizeMult >= 25) {
            triggerJuice({ shake: true, flash: true, coins: true });
          }
          if (!muted) {
            if (rev.jackpot) sfx.win();
            else sfx.click();
          }
          await sleep(turbo ? 160 : 240);
        }

        if (res.payoutAmount > 0) {
          triggerJuice({ coins: true, flash: true });
          showFloatingWin(res.payoutAmount, res.totalMult);
        }
        setStatusBanner(`TOTAL WIN: ${res.totalMult.toFixed(1)}× · ${formatEgp(res.payoutAmount)} EGP`);
        if (!muted) sfx.win();
      } else if (res.wayWins.length === 0) {
        setStatusBanner(lang === 'ar' ? 'ضع رهانك واضغط Spin' : 'PLACE YOUR BETS!');
      }

      setLastWinMult(res.totalMult);
      setLastWinEgp(res.payoutAmount);
      if (res.payoutAmount > 0) setSessionBestEgp((prev) => Math.max(prev, res.payoutAmount));
      onBalanceUpdate(res.user, res.fairness);
      setPhase('summary');
    } catch (err: unknown) {
      setSpinningReels([false, false, false, false, false]);
      setAnticipationReels([false, false, false, false, false]);
      setWheelSpinning(false);
      setWheelAwaitingSpin(false);
      setFsAwaitingSpin(false);
      wheelSpinResolverRef.current = null;
      fsSpinResolverRef.current = null;
      setErrorMsg(err instanceof Error ? err.message : 'Spin failed. Please try again.');
      setPhase('idle');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  function handlePlayerFreeSpin() {
    if (!fsAwaitingSpin) return;
    setFsAwaitingSpin(false);
    if (fsSpinResolverRef.current) {
      const resolve = fsSpinResolverRef.current;
      fsSpinResolverRef.current = null;
      resolve();
    }
  }

  const winningWedge = winningWedgeIdx !== null ? WHEEL_WEDGES[winningWedgeIdx] : null;
  const canQuickStop = busy && (phase === 'base_spin' || phase === 'free_spins') && spinningReels.some(Boolean);
  const fsRemaining = freeSpinCounter ? Math.max(0, freeSpinCounter.total - freeSpinCounter.cur) : 0;

  function handleMainSpinClick() {
    if (wheelAwaitingSpin) {
      handlePlayerSpinWheel();
      return;
    }
    if (fsAwaitingSpin) {
      handlePlayerFreeSpin();
      return;
    }
    if (canQuickStop) {
      quickStopRef.current = true;
      return;
    }
    if (!busy) {
      void runSpin('none');
    }
  }

  actionRef.current = handleMainSpinClick;

  /** Shared GPU-optimized wheel drum renderer — unique gradient IDs prevent SVG collisions between header preview and centered drop overlay */
  const renderWheelDrum = (isOverlay: boolean) => {
    const idPrefix = isOverlay ? 'ov' : 'hd';
    const isActiveSpin = isOverlay && wheelSpinning;
    const isActiveAwait = isOverlay && wheelAwaitingSpin;
    const showWinner = isOverlay && winningWedge && !wheelSpinning;
    const rotDeg = isOverlay ? wheelRotation : 0;

    return (
      <div
        className={`relative flex flex-col items-center select-none ${
          isActiveAwait ? 'cursor-pointer pointer-events-auto' : 'pointer-events-none'
        }`}
        onClick={isActiveAwait ? handlePlayerSpinWheel : undefined}
      >
        <div
          className={`relative ${
            isOverlay
              ? 'w-[318px] h-[318px] sm:w-[440px] sm:h-[440px] overflow-visible'
              : 'w-[348px] h-[222px] sm:w-[536px] sm:h-[314px] overflow-hidden'
          }`}
        >
          {/* Rotating Golden God-Rays Sunburst (only animated on the active dropped Bonus Wheel!) */}
          {isOverlay && (
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[430px] h-[430px] sm:w-[590px] sm:h-[590px] rounded-full animate-bh-sunburst opacity-50"
              style={{
                animationPlayState: isActiveSpin ? 'paused' : 'running',
                background:
                  'conic-gradient(from 0deg, transparent 0deg, rgba(253,224,71,0.54) 10deg, transparent 22deg, rgba(251,191,36,0.38) 38deg, transparent 52deg, rgba(16,185,129,0.4) 72deg, transparent 88deg, rgba(253,224,71,0.5) 106deg, transparent 122deg, rgba(251,146,60,0.38) 144deg, transparent 162deg, rgba(253,224,71,0.5) 182deg, transparent 198deg, rgba(56,189,248,0.36) 222deg, transparent 240deg, rgba(253,224,71,0.52) 262deg, transparent 278deg, rgba(251,191,36,0.4) 304deg, transparent 322deg, rgba(253,224,71,0.52) 340deg, transparent 360deg)',
              }}
            />
          )}

          {/* Smooth Ambient Aura (static radial gradient — zero blur recompute during spin) */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 rounded-full ${
              isOverlay
                ? 'top-1/2 -translate-y-1/2 w-[368px] h-[368px] sm:w-[520px] sm:h-[520px]'
                : '-bottom-8 w-[380px] h-[380px] sm:w-[560px] sm:h-[560px]'
            } ${isActiveSpin ? 'opacity-95' : 'animate-bh-aura'}`}
            style={{
              background:
                showWinner && winningWedge
                  ? `radial-gradient(circle, ${winningWedge.gradOuter}99 0%, rgba(250,204,21,0.42) 48%, transparent 72%)`
                  : isActiveAwait
                    ? 'radial-gradient(circle, rgba(16,185,129,0.45) 0%, rgba(251,191,36,0.38) 44%, transparent 72%)'
                    : 'radial-gradient(circle, rgba(251,191,36,0.46) 0%, rgba(16,185,129,0.22) 50%, transparent 72%)',
            }}
          />

          {/* Centered Wheel Drum */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 ${
              isOverlay
                ? 'top-1/2 -translate-y-1/2 w-[312px] h-[312px] sm:w-[432px] sm:h-[432px]'
                : '-bottom-2 w-[332px] h-[332px] sm:w-[492px] sm:h-[492px]'
            }`}
          >
            {/* Dual-layer brushed gold metallic outer bezel */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-b from-[#fef9c3] via-[#d97706] to-[#451a03] p-[6px] sm:p-[8px] shadow-[0_20px_54px_rgba(0,0,0,0.92),0_0_32px_rgba(251,191,36,0.48)]">
              <div className="w-full h-full rounded-full bg-gradient-to-b from-[#2c1205] via-[#120703] to-[#240d04] relative ring-1 ring-inset ring-amber-200/35">
                {/* 32 GPU-composited chasing jewel LED marquee bulbs */}
                {Array.from({ length: BULB_COUNT }).map((_, i) => {
                  const angleDeg = (360 / BULB_COUNT) * i;
                  const rad = ((angleDeg - 90) * Math.PI) / 180;
                  const radiusPct = 49.4;
                  const left = 50 + radiusPct * Math.cos(rad);
                  const top = 50 + radiusPct * Math.sin(rad);
                  const warm = i % 2 === 0;
                  return (
                    <span
                      key={i}
                      className={`absolute w-[5px] h-[5px] sm:w-[6.5px] sm:h-[6.5px] rounded-full z-30 -translate-x-1/2 -translate-y-1/2 ${
                        warm ? 'bg-[#fef9c3]' : 'bg-[#fbbf24]'
                      } ${
                        !isOverlay
                          ? 'opacity-90'
                          : isActiveSpin
                            ? 'animate-bh-bulb-fast will-change-transform'
                            : 'animate-bh-bulb will-change-transform'
                      }`}
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        boxShadow: isOverlay ? '0 0 6px #fde047' : undefined,
                        animationDelay: isOverlay ? `${(i % 8) * (isActiveSpin ? 0.04 : 0.12)}s` : undefined,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Isolated GPU-promoted rotating wheel face */}
            <div
              className="absolute inset-[13px] sm:inset-[17px] rounded-full overflow-hidden will-change-transform"
              style={{
                transform: `rotate3d(0, 0, 1, ${rotDeg}deg) translateZ(0)`,
                backfaceVisibility: 'hidden',
                transition: isActiveSpin
                  ? 'transform 4.2s cubic-bezier(0.1, 0.92, 0.14, 1)'
                  : 'none',
              }}
            >
              <svg viewBox="0 0 320 320" className="w-full h-full">
                <defs>
                  {WHEEL_WEDGES.map((w, i) => (
                    <radialGradient
                      key={`wg-${i}`}
                      id={`${idPrefix}-bhWedgeGrad-${i}`}
                      cx="50%"
                      cy="50%"
                      r="54%"
                    >
                      <stop offset="14%" stopColor={w.gradInner} />
                      <stop offset="72%" stopColor={w.gradOuter} />
                      <stop offset="100%" stopColor={w.gradInner} />
                    </radialGradient>
                  ))}
                  <linearGradient id={`${idPrefix}-bhSpokeGold`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="35%" stopColor="#fde047" />
                    <stop offset="70%" stopColor="#b45309" />
                    <stop offset="100%" stopColor="#fef08a" />
                  </linearGradient>
                </defs>

                {WHEEL_WEDGES.map((w, i) => {
                  const seg = 360 / WHEEL_WEDGES.length;
                  const startRad = ((i * seg - 90) * Math.PI) / 180;
                  const endRad = (((i + 1) * seg - 90) * Math.PI) / 180;
                  const midRad = (((i + 0.5) * seg - 90) * Math.PI) / 180;
                  const x1 = 160 + 158 * Math.cos(startRad);
                  const y1 = 160 + 158 * Math.sin(startRad);
                  const x2 = 160 + 158 * Math.cos(endRad);
                  const y2 = 160 + 158 * Math.sin(endRad);
                  const isWinner = isOverlay && winningWedgeIdx === i && !wheelSpinning;
                  return (
                    <g key={i} className={isWinner ? 'animate-bh-wedge-glow' : ''}>
                      <path
                        d={`M160 160 L${x1} ${y1} A158 158 0 0 1 ${x2} ${y2} Z`}
                        fill={isWinner ? '#fef08a' : `url(#${idPrefix}-bhWedgeGrad-${i})`}
                        stroke={`url(#${idPrefix}-bhSpokeGold)`}
                        strokeWidth={isWinner ? '4.8' : '3'}
                      />
                      <circle cx={160 + 96 * Math.cos(midRad - 0.14)} cy={160 + 96 * Math.sin(midRad - 0.14)} r="2.2" fill={w.sparkColor} opacity="0.88" />
                      <circle cx={160 + 76 * Math.cos(midRad + 0.12)} cy={160 + 76 * Math.sin(midRad + 0.12)} r="1.5" fill="#ffffff" opacity="0.78" />
                      <circle cx={160 + 114 * Math.cos(midRad + 0.08)} cy={160 + 114 * Math.sin(midRad + 0.08)} r="1.4" fill="#fef9c3" opacity="0.74" />
                      <circle cx={160 + 151 * Math.cos(startRad)} cy={160 + 151 * Math.sin(startRad)} r="3.6" fill="#fef9c3" stroke="#451a03" strokeWidth="1.3" />
                    </g>
                  );
                })}
                <circle cx="160" cy="160" r="154" fill="none" stroke="rgba(0,0,0,0.36)" strokeWidth="7" />
              </svg>

              {/* Rotating Illustrated Items (clean crisp silhouettes — zero per-frame filter lag) */}
              {WHEEL_WEDGES.map((w, i) => {
                const midAngle = i * 30 + 15;
                return (
                  <div
                    key={i}
                    className="absolute inset-0 flex justify-center"
                    style={{ transform: `rotate(${midAngle}deg)` }}
                  >
                    <div className={`${isOverlay ? 'mt-[11px] sm:mt-[18px]' : 'mt-[13px] sm:mt-[21px]'} flex flex-col items-center`}>
                      {w.kind === 'house' && (
                        <WheelHouseIcon className={isOverlay ? 'w-10 h-10 sm:w-[58px] sm:h-[58px]' : 'w-11 h-11 sm:w-[64px] sm:h-[64px]'} />
                      )}
                      {w.kind === 'bank' && (
                        <WheelPiggyIcon className={isOverlay ? 'w-10 h-10 sm:w-[58px] sm:h-[58px]' : 'w-11 h-11 sm:w-[64px] sm:h-[64px]'} />
                      )}
                      {w.kind === 'windmill' && (
                        <WheelWindmillIcon className={isOverlay ? 'w-10 h-10 sm:w-[58px] sm:h-[58px]' : 'w-11 h-11 sm:w-[64px] sm:h-[64px]'} />
                      )}
                      {(w.kind === 'grand' || w.kind === 'major' || w.kind === 'minor' || w.kind === 'mini') && (
                        <span
                          className="font-display font-black text-[11px] sm:text-[15px] tracking-[0.14em] text-white"
                          style={{
                            WebkitTextStroke: '1.1px rgba(15,10,0,0.95)',
                            writingMode: 'vertical-rl',
                            textOrientation: 'mixed',
                            transform: 'rotate(180deg)',
                          }}
                        >
                          {w.label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Curved specular glass dome sheen */}
            <div
              className="pointer-events-none absolute inset-[13px] sm:inset-[17px] rounded-full"
              style={{
                background:
                  'radial-gradient(ellipse 78% 42% at 50% 13%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.08) 46%, transparent 74%)',
              }}
            />

            {/* Winner spotlight beam */}
            {showWinner && winningWedge && (
              <div
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-0 w-36 h-40 rounded-full opacity-85 animate-bh-aura-fast"
                style={{ background: `radial-gradient(circle, ${winningWedge.gradOuter}, transparent 68%)` }}
              />
            )}

            {/* Center Hub */}
            <div className="absolute inset-0 flex items-center justify-center z-20">
              {isActiveAwait ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayerSpinWheel();
                  }}
                  className="pointer-events-auto relative px-6 py-3 sm:px-9 sm:py-4 rounded-full bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-700 hover:brightness-110 active:scale-95 border-[3px] border-amber-100 shadow-[0_0_40px_rgba(16,185,129,0.9),0_12px_30px_rgba(0,0,0,0.9)] text-center cursor-pointer transition-transform animate-bh-breathe"
                >
                  <div className="font-display text-sm sm:text-xl font-black text-[#032418] tracking-[0.14em] leading-none">
                    {lang === 'ar' ? 'اضغط للدوران' : 'TAP TO SPIN'}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-black text-emerald-950/80 uppercase tracking-[0.18em] mt-0.5">
                    {lang === 'ar' ? 'عجلة المكافآت' : 'BONUS WHEEL'}
                  </div>
                </button>
              ) : (
                <div
                  className={`relative px-5 py-2.5 sm:px-7 sm:py-3 rounded-full bg-gradient-to-b from-[#2f1204] via-[#6b240b] to-[#1a0a02] border-[3px] border-amber-200 shadow-[0_14px_36px_rgba(0,0,0,0.95),0_0_26px_rgba(251,191,36,0.52),inset_0_1.5px_0_rgba(255,255,255,0.5)] text-center transition-transform ${
                    isActiveSpin ? 'scale-105' : ''
                  }`}
                >
                  <div className="font-display text-[10px] sm:text-xs font-black text-amber-200 tracking-[0.22em] leading-none">
                    BRICK HOUSE
                  </div>
                  <div className="font-display text-base sm:text-2xl font-black bg-gradient-to-b from-white via-yellow-300 to-orange-500 bg-clip-text text-transparent tracking-tight leading-none mt-0.5">
                    BONANZA
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Weighted Bottom Golden Pointer Flapper with Ruby Pivot */}
        <div className="relative z-30 -mt-3.5 h-8 w-11 pointer-events-none">
          <div
            className={`absolute left-1/2 top-0 origin-top ${
              isActiveSpin ? 'animate-bh-flapper' : '-translate-x-1/2'
            }`}
          >
            <div className="w-0 h-0 border-l-[16px] border-r-[16px] border-b-[26px] border-l-transparent border-r-transparent border-b-amber-300 relative">
              <div className="w-0 h-0 border-l-[9px] border-r-[9px] border-b-[15px] border-l-transparent border-r-transparent border-b-yellow-100 absolute -left-[9px] top-[8px]" />
            </div>
            <span className="absolute left-1/2 -translate-x-1/2 bottom-[-3px] w-4 h-4 rounded-full bg-gradient-to-b from-rose-200 via-rose-500 to-rose-900 border border-amber-100" />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* AAA Luxury Glassmorphic Slot Cabinet */}
      <div
        key={shakeSeq > 0 ? `shake-${shakeSeq}` : 'cabinet'}
        className={`relative rounded-[30px] overflow-hidden border border-amber-300/50 shadow-[0_30px_80px_rgba(0,0,0,0.88),0_0_48px_rgba(245,158,11,0.14),0_0_42px_rgba(16,185,129,0.14)] bg-[#061310] ${
          shakeSeq > 0 ? 'animate-bh-shake' : ''
        }`}
      >
        {/* Full-bleed atmospheric backdrop */}
        <img
          src="/src/assets/images/game_brick_house_slot_1798110203638.jpg"
          alt="Brick House Bonanza"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-32 scale-[1.04] pointer-events-none"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_48%_at_50%_12%,rgba(251,191,36,0.24),transparent_60%),radial-gradient(ellipse_at_50%_100%,rgba(16,185,129,0.22),transparent_55%),linear-gradient(180deg,rgba(4,20,16,0.5)_0%,rgba(7,16,24,0.78)_44%,rgba(4,12,10,0.97)_100%)] pointer-events-none" />

        {/* Warm Volumetric Corner Spotlight Cones (zero-cost static CSS gradients) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 38% 58% at 0% 0%, rgba(253,224,71,0.16) 0%, transparent 66%), radial-gradient(ellipse 38% 58% at 100% 0%, rgba(52,211,153,0.14) 0%, transparent 66%)',
          }}
        />

        {/* Ambient floating golden bokeh & fireflies */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {BOKEH_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="absolute rounded-full animate-bh-bokeh will-change-transform"
              style={{
                left: p.left,
                bottom: p.bottom,
                width: `${p.size}px`,
                height: `${p.size}px`,
                background: `radial-gradient(circle, ${p.color} 0%, transparent 72%)`,
                animationDelay: p.delay,
                animationDuration: p.dur,
                animationPlayState: wheelSpinning || phase === 'wheel' ? 'paused' : 'running',
              }}
            />
          ))}
        </div>

        {/* Dedicated Full-Circle Centered Bonus Wheel Drop Overlay (Zero layout shift & 60fps smooth!) */}
        {phase === 'wheel' && !popup && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/82 px-3 py-4">
            <div className="animate-bh-wheel-drop flex flex-col items-center">
              {renderWheelDrum(true)}
            </div>
            <div className="text-center space-y-1.5 relative z-30">
              {wheelAwaitingSpin ? (
                <div className="font-display text-xs sm:text-sm font-black tracking-[0.22em] text-emerald-300 uppercase">
                  {lang === 'ar' ? 'اضغط على العجلة أو مسافة للدوران' : 'Tap Wheel or Press Space'}
                </div>
              ) : wheelSpinning ? (
                <div className="font-display text-xs sm:text-sm font-black tracking-[0.22em] text-amber-200 uppercase">
                  {lang === 'ar' ? 'حظاً موفقاً...' : 'Spinning for Bonus...'}
                </div>
              ) : winningWedge ? (
                <div className="font-display text-sm sm:text-base font-black tracking-[0.2em] text-yellow-200 uppercase">
                  {winningWedge.label ? `${winningWedge.label} JACKPOT` : FEATURE_META[winningWedge.feature].title}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] font-semibold tracking-wider text-amber-100/70 uppercase">
                <span>Mega Bank</span>
                <span aria-hidden="true" className="text-amber-300/40">·</span>
                <span>Windmill</span>
                <span aria-hidden="true" className="text-amber-300/40">·</span>
                <span>Brick House</span>
                <span aria-hidden="true" className="text-amber-300/40">·</span>
                <span>Jackpots</span>
              </div>
            </div>
          </div>
        )}

        {/* Impact screen flash overlay */}
        {flashSeq > 0 && (
          <div
            key={`flash-${flashSeq}`}
            className="pointer-events-none absolute inset-0 z-50 bg-gradient-to-b from-amber-200/45 via-yellow-100/20 to-transparent animate-bh-flash"
          />
        )}

        {/* Shimmering top cabinet bezel light sweep */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-amber-600/30 via-amber-200/90 to-amber-600/30" />
          <div className="w-1/3 h-full bg-gradient-to-r from-transparent via-white to-transparent animate-bh-shimmer" />
        </div>

        <div className="relative z-10 p-2.5 sm:p-4 space-y-2">
          {/* Clean Top Control Strip */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-200/85 min-w-0">
              <span className="tracking-wider uppercase font-bold whitespace-nowrap">243 Ways</span>
              {sessionBestEgp > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="font-mono-num text-yellow-200 whitespace-nowrap truncate">
                    Best {formatEgp(sessionBestEgp)}
                  </span>
                </>
              )}
              {lastFairness && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenFairness(lastFairness)}
                    className="text-emerald-300 hover:text-emerald-200 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Verify
                  </button>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTurbo((t) => !t)}
                aria-label="Toggle turbo speed"
                className={`h-8 px-2.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  turbo
                    ? 'bg-amber-400 border-amber-100 text-amber-950 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                    : 'bg-[#081713]/85 hover:bg-[#0e261f]/90 border-white/15 text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Turbo
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Toggle sound"
                className="h-8 w-8 rounded-full bg-[#081713]/85 hover:bg-[#0e261f]/90 border border-white/15 text-slate-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setShowInfo((s) => !s)}
                className="h-8 px-2.5 rounded-full bg-[#081713]/85 hover:bg-[#0e261f]/90 border border-white/15 text-[11px] font-bold text-amber-200 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Info className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'القواعد' : 'Rules'}
                {showInfo ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Stationary Mounted Overhead Wheel Preview (full-circle interactive drum opens in centered spring-drop overlay!) */}
          <div className="relative z-20 -mb-10 sm:-mb-12 flex flex-col items-center pointer-events-none">
            {renderWheelDrum(false)}
          </div>

          {/* Glowing Sculpted Jackpot Meters */}
          <div className="relative z-10 grid grid-cols-2 gap-3 sm:gap-32 pt-0.5 px-0.5">
            <div className="space-y-1.5">
              <div className="rounded-xl bg-gradient-to-r from-rose-950/95 via-rose-700/95 to-rose-950/95 border border-rose-300/70 shadow-[0_0_20px_rgba(244,63,94,0.34),inset_0_1px_0_rgba(255,255,255,0.32)] px-2.5 py-1 flex items-center justify-between">
                <span className="text-[10px] font-black text-amber-200 tracking-[0.14em]">GRAND</span>
                <span className="font-mono-num text-xs font-extrabold text-white drop-shadow">
                  {formatEgp(baseBet * JACKPOT_MULT.grand)}
                </span>
              </div>
              <div className="rounded-xl bg-gradient-to-r from-sky-950/95 via-sky-700/95 to-sky-950/95 border border-sky-300/65 shadow-[0_0_16px_rgba(56,189,248,0.28),inset_0_1px_0_rgba(255,255,255,0.28)] px-2.5 py-1 flex items-center justify-between w-[86%]">
                <span className="text-[10px] font-black text-sky-100 tracking-[0.14em]">MINOR</span>
                <span className="font-mono-num text-xs font-extrabold text-white drop-shadow">
                  {formatEgp(baseBet * JACKPOT_MULT.minor)}
                </span>
              </div>
            </div>
            <div className="space-y-1.5 flex flex-col items-end">
              <div className="w-full rounded-xl bg-gradient-to-r from-purple-950/95 via-purple-700/95 to-purple-950/95 border border-purple-300/70 shadow-[0_0_20px_rgba(192,132,252,0.34),inset_0_1px_0_rgba(255,255,255,0.32)] px-2.5 py-1 flex items-center justify-between">
                <span className="font-mono-num text-xs font-extrabold text-white drop-shadow">
                  {formatEgp(baseBet * JACKPOT_MULT.major)}
                </span>
                <span className="text-[10px] font-black text-purple-100 tracking-[0.14em]">MAJOR</span>
              </div>
              <div className="w-[86%] rounded-xl bg-gradient-to-r from-emerald-950/95 via-emerald-700/95 to-emerald-950/95 border border-emerald-300/65 shadow-[0_0_16px_rgba(52,211,153,0.28),inset_0_1px_0_rgba(255,255,255,0.28)] px-2.5 py-1 flex items-center justify-between">
                <span className="font-mono-num text-xs font-extrabold text-white drop-shadow">
                  {formatEgp(baseBet * JACKPOT_MULT.mini)}
                </span>
                <span className="text-[10px] font-black text-emerald-100 tracking-[0.14em]">MINI</span>
              </div>
            </div>
          </div>

          {/* 5×3 Reel Window with Separate Stationary Sticky Frame Overlay */}
          <div className="relative rounded-2xl overflow-hidden border-[2.5px] border-amber-300/80 shadow-[0_16px_46px_rgba(0,0,0,0.88),0_0_30px_rgba(245,158,11,0.22)]">
            <div className="h-2.5 bh-brick-header-wall border-b border-amber-200/60" />

            <div className="bg-[radial-gradient(circle_at_50%_0%,#114a32_0%,#062017_62%,#03120d_100%)] p-1.5 sm:p-2.5 relative overflow-hidden">
              {/* Hairline glowing vertical golden rail dividers between reels */}
              <div className="pointer-events-none absolute inset-y-2 inset-x-1.5 sm:inset-x-2.5 grid grid-cols-5 z-10">
                {[0, 1, 2, 3, 4].map((c) => (
                  <div key={c} className="relative">
                    {c < 4 && (
                      <span className="absolute top-0 bottom-0 -right-[2px] sm:-right-[3px] w-[1px] bg-gradient-to-b from-transparent via-amber-200/35 to-transparent" />
                    )}
                  </div>
                ))}
              </div>
              {/* LAYER 0: Pure Spinning / Smoothly Dropping Symbol Reels (Zero frames inside!) */}
              <div className="grid grid-cols-5 gap-1 sm:gap-1.5 relative z-0">
                {[0, 1, 2, 3, 4].map((col) => {
                  const isSpinning = spinningReels[col];
                  const hasSettled = settledReels[col] > 0;
                  return (
                    <div
                      key={col}
                      style={{ contain: 'layout paint' }}
                      className="relative h-[228px] sm:h-[300px] lg:h-[322px] rounded-xl overflow-hidden bg-gradient-to-b from-[#031610]/95 via-[#0a3625]/92 to-[#02120d]/95 border border-emerald-200/18 shadow-[inset_0_3px_20px_rgba(0,0,0,0.74)]"
                    >
                      {isSpinning ? (
                        SPIN_STRIP_NODES[col]
                      ) : (
                        <div
                          key={settledReels[col]}
                          className={`relative h-full grid grid-rows-3 ${hasSettled ? 'animate-bh-reel-slam' : ''}`}
                        >
                          {/* Brief silky golden light sheen sweeping down when reel lands */}
                          {hasSettled && (
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-amber-200/28 to-transparent animate-bh-land-sheen z-10" />
                          )}
                          {[0, 1, 2].map((row) => {
                            const sym = grid[col][row];
                            const key = `${col}-${row}`;
                            const isWin = winningKeys.has(key);
                            const isRevealed = Boolean(revealedMap[key]);
                            const isSpecial = sym === 'bank' || sym === 'wheel' || sym === 'wild';
                            return (
                              <div
                                key={row}
                                className={`relative flex items-center justify-center p-1 sm:p-1.5 rounded-lg transition-colors duration-200 ${
                                  isWin
                                    ? 'bg-amber-400/26 shadow-[inset_0_0_24px_rgba(250,204,21,0.75)]'
                                    : ''
                                }`}
                              >
                                <div
                                  className={`w-[94%] h-[94%] ${
                                    hasSettled && !isWin ? 'animate-bh-icon-drop' : ''
                                  }`}
                                  style={
                                    hasSettled && !isWin
                                      ? { animationDelay: `${row * 30}ms` }
                                      : undefined
                                  }
                                >
                                  <div
                                    className={`w-full h-full transition-transform duration-200 ${
                                      isWin
                                        ? 'scale-110 animate-bh-scatter-flash'
                                        : isSpecial && !isRevealed
                                          ? 'animate-bh-breathe'
                                          : ''
                                    } ${isRevealed ? 'opacity-15 scale-90' : ''}`}
                                  >
                                    <BrickHouseSymbolArt symbol={sym} />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-7 bg-gradient-to-b from-black/70 to-transparent" />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/70 to-transparent" />
                    </div>
                  );
                })}
              </div>
              {/* Subtle crystal glass glare band across upper cabinet */}
              <div
                className="pointer-events-none absolute inset-x-2 top-1.5 h-16 rounded-t-xl opacity-30 z-10"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 55%, transparent 100%)',
                }}
              />

              {/* LAYER 10: STATIONARY Sticky Frame Overlay & Blow-Down Reveals (NEVER moves!) */}
              <div className="pointer-events-none absolute inset-1.5 sm:inset-2.5 grid grid-cols-5 grid-rows-3 gap-1 sm:gap-1.5 z-10">
                {[0, 1, 2].map((row) =>
                  [0, 1, 2, 3, 4].map((col) => {
                    const key = `${col}-${row}`;
                    const tier = frameLookup.get(key);
                    const reveal = revealedMap[key];
                    const pulse = upgradePulses[key];

                    if (!tier && !reveal) {
                      return <div key={key} />;
                    }

                    return (
                      <div key={key} className="relative rounded-xl">
                        {tier && (
                          <div
                            key={`${key}-${tier}-${pulse?.seq ?? 0}`}
                            className={`absolute inset-0 rounded-xl ${frameClass(tier)} ${
                              pulse ? 'animate-bh-frame-upgrade' : ''
                            }`}
                          >
                            {/* Expanding golden shockwave burst on lock/upgrade */}
                            {pulse && (
                              <>
                                <span className="absolute inset-0 rounded-xl border-2 border-yellow-100 animate-bh-shockwave" />
                                {!reveal && (
                                  <span
                                    key={`tag-${pulse.seq}`}
                                    className="absolute left-1/2 -top-2 px-1.5 py-[1px] rounded bg-amber-300 text-amber-950 font-display text-[8px] sm:text-[9px] font-black tracking-wider shadow-lg animate-bh-float-tag whitespace-nowrap"
                                  >
                                    {pulse.label}
                                  </span>
                                )}
                              </>
                            )}
                            {/* Miniature sculpted corner rivet dots */}
                            <span className="absolute top-1 left-1 w-1.5 h-1.5 rounded-full bg-amber-100/80 shadow" />
                            <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-100/80 shadow" />
                            {!reveal && (
                              <span
                                className={`absolute top-1 right-1 px-1.5 py-[1px] rounded text-[7px] sm:text-[8px] font-black tracking-wider border shadow ${frameBadgeStyle(
                                  tier
                                )}`}
                              >
                                {frameBadgeText(tier)}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Wolf Blow-Down Burst Reveal Card inside stationary frame */}
                        {reveal && (
                          <div className="absolute inset-1 rounded-lg animate-bh-house-burst flex flex-col items-center justify-center shadow-[0_0_26px_rgba(250,204,21,0.7)]">
                            {reveal.jackpot ? (
                              <div
                                className={`w-full h-full rounded-lg bg-gradient-to-b border-2 flex flex-col items-center justify-center ${jackpotBadgeStyle(
                                  reveal.jackpot
                                )}`}
                              >
                                <span className="text-[9px] sm:text-[10px] font-black tracking-widest">
                                  {reveal.jackpot.toUpperCase()}
                                </span>
                                <span className="font-mono-num text-sm sm:text-lg font-black text-white drop-shadow">
                                  {reveal.prizeMult}×
                                </span>
                              </div>
                            ) : (
                              <div className="w-full h-full rounded-lg bg-gradient-to-b from-[#0d2820]/95 via-[#071813]/95 to-[#040d0a]/95 border border-amber-300/90 flex flex-col items-center justify-center">
                                <span className="text-[8px] font-bold tracking-wider text-amber-200/85">
                                  {frameBadgeText(reveal.tier)}
                                </span>
                                <span className="font-mono-num text-sm sm:text-xl font-black text-emerald-300 drop-shadow">
                                  {reveal.prizeMult.toFixed(1)}×
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* LAYER 20: Stationary Anticipation Column Outline */}
              <div className="pointer-events-none absolute inset-1.5 sm:inset-2.5 grid grid-cols-5 gap-1 sm:gap-1.5 z-20">
                {[0, 1, 2, 3, 4].map((col) =>
                  anticipationReels[col] ? (
                    <div
                      key={col}
                      className="rounded-xl border-2 border-yellow-200 animate-bh-anticipation"
                    />
                  ) : (
                    <div key={col} />
                  )
                )}
              </div>

              {/* Wolf Blow-Down Wind Gust Sweep */}
              {windGustSeq > 0 && (
                <div
                  key={`wind-${windGustSeq}`}
                  className="pointer-events-none absolute inset-0 z-25 overflow-hidden"
                >
                  <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-cyan-100/48 to-transparent animate-bh-wind-gust will-change-transform" />
                </div>
              )}

              {/* Golden Coin & Star Fountain Particle Burst */}
              {coinBurstSeq > 0 && (
                <div
                  key={`coins-${coinBurstSeq}`}
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
                >
                  {COIN_BURST_VECTORS.map((c, idx) => (
                    <span
                      key={idx}
                      className={`absolute rounded-full animate-bh-coin ${
                        c.isStar
                          ? 'bg-gradient-to-b from-white to-yellow-300 shadow-[0_0_12px_#fef08a]'
                          : 'bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-700 border border-yellow-100 shadow-[0_0_10px_#f59e0b]'
                      }`}
                      style={
                        {
                          width: `${c.size}px`,
                          height: `${c.size}px`,
                          animationDelay: c.delay,
                          '--bh-tx': `${c.tx}px`,
                          '--bh-ty': `${c.ty}px`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>
              )}

              {/* Floating Win Popup gliding over the reels */}
              {floatingWin && !popup && (
                <div
                  key={floatingWin.seq}
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                >
                  <div className="animate-bh-win-float text-center">
                    <div className="font-display text-xs sm:text-sm font-black tracking-[0.22em] text-amber-200 drop-shadow">
                      {winTierLabel(floatingWin.mult)}
                    </div>
                    <div className="font-display text-3xl sm:text-5xl font-black bg-gradient-to-b from-white via-yellow-200 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_6px_16px_rgba(0,0,0,0.95)]">
                      +{formatEgp(floatingWin.amount)} EGP
                    </div>
                    <div className="inline-block mt-1 px-3 py-0.5 rounded-full bg-emerald-400 text-[#032116] font-mono-num text-xs font-black shadow-lg">
                      {floatingWin.mult.toFixed(2)}×
                    </div>
                  </div>
                </div>
              )}

              {/* Celebration Popups (Feature / Free Spins / Extra Spin / Jackpot) */}
              {popup && (
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/62 p-4">
                  <div className="relative flex flex-col items-center text-center animate-bh-pop">
                    <div
                      className={`absolute -inset-24 rounded-full opacity-60 animate-bh-sunburst ${
                        popup.type === 'feature'
                          ? 'bg-[conic-gradient(from_0deg,transparent_0deg,#38bdf8_16deg,transparent_36deg,#facc15_52deg,transparent_72deg,#38bdf8_88deg,transparent_108deg,#facc15_124deg,transparent_144deg,#38bdf8_160deg,transparent_180deg,#facc15_196deg,transparent_216deg,#38bdf8_232deg,transparent_252deg,#facc15_268deg,transparent_288deg,#38bdf8_304deg,transparent_324deg,#facc15_340deg,transparent_360deg)]'
                          : 'bg-[conic-gradient(from_0deg,transparent_0deg,#facc15_16deg,transparent_36deg,#facc15_52deg,transparent_72deg,#facc15_88deg,transparent_108deg,#facc15_124deg,transparent_144deg,#facc15_160deg,transparent_180deg,#facc15_196deg,transparent_216deg,#facc15_232deg,transparent_252deg,#facc15_268deg,transparent_288deg,#facc15_304deg,transparent_324deg,#facc15_340deg,transparent_360deg)]'
                      }`}
                    />
                    <div
                      className={`relative z-10 px-8 py-5 border-[3px] shadow-[0_20px_60px_rgba(0,0,0,0.92)] ${
                        popup.type === 'freespins'
                          ? 'rounded-t-[48px] rounded-b-2xl bg-gradient-to-b from-[#fcd34d] via-[#b45309] to-[#451a03] border-amber-100 shadow-[0_20px_60px_rgba(0,0,0,0.92),0_0_48px_rgba(251,191,36,0.7)]'
                          : popup.type === 'feature'
                            ? 'rounded-3xl bg-gradient-to-b from-amber-300 via-orange-600 to-amber-950 border-sky-200 shadow-[0_20px_60px_rgba(0,0,0,0.92),0_0_48px_rgba(56,189,248,0.62)]'
                            : popup.type === 'jackpot'
                              ? 'rounded-3xl bg-gradient-to-b from-rose-400 via-rose-700 to-rose-950 border-amber-200 shadow-[0_20px_60px_rgba(0,0,0,0.92),0_0_48px_rgba(244,63,94,0.68)]'
                              : 'rounded-3xl bg-gradient-to-b from-amber-300 via-orange-600 to-amber-950 border-amber-100 shadow-[0_20px_60px_rgba(0,0,0,0.92),0_0_44px_rgba(251,191,36,0.65)]'
                      }`}
                    >
                      {popup.type === 'feature' && (
                        <div className="mx-auto w-20 h-20 mb-1.5 drop-shadow-[0_0_18px_rgba(125,211,252,0.85)]">
                          {popup.title === 'MEGA BANK' ? (
                            <WheelPiggyIcon className="w-full h-full" />
                          ) : popup.title === 'WINDMILL' ? (
                            <WheelWindmillIcon className="w-full h-full" />
                          ) : (
                            <WheelHouseIcon className="w-full h-full" />
                          )}
                        </div>
                      )}
                      {popup.type === 'freespins' && (
                        <div className="font-mono-num text-4xl sm:text-5xl font-black text-white leading-none drop-shadow-[0_3px_0_#78350f] mb-1">
                          6
                        </div>
                      )}
                      <div className="font-display text-2xl sm:text-4xl font-black text-amber-50 drop-shadow-[0_3px_0_#451a03] tracking-wide">
                        {popup.type === 'freespins' ? 'FREE SPINS AWARDED' : popup.title}
                      </div>
                      {popup.subtitle && (
                        <div className="text-xs font-extrabold text-amber-100 mt-1 uppercase tracking-[0.16em]">
                          {popup.subtitle}
                        </div>
                      )}
                      {typeof popup.amount === 'number' && popup.amount > 0 && (
                        <div className="font-mono-num text-2xl sm:text-3xl font-black text-white mt-2 drop-shadow">
                          +<RollingWinAmount target={popup.amount} /> EGP
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Rolling Win Readout / Live Status */}
          <div className="text-center py-1 min-h-[34px] flex items-center justify-center">
            {lastWinEgp > 0 ? (
              <div className="inline-flex items-baseline gap-2.5 px-5 py-1 rounded-full bg-gradient-to-r from-amber-500/10 via-amber-400/20 to-amber-500/10 border border-amber-300/45 shadow-[0_0_20px_rgba(251,191,36,0.18)]">
                <span className="font-display text-base sm:text-xl font-black text-amber-200 drop-shadow tracking-wide">
                  WIN <RollingWinAmount target={lastWinEgp} /> EGP
                </span>
                <span className="font-mono-num text-xs font-bold text-emerald-300">
                  {lastWinMult.toFixed(1)}×
                </span>
              </div>
            ) : (
              <div className="font-display text-xs sm:text-sm font-bold tracking-[0.2em] text-amber-100/82 uppercase">
                {statusBanner || (phase === 'idle' ? 'PLACE YOUR BETS!' : '')}
              </div>
            )}
          </div>

          {/* Free Spins Counter Badge + Optional Auto FS Switch */}
          {freeSpinCounter && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div
                onClick={fsAwaitingSpin ? handlePlayerFreeSpin : undefined}
                className={`relative px-8 py-2 rounded-t-[28px] rounded-b-xl bg-gradient-to-b from-amber-400 via-amber-800 to-amber-950 border-2 text-center transition-transform ${
                  fsAwaitingSpin
                    ? 'border-yellow-100 shadow-[0_0_28px_rgba(250,204,21,0.72)] cursor-pointer active:scale-95 animate-bh-breathe'
                    : 'border-amber-100 shadow-[0_8px_28px_rgba(245,158,11,0.45)]'
                }`}
              >
                <div className="font-mono-num text-3xl font-black text-amber-50 leading-none drop-shadow">
                  {fsRemaining}
                </div>
                <div className="text-[9px] font-black tracking-[0.18em] text-amber-100 mt-0.5">
                  {fsAwaitingSpin
                    ? lang === 'ar' ? 'اضغط للفّة التالية' : 'TAP SPIN TO PLAY'
                    : lang === 'ar' ? 'لفات مجانية متبقية' : 'FREE SPINS REMAINING'}
                </div>
              </div>

              {phase === 'free_spins' && (
                <button
                  type="button"
                  onClick={() => setFsAuto((a) => !a)}
                  className={`h-10 px-3.5 rounded-full border text-xs font-extrabold tracking-wide cursor-pointer transition-all whitespace-nowrap ${
                    fsAuto
                      ? 'bg-emerald-400 border-emerald-100 text-[#032418] shadow-[0_0_16px_rgba(16,185,129,0.55)]'
                      : 'bg-black/55 border-white/20 text-amber-100 hover:bg-black/75'
                  }`}
                >
                  {fsAuto ? 'Auto FS: ON' : 'Auto FS: OFF'}
                </button>
              )}

              {frames.length > 0 && (
                <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider uppercase">
                  <span className="text-yellow-300 font-mono-num">Straw {houseCounts.straw}</span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span className="text-amber-400 font-mono-num">Wood {houseCounts.wood}</span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span className="text-red-400 font-mono-num">Brick {houseCounts.brick}</span>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-500/20 border border-red-400/60 px-3 py-2 text-xs text-red-100 font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Inline Bonus Buy Confirmation */}
          {confirmBuy && (
            <div className="rounded-2xl bg-[#1a1306]/92 border border-amber-300/70 p-3 flex flex-wrap items-center justify-between gap-2 animate-pb-fade-up">
              <div className="text-xs text-amber-50">
                <strong>{confirmBuy === 'wheel' ? 'Buy Wheel Bonus (200×)' : 'Buy Free Spins (100×)'}</strong> — Cost:{' '}
                <span className="font-mono-num font-bold text-amber-200">
                  {formatEgp(baseBet * (confirmBuy === 'wheel' ? 200 : 100))} EGP
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmBuy(null)}
                  className="h-9 px-3 rounded-xl bg-black/50 border border-white/20 text-xs text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => runSpin(confirmBuy)}
                  className="h-9 px-4 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 font-black text-xs cursor-pointer shadow"
                >
                  Confirm & Spin
                </button>
              </div>
            </div>
          )}

          {/* Sculpted Modern Control Deck */}
          <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-stretch pt-1">
            {/* BUY FREE SPINS with live shimmer sweep */}
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmBuy('freespins')}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-b from-amber-500/95 via-amber-800/95 to-[#4f2006]/95 hover:brightness-110 disabled:opacity-45 border border-amber-200/75 shadow-[0_10px_26px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.4)] p-2.5 flex flex-col items-center justify-center cursor-pointer active:scale-[0.97] transition-all"
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/25 to-transparent animate-bh-shimmer" />
              </div>
              <span className="relative z-10 font-display text-[11px] font-black tracking-wider text-amber-50 leading-none">
                BUY FREE SPINS
              </span>
              <span className="relative z-10 font-mono-num text-sm sm:text-base font-black text-yellow-200 mt-1 drop-shadow">
                {formatEgp(baseBet * 100)} EGP
              </span>
            </button>

            {/* Center Bet Stepper + Quick Picks + Orbiting-Halo Spin / Quick-Stop Button */}
            <div className="col-span-2 sm:col-span-1 order-first sm:order-none flex items-center justify-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1 rounded-2xl bg-[#07120e]/88 border border-white/15 p-1 shadow-inner">
                  <button
                    type="button"
                    disabled={busy || betIdx === 0}
                    onClick={() => setBetIdx((i) => Math.max(0, i - 1))}
                    className="h-10 w-9 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 flex items-center justify-center text-white cursor-pointer transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="px-2.5 text-center min-w-[82px]">
                    <div className="text-[9px] font-semibold uppercase tracking-widest text-amber-200/75">Bet</div>
                    <div className="font-mono-num text-sm font-black text-white">{baseBet} EGP</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || betIdx === BET_STEPS.length - 1}
                    onClick={() => setBetIdx((i) => Math.min(BET_STEPS.length - 1, i + 1))}
                    className="h-10 w-9 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-35 flex items-center justify-center text-white cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold">
                  {[
                    { label: '10', idx: 3 },
                    { label: '20', idx: 4 },
                    { label: '50', idx: 5 },
                    { label: '100', idx: 6 },
                  ].map((q) => (
                    <button
                      key={q.idx}
                      type="button"
                      disabled={busy}
                      onClick={() => setBetIdx(q.idx)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors disabled:opacity-40 ${
                        betIdx === q.idx
                          ? 'bg-amber-300/25 text-amber-200 border border-amber-300/50'
                          : 'text-slate-300/75 hover:text-white border border-transparent'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative shrink-0">
                {/* Rotating golden aura ring behind Spin button */}
                <div className="pointer-events-none absolute -inset-1.5 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgba(253,224,71,0.9)_65deg,transparent_125deg,rgba(16,185,129,0.75)_220deg,transparent_360deg)] animate-bh-spin-ring opacity-85" />
                <button
                  type="button"
                  disabled={busy && !canQuickStop && !fsAwaitingSpin && !wheelAwaitingSpin}
                  onClick={handleMainSpinClick}
                  className={`relative h-[60px] w-[60px] sm:h-[68px] sm:w-[68px] rounded-full border-[3px] border-amber-100 flex items-center justify-center cursor-pointer active:scale-95 transition-all ${
                    fsAwaitingSpin
                      ? 'bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-600 text-amber-950 shadow-[0_0_34px_rgba(250,204,21,0.9),0_8px_22px_rgba(0,0,0,0.65)] animate-bh-breathe'
                      : wheelAwaitingSpin
                        ? 'bg-gradient-to-b from-emerald-200 via-emerald-400 to-teal-700 text-[#032418] shadow-[0_0_34px_rgba(16,185,129,0.9)] animate-bh-breathe'
                        : canQuickStop
                          ? 'bg-gradient-to-b from-amber-300 via-orange-500 to-red-700 text-white shadow-[0_0_28px_rgba(251,191,36,0.75)]'
                          : 'bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-700 text-[#032418] hover:brightness-110 disabled:opacity-60 shadow-[0_0_30px_rgba(16,185,129,0.68),0_8px_22px_rgba(0,0,0,0.65),inset_0_2px_4px_rgba(255,255,255,0.5)]'
                  }`}
                  aria-label={
                    wheelAwaitingSpin
                      ? 'Spin bonus wheel'
                      : fsAwaitingSpin
                        ? 'Spin free spin'
                        : canQuickStop
                          ? 'Stop reels'
                          : 'Spin'
                  }
                >
                  {fsAwaitingSpin ? (
                    <div className="flex flex-col items-center leading-none">
                      <RotateCw className="w-5 h-5 stroke-[3]" />
                      <span className="font-mono-num text-[10px] font-black mt-0.5">{fsRemaining}</span>
                    </div>
                  ) : canQuickStop ? (
                    <Square className="w-6 h-6 fill-current" />
                  ) : (
                    <RotateCw className={`w-7 h-7 stroke-[2.9] ${busy && !wheelAwaitingSpin ? 'animate-spin' : ''}`} />
                  )}
                </button>
              </div>
            </div>

            {/* BUY WHEEL BONUS with live shimmer sweep */}
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmBuy('wheel')}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-b from-teal-400/95 via-teal-700/95 to-[#093531]/95 hover:brightness-110 disabled:opacity-45 border border-teal-200/75 shadow-[0_10px_26px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.4)] p-2.5 flex flex-col items-center justify-center cursor-pointer active:scale-[0.97] transition-all"
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div
                  className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/25 to-transparent animate-bh-shimmer"
                  style={{ animationDelay: '1.1s' }}
                />
              </div>
              <span className="relative z-10 font-display text-[11px] font-black tracking-wider text-teal-50 leading-none">
                BUY WHEEL BONUS
              </span>
              <span className="relative z-10 font-mono-num text-sm sm:text-base font-black text-amber-200 mt-1 drop-shadow">
                {formatEgp(baseBet * 200)} EGP
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Rules / Paytable */}
      {showInfo && (
        <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300 animate-pb-fade-up">
          <div className="space-y-1">
            <h4 className="font-display font-bold text-amber-300 text-sm">House-Upgrade Free Spins</h4>
            <p className="leading-relaxed">
              Land <strong>6+ Golden Piggy Banks</strong> to unlock 6 Free Spins. Every Bank marks its cell with{' '}
              <span className="text-amber-300 font-semibold">Straw</span>, upgrading to{' '}
              <span className="text-orange-400 font-semibold">Wood</span> then{' '}
              <span className="text-red-400 font-semibold">Brick</span>. 3+ Banks during FS awards{' '}
              <strong>+1 Spin</strong>.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-display font-bold text-amber-300 text-sm">Overhead Bonus Wheel</h4>
            <p className="leading-relaxed">
              Land <strong>3+ Silver Windmill Scatters</strong> to drop the huge wheel down for{' '}
              <strong>Mega Bank</strong>, <strong>Windmill</strong>, <strong>Brick House</strong> (more piggies that lock{' '}
              <span className="text-red-400 font-semibold">instant Brick</span> frames!), or an instant{' '}
              <strong>MINI / MINOR / MAJOR / GRAND</strong> jackpot!
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-display font-bold text-amber-300 text-sm">Wolf Blow-Down Reveal</h4>
            <p className="leading-relaxed">
              When Free Spins end, the Wolf blows the houses open in a wind sweep revealing multipliers up to 60× or fixed jackpots up to{' '}
              <strong>GRAND 5,000×</strong>!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
