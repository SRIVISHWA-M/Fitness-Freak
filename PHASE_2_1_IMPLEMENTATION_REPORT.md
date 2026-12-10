# FITTRACK – Phase 2.1: Offline Sync & Queue Hardening Report

**Date:** 2026-12-04  
**Workspace:** `c:\Users\user\.gemini\antigravity\scratch\fittrack`

---

## 1. Root Causes

1. **Offline-Started Workout Sessions:**  
   In `useWorkoutSession.ts`, `completeCurrentSet()` and `finishDayWorkout()` previously checked `if (userId && setLogId)` / `if (userId && sessionToFinish.dbSessionId)`. When a workout was started offline (before `startOrResumeSessionApi()` could return a `dbSessionId` and `setLogIds`), completed sets and the session finish were saved to `localStorage` but **never enqueued** into IndexedDB, so reconnecting did not sync them to PostgreSQL.
2. **Unthrottled Preference Slider Mutations:**  
   In `App.tsx`, `handleUpdatePreferences()` enqueued a new `update_preferences` mutation with `idempotencyKey: update-prefs-${Date.now()}` on every slider `onChange` event, flooding IndexedDB when dragging the volume slider offline.

---

## 2. Files Changed

| File | Changes |
|---|---|
| [src/services/offlineSync.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSync.ts) | Added `complete_offline_set` and `finish_offline_session` mutation types; added `replaceExisting` option to `enqueuePendingMutation` for coalescing preference updates; added dependent-operation ordering guard (`failedOfflineSessions`) in `syncPendingMutations` so `finish_offline_session` is skipped if an earlier set for that `localSessionId` failed. |
| [src/services/offlineSyncProcessor.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/services/offlineSyncProcessor.ts) | **New file:** Extracted FIFO mutation processor with per-run `resolvedSessions` cache (`localSessionId -> FullWorkoutSession`), resolving offline-started sessions once via `startOrResumeSessionApi()`, matching `set_log` IDs in order, calling `completeSetLogApi()`, and notifying `onOfflineSessionResolved`. |
| [src/hooks/useWorkoutSession.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/hooks/useWorkoutSession.ts) | Enqueued `complete_offline_set` (with stable key `offline-set-${sessionId}-${exerciseId}-${setNumber}`) and `finish_offline_session` (`offline-finish-${sessionId}`) when `setLogId` or `dbSessionId` is not yet assigned. |
| [src/App.tsx](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/App.tsx) | Wired `createOfflineSyncProcessor` with `onOfflineSessionResolved` to hydrate active `sessionsByDay` with returned `dbSessionId` and `setLogIds`; debounced `handleUpdatePreferences` (400ms) with coalesced `update-preferences-latest` queueing and `visibilitychange` / `beforeunload` flush. |
| [src/test/supabaseIntegration.test.ts](file:///c:/Users/user/.gemini/antigravity/scratch/fittrack/src/test/supabaseIntegration.test.ts) | Added mocked integration tests for offline-started session creation, ordered set syncing, partial-failure retry without duplicates, and coalesced volume preference updates. |

---

## 3. Synchronization Design

- **Offline-Started Sessions:**
  1. `useWorkoutSession` assigns a stable local session ID (`session-${day}-${timestamp}`) and persists sets in user-scoped `localStorage`.
  2. Each set completed without a `setLogId` enqueues `complete_offline_set` with `localSessionId`, `workoutDayId`, `exerciseName`, `exerciseIndex`, `setNumber`, `actualReps`, `actualDurationSeconds`, and rest timestamps.
  3. On reconnect, `createOfflineSyncProcessor` processes the IndexedDB queue in FIFO order (`by-createdAt`):
     - On the first `complete_offline_set` for a `localSessionId`, it calls `startOrResumeSessionApi(workoutDayId)` **once** and caches the `FullWorkoutSession` for subsequent sets in the same sync run.
     - Each set is matched to its `set_log` row and synced via `completeSetLogApi()`.
     - `finish_offline_session` runs only after all preceding sets for that `localSessionId` succeed.
- **Debounced & Coalesced Preferences:**
  - `App.tsx` updates React state and `localStorage` immediately on slider movement, debounces DB sync by `400ms`, flushes on `visibilitychange` (`hidden`) / `beforeunload`, and coalesces offline mutations under the single key `update-preferences-latest` (`replaceExisting: true`).

---

## 4. Idempotency & Retry Strategy

- **Queue Deduplication:** `enqueuePendingMutation` uses a user-scoped unique index (`${userId}:${idempotencyKey}`).
- **Server-Side Idempotency:** `start_workout_session` returns any existing `in_progress` session for `(user_id, workout_day_id)`, and `complete_set_log` is a no-op if `is_completed` is already `TRUE`.
- **Partial Failure Safety:** Successfully synced items are deleted from IndexedDB immediately; failed items remain queued with incremented `retryCount` and `lastError`. On retry, `complete_offline_set` only replays remaining un-synced sets without duplicating already-synced ones.

---

## 5. Tests Added & Verification Results

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| TypeScript Check | `npx tsc --noEmit` | **PASSED** | Exit code 0; 0 errors. |
| Production Build | `npm run build` | **PASSED** | `vite build` succeeded in 2.92s (`dist/` generated). |
| Unit & Mocked Integration Tests | `npm test` (`vitest run`) | **PASSED (14/14)** | 7 tests in `App.test.tsx` + 7 tests in `supabaseIntegration.test.ts` (mocked `idb` and mocked Supabase API). |
| Live Supabase Integration Tests | — | **NOT VERIFIED** | No `.env.local` or live Supabase project configured in workspace. |

---

## 6. Remaining Risks & Limitations

1. **Live Supabase Verification Pending:** None of the database RPCs, RLS policies, or offline sync flows have been executed against a real Supabase PostgreSQL project yet.
2. **Multiple Completed Workouts for Same Day While Offline:** If a user completes *two* separate workouts for the exact same `workout_day_id` while offline and then syncs, `finish_offline_session` clears the in-memory `resolvedSessions` entry after the first workout completes, so the second workout will start a fresh DB session as expected; however, if the first workout's `finish_offline_session` fails, the second workout would attach to the still-`in_progress` first session until the first finishes.

