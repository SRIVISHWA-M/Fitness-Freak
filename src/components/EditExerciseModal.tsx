import React, { useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { Exercise } from '../types/workout';

interface EditExerciseModalProps {
  exercise: Exercise;
  onSave: (updated: Exercise) => void;
  onDelete?: (exerciseId: string) => void;
  onClose: () => void;
}

export const EditExerciseModal: React.FC<EditExerciseModalProps> = ({
  exercise,
  onSave,
  onDelete,
  onClose,
}) => {
  const [sets, setSets] = useState(exercise.sets);
  const [targetValue, setTargetValue] = useState(exercise.targetValue);
  const [restSeconds, setRestSeconds] = useState(exercise.restSeconds);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...exercise,
      sets: Math.max(1, Math.min(20, sets)),
      targetValue: Math.max(1, Math.min(300, targetValue)),
      restSeconds: Math.max(5, Math.min(300, restSeconds)),
    });
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Edit ${exercise.name}`}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Edit Exercise
            </div>
            <h3 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{exercise.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--bg-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <StepperRow
            label="Sets"
            value={sets}
            unit="sets"
            onChange={(v) => setSets(Math.max(1, Math.min(20, v)))}
            step={1}
          />

          <StepperRow
            label={exercise.targetType === 'reps' ? 'Target Reps' : 'Hold Duration'}
            value={targetValue}
            unit={exercise.targetType === 'reps' ? (exercise.perSide ? 'reps / side' : 'reps') : (exercise.perSide ? 'sec / side' : 'sec')}
            onChange={(v) => setTargetValue(Math.max(1, Math.min(300, v)))}
            step={exercise.targetType === 'duration' ? 5 : 1}
          />

          <div>
            <StepperRow
              label="Rest Timer"
              value={restSeconds}
              unit="sec"
              onChange={(v) => setRestSeconds(Math.max(5, Math.min(300, v)))}
              step={5}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              {[30, 45, 60, 90].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRestSeconds(preset)}
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 600,
                    background: restSeconds === preset ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    color: restSeconds === preset ? 'var(--accent)' : 'var(--text-secondary)',
                    border: `1px solid ${restSeconds === preset ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                  }}
                >
                  {preset}s
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            {onDelete && (
              <button
                type="button"
                className="btn-secondary"
                aria-label={`Remove ${exercise.name}`}
                onClick={() => onDelete(exercise.id)}
                style={{
                  minHeight: 56,
                  padding: '0 16px',
                  color: '#fca5a5',
                  borderColor: 'rgba(239,68,68,0.3)',
                  background: 'var(--danger-soft)',
                }}
              >
                <Trash2 size={18} />
              </button>
            )}
            <button type="submit" className="btn-primary" style={{ flex: 1 }}>
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface StepperRowProps {
  label: string;
  value: number;
  unit: string;
  step: number;
  onChange: (next: number) => void;
}

const StepperRow: React.FC<StepperRowProps> = ({ label, value, unit, step, onChange }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border-subtle)',
      borderRadius: 16,
      padding: '12px 14px',
    }}
  >
    <div>
      <div style={{ fontSize: 14, fontWeight: 600 }}>{label}</div>
      <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
        {value} {unit}
      </div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <button
        type="button"
        onClick={() => onChange(value - step)}
        aria-label={`Decrease ${label}`}
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Minus size={18} />
      </button>
      <span
        className="tabular-nums"
        style={{ minWidth: 36, textAlign: 'center', fontSize: 18, fontWeight: 700 }}
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + step)}
        aria-label={`Increase ${label}`}
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Plus size={18} />
      </button>
    </div>
  </div>
);

