import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  increment,
  deleteDoc,
  deleteField,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient';
import {
  AvatarConfig,
  computeLevelFromExp,
  DEFAULT_AVATAR_CONFIG,
  DEFAULT_NOTIFICATION_PREFS,
  GenderType,
  GiftItem,
  GUILD_ID_REGEX,
  NotificationPrefs,
  PLAYER_CODE_REGEX,
  PlayerPrivateInfo,
  PlayerProfile,
  RelationshipTagType,
  RGS_ADMIN_AUTH_EMAIL,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  RgsSystemConfig,
  ROOM_ID_REGEX,
  RoomTopicType,
  PartyGameType,
  StoreItem,
  USERNAME_REGEX,
  WEEKLY_REWARDS,
  WeeklyRewardDay,
  sanitizeSocialLinkInput,
} from '../types/ioisplay';
import { encryptProfileSnapshot, saveOfflineProfileCache } from '../utils/cryptoSync';
import { recordDailyActivity } from '../utils/dailyActivityTracker';
import {
  calibrateWithFirestoreTimestamp,
  ensureLiveTimeSyncedForClaim,
  getLiveIstDateKey,
} from '../services/liveTimeService';

function sanitizeBaseUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
  if (cleaned.length >= 3) return cleaned.toLowerCase();
  return 'player';
}

function isNonNegativeInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0;
}

function isFirestoreTimestampLike(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  if (val instanceof Timestamp) return true;
  const obj = val as { toDate?: unknown; toMillis?: unknown };
  return typeof obj.toDate === 'function' && typeof obj.toMillis === 'function';
}

const ALLOWED_PLAYER_KEYS = new Set<string>([
  'uid', 'playerCode', 'username', 'usernameLower', 'roomId', 'sponsorId',
  'displayName', 'bio', 'gender', 'coins', 'blueCoins', 'orangeCoins', 'diamonds', 'cosmeticShards', 'exp', 'level',
  'charm', 'activeness', 'streakDays', 'lastCheckInDate', 'weeklyPopupClaimedOnce', 'claimedWeeklyDays',
  'completedTasks', 'ownedFrames', 'activeFrame', 'ownedSkins', 'avatarConfig',
  'guildId', 'guildName', 'relationshipPartnerUid', 'relationshipPartnerName',
  'relationshipTag', 'relationshipPoints', 'isMuted', 'isBanned', 'role',
  'inviteCount', 'gamesPlayed', 'gamesWon', 'totalCoinsGifted', 'giftsSentCount',
  'interests', 'preferredLanguage', 'lastPlayedGame', 'featuredBadge',
  'country', 'activeTitle', 'activeChatBubble', 'activeProfileEffect', 'activeMount',
  'activeWallDecor', 'activeGiftBadge', 'activeRoomBackground', 'bffSlotsUnlocked', 'giftStarsTotal',
  'giftsReceivedCount', 'ownedShopItems', 'claimedStarMilestones',
  'socialLinks', 'typingBestWpm', 'typingAvgAccuracy', 'typingLessonsCompleted',
  'typingRacesWon', 'typingBossHighScore', 'giveawayTickets', 'activeProfileTheme', 'activeChatBadge',
  'accountType', 'selectedPlanId', 'requestedPlanId', 'approvalStatus', 'registrationCompleted', 'adminNote',
  'watchedRoomIds', 'securityQuestion',
  'preferredTheme', 'wallpaperPreset', 'lastActiveTab', 'lastActiveRoomId', 'lastCloudSyncMs',
  'createdAt', 'updatedAt',
]);

const WEEKLY_POPUP_STORAGE_PREFIX = 'rgs_weekly_popup_claimed_';

export function markWeeklyPopupClaimedLocal(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${WEEKLY_POPUP_STORAGE_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage quota restrictions
  }
}

export function hasClaimedWeeklyPopupOnce(player?: Partial<PlayerProfile> | null): boolean {
  if (!player?.uid) return false;
  if (player.weeklyPopupClaimedOnce) return true;
  if (typeof player.lastCheckInDate === 'string' && player.lastCheckInDate.trim().length > 0) {
    return true;
  }
  if (Array.isArray(player.claimedWeeklyDays) && player.claimedWeeklyDays.length > 0) {
    return true;
  }
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(`${WEEKLY_POPUP_STORAGE_PREFIX}${player.uid}`) === '1') {
        return true;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return false;
}

const VALID_GAMES = new Set<string>([
  'NONE', 'DRAW_GUESS', 'LUDO', 'WHO_SPY', 'SPATIAL_3D',
  'TRICKSTER_CAFE', 'HIDE_SEEK', 'SPACE_WEREWOLF', 'OH_MY_CARD',
  'BINGO', 'MIC_GRAB', 'TYPING_ARENA', 'WORD_CHAIN',
]);

export function buildCoreRepairPatch(
  raw: Partial<PlayerProfile> & Record<string, unknown>,
  user?: User,
  expectedUid?: string,
  isAdminActor = false
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  // Strip any unknown legacy keys so data.keys().hasOnly(...) always passes
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_PLAYER_KEYS.has(key)) {
      patch[key] = deleteField();
    }
  }

  const targetUid = expectedUid || user?.uid || (typeof raw.uid === 'string' ? raw.uid : '');
  if (
    (!('uid' in raw) || typeof raw.uid !== 'string' || !raw.uid) &&
    targetUid
  ) {
    patch.uid = targetUid;
  } else if (isAdminActor && targetUid && raw.uid !== targetUid) {
    patch.uid = targetUid;
  }

  if (typeof raw.playerCode !== 'string' || !PLAYER_CODE_REGEX.test(raw.playerCode)) {
    const cleanedCode = String(raw.playerCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    patch.playerCode = cleanedCode.length >= 4 ? cleanedCode : `PLAYERRK${Math.floor(10 + Math.random() * 89)}`;
  }

  let safeUsername = typeof raw.username === 'string' ? raw.username : '';
  if (!USERNAME_REGEX.test(safeUsername)) {
    const cleaned = safeUsername.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
    safeUsername = cleaned.length >= 3 ? cleaned : `player${Math.floor(100 + Math.random() * 899)}`;
    patch.username = safeUsername;
  }
  const expectedLower = safeUsername.toLowerCase();
  if (typeof raw.usernameLower !== 'string' || !/^[a-z0-9]{3,16}$/.test(raw.usernameLower) || raw.usernameLower !== expectedLower) {
    patch.usernameLower = expectedLower;
  }

  if (typeof raw.roomId !== 'string' || !ROOM_ID_REGEX.test(raw.roomId)) {
    const digits = String(raw.roomId || '').replace(/\D/g, '').slice(0, 8);
    patch.roomId = digits.length >= 5 ? digits : String(Math.floor(200000 + Math.random() * 700000));
  }

  if (typeof raw.sponsorId !== 'string' || raw.sponsorId.length > 16 || !/^[A-Z0-9]*$/.test(raw.sponsorId)) {
    patch.sponsorId = String(raw.sponsorId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  }

  if (typeof raw.displayName !== 'string' || raw.displayName.trim().length === 0 || raw.displayName.length > 40) {
    patch.displayName = (user?.displayName || safeUsername || 'Party Player').trim().slice(0, 40) || 'Party Player';
  }
  if (raw.bio === undefined || typeof raw.bio !== 'string') {
    patch.bio = 'Ready to party, play & climb the RAINAKSH GAMING SYSTEM (RGS) ranks!';
  } else if (raw.bio.length > 200) {
    patch.bio = raw.bio.slice(0, 200);
  }
  if (raw.gender !== 'male' && raw.gender !== 'female' && raw.gender !== 'other') {
    patch.gender = 'other';
  }

  if (!isNonNegativeInt(raw.coins)) patch.coins = Math.max(0, Math.round(Number(raw.coins) || 0));
  if (!isNonNegativeInt(raw.diamonds)) patch.diamonds = Math.max(0, Math.round(Number(raw.diamonds) || 0));
  const safeExp = isNonNegativeInt(raw.exp) ? raw.exp : Math.max(0, Math.round(Number(raw.exp) || 0));
  if (!isNonNegativeInt(raw.exp)) patch.exp = safeExp;
  if (typeof raw.level !== 'number' || !Number.isInteger(raw.level) || raw.level < 1) {
    patch.level = Math.max(1, computeLevelFromExp(safeExp));
  }
  if (!isNonNegativeInt(raw.charm)) patch.charm = Math.max(0, Math.round(Number(raw.charm) || 0));
  if (!isNonNegativeInt(raw.activeness)) patch.activeness = Math.max(0, Math.round(Number(raw.activeness) || 0));
  if (typeof raw.streakDays !== 'number' || !Number.isInteger(raw.streakDays) || raw.streakDays < 0 || raw.streakDays > 7) {
    patch.streakDays = Math.min(7, Math.max(0, Math.round(Number(raw.streakDays) || 0)));
  }
  if (typeof raw.lastCheckInDate !== 'string' || raw.lastCheckInDate.length > 20) {
    patch.lastCheckInDate = typeof raw.lastCheckInDate === 'string' ? raw.lastCheckInDate.slice(0, 20) : '';
  }
  if (!Array.isArray(raw.claimedWeeklyDays) || raw.claimedWeeklyDays.length > 7 || raw.claimedWeeklyDays.some((d) => typeof d !== 'string')) {
    patch.claimedWeeklyDays = Array.isArray(raw.claimedWeeklyDays)
      ? raw.claimedWeeklyDays.map((d) => String(d)).slice(0, 7)
      : [];
  }
  if (!Array.isArray(raw.completedTasks) || raw.completedTasks.length > 60 || raw.completedTasks.some((t) => typeof t !== 'string')) {
    patch.completedTasks = Array.isArray(raw.completedTasks)
      ? raw.completedTasks.map((t) => String(t)).slice(0, 60)
      : [];
  }
  if (!Array.isArray(raw.ownedFrames) || raw.ownedFrames.length === 0 || raw.ownedFrames.length > 40 || raw.ownedFrames.some((f) => typeof f !== 'string')) {
    patch.ownedFrames =
      Array.isArray(raw.ownedFrames) && raw.ownedFrames.length > 0
        ? raw.ownedFrames.map((f) => String(f)).slice(0, 40)
        : ['frame_bronze'];
  }
  if (typeof raw.activeFrame !== 'string' || raw.activeFrame.length > 32) {
    patch.activeFrame = typeof raw.activeFrame === 'string' ? raw.activeFrame.slice(0, 32) : 'frame_bronze';
  }
  if (!Array.isArray(raw.ownedSkins) || raw.ownedSkins.length === 0 || raw.ownedSkins.length > 40 || raw.ownedSkins.some((s) => typeof s !== 'string')) {
    patch.ownedSkins =
      Array.isArray(raw.ownedSkins) && raw.ownedSkins.length > 0
        ? raw.ownedSkins.map((s) => String(s)).slice(0, 40)
        : ['skin_default'];
  }
  if (!raw.avatarConfig || typeof raw.avatarConfig !== 'object' || Array.isArray(raw.avatarConfig)) {
    patch.avatarConfig = DEFAULT_AVATAR_CONFIG;
  }
  if (typeof raw.guildId !== 'string' || raw.guildId.length > 32) {
    patch.guildId = typeof raw.guildId === 'string' ? raw.guildId.slice(0, 32) : '';
  }
  if (typeof raw.guildName !== 'string' || raw.guildName.length > 40) {
    patch.guildName = typeof raw.guildName === 'string' ? raw.guildName.slice(0, 40) : '';
  }
  if (typeof raw.relationshipPartnerUid !== 'string' || raw.relationshipPartnerUid.length > 128) {
    patch.relationshipPartnerUid = typeof raw.relationshipPartnerUid === 'string' ? raw.relationshipPartnerUid.slice(0, 128) : '';
  }
  if (typeof raw.relationshipPartnerName !== 'string' || raw.relationshipPartnerName.length > 40) {
    patch.relationshipPartnerName = typeof raw.relationshipPartnerName === 'string' ? raw.relationshipPartnerName.slice(0, 40) : '';
  }
  if (!['NONE', 'CP', 'BESTIE', 'BRO', 'SIS', 'MENTOR', 'RIVAL'].includes(String(raw.relationshipTag))) {
    patch.relationshipTag = 'NONE';
  }
  if (!isNonNegativeInt(raw.relationshipPoints)) {
    patch.relationshipPoints = Math.max(0, Math.round(Number(raw.relationshipPoints) || 0));
  }
  if (isAdminActor) {
    if (typeof raw.isMuted !== 'boolean') patch.isMuted = false;
    if (typeof raw.isBanned !== 'boolean') patch.isBanned = false;
    if (raw.role !== 'user' && raw.role !== 'admin') patch.role = 'user';
  }
  if (!isNonNegativeInt(raw.inviteCount)) patch.inviteCount = Math.max(0, Math.round(Number(raw.inviteCount) || 0));
  if (!isNonNegativeInt(raw.gamesPlayed)) patch.gamesPlayed = Math.max(0, Math.round(Number(raw.gamesPlayed) || 0));
  if (!isNonNegativeInt(raw.gamesWon)) patch.gamesWon = Math.max(0, Math.round(Number(raw.gamesWon) || 0));

  // Extras integer fields
  const extraIntKeys = [
    'blueCoins', 'orangeCoins', 'cosmeticShards', 'totalCoinsGifted', 'giftsSentCount',
    'giftStarsTotal', 'giftsReceivedCount', 'typingLessonsCompleted', 'typingRacesWon',
    'typingBossHighScore', 'giveawayTickets',
  ] as const;
  for (const k of extraIntKeys) {
    if (k in raw && !isNonNegativeInt(raw[k])) {
      patch[k] = Math.max(0, Math.round(Number(raw[k]) || 0));
    }
  }
  if ('bffSlotsUnlocked' in raw && (typeof raw.bffSlotsUnlocked !== 'number' || !Number.isInteger(raw.bffSlotsUnlocked) || raw.bffSlotsUnlocked < 1 || raw.bffSlotsUnlocked > 8)) {
    patch.bffSlotsUnlocked = Math.min(8, Math.max(1, Math.round(Number(raw.bffSlotsUnlocked) || 1)));
  }
  if ('typingBestWpm' in raw && (typeof raw.typingBestWpm !== 'number' || !Number.isInteger(raw.typingBestWpm) || raw.typingBestWpm < 0 || raw.typingBestWpm > 400)) {
    patch.typingBestWpm = Math.min(400, Math.max(0, Math.round(Number(raw.typingBestWpm) || 0)));
  }
  if ('typingAvgAccuracy' in raw && (typeof raw.typingAvgAccuracy !== 'number' || !Number.isInteger(raw.typingAvgAccuracy) || raw.typingAvgAccuracy < 0 || raw.typingAvgAccuracy > 100)) {
    patch.typingAvgAccuracy = Math.min(100, Math.max(0, Math.round(Number(raw.typingAvgAccuracy) || 0)));
  }

  // Extras bounded string fields (adminNote handled separately per role)
  const extraStringBounds: [string, number][] = [
    ['preferredLanguage', 24],
    ['featuredBadge', 32],
    ['country', 40],
    ['activeTitle', 40],
    ['activeChatBubble', 40],
    ['activeProfileEffect', 40],
    ['activeMount', 40],
    ['activeWallDecor', 40],
    ['activeGiftBadge', 40],
    ['activeRoomBackground', 40],
    ['activeProfileTheme', 40],
    ['activeChatBadge', 40],
    ['selectedPlanId', 24],
    ['requestedPlanId', 24],
    ['securityQuestion', 120],
  ];
  for (const [k, maxLen] of extraStringBounds) {
    if (k in raw) {
      const val = raw[k];
      if (typeof val !== 'string' || val.length > maxLen) {
        patch[k] = (typeof val === 'string' ? val : '').slice(0, maxLen);
      }
    }
  }
  if ('adminNote' in raw) {
    const noteVal = raw.adminNote;
    if (typeof noteVal !== 'string' || noteVal.length > 200) {
      patch.adminNote = isAdminActor
        ? (typeof noteVal === 'string' ? noteVal : '').slice(0, 200)
        : deleteField();
    }
  }

  if ('lastPlayedGame' in raw && !VALID_GAMES.has(String(raw.lastPlayedGame))) {
    patch.lastPlayedGame = 'NONE';
  }
  if ('accountType' in raw && raw.accountType !== 'free_gaming' && raw.accountType !== 'earning_plan') {
    patch.accountType = 'free_gaming';
  }
  if ('approvalStatus' in raw && raw.approvalStatus !== 'active' && raw.approvalStatus !== 'pending' && raw.approvalStatus !== 'rejected') {
    patch.approvalStatus = 'active';
  }
  if ('registrationCompleted' in raw && typeof raw.registrationCompleted !== 'boolean') {
    patch.registrationCompleted = Boolean(raw.registrationCompleted);
  }
  if ('weeklyPopupClaimedOnce' in raw && typeof raw.weeklyPopupClaimedOnce !== 'boolean') {
    patch.weeklyPopupClaimedOnce = Boolean(raw.weeklyPopupClaimedOnce);
  }
  if (
    'interests' in raw &&
    (!Array.isArray(raw.interests) ||
      raw.interests.length > 12 ||
      raw.interests.some((x) => typeof x !== 'string'))
  ) {
    patch.interests = Array.isArray(raw.interests) ? raw.interests.map(String).slice(0, 12) : [];
  }
  if (
    'ownedShopItems' in raw &&
    (!Array.isArray(raw.ownedShopItems) ||
      raw.ownedShopItems.length > 120 ||
      raw.ownedShopItems.some((x) => typeof x !== 'string'))
  ) {
    patch.ownedShopItems = Array.isArray(raw.ownedShopItems)
      ? raw.ownedShopItems.map(String).slice(0, 120)
      : [];
  }
  if (
    'claimedStarMilestones' in raw &&
    (!Array.isArray(raw.claimedStarMilestones) ||
      raw.claimedStarMilestones.length > 10 ||
      raw.claimedStarMilestones.some((x) => typeof x !== 'string'))
  ) {
    patch.claimedStarMilestones = Array.isArray(raw.claimedStarMilestones)
      ? raw.claimedStarMilestones.map(String).slice(0, 10)
      : [];
  }
  if (
    'watchedRoomIds' in raw &&
    (!Array.isArray(raw.watchedRoomIds) ||
      raw.watchedRoomIds.length > 30 ||
      raw.watchedRoomIds.some((x) => typeof x !== 'string'))
  ) {
    patch.watchedRoomIds = Array.isArray(raw.watchedRoomIds)
      ? raw.watchedRoomIds.map(String).slice(0, 30)
      : [];
  }
  if ('socialLinks' in raw) {
    const sl = raw.socialLinks;
    if (!sl || typeof sl !== 'object' || Array.isArray(sl) || Object.keys(sl).length > 16) {
      if (sl && typeof sl === 'object' && !Array.isArray(sl)) {
        patch.socialLinks = Object.fromEntries(Object.entries(sl).slice(0, 16));
      } else {
        patch.socialLinks = {};
      }
    }
  }

  if (!isFirestoreTimestampLike(raw.createdAt)) {
    patch.createdAt = serverTimestamp();
  }

  return patch;
}

const INT_NON_NEG_FIELDS = new Set<string>([
  'coins', 'blueCoins', 'orangeCoins', 'diamonds', 'cosmeticShards', 'exp',
  'charm', 'activeness', 'relationshipPoints', 'inviteCount', 'gamesPlayed',
  'gamesWon', 'totalCoinsGifted', 'giftsSentCount', 'giftStarsTotal',
  'giftsReceivedCount', 'typingLessonsCompleted', 'typingRacesWon',
  'typingBossHighScore', 'giveawayTickets',
]);

const BOUNDED_STRING_ARRAYS: Record<string, number> = {
  claimedWeeklyDays: 7,
  completedTasks: 60,
  ownedFrames: 40,
  ownedSkins: 40,
  ownedShopItems: 120,
  claimedStarMilestones: 10,
  interests: 12,
  watchedRoomIds: 30,
};

const UPDATE_STRING_MAX_LENS: Record<string, number> = {
  displayName: 40,
  bio: 200,
  lastCheckInDate: 20,
  activeFrame: 32,
  guildId: 32,
  guildName: 40,
  relationshipPartnerUid: 128,
  relationshipPartnerName: 40,
  preferredLanguage: 24,
  featuredBadge: 32,
  country: 40,
  activeTitle: 40,
  activeChatBubble: 40,
  activeProfileEffect: 40,
  activeMount: 40,
  activeWallDecor: 40,
  activeGiftBadge: 40,
  activeRoomBackground: 40,
  activeProfileTheme: 40,
  activeChatBadge: 40,
  selectedPlanId: 24,
  requestedPlanId: 24,
  adminNote: 200,
  securityQuestion: 120,
};

function sanitizePlayerUpdates(updates: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (v === undefined) continue;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) continue;
      if (INT_NON_NEG_FIELDS.has(k)) {
        clean[k] = Math.max(0, Math.round(v));
        continue;
      }
      if (k === 'level') {
        clean[k] = Math.max(1, Math.round(v));
        continue;
      }
      if (k === 'streakDays') {
        clean[k] = Math.min(7, Math.max(0, Math.round(v)));
        continue;
      }
      if (k === 'bffSlotsUnlocked') {
        clean[k] = Math.min(8, Math.max(1, Math.round(v)));
        continue;
      }
      if (k === 'typingBestWpm') {
        clean[k] = Math.min(400, Math.max(0, Math.round(v)));
        continue;
      }
      if (k === 'typingAvgAccuracy') {
        clean[k] = Math.min(100, Math.max(0, Math.round(v)));
        continue;
      }
    }
    if (typeof v === 'string' && k in UPDATE_STRING_MAX_LENS) {
      const trimmed = v.slice(0, UPDATE_STRING_MAX_LENS[k]);
      clean[k] = k === 'displayName' && !trimmed.trim() ? 'Party Player' : trimmed;
      continue;
    }
    if (k in BOUNDED_STRING_ARRAYS && Array.isArray(v)) {
      const maxLen = BOUNDED_STRING_ARRAYS[k];
      const nextArr = Array.from(new Set(v.map((item) => String(item)))).slice(0, maxLen);
      if ((k === 'ownedFrames' || k === 'ownedSkins') && nextArr.length === 0) {
        clean[k] = [k === 'ownedFrames' ? 'frame_bronze' : 'skin_default'];
      } else {
        clean[k] = nextArr;
      }
      continue;
    }
    clean[k] = v;
  }
  return clean;
}

export async function safeUpdatePlayerDoc(
  uid: string,
  updates: Record<string, unknown>,
  isAdminActor = false
): Promise<void> {
  const playerRef = doc(db, 'players', uid);
  const path = `players/${uid}`;
  const cleanUpdates = sanitizePlayerUpdates(updates);
  try {
    await updateDoc(playerRef, {
      ...cleanUpdates,
      updatedAt: serverTimestamp(),
    });
  } catch (firstErr) {
    const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    if (!msg.toLowerCase().includes('permission') && !msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(firstErr, OperationType.UPDATE, path);
    }
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(playerRef);
        if (!snap.exists()) throw firstErr;
        const fresh = snap.data() as Partial<PlayerProfile> & Record<string, unknown>;
        const repairPatch = buildCoreRepairPatch(fresh, undefined, uid, isAdminActor);
        tx.update(playerRef, {
          ...repairPatch,
          ...cleanUpdates,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (retryErr) {
      handleFirestoreError(retryErr, OperationType.UPDATE, path);
    }
  }
}

export async function resolveInviteCodeToSponsor(refCode: string): Promise<{ sponsorCode: string; sponsorUid: string } | null> {
  const clean = refCode.trim().replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  if (!clean || clean.length < 3) return null;
  const path = `unique_handles/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'unique_handles', clean));
    if (!snap.exists()) return null;
    const ownerUid = snap.data().ownerUid as string;
    const ownerSnap = await getDoc(doc(db, 'players', ownerUid));
    if (!ownerSnap.exists()) return null;
    const ownerData = ownerSnap.data() as PlayerProfile;
    return { sponsorCode: ownerData.playerCode, sponsorUid: ownerUid };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensurePlayerProvisioned(
  user: User,
  pendingRefCode?: string
): Promise<PlayerProfile> {
  const playerRef = doc(db, 'players', user.uid);
  const lowerAuthEmail = (user.email || '').trim().toLowerCase();
  const isAuthorizedAdminAccount =
    lowerAuthEmail === RGS_ADMIN_AUTH_EMAIL || lowerAuthEmail === 'santosh09patidar@gmail.com';

  try {
    let existingSnap;
    try {
      existingSnap = await getDoc(playerRef);
    } catch {
      existingSnap = await getDocFromServer(playerRef);
    }
    if (existingSnap.exists()) {
      const raw = existingSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
      calibrateWithFirestoreTimestamp(raw.updatedAt);
      const backfill = buildCoreRepairPatch(raw, user, user.uid, isAuthorizedAdminAccount);

      let profile = { ...raw } as PlayerProfile;
      if (Object.keys(backfill).length > 0) {
        try {
          await updateDoc(playerRef, {
            ...backfill,
            updatedAt: serverTimestamp(),
          });
          const merged = { ...raw } as Record<string, unknown>;
          for (const [k, v] of Object.entries(backfill)) {
            if (!ALLOWED_PLAYER_KEYS.has(k)) {
              delete merged[k];
            } else {
              merged[k] = v;
            }
          }
          profile = merged as unknown as PlayerProfile;
        } catch {
          try {
            const repairedMerged = await runTransaction(db, async (tx) => {
              const snap = await tx.get(playerRef);
              if (!snap.exists()) return null;
              const fresh = snap.data() as Partial<PlayerProfile> & Record<string, unknown>;
              const txPatch = buildCoreRepairPatch(fresh, user, user.uid, isAuthorizedAdminAccount);
              if (Object.keys(txPatch).length > 0) {
                tx.update(playerRef, {
                  ...txPatch,
                  updatedAt: serverTimestamp(),
                });
              }
              const merged = { ...fresh } as Record<string, unknown>;
              for (const [k, v] of Object.entries(txPatch)) {
                if (!ALLOWED_PLAYER_KEYS.has(k)) {
                  delete merged[k];
                } else {
                  merged[k] = v;
                }
              }
              return merged as unknown as PlayerProfile;
            });
            if (repairedMerged) {
              profile = repairedMerged;
            }
          } catch {
            // Non-blocking fallback if offline
          }
        }
      }

      // If authorized Super Admin email signs in, ensure admin role & completed status
      if (
        isAuthorizedAdminAccount &&
        (profile.role !== 'admin' || !profile.registrationCompleted)
      ) {
        try {
          const nextName =
            lowerAuthEmail === RGS_ADMIN_AUTH_EMAIL ? 'RGS Super Admin' : profile.displayName;
          await updateDoc(playerRef, {
            role: 'admin',
            registrationCompleted: true,
            displayName: nextName,
            updatedAt: serverTimestamp(),
          });
          profile = {
            ...profile,
            role: 'admin',
            registrationCompleted: true,
            displayName: nextName,
          };
        } catch {
          // Non-blocking role sync
        }
      }

      saveOfflineProfileCache(user.uid, profile);
      // Ensure private sync doc has all required fields and personal room exists in background
      void (async () => {
        try {
          const privRef = doc(db, 'users_private', user.uid);
          const privSnap = await getDoc(privRef);
          if (!privSnap.exists()) {
            await setDoc(privRef, {
              uid: user.uid,
              email: (user.email || '').slice(0, 120),
              notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
              encryptedSyncBlob: '',
              updatedAt: serverTimestamp(),
            });
          } else {
            const pd = privSnap.data() as Record<string, unknown>;
            if (
              typeof pd.email !== 'string' ||
              !pd.notificationPrefs ||
              typeof pd.encryptedSyncBlob !== 'string'
            ) {
              await setDoc(privRef, {
                uid: user.uid,
                email: typeof pd.email === 'string' ? pd.email.slice(0, 120) : (user.email || '').slice(0, 120),
                notificationPrefs:
                  pd.notificationPrefs && typeof pd.notificationPrefs === 'object'
                    ? pd.notificationPrefs
                    : DEFAULT_NOTIFICATION_PREFS,
                encryptedSyncBlob:
                  typeof pd.encryptedSyncBlob === 'string' ? pd.encryptedSyncBlob.slice(0, 7900) : '',
                updatedAt: serverTimestamp(),
              }, { merge: true });
            }
          }
        } catch {
          // Non-blocking private sync repair
        }
        try {
          await ensurePersonalRoomExists(profile);
        } catch {
          // Non-blocking room initialization
        }
      })();
      return profile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `players/${user.uid}`);
  }

  let resolvedSponsor: { sponsorCode: string; sponsorUid: string } | null = null;
  if (pendingRefCode && !isAuthorizedAdminAccount) {
    try {
      resolvedSponsor = await resolveInviteCodeToSponsor(pendingRefCode);
    } catch {
      resolvedSponsor = null;
    }
  }

  const counterRef = doc(db, 'system_counters', 'player_seq');
  const displayName =
    lowerAuthEmail === RGS_ADMIN_AUTH_EMAIL
      ? 'RGS Super Admin'
      : (user.displayName || '').trim().slice(0, 40) || 'Party Player';
  const baseSlug = sanitizeBaseUsername(
    lowerAuthEmail === RGS_ADMIN_AUTH_EMAIL
      ? 'rgsadmin'
      : user.displayName || user.email?.split('@')[0] || 'player'
  );
  const uidAlpha = user.uid.replace(/[^a-zA-Z0-9]/g, '');
  const uidDigits = Array.from(user.uid).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 890000, 100000);
  let activeWritePath = `players/${user.uid}`;

  try {
    const createdProfile = await runTransaction(db, async (tx) => {
      const privRef = doc(db, 'users_private', user.uid);
      const [txPlayerSnap, txPrivSnap, counterSnap] = await Promise.all([
        tx.get(playerRef),
        tx.get(privRef),
        isAuthorizedAdminAccount ? Promise.resolve(null) : tx.get(counterRef),
      ]);

      // Race protection: if another auth event already created players/{uid}, return it cleanly
      if (txPlayerSnap.exists()) {
        const existingData = txPlayerSnap.data() as PlayerProfile;
        if (isAuthorizedAdminAccount && (existingData.role !== 'admin' || !existingData.registrationCompleted)) {
          activeWritePath = `players/${user.uid}`;
          tx.update(playerRef, {
            role: 'admin',
            registrationCompleted: true,
            updatedAt: serverTimestamp(),
          });
          return { ...existingData, role: 'admin', registrationCompleted: true } as PlayerProfile;
        }
        return existingData;
      }

      const rawSeq = counterSnap && counterSnap.exists() ? counterSnap.data().nextSeq : 0;
      const counterHasValidSeq =
        Boolean(counterSnap && counterSnap.exists()) &&
        typeof rawSeq === 'number' &&
        Number.isInteger(rawSeq) &&
        rawSeq >= 1;
      const nextSeq = counterSnap && counterSnap.exists()
        ? counterHasValidSeq
          ? rawSeq + 1
          : Math.max(100, Math.floor(Date.now() % 90000))
        : isAuthorizedAdminAccount
          ? 900001
          : 1;

      const seqPadded = nextSeq < 10 ? `0${nextSeq}` : `${nextSeq}`;

      // Pre-compute candidate room IDs, usernames, and playerCodes, then check all in ONE parallel batch!
      const baseRoomNum = isAuthorizedAdminAccount
        ? 999001
        : 100100 + (nextSeq % 50000) * 17 + (uidDigits % 97);
      const roomCandidates = Array.from(
        new Set([
          String(baseRoomNum).slice(0, 8),
          String(baseRoomNum + 13).slice(0, 8),
          String(baseRoomNum + 37).slice(0, 8),
          String(100000 + uidDigits).slice(0, 8),
          String(200000 + (Date.now() % 700000)).slice(0, 8),
        ].filter((r) => ROOM_ID_REGEX.test(r)))
      );

      const userCandidates = Array.from(
        new Set([
          isAuthorizedAdminAccount ? 'rgsadmin' : `${baseSlug.slice(0, 10)}${seqPadded}`.slice(0, 16),
          isAuthorizedAdminAccount ? 'rgsadmin01' : `${baseSlug.slice(0, 8)}${seqPadded}1`.slice(0, 16),
          `${baseSlug.slice(0, 8)}${uidAlpha.slice(0, 4).toLowerCase()}`.slice(0, 16),
          `u${uidAlpha.slice(0, 10)}${Math.floor(10 + Math.random() * 89)}`.slice(0, 16),
        ].filter((u) => USERNAME_REGEX.test(u)))
      );

      const codeCandidates = Array.from(
        new Set([
          ...(isAuthorizedAdminAccount ? ['RGSADMIN', `RKADMIN${uidAlpha.slice(0, 4).toUpperCase()}`.slice(0, 16)] : []),
          `PLAYERRK${seqPadded}`.slice(0, 16),
          `RK${uidAlpha.slice(0, 8).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`.slice(0, 16),
          `RGS${uidAlpha.slice(0, 10).toUpperCase()}`.slice(0, 16),
        ].filter((c) => PLAYER_CODE_REGEX.test(c)))
      );

      const allKeysToProbe = Array.from(
        new Set([
          ...roomCandidates,
          ...userCandidates.map((u) => u.toLowerCase()),
          ...codeCandidates.map((c) => c.toLowerCase()),
        ])
      );
      const probedSnaps = await Promise.all(
        allKeysToProbe.map((k) => tx.get(doc(db, 'unique_handles', k)))
      );
      const handleExistsMap = new Map<string, boolean>();
      allKeysToProbe.forEach((k, idx) => {
        handleExistsMap.set(k, probedSnaps[idx].exists());
      });

      let roomId = roomCandidates[0] || String(100000 + uidDigits).slice(0, 8);
      let roomClaimedFree = false;
      for (const cand of roomCandidates) {
        if (!handleExistsMap.get(cand)) {
          roomId = cand;
          roomClaimedFree = true;
          break;
        }
      }

      let candidateUser = userCandidates[0] || `player${seqPadded}`;
      let userClaimedFree = false;
      for (const cand of userCandidates) {
        const lower = cand.toLowerCase();
        if (lower !== roomId && !handleExistsMap.get(lower)) {
          candidateUser = cand;
          userClaimedFree = true;
          break;
        }
      }
      const usernameLower = candidateUser.toLowerCase();

      let finalPlayerCode = codeCandidates[0] || `PLAYERRK${seqPadded}`.slice(0, 16);
      let codeClaimedFree = false;
      for (const cand of codeCandidates) {
        const lower = cand.toLowerCase();
        if (lower !== usernameLower && lower !== roomId && !handleExistsMap.get(lower)) {
          finalPlayerCode = cand;
          codeClaimedFree = true;
          break;
        }
      }

      if (!isAuthorizedAdminAccount && counterSnap !== null) {
        activeWritePath = 'system_counters/player_seq';
        if (!counterSnap.exists()) {
          tx.set(counterRef, { nextSeq: 1, updatedAt: serverTimestamp() });
        } else if (counterHasValidSeq) {
          tx.set(counterRef, { nextSeq, updatedAt: serverTimestamp() });
        }
      }

      // Reserve verified unused handles in /unique_handles
      if (codeClaimedFree) {
        activeWritePath = `unique_handles/${finalPlayerCode.toLowerCase()}`;
        tx.set(doc(db, 'unique_handles', finalPlayerCode.toLowerCase()), {
          key: finalPlayerCode.toLowerCase(),
          kind: 'playerCode',
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (userClaimedFree) {
        activeWritePath = `unique_handles/${usernameLower}`;
        tx.set(doc(db, 'unique_handles', usernameLower), {
          key: usernameLower,
          kind: 'username',
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (roomClaimedFree) {
        activeWritePath = `unique_handles/${roomId}`;
        tx.set(doc(db, 'unique_handles', roomId), {
          key: roomId,
          kind: 'roomId',
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      const sponsorId =
        resolvedSponsor && resolvedSponsor.sponsorUid !== user.uid
          ? resolvedSponsor.sponsorCode
          : '';

      const newProfile: PlayerProfile = {
        uid: user.uid,
        playerCode: finalPlayerCode,
        username: candidateUser,
        usernameLower,
        roomId,
        sponsorId,
        displayName,
        bio: 'Ready to party, play & climb the RAINAKSH GAMING SYSTEM (RGS) ranks!',
        gender: 'other',
        coins: sponsorId ? 650 : 500,
        blueCoins: 0,
        orangeCoins: 0,
        diamonds: 25,
        cosmeticShards: 0,
        exp: 100,
        level: 2,
        charm: 20,
        activeness: 15,
        streakDays: 0,
        lastCheckInDate: '',
        claimedWeeklyDays: [],
        completedTasks: [],
        ownedFrames: ['frame_bronze'],
        activeFrame: 'frame_bronze',
        ownedSkins: ['skin_default'],
        avatarConfig: DEFAULT_AVATAR_CONFIG,
        guildId: '',
        guildName: '',
        relationshipPartnerUid: '',
        relationshipPartnerName: '',
        relationshipTag: 'NONE',
        relationshipPoints: 0,
        isMuted: false,
        isBanned: false,
        role: isAuthorizedAdminAccount ? 'admin' : 'user',
        inviteCount: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        totalCoinsGifted: 0,
        giftsSentCount: 0,
        interests: ['Party', 'Gaming'],
        preferredLanguage: 'English',
        lastPlayedGame: 'NONE',
        featuredBadge: '',
        country: 'India',
        activeTitle: '',
        activeChatBubble: '',
        activeProfileEffect: '',
        activeMount: '',
        activeWallDecor: '',
        activeGiftBadge: '',
        activeRoomBackground: '',
        bffSlotsUnlocked: 1,
        giftStarsTotal: 0,
        giftsReceivedCount: 0,
        ownedShopItems: [],
        claimedStarMilestones: [],
        accountType: 'free_gaming',
        selectedPlanId: 'free_gaming',
        requestedPlanId: '',
        approvalStatus: 'active',
        registrationCompleted: isAuthorizedAdminAccount,
        adminNote: '',
      };

      activeWritePath = `players/${user.uid}`;
      tx.set(playerRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!txPrivSnap.exists()) {
        activeWritePath = `users_private/${user.uid}`;
        tx.set(privRef, {
          uid: user.uid,
          email: (user.email || '').slice(0, 120),
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
          encryptedSyncBlob: '',
          updatedAt: serverTimestamp(),
        });
      }

      return newProfile;
    });

    // Reward sponsor if referred in background
    if (resolvedSponsor && resolvedSponsor.sponsorUid !== user.uid) {
      void (async () => {
        try {
          await updateDoc(doc(db, 'players', resolvedSponsor.sponsorUid), {
            inviteCount: increment(1),
            activeness: increment(40),
            charm: increment(25),
            updatedAt: serverTimestamp(),
          });
          const notifId = `invite_${Date.now()}`;
          await setDoc(doc(db, 'notifications', resolvedSponsor.sponsorUid, 'items', notifId), {
            uid: resolvedSponsor.sponsorUid,
            title: 'Friend Joined via Your Invite!',
            body: `${createdProfile.username} (${createdProfile.playerCode}) joined RAINAKSH GAMING SYSTEM (RGS) using your invite link.`,
            category: 'system',
            read: false,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking if sponsor reward fails
        }
      })();
    }

    const finalCreated = createdProfile;
    void (async () => {
      try {
        await ensurePersonalRoomExists(finalCreated);
        await seedCommunityRoomsAndGuildsIfEmpty(finalCreated);
      } catch {
        // Non-blocking starter room initialization
      }
    })();
    saveOfflineProfileCache(user.uid, finalCreated);
    return finalCreated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, activeWritePath);
  }
}

export async function ensurePersonalRoomExists(profile: PlayerProfile): Promise<void> {
  if (!ROOM_ID_REGEX.test(profile.roomId)) return;
  const roomRef = doc(db, 'rooms', profile.roomId);
  try {
    const snap = await getDoc(roomRef);
    if (snap.exists()) return;
    const batch = writeBatch(db);
    batch.set(roomRef, {
      roomId: profile.roomId,
      hostUid: profile.uid,
      hostCode: profile.playerCode,
      hostName: profile.displayName,
      title: `${profile.username}'s Party Lounge`,
      topic: 'Party',
      activeGame: 'NONE',
      seatCount: 8,
      onlineCount: 1,
      charmTotal: 0,
      isOfficial: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (let i = 0; i < 8; i++) {
      batch.set(doc(db, 'rooms', profile.roomId, 'seats', String(i)), {
        seatIndex: i,
        occupantUid: i === 0 ? profile.uid : '',
        occupantName: i === 0 ? profile.displayName : '',
        occupantCode: i === 0 ? profile.playerCode : '',
        occupantFrame: i === 0 ? profile.activeFrame : '',
        isMicOn: i === 0,
        isSpeaking: false,
        charmInRoom: 0,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${profile.roomId}`);
  }
}

async function seedCommunityRoomsAndGuildsIfEmpty(profile: PlayerProfile): Promise<void> {
  try {
    const roomsSnap = await getDocs(query(collection(db, 'rooms'), where('seatCount', '==', 8), limit(5)));
    if (roomsSnap.size <= 1) {
      const starterRooms: { id: string; title: string; topic: RoomTopicType; game: PartyGameType }[] = [
        { id: '880101', title: 'Midnight Ludo & Chill Stage', topic: 'Gaming', game: 'LUDO' },
        { id: '880202', title: 'Sketch & Guess Fever Room', topic: 'Party', game: 'DRAW_GUESS' },
        { id: '880303', title: 'Acoustic Vibes & Charms', topic: 'Music', game: 'NONE' },
      ];
      for (const r of starterRooms) {
        const ref = doc(db, 'rooms', r.id);
        const existing = await getDoc(ref);
        if (!existing.exists()) {
          const batch = writeBatch(db);
          batch.set(ref, {
            roomId: r.id,
            hostUid: profile.uid,
            hostCode: profile.playerCode,
            hostName: profile.displayName,
            title: r.title,
            topic: r.topic,
            activeGame: r.game,
            seatCount: 8,
            onlineCount: 1,
            charmTotal: 120,
            isOfficial: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          for (let i = 0; i < 8; i++) {
            batch.set(doc(db, 'rooms', r.id, 'seats', String(i)), {
              seatIndex: i,
              occupantUid: '',
              occupantName: '',
              occupantCode: '',
              occupantFrame: '',
              isMicOn: false,
              isSpeaking: false,
              charmInRoom: 0,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      }
    }

    const guildsSnap = await getDocs(query(collection(db, 'guilds'), where('memberCount', '>=', 0), limit(2)));
    if (guildsSnap.empty) {
      await setDoc(doc(db, 'guilds', 'APEX01'), {
        guildId: 'APEX01',
        name: 'Royal Vanguard',
        motto: 'Play together, climb every leaderboard.',
        emblem: 'crown',
        leaderUid: profile.uid,
        leaderName: profile.displayName,
        deputyUid: '',
        deputyName: '',
        adminNames: [],
        rulesText: 'Invitations without Deputy approval are restricted; coordinate Voice Room rallies with Family Admins.',
        familyFund: 1200,
        maxMembers: 70,
        level: 3,
        activeness: 420,
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal initial seeding
  }
}

export async function updateEditableUsername(
  profile: PlayerProfile,
  rawNewUsername: string
): Promise<{ ok: boolean; error?: string; updatedUsername?: string }> {
  const trimmed = rawNewUsername.trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Username must be 3–16 alphanumeric characters with zero symbols.',
    };
  }
  const newLower = trimmed.toLowerCase();
  if (newLower === profile.usernameLower) {
    return { ok: true, updatedUsername: trimmed };
  }
  // Never allow username to match user's own playerCode or roomId either
  if (newLower === profile.playerCode.toLowerCase() || newLower === profile.roomId) {
    return { ok: false, error: 'Username cannot match a User ID or Room ID.' };
  }

  try {
    const playerRef = doc(db, 'players', profile.uid);
    await runTransaction(db, async (tx) => {
      const playerSnap = await tx.get(playerRef);
      const newHandleRef = doc(db, 'unique_handles', newLower);
      const newSnap = await tx.get(newHandleRef);
      if (newSnap.exists()) {
        throw new Error('TAKEN');
      }
      const oldHandleRef = doc(db, 'unique_handles', profile.usernameLower);
      const oldSnap = await tx.get(oldHandleRef);
      const repairPatch = playerSnap.exists()
        ? buildCoreRepairPatch(
            playerSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            profile.uid
          )
        : {};
      if (oldSnap.exists() && oldSnap.data().ownerUid === profile.uid && oldSnap.data().kind === 'username') {
        tx.delete(oldHandleRef);
      }
      tx.set(newHandleRef, {
        key: newLower,
        kind: 'username',
        ownerUid: profile.uid,
        createdAt: serverTimestamp(),
      });
      tx.update(playerRef, {
        ...repairPatch,
        username: trimmed,
        usernameLower: newLower,
        updatedAt: serverTimestamp(),
      });
    });
    return { ok: true, updatedUsername: trimmed };
  } catch (err) {
    if (err instanceof Error && err.message === 'TAKEN') {
      return { ok: false, error: 'This handle is already claimed by another player, Room ID, or Game ID.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${profile.uid}`);
  }
}

export async function syncEncryptedProfile(profile: PlayerProfile, prefs: NotificationPrefs): Promise<void> {
  const path = `users_private/${profile.uid}`;
  try {
    const encryptedSyncBlob = await encryptProfileSnapshot(profile.uid, profile);
    const privRef = doc(db, 'users_private', profile.uid);
    const privSnap = await getDoc(privRef).catch(() => null);
    const existing = privSnap?.exists() ? (privSnap.data() as Record<string, unknown>) : {};
    await setDoc(
      privRef,
      {
        uid: profile.uid,
        email:
          typeof existing.email === 'string'
            ? existing.email.slice(0, 120)
            : (auth.currentUser?.email || '').slice(0, 120),
        notificationPrefs: prefs,
        encryptedSyncBlob: encryptedSyncBlob.slice(0, 7900),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    saveOfflineProfileCache(profile.uid, profile);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAvatarAndProfileDetails(
  uid: string,
  updates: {
    displayName: string;
    bio: string;
    gender: 'male' | 'female' | 'other';
    avatarConfig: AvatarConfig;
    activeFrame?: string;
    country?: string;
    activeTitle?: string;
    activeProfileEffect?: string;
    activeChatBubble?: string;
    activeMount?: string;
    activeGiftBadge?: string;
    activeRoomBackground?: string;
    activeProfileTheme?: string;
    activeChatBadge?: string;
  }
): Promise<void> {
  // Fetch current doc first so omitted photoDataUrl/coverPhotoDataUrl are never wiped
  let existingPhoto = '';
  let existingCover = '';
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (snap.exists()) {
      const cur = snap.data() as PlayerProfile;
      existingPhoto = typeof cur.avatarConfig?.photoDataUrl === 'string' ? cur.avatarConfig.photoDataUrl : '';
      existingCover = typeof cur.avatarConfig?.coverPhotoDataUrl === 'string' ? cur.avatarConfig.coverPhotoDataUrl : '';
    }
  } catch {
    // Fallback to incoming config
  }

  const rawCfg = updates.avatarConfig || DEFAULT_AVATAR_CONFIG;
  const sanitizedAvatarConfig: AvatarConfig = {
    skinTone: String(rawCfg.skinTone || DEFAULT_AVATAR_CONFIG.skinTone).slice(0, 24),
    hairStyle: rawCfg.hairStyle || DEFAULT_AVATAR_CONFIG.hairStyle,
    hairColor: String(rawCfg.hairColor || DEFAULT_AVATAR_CONFIG.hairColor).slice(0, 24),
    eyeColor: String(rawCfg.eyeColor || DEFAULT_AVATAR_CONFIG.eyeColor).slice(0, 24),
    outfitStyle: rawCfg.outfitStyle || DEFAULT_AVATAR_CONFIG.outfitStyle,
    outfitColor: String(rawCfg.outfitColor || DEFAULT_AVATAR_CONFIG.outfitColor).slice(0, 24),
    accessory: rawCfg.accessory || DEFAULT_AVATAR_CONFIG.accessory,
    aura: rawCfg.aura || DEFAULT_AVATAR_CONFIG.aura,
    photoDataUrl:
      rawCfg.photoDataUrl !== undefined ? String(rawCfg.photoDataUrl).slice(0, 150000) : existingPhoto,
    coverPhotoDataUrl:
      rawCfg.coverPhotoDataUrl !== undefined ? String(rawCfg.coverPhotoDataUrl).slice(0, 150000) : existingCover,
  };

  await safeUpdatePlayerDoc(uid, {
    displayName: updates.displayName.trim().slice(0, 40) || 'Player',
    bio: updates.bio.trim().slice(0, 200),
    gender: updates.gender,
    avatarConfig: sanitizedAvatarConfig,
    ...(updates.activeFrame ? { activeFrame: updates.activeFrame.slice(0, 32) } : {}),
    ...(updates.country !== undefined ? { country: updates.country.trim().slice(0, 40) || 'India' } : {}),
    ...(updates.activeTitle !== undefined ? { activeTitle: updates.activeTitle.trim().slice(0, 40) } : {}),
    ...(updates.activeProfileEffect !== undefined ? { activeProfileEffect: updates.activeProfileEffect.slice(0, 40) } : {}),
    ...(updates.activeChatBubble !== undefined ? { activeChatBubble: updates.activeChatBubble.slice(0, 40) } : {}),
    ...(updates.activeMount !== undefined ? { activeMount: updates.activeMount.slice(0, 40) } : {}),
    ...(updates.activeGiftBadge !== undefined ? { activeGiftBadge: updates.activeGiftBadge.slice(0, 40) } : {}),
    ...(updates.activeRoomBackground !== undefined ? { activeRoomBackground: updates.activeRoomBackground.slice(0, 40) } : {}),
    ...(updates.activeProfileTheme !== undefined ? { activeProfileTheme: updates.activeProfileTheme.slice(0, 40) } : {}),
    ...(updates.activeChatBadge !== undefined ? { activeChatBadge: updates.activeChatBadge.slice(0, 40) } : {}),
  });
}

export async function awardGameProgress(
  profile: PlayerProfile,
  coinsDelta: number,
  expDelta: number,
  activenessDelta: number,
  won: boolean,
  gameType?: PartyGameType
): Promise<void> {
  const nextExp = Math.max(0, Math.round((profile.exp || 0) + expDelta));
  const nextLevel = Math.max(1, computeLevelFromExp(nextExp));
  await safeUpdatePlayerDoc(profile.uid, {
    coins: Math.max(0, Math.round((profile.coins || 0) + coinsDelta)),
    exp: nextExp,
    level: nextLevel,
    activeness: Math.max(0, Math.round((profile.activeness || 0) + activenessDelta)),
    gamesPlayed: Math.max(0, Math.round((profile.gamesPlayed || 0) + 1)),
    gamesWon: Math.max(0, Math.round((profile.gamesWon || 0) + (won ? 1 : 0))),
    ...(gameType ? { lastPlayedGame: gameType } : {}),
  });
  if (gameType && gameType !== 'NONE') {
    recordDailyActivity(profile.uid, gameType);
  }
}

export async function sendGiftInRoom(
  sender: PlayerProfile,
  roomId: string,
  recipientUid: string,
  recipientName: string,
  gift: GiftItem
): Promise<{ ok: boolean; error?: string }> {
  if (sender.coins < gift.costCoins) {
    return { ok: false, error: 'Not enough Coins. Top up or claim tasks first!' };
  }
  const msgId = `gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const senderRef = doc(db, 'players', sender.uid);
  const hasOtherRecipient = Boolean(recipientUid && recipientUid !== sender.uid);
  const recipientRef = hasOtherRecipient ? doc(db, 'players', recipientUid) : null;
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await runTransaction(db, async (tx) => {
      const [senderSnap, recipientSnap, roomSnap] = await Promise.all([
        tx.get(senderRef),
        recipientRef ? tx.get(recipientRef) : Promise.resolve(null),
        tx.get(roomRef),
      ]);
      if (!senderSnap.exists()) throw new Error('SENDER_MISSING');
      const freshSender = senderSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
      const senderCoins = Math.max(0, Math.round(Number(freshSender.coins) || 0));
      if (senderCoins < gift.costCoins) throw new Error('INSUFFICIENT_COINS');

      const senderRepair = buildCoreRepairPatch(freshSender, undefined, sender.uid);
      const nextSenderExp = Math.max(0, Math.round(Number(freshSender.exp) || 0)) + Math.round(gift.expGain);
      tx.update(senderRef, {
        ...senderRepair,
        coins: Math.max(0, senderCoins - Math.round(gift.costCoins)),
        exp: nextSenderExp,
        level: Math.max(1, computeLevelFromExp(nextSenderExp)),
        activeness: Math.max(0, Math.round(Number(freshSender.activeness) || 0)) + Math.round(gift.activenessGain),
        totalCoinsGifted: Math.max(0, Math.round(Number(freshSender.totalCoinsGifted) || 0)) + Math.round(gift.costCoins),
        giftsSentCount: Math.max(0, Math.round(Number(freshSender.giftsSentCount) || 0)) + 1,
        updatedAt: serverTimestamp(),
      });

      if (recipientRef && recipientSnap && recipientSnap.exists()) {
        const freshRec = recipientSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
        tx.update(recipientRef, {
          charm: Math.max(0, Math.round(Number(freshRec.charm) || 0)) + Math.round(gift.charmGain),
          activeness: Math.max(0, Math.round(Number(freshRec.activeness) || 0)) + Math.floor(gift.activenessGain / 2),
          updatedAt: serverTimestamp(),
        });
      }

      if (roomSnap.exists()) {
        const roomCharm = Math.max(0, Math.round(Number(roomSnap.data().charmTotal) || 0));
        tx.update(roomRef, {
          charmTotal: roomCharm + Math.max(0, Math.round(gift.charmGain)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'rooms', roomId, 'messages', msgId), {
        senderUid: sender.uid,
        senderName: (sender.displayName || sender.username || 'Player').slice(0, 40),
        senderCode: (sender.playerCode || 'PLAYERRK00').slice(0, 16),
        senderFrame: (sender.activeFrame || 'frame_bronze').slice(0, 32),
        text: `sent ${gift.name} (+${gift.charmGain} Charm) to ${recipientName}`.slice(0, 500),
        type: 'gift',
        giftId: gift.id.slice(0, 32),
        fileName: '',
        fileDataUrl: '',
        createdAt: serverTimestamp(),
      });
    });
    recordDailyActivity(sender.uid, 'gift');
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: 'Not enough Coins. Top up or claim tasks first!' };
    }
    handleFirestoreError(err, OperationType.WRITE, `rooms/${roomId}/messages/${msgId}`);
  }
}

export async function createPartyRoom(
  host: PlayerProfile,
  title: string,
  topic: RoomTopicType,
  language = host.preferredLanguage || 'English',
  tags: string[] = host.interests?.slice(0, 4) || [topic]
): Promise<{ ok: boolean; roomId?: string; error?: string }> {
  const randomDigits = String(Math.floor(200000 + Math.random() * 799999));
  if (!ROOM_ID_REGEX.test(randomDigits)) return { ok: false, error: 'Invalid Room ID' };
  const path = `rooms/${randomDigits}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', randomDigits), {
      roomId: randomDigits,
      hostUid: host.uid,
      hostCode: host.playerCode,
      hostName: host.displayName,
      title: title.trim().slice(0, 60) || `${host.username}'s Party`,
      topic,
      activeGame: 'NONE',
      roomTheme: 'lounge',
      language: language.slice(0, 24) || 'English',
      tags: tags.slice(0, 6),
      seatCount: 8,
      onlineCount: 1,
      charmTotal: 0,
      isOfficial: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (let i = 0; i < 8; i++) {
      batch.set(doc(db, 'rooms', randomDigits, 'seats', String(i)), {
        seatIndex: i,
        occupantUid: i === 0 ? host.uid : '',
        occupantName: i === 0 ? host.displayName : '',
        occupantCode: i === 0 ? host.playerCode : '',
        occupantFrame: i === 0 ? host.activeFrame : '',
        isMicOn: i === 0,
        isSpeaking: false,
        charmInRoom: 0,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { ok: true, roomId: randomDigits };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createGuild(
  leader: PlayerProfile,
  rawId: string,
  name: string,
  motto: string,
  emblem: 'crown' | 'flame' | 'shield' | 'star' | 'dragon'
): Promise<{ ok: boolean; error?: string }> {
  const guildId = rawId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!GUILD_ID_REGEX.test(guildId)) {
    return { ok: false, error: 'Guild ID must be 4–12 uppercase letters/digits with no symbols.' };
  }
  const path = `guilds/${guildId}`;
  const guildRef = doc(db, 'guilds', guildId);
  const leaderRef = doc(db, 'players', leader.uid);
  try {
    const created = await runTransaction(db, async (tx) => {
      const [gSnap, lSnap] = await Promise.all([tx.get(guildRef), tx.get(leaderRef)]);
      if (gSnap.exists()) return false;
      const leaderRepair = lSnap.exists()
        ? buildCoreRepairPatch(
            lSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            leader.uid
          )
        : {};
      tx.set(guildRef, {
        guildId,
        name: name.trim().slice(0, 32) || guildId,
        motto: motto.trim().slice(0, 120) || 'Play bold together.',
        emblem,
        leaderUid: leader.uid,
        leaderName: leader.displayName,
        deputyUid: '',
        deputyName: '',
        adminNames: [],
        rulesText: 'Be respectful; coordinate Family rallies and events with your Leader or Deputy.',
        familyFund: 500,
        maxMembers: 70,
        level: 1,
        activeness: 50,
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(leaderRef, {
        ...leaderRepair,
        guildId,
        guildName: name.trim().slice(0, 32) || guildId,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    if (!created) return { ok: false, error: 'Guild ID already taken.' };
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateGuildGovernance(
  guildId: string,
  updates: {
    deputyUid?: string;
    deputyName?: string;
    adminNames?: string[];
    rulesText?: string;
    motto?: string;
  }
): Promise<void> {
  const path = `guilds/${guildId}`;
  try {
    await updateDoc(doc(db, 'guilds', guildId), {
      ...(updates.deputyUid !== undefined ? { deputyUid: updates.deputyUid.slice(0, 80) } : {}),
      ...(updates.deputyName !== undefined ? { deputyName: updates.deputyName.slice(0, 40) } : {}),
      ...(updates.adminNames !== undefined ? { adminNames: updates.adminNames.slice(0, 10) } : {}),
      ...(updates.rulesText !== undefined ? { rulesText: updates.rulesText.trim().slice(0, 280) } : {}),
      ...(updates.motto !== undefined ? { motto: updates.motto.trim().slice(0, 120) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function joinGuild(player: PlayerProfile, guildId: string, guildName: string): Promise<void> {
  const path = `guilds/${guildId}`;
  const guildRef = doc(db, 'guilds', guildId);
  const playerRef = doc(db, 'players', player.uid);
  try {
    await runTransaction(db, async (tx) => {
      const [gSnap, pSnap] = await Promise.all([tx.get(guildRef), tx.get(playerRef)]);
      if (gSnap.exists()) {
        const gData = gSnap.data();
        tx.update(guildRef, {
          memberCount: Math.max(0, Math.round(Number(gData.memberCount) || 0)) + 1,
          activeness: Math.max(0, Math.round(Number(gData.activeness) || 0)) + 25,
          updatedAt: serverTimestamp(),
        });
      }
      if (pSnap.exists()) {
        const fresh = pSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
        const repairPatch = buildCoreRepairPatch(fresh, undefined, player.uid);
        tx.update(playerRef, {
          ...repairPatch,
          guildId,
          guildName: guildName.slice(0, 40),
          activeness: Math.max(0, Math.round(Number(fresh.activeness) || 0)) + 25,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function leaveGuild(player: PlayerProfile): Promise<void> {
  if (!player.guildId) return;
  const path = `guilds/${player.guildId}`;
  const guildRef = doc(db, 'guilds', player.guildId);
  const playerRef = doc(db, 'players', player.uid);
  try {
    await runTransaction(db, async (tx) => {
      const [gSnap, pSnap] = await Promise.all([tx.get(guildRef), tx.get(playerRef)]);
      if (gSnap.exists()) {
        const gData = gSnap.data();
        tx.update(guildRef, {
          memberCount: Math.max(0, Math.round(Number(gData.memberCount) || 0) - 1),
          updatedAt: serverTimestamp(),
        });
      }
      if (pSnap.exists()) {
        const fresh = pSnap.data() as Partial<PlayerProfile> & Record<string, unknown>;
        const repairPatch = buildCoreRepairPatch(fresh, undefined, player.uid);
        tx.update(playerRef, {
          ...repairPatch,
          guildId: '',
          guildName: '',
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updatePlayerSmartPreferences(
  uid: string,
  interests: string[],
  preferredLanguage: string
): Promise<void> {
  await safeUpdatePlayerDoc(uid, {
    interests: interests.slice(0, 12),
    preferredLanguage: preferredLanguage.slice(0, 24),
  });
}

export async function updateFeaturedBadge(uid: string, featuredBadge: string): Promise<void> {
  await safeUpdatePlayerDoc(uid, {
    featuredBadge: featuredBadge.slice(0, 32),
  });
}

export async function sendRelationshipInvite(
  from: PlayerProfile,
  toPlayer: PlayerProfile,
  tag: Exclude<RelationshipTagType, 'NONE'>
): Promise<void> {
  const relId = `rel_${from.uid}_${toPlayer.uid}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'relationships', relId), {
      fromUid: from.uid,
      fromName: from.displayName,
      fromCode: from.playerCode,
      toUid: toPlayer.uid,
      toName: toPlayer.displayName,
      toCode: toPlayer.playerCode,
      tag,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'notifications', toPlayer.uid, 'items', `notif_${Date.now()}`), {
      uid: toPlayer.uid,
      title: `New ${tag} Tag Request`,
      body: `${from.displayName} (${from.playerCode}) invited you to form a ${tag} bond!`,
      category: 'relationship',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `relationships/${relId}`);
  }
}

export async function respondRelationshipInvite(
  relId: string,
  accept: boolean,
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
  tag: Exclude<RelationshipTagType, 'NONE'>
): Promise<void> {
  const relRef = doc(db, 'relationships', relId);
  const toRef = doc(db, 'players', toUid);
  const fromRef = doc(db, 'players', fromUid);
  try {
    await runTransaction(db, async (tx) => {
      const [toSnap, fromSnap] = accept
        ? await Promise.all([tx.get(toRef), tx.get(fromRef)])
        : [null, null];

      tx.update(relRef, {
        status: accept ? 'accepted' : 'declined',
        updatedAt: serverTimestamp(),
      });

      if (accept) {
        const toRepair =
          toSnap && toSnap.exists()
            ? buildCoreRepairPatch(
                toSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
                undefined,
                toUid
              )
            : {};
        tx.update(toRef, {
          ...toRepair,
          relationshipPartnerUid: fromUid,
          relationshipPartnerName: fromName.slice(0, 40),
          relationshipTag: tag,
          relationshipPoints: 100,
          updatedAt: serverTimestamp(),
        });

        if (!fromSnap || fromSnap.exists()) {
          tx.update(fromRef, {
            relationshipPartnerUid: toUid,
            relationshipPartnerName: toName.slice(0, 40),
            relationshipTag: tag,
            relationshipPoints: 100,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `relationships/${relId}`);
  }
}

export async function adminToggleMute(targetUid: string, nextMuted: boolean): Promise<void> {
  await safeUpdatePlayerDoc(targetUid, { isMuted: nextMuted }, true);
}

export async function adminToggleBan(targetUid: string, nextBanned: boolean): Promise<void> {
  await safeUpdatePlayerDoc(targetUid, { isBanned: nextBanned }, true);
}

export async function adminFlagMoment(momentId: string, flagged: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'moments', momentId), {
      isFlagged: flagged,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `moments/${momentId}`);
  }
}

export async function adminDeleteMoment(momentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'moments', momentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `moments/${momentId}`);
  }
}

export async function adminGrantCoins(targetUid: string, coins: number): Promise<number> {
  const playerRef = doc(db, 'players', targetUid);
  const delta = Math.round(Number(coins) || 0);
  try {
    const updatedCoins = await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) throw new Error('TARGET_MISSING');
      const fresh = snap.data() as Partial<PlayerProfile> & Record<string, unknown>;
      const repairPatch = buildCoreRepairPatch(fresh, undefined, targetUid, true);
      const currentCoins = Math.max(0, Math.round(Number(fresh.coins) || 0));
      const nextCoins = Math.max(0, currentCoins + delta);
      tx.update(playerRef, {
        ...repairPatch,
        coins: nextCoins,
        updatedAt: serverTimestamp(),
      });
      return nextCoins;
    });
    return updatedCoins;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${targetUid}`);
  }
}

export function getLocalDateKey(offsetDays = 0, nowMs?: number): string {
  return getLiveIstDateKey(offsetDays, nowMs);
}

export interface DailyCheckInStatus {
  todayKey: string;
  yesterdayKey: string;
  checkedInToday: boolean;
  streakMaintained: boolean;
  wasReset: boolean;
  effectiveStreak: number;
  effectiveClaimedDays: string[];
  nextDay: number;
  nextReward: WeeklyRewardDay;
}

export function getDailyCheckInStatus(player: PlayerProfile, nowMs?: number): DailyCheckInStatus {
  const todayKey = getLiveIstDateKey(0, nowMs);
  const yesterdayKey = getLiveIstDateKey(-1, nowMs);
  const rawClaimed = Array.isArray(player.claimedWeeklyDays)
    ? Array.from(new Set(player.claimedWeeklyDays.map((d) => String(d)))).slice(0, 7)
    : [];
  const checkedInToday = player.lastCheckInDate === todayKey;

  if (checkedInToday) {
    const effectiveStreak = Math.min(7, Math.max(rawClaimed.length, Number(player.streakDays) || 1, 1));
    const effectiveClaimedDays =
      rawClaimed.length >= effectiveStreak
        ? rawClaimed
        : Array.from({ length: effectiveStreak }, (_, i) => String(i + 1));
    const nextDay = effectiveStreak >= 7 ? 1 : effectiveStreak + 1;
    return {
      todayKey,
      yesterdayKey,
      checkedInToday: true,
      streakMaintained: true,
      wasReset: false,
      effectiveStreak,
      effectiveClaimedDays,
      nextDay,
      nextReward: WEEKLY_REWARDS[nextDay - 1] || WEEKLY_REWARDS[0],
    };
  }

  const visitedYesterday = player.lastCheckInDate === yesterdayKey;
  if (visitedYesterday) {
    const prevStreak = Math.min(7, Math.max(rawClaimed.length, Number(player.streakDays) || 0));
    const completedCycle = prevStreak >= 7;
    const effectiveStreak = completedCycle ? 0 : prevStreak;
    const effectiveClaimedDays = completedCycle
      ? []
      : rawClaimed.length >= effectiveStreak
        ? rawClaimed
        : Array.from({ length: effectiveStreak }, (_, i) => String(i + 1));
    const nextDay = effectiveStreak + 1;
    return {
      todayKey,
      yesterdayKey,
      checkedInToday: false,
      streakMaintained: true,
      wasReset: false,
      effectiveStreak,
      effectiveClaimedDays,
      nextDay,
      nextReward: WEEKLY_REWARDS[nextDay - 1] || WEEKLY_REWARDS[0],
    };
  }

  const wasReset = Boolean(player.lastCheckInDate);
  return {
    todayKey,
    yesterdayKey,
    checkedInToday: false,
    streakMaintained: false,
    wasReset,
    effectiveStreak: 0,
    effectiveClaimedDays: [],
    nextDay: 1,
    nextReward: WEEKLY_REWARDS[0],
  };
}

export async function claimDailyCheckIn(
  player: PlayerProfile
): Promise<{
  ok: boolean;
  reward?: WeeklyRewardDay;
  nextDay?: number;
  wasReset?: boolean;
  timeSource?: string;
  error?: string;
}> {
  const timeSnap = await ensureLiveTimeSyncedForClaim(player.uid);
  if (!timeSnap.isLiveSynced && typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Connect to the internet to verify live server time (12:00 AM reset) before claiming.',
    };
  }

  const todayKey = timeSnap.todayKey;
  const yesterdayKey = timeSnap.yesterdayKey;
  const playerRef = doc(db, 'players', player.uid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) {
        throw new Error('PROFILE_MISSING');
      }
      const fresh = snap.data() as Partial<PlayerProfile> & Record<string, unknown>;
      if (fresh.lastCheckInDate === todayKey) {
        throw new Error('ALREADY_CLAIMED');
      }

      const prevClaimed = Array.isArray(fresh.claimedWeeklyDays)
        ? Array.from(new Set(fresh.claimedWeeklyDays.map((d) => String(d)))).slice(0, 7)
        : [];
      const prevStreakCount = Math.max(
        prevClaimed.length,
        Math.min(7, Math.max(0, Math.round(Number(fresh.streakDays) || 0)))
      );
      const visitedYesterday = fresh.lastCheckInDate === yesterdayKey;
      const startingFreshCycle = !visitedYesterday || prevStreakCount >= 7;
      const wasReset = !visitedYesterday && Boolean(fresh.lastCheckInDate);
      const nextDay = Math.min(7, Math.max(1, startingFreshCycle ? 1 : prevStreakCount + 1));
      const nextClaimed = Array.from({ length: nextDay }, (_, i) => String(i + 1));

      const reward = WEEKLY_REWARDS[nextDay - 1] || WEEKLY_REWARDS[0];
      const baseCoins = Math.max(0, Math.round(Number(fresh.coins) || 0));
      const baseShards = Math.max(0, Math.round(Number(fresh.cosmeticShards) || 0));
      const baseExp = Math.max(0, Math.round(Number(fresh.exp) || 0));
      const baseActiveness = Math.max(0, Math.round(Number(fresh.activeness) || 0));

      const nextExp = baseExp + reward.exp;
      const nextLevel = Math.max(1, Math.round(computeLevelFromExp(nextExp)));
      const nextShards = baseShards + reward.shards;
      const baseFrames =
        Array.isArray(fresh.ownedFrames) && fresh.ownedFrames.length > 0
          ? Array.from(new Set(fresh.ownedFrames.map((f) => String(f)).filter(Boolean))).slice(0, 40)
          : ['frame_bronze'];
      const nextFrames =
        nextDay === 7 && !baseFrames.includes('frame_cobalt')
          ? [...baseFrames.slice(0, 39), 'frame_cobalt']
          : baseFrames;

      const repairPatch = buildCoreRepairPatch(fresh, undefined, player.uid);
      tx.update(playerRef, {
        ...repairPatch,
        coins: baseCoins + reward.coins,
        cosmeticShards: nextShards,
        exp: nextExp,
        level: nextLevel,
        activeness: baseActiveness + reward.activeness,
        streakDays: nextDay,
        lastCheckInDate: todayKey,
        weeklyPopupClaimedOnce: true,
        claimedWeeklyDays: nextClaimed,
        ownedFrames: nextFrames,
        updatedAt: serverTimestamp(),
      });

      return { reward, nextDay, wasReset };
    });

    markWeeklyPopupClaimedLocal(player.uid);
    return { ok: true, timeSource: timeSnap.source, ...result };
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      markWeeklyPopupClaimedLocal(player.uid);
      return { ok: false, error: 'Already claimed today! Next weekly reward unlocks at 12:00 AM.' };
    }
    if (err instanceof Error && err.message === 'PROFILE_MISSING') {
      return { ok: false, error: 'Player profile not found.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

export async function craftCosmeticWithShards(
  player: PlayerProfile,
  item: StoreItem
): Promise<{ ok: boolean; error?: string }> {
  if (!item.shardCost || item.shardCost <= 0 || (item.category !== 'frame' && item.category !== 'skin')) {
    return { ok: false, error: 'This item cannot be crafted with shards.' };
  }

  const playerRef = doc(db, 'players', player.uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) throw new Error('PROFILE_MISSING');
      const fresh = snap.data() as PlayerProfile;
      const ownedFrames = Array.isArray(fresh.ownedFrames) ? fresh.ownedFrames : ['frame_bronze'];
      const ownedSkins = Array.isArray(fresh.ownedSkins) ? fresh.ownedSkins : ['skin_default'];

      if (
        (item.category === 'frame' && ownedFrames.includes(item.id)) ||
        (item.category === 'skin' && ownedSkins.includes(item.id))
      ) {
        throw new Error('ALREADY_OWNED');
      }

      const currentShards = fresh.cosmeticShards ?? 0;
      if (currentShards < (item.shardCost || 0)) {
        throw new Error('INSUFFICIENT_SHARDS');
      }

      const repairPatch = buildCoreRepairPatch(
        fresh as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        player.uid
      );
      const updates: Record<string, unknown> = {
        ...repairPatch,
        cosmeticShards: Math.max(0, Math.round(currentShards - (item.shardCost || 0))),
        updatedAt: serverTimestamp(),
      };
      if (item.category === 'frame') {
        updates.ownedFrames = [...ownedFrames, item.id].slice(0, 40);
        updates.activeFrame = item.id.slice(0, 32);
      } else {
        updates.ownedSkins = [...ownedSkins, item.id].slice(0, 40);
      }
      tx.update(playerRef, updates);
    });

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_OWNED') {
      return { ok: false, error: 'You already own this cosmetic item!' };
    }
    if (err instanceof Error && err.message === 'INSUFFICIENT_SHARDS') {
      return { ok: false, error: `You need ${item.shardCost} Rare Shards. Claim Daily Check-Ins to earn more!` };
    }
    if (err instanceof Error && err.message === 'PROFILE_MISSING') {
      return { ok: false, error: 'Player profile not found.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

export async function savePlayerSocialLinks(
  uid: string,
  rawLinks: Record<string, string>
): Promise<{ ok: boolean; sanitized: Record<string, string>; error?: string }> {
  const sanitized: Record<string, string> = {};
  const entries = Object.entries(rawLinks).slice(0, 16);
  for (const [platformId, rawVal] of entries) {
    if (!rawVal || !rawVal.trim()) continue;
    const clean = sanitizeSocialLinkInput(platformId, rawVal);
    if (clean) {
      sanitized[platformId] = clean;
    }
  }

  await safeUpdatePlayerDoc(uid, {
    socialLinks: sanitized,
  });
  if (Object.keys(sanitized).length > 0) {
    recordDailyActivity(uid, 'SOCIAL_LINKS');
  }
  return { ok: true, sanitized };
}

export async function recordTypingResult(
  profile: PlayerProfile,
  params: {
    mode: 'learn' | 'race' | 'boss';
    wpm: number;
    accuracy: number;
    score: number;
    coinsDelta: number;
    expDelta: number;
    activenessDelta: number;
    won: boolean;
    lessonCompleted?: boolean;
  }
): Promise<void> {
  const safeWpm = Math.max(0, Math.min(400, Math.round(params.wpm || 0)));
  const safeAcc = Math.max(0, Math.min(100, Math.round(params.accuracy || 0)));
  const safeScore = Math.max(0, Math.round(params.score || 0));
  const coinsGain = Math.max(0, Math.round(params.coinsDelta || 0));
  const expGain = Math.max(0, Math.round(params.expDelta || 0));
  const actGain = Math.max(0, Math.round(params.activenessDelta || 0));

  const playerRef = doc(db, 'players', profile.uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) return;
      const fresh = snap.data() as PlayerProfile;
      const nextExp = (fresh.exp || 0) + expGain;
      const nextLevel = computeLevelFromExp(nextExp);
      const prevBestWpm = Math.min(400, Math.max(0, Math.round(Number(fresh.typingBestWpm) || 0)));
      const prevAvgAcc = Math.min(100, Math.max(0, Math.round(Number(fresh.typingAvgAccuracy ?? safeAcc))));
      const blendedAcc =
        fresh.typingAvgAccuracy !== undefined
          ? Math.max(0, Math.min(100, Math.round((prevAvgAcc * 2 + safeAcc) / 3)))
          : safeAcc;

      const repairPatch = buildCoreRepairPatch(
        fresh as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        profile.uid
      );
      tx.update(playerRef, {
        ...repairPatch,
        coins: Math.max(0, Math.round((fresh.coins || 0) + coinsGain)),
        exp: nextExp,
        level: nextLevel,
        activeness: Math.max(0, Math.round((fresh.activeness || 0) + actGain)),
        gamesPlayed: Math.max(0, Math.round((fresh.gamesPlayed || 0) + 1)),
        gamesWon: Math.max(0, Math.round((fresh.gamesWon || 0) + (params.won ? 1 : 0))),
        lastPlayedGame: 'TYPING_ARENA',
        typingBestWpm: Math.max(prevBestWpm, safeWpm),
        typingAvgAccuracy: blendedAcc,
        typingLessonsCompleted:
          Math.max(0, Math.round((fresh.typingLessonsCompleted || 0) + (params.lessonCompleted ? 1 : 0))),
        typingRacesWon:
          Math.max(0, Math.round((fresh.typingRacesWon || 0) + (params.mode === 'race' && params.won ? 1 : 0))),
        typingBossHighScore: Math.max(fresh.typingBossHighScore || 0, safeScore),
        updatedAt: serverTimestamp(),
      });
    });

    recordDailyActivity(profile.uid, 'TYPING_ARENA');
    if (safeWpm >= 45) {
      recordDailyActivity(profile.uid, 'TYPING_45WPM');
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${profile.uid}`);
  }
}

// =======================================================
// RGS CENTRALIZED REGISTRATION, UNIQUE PHONE/EMAIL & ADMIN
// =======================================================
export function normalizePhoneDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  return digits.slice(-12);
}

export async function computeContactHandleKey(
  kind: 'phoneHash' | 'emailHash',
  rawValue: string
): Promise<string> {
  const normalized =
    kind === 'phoneHash'
      ? normalizePhoneDigits(rawValue)
      : rawValue.trim().toLowerCase();
  const data = new TextEncoder().encode(`${kind}:${normalized}`);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const prefix = kind === 'phoneHash' ? 'ph' : 'em';
  return `${prefix}${hex.slice(0, 32)}`;
}

export async function completePlayerRegistration(
  player: PlayerProfile,
  priv: PlayerPrivateInfo | null,
  form: {
    fullName: string;
    username: string;
    phone: string;
    email: string;
    upiAddress: string;
    paymentRef: string;
    cityState: string;
    sponsorInput: string;
    planId: RgsPlanId;
    gender: GenderType;
  }
): Promise<{ ok: boolean; error?: string }> {
  const cleanName = form.fullName.trim().slice(0, 40);
  const cleanUsername = form.username.trim();
  const cleanPhone = form.phone.replace(/\D/g, '').slice(0, 15);
  const cleanEmail = form.email.trim().toLowerCase().slice(0, 120);
  const cleanUpi = form.upiAddress.trim().slice(0, 120);
  const cleanPayRef = form.paymentRef.trim().slice(0, 80);
  const cleanCity = form.cityState.trim().slice(0, 80);
  const cleanSponsorInput = form.sponsorInput.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);

  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter your full name (2+ characters).' };
  }
  if (!USERNAME_REGEX.test(cleanUsername)) {
    return { ok: false, error: 'Username must be 3–16 alphanumeric characters with no spaces or symbols.' };
  }
  if (cleanPhone.length < 10) {
    return { ok: false, error: 'Please enter a valid 10+ digit mobile number.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const plan = RGS_PLANS_CATALOG.find((p) => p.id === form.planId) || RGS_PLANS_CATALOG[0];
  const isPaidPlan = plan.id !== 'free_gaming';

  if (isPaidPlan && cleanUpi.length < 5) {
    return {
      ok: false,
      error:
        'Please enter your accurate UPI ID or Payment Received Address so payouts can be sent to you.',
    };
  }
  if (isPaidPlan && !player.sponsorId && !cleanSponsorInput) {
    return {
      ok: false,
      error: 'Sponsor ID is required for Earning Plan registration. Enter a valid RGS Sponsor ID.',
    };
  }

  let resolvedSponsor: { sponsorCode: string; sponsorUid: string } | null = null;
  if (!player.sponsorId && cleanSponsorInput) {
    resolvedSponsor = await resolveInviteCodeToSponsor(cleanSponsorInput);
    if (!resolvedSponsor && isPaidPlan) {
      return {
        ok: false,
        error: `Sponsor ID "${cleanSponsorInput}" was not found in RGS. Check the ID or switch to Free Gaming Pass.`,
      };
    }
    if (resolvedSponsor && resolvedSponsor.sponsorUid === player.uid) {
      return { ok: false, error: 'You cannot use your own User ID as Sponsor ID.' };
    }
  }

  const newUsernameLower = cleanUsername.toLowerCase();
  if (newUsernameLower === player.playerCode.toLowerCase() || newUsernameLower === player.roomId) {
    return { ok: false, error: 'Username cannot match your User ID or Room ID.' };
  }

  const phoneKey = await computeContactHandleKey('phoneHash', cleanPhone);
  const emailKey = await computeContactHandleKey('emailHash', cleanEmail);
  const oldPhoneKey = priv?.phone ? await computeContactHandleKey('phoneHash', priv.phone) : '';
  const oldEmailKey = priv?.email ? await computeContactHandleKey('emailHash', priv.email) : '';

  try {
    await runTransaction(db, async (tx) => {
      const playerRef = doc(db, 'players', player.uid);
      const privRef = doc(db, 'users_private', player.uid);
      const [playerSnap, privSnap] = await Promise.all([
        tx.get(playerRef),
        tx.get(privRef),
      ]);

      // 1. Check username uniqueness
      const uSnap =
        newUsernameLower !== player.usernameLower
          ? await tx.get(doc(db, 'unique_handles', newUsernameLower))
          : null;
      if (uSnap && uSnap.exists() && uSnap.data().ownerUid !== player.uid) {
        throw new Error('USERNAME_TAKEN');
      }

      // 2. Check phone uniqueness globally
      const pSnap = await tx.get(doc(db, 'unique_handles', phoneKey));
      if (pSnap.exists() && pSnap.data().ownerUid !== player.uid) {
        throw new Error('PHONE_TAKEN');
      }

      // 3. Check email uniqueness globally
      const eSnap = await tx.get(doc(db, 'unique_handles', emailKey));
      if (eSnap.exists() && eSnap.data().ownerUid !== player.uid) {
        throw new Error('EMAIL_TAKEN');
      }

      const oldUSnap =
        newUsernameLower !== player.usernameLower && player.usernameLower
          ? await tx.get(doc(db, 'unique_handles', player.usernameLower))
          : null;
      const oldPSnap =
        oldPhoneKey && oldPhoneKey !== phoneKey
          ? await tx.get(doc(db, 'unique_handles', oldPhoneKey))
          : null;
      const oldESnap =
        oldEmailKey && oldEmailKey !== emailKey
          ? await tx.get(doc(db, 'unique_handles', oldEmailKey))
          : null;

      // Release old username/phone/email handles if changed
      if (oldUSnap && oldUSnap.exists() && oldUSnap.data().ownerUid === player.uid && oldUSnap.data().kind === 'username') {
        tx.delete(doc(db, 'unique_handles', player.usernameLower));
      }
      if (oldPSnap && oldPSnap.exists() && oldPSnap.data().ownerUid === player.uid && oldPSnap.data().kind === 'phoneHash') {
        tx.delete(doc(db, 'unique_handles', oldPhoneKey));
      }
      if (oldESnap && oldESnap.exists() && oldESnap.data().ownerUid === player.uid && oldESnap.data().kind === 'emailHash') {
        tx.delete(doc(db, 'unique_handles', oldEmailKey));
      }

      if (!pSnap.exists()) {
        tx.set(doc(db, 'unique_handles', phoneKey), {
          key: phoneKey,
          kind: 'phoneHash',
          ownerUid: player.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (!eSnap.exists()) {
        tx.set(doc(db, 'unique_handles', emailKey), {
          key: emailKey,
          kind: 'emailHash',
          ownerUid: player.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (uSnap && !uSnap.exists()) {
        tx.set(doc(db, 'unique_handles', newUsernameLower), {
          key: newUsernameLower,
          kind: 'username',
          ownerUid: player.uid,
          createdAt: serverTimestamp(),
        });
      }

      const finalSponsorCode =
        player.sponsorId || (resolvedSponsor ? resolvedSponsor.sponsorCode : '');

      const repairPatch = playerSnap.exists()
        ? buildCoreRepairPatch(
            playerSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            player.uid
          )
        : {};

      if (playerSnap.exists()) {
        tx.update(playerRef, {
          ...repairPatch,
          displayName: cleanName,
          username: cleanUsername,
          usernameLower: newUsernameLower,
          gender: form.gender,
          ...(finalSponsorCode && !player.sponsorId ? { sponsorId: finalSponsorCode } : {}),
          country: (cleanCity || player.country || 'India').slice(0, 40),
          accountType: isPaidPlan ? 'earning_plan' : 'free_gaming',
          selectedPlanId: 'free_gaming',
          requestedPlanId: isPaidPlan ? plan.id : '',
          approvalStatus: isPaidPlan ? 'pending' : 'active',
          registrationCompleted: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(playerRef, {
          ...player,
          uid: player.uid,
          displayName: cleanName,
          username: cleanUsername,
          usernameLower: newUsernameLower,
          gender: form.gender,
          sponsorId: finalSponsorCode || player.sponsorId || '',
          country: (cleanCity || player.country || 'India').slice(0, 40),
          accountType: isPaidPlan ? 'earning_plan' : 'free_gaming',
          selectedPlanId: 'free_gaming',
          requestedPlanId: isPaidPlan ? plan.id : '',
          approvalStatus: isPaidPlan ? 'pending' : 'active',
          registrationCompleted: true,
          role: 'user',
          isMuted: false,
          isBanned: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const existingPrivData = privSnap.exists()
        ? (privSnap.data() as Record<string, unknown>)
        : {};
      tx.set(privRef, {
        uid: player.uid,
        email: cleanEmail,
        phone: cleanPhone,
        upiAddress: cleanUpi,
        paymentRef: cleanPayRef,
        fullName: cleanName,
        cityState: cleanCity,
        sponsorInput: finalSponsorCode || cleanSponsorInput,
        registrationSource: 'rgs_gateway',
        notificationPrefs:
          existingPrivData.notificationPrefs && typeof existingPrivData.notificationPrefs === 'object'
            ? existingPrivData.notificationPrefs
            : DEFAULT_NOTIFICATION_PREFS,
        encryptedSyncBlob:
          typeof existingPrivData.encryptedSyncBlob === 'string'
            ? existingPrivData.encryptedSyncBlob.slice(0, 7900)
            : '',
        updatedAt: serverTimestamp(),
      });
    });

    if (resolvedSponsor && resolvedSponsor.sponsorUid !== player.uid && !player.sponsorId) {
      try {
        await updateDoc(doc(db, 'players', resolvedSponsor.sponsorUid), {
          inviteCount: increment(1),
          activeness: increment(40),
          charm: increment(25),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'USERNAME_TAKEN') {
        return { ok: false, error: 'This Username is already taken. Please choose another unique username.' };
      }
      if (err.message === 'PHONE_TAKEN') {
        return { ok: false, error: 'This Mobile Number is already registered to another RGS account!' };
      }
      if (err.message === 'EMAIL_TAKEN') {
        return { ok: false, error: 'This Email Address is already linked to another RGS account!' };
      }
    }
    handleFirestoreError(err, OperationType.WRITE, `players/${player.uid}`);
  }
}

export async function requestPlanUpgrade(
  player: PlayerProfile,
  priv: PlayerPrivateInfo | null,
  params: {
    planId: RgsPlanId;
    upiAddress: string;
    paymentRef: string;
    phone?: string;
    sponsorInput?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const plan = RGS_PLANS_CATALOG.find((p) => p.id === params.planId);
  if (!plan || plan.id === 'free_gaming') {
    return { ok: false, error: 'Select an RGS Earning Plan (Plan 01 – Plan 07) to upgrade.' };
  }
  const cleanUpi = params.upiAddress.trim().slice(0, 120);
  const cleanRef = params.paymentRef.trim().slice(0, 80);
  const cleanPhone = (params.phone || priv?.phone || '').replace(/\D/g, '').slice(0, 15);
  const cleanSponsor = (params.sponsorInput || '').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);

  if (cleanUpi.length < 5) {
    return { ok: false, error: 'Please fill your exact UPI ID / Payment Received Address accurately.' };
  }
  if (cleanRef.length < 4) {
    return { ok: false, error: 'Please enter your Payment UTR / Transaction Reference ID.' };
  }
  if (cleanPhone.length < 10) {
    return { ok: false, error: 'Please enter a valid 10+ digit Mobile Number.' };
  }

  let resolvedSponsor: { sponsorCode: string; sponsorUid: string } | null = null;
  if (!player.sponsorId && cleanSponsor) {
    resolvedSponsor = await resolveInviteCodeToSponsor(cleanSponsor);
    if (!resolvedSponsor) {
      return { ok: false, error: `Sponsor ID "${cleanSponsor}" was not found in RGS.` };
    }
  }

  const phoneKey = await computeContactHandleKey('phoneHash', cleanPhone);
  const oldPhoneKey = priv?.phone ? await computeContactHandleKey('phoneHash', priv.phone) : '';

  try {
    await runTransaction(db, async (tx) => {
      const playerRef = doc(db, 'players', player.uid);
      const privRef = doc(db, 'users_private', player.uid);
      const [playerSnap, privSnap, pSnap] = await Promise.all([
        tx.get(playerRef),
        tx.get(privRef),
        tx.get(doc(db, 'unique_handles', phoneKey)),
      ]);
      if (pSnap.exists() && pSnap.data().ownerUid !== player.uid) {
        throw new Error('PHONE_TAKEN');
      }
      const oldPSnap =
        oldPhoneKey && oldPhoneKey !== phoneKey
          ? await tx.get(doc(db, 'unique_handles', oldPhoneKey))
          : null;
      if (oldPSnap && oldPSnap.exists() && oldPSnap.data().ownerUid === player.uid && oldPSnap.data().kind === 'phoneHash') {
        tx.delete(doc(db, 'unique_handles', oldPhoneKey));
      }
      if (!pSnap.exists()) {
        tx.set(doc(db, 'unique_handles', phoneKey), {
          key: phoneKey,
          kind: 'phoneHash',
          ownerUid: player.uid,
          createdAt: serverTimestamp(),
        });
      }

      const repairPatch = playerSnap.exists()
        ? buildCoreRepairPatch(
            playerSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            player.uid
          )
        : {};

      tx.update(playerRef, {
        ...repairPatch,
        accountType: 'earning_plan',
        requestedPlanId: plan.id,
        approvalStatus: 'pending',
        ...(resolvedSponsor && !player.sponsorId ? { sponsorId: resolvedSponsor.sponsorCode } : {}),
        updatedAt: serverTimestamp(),
      });

      const existingPriv = privSnap.exists() ? (privSnap.data() as Record<string, unknown>) : {};
      tx.set(
        privRef,
        {
          uid: player.uid,
          email:
            typeof existingPriv.email === 'string'
              ? existingPriv.email.slice(0, 120)
              : (priv?.email || auth.currentUser?.email || '').slice(0, 120),
          notificationPrefs:
            existingPriv.notificationPrefs && typeof existingPriv.notificationPrefs === 'object'
              ? existingPriv.notificationPrefs
              : DEFAULT_NOTIFICATION_PREFS,
          encryptedSyncBlob:
            typeof existingPriv.encryptedSyncBlob === 'string'
              ? existingPriv.encryptedSyncBlob.slice(0, 7900)
              : '',
          phone: cleanPhone,
          upiAddress: cleanUpi,
          paymentRef: cleanRef,
          sponsorInput: player.sponsorId || resolvedSponsor?.sponsorCode || cleanSponsor,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    });

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'PHONE_TAKEN') {
      return { ok: false, error: 'This Mobile Number is already linked to another RGS account.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

export async function saveFullProfileAndContactDetails(
  player: PlayerProfile,
  priv: PlayerPrivateInfo | null,
  updates: {
    phone: string;
    upiAddress: string;
    cityState: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const cleanPhone = updates.phone.replace(/\D/g, '').slice(0, 15);
  const cleanUpi = updates.upiAddress.trim().slice(0, 120);
  const cleanCity = updates.cityState.trim().slice(0, 80);

  if (cleanPhone && cleanPhone.length < 10) {
    return { ok: false, error: 'Phone number must be at least 10 digits.' };
  }

  try {
    const privRef = doc(db, 'users_private', player.uid);
    if (cleanPhone) {
      const phoneKey = await computeContactHandleKey('phoneHash', cleanPhone);
      const oldPhoneKey = priv?.phone ? await computeContactHandleKey('phoneHash', priv.phone) : '';
      await runTransaction(db, async (tx) => {
        const [privSnap, pSnap] = await Promise.all([
          tx.get(privRef),
          tx.get(doc(db, 'unique_handles', phoneKey)),
        ]);
        if (pSnap.exists() && pSnap.data().ownerUid !== player.uid) {
          throw new Error('PHONE_TAKEN');
        }
        if (oldPhoneKey && oldPhoneKey !== phoneKey) {
          const oldPSnap = await tx.get(doc(db, 'unique_handles', oldPhoneKey));
          if (oldPSnap.exists() && oldPSnap.data().ownerUid === player.uid && oldPSnap.data().kind === 'phoneHash') {
            tx.delete(doc(db, 'unique_handles', oldPhoneKey));
          }
        }
        if (!pSnap.exists()) {
          tx.set(doc(db, 'unique_handles', phoneKey), {
            key: phoneKey,
            kind: 'phoneHash',
            ownerUid: player.uid,
            createdAt: serverTimestamp(),
          });
        }
        const existingPriv = privSnap.exists() ? (privSnap.data() as Record<string, unknown>) : {};
        tx.set(
          privRef,
          {
            uid: player.uid,
            email:
              typeof existingPriv.email === 'string'
                ? existingPriv.email.slice(0, 120)
                : (priv?.email || auth.currentUser?.email || '').slice(0, 120),
            notificationPrefs:
              existingPriv.notificationPrefs && typeof existingPriv.notificationPrefs === 'object'
                ? existingPriv.notificationPrefs
                : DEFAULT_NOTIFICATION_PREFS,
            encryptedSyncBlob:
              typeof existingPriv.encryptedSyncBlob === 'string'
                ? existingPriv.encryptedSyncBlob.slice(0, 7900)
                : '',
            phone: cleanPhone,
            upiAddress: cleanUpi,
            cityState: cleanCity,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      });
    } else {
      const privSnap = await getDoc(privRef).catch(() => null);
      const existingPriv = privSnap?.exists() ? (privSnap.data() as Record<string, unknown>) : {};
      await setDoc(
        privRef,
        {
          uid: player.uid,
          email:
            typeof existingPriv.email === 'string'
              ? existingPriv.email.slice(0, 120)
              : (priv?.email || auth.currentUser?.email || '').slice(0, 120),
          notificationPrefs:
            existingPriv.notificationPrefs && typeof existingPriv.notificationPrefs === 'object'
              ? existingPriv.notificationPrefs
              : DEFAULT_NOTIFICATION_PREFS,
          encryptedSyncBlob:
            typeof existingPriv.encryptedSyncBlob === 'string'
              ? existingPriv.encryptedSyncBlob.slice(0, 7900)
              : '',
          upiAddress: cleanUpi,
          cityState: cleanCity,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'PHONE_TAKEN') {
      return { ok: false, error: 'That phone number is already registered by another RGS member.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `users_private/${player.uid}`);
  }
}

export async function adminApproveOrRejectUserPlan(
  target: PlayerProfile,
  decision: 'approve' | 'reject',
  targetPlanId: RgsPlanId,
  adminNote = ''
): Promise<void> {
  const plan = RGS_PLANS_CATALOG.find((p) => p.id === targetPlanId) || RGS_PLANS_CATALOG[0];
  const playerRef = doc(db, 'players', target.uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      const repairPatch = snap.exists()
        ? buildCoreRepairPatch(
            snap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            target.uid,
            true
          )
        : {};

      if (decision === 'approve') {
        tx.update(playerRef, {
          ...repairPatch,
          approvalStatus: 'active',
          accountType: plan.id === 'free_gaming' ? 'free_gaming' : 'earning_plan',
          selectedPlanId: plan.id.slice(0, 24),
          requestedPlanId: '',
          registrationCompleted: true,
          adminNote: adminNote.trim().slice(0, 200) || `Approved ${plan.code} (${plan.name})`,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'notifications', target.uid, 'items', `plan_ok_${Date.now()}`), {
          uid: target.uid,
          title: `RGS ${plan.code} Approved!`,
          body: `Your ${plan.name} (₹${plan.priceInr}) has been verified and activated by RAINAKSH GAMING SYSTEM (RGS) Admin.`,
          category: 'system',
          read: false,
          createdAt: serverTimestamp(),
        });
      } else {
        tx.update(playerRef, {
          ...repairPatch,
          approvalStatus: 'rejected',
          adminNote:
            adminNote.trim().slice(0, 200) ||
            'Payment verification failed. Please update your UTR / UPI details and re-submit.',
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'notifications', target.uid, 'items', `plan_rej_${Date.now()}`), {
          uid: target.uid,
          title: `RGS ${plan.code} Verification Needed`,
          body:
            adminNote.trim().slice(0, 200) ||
            'Your plan payment could not be verified. Open Profile to check details or re-submit.',
          category: 'system',
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${target.uid}`);
  }
}

export async function adminUpdateUserRecord(
  targetUid: string,
  playerUpdates: {
    displayName: string;
    bio: string;
    coins: number;
    approvalStatus: 'active' | 'pending' | 'rejected';
    selectedPlanId: string;
    accountType: 'free_gaming' | 'earning_plan';
    adminNote: string;
    isMuted: boolean;
    isBanned: boolean;
  },
  privateUpdates: {
    phone: string;
    upiAddress: string;
    cityState: string;
    paymentRef: string;
    fullName: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const cleanPhone = privateUpdates.phone.replace(/\D/g, '').slice(0, 15);
  if (cleanPhone && cleanPhone.length < 10) {
    return { ok: false, error: 'Mobile number must be at least 10 digits or left blank.' };
  }

  const newPhoneKey = cleanPhone ? await computeContactHandleKey('phoneHash', cleanPhone) : '';
  const playerRef = doc(db, 'players', targetUid);

  try {
    await runTransaction(db, async (tx) => {
      const privRef = doc(db, 'users_private', targetUid);
      const [playerSnap, privSnap] = await Promise.all([tx.get(playerRef), tx.get(privRef)]);
      const existingPhone = privSnap.exists() ? String(privSnap.data().phone || '') : '';
      const oldPhoneKey =
        existingPhone && existingPhone.replace(/\D/g, '').length >= 10
          ? await computeContactHandleKey('phoneHash', existingPhone)
          : '';

      const newPhoneSnap = newPhoneKey
        ? await tx.get(doc(db, 'unique_handles', newPhoneKey))
        : null;
      if (newPhoneSnap && newPhoneSnap.exists() && newPhoneSnap.data().ownerUid !== targetUid) {
        throw new Error('PHONE_TAKEN');
      }

      const oldPhoneSnap =
        oldPhoneKey && oldPhoneKey !== newPhoneKey
          ? await tx.get(doc(db, 'unique_handles', oldPhoneKey))
          : null;

      if (
        oldPhoneSnap &&
        oldPhoneSnap.exists() &&
        oldPhoneSnap.data().ownerUid === targetUid &&
        oldPhoneSnap.data().kind === 'phoneHash'
      ) {
        tx.delete(doc(db, 'unique_handles', oldPhoneKey));
      }

      if (newPhoneKey && newPhoneSnap && !newPhoneSnap.exists()) {
        tx.set(doc(db, 'unique_handles', newPhoneKey), {
          key: newPhoneKey,
          kind: 'phoneHash',
          ownerUid: targetUid,
          createdAt: serverTimestamp(),
        });
      }

      const repairPatch = playerSnap.exists()
        ? buildCoreRepairPatch(
            playerSnap.data() as Partial<PlayerProfile> & Record<string, unknown>,
            undefined,
            targetUid,
            true
          )
        : {};

      tx.update(playerRef, {
        ...repairPatch,
        displayName: playerUpdates.displayName.trim().slice(0, 40) || 'Player',
        bio: playerUpdates.bio.trim().slice(0, 200),
        coins: Math.max(0, Math.round(playerUpdates.coins || 0)),
        approvalStatus: playerUpdates.approvalStatus,
        selectedPlanId: playerUpdates.selectedPlanId.slice(0, 24),
        requestedPlanId:
          playerUpdates.approvalStatus === 'pending'
            ? playerUpdates.selectedPlanId.slice(0, 24)
            : '',
        accountType: playerUpdates.accountType,
        registrationCompleted: true,
        adminNote: playerUpdates.adminNote.trim().slice(0, 200),
        isMuted: playerUpdates.isMuted,
        isBanned: playerUpdates.isBanned,
        updatedAt: serverTimestamp(),
      });

      if (privSnap.exists()) {
        const pd = privSnap.data() as Record<string, unknown>;
        tx.update(privRef, {
          email: typeof pd.email === 'string' ? pd.email.slice(0, 120) : '',
          notificationPrefs:
            pd.notificationPrefs && typeof pd.notificationPrefs === 'object'
              ? pd.notificationPrefs
              : DEFAULT_NOTIFICATION_PREFS,
          encryptedSyncBlob:
            typeof pd.encryptedSyncBlob === 'string' ? pd.encryptedSyncBlob.slice(0, 7900) : '',
          phone: cleanPhone,
          upiAddress: privateUpdates.upiAddress.trim().slice(0, 120),
          cityState: privateUpdates.cityState.trim().slice(0, 80),
          paymentRef: privateUpdates.paymentRef.trim().slice(0, 80),
          fullName: privateUpdates.fullName.trim().slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(privRef, {
          uid: targetUid,
          email: '',
          phone: cleanPhone,
          upiAddress: privateUpdates.upiAddress.trim().slice(0, 120),
          cityState: privateUpdates.cityState.trim().slice(0, 80),
          paymentRef: privateUpdates.paymentRef.trim().slice(0, 80),
          fullName: privateUpdates.fullName.trim().slice(0, 80),
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
          encryptedSyncBlob: '',
          updatedAt: serverTimestamp(),
        });
      }
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'PHONE_TAKEN') {
      return {
        ok: false,
        error: 'Duplicate blocked: this Mobile Number is already registered to another RGS user.',
      };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${targetUid}`);
  }
}

export async function saveRgsSystemConfig(config: RgsSystemConfig): Promise<void> {
  const cleanAboutPhoto = (config.aboutPhotoDataUrl || '').trim();
  if (cleanAboutPhoto.length > 248000) {
    throw new Error('About Us photo is too large. Please pick an image under 240KB.');
  }
  try {
    await setDoc(doc(db, 'system_config', 'rgs_platform'), {
      welcomeTitle: config.welcomeTitle.trim().slice(0, 120) || 'Welcome to RAINAKSH GAMING SYSTEM (RGS)',
      welcomeMessage: config.welcomeMessage.trim().slice(0, 600) || 'Play & connect on RGS.',
      noticeBanner: (config.noticeBanner || '').trim().slice(0, 300),
      officialUpiId: (config.officialUpiId || '').trim().slice(0, 120),
      supportContact: (config.supportContact || '').trim().slice(0, 120),
      telegramUsername: (config.telegramUsername || '').trim().slice(0, 64),
      telegramUrl: (config.telegramUrl || '').trim().slice(0, 200),
      officeAddress: (config.officeAddress || '').trim().slice(0, 200),
      aboutTitle: (config.aboutTitle || '').trim().slice(0, 120),
      aboutDescription: (config.aboutDescription || '').trim().slice(0, 1200),
      aboutPhotoDataUrl: cleanAboutPhoto,
      adminDisplayName: (config.adminDisplayName || '').trim().slice(0, 60),
      companyTagline: (config.companyTagline || '').trim().slice(0, 120),
      registrationSheetId: (config.registrationSheetId || '').trim().slice(0, 128),
      registrationSheetUrl: (config.registrationSheetUrl || '').trim().slice(0, 260),
      registrationSheetAutoExport: config.registrationSheetAutoExport !== false,
      registrationSheetLastSyncIso: (config.registrationSheetLastSyncIso || '').trim().slice(0, 64),
      allowRegistrations: Boolean(config.allowRegistrations),
      allowFreeGaming: Boolean(config.allowFreeGaming),
      allowEarningPlans: Boolean(config.allowEarningPlans),
      maintenanceMode: Boolean(config.maintenanceMode),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_config/rgs_platform');
  }
}

export async function toggleWatchRoomNotification(
  player: PlayerProfile,
  targetRoomId: string
): Promise<{ watched: boolean }> {
  const cleanRoomId = targetRoomId.replace(/\D/g, '').slice(0, 8);
  const current = Array.isArray(player.watchedRoomIds) ? player.watchedRoomIds : [];
  const exists = current.includes(cleanRoomId);
  const next = exists
    ? current.filter((id) => id !== cleanRoomId)
    : Array.from(new Set([...current, cleanRoomId])).slice(-30);
  await safeUpdatePlayerDoc(player.uid, { watchedRoomIds: next });
  return { watched: !exists };
}
