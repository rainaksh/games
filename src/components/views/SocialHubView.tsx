import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Ban,
  Check,
  ChevronDown,
  Clock,
  Crown,
  DoorOpen,
  Flame,
  Gamepad2,
  Handshake,
  HeartHandshake,
  LogOut,
  MessageCircle,
  Paperclip,
  Radio,
  Search,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from '../../firebase/firebaseClient';
import {
  DirectMessage,
  FriendshipRecord,
  GlobalMessage,
  Guild,
  LiveGameMatch,
  PartyGameType,
  PartyRoom,
  PlayerProfile,
  RELATIONSHIP_TAGS,
  RelationshipRequest,
  RelationshipTagType,
  RivalryReasonTag,
  RivalryRecord,
  RoomSeat,
} from '../../types/ioisplay';
import {
  cancelOrUnfriend,
  makeFriendshipId,
  respondFriendRequest,
  sendFriendRequest,
  subscribeFriendships,
} from '../../firebase/friendshipService';
import {
  challengeEnemyToDuel,
  declarePeaceTruce,
  markPlayerAsEnemy,
  removeRivalry,
  sendRivalryTaunt,
  subscribeRivalries,
  toggleBlockEnemy,
} from '../../firebase/rivalryService';
import {
  createGuild,
  joinGuild,
  leaveGuild,
  respondRelationshipInvite,
  sendRelationshipInvite,
  updateGuildGovernance,
} from '../../firebase/playerService';
import { getChatBubbleStyleClass } from '../../firebase/giftAndBffService';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { audioFx } from '../../utils/audioFx';
import { recordDailyActivity } from '../../utils/dailyActivityTracker';
import { markDmThreadRead } from '../../utils/dmUnreadTracker';

const PARTY_GAME_LABELS: Record<PartyGameType, string> = {
  NONE: 'Lobby',
  DRAW_GUESS: 'Draw & Guess',
  LUDO: 'Ludo',
  WHO_SPY: "Who's the Spy",
  SPATIAL_3D: '3D Party World',
  TRICKSTER_CAFE: 'Trickster Cafe',
  HIDE_SEEK: 'Hide & Seek',
  SPACE_WEREWOLF: 'Space Werewolf',
  OH_MY_CARD: 'Oh My Card',
  BINGO: 'Bingo',
  MIC_GRAB: 'Mic Grab',
  TYPING_ARENA: 'Typing Rainaksh',
  WORD_CHAIN: 'Word Chain',
};

type PresenceState = 'in-game' | 'in-room' | 'online' | 'offline';

interface FriendPresenceInfo {
  state: PresenceState;
  label: 'In-Game' | 'In-Room' | 'Online' | 'Offline';
  detail: string;
  roomId?: string;
  matchId?: string;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object') {
    const maybe = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        return maybe.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return 0;
}

interface SocialHubViewProps {
  player: PlayerProfile;
  allPlayers: PlayerProfile[];
  rooms?: PartyRoom[];
  initialPeer?: PlayerProfile | null;
  initialTab?: 'global' | 'dm' | 'friends' | 'guild' | 'relations' | 'enemies';
  unreadDmTotal?: number;
  unreadDmByThread?: Record<string, number>;
  dmThreadLastUpdated?: Record<string, number>;
  onInspectPlayer?: (target: PlayerProfile) => void;
  onEnterRoom?: (roomId: string) => void;
  onJoinMatch?: (matchId: string) => void;
}

const RIVALRY_REASON_LABELS: { id: RivalryReasonTag; label: string }[] = [
  { id: 'MATCH_RIVAL', label: 'Match Rival' },
  { id: 'TRASH_TALK', label: 'Trash Talk' },
  { id: 'BETRAYAL', label: 'Betrayal' },
  { id: 'NEMESIS', label: 'Arch-Nemesis' },
];

const DUEL_GAME_OPTIONS: Exclude<PartyGameType, 'NONE'>[] = [
  'LUDO',
  'DRAW_GUESS',
  'WHO_SPY',
  'SPATIAL_3D',
  'TRICKSTER_CAFE',
  'OH_MY_CARD',
  'WORD_CHAIN',
  'TYPING_ARENA',
];

export const SocialHubView: React.FC<SocialHubViewProps> = ({
  player,
  allPlayers,
  rooms = [],
  initialPeer = null,
  initialTab = 'global',
  unreadDmTotal = 0,
  unreadDmByThread = {},
  dmThreadLastUpdated = {},
  onInspectPlayer,
  onEnterRoom,
  onJoinMatch,
}) => {
  const [tab, setTab] = useState<'global' | 'dm' | 'friends' | 'guild' | 'relations' | 'enemies'>(
    initialPeer ? 'dm' : initialTab
  );
  const [rivalries, setRivalries] = useState<RivalryRecord[]>([]);
  const [enemyTargetUid, setEnemyTargetUid] = useState('');
  const [enemyReason, setEnemyReason] = useState<RivalryReasonTag>('MATCH_RIVAL');
  const [enemyNote, setEnemyNote] = useState('');
  const [enemyNotice, setEnemyNotice] = useState('');
  const [tauntDrafts, setTauntDrafts] = useState<Record<string, string>>({});
  const [duelGameByRivalry, setDuelGameByRivalry] = useState<
    Record<string, Exclude<PartyGameType, 'NONE'>>
  >({});
  const [enemyBusyId, setEnemyBusyId] = useState<string | null>(null);
  const [globalMsgs, setGlobalMsgs] = useState<GlobalMessage[]>([]);
  const [globalText, setGlobalText] = useState('');
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [friendNotice, setFriendNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [friendsSubTab, setFriendsSubTab] = useState<'all' | 'requests' | 'friends' | 'suggestions'>('all');
  const [friendSearch, setFriendSearch] = useState('');
  const [activeOnlyFilter, setActiveOnlyFilter] = useState(false);
  const [friendBusyId, setFriendBusyId] = useState<string | null>(null);
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);
  const [openQuickMenuId, setOpenQuickMenuId] = useState<string | null>(null);
  const [liveMatches, setLiveMatches] = useState<LiveGameMatch[]>([]);
  const [roomSeatsByRoom, setRoomSeatsByRoom] = useState<Record<string, RoomSeat[]>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedPeer, setSelectedPeer] = useState<PlayerProfile | null>(initialPeer);
  const [dmMsgs, setDmMsgs] = useState<DirectMessage[]>([]);
  const [dmText, setDmText] = useState('');
  const dmFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPeer) {
      setSelectedPeer(initialPeer);
      setTab('dm');
    } else if (initialTab) {
      setTab(initialTab);
    }
  }, [initialPeer, initialTab]);

  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [guildMsgs, setGuildMsgs] = useState<GlobalMessage[]>([]);
  const [guildText, setGuildText] = useState('');
  const guildEndRef = useRef<HTMLDivElement | null>(null);
  const [newGuildId, setNewGuildId] = useState('');
  const [newGuildName, setNewGuildName] = useState('');
  const [newGuildMotto, setNewGuildMotto] = useState('');
  const [newGuildEmblem, setNewGuildEmblem] = useState<Guild['emblem']>('crown');
  const [guildStatus, setGuildStatus] = useState('');
  const [editingGovernance, setEditingGovernance] = useState(false);
  const [draftDeputyUid, setDraftDeputyUid] = useState('');
  const [draftAdminsCsv, setDraftAdminsCsv] = useState('');
  const [draftRulesText, setDraftRulesText] = useState('');

  const [relations, setRelations] = useState<RelationshipRequest[]>([]);
  const [selectedRelTag, setSelectedRelTag] = useState<Exclude<RelationshipTagType, 'NONE'>>('BESTIE');
  const [relNotice, setRelNotice] = useState('');

  useEffect(() => {
    const unsubGlobal = onSnapshot(
      query(collection(db, 'global_chat'), where('type', 'in', ['chat', 'brag', 'file']), limit(45)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return ta - tb;
          });
        setGlobalMsgs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'global_chat')
    );

    const unsubGuilds = onSnapshot(
      query(collection(db, 'guilds'), where('memberCount', '>=', 0), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Guild)
          .sort((a, b) => b.activeness - a.activeness);
        setGuilds(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'guilds')
    );

    const unsubRelTo = onSnapshot(
      query(collection(db, 'relationships'), where('toUid', '==', player.uid)),
      (snap) => {
        const incoming = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RelationshipRequest, 'id'>) }));
        setRelations(incoming);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'relationships')
    );

    const unsubFriends = subscribeFriendships(player.uid, setFriendships);
    const unsubRivalries = subscribeRivalries(player.uid, setRivalries);

    const unsubMatches = onSnapshot(
      query(collection(db, 'game_matches'), where('status', 'in', ['waiting', 'playing']), limit(40)),
      (snap) => {
        setLiveMatches(snap.docs.map((d) => d.data() as LiveGameMatch));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'game_matches')
    );

    const tick = window.setInterval(() => setNowMs(Date.now()), 30_000);

    return () => {
      unsubGlobal();
      unsubGuilds();
      unsubRelTo();
      unsubFriends();
      unsubRivalries();
      unsubMatches();
      window.clearInterval(tick);
    };
  }, [player.uid]);

  const activeRoomIdsKey = rooms
    .filter((r) => r.onlineCount > 0 || (r.activeGame && r.activeGame !== 'NONE'))
    .slice(0, 10)
    .map((r) => r.roomId)
    .join(',');

  useEffect(() => {
    const activeIds = activeRoomIdsKey ? activeRoomIdsKey.split(',').filter(Boolean) : [];
    if (activeIds.length === 0) {
      setRoomSeatsByRoom({});
      return;
    }
    const unsubs = activeIds.map((roomId) =>
      onSnapshot(
        query(collection(db, 'rooms', roomId, 'seats'), where('seatIndex', '>=', 0), limit(8)),
        (snap) => {
          const seats = snap.docs.map((d) => d.data() as RoomSeat);
          setRoomSeatsByRoom((prev) => ({ ...prev, [roomId]: seats }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/seats`)
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeRoomIdsKey]);

  useEffect(() => {
    if (!player.guildId) {
      setGuildMsgs([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'guilds', player.guildId, 'messages'), where('type', 'in', ['chat', 'brag', 'file']), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return ta - tb;
          });
        setGuildMsgs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `guilds/${player.guildId}/messages`)
    );
    return unsub;
  }, [player.guildId]);

  useEffect(() => {
    guildEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [guildMsgs.length]);

  const threadId = selectedPeer ? [player.uid, selectedPeer.uid].sort().join('_') : '';

  useEffect(() => {
    if (!threadId) {
      setDmMsgs([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'direct_messages', threadId, 'messages'),
        where('participants', 'array-contains', player.uid),
        limit(50)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return ta - tb;
          });
        setDmMsgs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `direct_messages/${threadId}/messages`)
    );
    return unsub;
  }, [threadId, player.uid]);

  // Mark active DM thread read whenever user opens the DM tab on a thread or receives live messages in it
  useEffect(() => {
    if (tab !== 'dm' || !threadId) return;
    markDmThreadRead(player.uid, threadId, Date.now() + 2000);
  }, [tab, threadId, dmMsgs.length, player.uid]);

  const sendGlobal = async (e: React.FormEvent, isBrag = false) => {
    e.preventDefault();
    if (player.isMuted) return;
    const text = isBrag
      ? `Lv.${player.level} · ${player.gamesWon} Wins · ${player.charm} Charm — Come join Room #${player.roomId}!`
      : globalText.trim();
    if (!text) return;
    if (!isBrag) setGlobalText('');
    try {
      await addDoc(collection(db, 'global_chat'), {
        senderUid: player.uid,
        senderName: player.displayName,
        senderCode: player.playerCode,
        senderLevel: player.level,
        senderFrame: player.activeFrame,
        text: text.slice(0, 400),
        type: isBrag ? 'brag' : 'chat',
        fileName: '',
        createdAt: serverTimestamp(),
      });
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'global_chat');
    }
  };

  const sendDm = async (textVal: string, fileName = '', fileDataUrl = '') => {
    if (!selectedPeer || !threadId || !textVal.trim()) return;
    const participants = [player.uid, selectedPeer.uid].sort();
    try {
      await setDoc(
        doc(db, 'direct_messages', threadId),
        {
          participants,
          participantNames: {
            [player.uid]: player.displayName,
            [selectedPeer.uid]: selectedPeer.displayName,
          },
          lastMessage: textVal.trim().slice(0, 180),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await addDoc(collection(db, 'direct_messages', threadId, 'messages'), {
        participants,
        senderUid: player.uid,
        senderName: player.displayName,
        text: textVal.trim().slice(0, 500),
        fileName: fileName.slice(0, 80),
        fileDataUrl: fileDataUrl.slice(0, 11800),
        createdAt: serverTimestamp(),
      });
      markDmThreadRead(player.uid, threadId, Date.now() + 2000);
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `direct_messages/${threadId}`);
    }
  };

  const handleDmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const txt = dmText.trim();
    if (!txt) return;
    setDmText('');
    await sendDm(txt);
  };

  const handleDmFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result.slice(0, 11800) : '';
      await sendDm(`Shared file: ${file.name}`, file.name, dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCreateGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuildStatus('');
    const res = await createGuild(player, newGuildId, newGuildName, newGuildMotto, newGuildEmblem);
    if (!res.ok) {
      setGuildStatus(res.error || 'Could not create guild');
    } else {
      audioFx.victory();
      setNewGuildId('');
      setNewGuildName('');
      setNewGuildMotto('');
      setGuildStatus('Guild founded!');
    }
  };

  const sendGuildMsg = async (e: React.FormEvent, isRally = false) => {
    e.preventDefault();
    if (!player.guildId || player.isMuted) return;
    const text = isRally
      ? `Squad Rally! Join me in Room #${player.roomId} (${player.displayName} · Lv.${player.level})`
      : guildText.trim();
    if (!text) return;
    if (!isRally) setGuildText('');
    try {
      await addDoc(collection(db, 'guilds', player.guildId, 'messages'), {
        senderUid: player.uid,
        senderName: player.displayName,
        senderCode: player.playerCode,
        senderLevel: player.level,
        senderFrame: player.activeFrame,
        text: text.slice(0, 400),
        type: isRally ? 'brag' : 'chat',
        fileName: '',
        createdAt: serverTimestamp(),
      });
      recordDailyActivity(player.uid, 'FAMILY_CHAT');
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `guilds/${player.guildId}/messages`);
    }
  };

  const myGuild = guilds.find((g) => g.guildId === player.guildId);
  const guildMembers = allPlayers.filter((p) => player.guildId && p.guildId === player.guildId);
  const canManageGuild = Boolean(
    myGuild && (myGuild.leaderUid === player.uid || myGuild.deputyUid === player.uid)
  );

  const openGovernanceEditor = () => {
    if (!myGuild) return;
    setDraftDeputyUid(myGuild.deputyUid || '');
    setDraftAdminsCsv((myGuild.adminNames || []).join(', '));
    setDraftRulesText(myGuild.rulesText || '');
    setEditingGovernance((prev) => !prev);
  };

  const handleSaveGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myGuild) return;
    const deputyMember = guildMembers.find((m) => m.uid === draftDeputyUid);
    const adminNames = draftAdminsCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    await updateGuildGovernance(myGuild.guildId, {
      deputyUid: deputyMember?.uid || '',
      deputyName: deputyMember?.displayName || '',
      adminNames,
      rulesText: draftRulesText,
    });
    audioFx.victory();
    setEditingGovernance(false);
    setGuildStatus('Family roles & rules updated!');
    window.setTimeout(() => setGuildStatus(''), 2800);
  };

  const otherPlayers = allPlayers.filter((p) => p.uid !== player.uid);
  const playerByUid = new Map<string, PlayerProfile>(otherPlayers.map((p) => [p.uid, p]));
  const friendshipById = new Map<string, FriendshipRecord>(friendships.map((f) => [f.id, f]));
  const roomById = new Map<string, PartyRoom>(rooms.map((r) => [r.roomId, r]));

  const blockedUids = new Set<string>();
  const activeRivalryByPeerUid = new Map<string, RivalryRecord>();
  for (const r of rivalries) {
    const peerUid = r.challengerUid === player.uid ? r.targetUid : r.challengerUid;
    if (r.blockedByUids?.includes(player.uid)) {
      blockedUids.add(peerUid);
    }
    if (r.status === 'active') {
      activeRivalryByPeerUid.set(peerUid, r);
    }
  }
  const activeRivalsCount = rivalries.filter((r) => r.status === 'active').length;
  const visibleGlobalMsgs = globalMsgs.filter((m) => !blockedUids.has(m.senderUid));
  const visibleDmPlayers = otherPlayers.filter((p) => !blockedUids.has(p.uid));

  const liveMatchByUid = new Map<string, LiveGameMatch>();
  for (const m of liveMatches) {
    const matchUpdatedMs = toTimestampMs(m.updatedAt) || toTimestampMs(m.createdAt);
    const isFresh = m.status === 'playing' || !matchUpdatedMs || nowMs - matchUpdatedMs <= 30 * 60_000;
    if (!isFresh) continue;
    for (const uid of m.participantUids || []) {
      if (!liveMatchByUid.has(uid)) {
        liveMatchByUid.set(uid, m);
      }
    }
  }

  const occupiedRoomByUid = new Map<string, PartyRoom>();
  for (const [roomId, seats] of Object.entries(roomSeatsByRoom)) {
    const room = roomById.get(roomId);
    if (!room) continue;
    for (const seat of seats) {
      if (!seat.occupantUid) continue;
      const seatMs = toTimestampMs(seat.updatedAt);
      if (room.onlineCount > 0 || (seatMs > 0 && nowMs - seatMs <= 15 * 60_000)) {
        occupiedRoomByUid.set(seat.occupantUid, room);
      }
    }
  }
  for (const r of rooms) {
    const roomMs = toTimestampMs(r.updatedAt);
    if (r.onlineCount > 0 && roomMs > 0 && nowMs - roomMs <= 15 * 60_000 && !occupiedRoomByUid.has(r.hostUid)) {
      occupiedRoomByUid.set(r.hostUid, r);
    }
  }

  const recentChatters = new Set<string>();
  for (const m of globalMsgs) {
    const msgMs = toTimestampMs(m.createdAt);
    if (msgMs > 0 && nowMs - msgMs <= 5 * 60_000) {
      recentChatters.add(m.senderUid);
    }
  }
  for (const m of guildMsgs) {
    const msgMs = toTimestampMs(m.createdAt);
    if (msgMs > 0 && nowMs - msgMs <= 5 * 60_000) {
      recentChatters.add(m.senderUid);
    }
  }

  const getFriendPresence = (peerUid: string, peer?: PlayerProfile): FriendPresenceInfo => {
    const activeMatch = liveMatchByUid.get(peerUid);
    const activeRoom = occupiedRoomByUid.get(peerUid);

    if (activeMatch) {
      const gameName = PARTY_GAME_LABELS[activeMatch.gameType] || 'Party Game';
      return {
        state: 'in-game',
        label: 'In-Game',
        detail: activeMatch.status === 'waiting' ? `${gameName} Lobby` : `Playing ${gameName}`,
        matchId: activeMatch.matchId,
        roomId: activeMatch.roomId || activeRoom?.roomId,
      };
    }

    if (activeRoom) {
      if (activeRoom.activeGame && activeRoom.activeGame !== 'NONE') {
        const gameName = PARTY_GAME_LABELS[activeRoom.activeGame] || 'Party Game';
        return {
          state: 'in-game',
          label: 'In-Game',
          detail: `${gameName} · Room #${activeRoom.roomId}`,
          roomId: activeRoom.roomId,
        };
      }
      return {
        state: 'in-room',
        label: 'In-Room',
        detail: activeRoom.title ? `${activeRoom.title} (#${activeRoom.roomId})` : `Room #${activeRoom.roomId}`,
        roomId: activeRoom.roomId,
      };
    }

    const peerUpdatedMs = toTimestampMs(peer?.updatedAt);
    if (recentChatters.has(peerUid) || (peerUpdatedMs > 0 && nowMs - peerUpdatedMs <= 5 * 60_000)) {
      return {
        state: 'online',
        label: 'Online',
        detail: 'Active now',
      };
    }

    if (peerUpdatedMs > 0) {
      const mins = Math.max(1, Math.floor((nowMs - peerUpdatedMs) / 60_000));
      const detail = mins < 60 ? `Active ${mins}m ago` : mins < 1440 ? `Active ${Math.floor(mins / 60)}h ago` : 'Offline';
      return {
        state: 'offline',
        label: 'Offline',
        detail,
      };
    }

    return {
      state: 'offline',
      label: 'Offline',
      detail: 'Offline',
    };
  };

  const presenceSortOrder: Record<PresenceState, number> = {
    'in-game': 0,
    'in-room': 1,
    online: 2,
    offline: 3,
  };

  const incomingFriendReqs = friendships.filter(
    (f) => f.status === 'pending' && f.recipientUid === player.uid
  );
  const outgoingFriendReqs = friendships.filter(
    (f) => f.status === 'pending' && f.requesterUid === player.uid
  );
  const acceptedFriendships = friendships.filter((f) => f.status === 'accepted');
  const suggestionPlayers = otherPlayers.filter(
    (p) => !friendshipById.has(makeFriendshipId(player.uid, p.uid))
  );
  const totalPendingReqs = incomingFriendReqs.length + outgoingFriendReqs.length;

  let activeFriendsCount = 0;
  let inGameFriendsCount = 0;
  let inRoomFriendsCount = 0;
  for (const fs of acceptedFriendships) {
    const peerUid = fs.requesterUid === player.uid ? fs.recipientUid : fs.requesterUid;
    const pState = getFriendPresence(peerUid, playerByUid.get(peerUid)).state;
    if (pState !== 'offline') activeFriendsCount += 1;
    if (pState === 'in-game') inGameFriendsCount += 1;
    if (pState === 'in-room') inRoomFriendsCount += 1;
  }

  const notifyFriend = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setFriendNotice({ text, tone });
  };

  useEffect(() => {
    if (!friendNotice) return;
    const timer = window.setTimeout(() => setFriendNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [friendNotice]);

  const matchesFriendSearch = (
    displayName: string,
    code: string,
    profile?: PlayerProfile
  ) => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      displayName.toLowerCase().includes(q) ||
      code.toLowerCase().includes(q) ||
      (profile?.username || '').toLowerCase().includes(q) ||
      (profile?.guildName || '').toLowerCase().includes(q)
    );
  };

  const filteredIncomingReqs = incomingFriendReqs.filter((req) =>
    matchesFriendSearch(req.requesterName, req.requesterCode, playerByUid.get(req.requesterUid))
  );
  const filteredOutgoingReqs = outgoingFriendReqs.filter((req) =>
    matchesFriendSearch(req.recipientName, req.recipientCode, playerByUid.get(req.recipientUid))
  );
  const filteredAcceptedFriends = acceptedFriendships
    .filter((fs) => {
      const peerUid = fs.requesterUid === player.uid ? fs.recipientUid : fs.requesterUid;
      const peerName = fs.requesterUid === player.uid ? fs.recipientName : fs.requesterName;
      const peerCode = fs.requesterUid === player.uid ? fs.recipientCode : fs.requesterCode;
      const peer = playerByUid.get(peerUid);
      if (!matchesFriendSearch(peerName, peerCode, peer)) return false;
      if (activeOnlyFilter && getFriendPresence(peerUid, peer).state === 'offline') return false;
      return true;
    })
    .sort((a, b) => {
      const aUid = a.requesterUid === player.uid ? a.recipientUid : a.requesterUid;
      const bUid = b.requesterUid === player.uid ? b.recipientUid : b.requesterUid;
      const aPeer = playerByUid.get(aUid);
      const bPeer = playerByUid.get(bUid);
      const aPres = getFriendPresence(aUid, aPeer).state;
      const bPres = getFriendPresence(bUid, bPeer).state;
      const rankDiff = presenceSortOrder[aPres] - presenceSortOrder[bPres];
      if (rankDiff !== 0) return rankDiff;
      const aName = aPeer?.displayName || (a.requesterUid === player.uid ? a.recipientName : a.requesterName);
      const bName = bPeer?.displayName || (b.requesterUid === player.uid ? b.recipientName : b.requesterName);
      return aName.localeCompare(bName);
    });
  const filteredSuggestions = suggestionPlayers.filter((p) =>
    matchesFriendSearch(p.displayName, p.playerCode, p)
  );

  const renderStatusDotBadge = (state: PresenceState) => {
    if (state === 'offline') return null;
    const dotColor =
      state === 'in-game'
        ? 'bg-violet-500'
        : state === 'in-room'
          ? 'bg-[#1877F2]'
          : 'bg-[#31A24C]';
    return (
      <span
        aria-hidden="true"
        className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full ${dotColor} ring-2 ring-white dark:ring-slate-950`}
      />
    );
  };

  const renderInlineStatus = (presence: FriendPresenceInfo) => {
    const colorCls =
      presence.state === 'in-game'
        ? 'text-violet-600 dark:text-violet-400'
        : presence.state === 'in-room'
          ? 'text-[#1877F2]'
          : presence.state === 'online'
            ? 'text-[#31A24C]'
            : 'text-slate-400 dark:text-slate-500';
    const dotCls =
      presence.state === 'in-game'
        ? 'bg-violet-500'
        : presence.state === 'in-room'
          ? 'bg-[#1877F2]'
          : presence.state === 'online'
            ? 'bg-[#31A24C]'
            : 'bg-slate-300 dark:bg-slate-600';

    return (
      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 whitespace-nowrap ${colorCls}`}>
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotCls}`} />
        {presence.label}
      </span>
    );
  };

  useEffect(() => {
    if (!openQuickMenuId) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-quick-actions-menu]')) return;
      setOpenQuickMenuId(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenQuickMenuId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openQuickMenuId]);

  const handleOpenFriendDm = (peerUid: string, displayName: string, fallbackCode: string, peer?: PlayerProfile) => {
    audioFx.tap();
    const targetPeer: PlayerProfile = peer || {
      ...player,
      uid: peerUid,
      displayName,
      playerCode: fallbackCode,
      username: fallbackCode.toLowerCase(),
      activeFrame: '',
    };
    setSelectedPeer(targetPeer);
    setTab('dm');
    setOpenQuickMenuId(null);
  };

  const handleInviteFriendToRoom = async (
    friendshipId: string,
    peerUid: string,
    displayName: string
  ) => {
    if (!isValidFirestoreId(peerUid)) {
      notifyFriend('Could not send room invite to this player.', 'err');
      return;
    }
    const myActiveRoom = occupiedRoomByUid.get(player.uid) || roomById.get(player.roomId);
    const inviteRoomId = (myActiveRoom?.roomId || player.roomId || '').trim();
    if (!isValidFirestoreId(inviteRoomId)) {
      notifyFriend('No active room ID found to send an invite.', 'err');
      return;
    }
    const inviteRoomTitle = (myActiveRoom?.title || `${player.displayName}'s Room`).trim().slice(0, 60);
    const senderName = (player.displayName || player.username || 'Player').trim().slice(0, 40) || 'Player';
    const inviteThreadId = [player.uid, peerUid].sort().join('_');

    setFriendBusyId(friendshipId);
    setOpenQuickMenuId(null);

    try {
      const notifId = `rm_inv_${player.uid}_${Date.now()}`.slice(0, 128);
      await setDoc(doc(db, 'notifications', peerUid, 'items', notifId), {
        uid: peerUid,
        title: 'Voice Room Invitation',
        body: `${senderName} invited you to join ${inviteRoomTitle} (Room #${inviteRoomId}).`.slice(0, 240),
        category: 'system',
        read: false,
        createdAt: serverTimestamp(),
      });

      const participants = [player.uid, peerUid].sort();
      const dmInviteText = `Invited you to join Voice Room #${inviteRoomId} (${inviteRoomTitle})!`.slice(0, 500);
      await setDoc(
        doc(db, 'direct_messages', inviteThreadId),
        {
          participants,
          participantNames: {
            [player.uid]: senderName,
            [peerUid]: displayName.trim().slice(0, 40) || 'Friend',
          },
          lastMessage: dmInviteText.slice(0, 180),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await addDoc(collection(db, 'direct_messages', inviteThreadId, 'messages'), {
        participants,
        senderUid: player.uid,
        senderName,
        text: dmInviteText,
        fileName: '',
        fileDataUrl: '',
        createdAt: serverTimestamp(),
      });

      audioFx.coin();
      notifyFriend(`Invited ${displayName} to Room #${inviteRoomId}!`, 'ok');
    } catch (err) {
      notifyFriend('Could not send room invite. Please retry.', 'err');
      handleFirestoreError(err, OperationType.WRITE, `notifications/${peerUid}/items`);
    } finally {
      setFriendBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {[
          { id: 'global' as const, label: 'Global Chat', dmBadge: 0 },
          { id: 'dm' as const, label: 'Private DMs', dmBadge: unreadDmTotal },
          {
            id: 'friends' as const,
            label:
              incomingFriendReqs.length > 0
                ? `Friends (${incomingFriendReqs.length})`
                : 'Friends',
            dmBadge: 0,
          },
          { id: 'guild' as const, label: 'Family / Guilds', dmBadge: 0 },
          { id: 'relations' as const, label: 'Relationships', dmBadge: 0 },
          {
            id: 'enemies' as const,
            label: activeRivalsCount > 0 ? `Enemies (${activeRivalsCount})` : 'Enemies & Rivals',
            dmBadge: 0,
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              audioFx.tap();
              setTab(item.id);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
              tab === item.id
                ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>{item.label}</span>
            {item.dmBadge > 0 && (
              <span
                className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center tabular-nums"
                title={`${item.dmBadge} unread direct messages`}
              >
                {item.dmBadge > 99 ? '99+' : item.dmBadge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* GLOBAL CHAT */}
      {tab === 'global' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold">Global Party Channel</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time global lobby chat across every RAINAKSH GAMING SYSTEM (RGS) room and device.
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => sendGlobal(e, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-500 text-xs font-semibold hover:bg-amber-500 hover:text-slate-950 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Share My Room &amp; Rank
            </button>
          </div>

          <div className="h-80 overflow-y-auto space-y-2.5 pr-1">
            {visibleGlobalMsgs.map((m) => {
              const sender = allPlayers.find((p) => p.uid === m.senderUid);
              const bubbleCls = getChatBubbleStyleClass(sender?.activeChatBubble);
              const isRival = activeRivalryByPeerUid.has(m.senderUid);
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl text-xs flex items-start gap-3 ${
                    m.type === 'brag'
                      ? 'bg-amber-500/10 border border-amber-500/30'
                      : isRival
                        ? 'bg-rose-500/10 border border-rose-500/30'
                        : bubbleCls || 'bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => sender && onInspectPlayer?.(sender)}
                    className="shrink-0"
                    title="View Player Profile"
                  >
                    <AvatarFrameBadge
                      name={m.senderName}
                      frameId={m.senderFrame}
                      photoUrl={sender?.avatarConfig?.photoDataUrl}
                      size="xs"
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => sender && onInspectPlayer?.(sender)}
                        className="font-semibold hover:underline"
                      >
                        {m.senderName}
                      </button>
                      {isRival && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-black">
                          RIVAL
                        </span>
                      )}
                      <span className="text-slate-400 font-mono-num">
                        {m.senderCode} · Lv.{m.senderLevel}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 mt-0.5 break-words">{m.text}</p>
                    {onJoinMatch && /\[(M[0-9]{6})\]/.test(m.text) && (
                      <button
                        type="button"
                        onClick={() => {
                          const match = m.text.match(/\[(M[0-9]{6})\]/);
                          if (match?.[1]) onJoinMatch(match[1]);
                        }}
                        className="mt-1.5 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold text-[11px] hover:bg-amber-400"
                      >
                        Join Live Table
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={(e) => sendGlobal(e, false)} className="flex gap-2">
            <input
              value={globalText}
              onChange={(e) => setGlobalText(e.target.value)}
              maxLength={380}
              placeholder="Say hi to everyone on RAINAKSH GAMING SYSTEM (RGS)..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* PRIVATE DMs */}
      {tab === 'dm' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 max-h-[28rem] overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Direct Conversations</h3>
              {unreadDmTotal > 0 && (
                <span className="text-[11px] font-extrabold text-emerald-500 tabular-nums">
                  {unreadDmTotal} Unread
                </span>
              )}
            </div>
            {visibleDmPlayers.length === 0 ? (
              <p className="text-xs text-slate-500">Invite a friend to start private DMs.</p>
            ) : (
              [...visibleDmPlayers]
                .sort((a, b) => {
                  const tidA = [player.uid, a.uid].sort().join('_');
                  const tidB = [player.uid, b.uid].sort().join('_');
                  const ua = unreadDmByThread[tidA] || 0;
                  const ub = unreadDmByThread[tidB] || 0;
                  if (ub !== ua) return ub - ua;
                  const ta = dmThreadLastUpdated[tidA] || 0;
                  const tb = dmThreadLastUpdated[tidB] || 0;
                  if (tb !== ta) return tb - ta;
                  return a.displayName.localeCompare(b.displayName);
                })
                .map((p) => {
                  const peerTid = [player.uid, p.uid].sort().join('_');
                  const peerUnread = unreadDmByThread[peerTid] || 0;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => {
                        setSelectedPeer(p);
                        markDmThreadRead(player.uid, peerTid, Date.now() + 2000);
                      }}
                      className={`w-full p-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                        selectedPeer?.uid === p.uid
                          ? 'bg-amber-500/15 border border-amber-500/40'
                          : peerUnread > 0
                            ? 'bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/15'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-950'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarFrameBadge
                          name={p.displayName}
                          frameId={p.activeFrame}
                          skinTone={p.avatarConfig?.skinTone}
                          hairColor={p.avatarConfig?.hairColor}
                          outfitColor={p.avatarConfig?.outfitColor}
                          photoUrl={p.avatarConfig?.photoDataUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{p.displayName}</div>
                          <div className="text-[11px] text-slate-500 font-mono-num truncate">
                            @{p.username} · {p.playerCode}
                          </div>
                        </div>
                      </div>
                      {peerUnread > 0 && (
                        <span
                          className="px-1.5 min-w-[20px] h-5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums"
                          aria-label={`${peerUnread} unread messages from ${p.displayName}`}
                        >
                          {peerUnread > 99 ? '99+' : peerUnread}
                        </span>
                      )}
                    </button>
                  );
                })
            )}
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between h-[28rem]">
            {selectedPeer ? (
              <>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <MessageCircle className="w-4 h-4 text-amber-500" />
                    <span className="text-sm font-semibold">{selectedPeer.displayName}</span>
                    <span className="text-xs text-slate-400 font-mono-num">
                      {selectedPeer.playerCode}
                    </span>
                  </div>
                  {onInspectPlayer && (
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(selectedPeer)}
                      className="px-3 py-1 rounded-lg bg-cyan-500/15 text-cyan-500 text-xs font-semibold hover:bg-cyan-500 hover:text-white transition-colors"
                    >
                      Profile &amp; Gift Wall
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto space-y-2 py-3">
                  {dmMsgs.map((m) => {
                    const isMine = m.senderUid === player.uid;
                    const bubbleCls = getChatBubbleStyleClass(
                      isMine ? player.activeChatBubble : selectedPeer.activeChatBubble
                    );
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[80%] p-3 rounded-xl text-xs ${
                          bubbleCls
                            ? `${isMine ? 'ml-auto' : ''} ${bubbleCls}`
                            : isMine
                              ? 'ml-auto bg-amber-500 text-slate-950 font-medium'
                              : 'bg-slate-100 dark:bg-slate-950'
                        }`}
                      >
                        <div>{m.text}</div>
                        {m.fileDataUrl && m.fileDataUrl.startsWith('data:image') && (
                          <img
                            src={m.fileDataUrl}
                            alt={m.fileName}
                            referrerPolicy="no-referrer"
                            className="mt-2 max-h-32 rounded-lg"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <form onSubmit={handleDmSubmit} className="flex items-center gap-2 pt-2">
                  <input ref={dmFileRef} type="file" onChange={handleDmFile} className="hidden" />
                  <button
                    type="button"
                    onClick={() => dmFileRef.current?.click()}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700"
                    aria-label="Attach file"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <input
                    value={dmText}
                    onChange={(e) => setDmText(e.target.value)}
                    placeholder={`Message ${selectedPeer.displayName}...`}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
                  >
                    Send
                  </button>
                </form>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Select a player on the left to open an encrypted-isolation DM thread.
              </div>
            )}
          </div>
        </div>
      )}

      {/* FACEBOOK-STYLE FRIENDS & REQUESTS */}
      {tab === 'friends' && (
        <div className="space-y-4">
          {/* Top Facebook Friends Header & Search */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#1877F2]/12 text-[#1877F2] flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                      Friends
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {acceptedFriendships.length} Friends · {incomingFriendReqs.length} Incoming ·{' '}
                      {outgoingFriendReqs.length} Sent · {suggestionPlayers.length} Suggestions
                    </p>
                  </div>
                </div>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Search friends, @username, ID..."
                  aria-label="Search friends and players"
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                />
                {friendSearch && (
                  <button
                    type="button"
                    onClick={() => setFriendSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Facebook-Style Filter Sub-Tabs */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: 'Home' },
                  {
                    id: 'requests',
                    label: totalPendingReqs > 0 ? `Friend Requests (${totalPendingReqs})` : 'Friend Requests',
                  },
                  { id: 'friends', label: `All Friends (${acceptedFriendships.length})` },
                  { id: 'suggestions', label: `Suggestions (${suggestionPlayers.length})` },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setFriendsSubTab(sub.id);
                  }}
                  className={`rgs-btn-3d min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                    friendsSubTab === sub.id
                      ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {/* Action Notice Banner */}
            {friendNotice && (
              <div
                role="status"
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                  friendNotice.tone === 'err'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <span>{friendNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setFriendNotice(null)}
                  className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* SECTION 1: PENDING REQUEST MANAGEMENT (INCOMING + SENT) */}
          {(friendsSubTab === 'requests' ||
            (friendsSubTab === 'all' &&
              (filteredIncomingReqs.length > 0 || filteredOutgoingReqs.length > 0))) && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
              {/* Incoming Friend Requests */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Friend Requests
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredIncomingReqs.length} incoming request
                      {filteredIncomingReqs.length === 1 ? '' : 's'} waiting for your confirmation
                    </p>
                  </div>
                  {friendsSubTab === 'all' && totalPendingReqs > 0 && (
                    <button
                      type="button"
                      onClick={() => setFriendsSubTab('requests')}
                      className="text-xs font-bold text-[#1877F2] hover:underline whitespace-nowrap shrink-0"
                    >
                      See all
                    </button>
                  )}
                </div>

                {filteredIncomingReqs.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                    {friendSearch.trim()
                      ? 'No incoming friend requests match your search.'
                      : 'No incoming friend requests right now.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {filteredIncomingReqs.map((req) => {
                      const peer = playerByUid.get(req.requesterUid);
                      const isBusy = friendBusyId === req.id;
                      const sameGuild = Boolean(
                        player.guildId && peer?.guildId && player.guildId === peer.guildId
                      );
                      return (
                        <div
                          key={req.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col justify-between shadow-sm"
                        >
                          {/* Facebook-style Cover Header */}
                          <div className="relative h-16 bg-gradient-to-r from-[#1877F2]/25 via-cyan-500/20 to-blue-600/25 overflow-hidden">
                            {peer?.avatarConfig?.coverPhotoDataUrl && (
                              <img
                                src={peer.avatarConfig.coverPhotoDataUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover opacity-85"
                              />
                            )}
                          </div>

                          <div className="p-3.5 -mt-7 space-y-3 flex-1 flex flex-col justify-between">
                            <button
                              type="button"
                              onClick={() => peer && onInspectPlayer?.(peer)}
                              className="flex items-end gap-3 text-left min-w-0 group"
                            >
                              <div className="rounded-full p-0.5 bg-white dark:bg-slate-950 shadow-sm shrink-0">
                                <AvatarFrameBadge
                                  name={peer?.displayName || req.requesterName}
                                  frameId={peer?.activeFrame}
                                  skinTone={peer?.avatarConfig?.skinTone}
                                  hairColor={peer?.avatarConfig?.hairColor}
                                  outfitColor={peer?.avatarConfig?.outfitColor}
                                  photoUrl={peer?.avatarConfig?.photoDataUrl}
                                  size="md"
                                />
                              </div>
                              <div className="min-w-0 pb-0.5">
                                <div className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                                  {peer?.displayName || req.requesterName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num truncate">
                                  {peer ? `@${peer.username} · ` : ''}
                                  {req.requesterCode}
                                  {peer ? ` · Lv.${peer.level}` : ''}
                                </div>
                                {sameGuild && (
                                  <div className="text-[11px] font-medium text-[#1877F2] truncate">
                                    Same Family · {peer?.guildName}
                                  </div>
                                )}
                              </div>
                            </button>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setFriendBusyId(req.id);
                                  try {
                                    await respondFriendRequest(req, true);
                                    audioFx.coin();
                                    notifyFriend(
                                      `You and ${peer?.displayName || req.requesterName} are now Friends!`,
                                      'ok'
                                    );
                                  } catch {
                                    notifyFriend('Could not confirm friend request. Please retry.', 'err');
                                  } finally {
                                    setFriendBusyId(null);
                                  }
                                }}
                                className="rgs-btn-3d min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                {isBusy ? 'Saving...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setFriendBusyId(req.id);
                                  try {
                                    await respondFriendRequest(req, false);
                                    audioFx.tap();
                                    notifyFriend('Friend request deleted.', 'ok');
                                  } catch {
                                    notifyFriend('Could not delete request. Please retry.', 'err');
                                  } finally {
                                    setFriendBusyId(null);
                                  }
                                }}
                                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold whitespace-nowrap disabled:opacity-50 transition-colors"
                              >
                                <UserX className="w-3.5 h-3.5 shrink-0" />
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Outgoing / Sent Friend Requests */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-500" />
                    Sent Requests
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredOutgoingReqs.length} outgoing request
                    {filteredOutgoingReqs.length === 1 ? '' : 's'} awaiting response
                  </p>
                </div>

                {filteredOutgoingReqs.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                    {friendSearch.trim()
                      ? 'No sent requests match your search.'
                      : 'No outgoing friend requests pending.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredOutgoingReqs.map((req) => {
                      const peer = playerByUid.get(req.recipientUid);
                      const isBusy = friendBusyId === req.id;
                      return (
                        <div
                          key={req.id}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => peer && onInspectPlayer?.(peer)}
                            className="flex items-center gap-3 min-w-0 text-left group"
                          >
                            <AvatarFrameBadge
                              name={peer?.displayName || req.recipientName}
                              frameId={peer?.activeFrame}
                              skinTone={peer?.avatarConfig?.skinTone}
                              hairColor={peer?.avatarConfig?.hairColor}
                              outfitColor={peer?.avatarConfig?.outfitColor}
                              photoUrl={peer?.avatarConfig?.photoDataUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                                {peer?.displayName || req.recipientName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num truncate">
                                {peer ? `@${peer.username} · ` : ''}
                                {req.recipientCode} · Request sent
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setFriendBusyId(req.id);
                              try {
                                await cancelOrUnfriend(req.id);
                                audioFx.tap();
                                notifyFriend(
                                  `Cancelled friend request to ${peer?.displayName || req.recipientName}.`,
                                  'ok'
                                );
                              } catch {
                                notifyFriend('Could not cancel request. Please retry.', 'err');
                              } finally {
                                setFriendBusyId(null);
                              }
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                          >
                            {isBusy ? 'Cancelling...' : 'Cancel Request'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: ACCEPTED FRIENDS LIST */}
          {(friendsSubTab === 'all' || friendsSubTab === 'friends') && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-[#1877F2]" />
                    All Friends
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {activeFriendsCount} Active now
                    {inGameFriendsCount > 0 ? ` · ${inGameFriendsCount} In-Game` : ''}
                    {inRoomFriendsCount > 0 ? ` · ${inRoomFriendsCount} In-Room` : ''} ·{' '}
                    {acceptedFriendships.length} Total
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {acceptedFriendships.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        setActiveOnlyFilter((prev) => !prev);
                      }}
                      className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                        activeOnlyFilter
                          ? 'bg-[#31A24C] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          activeOnlyFilter ? 'bg-white' : 'bg-[#31A24C]'
                        }`}
                      />
                      Active Only ({activeFriendsCount})
                    </button>
                  )}
                  {friendsSubTab === 'all' && acceptedFriendships.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFriendsSubTab('friends')}
                      className="text-xs font-bold text-[#1877F2] hover:underline whitespace-nowrap shrink-0"
                    >
                      Manage all
                    </button>
                  )}
                </div>
              </div>

              {filteredAcceptedFriends.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {activeOnlyFilter
                      ? 'No friends are currently active'
                      : friendSearch.trim()
                        ? 'No friends match your search'
                        : 'Your Friends list is empty'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {activeOnlyFilter
                      ? 'Turn off Active Only to view all friends including offline connections.'
                      : friendSearch.trim()
                        ? 'Try searching by display name, @username, or player code.'
                        : 'Explore People You May Know below and tap Add Friend to connect with players across RGS.'}
                  </p>
                  {activeOnlyFilter ? (
                    <button
                      type="button"
                      onClick={() => setActiveOnlyFilter(false)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                    >
                      Show All Friends
                    </button>
                  ) : friendsSubTab === 'friends' && !friendSearch.trim() ? (
                    <button
                      type="button"
                      onClick={() => setFriendsSubTab('suggestions')}
                      className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold mt-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Find Friends
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredAcceptedFriends.map((fs) => {
                    const peerUid = fs.requesterUid === player.uid ? fs.recipientUid : fs.requesterUid;
                    const fallbackName =
                      fs.requesterUid === player.uid ? fs.recipientName : fs.requesterName;
                    const fallbackCode =
                      fs.requesterUid === player.uid ? fs.recipientCode : fs.requesterCode;
                    const peer = playerByUid.get(peerUid);
                    const displayName = peer?.displayName || fallbackName;
                    const presence = getFriendPresence(peerUid, peer);
                    const isConfirming = confirmUnfriendId === fs.id;
                    const isBusy = friendBusyId === fs.id;
                    const isMenuOpen = openQuickMenuId === fs.id;

                    return (
                      <div
                        key={fs.id}
                        className={`relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 shadow-sm ${
                          isMenuOpen ? 'z-20' : ''
                        }`}
                      >
                        <div className="p-3.5 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => peer && onInspectPlayer?.(peer)}
                            className="flex items-center gap-3 min-w-0 text-left group"
                          >
                            <div className="relative shrink-0">
                              <AvatarFrameBadge
                                name={displayName}
                                frameId={peer?.activeFrame}
                                skinTone={peer?.avatarConfig?.skinTone}
                                hairColor={peer?.avatarConfig?.hairColor}
                                outfitColor={peer?.avatarConfig?.outfitColor}
                                photoUrl={peer?.avatarConfig?.photoDataUrl}
                                size="md"
                              />
                              {renderStatusDotBadge(presence.state)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                                  {displayName}
                                </span>
                                {renderInlineStatus(presence)}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num truncate">
                                {peer ? `@${peer.username} · ` : ''}
                                {peer?.playerCode || fallbackCode}
                                {peer ? ` · Lv.${peer.level}` : ''}
                              </div>
                              {presence.state === 'in-game' ? (
                                <div className="text-[11px] text-violet-600 dark:text-violet-400 font-medium inline-flex items-center gap-1 truncate max-w-full">
                                  <Gamepad2 className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{presence.detail}</span>
                                </div>
                              ) : presence.state === 'in-room' ? (
                                <div className="text-[11px] text-[#1877F2] font-medium inline-flex items-center gap-1 truncate max-w-full">
                                  <Radio className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{presence.detail}</span>
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {presence.detail}
                                  {peer?.guildName ? ` · ${peer.guildName}` : ''}
                                </div>
                              )}
                            </div>
                          </button>

                          {!isConfirming && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {presence.state === 'in-room' && presence.roomId && onEnterRoom && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    audioFx.tap();
                                    onEnterRoom(presence.roomId!);
                                  }}
                                  className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1877F2] text-white text-xs font-bold whitespace-nowrap hover:bg-blue-600 transition-colors"
                                  title="Join friend's voice room"
                                >
                                  Join Room
                                </button>
                              )}
                              {presence.state === 'in-game' && presence.matchId && onJoinMatch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    audioFx.tap();
                                    onJoinMatch(presence.matchId!);
                                  }}
                                  className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-bold whitespace-nowrap hover:bg-violet-500 transition-colors"
                                  title="Open friend's live match"
                                >
                                  Join Game
                                </button>
                              )}

                              {/* Quick Actions Context Menu */}
                              <div className="relative" data-quick-actions-menu>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuOpen}
                                  onClick={() => {
                                    audioFx.tap();
                                    setOpenQuickMenuId((prev) => (prev === fs.id ? null : fs.id));
                                  }}
                                  className={`rgs-btn-3d min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${
                                    isMenuOpen
                                      ? 'rgs-btn-3d-active bg-[#1877F2] text-white'
                                      : 'bg-[#1877F2]/12 text-[#1877F2] hover:bg-[#1877F2] hover:text-white'
                                  }`}
                                >
                                  <span>{isBusy ? 'Working...' : 'Quick Actions'}</span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                                      isMenuOpen ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    aria-label={`Quick actions for ${displayName}`}
                                    className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() =>
                                        handleOpenFriendDm(peerUid, displayName, fallbackCode, peer)
                                      }
                                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors"
                                    >
                                      <MessageCircle className="w-4 h-4 text-[#1877F2] shrink-0" />
                                      <span>Direct Message</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleInviteFriendToRoom(fs.id, peerUid, displayName)
                                      }
                                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors disabled:opacity-50"
                                    >
                                      <DoorOpen className="w-4 h-4 text-emerald-500 shrink-0" />
                                      <span>Invite to Room</span>
                                    </button>
                                    {peer && (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={async () => {
                                          setOpenQuickMenuId(null);
                                          const res = await markPlayerAsEnemy({
                                            challenger: player,
                                            target: peer,
                                            reasonTag: 'MATCH_RIVAL',
                                            note: 'Friendly 1v1 Rivalry',
                                          });
                                          if (res.ok) {
                                            audioFx.tap();
                                            setTab('enemies');
                                            notifyFriend(`${displayName} marked as Rival for 1v1 duels.`, 'ok');
                                          }
                                        }}
                                        className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 flex items-center gap-2.5 transition-colors"
                                      >
                                        <Swords className="w-4 h-4 shrink-0" />
                                        <span>Mark Rival / 1v1</span>
                                      </button>
                                    )}
                                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        audioFx.tap();
                                        setOpenQuickMenuId(null);
                                        setConfirmUnfriendId(fs.id);
                                      }}
                                      className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 transition-colors"
                                    >
                                      <UserMinus className="w-4 h-4 shrink-0" />
                                      <span>Remove Friend</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Inline Facebook-style Unfriend Confirmation Bar */}
                        {isConfirming && (
                          <div className="px-3.5 py-2.5 rounded-b-2xl bg-rose-500/10 border-t border-rose-500/25 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                              Remove <strong>{displayName}</strong> as a friend?
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmUnfriendId(null)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setFriendBusyId(fs.id);
                                  try {
                                    await cancelOrUnfriend(fs.id);
                                    audioFx.tap();
                                    setConfirmUnfriendId(null);
                                    notifyFriend(`Removed ${displayName} from your friends.`, 'ok');
                                  } catch {
                                    notifyFriend('Could not remove friend. Please retry.', 'err');
                                  } finally {
                                    setFriendBusyId(null);
                                  }
                                }}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                              >
                                {isBusy ? 'Removing...' : 'Confirm'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: PEOPLE YOU MAY KNOW / SEND FRIEND REQUESTS */}
          {(friendsSubTab === 'all' || friendsSubTab === 'suggestions') && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-[#1877F2]" />
                    People You May Know
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {filteredSuggestions.length} player{filteredSuggestions.length === 1 ? '' : 's'} to
                    discover and add as friends
                  </p>
                </div>
                {friendsSubTab === 'all' && suggestionPlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFriendsSubTab('suggestions')}
                    className="text-xs font-bold text-[#1877F2] hover:underline whitespace-nowrap shrink-0"
                  >
                    See all
                  </button>
                )}
              </div>

              {filteredSuggestions.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                  {friendSearch.trim()
                    ? 'No new players match your search.'
                    : 'You are already connected or have pending requests with everyone online!'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredSuggestions.map((p) => {
                    const isBusy = friendBusyId === p.uid;
                    const sameGuild = Boolean(
                      player.guildId && p.guildId && player.guildId === p.guildId
                    );
                    return (
                      <div
                        key={p.uid}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col justify-between shadow-sm"
                      >
                        <div className="relative h-16 bg-gradient-to-r from-slate-200 via-[#1877F2]/15 to-cyan-500/20 dark:from-slate-800 dark:via-[#1877F2]/20 dark:to-cyan-900/25 overflow-hidden">
                          {p.avatarConfig?.coverPhotoDataUrl && (
                            <img
                              src={p.avatarConfig.coverPhotoDataUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-85"
                            />
                          )}
                        </div>

                        <div className="p-3.5 -mt-7 space-y-3 flex-1 flex flex-col justify-between">
                          <button
                            type="button"
                            onClick={() => onInspectPlayer?.(p)}
                            className="flex items-end gap-3 text-left min-w-0 group"
                          >
                            <div className="rounded-full p-0.5 bg-white dark:bg-slate-950 shadow-sm shrink-0">
                              <AvatarFrameBadge
                                name={p.displayName}
                                frameId={p.activeFrame}
                                skinTone={p.avatarConfig?.skinTone}
                                hairColor={p.avatarConfig?.hairColor}
                                outfitColor={p.avatarConfig?.outfitColor}
                                photoUrl={p.avatarConfig?.photoDataUrl}
                                size="md"
                              />
                            </div>
                            <div className="min-w-0 pb-0.5">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:underline">
                                {p.displayName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num truncate">
                                @{p.username} · {p.playerCode} · Lv.{p.level}
                              </div>
                              {sameGuild ? (
                                <div className="text-[11px] font-medium text-[#1877F2] truncate">
                                  Same Family · {p.guildName}
                                </div>
                              ) : p.country ? (
                                <div className="text-[11px] text-slate-400 truncate">
                                  {p.country} · Room #{p.roomId}
                                </div>
                              ) : null}
                            </div>
                          </button>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setFriendBusyId(p.uid);
                                try {
                                  const res = await sendFriendRequest(player, p);
                                  if (res.ok) {
                                    audioFx.coin();
                                    notifyFriend(`Sent friend request to ${p.displayName}!`, 'ok');
                                  } else {
                                    notifyFriend(res.error || 'Could not send request.', 'err');
                                  }
                                } catch {
                                  notifyFriend('Could not send friend request. Please retry.', 'err');
                                } finally {
                                  setFriendBusyId(null);
                                }
                              }}
                              className="rgs-btn-3d min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
                            >
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                              {isBusy ? 'Sending...' : 'Add Friend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                audioFx.tap();
                                onInspectPlayer?.(p);
                              }}
                              className="min-h-[40px] inline-flex items-center justify-center px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold whitespace-nowrap transition-colors"
                            >
                              View Profile
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* FAMILY / GUILDS */}
      {tab === 'guild' && (
        <div className="space-y-5">
          {player.guildId ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-amber-500 font-semibold font-mono-num">
                      Guild #{player.guildId} · Persistent Real-Time Channel
                    </div>
                    <h3 className="text-xl font-bold">{player.guildName}</h3>
                    {myGuild?.motto && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{myGuild.motto}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => sendGuildMsg(e, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-500 text-xs font-semibold hover:bg-amber-500 hover:text-slate-950 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Rally Room
                    </button>
                    {canManageGuild && (
                      <button
                        type="button"
                        onClick={openGovernanceEditor}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-500 text-xs font-semibold"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        Manage Family
                      </button>
                    )}
                    {myGuild?.leaderUid !== player.uid && (
                      <button
                        type="button"
                        onClick={() => leaveGuild(player)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-rose-500"
                        title="Leave Guild"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Leave
                      </button>
                    )}
                  </div>
                </div>

                {/* Family Governance Summary: Leader, Deputy, Admins, Fund, Capacity & Rules */}
                {myGuild && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Leader</span>
                        <span className="font-bold text-amber-500">{myGuild.leaderName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Deputy</span>
                        <span className="font-bold">{myGuild.deputyName || 'Vacant'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Family Fund</span>
                        <span className="font-bold font-mono-num text-emerald-500">
                          {(myGuild.familyFund ?? 0).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Members / Activeness</span>
                        <span className="font-bold font-mono-num">
                          {myGuild.memberCount}/{myGuild.maxMembers ?? 70}+ · {myGuild.activeness.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      <strong>Admins:</strong>{' '}
                      {myGuild.adminNames && myGuild.adminNames.length > 0
                        ? myGuild.adminNames.join(', ')
                        : 'None assigned'}
                    </div>
                    {myGuild.rulesText && (
                      <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-700 dark:text-amber-300">
                        <strong>Family Rules:</strong> {myGuild.rulesText}
                      </div>
                    )}
                    {editingGovernance && canManageGuild && (
                      <form onSubmit={handleSaveGovernance} className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-500 block mb-1">Appoint Deputy</label>
                            <select
                              value={draftDeputyUid}
                              onChange={(e) => setDraftDeputyUid(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              <option value="">None / Vacant</option>
                              {guildMembers.map((m) => (
                                <option key={m.uid} value={m.uid}>
                                  {m.displayName} ({m.playerCode})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block mb-1">Family Admins (comma-separated)</label>
                            <input
                              value={draftAdminsCsv}
                              onChange={(e) => setDraftAdminsCsv(e.target.value)}
                              placeholder="e.g. AcePlayer, NovaStar"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-1">Family Rules</label>
                          <input
                            value={draftRulesText}
                            onChange={(e) => setDraftRulesText(e.target.value)}
                            maxLength={280}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingGovernance(false)}
                            className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-3.5 py-1 rounded-lg bg-cyan-500 text-white text-xs font-bold"
                          >
                            Save Governance
                          </button>
                        </div>
                      </form>
                    )}
                    {guildStatus && <div className="text-xs text-emerald-500 font-semibold">{guildStatus}</div>}
                  </div>
                )}

                <div className="h-72 overflow-y-auto space-y-2.5 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
                  {guildMsgs.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">
                      No messages in {player.guildName} yet — start coordinating with your guild!
                    </div>
                  ) : (
                    guildMsgs.map((m) => {
                      const isMine = m.senderUid === player.uid;
                      return (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-xl text-xs flex items-start gap-2.5 ${
                            m.type === 'brag'
                              ? 'bg-amber-500/15 border border-amber-500/35'
                              : isMine
                                ? 'bg-amber-500/10 border border-amber-500/20'
                                : 'bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800'
                          }`}
                        >
                          <AvatarFrameBadge
                            name={m.senderName}
                            frameId={m.senderFrame}
                            photoUrl={allPlayers.find((p) => p.uid === m.senderUid)?.avatarConfig?.photoDataUrl}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-amber-500">{m.senderName}</span>
                              <span className="text-[10px] font-mono-num text-slate-400">
                                {m.senderCode} · Lv.{m.senderLevel}
                              </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-200 mt-0.5 break-words">{m.text}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={guildEndRef} />
                </div>

                <form onSubmit={(e) => sendGuildMsg(e, false)} className="flex gap-2">
                  <input
                    value={guildText}
                    onChange={(e) => setGuildText(e.target.value)}
                    maxLength={380}
                    disabled={player.isMuted}
                    placeholder={
                      player.isMuted
                        ? 'You are muted by moderation'
                        : `Message ${player.guildName} guild channel...`
                    }
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={player.isMuted || !guildText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </form>
              </div>

              {/* Guild Roster Panel */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Users className="w-4 h-4 text-amber-500" />
                    Guild Roster
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {guildMembers.length} Active
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {guildMembers.map((member) => (
                    <div
                      key={member.uid}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarFrameBadge
                          name={member.displayName}
                          frameId={member.activeFrame}
                          skinTone={member.avatarConfig?.skinTone}
                          hairColor={member.avatarConfig?.hairColor}
                          outfitColor={member.avatarConfig?.outfitColor}
                          photoUrl={member.avatarConfig?.photoDataUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{member.displayName}</div>
                          <div className="text-[10px] text-slate-500 font-mono-num truncate">
                            {member.playerCode} · Lv.{member.level}
                          </div>
                        </div>
                      </div>
                      {myGuild?.leaderUid === member.uid && (
                        <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleCreateGuild}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <h3 className="text-base font-bold">Found a New Family / Guild</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  value={newGuildId}
                  onChange={(e) => setNewGuildId(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  maxLength={12}
                  placeholder="Guild ID (e.g. NOVA01)"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                />
                <input
                  value={newGuildName}
                  onChange={(e) => setNewGuildName(e.target.value)}
                  maxLength={32}
                  placeholder="Guild Name"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <input
                  value={newGuildMotto}
                  onChange={(e) => setNewGuildMotto(e.target.value)}
                  maxLength={100}
                  placeholder="Motto"
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <select
                  value={newGuildEmblem}
                  onChange={(e) => setNewGuildEmblem(e.target.value as Guild['emblem'])}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="crown">Crown</option>
                  <option value="flame">Flame</option>
                  <option value="shield">Shield</option>
                  <option value="star">Star</option>
                  <option value="dragon">Dragon</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-amber-500">{guildStatus}</span>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
                >
                  Create Guild
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {guilds.map((g) => (
              <div
                key={g.guildId}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                    {g.emblem === 'flame' ? <Flame className="w-5 h-5" /> : g.emblem === 'shield' ? <Shield className="w-5 h-5" /> : <Crown className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="font-semibold text-sm">{g.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      #{g.guildId} · Lv.{g.level} · {g.memberCount} Members · {g.activeness} Activeness
                    </div>
                  </div>
                </div>
                {player.guildId !== g.guildId && (
                  <button
                    type="button"
                    onClick={() => joinGuild(player, g.guildId, g.name)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-slate-950 transition-colors"
                  >
                    Join
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RELATIONSHIPS */}
      {tab === 'relations' && (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2 mb-2">
              <HeartHandshake className="w-5 h-5 text-pink-500" />
              <h3 className="text-base font-bold">Your Relationship Bond</h3>
            </div>
            {player.relationshipTag !== 'NONE' && player.relationshipPartnerName ? (
              <p className="text-sm">
                Paired with <strong>{player.relationshipPartnerName}</strong> · Tag{' '}
                <strong className="text-pink-500">{player.relationshipTag}</strong> ·{' '}
                <span className="tabular-nums">{player.relationshipPoints} Intimacy Points</span>
              </p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No active bond yet. Choose a Relationship Tag below and send an invite to any player.
              </p>
            )}
          </div>

          {relations.filter((r) => r.status === 'pending').length > 0 && (
            <div className="p-4 rounded-2xl border border-pink-500/30 bg-pink-500/5 space-y-2">
              <div className="text-xs font-semibold text-pink-500">Incoming Bond Requests</div>
              {relations
                .filter((r) => r.status === 'pending')
                .map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      <strong>{r.fromName}</strong> ({r.fromCode}) wants to be your <strong>{r.tag}</strong>
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          respondRelationshipInvite(
                            r.id,
                            true,
                            r.fromUid,
                            r.fromName,
                            player.uid,
                            player.displayName,
                            r.tag
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-pink-500 text-white text-xs font-semibold"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          respondRelationshipInvite(
                            r.id,
                            false,
                            r.fromUid,
                            r.fromName,
                            player.uid,
                            player.displayName,
                            r.tag
                          )
                        }
                        className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Select Tag:</span>
            {RELATIONSHIP_TAGS.map((rt) => (
              <button
                key={rt.id}
                type="button"
                onClick={() => setSelectedRelTag(rt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  selectedRelTag === rt.id
                    ? 'border-pink-500 bg-pink-500 text-white'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {rt.label}
              </button>
            ))}
            {relNotice && <span className="text-xs text-emerald-500 ml-auto">{relNotice}</span>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {otherPlayers.map((p) => (
              <div
                key={p.uid}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onInspectPlayer?.(p)}
                  className="flex items-center gap-3 text-left min-w-0"
                >
                  <AvatarFrameBadge
                    name={p.displayName}
                    frameId={p.activeFrame}
                    skinTone={p.avatarConfig?.skinTone}
                    hairColor={p.avatarConfig?.hairColor}
                    outfitColor={p.avatarConfig?.outfitColor}
                    photoUrl={p.avatarConfig?.photoDataUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{p.displayName}</div>
                    <div className="text-xs text-slate-500 font-mono-num truncate">
                      @{p.username} · {p.playerCode}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sendRelationshipInvite(player, p, selectedRelTag);
                    audioFx.tap();
                    setRelNotice(`Sent ${selectedRelTag} invite to ${p.displayName}!`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-500/15 text-pink-500 text-xs font-semibold hover:bg-pink-500 hover:text-white transition-colors shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  Invite {selectedRelTag}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ENEMIES & RIVALS SYSTEM */}
      {tab === 'enemies' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-rose-500/35 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <Swords className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Enemies &amp; Rivalries Arena
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Track Head-to-Head wins, send rivalry taunts, launch instant 1v1 game duels, block harassers, or declare peace truce.
                  </p>
                </div>
              </div>
              {enemyNotice && (
                <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-xs font-bold">
                  {enemyNotice}
                </span>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const target = otherPlayers.find((p) => p.uid === enemyTargetUid);
                if (!target) {
                  setEnemyNotice('Select a player first.');
                  return;
                }
                const res = await markPlayerAsEnemy({
                  challenger: player,
                  target,
                  reasonTag: enemyReason,
                  note: enemyNote,
                });
                if (res.ok) {
                  audioFx.tap();
                  setEnemyTargetUid('');
                  setEnemyNote('');
                  setEnemyNotice(`${target.displayName} added to your Enemies & Rivals list!`);
                } else {
                  setEnemyNotice(res.error || 'Could not declare enemy.');
                }
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800"
            >
              <select
                value={enemyTargetUid}
                onChange={(e) => setEnemyTargetUid(e.target.value)}
                className="md:col-span-4 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="">Select Player to Mark Rival...</option>
                {otherPlayers.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.displayName} ({p.playerCode}) · Lv.{p.level}
                  </option>
                ))}
              </select>

              <select
                value={enemyReason}
                onChange={(e) => setEnemyReason(e.target.value as RivalryReasonTag)}
                className="md:col-span-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                {RIVALRY_REASON_LABELS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>

              <input
                value={enemyNote}
                onChange={(e) => setEnemyNote(e.target.value)}
                maxLength={140}
                placeholder="Rivalry note or challenge message..."
                className="md:col-span-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
              />

              <button
                type="submit"
                className="md:col-span-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold"
              >
                Mark Enemy
              </button>
            </form>
          </div>

          {rivalries.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-center text-xs text-slate-500">
              No active enemies or rivalries yet. Challenge anyone to a 1v1 duel above or from any player's profile!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rivalries.map((r) => {
                const isChallenger = r.challengerUid === player.uid;
                const peerUid = isChallenger ? r.targetUid : r.challengerUid;
                const peerProfile = playerByUid.get(peerUid);
                const peerName = peerProfile?.displayName || (isChallenger ? r.targetName : r.challengerName);
                const peerCode = peerProfile?.playerCode || (isChallenger ? r.targetCode : r.challengerCode);
                const myWins = Number(r.winsMap?.[player.uid]) || 0;
                const peerWins = Number(r.winsMap?.[peerUid]) || 0;
                const isBlocked = Boolean(r.blockedByUids?.includes(player.uid));
                const isTruce = r.status === 'truce';
                const duelGame = duelGameByRivalry[r.id] || 'LUDO';
                const busy = enemyBusyId === r.id;

                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl border p-4 space-y-3 shadow-sm ${
                      isTruce
                        ? 'border-emerald-500/35 bg-emerald-500/5'
                        : 'border-rose-500/35 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => peerProfile && onInspectPlayer?.(peerProfile)}
                        className="flex items-center gap-3 min-w-0 text-left"
                      >
                        <AvatarFrameBadge
                          name={peerName}
                          frameId={peerProfile?.activeFrame}
                          skinTone={peerProfile?.avatarConfig?.skinTone}
                          hairColor={peerProfile?.avatarConfig?.hairColor}
                          outfitColor={peerProfile?.avatarConfig?.outfitColor}
                          photoUrl={peerProfile?.avatarConfig?.photoDataUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {peerName}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                                isTruce
                                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {isTruce ? 'TRUCE' : r.reasonTag.replace('_', ' ')}
                            </span>
                            {isBlocked && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold">
                                BLOCKED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono-num text-slate-500 truncate">
                            {peerCode}
                            {r.note ? ` · ${r.note}` : ''}
                          </div>
                        </div>
                      </button>

                      {/* Head-to-Head Scoreboard */}
                      <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center shrink-0">
                        <div className="text-[9px] uppercase font-bold text-slate-400">H2H Wins</div>
                        <div className="text-xs font-black font-mono-num">
                          <span className="text-emerald-500">{myWins}</span>
                          <span className="text-slate-400 mx-1">vs</span>
                          <span className="text-rose-500">{peerWins}</span>
                        </div>
                      </div>
                    </div>

                    {r.tauntText && (
                      <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 rgs-wrap-safe">
                        <strong>Latest Taunt:</strong> {r.tauntText}
                      </div>
                    )}

                    {/* Pending Live Duel Join Button */}
                    {r.duelMatchId && onJoinMatch && (
                      <button
                        type="button"
                        onClick={() => onJoinMatch(r.duelMatchId)}
                        className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow"
                      >
                        <Swords className="w-4 h-4" />
                        <span>Join Active 1v1 Duel ({r.duelGameType} · #{r.duelMatchId})</span>
                      </button>
                    )}

                    {/* Send Taunt Input */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const text = (tauntDrafts[r.id] || '').trim();
                        if (!text) return;
                        setEnemyBusyId(r.id);
                        try {
                          await sendRivalryTaunt(r.id, `${player.displayName}: ${text}`);
                          setTauntDrafts((prev) => ({ ...prev, [r.id]: '' }));
                          audioFx.tap();
                        } finally {
                          setEnemyBusyId(null);
                        }
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={tauntDrafts[r.id] || ''}
                        onChange={(e) =>
                          setTauntDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        maxLength={100}
                        placeholder="Drop a rivalry taunt..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy || !(tauntDrafts[r.id] || '').trim()}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                      >
                        Taunt
                      </button>
                    </form>

                    {/* 1v1 Duel Launcher + Block + Truce + Delete */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <select
                        value={duelGame}
                        onChange={(e) =>
                          setDuelGameByRivalry((prev) => ({
                            ...prev,
                            [r.id]: e.target.value as Exclude<PartyGameType, 'NONE'>,
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                      >
                        {DUEL_GAME_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {PARTY_GAME_LABELS[g]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setEnemyBusyId(r.id);
                          try {
                            const matchId = await challengeEnemyToDuel({
                              rivalry: r,
                              challenger: player,
                              gameType: duelGame,
                            });
                            audioFx.victory();
                            setEnemyNotice(`1v1 ${PARTY_GAME_LABELS[duelGame]} Duel created (${matchId})!`);
                            onJoinMatch?.(matchId);
                          } finally {
                            setEnemyBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold disabled:opacity-50"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>Challenge 1v1</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setEnemyBusyId(r.id);
                          try {
                            await toggleBlockEnemy(r.id, player.uid, !isBlocked);
                            audioFx.tap();
                          } finally {
                            setEnemyBusyId(null);
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                          isBlocked
                            ? 'bg-slate-800 text-white border-slate-700'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Ban className="w-3 h-3" />
                        <span>{isBlocked ? 'Unblock' : 'Block'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setEnemyBusyId(r.id);
                          try {
                            await declarePeaceTruce(r.id, !isTruce);
                            audioFx.tap();
                          } finally {
                            setEnemyBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold"
                      >
                        <Handshake className="w-3 h-3" />
                        <span>{isTruce ? 'Reignite' : 'Truce'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => removeRivalry(r.id)}
                        className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        title="Remove rivalry record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
