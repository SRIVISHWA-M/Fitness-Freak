import { getSupabaseClient } from '../lib/supabase';
import { Database } from '../types/database';
import {
  DayOfWeek,
  DayWorkoutPlan,
  Exercise,
  ExerciseCategory,
  ExerciseIconKey,
  NotificationSoundType,
  UserPreferences,
  WorkoutHistoryEntry,
} from '../types/workout';
import { getCurrentWeekKey, toLocalDateKey } from '../utils/stats';

export type WorkoutPlanRow = Database['public']['Tables']['workout_plans']['Row'];
export type WorkoutDayRow = Database['public']['Tables']['workout_days']['Row'];
export type PlanExerciseRow = Database['public']['Tables']['plan_exercises']['Row'];
export type WorkoutSessionRow = Database['public']['Tables']['workout_sessions']['Row'];
export type SetLogRow = Database['public']['Tables']['set_logs']['Row'];
export type UserPreferencesRow = Database['public']['Tables']['user_preferences']['Row'];

export interface WorkoutDayWithExercises extends WorkoutDayRow {
  plan_exercises: PlanExerciseRow[];
}

export interface PaginatedHistoryResult {
  items: WorkoutSessionRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface PersonalRecord {
  exerciseName: string;
  maxReps: number;
  maxDurationSeconds: number;
  achievedAt: string;
}

export interface AnalyticsSummary {
  totalWorkoutsCompleted: number;
  totalSetsCompleted: number;
  totalRepetitions: number;
  totalWorkoutDurationSeconds: number;
  personalRecords: PersonalRecord[];
}

const WEEKDAY_META: Record<
  number,
  { day: DayOfWeek; dayLabel: string; shortLabel: string }
> = {
  1: { day: 'monday', dayLabel: 'Monday', shortLabel: 'Mon' },
  2: { day: 'tuesday', dayLabel: 'Tuesday', shortLabel: 'Tue' },
  3: { day: 'wednesday', dayLabel: 'Wednesday', shortLabel: 'Wed' },
  4: { day: 'thursday', dayLabel: 'Thursday', shortLabel: 'Thu' },
  5: { day: 'friday', dayLabel: 'Friday', shortLabel: 'Fri' },
  6: { day: 'saturday', dayLabel: 'Saturday', shortLabel: 'Sat' },
  7: { day: 'sunday', dayLabel: 'Sunday', shortLabel: 'Sun' },
};

const VALID_ICONS: ExerciseIconKey[] = [
  'squat',
  'bridge',
  'wall-sit',
  'calf',
  'plank',
  'pushup',
  'lunge',
  'dumbbell',
  'core',
];

const VALID_SOUND_TYPES: NotificationSoundType[] = [
  'single',
  'double',
  'digital',
  'voice',
];

export function mapDbPlanToWeeklyPlan(days: WorkoutDayWithExercises[]): DayWorkoutPlan[] {
  const byWeekday = new Map<number, WorkoutDayWithExercises>();
  for (const d of days) {
    byWeekday.set(d.weekday, d);
  }

  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
    const meta = WEEKDAY_META[weekday];
    const row = byWeekday.get(weekday);
    if (!row) {
      return {
        id: meta.day,
        day: meta.day,
        dayLabel: meta.dayLabel,
        shortLabel: meta.shortLabel,
        title: `${meta.dayLabel} – Rest & Recovery`,
        category: 'Rest & Recovery',
        isRestDay: weekday === 7,
        estimatedMinutes: 0,
        exercises: [],
      };
    }

    const exercises: Exercise[] = (row.plan_exercises ?? []).map((ex) => {
      const targetType = ex.target_duration_seconds ? 'duration' : 'reps';
      const targetValue = ex.target_duration_seconds ?? ex.target_reps ?? 10;
      const category: ExerciseCategory =
        ex.category === 'bodyweight' || ex.category === 'isometric'
          ? ex.category
          : 'strength';
      const icon: ExerciseIconKey = VALID_ICONS.includes(ex.icon as ExerciseIconKey)
        ? (ex.icon as ExerciseIconKey)
        : 'dumbbell';

      return {
        id: ex.id,
        name: ex.exercise_name,
        category,
        icon,
        sets: ex.sets,
        targetValue,
        targetType,
        perSide: ex.per_side,
        restSeconds: ex.rest_seconds,
      };
    });

    const totalSets = exercises.reduce((s, e) => s + e.sets, 0);
    return {
      id: meta.day,
      dbId: row.id,
      planId: row.plan_id,
      day: meta.day,
      dayLabel: meta.dayLabel,
      shortLabel: meta.shortLabel,
      title: row.title,
      category: row.workout_type,
      isRestDay: row.is_rest_day,
      estimatedMinutes: row.is_rest_day ? 0 : Math.max(15, totalSets * 2),
      exercises,
    };
  });
}

export function mapDbPreferencesToUserPreferences(
  row: UserPreferencesRow
): UserPreferences {
  const rawSound = row.sound_type as string;
  const soundType: NotificationSoundType = VALID_SOUND_TYPES.includes(
    rawSound as NotificationSoundType
  )
    ? (rawSound as NotificationSoundType)
    : 'double';

  return {
    soundEnabled: row.sound_enabled,
    soundType,
    soundVolume: Number(row.sound_volume ?? 0.8),
    vibrationEnabled: row.vibration_enabled,
    defaultRestStrength: row.default_rest_strength ?? 60,
    defaultRestBodyweight: row.default_rest_bodyweight ?? 45,
    defaultRestIsometric: row.default_rest_isometric ?? 45,
    weeklyGoal: row.weekly_goal ?? 6,
  };
}

export function mapUserPreferencesToDbUpdate(
  prefs: UserPreferences
): Database['public']['Tables']['user_preferences']['Update'] {
  return {
    sound_enabled: prefs.soundEnabled,
    sound_type: prefs.soundType,
    sound_volume: Math.max(0, Math.min(1, prefs.soundVolume)),
    vibration_enabled: prefs.vibrationEnabled,
    default_rest_strength: prefs.defaultRestStrength,
    default_rest_bodyweight: prefs.defaultRestBodyweight,
    default_rest_isometric: prefs.defaultRestIsometric,
    weekly_goal: Math.max(1, Math.min(7, prefs.weeklyGoal)),
  };
}

export async function fetchWorkoutHistoryEntries(
  page = 1,
  pageSize = 20
): Promise<{ entries: WorkoutHistoryEntry[]; hasMore: boolean; totalCount: number }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { entries: [], hasMore: false, totalCount: 0 };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from('workout_sessions')
    .select(
      '*, session_exercises(id, target_sets, set_logs(is_completed, actual_reps))',
      { count: 'exact' }
    )
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .range(from, to);

  if (error) throw error;

  const entries: WorkoutHistoryEntry[] = (data ?? []).map((row) => {
    const completedAtMs = row.completed_at
      ? new Date(row.completed_at).getTime()
      : new Date(row.started_at).getTime();
    const completedDate = new Date(completedAtMs);

    const dayKey = (Object.values(WEEKDAY_META).find((m) =>
      row.day_name_snapshot.toLowerCase().startsWith(m.day)
    )?.day ?? 'monday') as DayOfWeek;
    const dayMeta =
      Object.values(WEEKDAY_META).find((m) => m.day === dayKey) ?? WEEKDAY_META[1];

    const sessionExercises = (row as unknown as {
      session_exercises?: {
        id: string;
        target_sets: number;
        set_logs?: { is_completed: boolean; actual_reps: number | null }[];
      }[];
    }).session_exercises ?? [];

    let totalSets = 0;
    let setsCompleted = 0;
    let totalReps = 0;
    let completedExercises = 0;

    for (const se of sessionExercises) {
      totalSets += se.target_sets;
      const doneLogs = (se.set_logs ?? []).filter((l) => l.is_completed);
      setsCompleted += doneLogs.length;
      if (doneLogs.length >= se.target_sets) completedExercises += 1;
      for (const l of doneLogs) {
        totalReps += l.actual_reps ?? 0;
      }
    }

    const completionPercentage =
      totalSets > 0 ? Math.min(100, Math.round((setsCompleted / totalSets) * 100)) : 100;

    return {
      id: row.id,
      day: dayKey,
      dayLabel: dayMeta.dayLabel,
      category: row.day_name_snapshot.split('–')[1]?.trim() ?? row.plan_name_snapshot,
      routineId: row.workout_day_id ?? dayKey,
      routineTitle: row.day_name_snapshot,
      weekKey: getCurrentWeekKey(completedDate),
      completedAt: completedAtMs,
      dateKey: toLocalDateKey(completedDate),
      totalExercises: sessionExercises.length,
      completedExercises,
      totalSets,
      setsCompleted,
      totalReps,
      totalWorkoutSeconds: row.duration_seconds,
      totalRestSeconds: row.total_rest_seconds,
      completionPercentage,
    };
  });

  const totalCount = count ?? 0;
  return {
    entries,
    totalCount,
    hasMore: from + (data?.length ?? 0) < totalCount,
  };
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 250
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

export async function fetchActiveWeeklyPlan(): Promise<{
  plan: WorkoutPlanRow | null;
  days: WorkoutDayWithExercises[];
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { plan: null, days: [] };

  return withRetry(async () => {
    const { data: plan, error: planErr } = await supabase
      .from('workout_plans')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (planErr) throw planErr;
    if (!plan) return { plan: null, days: [] };

    const { data: days, error: daysErr } = await supabase
      .from('workout_days')
      .select('*, plan_exercises(*)')
      .eq('plan_id', plan.id)
      .order('weekday', { ascending: true });

    if (daysErr) throw daysErr;

    const sortedDays: WorkoutDayWithExercises[] = (days ?? []).map((d) => ({
      ...d,
      plan_exercises: [...(d.plan_exercises ?? [])].sort(
        (a, b) => a.position - b.position
      ),
    }));

    return { plan, days: sortedDays };
  });
}

export async function updateWorkoutDay(
  dayId: string,
  updates: Database['public']['Tables']['workout_days']['Update']
): Promise<WorkoutDayRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('workout_days')
    .update(updates)
    .eq('id', dayId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function upsertPlanExercise(
  exercise: Database['public']['Tables']['plan_exercises']['Insert']
): Promise<PlanExerciseRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('plan_exercises')
    .upsert(exercise)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deletePlanExercise(exerciseId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase
    .from('plan_exercises')
    .delete()
    .eq('id', exerciseId);

  if (error) throw error;
}

export async function fetchWorkoutHistory(
  page = 1,
  pageSize = 20
): Promise<PaginatedHistoryResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { items: [], totalCount: 0, page, pageSize, hasMore: false };
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from('workout_sessions')
    .select('*', { count: 'exact' })
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .range(from, to);

  if (error) throw error;

  const totalCount = count ?? 0;
  return {
    items: data ?? [],
    totalCount,
    page,
    pageSize,
    hasMore: from + (data?.length ?? 0) < totalCount,
  };
}

export async function calculateAnalyticsFromRecords(): Promise<AnalyticsSummary> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      totalWorkoutsCompleted: 0,
      totalSetsCompleted: 0,
      totalRepetitions: 0,
      totalWorkoutDurationSeconds: 0,
      personalRecords: [],
    };
  }

  const [{ data: sessions, error: sErr }, { data: completedLogs, error: lErr }] =
    await Promise.all([
      supabase
        .from('workout_sessions')
        .select('id, duration_seconds')
        .eq('status', 'completed'),
      supabase
        .from('set_logs')
        .select(
          'actual_reps, actual_duration_seconds, completed_at, session_exercises(exercise_name_snapshot)'
        )
        .eq('is_completed', true),
    ]);

  if (sErr) throw sErr;
  if (lErr) throw lErr;

  const totalWorkoutsCompleted = sessions?.length ?? 0;
  const totalWorkoutDurationSeconds = (sessions ?? []).reduce(
    (sum, s) => sum + (s.duration_seconds ?? 0),
    0
  );

  let totalSetsCompleted = 0;
  let totalRepetitions = 0;
  const prMap = new Map<string, PersonalRecord>();

  for (const log of completedLogs ?? []) {
    totalSetsCompleted += 1;
    const reps = log.actual_reps ?? 0;
    const dur = log.actual_duration_seconds ?? 0;
    totalRepetitions += reps;

    const exRel = log.session_exercises as unknown as
      | { exercise_name_snapshot: string }
      | { exercise_name_snapshot: string }[]
      | null;
    const exName = Array.isArray(exRel)
      ? exRel[0]?.exercise_name_snapshot
      : exRel?.exercise_name_snapshot;

    if (exName) {
      const prev = prMap.get(exName);
      if (!prev || reps > prev.maxReps || dur > prev.maxDurationSeconds) {
        prMap.set(exName, {
          exerciseName: exName,
          maxReps: Math.max(prev?.maxReps ?? 0, reps),
          maxDurationSeconds: Math.max(prev?.maxDurationSeconds ?? 0, dur),
          achievedAt: log.completed_at ?? new Date().toISOString(),
        });
      }
    }
  }

  return {
    totalWorkoutsCompleted,
    totalSetsCompleted,
    totalRepetitions,
    totalWorkoutDurationSeconds,
    personalRecords: Array.from(prMap.values()),
  };
}

export async function fetchUserPreferences(): Promise<UserPreferencesRow | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function updateUserPreferencesDb(
  updates: Database['public']['Tables']['user_preferences']['Update']
): Promise<UserPreferencesRow | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) return null;

  const { data, error } = await supabase
    .from('user_preferences')
    .update(updates)
    .eq('user_id', userRes.user.id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

