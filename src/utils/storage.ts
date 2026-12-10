import {
  DAYS_OF_WEEK,
  DEFAULT_PREFERENCES,
  DEFAULT_WEEKLY_PLAN,
  EMPTY_SESSIONS_BY_DAY,
} from '../data/defaultWorkouts';
import {
  DayOfWeek,
  DayWorkoutPlan,
  SessionsByDay,
  UserPreferences,
  WorkoutHistoryEntry,
} from '../types/workout';

const LEGACY_KEYS = [
  'fittrack_weekly_plan_v2',
  'fittrack_selected_day_v2',
  'fittrack_sessions_by_day_v2',
  'fittrack_active_monitor_day_v2',
  'fittrack_history_v2',
  'fittrack_preferences_v1',
] as const;

let activeUserScope = 'anon';

export function setStorageScope(userId: string | null): void {
  activeUserScope = userId ? `u_${userId}` : 'anon';
}

export function getStorageScope(): string {
  return activeUserScope;
}

function scopedKey(name: string): string {
  return `fittrack_${activeUserScope}_${name}`;
}

const KEY_NAMES = {
  WEEKLY_PLAN: 'weekly_plan_v2',
  SELECTED_DAY: 'selected_day_v2',
  SESSIONS_BY_DAY: 'sessions_by_day_v2',
  ACTIVE_MONITOR_DAY: 'active_monitor_day_v2',
  HISTORY: 'history_v2',
  PREFERENCES: 'preferences_v1',
} as const;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadWeeklyPlan(): DayWorkoutPlan[] {
  const stored = safeRead<DayWorkoutPlan[]>(scopedKey(KEY_NAMES.WEEKLY_PLAN), DEFAULT_WEEKLY_PLAN);
  if (!Array.isArray(stored) || stored.length !== 7) {
    return DEFAULT_WEEKLY_PLAN;
  }
  const valid = stored.every(
    (item) =>
      item &&
      typeof item.day === 'string' &&
      DAYS_OF_WEEK.includes(item.day) &&
      Array.isArray(item.exercises)
  );
  return valid ? stored : DEFAULT_WEEKLY_PLAN;
}

export function saveWeeklyPlan(plan: DayWorkoutPlan[]): boolean {
  return safeWrite(scopedKey(KEY_NAMES.WEEKLY_PLAN), plan);
}

export function loadSelectedDay(fallbackDay: DayOfWeek): DayOfWeek {
  const stored = safeRead<DayOfWeek>(scopedKey(KEY_NAMES.SELECTED_DAY), fallbackDay);
  return DAYS_OF_WEEK.includes(stored) ? stored : fallbackDay;
}

export function saveSelectedDay(day: DayOfWeek): boolean {
  return safeWrite(scopedKey(KEY_NAMES.SELECTED_DAY), day);
}

export function loadSessionsByDay(): SessionsByDay {
  const stored = safeRead<Partial<SessionsByDay>>(scopedKey(KEY_NAMES.SESSIONS_BY_DAY), EMPTY_SESSIONS_BY_DAY);
  const merged: SessionsByDay = { ...EMPTY_SESSIONS_BY_DAY };
  for (const day of DAYS_OF_WEEK) {
    const s = stored?.[day];
    if (
      s &&
      typeof s.id === 'string' &&
      Array.isArray(s.completedSets) &&
      s.restTimer &&
      typeof s.restTimer.status === 'string'
    ) {
      merged[day] = s;
    }
  }
  return merged;
}

export function saveSessionsByDay(sessions: SessionsByDay): boolean {
  return safeWrite(scopedKey(KEY_NAMES.SESSIONS_BY_DAY), sessions);
}

export function loadActiveMonitorDay(): DayOfWeek | null {
  const stored = safeRead<DayOfWeek | null>(scopedKey(KEY_NAMES.ACTIVE_MONITOR_DAY), null);
  return stored && DAYS_OF_WEEK.includes(stored) ? stored : null;
}

export function saveActiveMonitorDay(day: DayOfWeek | null): boolean {
  if (day === null) {
    try {
      window.localStorage.removeItem(scopedKey(KEY_NAMES.ACTIVE_MONITOR_DAY));
      return true;
    } catch {
      return false;
    }
  }
  return safeWrite(scopedKey(KEY_NAMES.ACTIVE_MONITOR_DAY), day);
}

export function loadHistory(): WorkoutHistoryEntry[] {
  const history = safeRead<WorkoutHistoryEntry[]>(scopedKey(KEY_NAMES.HISTORY), []);
  return Array.isArray(history) ? history : [];
}

export function saveHistory(history: WorkoutHistoryEntry[]): boolean {
  return safeWrite(scopedKey(KEY_NAMES.HISTORY), history);
}

export function loadPreferences(): UserPreferences {
  const prefs = safeRead<Partial<UserPreferences>>(scopedKey(KEY_NAMES.PREFERENCES), DEFAULT_PREFERENCES);
  return { ...DEFAULT_PREFERENCES, ...prefs };
}

export function savePreferences(prefs: UserPreferences): boolean {
  return safeWrite(scopedKey(KEY_NAMES.PREFERENCES), prefs);
}

export function resetAllData(): void {
  try {
    Object.values(KEY_NAMES).forEach((name) => window.localStorage.removeItem(scopedKey(name)));
    LEGACY_KEYS.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // ignore storage errors
  }
}
