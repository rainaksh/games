import { PlayerProfile } from '../types/ioisplay';

const CACHE_KEY_PREFIX = 'ioisplay_offline_profile_v1_';

export interface DecryptedCloudSnapshot {
  playerCode?: string;
  username?: string;
  roomId?: string;
  coins?: number;
  exp?: number;
  level?: number;
  charm?: number;
  activeness?: number;
  avatarConfig?: PlayerProfile['avatarConfig'];
  preferredTheme?: 'light' | 'dark';
  wallpaperPreset?: string;
  lastActiveTab?: string;
  lastActiveRoomId?: string;
  syncedAt?: number;
}

/**
 * Encrypts a JSON profile payload with AES-GCM (using a deterministic device/user-derived key)
 * for cross-device encrypted cloud sync storage and offline fallback.
 */
async function deriveKey(uid: string): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const enc = new TextEncoder();
  const raw = enc.encode((uid + '_ioisplay_sync_key_2026').padEnd(32, '0').slice(0, 32));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptProfileSnapshot(uid: string, profile: PlayerProfile): Promise<string> {
  const payload = JSON.stringify({
    playerCode: profile.playerCode,
    username: profile.username,
    roomId: profile.roomId,
    coins: profile.coins,
    exp: profile.exp,
    level: profile.level,
    charm: profile.charm,
    activeness: profile.activeness,
    avatarConfig: profile.avatarConfig,
    preferredTheme: profile.preferredTheme || 'light',
    wallpaperPreset: profile.wallpaperPreset || '',
    lastActiveTab: profile.lastActiveTab || 'games',
    lastActiveRoomId: profile.lastActiveRoomId || '',
    syncedAt: Date.now(),
  });
  try {
    const key = await deriveKey(uid);
    if (!key) return btoa(unescape(encodeURIComponent(payload)));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(payload);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const combined = new Uint8Array(iv.length + cipher.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(cipher), iv.length);
    let bin = '';
    combined.forEach((b) => (bin += String.fromCharCode(b)));
    return 'AESGCM:' + btoa(bin);
  } catch {
    return btoa(unescape(encodeURIComponent(payload)));
  }
}

export async function decryptProfileSnapshot(
  uid: string,
  blob: string
): Promise<DecryptedCloudSnapshot | null> {
  if (!blob) return null;
  try {
    if (blob.startsWith('AESGCM:')) {
      const key = await deriveKey(uid);
      if (!key) return null;
      const bin = atob(blob.slice('AESGCM:'.length));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const iv = bytes.slice(0, 12);
      const cipher = bytes.slice(12);
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
      const decoded = new TextDecoder().decode(plainBuf);
      return JSON.parse(decoded) as DecryptedCloudSnapshot;
    }
    const decoded = decodeURIComponent(escape(atob(blob)));
    return JSON.parse(decoded) as DecryptedCloudSnapshot;
  } catch {
    return null;
  }
}

export function saveOfflineProfileCache(uid: string, profile: PlayerProfile) {
  try {
    localStorage.setItem(CACHE_KEY_PREFIX + uid, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineProfileCache(uid: string): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY_PREFIX + uid);
    if (!raw) return null;
    return JSON.parse(raw) as PlayerProfile;
  } catch {
    return null;
  }
}
