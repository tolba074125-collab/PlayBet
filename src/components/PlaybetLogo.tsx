import { memo, useId } from 'react';

interface PlaybetLogoProps {
  brandName?: string;
  tagline?: string;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  compactMobile?: boolean;
}

/**
 * Playbet 2026 Precision Vector Brand Mark:
 * Beveled emerald-and-gold diamond crest housing an interlocking geometric crown/PB emblem,
 * paired with razor-clean architectural wordmark typography.
 */
export const PlaybetLogo = memo(function PlaybetLogo({
  brandName = 'Playbet',
  tagline,
  showTagline = true,
  size = 'md',
  compactMobile = false,
}: PlaybetLogoProps) {
  const uid = useId().replace(/:/g, '');
  const box =
    size === 'lg'
      ? 'w-11 h-11'
      : size === 'sm'
        ? 'w-8 h-8'
        : compactMobile
          ? 'w-9 h-9 sm:w-10 sm:h-10'
          : 'w-10 h-10';
  const titleSize = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-[17px]';

  // Split "Playbet" nicely into two-tone wordmark when using default brand name
  const isDefault = brandName.toLowerCase() === 'playbet';

  return (
    <div className="flex items-center gap-2.5 select-none shrink-0">
      <div className={`relative ${box} shrink-0`}>
        {/* Subtle emerald ambient back-glow */}
        <span
          aria-hidden="true"
          className="absolute -inset-1 rounded-2xl opacity-55 blur-md"
          style={{
            background: 'radial-gradient(circle, rgba(16,185,129,0.55) 0%, rgba(250,204,21,0.18) 65%, transparent 100%)',
          }}
        />
        <svg viewBox="0 0 64 64" className="relative w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]" aria-hidden="true">
          <defs>
            <linearGradient id={`pb-rim-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="45%" stopColor="#10B981" />
              <stop offset="78%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id={`pb-bg-${uid}`} x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor="#123029" />
              <stop offset="55%" stopColor="#081814" />
              <stop offset="100%" stopColor="#040D0B" />
            </linearGradient>
            <linearGradient id={`pb-bolt-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="42%" stopColor="#6EE7B7" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
            <linearGradient id={`pb-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="50%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>

          {/* Outer chamfered hex-diamond shield */}
          <path
            d="M32 3 L56 15.5 C58.5 16.8 60 19.3 60 22 V42 C60 44.7 58.5 47.2 56 48.5 L32 61 L8 48.5 C5.5 47.2 4 44.7 4 42 V22 C4 19.3 5.5 16.8 8 15.5 Z"
            fill={`url(#pb-rim-${uid})`}
          />
          {/* Dark brushed inner vault */}
          <path
            d="M32 6.8 L53.2 17.9 C54.9 18.8 56 20.6 56 22.5 V41.5 C56 43.4 54.9 45.2 53.2 46.1 L32 57.2 L10.8 46.1 C9.1 45.2 8 43.4 8 41.5 V22.5 C8 20.6 9.1 18.8 10.8 17.9 Z"
            fill={`url(#pb-bg-${uid})`}
          />
          {/* Top inner specular sweep */}
          <path
            d="M11 22.5 L32 11.2 L53 22.5 L32 29 Z"
            fill="rgba(255,255,255,0.06)"
          />
          {/* Sculpted Geometric "P" Wing + Golden Play Diamond */}
          <path
            d="M20 46 V19 H35.5 C42.8 19 46.5 23.2 46.5 29 C46.5 34.8 42.6 39 35.2 39 H27.8 V46 Z M27.8 25.5 V32.6 H34.6 C37.6 32.6 39.2 31.1 39.2 29 C39.2 26.9 37.6 25.5 34.6 25.5 Z"
            fill={`url(#pb-bolt-${uid})`}
          />
          {/* Accent golden play spark / arrow cutting inside P */}
          <polygon points="31.5,26.2 37.4,29.1 31.5,32" fill={`url(#pb-gold-${uid})`} />
          {/* Micro top crown diamond */}
          <polygon points="32,11.5 35.2,14.8 32,18 28.8,14.8" fill={`url(#pb-gold-${uid})`} />
        </svg>
      </div>

      <div className={`${compactMobile ? 'hidden sm:block' : ''} leading-none text-start`}>
        <div className={`font-display font-black tracking-tight ${titleSize} flex items-baseline`}>
          {isDefault ? (
            <>
              <span className="text-white">PLAY</span>
              <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-amber-300 bg-clip-text text-transparent">
                BET
              </span>
            </>
          ) : (
            <span className="text-white">{brandName}</span>
          )}
        </div>
        {showTagline && tagline && (
          <div className="hidden sm:block text-[9.5px] font-semibold tracking-[0.14em] uppercase text-emerald-300/70 mt-1">
            {tagline}
          </div>
        )}
      </div>
    </div>
  );
});
