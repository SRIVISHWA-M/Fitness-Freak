-- 0001_initial_schema.sql
-- FitTrack PostgreSQL Schema, Constraints, Indexes, and updated_at Triggers

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Automatic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. workout_plans
CREATE TABLE public.workout_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_workout_plans_user_id ON public.workout_plans(user_id);

CREATE TRIGGER trg_workout_plans_updated_at
  BEFORE UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. workout_days
CREATE TABLE public.workout_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.workout_plans(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  title TEXT NOT NULL,
  workout_type TEXT NOT NULL,
  is_rest_day BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_workout_days_plan_weekday UNIQUE (plan_id, weekday)
);

CREATE INDEX idx_workout_days_plan_id ON public.workout_days(plan_id);
CREATE INDEX idx_workout_days_user_id ON public.workout_days(user_id);

-- 4. plan_exercises
CREATE TABLE public.plan_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_day_id UUID NOT NULL REFERENCES public.workout_days(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  exercise_name TEXT NOT NULL,
  instructions TEXT,
  sets INTEGER NOT NULL CHECK (sets > 0),
  target_reps INTEGER CHECK (target_reps IS NULL OR target_reps > 0),
  target_duration_seconds INTEGER CHECK (target_duration_seconds IS NULL OR target_duration_seconds > 0),
  rest_seconds INTEGER NOT NULL DEFAULT 45 CHECK (rest_seconds >= 0),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_plan_exercises_day_id ON public.plan_exercises(workout_day_id);
CREATE INDEX idx_plan_exercises_user_id ON public.plan_exercises(user_id);

CREATE TRIGGER trg_plan_exercises_updated_at
  BEFORE UPDATE ON public.plan_exercises
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. workout_sessions
CREATE TABLE public.workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  plan_id UUID REFERENCES public.workout_plans(id) ON DELETE SET NULL,
  workout_day_id UUID REFERENCES public.workout_days(id) ON DELETE SET NULL,
  plan_name_snapshot TEXT NOT NULL,
  day_name_snapshot TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  total_rest_seconds INTEGER NOT NULL DEFAULT 0 CHECK (total_rest_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_workout_sessions_user_id ON public.workout_sessions(user_id);
CREATE INDEX idx_workout_sessions_day_id ON public.workout_sessions(workout_day_id);
CREATE INDEX idx_workout_sessions_user_completed_at ON public.workout_sessions(user_id, completed_at DESC);

-- Prevent duplicate in-progress sessions for the same user and workout day
CREATE UNIQUE INDEX uq_one_active_session_per_day
  ON public.workout_sessions(user_id, workout_day_id)
  WHERE status = 'in_progress' AND workout_day_id IS NOT NULL;

-- 6. session_exercises
CREATE TABLE public.session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  exercise_name_snapshot TEXT NOT NULL,
  target_sets INTEGER NOT NULL CHECK (target_sets > 0),
  target_reps INTEGER CHECK (target_reps IS NULL OR target_reps > 0),
  target_duration_seconds INTEGER CHECK (target_duration_seconds IS NULL OR target_duration_seconds > 0),
  rest_seconds INTEGER NOT NULL DEFAULT 45 CHECK (rest_seconds >= 0),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0)
);

CREATE INDEX idx_session_exercises_session_id ON public.session_exercises(session_id);
CREATE INDEX idx_session_exercises_user_id ON public.session_exercises(user_id);

-- 7. set_logs
CREATE TABLE public.set_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_exercise_id UUID NOT NULL REFERENCES public.session_exercises(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  set_number INTEGER NOT NULL CHECK (set_number > 0),
  target_reps INTEGER CHECK (target_reps IS NULL OR target_reps > 0),
  actual_reps INTEGER CHECK (actual_reps IS NULL OR actual_reps >= 0),
  target_duration_seconds INTEGER CHECK (target_duration_seconds IS NULL OR target_duration_seconds > 0),
  actual_duration_seconds INTEGER CHECK (actual_duration_seconds IS NULL OR actual_duration_seconds >= 0),
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  rest_started_at TIMESTAMPTZ,
  rest_ends_at TIMESTAMPTZ,
  actual_rest_seconds INTEGER NOT NULL DEFAULT 0 CHECK (actual_rest_seconds >= 0),
  CONSTRAINT uq_set_logs_exercise_set_number UNIQUE (session_exercise_id, set_number)
);

CREATE INDEX idx_set_logs_session_exercise_id ON public.set_logs(session_exercise_id);
CREATE INDEX idx_set_logs_session_id ON public.set_logs(session_id);
CREATE INDEX idx_set_logs_user_id ON public.set_logs(user_id);

-- 8. user_preferences
CREATE TABLE public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  default_rest_seconds INTEGER NOT NULL DEFAULT 45 CHECK (default_rest_seconds >= 0),
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sound_type TEXT NOT NULL DEFAULT 'double_beep',
  sound_volume NUMERIC NOT NULL DEFAULT 0.7 CHECK (sound_volume >= 0 AND sound_volume <= 1),
  vibration_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  warning_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  warning_seconds INTEGER NOT NULL DEFAULT 10 CHECK (warning_seconds >= 0),
  theme TEXT NOT NULL DEFAULT 'dark',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_preferences_user_id ON public.user_preferences(user_id);

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

