import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Sparkles } from 'lucide-react';
import { HomePromoSlide, isSafeHttpUrl } from '../types/ioisplay';
import { RGS_SHOWCASE_SLIDES, RGSShowcaseSlideItem } from '../assets/mediaCatalog';
import { RGSEmblem } from './RGSBrandLogo';
import { audioFx } from '../utils/audioFx';

interface RGSShowcaseSliderProps {
  promoSlides?: HomePromoSlide[];
  onSlideAction?: (slide: RGSShowcaseSlideItem) => void;
  aspectClassName?: string;
  compact?: boolean;
  includeBuiltInSlides?: boolean;
  autoAdvanceMs?: number;
  className?: string;
}

export function isRenderableImageUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:image/')) {
    // Require genuine base64 payload beyond header prefix
    return clean.length > 40 && clean.includes('base64,');
  }
  return (
    clean.startsWith('/') ||
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('blob:')
  );
}

export const RGSShowcaseSlider: React.FC<RGSShowcaseSliderProps> = ({
  promoSlides = [],
  onSlideAction,
  aspectClassName = 'aspect-[16/9]',
  compact = false,
  includeBuiltInSlides = true,
  autoAdvanceMs = 5200,
  className = '',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenMap, setBrokenMap] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const slides: RGSShowcaseSlideItem[] = useMemo(() => {
    const adminSlides: RGSShowcaseSlideItem[] = promoSlides
      .filter((s) => s.active && isRenderableImageUrl(s.imageDataUrl))
      .sort((a, b) => a.slot - b.slot)
      .map((s) => ({
        id: `admin_${s.id}_${s.slot}`,
        title: s.title || `RGS Official Spotlight #${s.slot}`,
        subtitle: isSafeHttpUrl(s.linkUrl)
          ? 'Tap to open highlighted RGS link'
          : 'Featured Highlight published by RGS Admin',
        tag: `Spotlight #${s.slot}`,
        accent: '#f59e0b',
        imageUrl: s.imageDataUrl,
        actionTarget: isSafeHttpUrl(s.linkUrl) ? 'EXTERNAL' : undefined,
        linkUrl: isSafeHttpUrl(s.linkUrl) ? s.linkUrl : undefined,
      }));

    const combined = includeBuiltInSlides
      ? [...adminSlides, ...RGS_SHOWCASE_SLIDES]
      : adminSlides;

    return combined.filter((item) => isRenderableImageUrl(item.imageUrl));
  }, [promoSlides, includeBuiltInSlides]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  useEffect(() => {
    if (slides.length <= 1 || autoAdvanceMs <= 0) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, autoAdvanceMs);
    return () => window.clearInterval(timer);
  }, [slides.length, autoAdvanceMs]);

  if (slides.length === 0) return null;

  const current = slides[activeIndex] || slides[0];
  const isBroken = Boolean(brokenMap[current.id]);

  const goPrev = () => {
    audioFx.tap();
    setActiveIndex((i) => (i - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    audioFx.tap();
    setActiveIndex((i) => (i + 1) % slides.length);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) > 36) {
      if (dx > 0) goPrev();
      else goNext();
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950 shadow-lg select-none group ${aspectClassName} ${className}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="RAINAKSH GAMING SYSTEM Showcase Slider"
    >
      {/* Background image or resilient RGS crest fallback */}
      {!isBroken ? (
        <img
          key={current.id}
          src={current.imageUrl}
          alt={current.title}
          referrerPolicy="no-referrer"
          onError={() => setBrokenMap((prev) => ({ ...prev, [current.id]: true }))}
          className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-[#101C3B] to-slate-900 flex items-center justify-center">
          <RGSEmblem size={64} />
        </div>
      )}

      {/* Measured contrast scrim for crisp WCAG AA typography */}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20 pointer-events-none" />

      {/* Top tag + counter */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <span
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10px] sm:text-[11px] font-bold tracking-wide"
          style={{ color: current.accent }}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>{current.tag}</span>
        </span>
        {slides.length > 1 && (
          <span className="px-2 py-0.5 rounded-md bg-slate-950/70 backdrop-blur-md border border-white/10 text-[10px] font-mono-num text-slate-200 tabular-nums">
            {activeIndex + 1}/{slides.length}
          </span>
        )}
      </div>

      {/* Previous / Next Controls (>= 40px touch hitboxes) */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous showcase image"
            className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-slate-950/65 hover:bg-amber-500 text-white hover:text-slate-950 border border-white/20 flex items-center justify-center shadow-md transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next showcase image"
            className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-slate-950/65 hover:bg-amber-500 text-white hover:text-slate-950 border border-white/20 flex items-center justify-center shadow-md transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Bottom Title, Subtitle, Dots & Action CTA */}
      <div className="absolute bottom-0 inset-x-0 z-10 p-3 sm:p-4 flex flex-col gap-2">
        <div className="flex items-end justify-between gap-2.5">
          <div className="min-w-0">
            <div
              className={`font-display font-extrabold text-white tracking-tight rgs-wrap-safe ${
                compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
              }`}
            >
              {current.title}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-200/90 line-clamp-2 rgs-wrap-safe">
              {current.subtitle}
            </p>
          </div>

          {current.linkUrl ? (
            <a
              href={current.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] shadow-md transition-colors"
            >
              <span>Open</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            onSlideAction &&
            current.actionTarget &&
            current.actionTarget !== 'EXTERNAL' && (
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onSlideAction(current);
                }}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-[11px] shadow-md transition-colors"
              >
                Explore
              </button>
            )
          )}
        </div>

        {/* Dots Indicator */}
        {slides.length > 1 && (
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Showcase slide selectors">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setActiveIndex(idx);
                }}
                aria-label={`View slide ${idx + 1}: ${s.title}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeIndex
                    ? 'w-6 bg-amber-400'
                    : 'w-2 bg-white/40 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
