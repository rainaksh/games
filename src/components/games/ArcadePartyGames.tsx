import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Eye,
  Mic,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { LiveGameMatch, PartyGameType, PlayerProfile } from '../../types/ioisplay';
import { updateArcadeMatchState } from '../../firebase/matchService';
import { LiveMatchShell } from './LiveMatchShell';
import { audioFx } from '../../utils/audioFx';

interface MiniGameProps {
  player: PlayerProfile;
  initialMatchId?: string;
  roomId?: string;
  onFinishRound: (
    coins: number,
    exp: number,
    activeness: number,
    won: boolean,
    gameType: PartyGameType
  ) => Promise<void>;
  onExit: () => void;
  onEnterVoiceRoom?: () => void;
}

interface BoardProps extends MiniGameProps {
  liveMatch?: LiveGameMatch;
}

function safeParseState<T>(raw?: string): Partial<T> {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Partial<T>;
  } catch {
    return {};
  }
}

interface ArcadeLiveWrapperProps {
  player: PlayerProfile;
  gameType: Exclude<PartyGameType, 'NONE'>;
  title: string;
  subtitle: string;
  initialMatchId?: string;
  roomId?: string;
  initialCustomState?: string;
  onExit: () => void;
  children: (liveMatch?: LiveGameMatch, resetToLobby?: () => void) => React.ReactNode;
}

const ArcadeLiveWrapper: React.FC<ArcadeLiveWrapperProps> = ({
  player,
  gameType,
  title,
  subtitle,
  initialMatchId = '',
  roomId = '',
  initialCustomState = '{}',
  onExit,
  children,
}) => {
  const [playMode, setPlayMode] = useState<'solo' | 'multiplayer'>(
    initialMatchId ? 'multiplayer' : 'solo'
  );

  useEffect(() => {
    if (initialMatchId) setPlayMode('multiplayer');
  }, [initialMatchId]);

  if (playMode === 'multiplayer') {
    return (
      <div className="space-y-3">
        {!initialMatchId && (
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-500" />
              Live Cross-Device Table Mode (1–8 Players)
            </span>
            <button
              type="button"
              onClick={() => setPlayMode('solo')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Switch to Quick Solo
            </button>
          </div>
        )}
        <LiveMatchShell
          player={player}
          gameType={gameType}
          title={title}
          subtitle={subtitle}
          minPlayers={1}
          maxPlayers={8}
          roomId={roomId}
          initialMatchId={initialMatchId}
          onExit={onExit}
          onStartMatch={async (match) => {
            await updateArcadeMatchState(match.matchId, {
              status: 'playing',
              phase: 'arcade',
              round: 1,
              customState: initialCustomState,
              statusText: `${title} live with ${match.participantUids.length} player(s)!`,
            });
          }}
        >
          {(liveMatch, resetToLobby) => {
            const ranked = Object.values(liveMatch.playersMap).sort(
              (a, b) => b.score - a.score || a.seatOrder - b.seatOrder
            );
            return (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[11px] font-mono-num font-bold">
                      TABLE {liveMatch.matchId}
                    </span>
                    {ranked.map((p) => (
                      <span
                        key={p.uid}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          p.uid === player.uid
                            ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-200'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {p.uid === liveMatch.winnerUid && (
                          <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                        )}
                        <span className="truncate max-w-[90px]">{p.name}</span>
                        <span className="font-mono-num text-amber-600 dark:text-amber-400">
                          {p.score}
                        </span>
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={resetToLobby}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Table Lobby
                  </button>
                </div>

                {liveMatch.status === 'finished' && liveMatch.winnerName && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-amber-700 dark:text-amber-200">
                    <span className="flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      Table Winner: {liveMatch.winnerName} · {liveMatch.statusText}
                    </span>
                    <button
                      type="button"
                      onClick={resetToLobby}
                      className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                    >
                      New Table
                    </button>
                  </div>
                )}

                {children(liveMatch, resetToLobby)}
              </div>
            );
          }}
        </LiveMatchShell>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Playing Quick Solo · Want real multiplayer with friends across devices?
        </span>
        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            setPlayMode('multiplayer');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
        >
          <Users className="w-3.5 h-3.5" />
          Host / Join Live Table
        </button>
      </div>
      {children(undefined)}
    </div>
  );
};

// ==========================================
// 1. TRICKSTER'S CAFE (Tactical Card Bluff Duel)
// ==========================================
interface CafeCard {
  id: string;
  label: string;
  power: number;
  suit: '♠' | '♥' | '♦' | '♣';
}

const CAFE_DECK: CafeCard[] = [
  { id: 'c1', label: 'A', power: 14, suit: '♠' },
  { id: 'c2', label: 'K', power: 13, suit: '♥' },
  { id: 'c3', label: 'Q', power: 12, suit: '♦' },
  { id: 'c4', label: 'J', power: 11, suit: '♣' },
  { id: 'c5', label: '10', power: 10, suit: '♠' },
  { id: 'c6', label: '9', power: 9, suit: '♥' },
  { id: 'c7', label: '8', power: 8, suit: '♦' },
  { id: 'c8', label: '7', power: 7, suit: '♣' },
];

const CafeBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const [hand, setHand] = useState<CafeCard[]>([]);
  const [dealerCards, setDealerCards] = useState<CafeCard[]>([]);
  const [round, setRound] = useState(1);
  const [myScore, setMyScore] = useState(0);
  const [dealerScore, setDealerScore] = useState(0);
  const [bluffActive, setBluffActive] = useState(false);
  const [log, setLog] = useState(
    'Pick a card to play against the Cafe Trickster. Toggle Bluff 2x before playing!'
  );
  const [finished, setFinished] = useState(false);

  const initMatch = () => {
    const shuffled = [...CAFE_DECK].sort(() => Math.random() - 0.5);
    setHand(shuffled.slice(0, 4));
    setDealerCards(shuffled.slice(4, 8));
    setRound(1);
    setMyScore(0);
    setDealerScore(0);
    setBluffActive(false);
    setFinished(false);
    setLog('Round 1 of 4: Pick a card or raise with Bluff 2x!');
  };

  useEffect(() => {
    initMatch();
  }, [liveMatch?.matchId]);

  const playCard = async (card: CafeCard) => {
    if (finished || dealerCards.length === 0) return;
    const synced = safeParseState<{ dealerPowers?: number[] }>(liveMatch?.customState);
    const dealerCard =
      liveMatch && synced.dealerPowers && synced.dealerPowers[round - 1]
        ? CAFE_DECK.find((c) => c.power === synced.dealerPowers![round - 1]) || dealerCards[0]
        : dealerCards[0];
    const remainingDealer = dealerCards.slice(1);
    const remainingHand = hand.filter((c) => c.id !== card.id);
    const mult = bluffActive ? 2 : 1;

    let nextMy = myScore;
    let nextDealer = dealerScore;
    let nextLog = '';
    if (card.power >= dealerCard.power) {
      nextMy += 1 * mult;
      audioFx.coin();
      nextLog = `You played ${card.label}${card.suit} vs Dealer's ${dealerCard.label}${dealerCard.suit} — Trick won! (+${mult} pt)`;
    } else {
      nextDealer += 1 * mult;
      audioFx.tap();
      nextLog = `Dealer's ${dealerCard.label}${dealerCard.suit} beat your ${card.label}${card.suit} (+${mult} pt to Dealer).`;
    }

    setLog(nextLog);
    setHand(remainingHand);
    setDealerCards(remainingDealer);
    setMyScore(nextMy);
    setDealerScore(nextDealer);
    setBluffActive(false);

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: nextMy, throwsUsed: round } } : {}),
      };
      const isLast = round >= 4 || remainingHand.length === 0;
      const everyoneDone =
        isLast &&
        liveMatch.participantUids.every(
          (u) => u === player.uid || (nextPlayers[u]?.throwsUsed || 0) >= 4
        );
      if (everyoneDone) {
        const top = Object.values(nextPlayers).sort((a, b) => b.score - a.score)[0];
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: top?.uid || player.uid,
          winnerName: top?.name || player.displayName,
          statusText: `${top?.name} won Trickster's Cafe (${top?.score} tricks)!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          statusText: `${player.displayName}: ${nextMy} tricks (Round ${round}/4)`,
        });
      }
    }

    if (round >= 4 || remainingHand.length === 0) {
      setFinished(true);
      const won = nextMy >= nextDealer;
      if (won) audioFx.victory();
      await onFinishRound(won ? 140 : 45, won ? 65 : 25, won ? 30 : 12, won, 'TRICKSTER_CAFE');
    } else {
      setRound((r) => r + 1);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-950 via-stone-900 to-amber-900 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold">Trickster&apos;s Cafe</h3>
          <p className="text-xs text-amber-200/80">
            {player.displayName} vs Cafe Trickster · Round {Math.min(round, 4)}/4
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="p-3 rounded-xl bg-black/30 border border-amber-400/20">
          <div className="text-xs text-amber-200">Your Tricks</div>
          <div className="text-2xl font-extrabold tabular-nums">{myScore}</div>
        </div>
        <div className="p-3 rounded-xl bg-black/30 border border-amber-400/20">
          <div className="text-xs text-amber-200">Dealer Tricks</div>
          <div className="text-2xl font-extrabold tabular-nums">{dealerScore}</div>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-black/35 border border-amber-300/20 text-xs text-amber-100">
        {log}
      </div>

      {!finished ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-200">Your Cafe Hand</span>
            <button
              type="button"
              onClick={() => {
                audioFx.tap();
                setBluffActive((b) => !b);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                bluffActive
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 text-amber-200 hover:bg-white/20'
              }`}
            >
              <Zap className="w-3.5 h-3.5 inline mr-1" />
              {bluffActive ? 'Bluff 2x Armed!' : 'Arm Bluff 2x'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {hand.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => void playCard(card)}
                className="h-24 rounded-xl bg-white text-slate-900 border-2 border-amber-300 shadow hover:-translate-y-1 transition-transform flex flex-col items-center justify-center font-extrabold cursor-pointer"
              >
                <span
                  className={`text-xl ${
                    card.suit === '♥' || card.suit === '♦' ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {card.label}
                </span>
                <span
                  className={`text-lg ${
                    card.suit === '♥' || card.suit === '♦' ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {card.suit}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-black/40 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-amber-300">
              {myScore >= dealerScore ? 'You Outsmarted the Trickster!' : 'Dealer Took the Pot'}
            </div>
            <div className="text-xs text-amber-100/80">
              Earned {myScore >= dealerScore ? '+140 Coins & +65 EXP' : '+45 Coins & +25 EXP'}
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={initMatch}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Play Again
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const TrickstersCafeGame: React.FC<MiniGameProps> = (props) => {
  const defaultDealerPowers = useMemo(() => [11, 9, 13, 8], []);
  return (
    <ArcadeLiveWrapper
      player={props.player}
      gameType="TRICKSTER_CAFE"
      title="Trickster's Cafe"
      subtitle="Play synchronized tactical card bluff rounds against rivals across devices!"
      initialMatchId={props.initialMatchId}
      roomId={props.roomId}
      initialCustomState={JSON.stringify({ dealerPowers: defaultDealerPowers })}
      onExit={props.onExit}
    >
      {(liveMatch) => <CafeBoard {...props} liveMatch={liveMatch} />}
    </ArcadeLiveWrapper>
  );
};

// ==========================================
// 2. HIDE AND SEEK (6-Room Stealth Hunt)
// ==========================================
const HIDE_SPOTS = ['Locker', 'Curtains', 'Closet', 'Kitchen', 'Balcony', 'Attic'];

const HideSeekBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const [role, setRole] = useState<'HIDER' | 'SEEKER'>('HIDER');
  const [round, setRound] = useState(1);
  const [points, setPoints] = useState(0);
  const [status, setStatus] = useState('Choose a hiding spot before the Seeker enters!');
  const [revealedSpot, setRevealedSpot] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const resetGame = (nextRole: 'HIDER' | 'SEEKER' = role) => {
    setRole(nextRole);
    setRound(1);
    setPoints(0);
    setRevealedSpot(null);
    setFinished(false);
    setStatus(
      nextRole === 'HIDER'
        ? 'Pick a room to hide! Survive 4 sweeps to win.'
        : 'Pick where the sneaky target is hiding!'
    );
  };

  useEffect(() => {
    resetGame(role);
  }, [liveMatch?.matchId]);

  const handlePickSpot = async (idx: number) => {
    if (finished) return;
    const synced = safeParseState<{ roundSpots?: number[] }>(liveMatch?.customState);
    const cpuPick =
      liveMatch && synced.roundSpots && typeof synced.roundSpots[round - 1] === 'number'
        ? synced.roundSpots[round - 1]
        : Math.floor(Math.random() * HIDE_SPOTS.length);
    setRevealedSpot(cpuPick);

    let gained = 0;
    if (role === 'HIDER') {
      if (idx !== cpuPick) {
        gained = 1;
        audioFx.coin();
        setStatus(`Safe in ${HIDE_SPOTS[idx]}! Seeker checked ${HIDE_SPOTS[cpuPick]}.`);
      } else {
        audioFx.error();
        setStatus(`Caught in ${HIDE_SPOTS[idx]}!`);
      }
    } else {
      if (idx === cpuPick) {
        gained = 2;
        audioFx.coin();
        setStatus(`Found the target hiding in ${HIDE_SPOTS[idx]}! (+2 pts)`);
      } else {
        audioFx.tap();
        setStatus(`Empty ${HIDE_SPOTS[idx]}... footsteps heard near ${HIDE_SPOTS[cpuPick]}!`);
      }
    }

    const nextPts = points + gained;
    setPoints(nextPts);

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: nextPts, throwsUsed: round } } : {}),
      };
      const everyoneDone =
        round >= 4 &&
        liveMatch.participantUids.every(
          (u) => u === player.uid || (nextPlayers[u]?.throwsUsed || 0) >= 4
        );
      if (everyoneDone) {
        const top = Object.values(nextPlayers).sort((a, b) => b.score - a.score)[0];
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: top?.uid || player.uid,
          winnerName: top?.name || player.displayName,
          statusText: `${top?.name} won Hide And Seek (${top?.score} pts)!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          statusText: `${player.displayName} scored ${nextPts} pts in Sweep ${round}/4`,
        });
      }
    }

    if (round >= 4) {
      setFinished(true);
      const won = nextPts >= 2;
      if (won) audioFx.victory();
      await onFinishRound(won ? 130 : 40, won ? 60 : 20, won ? 28 : 10, won, 'HIDE_SEEK');
    } else {
      setRound((r) => r + 1);
    }
  };

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-cyan-950 via-slate-900 to-teal-900 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold">Hide And Seek</h3>
          <p className="text-xs text-cyan-200/80">
            Round {Math.min(round, 4)}/4 · Score {points} pts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetGame('HIDER')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              role === 'HIDER' ? 'bg-cyan-400 text-slate-950' : 'bg-white/10'
            }`}
          >
            Hider
          </button>
          <button
            type="button"
            onClick={() => resetGame('SEEKER')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              role === 'SEEKER' ? 'bg-cyan-400 text-slate-950' : 'bg-white/10'
            }`}
          >
            Seeker
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-black/35 border border-cyan-400/20 text-xs text-cyan-100">
        {status}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {HIDE_SPOTS.map((spot, idx) => (
          <button
            key={spot}
            type="button"
            disabled={finished}
            onClick={() => void handlePickSpot(idx)}
            className={`p-4 rounded-xl border text-left transition-all hover:scale-[1.02] disabled:opacity-60 cursor-pointer ${
              revealedSpot === idx
                ? 'border-amber-400 bg-amber-500/20'
                : 'border-cyan-400/30 bg-white/5 hover:bg-cyan-500/20'
            }`}
          >
            <Eye className="w-4 h-4 text-cyan-300 mb-1.5" />
            <div className="text-sm font-bold">{spot}</div>
            <div className="text-[11px] text-cyan-200/75">
              {role === 'HIDER' ? 'Hide here' : 'Search room'}
            </div>
          </button>
        ))}
      </div>

      {finished && (
        <div className="p-4 rounded-xl bg-black/40 border border-cyan-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-cyan-300">
              {points >= 2 ? 'Stealth Master Victory!' : 'Good Attempt!'}
            </div>
            <div className="text-xs text-cyan-100/80">
              Earned {points >= 2 ? '+130 Coins & +60 EXP' : '+40 Coins & +20 EXP'}
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={() => resetGame(role)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Play Again
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const HideAndSeekGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="HIDE_SEEK"
    title="Hide And Seek"
    subtitle="Compete across 4 synced stealth sweeps on the 6-room map!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ roundSpots: [1, 4, 0, 5] })}
    onExit={props.onExit}
  >
    {(liveMatch) => <HideSeekBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);

// ==========================================
// 3. SPACE WEREWOLF (Starship Deduction)
// ==========================================
interface CrewMember {
  id: string;
  name: string;
  suit: string;
  clue: string;
}

const CREW_LIST: CrewMember[] = [
  { id: 'astra', name: 'Astro', suit: '#38bdf8', clue: 'Calibrated Nav Console at 02:14.' },
  { id: 'nova', name: 'Nova', suit: '#f43f5e', clue: 'Spotted scratch marks near Reactor.' },
  { id: 'orion', name: 'Orion', suit: '#eab308', clue: 'Fixed O2 Filter during blackout.' },
  { id: 'lyra', name: 'Lyra', suit: '#10b981', clue: 'Heard howling inside Medbay vent.' },
];

const SpaceBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const synced = safeParseState<{ imposterIdx?: number }>(liveMatch?.customState);
  const [localImposterIdx, setLocalImposterIdx] = useState(() =>
    Math.floor(Math.random() * CREW_LIST.length)
  );
  const imposterIdx =
    liveMatch && typeof synced.imposterIdx === 'number'
      ? synced.imposterIdx % CREW_LIST.length
      : localImposterIdx;
  const [tasksDone, setTasksDone] = useState(0);
  const [result, setResult] = useState<'PLAYING' | 'WON' | 'LOST'>('PLAYING');
  const [votedId, setVotedId] = useState('');

  const reset = () => {
    setLocalImposterIdx(Math.floor(Math.random() * CREW_LIST.length));
    setTasksDone(0);
    setResult('PLAYING');
    setVotedId('');
  };

  useEffect(() => {
    reset();
  }, [liveMatch?.matchId]);

  const completeTask = async () => {
    if (result !== 'PLAYING') return;
    audioFx.tap();
    const next = Math.min(3, tasksDone + 1);
    setTasksDone(next);
    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      if (curPlayer) {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: {
            ...liveMatch.playersMap,
            [player.uid]: { ...curPlayer, score: next * 30 },
          },
        });
      }
    }
  };

  const handleEject = async (member: CrewMember, idx: number) => {
    if (result !== 'PLAYING') return;
    setVotedId(member.id);
    const won = idx === imposterIdx;
    setResult(won ? 'WON' : 'LOST');
    if (won) audioFx.victory();
    else audioFx.error();
    const bonus = tasksDone >= 3 ? 35 : 0;

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer
          ? { [player.uid]: { ...curPlayer, score: (won ? 200 : 40) + tasksDone * 30 } }
          : {}),
      };
      if (won) {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: player.uid,
          winnerName: player.displayName,
          statusText: `${player.displayName} ejected the Space Werewolf (${member.name})!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          votesMap: { ...(liveMatch.votesMap || {}), [player.uid]: member.id },
          statusText: `${player.displayName} voted ${member.name}.`,
        });
      }
    }

    await onFinishRound(
      (won ? 150 : 45) + bonus,
      won ? 75 : 25,
      won ? 35 : 15,
      won,
      'SPACE_WEREWOLF'
    );
  };

  const imposter = CREW_LIST[imposterIdx];

  return (
    <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold">Space Werewolf</h3>
          <p className="text-xs text-indigo-200/80">
            Complete station checks ({tasksDone}/3) &amp; eject the Space Werewolf!
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-black/35 border border-indigo-400/20">
        <div className="text-xs text-indigo-100">
          Hint: The Werewolf often claims a false alibi around{' '}
          <span className="font-bold text-amber-300">
            {imposter.clue.includes('Reactor')
              ? 'Medbay or O2'
              : imposter.clue.includes('Nav')
                ? 'Nav Console'
                : 'Ship Vents'}
          </span>
          .
        </div>
        <button
          type="button"
          disabled={tasksDone >= 3 || result !== 'PLAYING'}
          onClick={() => void completeTask()}
          className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-xs font-bold cursor-pointer"
        >
          {tasksDone >= 3 ? 'All Tasks Complete (+35c)' : `Run Scan Task (${tasksDone}/3)`}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CREW_LIST.map((m, idx) => (
          <div
            key={m.id}
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
              votedId === m.id
                ? 'border-amber-400 bg-amber-500/15'
                : 'border-indigo-400/25 bg-white/5'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: m.suit }}
                />
                <span className="text-sm font-bold">{m.name}</span>
              </div>
              <div className="text-xs text-indigo-200/80 mt-0.5">{m.clue}</div>
            </div>
            <button
              type="button"
              disabled={result !== 'PLAYING'}
              onClick={() => void handleEject(m, idx)}
              className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-45 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              Eject
            </button>
          </div>
        ))}
      </div>

      {result !== 'PLAYING' && (
        <div className="p-4 rounded-xl bg-black/40 border border-indigo-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-amber-300">
              {result === 'WON'
                ? `${imposter.name} WAS the Space Werewolf!`
                : `Missed! ${imposter.name} was the real Space Werewolf.`}
            </div>
            <div className="text-xs text-indigo-100/80">
              Earned {result === 'WON' ? `+${150 + (tasksDone >= 3 ? 35 : 0)} Coins` : '+45 Coins'}
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              New Mission
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const SpaceWerewolfGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="SPACE_WEREWOLF"
    title="Space Werewolf"
    subtitle="Investigate shared crew alibis and eject the impostor first!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ imposterIdx: Math.floor(Math.random() * CREW_LIST.length) })}
    onExit={props.onExit}
  >
    {(liveMatch) => <SpaceBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);

// ==========================================
// 4. OH MY CARD (Color & Action Shedding Game)
// ==========================================
type CardColor = 'red' | 'green' | 'blue' | 'amber';
interface UnoCard {
  id: string;
  color: CardColor;
  value: string;
}

const COLORS: CardColor[] = ['red', 'green', 'blue', 'amber'];
const VALUES = ['1', '2', '3', '4', '5', '6', '7', 'SKIP', '+2'];

function makeCard(seq: number): UnoCard {
  return {
    id: `card_${seq}_${Math.random().toString(36).slice(2, 6)}`,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    value: VALUES[Math.floor(Math.random() * VALUES.length)],
  };
}

const COLOR_STYLES: Record<CardColor, string> = {
  red: 'bg-rose-500 border-rose-200 text-white',
  green: 'bg-emerald-500 border-emerald-200 text-white',
  blue: 'bg-sky-500 border-sky-200 text-white',
  amber: 'bg-amber-400 border-amber-100 text-slate-950',
};

const CardBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const seqRef = useRef(1);
  const [hand, setHand] = useState<UnoCard[]>([]);
  const [botCount, setBotCount] = useState(5);
  const [topCard, setTopCard] = useState<UnoCard>(() => makeCard(0));
  const [status, setStatus] = useState('Match the top color or value to empty your hand first!');
  const [winner, setWinner] = useState<'NONE' | 'YOU' | 'RIVAL'>('NONE');

  const startNew = () => {
    const initial: UnoCard[] = [];
    for (let i = 0; i < 6; i++) initial.push(makeCard(seqRef.current++));
    setHand(initial);
    setBotCount(5);
    setTopCard(makeCard(seqRef.current++));
    setWinner('NONE');
    setStatus('Match the top card color or value! Play SKIP or +2 to slow down rivals.');
  };

  useEffect(() => {
    startNew();
  }, [liveMatch?.matchId]);

  useEffect(() => {
    if (!liveMatch?.customState) return;
    const synced = safeParseState<{ topCard?: UnoCard; lastAction?: string }>(
      liveMatch.customState
    );
    if (synced.topCard) setTopCard(synced.topCard);
    if (synced.lastAction) setStatus(synced.lastAction);
    if (liveMatch.status === 'finished' && liveMatch.winnerUid) {
      setWinner(liveMatch.winnerUid === player.uid ? 'YOU' : 'RIVAL');
    }
  }, [liveMatch?.customState, liveMatch?.status, liveMatch?.winnerUid, player.uid]);

  const canPlay = (c: UnoCard) => c.color === topCard.color || c.value === topCard.value;

  const finishMatch = async (youWon: boolean) => {
    setWinner(youWon ? 'YOU' : 'RIVAL');
    if (youWon) audioFx.victory();
    else audioFx.error();
    if (liveMatch && youWon && liveMatch.status !== 'finished') {
      await updateArcadeMatchState(liveMatch.matchId, {
        status: 'finished',
        phase: 'result',
        winnerUid: player.uid,
        winnerName: player.displayName,
        statusText: `${player.displayName} emptied their hand and won Oh My Card!`,
      });
    }
    await onFinishRound(
      youWon ? 160 : 50,
      youWon ? 80 : 30,
      youWon ? 35 : 15,
      youWon,
      'OH_MY_CARD'
    );
  };

  const botTurn = (currentBotCards: number, currentTop: UnoCard) => {
    if (liveMatch && liveMatch.participantUids.length > 1) return;
    const botDraws = Math.random() < 0.25 ? 1 : -1;
    const nextBot = Math.max(0, currentBotCards + botDraws);
    setBotCount(nextBot);
    if (nextBot === 0) {
      setStatus('Table Rival shed their final card!');
      void finishMatch(false);
      return;
    }
    if (botDraws < 0) {
      const botPlayed = {
        ...makeCard(seqRef.current++),
        color: Math.random() < 0.6 ? currentTop.color : COLORS[Math.floor(Math.random() * 4)],
      };
      setTopCard(botPlayed);
      setStatus(
        `Table Rival played ${botPlayed.color.toUpperCase()} ${botPlayed.value}! (${nextBot} left)`
      );
    } else {
      setStatus(`Table Rival had no match and drew 1 card (${nextBot} cards).`);
    }
  };

  const playCard = async (card: UnoCard) => {
    if (winner !== 'NONE' || !canPlay(card)) return;
    audioFx.coin();
    const nextHand = hand.filter((c) => c.id !== card.id);
    setHand(nextHand);
    setTopCard(card);

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: 6 - nextHand.length } } : {}),
      };
      await updateArcadeMatchState(liveMatch.matchId, {
        playersMap: nextPlayers,
        customState: JSON.stringify({
          topCard: card,
          lastAction: `${player.displayName} played ${card.color.toUpperCase()} ${card.value} (${nextHand.length} cards left)!`,
        }),
      });
    }

    if (nextHand.length === 0) {
      setStatus('OH MY CARD! You emptied your hand!');
      await finishMatch(true);
      return;
    }

    if (card.value === '+2') {
      const nextBot = botCount + 2;
      setBotCount(nextBot);
      setStatus(`+2 Penalty! Rival drew 2 cards (${nextBot} total). Your turn again!`);
      return;
    }
    if (card.value === 'SKIP') {
      setStatus('SKIP! Rival skipped — play another matching card!');
      return;
    }

    botTurn(botCount, card);
  };

  const drawCard = () => {
    if (winner !== 'NONE') return;
    audioFx.tap();
    const drawn = makeCard(seqRef.current++);
    setHand((prev) => [...prev, drawn]);
    botTurn(botCount, topCard);
  };

  return (
    <div className="rounded-2xl border border-lime-500/40 bg-gradient-to-br from-emerald-950 via-slate-900 to-lime-950 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold">Oh My Card</h3>
          <p className="text-xs text-lime-200/80">
            Your Hand: {hand.length} cards{' '}
            {liveMatch && liveMatch.participantUids.length > 1
              ? `· ${liveMatch.participantUids.length} Live Players`
              : `· Rival Hand: ${botCount} cards`}
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-6 py-3">
        <div className="text-center space-y-1.5">
          <div className="text-[11px] text-lime-200 uppercase font-semibold">Active Card</div>
          <div
            className={`w-20 h-28 rounded-2xl border-4 flex flex-col items-center justify-center font-extrabold shadow-xl ${COLOR_STYLES[topCard.color]}`}
          >
            <span className="text-2xl">{topCard.value}</span>
            <span className="text-[10px] uppercase mt-1">{topCard.color}</span>
          </div>
        </div>
        <button
          type="button"
          disabled={winner !== 'NONE'}
          onClick={drawCard}
          className="w-20 h-28 rounded-2xl border-2 border-dashed border-lime-300/60 bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center text-xs font-bold disabled:opacity-45 cursor-pointer"
        >
          <span>+ Draw</span>
          <span className="text-[10px] opacity-75 mt-1">Deck</span>
        </button>
      </div>

      <div className="p-3 rounded-xl bg-black/35 border border-lime-400/20 text-xs text-lime-100 text-center">
        {status}
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        {hand.map((c) => {
          const playable = winner === 'NONE' && canPlay(c);
          return (
            <button
              key={c.id}
              type="button"
              disabled={!playable}
              onClick={() => void playCard(c)}
              className={`w-16 h-24 rounded-xl border-2 flex flex-col items-center justify-center font-extrabold transition-all ${COLOR_STYLES[c.color]} ${
                playable
                  ? 'hover:-translate-y-1.5 ring-2 ring-white shadow-lg cursor-pointer'
                  : 'opacity-40 cursor-not-allowed'
              }`}
            >
              <span className="text-lg">{c.value}</span>
              <span className="text-[9px] uppercase">{c.color}</span>
            </button>
          );
        })}
      </div>

      {winner !== 'NONE' && (
        <div className="p-4 rounded-xl bg-black/40 border border-lime-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-lime-300">
              {winner === 'YOU' ? 'You Won Oh My Card!' : 'Rival Finished First'}
            </div>
            <div className="text-xs text-lime-100/80">
              Earned {winner === 'YOU' ? '+160 Coins & +80 EXP' : '+50 Coins & +30 EXP'}
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={startNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-lime-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Deal Again
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const OhMyCardGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="OH_MY_CARD"
    title="Oh My Card"
    subtitle="Shared center discard pile race — shed all 6 cards before any rival!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ topCard: makeCard(1), lastAction: 'Table started!' })}
    onExit={props.onExit}
  >
    {(liveMatch) => <CardBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);

// ==========================================
// 5. BINGO PARTY (Interactive 5x5 Speed Bingo)
// ==========================================
function generateBingoBoard(): number[] {
  const pool = Array.from({ length: 25 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  return pool;
}

function hasBingoLine(marked: boolean[]): boolean {
  for (let r = 0; r < 5; r++) {
    if ([0, 1, 2, 3, 4].every((c) => marked[r * 5 + c])) return true;
  }
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => marked[r * 5 + c])) return true;
  }
  if ([0, 6, 12, 18, 24].every((i) => marked[i])) return true;
  if ([4, 8, 12, 16, 20].every((i) => marked[i])) return true;
  return false;
}

const BingoBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const [board, setBoard] = useState<number[]>(() => generateBingoBoard());
  const [marked, setMarked] = useState<boolean[]>(() =>
    Array.from({ length: 25 }, (_, i) => i === 12)
  );
  const [localCalledBalls, setLocalCalledBalls] = useState<number[]>([]);
  const [localCurrentBall, setLocalCurrentBall] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const synced = safeParseState<{ calledBalls?: number[]; currentBall?: number | null }>(
    liveMatch?.customState
  );
  const calledBalls =
    liveMatch && Array.isArray(synced.calledBalls) ? synced.calledBalls : localCalledBalls;
  const currentBall =
    liveMatch && synced.currentBall !== undefined ? synced.currentBall : localCurrentBall;

  useEffect(() => {
    if (liveMatch?.status === 'finished' && liveMatch.winnerUid && !finished) {
      setFinished(true);
    }
  }, [liveMatch?.status, liveMatch?.winnerUid, finished]);

  const resetBingo = () => {
    setBoard(generateBingoBoard());
    setMarked(Array.from({ length: 25 }, (_, i) => i === 12));
    setLocalCalledBalls([]);
    setLocalCurrentBall(null);
    setFinished(false);
  };

  useEffect(() => {
    resetBingo();
  }, [liveMatch?.matchId]);

  const drawNextBall = async () => {
    if (finished) return;
    const remaining = Array.from({ length: 25 }, (_, i) => i + 1).filter(
      (n) => !calledBalls.includes(n)
    );
    if (remaining.length === 0) return;
    const picked = remaining[Math.floor(Math.random() * remaining.length)];
    audioFx.tap();
    const nextBalls = [picked, ...calledBalls];
    if (liveMatch && liveMatch.status === 'playing') {
      await updateArcadeMatchState(liveMatch.matchId, {
        customState: JSON.stringify({ calledBalls: nextBalls, currentBall: picked }),
        statusText: `${player.displayName} called Bingo Ball #${picked}!`,
      });
    } else {
      setLocalCurrentBall(picked);
      setLocalCalledBalls(nextBalls);
    }
  };

  const daubCell = async (idx: number) => {
    if (finished || marked[idx]) return;
    const num = board[idx];
    if (!calledBalls.includes(num)) return;
    audioFx.coin();
    const nextMarked = [...marked];
    nextMarked[idx] = true;
    setMarked(nextMarked);
    const daubCount = nextMarked.filter(Boolean).length;

    const won = hasBingoLine(nextMarked);
    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: daubCount } } : {}),
      };
      if (won) {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: player.uid,
          winnerName: player.displayName,
          statusText: `${player.displayName} hit BINGO first!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, { playersMap: nextPlayers });
      }
    }

    if (won) {
      setFinished(true);
      audioFx.victory();
      await onFinishRound(150, 70, 35, true, 'BINGO');
    }
  };

  const bingoReady = useMemo(() => hasBingoLine(marked), [marked]);

  return (
    <div className="rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-950 via-slate-900 to-indigo-950 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold">Bingo Party</h3>
          <p className="text-xs text-violet-200/80">
            Draw caller balls &amp; tap matching tiles on your 5x5 grid to score BINGO!
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-black/35 border border-violet-400/20">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-amber-400 text-slate-950 font-extrabold text-lg flex items-center justify-center shadow">
            {currentBall ?? '?'}
          </div>
          <div className="text-xs">
            <div className="font-bold">Caller Ball ({calledBalls.length}/25)</div>
            <div className="text-violet-200/75 truncate max-w-[180px] sm:max-w-xs">
              Recent: {calledBalls.slice(0, 6).join(', ') || 'Tap Draw Ball'}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={finished}
          onClick={() => void drawNextBall()}
          className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold disabled:opacity-45 cursor-pointer"
        >
          Draw Next Ball
        </button>
      </div>

      <div className="grid grid-cols-5 gap-2 max-w-sm mx-auto">
        {board.map((num, idx) => {
          const isFree = idx === 12;
          const isMarked = marked[idx];
          const isCalled = calledBalls.includes(num);
          return (
            <button
              key={idx}
              type="button"
              disabled={finished || isMarked || !isCalled}
              onClick={() => void daubCell(idx)}
              className={`aspect-square rounded-xl font-extrabold text-sm flex items-center justify-center transition-all tabular-nums ${
                isMarked
                  ? 'bg-emerald-500 text-slate-950 shadow-md scale-95'
                  : isCalled
                    ? 'bg-amber-400 text-slate-950 ring-2 ring-white animate-pulse cursor-pointer'
                    : 'bg-white/10 text-white/80'
              }`}
            >
              {isFree ? 'FREE' : num}
            </button>
          );
        })}
      </div>

      {(finished || bingoReady) && (
        <div className="p-4 rounded-xl bg-black/40 border border-violet-400/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <div className="text-base font-bold text-amber-300">
                {bingoReady ? 'BINGO! Line Completed!' : `${liveMatch?.winnerName || 'Rival'} Scored BINGO!`}
              </div>
              <div className="text-xs text-violet-100/80">Earned +150 Coins &amp; +70 EXP</div>
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={resetBingo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              New Card
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const BingoPartyGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="BINGO"
    title="Bingo Party"
    subtitle="Live synced Bingo Caller across devices — complete a line first!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ calledBalls: [], currentBall: null })}
    onExit={props.onExit}
  >
    {(liveMatch) => <BingoBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);

// ==========================================
// 6. MIC GRAB (Stage Lyric / Timing Dash + Voice Room Jump)
// ==========================================
const LYRIC_PROMPTS = [
  {
    line: 'Under neon lights we rise and...',
    options: ['shine tonight', 'sleep inside', 'drop the key'],
    answer: 'shine tonight',
  },
  {
    line: 'Drop the beat and grab the...',
    options: ['golden mic', 'rusty spoon', 'quiet book'],
    answer: 'golden mic',
  },
  {
    line: 'Party squad is live on...',
    options: ['RGS stage', 'mute island', 'offline mode'],
    answer: 'RGS stage',
  },
];

const MicBoard: React.FC<BoardProps> = ({
  player,
  liveMatch,
  onFinishRound,
  onExit,
  onEnterVoiceRoom,
}) => {
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setStep(0);
    setScore(0);
    setFinished(false);
  }, [liveMatch?.matchId]);

  useEffect(() => {
    if (!liveMatch?.customState) return;
    const synced = safeParseState<{ step?: number }>(liveMatch.customState);
    if (typeof synced.step === 'number') setStep(synced.step);
    if (liveMatch.status === 'finished') setFinished(true);
  }, [liveMatch?.customState, liveMatch?.status]);

  const current = LYRIC_PROMPTS[step % LYRIC_PROMPTS.length];

  const answerLyric = async (choice: string) => {
    if (finished) return;
    const correct = choice === current.answer;
    const nextScore = score + (correct ? 1 : 0);
    if (correct) audioFx.coin();
    else audioFx.error();
    setScore(nextScore);

    const nextStep = step + 1;
    const isLast = nextStep >= LYRIC_PROMPTS.length;

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: nextScore * 50 } } : {}),
      };
      if (isLast) {
        const top = Object.values(nextPlayers).sort((a, b) => b.score - a.score)[0];
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: top?.uid || player.uid,
          winnerName: top?.name || player.displayName,
          statusText: `${top?.name} grabbed the mic champion crown!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          customState: JSON.stringify({ step: nextStep }),
          statusText: `${player.displayName} ${correct ? 'nailed' : 'missed'} cue #${step + 1}!`,
        });
      }
    }

    if (isLast) {
      setFinished(true);
      const won = nextScore >= 2;
      if (won) audioFx.victory();
      await onFinishRound(won ? 140 : 50, won ? 65 : 25, won ? 30 : 15, won, 'MIC_GRAB');
    } else {
      setStep(nextStep);
    }
  };

  return (
    <div className="rounded-2xl border border-rose-500/40 bg-gradient-to-br from-rose-950 via-slate-900 to-pink-900 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold flex items-center gap-2">
            <Mic className="w-5 h-5 text-amber-300" />
            Mic Grab Stage
          </h3>
          <p className="text-xs text-rose-200/80">
            Finish the lyric before rivals grab the mic! ({score}/{LYRIC_PROMPTS.length} hits)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onEnterVoiceRoom && (
            <button
              type="button"
              onClick={onEnterVoiceRoom}
              className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Open Live Voice Room
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>
      </div>

      {!finished ? (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-black/35 border border-rose-400/25 text-center space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
              Cue {step + 1} of {LYRIC_PROMPTS.length}
            </div>
            <div className="text-lg font-extrabold">&ldquo;{current.line}&rdquo;</div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {current.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => void answerLyric(opt)}
                className="p-3.5 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-black/40 border border-rose-400/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <div>
              <div className="text-base font-bold text-amber-300">
                {score >= 2 ? 'Mic Grab Gift Pack Unlocked!' : 'Stage Warm-Up Complete!'}
              </div>
              <div className="text-xs text-rose-100/80">
                Scored {score}/{LYRIC_PROMPTS.length} · Earned{' '}
                {score >= 2 ? '+140 Coins' : '+50 Coins'}
              </div>
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={() => {
                setStep(0);
                setScore(0);
                setFinished(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Encore Round
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const MicGrabGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="MIC_GRAB"
    title="Mic Grab Stage"
    subtitle="Buzz in fast on live lyric cues to claim the stage mic!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ step: 0 })}
    onExit={props.onExit}
  >
    {(liveMatch) => <MicBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);

// ==========================================
// 7. WORD CHAIN & RAPID PARTY TRIVIA
// ==========================================
const WORD_CHAIN_BANK = [
  'apple', 'eagle', 'ember', 'rocket', 'tiger', 'river', 'robot', 'turbo', 'oasis', 'storm',
  'magic', 'crown', 'ninja', 'aurora', 'atlas', 'synth', 'heart', 'trail', 'laser', 'realm',
  'melon', 'nexus', 'solar', 'radar', 'quest', 'tempo', 'orbit', 'prism', 'swift', 'flame',
];

const RAPID_TRIVIA_BANK = [
  {
    q: 'Which planet in our solar system has the brightest ring system?',
    options: ['Mars', 'Saturn', 'Mercury', 'Venus'],
    answer: 'Saturn',
  },
  {
    q: 'What does WPM stand for in competitive typing leagues?',
    options: ['Words Per Minute', 'Wins Per Match', 'Web Page Mode', 'World Party Meter'],
    answer: 'Words Per Minute',
  },
  {
    q: 'Which standard key row holds A S D F and J K L ;?',
    options: ['Top Row', 'Bottom Row', 'Home Row', 'Number Row'],
    answer: 'Home Row',
  },
  {
    q: 'How many Gold Coins equal 1 Charm Point in standard RAINAKSH GAMING SYSTEM (RGS) gifting?',
    options: ['5 Gold', '25 Gold', '50 Gold', '100 Gold'],
    answer: '5 Gold',
  },
  {
    q: 'Which browser file makes a web app installable with an app icon?',
    options: ['Web App Manifest', 'CSS Reset', 'Sitemap XML', 'Robots TXT'],
    answer: 'Web App Manifest',
  },
];

const WordChainBoard: React.FC<BoardProps> = ({ player, liveMatch, onFinishRound, onExit }) => {
  const [subMode, setSubMode] = useState<'chain' | 'trivia'>('chain');

  // Word Chain state
  const [chainWords, setChainWords] = useState<string[]>(['party']);
  const [chainInput, setChainInput] = useState('');
  const [chainError, setChainError] = useState('');
  const [chainFinished, setChainFinished] = useState(false);

  // Rapid Trivia state
  const [qIdx, setQIdx] = useState(0);
  const [triviaScore, setTriviaScore] = useState(0);
  const [triviaDone, setTriviaDone] = useState(false);

  useEffect(() => {
    setChainWords(['party']);
    setChainInput('');
    setChainError('');
    setChainFinished(false);
    setQIdx(0);
    setTriviaScore(0);
    setTriviaDone(false);
  }, [liveMatch?.matchId]);

  useEffect(() => {
    if (!liveMatch?.customState) return;
    const synced = safeParseState<{ chainWords?: string[] }>(liveMatch.customState);
    if (Array.isArray(synced.chainWords) && synced.chainWords.length > 0) {
      setChainWords(synced.chainWords);
    }
    if (liveMatch.status === 'finished') {
      setChainFinished(true);
    }
  }, [liveMatch?.customState, liveMatch?.status]);

  const lastWord = chainWords[chainWords.length - 1];
  const requiredChar = lastWord[lastWord.length - 1];

  const handleSubmitWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (chainFinished) return;
    const clean = chainInput.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (clean.length < 3) {
      setChainError('Enter a word with at least 3 letters.');
      return;
    }
    if (clean[0] !== requiredChar) {
      setChainError(`Word must start with "${requiredChar.toUpperCase()}".`);
      audioFx.error();
      return;
    }
    if (chainWords.includes(clean)) {
      setChainError('Word already used in this chain!');
      audioFx.error();
      return;
    }

    setChainError('');
    audioFx.coin();
    const isMultiplayerTable = Boolean(liveMatch && liveMatch.participantUids.length > 1);
    const nextRequired = clean[clean.length - 1];
    const botReply = isMultiplayerTable
      ? undefined
      : WORD_CHAIN_BANK.find(
          (w) => w[0] === nextRequired && !chainWords.includes(w) && w !== clean
        );
    const updated = botReply ? [...chainWords, clean, botReply] : [...chainWords, clean];
    setChainWords(updated);
    setChainInput('');

    const reachedGoal = updated.length >= 9 || (!isMultiplayerTable && !botReply);

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer
          ? { [player.uid]: { ...curPlayer, score: (curPlayer.score || 0) + clean.length * 10 } }
          : {}),
      };
      if (reachedGoal) {
        const top = Object.values(nextPlayers).sort((a, b) => b.score - a.score)[0];
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          customState: JSON.stringify({ chainWords: updated }),
          status: 'finished',
          phase: 'result',
          winnerUid: top?.uid || player.uid,
          winnerName: top?.name || player.displayName,
          statusText: `Word Chain reached 9 words! ${top?.name} wins!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          customState: JSON.stringify({ chainWords: updated }),
          statusText: `${player.displayName} chained "${clean.toUpperCase()}"`,
        });
      }
    }

    if (reachedGoal) {
      setChainFinished(true);
      audioFx.victory();
      await onFinishRound(155, 75, 35, true, 'WORD_CHAIN');
    }
  };

  const currentTrivia = RAPID_TRIVIA_BANK[qIdx % RAPID_TRIVIA_BANK.length];

  const answerTrivia = async (choice: string) => {
    if (triviaDone) return;
    const correct = choice === currentTrivia.answer;
    const nextScore = triviaScore + (correct ? 1 : 0);
    if (correct) audioFx.coin();
    else audioFx.error();
    setTriviaScore(nextScore);

    if (liveMatch && liveMatch.status === 'playing') {
      const curPlayer = liveMatch.playersMap[player.uid];
      const nextPlayers = {
        ...liveMatch.playersMap,
        ...(curPlayer ? { [player.uid]: { ...curPlayer, score: nextScore * 40 } } : {}),
      };
      if (qIdx + 1 >= RAPID_TRIVIA_BANK.length) {
        const top = Object.values(nextPlayers).sort((a, b) => b.score - a.score)[0];
        await updateArcadeMatchState(liveMatch.matchId, {
          playersMap: nextPlayers,
          status: 'finished',
          phase: 'result',
          winnerUid: top?.uid || player.uid,
          winnerName: top?.name || player.displayName,
          statusText: `${top?.name} swept Rapid Trivia!`,
        });
      } else {
        await updateArcadeMatchState(liveMatch.matchId, { playersMap: nextPlayers });
      }
    }

    if (qIdx + 1 >= RAPID_TRIVIA_BANK.length) {
      setTriviaDone(true);
      const won = nextScore >= 3;
      if (won) audioFx.victory();
      await onFinishRound(won ? 165 : 65, won ? 80 : 30, won ? 35 : 15, won, 'WORD_CHAIN');
    } else {
      setQIdx((i) => i + 1);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950 text-white p-5 sm:p-6 space-y-5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-extrabold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-300" />
            Word Chain &amp; Rapid Trivia
          </h3>
          <p className="text-xs text-indigo-200/80">
            Keep the last-letter word chain alive or sweep 5 rapid party trivia rounds!
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/35 border border-white/10">
        <button
          type="button"
          onClick={() => setSubMode('chain')}
          className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
            subMode === 'chain' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          Word Chain Duel
        </button>
        <button
          type="button"
          onClick={() => setSubMode('trivia')}
          className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
            subMode === 'trivia' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          Rapid Party Trivia
        </button>
      </div>

      {subMode === 'chain' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 p-4 rounded-2xl bg-black/35 border border-white/10">
            {chainWords.map((w, i) => (
              <span
                key={`${w}_${i}`}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold uppercase ${
                  i % 2 === 0
                    ? 'bg-indigo-500/30 text-indigo-100 border border-indigo-400/40'
                    : 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/40'
                }`}
              >
                {w}
              </span>
            ))}
          </div>

          {!chainFinished ? (
            <form onSubmit={(e) => void handleSubmitWord(e)} className="space-y-2">
              <div className="text-xs text-cyan-300 font-semibold">
                Next word must start with{' '}
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 font-extrabold uppercase">
                  {requiredChar}
                </span>{' '}
                (Chain {chainWords.length}/9)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chainInput}
                  onChange={(e) => setChainInput(e.target.value)}
                  placeholder={`Type a word starting with "${requiredChar.toUpperCase()}"...`}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  Send
                </button>
              </div>
              {chainError && <div className="text-xs text-rose-400">{chainError}</div>}
            </form>
          ) : (
            <div className="p-4 rounded-xl bg-black/40 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-emerald-300">Word Chain Victory!</div>
                <div className="text-xs text-slate-300">Earned +155 Coins &amp; +75 EXP</div>
              </div>
              {!liveMatch && (
                <button
                  type="button"
                  onClick={() => {
                    setChainWords(['party']);
                    setChainFinished(false);
                    setChainError('');
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  New Chain
                </button>
              )}
            </div>
          )}
        </div>
      ) : !triviaDone ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-black/35 border border-white/10 space-y-2">
            <div className="text-xs font-semibold text-amber-300">
              Question {qIdx + 1} of {RAPID_TRIVIA_BANK.length} · Score: {triviaScore}
            </div>
            <div className="text-base font-extrabold">{currentTrivia.q}</div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {currentTrivia.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => void answerTrivia(opt)}
                className="p-3.5 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 text-sm font-bold text-left transition cursor-pointer"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-black/40 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base font-bold text-amber-300">
              Trivia Complete ({triviaScore}/{RAPID_TRIVIA_BANK.length})
            </div>
            <div className="text-xs text-slate-300">
              Earned {triviaScore >= 3 ? '+165 Coins & +80 EXP' : '+65 Coins & +30 EXP'}
            </div>
          </div>
          {!liveMatch && (
            <button
              type="button"
              onClick={() => {
                setQIdx(0);
                setTriviaScore(0);
                setTriviaDone(false);
              }}
              className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Play Again
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const WordChainTriviaGame: React.FC<MiniGameProps> = (props) => (
  <ArcadeLiveWrapper
    player={props.player}
    gameType="WORD_CHAIN"
    title="Word Chain & Rapid Trivia"
    subtitle="Collaborate or duel in live word chaining and rapid trivia!"
    initialMatchId={props.initialMatchId}
    roomId={props.roomId}
    initialCustomState={JSON.stringify({ chainWords: ['party'] })}
    onExit={props.onExit}
  >
    {(liveMatch) => <WordChainBoard {...props} liveMatch={liveMatch} />}
  </ArcadeLiveWrapper>
);
