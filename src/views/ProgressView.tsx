import React from 'react';
import { Calendar, Check, CheckCircle2, Coffee, Dumbbell, Flame, Repeat, Timer } from 'lucide-react';
import { DayWorkoutPlan, SessionsByDay, WorkoutHistoryEntry } from '../types/workout';
import {
  calculateWorkoutStreak,
  formatHumanDuration,
  getWeeklyPlanOverview,
} from '../utils/stats';

interface ProgressViewProps {
  weeklyPlan: DayWorkoutPlan[];
  sessionsByDay: SessionsByDay;
  history: WorkoutHistoryEntry[];
  onGoHome: () => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  weeklyPlan,
  sessionsByDay,
  history,
  onGoHome,
}) => {
  const streak = calculateWorkoutStreak(history);
  const overview = getWeeklyPlanOverview(weeklyPlan, sessionsByDay, history);

  const totalSets = history.reduce((sum, h) => sum + h.setsCompleted, 0);
  const totalReps = history.reduce((sum, h) => sum + h.totalReps, 0);
  const totalExercises = history.reduce((sum, h) => sum + h.completedExercises, 0);
  const totalDuration = history.reduce((sum, h) => sum + h.totalWorkoutSeconds, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ paddingTop: 4 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
          Progress
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
          Monday-to-Sunday completion &amp; workout history
        </p>
      </header>

      {/* Monday-to-Sunday Progress Overview */}
      <section className="card" data-tour="progress-section">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Monday–Sunday Overview</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {overview.completedCount} completed • {overview.pendingCount} pending •{' '}
              {overview.restCount} rest
            </div>
          </div>
          <span className="tabular-nums" style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent)' }}>
            {overview.weeklyCompletionRate}%
          </span>
        </div>

        <div className="progress-track" style={{ marginBottom: 16 }}>
          <div className="progress-fill" style={{ width: `${overview.weeklyCompletionRate}%` }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {overview.days.map((item) => (
            <div
              key={item.plan.day}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: `1px solid ${
                  item.status === 'completed' ? 'var(--accent-border)' : 'var(--border-subtle)'
                }`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    background:
                      item.status === 'completed'
                        ? 'var(--accent)'
                        : item.status === 'rest'
                          ? 'rgba(255,255,255,0.06)'
                          : 'var(--bg-card)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: item.status === 'completed' ? '#041208' : 'var(--text-muted)',
                  }}
                >
                  {item.status === 'completed' ? (
                    <Check size={14} strokeWidth={3} />
                  ) : item.status === 'rest' ? (
                    <Coffee size={13} />
                  ) : (
                    <span style={{ fontSize: 10, fontWeight: 700 }}>•</span>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{item.plan.dayLabel}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    {item.plan.category}
                  </div>
                </div>
              </div>

              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color:
                    item.status === 'completed'
                      ? 'var(--accent)'
                      : item.status === 'in_progress'
                        ? 'var(--amber)'
                        : item.status === 'rest'
                          ? 'var(--text-muted)'
                          : 'var(--text-secondary)',
                }}
              >
                {item.status === 'completed'
                  ? 'Completed'
                  : item.status === 'in_progress'
                    ? `${item.completionPercentage}%`
                    : item.status === 'rest'
                      ? 'Rest Day'
                      : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Summary Stats Grid */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <StatTile
          icon={<Flame size={16} color="#f59e0b" />}
          label="Workout Streak"
          value={`${streak} ${streak === 1 ? 'day' : 'days'}`}
        />
        <StatTile
          icon={<CheckCircle2 size={16} color="#22c55e" />}
          label="Completed Exercises"
          value={String(totalExercises)}
        />
        <StatTile
          icon={<Dumbbell size={16} color="#60a5fa" />}
          label="Completed Sets"
          value={String(totalSets)}
        />
        <StatTile
          icon={<Repeat size={16} color="#a78bfa" />}
          label="Total Reps"
          value={totalReps.toLocaleString()}
        />
      </section>

      <section
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Timer size={18} color="#22c55e" />
          <span style={{ fontSize: 14, fontWeight: 600 }}>Total Workout Duration</span>
        </div>
        <span className="tabular-nums" style={{ fontSize: 16, fontWeight: 700 }}>
          {formatHumanDuration(totalDuration)}
        </span>
      </section>

      {/* Historical Records (preserved even when weekly plans are edited) */}
      <section>
        <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700 }}>Workout History</h2>

        {history.length === 0 ? (
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '32px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                background: 'var(--bg-elevated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
              }}
            >
              <Calendar size={22} />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>No workouts completed yet</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                Complete any day&apos;s workout to record it in your history.
              </div>
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 4, minHeight: 46, maxWidth: 220, fontSize: 14 }}
              onClick={onGoHome}
            >
              View Weekly Schedule
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {history.map((entry) => {
              const dateStr = new Date(entry.completedAt).toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              });
              return (
                <div key={entry.id} className="card" style={{ padding: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                    }}
                  >
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{entry.routineTitle}</span>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--accent)',
                        background: 'var(--accent-soft)',
                        padding: '3px 8px',
                        borderRadius: 999,
                      }}
                    >
                      {entry.completionPercentage}%
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
                    {dateStr}
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 12,
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span>{entry.setsCompleted} sets</span>
                    <span>•</span>
                    <span>{entry.totalReps} reps</span>
                    <span>•</span>
                    <span>{formatHumanDuration(entry.totalWorkoutSeconds)}</span>
                    <span>•</span>
                    <span>{formatHumanDuration(entry.totalRestSeconds)} rest</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

interface StatTileProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

const StatTile: React.FC<StatTileProps> = ({ icon, label, value }) => (
  <div className="card" style={{ padding: 14 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</span>
      {icon}
    </div>
    <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800 }}>
      {value}
    </div>
  </div>
);
