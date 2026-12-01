import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from './firebaseClient';
import {
  DeviceSessionRecord,
  NotificationPrefs,
  PlayerProfile,
} from '../types/ioisplay';
import { encryptProfileSnapshot } from '../utils/cryptoSync';
import { safeUpdatePlayerDoc } from './playerService';

const LOCAL_DEVICE_ID_KEY = 'rgs_device_id_v1';

export function getOrCreateLocalDeviceId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_DEVICE_ID_KEY);
    if (existing && isValidFirestoreId(existing)) return existing;
    const generated = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(LOCAL_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_session_${Date.now().toString(36)}`;
  }
}

export function detectDeviceMetadata(): {
  deviceLabel: string;
  platform: 'mobile' | 'tablet' | 'desktop';
} {
  if (typeof navigator === 'undefined') {
    return { deviceLabel: 'Web Client', platform: 'desktop' };
  }
  const ua = navigator.userAgent || '';
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;

  let browser = 'Browser';
  if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';

  let os = 'Web';
  let platform: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (/Android/i.test(ua)) {
    os = 'Android';
    platform = /Mobile/i.test(ua) || width < 768 ? 'mobile' : 'tablet';
  } else if (/iPhone/i.test(ua)) {
    os = 'iPhone';
    platform = 'mobile';
  } else if (/iPad/i.test(ua)) {
    os = 'iPad';
    platform = 'tablet';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows PC';
    platform = 'desktop';
  } else if (/Macintosh|Mac OS/i.test(ua)) {
    os = 'Mac';
    platform = 'desktop';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    platform = 'desktop';
  }

  return {
    deviceLabel: `${browser} · ${os}`.slice(0, 80),
    platform,
  };
}

export async function registerOrHeartbeatDeviceSession(params: {
  uid: string;
  activeTab: string;
  activeRoomId: string;
  activeMatchId: string;
  darkMode: boolean;
  wallpaperPreset: string;
  cloudSaveRev?: number;
}): Promise<void> {
  if (!isValidFirestoreId(params.uid)) return;
  const deviceId = getOrCreateLocalDeviceId();
  const { deviceLabel, platform } = detectDeviceMetadata();
  const ref = doc(db, 'players', params.uid, 'device_sessions', deviceId);

  try {
    await setDoc(
      ref,
      {
        deviceId,
        uid: params.uid,
        deviceLabel,
        platform,
        activeTab: params.activeTab.slice(0, 24),
        activeRoomId: params.activeRoomId.slice(0, 16),
        activeMatchId: params.activeMatchId.slice(0, 40),
        cloudSaveRev: Math.max(1, Math.round(params.cloudSaveRev || 1)),
        darkMode: Boolean(params.darkMode),
        wallpaperPreset: (params.wallpaperPreset || '').slice(0, 40),
        status: 'online',
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Heartbeat must remain resilient offline or during auth transition
  }
}

export async function updateDeviceSessionActivity(params: {
  uid: string;
  activeTab: string;
  activeRoomId: string;
  activeMatchId: string;
  darkMode: boolean;
  wallpaperPreset: string;
  cloudSaveRev: number;
}): Promise<void> {
  if (!isValidFirestoreId(params.uid)) return;
  const deviceId = getOrCreateLocalDeviceId();
  const { deviceLabel, platform } = detectDeviceMetadata();
  const ref = doc(db, 'players', params.uid, 'device_sessions', deviceId);
  try {
    await updateDoc(ref, {
      deviceLabel,
      platform,
      activeTab: params.activeTab.slice(0, 24),
      activeRoomId: params.activeRoomId.slice(0, 16),
      activeMatchId: params.activeMatchId.slice(0, 40),
      cloudSaveRev: Math.max(1, Math.round(params.cloudSaveRev || 1)),
      darkMode: Boolean(params.darkMode),
      wallpaperPreset: (params.wallpaperPreset || '').slice(0, 40),
      lastActiveAt: serverTimestamp(),
    });
  } catch {
    await registerOrHeartbeatDeviceSession(params);
  }
}

export function subscribeDeviceSessions(
  uid: string,
  onData: (sessions: DeviceSessionRecord[]) => void
): () => void {
  if (!isValidFirestoreId(uid)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'players', uid, 'device_sessions'),
      where('uid', '==', uid)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as DeviceSessionRecord)
        .sort((a, b) => {
          const ta = (a.lastActiveAt as { seconds?: number } | undefined)?.seconds || 0;
          const tb = (b.lastActiveAt as { seconds?: number } | undefined)?.seconds || 0;
          return tb - ta;
        });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `players/${uid}/device_sessions`)
  );
}

export async function revokeDeviceSession(uid: string, targetDeviceId: string): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(targetDeviceId)) return;
  try {
    await updateDoc(doc(db, 'players', uid, 'device_sessions', targetDeviceId), {
      status: 'revoked',
      lastActiveAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${uid}/device_sessions/${targetDeviceId}`);
  }
}

export async function removeDeviceSessionDoc(uid: string, targetDeviceId: string): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(targetDeviceId)) return;
  try {
    await deleteDoc(doc(db, 'players', uid, 'device_sessions', targetDeviceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `players/${uid}/device_sessions/${targetDeviceId}`);
  }
}

/**
 * Saves cross-device Steam-style cloud state across PlayerProfile + encrypted users_private blob.
 */
export async function syncFullCloudProfileState(params: {
  player: PlayerProfile;
  notifPrefs: NotificationPrefs;
  darkMode: boolean;
  wallpaperPreset: string;
  activeTab: string;
  activeRoomId: string;
}): Promise<number> {
  const syncedMs = Date.now();
  const nextProfile: PlayerProfile = {
    ...params.player,
    preferredTheme: params.darkMode ? 'dark' : 'light',
    wallpaperPreset: params.wallpaperPreset.slice(0, 40),
    lastActiveTab: params.activeTab.slice(0, 24),
    lastActiveRoomId: params.activeRoomId.slice(0, 16),
    lastCloudSyncMs: syncedMs,
  };

  await safeUpdatePlayerDoc(params.player.uid, {
    preferredTheme: nextProfile.preferredTheme,
    wallpaperPreset: nextProfile.wallpaperPreset,
    lastActiveTab: nextProfile.lastActiveTab,
    lastActiveRoomId: nextProfile.lastActiveRoomId,
    lastCloudSyncMs: syncedMs,
  });

  const blob = await encryptProfileSnapshot(params.player.uid, nextProfile);
  await updateDoc(doc(db, 'users_private', params.player.uid), {
    notificationPrefs: params.notifPrefs,
    encryptedSyncBlob: blob,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  return syncedMs;
}
