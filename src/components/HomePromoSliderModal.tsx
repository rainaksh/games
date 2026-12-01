import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, Sparkles, X } from 'lucide-react';
import { HomePromoSlide, isSafeHttpUrl } from '../types/ioisplay';
import { audioFx } from '../utils/audioFx';
import { isRenderableImageUrl } from './RGSShowcaseSlider';

interface HomePromoSliderModalProps {
  open: boolean;
  slides: HomePromoSlide[];
  onClose: () => void;
}

export const HomePromoSliderModal: React.FC<HomePromoSliderModalProps> = ({
  open,
  slides,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenSlides, setBrokenSlides] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  const validSlides = slides.filter(
    (s) => s.active && isRenderableImageUrl(s.imageDataUrl) && !brokenSlides[s.id]
  );

  useEffect(() => {
    if (activeIndex >= validSlides.length) {
      setActiveIndex(0);
    }
  }, [validSlides.length, activeIndex]);

  useEffect(() => {
    if (!open || validSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % validSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [open, validSlides.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Rule: If Admin has not uploaded any promo photo, show NO popup at all.
  if (!open || validSlides.length === 0) return null;

  const slide = validSlides[activeIndex] || validSlides[0];
  const natW = Math.max(280, slide.naturalWidth || 720);
  const hasSafeLink = isSafeHttpUrl(slide.linkUrl);

  const goPrev = () => {
    audioFx.tap();
    setActiveIndex((i) => (i - 1 + validSlides.length) % validSlides.length);
  };

  const goNext = () => {
    audioFx.tap();
    setActiveIndex((i) => (i + 1) % validSlides.length);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || validSlides.length <= 1) return;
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="RGS Home Showcase Slider"
      onClick={onClose}
    >
      {/* Container dynamically wraps the exact natural aspect ratio / size of the uploaded photo */}
      <div
        key={slide.id}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          maxWidth: `min(94vw, ${natW}px)`,
        }}
        className="animate-rgs-zoom-out-in relative w-auto max-h-[90vh] rounded-2xl sm:rounded-3xl border border-amber-400/55 bg-slate-950 text-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col"
      >
        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onClose();
          }}
          aria-label="Close Home Promo Popup"
          className="absolute top-2.5 right-2.5 z-20 w-10 h-10 rounded-full bg-slate-950/80 hover:bg-rose-600 text-white border border-white/25 flex items-center justify-center shadow-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Image rendered at natural proportions with zero clipping */}
        <div className="relative bg-slate-950 flex items-center justify-center overflow-hidden min-w-[260px] min-h-[180px]">
          {brokenSlides[slide.id] ? (
            <div className="p-10 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
              <ImageOff className="w-8 h-8 text-amber-400" />
              <span>Spotlight image unavailable</span>
            </div>
          ) : (
            <img
              src={slide.imageDataUrl}
              alt={slide.title || `RGS Showcase Slide ${slide.slot}`}
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenSlides((prev) => ({
                  ...prev,
                  [slide.id]: true,
                }))
              }
              className="block w-auto h-auto max-w-full max-h-[72vh] object-contain"
            />
          )}

          {validSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/75 hover:bg-amber-500 hover:text-slate-950 text-white border border-white/25 flex items-center justify-center shadow-md transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/75 hover:bg-amber-500 hover:text-slate-950 text-white border border-white/25 flex items-center justify-center shadow-md transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {(slide.title || hasSafeLink || validSlides.length > 1) && (
          <div className="px-3.5 py-2.5 bg-slate-900/95 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-bold rgs-wrap-safe text-white">
                {slide.title || `RGS Spotlight ${activeIndex + 1}/${validSlides.length}`}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {validSlides.length > 1 && (
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Slider dots">
                  {validSlides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setActiveIndex(idx);
                      }}
                      aria-label={`View photo ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeIndex ? 'w-5 bg-amber-400' : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              )}

              {hasSafeLink && (
                <a
                  href={slide.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] transition-colors"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
