import React, { useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_REST_BY_CATEGORY } from '../data/defaultWorkouts';
import {
  Exercise,
  ExerciseCategory,
  ExerciseIconKey,
  ExerciseTargetType,
} from '../types/workout';

interface AddExerciseModalProps {
  dayLabel: string;
  onAdd: (exercise: Exercise) => void;
  onClose: () => void;
}

const ICON_BY_CATEGORY: Record<ExerciseCategory, ExerciseIconKey> = {
  strength: 'dumbbell',
  bodyweight: 'pushup',
  isometric: 'plank',
};

export const AddExerciseModal: React.FC<AddExerciseModalProps> = ({
  dayLabel,
  onAdd,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('strength');
  const [sets, setSets] = useState(3);
  const [targetType, setTargetType] = useState<ExerciseTargetType>('reps');
  const [targetValue, setTargetValue] = useState(12);
  const [perSide, setPerSide] = useState(false);
  const [restSeconds, setRestSeconds] = useState(DEFAULT_REST_BY_CATEGORY.strength);
  const [error, setError] = useState('');

  const handleCategoryChange = (nextCat: ExerciseCategory) => {
    setCategory(nextCat);
    setRestSeconds(DEFAULT_REST_BY_CATEGORY[nextCat]);
    if (nextCat === 'isometric') {
      setTargetType('duration');
      setTargetValue(30);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter an exercise name.');
      return;
    }

    const generatedId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    onAdd({
      id: generatedId,
      name: trimmed,
      category,
      icon: ICON_BY_CATEGORY[category],
      sets: Math.max(1, Math.min(20, sets)),
      targetValue: Math.max(1, Math.min(300, targetValue)),
      targetType,
      perSide,
      restSeconds: Math.max(5, Math.min(300, restSeconds)),
    });
  };

  return (
    <div
      className="sheet-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Add Exercise to ${dayLabel}`}
    >
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--accent)',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              {dayLabel}
            </div>
            <h3 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>Add Exercise</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add exercise"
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

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label
              htmlFor="exercise-name-input"
              style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}
            >
              Exercise Name
            </label>
            <input
              id="exercise-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="e.g. Bulgarian Split Squats"
              style={{
                width: '100%',
                height: 46,
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                padding: '0 14px',
                fontSize: 15,
              }}
            />
            {error && (
              <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 6 }}>{error}</div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {(['strength', 'bodyweight', 'isometric'] as ExerciseCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                style={{
                  height: 38,
                  borderRadius: 10,
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: 'capitalize',
                  background: category === cat ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: category === cat ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1px solid ${
                    category === cat ? 'var(--accent-border)' : 'var(--border-subtle)'
                  }`,
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <NumberField label="Sets" value={sets} min={1} max={20} onChange={setSets} />
            <NumberField
              label={targetType === 'reps' ? 'Reps' : 'Seconds'}
              value={targetValue}
              min={1}
              max={300}
              onChange={setTargetValue}
            />
            <NumberField
              label="Rest (sec)"
              value={restSeconds}
              min={5}
              max={300}
              onChange={setRestSeconds}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() =>
                setTargetType((prev) => (prev === 'reps' ? 'duration' : 'reps'))
              }
              className="btn-secondary"
              style={{ flex: 1, minHeight: 40, fontSize: 13 }}
            >
              Type: {targetType === 'reps' ? 'Reps' : 'Duration (sec)'}
            </button>
            <button
              type="button"
              onClick={() => setPerSide((prev) => !prev)}
              className="btn-secondary"
              style={{
                flex: 1,
                minHeight: 40,
                fontSize: 13,
                borderColor: perSide ? 'var(--accent-border)' : 'var(--border-subtle)',
                color: perSide ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {perSide ? '✓ Each Side' : 'Both Sides'}
            </button>
          </div>

          <button type="submit" className="btn-primary" style={{ marginTop: 4 }}>
            Add to {dayLabel}
          </button>
        </form>
      </div>
    </div>
  );
};

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({ label, value, min, max, onChange }) => (
  <div>
    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
      {label}
    </label>
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || min)}
      className="tabular-nums"
      style={{
        width: '100%',
        height: 42,
        borderRadius: 10,
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        color: 'var(--text-primary)',
        padding: '0 10px',
        fontSize: 15,
        fontWeight: 700,
      }}
    />
  </div>
);

