import React, { useEffect, useId, useState } from 'react';

/**
 * Shared synchronized typewriter clock for "R" -> "R G" -> "R G S" write & erase cycle
 * so all RGS brand marks animate smoothly in sync without spawning multiple intervals.
 */
const RGS_TYPE_STEPS = [
  '',
  'R',
  'R G',
  'R G S',
  'R G S',
  'R G S',
  'R G S',
  'R G S',
  'R G',
  'R',
  '',
] as const;

let globalStepIndex = 3;
const stepListeners = new Set<(idx: number) => void>();
let sharedIntervalId: number | null = null;

function ensureSharedTicker() {
  if (typeof window === 'undefined' || sharedIntervalId !== null) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  sharedIntervalId = window.setInterval(() => {
    globalStepIndex = (globalStepIndex + 1) % RGS_TYPE_STEPS.length;
    stepListeners.forEach((cb) => cb(globalStepIndex));
  }, 260);
}

function useRgsTypewriter(animated: boolean): string {
  const [stepIdx, setStepIdx] = useState<number>(animated ? globalStepIndex : 3);

  useEffect(() => {
    if (!animated || typeof window === 'undefined') {
      setStepIdx(3);
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setStepIdx(3);
      return;
    }
    ensureSharedTicker();
    const listener = (idx: number) => setStepIdx(idx);
    stepListeners.add(listener);
    return () => {
      stepListeners.delete(listener);
      if (stepListeners.size === 0 && sharedIntervalId !== null) {
        window.clearInterval(sharedIntervalId);
        sharedIntervalId = null;
      }
    };
  }, [animated]);

  return RGS_TYPE_STEPS[stepIdx] ?? 'R G S';
}

interface RGSEmblemProps {
  size?: number;
  active?: boolean;
  className?: string;
}

/**
 * Luxury Square Crest with inner Chakra-Spinning Star Wheel & 3D Globe-Rotating "RGS" Sphere
 */
export const RGSEmblem: React.FC<RGSEmblemProps> = ({
  size = 28,
  active = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `rgs-sq-rim-${uid}`;
  const coreGradId = `rgs-sq-core-${uid}`;
  const starGradId = `rgs-star-${uid}`;
  const globeGradId = `rgs-globe-${uid}`;

  const rgsFontSize = Math.max(7.5, Math.round(size * 0.25));
  const cornerSize = Math.max(2, Math.round(size * 0.08));

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {/* Layer 1: Architectural Square Frame + Spinning Star Chakra */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block drop-shadow-[0_3px_10px_rgba(245,158,11,0.28)]"
      >
        <defs>
          <linearGradient id={rimGradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <radialGradient id={coreGradId} cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#162244" />
            <stop offset="55%" stopColor="#0D142B" />
            <stop offset="100%" stopColor="#060913" />
          </radialGradient>
          <linearGradient id={starGradId} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <radialGradient id={globeGradId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#0F172A" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.96" />
          </radialGradient>
        </defs>

        {/* Outer Luxury Square Shield */}
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="13"
          fill={`url(#${coreGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.8"
        />

        {/* Inner Precision Square Bevel */}
        <rect
          x="7.5"
          y="7.5"
          width="49"
          height="49"
          rx="9.5"
          stroke={active ? '#38BDF8' : '#64748B'}
          strokeOpacity={active ? '0.4' : '0.25'}
          strokeWidth="1"
        />

        {/* 4 Square Corner Gold Studs */}
        <circle cx="11.5" cy="11.5" r="1.4" fill="#FDE047" opacity="0.85" />
        <circle cx="52.5" cy="11.5" r="1.4" fill="#22D3EE" opacity="0.85" />
        <circle cx="11.5" cy="52.5" r="1.4" fill="#22D3EE" opacity="0.85" />
        <circle cx="52.5" cy="52.5" r="1.4" fill="#FDE047" opacity="0.85" />

        {/* Spinning Star Chakra Wheel Inside Square */}
        <g className={active ? 'animate-rgs-chakra' : undefined}>
          {/* Outer Chakra Track */}
          <circle
            cx="32"
            cy="32"
            r="22.5"
            stroke={`url(#${starGradId})`}
            strokeOpacity="0.55"
            strokeWidth="1.2"
            strokeDasharray="3.5 2.5"
          />

          {/* 8-Point Major Celestial Star Rays */}
          <path
            d="M32 7.5 L35.2 24.4 L49.3 14.7 L39.6 28.8 L56.5 32 L39.6 35.2 L49.3 49.3 L35.2 39.6 L32 56.5 L28.8 39.6 L14.7 49.3 L24.4 35.2 L7.5 32 L24.4 28.8 L14.7 14.7 L28.8 24.4 Z"
            fill={`url(#${starGradId})`}
            fillOpacity="0.22"
            stroke={`url(#${starGradId})`}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />

          {/* 8 Chakra Spokes */}
          <g stroke="#FDE047" strokeOpacity="0.7" strokeWidth="1.1" strokeLinecap="round">
            <line x1="32" y1="12" x2="32" y2="52" />
            <line x1="12" y1="32" x2="52" y2="32" />
            <line x1="17.9" y1="17.9" x2="46.1" y2="46.1" />
            <line x1="46.1" y1="17.9" x2="17.9" y2="46.1" />
          </g>

          {/* 8 Chakra Rim Jewels */}
          <circle cx="32" cy="9.5" r="1.5" fill="#FEF08A" />
          <circle cx="54.5" cy="32" r="1.5" fill="#22D3EE" />
          <circle cx="32" cy="54.5" r="1.5" fill="#FEF08A" />
          <circle cx="9.5" cy="32" r="1.5" fill="#22D3EE" />
        </g>

        {/* Counter-Rotating Inner Filigree Ring */}
        <g className={active ? 'animate-rgs-chakra-reverse' : undefined}>
          <circle
            cx="32"
            cy="32"
            r="15.5"
            stroke="#22D3EE"
            strokeOpacity="0.45"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
        </g>

        {/* Central 3D Globe Base Sphere with Latitude & Meridian Wireframe */}
        <circle
          cx="32"
          cy="32"
          r="12.6"
          fill={`url(#${globeGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="1.35"
        />
        <ellipse
          cx="32"
          cy="32"
          rx="12.4"
          ry="4.8"
          stroke="#38BDF8"
          strokeOpacity="0.35"
          strokeWidth="0.85"
        />
        <ellipse
          cx="32"
          cy="32"
          rx="5.4"
          ry="12.4"
          stroke="#F59E0B"
          strokeOpacity="0.35"
          strokeWidth="0.85"
        />
      </svg>

      {/* Layer 2: Dual-Faced 3D Y-Axis Globe-Spinning "RGS" Medallion */}
      <div className="rgs-globe-stage absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          style={{ width: size * 0.62, height: size * 0.62 }}
          className={`relative flex items-center justify-center ${active ? 'animate-rgs-globe' : ''}`}
        >
          {/* Front Globe Face */}
          <span
            style={{ fontSize: rgsFontSize, borderRadius: cornerSize }}
            className="rgs-globe-face absolute inset-0 flex items-center justify-center font-display font-black tracking-[0.06em] leading-none bg-gradient-to-r from-amber-200 via-yellow-300 to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
          >
            RGS
          </span>
          {/* Back Globe Face (keeps RGS crisp & forward-facing on full 360° Y-spin) */}
          <span
            style={{ fontSize: rgsFontSize, borderRadius: cornerSize }}
            className="rgs-globe-face-back absolute inset-0 flex items-center justify-center font-display font-black tracking-[0.06em] leading-none bg-gradient-to-r from-cyan-300 via-amber-200 to-yellow-300 bg-clip-text text-transparent drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
          >
            RGS
          </span>
        </div>
      </div>
    </div>
  );
};

interface RGSWordmarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  framed?: boolean;
  animated?: boolean;
  className?: string;
}

/**
 * Animated RGS logo-type wordmark: writes & erases "R -> R G -> R G S" letter-by-letter
 * inside a layout-locked grid cell so adjacent elements never shift horizontally.
 */
export const RGSWordmark: React.FC<RGSWordmarkProps> = ({
  size = 'sm',
  framed = true,
  animated = true,
  className = '',
}) => {
  const typedText = useRgsTypewriter(animated);

  const sizeStyles = {
    xs: 'text-[10px] tracking-[0.14em] px-1.5 py-0.5',
    sm: 'text-xs tracking-[0.16em] px-2 py-0.5',
    md: 'text-sm tracking-[0.18em] px-2.5 py-1',
    lg: 'text-xl sm:text-2xl tracking-[0.22em] px-3.5 py-1',
  }[size];

  const unframedTextSize = {
    xs: 'text-[10px] tracking-[0.14em]',
    sm: 'text-xs tracking-[0.16em]',
    md: 'text-base tracking-[0.18em]',
    lg: 'text-2xl sm:text-3xl tracking-[0.22em]',
  }[size];

  const content = (
    <span className="relative inline-grid items-center justify-items-start" aria-label="RGS">
      {/* Invisible sizer keeps exact width constant during write/erase */}
      <span className="invisible select-none col-start-1 row-start-1 inline-flex items-center pr-1" aria-hidden="true">
        R G S
      </span>
      <span className="col-start-1 row-start-1 inline-flex items-center">
        <span
          className={
            framed
              ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-cyan-300 bg-clip-text text-transparent'
              : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-500 dark:from-amber-300 dark:via-yellow-200 dark:to-cyan-300 bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]'
          }
        >
          {typedText}
        </span>
        {animated && (
          <span
            aria-hidden="true"
            className="inline-block w-[2px] h-[0.95em] ml-[1px] rounded-full bg-cyan-400 dark:bg-cyan-300 animate-rgs-caret shrink-0"
          />
        )}
      </span>
    </span>
  );

  if (!framed) {
    return (
      <span
        className={`inline-flex items-center font-display font-black uppercase whitespace-nowrap ${unframedTextSize} ${className}`}
      >
        {content}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-gradient-to-br from-slate-950 via-[#11182f] to-slate-900 border border-amber-400/50 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] font-display font-black uppercase leading-none whitespace-nowrap shrink-0 ${sizeStyles} ${className}`}
    >
      {content}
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
 * Full RAINAKSH GAMING SYSTEM (RGS) animated luxury brand lockup:
 * Square Crest (with Chakra Star + Globe-Spin RGS) + Shimmering Platform Name + Type-and-Erase R G S
 */
export const RGSBrandLogo: React.FC<RGSBrandLogoProps> = ({
  variant = 'inline',
  darkSurface = false,
  subtitle,
  className = '',
}) => {
  const titleGradientClass = darkSurface
    ? 'bg-gradient-to-r from-white via-amber-200 to-cyan-300 bg-clip-text text-transparent animate-rgs-name-shine'
    : 'bg-gradient-to-r from-slate-900 via-amber-600 to-cyan-600 dark:from-white dark:via-amber-200 dark:to-cyan-300 bg-clip-text text-transparent animate-rgs-name-shine';

  if (variant === 'hero') {
    return (
      <div className={`inline-flex flex-col items-start gap-2.5 ${className}`}>
        <div className="flex items-center gap-3">
          <RGSEmblem size={56} />
          <div className="min-w-0">
            <div
              className={`font-display text-base sm:text-xl font-black tracking-[0.06em] uppercase leading-tight ${titleGradientClass}`}
            >
              RAINAKSH GAMING SYSTEM
            </div>
            <div className="mt-1.5 flex items-center gap-2">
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
        <RGSEmblem size={40} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-display text-sm sm:text-base font-black tracking-[0.06em] uppercase truncate ${titleGradientClass}`}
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
        <RGSEmblem size={30} />
        <span
          className={`font-display text-xs font-black tracking-[0.05em] uppercase whitespace-nowrap truncate ${titleGradientClass}`}
        >
          RAINAKSH GAMING SYSTEM
        </span>
        <RGSWordmark size="xs" />
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <RGSEmblem size={24} />
      <span
        className={`font-display font-extrabold tracking-[0.05em] uppercase text-xs sm:text-sm whitespace-nowrap ${titleGradientClass}`}
      >
        RAINAKSH GAMING SYSTEM
      </span>
      <RGSWordmark size="xs" />
    </span>
  );
};
