import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronLeft,
  Flag,
  Pause,
  Play,
  Plus,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ExerciseIcon } from '../components/ExerciseIcon';
import { ActiveWorkoutSession, WorkoutRoutine } from '../types/workout';
import {
  formatDurationClock,
  formatExerciseTarget,
  getCompletedSetsForExercise,
} from '../utils/stats';

interface WorkoutMonitorViewProps {
  routine: WorkoutRoutine;
  session: ActiveWorkoutSession;
  remainingRestSeconds: number;
  soundEnabled: boolean;
  audioActivated: boolean;
  isAlarmRinging: boolean;
  fallbackAlert: string | null;
  onActivateAudio: () => void;
  onStopAlarm: () => void;
  onDismissFallbackAlert: () => void;
  onMinimize: () => void;
  onCompleteSet: () => void;
  onPauseRest: () => void;
  onResumeRest: () => void;
  onAddRestSeconds: (seconds: number) => void;
  onSkipRest: () => void;
  onConfirmReady: () => void;
  onSelectExercise: (index: number) => void;
  onFinishEarly: () => void;
}

export const WorkoutMonitorView: React.FC<WorkoutMonitorViewProps> = ({
  routine,
  session,
  remainingRestSeconds,
  soundEnabled,
  audioActivated,
  isAlarmRinging,
  fallbackAlert,
  onActivateAudio,
  onStopAlarm,
  onDismissFallbackAlert,
  onMinimize,
  onCompleteSet,
  onPauseRest,
  onResumeRest,
  onAddRestSeconds,
  onSkipRest,
  onConfirmReady,
  onSelectExercise,
  onFinishEarly,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000))
  );

  useEffect(() => {
    const updateElapsed = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000)));
    };
    updateElapsed();
    const id = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(id);
  }, [session.startedAt]);

  const currentExercise = routine.exercises[session.currentExerciseIndex] ?? routine.exercises[0];
  if (!currentExercise) {
    return (
      <div className="app-shell" style={{ padding: 24, justifyContent: 'center', gap: 16 }}>
        <p style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          No exercises found for this workout.
        </p>
        <button type="button" className="btn-primary" onClick={onMinimize}>
          Back to Dashboard
        </button>
      </div>
    );
  }
  const completedForCurrent = getCompletedSetsForExercise(session, currentExercise.id);
  const currentSetNumber = Math.min(currentExercise.sets, completedForCurrent + 1);
  const isExerciseDone = completedForCurrent >= currentExercise.sets;

  const { restTimer } = session;
  const isResting = restTimer.status === 'running' || restTimer.status === 'paused';
  const isReady = restTimer.status === 'ready';

  const nextExercise =
    routine.exercises.find((e) => e.id === restTimer.nextExerciseId) ?? currentExercise;

  // SVG Ring geometry
  const ringSize = 216;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progressRatio =
    restTimer.totalSeconds > 0
      ? Math.max(0, Math.min(1, remainingRestSeconds / restTimer.totalSeconds))
      : 0;
  const strokeDashoffset = circumference * (1 - progressRatio);

  return (
    <div
      className="app-shell"
      style={{
        padding: '16px 18px calc(24px + env(safe-area-inset-bottom))',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      {/* Top Bar */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <button
            type="button"
            className="btn-ghost"
            onClick={onMinimize}
            aria-label="Back to dashboard"
            style={{ padding: '0 8px 0 2px' }}
          >
            <ChevronLeft size={20} />
            <span>Back</span>
          </button>

          <div
            className="tabular-nums"
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--text-secondary)',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              padding: '6px 12px',
              borderRadius: 999,
            }}
          >
            {formatDurationClock(elapsedSeconds)}
          </div>

          <button
            type="button"
            className="btn-ghost"
            onClick={onFinishEarly}
            style={{ color: 'var(--text-secondary)', fontSize: 13 }}
          >
            <Flag size={14} />
            <span>Finish</span>
          </button>
        </div>

        {/* Exercise Stepper Pills */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${routine.exercises.length}, 1fr)`,
            gap: 6,
          }}
          aria-label="Workout exercises progress"
        >
          {routine.exercises.map((ex, idx) => {
            const done = getCompletedSetsForExercise(session, ex.id) >= ex.sets;
            const active = idx === session.currentExerciseIndex;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectExercise(idx)}
                title={ex.name}
                aria-label={`Select ${ex.name}`}
                style={{
                  height: 8,
                  borderRadius: 999,
                  background: done
                    ? 'var(--accent)'
                    : active
                      ? '#fafafa'
                      : 'rgba(255,255,255,0.12)',
                  transition: 'background-color 0.2s ease',
                }}
              />
            );
          })}
        </div>

        {/* Audio activation prompt & fallback alert banner */}
        {soundEnabled && !audioActivated && (
          <button
            type="button"
            onClick={onActivateAudio}
            style={{
              marginTop: 10,
              width: '100%',
              padding: '8px 12px',
              borderRadius: 12,
              background: 'var(--bg-card)',
              border: '1px solid var(--border-strong)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-secondary)',
            }}
          >
            <Volume2 size={14} color="#22c55e" />
            Tap to enable rest timer audio alerts
          </button>
        )}

        {fallbackAlert && (
          <div
            role="status"
            onClick={onDismissFallbackAlert}
            style={{
              marginTop: 10,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--amber-soft)',
              border: '1px solid var(--amber)',
              color: '#fde68a',
              fontSize: 13,
              fontWeight: 700,
              textAlign: 'center',
              cursor: 'pointer',
            }}
          >
            {fallbackAlert}
          </div>
        )}
      </div>

      {/* Main Stage */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          gap: 20,
        }}
      >
        {isResting ? (
          /* REST TIMER VIEW */
          <div
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 22,
            }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                color: restTimer.status === 'paused' ? 'var(--amber)' : 'var(--accent)',
              }}
            >
              {restTimer.status === 'paused' ? 'Rest Paused' : 'Rest Timer'}
            </div>

            <div style={{ position: 'relative', width: ringSize, height: ringSize }}>
              <svg width={ringSize} height={ringSize} style={{ transform: 'rotate(-90deg)' }}>
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke={
                    restTimer.status === 'paused' || remainingRestSeconds <= 10
                      ? '#f59e0b'
                      : '#22c55e'
                  }
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  style={{ transition: 'stroke-dashoffset 0.2s linear' }}
                />
              </svg>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span
                  className="tabular-nums"
                  style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.03em' }}
                >
                  {formatDurationClock(remainingRestSeconds)}
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  {restTimer.totalSeconds}s rest
                </span>
              </div>
            </div>

            <div className="card" style={{ width: '100%', padding: '14px 16px' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Up Next</div>
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                {nextExercise.name} — Set {restTimer.nextSetNumber} / {nextExercise.sets}
              </div>
            </div>

            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={restTimer.status === 'paused' ? onResumeRest : onPauseRest}
              >
                {restTimer.status === 'paused' ? (
                  <>
                    <Play size={18} />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause size={18} />
                    Pause
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => onAddRestSeconds(15)}
              >
                <Plus size={18} />
                15 Seconds
              </button>
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={onSkipRest}
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', boxShadow: 'none', border: '1px solid var(--border-strong)' }}
            >
              <SkipForward size={18} />
              Skip Rest
            </button>
          </div>
        ) : isReady ? (
          /* REST COMPLETE / READY CONFIRMATION VIEW */
          <div
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 22,
            }}
          >
            <div
              className="pulse-ready"
              style={{
                width: 84,
                height: 84,
                borderRadius: 28,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent)',
              }}
            >
              <BellRing size={38} />
            </div>

            <div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--accent)',
                }}
              >
                Rest Complete
              </div>
              <h2 style={{ margin: '8px 0 6px', fontSize: 28, fontWeight: 800 }}>
                Start Next Set
              </h2>
              <p style={{ margin: 0, fontSize: 16, color: 'var(--text-secondary)' }}>
                {nextExercise.name} — Set {restTimer.nextSetNumber} of {nextExercise.sets}
              </p>
            </div>

            <button type="button" className="btn-primary" onClick={onConfirmReady}>
              <Play size={18} fill="currentColor" />
              START SET {restTimer.nextSetNumber}
            </button>

            {isAlarmRinging && (
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%' }}
                onClick={onStopAlarm}
              >
                <VolumeX size={18} />
                Stop Alarm
              </button>
            )}
          </div>
        ) : (
          /* ACTIVE EXERCISE SET VIEW */
          <div
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 22,
            }}
          >
            <div
              style={{
                width: 76,
                height: 76,
                borderRadius: 24,
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ExerciseIcon icon={currentExercise.icon} size={38} completed={isExerciseDone} />
            </div>

            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--text-muted)',
                  marginBottom: 6,
                }}
              >
                Exercise {session.currentExerciseIndex + 1} of {routine.exercises.length}
              </div>
              <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>
                {currentExercise.name}
              </h1>
            </div>

            <div
              className="card-elevated"
              style={{
                width: '100%',
                padding: '24px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div
                className="tabular-nums"
                style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}
              >
                {isExerciseDone
                  ? 'All Sets Completed'
                  : `Set ${currentSetNumber} / ${currentExercise.sets}`}
              </div>

              <div
                className="tabular-nums"
                style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}
              >
                Target: {formatExerciseTarget(currentExercise)}
              </div>

              {/* Set indicators */}
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 4 }}>
                {Array.from({ length: currentExercise.sets }).map((_, idx) => {
                  const done = idx < completedForCurrent;
                  const current = idx === completedForCurrent && !isExerciseDone;
                  return (
                    <div
                      key={idx}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: done
                          ? 'var(--accent)'
                          : current
                            ? 'var(--bg-hover)'
                            : 'var(--bg-card)',
                        border: `1px solid ${
                          done
                            ? 'var(--accent)'
                            : current
                              ? 'var(--border-strong)'
                              : 'var(--border-subtle)'
                        }`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 13,
                        fontWeight: 700,
                        color: done ? '#041208' : 'var(--text-secondary)',
                      }}
                    >
                      {done ? <Check size={16} strokeWidth={3} /> : idx + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={onCompleteSet}
              disabled={isExerciseDone}
              style={{ minHeight: 62, fontSize: 17 }}
            >
              <Check size={20} strokeWidth={2.5} />
              COMPLETE SET
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

