import React from 'react';

export type CabinetTheme =
  | 'olympus'
  | 'pharaoh'
  | 'neon'
  | 'dragon'
  | 'sweet'
  | 'crystal'
  | 'wolf'
  | 'pirate'
  | 'aztec'
  | 'cyber'
  | 'spartan';

interface ArtProps {
  theme: CabinetTheme;
  code: string; // 'A'..'F'
  accent: string;
}

/**
 * Luxury metallic & faceted gem SVG emblems for all 11 themed slots.
 * Replaces raw Unicode emojis with crisp vector casino illustrations.
 */
export function SlotSymbolArt({ theme, code, accent }: ArtProps) {
  const uid = `${theme}-${code}`;

  // Tier-aware palette harmonizing with each slot cabinet
  const renderArt = (): React.ReactNode => {
    switch (theme) {
      case 'olympus':
        switch (code) {
          case 'A': // Thunderbolt
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <defs>
                  <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#e0f2fe" />
                    <stop offset="50%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#0284c7" />
                  </linearGradient>
                </defs>
                <polygon points="36,6 14,36 30,36 24,58 50,26 33,26" fill={`url(#${uid}-g)`} stroke="#bae6fd" strokeWidth="1.5" strokeLinejoin="round" />
                <polygon points="35,11 21,33 32,33 28,48 44,29 31,29" fill="rgba(255,255,255,0.28)" />
              </svg>
            );
          case 'B': // Crown
            return <CrownEmblem uid={uid} c1="#fef08a" c2="#eab308" c3="#a16207" gem="#38bdf8" />;
          case 'C': // Sapphire Gem
            return <FacetGem uid={uid} c1="#bae6fd" c2="#3b82f6" c3="#1e3a8a" shape="diamond" />;
          case 'D': // Chalice
            return <ChaliceEmblem uid={uid} c1="#fef08a" c2="#d97706" gem="#10b981" />;
          case 'E': // Amphora / Urn
            return <UrnEmblem uid={uid} c1="#ddd6fe" c2="#7c3aed" c3="#3b0764" />;
          default: // Aegis Shield
            return <ShieldEmblem uid={uid} c1="#c7d2fe" c2="#4f46e5" emblem="V" />;
        }

      case 'pharaoh':
        switch (code) {
          case 'A': // Golden Scarab
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <defs>
                  <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="50%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#78350f" />
                  </linearGradient>
                </defs>
                <path d="M18 30 C8 24, 6 34, 16 40 L22 36 Z" fill="#2dd4bf" opacity="0.85" />
                <path d="M46 30 C56 24, 58 34, 48 40 L42 36 Z" fill="#2dd4bf" opacity="0.85" />
                <ellipse cx="32" cy="34" rx="12" ry="16" fill={`url(#${uid}-g)`} stroke="#fde68a" strokeWidth="1.5" />
                <line x1="32" y1="22" x2="32" y2="49" stroke="#78350f" strokeWidth="1.6" />
                <circle cx="32" cy="14" r="5" fill="#fde047" />
              </svg>
            );
          case 'B': // Pharaoh Mask
            return <CrownEmblem uid={uid} c1="#fef08a" c2="#f59e0b" c3="#78350f" gem="#14b8a6" />;
          case 'C': // Eye of Horus
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path d="M10 30 Q32 14 54 30 Q32 46 10 30 Z" fill="none" stroke="#facc15" strokeWidth="3.2" strokeLinecap="round" />
                <circle cx="32" cy="30" r="8" fill="#14b8a6" stroke="#fef08a" strokeWidth="1.5" />
                <circle cx="32" cy="30" r="3.5" fill="#042f2e" />
                <path d="M32 38 L29 52 L37 54" fill="none" stroke="#facc15" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            );
          case 'D': // Ankh
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <ellipse cx="32" cy="20" rx="8" ry="10" fill="none" stroke="#fbbf24" strokeWidth="4" />
                <line x1="16" y1="33" x2="48" y2="33" stroke="#fbbf24" strokeWidth="4.5" strokeLinecap="round" />
                <line x1="32" y1="30" x2="32" y2="55" stroke="#fbbf24" strokeWidth="4.5" strokeLinecap="round" />
              </svg>
            );
          case 'E':
            return <UrnEmblem uid={uid} c1="#fed7aa" c2="#ea580c" c3="#7c2d12" />;
          default:
            return <PyramidEmblem uid={uid} />;
        }

      case 'neon':
        switch (code) {
          case 'A': // Triple 7
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <defs>
                  <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fdf2f8" />
                    <stop offset="50%" stopColor="#f43f5e" />
                    <stop offset="100%" stopColor="#9f1239" />
                  </linearGradient>
                </defs>
                <text x="16" y="45" fontSize="28" fontWeight="900" fill={`url(#${uid}-g)`} stroke="#fda4af" strokeWidth="1" transform="rotate(-8 16 32)">7</text>
                <text x="26" y="47" fontSize="34" fontWeight="900" fill={`url(#${uid}-g)`} stroke="#fff" strokeWidth="1.2">7</text>
                <text x="39" y="45" fontSize="28" fontWeight="900" fill={`url(#${uid}-g)`} stroke="#fda4af" strokeWidth="1" transform="rotate(8 46 32)">7</text>
              </svg>
            );
          case 'B': // Golden Bell
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <defs>
                  <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="55%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#92400e" />
                  </linearGradient>
                </defs>
                <path d="M32 10 C22 10 18 20 17 34 L12 44 L52 44 L47 34 C46 20 42 10 32 10 Z" fill={`url(#${uid}-g)`} stroke="#fef08a" strokeWidth="1.5" />
                <circle cx="32" cy="48" r="5" fill="#fde047" />
              </svg>
            );
          case 'C': // Cherries
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path d="M22 38 Q26 20 38 12 M42 40 Q38 22 38 12" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
                <ellipse cx="43" cy="14" rx="7" ry="3.5" fill="#10b981" transform="rotate(-20 43 14)" />
                <circle cx="21" cy="43" r="9.5" fill="#ef4444" stroke="#fca5a5" strokeWidth="1.2" />
                <circle cx="42" cy="45" r="9.5" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.2" />
                <circle cx="18" cy="40" r="2.5" fill="rgba(255,255,255,0.65)" />
                <circle cx="39" cy="42" r="2.5" fill="rgba(255,255,255,0.65)" />
              </svg>
            );
          case 'D': // Star Emblem
            return <StarEmblem uid={uid} c1="#a7f3d0" c2="#10b981" />;
          case 'E': // Gold BAR
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <rect x="8" y="21" width="48" height="22" rx="6" fill="#0f172a" stroke="#facc15" strokeWidth="2.4" />
                <text x="32" y="37" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fde047" letterSpacing="1.5">BAR</text>
              </svg>
            );
          default: // Diamond Cut
            return <FacetGem uid={uid} c1="#f5d0fe" c2="#d946ef" c3="#701a75" shape="hex" />;
        }

      case 'dragon':
        switch (code) {
          case 'A': // Golden Dragon Emblem
            return <CrestEmblem uid={uid} c1="#fef08a" c2="#ef4444" c3="#7f1d1d" label="D" />;
          case 'B': // Crimson Lantern
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <line x1="32" y1="7" x2="32" y2="15" stroke="#fbbf24" strokeWidth="2.5" />
                <rect x="23" y="13" width="18" height="5" rx="2" fill="#f59e0b" />
                <ellipse cx="32" cy="33" rx="15" ry="16" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.5" />
                <ellipse cx="32" cy="33" rx="8" ry="16" fill="none" stroke="#f59e0b" strokeWidth="1.2" opacity="0.7" />
                <rect x="23" y="48" width="18" height="4" rx="2" fill="#f59e0b" />
                <line x1="32" y1="52" x2="32" y2="59" stroke="#fbbf24" strokeWidth="2.2" />
              </svg>
            );
          case 'C': // Imperial Gold Coin
            return <CoinEmblem uid={uid} />;
          case 'D': // Jade Fan
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path d="M32 48 L10 24 A28 28 0 0 1 54 24 Z" fill="#10b981" stroke="#a7f3d0" strokeWidth="1.5" />
                <line x1="32" y1="48" x2="21" y2="18" stroke="#064e3b" strokeWidth="1.5" />
                <line x1="32" y1="48" x2="32" y2="15" stroke="#064e3b" strokeWidth="1.5" />
                <line x1="32" y1="48" x2="43" y2="18" stroke="#064e3b" strokeWidth="1.5" />
              </svg>
            );
          case 'E': // Lotus Jewel
            return <FacetGem uid={uid} c1="#fbcfe8" c2="#e879f9" c3="#86198f" shape="diamond" />;
          default: // Fireball Orb
            return <OrbEmblem uid={uid} c1="#fed7aa" c2="#f97316" c3="#9a3412" />;
        }

      case 'sweet':
        switch (code) {
          case 'A': // Multiplier Candy Bomb
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path d="M38 16 Q44 8 51 11" fill="none" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="52" cy="11" r="3" fill="#fef08a" />
                <circle cx="30" cy="36" r="18" fill="#ec4899" stroke="#fbcfe8" strokeWidth="1.8" />
                <path d="M20 26 A12 12 0 0 1 36 22" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" strokeLinecap="round" />
                <text x="30" y="42" textAnchor="middle" fontSize="14" fontWeight="900" fill="#fff">×25</text>
              </svg>
            );
          case 'B':
            return <FacetGem uid={uid} c1="#f5d0fe" c2="#d946ef" c3="#701a75" shape="hex" />;
          case 'C':
            return <FacetGem uid={uid} c1="#e9d5ff" c2="#9333ea" c3="#3b0764" shape="diamond" />;
          case 'D':
            return <FacetGem uid={uid} c1="#fecdd3" c2="#f43f5e" c3="#881337" shape="heart" />;
          case 'E':
            return <StarEmblem uid={uid} c1="#fef08a" c2="#f59e0b" />;
          default:
            return <OrbEmblem uid={uid} c1="#bae6fd" c2="#38bdf8" c3="#0369a1" />;
        }

      case 'crystal':
        switch (code) {
          case 'A':
            return <FacetGem uid={uid} c1="#ffffff" c2="#7dd3fc" c3="#0369a1" shape="diamond" />;
          case 'B':
            return <FacetGem uid={uid} c1="#bfdbfe" c2="#2563eb" c3="#1e3a8a" shape="hex" />;
          case 'C':
            return <FacetGem uid={uid} c1="#e9d5ff" c2="#a855f7" c3="#581c87" shape="diamond" />;
          case 'D':
            return <FacetGem uid={uid} c1="#a7f3d0" c2="#10b981" c3="#064e3b" shape="hex" />;
          case 'E':
            return <FacetGem uid={uid} c1="#fecaca" c2="#ef4444" c3="#7f1d1d" shape="diamond" />;
          default:
            return <FacetGem uid={uid} c1="#fef08a" c2="#eab308" c3="#713f12" shape="hex" />;
        }

      case 'wolf':
        switch (code) {
          case 'A':
            return <CrestEmblem uid={uid} c1="#a7f3d0" c2="#10b981" c3="#064e3b" label="W" />;
          case 'B': // Lunar Eclipse Moon
            return <OrbEmblem uid={uid} c1="#f8fafc" c2="#94a3b8" c3="#334155" />;
          case 'C':
            return <StarEmblem uid={uid} c1="#99f6e4" c2="#14b8a6" />;
          case 'D':
            return <FacetGem uid={uid} c1="#bae6fd" c2="#0ea5e9" c3="#0c4a6e" shape="diamond" />;
          case 'E':
            return <ShieldEmblem uid={uid} c1="#c7d2fe" c2="#6366f1" emblem="A" />;
          default:
            return <PyramidEmblem uid={uid} teal />;
        }

      case 'pirate':
        switch (code) {
          case 'A': // Kraken Trident
            return (
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <line x1="32" y1="10" x2="32" y2="55" stroke="#2dd4bf" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M18 16 L18 28 Q18 35 32 35 Q46 35 46 28 L46 16" fill="none" stroke="#2dd4bf" strokeWidth="3.2" strokeLinecap="round" />
                <polygon points="32,6 27,15 37,15" fill="#99f6e4" />
              </svg>
            );
          case 'B':
            return <CoinEmblem uid={uid} />;
          case 'C':
            return <ShieldEmblem uid={uid} c1="#e2e8f0" c2="#475569" emblem="X" />;
          case 'D':
            return <OrbEmblem uid={uid} c1="#bae6fd" c2="#0284c7" c3="#0f172a" />;
          case 'E':
            return <StarEmblem uid={uid} c1="#fef08a" c2="#f59e0b" />;
          default:
            return <ChaliceEmblem uid={uid} c1="#99f6e4" c2="#0d9488" gem="#fde047" />;
        }

      case 'aztec':
        switch (code) {
          case 'A': // Sun Medallion
            return <StarEmblem uid={uid} c1="#fef08a" c2="#f59e0b" />;
          case 'B':
            return <CrownEmblem uid={uid} c1="#a7f3d0" c2="#10b981" c3="#064e3b" gem="#fde047" />;
          case 'C':
            return <FacetGem uid={uid} c1="#99f6e4" c2="#14b8a6" c3="#134e4a" shape="hex" />;
          case 'D':
            return <CoinEmblem uid={uid} />;
          case 'E':
            return <UrnEmblem uid={uid} c1="#fed7aa" c2="#ea580c" c3="#7c2d12" />;
          default:
            return <PyramidEmblem uid={uid} />;
        }

      case 'cyber':
        switch (code) {
          case 'A':
            return <CrestEmblem uid={uid} c1="#a5f3fc" c2="#06b6d4" c3="#701a75" label="AI" />;
          case 'B':
            return <FacetGem uid={uid} c1="#f5d0fe" c2="#e879f9" c3="#4a044e" shape="hex" />;
          case 'C':
            return <ShieldEmblem uid={uid} c1="#ddd6fe" c2="#8b5cf6" emblem="Q" />;
          case 'D':
            return <StarEmblem uid={uid} c1="#bfdbfe" c2="#3b82f6" />;
          case 'E':
            return <FacetGem uid={uid} c1="#fecdd3" c2="#f43f5e" c3="#881337" shape="diamond" />;
          default:
            return <OrbEmblem uid={uid} c1="#99f6e4" c2="#14b8a6" c3="#0f172a" />;
        }

      case 'spartan':
      default:
        switch (code) {
          case 'A': // Spartan Crest
            return <CrownEmblem uid={uid} c1="#fef08a" c2="#f97316" c3="#7c2d12" gem="#ef4444" />;
          case 'B':
            return <ShieldEmblem uid={uid} c1="#fed7aa" c2="#ea580c" emblem="Λ" />;
          case 'C':
            return <CrestEmblem uid={uid} c1="#fecaca" c2="#dc2626" c3="#7f1d1d" label="XII" />;
          case 'D':
            return <UrnEmblem uid={uid} c1="#fef08a" c2="#ca8a04" c3="#713f12" />;
          case 'E':
            return <ChaliceEmblem uid={uid} c1="#e2e8f0" c2="#64748b" gem="#fb923c" />;
          default:
            return <CoinEmblem uid={uid} />;
        }
    }
  };

  return (
    <div className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]">
      {renderArt() ?? (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="32" r="20" fill={accent} />
        </svg>
      )}
    </div>
  );
}

function FacetGem({
  uid,
  c1,
  c2,
  c3,
  shape,
}: {
  uid: string;
  c1: string;
  c2: string;
  c3: string;
  shape: 'diamond' | 'hex' | 'heart';
}) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="50%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </linearGradient>
      </defs>
      {shape === 'diamond' && (
        <>
          <polygon points="18,14 46,14 56,28 32,54 8,28" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="18,14 32,28 46,14" fill="rgba(255,255,255,0.3)" />
          <polygon points="20,28 44,28 32,54" fill="rgba(255,255,255,0.14)" />
        </>
      )}
      {shape === 'hex' && (
        <>
          <polygon points="32,8 52,20 52,44 32,56 12,44 12,20" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="32,16 44,24 44,40 32,48 20,40 20,24" fill="rgba(255,255,255,0.22)" />
        </>
      )}
      {shape === 'heart' && (
        <path
          d="M32 52 C16 40 10 30 10 22 A11 11 0 0 1 32 19 A11 11 0 0 1 54 22 C54 30 48 40 32 52 Z"
          fill={`url(#${uid}-g)`}
          stroke={c1}
          strokeWidth="1.4"
        />
      )}
    </svg>
  );
}

function CrownEmblem({
  uid,
  c1,
  c2,
  c3,
  gem,
}: {
  uid: string;
  c1: string;
  c2: string;
  c3: string;
  gem: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="55%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </linearGradient>
      </defs>
      <path d="M10 46 L14 20 L25 32 L32 14 L39 32 L50 20 L54 46 Z" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="11" y="46" width="42" height="6" rx="2.5" fill={c2} stroke={c1} strokeWidth="1.2" />
      <circle cx="32" cy="36" r="4" fill={gem} />
    </svg>
  );
}

function ChaliceEmblem({ uid, c1, c2, gem }: { uid: string; c1: string; c2: string; gem: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      <path d="M18 14 L46 14 L42 32 Q32 42 22 32 Z" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.4" />
      <rect x="29" y="36" width="6" height="12" fill={c2} />
      <rect x="20" y="48" width="24" height="5" rx="2.5" fill={c1} />
      <circle cx="32" cy="24" r="4" fill={gem} />
    </svg>
  );
}

function UrnEmblem({ uid, c1, c2, c3 }: { uid: string; c1: string; c2: string; c3: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="55%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </linearGradient>
      </defs>
      <rect x="24" y="10" width="16" height="5" rx="2" fill={c1} />
      <path d="M26 15 C14 23 14 42 23 50 L41 50 C50 42 50 23 38 15 Z" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.4" />
      <rect x="20" y="50" width="24" height="5" rx="2" fill={c2} />
    </svg>
  );
}

function ShieldEmblem({ uid, c1, c2, emblem }: { uid: string; c1: string; c2: string; emblem: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      <path d="M32 8 L52 16 L49 36 C47 46 39 52 32 56 C25 52 17 46 15 36 L12 16 Z" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.6" />
      <text x="32" y="38" textAnchor="middle" fontSize="20" fontWeight="900" fill="#0f172a">
        {emblem}
      </text>
    </svg>
  );
}

function StarEmblem({ uid, c1, c2 }: { uid: string; c1: string; c2: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      <polygon
        points="32,8 39,23 55,25 43,36 46,53 32,45 18,53 21,36 9,25 25,23"
        fill={`url(#${uid}-g)`}
        stroke={c1}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CoinEmblem({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="21" fill={`url(#${uid}-g)`} stroke="#fef08a" strokeWidth="2" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#78350f" strokeWidth="1.5" opacity="0.55" />
      <rect x="26" y="26" width="12" height="12" rx="1.5" fill="#78350f" opacity="0.7" />
    </svg>
  );
}

function OrbEmblem({ uid, c1, c2, c3 }: { uid: string; c1: string; c2: string; c3: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <radialGradient id={`${uid}-g`} cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="55%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="20" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="1.4" />
      <ellipse cx="25" cy="23" rx="6" ry="3.5" fill="rgba(255,255,255,0.45)" transform="rotate(-25 25 23)" />
    </svg>
  );
}

function CrestEmblem({ uid, c1, c2, c3, label }: { uid: string; c1: string; c2: string; c3: string; label: string }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="50%" stopColor={c2} />
          <stop offset="100%" stopColor={c3} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="22" fill={`url(#${uid}-g)`} stroke={c1} strokeWidth="2" />
      <circle cx="32" cy="32" r="16" fill="rgba(10,14,22,0.55)" stroke={c1} strokeWidth="1" />
      <text x="32" y="39" textAnchor="middle" fontSize="18" fontWeight="900" fill={c1}>
        {label}
      </text>
    </svg>
  );
}

function PyramidEmblem({ uid, teal }: { uid: string; teal?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={teal ? '#a7f3d0' : '#fef08a'} />
          <stop offset="100%" stopColor={teal ? '#065f46' : '#92400e'} />
        </linearGradient>
      </defs>
      <polygon points="32,10 54,50 10,50" fill={`url(#${uid}-g)`} stroke={teal ? '#6ee7b7' : '#fde68a'} strokeWidth="1.5" strokeLinejoin="round" />
      <line x1="32" y1="10" x2="32" y2="50" stroke="rgba(0,0,0,0.3)" strokeWidth="1.5" />
    </svg>
  );
}
