import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Keyboard,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { LiveGameMatch, PlayerProfile } from '../../types/ioisplay';
import { recordTypingResult } from '../../firebase/playerService';
import {
  broadcastMatchInvite,
  createLiveMatch,
  joinLiveMatch,
  subscribeLiveMatch,
  updateArcadeMatchState,
} from '../../firebase/matchService';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../firebase/firebaseClient';
import { audioFx } from '../../utils/audioFx';

interface TypingArenaGameProps {
  player: PlayerProfile;
  initialMatchId?: string;
  onExit: () => void;
}

type ArenaMode = 'learn' | 'race' | 'boss';
type TypingLang = 'en' | 'hi';

interface TypingLesson {
  id: string;
  title: string;
  subtitle: string;
  targetWpm: number;
  text: string;
  keyHint: string;
}

const LESSONS_EN: TypingLesson[] = [
  {
    id: 'home_row',
    title: '1. Home Row Basics',
    subtitle: 'Anchor fingers on ASDF and JKL;',
    targetWpm: 25,
    text: 'asdf jkl; dad ask lad fad flask salad fall all half glass',
    keyHint: 'Left hand: A S D F · Right hand: J K L ; · Thumbs: Space',
  },
  {
    id: 'top_bottom',
    title: '2. Full Alphabet Reach',
    subtitle: 'Smooth jumps across top and bottom rows',
    targetWpm: 35,
    text: 'quick silver fox jumps over lazy brown dog with calm rhythm',
    keyHint: 'Return fingers to home row after every upper or lower reach',
  },
  {
    id: 'numbers_symbols',
    title: '3. Numbers & Rainaksh Tags',
    subtitle: 'Type room codes, scores & social handles',
    targetWpm: 35,
    text: 'room #4082 @RGS +250 coins 98% speed rank #1 ready!',
    keyHint: 'Use Shift smoothly with the opposite pinky for # @ % !',
  },
  {
    id: 'speed_mastery',
    title: '4. Speed Mastery Flow',
    subtitle: 'Pro cadence drill for high WPM consistency',
    targetWpm: 50,
    text: 'Focus on clean rhythm over frantic speed. Accurate keystrokes build velocity, sharp reflexes, and Rainaksh victory every round.',
    keyHint: 'Look one word ahead while your fingers finish the current word',
  },
];

const LESSONS_HI: TypingLesson[] = [
  {
    id: 'hi_basics',
    title: '1. हिंदी सरल शब्द',
    subtitle: 'बुनियादी हिंदी यूनिकोड अभ्यास',
    targetWpm: 18,
    text: 'नमस्ते भारत कल हम सब घर चल कर मन लगा कर काम करें',
    keyHint: 'मोबाइल हिंदी कीबोर्ड या डेस्कटॉप फोनेटिक कीबोर्ड से टाइप करें',
  },
  {
    id: 'hi_skills',
    title: '2. कौशल व गति अभ्यास',
    subtitle: 'मात्रा और संयुक्त अक्षर अभ्यास',
    targetWpm: 24,
    text: 'नियमित अभ्यास से टाइपिंग गति और सटीकता दोनों तेजी से बढ़ते हैं',
    keyHint: 'हर शब्द के बीच स्पेस का सही उपयोग करें और ध्यान बनाए रखें',
  },
  {
    id: 'hi_arena',
    title: '3. पार्टी और सोशल संवाद',
    subtitle: 'मजेदार हिंदी शब्द और संवाद',
    targetWpm: 28,
    text: 'दोस्त के साथ पार्टी गेम खेलें और हर दिन नए कॉइन्स व बैज जीतें',
    keyHint: 'गलत अक्षर होने पर बैकस्पेस से तुरंत सुधारें',
  },
  {
    id: 'hi_pro',
    title: '4. प्रो हिंदी प्रवाह',
    subtitle: 'उच्च गति और एकाग्रता अभ्यास',
    targetWpm: 32,
    text: 'सफलता उन्हीं को मिलती है जो लगातार सीखते हैं और आत्मविश्वास के साथ आगे बढ़ते हैं।',
    keyHint: 'अगले शब्द को पहले से पढ़ते हुए लय के साथ टाइप करें',
  },
];

const RACE_PROMPTS_EN = [
  'Launch your squad into the neon party Rainaksh and race every rival across the starlit track with sharp focus and clean keystrokes.',
  'High speed typing rewards calm rhythm, steady breathing, and smart finger placement across every single row of your keyboard.',
  'Connect your social creator hub, unlock shimmering profile frames, and climb the weekly RAINAKSH GAMING SYSTEM (RGS) championship leaderboard.',
];

const RACE_PROMPTS_HI = [
  'अपने दोस्तों के साथ लाइव टाइपिंग रेस में शामिल हों और सही शब्दों के साथ अपनी रफ्तार बढ़ाकर पहला स्थान जीतें।',
  'तेज और सटीक हिंदी टाइपिंग के लिए नियमित अभ्यास सबसे जरूरी है, हर सही अक्षर आपको जीत के करीब लाता है।',
  'सोशल लिंक हब सजाएं, पार्टी रूम में खेलें और शानदार अवतार फ्रेम अनलॉक करके लीडरबोर्ड के शीर्ष पर पहुंचें।',
];

const BOSS_WORDS_EN = [
  'spark', 'neon', 'party', 'turbo', 'crown', 'pixel', 'flash', 'combo', 'orbit', 'blaze',
  'prism', 'quest', 'laser', 'drift', 'pulse', 'guild', 'charm', 'tempo', 'cyber', 'nexus',
  'nova', 'sonic', 'guard', 'rainaksh', 'stars', 'blitz', 'royal', 'vibe', 'hyper', 'swift',
];

const BOSS_WORDS_HI = [
  'नमस्ते', 'भारत', 'सफलता', 'अभ्यास', 'गति', 'ऊर्जा', 'मित्र', 'जीत', 'लक्ष्य', 'सपना',
  'उड़ान', 'संगीत', 'ताकत', 'रोशनी', 'हुनर', 'चमक', 'सितारा', 'टीम', 'पार्टी', 'ज्ञान',
];

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
];

interface FallingMeteor {
  id: number;
  word: string;
  xPct: number;
  yPct: number;
  speed: number;
}

export const TypingArenaGame: React.FC<TypingArenaGameProps> = ({
  player,
  initialMatchId = '',
  onExit,
}) => {
  const [mode, setMode] = useState<ArenaMode>(initialMatchId ? 'race' : 'learn');
  const [lang, setLang] = useState<TypingLang>('en');

  // ---------- LEARN MODE STATE ----------
  const [lessonIdx, setLessonIdx] = useState(0);
  const [learnTyped, setLearnTyped] = useState('');
  const [learnStartedAt, setLearnStartedAt] = useState<number | null>(null);
  const [learnMistakes, setLearnMistakes] = useState(0);
  const [learnDone, setLearnDone] = useState<{
    wpm: number;
    accuracy: number;
    stars: number;
    coins: number;
  } | null>(null);
  const learnInputRef = useRef<HTMLInputElement | null>(null);

  // ---------- RACE MODE STATE ----------
  const [racePromptIdx, setRacePromptIdx] = useState(0);
  const [raceTier, setRaceTier] = useState<'chill' | 'pro' | 'legend'>('pro');
  const [raceStatus, setRaceStatus] = useState<'idle' | 'racing' | 'finished'>('idle');
  const [raceTyped, setRaceTyped] = useState('');
  const [raceStartedAt, setRaceStartedAt] = useState<number | null>(null);
  const [raceMistakes, setRaceMistakes] = useState(0);
  const [botProgress, setBotProgress] = useState<[number, number, number]>([0, 0, 0]);
  const [raceResult, setRaceResult] = useState<{
    place: number;
    wpm: number;
    accuracy: number;
    coins: number;
  } | null>(null);
  const [liveMatchId, setLiveMatchId] = useState(initialMatchId);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [liveMatch, setLiveMatch] = useState<LiveGameMatch | null>(null);
  const [matchError, setMatchError] = useState('');
  const raceInputRef = useRef<HTMLInputElement | null>(null);

  // ---------- BOSS DEFENSE MODE STATE ----------
  const [bossStatus, setBossStatus] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [shieldHp, setShieldHp] = useState(100);
  const [bossHp, setBossHp] = useState(100);
  const [bossWave, setBossWave] = useState(1);
  const [bossScore, setBossScore] = useState(0);
  const [bossCombo, setBossCombo] = useState(0);
  const [bossWordsCleared, setBossWordsCleared] = useState(0);
  const [bossInput, setBossInput] = useState('');
  const [meteors, setMeteors] = useState<FallingMeteor[]>([]);
  const [bossRewardMsg, setBossRewardMsg] = useState('');
  const bossInputRef = useRef<HTMLInputElement | null>(null);
  const nextMeteorIdRef = useRef(1);
  const bossSavedRef = useRef(false);

  const activeLessons = lang === 'hi' ? LESSONS_HI : LESSONS_EN;
  const activeRacePrompts = lang === 'hi' ? RACE_PROMPTS_HI : RACE_PROMPTS_EN;
  const activeBossWords = lang === 'hi' ? BOSS_WORDS_HI : BOSS_WORDS_EN;

  const activeLesson = activeLessons[lessonIdx] || activeLessons[0];
  const activeRacePrompt = activeRacePrompts[racePromptIdx % activeRacePrompts.length];

  // Auto-join if launched directly via match invite/code
  useEffect(() => {
    if (initialMatchId) {
      setLiveMatchId(initialMatchId);
      setMode('race');
      joinLiveMatch(player, initialMatchId).catch(() => {});
    }
  }, [initialMatchId, player.uid]);

  // Live Match Subscription & cross-device sync
  useEffect(() => {
    if (!liveMatchId) {
      setLiveMatch(null);
      return;
    }
    const unsub = subscribeLiveMatch(liveMatchId, (m: LiveGameMatch | null) => {
      setLiveMatch(m);
      if (!m) return;
      if (m.customState) {
        try {
          const parsed = JSON.parse(m.customState) as { promptIdx?: number; lang?: TypingLang };
          if (typeof parsed.promptIdx === 'number') setRacePromptIdx(parsed.promptIdx);
          if (parsed.lang === 'en' || parsed.lang === 'hi') setLang(parsed.lang);
        } catch {
          // Ignore invalid JSON
        }
      }
      if (m.status === 'playing' && raceStatus === 'idle') {
        setRaceTyped('');
        setRaceStartedAt(Date.now());
        setRaceMistakes(0);
        setRaceResult(null);
        setRaceStatus('racing');
        window.setTimeout(() => raceInputRef.current?.focus(), 60);
      }
    });
    return unsub;
  }, [liveMatchId, raceStatus]);

  // ---------- LEARN HANDLERS ----------
  const resetLearn = (nextIdx = lessonIdx) => {
    setLessonIdx(nextIdx);
    setLearnTyped('');
    setLearnStartedAt(null);
    setLearnMistakes(0);
    setLearnDone(null);
    window.setTimeout(() => learnInputRef.current?.focus(), 60);
  };

  const handleLearnChange = async (val: string) => {
    if (learnDone) return;
    if (!learnStartedAt && val.length > 0) {
      setLearnStartedAt(Date.now());
    }
    if (val.length > learnTyped.length) {
      const addedIdx = val.length - 1;
      if (val[addedIdx] !== activeLesson.text[addedIdx]) {
        setLearnMistakes((m) => m + 1);
      }
    }
    const clamped = val.slice(0, activeLesson.text.length);
    setLearnTyped(clamped);

    if (clamped.length === activeLesson.text.length) {
      const elapsedMin = Math.max(0.05, (Date.now() - (learnStartedAt || Date.now())) / 60000);
      let correctChars = 0;
      for (let i = 0; i < clamped.length; i++) {
        if (clamped[i] === activeLesson.text[i]) correctChars++;
      }
      const wpm = Math.max(5, Math.round(correctChars / 5 / elapsedMin));
      const accuracy = Math.max(
        1,
        Math.min(100, Math.round((correctChars / (clamped.length + learnMistakes)) * 100))
      );
      const stars =
        accuracy >= 94 && wpm >= activeLesson.targetWpm
          ? 3
          : accuracy >= 84
            ? 2
            : 1;
      const coins = 50 + stars * 25;
      audioFx.victory();
      setLearnDone({ wpm, accuracy, stars, coins });
      await recordTypingResult(player, {
        mode: 'learn',
        wpm,
        accuracy,
        score: wpm * stars,
        coinsDelta: coins,
        expDelta: 35 + stars * 15,
        activenessDelta: 20,
        won: stars >= 2,
        lessonCompleted: true,
      });
    }
  };

  const learnLiveStats = useMemo(() => {
    let correct = 0;
    for (let i = 0; i < learnTyped.length; i++) {
      if (learnTyped[i] === activeLesson.text[i]) correct++;
    }
    const elapsedMin = learnStartedAt ? Math.max(0.05, (Date.now() - learnStartedAt) / 60000) : 0.1;
    const wpm = learnTyped.length > 0 ? Math.round(correct / 5 / elapsedMin) : 0;
    const pct = Math.round((learnTyped.length / activeLesson.text.length) * 100);
    const acc =
      learnTyped.length > 0
        ? Math.max(0, Math.min(100, Math.round((correct / (learnTyped.length + learnMistakes)) * 100)))
        : 100;
    return { wpm, pct, acc };
  }, [learnTyped, learnStartedAt, learnMistakes, activeLesson.text]);

  const nextExpectedChar =
    activeLesson.text[learnTyped.length]?.toLowerCase() || '';

  // ---------- RACE HANDLERS ----------
  const startRace = (newPrompt = false) => {
    if (newPrompt) {
      setRacePromptIdx((i) => (i + 1) % activeRacePrompts.length);
    }
    setRaceTyped('');
    setRaceStartedAt(Date.now());
    setRaceMistakes(0);
    setBotProgress([0, 0, 0]);
    setRaceResult(null);
    setRaceStatus('racing');
    audioFx.tap();
    window.setTimeout(() => raceInputRef.current?.focus(), 60);
  };

  useEffect(() => {
    if (raceStatus !== 'racing') return;
    const baseSpeeds =
      raceTier === 'chill'
        ? [0.45, 0.38, 0.32]
        : raceTier === 'pro'
          ? [0.72, 0.64, 0.56]
          : [1.05, 0.94, 0.85];

    const interval = window.setInterval(() => {
      setBotProgress(([b1, b2, b3]) => [
        Math.min(100, b1 + baseSpeeds[0] * (0.8 + Math.random() * 0.45)),
        Math.min(100, b2 + baseSpeeds[1] * (0.8 + Math.random() * 0.45)),
        Math.min(100, b3 + baseSpeeds[2] * (0.8 + Math.random() * 0.45)),
      ]);
    }, 180);
    return () => window.clearInterval(interval);
  }, [raceStatus, raceTier]);

  const handleRaceChange = async (val: string) => {
    if (raceStatus !== 'racing') return;
    if (val.length > raceTyped.length) {
      const idx = val.length - 1;
      if (val[idx] !== activeRacePrompt[idx]) {
        setRaceMistakes((m) => m + 1);
      }
    }
    const clamped = val.slice(0, activeRacePrompt.length);
    setRaceTyped(clamped);

    const pct = Math.min(100, Math.round((clamped.length / activeRacePrompt.length) * 100));
    const isLiveMultiplayer = Boolean(liveMatchId && liveMatch && liveMatch.participantUids.includes(player.uid));
    if (isLiveMultiplayer && liveMatch && liveMatch.status !== 'finished') {
      if (pct % 10 === 0 || pct === 100) {
        updateDoc(doc(db, 'game_matches', liveMatchId), {
          [`playersMap.${player.uid}.score`]: pct,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `game_matches/${liveMatchId}`));
      }
    }

    if (clamped.length === activeRacePrompt.length) {
      const elapsedMin = Math.max(0.05, (Date.now() - (raceStartedAt || Date.now())) / 60000);
      let correct = 0;
      for (let i = 0; i < clamped.length; i++) {
        if (clamped[i] === activeRacePrompt[i]) correct++;
      }
      const wpm = Math.max(5, Math.round(correct / 5 / elapsedMin));
      const accuracy = Math.max(
        1,
        Math.min(100, Math.round((correct / (clamped.length + raceMistakes)) * 100))
      );

      let place = Math.min(4, botProgress.filter((b) => b >= 100).length + 1);
      if (isLiveMultiplayer && liveMatch && liveMatch.participantUids.length > 1) {
        const finishedReal = Object.values(liveMatch.playersMap).filter(
          (p) => p.uid !== player.uid && p.score >= 100
        ).length;
        place = finishedReal + 1;
        const myEntry = liveMatch.playersMap[player.uid];
        if (myEntry) {
          const nextPlayers = {
            ...liveMatch.playersMap,
            [player.uid]: { ...myEntry, score: 100 },
          };
          const everyoneDone = liveMatch.participantUids.every(
            (u) => (nextPlayers[u]?.score || 0) >= 100
          );
          if (place === 1 || everyoneDone) {
            await updateArcadeMatchState(liveMatchId, {
              playersMap: nextPlayers,
              status: 'finished',
              phase: 'result',
              winnerUid: liveMatch.winnerUid || player.uid,
              winnerName: liveMatch.winnerName || player.displayName,
              statusText: `${player.displayName} won the Live Typing Race (${wpm} WPM)!`,
            });
          } else {
            await updateArcadeMatchState(liveMatchId, {
              playersMap: nextPlayers,
              statusText: `${player.displayName} finished #${place} (${wpm} WPM)!`,
            });
          }
        }
      }

      const won = place === 1;
      const coins = won ? 180 : place === 2 ? 110 : 65;

      setRaceStatus('finished');
      setRaceResult({ place, wpm, accuracy, coins });
      if (won) audioFx.victory();
      else audioFx.coin();

      await recordTypingResult(player, {
        mode: 'race',
        wpm,
        accuracy,
        score: wpm * (5 - Math.min(4, place)),
        coinsDelta: coins,
        expDelta: won ? 85 : 40,
        activenessDelta: won ? 35 : 20,
        won,
      });
    }
  };

  const handleCreateLiveRace = async () => {
    setMatchError('');
    try {
      const id = await createLiveMatch(player, 'TYPING_ARENA');
      await updateArcadeMatchState(id, {
        customState: JSON.stringify({ promptIdx: racePromptIdx, lang }),
        statusText: `${player.displayName} opened a Live Typing Race table! Waiting for racers...`,
      });
      setLiveMatchId(id);
      setRaceStatus('idle');
      setRaceTyped('');
      setRaceResult(null);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Failed to create match.');
    }
  };

  const handleLaunchSyncedRace = async () => {
    if (!liveMatchId) return;
    await updateArcadeMatchState(liveMatchId, {
      status: 'playing',
      phase: 'arcade',
      customState: JSON.stringify({ promptIdx: racePromptIdx, lang }),
      statusText: `Live Typing Race LIVE! Type fast to win!`,
    });
    startRace(false);
  };

  const handleJoinLiveRace = async () => {
    setMatchError('');
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) return;
    const res = await joinLiveMatch(player, clean);
    if (!res.ok) {
      setMatchError(res.error || 'Match not found.');
      return;
    }
    setLiveMatchId(clean);
    setRaceStatus('idle');
    setRaceTyped('');
    setRaceResult(null);
  };

  // ---------- BOSS DEFENSE HANDLERS ----------
  const startBossBattle = () => {
    bossSavedRef.current = false;
    setShieldHp(100);
    setBossHp(100);
    setBossWave(1);
    setBossScore(0);
    setBossCombo(0);
    setBossWordsCleared(0);
    setBossInput('');
    setBossRewardMsg('');
    setMeteors([
      {
        id: nextMeteorIdRef.current++,
        word: activeBossWords[Math.floor(Math.random() * activeBossWords.length)],
        xPct: 22 + Math.random() * 56,
        yPct: 8,
        speed: 0.72,
      },
    ]);
    setBossStatus('playing');
    audioFx.tap();
    window.setTimeout(() => bossInputRef.current?.focus(), 60);
  };

  useEffect(() => {
    if (bossStatus !== 'playing') return;

    const tick = window.setInterval(() => {
      setMeteors((prev) => {
        let shieldDamage = 0;
        const surviving: FallingMeteor[] = [];
        for (const m of prev) {
          const nextY = m.yPct + m.speed * (1 + (bossWave - 1) * 0.25);
          if (nextY >= 88) {
            shieldDamage += 20;
          } else {
            surviving.push({ ...m, yPct: nextY });
          }
        }

        if (shieldDamage > 0) {
          audioFx.error();
          setBossCombo(0);
          setShieldHp((hp) => Math.max(0, hp - shieldDamage));
        }

        // Keep 2-4 words active
        const maxActive = Math.min(4, 2 + Math.floor(bossWave / 2));
        if (surviving.length < maxActive && Math.random() < 0.28) {
          const word = activeBossWords[Math.floor(Math.random() * activeBossWords.length)];
          if (!surviving.some((s) => s.word === word)) {
            surviving.push({
              id: nextMeteorIdRef.current++,
              word,
              xPct: 14 + Math.random() * 68,
              yPct: 4,
              speed: 0.65 + Math.random() * 0.35,
            });
          }
        }
        return surviving;
      });
    }, 150);

    return () => window.clearInterval(tick);
  }, [bossStatus, bossWave, activeBossWords]);

  useEffect(() => {
    if (bossStatus !== 'playing') return;
    if ((shieldHp <= 0 || bossHp <= 0) && !bossSavedRef.current) {
      bossSavedRef.current = true;
      setBossStatus('ended');
      const victory = bossHp <= 0 && shieldHp > 0;
      const coinsEarned = victory ? 190 : Math.min(120, Math.max(30, Math.round(bossScore / 15)));
      const estWpm = Math.min(140, Math.max(18, 22 + bossWordsCleared * 3));
      if (victory) audioFx.victory();
      else audioFx.coin();
      setBossRewardMsg(
        victory
          ? `Boss Defeated! +${coinsEarned} Coins & +90 EXP`
          : `Shield Down at Wave ${bossWave}! +${coinsEarned} Coins earned`
      );
      void recordTypingResult(player, {
        mode: 'boss',
        wpm: estWpm,
        accuracy: victory ? 96 : 86,
        score: bossScore,
        coinsDelta: coinsEarned,
        expDelta: victory ? 90 : 35,
        activenessDelta: victory ? 40 : 20,
        won: victory,
      });
    }
  }, [bossStatus, shieldHp, bossHp, bossScore, bossWordsCleared, bossWave, player]);

  const handleBossInputChange = (raw: string) => {
    if (bossStatus !== 'playing') return;
    const clean = raw.trim().toLowerCase();
    setBossInput(raw);

    const hitIndex = meteors.findIndex((m) => m.word.toLowerCase() === clean);
    if (hitIndex !== -1) {
      audioFx.coin();
      const nextCombo = bossCombo + 1;
      const pts = 40 + nextCombo * 15;
      setBossCombo(nextCombo);
      setBossScore((s) => s + pts);
      setBossWordsCleared((c) => {
        const nextC = c + 1;
        setBossWave(1 + Math.floor(nextC / 5));
        return nextC;
      });
      setBossHp((hp) => Math.max(0, hp - 10));
      setMeteors((prev) => prev.filter((_, i) => i !== hitIndex));
      setBossInput('');
    }
  };

  return (
    <div className="max-w-4xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-4 sm:p-6 space-y-5 shadow-xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Keyboard className="w-6 h-6 text-cyan-400" />
            Typing Rainaksh
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            Personal Best: <strong className="text-cyan-300">{player.typingBestWpm || 0} WPM</strong> · Avg Accuracy:{' '}
            <strong className="text-emerald-300">{player.typingAvgAccuracy ?? 95}%</strong> · Boss High:{' '}
            <strong className="text-amber-300">{player.typingBossHighScore || 0}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-black/35 border border-white/15 p-0.5">
            {(
              [
                { id: 'en', label: 'EN' },
                { id: 'hi', label: 'हिंदी' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  audioFx.tap();
                  setLang(opt.id);
                  setLearnTyped('');
                  setLearnStartedAt(null);
                  setLearnMistakes(0);
                  setLearnDone(null);
                  setRaceStatus('idle');
                  setRaceTyped('');
                  setRaceResult(null);
                  setBossStatus('idle');
                  setBossInput('');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  lang === opt.id ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold min-h-[40px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Games
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-black/35 border border-white/10">
        {(
          [
            { id: 'learn', label: 'Learn Mode', icon: <Sparkles className="w-4 h-4" /> },
            { id: 'race', label: 'Live Race', icon: <Zap className="w-4 h-4" /> },
            { id: 'boss', label: 'Word Defense', icon: <Swords className="w-4 h-4" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              audioFx.tap();
              setMode(tab.id);
            }}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition min-h-[44px] cursor-pointer ${
              mode === tab.id
                ? 'bg-cyan-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ==================== MODE 1: LEARN MODE ==================== */}
      {mode === 'learn' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {activeLessons.map((l, idx) => (
              <button
                key={l.id}
                type="button"
                onClick={() => resetLearn(idx)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  lessonIdx === idx
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="text-xs font-bold text-white truncate">{l.title}</div>
                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                  Target: {l.targetWpm}+ WPM
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-black/30 border border-white/10 p-3">
              <div className="text-[11px] text-slate-400">Live Speed</div>
              <div className="text-lg font-extrabold text-cyan-300 tabular-nums">
                {learnDone ? learnDone.wpm : learnLiveStats.wpm} WPM
              </div>
            </div>
            <div className="rounded-xl bg-black/30 border border-white/10 p-3">
              <div className="text-[11px] text-slate-400">Accuracy</div>
              <div className="text-lg font-extrabold text-emerald-300 tabular-nums">
                {learnDone ? learnDone.accuracy : learnLiveStats.acc}%
              </div>
            </div>
            <div className="rounded-xl bg-black/30 border border-white/10 p-3">
              <div className="text-[11px] text-slate-400">Progress</div>
              <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                {learnDone ? 100 : learnLiveStats.pct}%
              </div>
            </div>
          </div>

          {/* Prompt Display */}
          <div
            onClick={() => learnInputRef.current?.focus()}
            className="rounded-2xl bg-black/45 border border-white/15 p-4 sm:p-5 font-mono text-base sm:text-lg leading-relaxed tracking-wide select-none cursor-text"
          >
            {activeLesson.text.split('').map((ch, idx) => {
              const typedCh = learnTyped[idx];
              let cls = 'text-slate-400';
              if (idx < learnTyped.length) {
                cls =
                  typedCh === ch
                    ? 'text-emerald-400'
                    : 'text-rose-400 bg-rose-500/25 rounded';
              } else if (idx === learnTyped.length) {
                cls = 'text-white bg-cyan-500/40 underline decoration-cyan-300 rounded px-0.5';
              }
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={learnInputRef}
              type="text"
              value={learnTyped}
              onChange={(e) => void handleLearnChange(e.target.value)}
              disabled={Boolean(learnDone)}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Tap here & start typing the highlighted text..."
              className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
            <button
              type="button"
              onClick={() => resetLearn(lessonIdx)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold min-h-[44px] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Restart
            </button>
          </div>

          <p className="text-xs text-slate-300">{activeLesson.keyHint}</p>

          {/* Compact Visual Keyboard Guide */}
          <div className="hidden sm:block rounded-2xl bg-black/30 border border-white/10 p-3 space-y-1.5">
            {KEYBOARD_ROWS.map((row, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1.5">
                {row.map((k) => {
                  const isNext = nextExpectedChar === k;
                  return (
                    <span
                      key={k}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold uppercase transition ${
                        isNext
                          ? 'bg-cyan-400 text-slate-950 scale-105 shadow-md'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {k}
                    </span>
                  );
                })}
              </div>
            ))}
            <div className="flex justify-center pt-0.5">
              <span
                className={`w-48 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold uppercase ${
                  nextExpectedChar === ' '
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-white/10 text-slate-400'
                }`}
              >
                SPACE
              </span>
            </div>
          </div>

          {learnDone && (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-amber-300 font-extrabold text-base">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= learnDone.stars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-600'
                      }`}
                    />
                  ))}
                  <span>Lesson Complete!</span>
                </div>
                <div className="text-xs text-emerald-100">
                  {learnDone.wpm} WPM · {learnDone.accuracy}% Accuracy · Earned +{learnDone.coins} Coins
                </div>
              </div>
              <button
                type="button"
                onClick={() => resetLearn((lessonIdx + 1) % activeLessons.length)}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Next Lesson
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 2: LIVE TYPING RACE ==================== */}
      {mode === 'race' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/30 border border-white/10 p-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-300 font-semibold mr-1">Rival Pace:</span>
              {(['chill', 'pro', 'legend'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  disabled={raceStatus === 'racing'}
                  onClick={() => setRaceTier(tier)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer disabled:opacity-50 ${
                    raceTier === tier
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCreateLiveRace}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-500/30 border border-indigo-400/40 text-xs font-semibold hover:bg-indigo-500/50 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Host Co-op Race
              </button>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Match code..."
                  className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleJoinLiveRace}
                  className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                >
                  Join
                </button>
              </div>
            </div>
          </div>

          {liveMatchId && liveMatch && (
            <div className="text-xs text-cyan-200 bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Live Table: <strong className="font-mono text-amber-300">{liveMatchId}</strong> ·{' '}
                  {liveMatch.participantUids.length}/{liveMatch.maxPlayers} players ·{' '}
                  <strong className="uppercase">{liveMatch.status}</strong>
                </span>
                <div className="flex items-center gap-2">
                  {liveMatch.status === 'waiting' && (
                    <button
                      type="button"
                      onClick={() => void broadcastMatchInvite(player, liveMatch)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 border border-amber-400/30 font-semibold cursor-pointer"
                    >
                      Invite Global Chat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLiveMatchId('')}
                    className="text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    Leave Room
                  </button>
                </div>
              </div>
              {liveMatch.status === 'waiting' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-cyan-500/20">
                  <span className="text-[11px] text-slate-300">
                    Seated:{' '}
                    {liveMatch.participantUids
                      .map((u) => liveMatch.playersMap[u]?.name || 'Player')
                      .join(', ')}
                  </span>
                  {liveMatch.hostUid === player.uid ? (
                    <button
                      type="button"
                      onClick={() => void handleLaunchSyncedRace()}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
                    >
                      Start Live Race for All ({liveMatch.participantUids.length})
                    </button>
                  ) : (
                    <span className="text-[11px] text-amber-300 font-semibold">
                      Waiting for {liveMatch.hostName} to start the race...
                    </span>
                  )}
                </div>
              )}
              {liveMatch.status === 'finished' && liveMatch.winnerName && (
                <div className="text-xs font-bold text-amber-300">
                  Winner: {liveMatch.winnerName} · {liveMatch.statusText}
                </div>
              )}
            </div>
          )}
          {matchError && <div className="text-xs text-rose-400">{matchError}</div>}

          {/* Nitro-style Race Lanes */}
          <div className="rounded-2xl bg-black/40 border border-white/15 p-4 space-y-3">
            {(() => {
              const myPct = Math.min(
                100,
                Math.round((raceTyped.length / activeRacePrompt.length) * 100)
              );
              const realRacers =
                liveMatch && liveMatch.participantUids.length > 1
                  ? Object.values(liveMatch.playersMap)
                      .sort((a, b) => a.seatOrder - b.seatOrder)
                      .map((p, idx) => ({
                        name: p.uid === player.uid ? `${p.name} (You)` : p.name,
                        pct: p.uid === player.uid ? myPct : Math.min(100, p.score || 0),
                        color:
                          idx === 0
                            ? 'bg-cyan-400'
                            : idx === 1
                              ? 'bg-amber-400'
                              : idx === 2
                                ? 'bg-emerald-400'
                                : 'bg-rose-400',
                        emoji: p.uid === player.uid ? '🚀' : '🏎️',
                      }))
                  : [
                      { name: `${player.displayName} (You)`, pct: myPct, color: 'bg-cyan-400', emoji: '🚀' },
                      { name: 'NovaKeys (Bot)', pct: Math.round(botProgress[0]), color: 'bg-amber-400', emoji: '🏎️' },
                      { name: 'BlitzFox (Bot)', pct: Math.round(botProgress[1]), color: 'bg-emerald-400', emoji: '⚡' },
                      { name: 'PixelAce (Bot)', pct: Math.round(botProgress[2]), color: 'bg-rose-400', emoji: '🛸' },
                    ];
              return realRacers.map((racer) => (
                <div key={racer.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">{racer.name}</span>
                    <span className="font-mono text-slate-300 tabular-nums">{racer.pct}%</span>
                  </div>
                  <div className="relative h-6 rounded-full bg-slate-800/90 overflow-hidden border border-white/10">
                    <div
                      className={`h-full ${racer.color} transition-all duration-150`}
                      style={{ width: `${Math.max(4, racer.pct)}%` }}
                    />
                    <span
                      className="absolute top-1/2 -translate-y-1/2 text-sm transition-all duration-150"
                      style={{ left: `calc(${Math.min(93, Math.max(2, racer.pct))}% - 8px)` }}
                    >
                      {racer.emoji}
                    </span>
                  </div>
                </div>
              ));
            })()}
          </div>

          <div className="rounded-2xl bg-black/45 border border-white/15 p-4 font-mono text-sm sm:text-base leading-relaxed select-none">
            {activeRacePrompt.split('').map((ch, idx) => {
              let cls = 'text-slate-400';
              if (idx < raceTyped.length) {
                cls =
                  raceTyped[idx] === ch
                    ? 'text-emerald-400'
                    : 'text-rose-400 bg-rose-500/25 rounded';
              } else if (idx === raceTyped.length && raceStatus === 'racing') {
                cls = 'text-white bg-cyan-500/40 underline rounded';
              }
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            {raceStatus !== 'racing' ? (
              <button
                type="button"
                disabled={Boolean(liveMatch && liveMatch.status === 'waiting')}
                onClick={() => startRace(raceStatus === 'finished')}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-sm font-extrabold min-h-[44px] cursor-pointer"
              >
                {liveMatch && liveMatch.status === 'waiting'
                  ? 'Waiting in Live Table Lobby...'
                  : raceStatus === 'finished'
                    ? 'Race Again (New Track)'
                    : 'Start Solo vs Bots Race'}
              </button>
            ) : (
              <input
                ref={raceInputRef}
                type="text"
                value={raceTyped}
                onChange={(e) => void handleRaceChange(e.target.value)}
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Type the race passage fast!"
                className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-cyan-500/50 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            )}
          </div>

          {raceResult && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-amber-300" />
                <div>
                  <div className="text-base font-extrabold text-amber-200">
                    Finished #{raceResult.place} · {raceResult.wpm} WPM
                  </div>
                  <div className="text-xs text-amber-100/90">
                    {raceResult.accuracy}% Accuracy · Earned +{raceResult.coins} Coins
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 3: WORD DEFENSE BOSS BATTLE ==================== */}
      {mode === 'boss' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-cyan-400" />
                Shield HP
              </div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all"
                  style={{ width: `${shieldHp}%` }}
                />
              </div>
              <div className="text-xs font-bold text-cyan-300 mt-1 tabular-nums">{shieldHp}%</div>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Swords className="w-3.5 h-3.5 text-rose-400" />
                Boss HP (Wave {bossWave})
              </div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${bossHp}%` }}
                />
              </div>
              <div className="text-xs font-bold text-rose-300 mt-1 tabular-nums">{bossHp}%</div>
            </div>

            <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-right">
              <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                Score · Combo x{Math.max(1, bossCombo)}
              </div>
              <div className="text-lg font-extrabold text-amber-300 tabular-nums mt-0.5">
                {bossScore}
              </div>
            </div>
          </div>

          {/* Meteor Arena Box */}
          <div
            onClick={() => bossInputRef.current?.focus()}
            className="relative h-64 sm:h-72 rounded-2xl border border-indigo-500/35 bg-gradient-to-b from-slate-950 via-indigo-950/60 to-rose-950/40 overflow-hidden"
          >
            {bossStatus === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center space-y-3">
                <Swords className="w-10 h-10 text-amber-300" />
                <div className="text-base font-extrabold">Defend the Cyber Shield!</div>
                <p className="text-xs text-slate-300 max-w-sm">
                  Type falling words to blast meteors and damage the Boss before they breach your shield.
                </p>
                <button
                  type="button"
                  onClick={startBossBattle}
                  className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer min-h-[44px]"
                >
                  Start Boss Defense
                </button>
              </div>
            )}

            {bossStatus === 'playing' &&
              meteors.map((m) => {
                const typedLower = bossInput.trim().toLowerCase();
                const isPrefix =
                  typedLower.length > 0 && m.word.toLowerCase().startsWith(typedLower);
                return (
                  <div
                    key={m.id}
                    style={{
                      left: `${m.xPct}%`,
                      top: `${m.yPct}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute px-3 py-1 rounded-xl border font-mono text-sm font-extrabold shadow-lg transition-transform ${
                      isPrefix
                        ? 'bg-amber-400 text-slate-950 border-white scale-110'
                        : 'bg-slate-900/90 text-white border-cyan-400/50'
                    }`}
                  >
                    {isPrefix ? (
                      <>
                        <span className="underline">{m.word.slice(0, typedLower.length)}</span>
                        <span>{m.word.slice(typedLower.length)}</span>
                      </>
                    ) : (
                      m.word
                    )}
                  </div>
                );
              })}

            {bossStatus === 'ended' && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-4 text-center space-y-3">
                <Trophy className="w-10 h-10 text-amber-300" />
                <div className="text-lg font-extrabold text-amber-200">{bossRewardMsg}</div>
                <div className="text-xs text-slate-300">
                  Final Score: {bossScore} · Words Blasted: {bossWordsCleared}
                </div>
                <button
                  type="button"
                  onClick={startBossBattle}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer min-h-[44px]"
                >
                  Battle Again
                </button>
              </div>
            )}

            {/* Shield Horizon Line */}
            <div className="absolute bottom-0 inset-x-0 h-2 bg-gradient-to-r from-cyan-500 via-sky-400 to-indigo-500" />
          </div>

          <input
            ref={bossInputRef}
            type="text"
            value={bossInput}
            onChange={(e) => handleBossInputChange(e.target.value)}
            disabled={bossStatus !== 'playing'}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={
              bossStatus === 'playing'
                ? 'Type any falling word — auto-blasts on exact match!'
                : 'Press Start Boss Defense above to begin'
            }
            className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:opacity-60"
          />
        </div>
      )}
    </div>
  );
};
