import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from './firebaseClient';
import {
  LiveGameMatch,
  MatchPlayerState,
  PartyGameType,
  PlayerProfile,
} from '../types/ioisplay';
import { recordRivalryMatchOutcome } from './rivalryService';

export const DRAW_WORDS = [
  'CROWN', 'GUITAR', 'ROCKET', 'PIZZA', 'TROPHY',
  'DRAGON', 'CAMERA', 'BICYCLE', 'CASTLE', 'PLANET',
  'DIAMOND', 'HEADPHONES', 'RAINBOW', 'VOLCANO', 'ANCHOR',
  'ELEPHANT', 'UMBRELLA', 'TELESCOPE', 'SUBMARINE', 'BUTTERFLY',
  'LIGHTHOUSE', 'PINEAPPLE', 'WATERFALL', 'HELICOPTER', 'SNOWMAN',
  'CACTUS', 'COMPASS', 'FLAMINGO', 'SUNFLOWER', 'MICROPHONE',
  'SPACESHIP', 'TREASURE', 'WINDMILL', 'SKATEBOARD', 'BACKPACK',
  'OCTOPUS', 'PEACOCK', 'DOLPHIN', 'KANGAROO', 'GIRAFFE',
  'SANDCASTLE', 'FIREWORKS', 'PARACHUTE', 'MOTORCYCLE', 'SURFBOARD',
  'HAMBURGER', 'ICECREAM', 'CUPCAKE', 'WATERMELON', 'AVOCADO',
  'VIOLIN', 'DRUMSET', 'TRUMPET', 'SAILBOAT', 'HOTAIRBALLOON',
  'DINOSAUR', 'PENGUIN', 'TORNADO', 'ASTEROID', 'ECLIPSE',
  'PENDULUM', 'PYRAMID', 'SPIDERWEB', 'CROCODILE',
];

const DRAW_HISTORY_STORAGE_KEY = 'rgs_draw_used_words_v1';

function getLocalUsedDrawWords(): string[] {
  try {
    const raw = window.localStorage.getItem(DRAW_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((w): w is string => typeof w === 'string') : [];
  } catch {
    return [];
  }
}

function recordLocalUsedDrawWord(word: string): void {
  try {
    const prev = getLocalUsedDrawWords().filter((w) => w !== word);
    const next = [...prev, word].slice(-55);
    window.localStorage.setItem(DRAW_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function pickNonRepeatingDrawWord(excludeWord = '', usedCsv = ''): { word: string; nextUsedCsv: string } {
  const csvWords = usedCsv
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const localWords = getLocalUsedDrawWords();
  const seen = new Set<string>([...csvWords, ...localWords]);
  if (excludeWord) seen.add(excludeWord.toUpperCase());

  let pool = DRAW_WORDS.filter((w) => !seen.has(w));
  if (pool.length === 0) {
    // All 64 words exhausted: keep only the most recent 12 so words still don't repeat soon
    const recentKeep = new Set<string>(csvWords.slice(-12));
    if (excludeWord) recentKeep.add(excludeWord.toUpperCase());
    pool = DRAW_WORDS.filter((w) => !recentKeep.has(w));
  }
  const chosen = pool[Math.floor(Math.random() * pool.length)] || DRAW_WORDS[0];
  recordLocalUsedDrawWord(chosen);

  const mergedCsv = [...csvWords.filter((w) => w !== chosen), chosen].slice(-45).join(',');
  return { word: chosen, nextUsedCsv: mergedCsv.slice(0, 480) };
}

export const SPY_WORD_PAIRS = [
  { civilian: 'Coffee', spy: 'Tea' },
  { civilian: 'Guitar', spy: 'Violin' },
  { civilian: 'Airplane', spy: 'Helicopter' },
  { civilian: 'Chess', spy: 'Checkers' },
  { civilian: 'Pizza', spy: 'Burger' },
  { civilian: 'Ocean', spy: 'River' },
  { civilian: 'Cricket', spy: 'Baseball' },
  { civilian: 'Sunrise', spy: 'Sunset' },
];

export const LUDO_TRACK_LEN = 28;

function makeMatchId(): string {
  const num = Math.floor(100000 + Math.random() * 899999);
  return `M${num}`;
}

function makePlayerEntry(player: PlayerProfile, seatOrder: number): MatchPlayerState {
  return {
    uid: player.uid,
    name: player.displayName.slice(0, 40),
    code: player.playerCode,
    frame: player.activeFrame,
    score: 0,
    eliminated: false,
    throwsUsed: 0,
    tokens: [-1, -1, 0, 0],
    seatOrder,
  };
}

export async function createLiveMatch(
  player: PlayerProfile,
  gameType: Exclude<PartyGameType, 'NONE'>,
  roomId = ''
): Promise<string> {
  const matchId = makeMatchId();
  const maxPlayers = gameType === 'LUDO' ? 4 : 8;
  const initialPlayer = makePlayerEntry(player, 0);

  const payload = {
    matchId,
    gameType,
    roomId: roomId.slice(0, 16),
    hostUid: player.uid,
    hostName: player.displayName.slice(0, 40),
    status: 'waiting',
    maxPlayers,
    round: 1,
    phase: 'lobby',
    turnUid: '',
    drawerUid: '',
    secretWord: '',
    wordHint: '',
    diceValue: 6,
    hasRolled: false,
    winnerUid: '',
    winnerName: '',
    statusText: `${player.displayName} opened a live table. Waiting for players...`,
    roundEndsAtMs: 0,
    participantUids: [player.uid],
    playersMap: { [player.uid]: initialPlayer },
    cluesMap: {},
    votesMap: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'game_matches', matchId), payload);
    });
    return matchId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `game_matches/${matchId}`);
  }
}

export async function joinLiveMatch(player: PlayerProfile, matchId: string): Promise<{ ok: boolean; error?: string }> {
  const cleanId = matchId.trim();
  if (!cleanId) return { ok: false, error: 'Invalid match ID.' };
  const ref = doc(db, 'game_matches', cleanId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return { ok: false, error: 'Live table not found.' };
      const data = snap.data() as LiveGameMatch;
      if (data.status === 'finished') return { ok: false, error: 'Match has already finished.' };
      if (data.participantUids.includes(player.uid)) return { ok: true };
      if (data.status === 'playing' && data.gameType !== 'DRAW_GUESS') {
        return { ok: false, error: 'Match already in progress. Join a waiting table!' };
      }
      if (data.participantUids.length >= data.maxPlayers) {
        return { ok: false, error: 'Table is full.' };
      }

      const nextUids = [...data.participantUids, player.uid];
      const nextPlayersMap = {
        ...data.playersMap,
        [player.uid]: makePlayerEntry(player, nextUids.length - 1),
      };

      tx.update(ref, {
        participantUids: nextUids,
        playersMap: nextPlayersMap,
        statusText: `${player.displayName} joined the live table!`,
        updatedAt: serverTimestamp(),
      });
      return { ok: true };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${cleanId}`);
  }
}

export async function leaveLiveMatch(player: PlayerProfile, matchId: string): Promise<void> {
  const ref = doc(db, 'game_matches', matchId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as LiveGameMatch;
      if (data.status !== 'waiting' || data.hostUid === player.uid) return;
      const nextUids = data.participantUids.filter((u) => u !== player.uid);
      if (nextUids.length === 0) return;
      const nextPlayersMap = { ...data.playersMap };
      delete nextPlayersMap[player.uid];
      tx.update(ref, {
        participantUids: nextUids,
        playersMap: nextPlayersMap,
        statusText: `${player.displayName} left the lobby.`,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

export async function findOrCreateLiveMatch(
  player: PlayerProfile,
  gameType: Exclude<PartyGameType, 'NONE'>,
  roomId = ''
): Promise<string> {
  try {
    const snap = await getDocs(
      query(collection(db, 'game_matches'), where('status', 'in', ['waiting', 'playing']), limit(30))
    );
    const candidates = snap.docs
      .map((d) => d.data() as LiveGameMatch)
      .filter(
        (m) =>
          m.gameType === gameType &&
          m.roomId === roomId &&
          (m.participantUids.includes(player.uid) ||
            (m.status === 'waiting' && m.participantUids.length < m.maxPlayers))
      );

    if (candidates.length > 0) {
      const target = candidates[0];
      if (!target.participantUids.includes(player.uid)) {
        const res = await joinLiveMatch(player, target.matchId);
        if (res.ok) return target.matchId;
      } else {
        return target.matchId;
      }
    }
    return await createLiveMatch(player, gameType, roomId);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'game_matches');
  }
}

export async function broadcastMatchInvite(
  player: PlayerProfile,
  match: LiveGameMatch
): Promise<void> {
  const labelMap: Record<Exclude<PartyGameType, 'NONE'>, string> = {
    DRAW_GUESS: 'Guess My Drawing',
    LUDO: 'Ludo Party Rainaksh',
    WHO_SPY: "Who's the Spy",
    SPATIAL_3D: '3D Ring Toss',
    TRICKSTER_CAFE: "Trickster's Cafe",
    HIDE_SEEK: 'Hide And Seek',
    SPACE_WEREWOLF: 'Space Werewolf',
    OH_MY_CARD: 'Oh My Card',
    BINGO: 'Bingo',
    MIC_GRAB: 'Mic Grab',
    TYPING_ARENA: 'Typing Rainaksh',
    WORD_CHAIN: 'Word Chain & Trivia',
  };
  try {
    await addDoc(collection(db, 'global_chat'), {
      senderUid: player.uid,
      senderName: player.displayName,
      senderCode: player.playerCode,
      senderLevel: player.level,
      senderFrame: player.activeFrame,
      text: `Live ${labelMap[match.gameType]} Table [${match.matchId}] open (${match.participantUids.length}/${match.maxPlayers} players)! Join via Games Hub -> Match Code ${match.matchId}`,
      type: 'brag',
      fileName: '',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'global_chat');
  }
}

// ==========================================
// 1. LIVE DRAW & GUESS ACTIONS
// ==========================================
export async function startDrawGuessMatch(
  match: LiveGameMatch,
  nextDrawerUid?: string,
  nextRound?: number
): Promise<void> {
  const drawerUid = nextDrawerUid || match.participantUids[0];
  const drawerName = match.playersMap[drawerUid]?.name || 'Host';
  const prevUsedCsv = match.cluesMap?.__used || '';
  const { word, nextUsedCsv } = pickNonRepeatingDrawWord(match.secretWord || '', prevUsedCsv);
  const round = nextRound || match.round;

  try {
    await updateDoc(doc(db, 'game_matches', match.matchId), {
      status: 'playing',
      phase: 'draw',
      round,
      drawerUid,
      turnUid: drawerUid,
      secretWord: word,
      wordHint: `${word[0]}${' _'.repeat(word.length - 1)}`,
      cluesMap: { ...(match.cluesMap || {}), __used: nextUsedCsv },
      roundEndsAtMs: Date.now() + 60000,
      statusText: `Round ${round}: ${drawerName} is sketching!`,
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'game_matches', match.matchId, 'events'), {
      senderUid: drawerUid,
      senderName: drawerName,
      text: `Round ${round} started — ${drawerName} is drawing!`,
      kind: 'system',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${match.matchId}`);
  }
}

export async function rerollDrawWord(
  match: LiveGameMatch,
  drawer: PlayerProfile
): Promise<{ ok: boolean; word?: string; error?: string }> {
  if (match.status !== 'playing' || match.drawerUid !== drawer.uid) {
    return { ok: false, error: 'Only the current drawer can switch the word.' };
  }
  const rerollKey = `reroll_r${match.round}`;
  if (match.cluesMap?.[rerollKey] === '1') {
    return { ok: false, error: 'You already switched your word for this round!' };
  }
  const prevUsedCsv = match.cluesMap?.__used || '';
  const { word, nextUsedCsv } = pickNonRepeatingDrawWord(match.secretWord || '', prevUsedCsv);

  try {
    await updateDoc(doc(db, 'game_matches', match.matchId), {
      secretWord: word,
      wordHint: `${word[0]}${' _'.repeat(word.length - 1)}`,
      cluesMap: {
        ...(match.cluesMap || {}),
        __used: nextUsedCsv,
        [rerollKey]: '1',
      },
      roundEndsAtMs: Date.now() + 60000,
      statusText: `${drawer.displayName} picked a fresh unique word!`,
      updatedAt: serverTimestamp(),
    });
    return { ok: true, word };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${match.matchId}`);
  }
}

export async function pushDrawStroke(
  matchId: string,
  senderUid: string,
  round: number,
  seq: number,
  color: string,
  size: number,
  coords: string,
  isClear = false
): Promise<void> {
  try {
    await addDoc(collection(db, 'game_matches', matchId, 'strokes'), {
      senderUid,
      seq,
      round,
      color,
      size,
      isClear,
      coords: coords.slice(0, 3900),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `game_matches/${matchId}/strokes`);
  }
}

export async function submitDrawGuess(
  player: PlayerProfile,
  match: LiveGameMatch,
  guessRaw: string
): Promise<{ solved: boolean; finishedMatch: boolean }> {
  const guess = guessRaw.trim().toUpperCase().slice(0, 100);
  if (!guess) return { solved: false, finishedMatch: false };

  const isCorrect =
    guess === match.secretWord.toUpperCase() &&
    player.uid !== match.drawerUid &&
    match.status === 'playing';

  try {
    await addDoc(collection(db, 'game_matches', match.matchId, 'events'), {
      senderUid: player.uid,
      senderName: player.displayName,
      text: isCorrect ? `Guessed the secret word!` : guess,
      kind: isCorrect ? 'correct' : 'guess',
      createdAt: serverTimestamp(),
    });

    if (!isCorrect) return { solved: false, finishedMatch: false };

    let finishedMatch = false;
    let finishedWinnerUid = '';
    let finishedParticipants: string[] = [];
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'game_matches', match.matchId);
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing') return;

      const updatedPlayers = { ...cur.playersMap };
      if (updatedPlayers[player.uid]) {
        updatedPlayers[player.uid] = {
          ...updatedPlayers[player.uid],
          score: updatedPlayers[player.uid].score + 120,
        };
      }
      if (updatedPlayers[cur.drawerUid]) {
        updatedPlayers[cur.drawerUid] = {
          ...updatedPlayers[cur.drawerUid],
          score: updatedPlayers[cur.drawerUid].score + 80,
        };
      }

      const maxRounds = Math.max(3, cur.participantUids.length);
      if (cur.round >= maxRounds) {
        finishedMatch = true;
        const ranked = Object.values(updatedPlayers).sort((a, b) => b.score - a.score);
        const top = ranked[0];
        finishedWinnerUid = top?.uid || player.uid;
        finishedParticipants = [...cur.participantUids];
        tx.update(ref, {
          status: 'finished',
          phase: 'result',
          playersMap: updatedPlayers,
          winnerUid: finishedWinnerUid,
          winnerName: top?.name || player.displayName,
          statusText: `${player.displayName} solved "${cur.secretWord}"! Match Complete — ${top?.name} wins!`,
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextRound = cur.round + 1;
        const nextDrawerIdx =
          (cur.participantUids.indexOf(cur.drawerUid) + 1) % cur.participantUids.length;
        const nextDrawerUid = cur.participantUids[nextDrawerIdx];
        const prevUsedCsv = cur.cluesMap?.__used || '';
        const { word: nextWord, nextUsedCsv } = pickNonRepeatingDrawWord(cur.secretWord || '', prevUsedCsv);
        const nextDrawerName = updatedPlayers[nextDrawerUid]?.name || 'Player';
        tx.update(ref, {
          round: nextRound,
          drawerUid: nextDrawerUid,
          turnUid: nextDrawerUid,
          secretWord: nextWord,
          wordHint: `${nextWord[0]}${' _'.repeat(nextWord.length - 1)}`,
          cluesMap: { ...(cur.cluesMap || {}), __used: nextUsedCsv },
          roundEndsAtMs: Date.now() + 60000,
          playersMap: updatedPlayers,
          statusText: `${player.displayName} solved "${cur.secretWord}"! Round ${nextRound}: ${nextDrawerName} draws next!`,
          updatedAt: serverTimestamp(),
        });
      }
    });
    if (finishedMatch && finishedWinnerUid && finishedParticipants.length >= 2) {
      void recordRivalryMatchOutcome(finishedWinnerUid, finishedParticipants);
    }
    return { solved: true, finishedMatch };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${match.matchId}`);
  }
}

// ==========================================
// 2. LIVE LUDO PARTY ARENA ACTIONS
// ==========================================
export async function startLudoMatch(match: LiveGameMatch): Promise<void> {
  const firstUid = match.participantUids[0];
  const firstName = match.playersMap[firstUid]?.name || 'Host';
  try {
    await updateDoc(doc(db, 'game_matches', match.matchId), {
      status: 'playing',
      phase: 'ludo',
      turnUid: firstUid,
      diceValue: 6,
      hasRolled: false,
      statusText: `Match Live! ${firstName}'s turn to roll.`,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${match.matchId}`);
  }
}

export async function rollLudoDiceLive(player: PlayerProfile, matchId: string): Promise<number> {
  const roll = Math.floor(Math.random() * 6) + 1;
  const ref = doc(db, 'game_matches', matchId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing' || cur.turnUid !== player.uid || cur.hasRolled) return;

      const myTokens = cur.playersMap[player.uid]?.tokens || [];
      const hasMove = myTokens.some((pos) => (pos === -1 ? roll === 6 : pos < LUDO_TRACK_LEN));

      if (!hasMove) {
        const idx = cur.participantUids.indexOf(player.uid);
        const nextUid = cur.participantUids[(idx + 1) % cur.participantUids.length];
        const nextName = cur.playersMap[nextUid]?.name || 'Next Player';
        tx.update(ref, {
          diceValue: roll,
          hasRolled: false,
          turnUid: nextUid,
          statusText: `${player.displayName} rolled ${roll} (no valid move). ${nextName}'s turn!`,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          diceValue: roll,
          hasRolled: true,
          statusText: `${player.displayName} rolled ${roll}! Pick a token to move.`,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return roll;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

export async function moveLudoTokenLive(
  player: PlayerProfile,
  matchId: string,
  tokenIdx: number
): Promise<{ won: boolean; captured: boolean }> {
  const ref = doc(db, 'game_matches', matchId);
  let won = false;
  let captured = false;
  let finishedParticipants: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing' || cur.turnUid !== player.uid || !cur.hasRolled) return;

      const myState = cur.playersMap[player.uid];
      if (!myState) return;
      const pos = myState.tokens[tokenIdx];
      if (pos === -1 && cur.diceValue !== 6) return;
      if (pos >= LUDO_TRACK_LEN) return;

      const nextPos = pos === -1 ? 0 : Math.min(LUDO_TRACK_LEN, pos + cur.diceValue);
      const nextPlayers = { ...cur.playersMap };
      const nextTokens = [...myState.tokens];
      nextTokens[tokenIdx] = nextPos;
      nextPlayers[player.uid] = { ...myState, tokens: nextTokens };

      // Real PvP capture check on shared board track (offsets by seatOrder * 7)
      if (nextPos >= 0 && nextPos < LUDO_TRACK_LEN) {
        const myGlobalTile = (nextPos + myState.seatOrder * 7) % LUDO_TRACK_LEN;
        const safeTiles = [0, 7, 14, 21];
        if (!safeTiles.includes(myGlobalTile)) {
          for (const otherUid of cur.participantUids) {
            if (otherUid === player.uid) continue;
            const other = nextPlayers[otherUid];
            if (!other) continue;
            const updatedOtherTokens = other.tokens.map((ot) => {
              if (ot < 0 || ot >= LUDO_TRACK_LEN) return ot;
              const otherGlobal = (ot + other.seatOrder * 7) % LUDO_TRACK_LEN;
              if (otherGlobal === myGlobalTile) {
                captured = true;
                return -1;
              }
              return ot;
            });
            nextPlayers[otherUid] = { ...other, tokens: updatedOtherTokens };
          }
        }
      }

      if (nextTokens.every((t) => t >= LUDO_TRACK_LEN)) {
        won = true;
        finishedParticipants = [...cur.participantUids];
        nextPlayers[player.uid] = { ...nextPlayers[player.uid], score: 200 };
        tx.update(ref, {
          status: 'finished',
          phase: 'result',
          hasRolled: false,
          playersMap: nextPlayers,
          winnerUid: player.uid,
          winnerName: player.displayName,
          statusText: `${player.displayName} brought all 4 tokens Home and won Ludo Rainaksh!`,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const bonusTurn = cur.diceValue === 6 || nextPos === LUDO_TRACK_LEN || captured;
      const idx = cur.participantUids.indexOf(player.uid);
      const nextUid = bonusTurn
        ? player.uid
        : cur.participantUids[(idx + 1) % cur.participantUids.length];
      const nextName = nextPlayers[nextUid]?.name || 'Next Player';

      tx.update(ref, {
        hasRolled: false,
        turnUid: nextUid,
        playersMap: nextPlayers,
        statusText: captured
          ? `${player.displayName} captured an opponent token and gets a bonus roll!`
          : bonusTurn
            ? `${player.displayName} earned a bonus roll!`
            : `${player.displayName} moved to tile ${nextPos}. ${nextName}'s turn!`,
        updatedAt: serverTimestamp(),
      });
    });

    if (won && finishedParticipants.length >= 2) {
      void recordRivalryMatchOutcome(player.uid, finishedParticipants);
    }
    return { won, captured };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

// ==========================================
// 3. LIVE WHO'S THE SPY? ACTIONS
// ==========================================
export async function startWhoSpyMatch(match: LiveGameMatch): Promise<void> {
  const pair = SPY_WORD_PAIRS[Math.floor(Math.random() * SPY_WORD_PAIRS.length)];
  const spyUid = match.participantUids[Math.floor(Math.random() * match.participantUids.length)];

  try {
    const batch = writeBatch(db);
    for (const uid of match.participantUids) {
      const isSpy = uid === spyUid;
      batch.set(doc(db, 'game_matches', match.matchId, 'secrets', uid), {
        uid,
        word: isSpy ? pair.spy : pair.civilian,
        isSpy,
        round: match.round,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'game_matches', match.matchId), {
      status: 'playing',
      phase: 'clue',
      cluesMap: {},
      votesMap: {},
      drawerUid: spyUid, // used only when match ends to reveal spy
      statusText: `Secret words dealt privately! Every player enter a 1-line clue.`,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `game_matches/${match.matchId}`);
  }
}

export async function submitSpyClue(
  player: PlayerProfile,
  matchId: string,
  clue: string
): Promise<void> {
  const clean = clue.trim().slice(0, 80);
  if (!clean) return;
  const ref = doc(db, 'game_matches', matchId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing' || cur.phase !== 'clue') return;
      if (cur.playersMap[player.uid]?.eliminated) return;

      const nextClues = { ...cur.cluesMap, [player.uid]: clean };
      const aliveUids = cur.participantUids.filter((u) => !cur.playersMap[u]?.eliminated);
      const allClued = aliveUids.every((u) => Boolean(nextClues[u]));

      tx.update(ref, {
        cluesMap: nextClues,
        phase: allClued ? 'vote' : 'clue',
        statusText: allClued
          ? 'All clues are in! Vote out the undercover Spy!'
          : `${player.displayName} submitted a clue (${Object.keys(nextClues).length}/${aliveUids.length}).`,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

export async function castSpyVote(
  player: PlayerProfile,
  matchId: string,
  targetUid: string
): Promise<{ finished: boolean; spyCaught: boolean }> {
  const ref = doc(db, 'game_matches', matchId);
  let finished = false;
  let spyCaught = false;
  let finishedWinnerUid = '';
  let finishedParticipants: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing' || cur.phase !== 'vote') return;
      if (cur.playersMap[player.uid]?.eliminated) return;

      const nextVotes = { ...cur.votesMap, [player.uid]: targetUid };
      const aliveUids = cur.participantUids.filter((u) => !cur.playersMap[u]?.eliminated);
      const allVoted = aliveUids.every((u) => Boolean(nextVotes[u]));

      if (!allVoted) {
        tx.update(ref, {
          votesMap: nextVotes,
          statusText: `${player.displayName} voted (${Object.keys(nextVotes).length}/${aliveUids.length}).`,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      // Tally votes
      const counts: Record<string, number> = {};
      for (const voted of Object.values(nextVotes)) {
        counts[voted] = (counts[voted] || 0) + 1;
      }
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const eliminatedUid = sorted[0]?.[0] || targetUid;
      const eliminatedName = cur.playersMap[eliminatedUid]?.name || 'Player';
      const spyUid = cur.drawerUid;

      if (eliminatedUid === spyUid) {
        finished = true;
        spyCaught = true;
        finishedWinnerUid = player.uid;
        finishedParticipants = [...cur.participantUids];
        tx.update(ref, {
          status: 'finished',
          phase: 'result',
          votesMap: nextVotes,
          winnerUid: player.uid,
          winnerName: 'Civilians',
          statusText: `${eliminatedName} was the Undercover Spy! Civilians win!`,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const nextPlayers = {
        ...cur.playersMap,
        [eliminatedUid]: { ...cur.playersMap[eliminatedUid], eliminated: true },
      };
      const remainingAlive = cur.participantUids.filter((u) => !nextPlayers[u]?.eliminated);

      if (remainingAlive.length <= 2) {
        finished = true;
        finishedWinnerUid = spyUid;
        finishedParticipants = [...cur.participantUids];
        const spyName = nextPlayers[spyUid]?.name || 'The Spy';
        tx.update(ref, {
          status: 'finished',
          phase: 'result',
          playersMap: nextPlayers,
          votesMap: nextVotes,
          winnerUid: spyUid,
          winnerName: `${spyName} (Spy)`,
          statusText: `${eliminatedName} was innocent! Spy ${spyName} survived and won!`,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          round: cur.round + 1,
          phase: 'clue',
          playersMap: nextPlayers,
          cluesMap: {},
          votesMap: {},
          statusText: `${eliminatedName} was innocent! Round ${cur.round + 1} Clue Phase begins.`,
          updatedAt: serverTimestamp(),
        });
      }
    });
    if (finished && finishedWinnerUid && finishedParticipants.length >= 2) {
      void recordRivalryMatchOutcome(finishedWinnerUid, finishedParticipants);
    }
    return { finished, spyCaught };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

// ==========================================
// 4. LIVE 3D RING TOSS ARENA ACTIONS
// ==========================================
export async function startSpatial3DMatch(matchId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'game_matches', matchId), {
      status: 'playing',
      phase: 'ring3d',
      roundEndsAtMs: Date.now() + 90000,
      statusText: '3D Ring Toss Live! Toss 5 rings — highest score wins!',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

export async function recordSpatial3DThrow(
  player: PlayerProfile,
  matchId: string,
  hit: boolean
): Promise<{ finished: boolean; won: boolean }> {
  const ref = doc(db, 'game_matches', matchId);
  let finished = false;
  let won = false;
  let finishedWinnerUid = '';
  let finishedParticipants: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status !== 'playing') return;

      const curP = cur.playersMap[player.uid];
      if (!curP || curP.throwsUsed >= 5) return;

      const nextScore = curP.score + (hit ? 100 : 0);
      const nextThrows = curP.throwsUsed + 1;
      const nextPlayers = {
        ...cur.playersMap,
        [player.uid]: { ...curP, score: nextScore, throwsUsed: nextThrows },
      };

      const allDone = cur.participantUids.every((u) => (nextPlayers[u]?.throwsUsed || 0) >= 5);
      if (allDone) {
        finished = true;
        const ranked = Object.values(nextPlayers).sort((a, b) => b.score - a.score);
        const top = ranked[0];
        won = top?.uid === player.uid;
        finishedWinnerUid = top?.uid || player.uid;
        finishedParticipants = [...cur.participantUids];
        tx.update(ref, {
          status: 'finished',
          phase: 'result',
          playersMap: nextPlayers,
          winnerUid: finishedWinnerUid,
          winnerName: top?.name || player.displayName,
          statusText: `Rainaksh Complete! ${top?.name} wins with ${top?.score} pts!`,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          playersMap: nextPlayers,
          statusText: hit
            ? `${player.displayName} landed a Bullseye (+100 pts)!`
            : `${player.displayName} tossed (${nextThrows}/5).`,
          updatedAt: serverTimestamp(),
        });
      }
    });
    if (finished && finishedWinnerUid && finishedParticipants.length >= 2) {
      void recordRivalryMatchOutcome(finishedWinnerUid, finishedParticipants);
    }
    return { finished, won };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${matchId}`);
  }
}

export async function updateArcadeMatchState(
  matchId: string,
  patch: {
    status?: 'waiting' | 'playing' | 'finished';
    phase?: 'arcade' | 'lobby' | 'result';
    statusText?: string;
    turnUid?: string;
    round?: number;
    playersMap?: Record<string, MatchPlayerState>;
    cluesMap?: Record<string, string>;
    votesMap?: Record<string, string>;
    customState?: string;
    winnerUid?: string;
    winnerName?: string;
    roundEndsAtMs?: number;
  }
): Promise<void> {
  const cleanId = matchId.trim();
  if (!isValidFirestoreId(cleanId)) return;
  const ref = doc(db, 'game_matches', cleanId);
  let finishedWinnerUid = '';
  let finishedParticipants: string[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const cur = snap.data() as LiveGameMatch;
      if (cur.status === 'finished') return;

      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.phase !== undefined) updatePayload.phase = patch.phase;
      if (patch.statusText !== undefined) updatePayload.statusText = patch.statusText.slice(0, 195);
      if (patch.turnUid !== undefined) updatePayload.turnUid = patch.turnUid.slice(0, 128);
      if (patch.round !== undefined) updatePayload.round = Math.max(1, Math.floor(patch.round));
      if (patch.playersMap !== undefined) updatePayload.playersMap = patch.playersMap;
      if (patch.cluesMap !== undefined) updatePayload.cluesMap = patch.cluesMap;
      if (patch.votesMap !== undefined) updatePayload.votesMap = patch.votesMap;
      if (patch.customState !== undefined) updatePayload.customState = patch.customState.slice(0, 5900);
      if (patch.winnerUid !== undefined) updatePayload.winnerUid = patch.winnerUid.slice(0, 128);
      if (patch.winnerName !== undefined) updatePayload.winnerName = patch.winnerName.slice(0, 40);
      if (patch.roundEndsAtMs !== undefined) {
        updatePayload.roundEndsAtMs = Math.max(0, Math.floor(patch.roundEndsAtMs));
      }

      if (patch.status === 'finished') {
        finishedWinnerUid = (patch.winnerUid || cur.winnerUid || '').slice(0, 128);
        finishedParticipants = [...cur.participantUids];
      }

      tx.update(ref, updatePayload);
    });

    if (finishedWinnerUid && finishedParticipants.length >= 2) {
      void recordRivalryMatchOutcome(finishedWinnerUid, finishedParticipants);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_matches/${cleanId}`);
  }
}

export function subscribeLiveMatch(
  matchId: string,
  onData: (match: LiveGameMatch | null) => void
): () => void {
  const cleanId = matchId.trim();
  if (!isValidFirestoreId(cleanId)) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'game_matches', cleanId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as LiveGameMatch) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, `game_matches/${cleanId}`)
  );
}
