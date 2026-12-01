export type WallpaperPresetId =
  | 'royal_aurora'
  | 'cyber_grid'
  | 'golden_arena'
  | 'emerald_nexus'
  | 'starlight_cosmic';

export type WallpaperMotionStyle = 'aurora' | 'particles' | 'grid' | 'waves';

export interface WallpaperSettings {
  enabled: boolean;
  preset: WallpaperPresetId;
  motionStyle: WallpaperMotionStyle;
  speed: number; // 0.5 to 2.0
  density: number; // 0.5 to 1.5
  glowIntensity: number; // 0.2 to 1.0
  accentColor: string;
  customImageDataUrl: string;
}

export interface WallpaperPresetMeta {
  id: WallpaperPresetId;
  name: string;
  subtitle: string;
  primaryHex: string;
  secondaryHex: string;
  gradientClass: string;
  defaultMotion: WallpaperMotionStyle;
}

export const WALLPAPER_PRESETS: WallpaperPresetMeta[] = [
  {
    id: 'royal_aurora',
    name: 'Royal Aurora',
    subtitle: 'Midnight cobalt & aurora teal drifts',
    primaryHex: '#06b6d4',
    secondaryHex: '#f59e0b',
    gradientClass: 'from-slate-950 via-[#0e1b3c] to-[#071525]',
    defaultMotion: 'aurora',
  },
  {
    id: 'cyber_grid',
    name: 'Cyber Neon Grid',
    subtitle: 'Perspective pulse horizon & cyan telemetry',
    primaryHex: '#22d3ee',
    secondaryHex: '#3b82f6',
    gradientClass: 'from-[#060913] via-[#0d1730] to-[#07192c]',
    defaultMotion: 'grid',
  },
  {
    id: 'golden_arena',
    name: 'Golden Rainaksh',
    subtitle: 'Warm championship amber embers & velvet',
    primaryHex: '#f59e0b',
    secondaryHex: '#fb923c',
    gradientClass: 'from-[#16100a] via-[#27180c] to-[#110c08]',
    defaultMotion: 'particles',
  },
  {
    id: 'emerald_nexus',
    name: 'Emerald Nexus',
    subtitle: 'Jade fluid harmonics & emerald streams',
    primaryHex: '#10b981',
    secondaryHex: '#06b6d4',
    gradientClass: 'from-[#071512] via-[#0c2620] to-[#061318]',
    defaultMotion: 'waves',
  },
  {
    id: 'starlight_cosmic',
    name: 'Starlight Cosmic',
    subtitle: 'Deep space stardust & orbital constellation',
    primaryHex: '#a78bfa',
    secondaryHex: '#38bdf8',
    gradientClass: 'from-[#090814] via-[#13112b] to-[#091224]',
    defaultMotion: 'particles',
  },
];

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  enabled: true,
  preset: 'royal_aurora',
  motionStyle: 'aurora',
  speed: 1,
  density: 1,
  glowIntensity: 0.65,
  accentColor: '#22d3ee',
  customImageDataUrl: '',
};

const STORAGE_KEY = 'rgs_live_wallpaper_settings_v1';
export const WALLPAPER_CHANGED_EVENT = 'rgs-wallpaper-changed';

export function loadWallpaperSettings(): WallpaperSettings {
  if (typeof window === 'undefined') return DEFAULT_WALLPAPER_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WALLPAPER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WallpaperSettings>;
    const validPreset = WALLPAPER_PRESETS.some((p) => p.id === parsed.preset)
      ? (parsed.preset as WallpaperPresetId)
      : DEFAULT_WALLPAPER_SETTINGS.preset;
    const validMotion: WallpaperMotionStyle =
      parsed.motionStyle === 'aurora' ||
      parsed.motionStyle === 'particles' ||
      parsed.motionStyle === 'grid' ||
      parsed.motionStyle === 'waves'
        ? parsed.motionStyle
        : DEFAULT_WALLPAPER_SETTINGS.motionStyle;
    return {
      enabled: parsed.enabled !== false,
      preset: validPreset,
      motionStyle: validMotion,
      speed: typeof parsed.speed === 'number' ? Math.min(2, Math.max(0.5, parsed.speed)) : 1,
      density: typeof parsed.density === 'number' ? Math.min(1.5, Math.max(0.5, parsed.density)) : 1,
      glowIntensity:
        typeof parsed.glowIntensity === 'number'
          ? Math.min(1, Math.max(0.2, parsed.glowIntensity))
          : 0.65,
      accentColor:
        typeof parsed.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor)
          ? parsed.accentColor
          : '#22d3ee',
      customImageDataUrl:
        typeof parsed.customImageDataUrl === 'string' &&
        parsed.customImageDataUrl.startsWith('data:image/')
          ? parsed.customImageDataUrl
          : '',
    };
  } catch {
    return DEFAULT_WALLPAPER_SETTINGS;
  }
}

export function saveWallpaperSettings(next: WallpaperSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(WALLPAPER_CHANGED_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota errors
  }
}
