import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Coins,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  Flame,
  Gem,
  Gift,
  Globe,
  Headphones,
  Heart,
  HeartHandshake,
  Home,
  ImagePlus,
  Keyboard,
  Link2,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  Monitor,
  MoreHorizontal,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Smile,
  Sparkles,
  Star,
  Tablet,
  ThumbsUp,
  Ticket,
  Trash2,
  Trophy,
  Type,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import { RGS_MEDIA } from '../../assets/mediaCatalog';
import {
  DeviceSessionRecord,
  evaluatePlayerBadges,
  expForNextLevel,
  EXTENDED_SHOP_CATALOG,
  FULL_GIFT_CATALOG,
  GIFT_BADGES_CATALOG,
  isSafeHttpUrl,
  FriendshipRecord,
  MomentComment,
  MomentPost,
  NotificationPrefs,
  PlayerPrivateInfo,
  PlayerProfile,
  RGS_PLANS_CATALOG,
  RoomGuestbookEntry,
  SOCIAL_PLATFORMS_CATALOG,
  WEEKLY_REWARDS,
} from '../../types/ioisplay';
import {
  cancelOrUnfriend,
  makeFriendshipId,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendships,
} from '../../firebase/friendshipService';
import {
  getOrCreateLocalDeviceId,
  removeDeviceSessionDoc,
  revokeDeviceSession,
  subscribeDeviceSessions,
  syncFullCloudProfileState,
} from '../../firebase/deviceSyncService';
import {
  buildCoreRepairPatch,
  claimDailyCheckIn,
  getDailyCheckInStatus,
  saveAvatarAndProfileDetails,
  saveFullProfileAndContactDetails,
  savePlayerSocialLinks,
  syncEncryptedProfile,
  updateEditableUsername,
  updateFeaturedBadge,
} from '../../firebase/playerService';
import { Avatar3D } from '../Avatar3D';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { FacebookPhotoStudioModal, PhotoStudioMode } from '../FacebookPhotoStudioModal';
import { GiftAndProfileModal, ShowcaseTab } from '../GiftAndProfileModal';
import { PWAInstallButton } from '../PWAInstallButton';
import { RGSBrandLogo, RGSEmblem, RGSWordmark } from '../RGSBrandLogo';
import {
  RGSStatusCreatorModal,
  RGSStatusViewerModal,
  RGSStoriesBar,
  StatusComposerMode,
} from '../RGSStatusAndPostStudio';
import { audioFx } from '../../utils/audioFx';
import { copyToClipboard } from '../../utils/clipboard';
import { recordDailyActivity } from '../../utils/dailyActivityTracker';
import { useLiveApiTime } from '../../services/liveTimeService';

interface ProfileViewProps {
  player: PlayerProfile;
  privInfo?: PlayerPrivateInfo | null;
  allPlayers?: PlayerProfile[];
  notifPrefs: NotificationPrefs;
  darkMode?: boolean;
  wallpaperPreset?: string;
  currentActiveTab?: string;
  currentActiveRoomId?: string;
  onUpdatePrefs?: (next: NotificationPrefs) => void;
  onEnterMyRoom: (roomId: string) => void;
  onNavigateTab?: (tab: 'moments' | 'store' | 'ranks' | 'social' | 'analytics') => void;
  onOpenCheckIn?: () => void;
  onOpenUpgrade?: () => void;
  onOpenWorkspace?: () => void;
}

type ProfileSection =
  | 'overview'
  | 'edit'
  | 'stats'
  | 'visitors'
  | 'invite'
  | 'contributions'
  | 'support'
  | 'devices';

type FbProfileTab = 'posts' | 'about' | 'friends' | 'photos' | 'hub';

const MOMENT_TAGS: MomentPost['tag'][] = ['Highlight', 'Party', 'Achievement', 'Mood', 'Squad'];

export const ProfileView: React.FC<ProfileViewProps> = ({
  player,
  privInfo = null,
  allPlayers = [],
  notifPrefs,
  darkMode = false,
  wallpaperPreset = 'royal_aurora',
  currentActiveTab = 'profile',
  currentActiveRoomId = '',
  onUpdatePrefs,
  onEnterMyRoom,
  onNavigateTab,
  onOpenCheckIn,
  onOpenUpgrade,
  onOpenWorkspace,
}) => {
  const [section, setSection] = useState<ProfileSection>('overview');
  const [fbTab, setFbTab] = useState<FbProfileTab>('posts');
  const [deviceSessions, setDeviceSessions] = useState<DeviceSessionRecord[]>([]);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [cloudSaveMsg, setCloudSaveMsg] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [streakClaiming, setStreakClaiming] = useState(false);
  const [streakFeedback, setStreakFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [soundBounceTick, setSoundBounceTick] = useState(0);

  const [usernameDraft, setUsernameDraft] = useState(player.username);
  const [usernameMsg, setUsernameMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const [displayName, setDisplayName] = useState(player.displayName);
  const [bio, setBio] = useState(player.bio);
  const [gender, setGender] = useState(player.gender);
  const [country, setCountry] = useState(player.country || 'India');
  const [phoneDraft, setPhoneDraft] = useState(privInfo?.phone || '');
  const [upiDraft, setUpiDraft] = useState(privInfo?.upiAddress || '');
  const [cityStateDraft, setCityStateDraft] = useState(privInfo?.cityState || player.country || 'India');
  const [contactError, setContactError] = useState('');
  const [activeTitle, setActiveTitle] = useState(player.activeTitle || '');
  const [activeProfileEffect, setActiveProfileEffect] = useState(player.activeProfileEffect || '');
  const [activeChatBubble, setActiveChatBubble] = useState(player.activeChatBubble || '');
  const [activeProfileTheme, setActiveProfileTheme] = useState(player.activeProfileTheme || '');
  const [activeChatBadge, setActiveChatBadge] = useState(player.activeChatBadge || '');
  const [socialLinksDraft, setSocialLinksDraft] = useState<Record<string, string>>(
    () => ({ ...(player.socialLinks || {}) })
  );
  const [socialCatFilter, setSocialCatFilter] = useState<'all' | 'video' | 'messaging' | 'microblog'>('all');
  const [savingLinks, setSavingLinks] = useState(false);
  const [linksNotice, setLinksNotice] = useState('');
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>('gift_wall');
  const [inspectTarget, setInspectTarget] = useState<PlayerProfile | null>(null);
  const [profileSaved, setProfileSaved] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [syncState, setSyncState] = useState('');

  // Facebook-style timeline feed & inline composer state
  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [timelineScope, setTimelineScope] = useState<'mine' | 'community'>('mine');
  const [postContent, setPostContent] = useState('');
  const [postTag, setPostTag] = useState<MomentPost['tag']>('Highlight');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [postingMoment, setPostingMoment] = useState(false);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [postComments, setPostComments] = useState<MomentComment[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const [timelineNotice, setTimelineNotice] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendActionNotice, setFriendActionNotice] = useState('');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostContent, setEditPostContent] = useState('');
  const [editPostTag, setEditPostTag] = useState<MomentPost['tag']>('Highlight');
  const [editPostImageDataUrl, setEditPostImageDataUrl] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Facebook Photo Add/Edit/Adjust & WhatsApp Status Studio state
  const [photoStudioOpen, setPhotoStudioOpen] = useState(false);
  const [photoStudioMode, setPhotoStudioMode] = useState<PhotoStudioMode>('avatar');
  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [viewFullPhotoMode, setViewFullPhotoMode] = useState<'avatar' | 'cover' | null>(null);
  const [statusCreatorOpen, setStatusCreatorOpen] = useState(false);
  const [statusCreatorMode, setStatusCreatorMode] = useState<StatusComposerMode>('status_text');
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  const [statusViewerStories, setStatusViewerStories] = useState<MomentPost[]>([]);
  const [statusViewerIndex, setStatusViewerIndex] = useState(0);

  const showcaseStorageKey = `ioisplay_show_3d_${player.uid}`;
  const [showPlayShowOnHome, setShowPlayShowOnHome] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(showcaseStorageKey);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [visitors, setVisitors] = useState<RoomGuestbookEntry[]>([]);

  useEffect(() => {
    const unsubDevices = subscribeDeviceSessions(player.uid, setDeviceSessions);
    return () => unsubDevices();
  }, [player.uid]);

  const localDeviceId = useMemo(() => getOrCreateLocalDeviceId(), []);

  const handleManualCloudSave = async () => {
    if (cloudSaving) return;
    setCloudSaving(true);
    setCloudSaveMsg('');
    try {
      const syncedAt = await syncFullCloudProfileState({
        player,
        notifPrefs,
        darkMode,
        wallpaperPreset,
        activeTab: currentActiveTab,
        activeRoomId: currentActiveRoomId,
      });
      audioFx.victory();
      setCloudSaveMsg(`Cloud save complete at ${new Date(syncedAt).toLocaleTimeString()}`);
    } catch {
      audioFx.error();
      setCloudSaveMsg('Could not sync cloud save. Check connection and retry.');
    } finally {
      setCloudSaving(false);
    }
  };

  useEffect(() => {
    setDisplayName(player.displayName);
    setBio(player.bio);
    setGender(player.gender);
    setCountry(player.country || 'India');
    setPhoneDraft(privInfo?.phone || '');
    setUpiDraft(privInfo?.upiAddress || '');
    setCityStateDraft(privInfo?.cityState || player.country || 'India');
    setActiveTitle(player.activeTitle || '');
    setActiveProfileEffect(player.activeProfileEffect || '');
    setActiveChatBubble(player.activeChatBubble || '');
    setActiveProfileTheme(player.activeProfileTheme || '');
    setActiveChatBadge(player.activeChatBadge || '');
    setSocialLinksDraft({ ...(player.socialLinks || {}) });
    setUsernameDraft(player.username);
  }, [
    player.displayName,
    player.bio,
    player.gender,
    player.country,
    privInfo?.phone,
    privInfo?.upiAddress,
    privInfo?.cityState,
    player.activeTitle,
    player.activeProfileEffect,
    player.activeChatBubble,
    player.activeProfileTheme,
    player.activeChatBadge,
    player.socialLinks,
    player.username,
  ]);

  useEffect(() => {
    if (!player.roomId) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'rooms', player.roomId, 'guestbook'),
        where('createdAt', '>=', new Date('2000-01-01T00:00:00.000Z')),
        limit(20)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomGuestbookEntry, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });
        setVisitors(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${player.roomId}/guestbook`)
    );
    return unsub;
  }, [player.roomId]);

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
    return subscribeFriendships(player.uid, setFriendships);
  }, [player.uid]);

  useEffect(() => {
    if (!openCommentsId) {
      setPostComments([]);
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
        setPostComments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `moments/${openCommentsId}/comments`)
    );
    return unsub;
  }, [openCommentsId]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://rainaksh-rgs.app';
  const inviteByIdLink = `${origin}/?ref=${player.playerCode}`;
  const inviteByUsernameLink = `${origin}/?ref=${player.username}`;

  const copyText = async (label: string, val: string) => {
    const copied = await copyToClipboard(val);
    if (copied) {
      audioFx.tap();
      setCopiedKey(label);
      window.setTimeout(() => setCopiedKey(''), 2000);
    }
  };

  const shareInvite = async (link: string, modeLabel: string) => {
    const text = `Join me on RAINAKSH GAMING SYSTEM (RGS)! Enter my Voice Room #${player.roomId} using ${modeLabel} invite: ${link}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Join RAINAKSH GAMING SYSTEM (RGS) Party', text, url: link });
        return;
      } catch {
        // fallback
      }
    }
    await copyText(modeLabel, link);
  };

  const handleUsernameSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    setUsernameMsg(null);
    try {
      const res = await updateEditableUsername(player, usernameDraft);
      if (res.ok) {
        audioFx.coin();
        setUsernameMsg({ ok: true, text: `Username updated to @${res.updatedUsername}!` });
      } else {
        audioFx.error();
        setUsernameMsg({ ok: false, text: res.error || 'Could not update username.' });
      }
    } finally {
      setSavingUser(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    setProfileSaved('');
    await saveAvatarAndProfileDetails(player.uid, {
      displayName,
      bio,
      gender,
      avatarConfig: player.avatarConfig,
      activeFrame: player.activeFrame,
      country,
      activeTitle,
      activeProfileEffect,
      activeChatBubble,
      activeProfileTheme,
      activeChatBadge,
    });
    const contactRes = await saveFullProfileAndContactDetails(player, privInfo, {
      phone: phoneDraft,
      upiAddress: upiDraft,
      cityState: cityStateDraft,
    });
    if (!contactRes.ok) {
      audioFx.error();
      setContactError(contactRes.error || 'Could not update mobile or UPI details.');
      return;
    }
    audioFx.coin();
    setProfileSaved('Profile & payout details saved!');
    window.setTimeout(() => setProfileSaved(''), 2400);
  };

  const handleSocialLinksSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLinks(true);
    setLinksNotice('');
    try {
      const res = await savePlayerSocialLinks(player.uid, socialLinksDraft);
      if (res.ok) {
        setSocialLinksDraft(res.sanitized);
        audioFx.coin();
        const count = Object.keys(res.sanitized).length;
        setLinksNotice(
          count > 0
            ? `Saved ${count} verified social link${count > 1 ? 's' : ''} to your public hub!`
            : 'Cleared social links.'
        );
        window.setTimeout(() => setLinksNotice(''), 3000);
      }
    } finally {
      setSavingLinks(false);
    }
  };

  const handleShareTypingCard = async () => {
    const summary = `${player.displayName} (@${player.username}) on RAINAKSH GAMING SYSTEM (RGS) · Lv.${player.level} · Best Typing: ${player.typingBestWpm || 0} WPM (${player.typingAvgAccuracy ?? 100}% acc) · Charm: ${(player.charm || 0).toLocaleString()} · Join: ${inviteByUsernameLink}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${player.displayName} · RAINAKSH GAMING SYSTEM (RGS) Card`,
          text: summary,
          url: inviteByUsernameLink,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await copyText('shareCard', summary);
  };

  const handleCloudSync = async () => {
    setSyncState('Encrypting & syncing...');
    await syncEncryptedProfile(player, notifPrefs);
    audioFx.tap();
    setSyncState('Encrypted cloud sync complete.');
    window.setTimeout(() => setSyncState(''), 2500);
  };

  const togglePlayShow = () => {
    const next = !showPlayShowOnHome;
    setShowPlayShowOnHome(next);
    audioFx.tap();
    try {
      localStorage.setItem(showcaseStorageKey, String(next));
    } catch {
      // Ignore storage failure
    }
  };

  const nextLevelExp = expForNextLevel(player.level);
  const prevLevelExp = expForNextLevel(player.level - 1);
  const expPct = Math.min(
    100,
    Math.max(4, Math.round(((player.exp - prevLevelExp) / Math.max(1, nextLevelExp - prevLevelExp)) * 100))
  );
  const liveTime = useLiveApiTime(15000);
  const checkInStatus = getDailyCheckInStatus(player, liveTime.nowMs);
  const shardBalance = player.cosmeticShards ?? 0;

  const handleStreakClaim = async () => {
    if (checkInStatus.checkedInToday || streakClaiming) return;
    setStreakClaiming(true);
    setStreakFeedback(null);
    try {
      const res = await claimDailyCheckIn(player);
      if (res.ok && res.reward) {
        audioFx.victory();
        const shardMsg = res.reward.shards > 0 ? ` + ${res.reward.shards} Cosmetic Shards` : '';
        const milestoneMsg = res.nextDay === 7 ? ' + Cobalt Pulse Frame!' : '';
        setStreakFeedback({
          ok: true,
          text: `Day ${res.nextDay} claimed! +${res.reward.coins} Coins${shardMsg}${milestoneMsg}`,
        });
      } else {
        audioFx.error();
        setStreakFeedback({ ok: false, text: res.error || 'Could not claim today.' });
      }
    } catch {
      audioFx.error();
      setStreakFeedback({ ok: false, text: 'Unable to claim right now. Try again.' });
    } finally {
      setStreakClaiming(false);
    }
  };

  const handleToggleProfileSound = async () => {
    const next = { ...notifPrefs, sound: !notifPrefs.sound };
    audioFx.muted = !next.sound;
    setSoundBounceTick((t) => t + 1);
    if (next.sound) {
      audioFx.tap();
    }
    onUpdatePrefs?.(next);
    await syncEncryptedProfile(player, next);
  };
  const badges = evaluatePlayerBadges(player, allPlayers);
  const unlockedBadges = badges.filter((b) => b.unlocked);
  const featured =
    unlockedBadges.find((b) => b.id === player.featuredBadge) || unlockedBadges[0] || null;

  const acceptedFriendUids = useMemo(() => {
    const set = new Set<string>();
    friendships.forEach((f) => {
      if (f.status === 'accepted') {
        const other = f.requesterUid === player.uid ? f.recipientUid : f.requesterUid;
        set.add(other);
      }
    });
    return set;
  }, [friendships, player.uid]);

  const incomingFriendRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === player.uid),
    [friendships, player.uid]
  );

  const friendsList = useMemo(
    () => allPlayers.filter((p) => p.uid !== player.uid),
    [allPlayers, player.uid]
  );

  const acceptedFriends = useMemo(
    () => friendsList.filter((p) => acceptedFriendUids.has(p.uid)),
    [friendsList, acceptedFriendUids]
  );

  const filteredFriends = useMemo(() => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return friendsList;
    return friendsList.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        f.username.toLowerCase().includes(q) ||
        f.playerCode.toLowerCase().includes(q)
    );
  }, [friendsList, friendQuery]);

  const myMoments = useMemo(
    () => moments.filter((m) => m.authorUid === player.uid),
    [moments, player.uid]
  );

  const visibleTimelinePosts = timelineScope === 'mine' ? myMoments : moments;

  const handleMomentImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setPostImageDataUrl(canvas.toDataURL('image/jpeg', 0.72).slice(0, 140000));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() || player.isMuted) return;
    setPostingMoment(true);
    try {
      await addDoc(collection(db, 'moments'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        authorFrame: player.activeFrame,
        authorLevel: player.level,
        content: postContent.trim().slice(0, 500),
        tag: postTag,
        imageDataUrl: postImageDataUrl,
        likesCount: 0,
        giftsCount: 0,
        isFlagged: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordDailyActivity(player.uid, 'moment_post');
      audioFx.coin();
      setPostContent('');
      setPostImageDataUrl('');
      setTimelineNotice('Posted to your RGS Timeline!');
      window.setTimeout(() => setTimelineNotice(''), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'moments');
    } finally {
      setPostingMoment(false);
    }
  };

  const handleLikePost = async (m: MomentPost) => {
    if (likedPostIds[m.id]) return;
    try {
      const likeRef = doc(db, 'moments', m.id, 'likes', player.uid);
      const existingLike = await getDoc(likeRef);
      if (existingLike.exists()) {
        setLikedPostIds((prev) => ({ ...prev, [m.id]: true }));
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
      setLikedPostIds((prev) => ({ ...prev, [m.id]: true }));
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openCommentsId || !commentDraft.trim() || player.isMuted) return;
    const text = commentDraft.trim().slice(0, 240);
    setCommentDraft('');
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

  const handleGiftRoseOnPost = async (m: MomentPost) => {
    if (player.coins < 20) {
      setTimelineNotice('Need 20 Coins to gift a Rose on this post.');
      window.setTimeout(() => setTimelineNotice(''), 2500);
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
      setTimelineNotice(`Sent Velvet Rose (+25 Charm) to ${m.authorName}!`);
      window.setTimeout(() => setTimelineNotice(''), 2500);
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
        setTimelineNotice('Need 20 Coins to gift a Rose on this post.');
        window.setTimeout(() => setTimelineNotice(''), 2500);
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    }
  };

  const handleDeleteOwnPost = async (m: MomentPost) => {
    if (m.authorUid !== player.uid) return;
    try {
      await deleteDoc(doc(db, 'moments', m.id));
      audioFx.tap();
      setTimelineNotice('Post removed from your timeline.');
      window.setTimeout(() => setTimelineNotice(''), 2200);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `moments/${m.id}`);
    }
  };

  const startEditingPost = (m: MomentPost) => {
    if (m.authorUid !== player.uid) return;
    setEditingPostId(m.id);
    setEditPostContent(m.content);
    setEditPostTag(m.tag);
    setEditPostImageDataUrl(m.imageDataUrl || '');
    audioFx.tap();
  };

  const handleEditMomentImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setEditPostImageDataUrl(canvas.toDataURL('image/jpeg', 0.72).slice(0, 140000));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSavePostEdit = async (m: MomentPost) => {
    if (m.authorUid !== player.uid || !editPostContent.trim() || savingPostEdit) return;
    setSavingPostEdit(true);
    try {
      await updateDoc(doc(db, 'moments', m.id), {
        content: editPostContent.trim().slice(0, 500),
        tag: editPostTag,
        imageDataUrl: editPostImageDataUrl,
        updatedAt: serverTimestamp(),
      });
      audioFx.coin();
      setEditingPostId(null);
      setTimelineNotice('Post updated!');
      window.setTimeout(() => setTimelineNotice(''), 2400);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `moments/${m.id}`);
    } finally {
      setSavingPostEdit(false);
    }
  };

  const getFriendshipFor = (otherUid: string): FriendshipRecord | undefined => {
    const id = makeFriendshipId(player.uid, otherUid);
    return friendships.find((f) => f.id === id);
  };

  const notifyFriend = (text: string) => {
    setFriendActionNotice(text);
    window.setTimeout(() => setFriendActionNotice(''), 2800);
  };

  const openPhotoStudio = (mode: PhotoStudioMode) => {
    audioFx.tap();
    setAvatarSheetOpen(false);
    setPhotoStudioMode(mode);
    setPhotoStudioOpen(true);
  };

  const handleSavePhotoFromStudio = async (dataUrl: string) => {
    const nextAvatarConfig = {
      ...player.avatarConfig,
      ...(photoStudioMode === 'avatar'
        ? { photoDataUrl: dataUrl }
        : { coverPhotoDataUrl: dataUrl }),
    };
    await saveAvatarAndProfileDetails(player.uid, {
      displayName: player.displayName,
      bio: player.bio,
      gender: player.gender,
      avatarConfig: nextAvatarConfig,
      activeFrame: player.activeFrame,
      country: player.country,
      activeTitle: player.activeTitle,
      activeProfileEffect: player.activeProfileEffect,
      activeChatBubble: player.activeChatBubble,
      activeProfileTheme: player.activeProfileTheme,
      activeChatBadge: player.activeChatBadge,
    });
    setTimelineNotice(
      photoStudioMode === 'avatar'
        ? dataUrl
          ? 'Updated your Facebook-style RGS profile photo!'
          : 'Switched back to RGS illustrated avatar.'
        : dataUrl
          ? 'Updated your RGS cover photo!'
          : 'Restored RGS theme cover banner.'
    );
    window.setTimeout(() => setTimelineNotice(''), 2500);
  };

  const handleReplyFromStatusViewer = async (m: MomentPost, replyText: string) => {
    if (player.isMuted) return;
    await addDoc(collection(db, 'moments', m.id, 'comments'), {
      authorUid: player.uid,
      authorName: player.displayName,
      authorCode: player.playerCode,
      text: replyText.slice(0, 240),
      createdAt: serverTimestamp(),
    });
    audioFx.tap();
    setTimelineNotice(`Replied to ${m.authorName}'s RGS status!`);
    window.setTimeout(() => setTimelineNotice(''), 2400);
  };

  const renderPhotoStudioModal = () => (
    <FacebookPhotoStudioModal
      open={photoStudioOpen}
      mode={photoStudioMode}
      initialPhotoUrl={
        photoStudioMode === 'avatar'
          ? player.avatarConfig?.photoDataUrl
          : player.avatarConfig?.coverPhotoDataUrl
      }
      playerName={player.displayName}
      onClose={() => setPhotoStudioOpen(false)}
      onSave={handleSavePhotoFromStudio}
    />
  );

  const renderQrModal = () =>
    showQrModal ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="RAINAKSH GAMING SYSTEM (RGS) QR Contact Card"
      >
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <RGSBrandLogo variant="inline" />
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Close Contact Card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <AvatarFrameBadge
              name={player.displayName}
              frameId={player.activeFrame}
              photoUrl={player.avatarConfig.photoDataUrl}
              skinTone={player.avatarConfig.skinTone}
              hairColor={player.avatarConfig.hairColor}
              outfitColor={player.avatarConfig.outfitColor}
              size="lg"
            />
            <div className="text-lg font-extrabold">{player.displayName}</div>
            <div className="text-xs font-mono-num text-slate-500">
              ID: {player.playerCode} · @{player.username} · Room #{player.roomId}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 inline-flex flex-col items-center gap-2">
            <QrCode className="w-28 h-28 text-slate-900 dark:text-white" />
            <span className="text-[11px] font-mono-num text-slate-500 break-all">{inviteByIdLink}</span>
          </div>
          <button
            type="button"
            onClick={() => copyText('qrLink', inviteByIdLink)}
            className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold min-h-[44px]"
          >
            {copiedKey === 'qrLink' ? 'Contact Link Copied!' : 'Copy RGS Profile Invite Link'}
          </button>
        </div>
      </div>
    ) : null;

  // ==========================================
  // SUB-VIEW: EDIT PROFILE (Screenshot Screen 2)
  // ==========================================
  if (section === 'edit') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Clean Top Sub-Header with < Back */}
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setSection('overview');
            }}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px] px-2 -ml-2"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back</span>
          </button>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Edit Profile</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        {/* Hairline List Matching Screenshot 2 */}
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden"
        >
          {/* Profile Picture Row (Facebook Photo Studio + 3D Avatar) */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AvatarFrameBadge
                name={player.displayName}
                frameId={player.activeFrame}
                skinTone={player.avatarConfig.skinTone}
                hairColor={player.avatarConfig.hairColor}
                outfitColor={player.avatarConfig.outfitColor}
                photoUrl={player.avatarConfig.photoDataUrl}
                size="sm"
              />
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Profile Picture</div>
                <div className="text-[11px] text-slate-400">Upload, crop, zoom &amp; adjust photo</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openPhotoStudio('avatar')}
                className="px-3 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#166FE5]"
              >
                Edit Photo
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab?.('store')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                3D Avatar
              </button>
            </div>
          </div>

          {/* Cover Photo Row */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Cover Photo</div>
              <div className="text-[11px] text-slate-400">Add &amp; reposition your RGS banner</div>
            </div>
            <button
              type="button"
              onClick={() => openPhotoStudio('cover')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#1877F2] hover:text-white text-xs font-semibold transition-colors"
            >
              Edit Cover
            </button>
          </div>

          {/* Nickname Row */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-nickname" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              Nickname
            </label>
            <input
              id="edit-nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              className="flex-1 text-right text-sm text-slate-700 dark:text-slate-200 bg-transparent focus:outline-none focus:text-cyan-600"
            />
          </div>

          {/* Click-to-Copy User ID Row (Locked / Non-Editable) */}
          <button
            type="button"
            onClick={() => copyText('userId', player.playerCode)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-amber-50/70 dark:hover:bg-amber-500/10 transition-colors text-left"
          >
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                <span>User ID (Locked)</span>
              </div>
              <div className="text-[11px] text-slate-400">Permanent RGS User / Sponsor ID · Tap to copy</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono-num font-bold text-amber-600 dark:text-amber-400">
                {player.playerCode}
              </span>
              {copiedKey === 'userId' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                  <Check className="w-4 h-4" />
                  Copied
                </span>
              ) : (
                <Copy className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </button>

          {/* QR Code Contact Card Row */}
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setShowQrModal(true);
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
              QR Code Contact Card
            </span>
            <div className="flex items-center gap-2 text-slate-500">
              <QrCode className="w-4 h-4" />
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* Gender Row */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-gender" className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Gender
            </label>
            <select
              id="edit-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as PlayerProfile['gender'])}
              className="text-sm text-right text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Voice Room ID Row (Locked) */}
          <button
            type="button"
            onClick={() => copyText('roomId', player.roomId)}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-cyan-500" />
              <span>Personal Room ID (Locked)</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono-num text-cyan-600 dark:text-cyan-400 font-semibold">
                #{player.roomId}
              </span>
              {copiedKey === 'roomId' ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </button>

          {/* Editable Unique Mobile Number */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-phone" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              Mobile Number
            </label>
            <input
              id="edit-phone"
              type="tel"
              value={phoneDraft}
              onChange={(e) => setPhoneDraft(e.target.value.replace(/\D/g, '').slice(0, 15))}
              placeholder="10+ digit mobile"
              className="flex-1 text-right text-sm font-mono-num text-slate-700 dark:text-slate-200 bg-transparent focus:outline-none"
            />
          </div>

          {/* Editable UPI ID / Payment Received Address */}
          <div className="px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="edit-upi" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
                UPI / Payment Address
              </label>
              <input
                id="edit-upi"
                value={upiDraft}
                onChange={(e) => setUpiDraft(e.target.value)}
                maxLength={120}
                placeholder="yourname@okaxis"
                className="flex-1 text-right text-sm font-mono-num text-cyan-600 dark:text-cyan-400 bg-transparent focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>अपना सही UPI ID / Payment Received Address भरें। गलत होने पर पेआउट रुक सकता है।</span>
            </div>
          </div>

          {/* Country & City/State Rows */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-city" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              City / State
            </label>
            <input
              id="edit-city"
              value={cityStateDraft}
              onChange={(e) => setCityStateDraft(e.target.value)}
              maxLength={80}
              placeholder="City, State"
              className="flex-1 text-right text-sm text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none"
            />
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-country" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              Country / Location
            </label>
            <input
              id="edit-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              maxLength={40}
              placeholder="India"
              className="flex-1 text-right text-sm text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none"
            />
          </div>

          {/* Signature / Bio Row */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-signature" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              Signature
            </label>
            <input
              id="edit-signature"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={200}
              placeholder="Write your party signature..."
              className="flex-1 text-right text-sm text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none truncate"
            />
          </div>

          {/* Active Title Row */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-title" className="text-sm font-medium text-slate-800 dark:text-slate-100 shrink-0">
              Active Title
            </label>
            <input
              id="edit-title"
              value={activeTitle}
              onChange={(e) => setActiveTitle(e.target.value)}
              maxLength={40}
              placeholder="e.g. Dream Weaver / Star Catcher"
              className="flex-1 text-right text-sm text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none"
            />
          </div>

          {/* Equipped Profile Effect & Chat Bubble Selectors */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-effect" className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Profile Effect
            </label>
            <select
              id="edit-effect"
              value={activeProfileEffect}
              onChange={(e) => setActiveProfileEffect(e.target.value)}
              className="text-sm text-right text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="">Default</option>
              {EXTENDED_SHOP_CATALOG.filter(
                (i) => i.subType === 'profile_effect' && (player.ownedShopItems || []).includes(i.id)
              ).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-bubble" className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Chat Bubble
            </label>
            <select
              id="edit-bubble"
              value={activeChatBubble}
              onChange={(e) => setActiveChatBubble(e.target.value)}
              className="text-sm text-right text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="">Default</option>
              {EXTENDED_SHOP_CATALOG.filter(
                (i) => i.subType === 'chat_bubble' && (player.ownedShopItems || []).includes(i.id)
              ).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-theme" className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Profile Theme
            </label>
            <select
              id="edit-theme"
              value={activeProfileTheme}
              onChange={(e) => setActiveProfileTheme(e.target.value)}
              className="text-sm text-right text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="">Classic Blush</option>
              {EXTENDED_SHOP_CATALOG.filter(
                (i) => i.subType === 'profile_theme' && (player.ownedShopItems || []).includes(i.id)
              ).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <label htmlFor="edit-chat-badge" className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Chat Badge
            </label>
            <select
              id="edit-chat-badge"
              value={activeChatBadge}
              onChange={(e) => setActiveChatBadge(e.target.value)}
              className="text-sm text-right text-slate-600 dark:text-slate-300 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="">None</option>
              {EXTENDED_SHOP_CATALOG.filter(
                (i) => i.subType === 'chat_badge' && (player.ownedShopItems || []).includes(i.id)
              ).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          {/* Show RAINAKSH GAMING SYSTEM (RGS) 3D Stage on Homepage Toggle */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 flex-wrap">
              <span>Show</span>
              <RGSWordmark size="xs" />
              <span>3D Stage on your homepage</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showPlayShowOnHome}
              onClick={togglePlayShow}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center ${
                showPlayShowOnHome ? 'bg-cyan-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>

          {/* Game Sound FX Switch with Subtle Icon Bounce */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                key={soundBounceTick}
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  notifPrefs.sound
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                } ${soundBounceTick > 0 ? 'animate-sound-bounce' : ''}`}
              >
                {notifPrefs.sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  Game Sound FX
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {notifPrefs.sound ? 'Sound effects & chimes active' : 'Audio cues muted'}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifPrefs.sound}
              aria-label="Toggle Game Sound FX"
              onClick={handleToggleProfileSound}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center shrink-0 ${
                notifPrefs.sound ? 'bg-emerald-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>

          {/* Featured Title / Badge Row */}
          <button
            type="button"
            onClick={() => setSection('stats')}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100">Title &amp; Badges</span>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>{featured ? featured.title : 'None'}</span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* Save Footer */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
            <div className="text-xs font-semibold">
              {contactError ? (
                <span className="text-rose-500">{contactError}</span>
              ) : (
                <span className="text-emerald-500">{profileSaved}</span>
              )}
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-bold transition-colors"
            >
              Save Profile Changes
            </button>
          </div>
        </form>

        {/* Social Media Link Hub (Linktree) Editor — 16 Platforms */}
        <form
          onSubmit={handleSocialLinksSave}
          className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-cyan-500" />
                Social Media Link Hub (16 Platforms)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Enter your username/handle or full https:// link. Displayed publicly on your RAINAKSH GAMING SYSTEM (RGS) card.
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'video' as const, label: 'Photo/Video' },
                { id: 'messaging' as const, label: 'Messaging' },
                { id: 'microblog' as const, label: 'Microblog/Pro' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSocialCatFilter(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                    socialCatFilter === cat.id
                      ? 'bg-cyan-500 text-white border-cyan-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SOCIAL_PLATFORMS_CATALOG.filter(
              (p) => socialCatFilter === 'all' || p.category === socialCatFilter
            ).map((platform) => (
              <div
                key={platform.id}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              >
                <span
                  className="w-7 h-7 rounded-lg text-[10px] font-extrabold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: platform.accent }}
                >
                  {platform.shortTag}
                </span>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor={`social-${platform.id}`}
                    className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide"
                  >
                    {platform.name}
                  </label>
                  <input
                    id={`social-${platform.id}`}
                    type="text"
                    value={socialLinksDraft[platform.id] || ''}
                    onChange={(e) =>
                      setSocialLinksDraft((prev) => ({ ...prev, [platform.id]: e.target.value }))
                    }
                    placeholder={platform.placeholder}
                    maxLength={120}
                    className="w-full text-xs bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none truncate"
                  />
                </div>
                {socialLinksDraft[platform.id] && (
                  <button
                    type="button"
                    onClick={() =>
                      setSocialLinksDraft((prev) => {
                        const next = { ...prev };
                        delete next[platform.id];
                        return next;
                      })
                    }
                    className="p-1 text-slate-400 hover:text-rose-500"
                    aria-label={`Clear ${platform.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-emerald-500">{linksNotice}</span>
            <button
              type="submit"
              disabled={savingLinks}
              className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 hover:opacity-90 text-white text-xs font-bold transition-opacity disabled:opacity-50"
            >
              {savingLinks ? 'Saving Links...' : 'Save Social Link Hub'}
            </button>
          </div>
        </form>

        {/* Unique Editable @username Form */}
        <form
          onSubmit={handleUsernameSave}
          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <label htmlFor="edit-username" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Unique Handle (@{player.username})
            </label>
            <span className="text-[11px] text-slate-400">3–16 alphanumeric chars</span>
          </div>
          <div className="flex gap-2">
            <input
              id="edit-username"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
              maxLength={16}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
            />
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-cyan-500 disabled:opacity-50"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {savingUser ? 'Checking...' : 'Update'}
            </button>
          </div>
          {usernameMsg && (
            <div className={`text-xs font-medium ${usernameMsg.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
              {usernameMsg.text}
            </div>
          )}
        </form>

        {/* Encrypted Cloud Sync Row */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
            <ShieldCheck className="w-4 h-4" />
            <span>Encrypted Cross-Device Sync</span>
            {syncState && <span className="text-slate-500 font-normal">· {syncState}</span>}
          </div>
          <button
            type="button"
            onClick={handleCloudSync}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold hover:bg-cyan-500 hover:text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Now
          </button>
        </div>

        {renderQrModal()}
        {renderPhotoStudioModal()}
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: STATS & ACHIEVEMENT BADGES
  // ==========================================
  if (section === 'stats') {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Stats &amp; Achievement Badges</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: 'Coins', val: player.coins.toLocaleString(), tone: 'text-amber-500' },
            { label: 'Rare Shards', val: shardBalance.toLocaleString(), tone: 'text-purple-500' },
            { label: 'Check-In Streak', val: `${checkInStatus.effectiveStreak}/7 Days`, tone: 'text-emerald-500' },
            { label: 'Charm', val: player.charm.toLocaleString(), tone: '' },
            { label: 'Games Played / Won', val: `${player.gamesPlayed} / ${player.gamesWon}`, tone: '' },
            { label: 'Invites', val: String(player.inviteCount), tone: '' },
          ].map((k) => (
            <div
              key={k.label}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <div className="text-[11px] text-slate-500">{k.label}</div>
              <div className={`text-base font-bold font-mono-num mt-0.5 ${k.tone}`}>{k.val}</div>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-bold">Achievement Badges</h3>
            </div>
            <span className="text-xs font-semibold text-amber-500 tabular-nums">
              {unlockedBadges.length} / {badges.length} Unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {badges.map((badge) => {
              const isPinned = featured?.id === badge.id && badge.unlocked;
              return (
                <div
                  key={badge.id}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    badge.unlocked
                      ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
                      : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/40 dark:bg-slate-950/40 opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          color: badge.unlocked ? badge.accent : '#64748b',
                          borderColor: badge.unlocked ? `${badge.accent}50` : 'rgba(100,116,139,0.25)',
                          backgroundColor: badge.unlocked ? `${badge.accent}18` : 'rgba(100,116,139,0.08)',
                        }}
                      >
                        {badge.unlocked ? <Award className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold truncate">{badge.title}</span>
                          <span
                            className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded"
                            style={{ color: badge.accent, backgroundColor: `${badge.accent}18` }}
                          >
                            {badge.tier}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {badge.description}
                        </div>
                      </div>
                    </div>

                    {badge.unlocked && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateFeaturedBadge(player.uid, badge.id);
                          audioFx.tap();
                        }}
                        className={`p-1.5 rounded-lg text-[10px] font-semibold shrink-0 transition-colors ${
                          isPinned
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                        }`}
                        title={isPinned ? 'Featured on Profile' : 'Pin to Profile'}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-500">
                      <span>{badge.progressLabel}</span>
                      <span>{badge.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${badge.pct}%`,
                          backgroundColor: badge.unlocked ? badge.accent : '#64748b',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: ROOM VISITORS (Guestbook)
  // ==========================================
  if (section === 'visitors') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Room Visitors &amp; Guestbook</h2>
          <button
            type="button"
            onClick={() => onEnterMyRoom(player.roomId)}
            className="text-xs font-semibold text-cyan-500"
          >
            Open Room
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="text-xs text-slate-500">
            Recent visitors who signed your personal Voice Room #{player.roomId} guestbook:
          </div>
          {visitors.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No guestbook signatures yet. Invite friends to Voice Room #{player.roomId}!
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visitors.map((v) => (
                <div key={v.id} className="py-3 flex items-start gap-3">
                  <AvatarFrameBadge
                    name={v.authorName}
                    frameId={v.authorFrame}
                    photoUrl={allPlayers.find((p) => p.uid === v.authorUid)?.avatarConfig?.photoDataUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold">
                      {v.authorName}{' '}
                      <span className="font-mono-num text-slate-400 font-normal">({v.authorCode})</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{v.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: INVITE FRIENDS
  // ==========================================
  if (section === 'invite') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Invite Friends</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-amber-500" />
                Earn Bonus Coins &amp; Activeness
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Friends joining via your User ID or Username start with +150 Coins, and you gain +40 Activeness &amp; +25 Charm!
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-amber-500">
              {player.inviteCount} Invited
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-500">Invite Link by User / Sponsor ID ({player.playerCode})</div>
              <div className="font-mono-num truncate">{inviteByIdLink}</div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => copyText('invId', inviteByIdLink)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
              >
                {copiedKey === 'invId' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => shareInvite(inviteByIdLink, 'User ID')}
                className="p-1.5 rounded-lg bg-amber-500 text-slate-950"
                aria-label="Share User ID invite"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-500">Invite Link by Username (@{player.username})</div>
              <div className="font-mono-num truncate">{inviteByUsernameLink}</div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => copyText('invUser', inviteByUsernameLink)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
              >
                {copiedKey === 'invUser' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => shareInvite(inviteByUsernameLink, 'Username')}
                className="p-1.5 rounded-lg bg-amber-500 text-slate-950"
                aria-label="Share Username invite"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: CONTRIBUTIONS / GIFTING
  // ==========================================
  if (section === 'contributions') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Contributions</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30">
              <div className="text-xs text-slate-500">Total Coins Gifted</div>
              <div className="text-xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400">
                {(player.totalCoinsGifted ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30">
              <div className="text-xs text-slate-500">Gifts Sent</div>
              <div className="text-xl font-extrabold font-mono-num text-rose-600 dark:text-rose-400">
                {(player.giftsSentCount ?? 0).toLocaleString()}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            Send gifts inside any Voice Room or Moment post to climb the Charm &amp; Top Donor rankings!
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab?.('ranks')}
            className="w-full py-2.5 rounded-xl bg-cyan-500 text-white text-xs font-bold"
          >
            View Live Gift &amp; Charm Leaderboards
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: CROSS-DEVICE CLOUD & SESSIONS
  // ==========================================
  if (section === 'devices') {
    const onlineCount = deviceSessions.filter((s) => s.status === 'online').length;
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Cross-Device Cloud &amp; Sessions</h2>
          <span className="text-xs font-mono-num text-emerald-500 font-bold">
            {onlineCount} Online
          </span>
        </div>

        <div className="p-5 rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-900 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Steam-Style Encrypted Cloud Profile
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Theme ({darkMode ? 'Dark' : 'Light'}), Wallpaper ({wallpaperPreset}), Badges, Coins, Friends &amp; Room state follow your login everywhere.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={cloudSaving}
              onClick={handleManualCloudSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cloudSaving ? 'animate-spin' : ''}`} />
              <span>{cloudSaving ? 'Syncing...' : 'Cloud Save Now'}</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>
              Last Cloud Sync:{' '}
              {player.lastCloudSyncMs
                ? new Date(player.lastCloudSyncMs).toLocaleString()
                : 'Auto-sync active'}
            </span>
            <span>User ID: {player.playerCode}</span>
          </div>
          {cloudSaveMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
              {cloudSaveMsg}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Logged-In Devices ({deviceSessions.length})
            </h3>
            <span className="text-[11px] text-slate-500">Live Firestore Presence</span>
          </div>

          {deviceSessions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Registering current device session in the cloud...
            </p>
          ) : (
            <div className="space-y-2.5">
              {deviceSessions.map((sess) => {
                const isThisDevice = sess.deviceId === localDeviceId;
                const isRevoked = sess.status === 'revoked';
                const IconComp =
                  sess.platform === 'mobile'
                    ? Smartphone
                    : sess.platform === 'tablet'
                      ? Tablet
                      : Monitor;
                return (
                  <div
                    key={sess.deviceId}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                      isThisDevice
                        ? 'border-cyan-500/45 bg-cyan-500/5'
                        : isRevoked
                          ? 'border-rose-500/30 bg-rose-500/5 opacity-75'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <IconComp className="w-4 h-4 text-cyan-500" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {sess.deviceLabel}
                          </span>
                          {isThisDevice && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950 text-[10px] font-black">
                              THIS DEVICE
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isRevoked
                                ? 'bg-rose-500/15 text-rose-500'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {sess.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num truncate">
                          {sess.activeRoomId
                            ? `Voice Room #${sess.activeRoomId}`
                            : sess.activeMatchId
                              ? `Match ${sess.activeMatchId}`
                              : `View: ${sess.activeTab || 'games'}`}{' '}
                          · {sess.darkMode ? 'Dark' : 'Light'} · {sess.wallpaperPreset || 'default'}
                        </div>
                      </div>
                    </div>

                    {!isThisDevice && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isRevoked && (
                          <button
                            type="button"
                            disabled={revokingId === sess.deviceId}
                            onClick={async () => {
                              setRevokingId(sess.deviceId);
                              try {
                                await revokeDeviceSession(player.uid, sess.deviceId);
                                audioFx.tap();
                              } finally {
                                setRevokingId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500 hover:text-white text-rose-500 text-[11px] font-bold transition-colors disabled:opacity-50"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>Remote Sign Out</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeDeviceSessionDoc(player.uid, sess.deviceId)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-500/10 text-slate-500 hover:text-rose-500"
                          title="Remove session history"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // SUB-VIEW: CUSTOMER SERVICE
  // ==========================================
  if (section === 'support') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between px-1 py-2 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-500 min-h-[40px]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to Me</span>
          </button>
          <h2 className="text-base font-bold">Customer Service</h2>
          <div className="w-16" aria-hidden="true" />
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-sm">
          <RGSBrandLogo variant="banner" subtitle="Player Support & Community Safety" />
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Need help with your User ID ({player.playerCode}), Room #{player.roomId}, Coins, or community moderation?
            You can report abusive Moments or messages directly via the flag icon, or open Analytics &amp; Preferences below.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => copyText('supportId', player.playerCode)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {copiedKey === 'supportId' ? 'Copied User ID!' : `Copy My ID (${player.playerCode})`}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab?.('analytics')}
              className="px-4 py-2 rounded-xl bg-cyan-500 text-white text-xs font-semibold"
            >
              Open Preferences &amp; Moderation
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // PRIMARY VIEW: FACEBOOK-STYLE RGS PROFILE SYSTEM
  // ==========================================
  const menuRows: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    onClick: () => void;
  }[] = [
    {
      id: 'gift_wall',
      label: 'Gift Wall & Rules',
      icon: Gift,
      badge: `${player.giftStarsTotal ?? 0}★ · ${FULL_GIFT_CATALOG.length} Gifts`,
      onClick: () => {
        setInspectTarget(null);
        setShowcaseTab('gift_wall');
        setShowcaseOpen(true);
      },
    },
    {
      id: 'gift_badges',
      label: 'Gift Badges',
      icon: Award,
      badge: player.activeGiftBadge
        ? GIFT_BADGES_CATALOG.find((b) => b.id === player.activeGiftBadge)?.title || 'Equipped'
        : `${GIFT_BADGES_CATALOG.length} Sets`,
      onClick: () => {
        setInspectTarget(null);
        setShowcaseTab('gift_badges');
        setShowcaseOpen(true);
      },
    },
    {
      id: 'bff_guard',
      label: 'BFF & Guard Slots',
      icon: HeartHandshake,
      badge: `${player.bffSlotsUnlocked ?? 1}/6 Slots`,
      onClick: () => {
        setInspectTarget(null);
        setShowcaseTab('bff');
        setShowcaseOpen(true);
      },
    },
    {
      id: 'moments',
      label: 'Global RGS Moments',
      icon: Star,
      onClick: () => onNavigateTab?.('moments'),
    },
    {
      id: 'stats',
      label: 'Stats & Badges',
      icon: Trophy,
      badge: `${unlockedBadges.length}/${badges.length} Badges`,
      onClick: () => setSection('stats'),
    },
    {
      id: 'visitors',
      label: 'Room Visitors',
      icon: Smile,
      badge: visitors.length > 0 ? `${visitors.length}` : undefined,
      onClick: () => setSection('visitors'),
    },
    {
      id: 'invite',
      label: 'Invite Friends',
      icon: UserPlus,
      badge: 'Earn +150c',
      onClick: () => setSection('invite'),
    },
    {
      id: 'contributions',
      label: 'Contributions',
      icon: Gift,
      badge: (player.totalCoinsGifted ?? 0) > 0 ? `${player.totalCoinsGifted}c` : undefined,
      onClick: () => setSection('contributions'),
    },
    {
      id: 'devices',
      label: 'Cross-Device Cloud & Sessions',
      icon: Monitor,
      badge: `${deviceSessions.filter((s) => s.status === 'online').length} Online`,
      onClick: () => setSection('devices'),
    },
    {
      id: 'support',
      label: 'Customer Service',
      icon: Headphones,
      onClick: () => setSection('support'),
    },
    {
      id: 'settings',
      label: 'Profile Settings',
      icon: Settings,
      onClick: () => setSection('edit'),
    },
    ...(onOpenWorkspace
      ? [
          {
            id: 'workspace',
            label: 'Google Drive, Sheets & Docs',
            icon: Globe,
            badge: 'Backup & Export',
            onClick: onOpenWorkspace,
          },
        ]
      : []),
  ];

  const coverBannerGradient =
    player.activeProfileTheme === 'theme_synth_night'
      ? 'from-[#0f172a] via-[#1e1b4b] to-[#1877F2]'
      : player.activeProfileTheme === 'theme_emerald_circuit'
        ? 'from-[#022c22] via-[#0f172a] to-[#059669]'
        : player.activeProfileTheme === 'theme_royal_sunset'
          ? 'from-[#451a03] via-[#881337] to-[#d97706]'
          : 'from-[#0B1736] via-[#123978] to-[#1877F2]';

  const activeChatBadgeObj = player.activeChatBadge
    ? EXTENDED_SHOP_CATALOG.find((i) => i.id === player.activeChatBadge)
    : null;

  const configuredSocialLinks = SOCIAL_PLATFORMS_CATALOG.map((platform) => ({
    platform,
    url: (player.socialLinks || {})[platform.id] || '',
  })).filter((entry) => isSafeHttpUrl(entry.url));

  const formatMomentTime = (ts?: { seconds?: number }) => {
    if (!ts?.seconds) return 'Just now';
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts.seconds);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* =================================================== */}
      {/* FACEBOOK-STYLE RGS COVER + CENTERED PROFILE HEADER  */}
      {/* =================================================== */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        {/* Top Facebook Bar inside Profile Card */}
        <div className="px-3 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 min-w-0">
            <RGSBrandLogo variant="header" />
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[140px] sm:max-w-xs">
              {player.displayName}
            </span>
            <RGSWordmark size="xs" />
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setSection('edit');
              }}
              aria-label="Edit profile details"
              title="Edit profile details"
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setFbTab('friends');
              }}
              aria-label="Search RGS Friends"
              title="Search RGS Friends"
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1. Cover Photo Area (Custom uploaded or RGS theme banner) */}
        <div className="px-2 sm:px-4 pt-2 sm:pt-3">
          <div
            className={`relative h-44 sm:h-56 rounded-2xl bg-gradient-to-br ${coverBannerGradient} overflow-hidden shadow-inner`}
          >
            {player.avatarConfig?.coverPhotoDataUrl ? (
              <img
                src={player.avatarConfig.coverPhotoDataUrl}
                alt={`${player.displayName} RGS Cover`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <>
                <img
                  src={RGS_MEDIA.heroShowcase}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover object-center opacity-35 mix-blend-luminosity pointer-events-none"
                />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_25%,rgba(255,255,255,0.16),transparent_55%)]" />
                <div className="absolute right-6 sm:right-10 top-1/2 -translate-y-1/2 opacity-20 pointer-events-none">
                  <RGSEmblem size={156} />
                </div>
              </>
            )}

            {/* Measured Scrim & Top-Left RGS Cover Badge */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20 pointer-events-none" />
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-md text-white text-[11px] font-bold border border-white/15">
                RAINAKSH GAMING SYSTEM (RGS)
              </span>
            </div>

            {/* Top-Right QR Quick Card */}
            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setShowQrModal(true);
              }}
              className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/45 hover:bg-black/65 backdrop-blur-md text-white text-xs font-semibold border border-white/20 transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">RGS QR</span>
            </button>

            {/* Bottom-Right Facebook Cover Circular Buttons (3D Avatar + Edit Cover Camera) */}
            <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onNavigateTab?.('store');
                }}
                aria-label="Open RGS 3D Avatar Studio"
                title="RGS 3D Avatar Studio"
                className="w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white border-2 border-white/90 shadow-lg flex items-center justify-center transition-colors"
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openPhotoStudio('cover')}
                aria-label="Add or edit cover photo"
                title="Add or edit cover photo"
                className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-900 border border-slate-200 shadow-lg flex items-center justify-center transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. Centered Overlapping Circular Profile Photo + Name + Bio + Actions (Matches Reference) */}
        <div className="px-4 sm:px-6 pb-4">
          <div className="flex flex-col items-center text-center -mt-14 sm:-mt-16 relative z-20 space-y-3">
            {/* Overlapping Circular Profile Picture + Camera Edit Badge */}
            <div className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setAvatarSheetOpen(true);
                }}
                aria-label="Profile picture options"
                className="w-full h-full rounded-full bg-white dark:bg-slate-900 ring-4 ring-white dark:ring-slate-900 shadow-xl flex items-center justify-center overflow-hidden hover:brightness-95 transition-all"
              >
                <AvatarFrameBadge
                  name={player.displayName}
                  frameId={player.activeFrame}
                  skinTone={player.avatarConfig.skinTone}
                  hairColor={player.avatarConfig.hairColor}
                  outfitColor={player.avatarConfig.outfitColor}
                  photoUrl={player.avatarConfig.photoDataUrl}
                  size="xxl"
                />
              </button>
              <button
                type="button"
                onClick={() => openPhotoStudio('avatar')}
                aria-label="Add, edit, or adjust profile picture"
                title="Add, edit, or adjust profile picture"
                className="absolute bottom-0.5 right-0.5 w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-[#1877F2] hover:text-white border-2 border-white dark:border-slate-900 text-slate-800 dark:text-slate-100 flex items-center justify-center shadow-md transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {/* Name + Verified + RGS + Bio */}
            <div className="space-y-1.5 max-w-xl">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {player.displayName}
                </h1>
                <CheckCircle2
                  className="w-5 h-5 text-[#1877F2] shrink-0"
                  aria-label="Verified RGS Member"
                />
                <RGSWordmark size="xs" />
                {activeChatBadgeObj && (
                  <span className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                    {activeChatBadgeObj.emoji} {activeChatBadgeObj.name.replace(' Chat Badge', '')}
                  </span>
                )}
              </div>

              {player.bio && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {player.bio}
                </p>
              )}

              {/* Unboxed Metadata */}
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-mono-num font-medium text-slate-700 dark:text-slate-200">
                  @{player.username}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-semibold text-slate-800 dark:text-slate-100">
                    {friendsList.length}
                  </strong>{' '}
                  friends
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-semibold text-slate-800 dark:text-slate-100">
                    {(player.charm || 0).toLocaleString()}
                  </strong>{' '}
                  charm
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">ID {player.playerCode}</span>
              </div>
            </div>

            {/* Facebook-Style Action Button Row: + Add to story | Edit profile | ... */}
            <div className="w-full max-w-md flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setStatusCreatorMode('status_text');
                  setStatusCreatorOpen(true);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add to story</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setSection('edit');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setFbTab('hub');
                }}
                aria-label="More RGS options"
                title="More RGS options"
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3. Facebook Pill-Style Horizontal Navigation Tab Bar (3D Active Pop) */}
          <nav
            aria-label="RGS Profile sections"
            className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar py-1"
          >
            {(
              [
                { id: 'posts' as const, label: 'Posts', count: myMoments.length },
                { id: 'about' as const, label: 'About' },
                {
                  id: 'friends' as const,
                  label: 'Friends',
                  count: acceptedFriends.length || friendsList.length,
                },
                { id: 'photos' as const, label: 'Photos & 3D' },
                { id: 'hub' as const, label: 'RGS Menu' },
              ] as const
            ).map((tab) => {
              const active = fbTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setFbTab(tab.id);
                  }}
                  className={`rgs-btn-3d px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
                    active
                      ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                      : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {'count' in tab && typeof tab.count === 'number' && tab.count > 0 && (
                    <span className="ml-1.5 text-xs font-mono-num opacity-90">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* =================================================== */}
      {/* VISUAL 7-DAY LOGIN STREAK TRACKER ON 'ME' TAB       */}
      {/* =================================================== */}
      <section
        aria-label="Daily Login Streak Tracker"
        className="rounded-2xl sm:rounded-3xl border border-amber-500/35 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Daily Login Streak
                </h2>
                <span className="font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {checkInStatus.effectiveStreak}/7 Days
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3 text-orange-500 shrink-0" />
                  Resets 12:00 AM IST ({liveTime.countdownFormatted})
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 font-semibold tabular-nums">
                  <Gem className="w-3 h-3 shrink-0" />
                  {shardBalance.toLocaleString()} Shards Owned
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!checkInStatus.checkedInToday ? (
              <button
                type="button"
                disabled={streakClaiming}
                onClick={handleStreakClaim}
                className="rgs-btn-3d rgs-btn-3d-active min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
              >
                {streakClaiming ? 'Claiming...' : `Claim Day ${checkInStatus.nextDay}`}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Checked In Today</span>
              </span>
            )}
            {onOpenCheckIn && (
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onOpenCheckIn();
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
              >
                Details
              </button>
            )}
          </div>
        </div>

        {/* Connected Streak Progress Bar */}
        <div className="space-y-2.5">
          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-purple-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.round((checkInStatus.effectiveStreak / 7) * 100))}%` }}
            />
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {WEEKLY_REWARDS.map((reward) => {
              const claimed = reward.day <= checkInStatus.effectiveStreak;
              const isTodayTarget = !checkInStatus.checkedInToday && reward.day === checkInStatus.nextDay;
              const isMilestone = reward.day === 7;
              return (
                <div
                  key={reward.day}
                  className={`relative rounded-xl border p-2 text-center transition-all flex flex-col items-center justify-between gap-1 ${
                    claimed
                      ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : isTodayTarget
                        ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-400/60 text-slate-900 dark:text-white'
                        : isMilestone
                          ? 'border-purple-500/40 bg-purple-500/10 text-slate-800 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-tight">
                    D{reward.day}
                  </div>
                  <div className="my-0.5">
                    {claimed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto" />
                    ) : isMilestone ? (
                      <Gem className="w-4 h-4 text-purple-500 mx-auto" />
                    ) : (
                      <Coins className="w-4 h-4 text-amber-500 mx-auto" />
                    )}
                  </div>
                  <div className="text-[10px] font-mono-num font-bold leading-tight">
                    +{reward.coins}c
                  </div>
                  {reward.shards > 0 && (
                    <div
                      className={`text-[9px] font-extrabold leading-tight ${
                        isMilestone ? 'text-purple-600 dark:text-purple-300' : 'text-cyan-600 dark:text-cyan-400'
                      }`}
                    >
                      +{reward.shards} Shards
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Day 7 Cosmetic Shards Milestone Highlight & Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5 text-purple-600 dark:text-purple-300 font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              Day 7 Milestone Bonus: <strong>+5 Cosmetic Shards</strong> &amp; Cobalt Pulse Frame
            </span>
          </span>
          {checkInStatus.effectiveStreak >= 7 ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              7-Day Milestone Reached!
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {7 - checkInStatus.effectiveStreak} day{7 - checkInStatus.effectiveStreak === 1 ? '' : 's'} to Day 7 bonus
            </span>
          )}
        </div>

        {streakFeedback && (
          <div
            role="status"
            className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
              streakFeedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
            }`}
          >
            {streakFeedback.text}
          </div>
        )}
      </section>

      {/* =================================================== */}
      {/* TAB 1: STORIES BAR + 2-COLUMN TIMELINE              */}
      {/* =================================================== */}
      {fbTab === 'posts' && (
        <div className="space-y-4">
          <RGSStoriesBar
            player={player}
            moments={moments}
            allPlayers={allPlayers}
            onOpenCreator={(mode) => {
              setStatusCreatorMode(mode);
              setStatusCreatorOpen(true);
            }}
            onOpenStoryViewer={(list, startIdx) => {
              setStatusViewerStories(list);
              setStatusViewerIndex(startIdx);
              setStatusViewerOpen(true);
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT SIDEBAR: INTRO, SHORTCUTS, SOCIAL HUB, FRIENDS GRID */}
          <div className="lg:col-span-5 space-y-4">
            {/* Intro Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Intro</h2>
                <button
                  type="button"
                  onClick={() => setSection('edit')}
                  className="text-xs font-semibold text-[#1877F2] dark:text-sky-400 hover:underline"
                >
                  Edit details
                </button>
              </div>

              <div className="text-center py-1 px-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {player.bio || 'Ready to compete, type fast, and host parties on RAINAKSH GAMING SYSTEM (RGS).'}
                </p>
              </div>

              {/* XP Bar inside Intro */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">RGS Level {player.level}</span>
                  <span className="font-mono-num text-[11px] text-slate-500">
                    {player.exp} / {nextLevelExp} XP
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1877F2] to-cyan-400"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
              </div>

              <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 pt-1">
                <li className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    From <strong className="font-semibold text-slate-900 dark:text-white">{player.country || 'India'}</strong>
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Keyboard className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="tabular-nums">
                    Typing peak <strong className="font-semibold text-slate-900 dark:text-white">{player.typingBestWpm || 0} WPM</strong> ·{' '}
                    {player.typingAvgAccuracy ?? 100}% accuracy
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Home className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="tabular-nums">
                    Host of Voice Room <strong className="font-semibold text-slate-900 dark:text-white">#{player.roomId}</strong>
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Member of <strong className="font-semibold text-slate-900 dark:text-white">RAINAKSH GAMING SYSTEM (RGS)</strong>
                  </span>
                </li>
                {player.relationshipTag !== 'NONE' && player.relationshipPartnerName && (
                  <li className="flex items-center gap-2.5 text-pink-600 dark:text-pink-400">
                    <HeartHandshake className="w-4 h-4 shrink-0" />
                    <span>
                      {player.relationshipTag} with <strong>{player.relationshipPartnerName}</strong> ({player.relationshipPoints} pts)
                    </span>
                  </li>
                )}
                {featured && (
                  <li className="flex items-center gap-2.5">
                    <Award className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>
                      Featured Badge: <strong className="font-semibold text-slate-900 dark:text-white">{featured.title}</strong>
                    </span>
                  </li>
                )}
              </ul>

              {/* 4 Quick Shortcuts Row preserved from RGS */}
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    if (onOpenCheckIn) onOpenCheckIn();
                    else onNavigateTab?.('ranks');
                  }}
                  className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors relative"
                >
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-white flex items-center justify-center shadow-sm">
                    <Crown className="w-4 h-4" />
                  </span>
                  {!checkInStatus.checkedInToday && (
                    <span className="absolute top-1 right-2 px-1 py-0.5 rounded bg-rose-500 text-white text-[9px] font-bold leading-none">
                      New
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">VIP</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    onNavigateTab?.('store');
                  }}
                  className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-pink-400 to-rose-500 text-white flex items-center justify-center shadow-sm">
                    <ShoppingBag className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Shop</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setFbTab('photos');
                  }}
                  className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-900 border border-amber-400/40 flex items-center justify-center shadow-sm">
                    <RGSEmblem size={20} />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">3D Show</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    onEnterMyRoom(player.roomId);
                  }}
                  className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-400 to-red-500 text-white flex items-center justify-center shadow-sm">
                    <Heart className="w-4 h-4 fill-white" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Love Home</span>
                </button>
              </div>
            </div>

            {/* Social Media Link Hub Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#1877F2]" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Social Link Hub
                  </h3>
                  <span className="text-xs font-mono-num text-slate-400">
                    {configuredSocialLinks.length}/16
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setSection('edit');
                  }}
                  className="text-xs font-semibold text-[#1877F2] dark:text-sky-400 hover:underline"
                >
                  Edit links
                </button>
              </div>

              {configuredSocialLinks.length === 0 ? (
                <div className="p-3.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add YouTube, Instagram, Discord, WhatsApp, X &amp; more to your public RGS card.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('edit')}
                    className="px-3.5 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#166FE5]"
                  >
                    Connect Platforms (+120c Quest)
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {configuredSocialLinks.slice(0, 6).map(({ platform, url }) => (
                    <a
                      key={platform.id}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-[#1877F2]/60 transition-colors min-h-[42px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-lg text-[10px] font-extrabold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: platform.accent }}
                        >
                          {platform.shortTag}
                        </span>
                        <span className="text-xs font-semibold truncate text-slate-800 dark:text-slate-100">
                          {platform.name}
                        </span>
                      </div>
                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Facebook 3x2 Friends Preview Grid */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Friends</h3>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {friendsList.length} RGS community members
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setFbTab('friends');
                  }}
                  className="text-xs font-semibold text-[#1877F2] dark:text-sky-400 hover:underline"
                >
                  See all friends
                </button>
              </div>

              {friendsList.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  Invite friends with your User ID ({player.playerCode}) to build your squad.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {friendsList.slice(0, 6).map((friend) => (
                    <button
                      key={friend.uid}
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setInspectTarget(friend);
                        setShowcaseTab('overview');
                        setShowcaseOpen(true);
                      }}
                      className="text-left group space-y-1"
                    >
                      <div className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-200/70 dark:border-slate-700/70 group-hover:border-[#1877F2] transition-colors">
                        <AvatarFrameBadge
                          name={friend.displayName}
                          frameId={friend.activeFrame}
                          skinTone={friend.avatarConfig?.skinTone}
                          hairColor={friend.avatarConfig?.hairColor}
                          outfitColor={friend.avatarConfig?.outfitColor}
                          photoUrl={friend.avatarConfig?.photoDataUrl}
                          size="md"
                        />
                      </div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {friend.displayName}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: INLINE POST COMPOSER & TIMELINE FEED */}
          <div className="lg:col-span-7 space-y-4">
            {/* Facebook "What's on your mind?" Composer */}
            <form
              onSubmit={handlePublishPost}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <AvatarFrameBadge
                  name={player.displayName}
                  frameId={player.activeFrame}
                  skinTone={player.avatarConfig.skinTone}
                  hairColor={player.avatarConfig.hairColor}
                  outfitColor={player.avatarConfig.outfitColor}
                  photoUrl={player.avatarConfig.photoDataUrl}
                  size="sm"
                />
                <textarea
                  ref={composerInputRef}
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  rows={2}
                  maxLength={500}
                  disabled={player.isMuted}
                  placeholder={
                    player.isMuted
                      ? 'Posting disabled while account is muted.'
                      : `What's on your mind, ${player.displayName}? Share an RGS update...`
                  }
                  className="flex-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-transparent focus:border-[#1877F2] px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none resize-none"
                />
              </div>

              {postImageDataUrl && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <img
                    src={postImageDataUrl}
                    alt="Timeline upload preview"
                    referrerPolicy="no-referrer"
                    className="max-h-60 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPostImageDataUrl('')}
                    aria-label="Remove attached photo"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-950/75 text-white hover:bg-rose-600 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer transition-colors min-h-[40px]">
                    <ImagePlus className="w-4 h-4" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleMomentImageSelect}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      audioFx.tap();
                      setStatusCreatorMode('status_text');
                      setStatusCreatorOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-[#128C7E] dark:text-[#25D366] transition-colors min-h-[40px]"
                  >
                    <Type className="w-4 h-4" />
                    <span>WA Status</span>
                  </button>
                  <select
                    aria-label="Post tag"
                    value={postTag}
                    onChange={(e) => setPostTag(e.target.value as MomentPost['tag'])}
                    className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer min-h-[40px]"
                  >
                    {MOMENT_TAGS.map((t) => (
                      <option key={t} value={t}>
                        #{t}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={postingMoment || !postContent.trim() || player.isMuted}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold disabled:opacity-45 transition-colors min-h-[40px]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{postingMoment ? 'Posting...' : 'Post'}</span>
                </button>
              </div>
            </form>

            {timelineNotice && (
              <div className="px-4 py-2.5 rounded-xl bg-[#1877F2]/10 border border-[#1877F2]/30 text-xs font-semibold text-[#1877F2] dark:text-sky-300">
                {timelineNotice}
              </div>
            )}

            {/* Timeline Filter Header Bar */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Posts</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  · {visibleTimelinePosts.length} updates
                </span>
              </div>
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setTimelineScope('mine')}
                  className={`rgs-btn-3d px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    timelineScope === 'mine'
                      ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  My Timeline
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineScope('community')}
                  className={`rgs-btn-3d px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    timelineScope === 'community'
                      ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  RGS Feed
                </button>
              </div>
            </div>

            {/* Timeline Posts List */}
            {visibleTimelinePosts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3 shadow-sm">
                <Sparkles className="w-8 h-8 text-[#1877F2] mx-auto" />
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {timelineScope === 'mine'
                    ? 'No posts on your RGS timeline yet'
                    : 'No community posts yet'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Share a typing milestone, WhatsApp-style status, or photo above to build your RAINAKSH GAMING SYSTEM (RGS) feed.
                </p>
                {timelineScope === 'mine' && moments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTimelineScope('community')}
                    className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    Browse RGS Community Feed ({moments.length})
                  </button>
                )}
              </div>
            ) : (
              visibleTimelinePosts.map((post) => {
                const isOwn = post.authorUid === player.uid;
                const isCommentsOpen = openCommentsId === post.id;
                const hasLiked = Boolean(likedPostIds[post.id]);
                const authorRecord =
                  post.authorUid === player.uid
                    ? player
                    : allPlayers.find((p) => p.uid === post.authorUid);
                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
                  >
                    {/* Post Header */}
                    <div className="p-4 flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarFrameBadge
                          name={post.authorName}
                          frameId={post.authorFrame}
                          photoUrl={authorRecord?.avatarConfig?.photoDataUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {post.authorName}
                            </span>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />
                            <RGSWordmark size="xs" framed={false} />
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{formatMomentTime(post.createdAt as { seconds?: number })}</span>
                            <span aria-hidden="true">·</span>
                            <span>#{post.tag}</span>
                            <span aria-hidden="true">·</span>
                            <span>Lv.{post.authorLevel}</span>
                          </div>
                        </div>
                      </div>

                      {isOwn && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              editingPostId === post.id
                                ? setEditingPostId(null)
                                : startEditingPost(post)
                            }
                            aria-label="Edit post"
                            title="Edit post"
                            className="p-2 rounded-lg text-slate-400 hover:text-[#1877F2] hover:bg-sky-50 dark:hover:bg-sky-500/10 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOwnPost(post)}
                            aria-label="Delete post"
                            title="Delete post"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Post Body (or Inline Facebook-Style Edit Mode) */}
                    {editingPostId === post.id ? (
                      <div className="px-4 pb-3 space-y-2.5">
                        <textarea
                          value={editPostContent}
                          onChange={(e) => setEditPostContent(e.target.value)}
                          rows={3}
                          maxLength={500}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-[#1877F2]/50 text-sm focus:outline-none resize-none"
                        />
                        {editPostImageDataUrl && (
                          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-56">
                            <img
                              src={editPostImageDataUrl}
                              alt="Post edit preview"
                              referrerPolicy="no-referrer"
                              className="w-full max-h-56 object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => setEditPostImageDataUrl('')}
                              className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white"
                              aria-label="Remove post image"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <select
                              value={editPostTag}
                              onChange={(e) => setEditPostTag(e.target.value as MomentPost['tag'])}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                            >
                              {MOMENT_TAGS.map((t) => (
                                <option key={t} value={t}>
                                  #{t}
                                </option>
                              ))}
                            </select>
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer">
                              <ImagePlus className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Photo</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleEditMomentImageSelect}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPostId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={savingPostEdit || !editPostContent.trim()}
                              onClick={() => handleSavePostEdit(post)}
                              className="rgs-btn-3d rgs-btn-3d-active px-3.5 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold disabled:opacity-50"
                            >
                              {savingPostEdit ? 'Saving...' : 'Save Changes'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="px-4 pb-3 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {post.content}
                        </div>

                        {post.imageDataUrl && (
                          <div className="border-y border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                            <img
                              src={post.imageDataUrl}
                              alt={`${post.authorName} moment`}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-96 object-cover"
                            />
                          </div>
                        )}
                      </>
                    )}

                    {/* Counts Summary */}
                    <div className="px-4 py-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 tabular-nums">
                      <span>{post.likesCount} likes</span>
                      <span>{post.giftsCount} rose gifts</span>
                    </div>

                    {/* Facebook Action Bar: Like / Comment / Gift Rose / Share */}
                    <div className="grid grid-cols-4 divide-x divide-slate-100 dark:divide-slate-800 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => handleLikePost(post)}
                        className={`py-2.5 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px] ${
                          hasLiked ? 'text-[#1877F2]' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                        <span>{hasLiked ? 'Liked' : 'Like'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenCommentsId(isCommentsOpen ? null : post.id)}
                        className="py-2.5 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Comment</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGiftRoseOnPost(post)}
                        className="py-2.5 flex items-center justify-center gap-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors min-h-[44px]"
                      >
                        <Gift className="w-4 h-4" />
                        <span>Rose 20c</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `post-${post.id}`,
                            `${post.authorName} on RAINAKSH GAMING SYSTEM (RGS): "${post.content.slice(0, 120)}" · ${inviteByUsernameLink}`
                          )
                        }
                        className="py-2.5 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-h-[44px]"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>{copiedKey === `post-${post.id}` ? 'Copied' : 'Share'}</span>
                      </button>
                    </div>

                    {/* Comments Drawer */}
                    {isCommentsOpen && (
                      <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        {postComments.length === 0 ? (
                          <div className="text-xs text-slate-400">
                            No comments yet. Be the first to reply!
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {postComments.map((c) => (
                              <div
                                key={c.id}
                                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs"
                              >
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {c.authorName}
                                </span>{' '}
                                <span className="text-slate-600 dark:text-slate-300">{c.text}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <form onSubmit={handleCommentSubmit} className="flex gap-2">
                          <input
                            type="text"
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            maxLength={240}
                            placeholder="Write a comment..."
                            className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-[#1877F2]"
                          />
                          <button
                            type="submit"
                            disabled={!commentDraft.trim() || player.isMuted}
                            className="px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-semibold disabled:opacity-45"
                          >
                            Reply
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 2: FACEBOOK ABOUT (DETAILS, TYPING CARD, STATS) */}
      {/* =================================================== */}
      {fbTab === 'about' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">About {player.displayName}</h2>
              <button
                type="button"
                onClick={() => setSection('edit')}
                className="text-xs font-semibold text-[#1877F2] hover:underline"
              >
                Edit
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">User / Sponsor ID</span>
                <button
                  type="button"
                  onClick={() => copyText('aboutCode', player.playerCode)}
                  className="font-mono-num font-bold text-[#1877F2] inline-flex items-center gap-1"
                >
                  {player.playerCode}
                  {copiedKey === 'aboutCode' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Handle</span>
                <span className="font-mono-num font-semibold">@{player.username}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Voice Room (Locked)</span>
                <span className="font-mono-num font-semibold">#{player.roomId}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">RGS Plan &amp; Status</span>
                <span className="font-semibold text-right">
                  {(() => {
                    const pObj =
                      RGS_PLANS_CATALOG.find(
                        (p) =>
                          p.id ===
                          (player.approvalStatus === 'pending' && player.requestedPlanId
                            ? player.requestedPlanId
                            : player.selectedPlanId || 'free_gaming')
                      ) || RGS_PLANS_CATALOG[0];
                    return `${pObj.code} · ${(player.approvalStatus || 'active').toUpperCase()}`;
                  })()}
                </span>
              </div>
              {player.sponsorId && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500">Sponsor ID</span>
                  <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                    {player.sponsorId}
                  </span>
                </div>
              )}
              {privInfo?.phone && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500">Mobile</span>
                  <span className="font-mono-num font-semibold">{privInfo.phone}</span>
                </div>
              )}
              {privInfo?.upiAddress && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-500">Payout UPI ID</span>
                  <span className="font-mono-num font-semibold text-cyan-600 dark:text-cyan-400">
                    {privInfo.upiAddress}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Country</span>
                <span className="font-semibold">{player.country || 'India'}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Gender</span>
                <span className="font-semibold capitalize">{player.gender}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-slate-500">Coins / Shards</span>
                <span className="font-mono-num font-semibold">
                  {player.coins.toLocaleString()}c · {shardBalance} Shards
                </span>
              </div>
            </div>
            {player.adminNote && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
                Admin Note: {player.adminNote}
              </div>
            )}
            <div className="pt-2 flex flex-wrap gap-2">
              {onOpenUpgrade && (
                <button
                  type="button"
                  onClick={onOpenUpgrade}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-extrabold"
                >
                  {player.approvalStatus === 'rejected'
                    ? 'Resubmit RGS Plan Payment'
                    : player.selectedPlanId && player.selectedPlanId !== 'free_gaming'
                      ? 'Upgrade Higher RGS Plan'
                      : 'Upgrade to RGS Earning Plan (₹10+)'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSection('stats')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
              >
                All Badges ({unlockedBadges.length}/{badges.length})
              </button>
              <button
                type="button"
                onClick={() => setSection('invite')}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#166FE5]"
              >
                Invite Friends
              </button>
            </div>
          </div>

          {/* Shareable Social & Typing Stats Card */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-extrabold">Typing &amp; Party Identity Card</h3>
                <RGSWordmark size="xs" />
              </div>
              <button
                type="button"
                onClick={handleShareTypingCard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                {copiedKey === 'shareCard' ? 'Copied Card!' : 'Share Card'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-[10px] text-slate-300 uppercase">Best Speed</div>
                <div className="text-lg font-extrabold font-mono-num text-cyan-300">
                  {player.typingBestWpm || 0} <span className="text-xs">WPM</span>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-[10px] text-slate-300 uppercase">Accuracy</div>
                <div className="text-lg font-extrabold font-mono-num text-emerald-300">
                  {player.typingAvgAccuracy ?? 100}%
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-[10px] text-slate-300 uppercase">Races / Boss</div>
                <div className="text-lg font-extrabold font-mono-num text-amber-300">
                  {player.typingRacesWon || 0} / {player.typingBossHighScore || 0}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-[10px] text-slate-300 uppercase">Giveaway Tickets</div>
                <div className="text-lg font-extrabold font-mono-num text-purple-300 inline-flex items-center justify-center gap-1">
                  <Ticket className="w-4 h-4" />
                  {player.giveawayTickets || 0}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 pt-1 border-t border-white/10">
              <span>
                Party Lv.{player.level} · Charm {(player.charm || 0).toLocaleString()} · Lessons{' '}
                {player.typingLessonsCompleted || 0}
              </span>
              <span>
                {unlockedBadges.slice(0, 3).map((b) => b.title).join(' · ') || 'Unlock Badges in Games'}
              </span>
            </div>
          </div>

          {/* Steam Cross-Device Cloud & Active Sessions Card */}
          <div className="lg:col-span-12 rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Steam Cross-Device Cloud &amp; Sessions
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {deviceSessions.filter((s) => s.status === 'online').length} active device(s) synced · Theme, Wallpaper &amp; Room saved in cloud
                </div>
                {cloudSaveMsg && (
                  <div className="text-[11px] font-semibold text-emerald-500 mt-0.5">
                    {cloudSaveMsg}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={cloudSaving}
                onClick={handleManualCloudSave}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold disabled:opacity-50"
              >
                {cloudSaving ? 'Saving...' : 'Cloud Save Now'}
              </button>
              <button
                type="button"
                onClick={() => setSection('devices')}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-xs font-bold"
              >
                Manage Devices ({deviceSessions.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 3: FACEBOOK FRIENDS & BFF SQUAD DIRECTORY       */}
      {/* =================================================== */}
      {fbTab === 'friends' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1877F2]" />
                RGS Friends &amp; Community ({acceptedFriends.length} Friends · {friendsList.length} Members)
              </h2>
              <p className="text-xs text-slate-500">
                Add or unfriend players Facebook-style, accept requests, or inspect Gift Walls.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInspectTarget(null);
                  setShowcaseTab('bff');
                  setShowcaseOpen(true);
                }}
                className="rgs-btn-3d px-3 py-2 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-400 text-xs font-semibold hover:bg-pink-500/25"
              >
                BFF &amp; Guard ({player.bffSlotsUnlocked ?? 1}/6)
              </button>
              <button
                type="button"
                onClick={() => setSection('invite')}
                className="rgs-btn-3d rgs-btn-3d-active px-3 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-semibold"
              >
                Invite (+150c)
              </button>
            </div>
          </div>

          {friendActionNotice && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {friendActionNotice}
            </div>
          )}

          {/* Incoming Friend Requests */}
          {incomingFriendRequests.length > 0 && (
            <div className="p-3.5 rounded-2xl border border-[#1877F2]/35 bg-[#1877F2]/5 space-y-2.5">
              <div className="text-xs font-extrabold text-[#1877F2] dark:text-sky-400">
                Friend Requests ({incomingFriendRequests.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {incomingFriendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{req.requesterName}</div>
                      <div className="text-[11px] font-mono-num text-slate-500">{req.requesterCode}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await respondFriendRequest(req, true);
                          audioFx.coin();
                          notifyFriend(`You and ${req.requesterName} are now Friends!`);
                        }}
                        className="rgs-btn-3d px-2.5 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await respondFriendRequest(req, false);
                          audioFx.tap();
                          notifyFriend('Request removed.');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={friendQuery}
              onChange={(e) => setFriendQuery(e.target.value)}
              placeholder="Search friends by name, @username, or ID..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-[#1877F2]"
            />
          </div>

          {filteredFriends.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No matching community players found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFriends.slice(0, 24).map((friend) => {
                const fs = getFriendshipFor(friend.uid);
                const isFriend = fs?.status === 'accepted';
                const isOutgoing = fs?.status === 'pending' && fs.requesterUid === player.uid;
                const isIncoming = fs?.status === 'pending' && fs.recipientUid === player.uid;

                return (
                  <div
                    key={friend.uid}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 flex flex-col justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setInspectTarget(friend);
                        setShowcaseTab('overview');
                        setShowcaseOpen(true);
                      }}
                      className="flex items-center gap-3 min-w-0 text-left"
                    >
                      <AvatarFrameBadge
                        name={friend.displayName}
                        frameId={friend.activeFrame}
                        skinTone={friend.avatarConfig?.skinTone}
                        hairColor={friend.avatarConfig?.hairColor}
                        outfitColor={friend.avatarConfig?.outfitColor}
                        photoUrl={friend.avatarConfig?.photoDataUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {friend.displayName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          @{friend.username} · Lv.{friend.level} · {friend.charm || 0} Charm
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {isFriend && fs ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await cancelOrUnfriend(fs.id);
                            audioFx.tap();
                            notifyFriend(`Unfriended ${friend.displayName}.`);
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500 hover:text-white transition-colors"
                        >
                          Friends · Unfriend
                        </button>
                      ) : isOutgoing && fs ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await cancelOrUnfriend(fs.id);
                            audioFx.tap();
                            notifyFriend('Friend request cancelled.');
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                        >
                          Requested (Cancel)
                        </button>
                      ) : isIncoming && fs ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await respondFriendRequest(fs, true);
                            audioFx.coin();
                            notifyFriend(`Accepted ${friend.displayName}'s request!`);
                          }}
                          className="rgs-btn-3d flex-1 px-2.5 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold"
                        >
                          Accept Request
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await sendFriendRequest(player, friend);
                            if (res.ok) {
                              audioFx.coin();
                              notifyFriend(`Friend request sent to ${friend.displayName}!`);
                            } else {
                              notifyFriend(res.error || 'Unable to send request.');
                            }
                          }}
                          className="rgs-btn-3d flex-1 px-2.5 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold"
                        >
                          + Add Friend
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          audioFx.tap();
                          setInspectTarget(friend);
                          setShowcaseTab('gift_wall');
                          setShowcaseOpen(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#1877F2] text-xs font-semibold shrink-0"
                      >
                        Gift Wall
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 4: PHOTOS, 3D STAGE & GIFT SHOWCASE             */}
      {/* =================================================== */}
      {fbTab === 'photos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Interactive 3D Stage */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <RGSBrandLogo variant="inline" />
                <span className="text-slate-400">· 3D Avatar Stage</span>
              </div>
              <button
                type="button"
                onClick={togglePlayShow}
                className="text-xs font-semibold text-[#1877F2] hover:underline"
              >
                {showPlayShowOnHome ? 'Shown on Home' : 'Hidden on Home'}
              </button>
            </div>
            <Avatar3D
              config={player.avatarConfig}
              frameId={player.activeFrame}
              heightClass="h-64"
              caption={`Lv.${player.level} · Room #${player.roomId}`}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setInspectTarget(null);
                  setShowcaseTab('gift_wall');
                  setShowcaseOpen(true);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-bold"
              >
                Gift Wall ({player.giftStarsTotal ?? 0}★)
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectTarget(null);
                  setShowcaseTab('gift_badges');
                  setShowcaseOpen(true);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 text-xs font-bold"
              >
                Gift Badges ({GIFT_BADGES_CATALOG.length})
              </button>
            </div>
          </div>

          {/* Uploaded Moment Photos */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Uploaded Timeline Photos</h3>
              <button
                type="button"
                onClick={() => {
                  setFbTab('posts');
                  window.setTimeout(() => composerInputRef.current?.focus(), 60);
                }}
                className="text-xs font-semibold text-[#1877F2] hover:underline"
              >
                Upload Photo
              </button>
            </div>
            {myMoments.filter((m) => Boolean(m.imageDataUrl)).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                Photos attached to your timeline posts appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {myMoments
                  .filter((m) => Boolean(m.imageDataUrl))
                  .map((m) => (
                    <div
                      key={m.id}
                      className="aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
                    >
                      <img
                        src={m.imageDataUrl}
                        alt={m.content.slice(0, 40)}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* TAB 5: RGS ACCOUNT MENU, PWA & ROOM SHORTCUT        */}
      {/* =================================================== */}
      {fbTab === 'hub' && (
        <div className="max-w-2xl mx-auto space-y-4">
          <PWAInstallButton showCardFallback />

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-sm">
            {menuRows.map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    row.onClick();
                  }}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <Icon className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {row.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {row.badge && (
                      <span className="text-xs font-semibold text-amber-500">{row.badge}</span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                onEnterMyRoom(player.roomId);
              }}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-cyan-50/60 dark:hover:bg-cyan-500/10 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <Home className="w-5 h-5 text-[#1877F2] shrink-0" />
                <span className="text-sm font-semibold text-[#1877F2] dark:text-sky-400">
                  My Voice Room #{player.roomId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#1877F2]" />
                <ChevronRight className="w-4 h-4 text-[#1877F2] shrink-0" />
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Facebook Profile Picture Bottom Action Sheet */}
      {avatarSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Profile Picture Options"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2 shadow-2xl">
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-2 sm:hidden" />
            <div className="flex items-center justify-between px-2 pb-1 border-b border-slate-100 dark:border-slate-800">
              <RGSBrandLogo variant="inline" />
              <button
                type="button"
                onClick={() => setAvatarSheetOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close options"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {player.avatarConfig?.photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setAvatarSheetOpen(false);
                  setViewFullPhotoMode('avatar');
                }}
                className="w-full px-3.5 py-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100 text-left"
              >
                <Search className="w-4 h-4 text-[#1877F2]" />
                <span>View Profile Picture</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openPhotoStudio('avatar')}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100 text-left"
            >
              <Camera className="w-4 h-4 text-[#1877F2]" />
              <span>Add / Edit / Adjust Profile Photo</span>
            </button>

            <button
              type="button"
              onClick={() => openPhotoStudio('cover')}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100 text-left"
            >
              <ImagePlus className="w-4 h-4 text-emerald-500" />
              <span>Add / Edit Cover Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setAvatarSheetOpen(false);
                onNavigateTab?.('store');
              }}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-100 text-left"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Customize 3D RGS Avatar &amp; Frame</span>
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen View Profile / Cover Photo Modal */}
      {viewFullPhotoMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setViewFullPhotoMode(null)}
            aria-label="Close photo view"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={
              viewFullPhotoMode === 'avatar'
                ? player.avatarConfig?.photoDataUrl
                : player.avatarConfig?.coverPhotoDataUrl
            }
            alt={player.displayName}
            referrerPolicy="no-referrer"
            className={`max-w-md w-full object-contain shadow-2xl ${
              viewFullPhotoMode === 'avatar' ? 'rounded-full aspect-square object-cover' : 'rounded-2xl'
            }`}
          />
        </div>
      )}

      {/* Full Public Profile Showcase / Gift Wall / BFF / Guard Modal */}
      <GiftAndProfileModal
        open={showcaseOpen}
        viewer={player}
        target={inspectTarget || player}
        allPlayers={allPlayers}
        initialTab={showcaseTab}
        onClose={() => {
          setShowcaseOpen(false);
          setInspectTarget(null);
        }}
        onStartChat={() => onNavigateTab?.('social')}
        onEnterRoom={onEnterMyRoom}
      />

      {renderQrModal()}
      {renderPhotoStudioModal()}

      <RGSStatusCreatorModal
        open={statusCreatorOpen}
        initialMode={statusCreatorMode}
        player={player}
        onClose={() => setStatusCreatorOpen(false)}
        onPublished={(msg) => {
          setTimelineNotice(msg);
          window.setTimeout(() => setTimelineNotice(''), 2500);
        }}
      />

      <RGSStatusViewerModal
        open={statusViewerOpen}
        stories={statusViewerStories}
        initialIndex={statusViewerIndex}
        allPlayers={allPlayers}
        onClose={() => setStatusViewerOpen(false)}
        onLike={handleLikePost}
        onGiftRose={handleGiftRoseOnPost}
        onReply={handleReplyFromStatusViewer}
      />
    </div>
  );
};
