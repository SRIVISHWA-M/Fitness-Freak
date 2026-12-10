import React from 'react';
import { CheckCircle2, Clock, Dumbbell, Home, Repeat, Timer } from 'lucide-react';
import { WorkoutHistoryEntry } from '../types/workout';
import { formatHumanDuration } from '../utils/stats';

interface WorkoutSummaryViewProps {
  entry: WorkoutHistoryEntry;
  onDone: () => void;
}

export const WorkoutSummaryView: React.FC<WorkoutSummaryViewProps> = ({ entry, onDone }) => {
  return (
    <div
      className="app-shell"
      style={{
        padding: '32px 18px calc(28px + env(safe-area-inset-bottom))',
        justifyContent: 'space-between',
        gap: 24,
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 24,
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 24,
              background: 'var(--accent-soft)',
              border: '1px solid var(--accent-border)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
              marginBottom: 16,
            }}
          >
            <CheckCircle2 size={36} />
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>
            Congratulations! Workout Completed 🎉
          </h1>
          <p style={{ margin: '8px 0 0', fontSize: 15, color: 'var(--text-secondary)' }}>
            {entry.routineTitle}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <SummaryStat
            icon={<Dumbbell size={16} color="#22c55e" />}
            label="Total Exercises"
            value={`${entry.completedExercises} / ${entry.totalExercises}`}
          />
          <SummaryStat
            icon={<CheckCircle2 size={16} color="#22c55e" />}
            label="Sets Completed"
            value={`${entry.setsCompleted} / ${entry.totalSets}`}
          />
          <SummaryStat
            icon={<Repeat size={16} color="#60a5fa" />}
            label="Total Reps"
            value={String(entry.totalReps)}
          />
          <SummaryStat
            icon={<Timer size={16} color="#a78bfa" />}
            label="Total Workout Time"
            value={formatHumanDuration(entry.totalWorkoutSeconds)}
          />
          <SummaryStat
            icon={<Clock size={16} color="#f59e0b" />}
            label="Total Rest Time"
            value={formatHumanDuration(entry.totalRestSeconds)}
          />
          <SummaryStat
            icon={<CheckCircle2 size={16} color="#22c55e" />}
            label="Completion"
            value={`${entry.completionPercentage}%`}
            highlight
          />
        </div>
      </div>

      <button type="button" className="btn-primary" onClick={onDone}>
        <Home size={18} />
        Back to Home
      </button>
    </div>
  );
};

interface SummaryStatProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}

const SummaryStat: React.FC<SummaryStatProps> = ({ icon, label, value, highlight }) => (
  <div
    className={`card ${highlight ? 'card-completed' : ''}`}
    style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
  >
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</span>
      {icon}
    </div>
    <div
      className="tabular-nums"
      style={{
        fontSize: 22,
        fontWeight: 800,
        color: highlight ? 'var(--accent)' : 'var(--text-primary)',
      }}
    >
      {value}
    </div>
  </div>
);

