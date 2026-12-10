-- supabase/seed.sql
-- Standalone seed script for local development or manual user seeding.
-- In production, public.handle_new_user() automatically seeds each new user on signup.

DO $$
DECLARE
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM auth.users ORDER BY created_at ASC LIMIT 1;
  IF v_user_id IS NOT NULL THEN
    PERFORM public.seed_default_weekly_plan(v_user_id);
  END IF;
END;
$$;

