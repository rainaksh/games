import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  Gem,
  Lock,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  claimDailyCheckIn,
  getDailyCheckInStatus,
  safeUpdatePlayerDoc,
} from '../../firebase/playerService';
import { useLiveApiTime } from '../../services/liveTimeService';
import {
  computeLeaderboardPoints,
  computeLevelFromExp,
  computePlayerRating,
  Guild,
  PartyRoom,
  PlayerProfile,
  TASKS_CATALOG,
  TaskDefinition,
  WEEKLY_REWARDS,
} from '../../types/ioisplay';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { getAppBaseUrl } from '../../utils/appUrl';
import { audioFx } from '../../utils/audioFx';
import { copyToClipboard } from '../../utils/clipboard';

interface RewardsAndRanksViewProps {
  player: PlayerProfile;
  allPlayers: PlayerProfile[];
  rooms?: PartyRoom[];
  isAdmin?: boolean;
  onOpenAdminPanel?: () => void;
  onInspectPlayer?: (target: PlayerProfile) => void;
}

const TrophyCupGraphic: React.FC<{ rank: 1 | 2 | 3; sizeClass?: string }> = ({
  rank,
  sizeClass = 'w-12 h-12',
}) => {
  const gradId = `podiumCupGrad_${rank}`;
  const isFirst = rank === 1;
  return (
    <svg viewBox="0 0 64 64" className={`${sizeClass} drop-shadow-[0_4px_10px_rgba(245,158,11,0.45)]`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isFirst ? '#fffbeb' : '#fef3c7'} />
          <stop offset="45%" stopColor={isFirst ? '#fbbf24' : rank === 2 ? '#e2e8f0' : '#f59e0b'} />
          <stop offset="100%" stopColor={isFirst ? '#b45309' : rank === 2 ? '#64748b' : '#78350f'} />
        </linearGradient>
      </defs>
      <path
        d="M18 14h28v13c0 8.2-6.2 14.5-14 14.5S18 35.2 18 27V14z"
        fill={`url(#${gradId})`}
        stroke="#fffbeb"
        strokeWidth="1.8"
      />
      <path
        d="M18 18h-6c0 6.5 2.5 11 6 12M46 18h6c0 6.5-2.5 11-6 12"
        fill="none"
        stroke="#fde68a"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="28.5" y="41" width="7" height="7" rx="1" fill="#d97706" />
      <rect x="21" y="48" width="22" height="5.5" rx="2.5" fill={`url(#${gradId})`} stroke="#fffbeb" strokeWidth="1" />
      <text
        x="32"
        y="31.5"
        textAnchor="middle"
        fill="#451a03"
        fontSize="15"
        fontWeight="900"
        fontFamily="sans-serif"
      >
        {rank}
      </text>
    </svg>
  );
};

export const RewardsAndRanksView: React.FC<RewardsAndRanksViewProps> = ({
  player,
  allPlayers,
  rooms = [],
  isAdmin = false,
  onOpenAdminPanel,
  onInspectPlayer,
}) => {
  const [rankTab, setRankTab] = useState<'charmTotal' | 'points' | 'coins' | 'level' | 'guilds'>('charmTotal');
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [liveRooms, setLiveRooms] = useState<PartyRoom[]>(rooms);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllRanks, setShowAllRanks] = useState(false);
  const [notice, setNotice] = useState('');
  const [claimingCheckIn, setClaimingCheckIn] = useState(false);

  useEffect(() => {
    if (rooms.length > 0 && liveRooms.length === 0) {
      setLiveRooms(rooms);
    }
  }, [rooms, liveRooms.length]);

  useEffect(() => {
    const unsubGuilds = onSnapshot(
      query(collection(db, 'guilds'), where('memberCount', '>=', 0), limit(30)),
      (snap) => {
        setGuilds(snap.docs.map((d) => d.data() as Guild).sort((a, b) => b.activeness - a.activeness));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'guilds')
    );

    const unsubRooms = onSnapshot(
      query(collection(db, 'rooms'), where('seatCount', '==', 8), limit(120)),
      (snap) => {
        setLiveRooms(snap.docs.map((d) => d.data() as PartyRoom));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    return () => {
      unsubGuilds();
      unsubRooms();
    };
  }, []);

  const liveTime = useLiveApiTime(1000);
  const checkInStatus = getDailyCheckInStatus(player, liveTime.nowMs);
  const shardBalance = player.cosmeticShards ?? 0;

  const handleClaimToday = async () => {
    if (checkInStatus.checkedInToday || claimingCheckIn) return;
    setClaimingCheckIn(true);
    try {
      const res = await claimDailyCheckIn(player);
      if (res.ok && res.reward) {
        audioFx.victory();
        const shardPart = res.reward.shards > 0 ? ` & +${res.reward.shards} Rare Shards` : '';
        const resetNote = res.wasReset ? ' (Streak restarted at Day 1)' : '';
        setNotice(`Day ${res.nextDay} Check-In claimed: +${res.reward.coins} Coins${shardPart}!${resetNote}`);
      } else {
        audioFx.error();
        setNotice(res.error || 'Already claimed today.');
      }
    } catch (err) {
      audioFx.error();
      setNotice(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to claim check-in right now. Please try again.'
      );
    } finally {
      setClaimingCheckIn(false);
    }
  };

  const claimTask = async (task: TaskDefinition) => {
    if (player.completedTasks.includes(task.id)) return;
    const nextExp = Math.max(0, Math.round((player.exp || 0) + task.rewardExp));
    try {
      await safeUpdatePlayerDoc(player.uid, {
        coins: Math.max(0, Math.round((player.coins || 0) + task.rewardCoins)),
        exp: nextExp,
        level: computeLevelFromExp(nextExp),
        activeness: Math.max(0, Math.round((player.activeness || 0) + task.rewardActiveness)),
        completedTasks: Array.from(new Set([...player.completedTasks, task.id])).slice(0, 60),
      });
      audioFx.coin();
      setNotice(`Task completed: +${task.rewardCoins} Coins & +${task.rewardExp} EXP!`);
    } catch (err) {
      audioFx.error();
      setNotice(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to claim task right now. Please try again.'
      );
    }
  };

  const { roomCharmByRoomId, hostedCharmByUid } = useMemo(() => {
    const byRoom = new Map<string, number>();
    const byHost = new Map<string, number>();
    const sourceRooms = liveRooms.length > 0 ? liveRooms : rooms;
    for (const r of sourceRooms) {
      const c = Math.max(0, Number(r.charmTotal) || 0);
      byRoom.set(r.roomId, Math.max(byRoom.get(r.roomId) ?? 0, c));
      if (r.hostUid) {
        byHost.set(r.hostUid, (byHost.get(r.hostUid) ?? 0) + c);
      }
    }
    return { roomCharmByRoomId: byRoom, hostedCharmByUid: byHost };
  }, [liveRooms, rooms]);

  const getPlayerCharmTotal = (p: PlayerProfile): number => {
    const personalCharm = Math.max(0, Number(p.charm) || 0);
    const hostedSum = hostedCharmByUid.get(p.uid) ?? 0;
    const ownRoomCharm = roomCharmByRoomId.get(p.roomId) ?? 0;
    return Math.max(personalCharm, hostedSum, ownRoomCharm);
  };

  const communityPlayers = useMemo(() => {
    const byUid = new Map<string, PlayerProfile>();
    for (const p of allPlayers) {
      if (!p.isBanned) byUid.set(p.uid, p);
    }
    if (!player.isBanned) {
      byUid.set(player.uid, player);
    }
    return Array.from(byUid.values());
  }, [allPlayers, player]);

  const getMetricValue = (p: PlayerProfile) => {
    if (rankTab === 'charmTotal') return getPlayerCharmTotal(p);
    if (rankTab === 'level') return p.exp;
    if (rankTab === 'coins') return p.coins;
    return computeLeaderboardPoints(p);
  };

  const sortedPlayers = useMemo(() => {
    return [...communityPlayers].sort((a, b) => {
      if (rankTab === 'charmTotal') {
        const diff = getPlayerCharmTotal(b) - getPlayerCharmTotal(a);
        if (diff !== 0) return diff;
        if ((b.charm || 0) !== (a.charm || 0)) return (b.charm || 0) - (a.charm || 0);
        return (b.exp || 0) - (a.exp || 0);
      }
      if (rankTab === 'level') return b.exp - a.exp;
      if (rankTab === 'coins') return b.coins - a.coins;
      return computeLeaderboardPoints(b) - computeLeaderboardPoints(a);
    });
  }, [communityPlayers, rankTab, hostedCharmByUid, roomCharmByRoomId]);

  const globalRankMap = useMemo(() => {
    const map = new Map<string, number>();
    sortedPlayers.forEach((p, idx) => map.set(p.uid, idx + 1));
    return map;
  }, [sortedPlayers]);

  const filteredLeaderboardPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? sortedPlayers.filter(
          (p) =>
            p.displayName.toLowerCase().includes(q) ||
            p.username.toLowerCase().includes(q) ||
            p.playerCode.toLowerCase().includes(q) ||
            p.roomId.toLowerCase().includes(q)
        )
      : sortedPlayers;
    return q || showAllRanks ? base : base.slice(0, 30);
  }, [sortedPlayers, searchQuery, showAllRanks]);

  const myGlobalRank = globalRankMap.get(player.uid) ?? 1;
  const totalCommunityCount = Math.max(1, sortedPlayers.length);
  const myPercentile = Math.max(1, Math.ceil((myGlobalRank / totalCommunityCount) * 100));
  const myMetricValue = getMetricValue(player);
  const nextHigherPlayer = myGlobalRank > 1 ? sortedPlayers[myGlobalRank - 2] : undefined;
  const nextHigherDelta = nextHigherPlayer
    ? Math.max(1, getMetricValue(nextHigherPlayer) - myMetricValue + 1)
    : 0;
  const myOwnRoomCharm = roomCharmByRoomId.get(player.roomId) ?? 0;

  const bestPlayer = sortedPlayers[0];
  const secondPlayer = sortedPlayers[1];
  const thirdPlayer = sortedPlayers[2];
  const isPlayerInVisibleList = filteredLeaderboardPlayers.some((p) => p.uid === player.uid);

  const metricLabel =
    rankTab === 'charmTotal'
      ? 'CHARM TOTAL'
      : rankTab === 'level'
        ? 'EXP'
        : rankTab === 'coins'
          ? 'COINS'
          : 'POINTS';

  const handleShareLeaderboard = async () => {
    const val = getMetricValue(player);
    const text = `I'm ranked #${myGlobalRank} of ${totalCommunityCount} on RAINAKSH GAMING SYSTEM (RGS) Global Leaderboard (${val.toLocaleString()} ${metricLabel} · Lv.${player.level})! Join with ${getAppBaseUrl()}?ref=${player.username}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'RAINAKSH GAMING SYSTEM (RGS) Global Leaderboard', text });
        return;
      } catch {
        // fallback
      }
    }
    const copied = await copyToClipboard(text);
    setNotice(copied ? 'Leaderboard brag link copied!' : 'Copy unavailable in unfocused tab — try again.');
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-500">
          {notice}
        </div>
      )}

      {/* Luxury Obsidian & Burnished Gold GLOBAL LEADERBOARD */}
      <section className="rounded-3xl overflow-hidden border border-amber-500/35 bg-gradient-to-b from-[#29190d] via-[#180f08] to-[#110a05] text-amber-50 shadow-2xl">
        {/* Top Glowing Gold Podium Banner */}
        <div className="relative px-4 sm:px-6 pt-5 pb-6 bg-gradient-to-r from-[#8f5217] via-[#e6a444] to-[#8f5217] border-b border-amber-300/35">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-950" />
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-wider uppercase text-amber-950 drop-shadow-sm leading-none">
                  GLOBAL LEADERBOARD
                </h2>
                <p className="text-[11px] font-bold text-amber-950/80 mt-1 tabular-nums">
                  Community Ranking · {totalCommunityCount.toLocaleString()} Ranked Players
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#24160b]/85 border border-amber-200/20">
                {[
                  { id: 'charmTotal' as const, label: 'Charm Total' },
                  { id: 'points' as const, label: 'Points' },
                  { id: 'coins' as const, label: 'Coins' },
                  { id: 'level' as const, label: 'Level' },
                  { id: 'guilds' as const, label: 'Guilds' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      audioFx.tap();
                      setRankTab(t.id);
                    }}
                    className={`rgs-btn-3d px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      rankTab === t.id
                        ? 'rgs-btn-3d-active bg-gradient-to-r from-amber-300 to-amber-500 text-amber-950 shadow-sm'
                        : 'text-amber-100/80 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleShareLeaderboard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b1109] hover:bg-[#2a1a0e] text-amber-300 border border-amber-300/30 text-xs font-semibold whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Brag Rank
              </button>
            </div>
          </div>

          {rankTab !== 'guilds' && bestPlayer && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left / Center Podium #2, #1, #3 */}
              <div className="lg:col-span-7 rounded-2xl bg-[#1d1209]/85 border border-amber-300/25 px-3 sm:px-5 py-4 grid grid-cols-3 items-end gap-2 text-center shadow-inner">
                {/* #2 */}
                <button
                  type="button"
                  disabled={!secondPlayer}
                  onClick={() => secondPlayer && onInspectPlayer?.(secondPlayer)}
                  className="flex flex-col items-center space-y-1.5 pb-1 hover:opacity-90 transition-opacity disabled:cursor-default"
                >
                  {secondPlayer ? (
                    <AvatarFrameBadge
                      name={secondPlayer.displayName}
                      frameId={secondPlayer.activeFrame}
                      skinTone={secondPlayer.avatarConfig?.skinTone}
                      hairColor={secondPlayer.avatarConfig?.hairColor}
                      outfitColor={secondPlayer.avatarConfig?.outfitColor}
                      photoUrl={secondPlayer.avatarConfig?.photoDataUrl}
                      size="sm"
                    />
                  ) : (
                    <TrophyCupGraphic rank={2} sizeClass="w-11 h-11 sm:w-12 sm:h-12" />
                  )}
                  <div className="text-[11px] font-black text-slate-300">#2</div>
                  <div className="text-xs font-bold text-amber-100 truncate max-w-full">
                    {secondPlayer ? secondPlayer.displayName : 'Challenger'}
                  </div>
                  <div className="text-[11px] font-mono-num font-bold text-amber-300 tabular-nums">
                    {secondPlayer ? getMetricValue(secondPlayer).toLocaleString() : '—'}
                  </div>
                </button>

                {/* #1 Center Grand Champion */}
                <button
                  type="button"
                  onClick={() => onInspectPlayer?.(bestPlayer)}
                  className="flex flex-col items-center space-y-1.5 -mt-2 hover:opacity-90 transition-opacity"
                >
                  <AvatarFrameBadge
                    name={bestPlayer.displayName}
                    frameId={bestPlayer.activeFrame}
                    skinTone={bestPlayer.avatarConfig?.skinTone}
                    hairColor={bestPlayer.avatarConfig?.hairColor}
                    outfitColor={bestPlayer.avatarConfig?.outfitColor}
                    photoUrl={bestPlayer.avatarConfig?.photoDataUrl}
                    size="md"
                  />
                  <div className="text-[11px] font-black text-amber-300">👑 #1</div>
                  <div className="text-sm font-extrabold text-white truncate max-w-full">
                    {bestPlayer.displayName}
                  </div>
                  <div className="text-xs font-mono-num font-extrabold text-amber-300 tabular-nums">
                    {getMetricValue(bestPlayer).toLocaleString()} {metricLabel}
                  </div>
                </button>

                {/* #3 */}
                <button
                  type="button"
                  disabled={!thirdPlayer}
                  onClick={() => thirdPlayer && onInspectPlayer?.(thirdPlayer)}
                  className="flex flex-col items-center space-y-1.5 pb-1 hover:opacity-90 transition-opacity disabled:cursor-default"
                >
                  {thirdPlayer ? (
                    <AvatarFrameBadge
                      name={thirdPlayer.displayName}
                      frameId={thirdPlayer.activeFrame}
                      skinTone={thirdPlayer.avatarConfig?.skinTone}
                      hairColor={thirdPlayer.avatarConfig?.hairColor}
                      outfitColor={thirdPlayer.avatarConfig?.outfitColor}
                      photoUrl={thirdPlayer.avatarConfig?.photoDataUrl}
                      size="sm"
                    />
                  ) : (
                    <TrophyCupGraphic rank={3} sizeClass="w-11 h-11 sm:w-12 sm:h-12" />
                  )}
                  <div className="text-[11px] font-black text-amber-500">#3</div>
                  <div className="text-xs font-bold text-amber-100 truncate max-w-full">
                    {thirdPlayer ? thirdPlayer.displayName : 'Contender'}
                  </div>
                  <div className="text-[11px] font-mono-num font-bold text-amber-300 tabular-nums">
                    {thirdPlayer ? getMetricValue(thirdPlayer).toLocaleString() : '—'}
                  </div>
                </button>
              </div>

              {/* Right Spotlight Card: BEST PLAYER */}
              <button
                type="button"
                onClick={() => onInspectPlayer?.(bestPlayer)}
                className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#3b220e] via-[#26160a] to-[#1a0f07] border border-amber-300/35 hover:border-amber-300 p-4 flex items-center gap-4 shadow-lg text-left transition-colors"
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <AvatarFrameBadge
                    name={bestPlayer.displayName}
                    frameId={bestPlayer.activeFrame}
                    skinTone={bestPlayer.avatarConfig?.skinTone}
                    hairColor={bestPlayer.avatarConfig?.hairColor}
                    outfitColor={bestPlayer.avatarConfig?.outfitColor}
                    photoUrl={bestPlayer.avatarConfig?.photoDataUrl}
                    size="md"
                  />
                  <TrophyCupGraphic rank={1} sizeClass="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                    #1 GLOBAL CHAMPION
                  </div>
                  <div className="text-2xl font-black font-mono-num text-amber-200 tabular-nums leading-tight mt-0.5">
                    {getMetricValue(bestPlayer).toLocaleString()}
                  </div>
                  <div className="text-sm font-bold text-white truncate mt-1">
                    {bestPlayer.displayName}
                  </div>
                  <div className="text-[11px] text-amber-200/75 font-mono-num truncate">
                    @{bestPlayer.username} · Room #{bestPlayer.roomId} · Tap for Profile
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Your Overall Community Rank Card */}
          {rankTab !== 'guilds' && (
            <div className="mt-4 rounded-2xl bg-[#1a1008]/95 border border-amber-300/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/40 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300">Rank</span>
                  <span className="text-sm font-black font-mono-num text-white tabular-nums leading-none">
                    #{myGlobalRank}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-white flex flex-wrap items-center gap-2">
                    <span>Your Community Rank: #{myGlobalRank} of {totalCommunityCount}</span>
                    <span className="text-[11px] font-mono-num font-bold text-amber-300 tabular-nums">
                      Top {myPercentile}%
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-100/80 font-mono-num truncate tabular-nums">
                    {myMetricValue.toLocaleString()} {metricLabel}
                    {rankTab === 'charmTotal' && myOwnRoomCharm > 0
                      ? ` · Room #${player.roomId}: ${myOwnRoomCharm.toLocaleString()} charmTotal`
                      : ''}
                    {nextHigherPlayer
                      ? ` · ${nextHigherDelta.toLocaleString()} more to pass #${myGlobalRank - 1} (${nextHigherPlayer.displayName})`
                      : ' · Leading the global community!'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onInspectPlayer?.(player);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5" />
                View My Stats
              </button>
            </div>
          )}
        </div>

        {/* Table Body: RANK | NAME | RATING | MATCHES | METRIC */}
        <div className="p-4 sm:p-5 space-y-3">
          {isAdmin && allPlayers.length < 30 && onOpenAdminPanel && (
            <div className="mb-3 p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-amber-100 font-medium">
                Admin Setup: Provision all 30 high-ranked profiles &amp; their encrypted Login Vault credentials.
              </span>
              <button
                type="button"
                onClick={() => {
                  audioFx.tap();
                  onOpenAdminPanel();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-amber-950 font-bold hover:bg-amber-300"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Open Admin Vault
              </button>
            </div>
          )}

          {rankTab !== 'guilds' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-amber-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find player rank by name, @username, or Room..."
                  aria-label="Search global leaderboard"
                  className="w-full pl-8 pr-8 py-2 rounded-xl bg-[#24160b] border border-amber-500/25 text-xs text-amber-50 placeholder:text-amber-200/45 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-amber-300/70 hover:text-white"
                    aria-label="Clear leaderboard search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {sortedPlayers.length > 30 && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setShowAllRanks((prev) => !prev);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#2a1a0e] hover:bg-[#3a2413] border border-amber-400/30 text-xs font-bold text-amber-200 whitespace-nowrap"
                >
                  {showAllRanks ? 'Show Top 30' : `Show All (${sortedPlayers.length})`}
                </button>
              )}
            </div>
          )}

          {rankTab === 'guilds' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300/80">
                <span className="col-span-2">Rank</span>
                <span className="col-span-6">Guild Family</span>
                <span className="col-span-4 text-right">Activeness</span>
              </div>
              {guilds.map((g, idx) => (
                <div
                  key={g.guildId}
                  className="grid grid-cols-12 items-center px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#2c1b0e] via-[#22150b] to-[#2c1b0e] border border-amber-500/20 text-xs sm:text-sm"
                >
                  <span className="col-span-2 font-mono-num font-black text-amber-400">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="col-span-6 min-w-0">
                    <div className="font-bold text-white truncate">{g.name}</div>
                    <div className="text-[11px] text-amber-200/65">
                      #{g.guildId} · {g.memberCount} Members
                    </div>
                  </div>
                  <span className="col-span-4 text-right font-mono-num font-bold text-amber-300 tabular-nums">
                    {g.activeness.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-12 px-3 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-300/80">
                <span className="col-span-2 sm:col-span-1">Rank</span>
                <span className="col-span-5 sm:col-span-5">Name</span>
                <span className="col-span-2 text-center hidden sm:block">Rating</span>
                <span className="col-span-2 text-center hidden sm:block">Matches</span>
                <span className="col-span-5 sm:col-span-2 text-right">{metricLabel}</span>
              </div>

              {filteredLeaderboardPlayers.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#21140a] border border-amber-500/20 text-center text-xs text-amber-200/75">
                  No community players match "{searchQuery}".
                </div>
              ) : (
                filteredLeaderboardPlayers.map((p) => {
                  const globalRank = globalRankMap.get(p.uid) ?? 1;
                  const rankStr = String(globalRank).padStart(2, '0');
                  const rating = computePlayerRating(p);
                  const isSelf = p.uid === player.uid;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        onInspectPlayer?.(p);
                      }}
                      className={`w-full text-left grid grid-cols-12 items-center gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                        globalRank <= 3
                          ? 'bg-gradient-to-r from-[#4b2a10] via-[#341e0c] to-[#4b2a10] border-amber-400/40 hover:border-amber-300'
                          : isSelf
                            ? 'bg-amber-500/20 border-amber-300/65 hover:border-amber-200'
                            : 'bg-[#21140a]/90 border-amber-500/15 hover:border-amber-400/45'
                      }`}
                    >
                      <span
                        className={`col-span-2 sm:col-span-1 font-mono-num font-black text-sm tabular-nums ${
                          globalRank <= 3
                            ? 'text-amber-300'
                            : isSelf
                              ? 'text-white'
                              : 'text-amber-100/75'
                        }`}
                      >
                        #{rankStr}
                      </span>

                      <div className="col-span-6 sm:col-span-5 flex items-center gap-2.5 min-w-0">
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
                          <div className="text-xs sm:text-sm font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{p.displayName}</span>
                            {isSelf && (
                              <span className="text-[10px] font-black text-amber-300 shrink-0">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] sm:text-[11px] font-mono-num text-amber-200/65 truncate">
                            @{p.username} · Lv.{p.level} · Room #{p.roomId}
                          </div>
                        </div>
                      </div>

                      <span className="col-span-2 text-center hidden sm:block font-mono-num font-bold text-xs text-amber-200 tabular-nums">
                        {rating}
                      </span>

                      <span className="col-span-2 text-center hidden sm:block font-mono-num font-semibold text-xs text-amber-100/80 tabular-nums">
                        {p.gamesPlayed}
                      </span>

                      <span className="col-span-4 sm:col-span-2 text-right font-mono-num font-extrabold text-xs sm:text-sm text-amber-300 tabular-nums">
                        {getMetricValue(p).toLocaleString()}
                      </span>
                    </button>
                  );
                })
              )}

              {/* Pinned Self Row when user is outside visible Top 30 */}
              {!isPlayerInVisibleList && !searchQuery.trim() && (
                <div className="pt-2 border-t border-amber-400/25">
                  <button
                    type="button"
                    onClick={() => {
                      audioFx.tap();
                      onInspectPlayer?.(player);
                    }}
                    className="w-full text-left grid grid-cols-12 items-center gap-2 px-3 py-2.5 rounded-xl border bg-amber-500/20 border-amber-300/65 hover:border-amber-200 transition-colors"
                  >
                    <span className="col-span-2 sm:col-span-1 font-mono-num font-black text-sm tabular-nums text-white">
                      #{String(myGlobalRank).padStart(2, '0')}
                    </span>
                    <div className="col-span-6 sm:col-span-5 flex items-center gap-2.5 min-w-0">
                      <AvatarFrameBadge
                        name={player.displayName}
                        frameId={player.activeFrame}
                        skinTone={player.avatarConfig?.skinTone}
                        hairColor={player.avatarConfig?.hairColor}
                        outfitColor={player.avatarConfig?.outfitColor}
                        photoUrl={player.avatarConfig?.photoDataUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{player.displayName}</span>
                          <span className="text-[10px] font-black text-amber-300 shrink-0">(You)</span>
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-mono-num text-amber-200/75 truncate">
                          @{player.username} · Lv.{player.level} · Room #{player.roomId}
                        </div>
                      </div>
                    </div>
                    <span className="col-span-2 text-center hidden sm:block font-mono-num font-bold text-xs text-amber-200 tabular-nums">
                      {computePlayerRating(player)}
                    </span>
                    <span className="col-span-2 text-center hidden sm:block font-mono-num font-semibold text-xs text-amber-100/80 tabular-nums">
                      {player.gamesPlayed}
                    </span>
                    <span className="col-span-4 sm:col-span-2 text-right font-mono-num font-extrabold text-xs sm:text-sm text-amber-300 tabular-nums">
                      {myMetricValue.toLocaleString()}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Consecutive Daily Check-In & Weekly Streak */}
      <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-amber-500" />
              <h3 className="text-lg font-bold">Daily Check-In Streak</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Consecutive daily visits earn Bonus Coins and Rare Cosmetic Shards. Resets daily at 12:00 AM IST ({liveTime.istClock12h}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <Clock className="w-3.5 h-3.5" />
              Reset 12:00 AM · {liveTime.countdownFormatted}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500">
              <Flame className="w-3.5 h-3.5" />
              Streak: {checkInStatus.effectiveStreak}/7 Days
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-500">
              <Gem className="w-3.5 h-3.5" />
              {shardBalance.toLocaleString()} Rare Shards
            </span>
            {checkInStatus.wasReset && !checkInStatus.checkedInToday && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500">
                Missed Day · Reset to Day 1
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {WEEKLY_REWARDS.map((d) => {
            const claimed = checkInStatus.effectiveClaimedDays.includes(String(d.day));
            const isNext = !checkInStatus.checkedInToday && checkInStatus.nextDay === d.day;
            return (
              <button
                key={d.day}
                type="button"
                disabled={claimed || !isNext || claimingCheckIn}
                onClick={handleClaimToday}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  claimed
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : isNext
                      ? 'border-amber-500 bg-amber-500/15 hover:bg-amber-500 hover:text-slate-950'
                      : 'border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>Day {d.day}</span>
                  {claimed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : isNext ? (
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Lock className="w-3 h-3 opacity-70" />
                  )}
                </div>
                <div className="text-xs font-bold mt-1.5 flex items-center gap-1 tabular-nums">
                  <Coins className="w-3 h-3 text-amber-500 shrink-0" />
                  +{d.coins}c
                </div>
                {d.shards > 0 && (
                  <div className="text-xs font-bold text-purple-500 flex items-center gap-1 mt-0.5 tabular-nums">
                    <Gem className="w-3 h-3 shrink-0" />
                    +{d.shards} {d.shards === 1 ? 'Shard' : 'Shards'}
                  </div>
                )}
                {d.day === 7 && (
                  <div className="text-[10px] font-semibold text-cyan-500 mt-0.5">+ Cobalt Frame</div>
                )}
                <div className="text-[11px] mt-1 opacity-80">
                  {claimed ? 'Claimed' : isNext ? (claimingCheckIn ? 'Claiming...' : 'Claim Today') : 'Locked'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily & Gaming Tasks */}
      <section className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-cyan-500" />
          <h3 className="text-lg font-bold">Daily &amp; Gaming Tasks</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {TASKS_CATALOG.map((task) => {
            const done = player.completedTasks.includes(task.id);
            return (
              <div
                key={task.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold">{task.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {task.requirementText} · +{task.rewardCoins}c · +{task.rewardExp} EXP
                  </div>
                </div>
                <button
                  type="button"
                  disabled={done}
                  onClick={() => claimTask(task)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                    done
                      ? 'bg-emerald-500/15 text-emerald-500 inline-flex items-center gap-1'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {done ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Claimed
                    </>
                  ) : (
                    'Claim'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
