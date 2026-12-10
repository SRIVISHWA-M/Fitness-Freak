import React from 'react';
import { Check, Coffee, Dumbbell, Flame, Play, Plus, RotateCcw } from 'lucide-react';
import { ExerciseCard } from '../components/ExerciseCard';
import {
  DayOfWeek,
  DayWorkoutPlan,
  Exercise,
  SessionsByDay,
  WorkoutHistoryEntry,
} from '../types/workout';
import {
  calculateWorkoutStreak,
  getCompletedSetsForExercise,
  getTotalSetsInRoutine,
  getWeeklyPlanOverview,
} from '../utils/stats';

interface HomeViewProps {
  weeklyPlan: DayWorkoutPlan[];
  selectedDay: DayOfWeek;
  sessionsByDay: SessionsByDay;
  history: WorkoutHistoryEntry[];
  onSelectDay: (day: DayOfWeek) => void;
  onStartDayWorkout: (plan: DayWorkoutPlan) => void;
  onEditExercise: (day: DayOfWeek, exercise: Exercise) => void;
  onOpenAddExercise: (day: DayOfWeek) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  weeklyPlan,
  selectedDay,
  sessionsByDay,
  history,
  onSelectDay,
  onStartDayWorkout,
  onEditExercise,
  onOpenAddExercise,
}) => {
  const overview = getWeeklyPlanOverview(weeklyPlan, sessionsByDay, history);
  const selectedItem =
    overview.days.find((d) => d.plan.day === selectedDay) ?? overview.days[0];
  const selectedPlan = selectedItem.plan;
  const selectedSession = sessionsByDay[selectedPlan.day];
  const streak = calculateWorkoutStreak(history);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Bar */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 4,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
            FITNESS<span style={{ color: 'var(--accent)' }}>FREAK</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            Weekly Workout Schedule
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 12px',
            borderRadius: 999,
            background: streak > 0 ? 'var(--amber-soft)' : 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            fontSize: 13,
            fontWeight: 700,
            color: streak > 0 ? 'var(--amber)' : 'var(--text-secondary)',
          }}
        >
          <Flame size={15} />
          <span className="tabular-nums">{streak}d streak</span>
        </div>
      </header>

      {/* Monday–Sunday Weekly Progress Overview */}
      <section
        className="card-elevated"
        aria-label="Weekly Progress Overview"
        data-tour="dashboard-overview"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 700 }}>Weekly Progress (Mon–Sun)</span>
          <span className="tabular-nums" style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent)' }}>
            {overview.weeklyCompletionRate}%
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 14 }}>
          {overview.days.map((item) => {
            const isSelected = item.plan.day === selectedDay;
            return (
              <button
                key={item.plan.day}
                type="button"
                onClick={() => onSelectDay(item.plan.day)}
                aria-label={`Overview ${item.plan.dayLabel}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 2px',
                  borderRadius: 12,
                  background: isSelected ? 'rgba(255,255,255,0.08)' : 'transparent',
                  border: isSelected ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 9,
                    background:
                      item.status === 'completed'
                        ? 'var(--accent)'
                        : item.status === 'in_progress'
                          ? 'var(--amber-soft)'
                          : item.status === 'rest'
                            ? 'rgba(255,255,255,0.05)'
                            : 'var(--bg-elevated)',
                    border:
                      item.status === 'in_progress'
                        ? '1px solid var(--amber)'
                        : item.isToday && item.status !== 'completed'
                          ? '1px solid var(--border-strong)'
                          : '1px solid transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color:
                      item.status === 'completed'
                        ? '#041208'
                        : item.status === 'in_progress'
                          ? 'var(--amber)'
                          : 'var(--text-muted)',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {item.status === 'completed' ? (
                    <Check size={15} strokeWidth={3} />
                  ) : item.status === 'rest' ? (
                    <Coffee size={13} />
                  ) : (
                    item.plan.shortLabel[0]
                  )}
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: item.isToday || isSelected ? 700 : 500,
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {item.plan.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
            color: 'var(--text-secondary)',
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 10,
          }}
        >
          <span>
            <strong style={{ color: 'var(--accent)' }}>{overview.completedCount}</strong> Completed
          </span>
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{overview.pendingCount}</strong> Pending
          </span>
          <span>
            <strong style={{ color: 'var(--text-muted)' }}>{overview.restCount}</strong> Rest
          </span>
        </div>
      </section>

      {/* 7 Selectable Day Cards */}
      <section aria-label="Weekly Day Cards" data-tour="weekly-plan">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 10,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>7-Day Schedule</h2>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Select a day</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {overview.days.map((item) => {
            const { plan, status, completionPercentage, isToday } = item;
            const isSelected = plan.day === selectedDay;
            const hasActiveSession =
              sessionsByDay[plan.day] !== null &&
              (sessionsByDay[plan.day]?.completedSets.length ?? 0) > 0;

            const statusBadge =
              status === 'completed'
                ? { text: 'Completed', bg: 'var(--accent-soft)', color: 'var(--accent)' }
                : status === 'in_progress'
                  ? {
                      text: `In Progress • ${completionPercentage}%`,
                      bg: 'var(--amber-soft)',
                      color: 'var(--amber)',
                    }
                  : status === 'rest'
                    ? { text: 'Rest Day', bg: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)' }
                    : { text: 'Pending', bg: 'var(--bg-elevated)', color: 'var(--text-secondary)' };

            return (
              <div
                key={plan.day}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${plan.dayLabel} – ${plan.category}`}
                onClick={() => onSelectDay(plan.day)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDay(plan.day);
                  }
                }}
                className={`card ${status === 'completed' ? 'card-completed' : ''}`}
                style={{
                  padding: '14px 16px',
                  cursor: 'pointer',
                  borderColor: isSelected ? 'var(--accent)' : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{plan.dayLabel}</span>
                    {isToday && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: 'rgba(255,255,255,0.1)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        Today
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: statusBadge.bg,
                        color: statusBadge.color,
                      }}
                    >
                      {statusBadge.text}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      marginTop: 4,
                    }}
                  >
                    {plan.category}
                  </div>

                  <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {plan.exercises.length === 0
                      ? '0 Exercises • Recovery'
                      : `${plan.exercises.length} Exercises • ${getTotalSetsInRoutine(plan)} Sets`}
                  </div>
                </div>

                {plan.exercises.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartDayWorkout(plan);
                    }}
                    aria-label={`Start ${plan.dayLabel} workout`}
                    style={{
                      minHeight: 40,
                      padding: '0 14px',
                      borderRadius: 12,
                      background: hasActiveSession ? 'var(--amber)' : 'var(--accent)',
                      color: '#041208',
                      fontSize: 13,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      flexShrink: 0,
                    }}
                  >
                    {hasActiveSession ? (
                      <>
                        <RotateCcw size={14} />
                        Resume
                      </>
                    ) : (
                      <>
                        <Play size={14} fill="currentColor" />
                        Start Workout
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Day Exercises Panel */}
      <section aria-label={`${selectedPlan.dayLabel} Exercises`} data-tour="exercise-library">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
            gap: 10,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{selectedPlan.title}</h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {selectedPlan.exercises.length} Exercises •{' '}
              {getTotalSetsInRoutine(selectedPlan)} Sets
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary"
            data-tour="create-workout"
            style={{ minHeight: 38, padding: '0 12px', fontSize: 13 }}
            onClick={() => onOpenAddExercise(selectedPlan.day)}
          >
            <Plus size={15} />
            Add Exercise
          </button>
        </div>

        {selectedPlan.exercises.length === 0 ? (
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '28px 18px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            {selectedPlan.isRestDay ? (
              <Coffee size={28} color="#71717a" />
            ) : (
              <Dumbbell size={28} color="#22c55e" />
            )}
            <div style={{ fontSize: 16, fontWeight: 700 }}>No Exercises Yet</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 280 }}>
              Start building your exercise library by adding your first exercise.
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 6, maxWidth: 220, minHeight: 44, fontSize: 14 }}
              onClick={() => onOpenAddExercise(selectedPlan.day)}
            >
              <Plus size={16} />
              Add Exercise
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selectedPlan.exercises.map((exercise) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                completedSetsCount={getCompletedSetsForExercise(selectedSession, exercise.id)}
                onEdit={(ex) => onEditExercise(selectedPlan.day, ex)}
              />
            ))}

            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 6 }}
              onClick={() => onStartDayWorkout(selectedPlan)}
            >
              <Play size={18} fill="currentColor" />
              {selectedSession && selectedSession.completedSets.length > 0
                ? `RESUME ${selectedPlan.dayLabel.toUpperCase()} WORKOUT`
                : `START ${selectedPlan.dayLabel.toUpperCase()} WORKOUT`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
