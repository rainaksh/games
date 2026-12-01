import { useEffect, useState } from 'react';
import { doc, getDocFromServer, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseClient';
import { getAppBaseUrl } from '../utils/appUrl';

export const RGS_TIMEZONE = 'Asia/Kolkata';
export const RGS_UTC_OFFSET_MS = 5.5 * 60 * 60 * 1000; // GMT+5:30 (IST), 12:00 AM daily reset

export type LiveTimeSource =
  | 'timeapi.io'
  | 'worldtimeapi.org'
  | 'server-date-header'
  | 'firestore-server'
  | 'device-fallback';

export interface LiveTimeSnapshot {
  nowMs: number;
  todayKey: string;
  yesterdayKey: string;
  istClock12h: string;
  istClock24h: string;
  countdownFormatted: string;
  msUntilMidnight: number;
  isLiveSynced: boolean;
  source: LiveTimeSource;
  lastSyncedAtMs: number | null;
}

interface TimeAnchorState {
  baseEpochMs: number;
  basePerfMs: number;
  source: LiveTimeSource;
  isLiveSynced: boolean;
  lastSyncedAtPerfMs: number;
  lastSyncedAtMs: number | null;
}

const SYNC_TTL_MS = 5 * 60 * 1000; // Re-sync live API every 5 minutes
const CLAIM_FRESHNESS_MS = 60 * 1000; // Re-sync if older than 60s before claiming rewards
const API_TIMEOUT_MS = 3200;

let anchor: TimeAnchorState = {
  baseEpochMs: Date.now(),
  basePerfMs: typeof performance !== 'undefined' ? performance.now() : 0,
  source: 'device-fallback',
  isLiveSynced: false,
  lastSyncedAtPerfMs: -Infinity,
  lastSyncedAtMs: null,
};

let pendingSync: Promise<LiveTimeSnapshot> | null = null;
const listeners = new Set<() => void>();

function getPerfNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function setAnchor(epochMs: number, source: LiveTimeSource, isLiveSynced: boolean): void {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return;
  const perfNow = getPerfNow();
  anchor = {
    baseEpochMs: epochMs,
    basePerfMs: perfNow,
    source,
    isLiveSynced,
    lastSyncedAtPerfMs: perfNow,
    lastSyncedAtMs: epochMs,
  };
  notifyListeners();
}

export function getLiveNowMs(): number {
  if (anchor.isLiveSynced) {
    const elapsed = Math.max(0, getPerfNow() - anchor.basePerfMs);
    return Math.round(anchor.baseEpochMs + elapsed);
  }
  return Date.now();
}

export function getLiveIstDateKey(offsetDays = 0, nowMs = getLiveNowMs()): string {
  const shifted = new Date(nowMs + RGS_UTC_OFFSET_MS + offsetDays * 86_400_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getIstClock24h(nowMs = getLiveNowMs()): string {
  const shifted = new Date(nowMs + RGS_UTC_OFFSET_MS);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getIstClock12h(nowMs = getLiveNowMs()): string {
  const shifted = new Date(nowMs + RGS_UTC_OFFSET_MS);
  const h24 = shifted.getUTCHours();
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mm} ${period}`;
}

export function getMsUntilMidnightIst(nowMs = getLiveNowMs()): number {
  const istMs = nowMs + RGS_UTC_OFFSET_MS;
  const msIntoDay = ((istMs % 86_400_000) + 86_400_000) % 86_400_000;
  const remaining = 86_400_000 - msIntoDay;
  return remaining <= 0 ? 86_400_000 : remaining;
}

export function formatDurationHms(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getLiveTimeSnapshot(): LiveTimeSnapshot {
  const nowMs = getLiveNowMs();
  const msUntilMidnight = getMsUntilMidnightIst(nowMs);
  return {
    nowMs,
    todayKey: getLiveIstDateKey(0, nowMs),
    yesterdayKey: getLiveIstDateKey(-1, nowMs),
    istClock12h: getIstClock12h(nowMs),
    istClock24h: getIstClock24h(nowMs),
    countdownFormatted: formatDurationHms(msUntilMidnight),
    msUntilMidnight,
    isLiveSynced: anchor.isLiveSynced,
    source: anchor.source,
    lastSyncedAtMs: anchor.lastSyncedAtMs,
  };
}

/**
 * Calibrate clock from a server-generated Firestore Timestamp if no higher-precision
 * live time API sync is currently active.
 */
export function calibrateWithFirestoreTimestamp(ts: unknown): void {
  if (!ts || typeof ts !== 'object') return;
  let millis: number | null = null;
  if (ts instanceof Timestamp) {
    millis = ts.toMillis();
  } else {
    const maybe = ts as { toMillis?: () => number };
    if (typeof maybe.toMillis === 'function') {
      const m = maybe.toMillis();
      if (Number.isFinite(m) && m > 0) millis = m;
    }
  }
  if (millis !== null && !anchor.isLiveSynced) {
    setAnchor(millis, 'firestore-server', true);
  }
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromTimeApiIo(): Promise<number> {
  const t0 = getPerfNow();
  const res = await fetchWithTimeout(
    `https://timeapi.io/api/time/current/zone?timeZone=${encodeURIComponent(RGS_TIMEZONE)}`
  );
  if (!res.ok) throw new Error(`timeapi.io HTTP ${res.status}`);
  const rttHalf = (getPerfNow() - t0) / 2;
  const data = (await res.json()) as {
    year?: number;
    month?: number;
    day?: number;
    hour?: number;
    minute?: number;
    seconds?: number;
    milliSeconds?: number;
    dateTime?: string;
  };
  if (
    typeof data.year === 'number' &&
    typeof data.month === 'number' &&
    typeof data.day === 'number' &&
    typeof data.hour === 'number' &&
    typeof data.minute === 'number' &&
    typeof data.seconds === 'number'
  ) {
    const istUtcWall = Date.UTC(
      data.year,
      data.month - 1,
      data.day,
      data.hour,
      data.minute,
      data.seconds,
      typeof data.milliSeconds === 'number' ? data.milliSeconds : 0
    );
    return Math.round(istUtcWall - RGS_UTC_OFFSET_MS + rttHalf);
  }
  if (typeof data.dateTime === 'string') {
    const parsed = Date.parse(`${data.dateTime}+05:30`);
    if (Number.isFinite(parsed)) return Math.round(parsed + rttHalf);
  }
  throw new Error('Invalid timeapi.io payload');
}

async function fetchFromWorldTimeApi(): Promise<number> {
  const t0 = getPerfNow();
  const res = await fetchWithTimeout(
    `https://worldtimeapi.org/api/timezone/${encodeURIComponent(RGS_TIMEZONE)}`
  );
  if (!res.ok) throw new Error(`worldtimeapi.org HTTP ${res.status}`);
  const rttHalf = (getPerfNow() - t0) / 2;
  const data = (await res.json()) as { unixtime?: number; utc_datetime?: string; datetime?: string };
  if (typeof data.utc_datetime === 'string') {
    const parsed = Date.parse(data.utc_datetime);
    if (Number.isFinite(parsed)) return Math.round(parsed + rttHalf);
  }
  if (typeof data.unixtime === 'number' && Number.isFinite(data.unixtime)) {
    return Math.round(data.unixtime * 1000 + rttHalf);
  }
  throw new Error('Invalid worldtimeapi.org payload');
}

async function fetchFromSameOriginDateHeader(): Promise<number> {
  if (typeof window === 'undefined' || !window.location?.origin) {
    throw new Error('No window origin');
  }
  const t0 = getPerfNow();
  const res = await fetchWithTimeout(`${getAppBaseUrl()}?rgs_ts=${Date.now()}`, {
    method: 'HEAD',
  });
  const dateHeader = res.headers.get('date');
  if (!dateHeader) throw new Error('Missing Date header');
  const parsed = Date.parse(dateHeader);
  if (!Number.isFinite(parsed)) throw new Error('Invalid Date header');
  const rttHalf = (getPerfNow() - t0) / 2;
  return Math.round(parsed + 500 + rttHalf);
}

async function fetchFromFirestoreServerTimestamp(uid?: string): Promise<number> {
  const resolvedUid = uid || auth.currentUser?.uid;
  if (!resolvedUid) throw new Error('No uid for Firestore time sync');
  const privRef = doc(db, 'users_private', resolvedUid);
  const preSnap = await getDocFromServer(privRef);
  if (!preSnap.exists()) {
    throw new Error('Private sync doc missing');
  }
  const d = preSnap.data();
  if (
    typeof d.uid === 'string' &&
    typeof d.email === 'string' &&
    d.notificationPrefs &&
    typeof d.encryptedSyncBlob === 'string'
  ) {
    await updateDoc(privRef, {
      updatedAt: serverTimestamp(),
    });
    const postSnap = await getDocFromServer(privRef);
    const ts = postSnap.exists() ? postSnap.data().updatedAt : null;
    if (ts instanceof Timestamp) return ts.toMillis();
    if (ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
      return (ts as { toMillis: () => number }).toMillis();
    }
  }
  const existingTs = d.updatedAt;
  if (existingTs instanceof Timestamp) return existingTs.toMillis();
  if (existingTs && typeof (existingTs as { toMillis?: unknown }).toMillis === 'function') {
    return (existingTs as { toMillis: () => number }).toMillis();
  }
  throw new Error('Firestore server timestamp unavailable');
}

export async function syncLiveApiTime(
  force = false,
  uid?: string
): Promise<LiveTimeSnapshot> {
  if (typeof window === 'undefined') {
    return getLiveTimeSnapshot();
  }

  const age = getPerfNow() - anchor.lastSyncedAtPerfMs;
  if (!force && anchor.isLiveSynced && age >= 0 && age < SYNC_TTL_MS) {
    return getLiveTimeSnapshot();
  }

  if (pendingSync) {
    return pendingSync;
  }

  const targetUid = uid || auth.currentUser?.uid;

  pendingSync = (async () => {
    try {
      // 1. Live timeapi.io IST endpoint
      try {
        const epochMs = await fetchFromTimeApiIo();
        setAnchor(epochMs, 'timeapi.io', true);
        return getLiveTimeSnapshot();
      } catch {
        // Fallback next
      }

      // 2. Live worldtimeapi.org IST endpoint
      try {
        const epochMs = await fetchFromWorldTimeApi();
        setAnchor(epochMs, 'worldtimeapi.org', true);
        return getLiveTimeSnapshot();
      } catch {
        // Fallback next
      }

      // 3. Same-origin HTTP server Date header (zero Firestore writes)
      try {
        const epochMs = await fetchFromSameOriginDateHeader();
        setAnchor(epochMs, 'server-date-header', true);
        return getLiveTimeSnapshot();
      } catch {
        // Fallback next
      }

      // 4. Firestore serverTimestamp verification (authenticated sessions)
      if (targetUid) {
        try {
          const epochMs = await fetchFromFirestoreServerTimestamp(targetUid);
          setAnchor(epochMs, 'firestore-server', true);
          return getLiveTimeSnapshot();
        } catch {
          // Offline / unreachable
        }
      }

      return getLiveTimeSnapshot();
    } finally {
      pendingSync = null;
    }
  })();

  return pendingSync;
}

export async function refreshLiveApiTime(uid?: string): Promise<LiveTimeSnapshot> {
  return syncLiveApiTime(true, uid || auth.currentUser?.uid);
}

/**
 * Ensures live network/server time has been freshly synchronized before executing
 * a daily/weekly reward claim so manipulated device clocks cannot bypass 12:00 AM resets.
 */
export async function ensureLiveTimeSyncedForClaim(uid: string): Promise<LiveTimeSnapshot> {
  const age = getPerfNow() - anchor.lastSyncedAtPerfMs;
  const needsFreshSync = !anchor.isLiveSynced || age > CLAIM_FRESHNESS_MS || age < 0;
  if (needsFreshSync) {
    return syncLiveApiTime(true, uid);
  }
  return getLiveTimeSnapshot();
}

export function subscribeLiveTimeUpdates(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useLiveApiTime(tickMs = 1000): LiveTimeSnapshot {
  const [snapshot, setSnapshot] = useState<LiveTimeSnapshot>(() => getLiveTimeSnapshot());

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) setSnapshot(getLiveTimeSnapshot());
    };

    syncLiveApiTime(false, auth.currentUser?.uid).then(refresh).catch(() => {});

    const unsub = subscribeLiveTimeUpdates(refresh);
    const interval = window.setInterval(() => {
      const current = getLiveTimeSnapshot();
      setSnapshot(current);
      // Automatically re-sync right after crossing 12:00 AM or if cache expired
      const age = getPerfNow() - anchor.lastSyncedAtPerfMs;
      if (age >= SYNC_TTL_MS || current.msUntilMidnight <= 2000) {
        syncLiveApiTime(false, auth.currentUser?.uid).catch(() => {});
      }
    }, tickMs);

    const onFocusOrOnline = () => {
      syncLiveApiTime(false, auth.currentUser?.uid).then(refresh).catch(() => {});
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);

    return () => {
      active = false;
      unsub();
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    };
  }, [tickMs]);

  return snapshot;
}

