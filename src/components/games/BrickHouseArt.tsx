import { memo, type ReactNode } from 'react';

export type BrickHouseSymbol =
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | 'trowel'
  | 'wheelbarrow'
  | 'pig_green'
  | 'pig_blue'
  | 'pig_red'
  | 'wild'
  | 'bank'
  | 'wheel';

type PigVariant = 'red' | 'blue' | 'green';

function PigPortrait({
  variant,
  ringDark,
  ringMid,
  ringGlow,
  outerRimTop,
  outerRimMid,
  outerRimBot,
  shirtColor,
  shirtAccent,
}: {
  variant: PigVariant;
  ringDark: string;
  ringMid: string;
  ringGlow: string;
  outerRimTop: string;
  outerRimMid: string;
  outerRimBot: string;
  shirtColor: string;
  shirtAccent: string;
}) {
  const s = variant;
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        {/* Outer brushed metallic medallion rim */}
        <linearGradient id={`pigRim-${s}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="18%" stopColor={outerRimTop} />
          <stop offset="52%" stopColor={outerRimMid} />
          <stop offset="86%" stopColor={outerRimBot} />
          <stop offset="100%" stopColor="#fff7d6" />
        </linearGradient>

        {/* Rich glowing enamel portrait background */}
        <radialGradient id={`pigBg-${s}`} cx="50%" cy="28%" r="72%">
          <stop offset="0%" stopColor={ringGlow} />
          <stop offset="48%" stopColor={ringMid} />
          <stop offset="100%" stopColor={ringDark} />
        </radialGradient>

        {/* 3D soft-shaded pink skin */}
        <radialGradient id={`pigSkin-${s}`} cx="42%" cy="30%" r="64%">
          <stop offset="0%" stopColor="#fff0f5" />
          <stop offset="35%" stopColor="#fda4c3" />
          <stop offset="76%" stopColor="#e86495" />
          <stop offset="100%" stopColor="#9d2754" />
        </radialGradient>

        {/* Snout shading */}
        <radialGradient id={`pigSnout-${s}`} cx="42%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#ffe4ef" />
          <stop offset="65%" stopColor="#f9a8d4" />
          <stop offset="100%" stopColor="#be3e74" />
        </radialGradient>

        {/* Variant-specific hat gradients */}
        <linearGradient id={`hatRed-${s}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fecaca" />
          <stop offset="30%" stopColor="#ef4444" />
          <stop offset="78%" stopColor="#b91c1c" />
          <stop offset="100%" stopColor="#6b0f1a" />
        </linearGradient>
        <linearGradient id={`hatStraw-${s}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="45%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`hatGreen-${s}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bbf7d0" />
          <stop offset="35%" stopColor="#22c55e" />
          <stop offset="80%" stopColor="#15803d" />
          <stop offset="100%" stopColor="#052e16" />
        </linearGradient>

        <clipPath id={`pigClip-${s}`}>
          <circle cx="50" cy="50" r="41" />
        </clipPath>
      </defs>

      {/* Soft grounded shadow ring */}
      <circle cx="50" cy="52" r="46" fill="rgba(0,0,0,0.45)" />
      {/* Double-beveled metallic frame */}
      <circle cx="50" cy="50" r="46.5" fill={`url(#pigRim-${s})`} stroke="rgba(25,10,0,0.75)" strokeWidth="1.4" />
      <circle cx="50" cy="50" r="43" fill="#0b1018" />
      <circle cx="50" cy="50" r="41" fill={`url(#pigBg-${s})`} />

      <g clipPath={`url(#pigClip-${s})`}>
        {/* Subtle studio sunburst rays inside portrait */}
        <path d="M50 50 L28 4 L44 4 Z" fill="#ffffff" opacity="0.12" />
        <path d="M50 50 L56 4 L72 4 Z" fill="#ffffff" opacity="0.12" />
        <path d="M50 50 L8 28 L16 14 Z" fill="#ffffff" opacity="0.09" />
        <path d="M50 50 L84 14 L92 28 Z" fill="#ffffff" opacity="0.09" />

        {/* Shoulders / overalls / work shirt */}
        <path d="M12 96 C12 68 88 68 88 96 Z" fill={shirtColor} stroke="rgba(0,0,0,0.45)" strokeWidth="1.5" />
        {/* Overalls straps + brass buttons */}
        <path d="M31 74 L35 95 L41 95 L38 74 Z" fill={shirtAccent} />
        <path d="M69 74 L65 95 L59 95 L62 74 Z" fill={shirtAccent} />
        <circle cx="35.5" cy="79" r="2.2" fill="#fef08a" stroke="#78350f" strokeWidth="0.9" />
        <circle cx="64.5" cy="79" r="2.2" fill="#fef08a" stroke="#78350f" strokeWidth="0.9" />
        {/* White shirt collar */}
        <path d="M40 73 L50 82 L60 73 Z" fill="#f8fafc" opacity="0.9" />

        {/* Ears with inner pink shell */}
        <g transform="rotate(-24 27 43)">
          <ellipse cx="27" cy="43" rx="11.5" ry="13.5" fill="#ec7ea5" stroke="#6b1138" strokeWidth="2" />
          <ellipse cx="28" cy="44" rx="6.2" ry="8" fill="#fbcfe8" opacity="0.65" />
        </g>
        <g transform="rotate(24 73 43)">
          <ellipse cx="73" cy="43" rx="11.5" ry="13.5" fill="#ec7ea5" stroke="#6b1138" strokeWidth="2" />
          <ellipse cx="72" cy="44" rx="6.2" ry="8" fill="#fbcfe8" opacity="0.65" />
        </g>

        {/* Sculpted 3D head */}
        <ellipse cx="50" cy="56" rx="26.5" ry="24.5" fill={`url(#pigSkin-${s})`} stroke="#6b1138" strokeWidth="2" />
        {/* Top cheek bounce highlight */}
        <ellipse cx="38" cy="43" rx="8" ry="4" fill="#ffffff" opacity="0.28" transform="rotate(-14 38 43)" />
        {/* Warm rosy blush */}
        <ellipse cx="31" cy="60.5" rx="6.2" ry="3.8" fill="#fb7185" opacity="0.58" />
        <ellipse cx="69" cy="60.5" rx="6.2" ry="3.8" fill="#fb7185" opacity="0.58" />

        {/* Expressive eyebrows */}
        <path d="M32 42.5 Q39 39.5 45 43" fill="none" stroke="#6b1138" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M55 43 Q61 39.5 68 42.5" fill="none" stroke="#6b1138" strokeWidth="2.2" strokeLinecap="round" />

        {/* Glossy multi-layered eyes */}
        <circle cx="38.5" cy="50.5" r="5.9" fill="#ffffff" stroke="#3b1224" strokeWidth="1.5" />
        <circle cx="61.5" cy="50.5" r="5.9" fill="#ffffff" stroke="#3b1224" strokeWidth="1.5" />
        <circle cx="39.5" cy="50.8" r="3.4" fill="#0e1726" />
        <circle cx="60.5" cy="50.8" r="3.4" fill="#0e1726" />
        {/* Irises */}
        <circle cx="39.5" cy="51.6" r="2.1" fill={variant === 'red' ? '#dc2626' : variant === 'blue' ? '#0284c7' : '#16a34a'} opacity="0.48" />
        <circle cx="60.5" cy="51.6" r="2.1" fill={variant === 'red' ? '#dc2626' : variant === 'blue' ? '#0284c7' : '#16a34a'} opacity="0.48" />
        {/* Double catchlights */}
        <circle cx="38.1" cy="48.8" r="1.55" fill="#ffffff" />
        <circle cx="59.1" cy="48.8" r="1.55" fill="#ffffff" />
        <circle cx="41.1" cy="52.2" r="0.7" fill="#ffffff" opacity="0.85" />
        <circle cx="62.1" cy="52.2" r="0.7" fill="#ffffff" opacity="0.85" />

        {/* Glossy 3D snout */}
        <ellipse cx="50" cy="64" rx="12.6" ry="8.8" fill={`url(#pigSnout-${s})`} stroke="#881337" strokeWidth="1.9" />
        <ellipse cx="46" cy="59.5" rx="4.5" ry="1.8" fill="#ffffff" opacity="0.55" />
        <ellipse cx="45.4" cy="64.2" rx="2.5" ry="3.5" fill="#4c0d26" />
        <ellipse cx="54.6" cy="64.2" rx="2.5" ry="3.5" fill="#4c0d26" />

        {/* Confident smile */}
        <path d="M40.5 74.5 Q50 80.5 59.5 74.5" fill="none" stroke="#6b1138" strokeWidth="2.3" strokeLinecap="round" />

        {/* Variant-distinct headgear */}
        {variant === 'red' && (
          <g>
            {/* Builder Hard Hat with molded ridge & headlamp */}
            <path d="M21 37 C21 13 79 13 79 37 Z" fill={`url(#hatRed-${s})`} stroke="#450a0a" strokeWidth="2" />
            <path d="M43 14.5 Q50 11 57 14.5 L55 34 L45 34 Z" fill="#fca5a5" opacity="0.45" />
            <path d="M28 31 Q35 20 43 19" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
            <ellipse cx="50" cy="37.5" rx="32" ry="6.4" fill="#991b1b" stroke="#450a0a" strokeWidth="1.8" />
            {/* Center metallic emblem / headlamp */}
            <circle cx="50" cy="27.5" r="4.6" fill="#fef9c3" stroke="#78350f" strokeWidth="1.5" />
            <circle cx="50" cy="27.5" r="2.2" fill="#ffffff" />
          </g>
        )}

        {variant === 'blue' && (
          <g>
            {/* Woven Golden Straw Sun Hat with Sky Ribbon */}
            <ellipse cx="50" cy="37" rx="39" ry="8.5" fill="#d97706" stroke="#451a03" strokeWidth="2" />
            <ellipse cx="50" cy="35.5" rx="36" ry="6.8" fill={`url(#hatStraw-${s})`} />
            <path d="M27 33 C27 12 73 12 73 33 Z" fill={`url(#hatStraw-${s})`} stroke="#78350f" strokeWidth="2" />
            {/* Blue ribbon band */}
            <path d="M27 29 Q50 36 73 29 L73 34 Q50 41 27 34 Z" fill="#0284c7" stroke="#082f49" strokeWidth="1.3" />
            {/* Woven straw sheen lines */}
            <path d="M32 23 Q50 28 68 23" fill="none" stroke="#fef9c3" strokeWidth="1.6" opacity="0.7" />
            <path d="M38 17 Q50 20 62 17" fill="none" stroke="#fef9c3" strokeWidth="1.3" opacity="0.6" />
          </g>
        )}

        {variant === 'green' && (
          <g>
            {/* Emerald Apprentice Cap with Visor Brim */}
            <path d="M22 36 C22 14 78 14 78 36 Z" fill={`url(#hatGreen-${s})`} stroke="#052e16" strokeWidth="2" />
            {/* Side panel seams */}
            <path d="M38 17 Q35 26 35 35" fill="none" stroke="#86efac" strokeWidth="1.4" opacity="0.45" />
            <path d="M62 17 Q65 26 65 35" fill="none" stroke="#86efac" strokeWidth="1.4" opacity="0.45" />
            <path d="M29 29 Q36 19 45 18" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.58" />
            {/* Glossy curved visor */}
            <path d="M22 34 Q50 45 78 34 L73 41 Q50 49 27 41 Z" fill="#15803d" stroke="#052e16" strokeWidth="1.8" />
            <circle cx="50" cy="14" r="3" fill="#bbf7d0" stroke="#052e16" strokeWidth="1.2" />
          </g>
        )}
      </g>

      {/* Curved glass lens specular reflection across top */}
      <path
        d="M21 31 A35 35 0 0 1 73 21"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.52"
      />
      <circle cx="24" cy="24" r="1.6" fill="#ffffff" opacity="0.85" />
    </svg>
  );
}

function RoyalCrest({
  label,
  tileTop,
  tileBot,
  tileBorder,
  topColor,
  midColor,
  botColor,
  strokeDark,
  glowColor,
}: {
  label: string;
  tileTop: string;
  tileBot: string;
  tileBorder: string;
  topColor: string;
  midColor: string;
  botColor: string;
  strokeDark: string;
  glowColor: string;
}) {
  const gId = `rc-${label}`;
  const tId = `rt-${label}`;
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full">
      <defs>
        <linearGradient id={tId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tileTop} />
          <stop offset="100%" stopColor={tileBot} />
        </linearGradient>
        <linearGradient id={gId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="22%" stopColor={topColor} />
          <stop offset="56%" stopColor={midColor} />
          <stop offset="100%" stopColor={botColor} />
        </linearGradient>
      </defs>

      {/* Grounded shadow */}
      <rect x="13" y="16" width="74" height="72" rx="19" fill="rgba(0,0,0,0.42)" />

      {/* Sculpted jewel-beveled casino tile */}
      <rect x="12" y="12" width="76" height="72" rx="19" fill={`url(#${tId})`} stroke={tileBorder} strokeWidth="2.4" />
      <rect x="16" y="16" width="68" height="64" rx="15" fill="none" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.28" />

      {/* Inner jewel radiance */}
      <ellipse cx="50" cy="48" rx="28" ry="22" fill={glowColor} opacity="0.28" />

      {/* Glossy top glass arc */}
      <path d="M22 24 C32 16 68 16 78 24 C68 30 32 30 22 24 Z" fill="#ffffff" opacity="0.26" />

      {/* 3D Extruded shadow layer */}
      <text
        x="50"
        y="66"
        textAnchor="middle"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize={label === '10' ? '48' : '58'}
        fill={strokeDark}
        stroke={strokeDark}
        strokeWidth="8"
        paintOrder="stroke"
        transform="translate(0 3.5)"
      >
        {label}
      </text>

      {/* Metallic rimmed glowing face */}
      <text
        x="50"
        y="66"
        textAnchor="middle"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize={label === '10' ? '48' : '58'}
        fill={`url(#${gId})`}
        stroke={strokeDark}
        strokeWidth="4.5"
        paintOrder="stroke"
      >
        {label}
      </text>

      {/* Tiny diamond glints at corners */}
      <path d="M24 23 L25.5 19.5 L27 23 L30.5 24.5 L27 26 L25.5 29.5 L24 26 L20.5 24.5 Z" fill="#ffffff" opacity="0.72" />
    </svg>
  );
}

/** High-gloss 3D icons rotating inside the Bonus Wheel wedges */
export const WheelPiggyIcon = memo(function WheelPiggyIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className}>
      <defs>
        <radialGradient id="wpigBody" cx="35%" cy="26%" r="68%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="20%" stopColor="#fef08a" />
          <stop offset="56%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#78350f" />
        </radialGradient>
        <radialGradient id="wpigAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="29" fill="url(#wpigAura)" />
      <ellipse cx="30" cy="36" rx="20.5" ry="16.5" fill="url(#wpigBody)" stroke="#451a03" strokeWidth="2.5" />
      <path d="M18 28 Q26 20 37 22" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" opacity="0.78" />
      <path d="M40 21 L45 11 L50 22 Z" fill="#fde047" stroke="#78350f" strokeWidth="1.9" />
      <rect x="23" y="16.5" width="12" height="4.2" rx="2" fill="#451a03" />
      <circle cx="29" cy="12" r="5.5" fill="#fef08a" stroke="#b45309" strokeWidth="1.6" />
      <ellipse cx="50.5" cy="36" rx="6.6" ry="7.6" fill="#fde047" stroke="#78350f" strokeWidth="2" />
      <circle cx="49" cy="34" r="1.4" fill="#78350f" />
      <circle cx="52.4" cy="34" r="1.4" fill="#78350f" />
      <circle cx="40.5" cy="29" r="2.7" fill="#0ea5e9" stroke="#451a03" strokeWidth="1.2" />
      <circle cx="39.8" cy="28.1" r="1" fill="#ffffff" />
      <rect x="17" y="48" width="7.2" height="7.2" rx="2.4" fill="#b45309" stroke="#451a03" strokeWidth="1.9" />
      <rect x="33.5" y="48" width="7.2" height="7.2" rx="2.4" fill="#b45309" stroke="#451a03" strokeWidth="1.9" />
      <text x="29" y="40.5" textAnchor="middle" fontFamily="Outfit, sans-serif" fontWeight="900" fontSize="13.5" fill="#451a03">$</text>
      <path d="M11 21 L12.5 16 L14 21 L19 22.5 L14 24 L12.5 29 L11 24 L6 22.5 Z" fill="#ffffff" opacity="0.92" />
    </svg>
  );
});

export const WheelHouseIcon = memo(function WheelHouseIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className}>
      <defs>
        <linearGradient id="whRoof2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="40%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id="whWall2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fdba74" />
          <stop offset="50%" stopColor="#ea580c" />
          <stop offset="100%" stopColor="#7c2d12" />
        </linearGradient>
        <radialGradient id="whAura" cx="50%" cy="52%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="30" fill="url(#whAura)" />
      {/* Chimney */}
      <rect x="42" y="9" width="8.5" height="14" rx="1.6" fill="#b91c1c" stroke="#fef08a" strokeWidth="1.6" />
      <rect x="40.5" y="7.5" width="11.5" height="3.2" rx="1.2" fill="#fca5a5" stroke="#7f1d1d" strokeWidth="1" />
      {/* Main brick body */}
      <rect x="13" y="29" width="38" height="27" rx="3" fill="url(#whWall2)" stroke="#451a03" strokeWidth="2.2" />
      {/* Subtle brick courses */}
      <path d="M14 38 H50 M14 47 H50" stroke="#7c2d12" strokeWidth="1" opacity="0.5" />
      {/* Glossy tiled gable roof */}
      <path d="M5 31 L32 7 L59 31 Z" fill="url(#whRoof2)" stroke="#fef9c3" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14 27 L32 11 L50 27" fill="none" stroke="#ffffff" strokeWidth="1.5" opacity="0.45" />
      {/* Glowing arched doorway & windows */}
      <path d="M26.5 56 V39 A5.5 5.5 0 0 1 37.5 39 V56 Z" fill="#fef08a" stroke="#451a03" strokeWidth="2" />
      <path d="M28.5 54 V40 A3.5 3.5 0 0 1 35.5 40 V54 Z" fill="#92400e" />
      <circle cx="32" cy="23.5" r="5" fill="#fef9c3" stroke="#78350f" strokeWidth="1.7" />
      <path d="M27.5 23.5 H36.5 M32 19 V28" stroke="#78350f" strokeWidth="1.3" />
      <rect x="17" y="35" width="7.2" height="7.2" rx="1.4" fill="#fef08a" stroke="#78350f" strokeWidth="1.4" />
      <rect x="39.8" y="35" width="7.2" height="7.2" rx="1.4" fill="#fef08a" stroke="#78350f" strokeWidth="1.4" />
    </svg>
  );
});

export const WheelWindmillIcon = memo(function WheelWindmillIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className}>
      <defs>
        <radialGradient id="wwmAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.85" />
          <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wwmBlade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#wwmAura)" />
      {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
        <path
          key={deg}
          d="M32 32 L27.5 7 L36.5 7 Z"
          fill={deg % 72 === 0 ? 'url(#wwmBlade)' : '#cbd5e1'}
          stroke="#0f172a"
          strokeWidth="1.2"
          transform={`rotate(${deg} 32 32)`}
        />
      ))}
      <circle cx="32" cy="32" r="23" fill="none" stroke="#e0f2fe" strokeWidth="2.1" />
      <circle cx="32" cy="32" r="8.6" fill="#ef4444" stroke="#fef08a" strokeWidth="2.3" />
      <circle cx="30" cy="30" r="2.6" fill="#fca5a5" opacity="0.85" />
      <circle cx="32" cy="32" r="2.8" fill="#fef9c3" />
    </svg>
  );
});

export const BrickHouseSymbolArt = memo(function BrickHouseSymbolArt({ symbol }: { symbol: BrickHouseSymbol }): ReactNode {
  switch (symbol) {
    case 'pig_red':
      return (
        <PigPortrait
          variant="red"
          ringDark="#450a0a"
          ringMid="#dc2626"
          ringGlow="#fecaca"
          outerRimTop="#fde68a"
          outerRimMid="#ef4444"
          outerRimBot="#7f1d1d"
          shirtColor="#7f1d1d"
          shirtAccent="#b91c1c"
        />
      );
    case 'pig_blue':
      return (
        <PigPortrait
          variant="blue"
          ringDark="#082f49"
          ringMid="#0284c7"
          ringGlow="#bae6fd"
          outerRimTop="#e0f2fe"
          outerRimMid="#38bdf8"
          outerRimBot="#0369a1"
          shirtColor="#1e3a8a"
          shirtAccent="#2563eb"
        />
      );
    case 'pig_green':
      return (
        <PigPortrait
          variant="green"
          ringDark="#052e16"
          ringMid="#16a34a"
          ringGlow="#bbf7d0"
          outerRimTop="#fef08a"
          outerRimMid="#22c55e"
          outerRimBot="#14532d"
          shirtColor="#14532d"
          shirtAccent="#15803d"
        />
      );

    case 'wild':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <radialGradient id="wolfAura" cx="50%" cy="46%" r="50%">
              <stop offset="0%" stopColor="#e879f9" stopOpacity="0.6" />
              <stop offset="65%" stopColor="#7c3aed" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#4c1d95" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="wolfCrest" cx="50%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#8b5cf6" />
              <stop offset="55%" stopColor="#4c1d95" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </radialGradient>
            <linearGradient id="wolfRim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="30%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#fef9c3" />
            </linearGradient>
            <linearGradient id="wolfFur" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="42%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="wildBanner" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="36%" stopColor="#facc15" />
              <stop offset="76%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>

          <circle cx="50" cy="48" r="48" fill="url(#wolfAura)" />
          {/* Heraldic crest shield */}
          <path
            d="M50 5 L90 23 L84 68 L50 88 L16 68 L10 23 Z"
            fill="url(#wolfCrest)"
            stroke="url(#wolfRim)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path d="M50 11 L83 26 L78 64 L50 81 L22 64 L17 26 Z" fill="none" stroke="#c4b5fd" strokeWidth="1.2" opacity="0.45" />

          {/* Sharp ears */}
          <path d="M23 41 L19 11 L43 29 Z" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M25 36 L23 19 L37 30 Z" fill="#cbd5e1" opacity="0.6" />
          <path d="M77 41 L81 11 L57 29 Z" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M75 36 L77 19 L63 30 Z" fill="#cbd5e1" opacity="0.6" />

          {/* Sculpted fierce wolf head */}
          <path d="M19 46 Q50 19 81 46 L73 70 L50 79 L27 70 Z" fill="url(#wolfFur)" stroke="#0f172a" strokeWidth="2.2" />
          {/* Glowing brow ridge */}
          <path d="M28 42 L46 49 L35 55 Z" fill="#fef08a" stroke="#78350f" strokeWidth="1" />
          <path d="M72 42 L54 49 L65 55 Z" fill="#fef08a" stroke="#78350f" strokeWidth="1" />
          <circle cx="38" cy="49.5" r="2.2" fill="#f97316" />
          <circle cx="62" cy="49.5" r="2.2" fill="#f97316" />
          {/* Snout & fangs */}
          <path d="M37 58 Q50 51 63 58 L58 72 Q50 75 42 72 Z" fill="#f8fafc" stroke="#334155" strokeWidth="1.2" />
          <ellipse cx="50" cy="59.5" rx="6" ry="3.8" fill="#0f172a" />
          <path d="M44 69 L47 64 L50 69 L53 64 L56 69" fill="none" stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />

          {/* Beveled gold WILD nameplate */}
          <rect x="6" y="70" width="88" height="24" rx="7" fill="url(#wildBanner)" stroke="#451a03" strokeWidth="2.4" />
          <rect x="9" y="72.5" width="82" height="5" rx="2.5" fill="#ffffff" opacity="0.42" />
          <circle cx="12.5" cy="82" r="2" fill="#451a03" />
          <circle cx="87.5" cy="82" r="2" fill="#451a03" />
          <text
            x="50"
            y="87.5"
            textAnchor="middle"
            fontFamily="Outfit, sans-serif"
            fontWeight="900"
            fontSize="17"
            letterSpacing="2.2"
            fill="#3b1200"
          >
            WILD
          </text>
        </svg>
      );

    case 'bank':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <radialGradient id="goldAura2" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.82" />
              <stop offset="52%" stopColor="#f59e0b" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="goldPigBody2" cx="34%" cy="24%" r="68%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="18%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="86%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#451a03" />
            </radialGradient>
            <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>

          <circle cx="50" cy="52" r="49" fill="url(#goldAura2)" />
          {/* Little curled golden tail */}
          <path d="M16 54 Q6 50 11 42 Q15 39 16 44" fill="none" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" />

          {/* Legs behind */}
          <rect x="27" y="75" width="12.5" height="12.5" rx="4.5" fill="#92400e" stroke="#451a03" strokeWidth="2" />
          <rect x="52" y="75" width="12.5" height="12.5" rx="4.5" fill="#92400e" stroke="#451a03" strokeWidth="2" />

          {/* 24k solid gold body */}
          <ellipse cx="48" cy="56" rx="32" ry="26" fill="url(#goldPigBody2)" stroke="#451a03" strokeWidth="2.8" />
          {/* Curved bullion specular highlight */}
          <path d="M26 44 Q42 32 58 37" fill="none" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" opacity="0.82" />
          <path d="M30 50 Q38 44 46 45" fill="none" stroke="#fef9c3" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />

          {/* Ear */}
          <path d="M60 32 L69 15 L77 35 Z" fill="#fde047" stroke="#78350f" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M64 31 L69 20 L73 32 Z" fill="#fef9c3" opacity="0.65" />

          {/* Coin slot & hovering gleaming coin */}
          <rect x="33" y="28.5" width="23" height="6.2" rx="3.1" fill="#451a03" />
          <circle cx="44.5" cy="20.5" r="11.5" fill="url(#coinGold)" stroke="#78350f" strokeWidth="2.2" />
          <circle cx="44.5" cy="20.5" r="8.2" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.72" />
          <text x="44.5" y="25" textAnchor="middle" fontFamily="Outfit, sans-serif" fontWeight="900" fontSize="12.5" fill="#78350f">$</text>

          {/* Sculpted snout */}
          <ellipse cx="79.5" cy="56" rx="9.6" ry="11.8" fill="#fde047" stroke="#78350f" strokeWidth="2.4" />
          <ellipse cx="77" cy="49" rx="3.2" ry="1.8" fill="#ffffff" opacity="0.6" />
          <circle cx="77" cy="53.5" r="2.2" fill="#451a03" />
          <circle cx="82.2" cy="53.5" r="2.2" fill="#451a03" />

          {/* Jewel sapphire eye */}
          <circle cx="62.5" cy="46" r="4.8" fill="#0ea5e9" stroke="#451a03" strokeWidth="1.8" />
          <circle cx="63.8" cy="44.4" r="1.8" fill="#ffffff" />

          {/* Embossed belly dollar badge */}
          <circle cx="45" cy="59" r="10.5" fill="#78350f" opacity="0.26" />
          <text x="45" y="65" textAnchor="middle" fontFamily="Outfit, sans-serif" fontWeight="900" fontSize="18" fill="#451a03" opacity="0.62">$</text>

          {/* Four-point lens flare sparkles */}
          <path d="M18 30 L20 22 L22 30 L30 32 L22 34 L20 42 L18 34 L10 32 Z" fill="#ffffff" opacity="0.96" />
          <path d="M78 24 L79.2 19.5 L80.4 24 L85 25.2 L80.4 26.4 L79.2 31 L78 26.4 L73.5 25.2 Z" fill="#fef08a" opacity="0.9" />
        </svg>
      );

    case 'wheel':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <radialGradient id="wmAura2" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
              <stop offset="46%" stopColor="#38bdf8" stopOpacity="0.68" />
              <stop offset="82%" stopColor="#0284c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="wmChrome" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="46%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id="wmRuby" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#fecaca" />
              <stop offset="42%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
          </defs>

          <circle cx="50" cy="50" r="49" fill="url(#wmAura2)" />
          <circle cx="50" cy="50" r="41" fill="none" stroke="#e0f2fe" strokeWidth="2" strokeDasharray="6 4" opacity="0.7" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <path
              key={deg}
              d="M50 50 L43 10 L57 10 Z"
              fill={deg % 60 === 0 ? 'url(#wmChrome)' : '#cbd5e1'}
              stroke="#0f172a"
              strokeWidth="1.6"
              strokeLinejoin="round"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          <circle cx="50" cy="50" r="38.5" fill="none" stroke="#7dd3fc" strokeWidth="3.6" />
          <circle cx="50" cy="50" r="24" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity="0.55" />
          {/* Glossy ruby hub cap */}
          <circle cx="50" cy="50" r="15.5" fill="url(#wmRuby)" stroke="#fef08a" strokeWidth="3.2" />
          <ellipse cx="45.5" cy="44.5" rx="4.6" ry="2.8" fill="#ffffff" opacity="0.72" transform="rotate(-24 45.5 44.5)" />
          <circle cx="50" cy="50" r="5" fill="#fef9c3" stroke="#92400e" strokeWidth="1" />
          <path d="M19 20 L20.8 14 L22.6 20 L28.5 21.8 L22.6 23.6 L20.8 29.5 L19 23.6 L13 21.8 Z" fill="#ffffff" opacity="0.92" />
        </svg>
      );

    case 'trowel':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <radialGradient id="trAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="steelBlade2" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="38%" stopColor="#cbd5e1" />
              <stop offset="76%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="woodHandle" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          {/* Subtle recessed tile badge */}
          <rect x="12" y="12" width="76" height="76" rx="20" fill="#0d261d" stroke="#64748b" strokeWidth="2.2" strokeOpacity="0.65" />
          <circle cx="50" cy="50" r="36" fill="url(#trAura)" />
          {/* Polished steel trowel blade */}
          <path d="M18 72 L60 28 L74 66 Z" fill="url(#steelBlade2)" stroke="#0f172a" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M26 65 L57 34 L63 54 Z" fill="#ffffff" opacity="0.38" />
          <path d="M60 28 L66 47" stroke="#f8fafc" strokeWidth="1.6" opacity="0.7" />
          {/* Chrome ferrule & turned wooden handle */}
          <line x1="64" y1="45" x2="72" y2="36" stroke="#cbd5e1" strokeWidth="7.5" strokeLinecap="round" />
          <line x1="71" y1="37" x2="84" y2="23" stroke="#451a03" strokeWidth="12" strokeLinecap="round" />
          <line x1="71" y1="37" x2="84" y2="23" stroke="url(#woodHandle)" strokeWidth="7.6" strokeLinecap="round" />
          <path d="M22 25 L23.4 20.5 L24.8 25 L29.2 26.4 L24.8 27.8 L23.4 32.2 L22 27.8 L17.6 26.4 Z" fill="#ffffff" opacity="0.78" />
        </svg>
      );

    case 'wheelbarrow':
      return (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="sawBlade2" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="46%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id="sawHandle" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <rect x="12" y="12" width="76" height="76" rx="20" fill="#13231d" stroke="#f59e0b" strokeWidth="2.2" strokeOpacity="0.62" />
          {/* Steel carpenter saw blade */}
          <path d="M25 22 L83 66 L72 80 L21 38 Z" fill="url(#sawBlade2)" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M28 29 L77 67" stroke="#ffffff" strokeWidth="2.2" opacity="0.58" />
          {/* Serrated teeth */}
          <path d="M23 39 L29 43 L27 48 L34 47 L33 53 L40 52 L39 58 L46 57 L45 63 L52 62 L51 68 L58 67 L57 73 L64 72 L63 78 L71 78" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
          {/* Sculpted amber handle */}
          <path d="M12 21 L35 14 L40 37 L17 43 Z" fill="url(#sawHandle)" stroke="#451a03" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="24" cy="28" r="5" fill="#13231d" stroke="#451a03" strokeWidth="1.8" />
          <circle cx="33" cy="21" r="1.7" fill="#fef9c3" />
          <circle cx="35" cy="31" r="1.7" fill="#fef9c3" />
        </svg>
      );

    case 'A':
      return (
        <RoyalCrest
          label="A"
          tileTop="#15803d"
          tileBot="#052e16"
          tileBorder="#86efac"
          topColor="#fef9c3"
          midColor="#4ade80"
          botColor="#15803d"
          strokeDark="#052e16"
          glowColor="#4ade80"
        />
      );
    case 'K':
      return (
        <RoyalCrest
          label="K"
          tileTop="#0284c7"
          tileBot="#082f49"
          tileBorder="#7dd3fc"
          topColor="#e0f2fe"
          midColor="#38bdf8"
          botColor="#0369a1"
          strokeDark="#082f49"
          glowColor="#38bdf8"
        />
      );
    case 'Q':
      return (
        <RoyalCrest
          label="Q"
          tileTop="#d97706"
          tileBot="#451a03"
          tileBorder="#fde68a"
          topColor="#fef9c3"
          midColor="#fbbf24"
          botColor="#b45309"
          strokeDark="#451a03"
          glowColor="#fbbf24"
        />
      );
    case 'J':
      return (
        <RoyalCrest
          label="J"
          tileTop="#7c3aed"
          tileBot="#2e1065"
          tileBorder="#d8b4fe"
          topColor="#f3e8ff"
          midColor="#c084fc"
          botColor="#6d28d9"
          strokeDark="#2e1065"
          glowColor="#c084fc"
        />
      );
    case '10':
      return (
        <RoyalCrest
          label="10"
          tileTop="#0f766e"
          tileBot="#042f2e"
          tileBorder="#5eead4"
          topColor="#ccfbf1"
          midColor="#2dd4bf"
          botColor="#0f766e"
          strokeDark="#042f2e"
          glowColor="#2dd4bf"
        />
      );
  }
});

const HOUSE_ART_URL: Record<1 | 2 | 3, string> = {
  1: '/src/assets/images/bh_house_straw_1798224868546.jpg',
  2: '/src/assets/images/bh_house_wood_1798224871302.jpg',
  3: '/src/assets/images/bh_house_brick_1798224871109.jpg',
};

const WOLF_INHALE_URL = '/src/assets/images/bh_wolf_inhale_1798224867885.jpg';
const WOLF_BLOW_URL = '/src/assets/images/bh_wolf_blow_1798224869877.jpg';

/** Glossy 3D fairytale cottage standing inside locked Free Spins frames (GPU-accelerated texture, zero SVG filter lag) */
export const HouseMiniCottage = memo(function HouseMiniCottage({
  tier,
  className = 'w-full h-full',
}: {
  tier: 1 | 2 | 3;
  className?: string;
}) {
  const glow =
    tier === 1
      ? 'ring-amber-300/70 shadow-[0_0_14px_rgba(251,191,36,0.42)]'
      : tier === 2
        ? 'ring-orange-400/75 shadow-[0_0_16px_rgba(249,115,22,0.48)]'
        : 'ring-rose-400/85 shadow-[0_0_20px_rgba(239,68,68,0.58)]';

  return (
    <div className={`relative overflow-hidden rounded-xl ring-1 ${glow} ${className}`}>
      <img
        src={HOUSE_ART_URL[tier]}
        alt={tier === 1 ? 'Straw House' : tier === 2 ? 'Wood House' : 'Brick House'}
        draggable={false}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover scale-[1.12] select-none pointer-events-none"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, transparent 48%, rgba(0,0,0,0.45) 100%)',
        }}
      />
    </div>
  );
});

/** Photorealistic 3D Big Bad Wolf mascot — puffs cheeks massively on inhale & unleashes roaring gale blast */
export const BigBadWolfActor = memo(function BigBadWolfActor({
  mood = 'idle',
  className = 'w-44 h-44',
}: {
  mood?: 'idle' | 'inhale' | 'blow';
  className?: string;
}) {
  const puffed = mood === 'inhale';
  const blowing = mood === 'blow';

  return (
    <div
      className={`relative select-none pointer-events-none ${className}`}
      style={{ overflow: 'visible' }}
    >
      {/* Dynamic volumetric aura behind wolf */}
      <div
        className="absolute -inset-6 rounded-full transition-opacity duration-300"
        style={{
          background: blowing
            ? 'radial-gradient(circle, rgba(125,211,252,0.62) 0%, rgba(14,165,233,0.22) 48%, transparent 72%)'
            : puffed
              ? 'radial-gradient(circle, rgba(253,224,71,0.56) 0%, rgba(245,158,11,0.2) 50%, transparent 72%)'
              : 'radial-gradient(circle, rgba(168,85,247,0.34) 0%, transparent 70%)',
        }}
      />

      {/* Seamless dark-backed 3D wolf portrait blended with feathered oval mask */}
      <div
        className={`relative w-full h-full overflow-hidden transition-transform duration-300 will-change-transform ${
          puffed ? 'scale-[1.12] -rotate-2' : blowing ? 'scale-[1.08] translate-x-3 rotate-1' : 'scale-100'
        }`}
        style={{
          WebkitMaskImage: 'radial-gradient(ellipse 68% 66% at 50% 50%, #000 58%, transparent 96%)',
          maskImage: 'radial-gradient(ellipse 68% 66% at 50% 50%, #000 58%, transparent 96%)',
        }}
      >
        <img
          src={WOLF_INHALE_URL}
          alt="Big Bad Wolf Inhaling"
          draggable={false}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-150 ${
            blowing ? 'opacity-0' : 'opacity-100'
          } ${puffed ? 'animate-bh-cheek-puff' : ''}`}
          style={{ mixBlendMode: 'screen' }}
        />
        <img
          src={WOLF_BLOW_URL}
          alt="Big Bad Wolf Blowing"
          draggable={false}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-150 ${
            blowing ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ mixBlendMode: 'screen' }}
        />
      </div>

      {/* Glowing pressure-ring pulse while inhaling deeply */}
      {puffed && (
        <span
          className="pointer-events-none absolute inset-3 rounded-full border-2 border-amber-200/80 animate-bh-shockwave"
        />
      )}

      {/* High-velocity glowing wind cone streaming across the reels when blowing */}
      {blowing && (
        <div
          className="pointer-events-none absolute left-[62%] top-[18%] bottom-[18%] w-[260%] origin-left animate-bh-wind-cone"
          style={{
            background:
              'linear-gradient(90deg, rgba(224,242,254,0.88) 0%, rgba(125,211,252,0.5) 28%, rgba(56,189,248,0.16) 65%, transparent 100%)',
            clipPath: 'polygon(0% 42%, 100% 0%, 100% 100%, 0% 58%)',
          }}
        />
      )}
    </div>
  );
});


