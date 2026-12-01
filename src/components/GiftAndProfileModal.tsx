import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Check,
  Coins,
  Crown,
  Diamond,
  ExternalLink,
  Gift,
  HeartHandshake,
  HelpCircle,
  Home,
  Keyboard,
  Link2,
  Lock,
  MapPin,
  MessageSquare,
  Shield,
  Sparkles,
  Star,
  Swords,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase/firebaseClient';
import {
  BFF_AUCTION_COST,
  BFF_GUARD_THRESHOLD,
  BFF_SLOT_COSTS,
  BFF_TYPES,
  BffBond,
  BffType,
  CatalogGiftDefinition,
  CHARM_LEVELS,
  computeCharmForGift,
  expForNextLevel,
  EXTENDED_SHOP_CATALOG,
  FriendshipRecord,
  FULL_GIFT_CATALOG,
  getBffLevelInfo,
  getCharmLevelProgress,
  GIFT_BADGES_CATALOG,
  GiftRecord,
  GiftWallEntry,
  GuardLink,
  Guild,
  isSafeHttpUrl,
  MomentPost,
  PartyRoom,
  PlayerProfile,
  RivalryRecord,
  SOCIAL_PLATFORMS_CATALOG,
  STAR_MILESTONES,
} from '../types/ioisplay';
import {
  cancelOrUnfriend,
  makeFriendshipId,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendships,
} from '../firebase/friendshipService';
import {
  challengeEnemyToDuel,
  makeRivalryId,
  markPlayerAsEnemy,
  subscribeRivalries,
} from '../firebase/rivalryService';
import {
  claimStarMilestone,
  equipProfileShowcaseCosmetics,
  getShopItemName,
  proposeBffBond,
  respondBffBond,
  sendCatalogGift,
  unlockBffSlot,
} from '../firebase/giftAndBffService';
import { AvatarFrameBadge } from './AvatarFrameBadge';
import { audioFx } from '../utils/audioFx';
import { RGSEmblem, RGSWordmark } from './RGSBrandLogo';

export type ShowcaseTab =
  | 'overview'
  | 'moments'
  | 'gift_wall'
  | 'gift_badges'
  | 'records'
  | 'bff'
  | 'guard'
  | 'room_family';

interface GiftAndProfileModalProps {
  open: boolean;
  viewer: PlayerProfile;
  target: PlayerProfile;
  allPlayers: PlayerProfile[];
  initialTab?: ShowcaseTab;
  roomIdContext?: string;
  onClose: () => void;
  onStartChat?: (peer: PlayerProfile) => void;
  onEnterRoom?: (roomId: string) => void;
  onJoinMatch?: (matchId: string) => void;
}

function getProfileEffectGradient(effectId?: string): string {
  switch (effectId) {
    case 'effect_peak_genting':
      return 'from-sky-900 via-indigo-900 to-amber-700/80';
    case 'effect_fire_hawk':
      return 'from-rose-950 via-orange-900 to-amber-700/85';
    case 'effect_masquerade':
      return 'from-purple-950 via-fuchsia-900 to-amber-600/80';
    default:
      return 'from-slate-900 via-indigo-950 to-slate-900';
  }
}

export const GiftAndProfileModal: React.FC<GiftAndProfileModalProps> = ({
  open,
  viewer,
  target,
  allPlayers,
  initialTab = 'gift_wall',
  roomIdContext = '',
  onClose,
  onStartChat,
  onEnterRoom,
  onJoinMatch,
}) => {
  const [tab, setTab] = useState<ShowcaseTab>(initialTab);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showCharmTiersModal, setShowCharmTiersModal] = useState(false);

  const [giftWall, setGiftWall] = useState<Record<string, GiftWallEntry>>({});
  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [records, setRecords] = useState<GiftRecord[]>([]);
  const [guardLinks, setGuardLinks] = useState<GuardLink[]>([]);
  const [bffBonds, setBffBonds] = useState<BffBond[]>([]);
  const [targetRoom, setTargetRoom] = useState<PartyRoom | null>(null);
  const [targetGuild, setTargetGuild] = useState<Guild | null>(null);

  const [giftFilter, setGiftFilter] = useState<'all' | 'lit' | 'unlit' | 'luxury' | 'surprising'>('all');
  const [selectedGift, setSelectedGift] = useState<CatalogGiftDefinition>(FULL_GIFT_CATALOG[0]);
  const [giftQty, setGiftQty] = useState<number>(1);
  const [isPrivateGift, setIsPrivateGift] = useState<boolean>(false);
  const [sendingGift, setSendingGift] = useState(false);

  const [selectedBffType, setSelectedBffType] = useState<BffType>('BESTIES');
  const [bffTargetUid, setBffTargetUid] = useState<string>('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [rivalries, setRivalries] = useState<RivalryRecord[]>([]);
  const lastGiftSentAtRef = useRef<number>(0);

  const isOwnProfile = viewer.uid === target.uid;

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback(null);
      setBffTargetUid(isOwnProfile ? '' : target.uid);
    }
  }, [open, initialTab, isOwnProfile, target.uid]);

  useEffect(() => {
    if (!open || !viewer.uid || isOwnProfile) {
      setRivalries([]);
      return;
    }
    return subscribeRivalries(viewer.uid, setRivalries);
  }, [open, viewer.uid, isOwnProfile]);

  const activeRivalry = useMemo(() => {
    if (isOwnProfile) return null;
    const rid = makeRivalryId(viewer.uid, target.uid);
    return rivalries.find((r) => r.id === rid) || null;
  }, [rivalries, viewer.uid, target.uid, isOwnProfile]);

  useEffect(() => {
    if (!open || !target.uid) return;

    const unsubWall = onSnapshot(
      query(collection(db, 'players', target.uid, 'gift_wall'), where('totalCount', '>=', 1)),
      (snap) => {
        const map: Record<string, GiftWallEntry> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as GiftWallEntry;
        });
        setGiftWall(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `players/${target.uid}/gift_wall`)
    );

    const unsubMoments = onSnapshot(
      query(
        collection(db, 'moments'),
        where('authorUid', '==', target.uid),
        where('isFlagged', '==', false),
        limit(25)
      ),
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

    // Respect security rules on /gift_records: private gifts visible only to participants
    const recordsQuery = isOwnProfile
      ? query(collection(db, 'gift_records'), where('recipientUid', '==', target.uid), limit(45))
      : query(
          collection(db, 'gift_records'),
          where('recipientUid', '==', target.uid),
          where('isPrivate', '==', false),
          limit(45)
        );

    const unsubRecords = onSnapshot(
      recordsQuery,
      (snap) => {
        const ninetyDaysAgoSec = Math.floor(Date.now() / 1000) - 90 * 86400;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GiftRecord, 'id'>) }))
          .filter((r) => {
            const sec = (r.createdAt as { seconds?: number } | undefined)?.seconds;
            return !sec || sec >= ninetyDaysAgoSec;
          })
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });
        setRecords(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'gift_records')
    );

    const unsubGuards = onSnapshot(
      query(
        collection(db, 'guards'),
        where('targetUid', '==', target.uid),
        where('guardPoints', '>=', 0),
        limit(30)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GuardLink, 'id'>) }))
          .sort((a, b) => b.guardPoints - a.guardPoints);
        setGuardLinks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'guards')
    );

    const bffQuery = isOwnProfile
      ? query(collection(db, 'bff_bonds'), where('participants', 'array-contains', target.uid), limit(25))
      : query(
          collection(db, 'bff_bonds'),
          where('participants', 'array-contains', target.uid),
          where('status', '==', 'active'),
          limit(25)
        );

    const unsubBff = onSnapshot(
      bffQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BffBond, 'id'>) }))
          .filter((b) => b.status !== 'declined');
        setBffBonds(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bff_bonds')
    );

    if (target.roomId) {
      getDoc(doc(db, 'rooms', target.roomId))
        .then((s) => {
          if (s.exists()) setTargetRoom(s.data() as PartyRoom);
        })
        .catch(() => {});
    }

    if (target.guildId) {
      getDoc(doc(db, 'guilds', target.guildId))
        .then((s) => {
          if (s.exists()) setTargetGuild(s.data() as Guild);
          else setTargetGuild(null);
        })
        .catch(() => {});
    } else {
      setTargetGuild(null);
    }

    return () => {
      unsubWall();
      unsubMoments();
      unsubRecords();
      unsubGuards();
      unsubBff();
    };
  }, [open, target.uid, target.roomId, target.guildId, isOwnProfile]);

  useEffect(() => {
    if (!open || !viewer.uid) return;
    return subscribeFriendships(viewer.uid, setFriendships);
  }, [open, viewer.uid]);

  const wallEntries = Object.values(giftWall);
  const litGiftsCount = wallEntries.length;
  const totalWallGifts = FULL_GIFT_CATALOG.length;
  const totalStarsEarned = wallEntries.reduce((sum, entry) => sum + (entry.stars || 0), 0);
  const maxStarsPossible = totalWallGifts * 3;

  const filteredGifts = useMemo(() => {
    return FULL_GIFT_CATALOG.filter((g) => {
      const lit = Boolean(giftWall[g.id]);
      if (giftFilter === 'lit') return lit;
      if (giftFilter === 'unlit') return !lit;
      if (giftFilter === 'luxury') return g.category === 'luxury';
      if (giftFilter === 'surprising') return Boolean(g.isSurprising);
      return true;
    });
  }, [giftFilter, giftWall]);

  const activeBffBonds = bffBonds.filter((b) => b.status === 'active');
  const pendingBffBonds = bffBonds.filter((b) => b.status === 'pending');
  const unlockedBffSlots = target.bffSlotsUnlocked ?? 1;
  const totalGuardScore = guardLinks.reduce((sum, g) => sum + (g.guardPoints || 0), 0);
  const bffLevel = getBffLevelInfo(activeBffBonds.length, totalGuardScore);

  const charmInfo = getCharmLevelProgress(target.charm || 0);
  const nextExpReq = expForNextLevel(target.level || 1);

  const selectedBffTarget =
    allPlayers.find((p) => p.uid === bffTargetUid) ||
    (!isOwnProfile ? target : allPlayers.find((p) => p.uid !== viewer.uid) || null);

  const guardBetweenViewerAndBffTarget = useMemo(() => {
    if (!selectedBffTarget) return 0;
    const match = guardLinks.find(
      (g) =>
        (g.supporterUid === viewer.uid && g.targetUid === selectedBffTarget.uid) ||
        (g.supporterUid === selectedBffTarget.uid && g.targetUid === viewer.uid)
    );
    return match?.guardPoints ?? 0;
  }, [guardLinks, selectedBffTarget, viewer.uid]);

  if (!open) return null;

  const notify = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleSendGiftSubmit = async () => {
    if (sendingGift) return;
    setSendingGift(true);
    const now = Date.now();
    const isComboStreak = now - lastGiftSentAtRef.current < 6500;
    try {
      const res = await sendCatalogGift({
        sender: viewer,
        recipient: target,
        gift: selectedGift,
        quantity: giftQty,
        isPrivate: isPrivateGift,
        roomId: roomIdContext,
        isComboStreak,
      });
      if (!res.ok) {
        audioFx.error();
        notify(false, res.error || 'Could not send gift.');
        return;
      }
      lastGiftSentAtRef.current = now;
      audioFx.gift();
      const parts = [
        `Sent ${giftQty}x ${selectedGift.name}`,
        `Charm ${res.charmDelta && res.charmDelta >= 0 ? `+${res.charmDelta}` : res.charmDelta}`,
      ];
      if (res.comboMessage) {
        parts.push(res.comboMessage);
      }
      if (res.goldReward && res.goldReward > 0) {
        parts.push(`+${res.goldReward.toLocaleString()} Gold Reward!`);
      }
      if (res.guardDelta && res.guardDelta > 0) {
        parts.push(`+${res.guardDelta} Guard`);
      }
      if (isPrivateGift) {
        parts.push('Sent Privately');
      }
      notify(true, parts.join(' · '));
    } finally {
      setSendingGift(false);
    }
  };

  const handleClaimMilestone = async (milestoneId: string) => {
    const m = STAR_MILESTONES.find((s) => s.id === milestoneId);
    if (!m) return;
    const res = await claimStarMilestone(viewer, m);
    if (res.ok) {
      audioFx.victory();
      notify(true, `Unlocked ${m.label}!`);
    } else {
      audioFx.error();
      notify(false, res.error || 'Could not claim milestone.');
    }
  };

  const handleProposeBff = async (method: 'AUCTION_4000' | 'GUARD_1000') => {
    if (!selectedBffTarget) {
      notify(false, 'Select a player to pair with first.');
      return;
    }
    const res = await proposeBffBond({
      from: viewer,
      to: selectedBffTarget,
      bffType: selectedBffType,
      unlockMethod: method,
      guardPointsSnapshot: guardBetweenViewerAndBffTarget,
      activeBondsCount: activeBffBonds.length,
    });
    if (res.ok) {
      audioFx.victory();
      notify(
        true,
        method === 'AUCTION_4000'
          ? `4,000 Gold Voice Room Auction request sent to ${selectedBffTarget.displayName}!`
          : `1,000 Guard BFF invite sent to ${selectedBffTarget.displayName}!`
      );
    } else {
      audioFx.error();
      notify(false, res.error || 'Unable to send BFF invite.');
    }
  };

  const handleUnlockSlot = async () => {
    const res = await unlockBffSlot(viewer);
    if (res.ok) {
      audioFx.victory();
      notify(true, `Unlocked BFF Slot #${res.nextSlots}!`);
    } else {
      audioFx.error();
      notify(false, res.error || 'Unable to unlock BFF slot.');
    }
  };

  const navTabs: { id: ShowcaseTab; label: string }[] = [
    { id: 'overview', label: 'Stats' },
    { id: 'moments', label: `Moments (${moments.length})` },
    { id: 'gift_wall', label: `Gift Wall (${litGiftsCount}/${totalWallGifts})` },
    { id: 'gift_badges', label: 'Gift Badge' },
    { id: 'records', label: 'Gift Record' },
    { id: 'bff', label: `BFF (${activeBffBonds.length}/${unlockedBffSlots})` },
    { id: 'guard', label: `Guard (${guardLinks.length})` },
    { id: 'room_family', label: 'Room & Family' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${target.displayName} Profile Showcase`}
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Hero Profile Banner (Supports Full-Bleed Cover Photo + Effect Gradient) */}
        <div
          className={`relative bg-gradient-to-br ${getProfileEffectGradient(target.activeProfileEffect)} text-white p-4 sm:p-6 pb-8 shrink-0 overflow-hidden`}
        >
          {target.avatarConfig?.coverPhotoDataUrl && (
            <>
              <img
                src={target.avatarConfig.coverPhotoDataUrl}
                alt={`${target.displayName} cover`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/45" />
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="relative z-10 float-right p-2 rounded-full bg-black/40 hover:bg-black/60 text-white transition-colors"
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-2">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <AvatarFrameBadge
                name={target.displayName}
                frameId={target.activeFrame}
                skinTone={target.avatarConfig?.skinTone}
                hairColor={target.avatarConfig?.hairColor}
                outfitColor={target.avatarConfig?.outfitColor}
                photoUrl={target.avatarConfig?.photoDataUrl}
                size="lg"
              />
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight truncate">
                    {target.displayName}
                  </h2>
                  {target.activeTitle && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold">
                      {target.activeTitle}
                    </span>
                  )}
                  {target.activeGiftBadge && (
                    <span className="px-2 py-0.5 rounded-md bg-pink-500/25 border border-pink-300/40 text-pink-100 text-[10px] font-bold">
                      {GIFT_BADGES_CATALOG.find((b) => b.id === target.activeGiftBadge)?.title || target.activeGiftBadge}
                    </span>
                  )}
                  {target.guildName && (
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-300/40 text-cyan-100 text-[10px] font-bold">
                      {target.guildName}
                    </span>
                  )}
                  {target.activeChatBadge && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-300/40 text-emerald-100 text-[10px] font-bold">
                      {EXTENDED_SHOP_CATALOG.find((i) => i.id === target.activeChatBadge)?.name.replace(' Chat Badge', '') || target.activeChatBadge}
                    </span>
                  )}
                  {activeRivalry?.status === 'active' && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black">
                      RIVAL · {Number(activeRivalry.winsMap?.[viewer.uid]) || 0}v{Number(activeRivalry.winsMap?.[target.uid]) || 0}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80 font-mono-num">
                  <span>ID: {target.playerCode}</span>
                  <span>·</span>
                  <span>@{target.username}</span>
                  <span>·</span>
                  <span className="capitalize">{target.gender}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-sans">
                    <MapPin className="w-3 h-3 text-cyan-300" />
                    {target.country || 'India'}
                  </span>
                </div>

                {/* Level + EXP + 21-Tier Charm Progress */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-white/15 font-bold tabular-nums">
                    Lv.{target.level} ({(target.exp || 0).toLocaleString()}/{nextExpReq.toLocaleString()} EXP)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCharmTiersModal(true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 font-bold text-amber-200 hover:bg-amber-400/30 transition-colors tabular-nums"
                    title="View all 21 Charm Levels"
                  >
                    {charmInfo.currentIcon === 'crown' ? (
                      <Crown className="w-3 h-3 text-amber-300" />
                    ) : charmInfo.currentIcon === 'diamond' ? (
                      <Diamond className="w-3 h-3 text-cyan-300" />
                    ) : (
                      <Star className="w-3 h-3 text-amber-300 fill-amber-300" />
                    )}
                    <span>Charm: {(target.charm || 0).toLocaleString()}</span>
                    <span className="text-[10px] opacity-80">· {charmInfo.currentTitle}</span>
                  </button>
                  <span className="text-white/80 tabular-nums">
                    {charmInfo.nextMilestone
                      ? `Need ${charmInfo.remaining.toLocaleString()} more Charm to reach ${charmInfo.target.toLocaleString()}`
                      : 'Max Charm Tier Reached!'}
                  </span>
                </div>

                <div className="w-full max-w-xs h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-300 to-rose-400 rounded-full"
                    style={{ width: `${charmInfo.pct}%` }}
                  />
                </div>

                {target.bio && (
                  <p className="text-xs text-white/85 line-clamp-2 max-w-xl">{target.bio}</p>
                )}
              </div>
            </div>

            {/* Action Buttons: Friend / Send Gift / Chat / Room */}
            <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
              {!isOwnProfile &&
                (() => {
                  const fid = makeFriendshipId(viewer.uid, target.uid);
                  const fs = friendships.find((f) => f.id === fid);
                  if (fs?.status === 'accepted') {
                    return (
                      <button
                        type="button"
                        onClick={async () => {
                          await cancelOrUnfriend(fs.id);
                          audioFx.tap();
                          notify(true, `Unfriended ${target.displayName}.`);
                        }}
                        className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Friends · Unfriend
                      </button>
                    );
                  }
                  if (fs?.status === 'pending' && fs.requesterUid === viewer.uid) {
                    return (
                      <button
                        type="button"
                        onClick={async () => {
                          await cancelOrUnfriend(fs.id);
                          audioFx.tap();
                          notify(true, 'Friend request cancelled.');
                        }}
                        className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/20 text-white text-xs font-bold"
                      >
                        Requested (Cancel)
                      </button>
                    );
                  }
                  if (fs?.status === 'pending' && fs.recipientUid === viewer.uid) {
                    return (
                      <button
                        type="button"
                        onClick={async () => {
                          await respondFriendRequest(fs, true);
                          audioFx.coin();
                          notify(true, `Accepted ${target.displayName}'s friend request!`);
                        }}
                        className="rgs-btn-3d rgs-btn-3d-active inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-extrabold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept Friend
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await sendFriendRequest(viewer, target);
                        if (res.ok) {
                          audioFx.coin();
                          notify(true, `Friend request sent to ${target.displayName}!`);
                        } else {
                          notify(false, res.error || 'Could not send request.');
                        }
                      }}
                      className="rgs-btn-3d rgs-btn-3d-active inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-extrabold"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Add Friend
                    </button>
                  );
                })()}
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setTab('gift_wall');
                }}
                className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors shadow"
              >
                <Gift className="w-3.5 h-3.5" />
                Send Gift
              </button>
              {!isOwnProfile && onStartChat && (
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    onClose();
                    onStartChat(target);
                  }}
                  className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-extrabold transition-colors shadow"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Chat
                </button>
              )}
              {onEnterRoom && target.roomId && (
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    onClose();
                    onEnterRoom(target.roomId);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold"
                >
                  <Home className="w-3.5 h-3.5" />
                  Room #{target.roomId}
                </button>
              )}
              {!isOwnProfile && (
                <button
                  type="button"
                  onClick={async () => {
                    if (activeRivalry?.status === 'active') {
                      const matchId = await challengeEnemyToDuel({
                        rivalry: activeRivalry,
                        challenger: viewer,
                        gameType: 'LUDO',
                      });
                      audioFx.victory();
                      if (onJoinMatch) {
                        onClose();
                        onJoinMatch(matchId);
                      } else {
                        notify(true, `1v1 Ludo Duel created (${matchId})!`);
                      }
                      return;
                    }
                    const res = await markPlayerAsEnemy({
                      challenger: viewer,
                      target,
                      reasonTag: 'MATCH_RIVAL',
                      note: 'Challenged via Showcase',
                    });
                    if (res.ok) {
                      audioFx.tap();
                      notify(true, `${target.displayName} marked as Rival! Click again for 1v1 Duel.`);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white text-[11px] font-extrabold"
                >
                  <Swords className="w-3.5 h-3.5" />
                  {activeRivalry?.status === 'active' ? '1v1 Duel' : 'Mark Rival'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex items-center gap-1.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-x-auto shrink-0">
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audioFx.tap();
                setTab(t.id);
              }}
              className={`rgs-btn-3d px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                tab === t.id
                  ? 'rgs-btn-3d-active bg-cyan-500 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-3 p-2.5 rounded-xl text-xs font-semibold border shrink-0 ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* STATS / OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Level & EXP', value: `Lv.${target.level} · ${(target.exp || 0).toLocaleString()}` },
                  { label: 'Charm Points', value: (target.charm || 0).toLocaleString() },
                  { label: 'Gift Wall', value: `${litGiftsCount}/${totalWallGifts} · ${totalStarsEarned}★` },
                  { label: 'Games Won', value: `${target.gamesWon || 0} / ${target.gamesPlayed || 0}` },
                  { label: 'Gifts Received', value: (target.giftsReceivedCount ?? 0).toLocaleString() },
                  { label: 'Coins Gifted', value: (target.totalCoinsGifted ?? 0).toLocaleString() },
                  { label: 'Profile Effect', value: getShopItemName(target.activeProfileEffect) },
                  { label: 'Mount / Wall', value: target.activeWallDecor || getShopItemName(target.activeMount) },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <div className="text-[11px] text-slate-500">{stat.label}</div>
                    <div className="text-sm font-bold font-mono-num mt-0.5 truncate">{stat.value}</div>
                  </div>
                ))}
              </div>

              {/* Moments 4-Thumbnail Preview Strip (Matches Inspect Card Mockup) */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Moments</span>
                    <span className="font-mono-num text-slate-400 font-semibold">{moments.length}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('moments')}
                    className="text-xs font-semibold text-cyan-500 hover:underline"
                  >
                    View All →
                  </button>
                </div>
                {moments.length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">No moments posted yet.</div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {moments.slice(0, 4).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTab('moments')}
                        className="aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left hover:border-cyan-500 transition-colors"
                      >
                        {m.imageDataUrl ? (
                          <img
                            src={m.imageDataUrl}
                            alt={m.tag || 'Moment'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full p-2 flex flex-col justify-between bg-gradient-to-br from-indigo-500/15 to-cyan-500/15">
                            <span className="text-[9px] font-bold text-cyan-500 truncate">{m.tag}</span>
                            <span className="text-[10px] text-slate-700 dark:text-slate-200 line-clamp-3 leading-tight">
                              {m.content}
                            </span>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Gift Wall Horizontal Highlights Strip */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Gift Wall
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('gift_wall')}
                    className="text-xs font-semibold text-amber-500 hover:underline tabular-nums"
                  >
                    Lit {litGiftsCount} gifts →
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {FULL_GIFT_CATALOG.filter((g) => Boolean(giftWall[g.id])).slice(0, 8).length > 0 ? (
                    FULL_GIFT_CATALOG.filter((g) => Boolean(giftWall[g.id]))
                      .slice(0, 8)
                      .map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGift(g);
                            setTab('gift_wall');
                          }}
                          className="shrink-0 w-16 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center gap-0.5 hover:border-amber-500 transition-colors"
                        >
                          <span className="text-2xl">{g.emoji}</span>
                          <span className="text-[10px] font-mono-num font-bold text-slate-500">
                            x{giftWall[g.id]?.totalCount || 1}
                          </span>
                        </button>
                      ))
                  ) : (
                    FULL_GIFT_CATALOG.slice(0, 5).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setSelectedGift(g);
                          setTab('gift_wall');
                        }}
                        className="shrink-0 w-16 p-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 flex flex-col items-center gap-0.5 opacity-60 hover:opacity-100"
                      >
                        <span className="text-2xl grayscale">{g.emoji}</span>
                        <span className="text-[10px] font-mono-num text-slate-400">x0</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Typing Arena Stats */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Keyboard className="w-4 h-4 text-cyan-500" />
                  <span>Typing Rainaksh Stats</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">Best Speed</div>
                    <div className="font-bold font-mono-num text-cyan-500">{target.typingBestWpm || 0} WPM</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Avg Accuracy</div>
                    <div className="font-bold font-mono-num text-emerald-500">{target.typingAvgAccuracy ?? 100}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Nitro Wins / Boss</div>
                    <div className="font-bold font-mono-num">{target.typingRacesWon || 0} / {target.typingBossHighScore || 0}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Giveaway Tickets</div>
                    <div className="font-bold font-mono-num text-purple-500">{target.giveawayTickets || 0}</div>
                  </div>
                </div>
              </div>

              {/* Public Social Links (Sanitized HTTP/HTTPS Only) */}
              {(() => {
                const publicLinks = SOCIAL_PLATFORMS_CATALOG.map((platform) => ({
                  platform,
                  url: (target.socialLinks || {})[platform.id] || '',
                })).filter((entry) => isSafeHttpUrl(entry.url));

                if (publicLinks.length === 0) return null;

                return (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Link2 className="w-4 h-4 text-cyan-500" />
                      <span>Public Social Link Hub ({publicLinks.length})</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {publicLinks.map(({ platform, url }) => (
                        <a
                          key={platform.id}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-cyan-500/60 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 h-6 rounded-lg text-[10px] font-extrabold text-white flex items-center justify-center shrink-0"
                              style={{ backgroundColor: platform.accent }}
                            >
                              {platform.shortTag}
                            </span>
                            <span className="text-xs font-semibold truncate">{platform.name}</span>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {target.activeChatBubble && (
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Equipped Chat Bubble</span>
                  <span className="font-bold text-cyan-500">{getShopItemName(target.activeChatBubble)}</span>
                </div>
              )}
            </div>
          )}

          {/* MOMENTS */}
          {tab === 'moments' && (
            <div className="space-y-3">
              {moments.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  No public Moments posted by {target.displayName} yet.
                </div>
              ) : (
                moments.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">{m.authorName}</span>
                      <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-500 font-semibold text-[10px]">
                        {m.tag}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">{m.content}</p>
                    {m.imageDataUrl && (
                      <img
                        src={m.imageDataUrl}
                        alt="Moment post"
                        referrerPolicy="no-referrer"
                        className="max-h-52 rounded-xl border border-slate-200 dark:border-slate-800 object-cover"
                      />
                    )}
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      ❤️ {m.likesCount} Likes · 🎁 {m.giftsCount} Gifts
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* GIFT WALL + GIFT SENDER + RULES */}
          {tab === 'gift_wall' && (
            <div className="space-y-4">
              {/* Top Stats & Rules Header */}
              <div className="p-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-purple-500/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold">Gift Wall</span>
                    <button
                      type="button"
                      onClick={() => setShowRulesModal(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:border-amber-500"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      About Gift Rules
                    </button>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    Gifts Lit: <strong>{litGiftsCount} / {totalWallGifts}</strong> · Stars Collected:{' '}
                    <strong className="text-amber-500">{totalStarsEarned} / {maxStarsPossible} ★</strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {STAR_MILESTONES.map((ms) => {
                    const reached = totalStarsEarned >= ms.starsRequired;
                    const claimed = (viewer.claimedStarMilestones || []).includes(ms.id);
                    return (
                      <button
                        key={ms.id}
                        type="button"
                        disabled={!isOwnProfile || !reached || claimed}
                        onClick={() => handleClaimMilestone(ms.id)}
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-colors ${
                          claimed
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                            : reached && isOwnProfile
                              ? 'border-amber-500 bg-amber-500 text-slate-950 animate-pulse'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                        title={ms.label}
                      >
                        {ms.starsRequired}★ {claimed ? 'Claimed' : reached && isOwnProfile ? 'Claim!' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all' as const, label: `All (${totalWallGifts})` },
                    { id: 'lit' as const, label: `Lit (${litGiftsCount})` },
                    { id: 'unlit' as const, label: `Unlit (${totalWallGifts - litGiftsCount})` },
                    { id: 'luxury' as const, label: 'Luxury' },
                    { id: 'surprising' as const, label: 'Surprising' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGiftFilter(f.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                        giftFilter === f.id
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono-num font-bold text-amber-500">
                  Your Balance: {viewer.coins.toLocaleString()} Gold
                </span>
              </div>

              {/* Interactive Gift Sender Panel */}
              <div className="p-3.5 rounded-2xl border border-cyan-500/35 bg-cyan-500/5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl shrink-0">{selectedGift.emoji}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">
                      {selectedGift.name}{' '}
                      <span className="font-mono-num text-amber-500">({selectedGift.costCoins} Gold)</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {(() => {
                        const charm = computeCharmForGift(selectedGift, giftQty);
                        return `${charm >= 0 ? `+${charm}` : charm} Charm · ${selectedGift.surpriseEffectText || 'Lights up Gift Wall'}`;
                      })()}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900">
                    {[1, 2, 5, 10, 30].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setGiftQty(q)}
                        className={`rgs-btn-3d px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums ${
                          giftQty === q
                            ? 'rgs-btn-3d-active bg-amber-500 text-slate-950'
                            : 'text-slate-500'
                        }`}
                      >
                        x{q}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isPrivateGift}
                      onChange={(e) => setIsPrivateGift(e.target.checked)}
                      className="rounded border-slate-300 text-cyan-500"
                    />
                    <span>Send it Privately</span>
                  </label>

                  <button
                    type="button"
                    disabled={sendingGift}
                    onClick={handleSendGiftSubmit}
                    className="rgs-btn-3d rgs-btn-3d-active px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 tabular-nums"
                  >
                    {sendingGift
                      ? 'Sending...'
                      : `Send · ${(selectedGift.costCoins * giftQty).toLocaleString()} Gold`}
                  </button>
                </div>
                {giftQty >= 2 && (
                  <div className="w-full text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    Combo Cashback Active: {giftQty >= 30 ? '25%' : giftQty >= 10 ? '15%' : '10%'} Gold Coins automatically returned with Combo Message!
                  </div>
                )}
              </div>

              {/* 58-Gift Grid with Upper-Right Top Sender & Star Count */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {filteredGifts.map((g) => {
                  const entry = giftWall[g.id];
                  const isLit = Boolean(entry);
                  const isSelected = selectedGift.id === g.id;
                  const stars = entry?.stars || 0;

                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setSelectedGift(g);
                      }}
                      className={`relative p-2.5 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[104px] ${
                        isSelected
                          ? 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-500/10'
                          : isLit
                            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                            : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {/* Upper-right Top Sender Badge */}
                      {entry?.topSenderName ? (
                        <span
                          className="absolute top-1.5 right-1.5 max-w-[78px] truncate px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9px] font-bold"
                          title={`Top Sender: ${entry.topSenderName} (${entry.topSenderCode})`}
                        >
                          👑 {entry.topSenderName}
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 text-[9px] text-slate-400 font-medium">
                          Unlit
                        </span>
                      )}

                      <div className={`text-2xl mt-1 ${isLit ? '' : 'grayscale opacity-75'}`}>{g.emoji}</div>

                      <div className="mt-1.5 space-y-0.5">
                        <div className="text-[11px] font-bold truncate">{g.name}</div>
                        <div className="flex items-center justify-between text-[10px] font-mono-num">
                          <span className="text-amber-500 font-semibold">{g.costCoins}c</span>
                          <span className="text-slate-500">
                            {isLit ? `x${entry.totalCount}` : '0'}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 text-[10px]">
                          {[1, 2, 3].map((sIdx) => (
                            <Star
                              key={sIdx}
                              className={`w-3 h-3 ${
                                sIdx <= stars
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* GIFT BADGES */}
          {tab === 'gift_badges' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GIFT_BADGES_CATALOG.map((badge) => {
                const count = badge.requiredGiftIds.reduce(
                  (sum, gid) => sum + (giftWall[gid]?.totalCount ?? 0),
                  0
                );
                const unlocked = count >= badge.targetTotal;
                const pct = Math.min(100, Math.round((count / badge.targetTotal) * 100));
                const equipped = target.activeGiftBadge === badge.id;

                return (
                  <div
                    key={badge.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      unlocked
                        ? 'border-amber-500/40 bg-amber-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{badge.emoji}</span>
                        <div>
                          <div className="text-sm font-extrabold flex items-center gap-1.5">
                            <span>{badge.title}</span>
                            {unlocked ? (
                              <Award className="w-4 h-4 text-amber-500" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{badge.description}</p>
                        </div>
                      </div>

                      {isOwnProfile && unlocked && (
                        <button
                          type="button"
                          onClick={async () => {
                            await equipProfileShowcaseCosmetics(viewer.uid, {
                              activeGiftBadge: equipped ? '' : badge.id,
                            });
                            audioFx.tap();
                            notify(true, equipped ? 'Unequipped Gift Badge' : `Equipped ${badge.title}!`);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                            equipped
                              ? 'bg-emerald-500 text-white'
                              : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          }`}
                        >
                          {equipped ? 'Wearing' : 'Wear Badge'}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-mono-num text-slate-500">
                        <span>{Math.min(count, badge.targetTotal)} / {badge.targetTotal} Exclusive Gifts</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: badge.accent }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* RECEIVED / GIFT RECORD (Past 3 Months) */}
          {tab === 'records' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Received Gift Record (Past 3 Months)</span>
                <span className="font-mono-num">{records.length} Entries</span>
              </div>
              {records.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  No public gift records in the past 3 months yet. Send a gift on the Gift Wall!
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {records.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3.5 bg-white dark:bg-slate-950 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarFrameBadge
                          name={rec.senderName}
                          frameId={rec.senderFrame}
                          photoUrl={allPlayers.find((p) => p.uid === rec.senderUid)?.avatarConfig?.photoDataUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {rec.senderName}{' '}
                            <span className="font-normal text-slate-500">sent</span>{' '}
                            <span className="text-amber-500">{rec.quantity}x {rec.giftName}</span>
                            {rec.isPrivate && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-500 text-[10px] font-bold">
                                Private
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            {rec.senderCode} · Value {rec.totalGold.toLocaleString()} Gold · Charm{' '}
                            {rec.charmDelta >= 0 ? `+${rec.charmDelta}` : rec.charmDelta}
                            {rec.goldReward > 0 ? ` · Reward +${rec.goldReward} Gold` : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BFF SYSTEM */}
          {tab === 'bff' && (
            <div className="space-y-4">
              {/* Rules & Unlock Slots + BFF Level / Heart Tier */}
              <div className="p-4 rounded-2xl border border-pink-500/30 bg-pink-500/5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold flex items-center gap-1.5">
                      <HeartHandshake className="w-4 h-4 text-pink-500" />
                      BFF Pairing Slots ({activeBffBonds.length} / {unlockedBffSlots} Used · Max 6)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-pink-500/15 border border-pink-500/30 text-[10px] font-extrabold text-pink-500 tabular-nums">
                      LV{bffLevel.lv} · ❤️ Heart {bffLevel.heartTier}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Become BFF by winning a <strong>4,000 Gold Voice Room Auction</strong> OR reaching{' '}
                    <strong>1,000 Guard</strong> with a friend.
                  </p>
                </div>

                {isOwnProfile && unlockedBffSlots < 6 && (
                  <button
                    type="button"
                    onClick={handleUnlockSlot}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 text-white text-xs font-bold"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Unlock Slot #{unlockedBffSlots + 1} ({(BFF_SLOT_COSTS[unlockedBffSlots] ?? 3000).toLocaleString()} Gold)
                  </button>
                )}
              </div>

              {/* 6 Slot Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const slotUnlocked = idx < unlockedBffSlots;
                  const bond = activeBffBonds[idx];
                  const typeMeta = bond ? BFF_TYPES.find((t) => t.id === bond.bffType) : null;
                  const partnerName = bond
                    ? bond.fromUid === target.uid
                      ? bond.toName
                      : bond.fromName
                    : '';
                  const partnerCode = bond
                    ? bond.fromUid === target.uid
                      ? bond.toCode
                      : bond.fromCode
                    : '';

                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                        bond
                          ? 'border-pink-500/40 bg-pink-500/10'
                          : slotUnlocked
                            ? 'border-dashed border-cyan-500/50 bg-cyan-500/5'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>Slot #{idx + 1}</span>
                        {bond ? (
                          <span style={{ color: typeMeta?.color }}>
                            {typeMeta?.emoji} {typeMeta?.label}
                          </span>
                        ) : slotUnlocked ? (
                          <span className="text-cyan-500">Open</span>
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </div>
                      {bond ? (
                        <div>
                          <div className="font-extrabold text-sm truncate">{partnerName}</div>
                          <div className="text-[10px] font-mono-num text-slate-500">
                            {partnerCode} · {bond.unlockMethod === 'AUCTION_4000' ? '4,000g Auction' : '1,000+ Guard'}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          {slotUnlocked ? 'Ready for BFF pairing' : `Locked (${(BFF_SLOT_COSTS[idx] ?? 3000).toLocaleString()}c)`}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pending BFF Requests */}
              {pendingBffBonds.length > 0 && (
                <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-2">
                  <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    Pending BFF Requests
                  </div>
                  {pendingBffBonds.map((b) => {
                    const isRecipient = b.toUid === viewer.uid;
                    const typeMeta = BFF_TYPES.find((t) => t.id === b.bffType);
                    return (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span>
                          <strong>{b.fromName}</strong> → <strong>{b.toName}</strong> ({typeMeta?.label} ·{' '}
                          {b.unlockMethod === 'AUCTION_4000' ? '4,000 Gold Auction' : `${b.guardPointsSnapshot} Guard`})
                        </span>
                        {isRecipient && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await respondBffBond(b, true);
                                audioFx.victory();
                                notify(true, `BFF Bond (${typeMeta?.label}) activated!`);
                              }}
                              className="px-3 py-1 rounded-lg bg-emerald-500 text-white font-bold"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => respondBffBond(b, false)}
                              className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pair BFF Controls */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
                <div className="text-xs font-extrabold">Pair BFF Bond</div>

                {isOwnProfile && (
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Select Friend</label>
                    <select
                      value={selectedBffTarget?.uid || ''}
                      onChange={(e) => setBffTargetUid(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      {allPlayers
                        .filter((p) => p.uid !== viewer.uid)
                        .map((p) => (
                          <option key={p.uid} value={p.uid}>
                            {p.displayName} ({p.playerCode})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {BFF_TYPES.map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => setSelectedBffType(bt.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        selectedBffType === bt.id
                          ? 'bg-pink-500 text-white border-pink-500'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {bt.emoji} {bt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleProposeBff('AUCTION_4000')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    Voice Room Auction ({BFF_AUCTION_COST.toLocaleString()} Gold)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProposeBff('GUARD_1000')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-extrabold"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Pair via Guard ({guardBetweenViewerAndBffTarget} / {BFF_GUARD_THRESHOLD})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GUARD TAB */}
          {tab === 'guard' && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 to-blue-500/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    My Guard Total
                  </div>
                  <div className="text-2xl font-black font-mono-num text-slate-900 dark:text-white">
                    {totalGuardScore.toLocaleString()}
                  </div>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 max-w-md">
                  Sending public gifts builds Guard Ranking with {target.displayName}. Reaching{' '}
                  <strong>{BFF_GUARD_THRESHOLD.toLocaleString()} Guard</strong> unlocks BFF pairing automatically!
                </div>
              </div>

              {guardLinks.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  No Guard supporters recorded for {target.displayName} yet. Send non-private gifts on the Gift Wall!
                </div>
              ) : (
                <div className="space-y-2">
                  {guardLinks.map((gl, rankIdx) => {
                    const pct = Math.min(100, Math.round((gl.guardPoints / BFF_GUARD_THRESHOLD) * 100));
                    return (
                      <div
                        key={gl.id}
                        className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                                rankIdx === 0
                                  ? 'bg-amber-400 text-slate-950'
                                  : rankIdx === 1
                                    ? 'bg-slate-300 text-slate-900'
                                    : rankIdx === 2
                                      ? 'bg-orange-400 text-slate-950'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                              }`}
                            >
                              {rankIdx + 1}
                            </span>
                            <AvatarFrameBadge
                              name={gl.supporterName}
                              frameId={gl.supporterFrame}
                              photoUrl={allPlayers.find((p) => p.uid === gl.supporterUid)?.avatarConfig?.photoDataUrl}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{gl.supporterName}</div>
                              <div className="text-[10px] font-mono-num text-slate-500">{gl.supporterCode}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-mono-num font-extrabold text-cyan-500">
                              {gl.guardPoints.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-emerald-500 font-semibold">
                              {gl.guardPoints >= BFF_GUARD_THRESHOLD ? 'BFF Eligible' : `${pct}% to 1,000`}
                            </div>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-cyan-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ADVANCED ROOM & FAMILY */}
          {tab === 'room_family' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Home className="w-4 h-4 text-cyan-500" />
                    Advanced Room
                  </div>
                  <span className="font-mono-num text-xs text-amber-500 font-bold">#{target.roomId}</span>
                </div>
                <div className="text-xs space-y-1">
                  <div className="font-semibold">{targetRoom?.title || `${target.displayName}'s Voice Room`}</div>
                  <div className="text-slate-500">
                    Topic: {targetRoom?.topic || 'Party'} · Charm: {(targetRoom?.charmTotal ?? 0).toLocaleString()}
                  </div>
                  {target.activeRoomBackground && (
                    <div className="text-cyan-500 font-semibold">
                      Stage Theme: {getShopItemName(target.activeRoomBackground)}
                    </div>
                  )}
                </div>
                {onEnterRoom && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEnterRoom(target.roomId);
                    }}
                    className="w-full py-2 rounded-xl bg-cyan-500 text-white text-xs font-bold hover:bg-cyan-400"
                  >
                    Enter Voice Room #{target.roomId}
                  </button>
                )}
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Users className="w-4 h-4 text-amber-500" />
                    Family / Guild
                  </div>
                  {target.guildId && (
                    <span className="font-mono-num text-xs text-amber-500 font-bold">ID: {target.guildId}</span>
                  )}
                </div>
                {target.guildId ? (
                  <div className="text-xs space-y-2">
                    <div>
                      <div className="font-extrabold text-base">{targetGuild?.name || target.guildName}</div>
                      <div className="text-slate-500 tabular-nums mt-0.5">
                        Members: {targetGuild?.memberCount ?? 1}/{targetGuild?.maxMembers ?? 70}+ · Activeness:{' '}
                        {(targetGuild?.activeness ?? 0).toLocaleString()} · Fund:{' '}
                        <span className="text-amber-500 font-bold">{(targetGuild?.familyFund ?? 0).toLocaleString()}</span>
                      </div>
                    </div>
                    {targetGuild && (
                      <div className="space-y-1 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <div><strong>Leader:</strong> {targetGuild.leaderName}</div>
                        <div><strong>Deputy:</strong> {targetGuild.deputyName || 'Vacant'}</div>
                        <div>
                          <strong>Admins:</strong>{' '}
                          {targetGuild.adminNames && targetGuild.adminNames.length > 0
                            ? targetGuild.adminNames.join(', ')
                            : 'None assigned'}
                        </div>
                        {targetGuild.rulesText && (
                          <div className="pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                            <strong>Rules:</strong> {targetGuild.rulesText}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Not currently a member of a Family / Guild.</p>
                )}
                {target.relationshipTag !== 'NONE' && target.relationshipPartnerName && (
                  <div className="p-2.5 rounded-xl bg-pink-500/10 border border-pink-500/25 text-xs text-pink-500 font-semibold">
                    {target.relationshipTag} Bond with {target.relationshipPartnerName}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 21 CHARM LEVELS & TIER TABLE MODAL */}
      {showCharmTiersModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Charm Tiers"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl max-h-[84vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-extrabold">21 Charm Level Tiers</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCharmTiersModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-500">
              Current Charm: <strong className="text-amber-500">{(target.charm || 0).toLocaleString()}</strong> (
              {charmInfo.nextMilestone
                ? `Need ${charmInfo.remaining.toLocaleString()} more to reach ${charmInfo.target.toLocaleString()}`
                : 'Max Tier!'}
              )
            </div>
            <div className="overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1">
              {CHARM_LEVELS.map((tier) => {
                const unlocked = (target.charm || 0) >= tier.threshold;
                return (
                  <div
                    key={tier.tier}
                    className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                      unlocked
                        ? 'border-amber-500/40 bg-amber-500/10 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 opacity-75'
                    }`}
                  >
                    {tier.icon === 'crown' ? (
                      <Crown className={`w-4 h-4 shrink-0 ${unlocked ? 'text-amber-500' : 'text-slate-400'}`} />
                    ) : tier.icon === 'diamond' ? (
                      <Diamond className={`w-4 h-4 shrink-0 ${unlocked ? 'text-cyan-500' : 'text-slate-400'}`} />
                    ) : (
                      <Star className={`w-4 h-4 shrink-0 ${unlocked ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
                    )}
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{tier.shortLabel}</div>
                      <div className="text-[10px] truncate">{tier.title}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ABOUT GIFT RULES MODAL (?) */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="About Gift Rules"
        >
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xl max-h-[86vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <RGSEmblem size={22} />
                <h3 className="text-base font-extrabold inline-flex items-center gap-1.5">
                  <span>RAINAKSH GAMING SYSTEM</span>
                  <RGSWordmark size="xs" />
                  <span>Gift Rules</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>
                <strong className="text-slate-900 dark:text-white">• Gifts &amp; Charm:</strong> Recipient receives
                corresponding Charm based on gift value (<strong>5 Gold = 1 Charm</strong>; special gifts excluded).
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Gifts &amp; Gold Reward:</strong> Gifts worth{' '}
                <strong>100 Gold or more</strong> can grant the recipient bonus Gold up to <strong>5x</strong> the gift value.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Collect Stars to Get Outfits:</strong> Earn up to 3 Stars per gift
                (1–9: 1★, 10–29: 2★, 30+: 3★). Milestones: <strong>100★</strong> (30-day Star Catcher title),{' '}
                <strong>500★</strong> (Twinkling Starlight Wall Decor), <strong>1,000★</strong> (Starlight Drizzle Wall Decor + permanent Dream Weaver title).
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Surprising Gifts:</strong> Rare items like{' '}
                <em>Mutation Potion Gift Box</em> &amp; <em>Lucky Box</em> trigger bonus rewards; prank gifts like <em>Poop</em> reduce Charm.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Send it Privately:</strong> Increases Charm and lights up the Gift Wall,
                does <strong>not</strong> increase Guard, and does <strong>not</strong> appear in public Recent Gifts.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Gift Badge:</strong> Collect exclusive gifts to unlock
                <em> Fireworks Fan, Sports Car Fan, Castle Owner, Starry Night,</em> &amp; <em>Galactic Fairyland</em> wearable badges.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">• Light up the Gift Wall:</strong> Send unlit gifts; the top sender
                displays in the upper-right corner (most recent sender wins ties).
              </li>
            </ul>

            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
