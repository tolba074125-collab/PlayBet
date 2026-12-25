import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppConfig, Lang } from '../types';

interface PromoVideoStudioProps {
  config: AppConfig;
  lang: Lang;
  autoStartWithAudio?: boolean;
}

type AspectRatio = '9:16' | '16:9' | '1:1';
type AdLang = 'ar' | 'en';

const DEFAULT_VOICE_URL = '/promo-egyptian-voice.wav';
const DEFAULT_DURATION_SEC = 35.0;

const DIMENSIONS: Record<AspectRatio, { w: number; h: number; labelAr: string; labelEn: string }> = {
  '9:16': { w: 720, h: 1280, labelAr: '9:16 ريلز وتيك توك', labelEn: '9:16 Reels / TikTok' },
  '16:9': { w: 1280, h: 720, labelAr: '16:9 يوتيوب وفيسبوك', labelEn: '16:9 YouTube / FB' },
  '1:1': { w: 1080, h: 1080, labelAr: '1:1 بوست مربع', labelEn: '1:1 Square Feed' },
};

const ASSET_PATHS = {
  hero: '/src/assets/images/hero_stadium_banner_1798107792291.jpg',
  sports: '/src/assets/images/sports_pitch_card_1798107795577.jpg',
  brickhouse: '/src/assets/images/game_brick_house_slot_1798110203638.jpg',
  crash: '/src/assets/images/game_crash_jet_1798107792923.jpg',
  mines: '/src/assets/images/game_mines_gem_1798107794600.jpg',
  plinko: '/src/assets/images/game_plinko_board_1798110204059.jpg',
  roulette: '/src/assets/images/game_roulette_wheel_1798110204582.jpg',
  blackjack: '/src/assets/images/game_blackjack_table_1798110206103.jpg',
} as const;

interface SubtitleCue {
  startRatio: number;
  endRatio: number;
  textAr: string;
  textEn: string;
}

const SUBTITLE_CUES: SubtitleCue[] = [
  {
    startRatio: 0,
    endRatio: 0.14,
    textAr: 'أهلاً بيكم في بلاي بيت، أقوى منصة مراهنات كورة وألعاب فورية في مصر!',
    textEn: 'Welcome to Playbet, the premier sportsbook and instant casino platform!',
  },
  {
    startRatio: 0.14,
    endRatio: 0.34,
    textAr: 'تقدر تراهن لايف على ماتشات الأهلي والزمالك والدوري الإنجليزي وأبطال أوروبا بأعلى احتمالات فوز.',
    textEn: 'Bet live on Al Ahly vs Zamalek, Premier League, and Champions League with top odds.',
  },
  {
    startRatio: 0.34,
    endRatio: 0.57,
    textAr: 'وكمان عندك خمستاشر لعبة كازينو فورية زي كراش وماينز وبريك هاوس بونانزا بمضاعفات توصل لخمس آلاف ضعف!',
    textEn: 'Play 15 instant games including Crash, Mines, and Brick House Bonanza up to 5,000x!',
  },
  {
    startRatio: 0.57,
    endRatio: 0.74,
    textAr: 'والأهم إن الإيداع وسحب الأرباح سريع وآمن بالجنيه المصري عبر فودافون كاش بس.',
    textEn: 'Fast and secure EGP deposits & cashouts exclusively via Vodafone Cash.',
  },
  {
    startRatio: 0.74,
    endRatio: 1.01,
    textAr:
      'وكمان، أول 10,000 لاعب هيسجلوا هيكسبوا بنسبة 100% بشرط تدعو أصدقائك يسجلوا ويدخلوا! سجّل حسابك دلوقتي وابدأ الفوز!',
    textEn:
      'First 10,000 registered players win 100% when inviting friends to sign up and join! Register now!',
  },
];

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1,
  panX = 0,
  panY = 0
) {
  if (!img || !img.complete || img.naturalWidth === 0) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#0F1923');
    g.addColorStop(1, '#1A2D3D');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    return;
  }

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;

  if (imgRatio > boxRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }

  const dx = x + (w - drawW) / 2 + panX;
  const dy = y + (h - drawH) / 2 + panY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawTextRtlAware(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  isAr: boolean
) {
  ctx.save();
  ctx.direction = isAr ? 'rtl' : 'ltr';
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

class PromoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private beatGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private voiceSource: AudioBufferSourceNode | null = null;
  private voiceBuffer: AudioBuffer | null = null;
  private lastStep = -1;

  init(captureStream = false): MediaStream | null {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.beatGain = this.ctx.createGain();
      this.beatGain.gain.value = 0.22;
      this.beatGain.connect(this.masterGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.25;
      this.voiceGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (captureStream) {
      if (!this.mediaDest) {
        this.mediaDest = this.ctx.createMediaStreamDestination();
        this.masterGain?.connect(this.mediaDest);
      }
      return this.mediaDest.stream;
    }
    return null;
  }

  isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  async decodeVoiceArrayBuffer(data: ArrayBuffer): Promise<AudioBuffer> {
    this.init(false);
    if (!this.ctx) throw new Error('AudioContext unavailable');
    const decoded = await this.ctx.decodeAudioData(data.slice(0));
    this.voiceBuffer = decoded;
    return decoded;
  }

  hasVoiceBuffer(): boolean {
    return this.voiceBuffer !== null;
  }

  getVoiceDuration(): number {
    return this.voiceBuffer?.duration ?? DEFAULT_DURATION_SEC;
  }

  startVoiceTrack(offsetSec = 0) {
    this.stopVoiceTrack();
    if (!this.ctx || !this.voiceGain || !this.voiceBuffer) return;
    if (offsetSec >= this.voiceBuffer.duration) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.voiceBuffer;
    src.connect(this.voiceGain);
    src.start(0, Math.max(0, offsetSec));
    this.voiceSource = src;
  }

  stopVoiceTrack() {
    if (this.voiceSource) {
      try {
        this.voiceSource.stop();
        this.voiceSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.voiceSource = null;
    }
  }

  setMuted(muted: boolean) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
  }

  setBeatDucked(ducked: boolean) {
    if (this.beatGain && this.ctx) {
      this.beatGain.gain.setTargetAtTime(ducked ? 0.18 : 0.36, this.ctx.currentTime, 0.06);
    }
  }

  reset() {
    this.lastStep = -1;
  }

  tick(elapsedSec: number, muted: boolean) {
    if (!this.ctx || !this.beatGain || muted) return;
    if (this.ctx.state === 'suspended') return;

    const stepDuration = 60 / 122 / 2;
    const step = Math.floor(elapsedSec / stepDuration);
    if (step === this.lastStep) return;
    this.lastStep = step;

    const now = this.ctx.currentTime;
    const beatInBar = step % 8;

    // Warm punchy electronic kick
    if (beatInBar % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.beatGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    // Soft hi-hat groove
    if (beatInBar % 2 === 1) {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.035);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.beatGain);
      noise.start(now);
    }

    // Smooth bass pulse under voiceover
    const bassNotes = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 196.0];
    const freq = bassNotes[step % bassNotes.length];
    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.beatGain);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  dispose() {
    this.stopVoiceTrack();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.beatGain = null;
      this.voiceGain = null;
      this.mediaDest = null;
    }
  }
}

export function PromoVideoStudio({
  config,
  lang,
  autoStartWithAudio = true,
}: PromoVideoStudioProps) {
  const [ratio, setRatio] = useState<AspectRatio>('9:16');
  const [adLang, setAdLang] = useState<AdLang>('ar');
  const [durationSec, setDurationSec] = useState<number>(DEFAULT_DURATION_SEC);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(!autoStartWithAudio);
  const [currentTime, setCurrentTime] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportExt, setExportExt] = useState('webm');
  const [exportError, setExportError] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const [customHeadline, setCustomHeadline] = useState('');
  const [siteUrl, setSiteUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.host : 'playbet.app'
  );

  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceLabel, setVoiceLabel] = useState(
    lang === 'ar' ? 'صوت المذيع المصري الرسمي (جاهز)' : 'Official Egyptian Male Voiceover (Ready)'
  );
  const [isCustomVoice, setIsCustomVoice] = useState(false);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const audioRef = useRef<PromoAudioEngine | null>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const timeRef = useRef(0);
  const durationRef = useRef(DEFAULT_DURATION_SEC);
  const lastFrameTsRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const loadDefaultEgyptianVoice = useCallback(async () => {
    try {
      if (!audioRef.current) audioRef.current = new PromoAudioEngine();
      const resp = await fetch(DEFAULT_VOICE_URL);
      if (!resp.ok) throw new Error('Voice asset not found');
      const buf = await resp.arrayBuffer();
      const decoded = await audioRef.current.decodeVoiceArrayBuffer(buf);
      const dur = Math.max(20, Math.ceil(decoded.duration + 0.45));
      durationRef.current = dur;
      setDurationSec(dur);
      audioRef.current.setBeatDucked(true);
      setVoiceReady(true);
      setIsCustomVoice(false);
      setVoiceLabel(
        lang === 'ar'
          ? `صوت مصري يشرح الموقع (${decoded.duration.toFixed(1)} ث)`
          : `Egyptian Explainer Voice (${decoded.duration.toFixed(1)}s)`
      );

      // Start synced immediately if unmuted & playing
      if (autoStartWithAudio && audioRef.current.isRunning()) {
        timeRef.current = 0;
        setCurrentTime(0);
        audioRef.current.setMuted(false);
        audioRef.current.startVoiceTrack(0);
      } else if (!autoStartWithAudio || !audioRef.current.isRunning()) {
        setIsMuted(true);
      }
    } catch {
      setVoiceError(
        lang === 'ar'
          ? 'تعذر تحميل ملف الصوت المصري، تقدر تسجل صوتك أو ترفع ملف MP3.'
          : 'Could not load default Egyptian voiceover. You can record or upload audio.'
      );
    }
  }, [autoStartWithAudio, lang]);

  // Preload images + Egyptian voiceover track
  useEffect(() => {
    Object.entries(ASSET_PATHS).forEach(([key, src]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = src;
      imagesRef.current[key] = img;
    });

    if (autoStartWithAudio) {
      if (!audioRef.current) audioRef.current = new PromoAudioEngine();
      audioRef.current.init(false);
    }
    void loadDefaultEgyptianVoice();

    return () => {
      audioRef.current?.dispose();
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, [autoStartWithAudio, loadDefaultEgyptianVoice]);

  useEffect(() => {
    return () => {
      if (exportUrl) URL.revokeObjectURL(exportUrl);
    };
  }, [exportUrl]);

  const drawFrame = useCallback(
    (tSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const totalDur = durationRef.current || DEFAULT_DURATION_SEC;
      const progress = clamp(tSec / totalDur);
      const { w, h } = DIMENSIONS[ratio];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const isAr = adLang === 'ar';
      const isPortrait = ratio === '9:16';
      const isSquare = ratio === '1:1';
      const accent = config.accentColor || '#10B981';
      const brand = config.brandName || 'Playbet';
      const headlineOverride = customHeadline.trim();
      const imgs = imagesRef.current;

      const fontDisplay = isAr ? '"Cairo", "Outfit", sans-serif' : '"Outfit", "Cairo", sans-serif';
      const fontMono = '"IBM Plex Mono", monospace';

      ctx.fillStyle = '#091119';
      ctx.fillRect(0, 0, w, h);

      // Subtle animated geometric grid
      ctx.save();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.06)';
      ctx.lineWidth = 1;
      const gridSize = 64;
      const offset = (tSec * 24) % gridSize;
      for (let gx = -gridSize; gx < w + gridSize; gx += gridSize) {
        ctx.beginPath();
        ctx.moveTo(gx + offset, 0);
        ctx.lineTo(gx + offset, h);
        ctx.stroke();
      }
      for (let gy = -gridSize; gy < h + gridSize; gy += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, gy + offset);
        ctx.lineTo(w, gy + offset);
        ctx.stroke();
      }
      ctx.restore();

      // Proportional scene boundaries aligned with the Egyptian explainer audio:
      // Scene 1: 0.00 - 0.14 (Hero Intro)
      // Scene 2: 0.14 - 0.34 (Live Football Sportsbook)
      // Scene 3: 0.34 - 0.57 (15 Casino Games + Crash + Brick House)
      // Scene 4: 0.57 - 0.74 (Vodafone Cash Only - No Phone Number)
      // Scene 5: 0.74 - 1.00 (First 10,000 Players 100% Win + Invite Friends + CTA)

      if (progress < 0.14) {
        const sceneDur = totalDur * 0.14;
        const p = clamp(tSec / sceneDur);
        const enter = easeOutCubic(tSec / 0.7);

        drawImageCover(ctx, imgs.hero, 0, 0, w, h, 1.05 + p * 0.1, -p * 25, 0);

        const scrim = ctx.createLinearGradient(0, 0, 0, h);
        scrim.addColorStop(0, 'rgba(9, 17, 25, 0.74)');
        scrim.addColorStop(0.5, 'rgba(9, 17, 25, 0.48)');
        scrim.addColorStop(1, 'rgba(9, 17, 25, 0.94)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        const glow = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.35, w * 0.55);
        glow.addColorStop(0, 'rgba(16, 185, 129, 0.25)');
        glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        const centerY = h * (isPortrait ? 0.36 : 0.34);
        ctx.save();
        ctx.globalAlpha = enter;
        ctx.translate(0, (1 - enter) * 40);

        const logoW = isPortrait ? 250 : 290;
        const logoH = 54;
        drawRoundedRect(ctx, w / 2 - logoW / 2, centerY - 135, logoW, logoH, 27);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#34D399';
        ctx.font = `700 22px ${fontDisplay}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawTextRtlAware(
          ctx,
          isAr ? `منصة ${brand} الرسمية` : `${brand.toUpperCase()} OFFICIAL`,
          w / 2,
          centerY - 108,
          logoW - 24,
          isAr
        );

        const mainTitle =
          headlineOverride || (isAr ? 'العب.. راهن.. واسحب فلوسك فوري!' : 'PLAY. BET. WIN INSTANTLY.');
        ctx.fillStyle = '#FFFFFF';
        const titleSize = isPortrait ? 54 : isSquare ? 60 : 66;
        ctx.font = `800 ${titleSize}px ${fontDisplay}`;
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 24;
        drawTextRtlAware(ctx, mainTitle, w / 2, centerY, w * 0.86, isAr);

        const subEnter = easeOutCubic((tSec - 0.35) / 0.6);
        ctx.globalAlpha = subEnter;
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `600 ${isPortrait ? 27 : 29}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr
            ? 'أقوى موقع كورة و 15 لعبة كازينو في مصر'
            : 'Premier Sportsbook & 15 Instant Casino Games',
          w / 2,
          centerY + 88,
          w * 0.84,
          isAr
        );

        const cardY = centerY + 175;
        const cardW = Math.min(w * 0.84, 780);
        const cardH = isPortrait ? 130 : 112;
        const stripEnter = easeOutBack((tSec - 0.7) / 0.65);
        ctx.globalAlpha = clamp((tSec - 0.7) / 0.4);
        ctx.save();
        ctx.translate(w / 2, cardY + cardH / 2);
        ctx.scale(0.88 + stripEnter * 0.12, 0.88 + stripEnter * 0.12);
        drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 24);
        ctx.fillStyle = 'rgba(15, 25, 35, 0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 2;
        ctx.stroke();

        const cols = isAr
          ? [
              { num: '15+', lbl: 'لعبة فورية' },
              { num: '5,000×', lbl: 'أقصى مكسب' },
              { num: 'EGP', lbl: 'فودافون كاش' },
            ]
          : [
              { num: '15+', lbl: 'Instant Games' },
              { num: '5,000×', lbl: 'Max Jackpot' },
              { num: 'EGP', lbl: 'Vodafone Cash' },
            ];

        cols.forEach((c, idx) => {
          const cx = -cardW / 2 + (cardW / 3) * (idx + 0.5);
          ctx.fillStyle = idx === 1 ? '#FBBF24' : accent;
          ctx.font = `700 ${isPortrait ? 30 : 34}px ${fontMono}`;
          ctx.fillText(c.num, cx, -14);
          ctx.fillStyle = '#E2E8F0';
          ctx.font = `600 ${isPortrait ? 20 : 21}px ${fontDisplay}`;
          drawTextRtlAware(ctx, c.lbl, cx, 26, cardW / 3 - 16, isAr);
        });
        ctx.restore();
        ctx.restore();
      } else if (progress < 0.34) {
        const localT = tSec - totalDur * 0.14;
        const sceneDur = totalDur * 0.2;
        const enter = easeOutCubic(localT / 0.55);

        drawImageCover(ctx, imgs.sports, 0, 0, w, h, 1.06 + (localT / sceneDur) * 0.08, 0, -localT * 8);
        const scrim = ctx.createLinearGradient(0, 0, 0, h);
        scrim.addColorStop(0, 'rgba(9, 17, 25, 0.86)');
        scrim.addColorStop(0.5, 'rgba(9, 17, 25, 0.62)');
        scrim.addColorStop(1, 'rgba(9, 17, 25, 0.96)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.globalAlpha = enter;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const headerY = isPortrait ? 165 : isSquare ? 135 : 105;
        ctx.fillStyle = accent;
        ctx.font = `700 24px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'مراهنات كورة لايف · أعلى Odds في مصر' : 'LIVE SPORTSBOOK · BOOSTED ODDS',
          w / 2,
          headerY - 46,
          w * 0.88,
          isAr
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${isPortrait ? 44 : 48}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'راهن على الأهلي والزمالك وأقوى البطولات' : 'Bet on Every Top League Live',
          w / 2,
          headerY + 12,
          w * 0.88,
          isAr
        );

        const matches = [
          {
            league: isAr ? "الدوري المصري · مباشر 64'" : "Egyptian Premier League · LIVE 64'",
            teams: isAr ? 'الأهلي   2  -  1   الزمالك' : 'Al Ahly   2  -  1   Zamalek',
            odds: ['2.05', '3.15', '3.65'],
            hotIdx: 0,
          },
          {
            league: isAr ? "دوري أبطال أوروبا · مباشر 72'" : "Champions League · LIVE 72'",
            teams: isAr ? 'ريال مدريد   2  -  2   برشلونة' : 'Real Madrid   2  -  2   Barcelona',
            odds: ['2.30', '3.40', '2.95'],
            hotIdx: 2,
          },
          {
            league: isAr ? 'الدوري الإنجليزي الممتاز' : 'English Premier League · 21:00',
            teams: isAr ? 'أرسنال   vs   مانشستر سيتي' : 'Arsenal   vs   Man City',
            odds: ['2.65', '3.30', '2.60'],
            hotIdx: 1,
          },
        ];

        const boxW = Math.min(w * 0.88, 920);
        const startY = headerY + (isPortrait ? 120 : 88);
        const cardH = isPortrait ? 195 : isSquare ? 175 : 138;
        const gap = isPortrait ? 26 : 18;

        matches.forEach((m, i) => {
          const cardEnter = easeOutBack((localT - 0.2 * i) / 0.55);
          const cy = startY + i * (cardH + gap);
          const cx = w / 2 - boxW / 2;

          ctx.save();
          ctx.globalAlpha = clamp((localT - 0.16 * i) / 0.35);
          ctx.translate(0, (1 - cardEnter) * 35);

          drawRoundedRect(ctx, cx, cy, boxW, cardH, 22);
          ctx.fillStyle = 'rgba(20, 33, 46, 0.92)';
          ctx.fill();
          ctx.strokeStyle = i === 0 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(43, 60, 77, 0.9)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = i < 2 ? '#34D399' : '#94A3B8';
          ctx.font = `700 ${isPortrait ? 20 : 18}px ${fontDisplay}`;
          drawTextRtlAware(ctx, m.league, w / 2, cy + 32, boxW - 40, isAr);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `800 ${isPortrait ? 32 : 28}px ${fontDisplay}`;
          drawTextRtlAware(ctx, m.teams, w / 2, cy + (isPortrait ? 78 : 66), boxW - 40, isAr);

          const oddLabels = isAr ? ['فوز 1', 'تعادل X', 'فوز 2'] : ['1', 'X', '2'];
          const pillW = (boxW - 72) / 3;
          const pillH = isPortrait ? 52 : 42;
          const pillY = cy + cardH - pillH - 18;
          const pulse = 0.5 + 0.5 * Math.sin(localT * 6 + i);

          m.odds.forEach((odd, oi) => {
            const px = cx + 22 + oi * (pillW + 14);
            const isHot = oi === m.hotIdx && localT > 1.0;
            drawRoundedRect(ctx, px, pillY, pillW, pillH, 12);
            ctx.fillStyle = isHot
              ? `rgba(16, 185, 129, ${0.22 + pulse * 0.14})`
              : 'rgba(15, 25, 35, 0.9)';
            ctx.fill();
            ctx.strokeStyle = isHot ? accent : '#2B3C4D';
            ctx.lineWidth = isHot ? 2 : 1.5;
            ctx.stroke();

            ctx.fillStyle = isHot ? '#6EE7B7' : '#94A3B8';
            ctx.font = `600 17px ${fontDisplay}`;
            ctx.textAlign = 'left';
            ctx.fillText(oddLabels[oi], px + 14, pillY + pillH / 2);

            ctx.fillStyle = '#FFFFFF';
            ctx.font = `700 22px ${fontMono}`;
            ctx.textAlign = 'right';
            ctx.fillText(odd, px + pillW - 14, pillY + pillH / 2);
          });

          ctx.restore();
        });

        ctx.restore();
      } else if (progress < 0.57) {
        const localT = tSec - totalDur * 0.34;
        const sceneDur = totalDur * 0.23;
        const enter = easeOutCubic(localT / 0.5);

        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.4, 40, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
        bgGrad.addColorStop(0, '#132838');
        bgGrad.addColorStop(1, '#081018');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.globalAlpha = enter;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const topY = isPortrait ? 135 : 88;
        ctx.fillStyle = '#FBBF24';
        ctx.font = `700 24px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? '15 لعبة كازينو فورية وعادلة' : '15 PROVABLY FAIR INSTANT GAMES',
          w / 2,
          topY - 40,
          w * 0.9,
          isAr
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${isPortrait ? 46 : 48}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'مضاعفات توصل لـ 5,000×' : 'Multipliers Up To 5,000×',
          w / 2,
          topY + 14,
          w * 0.9,
          isAr
        );

        const padX = isPortrait ? 48 : 64;
        const gap = 24;
        const cardW = isPortrait ? w - padX * 2 : (w - padX * 2 - gap) / 2;
        const cardH = isPortrait ? 390 : h - 250;
        const rowY = isPortrait ? topY + 85 : 155;

        const crashX = padX;
        const crashY = rowY;
        drawRoundedRect(ctx, crashX, crashY, cardW, cardH, 24);
        ctx.fillStyle = '#101D28';
        ctx.fill();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        drawRoundedRect(ctx, crashX + 2, crashY + 2, cardW - 4, cardH - 4, 22);
        ctx.clip();
        ctx.globalAlpha = 0.25;
        drawImageCover(ctx, imgs.crash, crashX, crashY, cardW, cardH, 1.05);
        ctx.restore();

        const curveProg = clamp(localT / (sceneDur * 0.85));
        const multValue = 1 + Math.pow(curveProg, 2.2) * 17.4;
        ctx.save();
        const plotPad = 36;
        const gx0 = crashX + plotPad;
        const gy0 = crashY + cardH - plotPad - 20;
        const gw = cardW - plotPad * 2;
        const gh = cardH - plotPad * 2 - 40;

        ctx.beginPath();
        ctx.moveTo(gx0, gy0);
        const steps = 44;
        let lastX = gx0;
        let lastY = gy0;
        for (let s = 1; s <= Math.floor(steps * curveProg); s++) {
          const frac = s / steps;
          const px = gx0 + frac * gw;
          const py = gy0 - Math.pow(frac, 2.1) * gh;
          ctx.lineTo(px, py);
          lastX = px;
          lastY = py;
        }
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lastX, lastY, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#34D399';
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${isPortrait ? 72 : 66}px ${fontMono}`;
        ctx.fillText(`${multValue.toFixed(2)}×`, crashX + cardW / 2, crashY + cardH * 0.42);
        ctx.fillStyle = '#34D399';
        ctx.font = `700 22px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'لعبة Crash — اسحب مكسبك في أي لحظة' : 'CRASH — Cash Out Any Moment',
          crashX + cardW / 2,
          crashY + cardH - 34,
          cardW - 36,
          isAr
        );

        const slotX = isPortrait ? padX : padX + cardW + gap;
        const slotY = isPortrait ? rowY + cardH + gap : rowY;
        const slotH = isPortrait ? 390 : cardH;

        drawRoundedRect(ctx, slotX, slotY, cardW, slotH, 24);
        ctx.save();
        ctx.clip();
        drawImageCover(ctx, imgs.brickhouse, slotX, slotY, cardW, slotH, 1.05 + curveProg * 0.06);
        const slotScrim = ctx.createLinearGradient(0, slotY, 0, slotY + slotH);
        slotScrim.addColorStop(0, 'rgba(9,17,25,0.2)');
        slotScrim.addColorStop(1, 'rgba(9,17,25,0.94)');
        ctx.fillStyle = slotScrim;
        ctx.fillRect(slotX, slotY, cardW, slotH);
        ctx.restore();

        drawRoundedRect(ctx, slotX, slotY, cardW, slotH, 24);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FBBF24';
        ctx.font = `800 32px ${fontDisplay}`;
        drawTextRtlAware(ctx, 'Brick House Bonanza', slotX + cardW / 2, slotY + slotH - 122, cardW - 40, false);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 23px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'جاكبوت لحد 5,000× + Mines و Plinko و Roulette' : 'Up to 5,000× Grand + Mines, Plinko & Roulette',
          slotX + cardW / 2,
          slotY + slotH - 74,
          cardW - 40,
          isAr
        );

        const miniKeys: Array<keyof typeof imgs> = ['mines', 'plinko', 'roulette', 'blackjack'];
        const miniW = (cardW - 72) / 4;
        const miniH = 44;
        miniKeys.forEach((mk, mi) => {
          const mx = slotX + 24 + mi * (miniW + 8);
          const my = slotY + slotH - 54;
          ctx.save();
          drawRoundedRect(ctx, mx, my, miniW, miniH, 8);
          ctx.clip();
          drawImageCover(ctx, imgs[mk], mx, my, miniW, miniH, 1.05);
          ctx.restore();
        });

        ctx.restore();
      } else if (progress < 0.74) {
        const localT = tSec - totalDur * 0.57;
        const enter = easeOutBack(localT / 0.65);

        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
        bgGrad.addColorStop(0, '#2A1219');
        bgGrad.addColorStop(0.45, '#11212E');
        bgGrad.addColorStop(1, '#091119');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const cardW = Math.min(w * 0.86, 780);
        const cardH = isPortrait ? 580 : 450;
        const cx = w / 2 - cardW / 2;
        const cy = h / 2 - cardH / 2;

        ctx.translate(w / 2, h / 2);
        ctx.scale(0.9 + enter * 0.1, 0.9 + enter * 0.1);
        ctx.translate(-w / 2, -h / 2);

        drawRoundedRect(ctx, cx, cy, cardW, cardH, 32);
        ctx.fillStyle = 'rgba(18, 30, 42, 0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(230, 0, 0, 0.55)';
        ctx.lineWidth = 3;
        ctx.stroke();

        const badgeW = 300;
        drawRoundedRect(ctx, w / 2 - badgeW / 2, cy + 48, badgeW, 54, 27);
        ctx.fillStyle = '#E60000';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 24px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'عبر فودافون كاش بس' : 'VODAFONE CASH ONLY',
          w / 2,
          cy + 75,
          badgeW - 24,
          isAr
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${isPortrait ? 44 : 48}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'شحن وسحب فوري بالجنيه المصري' : 'Fast EGP Deposits & Withdrawals',
          w / 2,
          cy + 165,
          cardW - 64,
          isAr
        );

        const numBoxW = Math.min(cardW - 96, 540);
        const numBoxY = cy + 230;
        drawRoundedRect(ctx, w / 2 - numBoxW / 2, numBoxY, numBoxW, 118, 22);
        ctx.fillStyle = '#0B141D';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#94A3B8';
        ctx.font = `600 20px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'الدفع والاستلام الفوري' : 'Instant Payment Method',
          w / 2,
          numBoxY + 32,
          numBoxW - 32,
          isAr
        );

        ctx.fillStyle = '#34D399';
        ctx.font = `800 ${isPortrait ? 38 : 42}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'عبر فودافون كاش' : 'Via Vodafone Cash',
          w / 2,
          numBoxY + 78,
          numBoxW - 32,
          isAr
        );

        const balProgress = easeOutCubic(localT / 2.2);
        const egpVal = Math.round(balProgress * 12500);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 26px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr
            ? `إيداع يبدأ من ${config.minDepositEgp} ج.م · سحب فوري (${egpVal.toLocaleString()} ج.م)`
            : `Start from ${config.minDepositEgp} EGP · Instant Cashout (${egpVal.toLocaleString()} EGP)`,
          w / 2,
          cy + cardH - 76,
          cardW - 60,
          isAr
        );

        ctx.restore();
      } else {
        const localT = tSec - totalDur * 0.74;
        const enter = easeOutBack(localT / 0.65);

        drawImageCover(ctx, imgs.hero, 0, 0, w, h, 1.12, 0, 0);
        ctx.fillStyle = 'rgba(9, 17, 25, 0.90)';
        ctx.fillRect(0, 0, w, h);

        const glow = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.62);
        glow.addColorStop(0, 'rgba(16, 185, 129, 0.30)');
        glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = clamp(localT / 0.35);

        const centerY = h * 0.48;

        // Highlight Offer Banner: First 10,000 Players Win 100% + Invite Friends
        const offerW = Math.min(w * 0.88, 760);
        const offerH = isPortrait ? 168 : 138;
        const offerY = centerY - (isPortrait ? 275 : 225);
        drawRoundedRect(ctx, w / 2 - offerW / 2, offerY, offerW, offerH, 24);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#FBBF24';
        ctx.font = `800 ${isPortrait ? 31 : 33}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr ? 'أول 10,000 لاعب هيكسبوا بنسبة 100%!' : 'FIRST 10,000 PLAYERS WIN 100%!',
          w / 2,
          offerY + (isPortrait ? 52 : 44),
          offerW - 36,
          isAr
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${isPortrait ? 24 : 25}px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr
            ? 'بشرط تدعو أصدقائك يسجلوا ويدخلوا معاك'
            : 'Condition: Invite your friends to sign up & join!',
          w / 2,
          offerY + (isPortrait ? 114 : 96),
          offerW - 36,
          isAr
        );

        ctx.fillStyle = accent;
        ctx.font = `800 ${isPortrait ? 68 : 76}px ${fontDisplay}`;
        ctx.fillText(brand, w / 2, centerY - 22);

        const pulse = 1 + 0.025 * Math.sin(localT * 7);
        const ctaW = Math.min(w * 0.82, 540);
        const ctaH = 88;
        ctx.save();
        ctx.translate(w / 2, centerY + 78);
        ctx.scale(pulse * (0.9 + enter * 0.1), pulse * (0.9 + enter * 0.1));
        drawRoundedRect(ctx, -ctaW / 2, -ctaH / 2, ctaW, ctaH, 22);
        ctx.fillStyle = accent;
        ctx.fill();

        ctx.fillStyle = '#052218';
        ctx.font = `800 ${isPortrait ? 30 : 32}px ${fontDisplay}`;
        drawTextRtlAware(ctx, isAr ? 'سجّل وادعو أصحابك دلوقتي' : 'JOIN & INVITE FRIENDS', 0, 0, ctaW - 40, isAr);
        ctx.restore();

        ctx.fillStyle = '#E2E8F0';
        ctx.font = `700 ${isPortrait ? 26 : 28}px ${fontMono}`;
        ctx.fillText(siteUrl.trim() || 'playbet.app', w / 2, centerY + 178);

        ctx.fillStyle = '#94A3B8';
        ctx.font = `600 20px ${fontDisplay}`;
        drawTextRtlAware(
          ctx,
          isAr
            ? `شحن وسحب عبر فودافون كاش بس · يبدأ من ${config.minDepositEgp} ج.م`
            : `Via Vodafone Cash Only · Min Deposit ${config.minDepositEgp} EGP`,
          w / 2,
          centerY + 230,
          w * 0.86,
          isAr
        );

        ctx.restore();
      }

      // Bottom progress bar
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, h - 6, w, 6);
      ctx.fillStyle = accent;
      ctx.fillRect(0, h - 6, w * progress, 6);
    },
    [adLang, config.accentColor, config.brandName, config.minDepositEgp, customHeadline, ratio, siteUrl]
  );

  // Playback loop synced with real Egyptian voiceover
  useEffect(() => {
    if (exporting) return;

    const step = (now: number) => {
      const totalDur = durationRef.current || DEFAULT_DURATION_SEC;
      if (isPlaying) {
        if (lastFrameTsRef.current !== null) {
          const dt = (now - lastFrameTsRef.current) / 1000;
          const prevT = timeRef.current;
          timeRef.current = (timeRef.current + dt) % totalDur;
          if (timeRef.current < prevT) {
            audioRef.current?.reset();
            if (!isMuted && audioRef.current?.hasVoiceBuffer()) {
              audioRef.current.startVoiceTrack(0);
            }
          }
          setCurrentTime(timeRef.current);
          audioRef.current?.tick(timeRef.current, isMuted);
        }
        lastFrameTsRef.current = now;
      } else {
        lastFrameTsRef.current = null;
      }

      drawFrame(timeRef.current);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawFrame, exporting, isMuted, isPlaying]);

  function playWithVoiceFromStart() {
    if (!audioRef.current) audioRef.current = new PromoAudioEngine();
    audioRef.current.init(false);
    audioRef.current.setMuted(false);
    audioRef.current.setBeatDucked(true);
    setIsMuted(false);
    timeRef.current = 0;
    setCurrentTime(0);
    audioRef.current.reset();
    if (audioRef.current.hasVoiceBuffer()) {
      audioRef.current.startVoiceTrack(0);
    }
    setIsPlaying(true);
  }

  function togglePlay() {
    if (!audioRef.current) audioRef.current = new PromoAudioEngine();
    const nextPlaying = !isPlaying;
    if (nextPlaying) {
      if (!isMuted) {
        audioRef.current.init(false);
        audioRef.current.setMuted(false);
        if (audioRef.current.hasVoiceBuffer()) {
          audioRef.current.startVoiceTrack(timeRef.current);
        }
      }
    } else {
      audioRef.current.stopVoiceTrack();
    }
    setIsPlaying(nextPlaying);
  }

  function toggleMute() {
    const nextMuted = !isMuted;
    if (!audioRef.current) audioRef.current = new PromoAudioEngine();
    if (!nextMuted) {
      audioRef.current.init(false);
      audioRef.current.setBeatDucked(true);
      if (isPlaying && audioRef.current.hasVoiceBuffer()) {
        audioRef.current.startVoiceTrack(timeRef.current);
      }
    } else {
      audioRef.current.stopVoiceTrack();
    }
    audioRef.current.setMuted(nextMuted);
    setIsMuted(nextMuted);
  }

  function restartVideo() {
    if (!audioRef.current) audioRef.current = new PromoAudioEngine();
    if (!isMuted) {
      audioRef.current.init(false);
    }
    timeRef.current = 0;
    setCurrentTime(0);
    audioRef.current.reset();
    if (!isMuted && audioRef.current.hasVoiceBuffer()) {
      audioRef.current.startVoiceTrack(0);
    }
    setIsPlaying(true);
  }

  function scrubTo(sec: number) {
    const totalDur = durationRef.current || DEFAULT_DURATION_SEC;
    timeRef.current = clamp(sec, 0, totalDur);
    setCurrentTime(timeRef.current);
    audioRef.current?.reset();
    if (!isMuted && isPlaying && audioRef.current?.hasVoiceBuffer()) {
      audioRef.current.startVoiceTrack(timeRef.current);
    }
    drawFrame(timeRef.current);
  }

  async function toggleMicRecord() {
    setVoiceError('');
    if (isRecordingMic) {
      micRecorderRef.current?.stop();
      setIsRecordingMic(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError(
        lang === 'ar'
          ? 'المتصفح لا يدعم تسجيل المايكروفون هنا.'
          : 'Microphone recording is not supported in this browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      micRecorderRef.current = recorder;
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        micStreamRef.current = null;
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const buf = await blob.arrayBuffer();
          if (!audioRef.current) audioRef.current = new PromoAudioEngine();
          const decoded = await audioRef.current.decodeVoiceArrayBuffer(buf);
          const dur = Math.max(15, Math.ceil(decoded.duration + 0.45));
          durationRef.current = dur;
          setDurationSec(dur);
          setIsCustomVoice(true);
          setVoiceReady(true);
          setVoiceLabel(
            lang === 'ar'
              ? `صوتك المصري المسجّل (${decoded.duration.toFixed(1)} ث)`
              : `Your Recorded Voice (${decoded.duration.toFixed(1)}s)`
          );
          playWithVoiceFromStart();
        } catch {
          setVoiceError(lang === 'ar' ? 'تعذر معالجة التسجيل الصوتي.' : 'Could not decode voice recording.');
        }
      };

      setIsMuted(true);
      audioRef.current?.setMuted(true);
      audioRef.current?.stopVoiceTrack();
      timeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);
      setIsRecordingMic(true);
      recorder.start();

      setTimeout(() => {
        if (micRecorderRef.current && micRecorderRef.current.state === 'recording') {
          micRecorderRef.current.stop();
          setIsRecordingMic(false);
        }
      }, DEFAULT_DURATION_SEC * 1000);
    } catch {
      setVoiceError(
        lang === 'ar'
          ? 'اسمح للمتصفح بالوصول للمايكروفون لتسجيل صوتك.'
          : 'Please allow microphone access to record your voiceover.'
      );
    }
  }

  async function handleVoiceFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVoiceError('');
    try {
      const buf = await file.arrayBuffer();
      if (!audioRef.current) audioRef.current = new PromoAudioEngine();
      const decoded = await audioRef.current.decodeVoiceArrayBuffer(buf);
      const dur = Math.max(15, Math.ceil(decoded.duration + 0.45));
      durationRef.current = dur;
      setDurationSec(dur);
      setIsCustomVoice(true);
      setVoiceReady(true);
      setVoiceLabel(`${file.name} (${decoded.duration.toFixed(1)}s)`);
      playWithVoiceFromStart();
    } catch {
      setVoiceError(
        lang === 'ar' ? 'الملف الصوتي غير صالح. استخدم MP3 أو WAV.' : 'Invalid audio file. Use MP3 or WAV.'
      );
    } finally {
      e.target.value = '';
    }
  }

  async function handleExportVideo() {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setExportError(
        lang === 'ar'
          ? 'متصفحك لا يدعم تصدير الفيديو المباشر. جرّب Chrome أو Edge.'
          : 'Your browser does not support canvas video recording. Try Chrome or Edge.'
      );
      return;
    }

    setExportError('');
    setExporting(true);
    setExportProgress(0);
    setIsPlaying(false);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      if (!audioRef.current) audioRef.current = new PromoAudioEngine();
      if (!audioRef.current.hasVoiceBuffer()) {
        await loadDefaultEgyptianVoice();
      }

      const totalDur = durationRef.current || DEFAULT_DURATION_SEC;
      const audioStream = audioRef.current.init(true);
      audioRef.current.setMuted(false);
      audioRef.current.setBeatDucked(true);
      audioRef.current.reset();

      if (audioRef.current.hasVoiceBuffer()) {
        audioRef.current.startVoiceTrack(0);
      }

      const canvasStream = canvas.captureStream(30);
      const tracks = [...canvasStream.getVideoTracks()];
      if (audioStream) {
        tracks.push(...audioStream.getAudioTracks());
      }
      const combined = new MediaStream(tracks);

      const candidates = [
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
        { mime: 'video/mp4', ext: 'mp4' },
      ];
      const supported = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || {
        mime: '',
        ext: 'webm',
      };

      const recorder = supported.mime
        ? new MediaRecorder(combined, { mimeType: supported.mime, videoBitsPerSecond: 4_500_000 })
        : new MediaRecorder(combined);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const finishedPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: supported.mime || 'video/webm' }));
        };
      });

      recorder.start(250);

      const startMs = performance.now();
      await new Promise<void>((resolve) => {
        const renderRec = () => {
          const elapsed = (performance.now() - startMs) / 1000;
          if (elapsed >= totalDur) {
            drawFrame(totalDur);
            setCurrentTime(totalDur);
            setExportProgress(100);
            resolve();
            return;
          }
          timeRef.current = elapsed;
          setCurrentTime(elapsed);
          setExportProgress(Math.round((elapsed / totalDur) * 100));
          drawFrame(elapsed);
          audioRef.current?.tick(elapsed, false);
          requestAnimationFrame(renderRec);
        };
        requestAnimationFrame(renderRec);
      });

      audioRef.current.stopVoiceTrack();
      recorder.stop();
      const blob = await finishedPromise;
      if (exportUrl) URL.revokeObjectURL(exportUrl);
      const url = URL.createObjectURL(blob);
      setExportUrl(url);
      setExportExt(supported.ext);

      const a = document.createElement('a');
      a.href = url;
      a.download = `${(config.brandName || 'playbet').toLowerCase()}-egyptian-promo-${ratio.replace(':', 'x')}.${supported.ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export video.');
    } finally {
      audioRef.current?.setMuted(isMuted);
      setExporting(false);
      timeRef.current = 0;
      setIsPlaying(true);
    }
  }

  const marketingCaption = useMemo(() => {
    const brand = config.brandName || 'Playbet';
    const url = siteUrl.trim() || 'playbet.app';
    if (adLang === 'ar') {
      return `🔥 جاهز تكسب بجد مع ${brand}؟\n⚽ مراهنات كورة لايف على الأهلي والزمالك وأقوى البطولات بأعلى Odds في مصر\n🎰 15 لعبة كازينو فورية (Crash - Mines - Brick House Bonanza بمضاعفات لحد 5,000×)\n💳 إيداع وسحب سريع وآمن بالجنيه المصري عبر فودافون كاش بس\n🎁 عرض خاص: أول 10,000 لاعب هيسجلوا هيكسبوا بنسبة 100% بشرط تدعو أصدقائك يسجلوا ويدخلوا!\n👇 ادخل وسجّل حسابك دلوقتي:\n${url}`;
    }
    return `🔥 Play & Win Instantly on ${brand}!\n⚽ Live Sportsbook across Premier League, UCL & Egyptian League\n🎰 15 Provably Fair Instant Games (Crash, Mines, Brick House Bonanza up to 5,000×)\n💳 Fast EGP Deposits & Withdrawals via Vodafone Cash only\n🎁 Special Promo: First 10,000 registered players win 100% when inviting friends to sign up and join!\n👇 Join now:\n${url}`;
  }, [adLang, config.brandName, siteUrl]);

  function copyCaption() {
    navigator.clipboard.writeText(marketingCaption);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 1800);
  }

  const isArUi = lang === 'ar';
  const progressRatio = clamp(currentTime / (durationSec || DEFAULT_DURATION_SEC));
  const activeCue = SUBTITLE_CUES.find(
    (c) => progressRatio >= c.startRatio && progressRatio < c.endRatio
  );

  return (
    <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-lg font-bold text-white">
              {isArUi ? 'استوديو الفيديو الإعلاني بصوت متحدث مصري' : 'Promo Video Studio (Egyptian Human Voice)'}
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {isArUi
              ? 'إعلان بصوت شخص مصري يشرح الموقع والمراهنات والكازينو عبر فودافون كاش بس، مدموج وجاهز للتحميل.'
              : 'Video commercial featuring a real Egyptian human speaker explaining the platform & Vodafone Cash only.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D]">
          {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((r) => (
            <button
              key={r}
              type="button"
              disabled={exporting}
              onClick={() => setRatio(r)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                ratio === r ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              {isArUi ? DIMENSIONS[r].labelAr : DIMENSIONS[r].labelEn}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Video Stage */}
        <div className="lg:col-span-7 flex flex-col items-center rounded-2xl bg-[#0B141D] border border-[#2B3C4D] p-4 space-y-3">
          <div
            className={`relative w-full flex items-center justify-center overflow-hidden rounded-xl bg-black ${
              ratio === '9:16'
                ? 'max-w-[290px] aspect-[9/16]'
                : ratio === '1:1'
                  ? 'max-w-[400px] aspect-square'
                  : 'aspect-video'
            }`}
          >
            <canvas ref={canvasRef} className="w-full h-full object-contain block" />
            {exporting && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-3 p-4 text-center">
                <div className="text-sm font-bold text-white">
                  {isArUi ? `جاري دمج الصوت المصري وتصدير الفيديو... ${exportProgress}%` : `Baking Egyptian Voice & Rendering... ${exportProgress}%`}
                </div>
                <div className="w-48 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-150"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Live Spoken Explanation Caption */}
          {activeCue && (
            <div
              dir={adLang === 'ar' ? 'rtl' : 'ltr'}
              className="w-full rounded-xl bg-[#16222D] border border-[#2B3C4D] px-3.5 py-2.5 text-xs text-emerald-300 text-center font-medium leading-relaxed"
            >
              {adLang === 'ar' ? activeCue.textAr : activeCue.textEn}
            </div>
          )}

          {/* Transport Bar */}
          <div className="w-full flex flex-wrap items-center gap-2 pt-1">
            {isMuted && (
              <button
                type="button"
                disabled={exporting}
                onClick={playWithVoiceFromStart}
                className="h-10 px-4 rounded-xl text-xs font-bold text-[#052218] flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                <Volume2 className="w-4 h-4" />
                {isArUi ? 'تشغيل الإعلان بالصوت المصري' : 'Play With Egyptian Voice'}
              </button>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={togglePlay}
              className="h-10 px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4 text-emerald-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
              {isPlaying ? (isArUi ? 'إيقاف' : 'Pause') : isArUi ? 'تشغيل' : 'Play'}
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={restartVideo}
              className="h-10 w-10 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              title="Restart"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={toggleMute}
              className="h-10 px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              {isMuted ? (isArUi ? 'صامت' : 'Muted') : isArUi ? 'كتم' : 'Mute'}
            </button>

            <div className="flex-1 flex items-center gap-2 min-w-[130px]">
              <input
                type="range"
                min={0}
                max={durationSec}
                step={0.1}
                disabled={exporting}
                value={currentTime}
                onChange={(e) => scrubTo(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
              <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                {currentTime.toFixed(1)}s / {durationSec.toFixed(0)}s
              </span>
            </div>
          </div>
        </div>

        {/* Egyptian Voice Track + Customization + Export */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">
                {isArUi ? 'المسار الصوتي (شخص مصري بيتكلم ويشرح)' : 'Egyptian Human Voice Track'}
              </span>
              {isCustomVoice && (
                <button
                  type="button"
                  onClick={() => void loadDefaultEgyptianVoice()}
                  className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                >
                  {isArUi ? 'رجوع للصوت الرسمي' : 'Restore Official Voice'}
                </button>
              )}
            </div>

            <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/30 px-3 py-2.5 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <span className="truncate font-semibold">
                {voiceReady ? voiceLabel : isArUi ? 'جاري تحميل الصوت المصري...' : 'Loading Egyptian voice...'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={toggleMicRecord}
                className={`h-10 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                  isRecordingMic
                    ? 'bg-red-500/20 border-red-500/50 text-red-300'
                    : 'bg-[#1E2B37] border-[#2B3C4D] text-white hover:border-emerald-500/40'
                }`}
              >
                {isRecordingMic ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                {isRecordingMic
                  ? isArUi
                    ? 'إيقاف التسجيل'
                    : 'Stop Rec'
                  : isArUi
                    ? 'بديل: سجّل بصوتك'
                    : 'Record Custom'}
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => fileInputRef.current?.click()}
                className="h-10 px-3 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] hover:border-emerald-500/40 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                {isArUi ? 'ارفع صوت آخر' : 'Upload Audio'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleVoiceFileUpload}
              />
            </div>

            {voiceError && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-[11px] text-red-300">
                {voiceError}
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {isArUi
                ? 'الصوت المصري مدموج تلقائيًا مع الموسيقى وهيطلع جوه ملف الفيديو اللي بتحمله مباشرة.'
                : 'The Egyptian human voiceover is automatically mixed with the background beat and baked right into your exported video.'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                {isArUi ? 'تخصيص الإعلان والتصدير' : 'Ad Copy & Export'}
              </span>
              <div className="flex gap-1 p-0.5 rounded-lg bg-[#1E2B37] border border-[#2B3C4D]">
                {(['ar', 'en'] as AdLang[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setAdLang(l)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      adLang === l ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    {l === 'ar' ? 'مصري' : 'EN'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isArUi ? 'العنوان الرئيسي (اختياري)' : 'Main Headline Override (Optional)'}
              </label>
              <input
                type="text"
                value={customHeadline}
                onChange={(e) => setCustomHeadline(e.target.value)}
                placeholder={adLang === 'ar' ? 'العب.. راهن.. واسحب فلوسك فوري!' : 'PLAY. BET. WIN INSTANTLY.'}
                className="w-full h-10 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] px-3 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                {isArUi ? 'رابط الموقع في نهاية الفيديو' : 'Website URL'}
              </label>
              <input
                type="text"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] px-3 font-mono-num text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            {exportError && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                {exportError}
              </div>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportVideo}
              className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: 'var(--pb-accent)' }}
            >
              <Download className="w-4 h-4" />
              {exporting
                ? isArUi
                  ? `جاري تصدير الفيديو (${exportProgress}%)...`
                  : `Exporting Video (${exportProgress}%)...`
                : isArUi
                  ? `تحميل الفيديو بالصوت المصري (.${exportExt})`
                  : `Download Video With Egyptian Voice (.${exportExt})`}
            </button>

            {exportUrl && !exporting && (
              <a
                href={exportUrl}
                download={`${(config.brandName || 'playbet').toLowerCase()}-egyptian-promo-${ratio.replace(':', 'x')}.${exportExt}`}
                className="w-full h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                {isArUi ? 'تحميل آخر نسخة مرة تانية' : 'Save Last Rendered Video Again'}
              </a>
            )}
          </div>

          <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                {isArUi ? 'كابشن مصري جاهز للنشر' : 'Ready-to-Post Social Caption'}
              </span>
              <button
                type="button"
                onClick={copyCaption}
                className="h-7 px-2.5 rounded-lg bg-[#1E2B37] border border-[#2B3C4D] text-[11px] font-semibold text-emerald-400 flex items-center gap-1 cursor-pointer"
              >
                {copiedCaption ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCaption ? (isArUi ? 'تم النسخ' : 'Copied') : isArUi ? 'نسخ' : 'Copy'}
              </button>
            </div>
            <pre
              dir={adLang === 'ar' ? 'rtl' : 'ltr'}
              className="whitespace-pre-wrap font-sans text-xs text-slate-300 leading-relaxed bg-[#16222D] border border-[#2B3C4D] rounded-xl p-3"
            >
              {marketingCaption}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
