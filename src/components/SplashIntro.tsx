import { useEffect, useRef, useState } from 'react';

interface SplashIntroProps {
  onComplete: () => void;
}

/**
 * Full-screen Black, Ash & Racing Red opening animation:
 * An Adventure Bike followed by an SUV cruise across a scrolling highway,
 * revealing "Built By SHYAM" / "Built to RIDE", then smoothly scrolling away
 * to reveal the live map.
 */
export function SplashIntro({ onComplete }: SplashIntroProps) {
  const [phase, setPhase] = useState<'ride' | 'title' | 'exit'>('ride');
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  // Run once on mount so parent re-renders (e.g., live GPS/demo ticks) never reset the timers!
  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase('title'), 950);
    const t2 = window.setTimeout(() => setPhase('exit'), 3000);
    const t3 = window.setTimeout(() => onCompleteRef.current(), 3750);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  return (
    <div
      className={`splash-screen phase-${phase}`}
      role="dialog"
      aria-label="RideSync opening animation — Built By SHYAM, Built to RIDE"
    >
      <button
        type="button"
        className="splash-skip-btn"
        onClick={() => onCompleteRef.current()}
      >
        Skip
      </button>

      {/* Atmospheric mountain silhouettes */}
      <div className="splash-mountains" aria-hidden="true">
        <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="splash-mountain-svg">
          <path
            d="M0,180 L0,120 L110,68 L220,124 L360,42 L510,118 L660,55 L820,128 L970,38 L1110,104 L1200,72 L1200,180 Z"
            fill="#18181b"
          />
          <path
            d="M0,180 L0,140 L160,96 L310,148 L470,88 L620,140 L790,94 L940,146 L1090,82 L1200,130 L1200,180 Z"
            fill="#27272a"
            opacity="0.65"
          />
        </svg>
      </div>

      {/* Center Stage: Title Reveal + Highway Convoy */}
      <div className="splash-stage">
        <div className="splash-brand-lockup">
          <span className="splash-eyebrow">RIDESYNC</span>
          <div className="splash-title-line1">Built By SHYAM</div>
          <div className="splash-title-line2">Built to RIDE</div>
        </div>

        <div className="splash-road-wrap" aria-hidden="true">
          <div className="splash-convoy">
            {/* SUV Car (follows behind the Adventure Bike) */}
            <svg viewBox="0 0 210 96" className="splash-vehicle suv">
              <defs>
                <linearGradient id="suvBeam" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#fafafa" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#fafafa" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Warm headlight beam */}
              <polygon points="172,46 210,32 210,68 172,60" fill="url(#suvBeam)" opacity="0.4" />
              {/* Spare rear tire */}
              <rect x="6" y="34" width="12" height="30" rx="5" fill="#09090b" stroke="#52525b" strokeWidth="2.5" />
              {/* Roof rack + luggage */}
              <rect x="34" y="10" width="76" height="5" rx="2.5" fill="#71717a" />
              <rect x="44" y="3" width="32" height="9" rx="3" fill="#dc2626" />
              <rect x="82" y="5" width="22" height="7" rx="2.5" fill="#a1a1aa" />
              {/* Main SUV body */}
              <path
                d="M18 68 L18 42 Q18 32 28 32 L38 32 L50 16 Q54 12 62 12 L120 12 Q128 12 134 20 L146 36 L168 40 Q176 42 176 50 L176 68 Z"
                fill="#27272a"
                stroke="#e4e4e7"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {/* Red racing stripe */}
              <path d="M18 53 L176 53" stroke="#ef4444" strokeWidth="4" />
              {/* Windows */}
              <path d="M44 33 L54 18 L86 18 L86 33 Z" fill="#09090b" stroke="#52525b" strokeWidth="1.5" />
              <path d="M92 33 L92 18 L120 18 L136 33 Z" fill="#09090b" stroke="#52525b" strokeWidth="1.5" />
              {/* Headlight & Taillight */}
              <rect x="169" y="44" width="8" height="7" rx="2" fill="#fafafa" />
              <rect x="15" y="44" width="6" height="10" rx="2" fill="#ef4444" />
              {/* Outer <g> fixes wheel center; inner <g> spins cleanly */}
              <g transform="translate(138, 70)">
                <g className="wheel-spin">
                  <circle r="17" fill="#09090b" stroke="#a1a1aa" strokeWidth="3.5" />
                  <circle r="7" fill="#ef4444" />
                  <line x1="-13" y1="0" x2="13" y2="0" stroke="#71717a" strokeWidth="2.5" />
                  <line x1="0" y1="-13" x2="0" y2="13" stroke="#71717a" strokeWidth="2.5" />
                </g>
              </g>
              <g transform="translate(52, 70)">
                <g className="wheel-spin">
                  <circle r="17" fill="#09090b" stroke="#a1a1aa" strokeWidth="3.5" />
                  <circle r="7" fill="#ef4444" />
                  <line x1="-13" y1="0" x2="13" y2="0" stroke="#71717a" strokeWidth="2.5" />
                  <line x1="0" y1="-13" x2="0" y2="13" stroke="#71717a" strokeWidth="2.5" />
                </g>
              </g>
            </svg>

            {/* Adventure Motorcycle (leads the convoy!) */}
            <svg viewBox="0 0 185 98" className="splash-vehicle bike">
              <defs>
                <linearGradient id="bikeBeam" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Exhaust puffs */}
              <circle cx="14" cy="64" r="6" fill="#a1a1aa" className="exhaust-puff p1" />
              <circle cx="6" cy="58" r="8" fill="#71717a" className="exhaust-puff p2" />
              {/* Headlight beam */}
              <polygon points="132,38 184,22 184,64 132,48" fill="url(#bikeBeam)" opacity="0.42" />
              {/* Rear Adventure Pannier Box */}
              <rect x="20" y="34" width="26" height="22" rx="4" fill="#27272a" stroke="#a1a1aa" strokeWidth="2.2" />
              <line x1="20" y1="45" x2="46" y2="45" stroke="#ef4444" strokeWidth="3" />
              {/* Exhaust Pipe */}
              <path d="M26 60 L66 64" stroke="#a1a1aa" strokeWidth="5" strokeLinecap="round" />
              {/* Frame, Tank & Adventure Beak */}
              <path
                d="M44 50 L68 38 L94 34 L112 28 L128 38 L120 46 L94 58 L62 60 Z"
                fill="#ef4444"
                stroke="#fafafa"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Tall ADV Windscreen */}
              <path d="M108 26 L120 8 L128 18 L118 32 Z" fill="rgba(250,250,250,0.75)" stroke="#a1a1aa" strokeWidth="1.5" />
              {/* Front Fork */}
              <line x1="112" y1="30" x2="128" y2="70" stroke="#e4e4e7" strokeWidth="4.5" strokeLinecap="round" />
              {/* Cute Rider with Red Helmet */}
              <path d="M62 42 L74 22 L92 24 L106 32" fill="none" stroke="#fafafa" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="78" cy="14" r="11" fill="#09090b" stroke="#ef4444" strokeWidth="3" />
              <path d="M80 10 L90 12 L89 17 L79 16 Z" fill="#fafafa" />
              {/* Headlight */}
              <circle cx="128" cy="40" r="5" fill="#fef08a" stroke="#09090b" strokeWidth="1.5" />
              {/* Outer <g> fixes wheel center; inner <g> spins cleanly */}
              <g transform="translate(46, 70)">
                <g className="wheel-spin">
                  <circle r="17" fill="#09090b" stroke="#d4d4d8" strokeWidth="4" strokeDasharray="6 3" />
                  <circle r="6" fill="#ef4444" />
                  <line x1="-12" y1="0" x2="12" y2="0" stroke="#71717a" strokeWidth="2.2" />
                  <line x1="0" y1="-12" x2="0" y2="12" stroke="#71717a" strokeWidth="2.2" />
                </g>
              </g>
              <g transform="translate(128, 70)">
                <g className="wheel-spin">
                  <circle r="18" fill="#09090b" stroke="#d4d4d8" strokeWidth="4" strokeDasharray="6 3" />
                  <circle r="6" fill="#ef4444" />
                  <line x1="-13" y1="0" x2="13" y2="0" stroke="#71717a" strokeWidth="2.2" />
                  <line x1="0" y1="-13" x2="0" y2="13" stroke="#71717a" strokeWidth="2.2" />
                </g>
              </g>
            </svg>
          </div>

          <div className="splash-asphalt">
            <div className="splash-lane-dashes" />
          </div>
        </div>
      </div>
    </div>
  );
}
