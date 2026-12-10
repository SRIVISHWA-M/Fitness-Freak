# FITTRACK – Phase 2.2: Offline Multi-Session Isolation & Reliability Report

**Date:** 2026-12-05  
**Workspace:** `c:\Users\user\.gemini\antigravity\scratch\fittrack`

---

## 1. Root Cause

1. **Server-Side Single Active Session Constraint (`0001_initial_schema.sql` / `0004_schema_alignment.sql`):**  
   `uq_one_active_session_per_day` enforced at most one `in_progress` row per `(user_id, workout_day_id)`, and `start_workout_session(p_workout_day_id)` always returned any existing `in_progress` row for that day. If offline Workout A's `finish_offline_session` failed (leaving Workout A `in_progress` in PostgreSQL) and the user completed offline Workout B on the same day, Workout B's sync would attach to Workout A's `in_progress` session instead of creating its own database session.
2. **In-Memory Session Resolution Cache (`offlineSyncProcessor.ts`):**  
   `resolvedSessions` was an in-memory `Map`, which was lost on app reload/restart between partial sync attempts.

---

## 2. Architecture & Database Changes

| File | Changes |
|---|---|
| [supabase/migrations/0005_offline_session_isolation.sql](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/supabase/migrations/0005_offline_session_isolation.sql) | **New non-destructive migration:** Added `client_session_id TEXT` to `workout_sessions`; replaced `uq_one_active_session_per_day` with `uq_one_active_online_session_per_day` (`WHERE client_session_id IS NULL`) and `uq_workout_sessions_user_client_id` (`(user_id, client_session_id) WHERE client_session_id IS NOT NULL`); updated `start_workout_session(p_workout_day_id UUID, p_client_session_id TEXT DEFAULT NULL)` to perform idempotent lookup by `(auth.uid(), p_client_session_id)` while preserving online resume when `p_client_session_id IS NULL`. |
| [src/types/database.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/types/database.ts) | Added `client_session_id` to `workout_sessions` Row/Insert and `p_client_session_id` to `start_workout_session` Args. |
| [src/services/workoutSessionApi.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/workoutSessionApi.ts) | Updated `startOrResumeSessionApi(workoutDayId, clientSessionId?)` to pass `p_client_session_id`. |
| [src/services/offlineSync.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSync.ts) | Upgraded IndexedDB (`fittrack_offline_v1` v2) with `offline_session_mappings` store; added user-scoped `saveOfflineSessionMapping`, `getOfflineSessionMapping`, and `deleteOfflineSessionMappingIfUnused`. |
| [src/services/offlineSyncProcessor.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSyncProcessor.ts) | Updated `resolveOfflineSession` to check in-memory cache -> durable IndexedDB `offline_session_mappings` -> `startOrResumeSessionApi(workoutDayId, localSessionId)` and persist mappings only after server success; cleans up mapping only after `finish_offline_session` succeeds and no other mutations reference `localSessionId`. |
| [src/hooks/useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts) | Generated unique `localSessionId`s using `crypto.randomUUID()` and passed `existing.id` as `clientSessionId` when resuming an offline-started session online. |
| [src/test/supabaseIntegration.test.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/test/supabaseIntegration.test.ts) | Added mocked multi-session isolation, partial-failure retry across app reload, and cross-user mapping isolation tests. |

---

## 3. Session Identity & Mapping Strategy

- **Unique Client Identity:** Every workout session created in `useWorkoutSession` receives a unique `localSessionId` (`session-${day}-${crypto.randomUUID()}`).
- **Server-Side Idempotency & Ownership:** `start_workout_session` uses `auth.uid()` (never trusting a client-supplied `userId`) and `(user_id, client_session_id)` uniqueness. Retrying the same `localSessionId` returns the same DB session; a different `localSessionId` creates a separate DB session even if an earlier session for the same `workout_day_id` is still `in_progress`.
- **Durable Client Mapping:** `offline_session_mappings` in IndexedDB stores `{ id: "${userId}:${localSessionId}", localSessionId, userId, workoutDayId, dbSessionId, fullSession, status, updatedAt }`, surviving app reloads and isolating users.

---

## 4. Queue Recovery Behavior

- Operations execute in FIFO `by-createdAt` order scoped by `userId`.
- If Workout A's `finish_offline_session` fails, Workout A's `offline_session_mappings` entry is preserved, while Workout B (with its own `localSessionId`) resolves to its own `dbSessionId` and syncs independently.
- On app reload and retry, `resolveOfflineSession` restores Workout A's `dbSessionId` from IndexedDB without calling `startOrResumeSessionApi` again and finishes Workout A cleanly.

---

## 5. Test Coverage & Results

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| TypeScript Check | `npx tsc --noEmit` | **PASSED** | Exit code 0; 0 errors. |
| Production Build | `npm run build` | **PASSED** | `vite build` succeeded in 2.35s. |
| Unit & Mocked Integration Tests | `npm test` (`vitest run`) | **PASSED (15/15)** | 7 tests in `App.test.tsx` + 8 mocked tests in `supabaseIntegration.test.ts` (mocked `idb` and mocked Supabase API). |
| Live Supabase / Two-Account RLS Tests | — | **NOT VERIFIED** | Blocked: no `.env.local` or live Supabase project configured in workspace. |

---

## 6. Remaining Live Supabase Verification Requirements

1. Configure `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Apply migrations `0001` through `0005` to the live Supabase PostgreSQL database.
3. Run live two-account RLS verification, online workout lifecycle + refresh recovery, and offline multi-session sync verification against the configured Supabase project.

