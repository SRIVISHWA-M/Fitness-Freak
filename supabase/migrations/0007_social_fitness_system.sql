-- 0007_social_fitness_system.sql
-- Unique Friend IDs, Friendships, Friend Challenges, and Verified Progress Tracking

-- Uses built-in gen_random_uuid() (no external pgcrypto schema dependency)

-- 1. Unique non-sequential Friend ID generator (e.g. FF-A82K91)
CREATE OR REPLACE FUNCTION public.generate_unique_friend_id()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chars CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_bytes BYTEA;
  v_attempt INTEGER := 0;
  i INTEGER;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := 'FF-';
    FOR i IN 0..5 LOOP
      v_code := v_code || substr(v_chars, (get_byte(v_bytes, i) % length(v_chars)) + 1, 1);
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE friend_id = v_code) THEN
      RETURN v_code;
    END IF;

    IF v_attempt >= 25 THEN
      RAISE EXCEPTION 'Could not generate unique friend_id after 25 attempts';
    END IF;
  END LOOP;
END;
$$;

-- Add friend_id to profiles and backfill existing users safely
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS friend_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_friend_id
  ON public.profiles(friend_id)
  WHERE friend_id IS NOT NULL;

UPDATE public.profiles
SET friend_id = public.generate_unique_friend_id()
WHERE friend_id IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN friend_id SET NOT NULL;

-- Prevent users from modifying their friend_id (prevents impersonation)
CREATE OR REPLACE FUNCTION public.prevent_friend_id_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.friend_id IS NOT NULL AND NEW.friend_id IS DISTINCT FROM OLD.friend_id THEN
    RAISE EXCEPTION 'friend_id cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_immutable_friend_id ON public.profiles;
CREATE TRIGGER trg_profiles_immutable_friend_id
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_friend_id_change();

-- Update handle_new_user() to assign friend_id automatically on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url, friend_id)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    public.generate_unique_friend_id()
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

-- 2. Friendships table
CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  addressee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_friendships_not_self CHECK (requester_id <> addressee_id)
);

-- Prevent duplicate requests/friendships in either direction
CREATE UNIQUE INDEX IF NOT EXISTS uq_friendships_pair
  ON public.friendships(LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON public.friendships(requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON public.friendships(addressee_id);
CREATE INDEX IF NOT EXISTS idx_friendships_status ON public.friendships(status);

DROP TRIGGER IF EXISTS trg_friendships_updated_at ON public.friendships;
CREATE TRIGGER trg_friendships_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'friendships' AND policyname = 'friendships_select_own'
  ) THEN
    CREATE POLICY "friendships_select_own"
      ON public.friendships FOR SELECT
      USING (auth.uid() = requester_id OR auth.uid() = addressee_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'friendships' AND policyname = 'friendships_insert_requester'
  ) THEN
    CREATE POLICY "friendships_insert_requester"
      ON public.friendships FOR INSERT
      WITH CHECK (
        auth.uid() = requester_id
        AND requester_id <> addressee_id
        AND status = 'pending'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'friendships' AND policyname = 'friendships_update_addressee'
  ) THEN
    CREATE POLICY "friendships_update_addressee"
      ON public.friendships FOR UPDATE
      USING (auth.uid() = addressee_id)
      WITH CHECK (auth.uid() = addressee_id AND status IN ('accepted', 'rejected'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'friendships' AND policyname = 'friendships_delete_own'
  ) THEN
    CREATE POLICY "friendships_delete_own"
      ON public.friendships FOR DELETE
      USING (auth.uid() = requester_id OR auth.uid() = addressee_id);
  END IF;
END $$;

-- 3. Challenges, Participants, and Progress
CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title TEXT NOT NULL,
  description TEXT,
  challenge_type TEXT NOT NULL CHECK (
    challenge_type IN ('pushups', 'squats', 'plank', 'consistency', 'custom_exercise', 'custom_duration')
  ),
  custom_exercise_name TEXT,
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_challenges_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_challenges_creator_id ON public.challenges(creator_id);

DROP TRIGGER IF EXISTS trg_challenges_updated_at ON public.challenges;
CREATE TRIGGER trg_challenges_updated_at
  BEFORE UPDATE ON public.challenges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.challenge_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'rejected')),
  current_progress INTEGER NOT NULL DEFAULT 0 CHECK (current_progress >= 0),
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_challenge_participant UNIQUE (challenge_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_participants_challenge ON public.challenge_participants(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_participants_user ON public.challenge_participants(user_id);

DROP TRIGGER IF EXISTS trg_challenge_participants_updated_at ON public.challenge_participants;
CREATE TRIGGER trg_challenge_participants_updated_at
  BEFORE UPDATE ON public.challenge_participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.challenge_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.challenge_participants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  workout_session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  delta_value INTEGER NOT NULL CHECK (delta_value > 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_challenge_progress_session UNIQUE (challenge_id, workout_session_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_progress_challenge ON public.challenge_progress(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_progress_user ON public.challenge_progress(user_id);

ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_progress ENABLE ROW LEVEL SECURITY;

-- Challenges RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenges' AND policyname = 'challenges_select_participant'
  ) THEN
    CREATE POLICY "challenges_select_participant"
      ON public.challenges FOR SELECT
      USING (
        creator_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.challenge_participants cp
          WHERE cp.challenge_id = id AND cp.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenges' AND policyname = 'challenges_insert_own'
  ) THEN
    CREATE POLICY "challenges_insert_own"
      ON public.challenges FOR INSERT
      WITH CHECK (creator_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenges' AND policyname = 'challenges_update_creator'
  ) THEN
    CREATE POLICY "challenges_update_creator"
      ON public.challenges FOR UPDATE
      USING (creator_id = auth.uid())
      WITH CHECK (creator_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenges' AND policyname = 'challenges_delete_creator'
  ) THEN
    CREATE POLICY "challenges_delete_creator"
      ON public.challenges FOR DELETE
      USING (creator_id = auth.uid());
  END IF;
END $$;

-- Challenge Participants RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_participants' AND policyname = 'cp_select_visible'
  ) THEN
    CREATE POLICY "cp_select_visible"
      ON public.challenge_participants FOR SELECT
      USING (
        user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.challenges c
          WHERE c.id = challenge_id AND c.creator_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.challenge_participants cp2
          WHERE cp2.challenge_id = challenge_id AND cp2.user_id = auth.uid() AND cp2.status = 'accepted'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_participants' AND policyname = 'cp_insert_creator_or_friend'
  ) THEN
    CREATE POLICY "cp_insert_creator_or_friend"
      ON public.challenge_participants FOR INSERT
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.challenges c
          WHERE c.id = challenge_id AND c.creator_id = auth.uid()
        )
        AND (
          (user_id = auth.uid() AND status = 'accepted')
          OR (
            status = 'invited'
            AND invited_by = auth.uid()
            AND EXISTS (
              SELECT 1 FROM public.friendships f
              WHERE f.status = 'accepted'
                AND (
                  (f.requester_id = auth.uid() AND f.addressee_id = user_id)
                  OR (f.addressee_id = auth.uid() AND f.requester_id = user_id)
                )
            )
          )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_participants' AND policyname = 'cp_update_own'
  ) THEN
    CREATE POLICY "cp_update_own"
      ON public.challenge_participants FOR UPDATE
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Challenge Progress RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_progress' AND policyname = 'cprog_select_visible'
  ) THEN
    CREATE POLICY "cprog_select_visible"
      ON public.challenge_progress FOR SELECT
      USING (
        user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.challenge_participants cp
          WHERE cp.challenge_id = challenge_id AND cp.user_id = auth.uid() AND cp.status = 'accepted'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'challenge_progress' AND policyname = 'cprog_insert_verified_own'
  ) THEN
    CREATE POLICY "cprog_insert_verified_own"
      ON public.challenge_progress FOR INSERT
      WITH CHECK (
        user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.workout_sessions ws
          WHERE ws.id = workout_session_id
            AND ws.user_id = auth.uid()
            AND ws.status = 'completed'
        )
      );
  END IF;
END $$;

-- 4. Secure Public Profile Search & Social Profile Lookup RPCs
CREATE OR REPLACE FUNCTION public.search_user_by_friend_id(p_friend_id TEXT)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  avatar_url TEXT,
  friend_id TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT p.id, p.full_name, p.avatar_url, p.friend_id
  FROM public.profiles p
  WHERE upper(p.friend_id) = upper(trim(p_friend_id))
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_social_profiles(p_user_ids UUID[])
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  avatar_url TEXT,
  friend_id TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT p.id, p.full_name, p.avatar_url, p.friend_id
  FROM public.profiles p
  WHERE p.id = ANY(p_user_ids)
    AND (
      p.id = v_me
      OR EXISTS (
        SELECT 1 FROM public.friendships f
        WHERE (f.requester_id = v_me AND f.addressee_id = p.id)
           OR (f.addressee_id = v_me AND f.requester_id = p.id)
      )
      OR EXISTS (
        SELECT 1 FROM public.challenge_participants cp1
        JOIN public.challenge_participants cp2 ON cp2.challenge_id = cp1.challenge_id
        WHERE cp1.user_id = v_me AND cp2.user_id = p.id
      )
    );
END;
$$;

-- 5. Verified Challenge Progress RPC from Completed Workout Session
CREATE OR REPLACE FUNCTION public.record_challenge_progress_from_session(p_session_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_session public.workout_sessions;
  v_session_date DATE;
  v_rec RECORD;
  v_delta INTEGER;
  v_new_total INTEGER;
  v_updated_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_session
  FROM public.workout_sessions
  WHERE id = p_session_id
    AND user_id = v_user_id
    AND status = 'completed';

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  v_session_date := COALESCE(v_session.completed_at, v_session.started_at)::DATE;

  FOR v_rec IN
    SELECT
      cp.id AS participant_id,
      cp.current_progress,
      c.id AS challenge_id,
      c.challenge_type,
      c.custom_exercise_name,
      c.target_value
    FROM public.challenge_participants cp
    JOIN public.challenges c ON c.id = cp.challenge_id
    WHERE cp.user_id = v_user_id
      AND cp.status = 'accepted'
      AND v_session_date BETWEEN c.start_date AND c.end_date
  LOOP
    v_delta := 0;

    IF v_rec.challenge_type = 'consistency' THEN
      v_delta := 1;
    ELSIF v_rec.challenge_type = 'custom_duration' THEN
      v_delta := GREATEST(0, v_session.duration_seconds);
    ELSIF v_rec.challenge_type = 'pushups' THEN
      SELECT COALESCE(SUM(COALESCE(sl.actual_reps, sl.target_reps, 0)), 0) INTO v_delta
      FROM public.set_logs sl
      JOIN public.session_exercises se ON se.id = sl.session_exercise_id
      WHERE sl.session_id = p_session_id
        AND sl.is_completed = TRUE
        AND (se.exercise_name_snapshot ILIKE '%push-up%' OR se.exercise_name_snapshot ILIKE '%pushup%');
    ELSIF v_rec.challenge_type = 'squats' THEN
      SELECT COALESCE(SUM(COALESCE(sl.actual_reps, sl.target_reps, 0)), 0) INTO v_delta
      FROM public.set_logs sl
      JOIN public.session_exercises se ON se.id = sl.session_exercise_id
      WHERE sl.session_id = p_session_id
        AND sl.is_completed = TRUE
        AND se.exercise_name_snapshot ILIKE '%squat%';
    ELSIF v_rec.challenge_type = 'plank' THEN
      SELECT COALESCE(SUM(COALESCE(sl.actual_duration_seconds, sl.target_duration_seconds, 0)), 0) INTO v_delta
      FROM public.set_logs sl
      JOIN public.session_exercises se ON se.id = sl.session_exercise_id
      WHERE sl.session_id = p_session_id
        AND sl.is_completed = TRUE
        AND se.exercise_name_snapshot ILIKE '%plank%';
    ELSIF v_rec.challenge_type = 'custom_exercise' AND v_rec.custom_exercise_name IS NOT NULL THEN
      SELECT COALESCE(SUM(COALESCE(sl.actual_reps, sl.actual_duration_seconds, sl.target_reps, sl.target_duration_seconds, 0)), 0) INTO v_delta
      FROM public.set_logs sl
      JOIN public.session_exercises se ON se.id = sl.session_exercise_id
      WHERE sl.session_id = p_session_id
        AND sl.is_completed = TRUE
        AND se.exercise_name_snapshot ILIKE '%' || trim(v_rec.custom_exercise_name) || '%';
    END IF;

    IF v_delta > 0 THEN
      INSERT INTO public.challenge_progress (
        challenge_id, participant_id, user_id, workout_session_id, delta_value
      ) VALUES (
        v_rec.challenge_id, v_rec.participant_id, v_user_id, p_session_id, v_delta
      )
      ON CONFLICT (challenge_id, workout_session_id) DO NOTHING;

      IF FOUND THEN
        v_new_total := v_rec.current_progress + v_delta;
        UPDATE public.challenge_participants
        SET
          current_progress = v_new_total,
          is_completed = (v_new_total >= v_rec.target_value),
          completed_at = CASE
            WHEN v_new_total >= v_rec.target_value AND completed_at IS NULL THEN now()
            ELSE completed_at
          END
        WHERE id = v_rec.participant_id AND user_id = v_user_id;

        v_updated_count := v_updated_count + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN v_updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.search_user_by_friend_id(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_user_by_friend_id(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_social_profiles(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_social_profiles(UUID[]) TO authenticated;

REVOKE ALL ON FUNCTION public.record_challenge_progress_from_session(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_challenge_progress_from_session(UUID) TO authenticated;

