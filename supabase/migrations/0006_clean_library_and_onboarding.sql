-- 0006_clean_library_and_onboarding.sql
-- 1. Remove default preloaded exercises from seed_default_weekly_plan (without deleting existing user data)
-- 2. Add user_onboarding table with strict RLS for persistent first-login tutorial tracking

CREATE TABLE IF NOT EXISTS public.user_onboarding (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  skipped BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_onboarding_user_id ON public.user_onboarding(user_id);

DROP TRIGGER IF EXISTS trg_user_onboarding_updated_at ON public.user_onboarding;
CREATE TRIGGER trg_user_onboarding_updated_at
  BEFORE UPDATE ON public.user_onboarding
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_onboarding ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_onboarding' AND policyname = 'user_onboarding_select_own'
  ) THEN
    CREATE POLICY "user_onboarding_select_own"
      ON public.user_onboarding FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_onboarding' AND policyname = 'user_onboarding_insert_own'
  ) THEN
    CREATE POLICY "user_onboarding_insert_own"
      ON public.user_onboarding FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_onboarding' AND policyname = 'user_onboarding_update_own'
  ) THEN
    CREATE POLICY "user_onboarding_update_own"
      ON public.user_onboarding FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Seed empty Monday-Sunday plan shells only (no default/demo exercises)
CREATE OR REPLACE FUNCTION public.seed_default_weekly_plan(p_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id UUID;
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
  VALUES
    (v_plan_id, p_user_id, 1, 'Monday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 2, 'Tuesday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 3, 'Wednesday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 4, 'Thursday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 5, 'Friday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 6, 'Saturday – Workout', 'Workout', FALSE),
    (v_plan_id, p_user_id, 7, 'Sunday – Rest & Recovery', 'Rest & Recovery', TRUE);

  RETURN v_plan_id;
END;
$$;

-- Ensure new users also get a user_onboarding record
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

  INSERT INTO public.user_onboarding (user_id, completed, skipped)
  VALUES (NEW.id, FALSE, FALSE)
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM public.seed_default_weekly_plan(NEW.id);

  RETURN NEW;
END;
$$;

