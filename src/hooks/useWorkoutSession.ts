import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveWorkoutSession,
  DayOfWeek,
  DayWorkoutPlan,
  RestTimerState,
  SessionsByDay,
  UserPreferences,
  WorkoutHistoryEntry,
} from '../types/workout';
import {
  activateAudio,
  isAudioActivated,
  isAudioSupported,
  notifyTenSecondWarning,
  startContinuousAlarm,
  stopContinuousAlarm,
} from '../utils/alerts';
import { getCurrentWeekKey, getTotalSetsInRoutine, toLocalDateKey } from '../utils/stats';
import {
  enqueuePendingMutation,
} from '../services/offlineSync';
import { syncSessionToChallenges } from '../services/socialService';
import {
  completeSetLogApi,
  finishWorkoutSessionApi,
  startOrResumeSessionApi,
  updateSetRestApi,
} from '../services/workoutSessionApi';
import {
  loadActiveMonitorDay,
  loadSessionsByDay,
  saveActiveMonitorDay,
  saveSessionsByDay,
} from '../utils/storage';

const IDLE_REST_TIMER: RestTimerState = {
  status: 'idle',
  totalSeconds: 0,
  endTimeMs: null,
  remainingMs: 0,
  startedAtMs: null,
  nextExerciseId: '',
  nextSetNumber: 1,
};

interface UseWorkoutSessionOptions {
  preferences: UserPreferences;
  userId?: string | null;
  onPendingSyncChange?: () => void;
  onWorkoutCompleted: (entry: WorkoutHistoryEntry) => void;
}

export function useWorkoutSession({
  preferences,
  userId,
  onPendingSyncChange,
  onWorkoutCompleted,
}: UseWorkoutSessionOptions) {
  const [sessionsByDay, setSessionsByDay] = useState<SessionsByDay>(() => loadSessionsByDay());
  const [activeMonitorDay, setActiveMonitorDay] = useState<DayOfWeek | null>(() =>
    loadActiveMonitorDay()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [audioActivated, setAudioActivated] = useState<boolean>(() => isAudioActivated());
  const [fallbackAlert, setFallbackAlert] = useState<string | null>(null);
  const [isAlarmRinging, setIsAlarmRinging] = useState<boolean>(false);

  const notifiedWarningKeyRef = useRef<string | null>(null);
  const notifiedCompleteKeyRef = useRef<string | null>(null);

  const stopAlarm = useCallback(() => {
    stopContinuousAlarm();
    setIsAlarmRinging(false);
  }, []);

  useEffect(() => {
    return () => {
      stopContinuousAlarm();
    };
  }, []);

  useEffect(() => {
    saveSessionsByDay(sessionsByDay);
  }, [sessionsByDay]);

  useEffect(() => {
    saveActiveMonitorDay(activeMonitorDay);
  }, [activeMonitorDay]);

  const requestAudioActivation = useCallback(async () => {
    const ok = await activateAudio();
    setAudioActivated(ok);
    return ok;
  }, []);

  const activeSession = activeMonitorDay ? sessionsByDay[activeMonitorDay] : null;

  const computeNextTarget = useCallback(
    (
      plan: DayWorkoutPlan,
      completedSets: ActiveWorkoutSession['completedSets'],
      currentExerciseIndex: number
    ): { exerciseIndex: number; setNumber: number; allDone: boolean } => {
      const currentEx = plan.exercises[currentExerciseIndex];
      if (currentEx) {
        const doneForCurrent = completedSets.filter((s) => s.exerciseId === currentEx.id).length;
        if (doneForCurrent < currentEx.sets) {
          return {
            exerciseIndex: currentExerciseIndex,
            setNumber: doneForCurrent + 1,
            allDone: false,
          };
        }
      }

      for (let i = 0; i < plan.exercises.length; i++) {
        const ex = plan.exercises[i];
        const doneCount = completedSets.filter((s) => s.exerciseId === ex.id).length;
        if (doneCount < ex.sets) {
          return {
            exerciseIndex: i,
            setNumber: doneCount + 1,
            allDone: false,
          };
        }
      }

      return { exerciseIndex: currentExerciseIndex, setNumber: 1, allDone: true };
    },
    []
  );

  useEffect(() => {
    if (!activeMonitorDay || !activeSession || activeSession.restTimer.status !== 'running') {
      return;
    }

    const syncTimer = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      const endTime = activeSession.restTimer.endTimeMs;
      if (endTime === null) return;

      const timerKey = `${activeSession.id}-${activeSession.restTimer.startedAtMs}`;
      const remainingSec = Math.max(0, Math.ceil((endTime - currentNow) / 1000));

      // Completion check (0s)
      if (currentNow >= endTime) {
        notifiedWarningKeyRef.current = timerKey;
        if (notifiedCompleteKeyRef.current !== timerKey) {
          notifiedCompleteKeyRef.current = timerKey;
          const res = startContinuousAlarm(preferences);
          setIsAlarmRinging(true);
          if (res.fallbackMessage) {
            setFallbackAlert(res.fallbackMessage);
          }
        }

        setSessionsByDay((prev) => {
          const cur = prev[activeMonitorDay];
          if (!cur || cur.restTimer.status !== 'running') return prev;
          return {
            ...prev,
            [activeMonitorDay]: {
              ...cur,
              totalRestSeconds: cur.totalRestSeconds + cur.restTimer.totalSeconds,
              restTimer: {
                ...cur.restTimer,
                status: 'ready',
                endTimeMs: null,
                remainingMs: 0,
              },
            },
          };
        });
        return;
      }

      // 10-second warning beep (fires once per rest timer when crossing <= 10s)
      if (
        remainingSec > 0 &&
        remainingSec <= 10 &&
        activeSession.restTimer.totalSeconds > 10 &&
        notifiedWarningKeyRef.current !== timerKey
      ) {
        notifiedWarningKeyRef.current = timerKey;
        const res = notifyTenSecondWarning(preferences);
        if (res.fallbackMessage) {
          setFallbackAlert(res.fallbackMessage);
        }
      }
    };

    syncTimer();
    const intervalId = window.setInterval(syncTimer, 200);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (isAudioSupported() && preferences.soundEnabled) {
          activateAudio().then(setAudioActivated).catch(() => {});
        }
        syncTimer();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeMonitorDay, activeSession, preferences]);

  const syncOrQueue = useCallback(
    async (
      op: () => Promise<unknown>,
      type: 'complete_set' | 'update_rest' | 'finish_session',
      idempotencyKey: string,
      payload: Record<string, unknown>
    ) => {
      if (!userId) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueuePendingMutation(type, idempotencyKey, payload, userId);
        onPendingSyncChange?.();
        return;
      }
      try {
        await op();
      } catch {
        await enqueuePendingMutation(type, idempotencyKey, payload, userId);
        onPendingSyncChange?.();
      }
    },
    [userId, onPendingSyncChange]
  );

  const startOrResumeDayWorkout = useCallback(
    (plan: DayWorkoutPlan) => {
      if (plan.exercises.length === 0) return null;
      requestAudioActivation();
      setFallbackAlert(null);

      const existing = sessionsByDay[plan.day];
      if (existing) {
        setActiveMonitorDay(plan.day);
        if (userId && plan.dbId && !existing.dbSessionId && navigator.onLine) {
          const clientSessionId =
            existing.completedSets.length > 0 ? existing.id : undefined;
          startOrResumeSessionApi(plan.dbId, clientSessionId)
            .then((full) => {
              const setLogIds: Record<string, string> = {};
              full.exercises.forEach((se, idx) => {
                const exId = plan.exercises[idx]?.id ?? se.id;
                se.set_logs.forEach((log) => {
                  setLogIds[`${exId}:${log.set_number}`] = log.id;
                });
              });
              setSessionsByDay((prev) => {
                const cur = prev[plan.day];
                if (!cur) return prev;
                return {
                  ...prev,
                  [plan.day]: { ...cur, dbSessionId: full.session.id, setLogIds },
                };
              });
            })
            .catch(() => {});
        }
        return existing;
      }

      const uniqueSuffix =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const newSession: ActiveWorkoutSession = {
        id: `session-${plan.day}-${uniqueSuffix}`,
        day: plan.day,
        routineId: plan.id,
        routineTitle: plan.title,
        category: plan.category,
        startedAt: Date.now(),
        currentExerciseIndex: 0,
        completedSets: [],
        totalRestSeconds: 0,
        restTimer: IDLE_REST_TIMER,
      };
      setSessionsByDay((prev) => ({
        ...prev,
        [plan.day]: newSession,
      }));
      setActiveMonitorDay(plan.day);

      if (userId && plan.dbId && (typeof navigator === 'undefined' || navigator.onLine)) {
        startOrResumeSessionApi(plan.dbId)
          .then((full) => {
            const setLogIds: Record<string, string> = {};
            full.exercises.forEach((se, idx) => {
              const exId = plan.exercises[idx]?.id ?? se.id;
              se.set_logs.forEach((log) => {
                setLogIds[`${exId}:${log.set_number}`] = log.id;
              });
            });
            setSessionsByDay((prev) => {
              const cur = prev[plan.day];
              if (!cur) return prev;
              return {
                ...prev,
                [plan.day]: { ...cur, dbSessionId: full.session.id, setLogIds },
              };
            });
          })
          .catch(() => {});
      }

      return newSession;
    },
    [sessionsByDay, requestAudioActivation, userId]
  );

  const finishDayWorkout = useCallback(
    (plan: DayWorkoutPlan, sessionToFinish: ActiveWorkoutSession) => {
      stopAlarm();
      const completedAt = Date.now();
      const totalSets = getTotalSetsInRoutine(plan);
      const setsCompleted = sessionToFinish.completedSets.length;
      const completedExercises = plan.exercises.filter(
        (ex) =>
          sessionToFinish.completedSets.filter((s) => s.exerciseId === ex.id).length >= ex.sets
      ).length;
      const totalReps = sessionToFinish.completedSets.reduce(
        (sum, s) => sum + s.repsCompleted,
        0
      );
      const totalWorkoutSeconds = Math.max(
        1,
        Math.round((completedAt - sessionToFinish.startedAt) / 1000)
      );
      const completionPercentage =
        totalSets > 0 ? Math.min(100, Math.round((setsCompleted / totalSets) * 100)) : 100;

      const completedDate = new Date(completedAt);
      const entry: WorkoutHistoryEntry = {
        id: sessionToFinish.id,
        day: plan.day,
        dayLabel: plan.dayLabel,
        category: plan.category,
        routineId: plan.id,
        routineTitle: plan.title,
        weekKey: getCurrentWeekKey(completedDate),
        completedAt,
        dateKey: toLocalDateKey(completedDate),
        totalExercises: plan.exercises.length,
        completedExercises,
        totalSets,
        setsCompleted,
        totalReps,
        totalWorkoutSeconds,
        totalRestSeconds: sessionToFinish.totalRestSeconds,
        completionPercentage,
      };

      setSessionsByDay((prev) => ({
        ...prev,
        [plan.day]: null,
      }));
      setActiveMonitorDay(null);
      setFallbackAlert(null);
      onWorkoutCompleted(entry);

      if (userId) {
        if (sessionToFinish.dbSessionId) {
          const dbSessionId = sessionToFinish.dbSessionId;
          void syncOrQueue(
            async () => {
              const row = await finishWorkoutSessionApi({
                sessionId: dbSessionId,
                durationSeconds: totalWorkoutSeconds,
                totalRestSeconds: sessionToFinish.totalRestSeconds,
              });
              await syncSessionToChallenges(dbSessionId).catch(() => 0);
              return row;
            },
            'finish_session',
            `finish-${dbSessionId}`,
            {
              sessionId: dbSessionId,
              durationSeconds: totalWorkoutSeconds,
              totalRestSeconds: sessionToFinish.totalRestSeconds,
            }
          );
        } else if (plan.dbId) {
          void enqueuePendingMutation(
            'finish_offline_session',
            `offline-finish-${sessionToFinish.id}`,
            {
              localSessionId: sessionToFinish.id,
              day: plan.day,
              workoutDayId: plan.dbId,
              durationSeconds: totalWorkoutSeconds,
              totalRestSeconds: sessionToFinish.totalRestSeconds,
              completedAt: new Date(completedAt).toISOString(),
            },
            userId
          ).then(() => onPendingSyncChange?.());
        }
      }

      return entry;
    },
    [onWorkoutCompleted, stopAlarm, userId, syncOrQueue, onPendingSyncChange]
  );

  const completeCurrentSet = useCallback(
    (plan: DayWorkoutPlan): { finished: boolean; entry?: WorkoutHistoryEntry } => {
      requestAudioActivation();
      setFallbackAlert(null);

      const curSession = sessionsByDay[plan.day];
      if (!curSession) return { finished: false };
      const exercise = plan.exercises[curSession.currentExerciseIndex];
      if (!exercise) return { finished: false };

      const doneForExercise = curSession.completedSets.filter(
        (s) => s.exerciseId === exercise.id
      ).length;
      if (doneForExercise >= exercise.sets) return { finished: false };

      const setNumber = doneForExercise + 1;
      const newRecord = {
        exerciseId: exercise.id,
        setNumber,
        repsCompleted:
          exercise.targetType === 'reps'
            ? exercise.targetValue * (exercise.perSide ? 2 : 1)
            : 0,
        durationSeconds: exercise.targetType === 'duration' ? exercise.targetValue : undefined,
        completedAt: Date.now(),
      };

      const nextCompletedSets = [...curSession.completedSets, newRecord];
      const nextTarget = computeNextTarget(
        plan,
        nextCompletedSets,
        curSession.currentExerciseIndex
      );

      if (nextTarget.allDone) {
        const finalSetLogId = curSession.setLogIds?.[`${exercise.id}:${setNumber}`];
        if (userId) {
          if (finalSetLogId) {
            void syncOrQueue(
              () =>
                completeSetLogApi({
                  setLogId: finalSetLogId,
                  actualReps: newRecord.repsCompleted || null,
                  actualDurationSeconds: newRecord.durationSeconds ?? null,
                }),
              'complete_set',
              `set-${finalSetLogId}`,
              {
                setLogId: finalSetLogId,
                actualReps: newRecord.repsCompleted || null,
                actualDurationSeconds: newRecord.durationSeconds ?? null,
              }
            );
          } else if (plan.dbId) {
            void enqueuePendingMutation(
              'complete_offline_set',
              `offline-set-${curSession.id}-${exercise.id}-${setNumber}`,
              {
                localSessionId: curSession.id,
                day: plan.day,
                workoutDayId: plan.dbId,
                exerciseId: exercise.id,
                exerciseName: exercise.name,
                exerciseIndex: curSession.currentExerciseIndex,
                setNumber,
                actualReps: newRecord.repsCompleted || null,
                actualDurationSeconds: newRecord.durationSeconds ?? null,
                completedAt: new Date(newRecord.completedAt).toISOString(),
              },
              userId
            ).then(() => onPendingSyncChange?.());
          }
        }
        const updatedSession: ActiveWorkoutSession = {
          ...curSession,
          completedSets: nextCompletedSets,
          restTimer: IDLE_REST_TIMER,
        };
        const entry = finishDayWorkout(plan, updatedSession);
        return { finished: true, entry };
      }

      const restSeconds = Math.max(5, exercise.restSeconds);
      const now = Date.now();
      const nextExercise = plan.exercises[nextTarget.exerciseIndex];
      const setLogId = curSession.setLogIds?.[`${exercise.id}:${setNumber}`];
      const restStartedIso = new Date(now).toISOString();
      const restEndsIso = new Date(now + restSeconds * 1000).toISOString();

      if (userId) {
        if (setLogId) {
          void syncOrQueue(
            () =>
              completeSetLogApi({
                setLogId,
                actualReps: newRecord.repsCompleted || null,
                actualDurationSeconds: newRecord.durationSeconds ?? null,
                restStartedAt: restStartedIso,
                restEndsAt: restEndsIso,
              }),
            'complete_set',
            `set-${setLogId}`,
            {
              setLogId,
              actualReps: newRecord.repsCompleted || null,
              actualDurationSeconds: newRecord.durationSeconds ?? null,
              restStartedAt: restStartedIso,
              restEndsAt: restEndsIso,
            }
          );
        } else if (plan.dbId) {
          void enqueuePendingMutation(
            'complete_offline_set',
            `offline-set-${curSession.id}-${exercise.id}-${setNumber}`,
            {
              localSessionId: curSession.id,
              day: plan.day,
              workoutDayId: plan.dbId,
              exerciseId: exercise.id,
              exerciseName: exercise.name,
              exerciseIndex: curSession.currentExerciseIndex,
              setNumber,
              actualReps: newRecord.repsCompleted || null,
              actualDurationSeconds: newRecord.durationSeconds ?? null,
              restStartedAt: restStartedIso,
              restEndsAt: restEndsIso,
              completedAt: new Date(newRecord.completedAt).toISOString(),
            },
            userId
          ).then(() => onPendingSyncChange?.());
        }
      }

      setSessionsByDay((prev) => ({
        ...prev,
        [plan.day]: {
          ...curSession,
          completedSets: nextCompletedSets,
          restTimer: {
            status: 'running',
            totalSeconds: restSeconds,
            endTimeMs: now + restSeconds * 1000,
            remainingMs: restSeconds * 1000,
            startedAtMs: now,
            nextExerciseId: nextExercise.id,
            nextSetNumber: nextTarget.setNumber,
          },
        },
      }));
      setNowMs(now);
      return { finished: false };
    },
    [sessionsByDay, computeNextTarget, finishDayWorkout, requestAudioActivation, userId, syncOrQueue, onPendingSyncChange]
  );

  const pauseRestTimer = useCallback(() => {
    if (!activeMonitorDay) return;
    setSessionsByDay((prev) => {
      const cur = prev[activeMonitorDay];
      if (!cur || cur.restTimer.status !== 'running' || cur.restTimer.endTimeMs === null) {
        return prev;
      }
      const remainingMs = Math.max(0, cur.restTimer.endTimeMs - Date.now());
      return {
        ...prev,
        [activeMonitorDay]: {
          ...cur,
          restTimer: {
            ...cur.restTimer,
            status: 'paused',
            endTimeMs: null,
            remainingMs,
          },
        },
      };
    });
  }, [activeMonitorDay]);

  const resumeRestTimer = useCallback(() => {
    if (!activeMonitorDay) return;
    requestAudioActivation();
    const now = Date.now();
    setSessionsByDay((prev) => {
      const cur = prev[activeMonitorDay];
      if (!cur || cur.restTimer.status !== 'paused') return prev;
      return {
        ...prev,
        [activeMonitorDay]: {
          ...cur,
          restTimer: {
            ...cur.restTimer,
            status: 'running',
            endTimeMs: now + cur.restTimer.remainingMs,
          },
        },
      };
    });
    setNowMs(now);
  }, [activeMonitorDay, requestAudioActivation]);

  const addRestSeconds = useCallback(
    (secondsToAdd: number) => {
      if (!activeMonitorDay) return;
      requestAudioActivation();
      const deltaMs = secondsToAdd * 1000;
      setSessionsByDay((prev) => {
        const cur = prev[activeMonitorDay];
        if (!cur) return prev;
        const { restTimer } = cur;
        if (restTimer.status === 'running' && restTimer.endTimeMs !== null) {
          const nextEnd = restTimer.endTimeMs + deltaMs;
          // If adding time pushes remaining > 10s, allow warning beep again
          if (Math.ceil((nextEnd - Date.now()) / 1000) > 10) {
            notifiedWarningKeyRef.current = null;
          }
          const lastCompleted = cur.completedSets[cur.completedSets.length - 1];
          const setLogId = lastCompleted
            ? cur.setLogIds?.[`${lastCompleted.exerciseId}:${lastCompleted.setNumber}`]
            : undefined;
          if (userId && setLogId) {
            const restEndsIso = new Date(nextEnd).toISOString();
            void syncOrQueue(
              () => updateSetRestApi(setLogId, restEndsIso, cur.totalRestSeconds),
              'update_rest',
              `rest-${setLogId}-${nextEnd}`,
              {
                setLogId,
                restEndsAt: restEndsIso,
                actualRestSeconds: cur.totalRestSeconds,
              }
            );
          }
          return {
            ...prev,
            [activeMonitorDay]: {
              ...cur,
              restTimer: {
                ...restTimer,
                totalSeconds: restTimer.totalSeconds + secondsToAdd,
                endTimeMs: nextEnd,
                remainingMs: Math.max(0, nextEnd - Date.now()),
              },
            },
          };
        }
        if (restTimer.status === 'paused') {
          return {
            ...prev,
            [activeMonitorDay]: {
              ...cur,
              restTimer: {
                ...restTimer,
                totalSeconds: restTimer.totalSeconds + secondsToAdd,
                remainingMs: restTimer.remainingMs + deltaMs,
              },
            },
          };
        }
        return prev;
      });
    },
    [activeMonitorDay, requestAudioActivation]
  );

  const advanceToNextSet = useCallback(
    (plan: DayWorkoutPlan, skippedRest: boolean) => {
      stopAlarm();
      setFallbackAlert(null);
      setSessionsByDay((prev) => {
        const cur = prev[plan.day];
        if (!cur) return prev;
        let addedRest = 0;
        if (skippedRest && cur.restTimer.status !== 'ready') {
          const remainingMs =
            cur.restTimer.status === 'running' && cur.restTimer.endTimeMs !== null
              ? Math.max(0, cur.restTimer.endTimeMs - Date.now())
              : cur.restTimer.remainingMs;
          const elapsed = Math.max(
            0,
            cur.restTimer.totalSeconds - Math.ceil(remainingMs / 1000)
          );
          addedRest = elapsed;
        }

        const nextTarget = computeNextTarget(
          plan,
          cur.completedSets,
          cur.currentExerciseIndex
        );

        return {
          ...prev,
          [plan.day]: {
            ...cur,
            currentExerciseIndex: nextTarget.exerciseIndex,
            totalRestSeconds: cur.totalRestSeconds + addedRest,
            restTimer: IDLE_REST_TIMER,
          },
        };
      });
    },
    [computeNextTarget]
  );

  const selectExerciseIndex = useCallback(
    (index: number) => {
      if (!activeMonitorDay) return;
      stopAlarm();
      setFallbackAlert(null);
      setSessionsByDay((prev) => {
        const cur = prev[activeMonitorDay];
        if (!cur) return prev;
        return {
          ...prev,
          [activeMonitorDay]: {
            ...cur,
            currentExerciseIndex: index,
            restTimer: IDLE_REST_TIMER,
          },
        };
      });
    },
    [activeMonitorDay]
  );

  const minimizeMonitor = useCallback(() => {
    stopAlarm();
    setActiveMonitorDay(null);
  }, [stopAlarm]);

  const resetAllSessions = useCallback(() => {
    stopAlarm();
    setSessionsByDay({
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: null,
      saturday: null,
      sunday: null,
    });
    setActiveMonitorDay(null);
    setFallbackAlert(null);
  }, []);

  const reloadSessionsFromStorage = useCallback(() => {
    stopAlarm();
    setSessionsByDay(loadSessionsByDay());
    setActiveMonitorDay(loadActiveMonitorDay());
    setFallbackAlert(null);
  }, [stopAlarm]);

  const remainingRestSeconds = (() => {
    if (!activeSession) return 0;
    const { restTimer } = activeSession;
    if (restTimer.status === 'running' && restTimer.endTimeMs !== null) {
      return Math.max(0, Math.ceil((restTimer.endTimeMs - nowMs) / 1000));
    }
    if (restTimer.status === 'paused') {
      return Math.max(0, Math.ceil(restTimer.remainingMs / 1000));
    }
    return 0;
  })();

  return {
    sessionsByDay,
    activeMonitorDay,
    activeSession,
    remainingRestSeconds,
    audioActivated,
    isAlarmRinging,
    fallbackAlert,
    dismissFallbackAlert: () => setFallbackAlert(null),
    stopAlarm,
    requestAudioActivation,
    startOrResumeDayWorkout,
    completeCurrentSet,
    pauseRestTimer,
    resumeRestTimer,
    addRestSeconds,
    skipRest: (plan: DayWorkoutPlan) => advanceToNextSet(plan, true),
    confirmReadyForNextSet: (plan: DayWorkoutPlan) => advanceToNextSet(plan, false),
    selectExerciseIndex,
    minimizeMonitor,
    finishWorkoutEarly: (plan: DayWorkoutPlan) => {
      const cur = sessionsByDay[plan.day];
      return cur ? finishDayWorkout(plan, cur) : null;
    },
    resetAllSessions,
    setSessionsByDay,
    reloadSessionsFromStorage,
  };
}
