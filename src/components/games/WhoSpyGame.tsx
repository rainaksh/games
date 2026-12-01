import React, { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Eye, EyeOff, RotateCcw, Send, Trophy } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  castSpyVote,
  startWhoSpyMatch,
  submitSpyClue,
} from '../../firebase/matchService';
import { LiveGameMatch, MatchSecret, PlayerProfile } from '../../types/ioisplay';
import { LiveMatchShell } from './LiveMatchShell';
import { audioFx } from '../../utils/audioFx';

interface WhoSpyGameProps {
  player: PlayerProfile;
  roomId?: string;
  initialMatchId?: string;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onExit: () => void;
}

const WhoSpyLiveBoard: React.FC<{
  player: PlayerProfile;
  match: LiveGameMatch;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onRematch: () => void;
  onExit: () => void;
}> = ({ player, match, onFinishRound, onRematch, onExit }) => {
  const [secret, setSecret] = useState<MatchSecret | null>(null);
  const [revealSecret, setRevealSecret] = useState(true);
  const [clueInput, setClueInput] = useState('');
  const rewardedRef = useRef(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'game_matches', match.matchId, 'secrets', player.uid),
      (snap) => {
        if (snap.exists()) setSecret(snap.data() as MatchSecret);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `game_matches/${match.matchId}/secrets/${player.uid}`)
    );
    return unsub;
  }, [match.matchId, player.uid]);

  useEffect(() => {
    if (match.status === 'finished' && !rewardedRef.current) {
      rewardedRef.current = true;
      const isSpy = Boolean(secret?.isSpy);
      const civiliansWon = match.winnerName === 'Civilians';
      const didWin = isSpy ? !civiliansWon : civiliansWon;
      if (didWin) audioFx.victory();
      onFinishRound(didWin ? 190 : 65, didWin ? 115 : 45, 35, didWin);
    }
  }, [match.status, match.winnerName, secret?.isSpy, onFinishRound]);

  const playersList = match.participantUids
    .map((uid) => match.playersMap[uid])
    .filter(Boolean)
    .sort((a, b) => a.seatOrder - b.seatOrder);

  const meState = match.playersMap[player.uid];
  const myClue = match.cluesMap[player.uid] || '';
  const myVote = match.votesMap[player.uid] || '';

  const handleClueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clueInput.trim() || meState?.eliminated) return;
    const text = clueInput;
    setClueInput('');
    await submitSpyClue(player, match.matchId, text);
    audioFx.tap();
  };

  const handleVote = async (targetUid: string) => {
    if (meState?.eliminated || myVote || targetUid === player.uid) return;
    audioFx.tap();
    await castSpyVote(player, match.matchId, targetUid);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">
            Your Private Word:{' '}
            <span className="text-amber-500 font-mono-num">
              {revealSecret ? secret?.word || 'Dealing...' : '••••••'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setRevealSecret((v) => !v)}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
            aria-label="Toggle secret word"
          >
            {revealSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          Exit
        </button>
      </div>

      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
        Table {match.matchId} · Round {match.round} · Phase: <strong className="text-amber-500 uppercase">{match.phase}</strong> — {match.statusText}
      </div>

      {match.status === 'finished' ? (
        <div className="py-8 text-center space-y-3">
          <Trophy className="w-10 h-10 mx-auto text-amber-500" />
          <h4 className="text-xl font-bold">{match.winnerName} Win!</h4>
          <p className="text-sm text-slate-500">{match.statusText}</p>
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            New Live Case
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {match.phase === 'clue' && !meState?.eliminated && !myClue && (
            <form onSubmit={handleClueSubmit} className="flex gap-2">
              <input
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value)}
                maxLength={80}
                placeholder="Type a subtle 1-line clue for your word..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
              >
                <Send className="w-4 h-4" />
                Submit Clue
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {playersList.map((p) => {
              const clue = match.cluesMap[p.uid];
              const canVote =
                match.phase === 'vote' &&
                !p.eliminated &&
                !meState?.eliminated &&
                !myVote &&
                p.uid !== player.uid;
              return (
                <div
                  key={p.uid}
                  className={`p-4 rounded-xl border ${
                    p.eliminated
                      ? 'opacity-45 border-slate-200 dark:border-slate-800'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-sm">
                      {p.name} {p.uid === player.uid ? '(You)' : ''}
                    </span>
                    {match.phase === 'vote' && (
                      <button
                        type="button"
                        disabled={!canVote}
                        onClick={() => handleVote(p.uid)}
                        className="px-3 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white disabled:opacity-40 transition-colors"
                      >
                        {p.eliminated
                          ? 'Eliminated'
                          : myVote === p.uid
                            ? 'Voted'
                            : 'Vote Spy'}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Clue: {clue ? `"${clue}"` : 'Thinking...'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const WhoSpyGame: React.FC<WhoSpyGameProps> = ({
  player,
  roomId = '',
  initialMatchId = '',
  onFinishRound,
  onExit,
}) => {
  return (
    <LiveMatchShell
      player={player}
      gameType="WHO_SPY"
      title="Live Who's the Spy?"
      subtitle="3 to 8 real players — each player receives an encrypted-private word card, drops clues, and votes!"
      minPlayers={3}
      maxPlayers={8}
      roomId={roomId}
      initialMatchId={initialMatchId}
      onStartMatch={(m) => startWhoSpyMatch(m)}
      onExit={onExit}
    >
      {(match, resetToLobby) => (
        <WhoSpyLiveBoard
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
