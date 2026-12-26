import type { GameKey } from '../../types';

export function NewGameArtwork({ gameKey }: { gameKey: GameKey }) {
  switch (gameKey as string) {
    case 'chicken':
      return (
        <div className="absolute inset-0 bg-gradient-to-b from-[#090d14] via-[#111827] to-[#04070c] flex items-center justify-center overflow-hidden">
          {/* Vanishing perspective highway */}
          <svg viewBox="0 0 200 150" className="absolute inset-0 w-full h-full opacity-90" preserveAspectRatio="none">
            <defs>
              <linearGradient id="roadGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#090d16" />
              </linearGradient>
              <linearGradient id="headlightGlow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(251,191,36,0.35)" />
                <stop offset="100%" stopColor="transparent" />
              </linearGradient>
            </defs>
            {/* Road surface */}
            <polygon points="70,20 130,20 190,150 10,150" fill="url(#roadGrad)" />
            {/* Center dashed line */}
            <line x1="100" y1="20" x2="100" y2="150" stroke="#facc15" strokeWidth="3" strokeDasharray="10 8" />
            {/* Edge glow lines */}
            <line x1="70" y1="20" x2="10" y2="150" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.4" />
            <line x1="130" y1="20" x2="190" y2="150" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.4" />
            {/* Oncoming headlight beams */}
            <polygon points="140,40 180,150 130,150" fill="url(#headlightGlow)" />
          </svg>
          {/* Dynamic Badass Chicken Silhouette with Sunglasses */}
          <div className="relative z-10 flex flex-col items-center drop-shadow-[0_10px_25px_rgba(245,158,11,0.6)]">
            <svg viewBox="0 0 100 100" className="w-24 h-24">
              <defs>
                <linearGradient id="chickenBody" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="40%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id="combGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" />
                  <stop offset="100%" stopColor="#991b1b" />
                </linearGradient>
              </defs>
              {/* Red Comb */}
              <path d="M42,20 C42,10 50,12 52,18 C56,12 64,14 62,22 C68,18 74,22 68,28 Z" fill="url(#combGrad)" />
              {/* Chicken Body */}
              <ellipse cx="50" cy="52" rx="26" ry="22" fill="url(#chickenBody)" />
              {/* Wing */}
              <path d="M40,50 Q28,52 34,66 Q48,68 50,58 Z" fill="#d97706" />
              {/* Aviator Sunglasses */}
              <rect x="42" y="36" width="15" height="10" rx="3" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" />
              <rect x="59" y="36" width="15" height="10" rx="3" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" />
              <line x1="57" y1="40" x2="59" y2="40" stroke="#fbbf24" strokeWidth="2" />
              {/* Specular glass glint on sunglasses */}
              <line x1="45" y1="38" x2="52" y2="44" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="62" y1="38" x2="69" y2="44" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
              {/* Sharp Golden Beak */}
              <polygon points="68,44 82,49 68,54" fill="#f97316" stroke="#c2410c" strokeWidth="1" />
              {/* Running Legs */}
              <line x1="44" y1="72" x2="38" y2="86" stroke="#f97316" strokeWidth="3" strokeLinecap="round" />
              <line x1="38" y1="86" x2="30" y2="88" stroke="#f97316" strokeWidth="3" strokeLinecap="round" />
              <line x1="56" y1="72" x2="66" y2="84" stroke="#f97316" strokeWidth="3" strokeLinecap="round" />
              <line x1="66" y1="84" x2="74" y2="85" stroke="#f97316" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      );

    case 'pump':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#3d1445_0%,#110515_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="balloonGlow" cx="40%" cy="35%" r="60%">
                <stop offset="0%" stopColor="#f472b6" />
                <stop offset="45%" stopColor="#ec4899" />
                <stop offset="85%" stopColor="#be185d" />
                <stop offset="100%" stopColor="#700938" />
              </radialGradient>
              <linearGradient id="gaugeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#475569" />
              </linearGradient>
            </defs>
            {/* High-pressure compressor piping */}
            <rect x="20" y="80" width="120" height="14" rx="4" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
            <circle cx="45" cy="87" r="16" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
            {/* Pressure gauge needle */}
            <line x1="45" y1="87" x2="53" y2="76" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="45" cy="87" r="3" fill="#fbbf24" />
            {/* Giant Glossy Pressure Balloon */}
            <g className="filter drop-shadow-[0_0_24px_rgba(244,63,94,0.7)]">
              <ellipse cx="95" cy="50" rx="36" ry="42" fill="url(#balloonGlow)" />
              {/* Highlight curve */}
              <path d="M80,26 Q95,20 108,26" stroke="rgba(255,255,255,0.7)" strokeWidth="4" strokeLinecap="round" fill="none" />
              <circle cx="78" cy="34" r="3" fill="#ffffff" opacity="0.8" />
              {/* Tie knot */}
              <polygon points="91,92 99,92 95,85" fill="#be185d" />
            </g>
          </svg>
        </div>
      );

    case 'cases':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#1e293b_0%,#090d14_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="vaultDoor" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="goldBar" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#92400e" />
              </linearGradient>
            </defs>
            {/* Volumetric Gold Rays Erupting from Inside Vault */}
            <polygon points="80,60 20,-10 140,-10" fill="rgba(251,191,36,0.18)" />
            {/* Heavy Circular Vault Door */}
            <circle cx="80" cy="60" r="46" fill="url(#vaultDoor)" stroke="#facc15" strokeWidth="3" />
            <circle cx="80" cy="60" r="38" fill="#0f172a" stroke="#475569" strokeWidth="2" strokeDasharray="6 4" />
            {/* Vault Locking Wheel */}
            <circle cx="80" cy="60" r="16" fill="#1e293b" stroke="#facc15" strokeWidth="2.5" />
            {/* Spokes */}
            <line x1="80" y1="38" x2="80" y2="82" stroke="#facc15" strokeWidth="3" strokeLinecap="round" />
            <line x1="58" y1="60" x2="102" y2="60" stroke="#facc15" strokeWidth="3" strokeLinecap="round" />
            <line x1="64" y1="44" x2="96" y2="76" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="64" y1="76" x2="96" y2="44" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="80" cy="60" r="6" fill="#f59e0b" />
            {/* Gold Bullion Bars Spilling at the bottom */}
            <polygon points="55,88 85,88 95,98 65,98" fill="url(#goldBar)" stroke="#fde047" strokeWidth="1" />
            <polygon points="75,82 105,82 115,92 85,92" fill="url(#goldBar)" stroke="#fde047" strokeWidth="1" />
          </svg>
        </div>
      );

    case 'bars':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#3d2806_0%,#0c0802_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="barTop" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef9c3" />
                <stop offset="100%" stopColor="#facc15" />
              </linearGradient>
              <linearGradient id="barSide" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#eab308" />
                <stop offset="100%" stopColor="#854d0e" />
              </linearGradient>
            </defs>
            {/* Light aura */}
            <circle cx="80" cy="60" r="50" fill="rgba(251,191,36,0.15)" />
            {/* 3D Stack of Stamped Gold Bars */}
            {/* Bottom Row */}
            <g transform="translate(30, 60)">
              <polygon points="10,0 45,0 40,14 5,14" fill="url(#barTop)" stroke="#fde047" strokeWidth="0.8" />
              <polygon points="5,14 40,14 36,26 1,26" fill="url(#barSide)" stroke="#ca8a04" strokeWidth="0.8" />
            </g>
            <g transform="translate(75, 60)">
              <polygon points="10,0 45,0 40,14 5,14" fill="url(#barTop)" stroke="#fde047" strokeWidth="0.8" />
              <polygon points="5,14 40,14 36,26 1,26" fill="url(#barSide)" stroke="#ca8a04" strokeWidth="0.8" />
            </g>
            {/* Top Bar */}
            <g transform="translate(52, 40)">
              <polygon points="10,0 45,0 40,14 5,14" fill="url(#barTop)" stroke="#fde047" strokeWidth="0.8" />
              <polygon points="5,14 40,14 36,26 1,26" fill="url(#barSide)" stroke="#ca8a04" strokeWidth="0.8" />
            </g>
            {/* Specular Sparkle */}
            <polygon points="85,38 88,34 91,38 95,41 91,44 88,48 85,44 81,41" fill="#ffffff" />
          </svg>
        </div>
      );

    case 'diamonds':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e1b4b_0%,#060814_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="gemCyan" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#67e8f9" /><stop offset="100%" stopColor="#0891b2" /></linearGradient>
              <linearGradient id="gemEmerald" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#6ee7b7" /><stop offset="100%" stopColor="#059669" /></linearGradient>
              <linearGradient id="gemRuby" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fca5a5" /><stop offset="100%" stopColor="#dc2626" /></linearGradient>
              <linearGradient id="gemAmber" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fde047" /><stop offset="100%" stopColor="#d97706" /></linearGradient>
              <linearGradient id="gemPurple" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#d8b4fe" /><stop offset="100%" stopColor="#7e22ce" /></linearGradient>
            </defs>
            {/* 5 Floating Faceted Gemstones */}
            <g transform="translate(25, 45)">
              <polygon points="12,0 24,10 12,24 0,10" fill="url(#gemCyan)" stroke="#ffffff" strokeWidth="1" />
            </g>
            <g transform="translate(48, 25)">
              <polygon points="14,0 28,12 14,28 0,12" fill="url(#gemEmerald)" stroke="#ffffff" strokeWidth="1" />
            </g>
            <g transform="translate(72, 40) scale(1.35)">
              <polygon points="14,0 28,12 14,28 0,12" fill="url(#gemRuby)" stroke="#ffffff" strokeWidth="1.2" className="drop-shadow-[0_0_12px_rgba(239,68,68,0.9)]" />
            </g>
            <g transform="translate(108, 25)">
              <polygon points="14,0 28,12 14,28 0,12" fill="url(#gemAmber)" stroke="#ffffff" strokeWidth="1" />
            </g>
            <g transform="translate(122, 50)">
              <polygon points="12,0 24,10 12,24 0,10" fill="url(#gemPurple)" stroke="#ffffff" strokeWidth="1" />
            </g>
          </svg>
        </div>
      );

    case 'slide':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#042f2e_0%,#021213_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="none">
            {/* Accelerating Perspective Rails */}
            <line x1="80" y1="30" x2="0" y2="120" stroke="#10b981" strokeWidth="2.5" />
            <line x1="80" y1="30" x2="160" y2="120" stroke="#10b981" strokeWidth="2.5" />
            {/* Speed Grid Bars */}
            {[45, 62, 82, 105].map((y, i) => (
              <line key={y} x1={80 - i * 18} y1={y} x2={80 + i * 18} y2={y} stroke="#34d399" strokeWidth={1 + i * 0.5} strokeOpacity={0.6 + i * 0.1} />
            ))}
            {/* Central High-Tech Reticle Target */}
            <circle cx="80" cy="65" r="22" fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="8 4" className="drop-shadow-[0_0_14px_rgba(52,211,153,0.9)]" />
            <circle cx="80" cy="65" r="8" fill="#10b981" />
            <line x1="80" y1="38" x2="80" y2="92" stroke="#6ee7b7" strokeWidth="1.5" />
            <line x1="53" y1="65" x2="107" y2="65" stroke="#6ee7b7" strokeWidth="1.5" />
          </svg>
        </div>
      );

    case 'rocketladder':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_25%,#311042_0%,#06020c_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="none">
            {/* Celestial stars */}
            <circle cx="30" cy="20" r="1.5" fill="#ffffff" opacity="0.8" />
            <circle cx="130" cy="15" r="1.5" fill="#38bdf8" opacity="0.9" />
            <circle cx="140" cy="45" r="1" fill="#f43f5e" opacity="0.7" />
            {/* Space Elevator Plasma Rails */}
            <line x1="60" y1="0" x2="60" y2="120" stroke="#a855f7" strokeWidth="2.5" />
            <line x1="100" y1="0" x2="100" y2="120" stroke="#a855f7" strokeWidth="2.5" />
            {/* Ascending Plasma Rungs */}
            {[20, 42, 64, 86, 108].map((y, i) => (
              <g key={y}>
                <line x1="60" y1={y} x2="100" y2={y} stroke={i === 0 ? '#38bdf8' : '#e879f9'} strokeWidth={i === 0 ? 3.5 : 2} />
                <circle cx="60" cy={y} r={i === 0 ? 3.5 : 2.5} fill="#ffffff" />
                <circle cx="100" cy={y} r={i === 0 ? 3.5 : 2.5} fill="#ffffff" />
              </g>
            ))}
            {/* Rising Sci-Fi Capsule */}
            <polygon points="80,10 70,25 90,25" fill="#38bdf8" className="drop-shadow-[0_0_15px_rgba(56,189,248,1)]" />
          </svg>
        </div>
      );

    case 'goldmine':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#451a03_0%,#0e0501_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Rocky Cavern Outline */}
            <polygon points="0,0 160,0 160,120 0,120" fill="#1c0e05" />
            <polygon points="20,10 60,35 40,80 10,100" fill="#291307" />
            <polygon points="110,15 150,40 140,90 120,110" fill="#291307" />
            {/* Glowing Golden Ore Vein */}
            <path d="M40,75 Q80,55 120,70 Q140,85 150,110 L30,110 Z" fill="#b45309" stroke="#facc15" strokeWidth="2" />
            <circle cx="65" cy="72" r="5" fill="#fde047" />
            <circle cx="85" cy="65" r="7" fill="#fbbf24" className="drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
            <circle cx="110" cy="74" r="6" fill="#fde047" />
            {/* Steel Miner Pickaxe Striking */}
            <g transform="translate(68, 25) rotate(-25)">
              <line x1="0" y1="45" x2="35" y2="0" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
              <path d="M22,-8 Q35,5 48,-5" stroke="#94a3b8" strokeWidth="5" strokeLinecap="round" fill="none" />
              {/* Impact Spark */}
              <circle cx="48" cy="-5" r="3" fill="#ffffff" className="drop-shadow-[0_0_10px_rgba(255,255,255,1)]" />
            </g>
          </svg>
        </div>
      );

    case 'numberguess':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#0c4a6e_0%,#031726_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Cybernetic Vault Lock Concentric Rings */}
            <circle cx="80" cy="60" r="44" fill="#082f49" stroke="#0284c7" strokeWidth="2" />
            <circle cx="80" cy="60" r="36" fill="#031f33" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="12 6" className="drop-shadow-[0_0_12px_rgba(56,189,248,0.7)]" />
            <circle cx="80" cy="60" r="24" fill="#0c4a6e" stroke="#7dd3fc" strokeWidth="1.5" />
            <circle cx="80" cy="60" r="10" fill="#38bdf8" />
            {/* Biometric Laser Scanner Sweep */}
            <line x1="80" y1="60" x2="114" y2="38" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
            {/* Security Nodes */}
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <circle
                key={deg}
                cx={80 + 36 * Math.cos((deg * Math.PI) / 180)}
                cy={60 + 36 * Math.sin((deg * Math.PI) / 180)}
                r="3"
                fill="#facc15"
              />
            ))}
          </svg>
        </div>
      );

    case 'balloonpop':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#1e1b4b_0%,#080a1c_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="bal1" cx="35%" cy="30%"><stop offset="0%" stopColor="#f43f5e" /><stop offset="100%" stopColor="#881337" /></radialGradient>
              <radialGradient id="bal2" cx="35%" cy="30%"><stop offset="0%" stopColor="#38bdf8" /><stop offset="100%" stopColor="#0369a1" /></radialGradient>
              <radialGradient id="bal3" cx="35%" cy="30%"><stop offset="0%" stopColor="#facc15" /><stop offset="100%" stopColor="#b45309" /></radialGradient>
            </defs>
            {/* Drifting Balloons */}
            <g transform="translate(35, 30)">
              <ellipse cx="16" cy="20" rx="16" ry="20" fill="url(#bal1)" />
              <line x1="16" y1="40" x2="16" y2="58" stroke="#cbd5e1" strokeWidth="1" />
            </g>
            <g transform="translate(95, 20)">
              <ellipse cx="18" cy="22" rx="18" ry="23" fill="url(#bal2)" />
              <line x1="18" y1="45" x2="18" y2="65" stroke="#cbd5e1" strokeWidth="1" />
            </g>
            <g transform="translate(62, 40)">
              <ellipse cx="20" cy="25" rx="20" ry="26" fill="url(#bal3)" className="drop-shadow-[0_0_16px_rgba(251,191,36,0.8)]" />
              <line x1="20" y1="51" x2="20" y2="72" stroke="#cbd5e1" strokeWidth="1" />
            </g>
            {/* Sniper Crosshair Zeroed In */}
            <circle cx="82" cy="65" r="18" fill="none" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 2" />
            <line x1="82" y1="42" x2="82" y2="88" stroke="#ef4444" strokeWidth="1.5" />
            <line x1="59" y1="65" x2="105" y2="65" stroke="#ef4444" strokeWidth="1.5" />
            <circle cx="82" cy="65" r="2.5" fill="#ef4444" />
          </svg>
        </div>
      );

    case 'darts':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#450a0a_0%,#0f0202_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Dartboard Outer Edge */}
            <circle cx="80" cy="60" r="46" fill="#111827" stroke="#dc2626" strokeWidth="3" />
            <circle cx="80" cy="60" r="38" fill="none" stroke="#16a34a" strokeWidth="3" strokeDasharray="6 4" />
            <circle cx="80" cy="60" r="22" fill="#1f2937" stroke="#dc2626" strokeWidth="2.5" />
            {/* Bullseye */}
            <circle cx="80" cy="60" r="10" fill="#16a34a" stroke="#ffffff" strokeWidth="1" />
            <circle cx="80" cy="60" r="4" fill="#dc2626" className="drop-shadow-[0_0_8px_rgba(239,68,68,1)]" />
            {/* Tungsten Dart Embedded with 3D flight */}
            <g transform="translate(80, 60) rotate(-45)">
              <line x1="0" y1="0" x2="-35" y2="0" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
              {/* Flights */}
              <polygon points="-35,0 -48,-8 -42,0 -48,8" fill="#f59e0b" stroke="#ffffff" strokeWidth="0.8" />
            </g>
          </svg>
        </div>
      );

    case 'bowling':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e1b4b_0%,#060414_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Perspective Bowling Lane */}
            <polygon points="50,10 110,10 135,120 25,120" fill="#1e1e2f" stroke="#38bdf8" strokeWidth="1" />
            {/* Pins Exploding */}
            <g transform="translate(62, 28) rotate(-20)">
              <rect x="0" y="0" width="7" height="22" rx="3.5" fill="#ffffff" stroke="#ef4444" strokeWidth="1.5" />
            </g>
            <g transform="translate(90, 24) rotate(25)">
              <rect x="0" y="0" width="7" height="22" rx="3.5" fill="#ffffff" stroke="#ef4444" strokeWidth="1.5" />
            </g>
            <g transform="translate(76, 18)">
              <rect x="0" y="0" width="7" height="22" rx="3.5" fill="#ffffff" stroke="#ef4444" strokeWidth="1.5" />
            </g>
            {/* Heavy Swirling Cosmic Bowling Ball */}
            <circle cx="80" cy="78" r="22" fill="#7c3aed" stroke="#38bdf8" strokeWidth="2.5" className="drop-shadow-[0_0_18px_rgba(124,58,237,0.9)]" />
            {/* Finger Grip Holes */}
            <circle cx="74" cy="72" r="2.5" fill="#0f172a" />
            <circle cx="82" cy="70" r="2.5" fill="#0f172a" />
            <circle cx="78" cy="80" r="2.5" fill="#0f172a" />
          </svg>
        </div>
      );

    case 'horserace':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#064e3b_0%,#021812_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="none">
            {/* Floodlight Beams */}
            <polygon points="80,-10 0,120 160,120" fill="rgba(52,211,153,0.12)" />
            {/* Turf Track */}
            <line x1="0" y1="88" x2="160" y2="88" stroke="#10b981" strokeWidth="3" />
            <line x1="0" y1="104" x2="160" y2="104" stroke="#059669" strokeWidth="3" strokeDasharray="16 8" />
            {/* Galloping Thoroughbred & Jockey Silhouette */}
            <g transform="translate(45, 32)">
              <path
                d="M10,40 Q25,25 40,25 Q45,15 50,10 Q58,12 55,22 Q65,22 75,28 Q80,24 85,25 Q78,35 68,38 Q65,48 58,54 L52,42 L35,46 L28,58 L20,44 Z"
                fill="#facc15"
                className="drop-shadow-[0_0_14px_rgba(250,204,21,0.85)]"
              />
              {/* Jockey Cap */}
              <circle cx="48" cy="14" r="6" fill="#38bdf8" />
            </g>
          </svg>
        </div>
      );

    case 'colorwheel':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e1b4b_0%,#050512_80%)] flex items-center justify-center overflow-hidden">
          <div
            className="w-24 h-24 rounded-full border-4 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.8)] flex items-center justify-center relative"
            style={{
              background:
                'conic-gradient(#ef4444 0% 12.5%, #f97316 12.5% 25%, #facc15 25% 37.5%, #10b981 37.5% 50%, #06b6d4 50% 62.5%, #3b82f6 62.5% 75%, #8b5cf6 75% 87.5%, #ec4899 87.5% 100%)',
            }}
          >
            {/* Polished Brass Center Hub */}
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 border-2 border-white shadow-lg flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-slate-950" />
            </div>
            {/* Gold Indicator Pointer */}
            <div className="absolute -top-2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[10px] border-t-white drop-shadow-[0_0_6px_rgba(255,255,255,1)]" />
          </div>
        </div>
      );

    case 'wheelofgold':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#451a03_0%,#0e0501_80%)] flex items-center justify-center overflow-hidden">
          <div
            className="w-24 h-24 rounded-full border-4 border-amber-200 shadow-[0_0_32px_rgba(251,191,36,0.85)] flex items-center justify-center relative"
            style={{
              background:
                'conic-gradient(#f59e0b 0 20%, #78350f 20% 40%, #fde047 40% 60%, #78350f 60% 80%, #d97706 80% 100%)',
            }}
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 border-2 border-white shadow-inner flex items-center justify-center">
              <div className="w-5 h-5 rounded-full bg-slate-950 border border-amber-300" />
            </div>
            <div className="absolute -top-2.5 w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-t-[12px] border-t-amber-100 drop-shadow-[0_0_8px_rgba(251,191,36,1)]" />
          </div>
        </div>
      );

    case 'flipcard':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#064e3b_0%,#021c15_80%)] flex items-center justify-center overflow-hidden">
          <div className="relative flex items-center gap-2">
            {/* King of Spades Card */}
            <div className="w-12 h-18 rounded-xl bg-white border-2 border-amber-300 shadow-2xl flex flex-col justify-between p-1.5 -rotate-6">
              <span className="font-display text-xs font-black text-slate-950">K♠</span>
              <svg viewBox="0 0 24 24" className="w-5 h-5 self-center" fill="none" aria-hidden="true">
                <path d="M3 17L5 7L10 12L12 5L14 12L19 7L21 17H3Z" fill="#f59e0b" stroke="#78350f" strokeWidth="1.4" />
              </svg>
              <span className="self-end font-display text-xs font-black text-slate-950">K♠</span>
            </div>
            {/* Ace of Hearts Card */}
            <div className="w-12 h-18 rounded-xl bg-white border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.6)] flex flex-col justify-between p-1.5 rotate-6 z-10">
              <span className="font-display text-xs font-black text-rose-600">A♥</span>
              <span className="self-center text-lg text-rose-600">♥</span>
              <span className="self-end font-display text-xs font-black text-rose-600">A♥</span>
            </div>
          </div>
        </div>
      );

    case 'luckyseven':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#500724_0%,#110206_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-1.5">
            {['7', '7', '7'].map((num, i) => (
              <div
                key={i}
                className="w-11 h-16 rounded-xl bg-gradient-to-b from-rose-500 via-red-600 to-amber-500 border-2 border-white shadow-[0_0_24px_rgba(239,68,68,0.9)] flex items-center justify-center font-display text-3xl font-black text-white"
              >
                {num}
              </div>
            ))}
          </div>
        </div>
      );

    case 'spacecrash':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,#7f1d1d_0%,#090305_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Distant starry nebula */}
            <circle cx="30" cy="25" r="1.5" fill="#ffffff" />
            <circle cx="120" cy="15" r="2" fill="#38bdf8" />
            {/* Blazing Meteor Tail */}
            <polygon points="120,20 135,10 60,75 55,85" fill="rgba(249,115,22,0.85)" />
            <polygon points="135,10 145,5 65,70 60,75" fill="rgba(239,68,68,0.7)" />
            {/* Meteor Fireball */}
            <circle cx="60" cy="75" r="18" fill="#ea580c" stroke="#fef08a" strokeWidth="2.5" className="drop-shadow-[0_0_22px_rgba(249,115,22,1)]" />
            <circle cx="56" cy="72" r="12" fill="#facc15" />
            <circle cx="53" cy="70" r="6" fill="#ffffff" />
          </svg>
        </div>
      );

    case 'coincascade':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,#451a03_0%,#0a0401_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="goldCoinTop" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fef08a" /><stop offset="100%" stopColor="#eab308" /></linearGradient>
              <linearGradient id="goldCoinEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ca8a04" /><stop offset="100%" stopColor="#713f12" /></linearGradient>
            </defs>
            {/* Architectural Stacks of Stamped Gold Bullion Coins */}
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i} transform={`translate(55, ${78 - i * 9})`}>
                <ellipse cx="25" cy="14" rx="25" ry="8" fill="url(#goldCoinEdge)" />
                <ellipse cx="25" cy="8" rx="25" ry="8" fill="url(#goldCoinTop)" stroke="#fef08a" strokeWidth="1" />
              </g>
            ))}
            {/* Falling Gold Coins with Sparkle */}
            <g transform="translate(25, 20) rotate(-25)">
              <ellipse cx="14" cy="7" rx="14" ry="5" fill="url(#goldCoinTop)" stroke="#ffffff" strokeWidth="1" />
            </g>
            <g transform="translate(105, 30) rotate(35)">
              <ellipse cx="14" cy="7" rx="14" ry="5" fill="url(#goldCoinTop)" stroke="#ffffff" strokeWidth="1" />
            </g>
          </svg>
        </div>
      );

    case 'penalty':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#064e3b_0%,#02160f_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="none">
            {/* Floodlit Stadium Lighting */}
            <polygon points="80,-10 0,120 160,120" fill="rgba(16,185,129,0.15)" />
            {/* Goal Posts & Crossbar */}
            <rect x="25" y="25" width="110" height="95" fill="rgba(255,255,255,0.06)" stroke="#ffffff" strokeWidth="3" />
            {/* Goal Net Grid */}
            <line x1="25" y1="48" x2="135" y2="48" stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="4 2" />
            <line x1="25" y1="72" x2="135" y2="72" stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="4 2" />
            {/* Soccer Ball Screaming into the Top Corner */}
            <circle cx="110" cy="42" r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" className="drop-shadow-[0_0_16px_rgba(255,255,255,0.9)]" />
            <polygon points="110,36 105,40 107,46 113,46 115,40" fill="#0f172a" />
          </svg>
        </div>
      );

    case 'dragontiger':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#450a0a_0%,#0e0202_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-2">
            <div className="w-14 h-16 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-950 border-2 border-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.7)] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" aria-hidden="true">
                <path d="M5 17C5 11 9 6 16 5L19 8L16 11C18 12.5 18.5 15 17 17.5C15.5 19.5 12 20 9 18.5" stroke="#fecdd3" strokeWidth="2" strokeLinecap="round" />
                <circle cx="14.5" cy="8.2" r="1.2" fill="#fde047" />
              </svg>
            </div>
            <span className="font-display text-sm font-black text-amber-300 drop-shadow">VS</span>
            <div className="w-14 h-16 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-900 border-2 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.7)] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" aria-hidden="true">
                <path d="M6 8L9.5 5.5L12 7L14.5 5.5L18 8V14.5C18 17.5 15.3 19.5 12 19.5C8.7 19.5 6 17.5 6 14.5V8Z" stroke="#fef3c7" strokeWidth="2" strokeLinejoin="round" />
                <path d="M9 12H10.5M13.5 12H15M10.5 15.5L12 16.5L13.5 15.5" stroke="#fef3c7" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
      );

    case 'threecard':
    case 'war':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#064e3b_0%,#02160f_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center">
            {['Q♠', 'K♦', 'A♠'].map((c, i) => (
              <div
                key={c}
                style={{ transform: `rotate(${(i - 1) * 12}deg)` }}
                className="w-11 h-16 -mx-1.5 rounded-xl bg-white border-2 border-amber-300 shadow-xl flex items-center justify-center font-display text-sm font-black text-slate-950"
              >
                {c}
              </div>
            ))}
          </div>
        </div>
      );

    case 'sicbo':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#451a03_0%,#0c0401_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-2">
            {[5, 6, 6].map((num, i) => (
              <div
                key={i}
                style={{ transform: `rotate(${(i - 1) * 12}deg)` }}
                className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-100 to-rose-300 border-2 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.8)] flex items-center justify-center font-mono-num text-xl font-black text-rose-700"
              >
                {num}
              </div>
            ))}
          </div>
        </div>
      );

    case 'cups':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e1b4b_0%,#050512_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-end gap-2.5">
            <div className="w-10 h-14 rounded-t-3xl bg-gradient-to-b from-slate-500 to-slate-900 border border-white/20" />
            <div className="flex flex-col items-center">
              <div className="w-10 h-14 rounded-t-3xl bg-gradient-to-b from-amber-300 to-amber-700 border-2 border-amber-200 -translate-y-3 shadow-[0_0_22px_rgba(251,191,36,0.9)]" />
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-amber-100 via-amber-300 to-amber-500 shadow-[0_0_18px_rgba(251,191,36,1)]" />
            </div>
            <div className="w-10 h-14 rounded-t-3xl bg-gradient-to-b from-slate-500 to-slate-900 border border-white/20" />
          </div>
        </div>
      );

    case 'coinflip':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#451a03_0%,#0e0501_80%)] flex items-center justify-center overflow-hidden">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-100 via-amber-400 to-amber-700 border-3 border-white shadow-[0_0_32px_rgba(251,191,36,0.85)] flex items-center justify-center">
            <svg viewBox="0 0 32 32" className="w-11 h-11" fill="none" aria-hidden="true">
              <circle cx="16" cy="16" r="12" stroke="#78350f" strokeWidth="1.8" />
              <path d="M8 20L10 11L14 15L16 9L18 15L22 11L24 20H8Z" fill="#78350f" />
            </svg>
          </div>
        </div>
      );

    case 'rockpaper':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#1e293b_0%,#05080e_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-emerald-400/50 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none"><rect x="6" y="7" width="12" height="11" rx="3" fill="#94a3b8" stroke="#34d399" strokeWidth="1.5" /></svg>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-amber-400/50 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none"><rect x="6" y="4" width="12" height="16" rx="2" fill="#e2e8f0" stroke="#fbbf24" strokeWidth="1.5" /></svg>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-rose-400/50 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none"><path d="M6 6L18 18M18 6L6 18" stroke="#f43f5e" strokeWidth="2.5" strokeLinecap="round" /></svg>
            </div>
          </div>
        </div>
      );

    case 'dragonspin':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#450a0a_0%,#0f0202_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 80 80" className="w-20 h-20 drop-shadow-[0_0_24px_rgba(239,68,68,0.85)]" fill="none" aria-hidden="true">
            <circle cx="40" cy="40" r="28" stroke="#fbbf24" strokeWidth="2.5" fill="#450a0a" />
            <path d="M24 50C24 34 33 22 49 20L56 26L48 33C54 37 55 44 50 51C46 57 37 58 30 53" stroke="#fca5a5" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="45" cy="27" r="2.5" fill="#fde047" />
          </svg>
        </div>
      );

    case 'gemslot':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#064e3b_0%,#02160f_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 96 64" className="w-28 h-20" fill="none" aria-hidden="true">
            <polygon points="18,16 30,16 35,28 24,48 13,28" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
            <polygon points="40,10 56,10 64,26 48,54 32,26" fill="#10b981" stroke="#d1fae5" strokeWidth="1.5" />
            <polygon points="66,16 78,16 83,28 72,48 61,28" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1.2" />
          </svg>
        </div>
      );

    case 'pharaoh':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#451a03_0%,#0e0501_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 96 64" className="w-28 h-20" fill="none" aria-hidden="true">
            <polygon points="48,10 74,52 22,52" fill="#f59e0b" stroke="#fef08a" strokeWidth="2" />
            <ellipse cx="48" cy="36" rx="9" ry="12" fill="#06b6d4" stroke="#fde047" strokeWidth="1.8" />
          </svg>
        </div>
      );

    case 'sweetbomb':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#4a044e_0%,#110112_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 96 64" className="w-28 h-20" fill="none" aria-hidden="true">
            <polygon points="22,22 34,32 22,42 10,32" fill="#f472b6" stroke="#fdf2f8" strokeWidth="1.3" />
            <circle cx="48" cy="34" r="15" fill="#ec4899" stroke="#fde047" strokeWidth="2" />
            <path d="M48 19L54 11" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
            <polygon points="74,22 86,32 74,42 62,32" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.3" />
          </svg>
        </div>
      );

    case 'neonfruits':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#4a044e_0%,#0e0110_80%)] flex items-center justify-center overflow-hidden">
          <div className="flex items-center gap-2 font-display text-4xl font-black text-amber-300 drop-shadow-[0_0_20px_rgba(244,63,94,0.85)]">
            <span className="text-rose-400">7</span>
            <span className="text-amber-300">7</span>
            <span className="text-emerald-400">7</span>
          </div>
        </div>
      );

    case 'treasurechest':
      return (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#0e7490_0%,#031c24_80%)] flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 160 120" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
            {/* Pirate Captain's Treasure Chest */}
            <rect x="40" y="55" width="80" height="45" rx="6" fill="#78350f" stroke="#facc15" strokeWidth="3" />
            <path d="M40,55 Q40,28 80,28 Q120,28 120,55 Z" fill="#92400e" stroke="#fde047" strokeWidth="3" />
            {/* Golden Lock & Bands */}
            <line x1="60" y1="28" x2="60" y2="100" stroke="#facc15" strokeWidth="2.5" />
            <line x1="100" y1="28" x2="100" y2="100" stroke="#facc15" strokeWidth="2.5" />
            <circle cx="80" cy="55" r="7" fill="#fde047" stroke="#451a03" strokeWidth="2" className="drop-shadow-[0_0_12px_rgba(251,191,36,1)]" />
            {/* Golden Coins Spilling */}
            <circle cx="70" cy="98" r="4" fill="#fde047" />
            <circle cx="82" cy="102" r="5" fill="#facc15" />
            <circle cx="95" cy="99" r="4.5" fill="#fde047" />
          </svg>
        </div>
      );

    default:
      return (
        <div className="absolute inset-0 bg-gradient-to-br from-[#0e1726] to-[#04080e] flex items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400/60 flex items-center justify-center font-display text-xl font-black text-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.5)]">
            PB
          </div>
        </div>
      );
  }
}
