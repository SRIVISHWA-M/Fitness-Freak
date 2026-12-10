import {
  DayOfWeek,
  DayWorkoutPlan,
  ExerciseCategory,
  SessionsByDay,
  UserPreferences,
} from '../types/workout';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const EMPTY_SESSIONS_BY_DAY: SessionsByDay = {
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
};

export const DEFAULT_REST_BY_CATEGORY: Record<ExerciseCategory, number> = {
  strength: 60,
  bodyweight: 45,
  isometric: 45,
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  soundEnabled: true,
  soundType: 'double',
  soundVolume: 0.8,
  vibrationEnabled: true,
  defaultRestStrength: 60,
  defaultRestBodyweight: 45,
  defaultRestIsometric: 45,
  weeklyGoal: 6,
};

export const DEFAULT_WEEKLY_PLAN: DayWorkoutPlan[] = [
  {
    id: 'monday',
    day: 'monday',
    dayLabel: 'Monday',
    shortLabel: 'Mon',
    title: 'Monday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'tuesday',
    day: 'tuesday',
    dayLabel: 'Tuesday',
    shortLabel: 'Tue',
    title: 'Tuesday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'wednesday',
    day: 'wednesday',
    dayLabel: 'Wednesday',
    shortLabel: 'Wed',
    title: 'Wednesday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'thursday',
    day: 'thursday',
    dayLabel: 'Thursday',
    shortLabel: 'Thu',
    title: 'Thursday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'friday',
    day: 'friday',
    dayLabel: 'Friday',
    shortLabel: 'Fri',
    title: 'Friday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'saturday',
    day: 'saturday',
    dayLabel: 'Saturday',
    shortLabel: 'Sat',
    title: 'Saturday – Workout',
    category: 'Workout',
    isRestDay: false,
    estimatedMinutes: 0,
    exercises: [],
  },
  {
    id: 'sunday',
    day: 'sunday',
    dayLabel: 'Sunday',
    shortLabel: 'Sun',
    title: 'Sunday – Rest & Recovery',
    category: 'Rest & Recovery',
    isRestDay: true,
    estimatedMinutes: 0,
    exercises: [],
  },
];
