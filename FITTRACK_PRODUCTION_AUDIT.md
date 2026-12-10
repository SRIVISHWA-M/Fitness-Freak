# FITTRACK – Complete Technical Audit & Production Readiness Analysis

**Audit Date:** 2026-12-04  
**Auditor Role:** Senior Full-Stack Engineer, Database Architect, Security Auditor, QA Engineer  
**Workspace:** `c:\Users\user\.gemini\antigravity\scratch\fittrack`

---

## A. Project Overview

FitTrack is a mobile-first workout tracking web application built with **React 19.3.1**, **TypeScript 7.0.2**, **Vite 8.4.1**, **Lucide React**, **idb**, and **@supabase/supabase-js**.

### Architecture Summary
- **Frontend UI:** Single-page app in [src/App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) using tab state (`home`, `workouts`, `progress`, `profile`) rather than URL routing, with full-screen overlays for live workout monitoring ([WorkoutMonitorView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutMonitorView.tsx)) and post-workout summary ([WorkoutSummaryView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutSummaryView.tsx)).
- **Local Persistence:** All active UI state (`weeklyPlan`, `selectedDay`, `history`, `preferences`, `sessionsByDay`, `activeMonitorDay`) is read from and written to `window.localStorage` via [src/utils/storage.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/storage.ts).
- **Backend / Database Layer (Disconnected):** A Supabase client ([src/lib/supabase.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/lib/supabase.ts)), auth service ([src/services/authService.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/authService.ts)), DB service ([src/services/workoutDbService.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutDbService.ts)), session API ([src/services/workoutSessionApi.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutSessionApi.ts)), IndexedDB offline queue ([src/services/offlineSync.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSync.ts)), and 3 SQL migration files (`supabase/migrations/0001–0003`) exist in the repo, **but are not wired into the UI or live session lifecycle**.
- **Environment State:** Neither `.env` nor `.env.local` exists in the workspace (verified `False`). Consequently, `isSupabaseConfigured` in [src/lib/supabase.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/lib/supabase.ts#L7-L12) evaluates to `false`, causing the app to bypass authentication and run strictly in local-only mode.

---

## B. Current Development Stage

**Selected Stage:** **Frontend Implementation (with Unwired Backend Scaffolding)**

**Evidence:**
1. The frontend UI, local `localStorage` state management, Web Audio / SpeechSynthesis alerts, and rest timer are implemented and pass 7 mocked/jsdom component tests.
2. Backend integration ([workoutDbService.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutDbService.ts), [workoutSessionApi.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutSessionApi.ts), [offlineSync.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSync.ts)) is written as standalone modules, **not integrated** into [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) or [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts).
3. No `.env.local` or live Supabase instance is configured, and SQL migrations have not been verified against a live PostgreSQL database.

---

## C. Feature Implementation Table

| Feature | Status | Evidence | Issues |
|---|---|---|---|
| **Workout Management** | | | |
| Monday–Sunday workout organization | COMPLETE | [defaultWorkouts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/data/defaultWorkouts.ts), [HomeView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/HomeView.tsx), [WorkoutsView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutsView.tsx) | Stored only in `localStorage`; `fetchActiveWeeklyPlan()` is never called. |
| Separate exercise lists for each day | COMPLETE | [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx), verified in [App.test.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/test/App.test.tsx#L26-L61) | Local-only; edits are not persisted to Supabase `plan_exercises`. |
| Add, edit, delete exercises | PARTIALLY IMPLEMENTED | [AddExerciseModal.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/components/AddExerciseModal.tsx), [EditExerciseModal.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/components/EditExerciseModal.tsx) | Works in `localStorage`, but `upsertPlanExercise` and `deletePlanExercise` are never invoked on user actions. |
| Sets and reps configuration | COMPLETE | [EditExerciseModal.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/components/EditExerciseModal.tsx#L69-L83), [AddExerciseModal.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/components/AddExerciseModal.tsx#L174-L217) | Local-only. |
| Rest duration configuration | PARTIALLY IMPLEMENTED | Per-exercise rest works in modals; [ProfileView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProfileView.tsx#L334-L372) | Global default rest intervals in `ProfileView` are **read-only** (no controls to edit them). |
| Rest day support | COMPLETE | [WorkoutsView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutsView.tsx#L150-L166), [HomeView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/HomeView.tsx#L379-L396) | `updateWorkoutDay()` in DB service is never called. |
| **Live Workout Tracking** | | | |
| Start workout | PARTIALLY IMPLEMENTED | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L200-L232) | Starts local session in `localStorage`; `startOrResumeSessionApi()` is never called. |
| Complete individual sets | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L288-L356) | Local-only; `completeSetLogApi()` is never called or queued. |
| Track actual reps | PARTIALLY IMPLEMENTED | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L307-L310) | Hardcodes planned `targetValue` (`exercise.targetValue * (perSide ? 2 : 1)`). No UI input to log actual reps performed. |
| Track exercise duration | PARTIALLY IMPLEMENTED | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L311), [WorkoutMonitorView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutMonitorView.tsx#L65-L76) | Records target duration statically; no per-exercise/isometric countdown timer in `WorkoutMonitorView`. |
| Automatic rest timer | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L120-L198) | Wall-clock `endTimeMs` based; verified by unit test. |
| Pause and resume timer | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L358-L401) | Local-only; `updateSetRestApi()` not called. |
| Skip rest | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L450-L488) | Verified by unit test. |
| Add 15 seconds | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L403-L448) | Local-only. |
| Recover workout after refresh | PARTIALLY IMPLEMENTED | [storage.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/storage.ts#L71-L108) | Recovers from `localStorage` (verified in test), but not from Supabase (`fetchSessionById` unused). |
| Complete workout summary | COMPLETE | [WorkoutSummaryView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutSummaryView.tsx) | Displays exercises, sets, reps, workout time, rest time, and completion %. |
| **Sound Notification** | | | |
| Single beep | COMPLETE | [alerts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/alerts.ts#L193-L199) | Web Audio API synthesis. |
| Double beep | COMPLETE | [alerts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/alerts.ts#L200-L212) | Web Audio API synthesis. |
| Digital alarm | COMPLETE | [alerts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/alerts.ts#L213-L226) | 2-burst square wave sports alarm. |
| Voice notification | COMPLETE | [alerts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/alerts.ts#L163-L180) | Uses `SpeechSynthesisUtterance` with double-beep fallback. |
| Sound volume settings | COMPLETE | [ProfileView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProfileView.tsx#L148-L180) | Slider 0–100% persisted to `localStorage` only (`updateUserPreferencesDb` unused). |
| Sound ON/OFF | COMPLETE | [ProfileView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProfileView.tsx#L133-L145) | Local-only. |
| Vibration support | COMPLETE | [alerts.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/alerts.ts#L233-L251) | Uses `navigator.vibrate` with capability check. |
| Timer completion notification | COMPLETE | [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L136-L179) | 10s warning + continuous alarm at 0s + visual fallback banner; deduplicated. |
| **Progress Tracking** | | | |
| Daily progress | COMPLETE | [HomeView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/HomeView.tsx), [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx) | Derived from `localStorage` sessions and history. |
| Weekly progress | PARTIALLY IMPLEMENTED | [stats.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/stats.ts#L106-L169) | `preferences.weeklyGoal` is configurable in Profile, but `getWeeklyPlanOverview()` ignores it and divides by `7 - restCount`. |
| Workout history | PARTIALLY IMPLEMENTED | [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx#L188-L291) | Reads all entries from `localStorage`; `fetchWorkoutHistory()` (paginated Supabase query) is unused. |
| Workout streak | COMPLETE | [stats.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/stats.ts#L171-L193) | Calculated from `localStorage` history `dateKey`s. |
| Completed sets | COMPLETE | [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx#L26) | Aggregated from `localStorage` history. |
| Total repetitions | COMPLETE | [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx#L27) | Aggregated from `localStorage` history. |
| Workout duration | COMPLETE | [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx#L29) | Aggregated from `localStorage` history. |
| Personal records | NOT IMPLEMENTED | [workoutDbService.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutDbService.ts#L172-L245) | `calculateAnalyticsFromRecords()` computes PRs, but is never called and `ProgressView.tsx` has no PR UI. |

---

## D. Database Audit Report

### Live Database Status
- **Execution Status:** **NOT VERIFIED**. No `.env` or `.env.local` exists in the workspace, and no live Supabase project was reachable. It cannot be assumed that `0001_initial_schema.sql`, `0002_rls_and_security.sql`, or `0003_auth_triggers_and_seed.sql` have been applied to any Supabase instance.

### Static Migration Audit (`supabase/migrations/`)
All 8 required tables are defined in [0001_initial_schema.sql](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/supabase/migrations/0001_initial_schema.sql):
- `profiles`, `workout_plans`, `workout_days`, `plan_exercises`, `workout_sessions`, `session_exercises`, `set_logs`, `user_preferences`.
- **Keys & Constraints:** UUID primary keys, foreign keys with `ON DELETE CASCADE` (and `ON DELETE SET NULL` on `workout_sessions.plan_id`/`workout_day_id`), `CHECK` constraints on positive sets/reps/duration/weekday (`1..7`), `UNIQUE` constraints (`uq_workout_days_plan_weekday`, `uq_set_logs_exercise_set_number`), and partial unique index `uq_one_active_session_per_day` preventing duplicate `in_progress` sessions per day.
- **Indexes & Triggers:** Indexes on all foreign keys plus `idx_workout_sessions_user_completed_at (user_id, completed_at DESC)`. `set_updated_at()` triggers on `profiles`, `workout_plans`, `plan_exercises`, `user_preferences`. `handle_new_user()` trigger in `0003` auto-creates profile, preferences, and seeds the 7-day plan.

### Schema & Migration Discrepancies Found
1. **`user_preferences.sound_type` default mismatch:** SQL defaults to `'double_beep'` ([0001_initial_schema.sql#L156](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/supabase/migrations/0001_initial_schema.sql#L156)), whereas frontend `NotificationSoundType` uses `'single' | 'double' | 'digital' | 'voice'`. No `CHECK` constraint enforces valid values in SQL.
2. **Missing preference columns:** Frontend `UserPreferences` has `defaultRestStrength`, `defaultRestBodyweight`, `defaultRestIsometric`, and `weeklyGoal`; DB `user_preferences` only has a single `default_rest_seconds` and no `weekly_goal`.
3. **Missing exercise metadata columns:** Frontend `Exercise` has `category`, `icon`, and `perSide`; DB `plan_exercises` and `session_exercises` lack these columns.
4. **In-progress `set_logs` / `session_exercises` delete policy:** [0002_rls_and_security.sql](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/supabase/migrations/0002_rls_and_security.sql) omits `DELETE` policies on `session_exercises` and `set_logs` (safe by default since RLS denies `DELETE`, but prevents abandoning/resetting in-progress sessions cleanly if needed).

---

## E. Security Vulnerabilities

1. **[P0] Cross-Account Data Leakage via Unscoped `localStorage`:**  
   [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) persists `weeklyPlan`, `history`, `sessionsByDay`, and `preferences` in fixed `localStorage` keys ([storage.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/storage.ts#L15-L22)) and never clears or scopes them by `authSession.user.id` on sign-out or user switch. **User B signing in on the same browser will see User A's workout data and history.**
2. **[P0] Silent Auth Bypass When Env Vars Missing:**  
   [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx#L272) only renders `AuthView` when `isSupabaseConfigured` is `true`. Any misconfigured deployment silently disables authentication.
3. **[P1] Unverified Live RLS Isolation:**  
   [0002_rls_and_security.sql](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/supabase/migrations/0002_rls_and_security.sql) defines strict RLS policies with parent-table `EXISTS` checks on all 8 tables, **but live two-account isolation could not be verified** because no Supabase project is connected.
4. **[P2] Minimal Input Validation:**  
   `WorkoutsView` category edit has no length limit; `AuthView` relies solely on HTML5 `required` / `minLength={6}`.
5. **Secrets Check (Passed):**  
   No `SUPABASE_SERVICE_ROLE_KEY` or hardcoded credentials exist in `src/`, `supabase/`, or `.env.example`.

---

## F. Performance Issues

1. **[P1] Unbounded Analytics Query (Unused Code):**  
   `calculateAnalyticsFromRecords()` in [workoutDbService.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutDbService.ts#L172-L245) fetches **all** completed `workout_sessions` and **all** completed `set_logs` into client memory without pagination or SQL aggregation.
2. **[P2] High-Frequency Re-renders During Rest Timer:**  
   [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts#L125-L183) calls `setNowMs(Date.now())` every `200ms`, triggering full re-renders of `App` and `WorkoutMonitorView` 5 times per second.
3. **[P2] Unmemoized Derived Calculations:**  
   `getWeeklyPlanOverview()` and `calculateWorkoutStreak()` are recomputed on every render in [HomeView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/HomeView.tsx#L39-L44) and [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx#L23-L24).
4. **Bundle Size (Healthy):** `vite build` produces `dist/assets/index-BLHQxY30.js` (310.30 kB / 91.60 kB gzip) and `dist/assets/index-DADRilms.css` (4.40 kB / 1.57 kB gzip).

---

## G. Broken Functionality

1. **Supabase Data Persistence & Sync (Completely Disconnected):**  
   - [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) never loads `weeklyPlan`, `history`, or `preferences` from Supabase (`fetchActiveWeeklyPlan`, `fetchWorkoutHistory`, `fetchUserPreferences` are unused).
   - Editing, adding, or deleting exercises only updates `localStorage`, never calling `upsertPlanExercise`, `deletePlanExercise`, or `updateWorkoutDay`.
   - `useWorkoutSession.ts` never calls `startOrResumeSessionApi`, `completeSetLogApi`, `updateSetRestApi`, or `finishWorkoutSessionApi`.
   - `enqueuePendingMutation()` in [offlineSync.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSync.ts) is **never called** anywhere in the app, making the `syncPendingMutations()` loop in `App.tsx` dead code.
2. **Offline / PWA Support:**  
   - No `manifest.webmanifest` / `manifest.json`, no app icons, and no Service Worker (`vite-plugin-pwa` or `sw.js`). App cannot be installed or serve assets offline.
3. **Actual Reps & Exercise Duration Logging:**  
   - `completeCurrentSet()` hardcodes target reps/duration; users cannot record actual reps completed or time isometric holds.

---

## H. Missing Features

- **Personal Records (PRs) UI** in `ProgressView.tsx` (only exists as an unused helper in `workoutDbService.ts`).
- **Actual Reps Input** and **Exercise Hold/Duration Timer** in `WorkoutMonitorView.tsx`.
- **Editable Default Rest Intervals** in `ProfileView.tsx` (currently read-only).
- **Paginated History UI** in `ProgressView.tsx` (currently renders all `localStorage` entries at once).
- **PWA Manifest, Icons, and Service Worker**.
- **ESLint Configuration & Script**.
- **Two-Account Live RLS Verification Tests**.

---

## I. Production Readiness Score

**Score: 34 / 100**

| Category | Weight | Score | Notes |
|---|---|---|---|
| Frontend UI & UX | 20 | 16 | Clean mobile-first UI, good local timer & audio/vibration alerts; missing PRs UI, actual reps input, and editable default rests. |
| Backend & DB Integration | 25 | 2 | DB services & SQL migrations exist, but **zero live UI integration**; app runs 100% on `localStorage`. |
| Security & Auth Isolation | 20 | 5 | Good RLS SQL policies on paper, but unscoped `localStorage` leaks data across users and missing env vars bypass auth. |
| Reliability & Offline Sync | 15 | 6 | Wall-clock rest timer and `localStorage` refresh recovery work; IndexedDB sync queue is never enqueued; no PWA/SW. |
| Testing & Tooling | 20 | 5 | `tsc --noEmit`, `vite build`, and 10 unit/mocked tests pass; no ESLint, no live DB/RLS tests, React `act()` warnings in tests. |
| **Total** | **100** | **34** | **Not ready for production.** |

---

## J. Priority-Based Action Plan

### P0 – Critical Issues (Must Fix Before Launch)
1. **Wire Supabase Persistence into [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) and [useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts):**
   - On authenticated session load, call `fetchActiveWeeklyPlan()`, `fetchUserPreferences()`, and `fetchWorkoutHistory()`.
   - Wire `handleSaveExerciseEdit` / `handleAddExercise` -> `upsertPlanExercise()`, `handleDeleteExercise` -> `deletePlanExercise()`, `handleUpdateDayMeta` -> `updateWorkoutDay()`, and `setPreferences` -> `updateUserPreferencesDb()`.
   - Wire `startOrResumeDayWorkout` -> `startOrResumeSessionApi()`, `completeCurrentSet` -> `completeSetLogApi()`, `pauseRestTimer`/`resumeRestTimer`/`addRestSeconds` -> `updateSetRestApi()`, and `finishDayWorkout` -> `finishWorkoutSessionApi()`, falling back to `enqueuePendingMutation()` when offline.
2. **Fix Cross-User `localStorage` Data Leakage in [storage.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/utils/storage.ts) & [App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx):**
   - Scope `localStorage` keys by `userId` (or clear local caches on `signOut` / `authSession` user change).
3. **Provision Environment & Apply Migrations:**
   - Create `.env.local` (never commit) with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, push `supabase/migrations/0001`–`0003` to Supabase, and run the two-account RLS isolation verification in [docs/DEPLOYMENT.md](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/docs/DEPLOYMENT.md#L28-L37).
4. **Reconcile Schema Mismatches in `0001_initial_schema.sql` & `src/types/database.ts`:**
   - Align `user_preferences.sound_type` default (`'double'` vs `'double_beep'`), add `weekly_goal` and per-category rest defaults (or map cleanly), and add `category`, `icon`, `per_side` columns to `plan_exercises` / `session_exercises`.

### P1 – Important Issues
1. **Actual Reps & Duration Tracking in [WorkoutMonitorView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/WorkoutMonitorView.tsx):** Allow users to adjust actual reps completed before/on set completion and provide an exercise countdown timer for duration-based exercises.
2. **Personal Records & Paginated History in [ProgressView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProgressView.tsx):** Wire `fetchWorkoutHistory(page, pageSize)` with "Load More" pagination and render Personal Records from `calculateAnalyticsFromRecords()` (or a server-side SQL RPC).
3. **PWA Setup:** Add `public/manifest.webmanifest`, app icons, and `vite-plugin-pwa` (or custom Service Worker) in [vite.config.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/vite.config.ts) and [index.html](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/index.html).
4. **Auth Gate Safety:** Ensure production builds fail or show a configuration error if `isSupabaseConfigured` is `false` instead of silently bypassing login.

### P2 – Improvements
1. **Make Default Rest Intervals Editable** in [ProfileView.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/views/ProfileView.tsx#L334-L372) and wire `preferences.weeklyGoal` into `getWeeklyPlanOverview()`.
2. **Optimize Rendering:** Isolate the 200ms rest timer tick inside `WorkoutMonitorView` or a dedicated timer component so `App` does not re-render 5x/sec, and memoize `getWeeklyPlanOverview` / `calculateWorkoutStreak`.
3. **Add ESLint** (`eslint`, `@typescript-eslint/*`, `eslint-plugin-react-hooks`) and a `"lint"` script to [package.json](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/package.json).
4. **Fix `act(...)` Warnings** in [src/test/App.test.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/test/App.test.tsx).

### P3 – Future Enhancements
1. **Server-side Analytics RPC:** Replace client-side full-table scan in `calculateAnalyticsFromRecords()` with a PostgreSQL aggregation RPC.
2. **Push Notifications / Web Notifications API:** Notify users when rest completes even if the browser tab is backgrounded.
3. **Automated E2E Tests (Playwright):** Test full auth, live workout, refresh recovery, and two-user RLS isolation against a local Supabase stack.

---

## Test Execution Summary (Verified)

| Check | Command | Result | Scope & Caveats |
|---|---|---|---|
| TypeScript Check | `npx tsc --noEmit` | **PASSED** | Exit code 0, 0 type errors. |
| Production Build | `npm run build` | **PASSED** | `tsc --noEmit && vite build` succeeded (`dist/` generated in 1.66s). |
| Unit & Component Tests | `npm test` | **PASSED (10/10)** | 7 tests in `App.test.tsx`, 3 tests in `supabaseIntegration.test.ts` (uses mocked `idb` and mocked Supabase client; `App.test.tsx` emits React `act()` stderr warnings). |
| ESLint | — | **NOT RUN** | ESLint is not installed or configured in `package.json`. |
| Live DB / RLS / Auth Tests | — | **NOT VERIFIED** | No `.env.local` or live Supabase project configured in workspace. |

