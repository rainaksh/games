import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/firebaseClient';
import { computeContactHandleKey, normalizePhoneDigits, safeUpdatePlayerDoc } from '../firebase/playerService';
import {
  PlayerPrivateInfo,
  PlayerProfile,
  RGS_PLANS_CATALOG,
  RgsPlanId,
} from '../types/ioisplay';

export interface AdminRegisteredUser {
  uid: string;
  player: PlayerProfile;
  priv: PlayerPrivateInfo | null;
  phone: string;
  email: string;
  normalizedPhone: string;
  normalizedEmail: string;
  duplicatePhone: boolean;
  duplicateEmail: boolean;
}

function getTimeSortScore(p: PlayerProfile): number {
  const statusWeight =
    p.approvalStatus === 'pending' ? 3 : p.approvalStatus === 'rejected' ? 2 : 1;
  return statusWeight * 1_000_000_000_000 + getTimestampMs(p.updatedAt || p.createdAt);
}

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.floor((obj.nanoseconds || 0) / 1e6);
    }
  }
  return 0;
}

export function buildAdminRegisteredUsers(
  players: PlayerProfile[],
  privMap: Record<string, PlayerPrivateInfo>
): AdminRegisteredUser[] {
  const phoneCounts = new Map<string, number>();
  const emailCounts = new Map<string, number>();

  const rows = players.map((player) => {
    const priv = privMap[player.uid] || null;
    const phone = (priv?.phone || '').trim();
    const email = (priv?.email || '').trim();
    const normalizedPhone = phone ? normalizePhoneDigits(phone) : '';
    const normalizedEmail = email ? email.toLowerCase() : '';

    if (normalizedPhone.length >= 10) {
      phoneCounts.set(normalizedPhone, (phoneCounts.get(normalizedPhone) || 0) + 1);
    }
    if (normalizedEmail) {
      emailCounts.set(normalizedEmail, (emailCounts.get(normalizedEmail) || 0) + 1);
    }

    return {
      uid: player.uid,
      player,
      priv,
      phone,
      email,
      normalizedPhone,
      normalizedEmail,
      duplicatePhone: false,
      duplicateEmail: false,
    };
  });

  return rows
    .map((row) => ({
      ...row,
      duplicatePhone: Boolean(row.normalizedPhone && (phoneCounts.get(row.normalizedPhone) || 0) > 1),
      duplicateEmail: Boolean(row.normalizedEmail && (emailCounts.get(row.normalizedEmail) || 0) > 1),
    }))
    .sort((a, b) => getTimeSortScore(b.player) - getTimeSortScore(a.player));
}

export async function fetchAllUsers(): Promise<AdminRegisteredUser[]> {
  try {
    const [playersSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'players'), orderBy('updatedAt', 'desc'), limit(250))),
      getDocs(query(collection(db, 'users_private'), orderBy('updatedAt', 'desc'), limit(250))),
    ]);

    const players = playersSnap.docs.map((d) => d.data() as PlayerProfile);
    const privMap: Record<string, PlayerPrivateInfo> = {};
    privSnap.docs.forEach((d) => {
      privMap[d.id] = d.data() as PlayerPrivateInfo;
    });

    return buildAdminRegisteredUsers(players, privMap);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'players');
  }
}

export function subscribeAllUsers(
  onData: (users: AdminRegisteredUser[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let latestPlayers: PlayerProfile[] = [];
  let latestPrivMap: Record<string, PlayerPrivateInfo> = {};
  let hasPlayers = false;

  const emit = () => {
    if (!hasPlayers) return;
    onData(buildAdminRegisteredUsers(latestPlayers, latestPrivMap));
  };

  const unsubPlayers = onSnapshot(
    query(collection(db, 'players'), orderBy('updatedAt', 'desc'), limit(250)),
    (snap) => {
      latestPlayers = snap.docs.map((d) => d.data() as PlayerProfile);
      hasPlayers = true;
      emit();
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, 'players');
    }
  );

  const unsubPriv = onSnapshot(
    query(collection(db, 'users_private'), orderBy('updatedAt', 'desc'), limit(250)),
    (snap) => {
      const next: Record<string, PlayerPrivateInfo> = {};
      snap.docs.forEach((d) => {
        next[d.id] = d.data() as PlayerPrivateInfo;
      });
      latestPrivMap = next;
      emit();
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, 'users_private');
    }
  );

  return () => {
    unsubPlayers();
    unsubPriv();
  };
}

export async function updateUserStatus(params: {
  target: PlayerProfile;
  status: 'active' | 'pending' | 'rejected';
  planId?: RgsPlanId;
  adminNote?: string;
  isMuted?: boolean;
  isBanned?: boolean;
}): Promise<void> {
  const { target, status } = params;
  const resolvedPlanId = (
    params.planId ||
    (status === 'active'
      ? target.requestedPlanId || target.selectedPlanId
      : target.selectedPlanId || target.requestedPlanId) ||
    'free_gaming'
  ) as RgsPlanId;

  const plan = RGS_PLANS_CATALOG.find((p) => p.id === resolvedPlanId) || RGS_PLANS_CATALOG[0];
  const noteClean = (params.adminNote ?? '').trim().slice(0, 200);

  const playerFields: Record<string, unknown> = {
    approvalStatus: status,
    accountType: plan.id === 'free_gaming' ? 'free_gaming' : 'earning_plan',
  };

  if (status === 'active') {
    playerFields.selectedPlanId = plan.id.slice(0, 24);
    playerFields.requestedPlanId = '';
    playerFields.registrationCompleted = true;
    playerFields.adminNote = (noteClean || `Approved ${plan.code} (${plan.name})`).slice(0, 200);
  } else if (status === 'pending') {
    playerFields.requestedPlanId = plan.id.slice(0, 24);
    playerFields.adminNote = (noteClean || `Marked pending verification for ${plan.code}`).slice(0, 200);
  } else {
    playerFields.adminNote = (
      noteClean ||
      'Verification required: please confirm your Mobile, UPI ID & UTR details and re-submit.'
    ).slice(0, 200);
  }

  if (typeof params.isMuted === 'boolean') {
    playerFields.isMuted = params.isMuted;
  }
  if (typeof params.isBanned === 'boolean') {
    playerFields.isBanned = params.isBanned;
  }

  const notifTitle =
    status === 'active'
      ? `RGS ${plan.code} Approved`
      : status === 'pending'
        ? `RGS ${plan.code} Pending Review`
        : `RGS ${plan.code} Verification Needed`;

  const notifBody =
    status === 'active'
      ? `Your ${plan.name} account is now Active across RAINAKSH GAMING SYSTEM (RGS).`
      : status === 'pending'
        ? `Your ${plan.name} account status was set to Pending verification by Admin.`
        : noteClean ||
          'Your plan request was rejected. Please update your UPI / UTR reference and re-submit.';

  const notifDocRef = doc(db, 'notifications', target.uid, 'items', `status_${Date.now()}`);
  const notifPayload = {
    uid: target.uid,
    title: notifTitle.slice(0, 80),
    body: notifBody.slice(0, 240),
    category: 'system',
    read: false,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'players', target.uid), {
      ...playerFields,
      updatedAt: serverTimestamp(),
    });
    batch.set(notifDocRef, notifPayload);
    await batch.commit();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      await safeUpdatePlayerDoc(target.uid, playerFields, true);
      const retryBatch = writeBatch(db);
      retryBatch.set(notifDocRef, notifPayload);
      await retryBatch.commit();
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `players/${target.uid}`);
  }
}

export async function checkPhoneEmailUniqueness(params: {
  phone?: string;
  email?: string;
  excludeUid?: string;
  existingUsers?: AdminRegisteredUser[];
}): Promise<{
  ok: boolean;
  phoneAvailable: boolean;
  emailAvailable: boolean;
  error?: string;
}> {
  const cleanPhone = (params.phone || '').replace(/\D/g, '').slice(0, 15);
  const normPhone = cleanPhone.length >= 10 ? normalizePhoneDigits(cleanPhone) : '';
  const normEmail = (params.email || '').trim().toLowerCase().slice(0, 120);
  const excludeUid = params.excludeUid || '';

  let phoneAvailable = true;
  let emailAvailable = true;
  const errors: string[] = [];

  if (params.existingUsers && params.existingUsers.length > 0) {
    if (normPhone) {
      const clash = params.existingUsers.find(
        (u) => u.uid !== excludeUid && u.normalizedPhone === normPhone
      );
      if (clash) {
        phoneAvailable = false;
        errors.push(`Mobile number is already registered by ${clash.player.displayName} (${clash.player.playerCode}).`);
      }
    }
    if (normEmail) {
      const clash = params.existingUsers.find(
        (u) => u.uid !== excludeUid && u.normalizedEmail === normEmail
      );
      if (clash) {
        emailAvailable = false;
        errors.push(`Email is already linked to ${clash.player.displayName} (${clash.player.playerCode}).`);
      }
    }
  }

  try {
    if (phoneAvailable && normPhone) {
      const phoneKey = await computeContactHandleKey('phoneHash', normPhone);
      const pSnap = await getDoc(doc(db, 'unique_handles', phoneKey));
      if (pSnap.exists() && pSnap.data().ownerUid !== excludeUid) {
        phoneAvailable = false;
        errors.push('This Mobile Number is already registered to another RGS account.');
      }
    }

    if (emailAvailable && normEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
      const emailKey = await computeContactHandleKey('emailHash', normEmail);
      const eSnap = await getDoc(doc(db, 'unique_handles', emailKey));
      if (eSnap.exists() && eSnap.data().ownerUid !== excludeUid) {
        emailAvailable = false;
        errors.push('This Email Address is already registered to another RGS account.');
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'unique_handles');
  }

  return {
    ok: phoneAvailable && emailAvailable,
    phoneAvailable,
    emailAvailable,
    error: errors.join(' '),
  };
}
