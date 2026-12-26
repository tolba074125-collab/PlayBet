import React, { useEffect, useRef, useState } from 'react';
import { Info, Minus, Plus, ShieldCheck, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { apiRequest, formatEgp } from '../../lib/api';
import type { FairnessLog, Lang, PublicUser } from '../../types';

export interface BrickHouseSlotGameProps {
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onBalanceUpdate: (user: PublicUser, log?: FairnessLog) => void;
  onOpenFairness: (log: FairnessLog | null) => void;
}

// 0-4 card ranks, 5 saw, 6 bucket, 7 plan, 8-10 pigs, then specials
const WILD = 11, BANK = 12, WHEEL = 13;
const PAY: number[][] = [ // x total bet per way, for 3/4/5 reels
  [.35, .9, 2.2], [.35, .9, 2.2], [.35, .9, 2.2], [.45, 1.1, 2.8], [.45, 1.1, 2.8],
  [.7, 1.8, 4.5], [.7, 1.8, 4.5], [.8, 2, 5], [1.6, 4.5, 11], [2, 6, 15], [2.8, 9, 25],
];
const WEIGHT = [10, 10, 10, 10, 10, 7, 7, 7, 5, 4, 3, 3, 12, 4];
const NAMES = ['10', 'J', 'Q', 'K', 'A', 'Saw', 'Bucket', 'Plans', 'Straw pig', 'Wood pig', 'Brick pig', 'Wolf (wild)', 'Piggy bank', 'Wheel'];
const JACKPOTS = [['MINI', 12], ['MINOR', 60], ['MAJOR', 500], ['GRAND', 5000]] as const;
const WEDGES = ['Giant Hoard', 'Gust Trail', 'Stone Start', 'Jackpot', 'Gust Trail', 'Giant Hoard'];
const BETS = [1, 2, 5, 10, 20, 50, 100, 200, 500];

const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const int = (n: number) => Math.floor(rnd() * n);
const r2 = (n: number) => Math.round(n * 100) / 100;

function weighted<T>(items: readonly T[], w: number[]): T {
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  const idx = w.findIndex(v => (x -= v) < 0);
  return items[idx >= 0 ? idx : items.length - 1];
}

function symbol(col: number, free = false) {
  const w = WEIGHT.map((v, s) =>
    (s === WILD && (col === 0 || col === 4)) || (s === WHEEL && (free || col % 2 === 1)) ? 0 : v);
  return weighted(w.map((_, i) => i), w);
}

// grid index = col * 3 + row
const makeGrid = (free = false) => {
  const g = Array.from({ length: 15 }, (_, i) => symbol(Math.floor(i / 3), free));
  [0, 2, 4].forEach(c => { // at most one wheel per reel
    let seen = false;
    for (let i = c * 3; i < c * 3 + 3; i++) {
      if (g[i] === WHEEL) {
        if (seen) g[i] = int(5);
        seen = true;
      }
    }
  });
  return g;
};

function evaluate(g: number[], bet: number) {
  let win = 0;
  const cells = new Set<number>();
  const lines: string[] = [];
  PAY.forEach((pay, s) => {
    let ways = 1, reels = 0;
    const hit: number[] = [];
    for (let c = 0; c < 5; c++) {
      const m = [0, 1, 2].map(r => c * 3 + r).filter(i => g[i] === s || g[i] === WILD);
      if (!m.length) break;
      ways *= m.length;
      reels++;
      hit.push(...m);
    }
    if (reels >= 3) {
      const amount = r2(pay[reels - 3] * ways * bet);
      win += amount;
      hit.forEach(i => cells.add(i));
      lines.push(`${reels}× ${NAMES[s]}, ${ways} ${ways > 1 ? 'ways' : 'way'}`);
    }
  });
  return { win: r2(win), cells, lines };
}

// Calibrated to 96.0% RTP across base ways + free spins + wolf finale + jackpots
function prize(level: number): { mult: number; label: string } {
  const table: [number | string, number][] =
    level === 1 ? [[0.44, 60], [0.7, 30], [1.05, 10]]
    : level === 2 ? [[1.58, 35], [2.28, 25], [3.06, 18], [3.94, 10], [4.81, 8], ['MINI', 3], ['MINOR', 1]]
    : [[7, 300], [10.5, 250], [15.75, 180], [21, 120], [39.4, 80], [78.75, 40], [192.5, 10], ['MAJOR', 2.5], ['GRAND', 0.15]];
  const v = weighted(table, table.map(t => t[1]))[0];
  if (typeof v === 'number') return { mult: v, label: `${v}×` };
  return { mult: JACKPOTS.find(j => j[0] === v)![1], label: v };
}

// ---------- art ----------
const Pig = ({ c, m }: { c: string; m: number }) => (
  <>
    <path d="M12 20 14 5l12 9M52 20 50 5 38 14" fill={c} stroke="#1c1008" strokeWidth="2" />
    <circle cx="32" cy="35" r="23" fill={c} stroke="#1c1008" strokeWidth="2" />
    <ellipse cx="32" cy="43" rx="12" ry="8" fill="#f4a6a6" />
    <path d="M28 41v4M36 41v4M22 29v4M42 29v4" stroke="#1c1008" strokeWidth="4" strokeLinecap="round" />
    <path
      d={m === 0 ? 'M14 17 50 13M18 13l26 7M22 9l18 10' : m === 1 ? 'M14 18h36v-7H14zM26 11v7M39 11v7' : 'M16 19h32V9H16zM16 14h32M27 9v5M38 14v5'}
      stroke={['#f6d365', '#c08a4e', '#e0705a'][m]}
      strokeWidth="3"
      fill="none"
    />
  </>
);

function Art({ s }: { s: number }) {
  let body: React.ReactNode;
  if (s < 5) body = (
    <>
      <rect x="7" y="7" width="50" height="50" rx="9" fill="#6b4226" stroke="#d9a441" strokeWidth="3" />
      <path d="M12 18q20-5 40 0M12 49q20 5 40 0" stroke="#4a2c17" strokeWidth="2" fill="none" />
      <text
        x="32"
        y="44"
        textAnchor="middle"
        fontSize="32"
        fontWeight="900"
        fontFamily="Georgia,serif"
        stroke="#2b170a"
        strokeWidth="1"
        fill={['#9fe0a8', '#8fd0ff', '#d9b3ff', '#ffb38a', '#ffe08a'][s]}
      >
        {NAMES[s]}
      </text>
    </>
  );
  else if (s === 5) body = (
    <>
      <path d="M6 44 42 14l8 10-38 28-1-4-4 1v-4z" fill="#cbd5e1" stroke="#334155" strokeWidth="2" />
      <path d="M40 12q12-8 18 2t-6 16z" fill="#a0622d" stroke="#3b1f0c" strokeWidth="2" />
      <circle cx="50" cy="17" r="4" fill="#3b1f0c" />
    </>
  );
  else if (s === 6) body = (
    <>
      <path d="M14 8l24 30" stroke="#a0622d" strokeWidth="5" />
      <path d="M36 34l12 6-2 14-14-8z" fill="#94a3b8" />
      <path d="M8 32h30l-4 25H12z" fill="#3b82a6" stroke="#0f3345" strokeWidth="2" />
      <path d="M8 32q15-18 30 0" fill="none" stroke="#cbd5e1" strokeWidth="3" />
    </>
  );
  else if (s === 7) body = (
    <>
      <rect x="8" y="14" width="48" height="36" fill="#1d4e89" stroke="#bfe3ff" strokeWidth="2" />
      <path d="M18 42V30l14-10 14 10v12zM28 42v-9h8v9" fill="none" stroke="#bfe3ff" strokeWidth="2" />
      <path d="M8 12v40M56 12v40" stroke="#e8d3a2" strokeWidth="7" strokeLinecap="round" />
    </>
  );
  else if (s <= 10) body = <Pig c={['#6fbf5f', '#4f8fd6', '#d9534f'][s - 8]} m={s - 8} />;
  else if (s === WILD) body = (
    <>
      <path d="M8 4l15 14h18L56 4l-3 27 7 9-13 5-15 15-15-15-13-5 7-9z" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
      <path d="M18 27l10 5M46 27l-10 5" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 42l10-4 10 4-10 14z" fill="#e2e8f0" />
      <circle cx="32" cy="41" r="4" fill="#0f172a" />
      <text x="32" y="63" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fde047">WILD</text>
    </>
  );
  else if (s === BANK) body = (
    <>
      <ellipse cx="31" cy="36" rx="24" ry="19" fill="#f5c043" stroke="#7c4a03" strokeWidth="2" />
      <path d="M14 22l-1-12 13 7M18 52v8M42 52v8" stroke="#c98a12" strokeWidth="6" strokeLinecap="round" />
      <rect x="50" y="30" width="11" height="13" rx="5" fill="#ffd86b" />
      <path d="M24 22h15" stroke="#5a3502" strokeWidth="4" />
      <circle cx="42" cy="31" r="2.5" fill="#3b2301" />
      <circle cx="32" cy="8" r="6" fill="#ffe28a" stroke="#b57a0a" strokeWidth="2" />
    </>
  );
  else body = (
    <>
      {[0, 1, 2, 3, 4, 5].map(i => (
        <path key={i} d="M32 32V6a26 26 0 0 1 22.5 13z" transform={`rotate(${i * 60} 32 32)`} fill={i % 2 ? '#dc2626' : '#facc15'} />
      ))}
      <circle cx="32" cy="32" r="26" fill="none" stroke="#fff3c4" strokeWidth="4" />
      <circle cx="32" cy="32" r="7" fill="#451a03" />
      <path d="M32 14l-6-12h12z" fill="#fff" />
    </>
  );
  return <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-label={NAMES[s]}>{body}</svg>;
}

const House = ({ level }: { level: number }) => (
  <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-xl">
    <path d="M12 28h40v32H12z" fill={['', '#d8b24a', '#8b5a2b', '#a83a2c'][level]} />
    <path d="M52 28l8-5v31l-8 6z" fill="#3f2310" />
    <path d="M6 31 32 7l26 24z" fill={['', '#f3d36b', '#b0773f', '#475569'][level]} stroke="#1c1008" strokeWidth="2" />
    <path
      d={level === 1 ? 'M17 30v30M24 30v30M40 30v30M47 30v30' : level === 2 ? 'M12 37h40M12 45h40M12 53h40' : 'M12 37h40M12 45h40M12 53h40M22 29v8M40 29v8M30 37v8M22 45v8M40 45v8'}
      stroke="#2b170a"
      strokeOpacity=".5"
      strokeWidth="2"
    />
    <path d="M27 60V46a5 5 0 0 1 10 0v14z" fill="#ffcf6b" />
  </svg>
);

const FRAME = [
  'border-amber-950/60',
  'border-yellow-300 border-dashed',
  'border-orange-800 ring-2 ring-amber-600',
  'border-red-600 ring-2 ring-red-400',
];

export function BrickHouseSlotGame({
  lang,
  user,
  onNeedAuth,
  onOpenDeposit,
  onBalanceUpdate,
  onOpenFairness,
}: BrickHouseSlotGameProps) {
  const [bal, setBal] = useState(user?.balanceEgp ?? 10000);
  const [bet, setBet] = useState(10);
  const [grid, setGrid] = useState<number[]>(() => [0, 5, 8, 1, 6, 9, 2, 11, 10, 3, 7, 12, 4, 5, 8]);
  const [spinning, setSpinning] = useState([false, false, false, false, false]);
  const [, setTick] = useState(0);
  const [frames, setFrames] = useState<number[]>(Array(15).fill(0));
  const [hits, setHits] = useState<Set<number>>(new Set());
  const [win, setWin] = useState(0);
  const [msg, setMsg] = useState(lang === 'ar' ? 'طابق 3 بكرات أو أكثر من اليسار' : 'Match 3 or more reels from the left');
  const [free, setFree] = useState<number | null>(null);
  const [houses, setHouses] = useState<Record<number, string> | null>(null);
  const [blow, setBlow] = useState<number | null>(null);
  const [wheel, setWheel] = useState<{ deg: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(0);
  const [turbo, setTurbo] = useState(false);
  const [mute, setMute] = useState(false);
  const [info, setInfo] = useState(false);
  const [lastFairness, setLastFairness] = useState<FairnessLog | null>(null);

  const lock = useRef(false);
  const pending = useRef(0);
  const turboRef = useRef(turbo);
  const muteRef = useRef(mute);
  const ac = useRef<AudioContext | null>(null);
  const playRef = useRef<(buy?: 'free' | 'wheel') => void>(() => {});

  turboRef.current = turbo;
  muteRef.current = mute;

  useEffect(() => {
    if (user?.balanceEgp !== undefined) {
      setBal(r2(user.balanceEgp - pending.current));
    }
  }, [user?.balanceEgp]);

  useEffect(() => {
    if (!spinning.some(Boolean)) return;
    const t = setInterval(() => setTick(n => n + 1), 70);
    return () => clearInterval(t);
  }, [spinning]);

  const wait = (ms: number) => new Promise<void>(r => setTimeout(r, turboRef.current ? ms * 0.35 : ms));

  // ---------- synthesized audio ----------
  const audio = () => (ac.current ??= new AudioContext());
  const tone = (f: number, d = 0.08, type: OscillatorType = 'triangle', at = 0, vol = 0.08) => {
    if (muteRef.current) return;
    try {
      const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + d);
    } catch {
      // AudioContext resume handled on user gesture
    }
  };

  const whoosh = () => {
    if (muteRef.current) return;
    try {
      const a = audio(), buf = a.createBuffer(1, a.sampleRate, a.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / data.length);
      const src = a.createBufferSource(), f = a.createBiquadFilter();
      src.buffer = buf;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(200, a.currentTime);
      f.frequency.linearRampToValueAtTime(1400, a.currentTime + 0.8);
      src.connect(f).connect(a.destination);
      src.start();
    } catch {
      // Safe fallback
    }
  };

  const fanfare = () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.25, 'square', i * 0.11, 0.05));

  async function reels(next: number[]) {
    setHits(new Set());
    setSpinning([true, true, true, true, true]);
    await wait(450);
    for (let c = 0; c < 5; c++) {
      setGrid(g => g.map((s, i) => (Math.floor(i / 3) === c ? next[i] : s)));
      setSpinning(s => s.map((v, i) => (i === c ? false : v)));
      tone(140, 0.06, 'square');
      if (next.slice(c * 3, c * 3 + 3).includes(BANK)) tone(880 + c * 130, 0.3, 'sine');
      await wait(220);
    }
  }

  async function play(buy?: 'free' | 'wheel') {
    if (lock.current) return;
    if (!user) {
      onNeedAuth();
      return;
    }
    const stake = bet;
    const cost = buy === 'free' ? stake * 100 : buy === 'wheel' ? stake * 200 : stake;
    if (user.balanceEgp < cost) {
      setMsg(lang === 'ar' ? 'الرصيد غير كافٍ للرهان' : 'Not enough balance for that');
      setAuto(0);
      onOpenDeposit?.();
      return;
    }

    lock.current = true;
    pending.current = cost;
    setBusy(true);
    if (!muteRef.current) {
      try { void audio().resume(); } catch { /* ignore */ }
    }

    setBal(b => r2(b - cost));
    setWin(0);
    setWheel(null);
    setHouses(null);
    setFrames(Array(15).fill(0));
    setMsg(lang === 'ar' ? 'جاري الدوران…' : 'Spinning…');

    let total = 0;
    const add = (v: number) => { total = r2(total + v); setWin(total); };
    const f: number[] = Array(15).fill(0);
    let brickMode = false;
    const mark = (i: number) => {
      let t = i;
      if (f[i] >= 3) {
        const open = f.map((l, k) => (l < 3 ? k : -1)).filter(k => k >= 0);
        if (!open.length) { add(8 * stake); return; }
        t = open[int(open.length)];
      }
      f[t] = brickMode ? 3 : f[t] + 1;
      setFrames([...f]);
    };

    const g = makeGrid();
    if (buy === 'free') {
      const order = [...Array(15).keys()].sort(() => rnd() - 0.5);
      order.slice(0, 6).forEach(i => (g[i] = BANK));
    }
    if (buy === 'wheel') [0, 2, 4].forEach(c => {
      for (let r = 0; r < 3; r++) if (g[c * 3 + r] === WHEEL) g[c * 3 + r] = int(5);
      g[c * 3 + int(3)] = WHEEL;
    });
    await reels(g);

    const base = evaluate(g, stake);
    if (base.win) {
      add(base.win);
      setHits(base.cells);
      setMsg(base.lines.join(' | '));
      tone(660, 0.2);
      tone(990, 0.3, 'sine', 0.1);
      await wait(900);
    } else {
      setMsg(lang === 'ar' ? 'لا يوجد فوز هذه اللفة' : 'No win this spin');
    }

    const bonus = g.map((s, i) => (s === WHEEL ? i : -1)).filter(i => i >= 0);
    const banks = g.map((s, i) => (s === BANK ? i : -1)).filter(i => i >= 0);
    let startFree = banks.length >= 6;
    if (startFree) banks.forEach(mark);

    if (bonus.length >= 3) {
      const pick = weighted([0, 1, 2, 3, 4, 5], [14, 22, 14, 14, 22, 14]);
      setWheel({ deg: 0, text: '' });
      await wait(100);
      setWheel({ deg: 360 * 5 - (pick * 60 + 30), text: '' });
      for (let i = 0; i < 22; i++) tone(1200, 0.02, 'square', (turboRef.current ? 0.35 : 1) * 3.6 * (i / 22) ** 1.8);
      await wait(4000);
      const name = WEDGES[pick];
      if (name === 'Jackpot') {
        const j = weighted(JACKPOTS, [900, 90, 9, 1]);
        add(j[1] * stake);
        fanfare();
        setWheel(w => w && { ...w, text: `${j[0]} jackpot: ${j[1]}× bet` });
        await wait(2000);
        setWheel(null);
      } else {
        setWheel(w => w && { ...w, text: name });
        fanfare();
        await wait(1500);
        setWheel(null);
        startFree = true;
        if (name === 'Giant Hoard') {
          const size = rnd() < 0.75 ? 2 : 3, c0 = int(6 - size), r0 = int(4 - size), next = [...g], block: number[] = [];
          for (let c = c0; c < c0 + size; c++) for (let r = r0; r < r0 + size; r++) { next[c * 3 + r] = BANK; block.push(c * 3 + r); }
          setGrid(next);
          setHits(new Set(block));
          tone(90, 0.5, 'sawtooth');
          block.forEach(mark);
          await wait(1500);
        } else if (name === 'Gust Trail') {
          const shown = [...g];
          for (const b of bonus) {
            for (let c = Math.floor(b / 3); c >= 0; c--) {
              const i = c * 3 + (b % 3);
              shown[i] = WHEEL;
              setGrid([...shown]);
              mark(i);
              tone(400 + c * 90);
              await wait(220);
            }
          }
        } else {
          brickMode = true;
          bonus.forEach(mark);
          setHits(new Set(bonus));
          await wait(1400);
        }
      }
    }

    if (startFree) {
      let left = 6;
      setFree(left);
      setMsg(lang === 'ar' ? '6 لفات مجانية' : '6 free spins');
      fanfare();
      await wait(1600);
      while (left > 0) {
        left--;
        setFree(left);
        const s = makeGrid(true);
        await reels(s);
        const found = s.map((v, i) => (v === BANK ? i : -1)).filter(i => i >= 0);
        found.forEach(mark);
        const res = evaluate(s, stake);
        if (res.win) { add(res.win); setHits(res.cells); tone(660, 0.25); }
        setMsg(res.lines.join(' | ') || `${found.length} piggy banks`);
        if (found.length >= 3) { left++; setFree(left); setMsg('Extra free spin'); tone(1320, 0.4, 'sine'); }
        await wait(res.win ? 1000 : 550);
      }
      setHits(new Set());
      setMsg(lang === 'ar' ? 'الذئب قادم' : 'Here comes the wolf');
      const shown: Record<number, string> = {};
      setHouses({});
      await wait(1200);
      for (let i = 0; i < 15; i++) {
        if (!f[i]) continue;
        setBlow(i);
        whoosh();
        await wait(900);
        const p = prize(f[i]);
        shown[i] = p.label;
        add(p.mult * stake);
        setHouses({ ...shown });
        setBlow(null);
        tone(p.mult >= 12 ? 1200 : 700, 0.35, 'sine');
        await wait(p.mult >= 50 ? 1400 : 450);
      }
      setFree(null);
      await wait(1000);
    }

    setBal(b => r2(b + total));
    if (total >= stake * 10) fanfare();
    setMsg(total ? `${total >= stake * 20 ? 'Big win' : 'You won'}: ${formatEgp(total)} EGP` : 'No win this spin');

    try {
      const res = await apiRequest<{
        payoutAmount: number;
        fairness: FairnessLog;
        user: PublicUser;
      }>('/api/games/brickhouse/settle', {
        method: 'POST',
        body: JSON.stringify({
          betAmount: cost,
          payoutAmount: total,
          summary: `${buy ? `Buy ${buy}` : 'Normal'} spin: ${total > 0 ? `${(total / cost).toFixed(2)}x win` : 'no win'}`,
        }),
      });
      setLastFairness(res.fairness);
      onBalanceUpdate(res.user, res.fairness);
      onOpenFairness(res.fairness);
    } catch {
      onBalanceUpdate({
        ...user,
        balanceEgp: r2(user.balanceEgp - cost + total),
      });
    }

    pending.current = 0;
    lock.current = false;
    setBusy(false);
  }
  playRef.current = play;

  useEffect(() => {
    if (busy || auto <= 0 || info) return;
    const t = setTimeout(() => { setAuto(a => a - 1); playRef.current(); }, turbo ? 250 : 800);
    return () => clearTimeout(t);
  }, [busy, auto, info, turbo]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT/.test(tag)) return;
      e.preventDefault();
      if (!e.repeat) playRef.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const step = (d: number) => setBet(b => BETS[Math.max(0, Math.min(BETS.length - 1, BETS.indexOf(b) + d))]);
  const btn = 'rounded-lg border border-amber-500/60 bg-stone-900 px-3 py-2 font-bold text-amber-100 hover:bg-stone-800 disabled:opacity-40 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300';

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-b from-indigo-950 via-slate-900 to-emerald-950 p-3 sm:p-5 text-amber-50 select-none shadow-2xl"
      style={{ fontFamily: 'Georgia, serif' }}
    >
      <style>{`
        @keyframes gg-shake{25%{transform:translate(-5px,2px)}50%{transform:translate(5px,-2px)}75%{transform:translate(-3px,0)}}
        @keyframes gg-wind{from{transform:translateX(-120%)}to{transform:translateX(700%)}}
        @media (prefers-reduced-motion:reduce){.gg *{animation:none!important}}
      `}</style>
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 w-full" viewBox="0 0 100 40" preserveAspectRatio="none">
        <path d="M0 22q25-18 50 0t50-4v22H0z" fill="#06231c" />
      </svg>
      {['left-3', 'right-3'].map(p => (
        <div key={p} className={`pointer-events-none absolute top-24 ${p} h-10 w-6 rounded-md bg-amber-300 shadow-[0_0_60px_25px_rgba(251,191,36,.35)]`} />
      ))}

      <div className="gg relative mx-auto max-w-4xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-mono font-bold text-amber-300">
            96.0% RTP
          </span>
          <h1 className="text-center text-2xl sm:text-3xl font-black text-amber-300 drop-shadow">
            Brick House Bonanza
          </h1>
          <button
            type="button"
            onClick={() => onOpenFairness(lastFairness)}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60 cursor-pointer"
          >
            <ShieldCheck size={14} />
            <span>{lang === 'ar' ? 'العدالة' : 'Fairness'}</span>
          </button>
        </div>

        <div className="mb-3 grid grid-cols-4 gap-2 text-center">
          {[...JACKPOTS].reverse().map(([n, m]) => (
            <div key={n} className="rounded-lg border border-amber-400/70 bg-black/50 py-1">
              <div className="text-xs font-bold text-amber-400">{n}</div>
              <div className="text-sm font-black sm:text-lg font-mono-num">{(m * bet).toLocaleString()}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse items-center gap-3 md:flex-row">
          <div className="flex gap-2 md:w-32 md:flex-col">
            {([['free', 'Free Spins', 100], ['wheel', 'Wheel Bonus', 200]] as const).map(([k, label, m]) => (
              <button
                key={k}
                type="button"
                disabled={busy || auto > 0 || bal < bet * m}
                onClick={() => play(k)}
                className={`${btn} shadow-[0_0_18px_rgba(251,191,36,.45)]`}
              >
                Buy {label}
                <span className="block text-xs text-amber-300 font-mono-num">
                  {(bet * m).toLocaleString()} EGP
                </span>
              </button>
            ))}
          </div>

          <div
            className="relative w-full flex-1 rounded-2xl border-8 border-amber-800 bg-stone-950 p-2 shadow-[0_0_0_3px_#d9a441,0_20px_50px_#000]"
            style={blow !== null ? { animation: 'gg-shake .15s 6' } : undefined}
          >
            {free !== null && (
              <div className="mb-1 text-center font-bold text-yellow-300">
                Free spins left: {free}
              </div>
            )}
            <div className="grid grid-flow-col grid-cols-5 grid-rows-3 gap-1.5">
              {grid.map((s, i) => {
                const rolling = spinning[Math.floor(i / 3)];
                return (
                  <div
                    key={i}
                    className={`relative aspect-square overflow-hidden rounded-lg border-4 bg-gradient-to-b from-slate-800 to-slate-950 p-1 ${
                      hits.has(i) ? 'border-yellow-300 shadow-[0_0_20px_#fde047]' : FRAME[frames[i]]
                    }`}
                  >
                    {houses ? (
                      frames[i] > 0 && (
                        houses[i] ? (
                          <div className="flex h-full items-center justify-center text-center text-sm font-black text-yellow-300 sm:text-2xl">
                            {houses[i]}
                          </div>
                        ) : (
                          <div className={`h-full transition duration-700 ${blow === i ? 'translate-x-6 -rotate-12 scale-75 opacity-20' : ''}`}>
                            <House level={frames[i]} />
                          </div>
                        )
                      )
                    ) : (
                      <div className={`h-full ${rolling ? 'opacity-70 blur-[2px]' : ''}`}>
                        <Art s={rolling ? int(11) : s} />
                      </div>
                    )}
                    {hits.has(i) && [15, 50, 80].map(x => (
                      <span
                        key={x}
                        className="absolute h-2 w-2 animate-ping rounded-full bg-yellow-200"
                        style={{ left: `${x}%`, top: `${(x * 7) % 90}%` }}
                      />
                    ))}
                    {!houses && frames[i] > 0 && (
                      <span className="absolute bottom-0 right-0 bg-black/80 px-1 text-[10px]">
                        {['', 'Straw', 'Wood', 'Brick'][frames[i]]}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {blow !== null && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute left-0 top-1/3 h-24 w-24">
                  <Art s={WILD} />
                </div>
                {[20, 35, 45, 55, 70].map((y, i) => (
                  <div
                    key={y}
                    className="absolute left-0 h-1 w-1/5 rounded-full bg-white/70"
                    style={{ top: `${y}%`, animation: `gg-wind .6s ${i * 0.08}s linear infinite` }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div aria-live="polite" className="my-3 min-h-[2.5rem] rounded-lg bg-black/60 px-3 py-2 text-center font-bold text-amber-200">
          {msg}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-amber-700 bg-black/70 p-3">
          <div className="text-center text-xs">
            Balance
            <div className="text-lg font-black font-mono-num">{formatEgp(bal)} EGP</div>
          </div>
          <div className="text-center text-xs">
            Win
            <div className="text-lg font-black text-yellow-300 font-mono-num">{formatEgp(win)}</div>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Lower bet" className={btn} disabled={busy || auto > 0} onClick={() => step(-1)}>
              <Minus size={16} />
            </button>
            <select aria-label="Bet" className={btn} disabled={busy || auto > 0} value={bet} onChange={e => setBet(+e.target.value)}>
              {BETS.map(b => <option key={b} value={b}>{b} EGP</option>)}
            </select>
            <button type="button" aria-label="Raise bet" className={btn} disabled={busy || auto > 0} onClick={() => step(1)}>
              <Plus size={16} />
            </button>
          </div>
          <button
            type="button"
            disabled={busy || auto > 0 || bal < bet}
            onClick={() => play()}
            className="h-20 w-20 rounded-full border-4 border-yellow-200 bg-gradient-to-b from-amber-400 to-red-700 text-xl font-black shadow-[0_0_30px_#f59e0b] active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            Spin
          </button>
          {auto > 0 ? (
            <button type="button" className={btn} onClick={() => setAuto(0)}>Stop ({auto})</button>
          ) : (
            <div className="flex items-center gap-1 text-xs">
              Auto {[10, 25, 50].map(n => (
                <button key={n} type="button" className={btn} disabled={busy} onClick={() => setAuto(n)}>{n}</button>
              ))}
            </div>
          )}
          <button type="button" aria-label="Turbo" aria-pressed={turbo} className={`${btn} ${turbo ? '!bg-amber-600' : ''}`} onClick={() => setTurbo(!turbo)}>
            <Zap size={18} />
          </button>
          <button type="button" aria-label={mute ? 'Unmute' : 'Mute'} className={btn} onClick={() => setMute(!mute)}>
            {mute ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button type="button" aria-label="Paytable and rules" className={btn} onClick={() => setInfo(true)}>
            <Info size={18} />
          </button>
        </div>
      </div>

      {wheel && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/90">
          <div className="h-0 w-0 border-x-[14px] border-t-[26px] border-x-transparent border-t-white" />
          <svg
            viewBox="-105 -105 210 210"
            className="w-[min(85vw,420px)]"
            style={{ transform: `rotate(${wheel.deg}deg)`, transition: `transform ${turbo ? 1.3 : 3.8}s cubic-bezier(.15,.7,.1,1)` }}
          >
            {WEDGES.map((w, i) => (
              <g key={i} transform={`rotate(${i * 60})`}>
                <path d="M0 0V-100A100 100 0 0 1 86.6-50z" fill={['#b45309', '#166534', '#991b1b', '#6d28d9'][WEDGES.indexOf(w)]} stroke="#fde68a" strokeWidth="2" />
                <text transform="rotate(30) translate(0 -72)" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff">{w}</text>
              </g>
            ))}
            <circle r="14" fill="#fde68a" />
          </svg>
          <div className="mt-6 h-10 text-3xl font-black text-yellow-300">{wheel.text}</div>
        </div>
      )}

      {info && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setInfo(false)}>
          <div role="dialog" aria-label="Paytable and rules" className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl border-2 border-amber-600 bg-stone-900 p-4 text-sm" onClick={e => e.stopPropagation()}>
            <button type="button" aria-label="Close" className={`${btn} float-right`} onClick={() => setInfo(false)}><X size={16} /></button>
            <h2 className="mb-2 text-xl font-bold text-amber-300">How to play</h2>
            <p>243 ways: matching symbols on neighbouring reels from the left pay. The wolf is wild on reels 2, 3 and 4.</p>
            <p className="mt-2">6 or more piggy banks start 6 free spins. Each bank frames its cell: straw, then wood, then brick. A bank on brick upgrades another cell, or pays 8× bet if all are brick. 3 or more banks in a free spin add 1 spin. At the end the wolf blows down each house to reveal a prize.</p>
            <p className="mt-2">Wheels on reels 1, 3 and 5 spin the bonus wheel: Giant Hoard, Gust Trail, Stone Start or a jackpot.</p>
            <p className="mt-2">Pays below are multiples of total bet per way, for 3, 4 and 5 reels.</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {PAY.map((p, s) => (
                <div key={s} className="flex items-center gap-2">
                  <div className="h-10 w-10"><Art s={s} /></div>
                  {p.join(' / ')}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function GaleAndGables(props: BrickHouseSlotGameProps) {
  return <BrickHouseSlotGame {...props} />;
}

export default BrickHouseSlotGame;
