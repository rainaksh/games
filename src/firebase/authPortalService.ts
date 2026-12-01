import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient';
import {
  computeContactHandleKey,
  ensurePersonalRoomExists,
  resolveInviteCodeToSponsor,
  safeUpdatePlayerDoc,
} from './playerService';
import { hashPasswordPBKDF2, verifyPasswordPBKDF2 } from './adminVaultService';
import {
  AuthLookupRecord,
  DEFAULT_AVATAR_CONFIG,
  DEFAULT_NOTIFICATION_PREFS,
  GenderType,
  HomePromoSlide,
  IncompleteRegistrationDraft,
  PLAYER_CODE_REGEX,
  PlayerProfile,
  RGS_PLANS_CATALOG,
  RgsPlanId,
  SupportInquiry,
  USERNAME_REGEX,
} from '../types/ioisplay';
import { saveOfflineProfileCache } from '../utils/cryptoSync';
import { tryImmediateRegistrationSheetExport } from '../services/registrationSheetService';

export const PENDING_REG_DRAFT_KEY = 'rgs_pending_reg_draft';

export function pendingDraftKeyForUid(uid: string): string {
  return `rgs_pending_reg_${uid}`;
}

export function saveIncompleteRegDraft(draft: IncompleteRegistrationDraft): void {
  try {
    const serialized = JSON.stringify(draft);
    localStorage.setItem(PENDING_REG_DRAFT_KEY, serialized);
    if (draft.uid) {
      localStorage.setItem(pendingDraftKeyForUid(draft.uid), serialized);
    }
  } catch {
    // Storage full or restricted
  }
}

export function loadIncompleteRegDraft(uid?: string): IncompleteRegistrationDraft | null {
  try {
    const raw =
      (uid ? localStorage.getItem(pendingDraftKeyForUid(uid)) : null) ||
      localStorage.getItem(PENDING_REG_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as IncompleteRegistrationDraft;
    if (!parsed || typeof parsed !== 'object') return null;
    if (uid && parsed.uid && parsed.uid !== uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearIncompleteRegDraft(uid?: string): void {
  try {
    localStorage.removeItem(PENDING_REG_DRAFT_KEY);
    if (uid) {
      localStorage.removeItem(pendingDraftKeyForUid(uid));
    }
  } catch {
    // Non-blocking
  }
}

export const SECURITY_QUESTIONS = [
  'What is your favorite mobile/party game?',
  'What is the name of your hometown or city?',
  'What was your first school name?',
  'What is your favorite lucky number or nickname?',
  'Who is your childhood best friend?',
];

export async function checkRegistrationFieldAvailability(params: {
  playerCode?: string;
  username?: string;
  phone?: string;
  email?: string;
}): Promise<{
  codeAvailable: boolean;
  usernameAvailable: boolean;
  phoneAvailable: boolean;
  emailAvailable: boolean;
}> {
  let codeAvailable = true;
  let usernameAvailable = true;
  let phoneAvailable = true;
  let emailAvailable = true;

  if (params.playerCode) {
    const cleanCode = params.playerCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (PLAYER_CODE_REGEX.test(cleanCode)) {
      try {
        const snap = await getDoc(doc(db, 'unique_handles', cleanCode.toLowerCase()));
        if (snap.exists()) codeAvailable = false;
      } catch {
        // Ignore transient offline error
      }
    }
  }

  if (params.username) {
    const cleanUser = params.username.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanUser.length >= 3) {
      try {
        const snap = await getDoc(doc(db, 'unique_handles', cleanUser));
        if (snap.exists()) usernameAvailable = false;
      } catch {
        // Ignore transient offline error
      }
    }
  }

  if (params.phone) {
    const digits = params.phone.replace(/\D/g, '');
    if (digits.length >= 10) {
      try {
        const phoneKey = await computeContactHandleKey('phoneHash', digits);
        const snap = await getDoc(doc(db, 'unique_handles', phoneKey));
        if (snap.exists()) phoneAvailable = false;
      } catch {
        // Ignore transient offline error
      }
    }
  }

  if (params.email) {
    const cleanEmail = params.email.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      try {
        const emailKey = await computeContactHandleKey('emailHash', cleanEmail);
        const snap = await getDoc(doc(db, 'unique_handles', emailKey));
        if (snap.exists()) emailAvailable = false;
      } catch {
        // Ignore transient offline error
      }
    }
  }

  return { codeAvailable, usernameAvailable, phoneAvailable, emailAvailable };
}

async function writeAuthLookupKeys(params: {
  uid: string;
  authEmail: string;
  playerCode: string;
  username: string;
  phone?: string;
  contactEmail?: string;
  securityQuestion: string;
  secAnswerHash: string;
  secAnswerSalt: string;
}): Promise<void> {
  const keys: { key: string; kind: AuthLookupRecord['kind'] }[] = [
    { key: params.playerCode.toLowerCase(), kind: 'code' },
    { key: params.username.toLowerCase(), kind: 'username' },
  ];

  const cleanPhone = (params.phone || '').replace(/\D/g, '');
  if (cleanPhone.length >= 10) {
    keys.push({
      key: await computeContactHandleKey('phoneHash', cleanPhone),
      kind: 'phone',
    });
  }

  const cleanEmail = (params.contactEmail || params.authEmail).trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    keys.push({
      key: await computeContactHandleKey('emailHash', cleanEmail),
      kind: 'email',
    });
  }

  await Promise.all(
    keys.map(({ key, kind }) =>
      setDoc(doc(db, 'auth_lookup', key), {
        key,
        kind,
        uid: params.uid,
        authEmail: params.authEmail.trim().toLowerCase().slice(0, 120),
        playerCode: params.playerCode,
        username: params.username,
        securityQuestion: params.securityQuestion.slice(0, 120),
        secAnswerHash: params.secAnswerHash.slice(0, 128),
        secAnswerSalt: params.secAnswerSalt.slice(0, 64),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined)
    )
  );
}

export async function syncRegistrationDraftToFirestore(
  user: User,
  draft: IncompleteRegistrationDraft
): Promise<PlayerProfile> {
  const cleanName = draft.fullName.trim().slice(0, 40) || 'RGS Player';
  const cleanUsername = draft.username.trim();
  const usernameLower = cleanUsername.toLowerCase();
  const cleanEmail = draft.email.trim().toLowerCase().slice(0, 120);
  const cleanPhone = draft.phone.replace(/\D/g, '').slice(0, 15);
  const cleanUpi = draft.upiAddress.trim().slice(0, 120);
  const cleanPayRef = draft.paymentRef.trim().slice(0, 80);
  const cleanCity = (draft.cityState || 'India').trim().slice(0, 80);
  const cleanSponsorInput = draft.sponsorInput.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);

  let resolvedSponsor: { sponsorCode: string; sponsorUid: string } | null = null;
  if (cleanSponsorInput) {
    try {
      resolvedSponsor = await resolveInviteCodeToSponsor(cleanSponsorInput);
    } catch {
      resolvedSponsor = null;
    }
  }

  const plan = RGS_PLANS_CATALOG.find((p) => p.id === draft.planId) || RGS_PLANS_CATALOG[0];
  const isPaidPlan = plan.id !== 'free_gaming';

  const phoneKey = cleanPhone.length >= 10 ? await computeContactHandleKey('phoneHash', cleanPhone) : '';
  const emailKey = await computeContactHandleKey('emailHash', cleanEmail);
  const counterRef = doc(db, 'system_counters', 'player_seq');

  const createdProfile = await runTransaction(db, async (tx) => {
    const playerRef = doc(db, 'players', user.uid);
    const privRef = doc(db, 'users_private', user.uid);
    const [existingSnap, existingPrivSnap, counterSnap] = await Promise.all([
      tx.get(playerRef),
      tx.get(privRef),
      tx.get(counterRef),
    ]);
    if (existingSnap.exists() && existingSnap.data().registrationCompleted) {
      return existingSnap.data() as PlayerProfile;
    }

    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Partial<PlayerProfile>)
      : null;
    const rawNextSeq = counterSnap.exists() ? counterSnap.data().nextSeq : 0;
    const nextSeq =
      typeof rawNextSeq === 'number' && Number.isFinite(rawNextSeq) && rawNextSeq >= 1
        ? rawNextSeq + 1
        : 1;
    const seqPadded = nextSeq < 10 ? `0${nextSeq}` : `${nextSeq}`;

    // Custom User ID if provided & available, otherwise preserve existing or assign PLAYERRKxx
    let chosenCode =
      existingData?.playerCode && PLAYER_CODE_REGEX.test(existingData.playerCode)
        ? existingData.playerCode
        : (draft.playerCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (!PLAYER_CODE_REGEX.test(chosenCode)) {
      chosenCode = `PLAYERRK${seqPadded}`;
    }
    const codeSnap = await tx.get(doc(db, 'unique_handles', chosenCode.toLowerCase()));
    if (!existingData?.playerCode && codeSnap.exists() && codeSnap.data().ownerUid !== user.uid) {
      chosenCode = `PLAYERRK${nextSeq}${Math.floor(10 + Math.random() * 89)}`;
    }

    const uSnap = await tx.get(doc(db, 'unique_handles', usernameLower));
    if (uSnap.exists() && uSnap.data().ownerUid !== user.uid) {
      throw new Error('USERNAME_TAKEN');
    }

    let pSnap = null;
    if (phoneKey) {
      pSnap = await tx.get(doc(db, 'unique_handles', phoneKey));
      if (pSnap.exists() && pSnap.data().ownerUid !== user.uid) {
        throw new Error('PHONE_TAKEN');
      }
    }

    const eSnap = await tx.get(doc(db, 'unique_handles', emailKey));
    if (eSnap.exists() && eSnap.data().ownerUid !== user.uid) {
      throw new Error('EMAIL_TAKEN');
    }

    // Deterministic unique Room ID (preserve if pre-created)
    let roomId = existingData?.roomId || '';
    let shouldClaimRoomHandle = false;
    if (!roomId || !/^[0-9]{5,8}$/.test(roomId)) {
      let roomNum = 100100 + nextSeq * 17 + Math.floor(Math.random() * 9);
      roomId = String(roomNum);
      for (let attempt = 0; attempt < 10; attempt++) {
        const rSnap = await tx.get(doc(db, 'unique_handles', roomId));
        if (!rSnap.exists()) break;
        roomNum += 13;
        roomId = String(roomNum);
      }
      shouldClaimRoomHandle = true;
    }

    if (counterSnap.exists()) {
      tx.update(counterRef, { nextSeq, updatedAt: serverTimestamp() });
    } else {
      tx.set(counterRef, { nextSeq: 1, updatedAt: serverTimestamp() });
    }

    if (phoneKey && pSnap && !pSnap.exists()) {
      tx.set(doc(db, 'unique_handles', phoneKey), {
        key: phoneKey,
        kind: 'phoneHash',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    if (!codeSnap.exists()) {
      tx.set(doc(db, 'unique_handles', chosenCode.toLowerCase()), {
        key: chosenCode.toLowerCase(),
        kind: 'playerCode',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    if (!uSnap.exists()) {
      tx.set(doc(db, 'unique_handles', usernameLower), {
        key: usernameLower,
        kind: 'username',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    if (shouldClaimRoomHandle) {
      tx.set(doc(db, 'unique_handles', roomId), {
        key: roomId,
        kind: 'roomId',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    if (!eSnap.exists()) {
      tx.set(doc(db, 'unique_handles', emailKey), {
        key: emailKey,
        kind: 'emailHash',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    const finalSponsor = existingData?.sponsorId
      ? existingData.sponsorId
      : resolvedSponsor && resolvedSponsor.sponsorUid !== user.uid
        ? resolvedSponsor.sponsorCode
        : '';

    const profilePayload: PlayerProfile = {
      uid: user.uid,
      playerCode: chosenCode,
      username: cleanUsername,
      usernameLower,
      roomId,
      sponsorId: finalSponsor,
      displayName: cleanName,
      bio: 'Ready to party, play & climb the RAINAKSH GAMING SYSTEM (RGS) ranks!',
      gender: draft.gender || 'other',
      coins: finalSponsor ? 650 : 500,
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
      role: 'user',
      inviteCount: 0,
      gamesPlayed: 0,
      gamesWon: 0,
      totalCoinsGifted: 0,
      giftsSentCount: 0,
      interests: ['Party', 'Gaming'],
      preferredLanguage: 'English',
      lastPlayedGame: 'NONE',
      featuredBadge: '',
      country: cleanCity.slice(0, 40) || 'India',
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
      accountType: isPaidPlan ? 'earning_plan' : 'free_gaming',
      selectedPlanId: 'free_gaming',
      requestedPlanId: isPaidPlan ? plan.id : '',
      approvalStatus: isPaidPlan ? 'pending' : 'active',
      registrationCompleted: true,
      adminNote: '',
      watchedRoomIds: [],
      securityQuestion: draft.securityQuestion.slice(0, 120),
    };

    if (existingSnap.exists()) {
      tx.update(playerRef, {
        username: cleanUsername,
        usernameLower,
        sponsorId: finalSponsor,
        displayName: cleanName,
        gender: draft.gender || existingData?.gender || 'other',
        country: cleanCity.slice(0, 40) || 'India',
        accountType: isPaidPlan ? 'earning_plan' : 'free_gaming',
        selectedPlanId: 'free_gaming',
        requestedPlanId: isPaidPlan ? plan.id : '',
        approvalStatus: isPaidPlan ? 'pending' : 'active',
        registrationCompleted: true,
        securityQuestion: draft.securityQuestion.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(playerRef, {
        ...profilePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const privPayload = {
      uid: user.uid,
      email: cleanEmail,
      phone: cleanPhone,
      upiAddress: cleanUpi,
      paymentRef: cleanPayRef,
      fullName: cleanName,
      cityState: cleanCity,
      sponsorInput: finalSponsor || cleanSponsorInput,
      registrationSource: draft.authEmail && draft.authEmail !== cleanEmail ? 'google_portal' : 'password_portal',
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      encryptedSyncBlob: '',
      updatedAt: serverTimestamp(),
    };
    if (existingPrivSnap.exists()) {
      tx.update(privRef, privPayload);
    } else {
      tx.set(privRef, privPayload);
    }

    return {
      ...(existingData || {}),
      ...profilePayload,
      coins: existingData?.coins ?? profilePayload.coins,
      role: existingData?.role ?? profilePayload.role,
    };
  });

  await writeAuthLookupKeys({
    uid: user.uid,
    authEmail: draft.authEmail || cleanEmail,
    playerCode: createdProfile.playerCode,
    username: createdProfile.username,
    phone: cleanPhone,
    contactEmail: cleanEmail,
    securityQuestion: draft.securityQuestion,
    secAnswerHash: draft.secAnswerHash,
    secAnswerSalt: draft.secAnswerSalt,
  });

  if (resolvedSponsor && resolvedSponsor.sponsorUid !== user.uid) {
    try {
      await updateDoc(doc(db, 'players', resolvedSponsor.sponsorUid), {
        inviteCount: incrementFallback(1),
        activeness: incrementFallback(40),
        charm: incrementFallback(25),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking sponsor update
    }
  }

  try {
    await ensurePersonalRoomExists(createdProfile);
  } catch {
    // Non-blocking personal room seeding
  }
  saveOfflineProfileCache(user.uid, createdProfile);
  clearIncompleteRegDraft(user.uid);

  // Best-effort immediate export to the dedicated Google Sheet if configured & authorized in session
  try {
    const sysSnap = await getDoc(doc(db, 'system_config', 'rgs_platform'));
    const sheetId = sysSnap.exists() ? (sysSnap.data().registrationSheetId as string | undefined) : '';
    const autoEnabled = sysSnap.exists() ? sysSnap.data().registrationSheetAutoExport !== false : true;
    if (sheetId && autoEnabled) {
      await tryImmediateRegistrationSheetExport(sheetId, createdProfile, {
        uid: user.uid,
        email: cleanEmail,
        phone: cleanPhone,
        upiAddress: cleanUpi,
        paymentRef: cleanPayRef,
        fullName: cleanName,
        cityState: cleanCity,
        sponsorInput: createdProfile.sponsorId || cleanSponsorInput,
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        encryptedSyncBlob: '',
      });
    }
  } catch {
    // Admin background auto-export syncs all pending registrations automatically when connected
  }

  return createdProfile;
}

// Local helper avoiding extra import cycle
import { increment as fsIncrement } from 'firebase/firestore';
function incrementFallback(n: number) {
  return fsIncrement(n);
}

export async function resolveIdentifierToLookupKey(rawIdentifier: string): Promise<string> {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return computeContactHandleKey('emailHash', trimmed.toLowerCase());
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length >= 10 && digitsOnly.length === trimmed.replace(/[\s+\-()]/g, '').length) {
    return computeContactHandleKey('phoneHash', digitsOnly);
  }
  return trimmed.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export async function lookupRecoveryAccount(
  rawIdentifier: string
): Promise<{ ok: boolean; record?: AuthLookupRecord; error?: string }> {
  const key = await resolveIdentifierToLookupKey(rawIdentifier);
  if (!key) {
    return { ok: false, error: 'Enter your registered Mobile Number, Email, User ID, or Username.' };
  }
  try {
    const snap = await getDoc(doc(db, 'auth_lookup', key));
    if (!snap.exists()) {
      return {
        ok: false,
        error: 'No matching account found. Verify your registered User ID, Username, Mobile, or Email.',
      };
    }
    const record = snap.data() as AuthLookupRecord;
    return { ok: true, record };
  } catch {
    return { ok: false, error: 'Unable to query recovery directory right now.' };
  }
}

export async function verifySecurityAnswerAndRecover(
  record: AuthLookupRecord,
  answer: string
): Promise<{ ok: boolean; error?: string }> {
  if (!record.secAnswerHash || !record.secAnswerSalt) {
    return {
      ok: false,
      error: 'No security answer saved on this account — sign in directly using your linked Google account.',
    };
  }
  const verified = await verifyPasswordPBKDF2(
    answer.trim().toLowerCase(),
    record.secAnswerSalt,
    record.secAnswerHash
  );
  if (!verified) {
    return { ok: false, error: 'Security answer did not match. Please try again.' };
  }
  return { ok: true };
}

export async function saveSecurityQuestionForPlayer(
  player: PlayerProfile,
  privPhone: string | undefined,
  privEmail: string | undefined,
  authEmail: string,
  question: string,
  answer: string
): Promise<{ ok: boolean; error?: string }> {
  if (answer.trim().length < 2) {
    return { ok: false, error: 'Security answer must be at least 2 characters.' };
  }
  const { hashHex, saltHex } = await hashPasswordPBKDF2(answer.trim().toLowerCase());
  await safeUpdatePlayerDoc(player.uid, { securityQuestion: question.slice(0, 120) });
  await writeAuthLookupKeys({
    uid: player.uid,
    authEmail: authEmail || privEmail || '',
    playerCode: player.playerCode,
    username: player.username,
    phone: privPhone,
    contactEmail: privEmail || authEmail,
    securityQuestion: question.slice(0, 120),
    secAnswerHash: hashHex,
    secAnswerSalt: saltHex,
  });
  return { ok: true };
}

// =======================================================
// 7-PHOTO HOME SLIDER POPUP (ADMIN UPLOAD & LIVE LIST)
// =======================================================
function isValidSlideImageUri(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:image/')) {
    return clean.length > 40 && clean.includes('base64,');
  }
  return clean.startsWith('/') || clean.startsWith('https://') || clean.startsWith('http://');
}

async function fetchPromoSlidesDirectGet(): Promise<HomePromoSlide[]> {
  const slots = [1, 2, 3, 4, 5, 6, 7];
  const docs = await Promise.all(
    slots.map((slot) => getDoc(doc(db, 'promo_slides', `slide_${slot}`)).catch(() => null))
  );
  return docs
    .filter((snap): snap is NonNullable<typeof snap> => Boolean(snap && snap.exists()))
    .map((snap) => snap.data() as HomePromoSlide)
    .filter((s) => s.slot >= 1 && s.slot <= 7)
    .sort((a, b) => a.slot - b.slot);
}

export function subscribePromoSlides(
  onUpdate: (slides: HomePromoSlide[]) => void
): () => void {
  let active = true;
  // Immediate resilient getDoc pass guarantees live visibility even before auth or query cache warmup
  fetchPromoSlidesDirectGet()
    .then((slides) => {
      if (active && slides.length > 0) {
        onUpdate(slides.filter((s) => s.active && isValidSlideImageUri(s.imageDataUrl)));
      }
    })
    .catch(() => {});

  const unsub = onSnapshot(
    query(
      collection(db, 'promo_slides'),
      where('slot', '>=', 1),
      where('slot', '<=', 7),
      limit(7)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as HomePromoSlide)
        .filter((s) => s.active && isValidSlideImageUri(s.imageDataUrl))
        .sort((a, b) => a.slot - b.slot);
      onUpdate(list);
    },
    () => {
      fetchPromoSlidesDirectGet()
        .then((slides) => {
          if (active) {
            onUpdate(slides.filter((s) => s.active && isValidSlideImageUri(s.imageDataUrl)));
          }
        })
        .catch(() => {
          if (active) onUpdate([]);
        });
    }
  );
  return () => {
    active = false;
    unsub();
  };
}

export function subscribeAllPromoSlidesForAdmin(
  onUpdate: (slidesBySlot: Record<number, HomePromoSlide>) => void
): () => void {
  let active = true;
  fetchPromoSlidesDirectGet()
    .then((slides) => {
      if (!active || slides.length === 0) return;
      const map: Record<number, HomePromoSlide> = {};
      slides.forEach((s) => {
        if (s.slot >= 1 && s.slot <= 7) map[s.slot] = s;
      });
      onUpdate(map);
    })
    .catch(() => {});

  const unsub = onSnapshot(
    query(
      collection(db, 'promo_slides'),
      where('slot', '>=', 1),
      where('slot', '<=', 7),
      limit(7)
    ),
    (snap) => {
      const map: Record<number, HomePromoSlide> = {};
      snap.docs.forEach((d) => {
        const s = d.data() as HomePromoSlide;
        if (s.slot >= 1 && s.slot <= 7) {
          map[s.slot] = s;
        }
      });
      onUpdate(map);
    },
    () => {
      fetchPromoSlidesDirectGet()
        .then((slides) => {
          if (!active) return;
          const map: Record<number, HomePromoSlide> = {};
          slides.forEach((s) => {
            if (s.slot >= 1 && s.slot <= 7) map[s.slot] = s;
          });
          onUpdate(map);
        })
        .catch(() => {
          if (active) onUpdate({});
        });
    }
  );
  return () => {
    active = false;
    unsub();
  };
}

export async function savePromoSlide(slide: {
  slot: number;
  title: string;
  linkUrl: string;
  imageDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  active: boolean;
}): Promise<void> {
  const slideId = `slide_${slide.slot}`;
  const cleanUrl = slide.imageDataUrl.trim();
  if (!isValidSlideImageUri(cleanUrl) || cleanUrl.length > 258000) {
    throw new Error('Image is too large or invalid. Please choose a photo under 250KB.');
  }
  try {
    await setDoc(doc(db, 'promo_slides', slideId), {
      id: slideId,
      slot: slide.slot,
      title: slide.title.trim().slice(0, 80),
      linkUrl: slide.linkUrl.trim().slice(0, 200),
      imageDataUrl: cleanUrl,
      naturalWidth: Math.max(1, Math.min(10000, Math.round(slide.naturalWidth || 800))),
      naturalHeight: Math.max(1, Math.min(10000, Math.round(slide.naturalHeight || 600))),
      active: Boolean(slide.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `promo_slides/${slideId}`);
  }
}

export async function deletePromoSlide(slot: number): Promise<void> {
  const slideId = `slide_${slot}`;
  try {
    await deleteDoc(doc(db, 'promo_slides', slideId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `promo_slides/${slideId}`);
  }
}

// =======================================================
// CONTACT US SUPPORT INQUIRIES
// =======================================================
export async function submitSupportInquiry(params: {
  uid: string;
  name: string;
  email: string;
  telegramOrPhone: string;
  subject: string;
  message: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanName = params.name.trim().slice(0, 60);
  const cleanEmail = params.email.trim().slice(0, 120);
  const cleanSubject = params.subject.trim().slice(0, 100);
  const cleanMessage = params.message.trim().slice(0, 1000);
  if (cleanName.length < 1 || cleanEmail.length < 3 || cleanSubject.length < 1 || cleanMessage.length < 1) {
    return { ok: false, error: 'Please complete Name, Email, Subject, and Message.' };
  }
  const inquiryId = `inq_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`;
  try {
    await setDoc(doc(db, 'support_inquiries', inquiryId), {
      id: inquiryId,
      uid: params.uid,
      name: cleanName,
      email: cleanEmail,
      telegramOrPhone: params.telegramOrPhone.trim().slice(0, 64),
      subject: cleanSubject,
      message: cleanMessage,
      status: 'open',
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_inquiries/${inquiryId}`);
  }
}

export function subscribeSupportInquiries(
  onUpdate: (inquiries: SupportInquiry[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'support_inquiries'), where('status', 'in', ['open', 'resolved']), limit(40)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SupportInquiry)
        .sort((a, b) => {
          const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return tb - ta;
        });
      onUpdate(list);
    },
    () => onUpdate([])
  );
}

export async function updateSupportInquiryStatus(
  inquiryId: string,
  status: 'open' | 'resolved'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'support_inquiries', inquiryId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_inquiries/${inquiryId}`);
  }
}

// =======================================================
// ADMIN SUPER ADMIN & DEMO PROFILE STUDIO
// =======================================================
export async function adminSaveProfilePicAndDetails(
  target: PlayerProfile,
  updates: {
    displayName: string;
    bio: string;
    activeFrame?: string;
    photoDataUrl?: string;
    coverPhotoDataUrl?: string;
    country?: string;
    coins?: number;
  }
): Promise<PlayerProfile> {
  if (updates.photoDataUrl && updates.photoDataUrl.length > 148000) {
    throw new Error('Profile photo is too large. Please pick a smaller image (under 140KB).');
  }
  if (updates.coverPhotoDataUrl && updates.coverPhotoDataUrl.length > 148000) {
    throw new Error('Cover photo is too large. Please pick a smaller image (under 140KB).');
  }

  const nextAvatar = {
    ...(target.avatarConfig || DEFAULT_AVATAR_CONFIG),
    ...(updates.photoDataUrl !== undefined ? { photoDataUrl: updates.photoDataUrl } : {}),
    ...(updates.coverPhotoDataUrl !== undefined ? { coverPhotoDataUrl: updates.coverPhotoDataUrl } : {}),
  };

  const patch = {
    displayName: updates.displayName.trim().slice(0, 40) || target.displayName,
    bio: updates.bio.trim().slice(0, 200),
    activeFrame: (updates.activeFrame || target.activeFrame || 'frame_bronze').slice(0, 32),
    country: (updates.country ?? target.country ?? 'India').trim().slice(0, 40) || 'India',
    coins: typeof updates.coins === 'number' && Number.isFinite(updates.coins)
      ? Math.max(0, Math.round(updates.coins))
      : target.coins,
    avatarConfig: nextAvatar,
  };

  await safeUpdatePlayerDoc(target.uid, patch, true);

  const updatedProfile: PlayerProfile = {
    ...target,
    ...patch,
  };
  if (auth.currentUser?.uid === target.uid) {
    saveOfflineProfileCache(target.uid, updatedProfile);
  }
  return updatedProfile;
}

export async function adminCreateDemoUserProfile(params: {
  displayName: string;
  username: string;
  bio: string;
  country: string;
  coins: number;
  photoDataUrl: string;
}): Promise<{ ok: boolean; playerCode?: string; error?: string }> {
  const cleanName = params.displayName.trim().slice(0, 40);
  const cleanUser = params.username.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  if (cleanName.length < 2 || cleanUser.length < 3) {
    return { ok: false, error: 'Display Name (2+ chars) and alphanumeric Username (3–16 chars) are required.' };
  }

  const demoUid = `demo_${cleanUser.toLowerCase()}_${Math.floor(100 + Math.random() * 899)}`;
  const counterRef = doc(db, 'system_counters', 'player_seq');

  try {
    const code = await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(counterRef);
      const nextSeq = cSnap.exists() ? (cSnap.data().nextSeq as number) + 1 : 1;
      const seqPadded = nextSeq < 10 ? `0${nextSeq}` : `${nextSeq}`;
      const playerCode = `DEMO${seqPadded}${Math.floor(10 + Math.random() * 89)}`.slice(0, 16);
      const roomId = String(500000 + nextSeq * 19 + Math.floor(Math.random() * 9));
      const uLower = cleanUser.toLowerCase();

      const uSnap = await tx.get(doc(db, 'unique_handles', uLower));
      if (uSnap.exists()) throw new Error('USERNAME_TAKEN');

      if (cSnap.exists()) {
        tx.update(counterRef, { nextSeq, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { nextSeq: 1, updatedAt: serverTimestamp() });
      }

      tx.set(doc(db, 'unique_handles', playerCode.toLowerCase()), {
        key: playerCode.toLowerCase(),
        kind: 'playerCode',
        ownerUid: demoUid,
        createdAt: serverTimestamp(),
      });
      tx.set(doc(db, 'unique_handles', uLower), {
        key: uLower,
        kind: 'username',
        ownerUid: demoUid,
        createdAt: serverTimestamp(),
      });
      tx.set(doc(db, 'unique_handles', roomId), {
        key: roomId,
        kind: 'roomId',
        ownerUid: demoUid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'players', demoUid), {
        uid: demoUid,
        playerCode,
        username: cleanUser,
        usernameLower: uLower,
        roomId,
        sponsorId: '',
        displayName: cleanName,
        bio: params.bio.trim().slice(0, 200) || 'RGS Featured Demo Player & Challenger!',
        gender: 'other',
        coins: Math.max(0, Math.round(params.coins || 1200)),
        blueCoins: 50,
        orangeCoins: 50,
        diamonds: 40,
        cosmeticShards: 2,
        exp: 240,
        level: 4,
        charm: 120,
        activeness: 95,
        streakDays: 3,
        lastCheckInDate: '',
        claimedWeeklyDays: [],
        completedTasks: [],
        ownedFrames: ['frame_bronze', 'frame_cobalt_pulse'],
        activeFrame: 'frame_cobalt_pulse',
        ownedSkins: ['skin_default'],
        avatarConfig: {
          ...DEFAULT_AVATAR_CONFIG,
          ...(params.photoDataUrl ? { photoDataUrl: params.photoDataUrl } : {}),
        },
        guildId: '',
        guildName: '',
        relationshipPartnerUid: '',
        relationshipPartnerName: '',
        relationshipTag: 'NONE',
        relationshipPoints: 0,
        isMuted: false,
        isBanned: false,
        role: 'user',
        inviteCount: 0,
        gamesPlayed: 8,
        gamesWon: 4,
        totalCoinsGifted: 0,
        giftsSentCount: 0,
        interests: ['Party', 'Gaming'],
        preferredLanguage: 'English',
        lastPlayedGame: 'NONE',
        featuredBadge: '',
        country: params.country.trim().slice(0, 40) || 'India',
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
        registrationCompleted: true,
        adminNote: 'Demo Profile',
        watchedRoomIds: [],
        securityQuestion: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return playerCode;
    });
    return { ok: true, playerCode: code };
  } catch (err) {
    if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
      return { ok: false, error: 'That Demo Username is already taken.' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to create demo profile.' };
  }
}
