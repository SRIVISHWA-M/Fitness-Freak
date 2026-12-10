import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AddExerciseModal } from './components/AddExerciseModal';
import { BottomNav } from './components/BottomNav';
import { EditExerciseModal } from './components/EditExerciseModal';
import { OnboardingTutorialModal } from './components/OnboardingTutorialModal';
import { DEFAULT_PREFERENCES, DEFAULT_WEEKLY_PLAN } from './data/defaultWorkouts';
import { useAuth } from './hooks/useAuth';
import { useWorkoutSession } from './hooks/useWorkoutSession';
import { isSupabaseConfigured, supabaseConfigError } from './lib/supabase';
import {
  enqueuePendingMutation,
  getPendingMutations,
  saveOfflineSnapshot,
  syncPendingMutations,
} from './services/offlineSync';
import {
  fetchOnboardingStatus,
  saveOnboardingStatus,
} from './services/onboardingService';
import {
  fetchChallenges,
  fetchFriendships,
  fetchMyPublicProfile,
  FriendshipsBundle,
} from './services/socialService';
import { ChallengeRecord } from './types/social';
import { createOfflineSyncProcessor } from './services/offlineSyncProcessor';
import {
  fetchInProgressSessions,
  mapFullSessionToActiveSession,
} from './services/workoutSessionApi';
import {
  deletePlanExercise,
  fetchActiveWeeklyPlan,
  fetchUserPreferences,
  fetchWorkoutHistoryEntries,
  mapDbPlanToWeeklyPlan,
  mapDbPreferencesToUserPreferences,
  mapUserPreferencesToDbUpdate,
  updateUserPreferencesDb,
  updateWorkoutDay,
  upsertPlanExercise,
} from './services/workoutDbService';
import {
  DayOfWeek,
  DayWorkoutPlan,
  Exercise,
  NavTab,
  SessionsByDay,
  UserPreferences,
  WorkoutHistoryEntry,
} from './types/workout';
import { calculateWorkoutStreak, getTodayDayOfWeek } from './utils/stats';
import {
  loadHistory,
  loadPreferences,
  loadSelectedDay,
  loadWeeklyPlan,
  resetAllData,
  saveHistory,
  savePreferences,
  saveSelectedDay,
  saveWeeklyPlan,
  setStorageScope,
} from './utils/storage';
import { AuthView } from './views/AuthView';
import { HomeView } from './views/HomeView';
import { ProfileView } from './views/ProfileView';
import { ProgressView } from './views/ProgressView';
import { SocialView } from './views/SocialView';
import { WorkoutMonitorView } from './views/WorkoutMonitorView';
import { WorkoutsView } from './views/WorkoutsView';
import { WorkoutSummaryView } from './views/WorkoutSummaryView';

export const App: React.FC = () => {
  const {
    session: authSession,
    loading: authLoading,
    isPasswordRecovery,
    clearPasswordRecovery,
    signOut: authSignOut,
  } = useAuth();
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  const [weeklyPlan, setWeeklyPlan] = useState<DayWorkoutPlan[]>(() => loadWeeklyPlan());
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(() =>
    loadSelectedDay(getTodayDayOfWeek())
  );
  const [history, setHistory] = useState<WorkoutHistoryEntry[]>(() => loadHistory());
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [initialFriendQuery] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('addFriend')?.trim().toUpperCase() ?? '';
  });
  const [activeTab, setActiveTab] = useState<NavTab>(() => (initialFriendQuery ? 'social' : 'home'));
  const [editingTarget, setEditingTarget] = useState<{
    day: DayOfWeek;
    exercise: Exercise;
  } | null>(null);
  const [addingForDay, setAddingForDay] = useState<DayOfWeek | null>(null);
  const [summaryEntry, setSummaryEntry] = useState<WorkoutHistoryEntry | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [isReplayingTutorial, setIsReplayingTutorial] = useState<boolean>(false);
  const [myFriendId, setMyFriendId] = useState<string | null>(null);
  const [friendships, setFriendships] = useState<FriendshipsBundle>({
    accepted: [],
    incoming: [],
    outgoing: [],
  });
  const [challenges, setChallenges] = useState<ChallengeRecord[]>([]);
  const prefsSyncTimerRef = useRef<number | null>(null);
  const pendingPrefsRef = useRef<{ userId: string; prefs: UserPreferences } | null>(null);

  const handleWorkoutCompleted = useCallback((entry: WorkoutHistoryEntry) => {
    setHistory((prev) => {
      const next = [entry, ...prev];
      saveHistory(next);
      return next;
    });
    setSummaryEntry(entry);
  }, []);

  const refreshPendingCount = useCallback(async () => {
    const pending = await getPendingMutations(authSession?.user?.id);
    setPendingSyncCount(pending.length);
  }, [authSession?.user?.id]);

  const {
    sessionsByDay,
    activeMonitorDay,
    activeSession,
    remainingRestSeconds,
    audioActivated,
    isAlarmRinging,
    fallbackAlert,
    dismissFallbackAlert,
    stopAlarm,
    requestAudioActivation,
    startOrResumeDayWorkout,
    completeCurrentSet,
    pauseRestTimer,
    resumeRestTimer,
    addRestSeconds,
    skipRest,
    confirmReadyForNextSet,
    selectExerciseIndex,
    minimizeMonitor,
    finishWorkoutEarly,
    resetAllSessions,
    setSessionsByDay,
    reloadSessionsFromStorage,
  } = useWorkoutSession({
    preferences,
    userId: authSession?.user?.id ?? null,
    onPendingSyncChange: () => {
      void refreshPendingCount();
    },
    onWorkoutCompleted: handleWorkoutCompleted,
  });

  useEffect(() => {
    saveWeeklyPlan(weeklyPlan);
  }, [weeklyPlan]);

  useEffect(() => {
    saveSelectedDay(selectedDay);
  }, [selectedDay]);

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  // Scope localStorage & reload user-specific cache whenever authSession user changes
  const currentUserId = authSession?.user?.id ?? null;

  const hydrateFromSupabase = useCallback(async () => {
    if (!currentUserId) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const [
        planRes,
        prefsRow,
        historyRes,
        activeDbSessions,
        onboardingStatus,
        myProf,
        friendsBundle,
        challengesList,
      ] = await Promise.all([
        fetchActiveWeeklyPlan(),
        fetchUserPreferences(),
        fetchWorkoutHistoryEntries(1, 50),
        fetchInProgressSessions(),
        fetchOnboardingStatus(currentUserId),
        fetchMyPublicProfile(currentUserId).catch(() => null),
        fetchFriendships(currentUserId).catch(() => ({
          accepted: [],
          incoming: [],
          outgoing: [],
        })),
        fetchChallenges(currentUserId).catch(() => []),
      ]);

      setMyFriendId(myProf?.friendId ?? null);
      setFriendships(friendsBundle);
      setChallenges(challengesList);

      if (!onboardingStatus.completed && !onboardingStatus.skipped) {
        setIsReplayingTutorial(false);
        setShowOnboarding(true);
      }

      let hydratedPlan: DayWorkoutPlan[] | null = null;
      if (planRes.days.length > 0) {
        hydratedPlan = mapDbPlanToWeeklyPlan(planRes.days);
        setWeeklyPlan(hydratedPlan);
      }
      if (prefsRow) {
        setPreferences(mapDbPreferencesToUserPreferences(prefsRow));
      }
      setHistory(historyRes.entries);

      if (hydratedPlan && activeDbSessions.length > 0) {
        setSessionsByDay((prev) => {
          const next: SessionsByDay = { ...prev };
          for (const full of activeDbSessions) {
            const mapped = mapFullSessionToActiveSession(full, hydratedPlan!);
            if (mapped && !next[mapped.day]) {
              next[mapped.day] = mapped;
            }
          }
          return next;
        });
      }
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Failed to sync workout data from server.'
      );
    } finally {
      setDataLoading(false);
    }
  }, [currentUserId, setSessionsByDay]);

  const refreshSocial = useCallback(async () => {
    if (!currentUserId) return;
    const [friendsBundle, challengesList] = await Promise.all([
      fetchFriendships(currentUserId).catch(() => ({
        accepted: [],
        incoming: [],
        outgoing: [],
      })),
      fetchChallenges(currentUserId).catch(() => []),
    ]);
    setFriendships(friendsBundle);
    setChallenges(challengesList);
  }, [currentUserId]);

  useEffect(() => {
    setStorageScope(currentUserId);
    setWeeklyPlan(loadWeeklyPlan());
    setSelectedDay(loadSelectedDay(getTodayDayOfWeek()));
    setHistory(loadHistory());
    setPreferences(loadPreferences());
    reloadSessionsFromStorage();
    setSummaryEntry(null);
    setDataError(null);
    setShowOnboarding(false);
    setIsReplayingTutorial(false);
    setMyFriendId(null);
    setFriendships({ accepted: [], incoming: [], outgoing: [] });
    setChallenges([]);

    if (currentUserId && (typeof navigator === 'undefined' || navigator.onLine)) {
      void hydrateFromSupabase();
    }
  }, [currentUserId, reloadSessionsFromStorage, hydrateFromSupabase]);

  // Offline IndexedDB snapshot & automatic sync on reconnect
  useEffect(() => {
    saveOfflineSnapshot(
      currentUserId ? `weekly_plan_${currentUserId}` : 'weekly_plan',
      weeklyPlan
    ).catch(() => {});
  }, [weeklyPlan, currentUserId]);

  const weeklyPlanRef = useRef(weeklyPlan);
  weeklyPlanRef.current = weeklyPlan;

  useEffect(() => {
    const runSync = async () => {
      const userId = authSession?.user?.id;
      const pending = await getPendingMutations(userId);
      setPendingSyncCount(pending.length);
      if (!authSession || !navigator.onLine || pending.length === 0) return;

      const processor = createOfflineSyncProcessor({
        onOfflineSessionResolved: (localSessionId, fullSession) => {
          setSessionsByDay((prev) => {
            const next = { ...prev };
            for (const dayKey of Object.keys(next) as DayOfWeek[]) {
              const cur = next[dayKey];
              if (cur && cur.id === localSessionId && !cur.dbSessionId) {
                const dayPlan = weeklyPlanRef.current.find((d) => d.day === dayKey);
                const setLogIds: Record<string, string> = {};
                fullSession.exercises.forEach((se, idx) => {
                  const exId = dayPlan?.exercises[idx]?.id ?? se.id;
                  se.set_logs.forEach((log) => {
                    setLogIds[`${exId}:${log.set_number}`] = log.id;
                  });
                });
                next[dayKey] = {
                  ...cur,
                  dbSessionId: fullSession.session.id,
                  setLogIds,
                };
              }
            }
            return next;
          });
        },
      });

      const result = await syncPendingMutations(processor, userId);
      setPendingSyncCount(result.remainingCount);
    };

    void runSync();
    window.addEventListener('online', runSync);
    return () => window.removeEventListener('online', runSync);
  }, [authSession, setSessionsByDay]);

  const handleStartDayWorkout = (plan: DayWorkoutPlan) => {
    setSummaryEntry(null);
    setSelectedDay(plan.day);
    startOrResumeDayWorkout(plan);
  };

  const syncMutationOrQueue = async (
    op: () => Promise<unknown>,
    type: 'upsert_exercise' | 'delete_exercise' | 'update_day' | 'update_preferences',
    idempotencyKey: string,
    payload: Record<string, unknown>
  ) => {
    const userId = authSession?.user?.id;
    if (!userId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await enqueuePendingMutation(type, idempotencyKey, payload, userId);
      await refreshPendingCount();
      return;
    }
    try {
      await op();
    } catch {
      await enqueuePendingMutation(type, idempotencyKey, payload, userId);
      await refreshPendingCount();
    }
  };

  const handleSaveExerciseEdit = (updated: Exercise) => {
    if (!editingTarget) return;
    const targetDayPlan = weeklyPlan.find((d) => d.day === editingTarget.day);
    const position =
      targetDayPlan?.exercises.findIndex((ex) => ex.id === updated.id) ?? 0;

    setWeeklyPlan((prev) =>
      prev.map((dayPlan) =>
        dayPlan.day === editingTarget.day
          ? {
              ...dayPlan,
              exercises: dayPlan.exercises.map((ex) =>
                ex.id === updated.id ? updated : ex
              ),
            }
          : dayPlan
      )
    );
    setEditingTarget(null);

    if (authSession?.user?.id && targetDayPlan?.dbId) {
      const dbPayload = {
        id: updated.id,
        workout_day_id: targetDayPlan.dbId,
        user_id: authSession.user.id,
        exercise_name: updated.name,
        category: updated.category,
        icon: updated.icon,
        per_side: Boolean(updated.perSide),
        sets: updated.sets,
        target_reps: updated.targetType === 'reps' ? updated.targetValue : null,
        target_duration_seconds:
          updated.targetType === 'duration' ? updated.targetValue : null,
        rest_seconds: updated.restSeconds,
        position: Math.max(0, position),
      };
      void syncMutationOrQueue(
        () => upsertPlanExercise(dbPayload),
        'upsert_exercise',
        `upsert-ex-${updated.id}-${Date.now()}`,
        dbPayload
      );
    }
  };

  const handleDeleteExercise = (exerciseId: string) => {
    if (!editingTarget) return;
    setWeeklyPlan((prev) =>
      prev.map((dayPlan) =>
        dayPlan.day === editingTarget.day
          ? {
              ...dayPlan,
              exercises: dayPlan.exercises.filter((ex) => ex.id !== exerciseId),
            }
          : dayPlan
      )
    );
    setEditingTarget(null);

    if (authSession?.user?.id) {
      void syncMutationOrQueue(
        () => deletePlanExercise(exerciseId),
        'delete_exercise',
        `delete-ex-${exerciseId}`,
        { exerciseId }
      );
    }
  };

  const handleAddExercise = (exercise: Exercise) => {
    if (!addingForDay) return;
    const targetDayPlan = weeklyPlan.find((d) => d.day === addingForDay);
    const position = targetDayPlan?.exercises.length ?? 0;

    setWeeklyPlan((prev) =>
      prev.map((dayPlan) =>
        dayPlan.day === addingForDay
          ? {
              ...dayPlan,
              isRestDay: false,
              exercises: [...dayPlan.exercises, exercise],
            }
          : dayPlan
      )
    );
    setAddingForDay(null);

    if (authSession?.user?.id && targetDayPlan?.dbId) {
      const dbPayload = {
        id: exercise.id,
        workout_day_id: targetDayPlan.dbId,
        user_id: authSession.user.id,
        exercise_name: exercise.name,
        category: exercise.category,
        icon: exercise.icon,
        per_side: Boolean(exercise.perSide),
        sets: exercise.sets,
        target_reps: exercise.targetType === 'reps' ? exercise.targetValue : null,
        target_duration_seconds:
          exercise.targetType === 'duration' ? exercise.targetValue : null,
        rest_seconds: exercise.restSeconds,
        position,
      };
      void syncMutationOrQueue(
        () => upsertPlanExercise(dbPayload),
        'upsert_exercise',
        `upsert-ex-${exercise.id}`,
        dbPayload
      );
    }
  };

  const handleUpdateDayMeta = (day: DayOfWeek, category: string, isRestDay: boolean) => {
    const targetDayPlan = weeklyPlan.find((d) => d.day === day);
    const nextTitle = targetDayPlan ? `${targetDayPlan.dayLabel} – ${category}` : category;

    setWeeklyPlan((prev) =>
      prev.map((dayPlan) =>
        dayPlan.day === day
          ? {
              ...dayPlan,
              category,
              title: `${dayPlan.dayLabel} – ${category}`,
              isRestDay,
            }
          : dayPlan
      )
    );

    if (authSession?.user?.id && targetDayPlan?.dbId) {
      const updates = {
        workout_type: category,
        title: nextTitle,
        is_rest_day: isRestDay,
      };
      void syncMutationOrQueue(
        () => updateWorkoutDay(targetDayPlan.dbId!, updates),
        'update_day',
        `update-day-${targetDayPlan.dbId}-${Date.now()}`,
        { dayId: targetDayPlan.dbId, updates }
      );
    }
  };

  const flushPendingPreferences = useCallback(async () => {
    if (prefsSyncTimerRef.current !== null) {
      window.clearTimeout(prefsSyncTimerRef.current);
      prefsSyncTimerRef.current = null;
    }
    const pending = pendingPrefsRef.current;
    if (!pending) return;
    pendingPrefsRef.current = null;

    const updates = mapUserPreferencesToDbUpdate(pending.prefs);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await enqueuePendingMutation(
        'update_preferences',
        'update-preferences-latest',
        updates as Record<string, unknown>,
        pending.userId,
        { replaceExisting: true }
      );
      await refreshPendingCount();
      return;
    }
    try {
      await updateUserPreferencesDb(updates);
    } catch {
      await enqueuePendingMutation(
        'update_preferences',
        'update-preferences-latest',
        updates as Record<string, unknown>,
        pending.userId,
        { replaceExisting: true }
      );
      await refreshPendingCount();
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    const handleVisibilityOrUnload = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingPreferences();
      }
    };
    const handleBeforeUnload = () => {
      void flushPendingPreferences();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrUnload);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrUnload);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [flushPendingPreferences]);

  const handleUpdatePreferences = (nextPrefs: UserPreferences) => {
    setPreferences(nextPrefs);
    const userId = authSession?.user?.id;
    if (!userId) return;

    pendingPrefsRef.current = { userId, prefs: nextPrefs };
    if (prefsSyncTimerRef.current !== null) {
      window.clearTimeout(prefsSyncTimerRef.current);
    }
    prefsSyncTimerRef.current = window.setTimeout(() => {
      void flushPendingPreferences();
    }, 400);
  };

  const handleCompleteOnboarding = () => {
    const wasReplay = isReplayingTutorial;
    setShowOnboarding(false);
    setIsReplayingTutorial(false);
    setActiveTab('home');
    if (!wasReplay && authSession?.user?.id) {
      void saveOnboardingStatus(authSession.user.id, {
        completed: true,
        skipped: false,
      }).catch(() => {});
    }
  };

  const handleSkipOnboarding = () => {
    const wasReplay = isReplayingTutorial;
    setShowOnboarding(false);
    setIsReplayingTutorial(false);
    setActiveTab('home');
    if (!wasReplay && authSession?.user?.id) {
      void saveOnboardingStatus(authSession.user.id, {
        completed: false,
        skipped: true,
      }).catch(() => {});
    }
  };

  const handleReplayTutorial = () => {
    setIsReplayingTutorial(true);
    setShowOnboarding(true);
  };

  const handleSignOut = async (): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured) {
      return {
        error:
          supabaseConfigError ??
          'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local to enable authentication.',
      };
    }
    const res = await authSignOut();
    if (res.error) {
      return res;
    }
    setShowOnboarding(false);
    setIsReplayingTutorial(false);
    resetAllData();
    resetAllSessions();
    setStorageScope(null);
    return { error: null };
  };

  const handleResetAll = () => {
    resetAllData();
    resetAllSessions();
    setWeeklyPlan(DEFAULT_WEEKLY_PLAN);
    setSelectedDay(getTodayDayOfWeek());
    setHistory([]);
    setPreferences(DEFAULT_PREFERENCES);
    setSummaryEntry(null);
    setActiveTab('home');
  };

  if (import.meta.env.PROD && !isSupabaseConfigured) {
    return (
      <div
        className="app-shell"
        style={{ justifyContent: 'center', alignItems: 'center', padding: 24, textAlign: 'center', gap: 12 }}
      >
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
          FITNESS<span style={{ color: 'var(--accent)' }}>FREAK</span>
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, color: '#fca5a5' }}>
          Configuration Error
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          {supabaseConfigError ??
            'Supabase environment variables are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'}
        </div>
      </div>
    );
  }

  if (isSupabaseConfigured && (authLoading || dataLoading)) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ fontSize: 15, color: 'var(--text-secondary)' }}>Loading FITNESSFREAK...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && (!authSession || isPasswordRecovery)) {
    return (
      <AuthView
        initialMode={isPasswordRecovery ? 'update-password' : 'login'}
        onPasswordUpdated={clearPasswordRecovery}
      />
    );
  }

  if (summaryEntry) {
    return (
      <WorkoutSummaryView
        entry={summaryEntry}
        onDone={() => {
          setSummaryEntry(null);
          setActiveTab('home');
        }}
      />
    );
  }

  if (activeMonitorDay && activeSession) {
    const monitorPlan =
      weeklyPlan.find((d) => d.day === activeMonitorDay) ?? weeklyPlan[0];
    return (
      <WorkoutMonitorView
        routine={monitorPlan}
        session={activeSession}
        remainingRestSeconds={remainingRestSeconds}
        soundEnabled={preferences.soundEnabled}
        audioActivated={audioActivated}
        isAlarmRinging={isAlarmRinging}
        fallbackAlert={fallbackAlert}
        onActivateAudio={requestAudioActivation}
        onStopAlarm={stopAlarm}
        onDismissFallbackAlert={dismissFallbackAlert}
        onMinimize={minimizeMonitor}
        onCompleteSet={() => completeCurrentSet(monitorPlan)}
        onPauseRest={pauseRestTimer}
        onResumeRest={resumeRestTimer}
        onAddRestSeconds={addRestSeconds}
        onSkipRest={() => skipRest(monitorPlan)}
        onConfirmReady={() => confirmReadyForNextSet(monitorPlan)}
        onSelectExercise={selectExerciseIndex}
        onFinishEarly={() => finishWorkoutEarly(monitorPlan)}
      />
    );
  }

  const streak = calculateWorkoutStreak(history);
  const addingPlan = addingForDay
    ? weeklyPlan.find((d) => d.day === addingForDay)
    : undefined;

  return (
    <div className="app-shell">
      <main className="app-content">
        {dataError && (
          <div
            role="alert"
            style={{
              marginBottom: 14,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--danger-soft)',
              border: '1px solid var(--danger)',
              color: '#fca5a5',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span>{dataError}</span>
            <button
              type="button"
              onClick={() => void hydrateFromSupabase()}
              style={{ fontWeight: 700, textDecoration: 'underline', flexShrink: 0 }}
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            weeklyPlan={weeklyPlan}
            selectedDay={selectedDay}
            sessionsByDay={sessionsByDay}
            history={history}
            onSelectDay={setSelectedDay}
            onStartDayWorkout={handleStartDayWorkout}
            onEditExercise={(day, exercise) => setEditingTarget({ day, exercise })}
            onOpenAddExercise={(day) => setAddingForDay(day)}
          />
        )}

        {activeTab === 'workouts' && (
          <WorkoutsView
            weeklyPlan={weeklyPlan}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onStartDayWorkout={handleStartDayWorkout}
            onEditExercise={(day, exercise) => setEditingTarget({ day, exercise })}
            onOpenAddExercise={(day) => setAddingForDay(day)}
            onUpdateDayMeta={handleUpdateDayMeta}
          />
        )}

        {activeTab === 'social' && (
          <SocialView
            currentUserId={currentUserId}
            myFriendId={myFriendId}
            initialFriendQuery={initialFriendQuery}
            acceptedFriends={friendships.accepted}
            incomingRequests={friendships.incoming}
            outgoingRequests={friendships.outgoing}
            challenges={challenges}
            onRefreshSocial={refreshSocial}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            weeklyPlan={weeklyPlan}
            sessionsByDay={sessionsByDay}
            history={history}
            onGoHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            preferences={preferences}
            totalWorkouts={history.length}
            streak={streak}
            userEmail={authSession?.user?.email ?? null}
            friendId={myFriendId}
            friendsCount={friendships.accepted.length}
            pendingSyncCount={pendingSyncCount}
            onSignOut={handleSignOut}
            onReplayTutorial={handleReplayTutorial}
            onOpenFriends={() => setActiveTab('social')}
            onUpdatePreferences={handleUpdatePreferences}
            onResetAllData={handleResetAll}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />

      {editingTarget && (
        <EditExerciseModal
          exercise={editingTarget.exercise}
          onSave={handleSaveExerciseEdit}
          onDelete={handleDeleteExercise}
          onClose={() => setEditingTarget(null)}
        />
      )}

      {addingPlan && (
        <AddExerciseModal
          dayLabel={addingPlan.dayLabel}
          onAdd={handleAddExercise}
          onClose={() => setAddingForDay(null)}
        />
      )}

      {showOnboarding && (
        <OnboardingTutorialModal
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
          onSelectTab={setActiveTab}
        />
      )}
    </div>
  );
};

export default App;
