import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as supabaseLib from '../lib/supabase';
import { signInWithEmail, signUpWithEmail } from '../services/authService';
import {
  enqueuePendingMutation,
  getOfflineSessionMapping,
  getPendingMutations,
  syncPendingMutations,
} from '../services/offlineSync';
import { createOfflineSyncProcessor } from '../services/offlineSyncProcessor';
import * as workoutSessionApi from '../services/workoutSessionApi';
import {
  calculateAnalyticsFromRecords,
  mapDbPlanToWeeklyPlan,
  mapDbPreferencesToUserPreferences,
} from '../services/workoutDbService';
import {
  completeSetLogApi,
  mapFullSessionToActiveSession,
  startOrResumeSessionApi,
} from '../services/workoutSessionApi';
import {
  loadActiveMonitorDay,
  loadHistory,
  loadSessionsByDay,
  saveActiveMonitorDay,
  saveHistory,
  saveSessionsByDay,
  setStorageScope,
} from '../utils/storage';

// Provide an in-memory IndexedDB + idb mock for jsdom
const mockStores = new Map<string, Map<string, unknown>>();
if (typeof globalThis.indexedDB === 'undefined') {
  Object.defineProperty(globalThis, 'indexedDB', {
    value: {},
    configurable: true,
  });
}

vi.mock('idb', () => {
  const getStore = (name: string) => {
    if (!mockStores.has(name)) mockStores.set(name, new Map());
    return mockStores.get(name)!;
  };
  return {
    openDB: async () => ({
      getFromIndex: async (store: string, _idx: string, key: string) => {
        for (const val of getStore(store).values()) {
          if ((val as { idempotencyKey?: string }).idempotencyKey === key) return val;
        }
        return undefined;
      },
      put: async (store: string, val: { id?: string; key?: string }) => {
        getStore(store).set(val.id ?? val.key ?? String(Math.random()), val);
      },
      get: async (store: string, key: string) => getStore(store).get(key),
      delete: async (store: string, key: string) => {
        getStore(store).delete(key);
      },
      count: async (store: string) => getStore(store).size,
      getAllFromIndex: async (store: string) => Array.from(getStore(store).values()),
    }),
  };
});

describe('FitTrack Production DB & Offline Sync Services', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockStores.clear();
    vi.restoreAllMocks();
  });

  it('deduplicates offline mutations and preserves failed items without silent discard', async () => {
    await enqueuePendingMutation('complete_set', 'set-1-done', {
      setLogId: 'set-1',
      actualReps: 15,
    });
    // Duplicate idempotencyKey must not create a second queue item
    await enqueuePendingMutation('complete_set', 'set-1-done', {
      setLogId: 'set-1',
      actualReps: 15,
    });
    await enqueuePendingMutation('finish_session', 'session-1-finish', {
      sessionId: 'session-1',
      durationSeconds: 1200,
    });

    const queued = await getPendingMutations();
    expect(queued).toHaveLength(2);

    // Simulate first item succeeding, second item failing due to transient network error
    const result = await syncPendingMutations(async (mut) => {
      if (mut.type === 'finish_session') {
        throw new Error('Network timeout');
      }
    });

    expect(result.syncedCount).toBe(1);
    expect(result.failedCount).toBe(1);
    expect(result.remainingCount).toBe(1);

    const remaining = await getPendingMutations();
    expect(remaining[0].type).toBe('finish_session');
    expect(remaining[0].retryCount).toBe(1);
    expect(remaining[0].lastError).toBe('Network timeout');
  });

  it('recovers active session and running rest timer after page refresh', () => {
    const futureEnd = Date.now() + 30000;
    saveActiveMonitorDay('wednesday');
    saveSessionsByDay({
      monday: null,
      tuesday: null,
      wednesday: {
        id: 'session-wed-1',
        day: 'wednesday',
        routineId: 'wednesday',
        routineTitle: 'Wednesday – Legs + Glutes',
        category: 'Legs + Glutes',
        startedAt: Date.now() - 60000,
        currentExerciseIndex: 0,
        completedSets: [
          {
            exerciseId: 'wed-slow-squats',
            setNumber: 1,
            repsCompleted: 15,
            completedAt: Date.now() - 15000,
          },
        ],
        totalRestSeconds: 0,
        restTimer: {
          status: 'running',
          totalSeconds: 45,
          endTimeMs: futureEnd,
          remainingMs: 30000,
          startedAtMs: futureEnd - 45000,
          nextExerciseId: 'wed-slow-squats',
          nextSetNumber: 2,
        },
      },
      thursday: null,
      friday: null,
      saturday: null,
      sunday: null,
    });

    const recoveredDay = loadActiveMonitorDay();
    const recoveredSessions = loadSessionsByDay();

    expect(recoveredDay).toBe('wednesday');
    expect(recoveredSessions.wednesday?.restTimer.status).toBe('running');
    expect(recoveredSessions.wednesday?.restTimer.endTimeMs).toBe(futureEnd);
  });

  it('handles auth, session RPCs, and analytics with mocked Supabase client & RLS isolation', async () => {
    const mockRpc = vi.fn(async (fnName: string) => {
      if (fnName === 'start_workout_session') {
        return { data: 'sess-uuid-1', error: null };
      }
      if (fnName === 'complete_set_log') {
        return {
          data: {
            id: 'log-1',
            is_completed: true,
            actual_reps: 15,
            set_number: 1,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const mockClient = {
      auth: {
        signUp: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-a', email: 'a@test.com' }, session: null },
          error: null,
        }),
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-a', email: 'a@test.com' }, session: { access_token: 'tok' } },
          error: null,
        }),
      },
      rpc: mockRpc,
      from: vi.fn((table: string) => {
        if (table === 'workout_sessions') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => {
                if (val === 'completed') {
                  return Promise.resolve({
                    data: [{ id: 'sess-1', duration_seconds: 900 }],
                    error: null,
                  });
                }
                return {
                  single: () =>
                    Promise.resolve({
                      data: { id: val, user_id: 'user-a', status: 'in_progress' },
                      error: null,
                    }),
                };
              },
            }),
          };
        }
        if (table === 'session_exercises') {
          return {
            select: () => ({
              eq: () => ({
                order: () =>
                  Promise.resolve({
                    data: [
                      {
                        id: 'se-1',
                        exercise_name_snapshot: 'Slow Squats',
                        position: 0,
                        set_logs: [{ id: 'log-1', set_number: 1, is_completed: false }],
                      },
                    ],
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === 'set_logs') {
          return {
            select: () => ({
              eq: () =>
                Promise.resolve({
                  data: [
                    {
                      actual_reps: 15,
                      actual_duration_seconds: null,
                      completed_at: '2026-12-04T12:00:00Z',
                      session_exercises: { exercise_name_snapshot: 'Slow Squats' },
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        return {};
      }),
    };

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue(mockClient as never);

    const signup = await signUpWithEmail('a@test.com', 'password123', 'User A');
    expect(signup.user?.id).toBe('user-a');

    const signin = await signInWithEmail('a@test.com', 'password123');
    expect(signin.session?.access_token).toBe('tok');

    const fullSession = await startOrResumeSessionApi('day-wed-uuid');
    expect(fullSession.session.id).toBe('sess-uuid-1');
    expect(fullSession.exercises[0].exercise_name_snapshot).toBe('Slow Squats');

    const completedSet = await completeSetLogApi({
      setLogId: 'log-1',
      actualReps: 15,
    });
    expect(completedSet.is_completed).toBe(true);
    expect(completedSet.actual_reps).toBe(15);

    const analytics = await calculateAnalyticsFromRecords();
    expect(analytics.totalWorkoutsCompleted).toBe(1);
    expect(analytics.totalSetsCompleted).toBe(1);
    expect(analytics.totalRepetitions).toBe(15);
    expect(analytics.totalWorkoutDurationSeconds).toBe(900);
    expect(analytics.personalRecords[0].exerciseName).toBe('Slow Squats');
  });

  it('isolates localStorage caches and offline sync queues between User A and User B', async () => {
    setStorageScope('user-a');
    saveHistory([
      {
        id: 'hist-a',
        day: 'monday',
        dayLabel: 'Monday',
        category: 'Chest + Triceps',
        routineId: 'monday',
        routineTitle: 'Monday – Chest + Triceps',
        weekKey: '2026-11-30',
        completedAt: Date.now(),
        dateKey: '2026-12-04',
        totalExercises: 1,
        completedExercises: 1,
        totalSets: 3,
        setsCompleted: 3,
        totalReps: 36,
        totalWorkoutSeconds: 600,
        totalRestSeconds: 90,
        completionPercentage: 100,
      },
    ]);
    await enqueuePendingMutation('complete_set', 'set-a-1', { setLogId: 'set-a-1' }, 'user-a');

    // Switch to User B: must see empty history and zero pending mutations for User B
    setStorageScope('user-b');
    expect(loadHistory()).toHaveLength(0);
    expect(await getPendingMutations('user-b')).toHaveLength(0);

    // Switching back to User A restores User A's isolated cache and queue
    setStorageScope('user-a');
    expect(loadHistory()).toHaveLength(1);
    expect(loadHistory()[0].id).toBe('hist-a');
    expect(await getPendingMutations('user-a')).toHaveLength(1);
  });

  it('maps DB plan, preferences, and in-progress session with running rest timer', () => {
    const mappedPlan = mapDbPlanToWeeklyPlan([
      {
        id: 'day-wed-uuid',
        plan_id: 'plan-uuid',
        user_id: 'user-a',
        weekday: 3,
        title: 'Wednesday – Legs + Glutes',
        workout_type: 'Legs + Glutes',
        is_rest_day: false,
        created_at: '2026-12-04T00:00:00Z',
        plan_exercises: [
          {
            id: 'ex-squat-uuid',
            workout_day_id: 'day-wed-uuid',
            user_id: 'user-a',
            exercise_name: 'Slow Squats',
            instructions: null,
            category: 'strength',
            icon: 'squat',
            per_side: false,
            sets: 3,
            target_reps: 15,
            target_duration_seconds: null,
            rest_seconds: 45,
            position: 0,
            created_at: '2026-12-04T00:00:00Z',
            updated_at: '2026-12-04T00:00:00Z',
          },
        ],
      },
    ]);

    const wed = mappedPlan.find((d) => d.day === 'wednesday')!;
    expect(wed.dbId).toBe('day-wed-uuid');
    expect(wed.exercises[0].category).toBe('strength');
    expect(wed.exercises[0].icon).toBe('squat');

    const prefs = mapDbPreferencesToUserPreferences({
      id: 'pref-1',
      user_id: 'user-a',
      default_rest_seconds: 45,
      default_rest_strength: 60,
      default_rest_bodyweight: 45,
      default_rest_isometric: 45,
      weekly_goal: 5,
      sound_enabled: true,
      sound_type: 'voice',
      sound_volume: 0.75,
      vibration_enabled: true,
      warning_enabled: true,
      warning_seconds: 10,
      theme: 'dark',
      created_at: '2026-12-04T00:00:00Z',
      updated_at: '2026-12-04T00:00:00Z',
    });
    expect(prefs.soundType).toBe('voice');
    expect(prefs.weeklyGoal).toBe(5);

    const now = Date.now();
    const restored = mapFullSessionToActiveSession(
      {
        session: {
          id: 'sess-db-1',
          user_id: 'user-a',
          plan_id: 'plan-uuid',
          workout_day_id: 'day-wed-uuid',
          client_session_id: null,
          plan_name_snapshot: 'Weekly Split',
          day_name_snapshot: 'Wednesday – Legs + Glutes',
          status: 'in_progress',
          started_at: new Date(now - 60000).toISOString(),
          completed_at: null,
          duration_seconds: 0,
          total_rest_seconds: 0,
          created_at: new Date(now - 60000).toISOString(),
        },
        exercises: [
          {
            id: 'se-1',
            session_id: 'sess-db-1',
            user_id: 'user-a',
            exercise_name_snapshot: 'Slow Squats',
            category: 'strength',
            icon: 'squat',
            per_side: false,
            target_sets: 3,
            target_reps: 15,
            target_duration_seconds: null,
            rest_seconds: 45,
            position: 0,
            set_logs: [
              {
                id: 'log-1',
                session_exercise_id: 'se-1',
                session_id: 'sess-db-1',
                user_id: 'user-a',
                set_number: 1,
                target_reps: 15,
                actual_reps: 15,
                target_duration_seconds: null,
                actual_duration_seconds: null,
                is_completed: true,
                completed_at: new Date(now - 10000).toISOString(),
                rest_started_at: new Date(now - 10000).toISOString(),
                rest_ends_at: new Date(now + 35000).toISOString(),
                actual_rest_seconds: 0,
              },
              {
                id: 'log-2',
                session_exercise_id: 'se-1',
                session_id: 'sess-db-1',
                user_id: 'user-a',
                set_number: 2,
                target_reps: 15,
                actual_reps: null,
                target_duration_seconds: null,
                actual_duration_seconds: null,
                is_completed: false,
                completed_at: null,
                rest_started_at: null,
                rest_ends_at: null,
                actual_rest_seconds: 0,
              },
            ],
          },
        ],
      },
      mappedPlan
    );

    expect(restored).not.toBeNull();
    expect(restored!.dbSessionId).toBe('sess-db-1');
    expect(restored!.completedSets).toHaveLength(1);
    expect(restored!.restTimer.status).toBe('running');
    expect(restored!.setLogIds?.['ex-squat-uuid:2']).toBe('log-2');
  });

  it('syncs offline-started workout sets in order, creates one DB session, and retries partial failures safely', async () => {
    const startSpy = vi
      .spyOn(workoutSessionApi, 'startOrResumeSessionApi')
      .mockResolvedValue({
        session: {
          id: 'db-sess-offline-1',
          user_id: 'user-a',
          plan_id: 'plan-1',
          workout_day_id: 'day-mon-uuid',
          client_session_id: null,
          plan_name_snapshot: 'Weekly Split',
          day_name_snapshot: 'Monday – Chest + Triceps',
          status: 'in_progress',
          started_at: '2026-12-04T10:00:00Z',
          completed_at: null,
          duration_seconds: 0,
          total_rest_seconds: 0,
          created_at: '2026-12-04T10:00:00Z',
        },
        exercises: [
          {
            id: 'se-1',
            session_id: 'db-sess-offline-1',
            user_id: 'user-a',
            exercise_name_snapshot: 'Incline Push-ups',
            category: 'bodyweight',
            icon: 'pushup',
            per_side: false,
            target_sets: 2,
            target_reps: 15,
            target_duration_seconds: null,
            rest_seconds: 45,
            position: 0,
            set_logs: [
              {
                id: 'log-set-1',
                session_exercise_id: 'se-1',
                session_id: 'db-sess-offline-1',
                user_id: 'user-a',
                set_number: 1,
                target_reps: 15,
                actual_reps: null,
                target_duration_seconds: null,
                actual_duration_seconds: null,
                is_completed: false,
                completed_at: null,
                rest_started_at: null,
                rest_ends_at: null,
                actual_rest_seconds: 0,
              },
              {
                id: 'log-set-2',
                session_exercise_id: 'se-1',
                session_id: 'db-sess-offline-1',
                user_id: 'user-a',
                set_number: 2,
                target_reps: 15,
                actual_reps: null,
                target_duration_seconds: null,
                actual_duration_seconds: null,
                is_completed: false,
                completed_at: null,
                rest_started_at: null,
                rest_ends_at: null,
                actual_rest_seconds: 0,
              },
            ],
          },
        ],
      });

    let set2FailedOnce = false;
    const syncedSetIds: string[] = [];
    const completeSpy = vi
      .spyOn(workoutSessionApi, 'completeSetLogApi')
      .mockImplementation(async (params) => {
        if (params.setLogId === 'log-set-2' && !set2FailedOnce) {
          set2FailedOnce = true;
          throw new Error('Transient network error');
        }
        syncedSetIds.push(params.setLogId);
        return {
          id: params.setLogId,
          session_exercise_id: 'se-1',
          session_id: 'db-sess-offline-1',
          user_id: 'user-a',
          set_number: params.setLogId === 'log-set-1' ? 1 : 2,
          target_reps: 15,
          actual_reps: params.actualReps ?? 15,
          target_duration_seconds: null,
          actual_duration_seconds: null,
          is_completed: true,
          completed_at: '2026-12-04T10:05:00Z',
          rest_started_at: null,
          rest_ends_at: null,
          actual_rest_seconds: 0,
        };
      });

    const finishSpy = vi
      .spyOn(workoutSessionApi, 'finishWorkoutSessionApi')
      .mockResolvedValue({
        id: 'db-sess-offline-1',
        user_id: 'user-a',
        plan_id: 'plan-1',
        workout_day_id: 'day-mon-uuid',
        client_session_id: null,
        plan_name_snapshot: 'Weekly Split',
        day_name_snapshot: 'Monday – Chest + Triceps',
        status: 'completed',
        started_at: '2026-12-04T10:00:00Z',
        completed_at: '2026-12-04T10:10:00Z',
        duration_seconds: 600,
        total_rest_seconds: 45,
        created_at: '2026-12-04T10:00:00Z',
      });

    await enqueuePendingMutation(
      'complete_offline_set',
      'offline-set-local-1-ex-1-1',
      {
        localSessionId: 'local-1',
        workoutDayId: 'day-mon-uuid',
        exerciseName: 'Incline Push-ups',
        exerciseIndex: 0,
        setNumber: 1,
        actualReps: 15,
      },
      'user-a'
    );
    await enqueuePendingMutation(
      'complete_offline_set',
      'offline-set-local-1-ex-1-2',
      {
        localSessionId: 'local-1',
        workoutDayId: 'day-mon-uuid',
        exerciseName: 'Incline Push-ups',
        exerciseIndex: 0,
        setNumber: 2,
        actualReps: 15,
      },
      'user-a'
    );
    await enqueuePendingMutation(
      'finish_offline_session',
      'offline-finish-local-1',
      {
        localSessionId: 'local-1',
        workoutDayId: 'day-mon-uuid',
        durationSeconds: 600,
        totalRestSeconds: 45,
      },
      'user-a'
    );

    const onResolved = vi.fn();
    const firstRun = await syncPendingMutations(
      createOfflineSyncProcessor({ onOfflineSessionResolved: onResolved }),
      'user-a'
    );

    // Set 1 synced, Set 2 failed, finish_offline_session was skipped (not failed/discarded)
    expect(firstRun.syncedCount).toBe(1);
    expect(firstRun.failedCount).toBe(1);
    expect(firstRun.remainingCount).toBe(2);
    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(onResolved).toHaveBeenCalledTimes(1);
    expect(finishSpy).not.toHaveBeenCalled();

    // Retry on next reconnect: Set 2 and finish_offline_session succeed without duplicating Set 1
    const secondRun = await syncPendingMutations(
      createOfflineSyncProcessor(),
      'user-a'
    );
    expect(secondRun.syncedCount).toBe(2);
    expect(secondRun.failedCount).toBe(0);
    expect(secondRun.remainingCount).toBe(0);
    expect(syncedSetIds).toEqual(['log-set-1', 'log-set-2']);
    expect(completeSpy).toHaveBeenCalledTimes(3);
    expect(finishSpy).toHaveBeenCalledTimes(1);
  });

  it('coalesces rapid offline preference updates into a single queue entry with the final volume', async () => {
    await enqueuePendingMutation(
      'update_preferences',
      'update-preferences-latest',
      { sound_volume: 0.2, sound_type: 'double', weekly_goal: 6 },
      'user-a',
      { replaceExisting: true }
    );
    await enqueuePendingMutation(
      'update_preferences',
      'update-preferences-latest',
      { sound_volume: 0.45, sound_type: 'double', weekly_goal: 6 },
      'user-a',
      { replaceExisting: true }
    );
    await enqueuePendingMutation(
      'update_preferences',
      'update-preferences-latest',
      { sound_volume: 0.85, sound_type: 'double', weekly_goal: 6 },
      'user-a',
      { replaceExisting: true }
    );

    const queued = await getPendingMutations('user-a');
    expect(queued).toHaveLength(1);
    expect(queued[0].payload.sound_volume).toBe(0.85);
    expect(queued[0].payload.sound_type).toBe('double');
    expect(queued[0].payload.weekly_goal).toBe(6);
  });

  it('isolates two offline workouts on the same day, survives reload after partial failure, and isolates user mappings (mocked)', async () => {
    const makeFullSession = (dbId: string, clientSessionId: string) => ({
      session: {
        id: dbId,
        user_id: 'user-a',
        plan_id: 'plan-1',
        workout_day_id: 'day-mon-uuid',
        client_session_id: clientSessionId,
        plan_name_snapshot: 'Weekly Split',
        day_name_snapshot: 'Monday – Chest + Triceps',
        status: 'in_progress' as const,
        started_at: '2026-12-05T08:00:00Z',
        completed_at: null,
        duration_seconds: 0,
        total_rest_seconds: 0,
        created_at: '2026-12-05T08:00:00Z',
      },
      exercises: [
        {
          id: `se-${dbId}`,
          session_id: dbId,
          user_id: 'user-a',
          exercise_name_snapshot: 'Incline Push-ups',
          category: 'bodyweight' as const,
          icon: 'pushup',
          per_side: false,
          target_sets: 1,
          target_reps: 15,
          target_duration_seconds: null,
          rest_seconds: 45,
          position: 0,
          set_logs: [
            {
              id: `log-${dbId}-1`,
              session_exercise_id: `se-${dbId}`,
              session_id: dbId,
              user_id: 'user-a',
              set_number: 1,
              target_reps: 15,
              actual_reps: null,
              target_duration_seconds: null,
              actual_duration_seconds: null,
              is_completed: false,
              completed_at: null,
              rest_started_at: null,
              rest_ends_at: null,
              actual_rest_seconds: 0,
            },
          ],
        },
      ],
    });

    const startSpy = vi
      .spyOn(workoutSessionApi, 'startOrResumeSessionApi')
      .mockImplementation(async (_dayId, clientSessionId) => {
        if (clientSessionId === 'local-a') {
          return makeFullSession('db-sess-a', 'local-a');
        }
        if (clientSessionId === 'local-b') {
          return makeFullSession('db-sess-b', 'local-b');
        }
        return makeFullSession('db-sess-online', 'online');
      });

    const completedLogs: string[] = [];
    vi.spyOn(workoutSessionApi, 'completeSetLogApi').mockImplementation(async (params) => {
      completedLogs.push(params.setLogId);
      return {
        id: params.setLogId,
        session_exercise_id: 'se-1',
        session_id: params.setLogId.includes('db-sess-a') ? 'db-sess-a' : 'db-sess-b',
        user_id: 'user-a',
        set_number: 1,
        target_reps: 15,
        actual_reps: 15,
        target_duration_seconds: null,
        actual_duration_seconds: null,
        is_completed: true,
        completed_at: '2026-12-05T08:05:00Z',
        rest_started_at: null,
        rest_ends_at: null,
        actual_rest_seconds: 0,
      };
    });

    let failFinishAOnce = true;
    const finishedSessions: string[] = [];
    vi.spyOn(workoutSessionApi, 'finishWorkoutSessionApi').mockImplementation(async (params) => {
      if (params.sessionId === 'db-sess-a' && failFinishAOnce) {
        failFinishAOnce = false;
        throw new Error('Finish A transient failure');
      }
      finishedSessions.push(params.sessionId);
      return {
        id: params.sessionId,
        user_id: 'user-a',
        plan_id: 'plan-1',
        workout_day_id: 'day-mon-uuid',
        client_session_id: params.sessionId === 'db-sess-a' ? 'local-a' : 'local-b',
        plan_name_snapshot: 'Weekly Split',
        day_name_snapshot: 'Monday – Chest + Triceps',
        status: 'completed',
        started_at: '2026-12-05T08:00:00Z',
        completed_at: '2026-12-05T08:10:00Z',
        duration_seconds: 300,
        total_rest_seconds: 45,
        created_at: '2026-12-05T08:00:00Z',
      };
    });

    // Queue Workout A and Workout B for the exact same workoutDayId
    await enqueuePendingMutation(
      'complete_offline_set',
      'offline-set-local-a-1',
      {
        localSessionId: 'local-a',
        workoutDayId: 'day-mon-uuid',
        exerciseName: 'Incline Push-ups',
        exerciseIndex: 0,
        setNumber: 1,
        actualReps: 15,
      },
      'user-a'
    );
    await enqueuePendingMutation(
      'finish_offline_session',
      'offline-finish-local-a',
      { localSessionId: 'local-a', workoutDayId: 'day-mon-uuid', durationSeconds: 300, totalRestSeconds: 45 },
      'user-a'
    );
    await enqueuePendingMutation(
      'complete_offline_set',
      'offline-set-local-b-1',
      {
        localSessionId: 'local-b',
        workoutDayId: 'day-mon-uuid',
        exerciseName: 'Incline Push-ups',
        exerciseIndex: 0,
        setNumber: 1,
        actualReps: 15,
      },
      'user-a'
    );
    await enqueuePendingMutation(
      'finish_offline_session',
      'offline-finish-local-b',
      { localSessionId: 'local-b', workoutDayId: 'day-mon-uuid', durationSeconds: 320, totalRestSeconds: 45 },
      'user-a'
    );

    // First sync: Workout A set succeeds, Workout A finish fails, Workout B set & finish succeed independently
    const run1 = await syncPendingMutations(createOfflineSyncProcessor(), 'user-a');
    expect(run1.syncedCount).toBe(3);
    expect(run1.failedCount).toBe(1);
    expect(run1.remainingCount).toBe(1);
    expect(completedLogs).toEqual(['log-db-sess-a-1', 'log-db-sess-b-1']);
    expect(finishedSessions).toEqual(['db-sess-b']);
    expect(startSpy).toHaveBeenCalledWith('day-mon-uuid', 'local-a');
    expect(startSpy).toHaveBeenCalledWith('day-mon-uuid', 'local-b');

    // Durable mapping for local-a must still exist (because finish_offline_session is pending)
    // and must be invisible to user-b
    const mappingA = await getOfflineSessionMapping('user-a', 'local-a');
    expect(mappingA?.dbSessionId).toBe('db-sess-a');
    expect(await getOfflineSessionMapping('user-b', 'local-a')).toBeNull();

    // Simulate app reload: fresh processor with empty in-memory Map
    // Should restore db-sess-a from IndexedDB without calling startOrResumeSessionApi again
    const startCallsBeforeRetry = startSpy.mock.calls.length;
    const run2 = await syncPendingMutations(createOfflineSyncProcessor(), 'user-a');
    expect(run2.syncedCount).toBe(1);
    expect(run2.failedCount).toBe(0);
    expect(run2.remainingCount).toBe(0);
    expect(startSpy.mock.calls.length).toBe(startCallsBeforeRetry);
    expect(finishedSessions).toEqual(['db-sess-b', 'db-sess-a']);

    // Once all dependent mutations are synced, durable mapping is cleaned up
    expect(await getOfflineSessionMapping('user-a', 'local-a')).toBeNull();
    expect(await getOfflineSessionMapping('user-a', 'local-b')).toBeNull();
  });
});