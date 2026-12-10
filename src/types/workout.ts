export type ExerciseCategory = 'strength' | 'bodyweight' | 'isometric';

export type ExerciseTargetType = 'reps' | 'duration';

export type ExerciseIconKey =
  | 'squat'
  | 'bridge'
  | 'wall-sit'
  | 'calf'
  | 'plank'
  | 'pushup'
  | 'lunge'
  | 'dumbbell'
  | 'core';

export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  icon: ExerciseIconKey;
  sets: number;
  targetValue: number;
  targetType: ExerciseTargetType;
  perSide?: boolean;
  restSeconds: number;
}

export interface DayWorkoutPlan {
  id: DayOfWeek;
  dbId?: string;
  planId?: string;
  day: DayOfWeek;
  dayLabel: string;
  shortLabel: string;
  title: string;
  category: string;
  isRestDay: boolean;
  estimatedMinutes: number;
  exercises: Exercise[];
}

// Alias for compatibility with monitor/summary components
export type WorkoutRoutine = DayWorkoutPlan;

export interface CompletedSetRecord {
  exerciseId: string;
  setNumber: number;
  repsCompleted: number;
  durationSeconds?: number;
  completedAt: number;
}

export type RestTimerStatus = 'idle' | 'running' | 'paused' | 'ready';

export interface RestTimerState {
  status: RestTimerStatus;
  totalSeconds: number;
  endTimeMs: number | null;
  remainingMs: number;
  startedAtMs: number | null;
  nextExerciseId: string;
  nextSetNumber: number;
}

export interface ActiveWorkoutSession {
  id: string;
  dbSessionId?: string;
  setLogIds?: Record<string, string>;
  day: DayOfWeek;
  routineId: string;
  routineTitle: string;
  category: string;
  startedAt: number;
  currentExerciseIndex: number;
  completedSets: CompletedSetRecord[];
  totalRestSeconds: number;
  restTimer: RestTimerState;
}

export type SessionsByDay = Record<DayOfWeek, ActiveWorkoutSession | null>;

export interface WorkoutHistoryEntry {
  id: string;
  day: DayOfWeek;
  dayLabel: string;
  category: string;
  routineId: string;
  routineTitle: string;
  weekKey: string;
  completedAt: number;
  dateKey: string;
  totalExercises: number;
  completedExercises: number;
  totalSets: number;
  setsCompleted: number;
  totalReps: number;
  totalWorkoutSeconds: number;
  totalRestSeconds: number;
  completionPercentage: number;
}

export type NotificationSoundType = 'single' | 'double' | 'digital' | 'voice';

export interface UserPreferences {
  soundEnabled: boolean;
  soundType: NotificationSoundType;
  soundVolume: number;
  vibrationEnabled: boolean;
  defaultRestStrength: number;
  defaultRestBodyweight: number;
  defaultRestIsometric: number;
  weeklyGoal: number;
}

export type NavTab = 'home' | 'workouts' | 'social' | 'progress' | 'profile';
