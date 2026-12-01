import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import {
  DEFAULT_WALLPAPER_SETTINGS,
  loadWallpaperSettings,
  saveWallpaperSettings,
  WALLPAPER_PRESETS,
  WallpaperMotionStyle,
  WallpaperSettings,
} from '../utils/wallpaperConfig';
import { audioFx } from '../utils/audioFx';

interface WallpaperCustomizerModalProps {
  open: boolean;
  onClose: () => void;
}

const ACCENT_SWATCHES = [
  '#22d3ee',
  '#f59e0b',
  '#3b82f6',
  '#10b981',
  '#a78bfa',
  '#fb7185',
];

const MOTION_OPTIONS: { id: WallpaperMotionStyle; label: string }[] = [
  { id: 'aurora', label: 'Aurora Drift' },
  { id: 'particles', label: 'Particle Orbit' },
  { id: 'grid', label: 'Cyber Grid' },
  { id: 'waves', label: 'Wave Harmonics' },
];

export const WallpaperCustomizerModal: React.FC<WallpaperCustomizerModalProps> = ({
  open,
  onClose,
}) => {
  const [settings, setSettings] = useState<WallpaperSettings>(() => loadWallpaperSettings());
  const [uploadNote, setUploadNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSettings(loadWallpaperSettings());
      setUploadNote('');
    }
  }, [open]);

  if (!open) return null;

  const updateSettings = (patch: Partial<WallpaperSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveWallpaperSettings(next);
      return next;
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadNote('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > 1_800_000) {
      setUploadNote('Image must be under 1.8 MB for smooth browser storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        audioFx.coin();
        updateSettings({ customImageDataUrl: reader.result, enabled: true });
        setUploadNote('Custom wallpaper photo applied!');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Live Wallpaper & Background Studio"
    >
      <div className="w-full max-w-xl rounded-3xl border border-cyan-500/35 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Atmospheric Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-[#101e40] to-[#081c2b] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">Live Wallpaper Studio</h2>
              <p className="text-[11px] text-cyan-200/80 truncate">
                Customize animated themes, speed, glow &amp; backdrop photo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            aria-label="Close Live Wallpaper Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-xs">
          {/* Enable Toggle & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <label className="inline-flex items-center gap-2.5 cursor-pointer font-bold text-sm text-slate-900 dark:text-white">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => {
                  audioFx.tap();
                  updateSettings({ enabled: e.target.checked });
                }}
                className="w-4 h-4 accent-cyan-500 rounded"
              />
              <span>Enable Live Animated Wallpaper</span>
            </label>

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                saveWallpaperSettings(DEFAULT_WALLPAPER_SETTINGS);
                setSettings(DEFAULT_WALLPAPER_SETTINGS);
                setUploadNote('Reset to Royal Aurora defaults.');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold min-h-[36px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>

          {/* 5 Presets */}
          <div className="space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-200">
              Select Signature Theme
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {WALLPAPER_PRESETS.map((preset) => {
                const active = settings.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      audioFx.tap();
                      updateSettings({
                        preset: preset.id,
                        motionStyle: preset.defaultMotion,
                        accentColor: preset.primaryHex,
                        enabled: true,
                      });
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-3 min-h-[56px] ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500/40'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${preset.gradientClass} border border-white/20 shrink-0 flex items-center justify-center`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: preset.primaryHex }}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-white truncate">
                        {preset.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Motion Style */}
          <div className="space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-200">Motion Effect</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MOTION_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    updateSettings({ motionStyle: m.id, enabled: true });
                  }}
                  className={`py-2 px-3 rounded-xl border font-bold transition-colors min-h-[40px] whitespace-nowrap ${
                    settings.motionStyle === m.id
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Accent Swatches */}
          <div className="space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-200">Accent Glow Color</div>
            <div className="flex flex-wrap items-center gap-2.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    updateSettings({ accentColor: hex });
                  }}
                  className={`w-9 h-9 rounded-full border-2 transition-transform ${
                    settings.accentColor.toLowerCase() === hex.toLowerCase()
                      ? 'scale-110 border-white ring-2 ring-cyan-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Select accent color ${hex}`}
                />
              ))}
            </div>
          </div>

          {/* Sliders: Speed, Density, Glow */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <label className="space-y-1.5 block">
              <div className="flex justify-between font-bold">
                <span>Speed</span>
                <span className="tabular-nums text-cyan-500">{settings.speed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={settings.speed}
                onChange={(e) => updateSettings({ speed: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <div className="flex justify-between font-bold">
                <span>Density</span>
                <span className="tabular-nums text-cyan-500">{Math.round(settings.density * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.1}
                value={settings.density}
                onChange={(e) => updateSettings({ density: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1.5 block">
              <div className="flex justify-between font-bold">
                <span>Glow</span>
                <span className="tabular-nums text-cyan-500">{Math.round(settings.glowIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={settings.glowIntensity}
                onChange={(e) => updateSettings({ glowIntensity: Number(e.target.value) })}
                className="w-full accent-cyan-500"
              />
            </label>
          </div>

          {/* Optional Custom Backdrop Image Upload */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-cyan-500 font-bold min-h-[40px]"
              >
                <ImagePlus className="w-4 h-4 text-cyan-500" />
                <span>Upload Custom Photo</span>
              </button>
              {settings.customImageDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({ customImageDataUrl: '' });
                    setUploadNote('Removed custom photo backdrop.');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-500 font-bold min-h-[40px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Photo</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rgs-btn-3d px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold min-h-[40px]"
            >
              Done
            </button>
          </div>

          {uploadNote && (
            <div className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
              {uploadNote}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
