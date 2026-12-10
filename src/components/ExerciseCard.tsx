import React from 'react';
import { CheckCircle2, Clock, Pencil } from 'lucide-react';
import { Exercise } from '../types/workout';
import { formatExerciseTarget } from '../utils/stats';
import { ExerciseIcon } from './ExerciseIcon';

interface ExerciseCardProps {
  exercise: Exercise;
  completedSetsCount?: number;
  onEdit: (exercise: Exercise) => void;
  onQuickStart?: () => void;
}

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  exercise,
  completedSetsCount = 0,
  onEdit,
  onQuickStart,
}) => {
  const isCompleted = completedSetsCount >= exercise.sets;
  const isInProgress = completedSetsCount > 0 && !isCompleted;

  return (
    <div
      className={`card ${isCompleted ? 'card-completed' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '16px',
      }}
    >
      <div
        onClick={onQuickStart}
        role={onQuickStart ? 'button' : undefined}
        tabIndex={onQuickStart ? 0 : undefined}
        onKeyDown={
          onQuickStart
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onQuickStart();
                }
              }
            : undefined
        }
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          background: isCompleted ? 'var(--accent-soft)' : 'var(--bg-elevated)',
          border: `1px solid ${isCompleted ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          cursor: onQuickStart ? 'pointer' : 'default',
        }}
      >
        <ExerciseIcon icon={exercise.icon} size={24} completed={isCompleted} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 4,
          }}
        >
          <span
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {exercise.name}
          </span>
          {isCompleted && (
            <CheckCircle2 size={16} color="#22c55e" style={{ flexShrink: 0 }} aria-label="Completed" />
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 13,
            color: 'var(--text-secondary)',
          }}
        >
          <span className="tabular-nums" style={{ fontWeight: 500 }}>
            {exercise.sets} sets × {formatExerciseTarget(exercise)}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>•</span>
          <span
            className="tabular-nums"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Clock size={12} color="#71717a" />
            {exercise.restSeconds}s rest
          </span>
        </div>

        {(isInProgress || isCompleted) && (
          <div
            style={{
              marginTop: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div className="progress-track" style={{ height: 5, flex: 1 }}>
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(100, (completedSetsCount / exercise.sets) * 100)}%`,
                }}
              />
            </div>
            <span
              className="tabular-nums"
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: isCompleted ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {completedSetsCount}/{exercise.sets}
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onEdit(exercise)}
        aria-label={`Edit ${exercise.name}`}
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          flexShrink: 0,
        }}
      >
        <Pencil size={16} />
      </button>
    </div>
  );
};

