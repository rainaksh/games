import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Eraser, RefreshCw, RotateCcw, Send, Trophy } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import {
  DRAW_WORDS,
  pushDrawStroke,
  rerollDrawWord,
  startDrawGuessMatch,
  submitDrawGuess,
} from '../../firebase/matchService';
import { LiveGameMatch, MatchEvent, MatchStroke, PlayerProfile } from '../../types/ioisplay';
import { LiveMatchShell } from './LiveMatchShell';
import { audioFx } from '../../utils/audioFx';

interface DrawGuessGameProps {
  player: PlayerProfile;
  roomId?: string;
  initialMatchId?: string;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onExit: () => void;
}

const COLORS = ['#0f172a', '#ef4444', '#f59e0b', '#10b981', '#2563eb', '#8b5cf6', '#ec4899'];

const DrawGuessLiveBoard: React.FC<{
  player: PlayerProfile;
  match: LiveGameMatch;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onRematch: () => void;
  onExit: () => void;
}> = ({ player, match, onFinishRound, onRematch, onExit }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const strokePointsRef = useRef<number[]>([]);
  const strokeSeqRef = useRef(1);
  const rewardedRef = useRef(false);

  const [brushColor, setBrushColor] = useState(COLORS[0]);
  const [brushSize, setBrushSize] = useState(5);
  const [guessInput, setGuessInput] = useState('');
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [strokes, setStrokes] = useState<MatchStroke[]>([]);
  const [rerolling, setRerolling] = useState(false);

  const isDrawer = match.drawerUid === player.uid;
  const alreadyRerolled = match.cluesMap?.[`reroll_r${match.round}`] === '1';

  useEffect(() => {
    const unsubStrokes = onSnapshot(
      query(collection(db, 'game_matches', match.matchId, 'strokes'), where('seq', '>=', 0)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchStroke, 'id'>) }))
          .filter((s) => s.round === match.round)
          .sort((a, b) => a.seq - b.seq);
        setStrokes(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `game_matches/${match.matchId}/strokes`)
    );

    const unsubEvents = onSnapshot(
      query(
        collection(db, 'game_matches', match.matchId, 'events'),
        where('kind', 'in', ['guess', 'correct', 'system'])
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchEvent, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return ta - tb;
          });
        setEvents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `game_matches/${match.matchId}/events`)
    );

    return () => {
      unsubStrokes();
      unsubEvents();
    };
  }, [match.matchId, match.round]);

  // Replay authoritative strokes onto canvas for all live spectators/guessers
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const s of strokes) {
      if (s.isClear) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        continue;
      }
      const nums = s.coords.split(',').map((n) => Number(n));
      if (nums.length < 4) continue;
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(nums[0], nums[1]);
      for (let i = 2; i < nums.length - 1; i += 2) {
        ctx.lineTo(nums[i], nums[i + 1]);
      }
      ctx.stroke();
    }
  }, [strokes, match.round]);

  useEffect(() => {
    if (match.status === 'finished' && !rewardedRef.current) {
      rewardedRef.current = true;
      const didWin = match.winnerUid === player.uid;
      if (didWin) audioFx.victory();
      onFinishRound(didWin ? 180 : 75, didWin ? 110 : 50, 35, didWin);
    }
  }, [match.status, match.winnerUid, player.uid, onFinishRound]);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || match.status !== 'playing') return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const pos = getPos(e);
    strokePointsRef.current = [pos.x, pos.y];
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isDrawer || match.status !== 'playing') return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pos = getPos(e);
    strokePointsRef.current.push(pos.x, pos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const flushStroke = async () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = strokePointsRef.current;
    strokePointsRef.current = [];
    if (pts.length < 4) return;
    const seq = strokeSeqRef.current++;
    await pushDrawStroke(
      match.matchId,
      player.uid,
      match.round,
      seq,
      brushColor,
      brushSize,
      pts.slice(0, 300).join(','),
      false
    );
  };

  const handleClear = async () => {
    if (!isDrawer) return;
    const seq = strokeSeqRef.current++;
    await pushDrawStroke(match.matchId, player.uid, match.round, seq, brushColor, brushSize, '', true);
  };

  const handleGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessInput.trim() || isDrawer || match.status !== 'playing') return;
    const text = guessInput;
    setGuessInput('');
    const res = await submitDrawGuess(player, match, text);
    if (res.solved) audioFx.victory();
    else audioFx.tap();
  };

  const handleRerollWord = async () => {
    if (!isDrawer || alreadyRerolled || rerolling) return;
    setRerolling(true);
    try {
      const res = await rerollDrawWord(match, player);
      if (res.ok) {
        audioFx.tap();
      }
    } finally {
      setRerolling(false);
    }
  };

  const ranked = Object.values(match.playersMap).sort((a, b) => b.score - a.score);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-amber-500 font-semibold">
            <span>Table {match.matchId} · Round {match.round} · {ranked.length} Live Players</span>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 text-[10px]">
              {DRAW_WORDS.length} Unique Words · Zero Repeat
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            <div className="text-base font-bold">
              {isDrawer ? `Your Secret Word: ${match.secretWord}` : `Hint: ${match.wordHint}`}
            </div>
            {isDrawer && match.status === 'playing' && !alreadyRerolled && (
              <button
                type="button"
                disabled={rerolling}
                onClick={handleRerollWord}
                className="rgs-btn-3d inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-bold"
              >
                <RefreshCw className={`w-3 h-3 ${rerolling ? 'animate-spin' : ''}`} />
                New Word
              </button>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{match.statusText}</div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="rgs-btn-3d px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          Exit Game
        </button>
      </div>

      {/* Live Player Score Strip */}
      <div className="flex flex-wrap gap-2">
        {ranked.map((p) => (
          <div
            key={p.uid}
            className={`px-3 py-1.5 rounded-xl text-xs border tabular-nums ${
              p.uid === match.drawerUid
                ? 'border-amber-500 bg-amber-500/10 font-semibold'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
            }`}
          >
            {p.name} {p.uid === match.drawerUid ? '(Drawing)' : ''}: <strong>{p.score}</strong>
          </div>
        ))}
      </div>

      {match.status === 'finished' ? (
        <div className="py-8 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
          <h4 className="text-xl font-bold">{match.winnerName} Wins Draw &amp; Guess!</h4>
          <p className="text-sm text-slate-500">{match.statusText}</p>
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-3">
            <canvas
              ref={canvasRef}
              width={440}
              height={290}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={flushStroke}
              onPointerLeave={flushStroke}
              className={`w-full aspect-[440/290] rounded-xl bg-white border border-slate-200 dark:border-slate-700 touch-none ${
                isDrawer ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />
            {isDrawer && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Color ${c}`}
                      onClick={() => setBrushColor(c)}
                      className={`rgs-btn-3d w-7 h-7 rounded-full border-2 ${
                        brushColor === c ? 'rgs-btn-3d-active border-amber-400' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  {[3, 6, 10].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setBrushSize(s)}
                      className={`rgs-btn-3d px-2.5 py-1 rounded-lg text-xs font-medium border ${
                        brushSize === s ? 'rgs-btn-3d-active border-amber-500 bg-amber-500 text-slate-950 font-bold' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {s}px
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rgs-btn-3d inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className={
                    ev.kind === 'correct'
                      ? 'text-emerald-500 font-semibold'
                      : ev.kind === 'system'
                        ? 'text-amber-500'
                        : 'text-slate-600 dark:text-slate-300'
                  }
                >
                  <span className="font-semibold">{ev.senderName}: </span>
                  <span>{ev.text}</span>
                </div>
              ))}
            </div>
            {!isDrawer ? (
              <form onSubmit={handleGuess} className="mt-3 flex gap-2">
                <input
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  placeholder="Type live guess..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="mt-3 text-[11px] text-slate-500">
                Your strokes stream live to all players at the table!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const DrawGuessGame: React.FC<DrawGuessGameProps> = ({
  player,
  roomId = '',
  initialMatchId = '',
  onFinishRound,
  onExit,
}) => {
  return (
    <LiveMatchShell
      player={player}
      gameType="DRAW_GUESS"
      title="Live Draw & Guess"
      subtitle="Sketch live across real players' screens and race to decode secret words."
      minPlayers={2}
      maxPlayers={8}
      roomId={roomId}
      initialMatchId={initialMatchId}
      onStartMatch={(m) => startDrawGuessMatch(m)}
      onExit={onExit}
    >
      {(match, resetToLobby) => (
        <DrawGuessLiveBoard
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
