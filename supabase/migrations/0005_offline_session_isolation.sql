-- 0005_offline_session_isolation.sql
-- Support client-generated session identifiers (client_session_id) so multiple
-- offline workouts on the same day never collide or attach to each other's
-- in-progress database sessions, while preserving online resume behavior.

ALTER TABLE public.workout_sessions
  ADD COLUMN IF NOT EXISTS client_session_id TEXT;

-- Replace the single-active-session-per-day index so offline sessions with distinct
-- client_session_id values can coexist safely, while online sessions (client_session_id IS NULL)
-- preserve one-active-session-per-day resume semantics.
DROP INDEX IF EXISTS public.uq_one_active_session_per_day;

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_online_session_per_day
  ON public.workout_sessions(user_id, workout_day_id)
  WHERE status = 'in_progress'
    AND workout_day_id IS NOT NULL
    AND client_session_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workout_sessions_user_client_id
  ON public.workout_sessions(user_id, client_session_id)
  WHERE client_session_id IS NOT NULL;

-- Drop the previous 1-argument overload so PostgREST RPC calls omitting
-- p_client_session_id resolve unambiguously to the 2-argument function.
DROP FUNCTION IF EXISTS public.start_workout_session(UUID);

-- Backward-compatible, concurrency-safe RPC: accepts optional p_client_session_id.
-- Uses auth.uid() exclusively for ownership; never trusts client-supplied user_id.
CREATE OR REPLACE FUNCTION public.start_workout_session(
  p_workout_day_id UUID,
  p_client_session_id TEXT DEFAULT NULL
)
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

  IF p_client_session_id IS NOT NULL THEN
    -- Idempotent lookup by (auth.uid(), client_session_id)
    SELECT id INTO v_session_id
    FROM public.workout_sessions
    WHERE user_id = v_user_id
      AND client_session_id = p_client_session_id
    LIMIT 1;

    IF v_session_id IS NOT NULL THEN
      RETURN v_session_id;
    END IF;
  ELSE
    -- Preserve existing online resume behavior for sessions without client_session_id
    SELECT id INTO v_session_id
    FROM public.workout_sessions
    WHERE user_id = v_user_id
      AND workout_day_id = p_workout_day_id
      AND status = 'in_progress'
      AND client_session_id IS NULL
    LIMIT 1;

    IF v_session_id IS NOT NULL THEN
      RETURN v_session_id;
    END IF;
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

  BEGIN
    INSERT INTO public.workout_sessions (
      user_id,
      plan_id,
      workout_day_id,
      client_session_id,
      plan_name_snapshot,
      day_name_snapshot,
      status,
      started_at
    ) VALUES (
      v_user_id,
      v_plan_id,
      p_workout_day_id,
      p_client_session_id,
      v_plan_name,
      v_day_title,
      'in_progress',
      now()
    )
    RETURNING id INTO v_session_id;
  EXCEPTION
    WHEN unique_violation THEN
      -- Concurrent request won the race; return the winning session ID without duplicating exercises/sets
      IF p_client_session_id IS NOT NULL THEN
        SELECT id INTO v_session_id
        FROM public.workout_sessions
        WHERE user_id = v_user_id
          AND client_session_id = p_client_session_id
        LIMIT 1;
      ELSE
        SELECT id INTO v_session_id
        FROM public.workout_sessions
        WHERE user_id = v_user_id
          AND workout_day_id = p_workout_day_id
          AND status = 'in_progress'
          AND client_session_id IS NULL
        LIMIT 1;
      END IF;

      IF v_session_id IS NOT NULL THEN
        RETURN v_session_id;
      END IF;
      RAISE;
  END;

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

REVOKE ALL ON FUNCTION public.start_workout_session(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_workout_session(UUID, TEXT) TO authenticated;
