import {
  deleteOfflineSessionMappingIfUnused,
  getOfflineSessionMapping,
  PendingMutation,
  saveOfflineSessionMapping,
} from './offlineSync';
import {
  deletePlanExercise,
  updateUserPreferencesDb,
  updateWorkoutDay,
  upsertPlanExercise,
} from './workoutDbService';
import {
  completeSetLogApi,
  finishWorkoutSessionApi,
  FullWorkoutSession,
  startOrResumeSessionApi,
  updateSetRestApi,
} from './workoutSessionApi';

export interface SyncProcessorCallbacks {
  onOfflineSessionResolved?: (
    localSessionId: string,
    fullSession: FullWorkoutSession
  ) => void;
}

/**
 * Creates a FIFO mutation processor with per-run session resolution caching
 * so offline-started workout sessions are created/resumed once and their
 * completed sets are synced in original order without duplicates.
 */
export function createOfflineSyncProcessor(callbacks?: SyncProcessorCallbacks) {
  const resolvedSessions = new Map<string, FullWorkoutSession>();

  const resolveOfflineSession = async (
    userId: string,
    localSessionId: string,
    workoutDayId: string
  ): Promise<FullWorkoutSession> => {
    const cacheKey = `${userId}:${localSessionId}`;
    const cached = resolvedSessions.get(cacheKey);
    if (cached) return cached;

    const persisted = await getOfflineSessionMapping(userId, localSessionId);
    if (persisted?.fullSession) {
      const full = persisted.fullSession as FullWorkoutSession;
      resolvedSessions.set(cacheKey, full);
      return full;
    }

    const full = await startOrResumeSessionApi(workoutDayId, localSessionId);
    resolvedSessions.set(cacheKey, full);
    await saveOfflineSessionMapping({
      userId,
      localSessionId,
      workoutDayId,
      dbSessionId: full.session.id,
      fullSession: full,
      status: 'syncing',
    });
    callbacks?.onOfflineSessionResolved?.(localSessionId, full);
    return full;
  };

  return async (mut: PendingMutation): Promise<void> => {
    const mutUserId = mut.userId ?? 'anon';
    if (mut.type === 'complete_set') {
      await completeSetLogApi({
        setLogId: String(mut.payload.setLogId),
        actualReps: (mut.payload.actualReps as number | null) ?? null,
        actualDurationSeconds:
          (mut.payload.actualDurationSeconds as number | null) ?? null,
        restStartedAt: mut.payload.restStartedAt as string | undefined,
        restEndsAt: (mut.payload.restEndsAt as string | null) ?? null,
      });
    } else if (mut.type === 'complete_offline_set') {
      const localSessionId = String(mut.payload.localSessionId);
      const workoutDayId = String(mut.payload.workoutDayId);
      const exerciseName = String(mut.payload.exerciseName ?? '');
      const exerciseIndex = Number(mut.payload.exerciseIndex ?? 0);
      const setNumber = Number(mut.payload.setNumber ?? 1);

      const full = await resolveOfflineSession(
        mutUserId,
        localSessionId,
        workoutDayId
      );
      const matchedExercise =
        full.exercises.find((e) => e.exercise_name_snapshot === exerciseName) ??
        full.exercises[exerciseIndex];
      const matchedLog = matchedExercise?.set_logs.find(
        (l) => l.set_number === setNumber
      );

      if (!matchedLog) {
        throw new Error(
          `Could not match set_log for ${exerciseName} set ${setNumber}`
        );
      }

      await completeSetLogApi({
        setLogId: matchedLog.id,
        actualReps: (mut.payload.actualReps as number | null) ?? null,
        actualDurationSeconds:
          (mut.payload.actualDurationSeconds as number | null) ?? null,
        restStartedAt: mut.payload.restStartedAt as string | undefined,
        restEndsAt: (mut.payload.restEndsAt as string | null) ?? null,
      });
    } else if (mut.type === 'update_rest') {
      await updateSetRestApi(
        String(mut.payload.setLogId),
        (mut.payload.restEndsAt as string | null) ?? null,
        Number(mut.payload.actualRestSeconds ?? 0)
      );
    } else if (mut.type === 'finish_session') {
      await finishWorkoutSessionApi({
        sessionId: String(mut.payload.sessionId),
        durationSeconds: Number(mut.payload.durationSeconds ?? 0),
        totalRestSeconds: Number(mut.payload.totalRestSeconds ?? 0),
      });
    } else if (mut.type === 'finish_offline_session') {
      const localSessionId = String(mut.payload.localSessionId);
      const workoutDayId = String(mut.payload.workoutDayId);
      const full = await resolveOfflineSession(
        mutUserId,
        localSessionId,
        workoutDayId
      );

      await finishWorkoutSessionApi({
        sessionId: full.session.id,
        durationSeconds: Number(mut.payload.durationSeconds ?? 0),
        totalRestSeconds: Number(mut.payload.totalRestSeconds ?? 0),
      });
      await saveOfflineSessionMapping({
        userId: mutUserId,
        localSessionId,
        workoutDayId,
        dbSessionId: full.session.id,
        fullSession: full,
        status: 'synced',
      });
      await deleteOfflineSessionMappingIfUnused(mutUserId, localSessionId, mut.id);
      resolvedSessions.delete(`${mutUserId}:${localSessionId}`);
    } else if (mut.type === 'upsert_exercise') {
      await upsertPlanExercise(mut.payload as never);
    } else if (mut.type === 'delete_exercise') {
      await deletePlanExercise(String(mut.payload.exerciseId));
    } else if (mut.type === 'update_day') {
      await updateWorkoutDay(String(mut.payload.dayId), mut.payload.updates as never);
    } else if (mut.type === 'update_preferences') {
      await updateUserPreferencesDb(mut.payload as never);
    }
  };
}

