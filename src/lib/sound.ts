let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.06, endFreq?: number): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);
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

export const sfx = {
  click: () => playTone(520, 0.045, 'triangle', 0.04, 420),
  gem: () => playTone(660, 0.14, 'sine', 0.065, 990),
  win: () => {
    playTone(523, 0.12, 'triangle', 0.065);
    setTimeout(() => playTone(659, 0.12, 'triangle', 0.065), 70);
    setTimeout(() => playTone(784, 0.22, 'sine', 0.075), 140);
  },
  loss: () => playTone(210, 0.26, 'sawtooth', 0.045, 90),
  spin: () => playTone(440, 0.05, 'square', 0.025, 620),
};
