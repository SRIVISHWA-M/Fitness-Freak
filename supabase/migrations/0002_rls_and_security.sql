-- 0002_rls_and_security.sql
-- Strict Row Level Security (RLS) policies on every user-owned table

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.set_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- workout_plans
CREATE POLICY "workout_plans_select_own"
  ON public.workout_plans FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "workout_plans_insert_own"
  ON public.workout_plans FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "workout_plans_update_own"
  ON public.workout_plans FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "workout_plans_delete_own"
  ON public.workout_plans FOR DELETE
  USING (auth.uid() = user_id);

-- workout_days (verify ownership of parent workout_plans)
CREATE POLICY "workout_days_select_own"
  ON public.workout_days FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "workout_days_insert_own"
  ON public.workout_days FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_plans wp
      WHERE wp.id = plan_id AND wp.user_id = auth.uid()
    )
  );

CREATE POLICY "workout_days_update_own"
  ON public.workout_days FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_plans wp
      WHERE wp.id = plan_id AND wp.user_id = auth.uid()
    )
  );

CREATE POLICY "workout_days_delete_own"
  ON public.workout_days FOR DELETE
  USING (auth.uid() = user_id);

-- plan_exercises (verify ownership of parent workout_days)
CREATE POLICY "plan_exercises_select_own"
  ON public.plan_exercises FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "plan_exercises_insert_own"
  ON public.plan_exercises FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_days wd
      WHERE wd.id = workout_day_id AND wd.user_id = auth.uid()
    )
  );

CREATE POLICY "plan_exercises_update_own"
  ON public.plan_exercises FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_days wd
      WHERE wd.id = workout_day_id AND wd.user_id = auth.uid()
    )
  );

CREATE POLICY "plan_exercises_delete_own"
  ON public.plan_exercises FOR DELETE
  USING (auth.uid() = user_id);

-- workout_sessions (protect completed/abandoned historical records from modification)
CREATE POLICY "workout_sessions_select_own"
  ON public.workout_sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "workout_sessions_insert_own"
  ON public.workout_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "workout_sessions_update_in_progress_only"
  ON public.workout_sessions FOR UPDATE
  USING (auth.uid() = user_id AND status = 'in_progress')
  WITH CHECK (auth.uid() = user_id);

-- Only allow deleting in-progress/abandoned sessions; completed history is protected
CREATE POLICY "workout_sessions_delete_non_completed"
  ON public.workout_sessions FOR DELETE
  USING (auth.uid() = user_id AND status <> 'completed');

-- session_exercises (verify ownership of parent workout_sessions)
CREATE POLICY "session_exercises_select_own"
  ON public.session_exercises FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "session_exercises_insert_own"
  ON public.session_exercises FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
    )
  );

CREATE POLICY "session_exercises_update_in_progress"
  ON public.session_exercises FOR UPDATE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
    )
  )
  WITH CHECK (auth.uid() = user_id);

-- set_logs (verify ownership of parent session & session_exercise; protect completed history)
CREATE POLICY "set_logs_select_own"
  ON public.set_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "set_logs_insert_own"
  ON public.set_logs FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
    )
    AND EXISTS (
      SELECT 1 FROM public.session_exercises se
      WHERE se.id = session_exercise_id AND se.session_id = session_id AND se.user_id = auth.uid()
    )
  );

CREATE POLICY "set_logs_update_in_progress"
  ON public.set_logs FOR UPDATE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
    )
  )
  WITH CHECK (auth.uid() = user_id);

-- user_preferences
CREATE POLICY "user_preferences_select_own"
  ON public.user_preferences FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "user_preferences_insert_own"
  ON public.user_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_preferences_update_own"
  ON public.user_preferences FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

