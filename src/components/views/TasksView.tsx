import React, { useEffect, useState } from 'react';
import { doc, getDoc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Coins,
  Gem,
  Heart,
  Hexagon,
  Shield,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { db } from '../../firebase/firebaseClient';
import { safeUpdatePlayerDoc } from '../../firebase/playerService';
import { computeLevelFromExp, Guild, PartyGameType, PlayerProfile } from '../../types/ioisplay';
import {
  DailyTaskTrackerState,
  getIstClockFormatted,
  loadDailyTaskState,
  loadFamilyPoints,
  loadPermanentMilestones,
  saveDailyTaskState,
  saveFamilyPoints,
} from '../../utils/dailyActivityTracker';
import { useLiveApiTime } from '../../services/liveTimeService';
import { audioFx } from '../../utils/audioFx';

interface TasksViewProps {
  player: PlayerProfile;
  allPlayersCount?: number;
  onBack: () => void;
  onGoToGame: (game: PartyGameType) => void;
  onGoToTab: (tab: 'games' | 'lobby' | 'social' | 'moments' | 'store' | 'profile') => void;
}

type TaskTab = 'daily' | 'growth' | 'family';
type FamilyShopCategory = 'coins' | 'gifts';

interface ChestMilestone {
  threshold: number;
  coins: number;
  blueCoins: number;
  shards: number;
  exp: number;
  topColor: string;
  bodyColor: string;
  trimColor: string;
}

const DAILY_CHEST_MILESTONES: ChestMilestone[] = [
  { threshold: 10, coins: 40, blueCoins: 0, shards: 0, exp: 20, topColor: '#4ade80', bodyColor: '#16a34a', trimColor: '#fef08a' },
  { threshold: 40, coins: 90, blueCoins: 5, shards: 1, exp: 35, topColor: '#93c5fd', bodyColor: '#3b82f6', trimColor: '#e2e8f0' },
  { threshold: 70, coins: 160, blueCoins: 10, shards: 1, exp: 60, topColor: '#fde047', bodyColor: '#eab308', trimColor: '#fffbeb' },
  { threshold: 100, coins: 300, blueCoins: 20, shards: 2, exp: 110, topColor: '#c084fc', bodyColor: '#9333ea', trimColor: '#fde047' },
];

const FAMILY_CHEST_MILESTONES: ChestMilestone[] = [
  { threshold: 20, coins: 35, blueCoins: 20, shards: 0, exp: 25, topColor: '#4ade80', bodyColor: '#16a34a', trimColor: '#fef08a' },
  { threshold: 60, coins: 85, blueCoins: 45, shards: 1, exp: 50, topColor: '#60a5fa', bodyColor: '#2563eb', trimColor: '#e2e8f0' },
  { threshold: 100, coins: 180, blueCoins: 90, shards: 2, exp: 95, topColor: '#fde047', bodyColor: '#eab308', trimColor: '#fffbeb' },
];

interface TaskRowDef {
  id: string;
  tab: TaskTab;
  title: string;
  subtitle: string;
  coins: number;
  blueCoins?: number;
  orangeCoins?: number;
  activeness: number;
  exp: number;
  shards?: number;
  familyPts?: number;
  isReady: boolean;
  isClaimed: boolean;
  progressText?: string;
  onGo: () => void;
}

interface FamilyShopReward {
  id: string;
  category: FamilyShopCategory;
  title: string;
  costPts: number;
  coinsGain: number;
  blueCoinsGain: number;
  charmGain: number;
  shardsGain: number;
  bgTint: string;
  accent: string;
}

const FAMILY_SHOP_ITEMS: FamilyShopReward[] = [
  {
    id: 'fam_pack_small',
    category: 'coins',
    title: '50 Gold Pack',
    costPts: 30,
    coinsGain: 50,
    blueCoinsGain: 15,
    charmGain: 0,
    shardsGain: 0,
    bgTint: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30',
    accent: 'text-amber-500',
  },
  {
    id: 'fam_pack_med',
    category: 'coins',
    title: '120 Gold Chest',
    costPts: 65,
    coinsGain: 120,
    blueCoinsGain: 35,
    charmGain: 0,
    shardsGain: 0,
    bgTint: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30',
    accent: 'text-amber-500',
  },
  {
    id: 'fam_pack_grand',
    category: 'coins',
    title: '250 Gold Reserve',
    costPts: 120,
    coinsGain: 250,
    blueCoinsGain: 75,
    charmGain: 0,
    shardsGain: 0,
    bgTint: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30',
    accent: 'text-amber-500',
  },
  {
    id: 'fam_gift_shard',
    category: 'gifts',
    title: 'Rare Shard Gift',
    costPts: 75,
    coinsGain: 20,
    blueCoinsGain: 20,
    charmGain: 25,
    shardsGain: 1,
    bgTint: 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30',
    accent: 'text-sky-500',
  },
  {
    id: 'fam_gift_heart',
    category: 'gifts',
    title: 'Family Heart Card',
    costPts: 45,
    coinsGain: 15,
    blueCoinsGain: 15,
    charmGain: 45,
    shardsGain: 0,
    bgTint: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30',
    accent: 'text-rose-500',
  },
  {
    id: 'fam_gift_star',
    category: 'gifts',
    title: 'Golden Star Tribute',
    costPts: 100,
    coinsGain: 60,
    blueCoinsGain: 40,
    charmGain: 90,
    shardsGain: 1,
    bgTint: 'bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/30',
    accent: 'text-purple-500',
  },
];

const ChestSvg: React.FC<{ chest: ChestMilestone; unlocked: boolean; claimed: boolean }> = ({
  chest,
  unlocked,
  claimed,
}) => (
  <svg viewBox="0 0 48 44" className="w-10 h-10 drop-shadow" aria-hidden="true">
    <rect x="6" y="16" width="36" height="22" rx="4" fill={chest.bodyColor} stroke={chest.trimColor} strokeWidth="2.2" />
    <path
      d="M6 17c0-6 5-10 18-10s18 4 18 10H6z"
      fill={chest.topColor}
      stroke={chest.trimColor}
      strokeWidth="2.2"
    />
    <rect x="20" y="15" width="8" height="10" rx="2" fill={chest.trimColor} />
    <circle cx="24" cy="20" r="2" fill="#78350f" />
    {unlocked && !claimed && (
      <circle cx="39" cy="8" r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
    )}
  </svg>
);

export const TasksView: React.FC<TasksViewProps> = ({
  player,
  allPlayersCount = 1,
  onBack,
  onGoToGame,
  onGoToTab,
}) => {
  const [activeTab, setActiveTab] = useState<TaskTab>('daily');
  const [familySubView, setFamilySubView] = useState<'tasks' | 'shop'>('tasks');
  const [familyShopCat, setFamilyShopCat] = useState<'all' | FamilyShopCategory>('all');
  const [dailyState, setDailyState] = useState<DailyTaskTrackerState>(() =>
    loadDailyTaskState(player.uid)
  );
  const [milestones, setMilestones] = useState<string[]>(() =>
    loadPermanentMilestones(player.uid)
  );
  const [familyPts, setFamilyPts] = useState<number>(() => loadFamilyPoints(player.uid));
  const [myGuild, setMyGuild] = useState<Guild | null>(null);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [istClockText, setIstClockText] = useState('');

  const liveTime = useLiveApiTime(15000);

  useEffect(() => {
    setDailyState(loadDailyTaskState(player.uid));
    setMilestones(loadPermanentMilestones(player.uid));
    setFamilyPts(loadFamilyPoints(player.uid));
  }, [player.uid, player.gamesPlayed, player.giftsSentCount, player.lastPlayedGame, liveTime.todayKey]);

  useEffect(() => {
    if (!player.guildId) {
      setMyGuild(null);
      return;
    }
    getDoc(doc(db, 'guilds', player.guildId))
      .then((snap) => {
        if (snap.exists()) setMyGuild(snap.data() as Guild);
      })
      .catch(() => {});
  }, [player.guildId, familyPts]);

  useEffect(() => {
    setIstClockText(`Reset 12:00 AM (GMT+5.5) · ${getIstClockFormatted()}`);
  }, [liveTime.istClock24h]);

  const hasActivity = (key: string) => dailyState.activities.includes(key);
  const hasMilestone = (key: string) => milestones.includes(key) || hasActivity(key);
  const friendProgressCount = Math.min(50, Math.max(player.inviteCount || 0, Math.max(0, allPlayersCount - 1)));

  // 14 Daily Tasks matching Section 8
  const dailyTasks: TaskRowDef[] = [
    {
      id: 'daily_login',
      tab: 'daily',
      title: 'Daily Login',
      subtitle: 'Log in to RAINAKSH GAMING SYSTEM (RGS) today.',
      coins: 25,
      orangeCoins: 5,
      activeness: 5,
      exp: 10,
      isReady: true,
      isClaimed: dailyState.claimedDailyIds.includes('daily_login'),
      onGo: () => onGoToTab('games'),
    },
    {
      id: 'daily_werewolf',
      tab: 'daily',
      title: 'Play Space Werewolf',
      subtitle: 'Complete 1 round of Space Werewolf.',
      coins: 15,
      orangeCoins: 5,
      activeness: 10,
      exp: 15,
      isReady: hasActivity('SPACE_WEREWOLF') || player.lastPlayedGame === 'SPACE_WEREWOLF',
      isClaimed: dailyState.claimedDailyIds.includes('daily_werewolf'),
      onGo: () => onGoToGame('SPACE_WEREWOLF'),
    },
    {
      id: 'daily_spy',
      tab: 'daily',
      title: "Play Who's the Spy",
      subtitle: "Complete 1 game of Who's the Spy.",
      coins: 20,
      orangeCoins: 10,
      activeness: 10,
      exp: 20,
      isReady: hasActivity('WHO_SPY') || player.lastPlayedGame === 'WHO_SPY',
      isClaimed: dailyState.claimedDailyIds.includes('daily_spy'),
      onGo: () => onGoToGame('WHO_SPY'),
    },
    {
      id: 'daily_mic_grab',
      tab: 'daily',
      title: 'Join Mic Grab',
      subtitle: 'Complete 1 round of Mic Grab.',
      coins: 15,
      orangeCoins: 5,
      activeness: 10,
      exp: 15,
      isReady: hasActivity('MIC_GRAB') || player.lastPlayedGame === 'MIC_GRAB',
      isClaimed: dailyState.claimedDailyIds.includes('daily_mic_grab'),
      onGo: () => onGoToGame('MIC_GRAB'),
    },
    {
      id: 'daily_king_werewolf',
      tab: 'daily',
      title: 'King of Space Werewolf',
      subtitle: 'Win a round of Space Werewolf on the party stage.',
      coins: 40,
      orangeCoins: 20,
      activeness: 15,
      exp: 25,
      isReady:
        player.gamesWon >= 1 &&
        (hasActivity('SPACE_WEREWOLF') || player.lastPlayedGame === 'SPACE_WEREWOLF'),
      isClaimed: dailyState.claimedDailyIds.includes('daily_king_werewolf'),
      onGo: () => onGoToGame('SPACE_WEREWOLF'),
    },
    {
      id: 'daily_gift_relations',
      tab: 'daily',
      title: 'Establish more good relations',
      subtitle: 'Send gifts every day in a Voice Room or Gift Wall.',
      coins: 15,
      orangeCoins: 10,
      activeness: 10,
      exp: 15,
      isReady: hasActivity('gift'),
      isClaimed: dailyState.claimedDailyIds.includes('daily_gift_relations'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'daily_bingo',
      tab: 'daily',
      title: 'Happy Bingo',
      subtitle: 'Play a round of Bingo.',
      coins: 15,
      orangeCoins: 5,
      activeness: 10,
      exp: 15,
      isReady: hasActivity('BINGO') || player.lastPlayedGame === 'BINGO',
      isClaimed: dailyState.claimedDailyIds.includes('daily_bingo'),
      onGo: () => onGoToGame('BINGO'),
    },
    {
      id: 'daily_red_light',
      tab: 'daily',
      title: 'Play Red Light, Green Light',
      subtitle: 'Complete 1 sprint round of Hide & Seek / Red Light.',
      coins: 20,
      orangeCoins: 10,
      activeness: 10,
      exp: 15,
      isReady:
        hasActivity('HIDE_SEEK') ||
        hasActivity('RED_LIGHT') ||
        player.lastPlayedGame === 'HIDE_SEEK',
      isClaimed: dailyState.claimedDailyIds.includes('daily_red_light'),
      onGo: () => onGoToGame('HIDE_SEEK'),
    },
    {
      id: 'daily_voice_room',
      tab: 'daily',
      title: 'Join Voice Room',
      subtitle: 'Enter and chat inside any RAINAKSH GAMING SYSTEM (RGS) Voice Room.',
      coins: 20,
      orangeCoins: 10,
      activeness: 15,
      exp: 20,
      isReady: hasActivity('voice_room'),
      isClaimed: dailyState.claimedDailyIds.includes('daily_voice_room'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'daily_oh_my_card',
      tab: 'daily',
      title: 'Play Oh My Card',
      subtitle: 'Finish 1 match of Oh My Card.',
      coins: 20,
      orangeCoins: 10,
      activeness: 10,
      exp: 20,
      isReady: hasActivity('OH_MY_CARD') || player.lastPlayedGame === 'OH_MY_CARD',
      isClaimed: dailyState.claimedDailyIds.includes('daily_oh_my_card'),
      onGo: () => onGoToGame('OH_MY_CARD'),
    },
    {
      id: 'daily_shining_moment',
      tab: 'daily',
      title: 'Shining Moment',
      subtitle: 'Share or interact with posts on RAINAKSH GAMING SYSTEM (RGS) Moments.',
      coins: 15,
      orangeCoins: 15,
      activeness: 10,
      exp: 15,
      isReady: hasActivity('moment_post') || hasActivity('moment_like'),
      isClaimed: dailyState.claimedDailyIds.includes('daily_shining_moment'),
      onGo: () => onGoToTab('moments'),
    },
    {
      id: 'daily_soulmate',
      tab: 'daily',
      title: 'Soulmate',
      subtitle: 'Hold an active mutual relationship bond.',
      coins: 20,
      orangeCoins: 15,
      activeness: 10,
      exp: 15,
      isReady: player.relationshipTag !== 'NONE' && Boolean(player.relationshipPartnerUid),
      isClaimed: dailyState.claimedDailyIds.includes('daily_soulmate'),
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'daily_happiness',
      tab: 'daily',
      title: 'Happiness',
      subtitle: 'Send or receive a gift on RAINAKSH GAMING SYSTEM (RGS) today.',
      coins: 20,
      orangeCoins: 10,
      activeness: 10,
      exp: 15,
      isReady:
        hasActivity('gift') ||
        (player.giftsSentCount ?? 0) >= 1 ||
        (player.giftsReceivedCount ?? 0) >= 1,
      isClaimed: dailyState.claimedDailyIds.includes('daily_happiness'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'daily_buy_gold',
      tab: 'daily',
      title: 'Buy Gold',
      subtitle: 'Top up Gold in the RAINAKSH GAMING SYSTEM (RGS) Shop.',
      coins: 60,
      orangeCoins: 30,
      activeness: 20,
      exp: 30,
      isReady: hasActivity('BUY_GOLD'),
      isClaimed: dailyState.claimedDailyIds.includes('daily_buy_gold'),
      onGo: () => onGoToTab('store'),
    },
    {
      id: 'daily_typing_arena',
      tab: 'daily',
      title: 'Typing Rainaksh Sprint',
      subtitle: 'Complete 1 lesson, nitro race, or boss battle in Typing Rainaksh.',
      coins: 35,
      orangeCoins: 15,
      activeness: 15,
      exp: 30,
      shards: 1,
      isReady: hasActivity('TYPING_ARENA') || player.lastPlayedGame === 'TYPING_ARENA',
      isClaimed: dailyState.claimedDailyIds.includes('daily_typing_arena'),
      onGo: () => onGoToGame('TYPING_ARENA'),
    },
    {
      id: 'daily_word_chain',
      tab: 'daily',
      title: 'Word Chain & Trivia Blitz',
      subtitle: 'Finish 1 match of Word Chain & Rapid Trivia.',
      coins: 25,
      orangeCoins: 10,
      activeness: 10,
      exp: 20,
      isReady: hasActivity('WORD_CHAIN') || player.lastPlayedGame === 'WORD_CHAIN',
      isClaimed: dailyState.claimedDailyIds.includes('daily_word_chain'),
      onGo: () => onGoToGame('WORD_CHAIN'),
    },
  ];

  // 13 Growth Milestones matching Section 8
  const growthTasks: TaskRowDef[] = [
    {
      id: 'growth_deep_love',
      tab: 'growth',
      title: 'Deep Love',
      subtitle: 'Reach 500+ Intimacy / Guard points with your partner.',
      coins: 150,
      orangeCoins: 40,
      activeness: 0,
      exp: 60,
      shards: 1,
      isReady: (player.relationshipPoints || 0) >= 500 || (player.totalCoinsGifted ?? 0) >= 1000,
      isClaimed: player.completedTasks.includes('growth_deep_love'),
      progressText: `${Math.min(500, player.relationshipPoints || 0)}/500`,
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'growth_forever_love',
      tab: 'growth',
      title: 'Forever Love',
      subtitle: 'Reach 2,000+ Coins gifted across Voice Rooms & BFFs.',
      coins: 280,
      orangeCoins: 60,
      activeness: 0,
      exp: 100,
      shards: 2,
      isReady: (player.totalCoinsGifted ?? 0) >= 2000,
      isClaimed: player.completedTasks.includes('growth_forever_love'),
      progressText: `${Math.min(2000, player.totalCoinsGifted ?? 0)}/2000`,
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'growth_love_seasons',
      tab: 'growth',
      title: 'Love for All Seasons',
      subtitle: 'Maintain a 7-day check-in streak and active bond.',
      coins: 350,
      orangeCoins: 80,
      activeness: 0,
      exp: 120,
      shards: 2,
      isReady: (player.streakDays || 0) >= 7 && player.relationshipTag !== 'NONE',
      isClaimed: player.completedTasks.includes('growth_love_seasons'),
      progressText: `${Math.min(7, player.streakDays || 0)}/7 Days`,
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'growth_charming_9000',
      tab: 'growth',
      title: 'Charming',
      subtitle: 'Reach 9,000 Charm Points on your RAINAKSH GAMING SYSTEM (RGS) Profile.',
      coins: 400,
      orangeCoins: 100,
      activeness: 0,
      exp: 150,
      shards: 2,
      isReady: (player.charm || 0) >= 9000,
      isClaimed: player.completedTasks.includes('growth_charming_9000'),
      progressText: `${(player.charm || 0).toLocaleString()}/9000`,
      onGo: () => onGoToTab('profile'),
    },
    {
      id: 'growth_social_butterfly',
      tab: 'growth',
      title: 'Social Butterfly',
      subtitle: 'Connect with 50 friends & community players on RAINAKSH GAMING SYSTEM (RGS).',
      coins: 300,
      orangeCoins: 80,
      activeness: 0,
      exp: 120,
      shards: 1,
      isReady: friendProgressCount >= 50,
      isClaimed: player.completedTasks.includes('growth_social_butterfly'),
      progressText: `${friendProgressCount}/50`,
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'growth_in_the_money',
      tab: 'growth',
      title: 'In the Money',
      subtitle: 'Hold 10,000 Gold Coins in your RAINAKSH GAMING SYSTEM (RGS) balance.',
      coins: 250,
      orangeCoins: 50,
      activeness: 0,
      exp: 100,
      shards: 1,
      isReady: (player.coins || 0) >= 10000,
      isClaimed: player.completedTasks.includes('growth_in_the_money'),
      progressText: `${Math.min(10000, player.coins || 0).toLocaleString()}/10000`,
      onGo: () => onGoToTab('store'),
    },
    {
      id: 'growth_first_attempt',
      tab: 'growth',
      title: 'First Attempt',
      subtitle: 'Win in the mini games for the first time.',
      coins: 50,
      activeness: 0,
      exp: 25,
      isReady: player.gamesWon >= 1,
      isClaimed: player.completedTasks.includes('growth_first_attempt'),
      onGo: () => onGoToTab('games'),
    },
    {
      id: 'growth_new_challenger',
      tab: 'growth',
      title: 'New Challenger',
      subtitle: 'Play or win in a board game (Ludo or Bingo) for the first time.',
      coins: 60,
      activeness: 0,
      exp: 30,
      isReady:
        player.gamesPlayed >= 2 ||
        hasMilestone('LUDO') ||
        hasMilestone('BINGO') ||
        player.lastPlayedGame === 'LUDO' ||
        player.lastPlayedGame === 'BINGO',
      isClaimed: player.completedTasks.includes('growth_new_challenger'),
      onGo: () => onGoToGame('LUDO'),
    },
    {
      id: 'growth_first_show',
      tab: 'growth',
      title: 'First Show',
      subtitle: 'Visit or host a Voice Room stage for the first time.',
      coins: 50,
      activeness: 0,
      exp: 25,
      isReady: hasMilestone('voice_room') || player.activeness >= 30,
      isClaimed: player.completedTasks.includes('growth_first_show'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'growth_make_friends',
      tab: 'growth',
      title: 'Make Friends',
      subtitle: 'Connect with a friend or invite 1 player to RAINAKSH GAMING SYSTEM (RGS).',
      coins: 80,
      activeness: 0,
      exp: 40,
      isReady: player.inviteCount >= 1 || player.relationshipTag !== 'NONE',
      isClaimed: player.completedTasks.includes('growth_make_friends'),
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'growth_soulmate',
      tab: 'growth',
      title: 'Soulmate',
      subtitle: 'Make a mutual relationship bond (CP / Bestie / Soulmate).',
      coins: 120,
      activeness: 0,
      exp: 60,
      shards: 1,
      isReady: player.relationshipTag !== 'NONE' && Boolean(player.relationshipPartnerUid),
      isClaimed: player.completedTasks.includes('growth_soulmate'),
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'growth_send_gift',
      tab: 'growth',
      title: 'Send Gift',
      subtitle: 'Send a gift for the first time.',
      coins: 60,
      activeness: 0,
      exp: 30,
      isReady: (player.giftsSentCount ?? 0) >= 1 || hasMilestone('gift'),
      isClaimed: player.completedTasks.includes('growth_send_gift'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'growth_fun_times',
      tab: 'growth',
      title: 'Fun Times',
      subtitle: 'Post something on the Moments for the first time.',
      coins: 90,
      activeness: 0,
      exp: 45,
      shards: 1,
      isReady: hasMilestone('moment_post') || player.activeness >= 40,
      isClaimed: player.completedTasks.includes('growth_fun_times'),
      onGo: () => onGoToTab('moments'),
    },
    {
      id: 'growth_social_links',
      tab: 'growth',
      title: 'Social Link Hub Creator',
      subtitle: 'Connect at least 1 social media link in your Profile Link Hub.',
      coins: 120,
      orangeCoins: 30,
      activeness: 0,
      exp: 60,
      shards: 1,
      isReady: Object.keys(player.socialLinks || {}).length >= 1 || hasMilestone('SOCIAL_LINKS'),
      isClaimed: player.completedTasks.includes('growth_social_links'),
      progressText: `${Math.min(1, Object.keys(player.socialLinks || {}).length)}/1`,
      onGo: () => onGoToTab('profile'),
    },
    {
      id: 'growth_typing_45wpm',
      tab: 'growth',
      title: 'Turbo Typist (45+ WPM)',
      subtitle: 'Reach 45+ WPM in any Typing Rainaksh race, lesson, or boss battle.',
      coins: 180,
      orangeCoins: 45,
      activeness: 0,
      exp: 90,
      shards: 2,
      isReady: (player.typingBestWpm || 0) >= 45 || hasMilestone('TYPING_45WPM'),
      isClaimed: player.completedTasks.includes('growth_typing_45wpm'),
      progressText: `${Math.min(45, player.typingBestWpm || 0)}/45 WPM`,
      onGo: () => onGoToGame('TYPING_ARENA'),
    },
  ];

  // 6 Family Tasks matching Section 8
  const familyTasks: TaskRowDef[] = [
    {
      id: 'fam_gacha_expert',
      tab: 'family',
      title: 'Gacha Expert',
      subtitle: 'Open a Mystery / Blind Box gift or craft with Rare Shards.',
      coins: 25,
      blueCoins: 20,
      activeness: 20,
      exp: 20,
      familyPts: 35,
      isReady: Boolean(player.guildId) && ((player.giftsSentCount ?? 0) >= 1 || hasActivity('gift')),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_gacha_expert'),
      onGo: () => onGoToTab('store'),
    },
    {
      id: 'fam_send_gifts_group',
      tab: 'family',
      title: 'Send Gifts in Family Group',
      subtitle: 'Send a message, rally, or gift with your Family squad.',
      coins: 30,
      blueCoins: 25,
      activeness: 20,
      exp: 25,
      familyPts: 45,
      isReady: Boolean(player.guildId) && (hasActivity('FAMILY_CHAT') || hasActivity('gift')),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_send_gifts_group'),
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'fam_love_family',
      tab: 'family',
      title: 'Love Family',
      subtitle: 'Sign in and represent your Family Guild on RAINAKSH GAMING SYSTEM (RGS) today.',
      coins: 20,
      blueCoins: 15,
      activeness: 15,
      exp: 15,
      familyPts: 30,
      isReady: Boolean(player.guildId),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_love_family'),
      onGo: () => onGoToTab('social'),
    },
    {
      id: 'fam_family_hope',
      tab: 'family',
      title: 'Family Hope',
      subtitle: 'Join a Voice Room stage carrying your Family Guild banner.',
      coins: 25,
      blueCoins: 20,
      activeness: 20,
      exp: 20,
      familyPts: 40,
      isReady: Boolean(player.guildId) && hasActivity('voice_room'),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_family_hope'),
      onGo: () => onGoToTab('lobby'),
    },
    {
      id: 'fam_family_activeness',
      tab: 'family',
      title: 'Family Activeness',
      subtitle: 'Finish any party match to boost Family Activeness & Fund.',
      coins: 35,
      blueCoins: 25,
      activeness: 25,
      exp: 25,
      familyPts: 50,
      isReady:
        Boolean(player.guildId) &&
        player.gamesPlayed >= 1 &&
        (hasActivity('WHO_SPY') ||
          hasActivity('OH_MY_CARD') ||
          hasActivity('BINGO') ||
          hasActivity('SPACE_WEREWOLF') ||
          hasActivity('LUDO') ||
          hasActivity('HIDE_SEEK') ||
          hasActivity('DRAW_GUESS')),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_family_activeness'),
      onGo: () => onGoToTab('games'),
    },
    {
      id: 'fam_family_growth',
      tab: 'family',
      title: 'Family Growth',
      subtitle: 'Contribute to your Family Fund or hold a mutual bond.',
      coins: 40,
      blueCoins: 30,
      activeness: 20,
      exp: 30,
      familyPts: 55,
      isReady:
        Boolean(player.guildId) &&
        ((myGuild?.familyFund ?? 0) >= 500 || player.relationshipTag !== 'NONE'),
      isClaimed: dailyState.claimedFamilyIds.includes('fam_family_growth'),
      onGo: () => onGoToTab('store'),
    },
  ];

  const handleClaimTask = async (task: TaskRowDef) => {
    if (!task.isReady || task.isClaimed || busyId) return;
    setBusyId(task.id);
    const nextExp = Math.max(0, Math.round((player.exp || 0) + task.exp));
    const nextShards = Math.max(0, Math.round((player.cosmeticShards ?? 0) + (task.shards ?? 0)));
    const nextBlue = Math.max(0, Math.round((player.blueCoins ?? 0) + (task.blueCoins ?? 0)));
    const nextOrange = Math.max(0, Math.round((player.orangeCoins ?? 0) + (task.orangeCoins ?? 0)));

    const updates: Record<string, unknown> = {
      coins: Math.max(0, Math.round((player.coins || 0) + task.coins)),
      blueCoins: nextBlue,
      orangeCoins: nextOrange,
      exp: nextExp,
      level: computeLevelFromExp(nextExp),
      activeness: Math.max(0, Math.round((player.activeness || 0) + task.activeness)),
      cosmeticShards: nextShards,
    };

    if (task.tab === 'growth') {
      updates.completedTasks = [...player.completedTasks, task.id].slice(0, 60);
    }

    try {
      await safeUpdatePlayerDoc(player.uid, updates);

      if (task.tab === 'daily') {
        const nextDaily: DailyTaskTrackerState = {
          ...dailyState,
          claimedDailyIds: [...dailyState.claimedDailyIds, task.id],
          todayActiveness: dailyState.todayActiveness + task.activeness,
        };
        saveDailyTaskState(player.uid, nextDaily);
        setDailyState(nextDaily);
      } else if (task.tab === 'family') {
        const nextDaily: DailyTaskTrackerState = {
          ...dailyState,
          claimedFamilyIds: [...dailyState.claimedFamilyIds, task.id],
          todayFamilyActiveness: dailyState.todayFamilyActiveness + task.activeness,
        };
        saveDailyTaskState(player.uid, nextDaily);
        setDailyState(nextDaily);
        if (task.familyPts) {
          const nextPts = saveFamilyPoints(player.uid, familyPts + task.familyPts);
          setFamilyPts(nextPts);
        }
        if (player.guildId) {
          try {
            await updateDoc(doc(db, 'guilds', player.guildId), {
              activeness: increment(task.familyPts || 25),
              familyFund: increment(Math.max(25, task.blueCoins || 20)),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-blocking guild sync
          }
        }
      }

      audioFx.coin();
      const extras = [
        task.blueCoins ? `+${task.blueCoins} Blue Coins` : '',
        task.orangeCoins ? `+${task.orangeCoins} Orange Coins` : '',
        task.shards ? `+${task.shards} Rare Shard` : '',
        task.familyPts ? `+${task.familyPts} Family Pts` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      setNotice(
        `Claimed ${task.title}: +${task.coins} Gold${extras ? ` (${extras})` : ''}!`
      );
      window.setTimeout(() => setNotice(''), 3200);
    } catch (err) {
      audioFx.error();
      setNotice(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to claim task right now. Please try again.'
      );
    } finally {
      setBusyId('');
    }
  };

  const handleClaimChest = async (chest: ChestMilestone, kind: 'daily' | 'family') => {
    const score = kind === 'daily' ? dailyState.todayActiveness : dailyState.todayFamilyActiveness;
    const claimedList = kind === 'daily' ? dailyState.claimedChests : dailyState.claimedFamilyChests;
    const unlocked = score >= chest.threshold;
    const claimed = claimedList.includes(chest.threshold);
    if (!unlocked || claimed || busyId) return;

    const chestKey = `${kind}_chest_${chest.threshold}`;
    setBusyId(chestKey);
    const nextExp = Math.max(0, Math.round((player.exp || 0) + chest.exp));
    const nextShards = Math.max(0, Math.round((player.cosmeticShards ?? 0) + chest.shards));
    const nextBlue = Math.max(0, Math.round((player.blueCoins ?? 0) + chest.blueCoins));
    try {
      await safeUpdatePlayerDoc(player.uid, {
        coins: Math.max(0, Math.round((player.coins || 0) + chest.coins)),
        blueCoins: nextBlue,
        exp: nextExp,
        level: computeLevelFromExp(nextExp),
        cosmeticShards: nextShards,
      });
      const nextDaily: DailyTaskTrackerState =
        kind === 'daily'
          ? {
              ...dailyState,
              claimedChests: [...dailyState.claimedChests, chest.threshold],
            }
          : {
              ...dailyState,
              claimedFamilyChests: [...dailyState.claimedFamilyChests, chest.threshold],
            };
      saveDailyTaskState(player.uid, nextDaily);
      setDailyState(nextDaily);
      audioFx.victory();
      const extras = [
        chest.blueCoins > 0 ? `+${chest.blueCoins} Blue Coins` : '',
        chest.shards > 0 ? `+${chest.shards} Rare Shard(s)` : '',
      ]
        .filter(Boolean)
        .join(' & ');
      setNotice(
        `${kind === 'family' ? 'Family ' : ''}Activeness ${chest.threshold} Chest opened: +${chest.coins} Gold${extras ? ` & ${extras}` : ''}!`
      );
      window.setTimeout(() => setNotice(''), 3200);
    } catch (err) {
      audioFx.error();
      setNotice(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to open chest right now. Please try again.'
      );
    } finally {
      setBusyId('');
    }
  };

  const handleRedeemFamilyItem = async (item: FamilyShopReward) => {
    if (familyPts < item.costPts || busyId) return;
    setBusyId(item.id);
    try {
      await safeUpdatePlayerDoc(player.uid, {
        coins: Math.max(0, Math.round((player.coins || 0) + item.coinsGain)),
        blueCoins: Math.max(0, Math.round((player.blueCoins ?? 0) + item.blueCoinsGain)),
        charm: Math.max(0, Math.round((player.charm || 0) + item.charmGain)),
        cosmeticShards: Math.max(0, Math.round((player.cosmeticShards ?? 0) + item.shardsGain)),
      });
      const nextPts = saveFamilyPoints(player.uid, familyPts - item.costPts);
      setFamilyPts(nextPts);
      audioFx.victory();
      setNotice(
        `Exchanged ${item.title}: +${item.coinsGain} Gold · +${item.blueCoinsGain} Blue Coins${item.charmGain ? ` · +${item.charmGain} Charm` : ''}!`
      );
      window.setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      audioFx.error();
      setNotice(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to redeem item right now. Please try again.'
      );
    } finally {
      setBusyId('');
    }
  };

  const shownTasks =
    activeTab === 'daily' ? dailyTasks : activeTab === 'growth' ? growthTasks : familyTasks;

  const dailyClaimableCount = dailyTasks.filter((t) => t.isReady && !t.isClaimed).length;
  const growthClaimableCount = growthTasks.filter((t) => t.isReady && !t.isClaimed).length;
  const familyClaimableCount = familyTasks.filter((t) => t.isReady && !t.isClaimed).length;
  const dailyProgressPct = Math.min(100, Math.round((dailyState.todayActiveness / 100) * 100));
  const familyProgressPct = Math.min(100, Math.round((dailyState.todayFamilyActiveness / 100) * 100));

  const visibleShopItems =
    familyShopCat === 'all'
      ? FAMILY_SHOP_ITEMS
      : FAMILY_SHOP_ITEMS.filter((i) => i.category === familyShopCat);

  return (
    <div className="max-w-2xl mx-auto -mt-4 sm:mt-0 rounded-none sm:rounded-3xl overflow-hidden border-0 sm:border sm:border-slate-200 dark:sm:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
      {/* Emerald/Mint Top Header (Curved Chest Header on Daily & Family, Compact on Growth) */}
      <div
        className={`relative bg-gradient-to-br from-teal-600 via-emerald-600 to-emerald-500 text-white px-4 pt-3 shadow-sm transition-all ${
          activeTab !== 'growth' ? 'pb-7 rounded-b-[28px]' : 'pb-3.5'
        }`}
      >
        {/* Top Row: Back Arrow + Daily / Growth / Family Tabs */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              audioFx.tap();
              onBack();
            }}
            className="p-2 -ml-2 rounded-xl hover:bg-white/15 transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Back to Games"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-6 sm:gap-9">
            {[
              { id: 'daily' as const, label: 'Daily', dot: dailyClaimableCount > 0 },
              { id: 'growth' as const, label: 'Growth', dot: growthClaimableCount > 0 },
              { id: 'family' as const, label: 'Family', dot: familyClaimableCount > 0 },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    audioFx.tap();
                    setActiveTab(tab.id);
                  }}
                  className={`relative py-1.5 text-sm sm:text-base transition-all ${
                    active ? 'font-extrabold text-white' : 'font-medium text-white/80 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.dot && (
                    <span className="absolute -top-0.5 -right-2.5 w-2 h-2 rounded-full bg-rose-500" />
                  )}
                  {active && (
                    <span className="block h-[3px] w-7 bg-white rounded-full mx-auto mt-1" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="w-10" aria-hidden="true" />
        </div>

        {/* Daily Activeness & 4 Chests Milestone Track */}
        {activeTab === 'daily' && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-white/95">
              <span className="font-semibold tabular-nums">
                Today&apos;s Activeness{' '}
                <span className="font-extrabold text-sm">{dailyState.todayActiveness}</span>
              </span>
              <span className="text-[11px] text-white/90 tabular-nums">{istClockText}</span>
            </div>

            <div className="mt-4 relative pt-1">
              <div className="absolute left-6 right-6 top-6 h-2 rounded-full bg-black/20 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-300 to-yellow-200 rounded-full transition-all duration-300"
                  style={{ width: `${dailyProgressPct}%` }}
                />
              </div>

              <div className="relative z-10 grid grid-cols-4 gap-2 text-center">
                {DAILY_CHEST_MILESTONES.map((chest) => {
                  const unlocked = dailyState.todayActiveness >= chest.threshold;
                  const claimed = dailyState.claimedChests.includes(chest.threshold);
                  return (
                    <button
                      key={chest.threshold}
                      type="button"
                      disabled={!unlocked || claimed || busyId === `daily_chest_${chest.threshold}`}
                      onClick={() => handleClaimChest(chest, 'daily')}
                      className={`flex flex-col items-center gap-1 transition-transform ${
                        unlocked && !claimed ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
                      }`}
                      title={
                        claimed
                          ? 'Chest Claimed'
                          : unlocked
                            ? `Tap to claim +${chest.coins} Gold!`
                            : `Reach ${chest.threshold} Today's Activeness to unlock`
                      }
                    >
                      <div className={`relative ${unlocked && !claimed ? 'animate-bounce' : ''}`}>
                        <ChestSvg chest={chest} unlocked={unlocked} claimed={claimed} />
                        {claimed && (
                          <span className="absolute -bottom-0.5 -right-1 w-4 h-4 rounded-full bg-emerald-600 border border-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 text-white" />
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold tabular-nums text-white drop-shadow-sm">
                        {chest.threshold}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Family Activeness & 3 Chests Track (20 / 60 / 100) */}
        {activeTab === 'family' && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-white/95">
              <span className="font-semibold tabular-nums">
                Family Activeness{' '}
                <span className="font-extrabold text-sm">{dailyState.todayFamilyActiveness}</span>
              </span>
              <span className="text-[11px] text-white/90 tabular-nums">{istClockText}</span>
            </div>

            <div className="mt-4 relative pt-1">
              <div className="absolute left-10 right-10 top-6 h-2 rounded-full bg-black/20 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-300 to-amber-300 rounded-full transition-all duration-300"
                  style={{ width: `${familyProgressPct}%` }}
                />
              </div>

              <div className="relative z-10 grid grid-cols-3 gap-3 text-center">
                {FAMILY_CHEST_MILESTONES.map((chest) => {
                  const unlocked = dailyState.todayFamilyActiveness >= chest.threshold;
                  const claimed = dailyState.claimedFamilyChests.includes(chest.threshold);
                  return (
                    <button
                      key={chest.threshold}
                      type="button"
                      disabled={!unlocked || claimed || busyId === `family_chest_${chest.threshold}`}
                      onClick={() => handleClaimChest(chest, 'family')}
                      className={`flex flex-col items-center gap-1 transition-transform ${
                        unlocked && !claimed ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
                      }`}
                      title={
                        claimed
                          ? 'Family Chest Claimed'
                          : unlocked
                            ? `Tap to claim +${chest.coins} Gold & +${chest.blueCoins} Blue Coins!`
                            : `Reach ${chest.threshold} Family Activeness to unlock`
                      }
                    >
                      <div className={`relative ${unlocked && !claimed ? 'animate-bounce' : ''}`}>
                        <ChestSvg chest={chest} unlocked={unlocked} claimed={claimed} />
                        {claimed && (
                          <span className="absolute -bottom-0.5 -right-1 w-4 h-4 rounded-full bg-emerald-600 border border-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 text-white" />
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold tabular-nums text-white drop-shadow-sm">
                        {chest.threshold}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Family Guild Balance, Family Fund, Family Coin & Sub-Switcher */}
      {activeTab === 'family' && (
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {player.guildName ? `${player.guildName} (#${player.guildId})` : 'No Family Guild Joined'}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {player.guildId
                    ? `Family Fund: ${(myGuild?.familyFund ?? 0).toLocaleString()} · Members: ${myGuild?.memberCount ?? 1}/${myGuild?.maxMembers ?? 70}+`
                    : 'Join or found a Family to unlock Family Tasks & Chests'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
              <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                <Gem className="w-3.5 h-3.5" />
                {(player.blueCoins ?? 0).toLocaleString()} Blue Coins
              </span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Star className="w-3.5 h-3.5 fill-amber-400" />
                {familyPts} Family Pts
              </span>
              <span className="inline-flex items-center gap-1 text-orange-500">
                <Coins className="w-3.5 h-3.5" />
                {player.coins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setFamilySubView('tasks')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  familySubView === 'tasks'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Family Tasks
              </button>
              <button
                type="button"
                onClick={() => setFamilySubView('shop')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  familySubView === 'shop'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Family Exchange Shop
              </button>
            </div>

            {!player.guildId && (
              <button
                type="button"
                onClick={() => onGoToTab('social')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                Join Family
              </button>
            )}
          </div>
        </div>
      )}

      {/* Notice Banner */}
      {notice && (
        <div className="mx-4 mt-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Family Exchange Shop View */}
      {activeTab === 'family' && familySubView === 'shop' ? (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Gift Cards &amp; Blue Coin Exchange
            </div>
            <div className="flex items-center gap-1 text-xs">
              {(['all', 'coins', 'gifts'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFamilyShopCat(c)}
                  className={`px-2.5 py-1 rounded-lg font-semibold capitalize ${
                    familyShopCat === c
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {visibleShopItems.map((item) => {
              const affordable = familyPts >= item.costPts;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3.5 flex flex-col items-center text-center gap-2 ${item.bgTint}`}
                >
                  <div className={`w-11 h-11 rounded-2xl bg-white dark:bg-slate-900 flex items-center justify-center shadow-sm ${item.accent}`}>
                    {item.category === 'coins' ? (
                      <Coins className="w-6 h-6" />
                    ) : item.shardsGain > 0 ? (
                      <Gem className="w-6 h-6" />
                    ) : (
                      <Heart className="w-6 h-6 fill-current" />
                    )}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    +{item.coinsGain}g · +{item.blueCoinsGain} Blue
                    {item.charmGain ? ` · +${item.charmGain} Charm` : ''}
                    {item.shardsGain ? ` · +${item.shardsGain} Shard` : ''}
                  </div>
                  <button
                    type="button"
                    disabled={!affordable || busyId === item.id}
                    onClick={() => handleRedeemFamilyItem(item)}
                    className="w-full mt-1 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold disabled:opacity-45 transition-colors tabular-nums"
                  >
                    {busyId === item.id ? '...' : `Claim · ${item.costPts} Pts`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Clean White Tasks List (Daily / Growth / Family Tasks) */
        <div className="divide-y divide-slate-100 dark:divide-slate-800 px-4 py-2">
          {shownTasks.map((task) => {
            const claiming = busyId === task.id;
            return (
              <div
                key={task.id}
                className="py-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {task.title}
                    </h3>
                    {task.progressText && (
                      <span className="text-xs font-mono-num font-semibold text-slate-400">
                        ({task.progressText})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{task.subtitle}</p>

                  {/* Reward Chips */}
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs font-semibold tabular-nums">
                    {task.coins > 0 && (
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                        <Coins className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                        x{task.coins}
                      </span>
                    )}
                    {task.blueCoins && task.blueCoins > 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                        <Gem className="w-3.5 h-3.5" />
                        +{task.blueCoins} Blue
                      </span>
                    )}
                    {task.orangeCoins && task.orangeCoins > 0 && (
                      <span className="inline-flex items-center gap-1 text-orange-500">
                        <Coins className="w-3.5 h-3.5" />
                        +{task.orangeCoins} Orange
                      </span>
                    )}
                    {task.activeness > 0 && (
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                        <Heart className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                        x{task.activeness}
                      </span>
                    )}
                    {task.exp > 0 && (
                      <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                        <Hexagon className="w-3.5 h-3.5 text-sky-500 fill-sky-400" />
                        x{task.exp}
                      </span>
                    )}
                    {task.shards && task.shards > 0 && (
                      <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400">
                        <Gem className="w-3.5 h-3.5" />
                        x{task.shards}
                      </span>
                    )}
                    {task.familyPts && task.familyPts > 0 && (
                      <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                        <Star className="w-3.5 h-3.5 fill-sky-400" />
                        +{task.familyPts} Pts
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Pill CTA: Claim (Yellow/Amber) / Go (Emerald Green) / Done */}
                <div className="shrink-0">
                  {task.isClaimed ? (
                    <span className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 text-xs font-bold min-w-[78px] justify-center">
                      <Check className="w-3.5 h-3.5" />
                      Done
                    </span>
                  ) : task.isReady ? (
                    <button
                      type="button"
                      disabled={claiming}
                      onClick={() => handleClaimTask(task)}
                      className="px-5 py-1.5 rounded-full bg-[#facc15] hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-sm min-w-[78px] transition-colors disabled:opacity-50"
                    >
                      {claiming ? '...' : 'Claim'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        audioFx.tap();
                        task.onGo();
                      }}
                      className="px-5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm min-w-[78px] whitespace-nowrap transition-colors"
                    >
                      Go
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
