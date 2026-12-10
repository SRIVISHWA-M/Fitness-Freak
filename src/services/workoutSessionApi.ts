import { getSupabaseClient } from '../lib/supabase';
import { Database } from '../types/database';
import {
  ActiveWorkoutSession,
  CompletedSetRecord,
  DayWorkoutPlan,
  RestTimerState,
} from '../types/workout';

export type SessionExerciseRow = Database['public']['Tables']['session_exercises']['Row'];
export type SetLogRow = Database['public']['Tables']['set_logs']['Row'];
export type WorkoutSessionRow = Database['public']['Tables']['workout_sessions']['Row'];

export interface FullWorkoutSession {
  session: WorkoutSessionRow;
  exercises: (SessionExerciseRow & { set_logs: SetLogRow[] })[];
}

export async function startOrResumeSessionApi(
  workoutDayId: string,
  clientSessionId?: string
): Promise<FullWorkoutSession> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data: sessionId, error: rpcErr } = await supabase.rpc('start_workout_session', {
    p_workout_day_id: workoutDayId,
    p_client_session_id: clientSessionId ?? null,
  });

  if (rpcErr) throw rpcErr;
  return fetchSessionById(sessionId);
}

export async function fetchSessionById(sessionId: string): Promise<FullWorkoutSession> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data: session, error: sErr } = await supabase
    .from('workout_sessions')
    .select('*')
    .eq('id', sessionId)
    .single();

  if (sErr) throw sErr;

  const { data: exercises, error: eErr } = await supabase
    .from('session_exercises')
    .select('*, set_logs(*)')
    .eq('session_id', sessionId)
    .order('position', { ascending: true });

  if (eErr) throw eErr;

  return {
    session,
    exercises: (exercises ?? []).map((ex) => ({
      ...ex,
      set_logs: [...(ex.set_logs ?? [])].sort((a, b) => a.set_number - b.set_number),
    })),
  };
}

export async function fetchInProgressSessions(): Promise<FullWorkoutSession[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data: sessions, error } = await supabase
    .from('workout_sessions')
    .select('*')
    .eq('status', 'in_progress')
    .order('started_at', { ascending: false });

  if (error) throw error;
  if (!sessions || sessions.length === 0) return [];

  return Promise.all(sessions.map((s) => fetchSessionById(s.id)));
}

export function mapFullSessionToActiveSession(
  full: FullWorkoutSession,
  weeklyPlan: DayWorkoutPlan[]
): ActiveWorkoutSession | null {
  const matchedPlan =
    weeklyPlan.find((p) => p.dbId && p.dbId === full.session.workout_day_id) ??
    weeklyPlan.find((p) =>
      full.session.day_name_snapshot.toLowerCase().startsWith(p.day)
    );
  if (!matchedPlan) return null;

  const setLogIds: Record<string, string> = {};
  const completedSets: CompletedSetRecord[] = [];
  const completedLogs: SetLogRow[] = [];

  full.exercises.forEach((se, idx) => {
    const planEx =
      matchedPlan.exercises[idx] ??
      matchedPlan.exercises.find((e) => e.name === se.exercise_name_snapshot);
    const exId = planEx?.id ?? se.id;

    for (const log of se.set_logs) {
      setLogIds[`${exId}:${log.set_number}`] = log.id;
      if (log.is_completed) {
        completedSets.push({
          exerciseId: exId,
          setNumber: log.set_number,
          repsCompleted: log.actual_reps ?? 0,
          durationSeconds: log.actual_duration_seconds ?? undefined,
          completedAt: log.completed_at
            ? new Date(log.completed_at).getTime()
            : Date.now(),
        });
        completedLogs.push(log);
      }
    }
  });

  const latestRestLog = completedLogs.reduce<SetLogRow | null>((latest, log) => {
    if (!latest) return log;
    if (log.completed_at && (!latest.completed_at || log.completed_at > latest.completed_at)) {
      return log;
    }
    return latest;
  }, null);

  let currentExerciseIndex = 0;
  for (let i = 0; i < matchedPlan.exercises.length; i++) {
    const ex = matchedPlan.exercises[i];
    const done = completedSets.filter((s) => s.exerciseId === ex.id).length;
    if (done < ex.sets) {
      currentExerciseIndex = i;
      break;
    }
  }

  let restTimer: RestTimerState = {
    status: 'idle',
    totalSeconds: 0,
    endTimeMs: null,
    remainingMs: 0,
    startedAtMs: null,
    nextExerciseId: '',
    nextSetNumber: 1,
  };

  if (latestRestLog?.rest_ends_at && latestRestLog.rest_started_at) {
    const endMs = new Date(latestRestLog.rest_ends_at).getTime();
    const startMs = new Date(latestRestLog.rest_started_at).getTime();
    const now = Date.now();
    const totalSec = Math.max(5, Math.round((endMs - startMs) / 1000));
    const nextEx = matchedPlan.exercises[currentExerciseIndex];
    const doneForNext = nextEx
      ? completedSets.filter((s) => s.exerciseId === nextEx.id).length
      : 0;

    if (endMs > now && nextEx) {
      restTimer = {
        status: 'running',
        totalSeconds: totalSec,
        endTimeMs: endMs,
        remainingMs: endMs - now,
        startedAtMs: startMs,
        nextExerciseId: nextEx.id,
        nextSetNumber: doneForNext + 1,
      };
    }
  }

  return {
    id: full.session.id,
    dbSessionId: full.session.id,
    setLogIds,
    day: matchedPlan.day,
    routineId: matchedPlan.id,
    routineTitle: matchedPlan.title,
    category: matchedPlan.category,
    startedAt: new Date(full.session.started_at).getTime(),
    currentExerciseIndex,
    completedSets,
    totalRestSeconds: full.session.total_rest_seconds,
    restTimer,
  };
}

export async function completeSetLogApi(params: {
  setLogId: string;
  actualReps?: number | null;
  actualDurationSeconds?: number | null;
  restStartedAt?: string;
  restEndsAt?: string | null;
}): Promise<SetLogRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase.rpc('complete_set_log', {
    p_set_log_id: params.setLogId,
    p_actual_reps: params.actualReps ?? null,
    p_actual_duration_seconds: params.actualDurationSeconds ?? null,
    p_rest_started_at: params.restStartedAt ?? new Date().toISOString(),
    p_rest_ends_at: params.restEndsAt ?? null,
  });

  if (error) throw error;
  return data;
}

export async function updateSetRestApi(
  setLogId: string,
  restEndsAt: string | null,
  actualRestSeconds: number
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase
    .from('set_logs')
    .update({
      rest_ends_at: restEndsAt,
      actual_rest_seconds: Math.max(0, Math.round(actualRestSeconds)),
    })
    .eq('id', setLogId);

  if (error) throw error;
}

export async function finishWorkoutSessionApi(params: {
  sessionId: string;
  durationSeconds: number;
  totalRestSeconds: number;
  status?: 'completed' | 'abandoned';
}): Promise<WorkoutSessionRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('workout_sessions')
    .update({
      status: params.status ?? 'completed',
      completed_at: new Date().toISOString(),
      duration_seconds: Math.max(0, Math.round(params.durationSeconds)),
      total_rest_seconds: Math.max(0, Math.round(params.totalRestSeconds)),
    })
    .eq('id', params.sessionId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

