import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  Heart,
  ImagePlus,
  MessageSquare,
  Palette,
  Pause,
  Play,
  Plus,
  Send,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase/firebaseClient';
import { MomentPost, PlayerProfile } from '../types/ioisplay';
import { AvatarFrameBadge } from './AvatarFrameBadge';
import { RGSBrandLogo, RGSWordmark } from './RGSBrandLogo';
import { audioFx } from '../utils/audioFx';
import { recordDailyActivity } from '../utils/dailyActivityTracker';

export type StatusComposerMode = 'status_text' | 'status_photo' | 'fb_post';

const STATUS_BACKGROUNDS: {
  id: string;
  label: string;
  from: string;
  to: string;
  textColor: string;
}[] = [
  { id: 'rgs_royal', label: 'RGS Royal', from: '#0B1736', to: '#1877F2', textColor: '#ffffff' },
  { id: 'wa_emerald', label: 'WhatsApp Glow', from: '#075E54', to: '#25D366', textColor: '#ffffff' },
  { id: 'sunset', label: 'Sunset Coral', from: '#9D174D', to: '#F97316', textColor: '#ffffff' },
  { id: 'midnight', label: 'Midnight Violet', from: '#1E1B4B', to: '#7C3AED', textColor: '#ffffff' },
  { id: 'gold', label: 'RGS Gold', from: '#78350F', to: '#D97706', textColor: '#ffffff' },
  { id: 'slate', label: 'Classic Dark', from: '#0F172A', to: '#334155', textColor: '#ffffff' },
];

const STATUS_FONTS: { id: 'sans' | 'serif' | 'mono'; label: string; family: string }[] = [
  { id: 'sans', label: 'Modern', family: 'Plus Jakarta Sans, sans-serif' },
  { id: 'serif', label: 'Classic', family: 'Georgia, serif' },
  { id: 'mono', label: 'Gamer Mono', family: 'JetBrains Mono, monospace' },
];

const POST_TAGS: MomentPost['tag'][] = ['Highlight', 'Party', 'Achievement', 'Mood', 'Squad'];

function formatRelativeTime(ts?: { seconds?: number }): string {
  if (!ts?.seconds) return 'Just now';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts.seconds);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

// =====================================================================
// 1. WHATSAPP STATUS + FACEBOOK STORIES HORIZONTAL BAR
// =====================================================================
interface RGSStoriesBarProps {
  player: PlayerProfile;
  moments: MomentPost[];
  allPlayers?: PlayerProfile[];
  onOpenCreator: (mode: StatusComposerMode) => void;
  onOpenStoryViewer: (storyList: MomentPost[], startIndex: number) => void;
}

export const RGSStoriesBar: React.FC<RGSStoriesBarProps> = ({
  player,
  moments,
  allPlayers = [],
  onOpenCreator,
  onOpenStoryViewer,
}) => {
  const [viewedIds, setViewedIds] = useState<Record<string, boolean>>({});

  // Build ordered story feed: latest 16 moments, prioritizing media/status posts first
  const storyMoments = useMemo(() => {
    const withMedia = moments.filter((m) => Boolean(m.imageDataUrl));
    const textOnly = moments.filter((m) => !m.imageDataUrl);
    return [...withMedia, ...textOnly].slice(0, 16);
  }, [moments]);

  const playerPhotoMap = useMemo(() => {
    const map: Record<string, string | undefined> = {
      [player.uid]: player.avatarConfig?.photoDataUrl,
    };
    for (const p of allPlayers) {
      map[p.uid] = p.avatarConfig?.photoDataUrl;
    }
    return map;
  }, [allPlayers, player]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 space-y-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RGSWordmark size="xs" />
          <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
            Stories &amp; WhatsApp Status
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              onOpenCreator('status_text');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366]/15 text-[#128C7E] dark:text-[#25D366] text-[11px] font-bold hover:bg-[#25D366]/25 transition-colors"
          >
            <Type className="w-3 h-3" />
            <span>Status</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              onOpenCreator('status_photo');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1877F2]/15 text-[#1877F2] dark:text-sky-400 text-[11px] font-bold hover:bg-[#1877F2]/25 transition-colors"
          >
            <ImagePlus className="w-3 h-3" />
            <span>Story</span>
          </button>
        </div>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {/* Card 1: Add to Story (Facebook Mobile Style) */}
        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onOpenCreator('status_photo');
          }}
          className="w-24 sm:w-28 h-40 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden shrink-0 flex flex-col group text-left hover:border-[#1877F2] transition-colors"
        >
          <div className="h-24 w-full bg-gradient-to-br from-[#0B1736] to-[#1877F2] relative flex items-center justify-center overflow-hidden">
            {player.avatarConfig?.photoDataUrl ? (
              <img
                src={player.avatarConfig.photoDataUrl}
                alt={player.displayName}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            ) : (
              <AvatarFrameBadge
                name={player.displayName}
                frameId={player.activeFrame}
                skinTone={player.avatarConfig?.skinTone}
                hairColor={player.avatarConfig?.hairColor}
                outfitColor={player.avatarConfig?.outfitColor}
                size="md"
              />
            )}
          </div>
          <div className="flex-1 relative flex flex-col items-center justify-end pb-2 px-1.5 bg-white dark:bg-slate-900">
            <span className="w-7 h-7 -mt-5 rounded-full bg-[#1877F2] text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow">
              <Plus className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight text-center mt-1">
              Create RGS Story
            </span>
          </div>
        </button>

        {/* Community / Own Status Story Cards */}
        {storyMoments.map((m, idx) => {
          const isSeen = Boolean(viewedIds[m.id]);
          const authorPhoto = playerPhotoMap[m.authorUid];
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                audioFx.tap();
                setViewedIds((prev) => ({ ...prev, [m.id]: true }));
                onOpenStoryViewer(storyMoments, idx);
              }}
              className="w-24 sm:w-28 h-40 rounded-2xl overflow-hidden shrink-0 relative bg-slate-900 border border-slate-200 dark:border-slate-800 group text-left"
            >
              {m.imageDataUrl ? (
                <img
                  src={m.imageDataUrl}
                  alt={m.authorName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#075E54] via-[#123978] to-[#1877F2] p-2.5 flex items-center justify-center text-center">
                  <span className="text-[11px] font-bold text-white line-clamp-4 leading-snug">
                    {m.content}
                  </span>
                </div>
              )}

              {/* Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/35 pointer-events-none" />

              {/* WhatsApp / FB Status Ring Avatar top-left */}
              <div
                className={`absolute top-2 left-2 p-0.5 rounded-full ${
                  isSeen
                    ? 'bg-slate-400/70'
                    : 'bg-gradient-to-tr from-[#25D366] via-[#06B6D4] to-[#1877F2]'
                }`}
              >
                <div className="rounded-full bg-slate-900 p-[1px]">
                  <AvatarFrameBadge
                    name={m.authorName}
                    frameId={m.authorFrame}
                    photoUrl={authorPhoto}
                    size="xs"
                  />
                </div>
              </div>

              {/* Author Name + RGS tag bottom */}
              <div className="absolute bottom-2 left-2 right-2">
                <div className="text-[11px] font-bold text-white truncate">
                  {m.authorUid === player.uid ? 'Your Status' : m.authorName}
                </div>
                <div className="text-[9px] font-semibold text-white/75 truncate">
                  RGS · {formatRelativeTime(m.createdAt as { seconds?: number })}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// =====================================================================
// 2. WHATSAPP STATUS + FACEBOOK STORY / POST CREATOR MODAL
// =====================================================================
interface RGSStatusCreatorModalProps {
  open: boolean;
  initialMode?: StatusComposerMode;
  player: PlayerProfile;
  onClose: () => void;
  onPublished?: (notice: string) => void;
}

export const RGSStatusCreatorModal: React.FC<RGSStatusCreatorModalProps> = ({
  open,
  initialMode = 'status_text',
  player,
  onClose,
  onPublished,
}) => {
  const [mode, setMode] = useState<StatusComposerMode>(initialMode);
  const [text, setText] = useState('');
  const [bgId, setBgId] = useState(STATUS_BACKGROUNDS[0].id);
  const [fontId, setFontId] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [tag, setTag] = useState<MomentPost['tag']>('Mood');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setText('');
    setPhotoDataUrl('');
    setTag(initialMode === 'fb_post' ? 'Highlight' : 'Mood');
  }, [open, initialMode]);

  if (!open) return null;

  const activeBg = STATUS_BACKGROUNDS.find((b) => b.id === bgId) || STATUS_BACKGROUNDS[0];
  const activeFont = STATUS_FONTS.find((f) => f.id === fontId) || STATUS_FONTS[0];

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.74).slice(0, 140000));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const renderTextStatusCanvas = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 540;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const grad = ctx.createLinearGradient(0, 0, 540, 720);
    grad.addColorStop(0, activeBg.from);
    grad.addColorStop(1, activeBg.to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 540, 720);

    // Subtle RGS branding pill at bottom
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(185, 636, 170, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RGS STATUS', 270, 661);

    // Centered wrapped status text
    ctx.fillStyle = activeBg.textColor;
    ctx.font = `bold 34px ${activeFont.family}`;
    ctx.textAlign = 'center';
    const words = (text.trim() || 'RGS Vibes').split(/\s+/);
    const lines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const test = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(test).width > 440 && currentLine) {
        lines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = test;
      }
    }
    if (currentLine) lines.push(currentLine);

    const lineHeight = 46;
    const startY = 350 - ((lines.length - 1) * lineHeight) / 2;
    lines.slice(0, 8).forEach((line, idx) => {
      ctx.fillText(line, 270, startY + idx * lineHeight);
    });

    return canvas.toDataURL('image/jpeg', 0.78).slice(0, 140000);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (player.isMuted) return;
    if (mode === 'status_text' && !text.trim()) return;
    if (mode === 'status_photo' && !photoDataUrl && !text.trim()) return;
    if (mode === 'fb_post' && !text.trim() && !photoDataUrl) return;

    setPosting(true);
    try {
      const finalImage =
        mode === 'status_text' ? renderTextStatusCanvas() : photoDataUrl;
      const finalText =
        text.trim() ||
        (mode === 'status_photo' ? 'Shared a photo story on RAINAKSH GAMING SYSTEM (RGS)' : 'RGS Update');

      await addDoc(collection(db, 'moments'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        authorFrame: player.activeFrame,
        authorLevel: player.level,
        content: finalText.slice(0, 500),
        tag,
        imageDataUrl: finalImage,
        likesCount: 0,
        giftsCount: 0,
        isFlagged: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordDailyActivity(player.uid, 'moment_post');
      audioFx.coin();
      onPublished?.(
        mode === 'fb_post'
          ? 'Published Facebook-style RGS Post!'
          : 'Published to RGS Stories & WhatsApp Status!'
      );
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'moments');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Create RGS Story, WhatsApp Status, or Facebook Post"
    >
      <form
        onSubmit={handlePublish}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RGSBrandLogo variant="inline" />
            <span className="text-xs font-bold text-slate-500">· Create Moment</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator"
            className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher: WhatsApp Text Status | Photo Story | Facebook Post */}
        <div className="px-4 pt-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'status_text' as const, label: 'Text Status' },
                { id: 'status_photo' as const, label: 'Photo Story' },
                { id: 'fb_post' as const, label: 'FB Post' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setMode(m.id);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                  mode === m.id
                    ? 'bg-white dark:bg-slate-900 text-[#1877F2] shadow-sm'
                    : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {mode === 'status_text' && (
            <>
              <div
                className="h-64 rounded-2xl p-5 flex flex-col items-center justify-center text-center relative overflow-hidden shadow-inner"
                style={{
                  background: `linear-gradient(135deg, ${activeBg.from}, ${activeBg.to})`,
                }}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={220}
                  rows={4}
                  placeholder="Type a WhatsApp-style RGS Status..."
                  style={{ fontFamily: activeFont.family, color: activeBg.textColor }}
                  className="w-full bg-transparent text-center text-xl font-bold placeholder:text-white/55 focus:outline-none resize-none"
                />
                <div className="absolute bottom-3 px-3 py-1 rounded-full bg-white/15 text-white text-[10px] font-bold tracking-wider">
                  RGS STATUS
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-slate-400" />
                  {STATUS_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBgId(bg.id)}
                      aria-label={bg.label}
                      title={bg.label}
                      className={`w-6 h-6 rounded-full border-2 ${
                        bgId === bg.id ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  {STATUS_FONTS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFontId(f.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                        fontId === f.id
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {mode === 'status_photo' && (
            <>
              {photoDataUrl ? (
                <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800">
                  <img
                    src={photoDataUrl}
                    alt="Story preview"
                    className="w-full max-h-64 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    aria-label="Remove story photo"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-950/75 text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="h-44 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#1877F2] transition-colors">
                  <ImagePlus className="w-8 h-8 text-[#1877F2]" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Choose Photo for RGS Story / Status
                  </span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              )}

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={240}
                placeholder="Add a WhatsApp-style caption..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-[#1877F2]"
              />
            </>
          )}

          {mode === 'fb_post' && (
            <>
              <div className="flex items-center gap-2.5">
                <AvatarFrameBadge
                  name={player.displayName}
                  frameId={player.activeFrame}
                  skinTone={player.avatarConfig?.skinTone}
                  hairColor={player.avatarConfig?.hairColor}
                  outfitColor={player.avatarConfig?.outfitColor}
                  photoUrl={player.avatarConfig?.photoDataUrl}
                  size="sm"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{player.displayName}</span>
                    <RGSWordmark size="xs" framed={false} />
                  </div>
                  <div className="text-[11px] text-slate-500">Public · RGS Feed</div>
                </div>
              </div>

              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                maxLength={500}
                placeholder={`What's on your mind, ${player.displayName}?`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm resize-none focus:outline-none focus:border-[#1877F2]"
              />

              {photoDataUrl && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <img src={photoDataUrl} alt="Post attachment" className="w-full max-h-48 object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    className="absolute top-2 right-2 p-1 rounded-full bg-slate-950/75 text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>Add Photo</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>

                <select
                  value={tag}
                  onChange={(e) => setTag(e.target.value as MomentPost['tag'])}
                  className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  {POST_TAGS.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-950/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={posting || player.isMuted}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold disabled:opacity-45 min-h-[42px]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{posting ? 'Publishing...' : mode === 'fb_post' ? 'Post to RGS' : 'Share Status'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

// =====================================================================
// 3. FULL-SCREEN WHATSAPP STATUS / FACEBOOK STORY VIEWER MODAL
// =====================================================================
interface RGSStatusViewerModalProps {
  open: boolean;
  stories: MomentPost[];
  initialIndex: number;
  allPlayers?: PlayerProfile[];
  onClose: () => void;
  onLike: (m: MomentPost) => void;
  onGiftRose: (m: MomentPost) => void;
  onReply?: (m: MomentPost, replyText: string) => Promise<void>;
}

export const RGSStatusViewerModal: React.FC<RGSStatusViewerModalProps> = ({
  open,
  stories,
  initialIndex,
  allPlayers = [],
  onClose,
  onLike,
  onGiftRose,
  onReply,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIndex(Math.max(0, Math.min(initialIndex, Math.max(0, stories.length - 1))));
    setProgress(0);
    setPaused(false);
    setReplyText('');
  }, [open, initialIndex, stories.length]);

  useEffect(() => {
    if (!open || paused || stories.length === 0) return;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return prev + 2; // ~5 seconds per story
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [open, paused, index, stories.length, onClose]);

  if (!open || stories.length === 0) return null;
  const current = stories[index] || stories[0];
  const authorObj = allPlayers.find((p) => p.uid === current.authorUid);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !onReply) return;
    setSendingReply(true);
    try {
      await onReply(current, replyText.trim());
      setReplyText('');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="RGS Story & WhatsApp Status Viewer"
    >
      <div className="relative w-full h-full sm:max-w-md sm:h-[86vh] sm:rounded-3xl bg-slate-900 overflow-hidden flex flex-col border border-slate-800 shadow-2xl">
        {/* Top Progress Bars (WhatsApp / FB Stories) */}
        <div className="relative z-20 px-3 pt-3 space-y-2.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent pb-4">
          <div className="flex gap-1">
            {stories.map((s, idx) => (
              <div key={s.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{
                    width:
                      idx < index ? '100%' : idx === index ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <AvatarFrameBadge
                name={current.authorName}
                frameId={current.authorFrame}
                photoUrl={authorObj?.avatarConfig?.photoDataUrl}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-white truncate">
                    {current.authorName}
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
                  <RGSWordmark size="xs" framed={false} />
                </div>
                <div className="text-[11px] text-white/70">
                  {formatRelativeTime(current.createdAt as { seconds?: number })} · #{current.tag}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume story' : 'Pause story'}
                className="p-2 rounded-full text-white/80 hover:bg-white/10"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="p-2 rounded-full text-white/80 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Story Media / Status */}
        <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-slate-950">
          {current.imageDataUrl ? (
            <img
              src={current.imageDataUrl}
              alt={current.authorName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#075E54] via-[#123978] to-[#1877F2] p-8 flex items-center justify-center text-center">
              <p className="text-2xl font-extrabold text-white leading-snug">
                {current.content}
              </p>
            </div>
          )}

          {/* Left / Right Tap Areas */}
          <button
            type="button"
            aria-label="Previous status"
            onClick={() => {
              setProgress(0);
              setIndex((i) => Math.max(0, i - 1));
            }}
            className="absolute inset-y-0 left-0 w-1/3 z-10 flex items-center justify-start pl-2 text-white/0 hover:text-white/80 transition-colors"
          >
            <ChevronLeft className="w-7 h-7 drop-shadow" />
          </button>
          <button
            type="button"
            aria-label="Next status"
            onClick={() => {
              setProgress(0);
              if (index < stories.length - 1) setIndex((i) => i + 1);
              else onClose();
            }}
            className="absolute inset-y-0 right-0 w-1/3 z-10 flex items-center justify-end pr-2 text-white/0 hover:text-white/80 transition-colors"
          >
            <ChevronRight className="w-7 h-7 drop-shadow" />
          </button>

          {/* Caption Overlay if photo */}
          {current.imageDataUrl && current.content && (
            <div className="absolute bottom-3 left-3 right-3 z-20 px-4 py-2.5 rounded-2xl bg-black/60 backdrop-blur-md text-white text-xs sm:text-sm text-center">
              {current.content}
            </div>
          )}
        </div>

        {/* Bottom WhatsApp-style Reply & Reaction Bar */}
        <div className="relative z-20 p-3 bg-black/80 border-t border-white/10 flex items-center gap-2">
          {onReply && (
            <form onSubmit={handleSendReply} className="flex-1 flex items-center gap-1.5">
              <input
                type="text"
                value={replyText}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onChange={(e) => setReplyText(e.target.value)}
                maxLength={200}
                placeholder="Reply to RGS status..."
                className="flex-1 px-3.5 py-2 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/60 focus:outline-none focus:border-[#25D366]"
              />
              {replyText.trim() && (
                <button
                  type="submit"
                  disabled={sendingReply}
                  className="p-2 rounded-full bg-[#25D366] text-slate-950"
                  aria-label="Send reply"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>
          )}
          <button
            type="button"
            onClick={() => onLike(current)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-white/10 hover:bg-rose-500/30 text-white text-xs font-semibold shrink-0"
          >
            <Heart className="w-4 h-4 text-rose-400" />
            <span className="tabular-nums">{current.likesCount}</span>
          </button>
          <button
            type="button"
            onClick={() => onGiftRose(current)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 text-xs font-semibold shrink-0"
          >
            <Gift className="w-4 h-4" />
            <span>20c</span>
          </button>
        </div>
      </div>
    </div>
  );
};
