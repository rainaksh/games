import {
  doc,
  increment,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import { buildCoreRepairPatch, safeUpdatePlayerDoc } from './playerService';
import {
  BFF_AUCTION_COST,
  BFF_GUARD_THRESHOLD,
  BFF_SLOT_COSTS,
  BffBond,
  BffType,
  CatalogGiftDefinition,
  computeCharmForGift,
  computeLevelFromExp,
  computeStarsForCount,
  EXTENDED_SHOP_CATALOG,
  ExtendedShopItem,
  FULL_GIFT_CATALOG,
  GiftRecord,
  GiftWallEntry,
  GuardLink,
  PlayerProfile,
  StarMilestoneDefinition,
  TokenCurrencyPack,
} from '../types/ioisplay';
import { recordDailyActivity } from '../utils/dailyActivityTracker';

export interface SendCatalogGiftResult {
  ok: boolean;
  error?: string;
  goldReward?: number;
  charmDelta?: number;
  starsEarned?: number;
  guardDelta?: number;
  comboCashback?: number;
  cashbackRatePct?: number;
  comboMessage?: string;
  surpriseMessage?: string;
}

/**
 * Send any gift from FULL_GIFT_CATALOG to a player's Gift Wall (publicly or privately).
 * Enforces:
 * - 5 Gold = 1 Charm (Poop = -5 Charm; Mutation Potion = special gold/aura surprise)
 * - Gifts >= 100 Gold total grant recipient up to 5x Gold reward
 * - Up to 3 stars per gift (1-9 = 1★, 10-29 = 2★, 30+ = 3★)
 * - Send it Privately: updates Charm & Gift Wall, does NOT increase Guard, hidden from public gift records
 * - Upper-right top sender tracking (most recent sender wins ties)
 */
export async function sendCatalogGift(params: {
  sender: PlayerProfile;
  recipient: PlayerProfile;
  gift: CatalogGiftDefinition;
  quantity: number;
  isPrivate: boolean;
  roomId?: string;
  isComboStreak?: boolean;
}): Promise<SendCatalogGiftResult> {
  const { sender, recipient, gift, quantity, isPrivate, roomId = '', isComboStreak = false } = params;
  const qty = Math.max(1, Math.min(99, Math.floor(quantity)));
  const totalGold = gift.costCoins * qty;

  if (sender.isMuted) {
    return { ok: false, error: 'Your account is currently muted.' };
  }
  if (sender.coins < totalGold) {
    return {
      ok: false,
      error: `Need ${totalGold.toLocaleString()} Coins (you have ${sender.coins.toLocaleString()}).`,
    };
  }

  const charmDelta = computeCharmForGift(gift, qty);

  // Combo Cashback: x30+ -> 25%, x10-29 -> 15%, x2-9 or rapid streak -> 10% coins returned!
  let cashbackRatePct = 0;
  if (qty >= 30) cashbackRatePct = 25;
  else if (qty >= 10) cashbackRatePct = 15;
  else if (qty >= 2 || isComboStreak) cashbackRatePct = 10;

  const comboCashback =
    cashbackRatePct > 0 ? Math.max(1, Math.round((totalGold * cashbackRatePct) / 100)) : 0;

  // Gifts worth 100 Gold or more can grant recipient Gold up to 5x value
  let goldReward = 0;
  if (totalGold >= 100) {
    const roll = Math.random();
    const multiplier =
      roll > 0.96
        ? 5
        : roll > 0.85
          ? 2.5
          : roll > 0.65
            ? 1.5
            : roll > 0.35
              ? 0.8
              : 0.4;
    goldReward = Math.max(10, Math.round(totalGold * multiplier));
  } else if (gift.id === 'mutation_potion') {
    goldReward = Math.round(totalGold * 2);
  }

  // Send it Privately: increases Charm, does NOT increase Guard, does not appear in public Recent Gifts
  const guardDelta = !isPrivate && sender.uid !== recipient.uid ? Math.max(1, Math.floor(totalGold / 10)) : 0;

  const senderRef = doc(db, 'players', sender.uid);
  const recipientRef = doc(db, 'players', recipient.uid);
  const giftWallRef = doc(db, 'players', recipient.uid, 'gift_wall', gift.id);
  const recordId = `gr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const recordRef = doc(db, 'gift_records', recordId);
  const guardDocId = `${sender.uid}_${recipient.uid}`;
  const guardRef = doc(db, 'guards', guardDocId);
  let activePath = `players/${recipient.uid}/gift_wall/${gift.id}`;

  try {
    const txOut = await runTransaction(db, async (tx) => {
      activePath = `players/${sender.uid}`;
      const senderSnap = await tx.get(senderRef);
      if (!senderSnap.exists()) throw new Error('SENDER_MISSING');
      const freshSender = senderSnap.data() as PlayerProfile;
      const senderCoins = Math.max(0, Math.floor(Number(freshSender.coins) || 0));
      if (senderCoins < totalGold) throw new Error('INSUFFICIENT_COINS');

      const selfGift = sender.uid === recipient.uid;
      activePath = `players/${recipient.uid}`;
      const recipientSnap = selfGift ? senderSnap : await tx.get(recipientRef);
      if (!recipientSnap.exists()) throw new Error('RECIPIENT_MISSING');
      const freshRecipient = recipientSnap.data() as PlayerProfile;

      activePath = `players/${recipient.uid}/gift_wall/${gift.id}`;
      const wallSnap = await tx.get(giftWallRef);
      const existingWall = wallSnap.exists() ? (wallSnap.data() as GiftWallEntry) : null;

      activePath = `guards/${guardDocId}`;
      const guardSnap = guardDelta > 0 ? await tx.get(guardRef) : null;
      const existingGuard = guardSnap && guardSnap.exists() ? (guardSnap.data() as GuardLink) : null;

      // Also check if room exists when sending inside a Voice Room
      const roomRef = roomId ? doc(db, 'rooms', roomId) : null;
      const roomSnap = roomRef ? await tx.get(roomRef) : null;

      const prevCount = Math.max(0, Math.floor(Number(existingWall?.totalCount) || 0));
      const nextCount = prevCount + qty;
      const prevStars = Math.max(0, Math.floor(Number(existingWall?.stars) || 0));
      const nextStars = computeStarsForCount(nextCount);
      const starDiff = Math.max(0, nextStars - prevStars);

      // Upper-right top sender tracking (most recent sender wins ties)
      const existingTopCoins = Math.max(0, Math.floor(Number(existingWall?.topSenderCoins) || 0));
      const winsTopSender = totalGold >= existingTopCoins || !existingWall;

      const expGain = Math.max(5, Math.floor(totalGold / 5));
      const activenessGain = Math.max(3, Math.floor(totalGold / 12));

      const senderNameSafe = (freshSender.displayName || freshSender.username || 'Player').trim().slice(0, 40) || 'Player';
      const senderCodeSafe = (freshSender.playerCode || 'PLAYERRK00').slice(0, 16);
      const senderFrameSafe = (freshSender.activeFrame || 'frame_bronze').slice(0, 32);
      const recipientNameSafe = (freshRecipient.displayName || freshRecipient.username || 'Player').trim().slice(0, 40) || 'Player';
      const recipientCodeSafe = (freshRecipient.playerCode || 'PLAYERRK00').slice(0, 16);
      const recipientFrameSafe = (freshRecipient.activeFrame || 'frame_bronze').slice(0, 32);

      const senderRepair = buildCoreRepairPatch(
        freshSender as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        sender.uid
      );

      if (selfGift) {
        activePath = `players/${sender.uid}`;
        const nextSelfExp = Math.max(0, Math.floor(Number(freshSender.exp) || 0)) + expGain;
        tx.update(senderRef, {
          ...senderRepair,
          coins: Math.max(0, senderCoins - totalGold + goldReward + comboCashback),
          exp: nextSelfExp,
          level: computeLevelFromExp(nextSelfExp),
          charm: Math.max(0, Math.floor(Number(freshSender.charm) || 0) + charmDelta),
          activeness: Math.max(0, Math.floor(Number(freshSender.activeness) || 0)) + activenessGain,
          totalCoinsGifted: Math.max(0, Math.floor(Number(freshSender.totalCoinsGifted) || 0)) + totalGold,
          giftsSentCount: Math.max(0, Math.floor(Number(freshSender.giftsSentCount) || 0)) + qty,
          giftsReceivedCount: Math.max(0, Math.floor(Number(freshSender.giftsReceivedCount) || 0)) + qty,
          giftStarsTotal: Math.max(0, Math.floor(Number(freshSender.giftStarsTotal) || 0)) + starDiff,
          updatedAt: serverTimestamp(),
        });
      } else {
        activePath = `players/${sender.uid}`;
        const nextSenderExp = Math.max(0, Math.floor(Number(freshSender.exp) || 0)) + expGain;
        tx.update(senderRef, {
          ...senderRepair,
          coins: Math.max(0, senderCoins - totalGold + comboCashback),
          exp: nextSenderExp,
          level: computeLevelFromExp(nextSenderExp),
          activeness: Math.max(0, Math.floor(Number(freshSender.activeness) || 0)) + activenessGain,
          totalCoinsGifted: Math.max(0, Math.floor(Number(freshSender.totalCoinsGifted) || 0)) + totalGold,
          giftsSentCount: Math.max(0, Math.floor(Number(freshSender.giftsSentCount) || 0)) + qty,
          updatedAt: serverTimestamp(),
        });

        activePath = `players/${recipient.uid}`;
        tx.update(recipientRef, {
          coins: Math.max(0, Math.floor(Number(freshRecipient.coins) || 0)) + goldReward,
          charm: Math.max(0, Math.floor(Number(freshRecipient.charm) || 0) + charmDelta),
          activeness: Math.max(0, Math.floor(Number(freshRecipient.activeness) || 0)) + Math.max(1, Math.floor(activenessGain / 2)),
          giftsReceivedCount: Math.max(0, Math.floor(Number(freshRecipient.giftsReceivedCount) || 0)) + qty,
          giftStarsTotal: Math.max(0, Math.floor(Number(freshRecipient.giftStarsTotal) || 0)) + starDiff,
          updatedAt: serverTimestamp(),
        });
      }

      activePath = `players/${recipient.uid}/gift_wall/${gift.id}`;
      const wallPayload = {
        giftId: gift.id,
        totalCount: nextCount,
        stars: nextStars,
        topSenderUid: winsTopSender ? freshSender.uid : existingWall!.topSenderUid,
        topSenderName: winsTopSender ? senderNameSafe : (existingWall!.topSenderName || senderNameSafe).slice(0, 40),
        topSenderCode: winsTopSender ? senderCodeSafe : (existingWall!.topSenderCode || senderCodeSafe).slice(0, 16),
        topSenderCoins: winsTopSender ? totalGold : existingTopCoins,
        lastSenderUid: freshSender.uid,
        lastSenderName: senderNameSafe,
        updatedAt: serverTimestamp(),
      };
      if (wallSnap.exists()) {
        tx.update(giftWallRef, wallPayload);
      } else {
        tx.set(giftWallRef, wallPayload);
      }

      // Immutable Gift Record
      activePath = `gift_records/${recordId}`;
      tx.set(recordRef, {
        senderUid: freshSender.uid,
        senderName: senderNameSafe,
        senderCode: senderCodeSafe,
        senderFrame: senderFrameSafe,
        recipientUid: freshRecipient.uid,
        recipientName: recipientNameSafe,
        recipientCode: recipientCodeSafe,
        giftId: gift.id.slice(0, 40),
        giftName: gift.name.slice(0, 60),
        quantity: qty,
        totalGold,
        charmDelta,
        goldReward,
        guardDelta,
        isPrivate,
        roomId: roomId.slice(0, 16),
        createdAt: serverTimestamp(),
      } satisfies Omit<GiftRecord, 'id'>);

      // Public gifts build Guard link
      if (guardDelta > 0) {
        activePath = `guards/${guardDocId}`;
        const nextGuardPts = Math.max(0, Math.floor(Number(existingGuard?.guardPoints) || 0)) + guardDelta;
        const guardPayload = {
          supporterUid: freshSender.uid,
          supporterName: senderNameSafe,
          supporterCode: senderCodeSafe,
          supporterFrame: senderFrameSafe,
          targetUid: freshRecipient.uid,
          targetName: recipientNameSafe,
          targetCode: recipientCodeSafe,
          targetFrame: recipientFrameSafe,
          guardPoints: nextGuardPts,
          isBffUnlocked: nextGuardPts >= BFF_GUARD_THRESHOLD || Boolean(existingGuard?.isBffUnlocked),
          updatedAt: serverTimestamp(),
        } satisfies Omit<GuardLink, 'id'>;

        if (guardSnap && guardSnap.exists()) {
          tx.update(guardRef, guardPayload);
        } else {
          tx.set(guardRef, guardPayload);
        }
      }

      if (roomRef && roomSnap && roomSnap.exists()) {
        activePath = `rooms/${roomId}`;
        const currentRoomCharm = Math.max(0, Math.floor(Number(roomSnap.data().charmTotal) || 0));
        tx.update(roomRef, {
          charmTotal: Math.max(0, currentRoomCharm + Math.max(0, charmDelta)),
          updatedAt: serverTimestamp(),
        });

        if (!isPrivate) {
          const msgId = `gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          activePath = `rooms/${roomId}/messages/${msgId}`;
          const cashbackNote =
            comboCashback > 0
              ? ` · Combo Cashback +${comboCashback.toLocaleString()} Coins (${cashbackRatePct}%) returned!`
              : '';
          tx.set(doc(db, 'rooms', roomId, 'messages', msgId), {
            senderUid: freshSender.uid,
            senderName: senderNameSafe,
            senderCode: senderCodeSafe,
            senderFrame: senderFrameSafe,
            text: `sent ${qty}x ${gift.name} (${charmDelta >= 0 ? `+${charmDelta}` : charmDelta} Charm${goldReward > 0 ? `, +${goldReward} Gold Reward` : ''}) to ${recipientNameSafe}${cashbackNote}`.slice(0, 500),
            type: 'gift',
            giftId: gift.id.slice(0, 32),
            fileName: '',
            fileDataUrl: '',
            createdAt: serverTimestamp(),
          });
        }
      }

      return { starDiff, nextStars };
    });

    recordDailyActivity(sender.uid, 'gift');

    const comboMessage =
      comboCashback > 0
        ? `🎁 Combo Cashback! +${comboCashback.toLocaleString()} Coins (${cashbackRatePct}%) returned to your wallet!`
        : undefined;

    return {
      ok: true,
      goldReward,
      charmDelta,
      starsEarned: txOut.starDiff,
      guardDelta,
      comboCashback,
      cashbackRatePct,
      comboMessage,
      surpriseMessage: gift.surpriseEffectText,
    };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: 'Insufficient Coins for this gift.' };
    }
    if (err instanceof Error && err.message === 'SENDER_MISSING') {
      return { ok: false, error: 'Sender profile missing.' };
    }
    if (err instanceof Error && err.message === 'RECIPIENT_MISSING') {
      return { ok: false, error: 'Recipient profile not found.' };
    }
    handleFirestoreError(err, OperationType.WRITE, activePath);
  }
}

export async function claimStarMilestone(
  player: PlayerProfile,
  milestone: StarMilestoneDefinition
): Promise<{ ok: boolean; error?: string }> {
  const claimed = Array.isArray(player.claimedStarMilestones) ? player.claimedStarMilestones : [];
  if (claimed.includes(milestone.id)) {
    return { ok: false, error: 'Milestone already claimed!' };
  }
  const totalStars = player.giftStarsTotal ?? 0;
  if (totalStars < milestone.starsRequired) {
    return { ok: false, error: `Need ${milestone.starsRequired} Stars on your Gift Wall.` };
  }

  const updates: Record<string, unknown> = {
    claimedStarMilestones: [...claimed, milestone.id].slice(0, 10),
  };
  if (milestone.titleReward) {
    updates.activeTitle = milestone.titleReward.slice(0, 40);
  }
  if (milestone.wallDecorReward) {
    updates.activeWallDecor = milestone.wallDecorReward.slice(0, 40);
  }
  await safeUpdatePlayerDoc(player.uid, updates);
  return { ok: true };
}

export async function equipProfileShowcaseCosmetics(
  uid: string,
  updates: {
    activeTitle?: string;
    activeGiftBadge?: string;
    activeProfileEffect?: string;
    activeChatBubble?: string;
    activeMount?: string;
    activeWallDecor?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.activeTitle !== undefined) payload.activeTitle = updates.activeTitle.slice(0, 40);
  if (updates.activeGiftBadge !== undefined) payload.activeGiftBadge = updates.activeGiftBadge.slice(0, 40);
  if (updates.activeProfileEffect !== undefined) payload.activeProfileEffect = updates.activeProfileEffect.slice(0, 40);
  if (updates.activeChatBubble !== undefined) payload.activeChatBubble = updates.activeChatBubble.slice(0, 40);
  if (updates.activeMount !== undefined) payload.activeMount = updates.activeMount.slice(0, 40);
  if (updates.activeWallDecor !== undefined) payload.activeWallDecor = updates.activeWallDecor.slice(0, 40);

  await safeUpdatePlayerDoc(uid, payload);
}

export async function proposeBffBond(params: {
  from: PlayerProfile;
  to: PlayerProfile;
  bffType: BffType;
  unlockMethod: 'AUCTION_4000' | 'GUARD_1000';
  guardPointsSnapshot: number;
  activeBondsCount: number;
}): Promise<{ ok: boolean; error?: string }> {
  const { from, to, bffType, unlockMethod, guardPointsSnapshot, activeBondsCount } = params;
  if (from.uid === to.uid) {
    return { ok: false, error: 'You cannot pair a BFF slot with yourself.' };
  }

  const unlockedSlots = from.bffSlotsUnlocked ?? 1;
  if (activeBondsCount >= unlockedSlots) {
    return {
      ok: false,
      error: `All ${unlockedSlots} BFF slot(s) are occupied. Unlock another slot first!`,
    };
  }

  if (unlockMethod === 'GUARD_1000' && guardPointsSnapshot < BFF_GUARD_THRESHOLD) {
    return {
      ok: false,
      error: `Reach ${BFF_GUARD_THRESHOLD} Guard with ${to.displayName} (currently ${guardPointsSnapshot}) or bid 4,000 Gold in Voice Room Auction.`,
    };
  }

  const auctionCost = unlockMethod === 'AUCTION_4000' ? BFF_AUCTION_COST : 0;
  if (auctionCost > 0 && from.coins < auctionCost) {
    return {
      ok: false,
      error: `Voice Room BFF Auction requires ${BFF_AUCTION_COST.toLocaleString()} Coins.`,
    };
  }

  const bondId = `bff_${from.uid}_${to.uid}_${Date.now()}`;
  const senderRef = doc(db, 'players', from.uid);
  const bondRef = doc(db, 'bff_bonds', bondId);
  const notifRef = doc(db, 'notifications', to.uid, 'items', `bff_${Date.now()}`);

  try {
    await runTransaction(db, async (tx) => {
      const senderSnap = await tx.get(senderRef);
      if (!senderSnap.exists()) throw new Error('SENDER_MISSING');
      const freshFrom = senderSnap.data() as PlayerProfile;

      if (auctionCost > 0 && freshFrom.coins < auctionCost) {
        throw new Error('INSUFFICIENT_COINS');
      }

      if (auctionCost > 0) {
        const repairPatch = buildCoreRepairPatch(
          freshFrom as unknown as Partial<PlayerProfile> & Record<string, unknown>,
          undefined,
          from.uid
        );
        tx.update(senderRef, {
          ...repairPatch,
          coins: Math.max(0, Math.round((Number(freshFrom.coins) || 0) - auctionCost)),
          charm: Math.max(0, Math.round(Number(freshFrom.charm) || 0)) + 400,
          activeness: Math.max(0, Math.round(Number(freshFrom.activeness) || 0)) + 120,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(bondRef, {
        fromUid: freshFrom.uid,
        fromName: freshFrom.displayName.slice(0, 40),
        fromCode: freshFrom.playerCode,
        fromFrame: freshFrom.activeFrame || 'frame_bronze',
        toUid: to.uid,
        toName: to.displayName.slice(0, 40),
        toCode: to.playerCode,
        toFrame: to.activeFrame || 'frame_bronze',
        participants: [freshFrom.uid, to.uid],
        bffType,
        unlockMethod,
        auctionGoldPaid: auctionCost,
        guardPointsSnapshot: Math.max(0, guardPointsSnapshot),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } satisfies Omit<BffBond, 'id'>);

      tx.set(notifRef, {
        uid: to.uid,
        title: `New ${bffType.replace('_', ' ')} BFF Request`,
        body:
          unlockMethod === 'AUCTION_4000'
            ? `${freshFrom.displayName} won a 4,000 Gold Voice Room Auction to become your BFF!`
            : `${freshFrom.displayName} reached ${guardPointsSnapshot} Guard and requested a BFF bond!`,
        category: 'relationship',
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: 'Insufficient Coins for the 4,000 Gold BFF Auction.' };
    }
    handleFirestoreError(err, OperationType.CREATE, `bff_bonds/${bondId}`);
  }
}

export async function respondBffBond(
  bond: BffBond,
  accept: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bff_bonds', bond.id), {
      status: accept ? 'active' : 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bff_bonds/${bond.id}`);
  }
}

export async function unlockBffSlot(player: PlayerProfile): Promise<{ ok: boolean; error?: string; nextSlots?: number }> {
  const currentSlots = player.bffSlotsUnlocked ?? 1;
  if (currentSlots >= 6) {
    return { ok: false, error: 'Maximum 6 BFF pairing slots unlocked!' };
  }
  const cost = BFF_SLOT_COSTS[currentSlots] ?? 3000;
  if (player.coins < cost) {
    return { ok: false, error: `Need ${cost.toLocaleString()} Coins to unlock BFF Slot #${currentSlots + 1}.` };
  }

  const playerRef = doc(db, 'players', player.uid);
  try {
    const nextSlots = await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) throw new Error('MISSING');
      const fresh = snap.data() as PlayerProfile;
      const cur = fresh.bffSlotsUnlocked ?? 1;
      if (cur >= 6) throw new Error('MAXED');
      const slotCost = BFF_SLOT_COSTS[cur] ?? 3000;
      if (fresh.coins < slotCost) throw new Error('NO_COINS');
      const target = cur + 1;
      const repairPatch = buildCoreRepairPatch(
        fresh as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        player.uid
      );
      tx.update(playerRef, {
        ...repairPatch,
        coins: Math.max(0, Math.round((fresh.coins || 0) - slotCost)),
        bffSlotsUnlocked: target,
        updatedAt: serverTimestamp(),
      });
      return target;
    });
    return { ok: true, nextSlots };
  } catch (err) {
    if (err instanceof Error && err.message === 'MAXED') {
      return { ok: false, error: 'All 6 BFF slots are already unlocked.' };
    }
    if (err instanceof Error && err.message === 'NO_COINS') {
      return { ok: false, error: 'Insufficient Coins to unlock slot.' };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

export async function buyOrEquipExtendedShopItem(
  player: PlayerProfile,
  item: ExtendedShopItem,
  useShards = false
): Promise<{ ok: boolean; error?: string; action?: 'equipped' | 'bought' }> {
  const ownedItems = Array.isArray(player.ownedShopItems) ? player.ownedShopItems : [];
  const ownedFrames = Array.isArray(player.ownedFrames) ? player.ownedFrames : ['frame_bronze'];
  const isEquipableCategory =
    item.tab === 'decorations' || item.subType === 'room_bg';
  const isOwned =
    item.subType === 'frame'
      ? ownedFrames.includes(item.id) || ownedItems.includes(item.id)
      : isEquipableCategory && ownedItems.includes(item.id);

  // Equip if already owned decoration or Voice Room background
  if (isOwned && item.equipKey) {
    await safeUpdatePlayerDoc(player.uid, {
      [item.equipKey]: item.id.slice(0, 40),
    });
    return { ok: true, action: 'equipped' };
  }

  // Handle special consumable items
  if (item.id === 'item_bff_slot_key') {
    const res = await unlockBffSlot(player);
    return { ok: res.ok, error: res.error, action: 'bought' };
  }

  const usesBlueCoins = !useShards && item.currency === 'blueCoins';
  const playerRef = doc(db, 'players', player.uid);
  let familyFundDelta = 0;
  let familyActivenessDelta = 0;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) throw new Error('MISSING');
      const fresh = snap.data() as PlayerProfile;

      if (useShards) {
        const shardCost = item.shardCost ?? 0;
        if (shardCost <= 0) throw new Error('NO_SHARDS_OPTION');
        if ((fresh.cosmeticShards ?? 0) < shardCost) throw new Error('INSUFFICIENT_SHARDS');
      } else if (usesBlueCoins) {
        if ((fresh.blueCoins ?? 0) < item.priceCoins) throw new Error('INSUFFICIENT_BLUE_COINS');
      } else if (fresh.coins < item.priceCoins) {
        throw new Error('INSUFFICIENT_COINS');
      }

      const freshOwnedShop = Array.isArray(fresh.ownedShopItems) ? fresh.ownedShopItems : [];
      const freshOwnedFrames = Array.isArray(fresh.ownedFrames) ? fresh.ownedFrames : ['frame_bronze'];
      const repairPatch = buildCoreRepairPatch(
        fresh as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        player.uid
      );
      const updates: Record<string, unknown> = {
        ...repairPatch,
        updatedAt: serverTimestamp(),
      };

      if (useShards) {
        updates.cosmeticShards = Math.max(0, Math.round((fresh.cosmeticShards ?? 0) - (item.shardCost ?? 0)));
      } else if (usesBlueCoins) {
        updates.blueCoins = Math.max(0, Math.round((fresh.blueCoins ?? 0) - item.priceCoins));
      } else {
        updates.coins = Math.max(0, Math.round((fresh.coins || 0) - item.priceCoins));
      }

      if (item.subType === 'frame') {
        updates.ownedFrames = freshOwnedFrames.includes(item.id)
          ? freshOwnedFrames
          : [...freshOwnedFrames, item.id].slice(0, 40);
        updates.activeFrame = item.id;
      }

      if (
        item.tab === 'decorations' ||
        item.tab === 'relationship' ||
        item.subType === 'room_bg' ||
        item.id === 'room_bff_auction_pass'
      ) {
        updates.ownedShopItems = freshOwnedShop.includes(item.id)
          ? freshOwnedShop
          : [...freshOwnedShop, item.id].slice(0, 120);
      }

      if (item.equipKey && item.subType !== 'frame') {
        updates[item.equipKey] = item.id;
      }

      let expGain = 0;
      let charmGain = 0;
      let activenessGain = 0;
      let shardGain = 0;
      let ticketGain = 0;

      if (item.id === 'ticket_weekly_giveaway') {
        ticketGain = 1;
        activenessGain = 20;
      } else if (item.id === 'ticket_weekly_bundle_5') {
        ticketGain = 5;
        expGain = 120;
        activenessGain = 80;
      } else if (item.id === 'room_advanced_stage') {
        charmGain = 300;
        activenessGain = 100;
      } else if (item.id === 'item_star_booster') {
        charmGain = 150;
        activenessGain = 80;
      } else if (item.id === 'room_bff_auction_pass') {
        charmGain = 250;
      } else if (item.id === 'supply_120') {
        activenessGain = 60;
        charmGain = 40;
      } else if (item.id === 'supply_300') {
        activenessGain = 150;
        charmGain = 100;
        expGain = 120;
      } else if (item.id === 'supply_600') {
        activenessGain = 300;
        charmGain = 220;
        expGain = 280;
      } else if (item.id === 'supply_normal_chest') {
        charmGain = 1500;
        expGain = 500;
        shardGain = 3;
      } else if (item.id === 'game_spy_clue') {
        expGain = 120;
        activenessGain = 40;
      } else if (item.id === 'game_werewolf_pass') {
        expGain = 160;
        activenessGain = 50;
      } else if (item.id === 'game_bingo_power') {
        expGain = 180;
        charmGain = 60;
      } else if (item.id === 'game_ludo_golden_dice') {
        expGain = 280;
        charmGain = 80;
      } else if (item.id === 'family_elixir') {
        familyFundDelta = 100;
        familyActivenessDelta = 80;
        activenessGain = 80;
      } else if (item.id === 'family_lantern') {
        familyFundDelta = 250;
        familyActivenessDelta = 180;
        activenessGain = 120;
      } else if (item.id === 'family_emblem_pack') {
        familyFundDelta = 600;
        familyActivenessDelta = 400;
        activenessGain = 200;
      } else if (item.id === 'family_fund_chest') {
        familyFundDelta = 1000;
        familyActivenessDelta = 150;
        activenessGain = 150;
      }

      if (expGain > 0) {
        const nextExp = (fresh.exp || 0) + expGain;
        updates.exp = nextExp;
        updates.level = computeLevelFromExp(nextExp);
      }
      if (charmGain > 0) {
        updates.charm = (fresh.charm || 0) + charmGain;
      }
      if (activenessGain > 0) {
        updates.activeness = (fresh.activeness || 0) + activenessGain;
      }
      if (shardGain > 0) {
        updates.cosmeticShards = (fresh.cosmeticShards ?? 0) + shardGain;
      }
      if (ticketGain > 0) {
        updates.giveawayTickets = (fresh.giveawayTickets ?? 0) + ticketGain;
      }

      tx.update(playerRef, updates);
    });

    if (player.guildId && (familyFundDelta > 0 || familyActivenessDelta > 0)) {
      try {
        await updateDoc(doc(db, 'guilds', player.guildId), {
          familyFund: increment(familyFundDelta),
          activeness: increment(familyActivenessDelta),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking guild fund sync
      }
    }

    return { ok: true, action: 'bought' };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_COINS') {
      return { ok: false, error: `Insufficient Gold (${item.priceCoins.toLocaleString()} required).` };
    }
    if (err instanceof Error && err.message === 'INSUFFICIENT_BLUE_COINS') {
      return { ok: false, error: `Insufficient Blue Coins (${item.priceCoins.toLocaleString()} required). Earn them via Family Tasks!` };
    }
    if (err instanceof Error && err.message === 'INSUFFICIENT_SHARDS') {
      return { ok: false, error: `Insufficient Rare Shards (${item.shardCost} required).` };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

export async function giftRelationshipToken(
  sender: PlayerProfile,
  recipient: PlayerProfile,
  tokenItem: ExtendedShopItem
): Promise<{ ok: boolean; error?: string }> {
  if (sender.coins < tokenItem.priceCoins) {
    return { ok: false, error: `Need ${tokenItem.priceCoins.toLocaleString()} Coins.` };
  }
  const charmBonus = Math.max(50, Math.floor(tokenItem.priceCoins / 5));
  const guardBonus = Math.max(100, Math.floor(tokenItem.priceCoins / 10));

  const senderRef = doc(db, 'players', sender.uid);
  const recipientRef = doc(db, 'players', recipient.uid);
  const guardDocId = `${sender.uid}_${recipient.uid}`;
  const guardRef = doc(db, 'guards', guardDocId);
  const recordId = `tok_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const recordRef = doc(db, 'gift_records', recordId);
  const priceCoinsInt = Math.max(0, Math.floor(Number(tokenItem.priceCoins) || 0));
  let activePath = `gift_records/${recordId}`;

  try {
    await runTransaction(db, async (tx) => {
      activePath = `players/${sender.uid}`;
      const sSnap = await tx.get(senderRef);
      activePath = `players/${recipient.uid}`;
      const rSnap = sender.uid === recipient.uid ? sSnap : await tx.get(recipientRef);
      if (!sSnap.exists() || !rSnap.exists()) throw new Error('MISSING');
      const freshS = sSnap.data() as PlayerProfile;
      const freshR = rSnap.data() as PlayerProfile;
      const senderCoins = Math.max(0, Math.floor(Number(freshS.coins) || 0));
      if (senderCoins < priceCoinsInt) throw new Error('NO_COINS');

      activePath = `guards/${guardDocId}`;
      const guardSnap = sender.uid !== recipient.uid ? await tx.get(guardRef) : null;
      const existingGuard = guardSnap && guardSnap.exists() ? (guardSnap.data() as GuardLink) : null;

      const senderNameSafe = (freshS.displayName || freshS.username || 'Player').trim().slice(0, 40) || 'Player';
      const senderCodeSafe = (freshS.playerCode || 'PLAYERRK00').slice(0, 16);
      const senderFrameSafe = (freshS.activeFrame || 'frame_bronze').slice(0, 32);
      const recipientNameSafe = (freshR.displayName || freshR.username || 'Player').trim().slice(0, 40) || 'Player';
      const recipientCodeSafe = (freshR.playerCode || 'PLAYERRK00').slice(0, 16);
      const recipientFrameSafe = (freshR.activeFrame || 'frame_bronze').slice(0, 32);

      const senderRepair = buildCoreRepairPatch(
        freshS as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        sender.uid
      );

      if (sender.uid !== recipient.uid) {
        activePath = `players/${sender.uid}`;
        tx.update(senderRef, {
          ...senderRepair,
          coins: Math.max(0, senderCoins - priceCoinsInt),
          totalCoinsGifted: Math.max(0, Math.floor(Number(freshS.totalCoinsGifted) || 0)) + priceCoinsInt,
          giftsSentCount: Math.max(0, Math.floor(Number(freshS.giftsSentCount) || 0)) + 1,
          activeness: Math.max(0, Math.floor(Number(freshS.activeness) || 0)) + 150,
          updatedAt: serverTimestamp(),
        });

        activePath = `players/${recipient.uid}`;
        tx.update(recipientRef, {
          charm: Math.max(0, Math.floor(Number(freshR.charm) || 0)) + charmBonus,
          relationshipPoints: Math.max(0, Math.floor(Number(freshR.relationshipPoints) || 0)) + Math.floor(guardBonus / 2),
          giftsReceivedCount: Math.max(0, Math.floor(Number(freshR.giftsReceivedCount) || 0)) + 1,
          updatedAt: serverTimestamp(),
        });

        activePath = `guards/${guardDocId}`;
        const nextGuardPts = Math.max(0, Math.floor(Number(existingGuard?.guardPoints) || 0)) + guardBonus;
        const guardData = {
          supporterUid: freshS.uid,
          supporterName: senderNameSafe,
          supporterCode: senderCodeSafe,
          supporterFrame: senderFrameSafe,
          targetUid: freshR.uid,
          targetName: recipientNameSafe,
          targetCode: recipientCodeSafe,
          targetFrame: recipientFrameSafe,
          guardPoints: nextGuardPts,
          isBffUnlocked: nextGuardPts >= BFF_GUARD_THRESHOLD || Boolean(existingGuard?.isBffUnlocked),
          updatedAt: serverTimestamp(),
        } satisfies Omit<GuardLink, 'id'>;
        if (guardSnap && guardSnap.exists()) tx.update(guardRef, guardData);
        else tx.set(guardRef, guardData);
      } else {
        activePath = `players/${sender.uid}`;
        tx.update(senderRef, {
          ...senderRepair,
          coins: Math.max(0, senderCoins - priceCoinsInt),
          charm: Math.max(0, Math.floor(Number(freshS.charm) || 0)) + charmBonus,
          totalCoinsGifted: Math.max(0, Math.floor(Number(freshS.totalCoinsGifted) || 0)) + priceCoinsInt,
          giftsSentCount: Math.max(0, Math.floor(Number(freshS.giftsSentCount) || 0)) + 1,
          giftsReceivedCount: Math.max(0, Math.floor(Number(freshS.giftsReceivedCount) || 0)) + 1,
          updatedAt: serverTimestamp(),
        });
      }

      activePath = `gift_records/${recordId}`;
      tx.set(recordRef, {
        senderUid: freshS.uid,
        senderName: senderNameSafe,
        senderCode: senderCodeSafe,
        senderFrame: senderFrameSafe,
        recipientUid: freshR.uid,
        recipientName: recipientNameSafe,
        recipientCode: recipientCodeSafe,
        giftId: tokenItem.id.slice(0, 40),
        giftName: tokenItem.name.slice(0, 60),
        quantity: 1,
        totalGold: priceCoinsInt,
        charmDelta: charmBonus,
        goldReward: 0,
        guardDelta: sender.uid !== recipient.uid ? guardBonus : 0,
        isPrivate: false,
        roomId: '',
        createdAt: serverTimestamp(),
      } satisfies Omit<GiftRecord, 'id'>);
    });
    recordDailyActivity(sender.uid, 'gift');
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'NO_COINS') {
      return { ok: false, error: 'Insufficient Coins.' };
    }
    if (err instanceof Error && err.message === 'MISSING') {
      return { ok: false, error: 'Player profile not found.' };
    }
    handleFirestoreError(err, OperationType.WRITE, activePath);
  }
}

export function findCatalogGiftById(giftId: string): CatalogGiftDefinition {
  return FULL_GIFT_CATALOG.find((g) => g.id === giftId) || FULL_GIFT_CATALOG[0];
}

export function getShopItemName(itemId?: string): string {
  if (!itemId) return 'None';
  const found = EXTENDED_SHOP_CATALOG.find((i) => i.id === itemId);
  return found ? found.name : itemId;
}

export function getChatBubbleStyleClass(bubbleId?: string): string {
  switch (bubbleId) {
    case 'bubble_chick':
      return 'bg-amber-100 dark:bg-amber-500/20 border-2 border-amber-400 text-amber-950 dark:text-amber-100';
    case 'bubble_surrender':
      return 'bg-slate-100 dark:bg-slate-800 border-2 border-slate-400/70 text-slate-900 dark:text-slate-100';
    case 'bubble_star_witch':
      return 'bg-gradient-to-r from-violet-600/20 via-purple-600/20 to-indigo-600/20 border-2 border-purple-400 text-purple-950 dark:text-purple-100';
    case 'bubble_rainbow_dreams':
      return 'bg-gradient-to-r from-rose-500/15 via-amber-400/15 to-cyan-500/15 border-2 border-pink-400 text-slate-900 dark:text-white';
    case 'bubble_neon_diamonds':
      return 'bg-cyan-500/15 border-2 border-cyan-400 text-cyan-950 dark:text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.2)]';
    case 'bubble_fire_dragon':
      return 'bg-gradient-to-r from-orange-600/20 via-red-600/20 to-amber-500/20 border-2 border-orange-500 text-orange-950 dark:text-amber-100';
    default:
      return '';
  }
}

export async function buyTokenCurrencyPack(
  player: PlayerProfile,
  pack: TokenCurrencyPack
): Promise<{ ok: boolean; error?: string }> {
  const playerRef = doc(db, 'players', player.uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(playerRef);
      if (!snap.exists()) throw new Error('MISSING');
      const fresh = snap.data() as PlayerProfile;
      const repairPatch = buildCoreRepairPatch(
        fresh as unknown as Partial<PlayerProfile> & Record<string, unknown>,
        undefined,
        player.uid
      );

      const curCostBalance = Math.max(0, Math.floor(Number(fresh[pack.costCurrency]) || 0));
      if (curCostBalance < pack.costAmount) {
        throw new Error('INSUFFICIENT_FUNDS');
      }

      const curRewardBalance = Math.max(0, Math.floor(Number(fresh[pack.rewardCurrency]) || 0));
      tx.update(playerRef, {
        ...repairPatch,
        [pack.costCurrency]: curCostBalance - pack.costAmount,
        [pack.rewardCurrency]: curRewardBalance + pack.rewardAmount,
        activeness: Math.max(0, Math.floor(Number(fresh.activeness) || 0)) + 25,
        updatedAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_FUNDS') {
      return {
        ok: false,
        error: `Insufficient ${pack.costCurrency} (${pack.costAmount.toLocaleString()} required).`,
      };
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${player.uid}`);
  }
}

