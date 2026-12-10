import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NavTab } from '../types/workout';

export interface TourStep {
  id: string;
  target: string;
  tab: NavTab;
  title: string;
  description: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome-dashboard',
    target: 'dashboard-overview',
    tab: 'home',
    title: 'Welcome to FITNESSFREAK',
    description:
      'Your weekly dashboard tracks daily activity, completed workouts, and your active streak at a glance.',
  },
  {
    id: 'exercise-library',
    target: 'exercise-library',
    tab: 'home',
    title: 'Exercise Library',
    description:
      'Your exercise library starts clean. Add, edit, and manage your own exercises for each training day.',
  },
  {
    id: 'create-workout',
    target: 'create-workout',
    tab: 'home',
    title: 'Create Workout',
    description:
      'Tap Add Exercise to build a personalized workout routine with custom sets, reps or holds, and rest timers.',
  },
  {
    id: 'weekly-plan',
    target: 'weekly-plan',
    tab: 'home',
    title: 'Weekly Workout Plan',
    description:
      'Organize exercises independently across Monday through Sunday, or mark recovery days as Rest Days.',
  },
  {
    id: 'progress-tracking',
    target: 'progress-section',
    tab: 'progress',
    title: 'Progress Tracking',
    description:
      'Monitor your weekly completion rate, total sets, repetitions, workout duration, and saved workout history.',
  },
  {
    id: 'profile-settings',
    target: 'nav-profile',
    tab: 'profile',
    title: 'Profile & Settings',
    description:
      'Manage sound alerts, vibration, weekly goals, replay this tutorial anytime, or safely Sign Out.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

interface OnboardingTutorialModalProps {
  onComplete: () => void;
  onSkip: () => void;
  onSelectTab?: (tab: NavTab) => void;
}

export const OnboardingTutorialModal: React.FC<OnboardingTutorialModalProps> = ({
  onComplete,
  onSkip,
  onSelectTab,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const totalSteps = TOUR_STEPS.length;
  const currentStep = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const progressPercent = Math.round(((stepIndex + 1) / totalSteps) * 100);

  const measureTarget = useCallback(
    (shouldScroll: boolean) => {
      if (typeof document === 'undefined' || typeof window === 'undefined') return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });

      const el = document.querySelector(`[data-tour="${currentStep.target}"]`);
      if (!el) {
        setTargetRect(null);
        return;
      }

      if (shouldScroll && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setTargetRect(null);
        return;
      }

      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        bottom: rect.bottom,
        right: rect.right,
      });
    },
    [currentStep.target]
  );

  useEffect(() => {
    onSelectTab?.(currentStep.tab);
    const timerId = window.setTimeout(() => {
      measureTarget(true);
    }, 40);

    const handleUpdate = () => measureTarget(false);
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, { passive: true, capture: true });

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, { capture: true });
    };
  }, [currentStep.tab, measureTarget, onSelectTab]);

  const pad = 8;
  const tooltipWidth = Math.min(340, Math.max(260, viewport.width - 24));
  const tooltipEstimatedHeight = 230;

  let tooltipStyle: React.CSSProperties;
  if (targetRect) {
    const centerX = targetRect.left + targetRect.width / 2;
    const clampedLeft = Math.max(
      12,
      Math.min(viewport.width - tooltipWidth - 12, centerX - tooltipWidth / 2)
    );
    const spaceBelow = viewport.height - (targetRect.bottom + pad);
    const spaceAbove = targetRect.top - pad;
    const placeBelow =
      spaceBelow >= tooltipEstimatedHeight || spaceBelow >= spaceAbove;

    if (placeBelow) {
      const topPos = Math.min(
        viewport.height - tooltipEstimatedHeight - 12,
        targetRect.bottom + pad + 12
      );
      tooltipStyle = {
        position: 'fixed',
        top: Math.max(12, topPos),
        left: clampedLeft,
        width: tooltipWidth,
        zIndex: 82,
      };
    } else {
      const bottomPos = Math.min(
        viewport.height - tooltipEstimatedHeight - 12,
        viewport.height - (targetRect.top - pad) + 12
      );
      tooltipStyle = {
        position: 'fixed',
        bottom: Math.max(12, bottomPos),
        left: clampedLeft,
        width: tooltipWidth,
        zIndex: 82,
      };
    }
  } else {
    tooltipStyle = {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: tooltipWidth,
      zIndex: 82,
    };
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FITNESSFREAK Interactive Walkthrough"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        pointerEvents: 'auto',
        background: targetRect ? 'transparent' : 'rgba(0, 0, 0, 0.76)',
      }}
    >
      {/* Spotlight Cutout */}
      {targetRect && (
        <div
          data-testid="spotlight-cutout"
          style={{
            position: 'fixed',
            top: Math.max(4, targetRect.top - pad),
            left: Math.max(4, targetRect.left - pad),
            width: targetRect.width + pad * 2,
            height: targetRect.height + pad * 2,
            borderRadius: 16,
            border: '2px solid var(--accent)',
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.76)',
            transition: 'all 0.25s cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: 'none',
            zIndex: 81,
          }}
        />
      )}

      {/* Anchored Tooltip Card */}
      <div
        data-testid="spotlight-tooltip"
        className="card-elevated"
        style={{
          ...tooltipStyle,
          borderRadius: 20,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          border: '1px solid var(--border-strong)',
          boxShadow: '0 20px 44px rgba(0, 0, 0, 0.55)',
          transition: 'top 0.25s ease, bottom 0.25s ease, left 0.25s ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span
            className="tabular-nums"
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--accent)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            {stepIndex + 1} of {totalSteps}
          </span>

          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 32, padding: '0 8px', fontSize: 12 }}
            onClick={onSkip}
          >
            Skip Tutorial
          </button>
        </div>

        <div className="progress-track" aria-hidden="true" style={{ height: 5 }}>
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800 }}>
            {currentStep.title}
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'var(--text-secondary)',
            }}
          >
            {currentStep.description}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          {!isFirst && (
            <button
              type="button"
              className="btn-secondary"
              style={{ flex: 1, minHeight: 42, fontSize: 13 }}
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            >
              <ChevronLeft size={16} />
              Previous
            </button>
          )}
          {isLast ? (
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1, minHeight: 42, fontSize: 14 }}
              onClick={onComplete}
            >
              Get Started
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1, minHeight: 42, fontSize: 14 }}
              onClick={() => setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))}
            >
              Next
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
