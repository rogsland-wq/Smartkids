export type SplashFeatureIconId =
  | 'materi'
  | 'game'
  | 'latihan'
  | 'analisis'
  | 'level'
  | 'upload'
  | 'pantau'
  | 'jadwal';

interface FeatureIcon3DProps {
  id: SplashFeatureIconId;
  className?: string;
}

const TILE_BG: Record<SplashFeatureIconId, string> = {
  materi: 'bg-[#EEE4FF]',
  game: 'bg-[#FFF5D6]',
  latihan: 'bg-[#EFE6FF]',
  analisis: 'bg-[#E2FAF0]',
  level: 'bg-[#FFEAF2]',
  upload: 'bg-[#DFF1FF]',
  pantau: 'bg-[#E2FAF0]',
  jadwal: 'bg-[#FFEAF2]',
};

export function FeatureIcon3D({ id, className = '' }: FeatureIcon3DProps) {
  return (
    <div
      className={`w-[72px] h-[72px] rounded-[20px] shrink-0 flex items-center justify-center shadow-[inset_0_2px_4px_rgba(255,255,255,0.85)] ${TILE_BG[id]} ${className}`}
      aria-hidden="true"
    >
      {id === 'materi' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(59,130,246,0.22)]">
          <defs>
            <linearGradient id="fi-orange-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFB347" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
            <linearGradient id="fi-orange-side" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
            <linearGradient id="fi-blue-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="fi-blue-side" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          {/* Bottom Orange Book */}
          <path d="M10 35 L33 25 L55 33 L32 45 Z" fill="url(#fi-orange-top)" />
          <path d="M10 35 L32 45 L32 54 L10 43 C8.5 42 8.5 36.5 10 35 Z" fill="url(#fi-orange-side)" />
          <path d="M32 45 L55 33 L54 42 L32 54 Z" fill="#FFF7ED" />
          <path d="M32 51 L54 39 L54 42 L32 54 Z" fill="#FB923C" />
          {/* Top Blue Book */}
          <path d="M10 22 L33 12 L55 20 L32 32 Z" fill="url(#fi-blue-top)" />
          <path d="M10 22 L32 32 L32 41 L10 30 C8.5 29 8.5 23.5 10 22 Z" fill="url(#fi-blue-side)" />
          <path d="M32 32 L55 20 L54 29 L32 41 Z" fill="#EFF6FF" />
          <path d="M32 38 L54 26 L54 29 L32 41 Z" fill="#3B82F6" />
          {/* Gloss highlight */}
          <path d="M18 21 L33 15 L44 19" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      )}

      {id === 'game' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(124,58,237,0.28)]">
          <defs>
            <linearGradient id="fi-pad" x1="0" y1="0" x2="0.5" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="55%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#5B21B6" />
            </linearGradient>
          </defs>
          {/* Controller body */}
          <path
            d="M19 20 H45 C52 20 56 26 57 35 C58 43 54 49 48 49 C44 49 41 44 38 41 H26 C23 44 20 49 16 49 C10 49 6 43 7 35 C8 26 12 20 19 20 Z"
            fill="url(#fi-pad)"
          />
          <path
            d="M21 23 H43 C48 23 51 26 52 30"
            stroke="#EDE9FE"
            strokeOpacity="0.4"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          {/* White D-Pad */}
          <rect x="19" y="27" width="4.5" height="12" rx="2" fill="#FFFFFF" />
          <rect x="15.2" y="30.8" width="12" height="4.5" rx="2" fill="#FFFFFF" />
          {/* Action buttons */}
          <circle cx="44" cy="28" r="2.7" fill="#38BDF8" />
          <circle cx="49" cy="33" r="2.7" fill="#FACC15" />
          <circle cx="44" cy="38" r="2.7" fill="#F472B6" />
          <circle cx="39" cy="33" r="2.7" fill="#4ADE80" />
          {/* Center indicator */}
          <rect x="29.5" y="34" width="5" height="2.4" rx="1.2" fill="#DDD6FE" />
        </svg>
      )}

      {id === 'latihan' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(124,58,237,0.24)]">
          <defs>
            <linearGradient id="fi-board" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
            <linearGradient id="fi-pencil" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          {/* Clipboard */}
          <rect x="12" y="13" width="34" height="43" rx="7" fill="url(#fi-board)" />
          <rect x="16" y="18" width="26" height="33" rx="4" fill="#FFFFFF" />
          {/* Clip top */}
          <rect x="21" y="9" width="16" height="8" rx="4" fill="#8B5CF6" />
          <circle cx="29" cy="11.5" r="2" fill="#EDE9FE" />
          {/* Green checks & lines */}
          <path d="M19.5 25 L21.5 27 L25 23" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="27.5" y="24" width="11" height="2.6" rx="1.3" fill="#CBD5E1" />
          <path d="M19.5 33 L21.5 35 L25 31" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="27.5" y="32" width="11" height="2.6" rx="1.3" fill="#CBD5E1" />
          <path d="M19.5 41 L21.5 43 L25 39" stroke="#22C55E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="27.5" y="40" width="9" height="2.6" rx="1.3" fill="#CBD5E1" />
          {/* Tilted 3D Pencil */}
          <g transform="translate(46, 36) rotate(32)">
            <rect x="-4" y="-15" width="8" height="24" rx="2" fill="url(#fi-pencil)" />
            <rect x="-4" y="-19" width="8" height="5" rx="2" fill="#FB7185" />
            <rect x="-4" y="-15" width="8" height="2.5" fill="#E2E8F0" />
            <polygon points="-4,9 4,9 0,16" fill="#FDE68A" />
            <polygon points="-1.5,13.3 1.5,13.3 0,16" fill="#334155" />
          </g>
        </svg>
      )}

      {id === 'analisis' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(16,185,129,0.22)]">
          <defs>
            <linearGradient id="fi-bar1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="fi-bar2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id="fi-bar3" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#DB2777" />
            </linearGradient>
            <linearGradient id="fi-arrow" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
          </defs>
          {/* Bars */}
          <rect x="11" y="38" width="11" height="16" rx="3.5" fill="url(#fi-bar1)" />
          <rect x="26" y="30" width="11" height="24" rx="3.5" fill="url(#fi-bar2)" />
          <rect x="41" y="22" width="11" height="32" rx="3.5" fill="url(#fi-bar3)" />
          {/* Curved green growth arrow */}
          <path
            d="M12 29 C 24 27, 36 21, 47 12"
            stroke="url(#fi-arrow)"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M39 11 L49 10.5 L47.5 20.5"
            stroke="#16A34A"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      )}

      {id === 'level' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(245,158,11,0.28)]">
          <defs>
            <linearGradient id="fi-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="45%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
            <linearGradient id="fi-base" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#5B21B6" />
            </linearGradient>
          </defs>
          {/* Trophy handles */}
          <path d="M18 17 H12 C10 17 10 28 19 30" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <path d="M46 17 H52 C54 17 54 28 45 30" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          {/* Cup */}
          <path d="M17 12 H47 V25 C47 34 40 40 32 40 C24 40 17 34 17 25 Z" fill="url(#fi-gold)" />
          {/* White star */}
          <polygon
            points="32,17 34.4,22 39.8,22.7 35.8,26.5 36.8,31.8 32,29.2 27.2,31.8 28.2,26.5 24.2,22.7 29.6,22"
            fill="#FFFFFF"
          />
          {/* Stem & Pedestal */}
          <rect x="28" y="39" width="8" height="8" rx="2" fill="#F59E0B" />
          <rect x="21" y="46" width="22" height="5" rx="2.5" fill="#FACC15" />
          <rect x="17" y="50" width="30" height="6" rx="3" fill="url(#fi-base)" />
        </svg>
      )}

      {id === 'upload' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(59,130,246,0.22)]">
          <defs>
            <linearGradient id="fi-cloud" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCEBFF" />
            </linearGradient>
            <linearGradient id="fi-up-arrow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
          </defs>
          {/* 3D Cloud */}
          <path
            d="M19 46 H47 C53 46 57 42 57 36.5 C57 31.5 53.5 27.8 48.5 27.2 C47.3 19.5 40.8 14 33 14 C25.5 14 19.4 19.2 18 26.4 C12.5 27 8 31.2 8 36.8 C8 42.2 12.6 46 19 46 Z"
            fill="url(#fi-cloud)"
          />
          {/* Purple Upload Arrow */}
          <path
            d="M32 25 L22 36 H28 V49 C28 51.2 29.8 53 32 53 C34.2 53 36 51.2 36 49 V36 H42 L32 25 Z"
            fill="url(#fi-up-arrow)"
          />
        </svg>
      )}

      {id === 'pantau' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(16,185,129,0.22)]">
          {/* Father (left) */}
          <path d="M9 55 C9 43 15 38 24 38 C32 38 37 43 37 55 Z" fill="#2563EB" />
          <circle cx="23" cy="25" r="9.5" fill="#FDBA74" />
          <path d="M13.5 24 C13.5 16 18 13 24 13 C30 13 33 17 32.5 23 C29 19 19 19 13.5 24 Z" fill="#1E293B" />
          <circle cx="20" cy="25.5" r="1.1" fill="#1E293B" />
          <circle cx="26" cy="25.5" r="1.1" fill="#1E293B" />
          <path d="M21 29 Q23 31 25 29" stroke="#9A3412" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          {/* Mother (right) */}
          <path d="M31 55 C31 45 36 40 44 40 C51 40 55 45 55 55 Z" fill="#7C3AED" />
          <circle cx="43.5" cy="28" r="8.2" fill="#FED7AA" />
          <path d="M35 28 C35 20 39 17 44 17 C49 17 52.5 21 52.5 31 C50 32 49 26 48 24 C44 23 39 24 35 28 Z" fill="#1E293B" />
          <circle cx="41" cy="28.5" r="1" fill="#1E293B" />
          <circle cx="46" cy="28.5" r="1" fill="#1E293B" />
          <path d="M41.8 31.5 Q43.5 33 45.2 31.5" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" fill="none" />
          {/* Child (front center) */}
          <path d="M24 56 C24 48 28 45 34.5 45 C41 45 45 48 45 56 Z" fill="#FACC15" />
          <circle cx="34.5" cy="38" r="6.8" fill="#FDE68A" />
          <path d="M27.8 37.5 C27.8 32 31 30 34.8 30 C39 30 41.4 33 41.2 37.5 C38 35 31.5 35 27.8 37.5 Z" fill="#1E293B" />
          <circle cx="32.4" cy="38.5" r="0.95" fill="#1E293B" />
          <circle cx="36.6" cy="38.5" r="0.95" fill="#1E293B" />
          <path d="M32.8 41.2 Q34.5 42.8 36.2 41.2" stroke="#9A3412" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
      )}

      {id === 'jadwal' && (
        <svg viewBox="0 0 64 64" className="w-[54px] h-[54px] drop-shadow-[0_4px_6px_rgba(124,58,237,0.22)]">
          <defs>
            <linearGradient id="fi-cal-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
          </defs>
          {/* Calendar card */}
          <rect x="10" y="14" width="40" height="39" rx="8" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          <path d="M10 22 C10 17.5 13.5 14 18 14 H42 C46.5 14 50 17.5 50 22 V26 H10 Z" fill="url(#fi-cal-top)" />
          {/* Rings */}
          <rect x="18" y="9" width="5" height="10" rx="2.5" fill="#7C3AED" />
          <rect x="37" y="9" width="5" height="10" rx="2.5" fill="#7C3AED" />
          {/* Grid boxes */}
          <rect x="16" y="31" width="6" height="5" rx="1.5" fill="#CBD5E1" />
          <rect x="25" y="31" width="6" height="5" rx="1.5" fill="#CBD5E1" />
          <rect x="34" y="31" width="6" height="5" rx="1.5" fill="#CBD5E1" />
          <rect x="16" y="40" width="6" height="5" rx="1.5" fill="#CBD5E1" />
          <rect x="25" y="40" width="6" height="5" rx="1.5" fill="#CBD5E1" />
          {/* Green checkmark badge */}
          <circle cx="46" cy="46" r="10.5" fill="#22C55E" stroke="#FFFFFF" strokeWidth="2.5" />
          <path
            d="M41.5 46.2 L44.6 49.3 L50.8 43"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      )}
    </div>
  );
}
