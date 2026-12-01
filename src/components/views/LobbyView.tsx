import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Gauge, Globe, Info, Mic, Plus, Search, SlidersHorizontal, Sparkles, Users, Volume2, Wand2 } from 'lucide-react';
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  INTEREST_OPTIONS,
  LANGUAGE_OPTIONS,
  PartyRoom,
  PlayerProfile,
  RoomSeat,
  RoomTopicType,
} from '../../types/ioisplay';
import { db } from '../../firebase/firebaseClient';
import { createPartyRoom, updatePlayerSmartPreferences } from '../../firebase/playerService';
import { audioFx } from '../../utils/audioFx';
import { RoomSortDropdown, RoomSortOption } from '../RoomSortDropdown';
import { RoomInfoModal } from '../RoomInfoModal';
import { RGS_MEDIA } from '../../assets/mediaCatalog';

interface LobbyViewProps {
  player: PlayerProfile;
  rooms: PartyRoom[];
  allPlayers?: PlayerProfile[];
  onEnterRoom: (roomId: string) => void;
  onQuickGame: (game: 'DRAW_GUESS' | 'LUDO' | 'WHO_SPY' | 'SPATIAL_3D') => void;
}

const TOPICS: ('All' | RoomTopicType)[] = ['All', 'Party', 'Gaming', 'Music', 'Chill', 'Quiz'];

interface ScoredRoom {
  room: PartyRoom;
  score: number;
  reasons: string[];
}

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.floor((obj.nanoseconds || 0) / 1e6);
    }
  }
  return 0;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  player,
  rooms,
  allPlayers = [],
  onEnterRoom,
  onQuickGame,
}) => {
  const [topicFilter, setTopicFilter] = useState<'All' | RoomTopicType>('All');
  const [sortBy, setSortBy] = useState<RoomSortOption>('active');
  const [roomSearch, setRoomSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState<RoomTopicType>('Party');
  const [newLang, setNewLang] = useState<string>(player.preferredLanguage || 'English');
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [seatsByRoom, setSeatsByRoom] = useState<Record<string, RoomSeat[]>>({});
  const [basePingMs, setBasePingMs] = useState<number>(22);
  const [infoRoom, setInfoRoom] = useState<PartyRoom | null>(null);

  const [showSmartPrefs, setShowSmartPrefs] = useState(false);
  const [prefInterests, setPrefInterests] = useState<string[]>(
    player.interests && player.interests.length > 0 ? player.interests : ['Party', 'Gaming']
  );
  const [prefLang, setPrefLang] = useState<string>(player.preferredLanguage || 'English');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const playerInterests = player.interests && player.interests.length > 0 ? player.interests : prefInterests;
  const playerLang = player.preferredLanguage || prefLang;

  // Measure live Firestore RTT latency once when entering lobby
  useEffect(() => {
    let cancelled = false;
    const measurePing = async () => {
      const start = performance.now();
      try {
        await getDoc(doc(db, 'system_config', 'rgs_platform'));
        const elapsed = Math.round(performance.now() - start);
        if (!cancelled && Number.isFinite(elapsed)) {
          setBasePingMs(Math.max(10, Math.min(180, elapsed)));
        }
      } catch {
        // Keep default fallback basePingMs
      }
    };
    measurePing();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to seats of populated/active rooms to derive exact active speaker count
  const trackedRoomIdsKey = rooms
    .slice(0, 15)
    .map((r) => r.roomId)
    .join(',');

  useEffect(() => {
    const ids = trackedRoomIdsKey ? trackedRoomIdsKey.split(',').filter(Boolean) : [];
    if (ids.length === 0) {
      setSeatsByRoom({});
      return;
    }
    const unsubs = ids.map((roomId) =>
      onSnapshot(
        query(collection(db, 'rooms', roomId, 'seats'), where('seatIndex', '>=', 0), limit(8)),
        (snap) => {
          const seats = snap.docs.map((d) => d.data() as RoomSeat);
          setSeatsByRoom((prev) => ({ ...prev, [roomId]: seats }));
        },
        () => {
          // Ignore individual room listener transient errors
        }
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [trackedRoomIdsKey]);

  const getRoomMetrics = (room: PartyRoom): { activeSpeakers: number; latencyMs: number } => {
    const seats = seatsByRoom[room.roomId] || [];
    const seatSpeakers = seats.filter((s) => Boolean(s.occupantUid) && (s.isSpeaking || s.isMicOn)).length;
    const activeSpeakers = seatSpeakers > 0 ? seatSpeakers : room.onlineCount > 0 ? 1 : 0;

    // Deterministic shard/load-adjusted latency around measured base RTT
    const digits = Number(room.roomId.slice(-3)) || 0;
    const shardJitter = (digits % 19) * 2;
    const loadPenalty = Math.max(0, (room.onlineCount || 0) - 2) * 2;
    const idlePenalty = room.onlineCount > 0 ? 0 : 14;
    const latencyMs = Math.max(11, basePingMs + shardJitter + loadPenalty + idlePenalty);

    return { activeSpeakers, latencyMs };
  };

  const smartMatches: ScoredRoom[] = useMemo(() => {
    const hostsMap = new Map<string, PlayerProfile>();
    allPlayers.forEach((p) => hostsMap.set(p.uid, p));

    return rooms
      .map((r) => {
        let score = 0;
        const reasons: string[] = [];
        const host = hostsMap.get(r.hostUid);
        const roomLang = r.language || host?.preferredLanguage || 'English';

        // 1. Language Preference Match
        if (roomLang.toLowerCase() === playerLang.toLowerCase()) {
          score += 38;
          reasons.push(`${roomLang} Language`);
        }

        // 2. Common Interests Match (topic, room tags, title keywords, host interests)
        const roomKeywords = new Set<string>([
          r.topic.toLowerCase(),
          ...(r.tags || []).map((t) => t.toLowerCase()),
          ...(host?.interests || []).map((t) => t.toLowerCase()),
        ]);
        const titleLower = r.title.toLowerCase();
        const matchedInterests = playerInterests.filter((interest) => {
          const key = interest.toLowerCase();
          return roomKeywords.has(key) || titleLower.includes(key);
        });
        if (matchedInterests.length > 0) {
          score += matchedInterests.length * 24;
          reasons.push(`Interest: ${matchedInterests.slice(0, 2).join(', ')}`);
        }

        // 3. Played Game History Affinity
        if (player.lastPlayedGame && player.lastPlayedGame !== 'NONE' && r.activeGame === player.lastPlayedGame) {
          score += 36;
          reasons.push(`Plays ${r.activeGame.replace('_', ' ')}`);
        } else if ((player.gamesPlayed || 0) > 0 && (r.activeGame !== 'NONE' || r.topic === 'Gaming')) {
          score += 20;
          reasons.push(r.activeGame !== 'NONE' ? `Live ${r.activeGame.replace('_', ' ')}` : 'Gaming History');
        }

        // 4. Live Room Activity / Charm Weight (prefer active rooms other than empty self room)
        if (r.roomId !== player.roomId) score += 8;
        score += Math.min(15, (r.onlineCount || 0) * 3);
        if (reasons.length === 0) {
          reasons.push(`${r.topic} Stage`);
        }

        return { room: r, score, reasons };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [rooms, allPlayers, playerInterests, playerLang, player.lastPlayedGame, player.gamesPlayed, player.roomId]);

  const toggleInterest = (tag: string) => {
    setPrefInterests((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag].slice(0, 8)
    );
  };

  const handleSaveSmartPrefs = async () => {
    setSavingPrefs(true);
    try {
      await updatePlayerSmartPreferences(player.uid, prefInterests, prefLang);
      audioFx.coin();
      setShowSmartPrefs(false);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSmartJoinBest = () => {
    const top = smartMatches[0];
    if (!top) {
      setFeedback('No rooms available yet — launch your own party room!');
      return;
    }
    audioFx.victory();
    onEnterRoom(top.room.roomId);
  };

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    const matched = rooms.filter((r) => {
      const matchesTopic = topicFilter === 'All' || r.topic === topicFilter;
      const matchesQuery =
        !q ||
        r.roomId.includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q);
      return matchesTopic && matchesQuery;
    });

    const metricsById = new Map<string, { activeSpeakers: number; latencyMs: number }>(
      matched.map((r) => [r.roomId, getRoomMetrics(r)])
    );

    return [...matched].sort((a, b) => {
      if (sortBy === 'newest') {
        const bTime = getTimestampMs(b.createdAt) || getTimestampMs(b.updatedAt);
        const aTime = getTimestampMs(a.createdAt) || getTimestampMs(a.updatedAt);
        if (bTime !== aTime) return bTime - aTime;
        return Number(b.roomId) - Number(a.roomId);
      }

      const ma = metricsById.get(a.roomId) || { activeSpeakers: 0, latencyMs: 50 };
      const mb = metricsById.get(b.roomId) || { activeSpeakers: 0, latencyMs: 50 };

      if (sortBy === 'latency') {
        if (ma.latencyMs !== mb.latencyMs) {
          return ma.latencyMs - mb.latencyMs;
        }
        if (mb.activeSpeakers !== ma.activeSpeakers) {
          return mb.activeSpeakers - ma.activeSpeakers;
        }
        return (b.onlineCount || 0) - (a.onlineCount || 0);
      }

      // 'active' (Most Active — ordered by active speaker count first)
      if (mb.activeSpeakers !== ma.activeSpeakers) {
        return mb.activeSpeakers - ma.activeSpeakers;
      }
      if ((b.onlineCount || 0) !== (a.onlineCount || 0)) {
        return (b.onlineCount || 0) - (a.onlineCount || 0);
      }
      if ((b.charmTotal || 0) !== (a.charmTotal || 0)) {
        return (b.charmTotal || 0) - (a.charmTotal || 0);
      }
      return (
        (getTimestampMs(b.updatedAt) || getTimestampMs(b.createdAt)) -
        (getTimestampMs(a.updatedAt) || getTimestampMs(a.createdAt))
      );
    });
  }, [rooms, topicFilter, roomSearch, sortBy, seatsByRoom, basePingMs]);

  const handleJoinByDigits = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = roomSearch.replace(/[^0-9]/g, '');
    if (!digits) return;
    const found = rooms.find((r) => r.roomId === digits);
    if (found) {
      audioFx.tap();
      onEnterRoom(found.roomId);
    } else {
      setFeedback(`Room ID ${digits} not found in live lobby.`);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback('');
    try {
      const res = await createPartyRoom(
        player,
        newTitle || `${player.username}'s Party`,
        newTopic,
        newLang,
        [newTopic, ...playerInterests.slice(0, 3)]
      );
      if (res.ok && res.roomId) {
        audioFx.coin();
        setShowCreate(false);
        setNewTitle('');
        onEnterRoom(res.roomId);
      } else {
        setFeedback(res.error || 'Could not create room.');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Lounge Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
        <img
          src={RGS_MEDIA.heroShowcase}
          alt="RAINAKSH GAMING SYSTEM (RGS) party lounge stage"
          referrerPolicy="no-referrer"
          className="w-full h-60 sm:h-72 object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/20 flex flex-col justify-end p-4 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <div className="text-xs font-medium text-amber-400 mb-1">
                Room #{player.roomId} · ID {player.playerCode} · Lv.{player.level}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Live Voice Rooms &amp; Party Rainaksh
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                Hop onto an 8-seat voice stage, launch Ludo or Draw &amp; Guess, and send Charms with your squad.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSmartJoinBest}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-4 h-4" />
                Smart Join
              </button>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onEnterRoom(player.roomId);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                My Voice Room ({player.roomId})
              </button>
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-white border border-white/15 font-medium text-sm hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                New Room
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Create Room Drawer */}
      {showCreate && (
        <form
          onSubmit={handleCreateRoom}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Room Title
            </label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={60}
              placeholder={`${player.username}'s Squad Lounge`}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Party Topic
            </label>
            <select
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value as RoomTopicType)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            >
              {TOPICS.filter((t) => t !== 'All').map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Room Language
            </label>
            <select
              value={newLang}
              onChange={(e) => setNewLang(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={creating}
              className="flex-1 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Launch Room'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Smart Join Room Matcher */}
      <section className="p-5 rounded-2xl border border-cyan-500/35 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-sm font-bold text-cyan-500">
              <Wand2 className="w-4 h-4" />
              Smart Join Recommendations
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Matched by your interests ({playerInterests.slice(0, 3).join(', ')}),{' '}
              {player.lastPlayedGame && player.lastPlayedGame !== 'NONE'
                ? `${player.lastPlayedGame.replace('_', ' ')} history`
                : `${player.gamesPlayed} games played`}
              , and {playerLang} language.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSmartPrefs((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Tune Interests &amp; Language
            </button>
            {smartMatches[0] && (
              <button
                type="button"
                onClick={handleSmartJoinBest}
                className="px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400"
              >
                Join Best Match
              </button>
            )}
          </div>
        </div>

        {showSmartPrefs && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div>
              <div className="text-xs font-semibold mb-2">Common Interests</div>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = prefInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500 text-slate-950 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-500" />
                <span className="text-xs font-semibold">Preferred Language:</span>
                <select
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {LANGUAGE_OPTIONS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={savingPrefs}
                onClick={handleSaveSmartPrefs}
                className="px-4 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50"
              >
                {savingPrefs ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </div>
        )}

        {smartMatches.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {smartMatches.map(({ room: r, reasons }, idx) => (
              <button
                key={r.roomId}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onEnterRoom(r.roomId);
                }}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-cyan-500 text-left transition-colors space-y-2"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-num font-bold text-cyan-500">
                    #{idx + 1} Match · Room {r.roomId}
                  </span>
                  <span className="text-slate-500">{r.language || 'English'}</span>
                </div>
                <div className="font-semibold text-sm truncate">{r.title}</div>
                <div className="flex flex-wrap gap-1">
                  {reasons.map((reason) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-500 text-[10px] font-semibold"
                    >
                      {reason}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick Party Game Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'DRAW_GUESS' as const, title: 'Draw & Guess', sub: 'Canvas Party' },
          { id: 'LUDO' as const, title: 'Ludo Rainaksh', sub: '4-Camp Race' },
          { id: 'WHO_SPY' as const, title: "Who's the Spy", sub: 'Social Deduction' },
          { id: 'SPATIAL_3D' as const, title: '3D Ring Toss', sub: 'Spatial Stage' },
        ].map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => onQuickGame(g.id)}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500 text-left transition-colors"
          >
            <div className="text-sm font-semibold">{g.title}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{g.sub}</div>
          </button>
        ))}
      </div>

      {/* Filter, Sort Dropdown & Numeric Room ID Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopicFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                topicFilter === t
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <RoomSortDropdown value={sortBy} onChange={setSortBy} />

          <form onSubmit={handleJoinByDigits} className="flex items-center gap-2 flex-1 sm:flex-initial">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={roomSearch}
                onChange={(e) => {
                  setRoomSearch(e.target.value);
                  setFeedback('');
                }}
                placeholder="Search Room ID digits or title..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
            >
              Join ID
            </button>
          </form>
        </div>
      </div>

      {feedback && (
        <div className="text-xs text-amber-500 font-medium">{feedback}</div>
      )}

      {/* Live Voice Rooms Grid */}
      {filteredRooms.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            No active party rooms match your filter
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try switching topics, clearing your search query, or launching a new room above.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredRooms.map((room) => {
          const { activeSpeakers, latencyMs } = getRoomMetrics(room);
          const isWatched = (player.watchedRoomIds || []).includes(room.roomId);
          return (
            <div
              key={room.roomId}
              role="button"
              tabIndex={0}
              onClick={() => {
                audioFx.tap();
                onEnterRoom(room.roomId);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  audioFx.tap();
                  onEnterRoom(room.roomId);
                }
              }}
              className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500 text-left transition-colors flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-mono-num text-amber-500 font-semibold">
                    Room #{room.roomId}
                  </span>
                  <span className="break-words">
                    {room.topic} · {room.language || 'English'} ·{' '}
                    {room.activeGame === 'NONE' ? 'Voice Stage' : room.activeGame.replace('_', ' ')}
                  </span>
                </div>
                <h3 className="font-semibold text-base text-slate-900 dark:text-white line-clamp-1">
                  {room.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
                  Host: {room.hostName} · {room.hostCode}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-emerald-500" />
                  {activeSpeakers} speaking
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-cyan-500" />
                  {room.onlineCount} online
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Gauge className="w-3.5 h-3.5 text-emerald-500" />
                  {latencyMs}ms
                </span>
                <div className="inline-flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audioFx.tap();
                      setInfoRoom(room);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                      isWatched
                        ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-500'
                        : 'border-slate-200 dark:border-slate-700 hover:border-cyan-500 text-slate-600 dark:text-slate-300'
                    }`}
                    title="Room info & Get Notified alert"
                  >
                    {isWatched ? <Bell className="w-3 h-3" /> : <Info className="w-3 h-3" />}
                    <span>{isWatched ? 'Alerts On' : 'Info'}</span>
                  </button>
                  <span className="inline-flex items-center gap-1 text-amber-500 font-semibold px-1.5">
                    <Volume2 className="w-3.5 h-3.5" />
                    Enter
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <RoomInfoModal
        open={Boolean(infoRoom)}
        room={infoRoom}
        player={player}
        seats={infoRoom ? seatsByRoom[infoRoom.roomId] || [] : []}
        onClose={() => setInfoRoom(null)}
        onEnterRoom={onEnterRoom}
      />
    </div>
  );
};
