import { getIstClock24h, getLiveIstDateKey } from '../services/liveTimeService';

export interface DailyTaskTrackerState {
  dateKey: string;
  activities: string[];
  claimedDailyIds: string[];
  claimedFamilyIds: string[];
  claimedChests: number[];
  claimedFamilyChests: number[];
  todayActiveness: number;
  todayFamilyActiveness: number;
}

/**
 * Returns the current date string in GMT+5.5 (IST) using synced live API time,
 * resetting accurately at 12:00 AM (00:00 GMT+5.5).
 */
export function getTodayIstKey(): string {
  return getLiveIstDateKey(0);
}

export function getTodayUtcKey(): string {
  return getTodayIstKey();
}

export function getIstClockFormatted(): string {
  return getIstClock24h();
}

function getStorageKey(uid: string): string {
  return `ioisplay_daily_tasks_${uid}`;
}

function getMilestonesKey(uid: string): string {
  return `ioisplay_milestones_${uid}`;
}

function getFamilyPtsKey(uid: string): string {
  return `ioisplay_family_pts_${uid}`;
}

export function loadDailyTaskState(uid: string): DailyTaskTrackerState {
  const today = getTodayIstKey();
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyTaskTrackerState>;
      if (parsed && parsed.dateKey === today) {
        return {
          dateKey: today,
          activities: Array.isArray(parsed.activities) ? parsed.activities : ['login'],
          claimedDailyIds: Array.isArray(parsed.claimedDailyIds) ? parsed.claimedDailyIds : [],
          claimedFamilyIds: Array.isArray(parsed.claimedFamilyIds) ? parsed.claimedFamilyIds : [],
          claimedChests: Array.isArray(parsed.claimedChests) ? parsed.claimedChests : [],
          claimedFamilyChests: Array.isArray(parsed.claimedFamilyChests) ? parsed.claimedFamilyChests : [],
          todayActiveness: typeof parsed.todayActiveness === 'number' ? parsed.todayActiveness : 0,
          todayFamilyActiveness: typeof parsed.todayFamilyActiveness === 'number' ? parsed.todayFamilyActiveness : 0,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {
    dateKey: today,
    activities: ['login'],
    claimedDailyIds: [],
    claimedFamilyIds: [],
    claimedChests: [],
    claimedFamilyChests: [],
    todayActiveness: 0,
    todayFamilyActiveness: 0,
  };
}

export function saveDailyTaskState(uid: string, state: DailyTaskTrackerState): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function recordDailyActivity(uid: string, activityKey: string): DailyTaskTrackerState {
  const current = loadDailyTaskState(uid);
  const nextDaily = current.activities.includes(activityKey)
    ? current
    : { ...current, activities: [...current.activities, activityKey] };
  if (nextDaily !== current) {
    saveDailyTaskState(uid, nextDaily);
  }
  recordPermanentMilestone(uid, activityKey);
  return nextDaily;
}

export function loadPermanentMilestones(uid: string): string[] {
  try {
    const raw = localStorage.getItem(getMilestonesKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function recordPermanentMilestone(uid: string, key: string): void {
  try {
    const prev = loadPermanentMilestones(uid);
    if (!prev.includes(key)) {
      localStorage.setItem(getMilestonesKey(uid), JSON.stringify([...prev, key]));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadFamilyPoints(uid: string): number {
  try {
    const raw = localStorage.getItem(getFamilyPtsKey(uid));
    const val = raw ? Number(raw) : 60;
    return Number.isFinite(val) && val >= 0 ? val : 60;
  } catch {
    return 60;
  }
}

export function saveFamilyPoints(uid: string, pts: number): number {
  const safe = Math.max(0, Math.round(pts));
  try {
    localStorage.setItem(getFamilyPtsKey(uid), String(safe));
  } catch {
    // Ignore storage errors
  }
  return safe;
}
