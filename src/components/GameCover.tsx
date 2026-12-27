import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import type { GameEntry } from '../types/game';

interface GameCoverProps {
  game: GameEntry;
  className?: string;
  eager?: boolean;
}

/**
 * Bright, high-contrast illustrated alpine cover for "Zirve" matching the vivid saturation
 * of the other game covers.
 */
function ZirveArtwork() {
  return (
    <svg
      viewBox="0 0 800 500"
      className="w-full h-full object-cover"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="z-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="52%" stopColor="#7dd3fc" />
          <stop offset="86%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#fdba74" />
        </linearGradient>
        <linearGradient id="z-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#fde047" />
        </linearGradient>
        <linearGradient id="z-peak-sun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#bae6fd" />
        </linearGradient>
        <linearGradient id="z-peak-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id="z-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>

      {/* Vibrant sunlit alpine sky */}
      <rect width="800" height="500" fill="url(#z-sky)" />

      {/* Warm radiant sun */}
      <circle cx="620" cy="145" r="96" fill="#fef08a" opacity="0.45" />
      <circle cx="620" cy="145" r="54" fill="url(#z-sun)" />

      {/* Soft sunlit clouds */}
      <g fill="#ffffff" opacity="0.88">
        <ellipse cx="160" cy="112" rx="68" ry="22" />
        <ellipse cx="208" cy="100" rx="44" ry="20" />
        <ellipse cx="122" cy="118" rx="36" ry="14" />
        <ellipse cx="485" cy="86" rx="52" ry="16" />
        <ellipse cx="525" cy="76" rx="34" ry="15" />
      </g>

      {/* Distant blue ridge */}
      <polygon
        points="0,390 120,230 230,300 355,190 485,295 620,210 735,280 800,245 800,500 0,500"
        fill="url(#z-far)"
      />
      {/* Far snow caps */}
      <polygon points="120,230 88,274 114,264 134,276 155,253" fill="#eff6ff" />
      <polygon points="620,210 582,256 612,248 635,260 662,238" fill="#fefce8" />

      {/* Center hero mountain peak */}
      <polygon points="400,72 115,470 400,415" fill="url(#z-peak-sun)" />
      <polygon points="400,72 400,415 690,470" fill="url(#z-peak-shade)" />
      {/* Sunlit snow highlight ridge */}
      <polygon points="400,72 340,165 385,152 400,192 432,158 468,176" fill="#ffffff" />

      {/* Foreground snowy slopes */}
      <polygon points="0,500 0,382 185,340 420,425 650,350 800,395 800,500" fill="#e0f2fe" />
      <polygon points="0,500 0,410 220,375 495,455 800,415 800,500" fill="#1e293b" />

      {/* Crisp pine tree silhouettes */}
      <g fill="#0f766e">
        <polygon points="65,415 82,360 99,415" />
        <polygon points="94,420 115,348 136,420" />
        <polygon points="670,418 692,350 714,418" />
        <polygon points="712,424 730,368 748,424" />
      </g>

      {/* Bright orange climbing trail */}
      <path
        d="M240,432 Q310,365 292,300 T362,195 T400,82"
        fill="none"
        stroke="#f97316"
        strokeWidth="6"
        strokeDasharray="12 10"
        strokeLinecap="round"
      />

      {/* Summit flag */}
      <line x1="400" y1="72" x2="400" y2="28" stroke="#1e293b" strokeWidth="5" strokeLinecap="round" />
      <polygon points="400,28 456,44 400,62" fill="#ef4444" />
      <circle cx="400" cy="26" r="4" fill="#facc15" />
    </svg>
  );
}

export function GameCover({ game, className = '', eager = false }: GameCoverProps) {
  const [imgError, setImgError] = useState(false);

  if (game.slug === 'zirve' && !game.coverImage) {
    return (
      <div className={`relative overflow-hidden bg-[#bae6fd] ${className}`}>
        <ZirveArtwork />
      </div>
    );
  }

  if (game.coverImage && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#f8f3e3] ${className}`}>
        <img
          src={game.coverImage}
          alt={`${game.title} kapak görseli`}
          referrerPolicy="no-referrer"
          loading={eager ? 'eager' : 'lazy'}
          decoding={eager ? 'sync' : 'async'}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover contrast-[1.04] saturate-[1.08] transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#fef9c3] via-[#fffbeb] to-[#fed7aa] flex flex-col items-center justify-center p-6 text-center ${className}`}
    >
      <Gamepad2 className="w-10 h-10 text-[#ea580c] mb-2" strokeWidth={1.6} />
      <span className="font-display text-lg font-bold text-[#1f242d] line-clamp-2">
        {game.title}
      </span>
    </div>
  );
}
