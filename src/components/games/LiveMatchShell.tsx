import React, { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Copy, Crown, Megaphone, Play, Plus, Radio, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  broadcastMatchInvite,
  createLiveMatch,
  joinLiveMatch,
  leaveLiveMatch,
} from '../../firebase/matchService';
import { LiveGameMatch, PartyGameType, PlayerProfile } from '../../types/ioisplay';
import { AvatarFrameBadge } from '../AvatarFrameBadge';
import { getAppBaseUrl } from '../../utils/appUrl';
import { audioFx } from '../../utils/audioFx';
import { copyToClipboard } from '../../utils/clipboard';

interface LiveMatchShellProps {
  player: PlayerProfile;
  gameType: Exclude<PartyGameType, 'NONE'>;
  title: string;
  subtitle: string;
  minPlayers: number;
  maxPlayers: number;
  roomId?: string;
  initialMatchId?: string;
  onStartMatch: (match: LiveGameMatch) => Promise<void>;
  onExit: () => void;
  children: (match: LiveGameMatch, resetToLobby: () => void) => React.ReactNode;
}

export const LiveMatchShell: React.FC<LiveMatchShellProps> = ({
  player,
  gameType,
  title,
  subtitle,
  minPlayers,
  maxPlayers,
  roomId = '',
  initialMatchId = '',
  onStartMatch,
  onExit,
  children,
}) => {
  const [openMatches, setOpenMatches] = useState<LiveGameMatch[]>([]);
  const [activeMatchId, setActiveMatchId] = useState(initialMatchId);
  const [activeMatch, setActiveMatch] = useState<LiveGameMatch | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (initialMatchId) {
      setActiveMatchId(initialMatchId);
      joinLiveMatch(player, initialMatchId).catch(() => {});
    }
  }, [initialMatchId, player.uid]);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'game_matches'), where('status', 'in', ['waiting', 'playing']), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LiveGameMatch)
          .filter((m) => m.gameType === gameType && (!roomId || m.roomId === roomId));
        setOpenMatches(list);

        if (activeMatchId) {
          const found = snap.docs
            .map((d) => d.data() as LiveGameMatch)
            .find((m) => m.matchId === activeMatchId);
          if (found) setActiveMatch(found);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'game_matches')
    );
    return unsub;
  }, [gameType, roomId, activeMatchId]);

  // Subscribe directly to activeMatchId doc so waiting, playing, and finished states update cleanly
  useEffect(() => {
    if (!activeMatchId) {
      setActiveMatch(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'game_matches', activeMatchId),
      (snap) => {
        if (snap.exists()) {
          setActiveMatch(snap.data() as LiveGameMatch);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `game_matches/${activeMatchId}`)
    );
    return unsub;
  }, [activeMatchId]);

  const handleCreate = async () => {
    setBusy(true);
    setNotice('');
    try {
      const id = await createLiveMatch(player, gameType, roomId);
      audioFx.tap();
      setActiveMatchId(id);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (matchId: string) => {
    setBusy(true);
    setNotice('');
    try {
      const res = await joinLiveMatch(player, matchId);
      if (!res.ok) {
        audioFx.error();
        setNotice(res.error || 'Could not join live table.');
        return;
      }
      audioFx.tap();
      setActiveMatchId(matchId.trim());
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveLobby = async () => {
    if (activeMatchId) {
      await leaveLiveMatch(player, activeMatchId);
    }
    setActiveMatchId('');
    setActiveMatch(null);
  };

  const handleCopyInvite = async (matchId: string) => {
    const url = `${getAppBaseUrl()}?match=${matchId}`;
    const copied = await copyToClipboard(url);
    setNotice(copied ? `Copied invite link for Table ${matchId}!` : `Share Table ID: ${matchId}`);
    window.setTimeout(() => setNotice(''), 2500);
  };

  const handleBroadcast = async (match: LiveGameMatch) => {
    await broadcastMatchInvite(player, match);
    audioFx.coin();
    setNotice(`Invite posted to Global Chat for Table ${match.matchId}!`);
    window.setTimeout(() => setNotice(''), 2500);
  };

  // Active Match Playing or Finished -> Hand over to game board
  if (activeMatch && (activeMatch.status === 'playing' || activeMatch.status === 'finished')) {
    return (
      <>
        {children(activeMatch, () => {
          setActiveMatchId('');
          setActiveMatch(null);
        })}
      </>
    );
  }

  // Waiting Room Table (Real Live Players Seating)
  if (activeMatch && activeMatch.status === 'waiting') {
    const playersList = Object.values(activeMatch.playersMap).sort(
      (a, b) => a.seatOrder - b.seatOrder
    );
    const isHost = activeMatch.hostUid === player.uid;
    const canStart = playersList.length >= minPlayers;

    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono-num text-emerald-500 font-semibold">
              <Radio className="w-3.5 h-3.5" />
              LIVE TABLE · {activeMatch.matchId} · {playersList.length}/{activeMatch.maxPlayers} PLAYERS
            </div>
            <h3 className="text-xl font-bold mt-0.5">{title} — Live Waiting Table</h3>
          </div>
          <button
            type="button"
            onClick={handleLeaveLobby}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Leave Table
          </button>
        </div>

        {/* Live Seated Real Players */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: Math.min(maxPlayers, 8) }, (_, idx) => {
            const p = playersList[idx];
            return (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border flex flex-col items-center text-center gap-2 ${
                  p
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-950/40'
                }`}
              >
                {p ? (
                  <>
                    <AvatarFrameBadge name={p.name} frameId={p.frame} size="md" />
                    <div className="w-full min-w-0">
                      <div className="text-xs font-semibold truncate flex items-center justify-center gap-1">
                        {p.uid === activeMatch.hostUid && (
                          <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                        )}
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500">{p.code}</div>
                    </div>
                  </>
                ) : (
                  <div className="py-4 text-xs text-slate-400">Open Live Seat</div>
                )}
              </div>
            );
          })}
        </div>

        {notice && <div className="text-xs text-emerald-500 font-medium">{notice}</div>}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleBroadcast(activeMatch)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-amber-500 hover:text-slate-950 transition-colors"
            >
              <Megaphone className="w-3.5 h-3.5" />
              Invite Live Players (Global Chat)
            </button>
            <button
              type="button"
              onClick={() => handleCopyInvite(activeMatch.matchId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Match Link
            </button>
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onStartMatch(activeMatch);
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm disabled:opacity-45 hover:bg-amber-400 transition-colors"
            >
              <Play className="w-4 h-4" />
              {canStart
                ? `Start Live Match (${playersList.length} Players)`
                : `Need ${minPlayers - playersList.length} more real player(s)`}
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              Waiting for host ({activeMatch.hostName}) to start...
            </span>
          )}
        </div>
      </div>
    );
  }

  // Live Matchmaking Lobby
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold">{title}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          Back
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Open Live Table
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (joinCode.trim()) handleJoin(joinCode.trim().toUpperCase());
          }}
          className="flex items-center gap-2 flex-1 min-w-[220px] max-w-xs"
        >
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
            placeholder="Enter Match Code (e.g. M482910)"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
          />
          <button
            type="submit"
            disabled={busy || !joinCode.trim()}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold disabled:opacity-45"
          >
            Join
          </button>
        </form>
      </div>

      {notice && <div className="text-xs text-amber-500 font-medium">{notice}</div>}

      <div className="space-y-2.5">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Open Real-Player Tables ({openMatches.length})
        </div>
        {openMatches.length === 0 ? (
          <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
            No open tables right now. Click &ldquo;Open Live Table&rdquo; and invite friends from Global Chat or via link!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {openMatches.map((m) => (
              <div
                key={m.matchId}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono-num">
                    <span className="text-amber-500 font-semibold">{m.matchId}</span>
                    <span className="text-emerald-500">· {m.status === 'waiting' ? 'Waiting' : 'In Progress'}</span>
                  </div>
                  <div className="text-sm font-semibold mt-0.5">Host: {m.hostName}</div>
                  <div className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5 tabular-nums">
                    <Users className="w-3.5 h-3.5" />
                    {m.participantUids.length}/{m.maxPlayers} Live Players
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleJoin(m.matchId)}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400"
                >
                  {m.participantUids.includes(player.uid) ? 'Rejoin' : 'Join Live'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
