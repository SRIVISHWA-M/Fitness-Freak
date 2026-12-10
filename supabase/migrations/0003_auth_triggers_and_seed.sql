-- 0003_auth_triggers_and_seed.sql
-- Automatic profile creation, default weekly plan seeding, and atomic session RPCs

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
  -- Return existing active plan if already seeded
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

  -- Preload Wednesday exercises as specified
  INSERT INTO public.plan_exercises (
    workout_day_id, user_id, exercise_name, instructions, sets, target_reps, target_duration_seconds, rest_seconds, position
  ) VALUES
    (v_wed_id, p_user_id, 'Slow Squats', 'Controlled 3-second eccentric descent', 3, 15, NULL, 45, 0),
    (v_wed_id, p_user_id, 'Single-leg Glute Bridges', '10 reps each side', 3, 10, NULL, 45, 1),
    (v_wed_id, p_user_id, 'Wall Sit', 'Hold 90-degree knee angle', 3, NULL, 40, 45, 2),
    (v_wed_id, p_user_id, 'Calf Raises', 'Full range of motion with 1s pause at top', 3, 20, NULL, 45, 3),
    (v_wed_id, p_user_id, 'Side Plank', '30 seconds each side', 3, NULL, 30, 45, 4);

  -- Default exercises for other training days
  INSERT INTO public.plan_exercises (
    workout_day_id, user_id, exercise_name, instructions, sets, target_reps, target_duration_seconds, rest_seconds, position
  ) VALUES
    (v_mon_id, p_user_id, 'Incline Push-ups', NULL, 3, 15, NULL, 45, 0),
    (v_mon_id, p_user_id, 'Dumbbell Chest Press', NULL, 4, 12, NULL, 60, 1),
    (v_mon_id, p_user_id, 'Bench Tricep Dips', NULL, 3, 12, NULL, 45, 2),
    (v_tue_id, p_user_id, 'Single-arm Dumbbell Rows', '12 reps each side', 3, 12, NULL, 60, 0),
    (v_tue_id, p_user_id, 'Superman Hold', NULL, 3, NULL, 30, 45, 1),
    (v_tue_id, p_user_id, 'Dumbbell Bicep Curls', NULL, 3, 12, NULL, 60, 2),
    (v_thu_id, p_user_id, 'Overhead Shoulder Press', NULL, 3, 12, NULL, 60, 0),
    (v_thu_id, p_user_id, 'Lateral Raises', NULL, 3, 15, NULL, 45, 1),
    (v_thu_id, p_user_id, 'Dead Bug', NULL, 3, 12, NULL, 45, 2),
    (v_fri_id, p_user_id, 'Reverse Lunges', '10 reps each side', 3, 10, NULL, 45, 0),
    (v_fri_id, p_user_id, 'Push-ups', NULL, 3, 15, NULL, 45, 1),
    (v_fri_id, p_user_id, 'Forearm Plank', NULL, 3, NULL, 45, 45, 2),
    (v_sat_id, p_user_id, 'Mountain Climbers', NULL, 3, NULL, 30, 45, 0),
    (v_sat_id, p_user_id, 'Jumping Jacks', NULL, 3, NULL, 40, 45, 1),
    (v_sat_id, p_user_id, 'Bicycle Crunches', NULL, 3, 20, NULL, 45, 2);

  RETURN v_plan_id;
END;
$$;

-- Trigger on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM public.seed_default_weekly_plan(NEW.id);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Atomic RPC: Start or return existing in-progress workout session for a day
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

  -- Return existing active session if present (prevents duplicate sessions)
  SELECT id INTO v_session_id
  FROM public.workout_sessions
  WHERE user_id = v_user_id
    AND workout_day_id = p_workout_day_id
    AND status = 'in_progress'
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- Load day and plan metadata (enforces ownership)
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
      session_id, user_id, exercise_name_snapshot, target_sets, target_reps, target_duration_seconds, rest_seconds, position
    ) VALUES (
      v_session_id, v_user_id, v_ex.exercise_name, v_ex.sets, v_ex.target_reps, v_ex.target_duration_seconds, v_ex.rest_seconds, v_ex.position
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

-- Atomic & idempotent RPC: Complete a set log and record rest timestamps
CREATE OR REPLACE FUNCTION public.complete_set_log(
  p_set_log_id UUID,
  p_actual_reps INTEGER DEFAULT NULL,
  p_actual_duration_seconds INTEGER DEFAULT NULL,
  p_rest_started_at TIMESTAMPTZ DEFAULT now(),
  p_rest_ends_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS public.set_logs
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_row public.set_logs;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Idempotent update: if already completed, return existing row without overwriting
  SELECT * INTO v_row
  FROM public.set_logs
  WHERE id = p_set_log_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Set log not found or access denied';
  END IF;

  IF v_row.is_completed THEN
    RETURN v_row;
  END IF;

  UPDATE public.set_logs
  SET
    actual_reps = COALESCE(p_actual_reps, target_reps),
    actual_duration_seconds = COALESCE(p_actual_duration_seconds, target_duration_seconds),
    is_completed = TRUE,
    completed_at = now(),
    rest_started_at = p_rest_started_at,
    rest_ends_at = p_rest_ends_at
  WHERE id = p_set_log_id AND user_id = v_user_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

