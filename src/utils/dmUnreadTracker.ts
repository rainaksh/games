export const DM_READ_EVENT = 'rgs-dm-read-changed';

export function getFirestoreTsMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.floor((obj.nanoseconds || 0) / 1e6);
    }
  }
  return 0;
}

function getStorageKey(uid: string): string {
  return `rgs_dm_last_read_${uid}`;
}

export function getDmLastReadMap(uid: string): Record<string, number> {
  if (!uid || typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function markDmThreadRead(uid: string, threadId: string, readAtMs?: number): void {
  if (!uid || !threadId || typeof window === 'undefined') return;
  try {
    const current = getDmLastReadMap(uid);
    const nextMs = Math.max(current[threadId] || 0, readAtMs || Date.now());
    if (nextMs === current[threadId]) return;
    current[threadId] = nextMs;
    localStorage.setItem(getStorageKey(uid), JSON.stringify(current));
    window.dispatchEvent(
      new CustomEvent(DM_READ_EVENT, {
        detail: { uid, threadId, readAtMs: nextMs },
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}
