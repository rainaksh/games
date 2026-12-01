import React, { useEffect, useState } from 'react';
import { DoorOpen, Radio, Users } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { LiveGameMatch, PartyGameType, PlayerProfile } from '../../types/ioisplay';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from '../../firebase/firebaseClient';
import { awardGameProgress } from '../../firebase/playerService';
import { DrawGuessGame } from '../games/DrawGuessGame';
import { LudoPartyGame } from '../games/LudoPartyGame';
import { WhoSpyGame } from '../games/WhoSpyGame';
import { Spatial3DArena } from '../games/Spatial3DArena';
import { TypingArenaGame } from '../games/TypingArenaGame';
import {
  BingoPartyGame,
  HideAndSeekGame,
  MicGrabGame,
  OhMyCardGame,
  SpaceWerewolfGame,
  TrickstersCafeGame,
  WordChainTriviaGame,
} from '../games/ArcadePartyGames';
import {
  GameIllustration,
  QuickEmblemFriends,
  QuickEmblemRanking,
  QuickEmblemTasks,
} from '../games/GameCardIllustrations';
import { audioFx } from '../../utils/audioFx';
import { RGS_MEDIA } from '../../assets/mediaCatalog';

interface GamesHubViewProps {
  player: PlayerProfile;
  initialGame?: PartyGameType;
  initialMatchId?: string;
  onNavigateRanking?: () => void;
  onNavigateTasks?: () => void;
  onNavigateFriends?: () => void;
  onOpenGameRoom?: () => void;
}

interface GameTileConfig {
  id: Exclude<PartyGameType, 'NONE'>;
  title: string;
  gradient: string;
  bgImage?: string;
  badgeText?: string;
  pillTag?: string;
}

const GRID_GAMES: GameTileConfig[] = [
  {
    id: 'HIDE_SEEK',
    title: 'Hide And\nSeek',
    gradient: 'from-[#06b6d4] via-[#14b8a6] to-[#2dd4bf]',
  },
  {
    id: 'SPACE_WEREWOLF',
    title: 'Space\nWerewolf',
    gradient: 'from-[#2563eb] via-[#3b82f6] to-[#60a5fa]',
    bgImage: RGS_MEDIA.oceanYacht,
  },
  {
    id: 'OH_MY_CARD',
    title: 'Oh My\nCard',
    gradient: 'from-[#65a30d] via-[#78c818] to-[#94e336]',
    pillTag: 'Popular',
  },
  {
    id: 'LUDO',
    title: 'Ludo',
    gradient: 'from-[#7c3aed] via-[#8b5cf6] to-[#a78bfa]',
    bgImage: RGS_MEDIA.ludoArena,
  },
  {
    id: 'DRAW_GUESS',
    title: 'Guess My\nDrawing',
    gradient: 'from-[#16a34a] via-[#22c55e] to-[#4ade80]',
    bgImage: RGS_MEDIA.drawGuess,
  },
  {
    id: 'BINGO',
    title: 'Bingo',
    gradient: 'from-[#6366f1] via-[#7c74ff] to-[#8b85ff]',
    pillTag: 'New',
  },
  {
    id: 'MIC_GRAB',
    title: 'Mic Grab',
    gradient: 'from-[#f43f5e] via-[#fb7185] to-[#fda4af]',
    bgImage: RGS_MEDIA.voiceStage,
    badgeText: 'Gift pack',
  },
  {
    id: 'TYPING_ARENA',
    title: 'Typing\nRainaksh',
    gradient: 'from-[#0284c7] via-[#0ea5e9] to-[#38bdf8]',
    bgImage: RGS_MEDIA.typingCyber,
  },
  {
    id: 'WORD_CHAIN',
    title: 'Word Chain\n& Trivia',
    gradient: 'from-[#6d28d9] via-[#7c3aed] to-[#9333ea]',
    bgImage: RGS_MEDIA.partyLounge,
  },
];

const GAME_TITLES: Record<Exclude<PartyGameType, 'NONE'>, string> = {
  WHO_SPY: "Who's the Spy",
  TRICKSTER_CAFE: "Trickster's Cafe",
  HIDE_SEEK: 'Hide And Seek',
  SPACE_WEREWOLF: 'Space Werewolf',
  OH_MY_CARD: 'Oh My Card',
  LUDO: 'Ludo',
  DRAW_GUESS: 'Guess My Drawing',
  BINGO: 'Bingo',
  MIC_GRAB: 'Mic Grab',
  SPATIAL_3D: '3D Ring Toss',
  TYPING_ARENA: 'Typing Rainaksh',
  WORD_CHAIN: 'Word Chain & Trivia',
};

export const GamesHubView: React.FC<GamesHubViewProps> = ({
  player,
  initialGame = 'NONE',
  initialMatchId = '',
  onNavigateRanking,
  onNavigateTasks,
  onNavigateFriends,
  onOpenGameRoom,
}) => {
  const [activeGame, setActiveGame] = useState<PartyGameType>(initialGame);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(initialMatchId);
  const [liveTables, setLiveTables] = useState<LiveGameMatch[]>([]);
  const [countdownSec, setCountdownSec] = useState(106 * 3600 + 32 * 60 + 29);

  useEffect(() => {
    if (initialGame !== 'NONE') {
      setActiveGame(initialGame);
    }
  }, [initialGame]);

  useEffect(() => {
    if (initialMatchId) {
      setSelectedMatchId(initialMatchId);
    }
  }, [initialMatchId]);

  useEffect(() => {
    if (!isValidFirestoreId(player.uid)) return;
    const unsub = onSnapshot(
      query(collection(db, 'game_matches'), where('status', 'in', ['waiting', 'playing']), limit(12)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LiveGameMatch)
          .filter((m) => m.status === 'waiting' || m.participantUids.includes(player.uid));
        setLiveTables(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'game_matches')
    );
    return unsub;
  }, [player.uid]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdownSec((s) => (s > 0 ? s - 1 : 3600));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatCountdown = (total: number) => {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const launchGame = (game: Exclude<PartyGameType, 'NONE'>) => {
    audioFx.tap();
    setActiveGame(game);
  };

  const handleFinish = async (
    coins: number,
    exp: number,
    activeness: number,
    won: boolean,
    explicitGame?: PartyGameType
  ) => {
    await awardGameProgress(player, coins, exp, activeness, won, explicitGame || activeGame);
  };

  const activeMatchCode = selectedMatchId || initialMatchId;
  const exitGameToHub = () => {
    setActiveGame('NONE');
    setSelectedMatchId('');
  };

  if (activeGame === 'DRAW_GUESS') {
    return (
      <DrawGuessGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={(c, e, a, w) => handleFinish(c, e, a, w, 'DRAW_GUESS')}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'LUDO') {
    return (
      <LudoPartyGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={(c, e, a, w) => handleFinish(c, e, a, w, 'LUDO')}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'WHO_SPY') {
    return (
      <WhoSpyGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={(c, e, a, w) => handleFinish(c, e, a, w, 'WHO_SPY')}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'SPATIAL_3D') {
    return (
      <Spatial3DArena
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={(c, e, a, w) => handleFinish(c, e, a, w, 'SPATIAL_3D')}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'TRICKSTER_CAFE') {
    return (
      <TrickstersCafeGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'HIDE_SEEK') {
    return (
      <HideAndSeekGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'SPACE_WEREWOLF') {
    return (
      <SpaceWerewolfGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'OH_MY_CARD') {
    return (
      <OhMyCardGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'BINGO') {
    return (
      <BingoPartyGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'MIC_GRAB') {
    return (
      <MicGrabGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
        onEnterVoiceRoom={onOpenGameRoom}
      />
    );
  }
  if (activeGame === 'TYPING_ARENA') {
    return (
      <TypingArenaGame
        player={player}
        initialMatchId={activeMatchCode}
        onExit={exitGameToHub}
      />
    );
  }
  if (activeGame === 'WORD_CHAIN') {
    return (
      <WordChainTriviaGame
        player={player}
        initialMatchId={activeMatchCode}
        onFinishRound={handleFinish}
        onExit={exitGameToHub}
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-3.5 sm:space-y-4 pb-10">
      {/* Top Quick-Access Circular Emblems: Ranking / Tasks / Friends */}
      <div className="grid grid-cols-3 gap-3 pt-1 pb-1 max-w-sm mx-auto">
        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onNavigateRanking?.();
          }}
          className="flex flex-col items-center gap-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-2xl py-1"
        >
          <span className="transition-transform group-hover:scale-105 group-active:scale-95">
            <QuickEmblemRanking />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
            Ranking
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onNavigateTasks?.();
          }}
          className="flex flex-col items-center gap-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-2xl py-1 relative"
        >
          <span className="transition-transform group-hover:scale-105 group-active:scale-95 relative">
            <QuickEmblemTasks />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
            Tasks
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onNavigateFriends?.();
          }}
          className="flex flex-col items-center gap-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-2xl py-1"
        >
          <span className="transition-transform group-hover:scale-105 group-active:scale-95">
            <QuickEmblemFriends />
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
            Friends
          </span>
        </button>
      </div>

      {/* Section Title: Games + Game Rooms */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white font-display">
          Games
        </h2>
        <button
          type="button"
          onClick={() => {
            audioFx.tap();
            onOpenGameRoom?.();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-100 hover:border-cyan-500 whitespace-nowrap shrink-0 shadow-xs"
        >
          <DoorOpen className="w-4 h-4 text-cyan-500" />
          Game Room
        </button>
      </div>

      {/* Live Multiplayer Tables Strip (only shown if open live tables exist) */}
      {liveTables.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/35 bg-white dark:bg-slate-900 p-3 space-y-2 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              LIVE MULTIPLAYER TABLES ({liveTables.length})
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Live Sync
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {liveTables.slice(0, 4).map((m) => (
              <div
                key={m.matchId}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-num">
                    <span className="font-bold text-amber-600 dark:text-amber-400">{m.matchId}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold">
                      {m.status === 'waiting' ? 'Open' : 'Live'}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {GAME_TITLES[m.gameType]} · {m.hostName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 tabular-nums">
                    <Users className="w-3 h-3" />
                    {m.participantUids.length}/{m.maxPlayers}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMatchId(m.matchId);
                    launchGame(m.gameType);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer"
                >
                  {m.participantUids.includes(player.uid) ? 'Resume' : 'Join'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full-Width Hero Banner #1: Who's the Spy */}
      <button
        type="button"
        onClick={() => launchGame('WHO_SPY')}
        className="rgs-btn-3d w-full relative overflow-hidden rounded-[22px] bg-gradient-to-r from-[#1e74f1] via-[#2b89f8] to-[#4fa4ff] border-[2px] border-[#f6cf6c]/80 shadow-[0_10px_22px_-8px_rgba(30,116,241,0.5)] px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between text-left group hover:brightness-105"
      >
        <img
          src={RGS_MEDIA.undercoverSpy}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute right-0 inset-y-0 w-1/2 h-full object-cover opacity-20 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-1 rounded-[16px] border border-white/25"
          aria-hidden="true"
        />
        <div className="relative z-10 space-y-0.5">
          <div className="text-lg sm:text-2xl font-extrabold text-white tracking-tight drop-shadow-sm">
            Who&apos;s the Spy
          </div>
          <div className="text-[11px] sm:text-xs text-sky-50/90 font-medium">
            Word deduction party · 2–8 players
          </div>
        </div>
        <div className="relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-105">
          <GameIllustration game="WHO_SPY" />
        </div>
      </button>

      {/* Full-Width Hero Banner #2: Trickster's Cafe */}
      <button
        type="button"
        onClick={() => launchGame('TRICKSTER_CAFE')}
        className="rgs-btn-3d w-full relative overflow-hidden rounded-[22px] bg-gradient-to-r from-[#5a240e] via-[#7c3718] to-[#a65429] border-[2px] border-[#f6cf6c]/80 shadow-[0_10px_22px_-8px_rgba(90,36,14,0.5)] px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between text-left group hover:brightness-105"
      >
        <img
          src={RGS_MEDIA.royalPalace}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute right-0 inset-y-0 w-1/2 h-full object-cover opacity-20 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
        />
        <div
          className="pointer-events-none absolute inset-1 rounded-[16px] border border-amber-200/25"
          aria-hidden="true"
        />
        <div className="relative z-10 space-y-0.5">
          <div className="text-lg sm:text-2xl font-extrabold text-white tracking-tight drop-shadow-sm">
            Trickster&apos;s Cafe
          </div>
          <div className="text-[11px] sm:text-xs text-amber-100/90 font-medium">
            Bluff cards &amp; lucky dealer table
          </div>
        </div>
        <div className="relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-105">
          <GameIllustration game="TRICKSTER_CAFE" />
        </div>
      </button>

      {/* 2-Column Ornamental Game Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
        {GRID_GAMES.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => launchGame(game.id)}
            className={`rgs-btn-3d relative overflow-hidden rounded-[20px] bg-gradient-to-br ${game.gradient} border-[2px] border-[#f6cf6c]/75 shadow-[0_8px_16px_-6px_rgba(15,23,42,0.28)] px-3.5 sm:px-5 py-3.5 sm:py-4 min-h-[94px] sm:min-h-[108px] flex items-center justify-between text-left group hover:brightness-105`}
          >
            {game.bgImage && (
              <img
                src={game.bgImage}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-15 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
              />
            )}
            <div
              className="pointer-events-none absolute inset-1 rounded-[14px] border border-white/25"
              aria-hidden="true"
            />
            {game.pillTag && (
              <span className="absolute top-1.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-amber-300 text-slate-900 text-[9px] font-black shadow-xs">
                {game.pillTag}
              </span>
            )}
            <span className="relative z-10 text-[15px] sm:text-lg font-extrabold text-white leading-tight whitespace-pre-line drop-shadow-sm max-w-[56%] pt-2">
              {game.title}
            </span>
            <div className="relative z-10 shrink-0 -mr-1 sm:mr-0 transition-transform duration-200 group-hover:scale-105">
              <GameIllustration game={game.id} />
            </div>

            {game.badgeText && (
              <div className="absolute bottom-1.5 right-2 z-20 text-right pointer-events-none">
                <div className="text-[10px] font-extrabold text-amber-200 drop-shadow">
                  {game.badgeText}
                </div>
                <div className="text-[10px] font-mono-num font-bold text-white bg-black/50 px-1.5 py-0.5 rounded-md">
                  {formatCountdown(countdownSec)}
                </div>
              </div>
            )}
          </button>
        ))}

        {/* 3D Ring Toss (Spans full 2 cols cleanly below grid) */}
        <button
          type="button"
          onClick={() => launchGame('SPATIAL_3D')}
          className="rgs-btn-3d col-span-2 relative overflow-hidden rounded-[20px] bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#2563eb] border-[2px] border-[#f6cf6c]/75 shadow-[0_10px_20px_-6px_rgba(2,132,199,0.4)] px-5 py-3.5 flex items-center justify-between text-left group hover:brightness-105"
        >
          <img
            src={RGS_MEDIA.heroShowcase}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-20 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
          />
          <div
            className="pointer-events-none absolute inset-1 rounded-[14px] border border-white/25"
            aria-hidden="true"
          />
          <div className="relative z-10">
            <div className="text-base sm:text-lg font-extrabold text-white drop-shadow-sm">
              3D Ring Toss Rainaksh
            </div>
            <div className="text-xs text-sky-100/95 font-medium">
              Live 3D spatial challenge · {player.gamesPlayed} Matches · {player.gamesWon} Wins
            </div>
          </div>
          <div className="relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-105">
            <GameIllustration game="SPATIAL_3D" />
          </div>
        </button>
      </div>
    </div>
  );
};
