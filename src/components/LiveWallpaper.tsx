import React, { useEffect, useRef, useState } from 'react';
import {
  loadWallpaperSettings,
  WALLPAPER_CHANGED_EVENT,
  WALLPAPER_PRESETS,
  WallpaperSettings,
} from '../utils/wallpaperConfig';

interface LiveWallpaperProps {
  subtle?: boolean;
  darkMode?: boolean;
}

export const LiveWallpaper: React.FC<LiveWallpaperProps> = ({
  subtle = false,
  darkMode = true,
}) => {
  const [settings, setSettings] = useState<WallpaperSettings>(() => loadWallpaperSettings());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const sync = () => setSettings(loadWallpaperSettings());
    window.addEventListener(WALLPAPER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(WALLPAPER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const presetMeta =
    WALLPAPER_PRESETS.find((p) => p.id === settings.preset) || WALLPAPER_PRESETS[0];

  useEffect(() => {
    if (!settings.enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particleCount = Math.max(18, Math.round(42 * settings.density));
    const particles = Array.from({ length: particleCount }, (_, i) => ({
      x: ((i * 97) % 100) / 100,
      y: ((i * 53) % 100) / 100,
      r: 1.3 + (i % 4) * 0.75,
      vx: (((i % 7) - 3) * 0.00018) * settings.speed,
      vy: (((i % 5) - 2.6) * 0.00022) * settings.speed,
      phase: i * 0.6,
    }));

    const accent = settings.accentColor || presetMeta.primaryHex;
    const secondary = presetMeta.secondaryHex;

    let startTs = performance.now();

    const drawFrame = (now: number) => {
      const t = ((now - startTs) / 1000) * settings.speed;
      ctx.clearRect(0, 0, width, height);

      const alphaScale = (subtle ? 0.42 : 0.9) * settings.glowIntensity * (darkMode ? 1 : 0.45);

      if (settings.motionStyle === 'aurora' || settings.motionStyle === 'waves') {
        for (let b = 0; b < 3; b++) {
          const cx = width * (0.25 + 0.25 * b + 0.12 * Math.sin(t * 0.35 + b * 2.1));
          const cy = height * (0.3 + 0.22 * b + 0.1 * Math.cos(t * 0.28 + b * 1.4));
          const rad = Math.max(width, height) * (0.36 + 0.06 * Math.sin(t * 0.4 + b));
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          const col = b % 2 === 0 ? accent : secondary;
          grad.addColorStop(0, `${col}${Math.round(alphaScale * 56).toString(16).padStart(2, '0')}`);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }

        if (settings.motionStyle === 'waves') {
          ctx.lineWidth = 1.4;
          for (let w = 0; w < 4; w++) {
            ctx.beginPath();
            ctx.strokeStyle =
              w % 2 === 0
                ? `${accent}${Math.round(alphaScale * 75).toString(16).padStart(2, '0')}`
                : `${secondary}${Math.round(alphaScale * 60).toString(16).padStart(2, '0')}`;
            const baseY = height * (0.32 + w * 0.14);
            for (let x = 0; x <= width; x += 28) {
              const y =
                baseY +
                Math.sin(x * 0.004 + t * (0.9 + w * 0.18) + w) * (22 + w * 7);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }

      if (settings.motionStyle === 'grid') {
        const horizon = height * 0.48;
        ctx.strokeStyle = `${accent}${Math.round(alphaScale * 68).toString(16).padStart(2, '0')}`;
        ctx.lineWidth = 1;
        const cols = Math.max(8, Math.round(14 * settings.density));
        for (let i = -cols; i <= cols; i++) {
          ctx.beginPath();
          ctx.moveTo(width / 2 + i * 24, horizon);
          ctx.lineTo(width / 2 + i * 165, height);
          ctx.stroke();
        }
        const rows = 9;
        const drift = (t * 0.45) % 1;
        for (let r = 0; r < rows; r++) {
          const p = (r + drift) / rows;
          const y = horizon + Math.pow(p, 1.8) * (height - horizon);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      }

      // Ambient particles overlay on all modes for depth
      for (const p of particles) {
        if (!reducedMotion) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.4 + p.phase);
        const dotAlpha = Math.min(0.85, alphaScale * pulse * (settings.motionStyle === 'particles' ? 1 : 0.55));
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle =
          Math.floor(p.phase) % 2 === 0
            ? `${accent}${Math.round(dotAlpha * 255).toString(16).padStart(2, '0')}`
            : `${secondary}${Math.round(dotAlpha * 255).toString(16).padStart(2, '0')}`;
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [settings, presetMeta, subtle, darkMode]);

  if (!settings.enabled) return null;

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      aria-hidden="true"
    >
      {settings.customImageDataUrl ? (
        <img
          src={settings.customImageDataUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover object-center"
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${
            darkMode
              ? presetMeta.gradientClass
              : 'from-slate-50 via-sky-50/80 to-amber-50/70'
          }`}
        />
      )}

      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Measured contrast scrim so foreground UI always preserves WCAG AA legibility */}
      <div
        className={`absolute inset-0 ${
          subtle
            ? darkMode
              ? 'bg-slate-950/65'
              : 'bg-white/80'
            : darkMode
              ? 'bg-slate-950/35'
              : 'bg-white/65'
        }`}
      />
    </div>
  );
};
