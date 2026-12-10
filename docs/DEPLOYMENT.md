# FITNESSFREAK – Production Deployment & Database Guide

## 1. Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same keys in your hosting provider (Vercel, Netlify, Cloudflare Pages):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

> **Security**: Never expose `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_*` frontend variable.

## 2. Apply Database Migrations

Apply the SQL migrations in exact order using the Supabase CLI or the Supabase Dashboard **SQL Editor**:

1. `supabase/migrations/0001_initial_schema.sql` — Tables, `CHECK` constraints, `UNIQUE` constraints, indexes, and `updated_at` triggers.
2. `supabase/migrations/0002_rls_and_security.sql` — Enables Row Level Security (RLS) on all 8 tables, foreign-key ownership checks, and immutability of completed workout history.
3. `supabase/migrations/0003_auth_triggers_and_seed.sql` — `handle_new_user()` trigger (auto-creates `profiles`, `user_preferences`, and seeds the Monday–Sunday weekly plan with Wednesday's 5 exercises), plus atomic RPCs `start_workout_session` and `complete_set_log`.

Using Supabase CLI:
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

## 3. Two-Account RLS Isolation Verification

Before going live, verify user data isolation using two separate test accounts (`userA@example.com` and `userB@example.com`):

1. Sign up as **User A** — confirm `profiles`, `user_preferences`, `workout_plans`, `workout_days` (1–7), and `plan_exercises` are automatically seeded.
2. Start and complete a workout as **User A** — confirm `workout_sessions`, `session_exercises`, and `set_logs` are created.
3. Sign out and sign in as **User B**.
4. Confirm **User B** sees only their own seeded weekly plan and `0` workouts in history.
5. Attempt a direct query from User B's client for User A's `workout_sessions` or `plan_exercises` IDs — confirm PostgreSQL RLS returns `0` rows on `SELECT` and rejects `INSERT`/`UPDATE`/`DELETE`.

## 4. Build & Deploy Frontend

```bash
npm install
npm test
npm run build
```

Deploy the `dist/` directory to Vercel, Netlify, or Cloudflare Pages with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set in the production environment.

