export const PLAYER_CODE_REGEX = /^[A-Z0-9]{4,16}$/;
export const USERNAME_REGEX = /^[a-zA-Z0-9]{3,16}$/;
export const ROOM_ID_REGEX = /^[0-9]{5,8}$/;
export const GUILD_ID_REGEX = /^[A-Z0-9]{4,12}$/;
export const RGS_ADMIN_AUTH_EMAIL = 'admin.rainaksh@rgs.system';

import { RGS_MEDIA } from '../assets/mediaCatalog';

export type GenderType = 'male' | 'female' | 'other';
export type RelationshipTagType = 'NONE' | 'CP' | 'BESTIE' | 'BRO' | 'SIS' | 'MENTOR' | 'RIVAL';
export type RoomTopicType = 'Party' | 'Music' | 'Gaming' | 'Chill' | 'Quiz';

export type PartyGameType =
  | 'NONE'
  | 'DRAW_GUESS'
  | 'LUDO'
  | 'WHO_SPY'
  | 'SPATIAL_3D'
  | 'TRICKSTER_CAFE'
  | 'HIDE_SEEK'
  | 'SPACE_WEREWOLF'
  | 'OH_MY_CARD'
  | 'BINGO'
  | 'MIC_GRAB'
  | 'TYPING_ARENA'
  | 'WORD_CHAIN';
export type RoomThemeType = 'lounge' | 'beach' | 'nightclub' | 'cabin';
export type EmoteType = 'wave' | 'dance' | 'jump' | 'heart' | 'fire' | 'crown' | 'laugh';

export interface AvatarConfig {
  skinTone: string;
  hairStyle: 'fade' | 'bob' | 'spiky' | 'bun' | 'sleek';
  hairColor: string;
  eyeColor: string;
  outfitStyle: 'jacket' | 'hoodie' | 'varsity' | 'blazer';
  outfitColor: string;
  accessory: 'none' | 'glasses' | 'headphones' | 'crown' | 'visor';
  aura: 'none' | 'gold' | 'cyan' | 'emerald' | 'crimson';
  photoDataUrl?: string;
  coverPhotoDataUrl?: string;
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skinTone: '#d99b78',
  hairStyle: 'fade',
  hairColor: '#1e293b',
  eyeColor: '#2563eb',
  outfitStyle: 'varsity',
  outfitColor: '#2563eb',
  accessory: 'headphones',
  aura: 'gold',
};

export interface PlayerProfile {
  uid: string;
  playerCode: string; // Non-editable User ID / Game ID / Sponsor ID e.g. PLAYERRK01
  username: string; // Editable alphanumeric only, globally unique across usernames/IDs/rooms
  usernameLower: string;
  roomId: string; // Non-editable digits-only Unique Voice Room ID
  sponsorId: string; // Non-editable referrer playerCode
  displayName: string;
  bio: string;
  gender: GenderType;
  coins: number;
  blueCoins?: number;
  orangeCoins?: number;
  diamonds: number;
  cosmeticShards?: number;
  exp: number;
  level: number;
  charm: number;
  activeness: number;
  streakDays: number;
  lastCheckInDate: string;
  weeklyPopupClaimedOnce?: boolean;
  claimedWeeklyDays: string[];
  completedTasks: string[];
  ownedFrames: string[];
  activeFrame: string;
  ownedSkins: string[];
  avatarConfig: AvatarConfig;
  guildId: string;
  guildName: string;
  relationshipPartnerUid: string;
  relationshipPartnerName: string;
  relationshipTag: RelationshipTagType;
  relationshipPoints: number;
  isMuted: boolean;
  isBanned: boolean;
  role: 'user' | 'admin';
  inviteCount: number;
  gamesPlayed: number;
  gamesWon: number;
  totalCoinsGifted?: number;
  giftsSentCount?: number;
  interests?: string[];
  preferredLanguage?: string;
  lastPlayedGame?: PartyGameType;
  featuredBadge?: string;
  country?: string;
  activeTitle?: string;
  activeChatBubble?: string;
  activeProfileEffect?: string;
  activeMount?: string;
  activeWallDecor?: string;
  activeGiftBadge?: string;
  activeRoomBackground?: string;
  bffSlotsUnlocked?: number;
  giftStarsTotal?: number;
  giftsReceivedCount?: number;
  ownedShopItems?: string[];
  claimedStarMilestones?: string[];
  socialLinks?: Record<string, string>;
  typingBestWpm?: number;
  typingAvgAccuracy?: number;
  typingLessonsCompleted?: number;
  typingRacesWon?: number;
  typingBossHighScore?: number;
  giveawayTickets?: number;
  activeProfileTheme?: string;
  activeChatBadge?: string;
  accountType?: 'free_gaming' | 'earning_plan';
  selectedPlanId?: string;
  requestedPlanId?: string;
  approvalStatus?: 'active' | 'pending' | 'rejected';
  registrationCompleted?: boolean;
  adminNote?: string;
  watchedRoomIds?: string[];
  securityQuestion?: string;
  preferredTheme?: 'light' | 'dark';
  wallpaperPreset?: string;
  lastActiveTab?: string;
  lastActiveRoomId?: string;
  lastCloudSyncMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationPrefs {
  tournaments: boolean;
  gifts: boolean;
  relationships: boolean;
  guild: boolean;
  sound: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  tournaments: true,
  gifts: true,
  relationships: true,
  guild: true,
  sound: true,
};

export interface PlayerPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  upiAddress?: string;
  paymentRef?: string;
  fullName?: string;
  cityState?: string;
  sponsorInput?: string;
  registrationSource?: string;
  notificationPrefs: NotificationPrefs;
  encryptedSyncBlob: string;
  updatedAt?: unknown;
}

export interface PartyRoom {
  roomId: string;
  hostUid: string;
  hostCode: string;
  hostName: string;
  title: string;
  topic: RoomTopicType;
  activeGame: PartyGameType;
  seatCount: number;
  onlineCount: number;
  charmTotal: number;
  roomTheme?: RoomThemeType;
  language?: string;
  tags?: string[];
  djTrackTitle?: string;
  djTrackUrl?: string;
  djIsPlaying?: boolean;
  djUpdatedBy?: string;
  isOfficial: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomSeat {
  seatIndex: number;
  occupantUid: string;
  occupantName: string;
  occupantCode: string;
  occupantFrame: string;
  isMicOn: boolean;
  isSpeaking: boolean;
  charmInRoom: number;
  activeEmote?: EmoteType | '';
  emoteTs?: number;
  occupantAvatar?: AvatarConfig;
  poseState?: AvatarPoseState;
  updatedAt?: unknown;
}

export interface RoomGuestbookEntry {
  id: string;
  authorUid: string;
  authorName: string;
  authorCode: string;
  authorFrame: string;
  message: string;
  createdAt?: unknown;
}

export interface RoomMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderCode: string;
  senderFrame: string;
  text: string;
  type: 'chat' | 'gift' | 'system' | 'file';
  giftId: string;
  fileName: string;
  fileDataUrl: string;
  createdAt?: unknown;
}

export interface MomentPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorCode: string;
  authorFrame: string;
  authorLevel: number;
  content: string;
  tag: 'Highlight' | 'Party' | 'Achievement' | 'Mood' | 'Squad';
  imageDataUrl: string;
  likesCount: number;
  giftsCount: number;
  isFlagged: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MomentComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorCode: string;
  text: string;
  createdAt?: unknown;
}

export interface Guild {
  guildId: string;
  name: string;
  motto: string;
  emblem: 'crown' | 'flame' | 'shield' | 'star' | 'dragon';
  leaderUid: string;
  leaderName: string;
  deputyUid?: string;
  deputyName?: string;
  adminNames?: string[];
  rulesText?: string;
  familyFund?: number;
  maxMembers?: number;
  level: number;
  activeness: number;
  memberCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GlobalMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderCode: string;
  senderLevel: number;
  senderFrame: string;
  text: string;
  type: 'chat' | 'brag' | 'file';
  fileName: string;
  createdAt?: unknown;
}

export interface DirectThread {
  id: string;
  participants: string[];
  participantNames: Record<string, string>;
  lastMessage: string;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  participants: string[];
  senderUid: string;
  senderName: string;
  text: string;
  fileName: string;
  fileDataUrl: string;
  createdAt?: unknown;
}

export interface RelationshipRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromCode: string;
  toUid: string;
  toName: string;
  toCode: string;
  tag: Exclude<RelationshipTagType, 'NONE'>;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  targetUid: string;
  targetName: string;
  targetType: 'user' | 'moment' | 'message';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerNotification {
  id: string;
  uid: string;
  title: string;
  body: string;
  category: 'tournament' | 'gift' | 'relationship' | 'guild' | 'system';
  read: boolean;
  createdAt?: unknown;
}

export interface MatchPlayerState {
  uid: string;
  name: string;
  code: string;
  frame: string;
  score: number;
  eliminated: boolean;
  throwsUsed: number;
  tokens: number[];
  seatOrder: number;
}

export interface LiveGameMatch {
  matchId: string;
  gameType: Exclude<PartyGameType, 'NONE'>;
  roomId: string;
  hostUid: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  round: number;
  phase: 'lobby' | 'draw' | 'clue' | 'vote' | 'ludo' | 'ring3d' | 'arcade' | 'result';
  turnUid: string;
  drawerUid: string;
  secretWord: string;
  wordHint: string;
  diceValue: number;
  hasRolled: boolean;
  winnerUid: string;
  winnerName: string;
  statusText: string;
  roundEndsAtMs: number;
  participantUids: string[];
  playersMap: Record<string, MatchPlayerState>;
  cluesMap: Record<string, string>;
  votesMap: Record<string, string>;
  customState?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchStroke {
  id: string;
  senderUid: string;
  seq: number;
  round: number;
  color: string;
  size: number;
  isClear: boolean;
  coords: string;
  createdAt?: unknown;
}

export interface MatchEvent {
  id: string;
  senderUid: string;
  senderName: string;
  text: string;
  kind: 'guess' | 'correct' | 'system';
  createdAt?: unknown;
}

export interface MatchSecret {
  uid: string;
  word: string;
  isSpy: boolean;
  round: number;
  createdAt?: unknown;
}

export interface GiftItem {
  id: string;
  name: string;
  costCoins: number;
  charmGain: number;
  activenessGain: number;
  expGain: number;
  accent: string;
  symbol: string;
}

export const GIFT_CATALOG: GiftItem[] = [
  { id: 'rose', name: 'Velvet Rose', costCoins: 20, charmGain: 25, activenessGain: 10, expGain: 15, accent: '#f43f5e', symbol: 'ROSE' },
  { id: 'mic_boost', name: 'Golden Mic', costCoins: 60, charmGain: 80, activenessGain: 25, expGain: 35, accent: '#f59e0b', symbol: 'MIC' },
  { id: 'crown', name: 'Royal Crown', costCoins: 180, charmGain: 260, activenessGain: 60, expGain: 90, accent: '#eab308', symbol: 'CROWN' },
  { id: 'supercar', name: 'Hyper Coupe', costCoins: 500, charmGain: 750, activenessGain: 140, expGain: 240, accent: '#06b6d4', symbol: 'CAR' },
  { id: 'galaxy', name: 'Starship Castle', costCoins: 1200, charmGain: 2000, activenessGain: 320, expGain: 600, accent: '#8b5cf6', symbol: 'GALAXY' },
];

export interface StoreItem {
  id: string;
  name: string;
  category: 'frame' | 'skin' | 'powerup';
  priceCoins: number;
  shardCost?: number;
  description: string;
  accent: string;
}

export const STORE_CATALOG: StoreItem[] = [
  { id: 'frame_bronze', name: 'Starter Bronze Frame', category: 'frame', priceCoins: 0, description: 'Clean metallic perimeter ring for your portrait.', accent: '#b45309' },
  { id: 'frame_cobalt', name: 'Cobalt Pulse Frame', category: 'frame', priceCoins: 180, shardCost: 4, description: 'Electric cobalt dual-ring avatar border.', accent: '#2563eb' },
  { id: 'frame_gold', name: 'Imperial Gold Frame', category: 'frame', priceCoins: 450, shardCost: 8, description: 'Brushed gold championship portrait frame.', accent: '#eab308' },
  { id: 'frame_emerald', name: 'Emerald Crown Frame', category: 'frame', priceCoins: 680, shardCost: 10, description: 'Faceted jade royal frame for party hosts.', accent: '#10b981' },
  { id: 'frame_celestial', name: 'Celestial Prism Frame', category: 'frame', priceCoins: 950, shardCost: 12, description: 'Rare amethyst & cyan prism border craftable with Check-In Shards.', accent: '#a855f7' },
  { id: 'frame_phoenix', name: 'Phoenix Ember Frame', category: 'frame', priceCoins: 1200, shardCost: 15, description: 'Obsidian & amber crest for top legends.', accent: '#f97316' },
  { id: 'skin_crown', name: '3D Royal Crown Accessory', category: 'skin', priceCoins: 350, shardCost: 6, description: 'Unlocks the golden crown for your 3D avatar.', accent: '#eab308' },
  { id: 'skin_visor', name: '3D Cyber Visor', category: 'skin', priceCoins: 420, shardCost: 7, description: 'Unlocks the illuminated visor on your 3D avatar.', accent: '#06b6d4' },
  { id: 'skin_aura_cyan', name: 'Cyan Stage Aura', category: 'skin', priceCoins: 550, shardCost: 9, description: 'Radiant cyan aura ring on your 3D pedestal.', accent: '#0ea5e9' },
  { id: 'power_2x_exp', name: '2x EXP Surge Pass', category: 'powerup', priceCoins: 150, description: 'Instant +180 EXP and +40 Activeness boost.', accent: '#10b981' },
  { id: 'power_lucky_dice', name: 'Lucky Party Charm', category: 'powerup', priceCoins: 220, description: 'Grants +120 Charm & +60 Activeness instantly.', accent: '#f59e0b' },
];

export interface CoinPack {
  id: string;
  label: string;
  coins: number;
  bonusCoins: number;
  priceDisplay: string;
  badge?: string;
}

export const COIN_PACKS: CoinPack[] = [
  { id: 'pack_300', label: 'Starter Gold', coins: 300, bonusCoins: 0, priceDisplay: '₹49', badge: 'Entry' },
  { id: 'pack_600', label: 'Party Pouch', coins: 600, bonusCoins: 30, priceDisplay: '₹99', badge: '+5% Bonus' },
  { id: 'pack_3000', label: 'Squad Chest', coins: 3000, bonusCoins: 240, priceDisplay: '₹499', badge: 'Best Value' },
  { id: 'pack_10000', label: 'Royal Vault', coins: 10000, bonusCoins: 1000, priceDisplay: '₹1,299', badge: 'Save 22%' },
  { id: 'pack_50000', label: 'Championship Reserve', coins: 50000, bonusCoins: 6500, priceDisplay: '₹5,999', badge: 'VIP Reserve' },
];

export interface WeeklyRewardDay {
  day: number;
  coins: number;
  shards: number;
  exp: number;
  activeness: number;
  bonusLabel: string;
}

export const WEEKLY_REWARDS: WeeklyRewardDay[] = [
  { day: 1, coins: 120, shards: 0, exp: 40, activeness: 15, bonusLabel: '120 Bonus Coins' },
  { day: 2, coins: 100, shards: 1, exp: 60, activeness: 20, bonusLabel: '100 Coins + 1 Rare Shard' },
  { day: 3, coins: 240, shards: 1, exp: 80, activeness: 25, bonusLabel: '240 Coins + 1 Rare Shard' },
  { day: 4, coins: 180, shards: 2, exp: 110, activeness: 35, bonusLabel: '180 Coins + 2 Rare Shards' },
  { day: 5, coins: 420, shards: 2, exp: 140, activeness: 45, bonusLabel: '420 Coins + 2 Rare Shards' },
  { day: 6, coins: 350, shards: 3, exp: 190, activeness: 60, bonusLabel: '350 Coins + 3 Rare Shards' },
  { day: 7, coins: 800, shards: 5, exp: 320, activeness: 100, bonusLabel: '800 Coins + 5 Shards + Cobalt Frame' },
];

export interface TaskDefinition {
  id: string;
  title: string;
  category: 'daily' | 'gaming';
  rewardCoins: number;
  rewardExp: number;
  rewardActiveness: number;
  requirementText: string;
}

export const TASKS_CATALOG: TaskDefinition[] = [
  { id: 'task_daily_checkin', title: 'Party Warm-Up Check-In', category: 'daily', rewardCoins: 80, rewardExp: 30, rewardActiveness: 15, requirementText: 'Visit RAINAKSH GAMING SYSTEM (RGS) lobby today' },
  { id: 'task_join_room', title: 'Enter a Live Voice Room', category: 'daily', rewardCoins: 120, rewardExp: 45, rewardActiveness: 20, requirementText: 'Join any numeric Room ID stage' },
  { id: 'task_post_moment', title: 'Share a Party Moment', category: 'daily', rewardCoins: 140, rewardExp: 55, rewardActiveness: 25, requirementText: 'Publish 1 Moment post' },
  { id: 'task_play_game', title: 'Party Game Challenger', category: 'gaming', rewardCoins: 200, rewardExp: 90, rewardActiveness: 35, requirementText: 'Complete at least 1 game round' },
  { id: 'task_win_game', title: 'Rainaksh Victor', category: 'gaming', rewardCoins: 350, rewardExp: 160, rewardActiveness: 55, requirementText: 'Win 1 party game match' },
  { id: 'task_invite_friend', title: 'Squad Recruiter', category: 'daily', rewardCoins: 300, rewardExp: 120, rewardActiveness: 50, requirementText: 'Share invite link or invite 1 friend' },
];

export const RELATIONSHIP_TAGS: { id: Exclude<RelationshipTagType, 'NONE'>; label: string; color: string }[] = [
  { id: 'CP', label: 'CP Partner', color: '#ec4899' },
  { id: 'BESTIE', label: 'Bestie', color: '#8b5cf6' },
  { id: 'BRO', label: 'Bro', color: '#2563eb' },
  { id: 'SIS', label: 'Sis', color: '#f43f5e' },
  { id: 'MENTOR', label: 'Mentor', color: '#f59e0b' },
  { id: 'RIVAL', label: 'Rival', color: '#10b981' },
];

export function computeLevelFromExp(exp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, exp) / 100)) + 1);
}

export function expForNextLevel(level: number): number {
  return level * level * 100;
}

export function computeLeaderboardPoints(p: PlayerProfile): number {
  return Math.max(
    0,
    Math.round(
      (p.coins || 0) +
        (p.charm || 0) * 2 +
        (p.exp || 0) +
        (p.gamesWon || 0) * 120 +
        (p.activeness || 0) * 5
    )
  );
}

export function computePlayerRating(p: PlayerProfile): number {
  const played = Math.max(1, p.gamesPlayed || 0);
  const winRateBonus = ((p.gamesWon || 0) / played) * 20;
  const levelBonus = Math.min(9, Math.floor((p.level || 1) / 7));
  return Math.min(99, Math.max(70, Math.round(70 + winRateBonus + levelBonus)));
}

export interface AdminAccountVaultEntry {
  uid: string;
  rankTier: number;
  displayName: string;
  username: string;
  playerCode: string;
  roomId: string;
  loginAddress: string;
  passwordHash: string;
  passwordSalt: string;
  encryptedCredential: string;
  iv: string;
  vaultSalt: string;
  keyVersion: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmoteOption {
  id: EmoteType;
  emoji: string;
  label: string;
  accent: string;
}

export const EMOTE_CATALOG: EmoteOption[] = [
  { id: 'wave', emoji: '👋', label: 'Wave', accent: '#38bdf8' },
  { id: 'dance', emoji: '💃', label: 'Groove', accent: '#a855f7' },
  { id: 'jump', emoji: '🎉', label: 'Cheer', accent: '#f59e0b' },
  { id: 'heart', emoji: '💖', label: 'Love', accent: '#ec4899' },
  { id: 'fire', emoji: '🔥', label: 'Hype', accent: '#f97316' },
  { id: 'crown', emoji: '👑', label: 'Royal', accent: '#eab308' },
  { id: 'laugh', emoji: '😂', label: 'Laugh', accent: '#10b981' },
];

export interface RoomThemeOption {
  id: RoomThemeType;
  label: string;
  subtitle: string;
  accent: string;
  previewImage: string;
}

export const ROOM_THEME_CATALOG: RoomThemeOption[] = [
  {
    id: 'lounge',
    label: 'Purple Heart Stage',
    subtitle: 'Neon heart & stage glow',
    accent: '#c084fc',
    previewImage: RGS_MEDIA.voiceStage,
  },
  {
    id: 'beach',
    label: 'Ocean Moon Deck',
    subtitle: 'Moonlit waves & luxury deck',
    accent: '#06b6d4',
    previewImage: RGS_MEDIA.oceanYacht,
  },
  {
    id: 'nightclub',
    label: 'RGS Main Arena',
    subtitle: 'Cyber esports & party stage',
    accent: '#a855f7',
    previewImage: RGS_MEDIA.heroShowcase,
  },
  {
    id: 'cabin',
    label: 'Royal Hall Lounge',
    subtitle: 'Grand celebration palace',
    accent: '#f59e0b',
    previewImage: RGS_MEDIA.royalPalace,
  },
];

export const INTEREST_OPTIONS = [
  'Party',
  'Gaming',
  'Music',
  'Chill',
  'Quiz',
  'Ludo',
  'Draw & Guess',
  'Voice Hangout',
];

export const LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Hinglish',
  'Spanish',
  'Arabic',
  'Japanese',
];

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  tier: 'legendary' | 'epic' | 'rare' | 'common';
  accent: string;
  evaluate: (player: PlayerProfile, allPlayers: PlayerProfile[]) => {
    unlocked: boolean;
    progressLabel: string;
    pct: number;
  };
}

export const BADGES_CATALOG: BadgeDefinition[] = [
  {
    id: 'top_donor',
    title: 'Top Donor',
    description: 'Send 500+ Coins in gifts or rank #1 in gifting generosity.',
    tier: 'legendary',
    accent: '#f59e0b',
    evaluate: (player, allPlayers) => {
      const gifted = player.totalCoinsGifted ?? 0;
      const maxGifted = allPlayers.reduce((acc, p) => Math.max(acc, p.totalCoinsGifted ?? 0), 0);
      const isTopLeader = gifted > 0 && gifted >= maxGifted && allPlayers.length > 1;
      const unlocked = gifted >= 500 || (player.giftsSentCount ?? 0) >= 5 || isTopLeader;
      return {
        unlocked,
        progressLabel: `${Math.min(gifted, 500)}/500 Coins gifted`,
        pct: unlocked ? 100 : Math.min(99, Math.round((gifted / 500) * 100)),
      };
    },
  },
  {
    id: 'game_master',
    title: 'Game Master',
    description: 'Win 5 multiplayer party games across any arena.',
    tier: 'epic',
    accent: '#8b5cf6',
    evaluate: (player) => {
      const wins = player.gamesWon || 0;
      const unlocked = wins >= 5 || (player.gamesPlayed || 0) >= 15;
      return {
        unlocked,
        progressLabel: `${Math.min(wins, 5)}/5 Wins`,
        pct: unlocked ? 100 : Math.min(99, Math.round((wins / 5) * 100)),
      };
    },
  },
  {
    id: 'charm_icon',
    title: 'Charm Icon',
    description: 'Earn 300+ Charm from room spotlights and gifts.',
    tier: 'epic',
    accent: '#ec4899',
    evaluate: (player) => {
      const charm = player.charm || 0;
      const unlocked = charm >= 300;
      return {
        unlocked,
        progressLabel: `${Math.min(charm, 300)}/300 Charm`,
        pct: unlocked ? 100 : Math.min(99, Math.round((charm / 300) * 100)),
      };
    },
  },
  {
    id: 'streak_legend',
    title: 'Streak Legend',
    description: 'Reach a 7-day consecutive Daily Check-In streak.',
    tier: 'rare',
    accent: '#06b6d4',
    evaluate: (player) => {
      const streak = player.streakDays || 0;
      const unlocked = streak >= 7;
      return {
        unlocked,
        progressLabel: `${Math.min(streak, 7)}/7 Days`,
        pct: unlocked ? 100 : Math.min(99, Math.round((streak / 7) * 100)),
      };
    },
  },
  {
    id: 'squad_recruiter',
    title: 'Squad Recruiter',
    description: 'Invite at least 1 friend to join RAINAKSH GAMING SYSTEM (RGS).',
    tier: 'rare',
    accent: '#10b981',
    evaluate: (player) => {
      const invites = player.inviteCount || 0;
      const unlocked = invites >= 1;
      return {
        unlocked,
        progressLabel: `${Math.min(invites, 1)}/1 Invites`,
        pct: unlocked ? 100 : 0,
      };
    },
  },
  {
    id: 'style_collector',
    title: 'Style Collector',
    description: 'Unlock 3+ profile frames or rare 3D avatar gear.',
    tier: 'rare',
    accent: '#3b82f6',
    evaluate: (player) => {
      const count = (player.ownedFrames?.length || 1) + Math.max(0, (player.ownedSkins?.length || 1) - 1);
      const unlocked = count >= 3;
      return {
        unlocked,
        progressLabel: `${Math.min(count, 3)}/3 Cosmetics`,
        pct: unlocked ? 100 : Math.min(99, Math.round((count / 3) * 100)),
      };
    },
  },
  {
    id: 'soulbound',
    title: 'Soulbound Partner',
    description: 'Form a CP, Bestie, Bro, Sis, Mentor, or Rival bond.',
    tier: 'common',
    accent: '#f43f5e',
    evaluate: (player) => {
      const unlocked = player.relationshipTag !== 'NONE' && Boolean(player.relationshipPartnerUid);
      return {
        unlocked,
        progressLabel: unlocked ? `Bonded (${player.relationshipTag})` : '0/1 Bond',
        pct: unlocked ? 100 : 0,
      };
    },
  },
  {
    id: 'arena_veteran',
    title: 'Party Starter',
    description: 'Reach Level 5 or play 3 multiplayer party matches.',
    tier: 'common',
    accent: '#22c55e',
    evaluate: (player) => {
      const played = player.gamesPlayed || 0;
      const unlocked = player.level >= 5 || played >= 3;
      return {
        unlocked,
        progressLabel: `Lv.${player.level} · ${played}/3 Games`,
        pct: unlocked ? 100 : Math.min(99, Math.max(Math.round((player.level / 5) * 100), Math.round((played / 3) * 100))),
      };
    },
  },
];

export function evaluatePlayerBadges(player: PlayerProfile, allPlayers: PlayerProfile[]) {
  return BADGES_CATALOG.map((badge) => ({
    ...badge,
    ...badge.evaluate(player, allPlayers),
  }));
}

// =======================================================
// FULL GIFT WALL, RULES, BADGES, BFF, GUARD & SHOP SYSTEM
// =======================================================

export type BffType = 'BRO_SIS' | 'BESTIES' | 'BRO' | 'CONFIDANT' | 'APPRENTICE' | 'SIBLING';

export const BFF_TYPES: { id: BffType; label: string; color: string; emoji: string }[] = [
  { id: 'BRO_SIS', label: 'Bro & Sis', color: '#3b82f6', emoji: '🤝' },
  { id: 'BESTIES', label: 'Besties', color: '#ec4899', emoji: '💫' },
  { id: 'BRO', label: 'Bro', color: '#0ea5e9', emoji: '🛡️' },
  { id: 'CONFIDANT', label: 'Confidant', color: '#8b5cf6', emoji: '🌙' },
  { id: 'APPRENTICE', label: 'Apprentice', color: '#10b981', emoji: '🎓' },
  { id: 'SIBLING', label: 'Sibling', color: '#f59e0b', emoji: '🏠' },
];

export const BFF_AUCTION_COST = 4000;
export const BFF_GUARD_THRESHOLD = 1000;
export const BFF_SLOT_COSTS = [0, 800, 1500, 3000, 5000, 8000];

export interface CatalogGiftDefinition {
  id: string;
  name: string;
  costCoins: number;
  charmGain: number;
  emoji: string;
  accent: string;
  category: 'classic' | 'luxury' | 'festive' | 'surprising';
  isSurprising?: boolean;
  surpriseEffectText?: string;
}

export function computeStarsForCount(count: number): 0 | 1 | 2 | 3 {
  if (count >= 30) return 3;
  if (count >= 10) return 2;
  if (count >= 1) return 1;
  return 0;
}

export function computeCharmForGift(gift: CatalogGiftDefinition, quantity: number): number {
  if (gift.id === 'poop') return -5 * quantity;
  if (gift.id === 'mutation_potion') return 12 * quantity;
  // Standard rule: 5 Gold = 1 Charm (minimum 1 for micro-gifts)
  return Math.max(1, Math.floor((gift.costCoins * quantity) / 5));
}


export type CharmTierIcon = 'star' | 'diamond' | 'crown';

export interface CharmLevelMilestone {
  tier: number;
  threshold: number;
  shortLabel: string;
  icon: CharmTierIcon;
  title: string;
}

export const CHARM_LEVELS: CharmLevelMilestone[] = [
  { tier: 1, threshold: 1000, shortLabel: '1,000', icon: 'star', title: 'Star I' },
  { tier: 2, threshold: 4000, shortLabel: '4,000', icon: 'star', title: 'Star II' },
  { tier: 3, threshold: 12000, shortLabel: '12k', icon: 'star', title: 'Star III' },
  { tier: 4, threshold: 30000, shortLabel: '30k', icon: 'star', title: 'Star IV' },
  { tier: 5, threshold: 80000, shortLabel: '80k', icon: 'star', title: 'Star V' },
  { tier: 6, threshold: 160000, shortLabel: '160k', icon: 'diamond', title: 'Diamond I' },
  { tier: 7, threshold: 300000, shortLabel: '300k', icon: 'diamond', title: 'Diamond II' },
  { tier: 8, threshold: 500000, shortLabel: '500k', icon: 'diamond', title: 'Diamond III' },
  { tier: 9, threshold: 1000000, shortLabel: '1m', icon: 'diamond', title: 'Diamond IV' },
  { tier: 10, threshold: 2000000, shortLabel: '2m', icon: 'diamond', title: 'Diamond V' },
  { tier: 11, threshold: 3500000, shortLabel: '3.5m', icon: 'diamond', title: 'Diamond VI' },
  { tier: 12, threshold: 6000000, shortLabel: '6m', icon: 'diamond', title: 'Diamond VII' },
  { tier: 13, threshold: 8500000, shortLabel: '8.5m', icon: 'diamond', title: 'Diamond VIII' },
  { tier: 14, threshold: 12000000, shortLabel: '12m', icon: 'crown', title: 'Crown I' },
  { tier: 15, threshold: 16000000, shortLabel: '16m', icon: 'crown', title: 'Crown II' },
  { tier: 16, threshold: 26000000, shortLabel: '26m', icon: 'crown', title: 'Crown III' },
  { tier: 17, threshold: 48000000, shortLabel: '48m', icon: 'crown', title: 'Crown IV' },
  { tier: 18, threshold: 86000000, shortLabel: '86m', icon: 'crown', title: 'Crown V' },
  { tier: 19, threshold: 120000000, shortLabel: '120m', icon: 'crown', title: 'Crown VI' },
  { tier: 20, threshold: 240000000, shortLabel: '240m', icon: 'crown', title: 'Crown VII' },
  { tier: 21, threshold: 360000000, shortLabel: '360m', icon: 'crown', title: 'Crown VIII' },
];

export interface CharmProgressInfo {
  currentTier: number;
  currentIcon: CharmTierIcon;
  currentTitle: string;
  nextMilestone: CharmLevelMilestone | null;
  target: number;
  remaining: number;
  pct: number;
}

export function getCharmLevelProgress(charm: number): CharmProgressInfo {
  const safeCharm = Math.max(0, charm || 0);
  let reachedIdx = -1;
  for (let i = 0; i < CHARM_LEVELS.length; i++) {
    if (safeCharm >= CHARM_LEVELS[i].threshold) {
      reachedIdx = i;
    } else {
      break;
    }
  }
  const currentMilestone = reachedIdx >= 0 ? CHARM_LEVELS[reachedIdx] : null;
  const nextMilestone = reachedIdx + 1 < CHARM_LEVELS.length ? CHARM_LEVELS[reachedIdx + 1] : null;
  if (!nextMilestone) {
    return {
      currentTier: CHARM_LEVELS.length,
      currentIcon: 'crown',
      currentTitle: 'Crown VIII (Max)',
      nextMilestone: null,
      target: CHARM_LEVELS[CHARM_LEVELS.length - 1].threshold,
      remaining: 0,
      pct: 100,
    };
  }
  const prevThreshold = currentMilestone ? currentMilestone.threshold : 0;
  const span = Math.max(1, nextMilestone.threshold - prevThreshold);
  const remaining = Math.max(0, nextMilestone.threshold - safeCharm);
  const pct = Math.min(100, Math.max(4, Math.round(((safeCharm - prevThreshold) / span) * 100)));
  return {
    currentTier: currentMilestone ? currentMilestone.tier : 0,
    currentIcon: currentMilestone ? currentMilestone.icon : 'star',
    currentTitle: currentMilestone ? currentMilestone.title : 'Starter',
    nextMilestone,
    target: nextMilestone.threshold,
    remaining,
    pct,
  };
}

export function getBffLevelInfo(bondCount: number, totalGuardScore: number): { lv: number; heartTier: number } {
  const score = bondCount * 500 + totalGuardScore;
  const lv = Math.min(9, Math.max(1, Math.floor(score / 1200) + 1));
  const heartTier = Math.min(5, Math.max(1, Math.floor(bondCount / 2) + 1));
  return { lv, heartTier };
}

export const FULL_GIFT_CATALOG: CatalogGiftDefinition[] = [
  { id: 'like', name: 'Like', costCoins: 5, charmGain: 1, emoji: '👍', accent: '#38bdf8', category: 'classic' },
  { id: 'flower', name: 'Flower', costCoins: 10, charmGain: 2, emoji: '🌼', accent: '#facc15', category: 'classic' },
  { id: 'white_rose', name: 'White Rose', costCoins: 15, charmGain: 3, emoji: '🤍', accent: '#e2e8f0', category: 'classic' },
  { id: 'roses', name: 'Roses', costCoins: 20, charmGain: 4, emoji: '🌹', accent: '#f43f5e', category: 'classic' },
  { id: 'heart', name: 'Heart', costCoins: 25, charmGain: 5, emoji: '❤️', accent: '#ef4444', category: 'classic' },
  { id: 'finger_heart', name: 'Finger Heart', costCoins: 30, charmGain: 6, emoji: '🫰', accent: '#fb7185', category: 'classic' },
  { id: 'kiss', name: 'Kiss', costCoins: 35, charmGain: 7, emoji: '💋', accent: '#ec4899', category: 'classic' },
  { id: 'love_u', name: 'Love U', costCoins: 40, charmGain: 8, emoji: '💘', accent: '#f43f5e', category: 'classic' },
  { id: 'samosa', name: 'Samosa', costCoins: 25, charmGain: 5, emoji: '🥟', accent: '#f59e0b', category: 'festive' },
  { id: 'ice_cream', name: 'Ice Cream', costCoins: 30, charmGain: 6, emoji: '🍦', accent: '#f472b6', category: 'classic' },
  { id: 'beer', name: 'Beer', costCoins: 35, charmGain: 7, emoji: '🍺', accent: '#fbbf24', category: 'classic' },
  { id: 'lemon_cocktail', name: 'Lemon Cocktail', costCoins: 45, charmGain: 9, emoji: '🍸', accent: '#a3e635', category: 'classic' },
  { id: 'mojito', name: 'Mojito', costCoins: 50, charmGain: 10, emoji: '🍹', accent: '#34d399', category: 'classic' },
  { id: 'yellow_duck', name: 'Yellow Duck', costCoins: 50, charmGain: 10, emoji: '🦆', accent: '#eab308', category: 'classic' },
  { id: 'bingo_candy', name: 'Bingo Candy', costCoins: 55, charmGain: 11, emoji: '🍬', accent: '#c084fc', category: 'festive' },
  { id: 'dandelion', name: 'Dandelion', costCoins: 60, charmGain: 12, emoji: '🌬️', accent: '#e2e8f0', category: 'classic' },
  { id: 'mimosa_flower', name: 'Mimosa Flower', costCoins: 65, charmGain: 13, emoji: '🌺', accent: '#fb923c', category: 'classic' },
  { id: 'moustache', name: 'Moustache', costCoins: 70, charmGain: 14, emoji: '🥸', accent: '#94a3b8', category: 'classic' },
  { id: 'sunglasses', name: 'Sunglasses', costCoins: 75, charmGain: 15, emoji: '🕶️', accent: '#334155', category: 'classic' },
  { id: 'necktie', name: 'Necktie', costCoins: 80, charmGain: 16, emoji: '👔', accent: '#3b82f6', category: 'classic' },
  { id: 'sea_shell', name: 'Sea Shell', costCoins: 85, charmGain: 17, emoji: '🐚', accent: '#67e8f9', category: 'classic' },
  { id: 'lovely_egg', name: 'Lovely Egg', costCoins: 90, charmGain: 18, emoji: '🥚', accent: '#fde047', category: 'classic' },
  { id: 'pills', name: 'Pills', costCoins: 95, charmGain: 19, emoji: '💊', accent: '#f43f5e', category: 'surprising', isSurprising: true, surpriseEffectText: 'Mystery boost or quirky chat flair!' },
  { id: 'poop', name: 'Poop', costCoins: 50, charmGain: -5, emoji: '💩', accent: '#92400e', category: 'surprising', isSurprising: true, surpriseEffectText: 'Playful prank! Reduces target Charm by -5.' },
  { id: 'lucky_star', name: 'Lucky Star', costCoins: 100, charmGain: 20, emoji: '⭐', accent: '#eab308', category: 'festive' },
  { id: 'colorful_diya', name: 'Colorful Diya', costCoins: 110, charmGain: 22, emoji: '🪔', accent: '#f97316', category: 'festive' },
  { id: 'love_letter', name: 'Love Letter', costCoins: 120, charmGain: 24, emoji: '💌', accent: '#ec4899', category: 'classic' },
  { id: 'fluffy_clouds', name: 'Fluffy Clouds', costCoins: 130, charmGain: 26, emoji: '☁️', accent: '#bae6fd', category: 'classic' },
  { id: 'moon_pillow', name: 'Moon Pillow', costCoins: 150, charmGain: 30, emoji: '🌙', accent: '#fcd34d', category: 'classic' },
  { id: 'colorful_feathers', name: 'Colorful Feathers', costCoins: 160, charmGain: 32, emoji: '🪶', accent: '#2dd4bf', category: 'festive' },
  { id: 'supporting_you', name: 'Supporting You', costCoins: 180, charmGain: 36, emoji: '📣', accent: '#38bdf8', category: 'classic' },
  { id: 'flower_basket', name: 'Flower Basket', costCoins: 200, charmGain: 40, emoji: '🧺', accent: '#fb7185', category: 'classic' },
  { id: 'mellows_love', name: 'Mellows Love', costCoins: 220, charmGain: 44, emoji: '🍡', accent: '#f472b6', category: 'classic' },
  { id: 'bingo_cake', name: 'Bingo Cake', costCoins: 250, charmGain: 50, emoji: '🧁', accent: '#a855f7', category: 'festive' },
  { id: 'birthday_cake', name: 'Birthday Cake', costCoins: 280, charmGain: 56, emoji: '🎂', accent: '#f59e0b', category: 'festive' },
  { id: 'wish_bottle', name: 'Wish Bottle', costCoins: 300, charmGain: 60, emoji: '🍾', accent: '#22d3ee', category: 'festive' },
  { id: 'lucky_box', name: 'Lucky Box', costCoins: 320, charmGain: 64, emoji: '🎁', accent: '#fbbf24', category: 'surprising', isSurprising: true, surpriseEffectText: 'Up to 5x Gold surprise chance!' },
  { id: 'kissing_fish', name: 'Kissing Fish', costCoins: 350, charmGain: 70, emoji: '🐠', accent: '#06b6d4', category: 'classic' },
  { id: 'wind_rose', name: 'Wind Rose', costCoins: 380, charmGain: 76, emoji: '🧭', accent: '#818cf8', category: 'classic' },
  { id: 'dream_blossoms', name: 'Dream Blossoms', costCoins: 420, charmGain: 84, emoji: '🌸', accent: '#f472b6', category: 'festive' },
  { id: 'melody_box', name: 'Melody Box', costCoins: 450, charmGain: 90, emoji: '🎵', accent: '#a855f7', category: 'classic' },
  { id: 'diamond', name: 'Diamond', costCoins: 500, charmGain: 100, emoji: '💎', accent: '#38bdf8', category: 'luxury' },
  { id: 'peacock_rangoli', name: 'Peacock Rangoli', costCoins: 550, charmGain: 110, emoji: '🦚', accent: '#10b981', category: 'festive' },
  { id: 'golden_rose', name: 'Golden Rose', costCoins: 600, charmGain: 120, emoji: '🥀', accent: '#eab308', category: 'luxury' },
  { id: 'lucky_star_cane', name: 'Lucky Star Cane', costCoins: 650, charmGain: 130, emoji: '🪄', accent: '#c084fc', category: 'festive' },
  { id: 'always_around_you', name: 'Always Around You', costCoins: 700, charmGain: 140, emoji: '💞', accent: '#ec4899', category: 'luxury' },
  { id: 'mutation_potion', name: 'Mutation Potion Gift Box', costCoins: 750, charmGain: 12, emoji: '🧪', accent: '#22c55e', category: 'surprising', isSurprising: true, surpriseEffectText: 'Mutates stage aura & grants lucky Gold!' },
  { id: 'wilibu', name: 'WiliBu', costCoins: 800, charmGain: 160, emoji: '🧸', accent: '#fb923c', category: 'festive' },
  { id: 'deep_secret', name: 'Deep Secret', costCoins: 900, charmGain: 180, emoji: '🔮', accent: '#8b5cf6', category: 'luxury' },
  { id: 'oceans_heart', name: "Ocean's Heart", costCoins: 1000, charmGain: 200, emoji: '💠', accent: '#0284c7', category: 'luxury' },
  { id: 'gang_badge', name: 'Gang Badge', costCoins: 1100, charmGain: 220, emoji: '🏴‍☠️', accent: '#f97316', category: 'luxury' },
  { id: 'ioisplay_star', name: 'RGS Star', costCoins: 1200, charmGain: 240, emoji: '🌟', accent: '#facc15', category: 'luxury' },
  { id: 'space_compass', name: 'Space Compass', costCoins: 1500, charmGain: 300, emoji: '🛸', accent: '#06b6d4', category: 'luxury' },
  { id: 'golden_mask', name: 'Golden Mask', costCoins: 1800, charmGain: 360, emoji: '🎭', accent: '#eab308', category: 'luxury' },
  { id: 'fireworks', name: 'Fireworks', costCoins: 2000, charmGain: 400, emoji: '🎆', accent: '#f43f5e', category: 'luxury' },
  { id: 'sacred_crown', name: 'Sacred Crown', costCoins: 2500, charmGain: 500, emoji: '👑', accent: '#fbbf24', category: 'luxury' },
  { id: 'motorcycle', name: 'Motorcycle', costCoins: 3500, charmGain: 700, emoji: '🏍️', accent: '#ef4444', category: 'luxury' },
  { id: 'sacred_golden_dragon', name: 'Sacred Golden Dragon', costCoins: 5000, charmGain: 1000, emoji: '🐉', accent: '#f59e0b', category: 'luxury' },
  // Expanded Sample Gift Wall Items (Reaching 130+ gifts)
  { id: 'little_heart', name: 'Little Heart', costCoins: 10, charmGain: 2, emoji: '🩷', accent: '#f472b6', category: 'classic' },
  { id: 'chewing_gum', name: 'Chewing Gum', costCoins: 15, charmGain: 3, emoji: '🫧', accent: '#38bdf8', category: 'classic' },
  { id: 'lollipop', name: 'Lollipop', costCoins: 20, charmGain: 4, emoji: '🍭', accent: '#fb7185', category: 'classic' },
  { id: 'gummy_bear', name: 'Gummy Bear', costCoins: 25, charmGain: 5, emoji: '🐻', accent: '#f59e0b', category: 'classic' },
  { id: 'marmalade', name: 'Marmalade', costCoins: 30, charmGain: 6, emoji: '🍊', accent: '#fb923c', category: 'classic' },
  { id: 'pink_cotton_candy', name: 'Pink Cotton Candy', costCoins: 35, charmGain: 7, emoji: '🍧', accent: '#f472b6', category: 'classic' },
  { id: 'coke', name: 'Coke', costCoins: 30, charmGain: 6, emoji: '🥤', accent: '#ef4444', category: 'classic' },
  { id: 'cola', name: 'Cola', costCoins: 35, charmGain: 7, emoji: '🧃', accent: '#dc2626', category: 'classic' },
  { id: 'ice_cola', name: 'Ice Cola', costCoins: 40, charmGain: 8, emoji: '🧊', accent: '#38bdf8', category: 'classic' },
  { id: 'coffee', name: 'Coffee', costCoins: 45, charmGain: 9, emoji: '☕', accent: '#92400e', category: 'classic' },
  { id: 'bubble_tea', name: 'Bubble Tea', costCoins: 50, charmGain: 10, emoji: '🧋', accent: '#a855f7', category: 'classic' },
  { id: 'chocolate', name: 'Chocolate', costCoins: 55, charmGain: 11, emoji: '🍫', accent: '#78350f', category: 'classic' },
  { id: 'macaron', name: 'Macaron', costCoins: 60, charmGain: 12, emoji: '🥐', accent: '#ec4899', category: 'classic' },
  { id: 'candy_cane', name: 'Candy Cane', costCoins: 65, charmGain: 13, emoji: '🍬', accent: '#f43f5e', category: 'festive' },
  { id: 'cute_pineapple', name: 'Cute Pineapple', costCoins: 70, charmGain: 14, emoji: '🍍', accent: '#eab308', category: 'classic' },
  { id: 'big_white', name: 'Big White', costCoins: 75, charmGain: 15, emoji: '🐇', accent: '#e2e8f0', category: 'classic' },
  { id: 'colorful_barfi', name: 'Colorful Barfi', costCoins: 80, charmGain: 16, emoji: '🟨', accent: '#f59e0b', category: 'festive' },
  { id: 'rakhi', name: 'Rakhi', costCoins: 85, charmGain: 17, emoji: '🧵', accent: '#f97316', category: 'festive' },
  { id: 'indian_flag', name: 'Indian Flag', costCoins: 90, charmGain: 18, emoji: '🇮🇳', accent: '#22c55e', category: 'festive' },
  { id: 'cheer', name: 'Cheer', costCoins: 95, charmGain: 19, emoji: '🙌', accent: '#38bdf8', category: 'classic' },
  { id: 'noon_rest', name: 'Noon Rest', costCoins: 100, charmGain: 20, emoji: '🛋️', accent: '#818cf8', category: 'classic' },
  { id: 'easter_egg', name: 'Easter Egg', costCoins: 110, charmGain: 22, emoji: '🐣', accent: '#facc15', category: 'festive' },
  { id: 'pink_sakura', name: 'Pink Sakura', costCoins: 120, charmGain: 24, emoji: '🌸', accent: '#f472b6', category: 'festive' },
  { id: 'sakura_earrings', name: 'Sakura Earrings', costCoins: 130, charmGain: 26, emoji: '🎀', accent: '#ec4899', category: 'classic' },
  { id: 'bansuri', name: 'Bansuri', costCoins: 140, charmGain: 28, emoji: '🪈', accent: '#f59e0b', category: 'festive' },
  { id: 'sitar', name: 'Sitar', costCoins: 150, charmGain: 30, emoji: '🪕', accent: '#eab308', category: 'festive' },
  { id: 'masbaha', name: 'Masbaha', costCoins: 160, charmGain: 32, emoji: '📿', accent: '#14b8a6', category: 'festive' },
  { id: 'lucky_lotus', name: 'Lucky Lotus', costCoins: 170, charmGain: 34, emoji: '🪷', accent: '#ec4899', category: 'festive' },
  { id: 'antique_comb', name: 'Antique Comb', costCoins: 180, charmGain: 36, emoji: '🪮', accent: '#d97706', category: 'classic' },
  { id: 'high_heels', name: 'High Heels', costCoins: 190, charmGain: 38, emoji: '👠', accent: '#e11d48', category: 'classic' },
  { id: 'herbal_box', name: 'Herbal Box', costCoins: 200, charmGain: 40, emoji: '🌿', accent: '#10b981', category: 'festive' },
  { id: 'bingo_power_bank', name: 'Bingo Power Bank', costCoins: 210, charmGain: 42, emoji: '🔋', accent: '#22c55e', category: 'classic' },
  { id: 'christmas_bell', name: 'Christmas Bell', costCoins: 220, charmGain: 44, emoji: '🔔', accent: '#eab308', category: 'festive' },
  { id: 'celebrate_now', name: 'Celebrate Now', costCoins: 240, charmGain: 48, emoji: '🥳', accent: '#f59e0b', category: 'festive' },
  { id: 'magic_cube', name: 'Magic Cube', costCoins: 250, charmGain: 50, emoji: '🧊', accent: '#6366f1', category: 'classic' },
  { id: 'truth_puzzle', name: 'Truth Puzzle', costCoins: 260, charmGain: 52, emoji: '🧩', accent: '#3b82f6', category: 'classic' },
  { id: 'inspiration', name: 'Inspiration', costCoins: 280, charmGain: 56, emoji: '💡', accent: '#facc15', category: 'classic' },
  { id: 'heartbeat', name: 'Heartbeat', costCoins: 300, charmGain: 60, emoji: '💓', accent: '#f43f5e', category: 'classic' },
  { id: 'heartbeat_message', name: 'Heartbeat Message', costCoins: 320, charmGain: 64, emoji: '💌', accent: '#ec4899', category: 'classic' },
  { id: 'kiss_you', name: 'Kiss You', costCoins: 350, charmGain: 70, emoji: '😘', accent: '#f43f5e', category: 'classic' },
  { id: 'eat_you', name: 'Eat You!', costCoins: 360, charmGain: 72, emoji: '😋', accent: '#fb923c', category: 'surprising', isSurprising: true, surpriseEffectText: 'Playful bite animation on room stage!' },
  { id: 'society_letter', name: 'Society Letter', costCoins: 380, charmGain: 76, emoji: '✉️', accent: '#a855f7', category: 'classic' },
  { id: 'winged_cup', name: 'Winged Cup', costCoins: 400, charmGain: 80, emoji: '🏆', accent: '#eab308', category: 'festive' },
  { id: 'symbol_of_love', name: 'Symbol of Love', costCoins: 420, charmGain: 84, emoji: '💝', accent: '#ec4899', category: 'classic' },
  { id: 'beloved_cat', name: 'Beloved Cat', costCoins: 450, charmGain: 90, emoji: '🐱', accent: '#f59e0b', category: 'classic' },
  { id: 'curious_kitty', name: 'Curious Kitty', costCoins: 480, charmGain: 96, emoji: '🐈', accent: '#fb923c', category: 'classic' },
  { id: 'stellar_cat', name: 'Stellar Cat', costCoins: 520, charmGain: 104, emoji: '🪐', accent: '#8b5cf6', category: 'luxury' },
  { id: 'cricket_gloves_box', name: 'Cricket Gloves Gift Box', costCoins: 550, charmGain: 110, emoji: '🏏', accent: '#22c55e', category: 'festive' },
  { id: 'golden_dice', name: 'Golden Dice', costCoins: 600, charmGain: 120, emoji: '🎲', accent: '#eab308', category: 'luxury' },
  { id: 'zodiac_bottle', name: 'Zodiac Bottle', costCoins: 650, charmGain: 130, emoji: '🏺', accent: '#06b6d4', category: 'festive' },
  { id: 'night_fragrance', name: 'Night Fragrance', costCoins: 700, charmGain: 140, emoji: '🪻', accent: '#8b5cf6', category: 'luxury' },
  { id: 'sprite_light', name: 'Sprite Light', costCoins: 750, charmGain: 150, emoji: '🧚', accent: '#34d399', category: 'festive' },
  { id: 'christmas_crystal_ball', name: 'Christmas Crystal Ball', costCoins: 800, charmGain: 160, emoji: '🔮', accent: '#38bdf8', category: 'festive' },
  { id: 'star_catcher_gift', name: 'Star Catcher', costCoins: 850, charmGain: 170, emoji: '🌠', accent: '#a855f7', category: 'luxury' },
  { id: 'awakening_spark', name: 'Awakening Spark', costCoins: 900, charmGain: 180, emoji: '⚡', accent: '#facc15', category: 'luxury' },
  { id: 'gold_necklace', name: 'Gold Necklace', costCoins: 950, charmGain: 190, emoji: '📿', accent: '#eab308', category: 'luxury' },
  { id: 'lion_medal', name: 'Lion Medal', costCoins: 1000, charmGain: 200, emoji: '🦁', accent: '#f59e0b', category: 'luxury' },
  { id: 'star_box', name: 'Star Box', costCoins: 1100, charmGain: 220, emoji: '📦', accent: '#6366f1', category: 'surprising', isSurprising: true, surpriseEffectText: 'Drops sparkling bonus Gold & Stars!' },
  { id: 'pandora_blind_box', name: 'Pandora Blind Box', costCoins: 1200, charmGain: 240, emoji: '🎁', accent: '#ec4899', category: 'surprising', isSurprising: true, surpriseEffectText: 'Blind Box surprise up to 5x Gold!' },
  { id: 'hearts_entwined_box', name: 'Hearts Entwined Blind Box', costCoins: 1314, charmGain: 262, emoji: '💞', accent: '#f43f5e', category: 'surprising', isSurprising: true, surpriseEffectText: 'Couple blind box with Guard boost!' },
  { id: 'mystery_secret_box', name: 'Mystery Secret Box', costCoins: 1400, charmGain: 280, emoji: '🧳', accent: '#8b5cf6', category: 'surprising', isSurprising: true, surpriseEffectText: 'Unlocks secret room announcement!' },
  { id: 'noble_box', name: 'Noble Box', costCoins: 1500, charmGain: 300, emoji: '👑', accent: '#eab308', category: 'luxury' },
  { id: 'laser_gun', name: 'Laser Gun', costCoins: 1600, charmGain: 320, emoji: '🔫', accent: '#06b6d4', category: 'luxury' },
  { id: 'vr_headset', name: 'VR', costCoins: 1800, charmGain: 360, emoji: '🥽', accent: '#3b82f6', category: 'luxury' },
  { id: 'pool_party', name: 'Pool', costCoins: 2000, charmGain: 400, emoji: '🏊', accent: '#0ea5e9', category: 'luxury' },
  { id: 'crazy_love', name: 'Crazy Love', costCoins: 2200, charmGain: 440, emoji: '❤️‍🔥', accent: '#ef4444', category: 'luxury' },
  { id: 'diamond_glove', name: 'Diamond Glove', costCoins: 2400, charmGain: 480, emoji: '🥊', accent: '#38bdf8', category: 'luxury' },
  { id: 'wilies_adoration', name: "Wili's Adoration", costCoins: 2600, charmGain: 520, emoji: '🧸', accent: '#ec4899', category: 'luxury' },
  { id: 'cherry_universe', name: 'Cherry Universe', costCoins: 2800, charmGain: 560, emoji: '🍒', accent: '#e11d48', category: 'luxury' },
  { id: 'expedition_star_map', name: 'Expedition Star Map', costCoins: 3000, charmGain: 600, emoji: '🗺️', accent: '#6366f1', category: 'luxury' },
  { id: 'moonshade_trail', name: 'Moonshade Trail', costCoins: 3500, charmGain: 700, emoji: '🌘', accent: '#a855f7', category: 'luxury' },
  { id: 'dragons_treasure', name: "Dragon's Treasure", costCoins: 4200, charmGain: 840, emoji: '🐉', accent: '#f59e0b', category: 'luxury' },
  { id: 'empire_lovers', name: 'Empire Lovers', costCoins: 5200, charmGain: 1040, emoji: '🏰', accent: '#ec4899', category: 'luxury' },
  { id: 'starlight_park', name: 'Starlight Park', costCoins: 6800, charmGain: 1360, emoji: '🎡', accent: '#38bdf8', category: 'luxury' },
  { id: 'spend_luxury', name: 'Spend Luxury', costCoins: 8800, charmGain: 1760, emoji: '🍾', accent: '#eab308', category: 'luxury' },
  { id: 'luxury_cruise_ship', name: 'Luxury Cruise Ship', costCoins: 12000, charmGain: 2400, emoji: '🛳️', accent: '#0284c7', category: 'luxury' },
];

export interface GiftBadgeDefinition {
  id: string;
  title: string;
  description: string;
  accent: string;
  emoji: string;
  requiredGiftIds: string[];
  targetTotal: number;
}

export const GIFT_BADGES_CATALOG: GiftBadgeDefinition[] = [
  {
    id: 'fireworks_fan',
    title: 'Fireworks Fan',
    description: 'Collect Fireworks & Colorful Diya gifts on your Gift Wall.',
    accent: '#f43f5e',
    emoji: '🎆',
    requiredGiftIds: ['fireworks', 'colorful_diya', 'lucky_box', 'celebrate_now'],
    targetTotal: 5,
  },
  {
    id: 'sports_car_fan',
    title: 'Sports Car Fan',
    description: 'Collect Motorcycle, Wind Rose & Space Compass luxury gifts.',
    accent: '#06b6d4',
    emoji: '🏎️',
    requiredGiftIds: ['motorcycle', 'space_compass', 'wind_rose', 'laser_gun'],
    targetTotal: 4,
  },
  {
    id: 'castle_owner',
    title: 'Castle Owner',
    description: 'Collect Sacred Crown, Empire Lovers & Luxury Cruise Ship gifts.',
    accent: '#eab308',
    emoji: '🏰',
    requiredGiftIds: ['sacred_crown', 'sacred_golden_dragon', 'gang_badge', 'empire_lovers', 'luxury_cruise_ship'],
    targetTotal: 4,
  },
  {
    id: 'starry_night',
    title: 'Starry Night',
    description: 'Collect RGS Star, Starlight Park, Moon Pillow & Star Catcher.',
    accent: '#8b5cf6',
    emoji: '🌌',
    requiredGiftIds: ['ioisplay_star', 'lucky_star', 'moon_pillow', 'lucky_star_cane', 'starlight_park', 'star_catcher_gift'],
    targetTotal: 8,
  },
  {
    id: 'galactic_fairyland',
    title: 'Galactic Fairyland',
    description: "Collect Ocean's Heart, Deep Secret, Cherry Universe & Moonshade Trail.",
    accent: '#ec4899',
    emoji: '🧚',
    requiredGiftIds: ['oceans_heart', 'deep_secret', 'dream_blossoms', 'wish_bottle', 'cherry_universe', 'moonshade_trail'],
    targetTotal: 6,
  },
];

export interface StarMilestoneDefinition {
  id: string;
  starsRequired: number;
  titleReward: string;
  wallDecorReward: string;
  label: string;
  accent: string;
}

export const STAR_MILESTONES: StarMilestoneDefinition[] = [
  {
    id: 'stars_100',
    starsRequired: 100,
    titleReward: 'Star Catcher (30d)',
    wallDecorReward: '',
    label: '100 Stars · 30-day Star Catcher Title',
    accent: '#38bdf8',
  },
  {
    id: 'stars_500',
    starsRequired: 500,
    titleReward: '',
    wallDecorReward: 'Twinkling Starlight',
    label: '500 Stars · Twinkling Starlight Wall Decor',
    accent: '#a855f7',
  },
  {
    id: 'stars_1000',
    starsRequired: 1000,
    titleReward: 'Dream Weaver',
    wallDecorReward: 'Starlight Drizzle',
    label: '1,000 Stars · Starlight Drizzle + Dream Weaver Title',
    accent: '#f59e0b',
  },
];

export type ExtendedShopTab = 'relationship' | 'decorations' | 'voice_room' | 'items' | 'games' | 'family';
export type DecorationSubType =
  | 'frame'
  | 'mount'
  | 'chat_bubble'
  | 'profile_effect'
  | 'profile_theme'
  | 'chat_badge'
  | 'ticket'
  | 'token'
  | 'ring'
  | 'room_bg'
  | 'room'
  | 'supply'
  | 'game_item'
  | 'family_item'
  | 'item';

export interface ExtendedShopItem {
  id: string;
  name: string;
  tab: ExtendedShopTab;
  subType: DecorationSubType;
  priceCoins: number;
  currency?: 'coins' | 'blueCoins';
  shardCost?: number;
  description: string;
  accent: string;
  emoji: string;
  equipKey?:
    | 'activeFrame'
    | 'activeMount'
    | 'activeChatBubble'
    | 'activeProfileEffect'
    | 'activeRoomBackground'
    | 'activeProfileTheme'
    | 'activeChatBadge';
}

export const EXTENDED_SHOP_CATALOG: ExtendedShopItem[] = [
  // Relationship Tokens & Rings
  { id: 'token_paper_airplane', name: 'Paper Airplane', tab: 'relationship', subType: 'token', priceCoins: 1500, description: 'Relationship token that boosts Guard & sends a heartfelt sky message.', accent: '#38bdf8', emoji: '✈️' },
  { id: 'token_friendship_bracelets', name: 'Friendship Bracelets', tab: 'relationship', subType: 'token', priceCoins: 2000, description: 'Paired BFF & Bestie keepsake bracelet boosting intimacy & Guard.', accent: '#ec4899', emoji: '📿' },
  { id: 'ring_flower', name: 'Flower Ring', tab: 'relationship', subType: 'ring', priceCoins: 5200, description: 'Delicate blossom Promise Ring symbolizing devotion & +1,040 Charm.', accent: '#f472b6', emoji: '💐' },
  { id: 'token_half_ring', name: 'Half Ring', tab: 'relationship', subType: 'ring', priceCoins: 11111, description: 'Iconic matching Half Ring bond token for Soulbound & CP partners.', accent: '#f43f5e', emoji: '💍' },
  { id: 'ring_platinum', name: 'Platinum Ring', tab: 'relationship', subType: 'ring', priceCoins: 13142, description: 'Eternity Platinum Ring (+1,314 Guard) for committed CP & BFF pairs.', accent: '#94a3b8', emoji: '💎' },
  { id: 'token_motorcycle', name: 'Motorcycle', tab: 'relationship', subType: 'token', priceCoins: 15000, description: 'High-speed duo ride token elevating your relationship status.', accent: '#ef4444', emoji: '🏍️' },
  { id: 'ring_hope_arc', name: 'Hope Arc Ring', tab: 'relationship', subType: 'ring', priceCoins: 25000, description: 'Radiant celestial arc ring granting +2,500 Guard & stage shimmer.', accent: '#38bdf8', emoji: '🌈' },
  { id: 'token_propeller_aircraft', name: 'Propeller Aircraft', tab: 'relationship', subType: 'token', priceCoins: 50000, description: 'Sky-high vintage aircraft token unlocking elite Guard synergy.', accent: '#f59e0b', emoji: '🛩️' },
  { id: 'ring_dream_yacht', name: 'Dream Yacht Ring', tab: 'relationship', subType: 'ring', priceCoins: 88888, description: 'Ocean cruise engagement ring with massive +8,888 Guard surge.', accent: '#06b6d4', emoji: '🛥️' },
  { id: 'token_castle', name: 'Castle', tab: 'relationship', subType: 'token', priceCoins: 100000, description: 'Grand royal fortress bond token with legendary status.', accent: '#8b5cf6', emoji: '🏰' },
  { id: 'token_magic_luxury_car', name: 'Magic Luxury Car', tab: 'relationship', subType: 'token', priceCoins: 150000, description: 'Mythic enchanted supercar token for top RAINAKSH GAMING SYSTEM (RGS) pairs.', accent: '#eab308', emoji: '🚘' },
  { id: 'ring_paradise_castle', name: 'Paradise Castle Ring', tab: 'relationship', subType: 'ring', priceCoins: 199999, description: 'Imperial castle heirloom ring for legend partners.', accent: '#a855f7', emoji: '🏰' },
  { id: 'ring_crown', name: 'Crown Ring', tab: 'relationship', subType: 'ring', priceCoins: 520920, description: 'Supreme RAINAKSH GAMING SYSTEM (RGS) Royal Crown Ring unlocking hall-of-fame bond aura.', accent: '#fbbf24', emoji: '👑' },

  // Decorations: Frames
  { id: 'frame_unicorn', name: 'Rainbow Unicorn Frame', tab: 'decorations', subType: 'frame', priceCoins: 600, shardCost: 6, description: 'Pastel prism rainbow unicorn avatar perimeter frame.', accent: '#ec4899', emoji: '🦄', equipKey: 'activeFrame' },
  { id: 'frame_foxie', name: 'Foxie Frame', tab: 'decorations', subType: 'frame', priceCoins: 600, shardCost: 6, description: 'Amber fox-ear spirited avatar frame.', accent: '#f97316', emoji: '🦊', equipKey: 'activeFrame' },
  { id: 'frame_bubble_tea', name: 'Iced Bubble Tea Frame', tab: 'decorations', subType: 'frame', priceCoins: 600, shardCost: 6, description: 'Refreshing boba pearls decorative avatar border.', accent: '#14b8a6', emoji: '🧋', equipKey: 'activeFrame' },
  { id: 'frame_rose_scepter', name: 'Rose Scepter Frame', tab: 'decorations', subType: 'frame', priceCoins: 1200, shardCost: 11, description: 'Crimson rose & golden scepter regal frame.', accent: '#e11d48', emoji: '🌹', equipKey: 'activeFrame' },
  { id: 'frame_royal_crest', name: 'RGS Custom Frame', tab: 'decorations', subType: 'frame', priceCoins: 1800, shardCost: 16, description: 'Exclusive hand-crafted championship RAINAKSH GAMING SYSTEM (RGS) Custom profile frame.', accent: '#f59e0b', emoji: '🛡️', equipKey: 'activeFrame' },

  // Decorations: Mounts
  { id: 'mount_water_supercar', name: 'Water Supercar', tab: 'decorations', subType: 'mount', priceCoins: 2500, shardCost: 14, description: 'Hydro-foil neon supercar stage entrance mount.', accent: '#06b6d4', emoji: '🏎️', equipKey: 'activeMount' },
  { id: 'mount_aurora_pegasus', name: 'Aurora Pegasus', tab: 'decorations', subType: 'mount', priceCoins: 4200, shardCost: 18, description: 'Winged celestial pegasus entrance mount for VIP rooms.', accent: '#a855f7', emoji: '🦄', equipKey: 'activeMount' },

  // Decorations: Chat Bubbles
  { id: 'bubble_chick', name: 'Chick Chat Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 300, description: 'Cheerful sunny yellow Chick style for your chat messages.', accent: '#eab308', emoji: '🐥', equipKey: 'activeChatBubble' },
  { id: 'bubble_surrender', name: 'Surrender Chat Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 500, description: 'Playful white-flag banter bubble in room & family chats.', accent: '#94a3b8', emoji: '🏳️', equipKey: 'activeChatBubble' },
  { id: 'bubble_star_witch', name: 'Star Witch Chat Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 800, description: 'Twilight violet starry witch chat frame.', accent: '#8b5cf6', emoji: '🧙‍♀️', equipKey: 'activeChatBubble' },
  { id: 'bubble_rainbow_dreams', name: 'Rainbow of Dreams Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 900, description: 'Soft iridescent rainbow gradient message bubble.', accent: '#ec4899', emoji: '🌈', equipKey: 'activeChatBubble' },
  { id: 'bubble_neon_diamonds', name: 'Neon Diamonds Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 1200, description: 'Electric cyan faceted diamond message border.', accent: '#06b6d4', emoji: '💎', equipKey: 'activeChatBubble' },
  { id: 'bubble_fire_dragon', name: 'Fire Dragon Chat Bubble', tab: 'decorations', subType: 'chat_bubble', priceCoins: 1800, description: 'Blazing obsidian & ember dragon chat enclosure.', accent: '#f97316', emoji: '🐲', equipKey: 'activeChatBubble' },

  // Decorations: Profile Effects
  { id: 'effect_peak_genting', name: 'Peak of Genting', tab: 'decorations', subType: 'profile_effect', priceCoins: 1200, description: 'Misty highland peak & golden horizon profile backdrop.', accent: '#38bdf8', emoji: '🏔️', equipKey: 'activeProfileEffect' },
  { id: 'effect_fire_hawk', name: 'Fire Hawk', tab: 'decorations', subType: 'profile_effect', priceCoins: 1600, description: 'Blazing crimson-amber hawk wings aura on your Profile.', accent: '#f97316', emoji: '🦅', equipKey: 'activeProfileEffect' },
  { id: 'effect_masquerade', name: 'Masquerade', tab: 'decorations', subType: 'profile_effect', priceCoins: 2000, description: 'Velvet gold & midnight masquerade shimmer effect.', accent: '#a855f7', emoji: '🎭', equipKey: 'activeProfileEffect' },

  // Decorations: Profile Themes & Chat Badges (Free Coins/Shards Rewards)
  { id: 'theme_synth_night', name: 'Synthwave Night Theme', tab: 'decorations', subType: 'profile_theme', priceCoins: 450, shardCost: 4, description: 'Neon midnight indigo card backdrop for your public Linktree & Profile.', accent: '#8b5cf6', emoji: '🌃', equipKey: 'activeProfileTheme' },
  { id: 'theme_emerald_circuit', name: 'Emerald Circuit Theme', tab: 'decorations', subType: 'profile_theme', priceCoins: 550, shardCost: 5, description: 'Sleek emerald matrix header & speed badge highlight on your Profile.', accent: '#10b981', emoji: '⚡', equipKey: 'activeProfileTheme' },
  { id: 'theme_royal_sunset', name: 'Royal Sunset Theme', tab: 'decorations', subType: 'profile_theme', priceCoins: 750, shardCost: 7, description: 'Warm amber-rose championship gradient on your Profile & Share Card.', accent: '#f59e0b', emoji: '🌅', equipKey: 'activeProfileTheme' },
  { id: 'badge_speed_typist', name: 'Speed Typist Chat Badge', tab: 'decorations', subType: 'chat_badge', priceCoins: 300, shardCost: 3, description: 'Displays a glowing [WPM Ace] badge beside your messages.', accent: '#06b6d4', emoji: '⌨️', equipKey: 'activeChatBadge' },
  { id: 'badge_party_ace', name: 'Party Ace Chat Badge', tab: 'decorations', subType: 'chat_badge', priceCoins: 420, shardCost: 4, description: 'Displays a golden [Party Ace] tag in Voice Rooms & Global Chat.', accent: '#f59e0b', emoji: '🏆', equipKey: 'activeChatBadge' },
  { id: 'badge_link_creator', name: 'Creator Hub Chat Badge', tab: 'decorations', subType: 'chat_badge', priceCoins: 500, shardCost: 5, description: 'Highlights your profile as a verified Social Link Hub creator.', accent: '#ec4899', emoji: '🔗', equipKey: 'activeChatBadge' },

  // Voice Room: Backgrounds & Stage Passes
  { id: 'bg_shining_stage', name: 'Shining Stage', tab: 'voice_room', subType: 'room_bg', priceCoins: 750, description: 'Spotlight concert stage Voice Room background.', accent: '#a855f7', emoji: '🎤', equipKey: 'activeRoomBackground' },
  { id: 'bg_summer_breeze', name: 'Summer Breeze', tab: 'voice_room', subType: 'room_bg', priceCoins: 750, description: 'Tropical coastal palm breeze Voice Room backdrop.', accent: '#06b6d4', emoji: '🏝️', equipKey: 'activeRoomBackground' },
  { id: 'bg_mystic_clocks', name: 'Mystic Clocks', tab: 'voice_room', subType: 'room_bg', priceCoins: 1200, description: 'Arcane golden clockwork Voice Room atmosphere.', accent: '#818cf8', emoji: '🕰️', equipKey: 'activeRoomBackground' },
  { id: 'bg_emperor_castle', name: 'Emperor Castle', tab: 'voice_room', subType: 'room_bg', priceCoins: 1800, description: 'Majestic twilight royal fortress Voice Room backdrop.', accent: '#eab308', emoji: '🏰', equipKey: 'activeRoomBackground' },
  { id: 'bg_golden_lion', name: 'Golden Lion', tab: 'voice_room', subType: 'room_bg', priceCoins: 2400, description: 'Champions Golden Lion arena Voice Room theme.', accent: '#f59e0b', emoji: '🦁', equipKey: 'activeRoomBackground' },
  { id: 'room_bff_auction_pass', name: 'BFF Auction Ticket (4000c)', tab: 'voice_room', subType: 'room', priceCoins: 4000, description: 'Voice Room Auction bid ticket to unlock a BFF bond immediately.', accent: '#f59e0b', emoji: '🔨' },
  { id: 'room_advanced_stage', name: 'Advanced VIP Room Pack', tab: 'voice_room', subType: 'room', priceCoins: 1200, description: 'Boosts your personal Voice Room charm by +300 & unlocks VIP badge.', accent: '#0ea5e9', emoji: '🎙️' },

  // Items & Supplies (including Weekly Giveaway Tickets)
  { id: 'ticket_weekly_giveaway', name: 'Weekly Giveaway Ticket (1x)', tab: 'items', subType: 'ticket', priceCoins: 150, description: 'Redeem earned Gold for +1 entry ticket in the free RAINAKSH GAMING SYSTEM (RGS) Weekly Prize Draw.', accent: '#06b6d4', emoji: '🎟️' },
  { id: 'ticket_weekly_bundle_5', name: 'Weekly Giveaway Bundle (5x)', tab: 'items', subType: 'ticket', priceCoins: 650, description: 'Redeem earned Gold for +5 Weekly Giveaway entry tickets + 120 EXP.', accent: '#8b5cf6', emoji: '🎫' },
  { id: 'supply_120', name: 'Quick Supply Kit (120 Gold)', tab: 'items', subType: 'supply', priceCoins: 120, description: 'Restores +60 Activeness & +40 Charm instantly.', accent: '#22c55e', emoji: '🎒' },
  { id: 'supply_300', name: 'Squad Supply Crate (300 Gold)', tab: 'items', subType: 'supply', priceCoins: 300, description: 'Grants +150 Activeness, +100 Charm & +120 EXP.', accent: '#38bdf8', emoji: '📦' },
  { id: 'supply_600', name: 'Commander Supply Vault (600 Gold)', tab: 'items', subType: 'supply', priceCoins: 600, description: 'Grants +300 Activeness, +220 Charm & +280 EXP.', accent: '#a855f7', emoji: '🧰' },
  { id: 'item_star_booster', name: 'Starlight Charm Capsule', tab: 'items', subType: 'item', priceCoins: 450, description: 'Grants +150 Charm & +80 Activeness immediately.', accent: '#8b5cf6', emoji: '✨' },
  { id: 'item_bff_slot_key', name: 'BFF Slot Unlock Key', tab: 'items', subType: 'item', priceCoins: 1000, description: 'Unlocks +1 additional BFF pairing slot on your Profile (up to 6).', accent: '#ec4899', emoji: '🗝️' },
  { id: 'supply_normal_chest', name: 'Normal Chest (5000 Gold)', tab: 'items', subType: 'supply', priceCoins: 5000, description: 'Grand supply chest yielding +1,500 Charm, +500 EXP & +3 Rare Shards.', accent: '#f59e0b', emoji: '🪙' },

  // Games Tab
  { id: 'game_spy_clue', name: "Who's the Spy · Clue Shield", tab: 'games', subType: 'game_item', priceCoins: 150, description: 'Boosts Spy Rainaksh EXP (+120) & Activeness (+40).', accent: '#38bdf8', emoji: '🕵️' },
  { id: 'game_werewolf_pass', name: 'Space Werewolf · Role Boost', tab: 'games', subType: 'game_item', priceCoins: 200, description: 'Grants +160 EXP & +50 Activeness for Werewolf tables.', accent: '#8b5cf6', emoji: '🐺' },
  { id: 'game_bingo_power', name: 'Happy Bingo · Lucky Card', tab: 'games', subType: 'game_item', priceCoins: 220, description: 'Grants +180 EXP & +60 Charm in Bingo & Oh My Card.', accent: '#ec4899', emoji: '🎱' },
  { id: 'game_ludo_golden_dice', name: 'Golden Ludo · Royal Dice', tab: 'games', subType: 'game_item', priceCoins: 350, description: 'Unlocks championship Ludo flair with +280 EXP & +80 Charm.', accent: '#eab308', emoji: '🎲' },

  // Family Tab (Blue Coins / Family Coins & Gold)
  { id: 'family_elixir', name: 'Family Energy Elixir', tab: 'family', subType: 'family_item', priceCoins: 30, currency: 'blueCoins', description: 'Spend Blue Coins to add +100 Family Fund & +80 Family Activeness.', accent: '#06b6d4', emoji: '💠' },
  { id: 'family_lantern', name: 'Family Celebration Lantern', tab: 'family', subType: 'family_item', priceCoins: 60, currency: 'blueCoins', description: 'Spend Blue Coins to add +250 Family Fund & +180 Family Activeness.', accent: '#3b82f6', emoji: '🏮' },
  { id: 'family_emblem_pack', name: 'Family Vanguard Banner', tab: 'family', subType: 'family_item', priceCoins: 120, currency: 'blueCoins', description: 'Spend Blue Coins to add +600 Family Fund & +400 Family Activeness.', accent: '#8b5cf6', emoji: '🚩' },
  { id: 'family_fund_chest', name: 'Family Fund Gold Chest', tab: 'family', subType: 'family_item', priceCoins: 500, currency: 'coins', description: 'Donate 500 Gold directly into your Family Fund (+1,000 Fund & +150 Activeness).', accent: '#f59e0b', emoji: '🏦' },
];

export interface GiftWallEntry {
  giftId: string;
  totalCount: number;
  stars: number;
  topSenderUid: string;
  topSenderName: string;
  topSenderCode: string;
  topSenderCoins: number;
  lastSenderUid: string;
  lastSenderName: string;
  updatedAt?: unknown;
}

export interface GiftRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderCode: string;
  senderFrame: string;
  recipientUid: string;
  recipientName: string;
  recipientCode: string;
  giftId: string;
  giftName: string;
  quantity: number;
  totalGold: number;
  charmDelta: number;
  goldReward: number;
  guardDelta: number;
  isPrivate: boolean;
  roomId: string;
  createdAt?: unknown;
}

export interface GuardLink {
  id: string;
  supporterUid: string;
  supporterName: string;
  supporterCode: string;
  supporterFrame: string;
  targetUid: string;
  targetName: string;
  targetCode: string;
  targetFrame: string;
  guardPoints: number;
  isBffUnlocked: boolean;
  updatedAt?: unknown;
}

export interface BffBond {
  id: string;
  fromUid: string;
  fromName: string;
  fromCode: string;
  fromFrame: string;
  toUid: string;
  toName: string;
  toCode: string;
  toFrame: string;
  participants: string[];
  bffType: BffType;
  unlockMethod: 'AUCTION_4000' | 'GUARD_1000';
  auctionGoldPaid: number;
  guardPointsSnapshot: number;
  status: 'pending' | 'active' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// =======================================================
// SOCIAL MEDIA LINK HUB (LINKTREE) CATALOG & SANITIZER
// =======================================================
export interface SocialPlatformDef {
  id: string;
  name: string;
  category: 'video' | 'messaging' | 'microblog';
  baseUrl: string;
  placeholder: string;
  accent: string;
  shortTag: string;
}

export const SOCIAL_PLATFORMS_CATALOG: SocialPlatformDef[] = [
  { id: 'youtube', name: 'YouTube', category: 'video', baseUrl: 'https://www.youtube.com/@', placeholder: '@channel or https://youtube.com/...', accent: '#ef4444', shortTag: 'YT' },
  { id: 'instagram', name: 'Instagram', category: 'video', baseUrl: 'https://instagram.com/', placeholder: 'username or https://instagram.com/...', accent: '#ec4899', shortTag: 'IG' },
  { id: 'whatsapp', name: 'WhatsApp', category: 'messaging', baseUrl: 'https://wa.me/', placeholder: 'channel/phone or https://whatsapp.com/...', accent: '#22c55e', shortTag: 'WA' },
  { id: 'discord', name: 'Discord', category: 'messaging', baseUrl: 'https://discord.gg/', placeholder: 'invite code or https://discord.com/...', accent: '#6366f1', shortTag: 'DC' },
  { id: 'telegram', name: 'Telegram', category: 'messaging', baseUrl: 'https://t.me/', placeholder: '@handle or https://telegram.org/...', accent: '#0ea5e9', shortTag: 'TG' },
  { id: 'facebook', name: 'Facebook', category: 'video', baseUrl: 'https://www.facebook.com/', placeholder: 'profile or https://facebook.com/...', accent: '#2563eb', shortTag: 'FB' },
  { id: 'tiktok', name: 'TikTok', category: 'video', baseUrl: 'https://www.tiktok.com/@', placeholder: '@handle or https://tiktok.com/...', accent: '#14b8a6', shortTag: 'TT' },
  { id: 'snapchat', name: 'Snapchat', category: 'video', baseUrl: 'https://www.snapchat.com/add/', placeholder: 'username or https://snapchat.com/...', accent: '#eab308', shortTag: 'SC' },
  { id: 'pinterest', name: 'Pinterest', category: 'video', baseUrl: 'https://www.pinterest.com/', placeholder: 'username or https://pinterest.com/...', accent: '#e11d48', shortTag: 'PN' },
  { id: 'wechat', name: 'WeChat', category: 'messaging', baseUrl: 'https://www.wechat.com/', placeholder: 'WeChat ID or https://wechat.com/...', accent: '#16a34a', shortTag: 'WC' },
  { id: 'reddit', name: 'Reddit', category: 'messaging', baseUrl: 'https://www.reddit.com/user/', placeholder: 'username or https://reddit.com/...', accent: '#f97316', shortTag: 'RD' },
  { id: 'x', name: 'X (Twitter)', category: 'microblog', baseUrl: 'https://x.com/', placeholder: '@handle or https://x.com/...', accent: '#64748b', shortTag: 'X' },
  { id: 'threads', name: 'Threads', category: 'microblog', baseUrl: 'https://www.threads.net/@', placeholder: '@handle or https://threads.net/...', accent: '#475569', shortTag: 'TH' },
  { id: 'bluesky', name: 'Bluesky', category: 'microblog', baseUrl: 'https://bsky.app/profile/', placeholder: 'handle.bsky.social or https://bsky.app/...', accent: '#0284c7', shortTag: 'BS' },
  { id: 'mastodon', name: 'Mastodon', category: 'microblog', baseUrl: 'https://mastodon.social/@', placeholder: 'user or https://joinmastodon.org/...', accent: '#7c3aed', shortTag: 'MD' },
  { id: 'linkedin', name: 'LinkedIn', category: 'microblog', baseUrl: 'https://www.linkedin.com/in/', placeholder: 'profile or https://linkedin.com/...', accent: '#0369a1', shortTag: 'IN' },
];

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSocialLinkInput(platformId: string, rawValue: string): string {
  const trimmed = rawValue.trim().slice(0, 120);
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return isSafeHttpUrl(trimmed) ? trimmed : '';
  }
  const platform = SOCIAL_PLATFORMS_CATALOG.find((p) => p.id === platformId);
  if (!platform) return '';
  const cleanHandle = trimmed.replace(/^@+/, '').replace(/[\s<>"'`]/g, '');
  if (!cleanHandle) return '';
  const candidate = `${platform.baseUrl}${cleanHandle}`;
  return isSafeHttpUrl(candidate) ? candidate.slice(0, 120) : '';
}

// =======================================================
// RGS PLANS, MEMBERSHIP APPROVALS & SYSTEM CONTROL CONFIG
// =======================================================
export type RgsPlanId =
  | 'free_gaming'
  | 'plan_01'
  | 'plan_02'
  | 'plan_03'
  | 'plan_04'
  | 'plan_05'
  | 'plan_06'
  | 'plan_07';

export interface RgsPlanDefinition {
  id: RgsPlanId;
  code: string;
  name: string;
  priceInr: number;
  payoutInr: number;
  badge: string;
  accent: string;
  perks: string[];
  requiresApproval: boolean;
}

export const RGS_PLANS_CATALOG: RgsPlanDefinition[] = [
  {
    id: 'free_gaming',
    code: 'FREE',
    name: 'Free Gaming Pass',
    priceInr: 0,
    payoutInr: 0,
    badge: 'Instant Active',
    accent: '#06b6d4',
    perks: [
      'All 12+ RGS Party Games & Voice Rooms unlocked instantly',
      'Bilingual Typing Rainaksh (English & Hindi) + 3D Avatar',
      'Facebook-style Profile, Stories & WhatsApp-style Status',
      'No waiting — Upgrade to an Earning Plan anytime later',
    ],
    requiresApproval: false,
  },
  {
    id: 'plan_01',
    code: 'PLAN 01',
    name: 'Bal Vikas Access',
    priceInr: 10,
    payoutInr: 7,
    badge: 'Starter',
    accent: '#22c55e',
    perks: ['₹7 Instant Referral Payout', 'Kids Skill & Study Pack', 'RGS Verified Member Badge'],
    requiresApproval: true,
  },
  {
    id: 'plan_02',
    code: 'PLAN 02',
    name: 'Youth Skill Access',
    priceInr: 49,
    payoutInr: 34,
    badge: 'Popular',
    accent: '#3b82f6',
    perks: ['₹34 Referral Payout', 'ATS Resume & Prompt Templates', 'Typing Speed Analytics'],
    requiresApproval: true,
  },
  {
    id: 'plan_03',
    code: 'PLAN 03',
    name: 'Career & Job Access',
    priceInr: 99,
    payoutInr: 64,
    badge: 'Student Choice',
    accent: '#0ea5e9',
    perks: ['₹64 Referral Payout', 'Class 6–12 Study Resources', 'Mock Practice Sets'],
    requiresApproval: true,
  },
  {
    id: 'plan_04',
    code: 'PLAN 04',
    name: 'Family VIP Access',
    priceInr: 199,
    payoutInr: 119,
    badge: 'Family Shield',
    accent: '#a855f7',
    perks: ['₹119 Referral Payout', 'Family Controls & VIP Room Flair', 'Priority Support'],
    requiresApproval: true,
  },
  {
    id: 'plan_05',
    code: 'PLAN 05',
    name: 'Student Elite Access',
    priceInr: 299,
    payoutInr: 179,
    badge: 'Exam Prep',
    accent: '#ec4899',
    perks: ['₹179 Referral Payout', 'SSC, Railway & Bank Study Notes', 'Elite Leader Frame'],
    requiresApproval: true,
  },
  {
    id: 'plan_06',
    code: 'PLAN 06',
    name: 'Agency Reseller Hub',
    priceInr: 499,
    payoutInr: 274,
    badge: 'Creator Pro',
    accent: '#f97316',
    perks: ['₹274 Referral Payout', 'Creator & Community Growth Kit', 'Guild Host Privileges'],
    requiresApproval: true,
  },
  {
    id: 'plan_07',
    code: 'PLAN 07',
    name: 'Lifetime Master Access',
    priceInr: 999,
    payoutInr: 499,
    badge: 'VIP Master',
    accent: '#eab308',
    perks: ['₹499 Instant Payout', 'All 6 Plans + Mentorship Access', 'Golden Crown RGS Status'],
    requiresApproval: true,
  },
];

export interface RgsSystemConfig {
  welcomeTitle: string;
  welcomeMessage: string;
  noticeBanner: string;
  officialUpiId: string;
  supportContact: string;
  telegramUsername?: string;
  telegramUrl?: string;
  officeAddress?: string;
  aboutTitle?: string;
  aboutDescription?: string;
  aboutPhotoDataUrl?: string;
  adminDisplayName?: string;
  companyTagline?: string;
  registrationSheetId?: string;
  registrationSheetUrl?: string;
  registrationSheetAutoExport?: boolean;
  registrationSheetLastSyncIso?: string;
  allowRegistrations: boolean;
  allowFreeGaming: boolean;
  allowEarningPlans: boolean;
  maintenanceMode: boolean;
  updatedAt?: unknown;
}

export const DEFAULT_RGS_SYSTEM_CONFIG: RgsSystemConfig = {
  welcomeTitle: 'Welcome to RAINAKSH GAMING SYSTEM (RGS)',
  welcomeMessage:
    'Play 12+ real-time Party Games, host 3D Voice Rooms, master English & Hindi Typing, share Facebook-style Moments & WhatsApp Status, or join RGS Skill & Referral Plans — all synced securely across every device.',
  noticeBanner:
    'LIVE: Free Gaming Pass (₹0) activates instantly! RGS Plan 01–07 members receive admin-verified payouts directly to their registered UPI ID.',
  officialUpiId: 'rgs.official@upi',
  supportContact: 'santosh09patidar@gmail.com',
  telegramUsername: '@RainakshGamingSystem',
  telegramUrl: 'https://t.me/RainakshGamingSystem',
  officeAddress: 'Rainaksh Gaming System HQ, Vijay Nagar, Indore, Madhya Pradesh, India',
  aboutTitle: 'About RAINAKSH GAMING SYSTEM (RGS)',
  aboutDescription:
    'RAINAKSH GAMING SYSTEM (RGS) is an interactive multiplayer gaming, voice party, bilingual typing arena, and digital skill community built for fair play, verified member payouts, and cross-device entertainment.',
  aboutPhotoDataUrl: '',
  adminDisplayName: 'RGS Super Admin',
  companyTagline: 'India’s Premier 3D Social Gaming & Skill Platform',
  registrationSheetId: '',
  registrationSheetUrl: '',
  registrationSheetAutoExport: true,
  registrationSheetLastSyncIso: '',
  allowRegistrations: true,
  allowFreeGaming: true,
  allowEarningPlans: true,
  maintenanceMode: false,
};

// =======================================================
// FACEBOOK-STYLE FRIENDSHIP SYSTEM
// =======================================================
export interface FriendshipRecord {
  id: string;
  requesterUid: string;
  requesterName: string;
  requesterCode: string;
  recipientUid: string;
  recipientName: string;
  recipientCode: string;
  participants: string[];
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// =======================================================
// 3D / 4D ARTICULATED BODY RIG, EMOTIONS & 2P ACTIONS
// =======================================================
export type AvatarEmotionType = 'happy' | 'love' | 'angry' | 'shocked' | 'cool' | 'shy' | 'wink';
export type AvatarEmote3DType = 'idle' | 'wave' | 'dance' | 'jump' | 'sit' | 'victory' | 'power';

export interface AvatarPoseState {
  emotion: AvatarEmotionType;
  emote: AvatarEmote3DType;
  headYaw: number;        // -1 to +1
  headPitch: number;      // -1 to +1
  torsoLean: number;      // -1 to +1
  leftArmRaise: number;   // -0.4 to +1.5
  rightArmRaise: number;  // -0.4 to +1.5
  leftForearmBend: number; // 0 to +1.2
  rightForearmBend: number; // 0 to +1.2
  legSpread: number;      // 0 to +1
}

export const DEFAULT_AVATAR_POSE: AvatarPoseState = {
  emotion: 'happy',
  emote: 'idle',
  headYaw: 0,
  headPitch: 0,
  torsoLean: 0,
  leftArmRaise: 0,
  rightArmRaise: 0,
  leftForearmBend: 0.15,
  rightForearmBend: 0.15,
  legSpread: 0.1,
};

export type PairActionType = 'kiss' | 'hug' | 'fight' | 'dance' | 'highfive' | 'propose';

export interface PairStageAction {
  id: string;
  type: PairActionType;
  actorAUid: string;
  actorAName: string;
  actorBUid: string;
  actorBName: string;
  timestampMs: number;
}

// =======================================================
// VOICE ROOM ONLINE & UPLOADABLE PLAYLIST SYSTEM
// =======================================================
export interface PlaylistTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  source: 'curated' | 'url' | 'upload' | 'synth';
  bpm?: number;
}

export const CURATED_PARTY_PLAYLIST: PlaylistTrack[] = [
  {
    id: 'curated_neon_lounge',
    title: 'Neon Lounge Beat (Live Synth)',
    artist: 'RGS DJ Studio',
    url: '',
    source: 'synth',
    bpm: 112,
  },
  {
    id: 'curated_cyber_party',
    title: 'Cyber Party Groove (Live Synth)',
    artist: 'RGS Rainaksh Mix',
    url: '',
    source: 'synth',
    bpm: 124,
  },
  {
    id: 'curated_chill_moon',
    title: 'Moonlight Chill Pulse (Live Synth)',
    artist: 'RGS Late Night',
    url: '',
    source: 'synth',
    bpm: 94,
  },
  {
    id: 'curated_soundhelix_1',
    title: 'Electric Horizon (Online Stream)',
    artist: 'SoundHelix',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    source: 'curated',
    bpm: 120,
  },
  {
    id: 'curated_soundhelix_2',
    title: 'Starlight Groove (Online Stream)',
    artist: 'SoundHelix',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    source: 'curated',
    bpm: 118,
  },
];

// =======================================================
// SHOP TOKEN & CURRENCY EXCHANGE PACKS
// =======================================================
export interface TokenCurrencyPack {
  id: string;
  name: string;
  description: string;
  emoji: string;
  accent: string;
  costCurrency: 'coins' | 'diamonds' | 'orangeCoins';
  costAmount: number;
  rewardCurrency: 'coins' | 'blueCoins' | 'orangeCoins' | 'diamonds' | 'cosmeticShards';
  rewardAmount: number;
  badgeText: string;
}

export const TOKEN_CURRENCY_PACKS: TokenCurrencyPack[] = [
  {
    id: 'pack_blue_starter',
    name: 'Blue Family Token Pack',
    description: 'Convert Gold into Blue Coins for Family Elixirs, Banners & Guild Boosts.',
    emoji: '💠',
    accent: '#06b6d4',
    costCurrency: 'coins',
    costAmount: 500,
    rewardCurrency: 'blueCoins',
    rewardAmount: 100,
    badgeText: '+100 Blue Coins',
  },
  {
    id: 'pack_orange_arcade',
    name: 'Orange Rainaksh Token Pack',
    description: 'Convert Gold into Orange Tokens for Arcade & Party Room events.',
    emoji: '🟠',
    accent: '#f97316',
    costCurrency: 'coins',
    costAmount: 600,
    rewardCurrency: 'orangeCoins',
    rewardAmount: 150,
    badgeText: '+150 Orange Tokens',
  },
  {
    id: 'pack_shard_crate',
    name: 'Rare Cosmetic Shards Pack',
    description: 'Exchange Gold for Rare Shards to unlock Unicorn/Foxie/Custom 3D Frames.',
    emoji: '🧩',
    accent: '#a855f7',
    costCurrency: 'coins',
    costAmount: 1000,
    rewardCurrency: 'cosmeticShards',
    rewardAmount: 8,
    badgeText: '+8 Rare Shards',
  },
  {
    id: 'pack_diamond_swap',
    name: 'Diamond Vault Conversion',
    description: 'Exchange Diamonds into Gold Coins with a 20% bonus for Gifts & Rings.',
    emoji: '💎',
    accent: '#3b82f6',
    costCurrency: 'diamonds',
    costAmount: 50,
    rewardCurrency: 'coins',
    rewardAmount: 1200,
    badgeText: '+1,200 Gold Coins',
  },
  {
    id: 'pack_gold_mega',
    name: 'Royal Diamond Token Swap',
    description: 'Swap 200 Diamonds for 5,200 Gold Coins to buy Rings & Luxury Gifts.',
    emoji: '🪙',
    accent: '#eab308',
    costCurrency: 'diamonds',
    costAmount: 200,
    rewardCurrency: 'coins',
    rewardAmount: 5200,
    badgeText: '+5,200 Gold Coins',
  },
  {
    id: 'pack_orange_to_gold',
    name: 'Orange Token Cash-In',
    description: 'Convert 100 Orange Tokens into 800 Gold Coins anytime.',
    emoji: '🔄',
    accent: '#22c55e',
    costCurrency: 'orangeCoins',
    costAmount: 100,
    rewardCurrency: 'coins',
    rewardAmount: 800,
    badgeText: '+800 Gold Coins',
  },
];

// =======================================================
// 7-PHOTO HOME SLIDER POPUP, SUPPORT & PASSWORD AUTH TYPES
// =======================================================
export interface HomePromoSlide {
  id: string;
  slot: number; // 1 to 7
  title: string;
  linkUrl: string;
  imageDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface SupportInquiry {
  id: string;
  uid: string;
  name: string;
  email: string;
  telegramOrPhone: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
}

export interface AuthLookupRecord {
  key: string;
  kind: 'code' | 'username' | 'phone' | 'email';
  uid: string;
  authEmail: string;
  playerCode: string;
  username: string;
  securityQuestion: string;
  secAnswerHash: string;
  secAnswerSalt: string;
  passwordHash?: string;
  passwordSalt?: string;
  updatedAt?: unknown;
}

export interface IncompleteRegistrationDraft {
  uid: string;
  authEmail: string;
  playerCode: string;
  username: string;
  fullName: string;
  phone: string;
  email: string;
  gender: GenderType;
  cityState: string;
  planId: RgsPlanId;
  sponsorInput: string;
  upiAddress: string;
  paymentRef: string;
  securityQuestion: string;
  secAnswerHash: string;
  secAnswerSalt: string;
  passwordHash?: string;
  passwordSalt?: string;
  savedAt: number;
}

// =======================================================
// STEAM-STYLE MULTI-DEVICE CROSS-DEVICE SESSION & CLOUD SAVE
// =======================================================
export interface DeviceSessionRecord {
  deviceId: string;
  uid: string;
  deviceLabel: string;
  platform: 'mobile' | 'tablet' | 'desktop';
  activeTab: string;
  activeRoomId: string;
  activeMatchId: string;
  cloudSaveRev: number;
  darkMode: boolean;
  wallpaperPreset: string;
  status: 'online' | 'revoked';
  lastActiveAt?: unknown;
  createdAt?: unknown;
}

// =======================================================
// ENEMY / RIVAL SYSTEM & HEAD-TO-HEAD DUELS
// =======================================================
export type RivalryReasonTag = 'MATCH_RIVAL' | 'TRASH_TALK' | 'BETRAYAL' | 'NEMESIS';

export interface RivalryRecord {
  id: string;
  challengerUid: string;
  challengerName: string;
  challengerCode: string;
  targetUid: string;
  targetName: string;
  targetCode: string;
  participants: string[];
  reasonTag: RivalryReasonTag;
  note: string;
  tauntText: string;
  status: 'active' | 'truce';
  blockedByUids: string[];
  winsMap: Record<string, number>;
  duelGameType: PartyGameType;
  duelMatchId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// =======================================================
// 3D VOICE ROOM WEBRTC AUDIO SIGNALING
// =======================================================
export interface RtcSignalMessage {
  id: string;
  fromUid: string;
  toUid: string;
  kind: 'offer' | 'answer' | 'ice' | 'leave';
  payload: string;
  createdAt?: unknown;
}

// =======================================================
// DEDICATED GOOGLE SHEET REGISTRATION RECORD VIEW
// =======================================================
export interface RegistrationSheetRow {
  rowNumber: number; // 1-based sheet row (row 2+ are data rows)
  uid: string;
  playerCode: string;
  username: string;
  displayName: string;
  fullName: string;
  roomId: string;
  phone: string;
  email: string;
  accountType: string;
  selectedPlanId: string;
  requestedPlanId: string;
  approvalStatus: string;
  adminNote: string;
  sponsorId: string;
  upiAddress: string;
  paymentRef: string;
  cityState: string;
  coins: string;
  isBanned: string;
  registeredAt: string;
}

