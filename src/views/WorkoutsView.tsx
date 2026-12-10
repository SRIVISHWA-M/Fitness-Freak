import React, { useState } from 'react';
import { Coffee, Dumbbell, Pencil, Play, Plus } from 'lucide-react';
import { ExerciseCard } from '../components/ExerciseCard';
import { DayOfWeek, DayWorkoutPlan, Exercise } from '../types/workout';
import { getTotalSetsInRoutine } from '../utils/stats';

interface WorkoutsViewProps {
  weeklyPlan: DayWorkoutPlan[];
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  onStartDayWorkout: (plan: DayWorkoutPlan) => void;
  onEditExercise: (day: DayOfWeek, exercise: Exercise) => void;
  onOpenAddExercise: (day: DayOfWeek) => void;
  onUpdateDayMeta: (day: DayOfWeek, category: string, isRestDay: boolean) => void;
}

export const WorkoutsView: React.FC<WorkoutsViewProps> = ({
  weeklyPlan,
  selectedDay,
  onSelectDay,
  onStartDayWorkout,
  onEditExercise,
  onOpenAddExercise,
  onUpdateDayMeta,
}) => {
  const [editingCategoryDay, setEditingCategoryDay] = useState<DayOfWeek | null>(null);
  const [categoryDraft, setCategoryDraft] = useState('');

  const activePlan = weeklyPlan.find((d) => d.day === selectedDay) ?? weeklyPlan[0];

  const beginCategoryEdit = (plan: DayWorkoutPlan) => {
    setEditingCategoryDay(plan.day);
    setCategoryDraft(plan.category);
  };

  const commitCategoryEdit = (plan: DayWorkoutPlan) => {
    const trimmed = categoryDraft.trim();
    if (trimmed) {
      onUpdateDayMeta(plan.day, trimmed, plan.isRestDay);
    }
    setEditingCategoryDay(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ paddingTop: 4 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
          Weekly Plan Editor
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
          Customize each day&apos;s category, exercises, sets, and rest
        </p>
      </header>

      {/* Day Selector Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 6,
        }}
        role="tablist"
        aria-label="Select day to edit"
      >
        {weeklyPlan.map((plan) => {
          const isSelected = plan.day === selectedDay;
          return (
            <button
              key={plan.day}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectDay(plan.day)}
              style={{
                height: 40,
                borderRadius: 12,
                fontSize: 12,
                fontWeight: 700,
                background: isSelected ? 'var(--accent)' : 'var(--bg-card)',
                color: isSelected ? '#041208' : 'var(--text-secondary)',
                border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
              }}
            >
              {plan.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Selected Day Plan Card */}
      <section className="card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
              {activePlan.dayLabel}
            </div>

            {editingCategoryDay === activePlan.day ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitCategoryEdit(activePlan);
                }}
                style={{ display: 'flex', gap: 8, marginTop: 6 }}
              >
                <input
                  type="text"
                  value={categoryDraft}
                  onChange={(e) => setCategoryDraft(e.target.value)}
                  aria-label="Workout category"
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 10,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)',
                    padding: '0 10px',
                    fontSize: 15,
                    fontWeight: 600,
                  }}
                />
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ width: 'auto', minHeight: 38, padding: '0 14px', fontSize: 13 }}
                >
                  Save
                </button>
              </form>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{activePlan.category}</h2>
                <button
                  type="button"
                  onClick={() => beginCategoryEdit(activePlan)}
                  aria-label={`Edit ${activePlan.dayLabel} category`}
                  style={{ color: 'var(--text-muted)', padding: 4 }}
                >
                  <Pencil size={14} />
                </button>
              </div>
            )}

            <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
              {activePlan.exercises.length} Exercises • {getTotalSetsInRoutine(activePlan)} Sets
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateDayMeta(activePlan.day, activePlan.category, !activePlan.isRestDay)
            }
            className="btn-secondary"
            style={{
              minHeight: 36,
              padding: '0 10px',
              fontSize: 12,
              borderColor: activePlan.isRestDay ? 'var(--accent-border)' : 'var(--border-subtle)',
              color: activePlan.isRestDay ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Coffee size={14} />
            {activePlan.isRestDay ? 'Rest Day' : 'Training Day'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, minHeight: 44, fontSize: 14 }}
            onClick={() => onOpenAddExercise(activePlan.day)}
          >
            <Plus size={16} />
            Add Exercise
          </button>
          {activePlan.exercises.length > 0 && (
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1, minHeight: 44, fontSize: 14, boxShadow: 'none' }}
              onClick={() => onStartDayWorkout(activePlan)}
            >
              <Play size={15} fill="currentColor" />
              Start
            </button>
          )}
        </div>
      </section>

      {/* Exercises for Selected Day */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activePlan.exercises.length === 0 ? (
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
            <Dumbbell size={28} color="#22c55e" />
            <div style={{ fontSize: 16, fontWeight: 700 }}>No Exercises Yet</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 280 }}>
              Start building your exercise library by adding your first exercise.
            </div>
            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 6, maxWidth: 220, minHeight: 44, fontSize: 14 }}
              onClick={() => onOpenAddExercise(activePlan.day)}
            >
              <Plus size={16} />
              Add Exercise
            </button>
          </div>
        ) : (
          activePlan.exercises.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              onEdit={(ex) => onEditExercise(activePlan.day, ex)}
            />
          ))
        )}
      </div>
    </div>
  );
};
