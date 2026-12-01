import React from 'react';
import { PartyGameType } from '../../types/ioisplay';

export const QuickEmblemRanking: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 drop-shadow-sm" aria-hidden="true">
    <defs>
      <radialGradient id="emblemRankBg" cx="35%" cy="28%" r="75%">
        <stop offset="0%" stopColor="#6b3d16" />
        <stop offset="55%" stopColor="#321d0c" />
        <stop offset="100%" stopColor="#160c05" />
      </radialGradient>
      <linearGradient id="trophyGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="45%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#emblemRankBg)" stroke="#f6cf6c" strokeWidth="2.5" />
    <path
      d="M20 18h24v11c0 7.2-5.4 12.5-12 12.5S20 36.2 20 29V18z"
      fill="url(#trophyGold)"
      stroke="#fffbeb"
      strokeWidth="1.5"
    />
    <path
      d="M20 21h-5c0 5.5 2 9 5 10M44 21h5c0 5.5-2 9-5 10"
      fill="none"
      stroke="#fde047"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <rect x="29" y="41" width="6" height="5.5" rx="1" fill="#d97706" />
    <rect x="22" y="46.5" width="20" height="4.5" rx="2" fill="url(#trophyGold)" stroke="#fffbeb" strokeWidth="0.9" />
    <text
      x="32"
      y="32.5"
      textAnchor="middle"
      fill="#451a03"
      fontSize="12"
      fontWeight="900"
      fontFamily="sans-serif"
    >
      1
    </text>
  </svg>
);

export const QuickEmblemTasks: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 drop-shadow-sm" aria-hidden="true">
    <defs>
      <radialGradient id="emblemTaskBg" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="60%" stopColor="#0284c7" />
        <stop offset="100%" stopColor="#1d4ed8" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#emblemTaskBg)" stroke="#bae6fd" strokeWidth="2" />
    <rect x="19" y="17" width="26" height="31" rx="4" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.5" />
    <rect x="22" y="21" width="20" height="24" rx="2" fill="#ffffff" />
    <rect x="26" y="14" width="12" height="6" rx="2" fill="#94a3b8" />
    <path
      d="M26 33l4.5 4.5L39 28"
      fill="none"
      stroke="#ef4444"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const QuickEmblemFriends: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 drop-shadow-sm" aria-hidden="true">
    <defs>
      <radialGradient id="emblemFriendsBg" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor="#2dd4bf" />
        <stop offset="60%" stopColor="#0d9488" />
        <stop offset="100%" stopColor="#0f172a" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#emblemFriendsBg)" stroke="#99f6e4" strokeWidth="2" />
    <circle cx="24" cy="27" r="6" fill="#fde68a" />
    <circle cx="40" cy="27" r="5.5" fill="#fb7185" />
    <path d="M14 45c0-6.2 4.5-10 10-10s10 3.8 10 10" fill="#f59e0b" stroke="#fff" strokeWidth="1.5" />
    <path d="M31 45c0-5.4 4-9 9-9s9 3.6 9 9" fill="#f43f5e" stroke="#fff" strokeWidth="1.5" />
    <path d="M32 17c1.6-2 4.5-2 5.6 0 1 2-.5 4.5-5.6 7.5-5.1-3-6.6-5.5-5.6-7.5 1.1-2 4-2 5.6 0z" fill="#fda4af" />
  </svg>
);

export const GameIllustration: React.FC<{ game: Exclude<PartyGameType, 'NONE'>; compact?: boolean }> = ({
  game,
  compact = false,
}) => {
  const cls = compact ? 'w-9 h-9' : 'w-20 h-20 sm:w-24 sm:h-24';

  switch (game) {
    case 'WHO_SPY':
      return (
        <svg viewBox="0 0 96 96" className={compact ? 'w-9 h-9' : 'w-24 h-24 sm:w-28 sm:h-28'} aria-hidden="true">
          <circle cx="28" cy="54" r="14" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
          <line x1="38" y1="64" x2="48" y2="74" stroke="rgba(255,255,255,0.22)" strokeWidth="4" strokeLinecap="round" />
          {/* Detective Body */}
          <path d="M24 88c2-18 11-26 26-26s24 8 26 26H24z" fill="#1e293b" />
          <path d="M34 62l16 14 16-14" fill="#334155" />
          {/* Head */}
          <circle cx="50" cy="44" r="15" fill="#fde2c4" />
          {/* Sunglasses */}
          <rect x="37" y="39" width="11" height="7" rx="2.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.2" />
          <rect x="52" y="39" width="11" height="7" rx="2.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.2" />
          <line x1="48" y1="42" x2="52" y2="42" stroke="#e2e8f0" strokeWidth="1.5" />
          {/* Fedora Hat */}
          <ellipse cx="50" cy="31" rx="23" ry="5.5" fill="#334155" />
          <path d="M34 31l4-16c1-2.5 3-3.5 12-3.5s11 1 12 3.5l4 16H34z" fill="#1e293b" />
          <rect x="35" y="25.5" width="30" height="3.5" rx="1" fill="#64748b" />
        </svg>
      );

    case 'TRICKSTER_CAFE':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Card fan in paw */}
          <rect x="10" y="42" width="18" height="24" rx="3" transform="rotate(-14 19 54)" fill="#1e293b" stroke="#fde68a" strokeWidth="1.5" />
          <rect x="18" y="44" width="18" height="24" rx="3" transform="rotate(6 27 56)" fill="#0f172a" stroke="#fff" strokeWidth="1.5" />
          <text x="23" y="59" fontSize="11" fill="#fde047" fontWeight="bold">♠</text>
          {/* Gator dealer */}
          <path d="M34 82c2-16 10-22 22-22s20 6 22 22H34z" fill="#334155" />
          <path d="M40 60l14 14 14-14z" fill="#facc15" />
          <ellipse cx="56" cy="38" rx="18" ry="15" fill="#65a30d" />
          <ellipse cx="44" cy="42" rx="13" ry="8" fill="#84cc16" />
          <rect x="44" y="26" width="22" height="7" rx="3" fill="#f97316" />
          <circle cx="62" cy="34" r="3" fill="#fff" />
          <circle cx="63" cy="34" r="1.5" fill="#0f172a" />
        </svg>
      );

    case 'HIDE_SEEK':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Wall & Doorway */}
          <rect x="36" y="18" width="40" height="58" rx="6" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="2" />
          <rect x="44" y="26" width="26" height="44" rx="4" fill="#f8fafc" />
          {/* Peek shadow character */}
          <circle cx="24" cy="24" r="9" fill="#0f172a" />
          <path d="M14 48c0-9 5-15 10-15s10 6 10 15l-4 14-6-6-6 6-4-14z" fill="#0f172a" />
          {/* Scared Character Eyes */}
          <circle cx="53" cy="40" r="3.5" fill="#0f172a" />
          <circle cx="63" cy="40" r="3.5" fill="#0f172a" />
          <circle cx="54" cy="39" r="1.2" fill="#fff" />
          <circle cx="64" cy="39" r="1.2" fill="#fff" />
          <ellipse cx="58" cy="51" rx="5" ry="6" fill="#334155" />
        </svg>
      );

    case 'SPACE_WEREWOLF':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Spacesuit */}
          <path d="M26 82c2-16 10-22 20-22s18 6 20 22H26z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
          <rect x="38" y="64" width="16" height="10" rx="2" fill="#60a5fa" />
          {/* Wolf Helmet Ears */}
          <polygon points="28,28 33,12 42,24" fill="#f1f5f9" />
          <polygon points="64,28 59,12 50,24" fill="#f1f5f9" />
          {/* Helmet */}
          <circle cx="46" cy="40" r="19" fill="#ffffff" stroke="#c7d2fe" strokeWidth="2" />
          <ellipse cx="47" cy="41" rx="13" ry="10" fill="#2563eb" />
          <circle cx="42" cy="40" r="2.2" fill="#fde047" />
          <circle cx="52" cy="40" r="2.2" fill="#fde047" />
          <path d="M44 45h6" stroke="#93c5fd" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'OH_MY_CARD':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          <rect x="44" y="16" width="28" height="42" rx="5" transform="rotate(14 58 37)" fill="#facc15" stroke="#fff" strokeWidth="2" />
          <rect x="34" y="14" width="28" height="42" rx="5" transform="rotate(4 48 35)" fill="#ef4444" stroke="#fff" strokeWidth="2" />
          <rect x="20" y="18" width="30" height="44" rx="5" transform="rotate(-10 35 40)" fill="#22c55e" stroke="#fff" strokeWidth="2.5" />
          <ellipse cx="35" cy="40" rx="9" ry="14" transform="rotate(-10 35 40)" fill="#fff" opacity="0.92" />
          <path d="M31 38l8-4-2 7 4 3-8 4 2-7z" fill="#16a34a" />
        </svg>
      );

    case 'LUDO':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Board Tile */}
          <ellipse cx="44" cy="68" rx="30" ry="10" fill="#fde68a" stroke="#f59e0b" strokeWidth="2" />
          {/* White Dice */}
          <rect x="46" y="16" width="24" height="24" rx="5" transform="rotate(12 58 28)" fill="#ffffff" stroke="#e2e8f0" strokeWidth="2" />
          <circle cx="54" cy="24" r="2.2" fill="#0f172a" />
          <circle cx="62" cy="32" r="2.2" fill="#0f172a" />
          <circle cx="58" cy="28" r="2.2" fill="#ef4444" />
          {/* Royal Red Ludo Pawn */}
          <path d="M22 66l8-32h12l8 32H22z" fill="#e11d48" stroke="#fda4af" strokeWidth="2" />
          <circle cx="36" cy="27" r="9" fill="#f43f5e" stroke="#fde047" strokeWidth="2" />
          <polygon points="31,20 36,13 41,20" fill="#facc15" />
        </svg>
      );

    case 'DRAW_GUESS':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Sketchpad */}
          <ellipse cx="44" cy="68" rx="28" ry="10" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
          <path d="M28 67c8-4 18 3 28-2" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
          {/* Big Yellow Pencil */}
          <g transform="rotate(32 46 38)">
            <rect x="38" y="14" width="16" height="38" rx="3" fill="#facc15" stroke="#eab308" strokeWidth="1.5" />
            <rect x="38" y="10" width="16" height="8" rx="3" fill="#fb7185" />
            <rect x="38" y="17" width="16" height="4" fill="#cbd5e1" />
            <polygon points="38,52 54,52 46,66" fill="#fde68a" />
            <polygon points="43,60 49,60 46,66" fill="#1e293b" />
          </g>
        </svg>
      );

    case 'BINGO':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          <rect x="18" y="16" width="38" height="46" rx="6" transform="rotate(-8 37 39)" fill="#1d4ed8" stroke="#fff" strokeWidth="2" />
          <rect x="24" y="24" width="26" height="30" rx="3" transform="rotate(-8 37 39)" fill="#60a5fa" />
          {/* Golden 8 Ball */}
          <circle cx="56" cy="56" r="18" fill="#f59e0b" stroke="#fef08a" strokeWidth="2.5" />
          <circle cx="56" cy="56" r="9" fill="#ffffff" />
          <text x="56" y="60" textAnchor="middle" fontSize="11" fontWeight="900" fill="#0f172a">
            8
          </text>
        </svg>
      );

    case 'MIC_GRAB':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          {/* Retro Stage Mic */}
          <rect x="26" y="16" width="22" height="30" rx="11" transform="rotate(-18 37 31)" fill="#334155" stroke="#fde047" strokeWidth="2.5" />
          <line x1="28" y1="26" x2="44" y2="21" stroke="#94a3b8" strokeWidth="2" />
          <line x1="30" y1="33" x2="46" y2="28" stroke="#94a3b8" strokeWidth="2" />
          <path d="M40 46l8 22" stroke="#facc15" strokeWidth="5" strokeLinecap="round" />
          {/* Gift Box */}
          <rect x="46" y="46" width="26" height="22" rx="4" fill="#a855f7" stroke="#fde047" strokeWidth="2" />
          <rect x="44" y="42" width="30" height="7" rx="2" fill="#c084fc" stroke="#fde047" strokeWidth="1.5" />
          <rect x="57" y="42" width="4" height="26" fill="#fde047" />
        </svg>
      );

    case 'TYPING_ARENA':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          <rect x="10" y="24" width="68" height="44" rx="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
          <rect x="17" y="32" width="10" height="8" rx="2" fill="#38bdf8" />
          <rect x="30" y="32" width="10" height="8" rx="2" fill="#94a3b8" />
          <rect x="43" y="32" width="10" height="8" rx="2" fill="#94a3b8" />
          <rect x="56" y="32" width="15" height="8" rx="2" fill="#f59e0b" />
          <rect x="20" y="44" width="10" height="8" rx="2" fill="#94a3b8" />
          <rect x="33" y="44" width="10" height="8" rx="2" fill="#22c55e" />
          <rect x="46" y="44" width="10" height="8" rx="2" fill="#94a3b8" />
          <rect x="59" y="44" width="12" height="8" rx="2" fill="#94a3b8" />
          <rect x="24" y="56" width="40" height="6" rx="3" fill="#e2e8f0" />
          <path d="M56 12l-6 11h7l-4 10 12-13h-7l4-8z" fill="#facc15" />
        </svg>
      );

    case 'WORD_CHAIN':
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          <rect x="12" y="22" width="32" height="32" rx="7" transform="rotate(-8 28 38)" fill="#f8fafc" stroke="#f59e0b" strokeWidth="2.5" />
          <text x="28" y="44" textAnchor="middle" fontSize="18" fontWeight="900" fill="#4f46e5">
            A
          </text>
          <rect x="44" y="34" width="32" height="32" rx="7" transform="rotate(8 60 50)" fill="#facc15" stroke="#ffffff" strokeWidth="2.5" />
          <text x="60" y="56" textAnchor="middle" fontSize="18" fontWeight="900" fill="#0f172a">
            Z
          </text>
          <path d="M36 44c6-6 12-6 16 0" fill="none" stroke="#22d3ee" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'SPATIAL_3D':
    default:
      return (
        <svg viewBox="0 0 88 88" className={cls} aria-hidden="true">
          <ellipse cx="44" cy="64" rx="26" ry="8" fill="#0284c7" opacity="0.45" />
          <rect x="40" y="24" width="8" height="40" rx="4" fill="#facc15" stroke="#fff" strokeWidth="1.5" />
          <ellipse cx="44" cy="40" rx="20" ry="7" fill="none" stroke="#22d3ee" strokeWidth="4" />
          <ellipse cx="44" cy="52" rx="22" ry="7.5" fill="none" stroke="#f43f5e" strokeWidth="4" />
        </svg>
      );
  }
};
