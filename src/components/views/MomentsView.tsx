import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Edit3,
  Flag,
  Gift,
  ImagePlus,
  MessageSquare,
  Search,
  Send,
  Share2,
  ThumbsUp,
  Trash2,
  Type,
  Video,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import { buildCoreRepairPatch } from '../../firebase/playerService';
import { MomentComment, MomentPost, PlayerProfile } from '../../types/ioisplay';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { RGSBrandLogo, RGSWordmark } from '../RGSBrandLogo';
import {
  RGSStatusCreatorModal,
  RGSStatusViewerModal,
  RGSStoriesBar,
  StatusComposerMode,
} from '../RGSStatusAndPostStudio';
import { getAppBaseUrl } from '../../utils/appUrl';
import { audioFx } from '../../utils/audioFx';
import { copyToClipboard } from '../../utils/clipboard';
import { recordDailyActivity } from '../../utils/dailyActivityTracker';

interface MomentsViewProps {
  player: PlayerProfile;
  allPlayers?: PlayerProfile[];
}

const TAGS: MomentPost['tag'][] = ['Highlight', 'Party', 'Achievement', 'Mood', 'Squad'];

function formatRelativeTime(ts?: { seconds?: number }): string {
  if (!ts?.seconds) return 'Just now';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts.seconds);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

export const MomentsView: React.FC<MomentsViewProps> = ({ player, allPlayers = [] }) => {
  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [content, setContent] = useState('');
  const [tag, setTag] = useState<MomentPost['tag']>('Highlight');
  const [filterTag, setFilterTag] = useState<'ALL' | MomentPost['tag']>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [comments, setComments] = useState<MomentComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');

  // Facebook-style Inline Post Editing
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editTag, setEditTag] = useState<MomentPost['tag']>('Highlight');
  const [editImageDataUrl, setEditImageDataUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // WhatsApp Status & Facebook Story Modals
  const [statusCreatorOpen, setStatusCreatorOpen] = useState(false);
  const [statusCreatorMode, setStatusCreatorMode] = useState<StatusComposerMode>('status_text');
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  const [statusViewerStories, setStatusViewerStories] = useState<MomentPost[]>([]);
  const [statusViewerIndex, setStatusViewerIndex] = useState(0);

  const playerPhotoMap = useMemo(() => {
    const map: Record<string, string | undefined> = {
      [player.uid]: player.avatarConfig?.photoDataUrl,
    };
    for (const p of allPlayers) {
      map[p.uid] = p.avatarConfig?.photoDataUrl;
    }
    return map;
  }, [allPlayers, player]);

  useEffect(() => {
    const q = query(collection(db, 'moments'), where('isFlagged', '==', false), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MomentPost, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });
        setMoments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moments')
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!openCommentsId) {
      setComments([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'moments', openCommentsId, 'comments'),
        where('createdAt', '>=', new Date('2000-01-01T00:00:00.000Z')),
        limit(30)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MomentComment, 'id'>) }));
        setComments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `moments/${openCommentsId}/comments`)
    );
    return unsub;
  }, [openCommentsId]);

  const filteredMoments = useMemo(() => {
    const rawQuery = searchQuery.trim().toLowerCase();
    const cleanQuery = rawQuery.startsWith('#') ? rawQuery.slice(1) : rawQuery;

    return moments.filter((m) => {
      if (filterTag !== 'ALL' && m.tag !== filterTag) return false;
      if (!rawQuery) return true;

      const nameMatch =
        m.authorName.toLowerCase().includes(rawQuery) ||
        (cleanQuery.length > 0 && m.authorName.toLowerCase().includes(cleanQuery));
      const codeMatch = cleanQuery.length > 0 && m.authorCode.toLowerCase().includes(cleanQuery);
      const tagMatch = cleanQuery.length > 0 && m.tag.toLowerCase().includes(cleanQuery);
      const hashtagInContentMatch =
        rawQuery.startsWith('#')
          ? m.content.toLowerCase().includes(rawQuery)
          : m.content.toLowerCase().includes(`#${cleanQuery}`) ||
            m.content.toLowerCase().includes(rawQuery);

      return nameMatch || codeMatch || tagMatch || hashtagInContentMatch;
    });
  }, [moments, filterTag, searchQuery]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 2600);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setImageDataUrl(canvas.toDataURL('image/jpeg', 0.72).slice(0, 140000));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!content.trim() && !imageDataUrl) || player.isMuted) return;
    setPosting(true);
    try {
      const finalContent = (
        content.trim() || 'Shared a photo moment on RAINAKSH GAMING SYSTEM (RGS)'
      ).slice(0, 500);
      await addDoc(collection(db, 'moments'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        authorFrame: player.activeFrame,
        authorLevel: player.level,
        content: finalContent,
        tag,
        imageDataUrl,
        likesCount: 0,
        giftsCount: 0,
        isFlagged: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordDailyActivity(player.uid, 'moment_post');
      audioFx.coin();
      setContent('');
      setImageDataUrl('');
      showToast('Published to RAINAKSH GAMING SYSTEM (RGS) feed!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'moments');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (m: MomentPost) => {
    if (likedIds[m.id]) return;
    try {
      const likeRef = doc(db, 'moments', m.id, 'likes', player.uid);
      const existing = await getDoc(likeRef);
      if (existing.exists()) {
        setLikedIds((prev) => ({ ...prev, [m.id]: true }));
        return;
      }
      const batch = writeBatch(db);
      batch.set(likeRef, {
        uid: player.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'moments', m.id), {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setLikedIds((prev) => ({ ...prev, [m.id]: true }));
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openCommentsId || !commentText.trim() || player.isMuted) return;
    const text = commentText.trim().slice(0, 240);
    setCommentText('');
    try {
      await addDoc(collection(db, 'moments', openCommentsId, 'comments'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        text,
        createdAt: serverTimestamp(),
      });
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `moments/${openCommentsId}/comments`);
    }
  };

  const handleReplyFromViewer = async (m: MomentPost, replyText: string) => {
    if (!replyText.trim() || player.isMuted) return;
    try {
      await addDoc(collection(db, 'moments', m.id, 'comments'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        text: replyText.trim().slice(0, 240),
        createdAt: serverTimestamp(),
      });
      audioFx.tap();
      showToast(`Replied to ${m.authorName}'s RGS Status!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `moments/${m.id}/comments`);
    }
  };

  const handleGiftMoment = async (m: MomentPost) => {
    if (player.coins < 20) {
      showToast('Need 20 Coins to gift a Rose on this RGS post.');
      return;
    }
    const senderRef = doc(db, 'players', player.uid);
    const authorRef = m.authorUid !== player.uid ? doc(db, 'players', m.authorUid) : null;
    const momentRef = doc(db, 'moments', m.id);
    try {
      await runTransaction(db, async (tx) => {
        const [senderSnap, authorSnap, momentSnap] = await Promise.all([
          tx.get(senderRef),
          authorRef ? tx.get(authorRef) : Promise.resolve(null),
          tx.get(momentRef),
        ]);
        if (!senderSnap.exists()) throw new Error('SENDER_MISSING');
        const freshSender = senderSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
        const curCoins = Math.max(0, Math.round(Number(freshSender.coins) || 0));
        if (curCoins < 20) throw new Error('INSUFFICIENT_COINS');

        const senderRepair = buildCoreRepairPatch(freshSender, undefined, player.uid);
        tx.update(senderRef, {
          ...senderRepair,
          coins: Math.max(0, curCoins - 20),
          activeness: Math.max(0, Math.round(Number(freshSender.activeness) || 0)) + 10,
          totalCoinsGifted: Math.max(0, Math.round(Number(freshSender.totalCoinsGifted) || 0)) + 20,
          giftsSentCount: Math.max(0, Math.round(Number(freshSender.giftsSentCount) || 0)) + 1,
          updatedAt: serverTimestamp(),
        });

        if (authorRef && authorSnap && authorSnap.exists()) {
          const freshAuthor = authorSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
          tx.update(authorRef, {
            charm: Math.max(0, Math.round(Number(freshAuthor.charm) || 0)) + 25,
            updatedAt: serverTimestamp(),
          });
        }

        if (momentSnap.exists()) {
          const curGifts = Math.max(0, Math.round(Number(momentSnap.data().giftsCount) || 0));
          tx.update(momentRef, {
            giftsCount: curGifts + 1,
            updatedAt: serverTimestamp(),
          });
        }
      });
      recordDailyActivity(player.uid, 'gift');
      audioFx.gift();
      showToast(`Sent Velvet Rose (+25 Charm) to ${m.authorName}!`);
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
        showToast('Need 20 Coins to gift a Rose on this RGS post.');
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    }
  };

  const startEditPost = (m: MomentPost) => {
    setEditingPostId(m.id);
    setEditContent(m.content);
    setEditTag(m.tag);
    setEditImageDataUrl(m.imageDataUrl || '');
    audioFx.tap();
  };

  const handleEditImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setEditImageDataUrl(canvas.toDataURL('image/jpeg', 0.72).slice(0, 140000));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEditPost = async (m: MomentPost) => {
    if (m.authorUid !== player.uid || savingEdit) return;
    const cleanText = editContent.trim().slice(0, 500);
    if (!cleanText && !editImageDataUrl) return;
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'moments', m.id), {
        content: cleanText || 'Shared a photo moment on RAINAKSH GAMING SYSTEM (RGS)',
        tag: editTag,
        imageDataUrl: editImageDataUrl,
        updatedAt: serverTimestamp(),
      });
      setEditingPostId(null);
      audioFx.coin();
      showToast('Post updated on RGS feed!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteOwn = async (m: MomentPost) => {
    if (m.authorUid !== player.uid) return;
    try {
      await deleteDoc(doc(db, 'moments', m.id));
      audioFx.tap();
      showToast('Post removed from RGS feed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `moments/${m.id}`);
    }
  };

  const handleReport = async (m: MomentPost) => {
    try {
      await setDoc(doc(db, 'reports', `rep_${Date.now()}`), {
        reporterUid: player.uid,
        targetUid: m.authorUid,
        targetName: m.authorName,
        targetType: 'moment',
        targetId: m.id,
        reason: 'Flagged by community member for moderation review',
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Reported to RAINAKSH GAMING SYSTEM (RGS) moderation team.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    }
  };

  const handleShareMoment = async (m: MomentPost) => {
    const shareText = `${m.authorName} (${m.authorCode}) on RAINAKSH GAMING SYSTEM (RGS): "${m.content}" — Join with ${getAppBaseUrl()}?ref=${player.playerCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'RAINAKSH GAMING SYSTEM (RGS) Moment', text: shareText });
        return;
      } catch {
        // Fallback
      }
    }
    const copied = await copyToClipboard(shareText);
    showToast(copied ? 'RGS post link copied!' : 'Copy unavailable in unfocused tab — try again.');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Top RGS Feed Banner + Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RGSBrandLogo variant="inline" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                RGS Moments &amp; Status Feed
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Facebook-style Posts &amp; WhatsApp-style Stories on RAINAKSH GAMING SYSTEM (RGS)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setStatusCreatorMode('status_text');
              setStatusCreatorOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-slate-950 text-xs font-extrabold shrink-0 min-h-[38px]"
          >
            + Status
          </button>
        </div>

        {/* Search by Username or Hashtag */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search moments by username or #hashtag (e.g. #Party, #Squad)..."
            aria-label="Search moments by username or hashtag"
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2] min-h-[42px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* WhatsApp Status + Facebook Stories Bar */}
      <RGSStoriesBar
        player={player}
        moments={moments}
        allPlayers={allPlayers}
        onOpenCreator={(mode) => {
          setStatusCreatorMode(mode);
          setStatusCreatorOpen(true);
        }}
        onOpenStoryViewer={(list, idx) => {
          setStatusViewerStories(list);
          setStatusViewerIndex(idx);
          setStatusViewerOpen(true);
        }}
      />

      {/* Facebook-style "What's on your mind?" Post Composer */}
      <form
        onSubmit={handlePost}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
      >
        <div className="flex items-start gap-2.5">
          <AvatarFrameBadge
            name={player.displayName}
            frameId={player.activeFrame}
            skinTone={player.avatarConfig?.skinTone}
            hairColor={player.avatarConfig?.hairColor}
            outfitColor={player.avatarConfig?.outfitColor}
            photoUrl={player.avatarConfig?.photoDataUrl}
            size="sm"
          />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={480}
            rows={2}
            placeholder={`What's on your mind, ${player.displayName}? Share on RGS...`}
            className="flex-1 px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm resize-none focus:outline-none focus:border-[#1877F2]"
          />
        </div>

        {imageDataUrl && (
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
            <img
              src={imageDataUrl}
              alt="Upload preview"
              className="w-full max-h-64 object-cover"
            />
            <button
              type="button"
              onClick={() => setImageDataUrl('')}
              aria-label="Remove image"
              className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-950/75 text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer min-h-[40px]">
              <ImagePlus className="w-4 h-4" />
              <span>Photo</span>
              <input type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
            </label>

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setStatusCreatorMode('status_text');
                setStatusCreatorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-[#128C7E] dark:text-[#25D366] min-h-[40px]"
            >
              <Type className="w-4 h-4" />
              <span>WA Status</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setStatusCreatorMode('status_photo');
                setStatusCreatorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-[#1877F2] dark:text-sky-400 min-h-[40px]"
            >
              <Video className="w-4 h-4" />
              <span>Story</span>
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value as MomentPost['tag'])}
              aria-label="Post tag"
              className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold min-h-[40px]"
            >
              {TAGS.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={posting || (!content.trim() && !imageDataUrl) || player.isMuted}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-bold text-xs disabled:opacity-45 min-h-[40px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{posting ? 'Posting...' : 'Post'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filter Pills Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(['ALL', ...TAGS] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              audioFx.tap();
              setFilterTag(t);
            }}
            className={`rgs-btn-3d px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
              filterTag === t
                ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#1877F2]/50'
            }`}
          >
            {t === 'ALL' ? 'All RGS Feed' : `#${t}`}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-[#1877F2]/10 border border-[#1877F2]/30 text-xs font-semibold text-[#1877F2] dark:text-sky-400">
          {notice}
        </div>
      )}

      {/* Facebook-style Feed Cards */}
      <div className="space-y-4">
        {filteredMoments.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 space-y-2">
            <p>
              {searchQuery.trim()
                ? `No RGS moments found matching "${searchQuery.trim()}".`
                : 'No RGS posts in this category yet. Share a WhatsApp Status or Facebook Post above!'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1877F2]/10 text-[#1877F2] dark:text-sky-400 text-xs font-bold hover:bg-[#1877F2]/20"
              >
                <X className="w-3.5 h-3.5" />
                Clear search
              </button>
            )}
          </div>
        )}

        {filteredMoments.map((m) => {
          const isOwn = m.authorUid === player.uid;
          const hasLiked = Boolean(likedIds[m.id]);
          const isCommentsOpen = openCommentsId === m.id;
          const authorPhoto = playerPhotoMap[m.authorUid];

          return (
            <article
              key={m.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
            >
              {/* Post Header */}
              <div className="p-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarFrameBadge
                    name={m.authorName}
                    frameId={m.authorFrame}
                    photoUrl={authorPhoto}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {m.authorName}
                      </span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
                      <RGSWordmark size="xs" framed={false} />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{formatRelativeTime(m.createdAt as { seconds?: number })}</span>
                      <span aria-hidden="true">·</span>
                      <span>#{m.tag}</span>
                      <span aria-hidden="true">·</span>
                      <span>Lv.{m.authorLevel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{m.authorCode}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isOwn && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEditPost(m)}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#1877F2] hover:bg-blue-50 dark:hover:bg-blue-500/10"
                        aria-label="Edit post"
                        title="Edit post"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOwn(m)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        aria-label="Delete post"
                        title="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleReport(m)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500"
                    aria-label="Report moment"
                    title="Report post"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Post Body or Inline Edit Mode */}
              {editingPostId === m.id ? (
                <div className="px-4 pb-4 space-y-3">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    maxLength={480}
                    rows={3}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-[#1877F2] text-sm focus:outline-none"
                  />
                  {editImageDataUrl && (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                      <img src={editImageDataUrl} alt="Edit preview" className="w-full max-h-56 object-cover" />
                      <button
                        type="button"
                        onClick={() => setEditImageDataUrl('')}
                        className="absolute top-2 right-2 p-1 rounded-full bg-slate-950/75 text-white"
                        aria-label="Remove photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{editImageDataUrl ? 'Replace Photo' : 'Add Photo'}</span>
                        <input type="file" accept="image/*" onChange={handleEditImageSelect} className="hidden" />
                      </label>
                      <select
                        value={editTag}
                        onChange={(e) => setEditTag(e.target.value as MomentPost['tag'])}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                      >
                        {TAGS.map((t) => (
                          <option key={t} value={t}>
                            #{t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPostId(null)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => handleSaveEditPost(m)}
                        className="rgs-btn-3d rgs-btn-3d-active inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#1877F2] text-white text-xs font-bold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <p className="px-4 pb-3 text-sm leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                    {m.content}
                  </p>

                  {m.imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const idx = filteredMoments.findIndex((item) => item.id === m.id);
                        setStatusViewerStories(filteredMoments);
                        setStatusViewerIndex(Math.max(0, idx));
                        setStatusViewerOpen(true);
                      }}
                      className="block w-full border-y border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden"
                    >
                      <img
                        src={m.imageDataUrl}
                        alt={`${m.authorName} moment`}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-96 object-cover hover:scale-[1.01] transition-transform"
                      />
                    </button>
                  )}
                </>
              )}

              {/* Counts Summary */}
              <div className="px-4 py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 tabular-nums">
                <span>{m.likesCount} likes</span>
                <span>{m.giftsCount} rose gifts</span>
              </div>

              {/* Facebook 4-Action Bar */}
              <div className="grid grid-cols-4 divide-x divide-slate-100 dark:divide-slate-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleLike(m)}
                  className={`py-2.5 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px] ${
                    hasLiked ? 'text-[#1877F2]' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>{hasLiked ? 'Liked' : 'Like'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpenCommentsId(isCommentsOpen ? null : m.id)}
                  className="py-2.5 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Comment</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGiftMoment(m)}
                  className="py-2.5 flex items-center justify-center gap-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors min-h-[44px]"
                >
                  <Gift className="w-4 h-4" />
                  <span>Rose 20c</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleShareMoment(m)}
                  className="py-2.5 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
              </div>

              {/* Comments Drawer */}
              {isCommentsOpen && (
                <div className="p-4 space-y-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
                  {comments.length === 0 && (
                    <div className="text-xs text-slate-400">No comments yet. Be the first on RGS!</div>
                  )}
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <span className="font-bold text-slate-900 dark:text-white">{c.authorName}: </span>
                      {c.text}
                    </div>
                  ))}
                  <form onSubmit={handleComment} className="flex gap-2">
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a Facebook-style comment..."
                      className="flex-1 px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-[#1877F2]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-full bg-[#1877F2] text-white text-xs font-bold"
                    >
                      Reply
                    </button>
                  </form>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* WhatsApp Status / Facebook Story Creator Modal */}
      <RGSStatusCreatorModal
        open={statusCreatorOpen}
        initialMode={statusCreatorMode}
        player={player}
        onClose={() => setStatusCreatorOpen(false)}
        onPublished={showToast}
      />

      {/* Full-screen WhatsApp Status / Facebook Story Viewer Modal */}
      <RGSStatusViewerModal
        open={statusViewerOpen}
        stories={statusViewerStories}
        initialIndex={statusViewerIndex}
        allPlayers={allPlayers}
        onClose={() => setStatusViewerOpen(false)}
        onLike={handleLike}
        onGiftRose={handleGiftMoment}
        onReply={handleReplyFromViewer}
      />
    </div>
  );
};
