-- 0004_schema_alignment.sql
-- Align PostgreSQL schema with FitTrack frontend models:
-- 1. Add category, icon, per_side to plan_exercises and session_exercises
-- 2. Add weekly_goal and per-category rest defaults to user_preferences
-- 3. Normalize sound_type values ('single', 'double', 'digital', 'voice')
-- 4. Update seed_default_weekly_plan and start_workout_session RPCs

-- 1. plan_exercises metadata columns
ALTER TABLE public.plan_exercises
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'strength'
    CHECK (category IN ('strength', 'bodyweight', 'isometric')),
  ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT 'dumbbell',
  ADD COLUMN IF NOT EXISTS per_side BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. session_exercises snapshot metadata columns
ALTER TABLE public.session_exercises
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'strength'
    CHECK (category IN ('strength', 'bodyweight', 'isometric')),
  ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT 'dumbbell',
  ADD COLUMN IF NOT EXISTS per_side BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. user_preferences alignment
ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS default_rest_strength INTEGER NOT NULL DEFAULT 60 CHECK (default_rest_strength >= 5),
  ADD COLUMN IF NOT EXISTS default_rest_bodyweight INTEGER NOT NULL DEFAULT 45 CHECK (default_rest_bodyweight >= 5),
  ADD COLUMN IF NOT EXISTS default_rest_isometric INTEGER NOT NULL DEFAULT 45 CHECK (default_rest_isometric >= 5),
  ADD COLUMN IF NOT EXISTS weekly_goal INTEGER NOT NULL DEFAULT 6 CHECK (weekly_goal BETWEEN 1 AND 7);

-- Normalize legacy 'double_beep' values if any exist
UPDATE public.user_preferences
SET sound_type = 'double'
WHERE sound_type = 'double_beep';

ALTER TABLE public.user_preferences
  ALTER COLUMN sound_type SET DEFAULT 'double';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_user_preferences_sound_type'
  ) THEN
    ALTER TABLE public.user_preferences
      ADD CONSTRAINT chk_user_preferences_sound_type
      CHECK (sound_type IN ('single', 'double', 'digital', 'voice'));
  END IF;
END $$;

-- 4. Allow deleting set_logs / session_exercises only for in_progress sessions owned by user
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'session_exercises' AND policyname = 'session_exercises_delete_in_progress'
  ) THEN
    CREATE POLICY "session_exercises_delete_in_progress"
      ON public.session_exercises FOR DELETE
      USING (
        auth.uid() = user_id
        AND EXISTS (
          SELECT 1 FROM public.workout_sessions ws
          WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'set_logs' AND policyname = 'set_logs_delete_in_progress'
  ) THEN
    CREATE POLICY "set_logs_delete_in_progress"
      ON public.set_logs FOR DELETE
      USING (
        auth.uid() = user_id
        AND EXISTS (
          SELECT 1 FROM public.workout_sessions ws
          WHERE ws.id = session_id AND ws.user_id = auth.uid() AND ws.status = 'in_progress'
        )
      );
  END IF;
END $$;

-- 5. Update seed_default_weekly_plan to include category, icon, per_side
CREATE OR REPLACE FUNCTION public.seed_default_weekly_plan(p_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id UUID;
  v_mon_id UUID;
  v_tue_id UUID;
  v_wed_id UUID;
  v_thu_id UUID;
  v_fri_id UUID;
  v_sat_id UUID;
  v_sun_id UUID;
BEGIN
  SELECT id INTO v_plan_id
  FROM public.workout_plans
  WHERE user_id = p_user_id AND is_active = TRUE
  LIMIT 1;

  IF v_plan_id IS NOT NULL THEN
    RETURN v_plan_id;
  END IF;

  INSERT INTO public.workout_plans (user_id, name, description, is_active)
  VALUES (p_user_id, 'Weekly Split', 'Editable Monday-to-Sunday workout routine', TRUE)
  RETURNING id INTO v_plan_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 1, 'Monday – Chest + Triceps', 'Chest + Triceps', FALSE)
  RETURNING id INTO v_mon_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 2, 'Tuesday – Back + Biceps', 'Back + Biceps', FALSE)
  RETURNING id INTO v_tue_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 3, 'Wednesday – Legs + Glutes', 'Legs + Glutes', FALSE)
  RETURNING id INTO v_wed_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 4, 'Thursday – Shoulders + Abs', 'Shoulders + Abs', FALSE)
  RETURNING id INTO v_thu_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 5, 'Friday – Full Body', 'Full Body', FALSE)
  RETURNING id INTO v_fri_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 6, 'Saturday – Core + Cardio', 'Core + Cardio', FALSE)
  RETURNING id INTO v_sat_id;

  INSERT INTO public.workout_days (plan_id, user_id, weekday, title, workout_type, is_rest_day)
  VALUES (v_plan_id, p_user_id, 7, 'Sunday – Rest & Recovery', 'Rest & Recovery', TRUE)
  RETURNING id INTO v_sun_id;

  INSERT INTO public.plan_exercises (
    workout_day_id, user_id, exercise_name, instructions, category, icon, per_side, sets, target_reps, target_duration_seconds, rest_seconds, position
  ) VALUES
    (v_wed_id, p_user_id, 'Slow Squats', 'Controlled 3-second eccentric descent', 'strength', 'squat', FALSE, 3, 15, NULL, 45, 0),
    (v_wed_id, p_user_id, 'Single-leg Glute Bridges', '10 reps each side', 'bodyweight', 'bridge', TRUE, 3, 10, NULL, 45, 1),
    (v_wed_id, p_user_id, 'Wall Sit', 'Hold 90-degree knee angle', 'isometric', 'wall-sit', FALSE, 3, NULL, 40, 45, 2),
    (v_wed_id, p_user_id, 'Calf Raises', 'Full range of motion with 1s pause at top', 'bodyweight', 'calf', FALSE, 3, 20, NULL, 45, 3),
    (v_wed_id, p_user_id, 'Side Plank', '30 seconds each side', 'isometric', 'plank', TRUE, 3, NULL, 30, 45, 4),
    (v_mon_id, p_user_id, 'Incline Push-ups', NULL, 'bodyweight', 'pushup', FALSE, 3, 15, NULL, 45, 0),
    (v_mon_id, p_user_id, 'Dumbbell Chest Press', NULL, 'strength', 'dumbbell', FALSE, 4, 12, NULL, 60, 1),
    (v_mon_id, p_user_id, 'Bench Tricep Dips', NULL, 'bodyweight', 'pushup', FALSE, 3, 12, NULL, 45, 2),
    (v_mon_id, p_user_id, 'Overhead Tricep Extension', NULL, 'strength', 'dumbbell', FALSE, 3, 12, NULL, 60, 3),
    (v_tue_id, p_user_id, 'Single-arm Dumbbell Rows', '12 reps each side', 'strength', 'dumbbell', TRUE, 3, 12, NULL, 60, 0),
    (v_tue_id, p_user_id, 'Superman Hold', NULL, 'isometric', 'plank', FALSE, 3, NULL, 30, 45, 1),
    (v_tue_id, p_user_id, 'Dumbbell Bicep Curls', NULL, 'strength', 'dumbbell', FALSE, 3, 12, NULL, 60, 2),
    (v_tue_id, p_user_id, 'Hammer Curls', NULL, 'strength', 'dumbbell', FALSE, 3, 10, NULL, 60, 3),
    (v_thu_id, p_user_id, 'Overhead Shoulder Press', NULL, 'strength', 'dumbbell', FALSE, 3, 12, NULL, 60, 0),
    (v_thu_id, p_user_id, 'Lateral Raises', NULL, 'strength', 'dumbbell', FALSE, 3, 15, NULL, 45, 1),
    (v_thu_id, p_user_id, 'Dead Bug', NULL, 'bodyweight', 'core', FALSE, 3, 12, NULL, 45, 2),
    (v_thu_id, p_user_id, 'Side Plank', '30 seconds each side', 'isometric', 'plank', TRUE, 3, NULL, 30, 45, 3),
    (v_fri_id, p_user_id, 'Reverse Lunges', '10 reps each side', 'bodyweight', 'lunge', TRUE, 3, 10, NULL, 45, 0),
    (v_fri_id, p_user_id, 'Push-ups', NULL, 'bodyweight', 'pushup', FALSE, 3, 15, NULL, 45, 1),
    (v_fri_id, p_user_id, 'Goblet Squats', NULL, 'strength', 'squat', FALSE, 3, 12, NULL, 60, 2),
    (v_fri_id, p_user_id, 'Forearm Plank', NULL, 'isometric', 'plank', FALSE, 3, NULL, 45, 45, 3),
    (v_sat_id, p_user_id, 'Mountain Climbers', NULL, 'bodyweight', 'core', FALSE, 3, NULL, 30, 45, 0),
    (v_sat_id, p_user_id, 'Jumping Jacks', NULL, 'bodyweight', 'lunge', FALSE, 3, NULL, 40, 45, 1),
    (v_sat_id, p_user_id, 'Bicycle Crunches', NULL, 'bodyweight', 'core', FALSE, 3, 20, NULL, 45, 2);

  RETURN v_plan_id;
END;
$$;

-- 6. Update start_workout_session RPC to copy category, icon, per_side into session_exercises
CREATE OR REPLACE FUNCTION public.start_workout_session(p_workout_day_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_session_id UUID;
  v_plan_id UUID;
  v_plan_name TEXT;
  v_day_title TEXT;
  v_ex RECORD;
  v_se_id UUID;
  v_set_num INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT id INTO v_session_id
  FROM public.workout_sessions
  WHERE user_id = v_user_id
    AND workout_day_id = p_workout_day_id
    AND status = 'in_progress'
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  SELECT wd.plan_id, wp.name, wd.title
  INTO v_plan_id, v_plan_name, v_day_title
  FROM public.workout_days wd
  JOIN public.workout_plans wp ON wp.id = wd.plan_id
  WHERE wd.id = p_workout_day_id
    AND wd.user_id = v_user_id;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Workout day not found or access denied';
  END IF;

  INSERT INTO public.workout_sessions (
    user_id, plan_id, workout_day_id, plan_name_snapshot, day_name_snapshot, status, started_at
  ) VALUES (
    v_user_id, v_plan_id, p_workout_day_id, v_plan_name, v_day_title, 'in_progress', now()
  )
  RETURNING id INTO v_session_id;

  FOR v_ex IN
    SELECT *
    FROM public.plan_exercises
    WHERE workout_day_id = p_workout_day_id AND user_id = v_user_id
    ORDER BY position ASC, created_at ASC
  LOOP
    INSERT INTO public.session_exercises (
      session_id, user_id, exercise_name_snapshot, category, icon, per_side, target_sets, target_reps, target_duration_seconds, rest_seconds, position
    ) VALUES (
      v_session_id, v_user_id, v_ex.exercise_name, v_ex.category, v_ex.icon, v_ex.per_side, v_ex.sets, v_ex.target_reps, v_ex.target_duration_seconds, v_ex.rest_seconds, v_ex.position
    )
    RETURNING id INTO v_se_id;

    FOR v_set_num IN 1..v_ex.sets LOOP
      INSERT INTO public.set_logs (
        session_exercise_id, session_id, user_id, set_number, target_reps, target_duration_seconds, is_completed
      ) VALUES (
        v_se_id, v_session_id, v_user_id, v_set_num, v_ex.target_reps, v_ex.target_duration_seconds, FALSE
      );
    END LOOP;
  END LOOP;

  RETURN v_session_id;
END;
$$;

