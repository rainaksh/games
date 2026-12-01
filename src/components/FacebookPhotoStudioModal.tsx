import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Move,
  RefreshCw,
  RotateCw,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { RGSBrandLogo } from './RGSBrandLogo';
import { audioFx } from '../utils/audioFx';

export type PhotoStudioMode = 'avatar' | 'cover';

interface FacebookPhotoStudioModalProps {
  open: boolean;
  mode: PhotoStudioMode;
  initialPhotoUrl?: string;
  playerName: string;
  onClose: () => void;
  onSave: (dataUrl: string) => Promise<void> | void;
}

const PHOTO_FILTERS: { id: string; label: string; css: string }[] = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'rgs_cool', label: 'RGS Cool', css: 'contrast(1.08) saturate(1.18) hue-rotate(-6deg)' },
  { id: 'golden', label: 'Golden', css: 'sepia(0.22) saturate(1.25) brightness(1.04)' },
  { id: 'vivid', label: 'Vivid', css: 'contrast(1.16) saturate(1.35)' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.15)' },
];

export const FacebookPhotoStudioModal: React.FC<FacebookPhotoStudioModalProps> = ({
  open,
  mode,
  initialPhotoUrl = '',
  playerName,
  onClose,
  onSave,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string>(initialPhotoUrl);
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [rotation, setRotation] = useState<number>(0);
  const [filterId, setFilterId] = useState<string>('none');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    if (!open) return;
    setSourceUrl(initialPhotoUrl || '');
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFilterId('none');
    setErrorMsg('');
  }, [open, initialPhotoUrl, mode]);

  if (!open) return null;

  const isAvatar = mode === 'avatar';
  const activeFilter = PHOTO_FILTERS.find((f) => f.id === filterId) || PHOTO_FILTERS[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        // Normalize oversized raw photos down to <= 1080px for crisp smooth interactive editing
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setSourceUrl(canvas.toDataURL('image/jpeg', 0.88));
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        setRotation(0);
      };
      img.onerror = () => setErrorMsg('Could not decode selected image.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const resetAdjustments = () => {
    audioFx.tap();
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotation(0);
    setFilterId('none');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offsetX,
      origY: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setOffsetX(Math.max(-120, Math.min(120, Math.round(draggingRef.current.origX + dx))));
    setOffsetY(Math.max(-120, Math.min(120, Math.round(draggingRef.current.origY + dy))));
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const exportCroppedDataUrl = (): Promise<string> =>
    new Promise((resolve, reject) => {
      if (!sourceUrl) {
        resolve('');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const outW = isAvatar ? 280 : 720;
        const outH = isAvatar ? 280 : 280;
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, outW, outH);
        ctx.filter = activeFilter.css;

        const rad = (rotation * Math.PI) / 180;
        const rotatedSwap = rotation % 180 !== 0;
        const effectiveImgW = rotatedSwap ? img.height : img.width;
        const effectiveImgH = rotatedSwap ? img.width : img.height;

        // Cover-fit image into output viewport, then apply user zoom & pan offsets
        const coverScale = Math.max(outW / effectiveImgW, outH / effectiveImgH) * zoom;
        const previewScaleFactor = isAvatar ? outW / 240 : outW / 380;

        ctx.save();
        ctx.translate(
          outW / 2 + offsetX * previewScaleFactor,
          outH / 2 + offsetY * previewScaleFactor
        );
        ctx.rotate(rad);
        ctx.scale(coverScale, coverScale);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();

        // Keep under ~85KB for fast Firestore profile sync
        let quality = 0.82;
        let result = canvas.toDataURL('image/jpeg', quality);
        while (result.length > 92000 && quality > 0.35) {
          quality -= 0.1;
          result = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(result);
      };
      img.onerror = () => reject(new Error('Failed to render cropped image'));
      img.src = sourceUrl;
    });

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const finalUrl = await exportCroppedDataUrl();
      await onSave(finalUrl);
      audioFx.coin();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSaving(true);
    try {
      await onSave('');
      audioFx.tap();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isAvatar ? 'Edit RGS Profile Picture' : 'Edit RGS Cover Photo'}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RGSBrandLogo variant="inline" />
            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
              · {isAvatar ? 'Profile Picture Studio' : 'Cover Photo Studio'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo studio"
            className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Interactive Facebook Crop / Adjust Viewport */}
          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 flex flex-col items-center justify-center space-y-2.5">
            {sourceUrl ? (
              <>
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`relative overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing bg-slate-900 border-2 border-[#1877F2] shadow-lg ${
                    isAvatar ? 'w-56 h-56 sm:w-60 sm:h-60 rounded-full' : 'w-full h-40 sm:h-48 rounded-xl'
                  }`}
                >
                  <img
                    src={sourceUrl}
                    alt={`${playerName} adjustment preview`}
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none select-none"
                    style={{
                      filter: activeFilter.css,
                      transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom}) rotate(${rotation}deg)`,
                      transformOrigin: 'center center',
                    }}
                  />
                  {/* Subtle Alignment Grid */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none border border-white/15"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Move className="w-3.5 h-3.5 text-[#1877F2]" />
                  <span>Drag photo or use sliders below to adjust position &amp; zoom</span>
                </div>
              </>
            ) : (
              <div className="py-10 px-4 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 mx-auto flex items-center justify-center text-[#1877F2]">
                  <Camera className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">
                    {isAvatar ? 'Add a Facebook-style RGS Profile Photo' : 'Add an RGS Cover Photo'}
                  </div>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    Upload from your gallery, then zoom, drag, rotate, and apply filters just like Facebook.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Upload / Reset / Rotate Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer transition-colors min-h-[44px]">
              <Upload className="w-4 h-4" />
              <span>{sourceUrl ? 'Change Photo' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {sourceUrl && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setRotation((r) => (r + 90) % 360);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold min-h-[44px]"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Rotate</span>
                </button>
                <button
                  type="button"
                  onClick={resetAdjustments}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold min-h-[44px]"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </>
            )}
          </div>

          {/* Zoom + Pan Adjust Sliders */}
          {sourceUrl && (
            <div className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <ZoomIn className="w-3.5 h-3.5 text-[#1877F2]" />
                    Zoom
                  </span>
                  <span className="font-mono-num text-slate-500">{zoom.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#1877F2] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Horizontal Adjust</span>
                    <span className="font-mono-num">{offsetX}px</span>
                  </div>
                  <input
                    type="range"
                    min={-120}
                    max={120}
                    step={2}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full accent-[#1877F2] cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Vertical Adjust</span>
                    <span className="font-mono-num">{offsetY}px</span>
                  </div>
                  <input
                    type="range"
                    min={-120}
                    max={120}
                    step={2}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-[#1877F2] cursor-pointer"
                  />
                </div>
              </div>

              {/* Filter Strip */}
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold text-slate-500">RGS Photo Tone</div>
                <div className="flex flex-wrap gap-1.5">
                  {PHOTO_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setFilterId(f.id);
                      }}
                      className={`rgs-btn-3d px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        filterId === f.id
                          ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs font-semibold text-rose-500 px-1">{errorMsg}</div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-2">
          {initialPhotoUrl ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleRemovePhoto}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold min-h-[42px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAvatar ? 'Use RGS Avatar' : 'Use Theme Cover'}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[42px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !sourceUrl}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold disabled:opacity-45 min-h-[42px]"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : isAvatar ? 'Save Profile Photo' : 'Save Cover'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
