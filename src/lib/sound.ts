let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.06,
  endFreq?: number
): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // ignore audio errors
  }
}

function playNoise(
  duration: number,
  volume = 0.08,
  filterStart = 420,
  filterEnd = 1600,
  type: BiquadFilterType = 'bandpass'
): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterStart, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), ctx.currentTime + duration);
    filter.Q.value = type === 'bandpass' ? 1.4 : 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + duration);
  } catch {
    // ignore audio errors
  }
}

export const sfx = {
  click: () => playTone(540, 0.045, 'triangle', 0.042, 410),
  gem: () => {
    playTone(660, 0.12, 'sine', 0.06, 990);
    setTimeout(() => playTone(990, 0.16, 'triangle', 0.05, 1320), 60);
  },
  coin: () => {
    playTone(1046, 0.08, 'sine', 0.055);
    setTimeout(() => playTone(1568, 0.16, 'triangle', 0.05), 55);
  },
  win: () => {
    playTone(523, 0.12, 'triangle', 0.068);
    setTimeout(() => playTone(659, 0.12, 'triangle', 0.068), 70);
    setTimeout(() => playTone(784, 0.24, 'sine', 0.078), 140);
  },
  jackpot: () => {
    const notes = [523, 659, 784, 1046, 1318, 1568];
    notes.forEach((n, i) => {
      setTimeout(() => playTone(n, 0.26, i % 2 === 0 ? 'triangle' : 'sine', 0.08), i * 75);
    });
  },
  loss: () => playTone(210, 0.26, 'sawtooth', 0.045, 86),
  spin: () => playTone(420, 0.055, 'square', 0.025, 640),
  inhale: () => {
    playTone(95, 0.72, 'sine', 0.065, 290);
    playNoise(0.75, 0.06, 260, 920, 'bandpass');
  },
  whoosh: () => {
    playNoise(0.95, 0.14, 1800, 260, 'bandpass');
    playTone(220, 0.5, 'sawtooth', 0.035, 78);
  },
  boom: () => {
    // Low sub-bass punch + debris crackle
    playTone(145, 0.34, 'sine', 0.14, 34);
    playTone(92, 0.24, 'triangle', 0.09, 28);
    playNoise(0.32, 0.12, 950, 120, 'lowpass');
  },
};
