import React from 'react';

interface AvatarFrameBadgeProps {
  name: string;
  frameId?: string;
  skinTone?: string;
  hairColor?: string;
  outfitColor?: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
  isSpeaking?: boolean;
}

const FRAME_STYLES: Record<string, { border: string; outer: string; label: string }> = {
  frame_bronze: { border: '#b45309', outer: '#78350f', label: 'Bronze' },
  frame_cobalt: { border: '#1877F2', outer: '#06b6d4', label: 'Cobalt' },
  frame_gold: { border: '#eab308', outer: '#f59e0b', label: 'Gold' },
  frame_emerald: { border: '#10b981', outer: '#059669', label: 'Emerald' },
  frame_celestial: { border: '#a855f7', outer: '#38bdf8', label: 'Celestial' },
  frame_phoenix: { border: '#f97316', outer: '#dc2626', label: 'Phoenix' },
  frame_unicorn: { border: '#ec4899', outer: '#38bdf8', label: 'Rainbow Unicorn' },
  frame_foxie: { border: '#f97316', outer: '#fbbf24', label: 'Foxie' },
  frame_bubble_tea: { border: '#14b8a6', outer: '#a78bfa', label: 'Iced Bubble Tea' },
  frame_rose_scepter: { border: '#e11d48', outer: '#fbbf24', label: 'Rose Scepter' },
  frame_royal_crest: { border: '#f59e0b', outer: '#1877F2', label: 'RAINAKSH GAMING SYSTEM (RGS) Custom Crest' },
};

const SIZE_MAP = {
  xs: { box: 32, font: 'text-xs' },
  sm: { box: 40, font: 'text-sm' },
  md: { box: 52, font: 'text-base' },
  lg: { box: 68, font: 'text-xl' },
  xl: { box: 88, font: 'text-2xl' },
  xxl: { box: 116, font: 'text-3xl' },
};

export const AvatarFrameBadge: React.FC<AvatarFrameBadgeProps> = ({
  name,
  frameId = 'frame_bronze',
  skinTone = '#d99b78',
  hairColor = '#1e293b',
  outfitColor = '#2563eb',
  photoUrl,
  size = 'md',
  isSpeaking = false,
}) => {
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const style = FRAME_STYLES[frameId] || FRAME_STYLES.frame_bronze;
  const dims = SIZE_MAP[size];
  const initial = (name || 'P').trim().charAt(0).toUpperCase();
  const normalizedUrl = (photoUrl || '').trim();
  const hasPhoto =
    !imgError &&
    Boolean(
      normalizedUrl &&
        (normalizedUrl.startsWith('data:image/') ||
          normalizedUrl.startsWith('https://') ||
          normalizedUrl.startsWith('http://'))
    );

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: dims.box, height: dims.box }}
    >
      {hasPhoto && (
        <img
          src={normalizedUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute rounded-full object-cover"
          style={{ width: '78%', height: '78%' }}
        />
      )}
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full relative z-10 pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`grad-${frameId}-${size}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={style.border} />
            <stop offset="100%" stopColor={style.outer} />
          </linearGradient>
        </defs>

        {/* Outer speaking halo when mic active */}
        {isSpeaking && (
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke="#10b981"
            strokeWidth="3"
            opacity="0.85"
          />
        )}

        {/* Frame perimeter ring */}
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke={`url(#grad-${frameId}-${size})`}
          strokeWidth="6"
        />

        {/* Crown/crest notch for higher tier frames */}
        {(frameId === 'frame_gold' ||
          frameId === 'frame_phoenix' ||
          frameId === 'frame_emerald' ||
          frameId === 'frame_celestial' ||
          frameId === 'frame_unicorn' ||
          frameId === 'frame_rose_scepter' ||
          frameId === 'frame_royal_crest') && (
          <polygon
            points="50,2 56,11 44,11"
            fill={style.border}
          />
        )}

        {!hasPhoto && (
          <>
            {/* Inner backdrop */}
            <circle cx="50" cy="50" r="39" fill={outfitColor} opacity="0.22" />
            {/* Stylized bust */}
            <path d="M22,82 C25,64 75,64 78,82 Z" fill={outfitColor} />
            <circle cx="50" cy="44" r="17" fill={skinTone} />
            <path d="M33,40 C34,25 66,25 67,40 C62,32 38,32 33,40 Z" fill={hairColor} />
          </>
        )}
      </svg>
      <span
        className={`sr-only ${dims.font}`}
      >
        {initial}
      </span>
    </div>
  );
};
