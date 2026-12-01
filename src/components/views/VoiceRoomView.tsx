import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Coins,
  Disc3,
  Gamepad2,
  Gift,
  Heart,
  Info,
  ListMusic,
  Mic,
  MicOff,
  Music,
  Palette,
  Paperclip,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Send,
  Share2,
  SkipBack,
  SkipForward,
  Sliders,
  Smile,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
  VolumeX,
  Radio,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  AvatarEmotionType,
  AvatarEmote3DType,
  AvatarPoseState,
  CURATED_PARTY_PLAYLIST,
  DEFAULT_AVATAR_POSE,
  EMOTE_CATALOG,
  EmoteType,
  FULL_GIFT_CATALOG,
  GiftItem,
  isSafeHttpUrl,
  PairActionType,
  PairStageAction,
  PartyGameType,
  PartyRoom,
  PlayerProfile,
  PlaylistTrack,
  RivalryRecord,
  ROOM_THEME_CATALOG,
  RoomGuestbookEntry,
  RoomMessage,
  RoomSeat,
  RoomThemeType,
} from '../../types/ioisplay';
import { awardGameProgress } from '../../firebase/playerService';
import {
  getChatBubbleStyleClass,
  getShopItemName,
  sendCatalogGift,
} from '../../firebase/giftAndBffService';
import {
  challengeEnemyToDuel,
  makeRivalryId,
  markPlayerAsEnemy,
  subscribeRivalries,
} from '../../firebase/rivalryService';
import { voiceRtcMesh, VoicePeerStatus } from '../../services/voiceRtcService';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { RoomStage3D } from '../RoomStage3D';
import { DrawGuessGame } from '../games/DrawGuessGame';
import { LudoPartyGame } from '../games/LudoPartyGame';
import { WhoSpyGame } from '../games/WhoSpyGame';
import { Spatial3DArena } from '../games/Spatial3DArena';
import { audioFx } from '../../utils/audioFx';
import { micAudioMonitor } from '../../utils/micAudioMonitor';
import { RoomInfoModal } from '../RoomInfoModal';

interface VoiceRoomViewProps {
  roomId: string;
  player: PlayerProfile;
  allPlayers?: PlayerProfile[];
  onInspectPlayer?: (target: PlayerProfile, initialTab?: 'gift_wall' | 'bff') => void;
  onLeave: () => void;
  onJoinMatch?: (matchId: string) => void;
}

function cleanPipeText(val: string, maxLen = 40): string {
  return val.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

const EMOTION_OPTIONS: { id: AvatarEmotionType; label: string; emoji: string }[] = [
  { id: 'happy', label: 'Happy', emoji: '😊' },
  { id: 'love', label: 'Love', emoji: '😍' },
  { id: 'wink', label: 'Wink', emoji: '😉' },
  { id: 'cool', label: 'Cool', emoji: '😎' },
  { id: 'shy', label: 'Shy', emoji: '😳' },
  { id: 'shocked', label: 'Shocked', emoji: '😲' },
  { id: 'angry', label: 'Angry', emoji: '😠' },
];

const EMOTE_3D_PRESETS: { id: AvatarEmote3DType; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'wave', label: 'Wave' },
  { id: 'dance', label: 'Dance' },
  { id: 'jump', label: 'Jump' },
  { id: 'sit', label: 'Chill Sit' },
  { id: 'victory', label: 'Victory' },
  { id: 'power', label: 'Power Up' },
];

const PAIR_ACTION_META: {
  id: PairActionType;
  label: string;
  emoji: string;
  btnClass: string;
  verb: string;
}[] = [
  {
    id: 'kiss',
    label: 'Real Kiss',
    emoji: '💋',
    btnClass: 'from-rose-500 to-pink-600 text-white',
    verb: 'gave a Real 3D Kiss to',
  },
  {
    id: 'hug',
    label: 'Warm Hug',
    emoji: '🤗',
    btnClass: 'from-amber-400 to-orange-500 text-slate-950',
    verb: 'shared a Warm 3D Hug with',
  },
  {
    id: 'fight',
    label: 'Fight (Ladai)',
    emoji: '🥊',
    btnClass: 'from-red-600 to-orange-600 text-white',
    verb: 'started a Playful 3D Spar/Fight with',
  },
  {
    id: 'dance',
    label: 'Couple Dance',
    emoji: '💃',
    btnClass: 'from-violet-500 to-fuchsia-600 text-white',
    verb: 'danced in 4D sync with',
  },
  {
    id: 'highfive',
    label: 'High Five',
    emoji: '🙌',
    btnClass: 'from-cyan-500 to-sky-600 text-white',
    verb: 'slapped a High Five with',
  },
  {
    id: 'propose',
    label: 'Ring Propose',
    emoji: '💍',
    btnClass: 'from-pink-500 to-amber-500 text-white',
    verb: 'knelt & proposed on stage to',
  },
];

export const VoiceRoomView: React.FC<VoiceRoomViewProps> = ({
  roomId,
  player,
  allPlayers = [],
  onInspectPlayer,
  onLeave,
  onJoinMatch,
}) => {
  const [room, setRoom] = useState<PartyRoom | null>(null);
  const [seats, setSeats] = useState<RoomSeat[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [guestbook, setGuestbook] = useState<RoomGuestbookEntry[]>([]);
  const [guestbookInput, setGuestbookInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [speakingLevel, setSpeakingLevel] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [rtcPeers, setRtcPeers] = useState<VoicePeerStatus[]>([]);
  const [rivalries, setRivalries] = useState<RivalryRecord[]>([]);

  // Panels
  const [showGifts, setShowGifts] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showEmoteMenu, setShowEmoteMenu] = useState(false);
  const [showPlaylistDeck, setShowPlaylistDeck] = useState(false);
  const [showBodyStudio, setShowBodyStudio] = useState(true);
  const [showRoomInfo, setShowRoomInfo] = useState(false);

  // Gifts & Combo Cashback
  const [selectedGiftTarget, setSelectedGiftTarget] = useState<{ uid: string; name: string }>({
    uid: '',
    name: 'Host',
  });
  const [giftQty, setGiftQty] = useState<number>(1);
  const [showAllCatalogGifts, setShowAllCatalogGifts] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [giftBanner, setGiftBanner] = useState<string | null>(null);
  const [cashbackToast, setCashbackToast] = useState<string | null>(null);
  const lastRoomGiftAtRef = useRef<number>(0);

  // Games & Timers
  const [activeGame, setActiveGame] = useState<PartyGameType>('NONE');
  const [statusError, setStatusError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 3D/4D Body Rig & 2-Player Interaction State
  const [localPose, setLocalPose] = useState<AvatarPoseState>({ ...DEFAULT_AVATAR_POSE });
  const [partnerUid, setPartnerUid] = useState<string>('');
  const [pairAction, setPairAction] = useState<PairStageAction | null>(null);
  const seenPairIdsRef = useRef<Set<string>>(new Set());

  // DJ Song Playlist State (Curated Synth + Online URLs + Local Upload)
  const [playlist, setPlaylist] = useState<PlaylistTrack[]>(CURATED_PARTY_PLAYLIST);
  const [currentTrackIdx, setCurrentTrackIdx] = useState(0);
  const [isPlayingTrack, setIsPlayingTrack] = useState(false);
  const [loopTrack, setLoopTrack] = useState(true);
  const [trackVolume, setTrackVolume] = useState(0.55);
  const [newSongTitle, setNewSongTitle] = useState('');
  const [newSongArtist, setNewSongArtist] = useState('');
  const [newSongUrl, setNewSongUrl] = useState('');
  const [playlistError, setPlaylistError] = useState('');
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const uploadAudioInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedBlobUrlsRef = useRef<string[]>([]);
  const lastAppliedDjKeyRef = useRef<string>('');

  useEffect(() => {
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', roomId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PartyRoom;
          setRoom(data);
          setActiveGame(data.activeGame || 'NONE');
          setSelectedGiftTarget((prev) =>
            prev.uid ? prev : { uid: data.hostUid, name: data.hostName }
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomId}`)
    );

    const unsubSeats = onSnapshot(
      query(collection(db, 'rooms', roomId, 'seats'), where('seatIndex', '>=', 0)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as RoomSeat)
          .sort((a, b) => a.seatIndex - b.seatIndex);
        setSeats(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/seats`)
    );

    const unsubMsgs = onSnapshot(
      query(
        collection(db, 'rooms', roomId, 'messages'),
        where('type', 'in', ['chat', 'gift', 'system', 'file']),
        limit(60)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return ta - tb;
          });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/messages`)
    );

    const unsubGuestbook = onSnapshot(
      query(
        collection(db, 'rooms', roomId, 'guestbook'),
        where('createdAt', '>=', new Date('2000-01-01T00:00:00.000Z')),
        limit(30)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoomGuestbookEntry, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });
        setGuestbook(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/guestbook`)
    );

    return () => {
      unsubRoom();
      unsubSeats();
      unsubMsgs();
      unsubGuestbook();
    };
  }, [roomId]);

  useEffect(() => {
    const unsubMic = micAudioMonitor.subscribe((state) => {
      setMicActive(state.isLive);
      setSpeakingLevel(state.isSpeaking);
    });
    const unsubRtc = voiceRtcMesh.subscribe(setRtcPeers);
    const unsubRivals = subscribeRivalries(player.uid, setRivalries);
    voiceRtcMesh.startSession(roomId, player.uid, micAudioMonitor.getStream());

    return () => {
      unsubMic();
      unsubRtc();
      unsubRivals();
      voiceRtcMesh.stopSession();
      micAudioMonitor.stop();
    };
  }, [roomId, player.uid]);

  useEffect(() => {
    const seatedUids = seats.map((s) => s.occupantUid).filter(Boolean);
    voiceRtcMesh.syncSeatedPeers(seatedUids);
  }, [seats]);

  // Apply synced remote DJ track / play state when updated by another occupant
  useEffect(() => {
    if (!room) return;
    const key = `${room.djTrackTitle || ''}|${room.djTrackUrl || ''}|${Boolean(room.djIsPlaying)}|${room.djUpdatedBy || ''}`;
    if (!room.djTrackTitle || key === lastAppliedDjKeyRef.current) return;
    lastAppliedDjKeyRef.current = key;
    if (room.djUpdatedBy === player.displayName) return;

    const matchIdx = playlist.findIndex(
      (t) =>
        (room.djTrackUrl && t.url === room.djTrackUrl) ||
        t.title === room.djTrackTitle
    );
    if (matchIdx >= 0) {
      setCurrentTrackIdx(matchIdx);
    } else if (room.djTrackUrl && isSafeHttpUrl(room.djTrackUrl)) {
      const nextTrack: PlaylistTrack = {
        id: `remote_${Date.now()}`,
        title: room.djTrackTitle.slice(0, 60),
        artist: room.djUpdatedBy || 'Room DJ',
        url: room.djTrackUrl,
        source: 'url',
      };
      setPlaylist((prev) => [...prev, nextTrack]);
      setCurrentTrackIdx(playlist.length);
    }
    setIsPlayingTrack(Boolean(room.djIsPlaying));
  }, [room, player.displayName, playlist]);

  // Revoke any local object URLs on unmount
  useEffect(() => {
    return () => {
      uploadedBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Sync live [PAIR_ACTION|...] messages from room stream into 3D/4D center stage
  useEffect(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.type === 'system' && m.text.startsWith('[PAIR_ACTION|')) {
        const parts = m.text.slice(1, -1).split('|');
        if (parts.length >= 7) {
          const actionType = parts[1] as PairActionType;
          const actorAUid = parts[2];
          const actorAName = parts[3];
          const actorBUid = parts[4];
          const actorBName = parts[5];
          const ts = Number(parts[6]) || 0;
          if (!seenPairIdsRef.current.has(m.id) && Date.now() - ts < 14000) {
            seenPairIdsRef.current.add(m.id);
            setPairAction({
              id: m.id,
              type: actionType,
              actorAUid,
              actorAName,
              actorBUid,
              actorBName,
              timestampMs: ts,
            });
          }
        }
        break;
      }
    }
  }, [messages]);

  // Clear active 2P stage animation after 5.2s
  useEffect(() => {
    if (!pairAction) return;
    const t = window.setTimeout(() => setPairAction(null), 5200);
    return () => window.clearTimeout(t);
  }, [pairAction]);

  // Tick every 500ms while any seat has an active recent emote
  useEffect(() => {
    const hasRecentEmote = seats.some(
      (s) => s.activeEmote && s.emoteTs && Date.now() - s.emoteTs < 5500
    );
    if (!hasRecentEmote) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [seats]);

  const currentTrack = playlist[currentTrackIdx] || playlist[0];

  // Live Audio / WebAudio DJ Beat Engine
  useEffect(() => {
    const audioEl = audioElemRef.current;
    if (!isPlayingTrack || !currentTrack) {
      if (audioEl) audioEl.pause();
      return;
    }

    if (currentTrack.source === 'synth') {
      if (audioEl) audioEl.pause();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = Math.max(0.05, trackVolume * 0.35);
      master.connect(ctx.destination);

      const bpm = currentTrack.bpm || 116;
      const stepMs = (60 / bpm / 2) * 1000;
      const bassNotes = [110, 110, 146.83, 130.81, 110, 164.81, 146.83, 196];
      let step = 0;

      const timer = window.setInterval(() => {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        // Kick on even beats
        if (step % 2 === 0) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(135, now);
          osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          gain.gain.setValueAtTime(0.65, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain);
          gain.connect(master);
          osc.start(now);
          osc.stop(now + 0.19);
        }
        // Synth groove note
        const melody = ctx.createOscillator();
        const mGain = ctx.createGain();
        melody.type = step % 4 === 0 ? 'triangle' : 'sawtooth';
        melody.frequency.setValueAtTime(bassNotes[step % bassNotes.length] * (step % 4 === 2 ? 2 : 1), now);
        mGain.gain.setValueAtTime(0.18, now);
        mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        melody.connect(mGain);
        mGain.connect(master);
        melody.start(now);
        melody.stop(now + 0.17);

        step++;
      }, stepMs);

      return () => {
        window.clearInterval(timer);
        ctx.close().catch(() => {});
      };
    }

    if (audioEl && currentTrack.url) {
      audioEl.volume = trackVolume;
      audioEl.loop = loopTrack;
      audioEl.play().catch(() => {
        setPlaylistError('Playback blocked or stream unreachable — try a Synth beat or upload MP3.');
        setIsPlayingTrack(false);
      });
    }
    return undefined;
  }, [isPlayingTrack, currentTrack, trackVolume, loopTrack]);

  const mySeat = seats.find((s) => s.occupantUid === player.uid);
  const currentTheme: RoomThemeType = room?.roomTheme || 'lounge';

  const otherSeatedPlayers = useMemo(() => {
    return seats
      .filter((s) => s.occupantUid && s.occupantUid !== player.uid)
      .map((s) => ({
        uid: s.occupantUid,
        name: s.occupantName,
      }));
  }, [seats, player.uid]);

  const partnerCandidates = useMemo(() => {
    if (otherSeatedPlayers.length > 0) return otherSeatedPlayers;
    return allPlayers
      .filter((p) => p.uid !== player.uid)
      .slice(0, 12)
      .map((p) => ({ uid: p.uid, name: p.displayName }));
  }, [otherSeatedPlayers, allPlayers, player.uid]);

  const resolvedPartner = useMemo(() => {
    const picked = partnerCandidates.find((c) => c.uid === partnerUid);
    if (picked) return picked;
    if (partnerCandidates.length > 0) return partnerCandidates[0];
    return { uid: player.uid, name: 'AI Partner' };
  }, [partnerCandidates, partnerUid, player.uid]);

  const activeEnemyUids = useMemo(() => {
    return rivalries
      .filter((r) => r.status === 'active')
      .map((r) => (r.challengerUid === player.uid ? r.targetUid : r.challengerUid));
  }, [rivalries, player.uid]);

  const poseMap = useMemo<Record<string, AvatarPoseState>>(() => {
    const map: Record<string, AvatarPoseState> = {};
    for (const s of seats) {
      if (s.occupantUid && s.poseState) {
        map[s.occupantUid] = s.poseState;
      }
    }
    map[player.uid] = localPose;
    return map;
  }, [seats, player.uid, localPose]);

  // Debounced sync of local 3D/4D virtual body pose to seated Firestore document
  useEffect(() => {
    if (!mySeat || mySeat.occupantUid !== player.uid) return;
    const timer = window.setTimeout(() => {
      updateDoc(doc(db, 'rooms', roomId, 'seats', String(mySeat.seatIndex)), {
        poseState: localPose,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [localPose, mySeat, player.uid, roomId]);

  const broadcastRoomDjState = (track: PlaylistTrack | undefined, playing: boolean) => {
    const title = (track?.title || '').slice(0, 60);
    const url = track?.source === 'url' ? (track.url || '').slice(0, 220) : '';
    lastAppliedDjKeyRef.current = `${title}|${url}|${playing}|${player.displayName}`;
    updateDoc(doc(db, 'rooms', roomId), {
      djTrackTitle: title,
      djTrackUrl: url,
      djIsPlaying: playing,
      djUpdatedBy: player.displayName.slice(0, 40),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  };

  const toggleSeat = async (seat: RoomSeat) => {
    setStatusError('');
    try {
      if (seat.occupantUid === player.uid) {
        await updateDoc(doc(db, 'rooms', roomId, 'seats', String(seat.seatIndex)), {
          occupantUid: '',
          occupantName: '',
          occupantCode: '',
          occupantFrame: '',
          isMicOn: false,
          isSpeaking: false,
          activeEmote: '',
          emoteTs: 0,
          poseState: { ...DEFAULT_AVATAR_POSE },
          updatedAt: serverTimestamp(),
        });
        micAudioMonitor.stop();
        return;
      }
      if (seat.occupantUid !== '') {
        setSelectedGiftTarget({ uid: seat.occupantUid, name: seat.occupantName });
        setPartnerUid(seat.occupantUid);
        return;
      }
      if (mySeat) {
        await updateDoc(doc(db, 'rooms', roomId, 'seats', String(mySeat.seatIndex)), {
          occupantUid: '',
          occupantName: '',
          occupantCode: '',
          occupantFrame: '',
          isMicOn: false,
          isSpeaking: false,
          activeEmote: '',
          emoteTs: 0,
          updatedAt: serverTimestamp(),
        });
      }
      audioFx.tap();
      await updateDoc(doc(db, 'rooms', roomId, 'seats', String(seat.seatIndex)), {
        occupantUid: player.uid,
        occupantName: player.displayName,
        occupantCode: player.playerCode,
        occupantFrame: player.activeFrame,
        occupantAvatar: player.avatarConfig,
        isMicOn: micActive,
        isSpeaking: speakingLevel,
        activeEmote: '',
        emoteTs: 0,
        poseState: localPose,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}/seats/${seat.seatIndex}`);
    }
  };

  const toggleMic = async () => {
    if (player.isMuted) {
      setStatusError('Your account is currently muted by moderation.');
      return;
    }
    const nextMic = !micActive;
    if (nextMic) {
      await micAudioMonitor.start();
      voiceRtcMesh.attachLocalStream(micAudioMonitor.getStream());
    } else {
      micAudioMonitor.stop();
    }

    if (mySeat) {
      try {
        await updateDoc(doc(db, 'rooms', roomId, 'seats', String(mySeat.seatIndex)), {
          isMicOn: nextMic,
          isSpeaking: nextMic,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}/seats/${mySeat.seatIndex}`);
      }
    }
  };

  const triggerEmote = async (emote: EmoteType) => {
    setStatusError('');
    let targetSeat = mySeat;
    if (!targetSeat) {
      const openSeat = seats.find((s) => !s.occupantUid);
      if (!openSeat) {
        setStatusError('All 8 seats are occupied — tap a seat to interact or wait for an open spot.');
        return;
      }
      targetSeat = openSeat;
    }

    const emoteTs = Date.now();
    setNowMs(emoteTs);
    try {
      await updateDoc(doc(db, 'rooms', roomId, 'seats', String(targetSeat.seatIndex)), {
        occupantUid: player.uid,
        occupantName: player.displayName,
        occupantCode: player.playerCode,
        occupantFrame: player.activeFrame,
        occupantAvatar: player.avatarConfig,
        isMicOn: micActive,
        isSpeaking: speakingLevel,
        activeEmote: emote,
        emoteTs,
        updatedAt: serverTimestamp(),
      });
      audioFx.tap();
      setShowEmoteMenu(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}/seats/${targetSeat.seatIndex}`);
    }
  };

  const triggerPairStageAction = async (type: PairActionType) => {
    if (player.isMuted) {
      setStatusError('You are muted and cannot trigger public stage actions.');
      return;
    }
    const ts = Date.now();
    const actorA = cleanPipeText(player.displayName, 30) || 'Player';
    const actorB = cleanPipeText(resolvedPartner.name, 30) || 'Partner';
    const actionObj: PairStageAction = {
      id: `local_${ts}`,
      type,
      actorAUid: player.uid,
      actorAName: actorA,
      actorBUid: resolvedPartner.uid,
      actorBName: actorB,
      timestampMs: ts,
    };
    setPairAction(actionObj);
    audioFx.gift();

    const meta = PAIR_ACTION_META.find((m) => m.id === type);
    setGiftBanner(`${meta?.emoji || '✨'} ${actorA} ${meta?.verb || 'interacted with'} ${actorB} on 3D/4D Stage!`);
    window.setTimeout(() => setGiftBanner(null), 3500);

    try {
      const encoded = `[PAIR_ACTION|${type}|${player.uid}|${actorA}|${resolvedPartner.uid}|${actorB}|${ts}]`;
      await addDoc(collection(db, 'rooms', roomId, 'messages'), {
        senderUid: player.uid,
        senderName: player.displayName,
        senderCode: player.playerCode,
        senderFrame: player.activeFrame,
        text: encoded.slice(0, 480),
        type: 'system',
        giftId: '',
        fileName: '',
        fileDataUrl: '',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages`);
    }
  };

  const changeRoomTheme = async (theme: RoomThemeType) => {
    setStatusError('');
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        roomTheme: theme,
        updatedAt: serverTimestamp(),
      });
      audioFx.tap();
      setShowThemePicker(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const submitGuestbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (player.isMuted) {
      setStatusError('You are muted and cannot sign room guestbooks.');
      return;
    }
    const text = guestbookInput.trim().slice(0, 160);
    if (!text) return;
    setGuestbookInput('');
    try {
      await addDoc(collection(db, 'rooms', roomId, 'guestbook'), {
        authorUid: player.uid,
        authorName: player.displayName,
        authorCode: player.playerCode,
        authorFrame: player.activeFrame,
        message: text,
        createdAt: serverTimestamp(),
      });
      audioFx.coin();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/guestbook`);
    }
  };

  const deleteGuestbookEntry = async (entryId: string) => {
    try {
      await deleteDoc(doc(db, 'rooms', roomId, 'guestbook', entryId));
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${roomId}/guestbook/${entryId}`);
    }
  };

  const sendRoomChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (player.isMuted) {
      setStatusError('You are muted and cannot send chat messages.');
      return;
    }
    const text = chatInput.trim();
    if (!text) return;
    setChatInput('');
    try {
      await addDoc(collection(db, 'rooms', roomId, 'messages'), {
        senderUid: player.uid,
        senderName: player.displayName,
        senderCode: player.playerCode,
        senderFrame: player.activeFrame,
        text: text.slice(0, 500),
        type: 'chat',
        giftId: '',
        fileName: '',
        fileDataUrl: '',
        createdAt: serverTimestamp(),
      });
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages`);
    }
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || player.isMuted) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result.slice(0, 11800) : '';
      try {
        await addDoc(collection(db, 'rooms', roomId, 'messages'), {
          senderUid: player.uid,
          senderName: player.displayName,
          senderCode: player.playerCode,
          senderFrame: player.activeFrame,
          text: `Shared file: ${file.name}`,
          type: 'file',
          giftId: '',
          fileName: file.name.slice(0, 80),
          fileDataUrl: dataUrl,
          createdAt: serverTimestamp(),
        });
        audioFx.tap();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendRoomCatalogGift = async (gift: GiftItem | (typeof FULL_GIFT_CATALOG)[number]) => {
    if (sendingGift) return;
    setStatusError('');
    setSendingGift(true);
    const targetUid = selectedGiftTarget.uid || room?.hostUid || player.uid;
    const targetPlayerObj: PlayerProfile =
      allPlayers.find((p) => p.uid === targetUid) ||
      ({
        ...player,
        uid: targetUid,
        displayName: selectedGiftTarget.name || room?.hostName || 'Host',
      } as PlayerProfile);

    const catalogItem =
      FULL_GIFT_CATALOG.find((g) => g.id === gift.id) || {
        id: gift.id,
        name: gift.name,
        costCoins: gift.costCoins,
        charmGain: gift.charmGain,
        emoji: '🎁',
        accent: gift.accent,
        category: 'classic' as const,
      };

    const now = Date.now();
    const isComboStreak = now - lastRoomGiftAtRef.current < 6500;
    try {
      const res = await sendCatalogGift({
        sender: player,
        recipient: targetPlayerObj,
        gift: catalogItem,
        quantity: giftQty,
        isPrivate: false,
        roomId,
        isComboStreak,
      });

      if (!res.ok) {
        audioFx.error();
        setStatusError(res.error || 'Gift failed');
        return;
      }

      lastRoomGiftAtRef.current = now;
      audioFx.gift();
      setGiftBanner(
        `${player.displayName} sent ${giftQty}x ${catalogItem.name} (+${res.charmDelta} Charm) to ${targetPlayerObj.displayName}!`
      );
      window.setTimeout(() => setGiftBanner(null), 3500);

      if (res.comboCashback && res.comboCashback > 0) {
        setCashbackToast(
          res.comboMessage ||
            `🎁 Combo Cashback! +${res.comboCashback.toLocaleString()} Coins returned!`
        );
        window.setTimeout(() => setCashbackToast(null), 4500);
      }
    } finally {
      setSendingGift(false);
    }
  };

  const handleAddOnlineSong = (e: React.FormEvent) => {
    e.preventDefault();
    setPlaylistError('');
    const title = newSongTitle.trim();
    const url = newSongUrl.trim();
    if (!title) {
      setPlaylistError('Please enter a song title.');
      return;
    }
    if (!isSafeHttpUrl(url)) {
      setPlaylistError('Please enter a valid http:// or https:// audio stream URL.');
      return;
    }
    const track: PlaylistTrack = {
      id: `url_${Date.now()}`,
      title: title.slice(0, 60),
      artist: (newSongArtist.trim() || player.displayName).slice(0, 40),
      url,
      source: 'url',
      bpm: 120,
    };
    setPlaylist((prev) => [...prev, track]);
    setCurrentTrackIdx(playlist.length);
    setIsPlayingTrack(true);
    broadcastRoomDjState(track, true);
    setNewSongTitle('');
    setNewSongArtist('');
    setNewSongUrl('');
    audioFx.coin();
  };

  const handleUploadLocalSong = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPlaylistError('');
    const objectUrl = URL.createObjectURL(file);
    uploadedBlobUrlsRef.current.push(objectUrl);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Uploaded Track';
    const track: PlaylistTrack = {
      id: `upload_${Date.now()}`,
      title: cleanName,
      artist: `${player.displayName} (Upload)`,
      url: objectUrl,
      source: 'upload',
      bpm: 120,
    };
    setPlaylist((prev) => [...prev, track]);
    setCurrentTrackIdx(playlist.length);
    setIsPlayingTrack(true);
    audioFx.coin();
    e.target.value = '';
  };

  const handleShareCurrentTrackToChat = async () => {
    if (!currentTrack || player.isMuted) return;
    const tTitle = cleanPipeText(currentTrack.title, 60);
    const tArtist = cleanPipeText(currentTrack.artist, 40);
    const tUrl = currentTrack.source === 'upload' ? '' : cleanPipeText(currentTrack.url, 220);
    try {
      await addDoc(collection(db, 'rooms', roomId, 'messages'), {
        senderUid: player.uid,
        senderName: player.displayName,
        senderCode: player.playerCode,
        senderFrame: player.activeFrame,
        text: `[PLAYLIST_SHARE|${tTitle}|${tArtist}|${tUrl}]`,
        type: 'system',
        giftId: '',
        fileName: '',
        fileDataUrl: '',
        createdAt: serverTimestamp(),
      });
      audioFx.tap();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages`);
    }
  };

  const switchRoomGame = async (game: PartyGameType) => {
    setActiveGame(game);
    try {
      await updateDoc(doc(db, 'rooms', roomId), {
        activeGame: game,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
    }
  };

  const handleGameComplete = async (coins: number, exp: number, activeness: number, won: boolean) => {
    await awardGameProgress(player, coins, exp, activeness, won, activeGame);
  };

  const activeThemeMeta =
    ROOM_THEME_CATALOG.find((t) => t.id === currentTheme) || ROOM_THEME_CATALOG[0];
  const visibleCatalogGifts = showAllCatalogGifts
    ? FULL_GIFT_CATALOG
    : FULL_GIFT_CATALOG.slice(0, 15);

  return (
    <div className="space-y-4">
      <audio
        ref={audioElemRef}
        src={currentTrack?.source !== 'synth' ? currentTrack?.url : undefined}
        onEnded={() => {
          if (!loopTrack) {
            setCurrentTrackIdx((i) => (i + 1) % playlist.length);
          }
        }}
        className="hidden"
      />

      {/* WePlay-Style Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeave}
            className="rgs-btn-3d p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Back to lobby"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num text-amber-500 font-bold">Room #{roomId}</span>
              <span>·</span>
              <span>{room?.topic || 'Party'}</span>
              <span>·</span>
              <span style={{ color: activeThemeMeta.accent }} className="font-semibold">
                {activeThemeMeta.label}
              </span>
              <span>·</span>
              <span className="tabular-nums font-semibold">{room?.charmTotal || 0} Charm</span>
            </div>
            <h2 className="text-lg font-extrabold truncate">{room?.title || `Room ${roomId}`}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setShowRoomInfo(true);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              (player.watchedRoomIds || []).includes(roomId)
                ? 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-500'
                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            {(player.watchedRoomIds || []).includes(roomId) ? (
              <Bell className="w-4 h-4" />
            ) : (
              <Info className="w-4 h-4" />
            )}
            <span>{(player.watchedRoomIds || []).includes(roomId) ? 'Notify On' : 'Room Info'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setShowPlaylistDeck((v) => !v);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              showPlaylistDeck || isPlayingTrack
                ? 'rgs-btn-3d-active bg-indigo-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>{isPlayingTrack ? 'DJ Playing' : 'Playlist'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              setShowBodyStudio((v) => !v);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              showBodyStudio
                ? 'rgs-btn-3d-active bg-fuchsia-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>4D Body &amp; 2P</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowThemePicker((v) => !v);
              setShowEmoteMenu(false);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              showThemePicker
                ? 'rgs-btn-3d-active bg-cyan-500 text-slate-950'
                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Theme</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmoteMenu((v) => !v);
              setShowThemePicker(false);
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              showEmoteMenu
                ? 'rgs-btn-3d-active bg-purple-600 text-white'
                : 'border border-purple-500/40 bg-purple-500/10 text-purple-500'
            }`}
          >
            <Smile className="w-4 h-4" />
            <span>Emotes</span>
          </button>

          <button
            type="button"
            onClick={toggleMic}
            className={`rgs-btn-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold ${
              micActive
                ? 'rgs-btn-3d-active bg-emerald-500 text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span>{micActive ? (speakingLevel ? 'Mic Live' : 'Mic On') : 'Mic Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !deafened;
              setDeafened(next);
              voiceRtcMesh.setDeafened(next);
              audioFx.tap();
            }}
            className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
              deafened
                ? 'rgs-btn-3d-active bg-rose-500 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
            title="Mute or unmute incoming voice room audio"
          >
            {deafened ? <VolumeX className="w-4 h-4" /> : <Radio className="w-4 h-4 text-emerald-500" />}
            <span>{deafened ? 'Deafened' : `Voice (${rtcPeers.length})`}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGifts((v) => !v)}
            className={`rgs-btn-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold ${
              showGifts
                ? 'rgs-btn-3d-active bg-amber-500 text-slate-950'
                : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
            }`}
          >
            <Gift className="w-4 h-4" />
            <span>Gifts</span>
          </button>
        </div>
      </div>

      {/* DJ Song Playlist & Upload / Online Stream Deck */}
      {showPlaylistDeck && (
        <div className="p-4 rounded-2xl border border-indigo-500/35 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white flex items-center justify-center shadow">
                <Disc3 className={`w-6 h-6 ${isPlayingTrack ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <div className="text-xs font-extrabold text-indigo-500">
                  Room DJ Deck · Online &amp; Uploaded Playlist
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {currentTrack?.title || 'Select Track'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {currentTrack?.artist} · {currentTrack?.source.toUpperCase()}
                </div>
              </div>
            </div>

            {/* Animated 5-Bar Equalizer */}
            <div className="flex items-end gap-1 h-7 px-3">
              {[0.5, 0.9, 0.6, 1, 0.7].map((delay, i) => (
                <span
                  key={i}
                  className={`w-1.5 rounded-full bg-gradient-to-t from-indigo-500 to-cyan-400 transition-all ${
                    isPlayingTrack ? 'animate-eq-bar h-full' : 'h-2 opacity-40'
                  }`}
                  style={{ animationDelay: `${delay * 180}ms` }}
                />
              ))}
            </div>

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (currentTrackIdx - 1 + playlist.length) % playlist.length;
                  setCurrentTrackIdx(nextIdx);
                  broadcastRoomDjState(playlist[nextIdx], isPlayingTrack);
                }}
                className="rgs-btn-3d p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                aria-label="Previous track"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextPlaying = !isPlayingTrack;
                  setIsPlayingTrack(nextPlaying);
                  broadcastRoomDjState(currentTrack, nextPlaying);
                }}
                className={`rgs-btn-3d px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 ${
                  isPlayingTrack
                    ? 'rgs-btn-3d-active bg-indigo-600 text-white'
                    : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {isPlayingTrack ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlayingTrack ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (currentTrackIdx + 1) % playlist.length;
                  setCurrentTrackIdx(nextIdx);
                  broadcastRoomDjState(playlist[nextIdx], isPlayingTrack);
                }}
                className="rgs-btn-3d p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
                aria-label="Next track"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLoopTrack((l) => !l)}
                className={`rgs-btn-3d p-2 rounded-xl ${
                  loopTrack ? 'rgs-btn-3d-active bg-cyan-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800'
                }`}
                aria-label="Toggle loop"
                title="Loop track"
              >
                <Repeat className="w-4 h-4" />
              </button>
              <div className="inline-flex items-center gap-1.5 px-2">
                <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={trackVolume}
                  onChange={(e) => setTrackVolume(Number(e.target.value))}
                  aria-label="Playlist volume"
                  className="w-16 accent-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={handleShareCurrentTrackToChat}
                className="rgs-btn-3d px-3 py-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share Track
              </button>
            </div>
          </div>

          {playlistError && (
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 font-semibold">
              {playlistError}
            </div>
          )}

          {/* Add Online Track / Upload Local Audio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <form onSubmit={handleAddOnlineSong} className="lg:col-span-8 flex flex-wrap gap-2">
              <input
                type="text"
                value={newSongTitle}
                onChange={(e) => setNewSongTitle(e.target.value)}
                placeholder="Song title..."
                className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <input
                type="text"
                value={newSongArtist}
                onChange={(e) => setNewSongArtist(e.target.value)}
                placeholder="Artist (optional)"
                className="w-32 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <input
                type="url"
                value={newSongUrl}
                onChange={(e) => setNewSongUrl(e.target.value)}
                placeholder="https://...mp3 audio URL"
                className="flex-[2] min-w-[170px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                className="rgs-btn-3d px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add URL
              </button>
            </form>

            <div className="lg:col-span-4 flex items-center justify-end gap-2">
              <input
                ref={uploadAudioInputRef}
                type="file"
                accept="audio/*"
                onChange={handleUploadLocalSong}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadAudioInputRef.current?.click()}
                className="rgs-btn-3d w-full lg:w-auto px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Song (MP3/WAV)
              </button>
            </div>
          </div>

          {/* Playlist Track Queue */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-1">
            {playlist.map((tr, idx) => {
              const active = idx === currentTrackIdx;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    setCurrentTrackIdx(idx);
                    setIsPlayingTrack(true);
                    broadcastRoomDjState(tr, true);
                  }}
                  className={`rgs-btn-3d p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 ${
                    active
                      ? 'rgs-btn-3d-active border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate flex items-center gap-1.5">
                      <ListMusic className="w-3.5 h-3.5 shrink-0" />
                      <span>{tr.title}</span>
                    </div>
                    <div className={`text-[10px] truncate ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                      {tr.artist} · {tr.source}
                    </div>
                  </div>
                  {active && isPlayingTrack && (
                    <span className="text-[10px] font-extrabold uppercase shrink-0">Playing</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Room Theme Selector Panel */}
      {showThemePicker && (
        <div className="p-4 rounded-2xl border border-cyan-500/40 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-cyan-500">
              Select 3D Room Environment Theme (Synced Live for All Occupants)
            </div>
            <span className="text-[11px] text-slate-500">Current: {activeThemeMeta.label}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {ROOM_THEME_CATALOG.map((t) => {
              const selected = currentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => changeRoomTheme(t.id)}
                  className={`rgs-btn-3d group rounded-2xl border overflow-hidden text-left ${
                    selected
                      ? 'rgs-btn-3d-active border-cyan-500 ring-2 ring-cyan-500/40 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500/60'
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950">
                    <img
                      src={t.previewImage}
                      alt={t.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                    {selected && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-cyan-500 text-slate-950 text-[10px] font-black uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-bold truncate" style={{ color: t.accent }}>
                      {t.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{t.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Emote Selection Menu */}
      {showEmoteMenu && (
        <div className="p-4 rounded-2xl border border-purple-500/40 bg-white dark:bg-slate-900 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-purple-500">
              Trigger 3D Avatar Emote &amp; Floating Emoji Burst
            </span>
            <span className="text-slate-500">
              {mySeat ? `Broadcasting from Seat ${mySeat.seatIndex + 1}` : 'Auto-joins an open seat to broadcast'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {EMOTE_CATALOG.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => triggerEmote(em.id)}
                className="rgs-btn-3d inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-purple-500 hover:bg-purple-500/10 text-xs font-semibold"
              >
                <span className="text-base" aria-hidden="true">
                  {em.emoji}
                </span>
                <span>{em.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Banners & Combo Cashback Toast */}
      {cashbackToast && (
        <div className="animate-gift-banner p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-amber-500/20 to-cyan-500/20 border border-emerald-500/45 text-sm font-extrabold flex items-center gap-2 text-emerald-700 dark:text-emerald-300 shadow-lg">
          <Coins className="w-5 h-5 text-amber-400 shrink-0" />
          <span>{cashbackToast}</span>
        </div>
      )}

      {giftBanner && (
        <div className="animate-gift-banner p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-violet-500/20 border border-amber-500/40 text-sm font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{giftBanner}</span>
        </div>
      )}

      {statusError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 font-medium">
          {statusError}
        </div>
      )}

      {/* Live 4K HD 3D/4D Room Stage with 2-Player Interaction & Clickable Avatars */}
      <RoomStage3D
        theme={currentTheme}
        seats={seats}
        poseMap={poseMap}
        pairAction={pairAction}
        enemyUids={activeEnemyUids}
        onSelectSeatUid={(uid) => {
          const hit = seats.find((s) => s.occupantUid === uid);
          if (hit) {
            setSelectedGiftTarget({ uid: hit.occupantUid, name: hit.occupantName });
            if (hit.occupantUid !== player.uid) {
              setPartnerUid(hit.occupantUid);
            }
          }
        }}
      />

      {/* 3D/4D Virtual Body Controller & Live 2-Player Interaction Stage */}
      {showBodyStudio && (
        <div className="p-4 rounded-2xl border border-fuchsia-500/35 bg-white dark:bg-slate-900 space-y-4 shadow-sm">
          {/* 2-Player Stage Interactions: Kiss / Hug / Fight / Dance / High Five / Propose */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                <span className="text-xs sm:text-sm font-extrabold">
                  2-Player 3D/4D Live Actions (Kiss · Hug · Fight · Dance)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-500">Partner:</label>
                <select
                  value={resolvedPartner.uid}
                  onChange={(e) => setPartnerUid(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {partnerCandidates.length > 0 ? (
                    partnerCandidates.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.name}
                      </option>
                    ))
                  ) : (
                    <option value={player.uid}>Stage Partner Preview</option>
                  )}
                </select>
                {resolvedPartner.uid !== player.uid && (
                  <button
                    type="button"
                    onClick={async () => {
                      const targetObj = allPlayers.find((p) => p.uid === resolvedPartner.uid);
                      if (!targetObj) return;
                      const rid = makeRivalryId(player.uid, targetObj.uid);
                      let riv = rivalries.find((r) => r.id === rid);
                      if (!riv) {
                        await markPlayerAsEnemy({
                          challenger: player,
                          target: targetObj,
                          reasonTag: 'MATCH_RIVAL',
                          note: `Stage Duel in Room #${roomId}`,
                        });
                        riv = {
                          id: rid,
                          challengerUid: player.uid,
                          challengerName: player.displayName,
                          challengerCode: player.playerCode,
                          targetUid: targetObj.uid,
                          targetName: targetObj.displayName,
                          targetCode: targetObj.playerCode,
                          participants: [player.uid, targetObj.uid].sort(),
                          reasonTag: 'MATCH_RIVAL',
                          note: '',
                          tauntText: '',
                          status: 'active',
                          blockedByUids: [],
                          winsMap: { [player.uid]: 0, [targetObj.uid]: 0 },
                          duelGameType: 'LUDO',
                          duelMatchId: '',
                        };
                      }
                      const matchId = await challengeEnemyToDuel({
                        rivalry: riv,
                        challenger: player,
                        gameType: 'LUDO',
                      });
                      audioFx.victory();
                      setGiftBanner(`⚔ ${player.displayName} challenged ${targetObj.displayName} to 1v1 Ludo Duel (#${matchId})!`);
                      window.setTimeout(() => setGiftBanner(null), 4000);
                      onJoinMatch?.(matchId);
                    }}
                    className="rgs-btn-3d inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500 text-white text-[11px] font-extrabold"
                    title="Challenge selected player to a 1v1 live duel"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>1v1 Duel</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PAIR_ACTION_META.map((act) => {
                const isRunning = pairAction?.type === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => triggerPairStageAction(act.id)}
                    className={`rgs-btn-3d ${
                      isRunning ? 'rgs-btn-3d-active' : ''
                    } px-3 py-2.5 rounded-xl bg-gradient-to-r ${act.btnClass} text-xs font-extrabold flex items-center justify-center gap-1.5 shadow`}
                  >
                    <span className="text-base">{act.emoji}</span>
                    <span className="whitespace-nowrap">{act.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Virtual Body Rig: Emotions, Emotes & Full Joint Sliders */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
                Your 3D/4D Body Control, Facial Emotion &amp; Pose Rig
              </span>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setLocalPose({ ...DEFAULT_AVATAR_POSE });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold hover:bg-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Pose
              </button>
            </div>

            {/* Emotion Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Emotion:</span>
              {EMOTION_OPTIONS.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setLocalPose((p) => ({ ...p, emotion: em.id }));
                  }}
                  className={`rgs-btn-3d px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 ${
                    localPose.emotion === em.id
                      ? 'rgs-btn-3d-active bg-rose-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{em.emoji}</span>
                  <span>{em.label}</span>
                </button>
              ))}
            </div>

            {/* 3D Animation Emote Mode */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Body Mode:</span>
              {EMOTE_3D_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setLocalPose((p) => ({ ...p, emote: preset.id }));
                  }}
                  className={`rgs-btn-3d px-2.5 py-1 rounded-xl text-[11px] font-bold ${
                    localPose.emote === preset.id
                      ? 'rgs-btn-3d-active bg-cyan-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Full Body Joint Sliders */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-[11px]">
              {(
                [
                  { key: 'headYaw', label: 'Head Turn', min: -1, max: 1 },
                  { key: 'headPitch', label: 'Head Tilt', min: -1, max: 1 },
                  { key: 'torsoLean', label: 'Torso Lean', min: -1, max: 1 },
                  { key: 'leftArmRaise', label: 'Left Arm', min: -0.4, max: 1.5 },
                  { key: 'rightArmRaise', label: 'Right Arm', min: -0.4, max: 1.5 },
                  { key: 'leftForearmBend', label: 'Left Elbow', min: 0, max: 1.2 },
                  { key: 'rightForearmBend', label: 'Right Elbow', min: 0, max: 1.2 },
                  { key: 'legSpread', label: 'Leg Stance', min: 0, max: 1 },
                ] as const
              ).map((slider) => (
                <label key={slider.key} className="space-y-1 block">
                  <div className="flex justify-between font-semibold text-slate-600 dark:text-slate-300">
                    <span>{slider.label}</span>
                    <span className="font-mono-num">{localPose[slider.key].toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={0.1}
                    value={localPose[slider.key]}
                    onChange={(e) =>
                      setLocalPose((prev) => ({
                        ...prev,
                        [slider.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-fuchsia-500"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 8-Seat WePlay Voice Stage */}
      <div className="relative overflow-hidden p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white">
        <img
          src={activeThemeMeta.previewImage}
          alt={activeThemeMeta.label}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/70 to-slate-950/85 backdrop-blur-[2px] pointer-events-none" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-white">
              Voice Stage (8 Mic Seats) ·{' '}
              <span style={{ color: activeThemeMeta.accent }}>{activeThemeMeta.label}</span>
            </h3>
            <span className="text-xs text-slate-300">
              Tap empty seat to join · Tap occupied player to target Gifts &amp; 2P Actions
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {seats.map((seat) => {
              const occupied = Boolean(seat.occupantUid);
              const isTarget = occupied && selectedGiftTarget.uid === seat.occupantUid;
              const activeEmoteMeta =
                occupied && seat.activeEmote && seat.emoteTs && nowMs - seat.emoteTs < 5000
                  ? EMOTE_CATALOG.find((e) => e.id === seat.activeEmote)
                  : undefined;
              const livePlayer = allPlayers.find((p) => p.uid === seat.occupantUid);
              const seatPhoto =
                livePlayer?.avatarConfig?.photoDataUrl || seat.occupantAvatar?.photoDataUrl;
              const seatRoleTag =
                seat.seatIndex === 0
                  ? currentTheme === 'cabin'
                    ? 'MC / Host'
                    : currentTheme === 'nightclub'
                      ? 'Owner'
                      : 'Host'
                  : '';

              return (
                <button
                  key={seat.seatIndex}
                  type="button"
                  onClick={() => toggleSeat(seat)}
                  className={`rgs-btn-3d relative p-3 rounded-2xl border text-center flex flex-col items-center gap-2 backdrop-blur-sm ${
                    isTarget
                      ? 'rgs-btn-3d-active border-amber-400 bg-amber-500/25'
                      : occupied
                        ? 'border-white/15 bg-slate-900/75 hover:border-white/35'
                        : 'border-dashed border-white/25 bg-slate-900/45 hover:border-amber-400'
                  }`}
                >
                  {seatRoleTag && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-amber-400/25 border border-amber-300/40 text-amber-200 text-[9px] font-bold">
                      {seatRoleTag}
                    </span>
                  )}
                  {occupied && activeEnemyUids.includes(seat.occupantUid) && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-black">
                      RIVAL
                    </span>
                  )}
                  {activeEmoteMeta && (
                    <div
                      key={`${seat.seatIndex}-${seat.emoteTs}`}
                      className="animate-float-emote absolute -top-2 left-1/2 z-10 pointer-events-none px-2 py-0.5 rounded-full bg-slate-950/85 border border-purple-500/40 text-sm shadow-lg whitespace-nowrap"
                    >
                      <span>{activeEmoteMeta.emoji}</span>{' '}
                      <span className="text-[10px] font-semibold text-white">
                        {activeEmoteMeta.label}
                      </span>
                    </div>
                  )}

                  {occupied ? (
                    <>
                      <AvatarFrameBadge
                        name={seat.occupantName}
                        frameId={livePlayer?.activeFrame || seat.occupantFrame}
                        skinTone={livePlayer?.avatarConfig?.skinTone || seat.occupantAvatar?.skinTone}
                        hairColor={livePlayer?.avatarConfig?.hairColor || seat.occupantAvatar?.hairColor}
                        outfitColor={livePlayer?.avatarConfig?.outfitColor || seat.occupantAvatar?.outfitColor}
                        photoUrl={seatPhoto}
                        size="md"
                        isSpeaking={seat.isMicOn}
                      />
                      <div className="w-full min-w-0">
                        <div className="text-xs font-semibold truncate text-white">
                          {seat.occupantName}
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono-num truncate">
                          {seat.occupantCode} · {seat.isMicOn ? 'Mic On' : 'Muted'}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-3 flex flex-col items-center gap-1.5 text-slate-300">
                      <UserPlus className="w-5 h-5" />
                      <span className="text-xs font-medium">Seat {seat.seatIndex + 1}</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Combo Gift Cashback Drawer + 4000 Gold BFF Auction */}
      {showGifts && (
        <div className="p-4 rounded-2xl border border-amber-500/40 bg-white dark:bg-slate-900 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-bold">
                Sending Combo Gifts to:{' '}
                <span className="text-amber-500">
                  {selectedGiftTarget.name || room?.hostName}
                </span>
              </span>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                Combo Cashback: x2–x9 or Rapid Tap = 10% back · x10 = 15% back · x30 = 25% Coins returned!
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-950">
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
              {onInspectPlayer && (
                <button
                  type="button"
                  onClick={() => {
                    const targetUid = selectedGiftTarget.uid || room?.hostUid || '';
                    const targetObj = allPlayers.find((p) => p.uid === targetUid);
                    if (targetObj) onInspectPlayer(targetObj, 'gift_wall');
                  }}
                  className="rgs-btn-3d px-2.5 py-1.5 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold"
                >
                  Gift Wall
                </button>
              )}
              <span className="tabular-nums font-bold text-amber-500">
                {player.coins.toLocaleString()} Coins
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {visibleCatalogGifts.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={sendingGift}
                onClick={() => handleSendRoomCatalogGift(g)}
                className="rgs-btn-3d p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 bg-slate-50 dark:bg-slate-950 text-left disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl">{g.emoji}</span>
                  <span className="text-[10px] font-mono-num text-amber-500 font-bold">
                    {(g.costCoins * giftQty).toLocaleString()}c
                  </span>
                </div>
                <div className="text-xs font-bold truncate mt-1" style={{ color: g.accent }}>
                  {g.name}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {giftQty}x · {g.charmGain * giftQty >= 0 ? `+${g.charmGain * giftQty}` : g.charmGain * giftQty} Charm
                </div>
              </button>
            ))}
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllCatalogGifts((v) => !v)}
              className="text-xs font-bold text-cyan-500 hover:underline"
            >
              {showAllCatalogGifts
                ? 'Show Top 15 Quick Gifts'
                : `Show All ${FULL_GIFT_CATALOG.length} Gifts`}
            </button>
          </div>
        </div>
      )}

      {/* In-Room WePlay Party Game Switcher */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-sm font-semibold">
            <Gamepad2 className="w-4 h-4 text-amber-500" />
            WePlay Party Games
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'NONE', label: 'Stage Only' },
                { id: 'DRAW_GUESS', label: 'Draw & Guess' },
                { id: 'LUDO', label: 'Ludo' },
                { id: 'WHO_SPY', label: "Who's Spy" },
                { id: 'SPATIAL_3D', label: '3D Ring Toss' },
              ] as { id: PartyGameType; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchRoomGame(opt.id)}
                className={`rgs-btn-3d px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeGame === opt.id
                    ? 'rgs-btn-3d-active bg-amber-500 text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {activeGame === 'DRAW_GUESS' && (
          <DrawGuessGame
            player={player}
            roomId={roomId}
            onFinishRound={handleGameComplete}
            onExit={() => switchRoomGame('NONE')}
          />
        )}
        {activeGame === 'LUDO' && (
          <LudoPartyGame
            player={player}
            roomId={roomId}
            onFinishRound={handleGameComplete}
            onExit={() => switchRoomGame('NONE')}
          />
        )}
        {activeGame === 'WHO_SPY' && (
          <WhoSpyGame
            player={player}
            roomId={roomId}
            onFinishRound={handleGameComplete}
            onExit={() => switchRoomGame('NONE')}
          />
        )}
        {activeGame === 'SPATIAL_3D' && (
          <Spatial3DArena
            player={player}
            roomId={roomId}
            onFinishRound={handleGameComplete}
            onExit={() => switchRoomGame('NONE')}
          />
        )}
      </div>

      {/* Real-Time Room Chat & Persistent Room Guestbook */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="text-sm font-semibold">Live Room Chat &amp; File Share</div>
            <div className="h-56 overflow-y-auto space-y-2 pr-1">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500">Say hello to start the party!</p>
              ) : (
                messages.map((m) => {
                  const sender = allPlayers.find((p) => p.uid === m.senderUid);
                  const bubbleCls = getChatBubbleStyleClass(sender?.activeChatBubble);

                  // Parse [PAIR_ACTION|...] cleanly
                  if (m.type === 'system' && m.text.startsWith('[PAIR_ACTION|')) {
                    const parts = m.text.slice(1, -1).split('|');
                    const actMeta = PAIR_ACTION_META.find((a) => a.id === parts[1]);
                    return (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl text-xs bg-fuchsia-500/10 border border-fuchsia-500/30 flex items-center gap-2"
                      >
                        <span className="text-base">{actMeta?.emoji || '✨'}</span>
                        <span>
                          <strong className="text-fuchsia-500">{parts[3] || m.senderName}</strong>{' '}
                          {actMeta?.verb || 'interacted with'}{' '}
                          <strong className="text-rose-500">{parts[5] || 'Partner'}</strong> on the
                          3D/4D Stage!
                        </span>
                      </div>
                    );
                  }

                  // Parse [PLAYLIST_SHARE|title|artist|url] cleanly
                  if (m.type === 'system' && m.text.startsWith('[PLAYLIST_SHARE|')) {
                    const parts = m.text.slice(1, -1).split('|');
                    const sharedTitle = parts[1] || 'Party Track';
                    const sharedArtist = parts[2] || 'RGS DJ';
                    const sharedUrl = parts[3] || '';
                    return (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl text-xs bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-indigo-500 truncate">
                            🎵 {sharedTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Shared by {m.senderName} · {sharedArtist}
                          </div>
                        </div>
                        {isSafeHttpUrl(sharedUrl) && (
                          <button
                            type="button"
                            onClick={() => {
                              setPlaylist((prev) => [
                                ...prev,
                                {
                                  id: `shared_${Date.now()}`,
                                  title: sharedTitle,
                                  artist: sharedArtist,
                                  url: sharedUrl,
                                  source: 'url',
                                },
                              ]);
                              setCurrentTrackIdx(playlist.length);
                              setIsPlayingTrack(true);
                              setShowPlaylistDeck(true);
                            }}
                            className="rgs-btn-3d px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px] shrink-0"
                          >
                            Play Song
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl text-xs ${
                        m.type === 'gift'
                          ? 'bg-amber-500/10 border border-amber-500/30'
                          : bubbleCls || 'bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <span className="font-semibold text-amber-500">{m.senderName}</span>
                      <span className="text-slate-400 mx-1.5">· {m.senderCode}</span>
                      <span className="text-slate-700 dark:text-slate-200">{m.text}</span>
                      {m.fileDataUrl && m.fileDataUrl.startsWith('data:image') && (
                        <img
                          src={m.fileDataUrl}
                          alt={m.fileName || 'Shared attachment'}
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-36 rounded-lg border border-slate-200 dark:border-slate-800"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <form onSubmit={sendRoomChat} className="flex items-center gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.txt,.pdf"
              onChange={handleFileAttach}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Attach file"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={480}
              placeholder="Message room or share strategy..."
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <button
              type="submit"
              className="rgs-btn-3d rgs-btn-3d-active px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Persistent Room Guestbook */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="w-4 h-4 text-cyan-500" />
                Room Guestbook
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {guestbook.length} {guestbook.length === 1 ? 'Note' : 'Notes'}
              </span>
            </div>

            <div className="h-56 overflow-y-auto space-y-2 pr-1">
              {guestbook.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Be the first visitor to sign {room?.hostName || 'the host'}&apos;s persistent Guestbook!
                </p>
              ) : (
                guestbook.map((entry) => {
                  const canDelete = entry.authorUid === player.uid || room?.hostUid === player.uid;
                  return (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AvatarFrameBadge
                          name={entry.authorName}
                          frameId={entry.authorFrame}
                          photoUrl={allPlayers.find((p) => p.uid === entry.authorUid)?.avatarConfig?.photoDataUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold truncate">{entry.authorName}</span>
                            <span className="text-[10px] font-mono-num text-slate-400">
                              {entry.authorCode}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-200 mt-0.5 break-words">
                            {entry.message}
                          </p>
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => deleteGuestbookEntry(entry.id)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                          aria-label="Remove guestbook note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <form onSubmit={submitGuestbook} className="flex items-center gap-2 pt-1">
            <input
              value={guestbookInput}
              onChange={(e) => setGuestbookInput(e.target.value)}
              maxLength={160}
              placeholder="Leave a persistent note (max 160 chars)..."
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <button
              type="submit"
              className="rgs-btn-3d px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 whitespace-nowrap"
            >
              Sign Book
            </button>
          </form>
        </div>
      </div>

      <RoomInfoModal
        open={showRoomInfo}
        room={room}
        player={player}
        seats={seats}
        onClose={() => setShowRoomInfo(false)}
      />
    </div>
  );
};
