import React, { useEffect, useRef } from 'react';
import { Dices, RotateCcw, Trophy } from 'lucide-react';
import {
  LUDO_TRACK_LEN,
  moveLudoTokenLive,
  rollLudoDiceLive,
  startLudoMatch,
} from '../../firebase/matchService';
import { LiveGameMatch, PlayerProfile } from '../../types/ioisplay';
import { LiveMatchShell } from './LiveMatchShell';
import { audioFx } from '../../utils/audioFx';

interface LudoPartyGameProps {
  player: PlayerProfile;
  roomId?: string;
  initialMatchId?: string;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onExit: () => void;
}

const CAMP_COLORS = ['#f59e0b', '#2563eb', '#10b981', '#ef4444'];

const LudoLiveBoard: React.FC<{
  player: PlayerProfile;
  match: LiveGameMatch;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onRematch: () => void;
  onExit: () => void;
}> = ({ player, match, onFinishRound, onRematch, onExit }) => {
  const rewardedRef = useRef(false);
  const camps = match.participantUids
    .map((uid) => match.playersMap[uid])
    .filter(Boolean)
    .sort((a, b) => a.seatOrder - b.seatOrder);

  const isMyTurn = match.status === 'playing' && match.turnUid === player.uid;
  const activeCamp = match.playersMap[match.turnUid];

  useEffect(() => {
    if (match.status === 'finished' && !rewardedRef.current) {
      rewardedRef.current = true;
      const didWin = match.winnerUid === player.uid;
      if (didWin) audioFx.victory();
      onFinishRound(didWin ? 200 : 70, didWin ? 120 : 45, 35, didWin);
    }
  }, [match.status, match.winnerUid, player.uid, onFinishRound]);

  const handleRoll = async () => {
    if (!isMyTurn || match.hasRolled) return;
    audioFx.dice();
    await rollLudoDiceLive(player, match.matchId);
  };

  const handleMove = async (tokenIdx: number) => {
    if (!isMyTurn || !match.hasRolled) return;
    audioFx.tap();
    const res = await moveLudoTokenLive(player, match.matchId, tokenIdx);
    if (res.captured) audioFx.gift();
    if (res.won) audioFx.victory();
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono-num text-amber-500 font-semibold">
            Live Ludo Table {match.matchId} · {camps.length} Real Players
          </div>
          <div className="text-sm font-medium mt-0.5">{match.statusText}</div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          Exit Match
        </button>
      </div>

      {match.status === 'finished' ? (
        <div className="py-8 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
          <h4 className="text-xl font-bold">{match.winnerName} Wins Live Ludo Rainaksh!</h4>
          <p className="text-sm text-slate-500">EXP &amp; Coins synced to all participants.</p>
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            New Live Table
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {camps.map((camp, cIdx) => {
              const isTurn = match.turnUid === camp.uid;
              const isMe = camp.uid === player.uid;
              return (
                <div
                  key={camp.uid}
                  className={`p-4 rounded-xl border ${
                    isTurn
                      ? 'border-amber-500 bg-amber-500/5'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: CAMP_COLORS[cIdx % 4] }}
                      />
                      <span className="font-semibold text-sm">
                        {camp.name} {isMe ? '(You)' : ''}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      Home {camp.tokens.filter((t) => t >= LUDO_TRACK_LEN).length}/4
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {camp.tokens.map((pos, tIdx) => {
                      const canClick =
                        isMe &&
                        isMyTurn &&
                        match.hasRolled &&
                        ((pos === -1 && match.diceValue === 6) || (pos >= 0 && pos < LUDO_TRACK_LEN));
                      return (
                        <button
                          key={tIdx}
                          type="button"
                          disabled={!canClick}
                          onClick={() => handleMove(tIdx)}
                          className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition-transform tabular-nums ${
                            canClick
                              ? 'border-amber-500 bg-amber-500 text-slate-950 hover:scale-105 cursor-pointer'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 opacity-85'
                          }`}
                        >
                          {pos === -1 ? 'Base' : pos >= LUDO_TRACK_LEN ? 'Home' : `Tile ${pos}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center text-xl font-bold font-mono-num">
                {match.diceValue}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Active Turn:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {activeCamp?.name || 'Waiting'}
                </strong>
              </div>
            </div>
            <button
              type="button"
              disabled={!isMyTurn || match.hasRolled}
              onClick={handleRoll}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm disabled:opacity-40 hover:bg-amber-400 transition-colors"
            >
              <Dices className="w-4 h-4" />
              {isMyTurn ? (match.hasRolled ? 'Pick Token' : 'Roll Dice') : 'Wait Turn'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const LudoPartyGame: React.FC<LudoPartyGameProps> = ({
  player,
  roomId = '',
  initialMatchId = '',
  onFinishRound,
  onExit,
}) => {
  return (
    <LiveMatchShell
      player={player}
      gameType="LUDO"
      title="Live Ludo Party Rainaksh"
      subtitle="2 to 4 real live players — roll 6 to launch tokens, capture rivals, and race home!"
      minPlayers={2}
      maxPlayers={4}
      roomId={roomId}
      initialMatchId={initialMatchId}
      onStartMatch={(m) => startLudoMatch(m)}
      onExit={onExit}
    >
      {(match, resetToLobby) => (
        <LudoLiveBoard
          player={player}
          match={match}
          onFinishRound={onFinishRound}
          onRematch={resetToLobby}
          onExit={onExit}
        />
      )}
    </LiveMatchShell>
  );
};
