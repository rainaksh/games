import React, { useId } from 'react';

interface RGSEmblemProps {
  size?: number;
  active?: boolean;
  className?: string;
}

/**
 * Hexagonal Royal-Esports Shield Crest with sculpted RGS monogram
 */
export const RGSEmblem: React.FC<RGSEmblemProps> = ({
  size = 28,
  active = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `rgs-rim-${uid}`;
  const coreGradId = `rgs-core-${uid}`;
  const textGradId = `rgs-txt-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rimGradId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id={coreGradId} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="55%" stopColor="#131B36" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
        <linearGradient id={textGradId} x1="16" y1="22" x2="48" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>

      {/* Outer Hexagonal Crest */}
      <path
        d="M32 3L57 16.5V43.5L32 61L7 43.5V16.5L32 3Z"
        fill={`url(#${coreGradId})`}
        stroke={`url(#${rimGradId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Inner Precision Bevel Frame */}
      <path
        d="M32 8.5L52 19.5V41L32 55.2L12 41V19.5L32 8.5Z"
        stroke={active ? '#38BDF8' : '#64748B'}
        strokeOpacity={active ? '0.45' : '0.3'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Royal Top Crown Chevron */}
      <path
        d="M23 17.5L28 13.5L32 16.5L36 13.5L41 17.5"
        stroke="#FACC15"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sculpted RGS Monogram inside Crest */}
      <text
        x="32"
        y="38.5"
        textAnchor="middle"
        fill={`url(#${textGradId})`}
        fontFamily="'Outfit', system-ui, sans-serif"
        fontWeight="900"
        fontSize="16.5"
        letterSpacing="1.6"
      >
        RGS
      </text>

      {/* Bottom Precision Accent Bar */}
      <path
        d="M22 45.5H42"
        stroke={`url(#${rimGradId})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

interface RGSWordmarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  framed?: boolean;
  className?: string;
}

/**
 * Sculpted metallic-gradient RGS logo-type wordmark
 */
export const RGSWordmark: React.FC<RGSWordmarkProps> = ({
  size = 'sm',
  framed = true,
  className = '',
}) => {
  const sizeStyles = {
    xs: 'text-[10px] tracking-[0.16em] px-1.5 py-0.5',
    sm: 'text-xs tracking-[0.18em] px-2 py-0.5',
    md: 'text-sm tracking-[0.2em] px-2.5 py-1',
    lg: 'text-xl sm:text-2xl tracking-[0.24em] px-3.5 py-1',
  }[size];

  if (!framed) {
    return (
      <span
        className={`inline-block font-display font-black uppercase bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-500 dark:from-amber-300 dark:via-yellow-200 dark:to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)] whitespace-nowrap ${
          size === 'xs'
            ? 'text-[11px] tracking-[0.16em]'
            : size === 'sm'
              ? 'text-xs tracking-[0.18em]'
              : size === 'md'
                ? 'text-base tracking-[0.2em]'
                : 'text-2xl sm:text-3xl tracking-[0.24em]'
        } ${className}`}
      >
        RGS
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-gradient-to-br from-slate-950 via-[#11182f] to-slate-900 border border-amber-400/50 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] font-display font-black uppercase leading-none whitespace-nowrap shrink-0 ${sizeStyles} ${className}`}
    >
      <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-300 bg-clip-text text-transparent">
        RGS
      </span>
    </span>
  );
};

interface RGSBrandLogoProps {
  variant?: 'hero' | 'header' | 'inline' | 'banner';
  darkSurface?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Full RAINAKSH GAMING SYSTEM (RGS) luxury brand lockup
 */
export const RGSBrandLogo: React.FC<RGSBrandLogoProps> = ({
  variant = 'inline',
  darkSurface = false,
  subtitle,
  className = '',
}) => {
  if (variant === 'hero') {
    return (
      <div className={`inline-flex flex-col items-start gap-2.5 ${className}`}>
        <div className="flex items-center gap-3">
          <RGSEmblem size={52} />
          <div className="min-w-0">
            <div
              className={`font-display text-lg sm:text-2xl font-black tracking-[0.06em] uppercase leading-tight ${
                darkSurface ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              RAINAKSH GAMING SYSTEM
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="h-[1.5px] w-6 bg-gradient-to-r from-amber-400 to-cyan-400 rounded-full" />
              <RGSWordmark size="md" />
              <span className="h-[1.5px] w-10 bg-gradient-to-r from-cyan-400 to-transparent rounded-full" />
            </div>
          </div>
        </div>
        {subtitle && (
          <p className={`text-xs sm:text-sm ${darkSurface ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
            {subtitle}
          </p>
        )}
      </div>
    );
  }

  if (variant === 'banner') {
    return (
      <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
        <RGSEmblem size={36} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-display text-sm sm:text-base font-extrabold tracking-[0.06em] uppercase truncate ${
                darkSurface ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}
            >
              RAINAKSH GAMING SYSTEM
            </span>
            <RGSWordmark size="sm" />
          </div>
          {subtitle && (
            <div className={`text-[11px] truncate ${darkSurface ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'header') {
    return (
      <div className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
        <RGSEmblem size={26} />
        <span
          className={`font-display text-xs font-extrabold tracking-[0.06em] uppercase whitespace-nowrap truncate ${
            darkSurface ? 'text-white' : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          RAINAKSH GAMING SYSTEM
        </span>
        <RGSWordmark size="xs" />
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <RGSEmblem size={20} />
      <span
        className={`font-display font-extrabold tracking-[0.05em] uppercase text-xs sm:text-sm whitespace-nowrap ${
          darkSurface ? 'text-white' : 'text-slate-900 dark:text-white'
        }`}
      >
        RAINAKSH GAMING SYSTEM
      </span>
      <RGSWordmark size="xs" />
    </span>
  );
};
