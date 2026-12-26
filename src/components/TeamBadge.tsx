import { memo, useEffect, useId, useState } from 'react';
import {
  fetchTeamBadgeUrl,
  getCachedTeamBadge,
  getClubVisual,
  type ClubVisual,
} from '../lib/teamBadges';

interface TeamBadgeProps {
  name: string;
  short?: string;
  color?: string;
  badgeUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TeamBadgeProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-10 h-10',
};

function deriveShort(name: string, short?: string): string {
  if (short && short.trim()) return short.trim().slice(0, 3).toUpperCase();
  const words = name.replace(/\b(FC|AFC|CF|SC|SV|AS|AC|SS|US|RC)\b/gi, '').trim().split(/\s+/);
  if (words.length >= 2) return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  return (words[0] || name).slice(0, 3).toUpperCase();
}

function CrestShapePath({ shape }: { shape: ClubVisual['shape'] }) {
  if (shape === 'circle') {
    return <circle cx="24" cy="24" r="20" />;
  }
  if (shape === 'classic') {
    return <path d="M9 6 H39 V24 C39 34 31 41 24 44 C17 41 9 34 9 24 Z" />;
  }
  return <path d="M24 3 L41 9 V23 C41 34 33 41 24 45 C15 41 7 34 7 23 V9 Z" />;
}

function shapeD(shape: ClubVisual['shape']): string {
  if (shape === 'classic') return 'M9 6 H39 V24 C39 34 31 41 24 44 C17 41 9 34 9 24 Z';
  return 'M24 3 L41 9 V23 C41 34 33 41 24 45 C15 41 7 34 7 23 V9 Z';
}

function FallbackCrest({
  name,
  short,
  color,
}: {
  name: string;
  short?: string;
  color?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const visual = getClubVisual(name, color);
  const label = deriveShort(name, short);
  const clipId = `tb-clip-${uid}`;
  const sheenId = `tb-sheen-${uid}`;

  return (
    <svg viewBox="0 0 48 48" className="w-full h-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <CrestShapePath shape={visual.shape} />
        </clipPath>
        <linearGradient id={sheenId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="48" height="48" fill={visual.primary} />
        {visual.pattern === 'stripes' && (
          <>
            <rect x="9" y="0" width="6" height="48" fill={visual.secondary} />
            <rect x="21" y="0" width="6" height="48" fill={visual.secondary} />
            <rect x="33" y="0" width="6" height="48" fill={visual.secondary} />
          </>
        )}
        {visual.pattern === 'halves' && (
          <rect x="24" y="0" width="24" height="48" fill={visual.secondary} />
        )}
        {visual.pattern === 'sash' && (
          <polygon points="0,4 14,0 48,38 34,48" fill={visual.secondary} />
        )}
        {visual.pattern === 'hoops' && (
          <>
            <rect x="0" y="18" width="48" height="10" fill={visual.secondary} />
            <rect x="0" y="34" width="48" height="6" fill={visual.secondary} opacity="0.65" />
          </>
        )}
        {visual.pattern === 'quarters' && (
          <>
            <rect x="24" y="0" width="24" height="24" fill={visual.secondary} />
            <rect x="0" y="24" width="24" height="24" fill={visual.secondary} />
          </>
        )}
        <rect x="0" y="0" width="48" height="48" fill={`url(#${sheenId})`} />
        <rect x="6" y="18" width="36" height="13" rx="3" fill="rgba(7,14,22,0.72)" />
      </g>

      {visual.shape === 'circle' ? (
        <circle cx="24" cy="24" r="20" fill="none" stroke={visual.trim} strokeWidth="2.4" />
      ) : (
        <path d={shapeD(visual.shape)} fill="none" stroke={visual.trim} strokeWidth="2.4" strokeLinejoin="round" />
      )}

      {visual.stars && visual.stars > 0 && (
        <g fill="#FDE047">
          {Array.from({ length: Math.min(3, visual.stars) }).map((_, i) => {
            const total = Math.min(3, visual.stars || 1);
            const cx = 24 + (i - (total - 1) / 2) * 7.5;
            return <circle key={i} cx={cx} cy={visual.shape === 'circle' ? 12 : 12.5} r="1.7" />;
          })}
        </g>
      )}

      <text
        x="24"
        y="28"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={label.length >= 3 ? '10.5' : '12'}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.4"
      >
        {label}
      </text>
    </svg>
  );
}

/**
 * Displays the real official club crest from TheSportsDB (cached in memory, zero localStorage),
 * with an instant club-authentic heraldic SVG crest fallback so every team has a crisp badge.
 */
export const TeamBadge = memo(function TeamBadge({
  name,
  short,
  color,
  badgeUrl,
  size = 'md',
  className = '',
}: TeamBadgeProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (badgeUrl) return badgeUrl;
    const cached = getCachedTeamBadge(name);
    return cached ?? null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (badgeUrl) {
      setResolvedUrl(badgeUrl);
      return;
    }
    const cached = getCachedTeamBadge(name);
    if (cached !== undefined) {
      setResolvedUrl(cached);
      return;
    }
    let alive = true;
    void fetchTeamBadgeUrl(name).then((url) => {
      if (alive && url) setResolvedUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [name, badgeUrl]);

  const showImg = Boolean(resolvedUrl) && !failed;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      title={name}
    >
      {showImg ? (
        <img
          src={resolvedUrl!}
          alt={`${name} badge`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.5)]"
        />
      ) : (
        <FallbackCrest name={name} short={short} color={color} />
      )}
    </span>
  );
});
