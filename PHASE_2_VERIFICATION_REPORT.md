# FITTRACK – Phase 2: Live Supabase Verification & Production Hardening Report

**Verification Date:** 2026-12-04  
**Role:** Senior Backend Engineer, Database Security Auditor, QA Engineer  
**Workspace:** `c:\Users\user\.gemini\antigravity\scratch\fittrack`

---

## 1. Supabase Connection Status

| Check | Status | Evidence |
|---|---|---|
| `.env` / `.env.local` / `.env.production` | **MISSING** | Verified `False` for all three files in workspace root. |
| `VITE_SUPABASE_URL` (process env) | **MISSING** | Verified `False`. |
| `VITE_SUPABASE_ANON_KEY` (process env) | **MISSING** | Verified `False`. |
| `supabase` CLI | **NOT INSTALLED** | `Get-Command supabase` returned no binary. |
| Live Supabase Reachability & Auth | **NOT VERIFIED** | Blocked by missing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. |

### Required Developer Configuration
1. Create `.env.local` in the project root (do **not** commit it to git) or configure your hosting provider's environment variables:
   ```env
   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<your-public-anon-key>
   ```
2. **Security Reminder:** Never place `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_*` frontend variable.

---

## 2. Database Migration Verification (`0001`–`0004`)

- **Live Execution Status:** **NOT VERIFIED** (no live Supabase connection or linked CLI).
- **Static Migration Review:**
  - `0001_initial_schema.sql`: Defines all 8 tables (`profiles`, `workout_plans`, `workout_days`, `plan_exercises`, `workout_sessions`, `session_exercises`, `set_logs`, `user_preferences`), UUID PKs, cascading FKs, `CHECK` constraints, `UNIQUE` constraints, partial unique index `uq_one_active_session_per_day`, FK/history indexes, and `updated_at` triggers.
  - `0002_rls_and_security.sql`: Enables RLS on all 8 tables with `auth.uid()` ownership policies and parent-table `EXISTS` checks.
  - `0003_auth_triggers_and_seed.sql`: Defines `seed_default_weekly_plan`, `handle_new_user` trigger on `auth.users`, `start_workout_session` RPC, and idempotent `complete_set_log` RPC.
  - `0004_schema_alignment.sql`: Non-destructively adds `category`, `icon`, `per_side` to `plan_exercises` and `session_exercises`, adds `default_rest_strength`, `default_rest_bodyweight`, `default_rest_isometric`, `weekly_goal` to `user_preferences`, normalizes `sound_type` (`'single' | 'double' | 'digital' | 'voice'`), adds in-progress `DELETE` RLS policies, and updates `seed_default_weekly_plan` and `start_workout_session`.
- **Action Required:** Apply `0001` through `0004` in exact numerical order via Supabase SQL Editor or `supabase db push`.

---

## 3. Authentication Verification

- **Live Auth (Signup / Login / Password Reset):** **NOT VERIFIED** (no live Supabase project configured).
- **Code-Level Verification:**
  - `AuthView.tsx` + `authService.ts` wire `signUpWithEmail`, `signInWithEmail`, `signOut`, and `resetPassword`.
  - `App.tsx` blocks access in production builds (`import.meta.env.PROD && !isSupabaseConfigured`) with a `Configuration Error` screen, eliminating the production auth bypass.
  - On sign-out, `handleSignOut()` clears user-scoped `localStorage`, resets active sessions, resets `setStorageScope(null)`, and calls `supabase.auth.signOut()`.

---

## 4. Two-Account RLS Testing

- **Live Two-Account Test (Account A vs Account B):** **NOT VERIFIED** (requires live Supabase project + two test accounts).
- **Automated Mock/Scope Isolation Test:** **PASSED** in [supabaseIntegration.test.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/test/supabaseIntegration.test.ts) — verified that switching `setStorageScope('user-a')` to `setStorageScope('user-b')` completely isolates `localStorage` history/sessions and IndexedDB `pending_mutations`.
- **Live Verification Checklist (To Execute Once `.env.local` Is Configured):**
  1. Sign up Account A (`test-a@example.com`), confirm `profiles`, `user_preferences`, `workout_plans`, `workout_days` (1–7), and `plan_exercises` are seeded.
  2. Edit an exercise and complete a workout as Account A.
  3. Sign out and sign in as Account B (`test-b@example.com`).
  4. Verify Account B sees only their own seeded plan and `0` history.
  5. Attempt direct `SELECT` / `UPDATE` / `DELETE` on Account A's `workout_sessions` / `plan_exercises` IDs from Account B's session — confirm RLS returns `0` rows / rejects mutation.

---

## 5. Workout Lifecycle Testing

| Step | Local / Mocked Status | Live Supabase Status | Notes |
|---|---|---|---|
| 1. Login & Load Mon–Sun plans | **Mocked / Unit Tested** | **NOT VERIFIED** | `mapDbPlanToWeeklyPlan` & `hydrateFromSupabase` verified in unit tests. |
| 2. Edit / Add / Delete exercises | **Mocked / Component Tested** | **NOT VERIFIED** | Tested in `App.test.tsx` (local); DB calls wired in `App.tsx`. |
| 3. Start workout & Complete Set 1 | **Component Tested** | **NOT VERIFIED** | `startOrResumeSessionApi` & `completeSetLogApi` wired in `useWorkoutSession.ts`. |
| 4. Rest timer & Refresh recovery | **Unit & Component Tested** | **NOT VERIFIED** | Local `endTimeMs` recovery & `mapFullSessionToActiveSession` rest timer recovery verified in `supabaseIntegration.test.ts`. |
| 5. Finish workout & History/Analytics | **Component Tested** | **NOT VERIFIED** | `finishWorkoutSessionApi` & `fetchWorkoutHistoryEntries` wired. |

---

## 6. Offline Sync Results

- **Queue Deduplication & Failed Sync Retention:** **PASSED (Mocked `idb`)** in `supabaseIntegration.test.ts` — duplicate `idempotencyKey`s are ignored, and failed sync items remain in IndexedDB with incremented `retryCount` and `lastError`.
- **Remaining Offline Edge Case Identified:**
  - **Starting a workout completely offline:** If a user starts a new workout while offline (`dbSessionId` is `undefined`) and completes sets before reconnecting, `completeCurrentSet()` cannot call/queue `completeSetLogApi()` because `setLogId` is not yet assigned by PostgreSQL. When the user later reconnects and resumes, `startOrResumeSessionApi()` will create the DB session and `setLogIds`, **but sets already completed offline will not be retroactively synced** unless a reconciliation step replays `completedSets` against the newly returned `setLogIds`.

---

## 7. Security Issues & Hardening Status

| Check | Status | Details |
|---|---|---|
| RLS on all 8 user-owned tables | **DEFINED IN SQL** (Live unverified) | `0002_rls_and_security.sql` + `0004_schema_alignment.sql`. |
| No exposed service role key | **PASSED** | Verified no `SUPABASE_SERVICE_ROLE_KEY` in `src/`, `supabase/`, or `.env.example`. |
| No production auth bypass | **PASSED** | `App.tsx` blocks render with Configuration Error when `import.meta.env.PROD && !isSupabaseConfigured`. |
| No cross-user `localStorage` leakage | **PASSED** | `storage.ts` scopes all keys by `userId`; `offlineSync.ts` scopes mutations by `userId`. |
| Protected RPCs (`start_workout_session`, `complete_set_log`) | **DEFINED IN SQL** | Both check `auth.uid() IS NOT NULL` and filter by `user_id = v_user_id`. |
| Input validation | **PARTIAL** | Numeric fields clamped; `WorkoutsView` category input still lacks max-length validation. |

---

## 8. Performance & Reliability Issues

1. **Preference Slider Mutation Spam Offline:** Dragging the volume slider in `ProfileView` while offline fires `handleUpdatePreferences` on every `onChange` event with `update-prefs-${Date.now()}`, which can queue multiple `update_preferences` mutations in IndexedDB.
2. **Offline-Started Session Reconciliation:** As noted in Section 6, sets completed in a session started offline are not retroactively synced when `dbSessionId` is later obtained online.
3. **200ms Rest Timer Re-renders:** `useWorkoutSession.ts` updates `nowMs` every 200ms during rest, re-rendering `App` and `WorkoutMonitorView` 5x/sec.
4. **Database Indexes:** Present on all FKs and `(user_id, completed_at DESC)` in `0001_initial_schema.sql`.

---

## 9. Automated Testing Summary

| Check | Command | Result | Scope & Caveats |
|---|---|---|---|
| TypeScript Check + Production Build | `npm run build` (`tsc --noEmit && vite build`) | **PASSED** | Exit code 0; 0 errors; `dist/` built in 1.87s. |
| Unit & Mocked Integration Tests | `npm test` (`vitest run`) | **PASSED (12/12)** | 7 tests in `App.test.tsx` + 5 tests in `supabaseIntegration.test.ts` (mocked `idb` and mocked Supabase client; `App.test.tsx` emits React `act()` warnings). |
| Live Supabase Integration / RLS Tests | — | **NOT RUN** | Blocked: no `.env.local` or live Supabase project configured. |

---

## 10. Remaining Blockers & Production Deployment Readiness

**Production Deployment Readiness:** **NOT READY (Blocked on Live Supabase Verification)**

### Exact Blockers Before Launch
1. **[Blocker]** Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` (and hosting provider).
2. **[Blocker]** Apply SQL migrations `0001` through `0004` to the live Supabase project and verify `handle_new_user` trigger + `seed_default_weekly_plan` + RPCs.
3. **[Blocker]** Execute live **Two-Account RLS Isolation Testing** (Account A vs Account B), **Workout Lifecycle Testing**, and **Offline Reconnect Sync Testing** against the real Supabase project.
4. **[Recommended Hardening]** Add retroactive sync for sets completed in an offline-started session once `startOrResumeSessionApi()` returns `setLogIds` on reconnect, and debounce `update_preferences` offline mutations.

