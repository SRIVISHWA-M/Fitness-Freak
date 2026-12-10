import {
  ActiveWorkoutSession,
  DayOfWeek,
  DayWorkoutPlan,
  Exercise,
  SessionsByDay,
  WorkoutHistoryEntry,
} from '../types/workout';

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDayOfWeek(date: Date = new Date()): DayOfWeek {
  const map: DayOfWeek[] = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];
  return map[date.getDay()];
}

export function getCurrentWeekKey(date: Date = new Date()): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset);
  return toLocalDateKey(d);
}

export function formatDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHumanDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  if (clamped < 60) return `${clamped}s`;
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins < 60) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function formatExerciseTarget(exercise: Exercise): string {
  const unit = exercise.targetType === 'reps' ? 'Reps' : 'sec';
  const suffix = exercise.perSide ? ' each' : '';
  return `${exercise.targetValue} ${unit}${suffix}`;
}

export function getTotalSetsInRoutine(routine: DayWorkoutPlan): number {
  return routine.exercises.reduce((sum, ex) => sum + ex.sets, 0);
}

export function getCompletedSetsForExercise(
  session: ActiveWorkoutSession | null,
  exerciseId: string
): number {
  if (!session) return 0;
  return session.completedSets.filter((s) => s.exerciseId === exerciseId).length;
}

export function getSessionCompletionPercentage(
  routine: DayWorkoutPlan,
  session: ActiveWorkoutSession | null
): number {
  const totalSets = getTotalSetsInRoutine(routine);
  if (totalSets === 0) return 0;
  if (!session || session.day !== routine.day) return 0;
  return Math.min(100, Math.round((session.completedSets.length / totalSets) * 100));
}

export type DayCompletionStatus = 'completed' | 'in_progress' | 'pending' | 'rest';

export interface DayOverviewItem {
  plan: DayWorkoutPlan;
  status: DayCompletionStatus;
  completionPercentage: number;
  isToday: boolean;
  latestEntryThisWeek: WorkoutHistoryEntry | null;
}

export interface WeeklyPlanOverview {
  days: DayOverviewItem[];
  completedCount: number;
  pendingCount: number;
  restCount: number;
  inProgressCount: number;
  weeklyCompletionRate: number;
}

export function getWeeklyPlanOverview(
  weeklyPlan: DayWorkoutPlan[],
  sessionsByDay: SessionsByDay,
  history: WorkoutHistoryEntry[],
  referenceDate: Date = new Date()
): WeeklyPlanOverview {
  const currentWeekKey = getCurrentWeekKey(referenceDate);
  const todayDay = getTodayDayOfWeek(referenceDate);

  const days: DayOverviewItem[] = weeklyPlan.map((plan) => {
    const activeSession = sessionsByDay[plan.day];
    const latestEntryThisWeek =
      history.find((h) => h.weekKey === currentWeekKey && h.day === plan.day) ?? null;

    let status: DayCompletionStatus = 'pending';
    let completionPercentage = 0;

    if (activeSession && activeSession.completedSets.length > 0) {
      status = 'in_progress';
      completionPercentage = getSessionCompletionPercentage(plan, activeSession);
    } else if (latestEntryThisWeek) {
      status = 'completed';
      completionPercentage = latestEntryThisWeek.completionPercentage;
    } else if (plan.isRestDay && plan.exercises.length === 0) {
      status = 'rest';
      completionPercentage = 0;
    } else if (plan.isRestDay) {
      status = 'rest';
      completionPercentage = 0;
    } else {
      status = 'pending';
      completionPercentage = 0;
    }

    return {
      plan,
      status,
      completionPercentage,
      isToday: plan.day === todayDay,
      latestEntryThisWeek,
    };
  });

  const completedCount = days.filter((d) => d.status === 'completed').length;
  const restCount = days.filter((d) => d.status === 'rest').length;
  const inProgressCount = days.filter((d) => d.status === 'in_progress').length;
  const pendingCount = days.filter(
    (d) => d.status === 'pending' || d.status === 'in_progress'
  ).length;
  const totalWorkoutDays = Math.max(1, 7 - restCount);
  const weeklyCompletionRate = Math.min(
    100,
    Math.round((completedCount / totalWorkoutDays) * 100)
  );

  return {
    days,
    completedCount,
    pendingCount,
    restCount,
    inProgressCount,
    weeklyCompletionRate,
  };
}

export function calculateWorkoutStreak(history: WorkoutHistoryEntry[]): number {
  if (history.length === 0) return 0;
  const uniqueDates = new Set(history.map((h) => h.dateKey));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let streak = 0;
  const cursor = new Date(today);

  if (!uniqueDates.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDates.has(toLocalDateKey(cursor))) {
      return 0;
    }
  }

  while (uniqueDates.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}
