import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OnboardingTutorialModal,
  TOUR_STEPS,
} from '../components/OnboardingTutorialModal';
import { DEFAULT_PREFERENCES } from '../data/defaultWorkouts';
import * as supabaseLib from '../lib/supabase';
import {
  fetchOnboardingStatus,
  saveOnboardingStatus,
} from '../services/onboardingService';
import { ProfileView } from '../views/ProfileView';

describe('FITNESSFREAK Interactive Spotlight Walkthrough & Persistence (Mocked)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('highlights all 6 data-tour targets, scrolls into view, switches tabs, and supports Next/Previous/Skip/Get Started', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const onSkip = vi.fn();
    const onSelectTab = vi.fn();

    // Render mock target elements with data-tour attributes and non-zero bounding rects
    const container = document.createElement('div');
    const scrollSpy = vi.fn();
    for (const step of TOUR_STEPS) {
      const el = document.createElement('div');
      el.setAttribute('data-tour', step.target);
      el.scrollIntoView = scrollSpy;
      el.getBoundingClientRect = () =>
        ({
          top: 120,
          left: 20,
          width: 300,
          height: 80,
          bottom: 200,
          right: 320,
          x: 20,
          y: 120,
          toJSON: () => {},
        }) as DOMRect;
      container.appendChild(el);
    }
    document.body.appendChild(container);

    render(
      <OnboardingTutorialModal
        onComplete={onComplete}
        onSkip={onSkip}
        onSelectTab={onSelectTab}
      />
    );

    act(() => {
      vi.advanceTimersByTime(60);
    });

    expect(screen.getByText('1 of 6')).toBeInTheDocument();
    expect(screen.getByText('Welcome to FITNESSFREAK')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-cutout')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-tooltip')).toBeInTheDocument();
    expect(scrollSpy).toHaveBeenCalled();
    expect(onSelectTab).toHaveBeenCalledWith('home');
    expect(screen.queryByRole('button', { name: /Previous/i })).not.toBeInTheDocument();

    // Advance through all 6 steps
    for (let i = 1; i < TOUR_STEPS.length; i++) {
      fireEvent.click(screen.getByRole('button', { name: /Next/i }));
      act(() => {
        vi.advanceTimersByTime(60);
      });
      expect(screen.getByText(`${i + 1} of 6`)).toBeInTheDocument();
      expect(screen.getByText(TOUR_STEPS[i].title)).toBeInTheDocument();
      expect(onSelectTab).toHaveBeenCalledWith(TOUR_STEPS[i].tab);
      expect(screen.getByTestId('spotlight-cutout')).toBeInTheDocument();
    }

    // Previous moves back to step 5
    fireEvent.click(screen.getByRole('button', { name: /Previous/i }));
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(screen.getByText('5 of 6')).toBeInTheDocument();
    expect(screen.getByText('Progress Tracking')).toBeInTheDocument();

    // Next back to step 6 and Get Started
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    act(() => {
      vi.advanceTimersByTime(60);
    });
    fireEvent.click(screen.getByRole('button', { name: /Get Started/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Skip Tutorial works from any step
    fireEvent.click(screen.getByRole('button', { name: /Skip Tutorial/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);

    document.body.removeChild(container);
  });

  it('handles missing or hidden target elements gracefully with centered fallback tooltip', () => {
    vi.useFakeTimers();

    render(<OnboardingTutorialModal onComplete={vi.fn()} onSkip={vi.fn()} />);

    act(() => {
      vi.advanceTimersByTime(60);
    });

    // No [data-tour="dashboard-overview"] in DOM -> spotlight-cutout omitted, tooltip still visible
    expect(screen.queryByTestId('spotlight-cutout')).not.toBeInTheDocument();
    expect(screen.getByTestId('spotlight-tooltip')).toBeVisible();
    expect(screen.getByText('Welcome to FITNESSFREAK')).toBeInTheDocument();
  });

  it('persists onboarding status per user in Supabase and isolates User A from User B', async () => {
    const dbRows = new Map<
      string,
      { completed: boolean; skipped: boolean; completed_at: string | null }
    >();

    const mockClient = {
      from: vi.fn(() => ({
        select: () => ({
          eq: (_col: string, userId: string) => ({
            maybeSingle: async () => ({
              data: dbRows.get(userId) ?? null,
              error: null,
            }),
          }),
        }),
        upsert: (row: {
          user_id: string;
          completed: boolean;
          skipped: boolean;
          completed_at: string;
        }) => {
          dbRows.set(row.user_id, {
            completed: row.completed,
            skipped: row.skipped,
            completed_at: row.completed_at,
          });
          return {
            select: () => ({
              single: async () => ({
                data: dbRows.get(row.user_id),
                error: null,
              }),
            }),
          };
        },
      })),
    };

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue(mockClient as never);

    const initialA = await fetchOnboardingStatus('user-a');
    expect(initialA.completed).toBe(false);
    expect(initialA.skipped).toBe(false);

    await saveOnboardingStatus('user-a', { completed: true, skipped: false });
    const afterA = await fetchOnboardingStatus('user-a');
    expect(afterA.completed).toBe(true);

    const initialB = await fetchOnboardingStatus('user-b');
    expect(initialB.completed).toBe(false);
    expect(initialB.skipped).toBe(false);

    await saveOnboardingStatus('user-b', { completed: false, skipped: true });
    const afterB = await fetchOnboardingStatus('user-b');
    expect(afterB.skipped).toBe(true);
  });

  it('renders Replay Tutorial button in ProfileView and invokes callback', async () => {
    const onReplay = vi.fn();

    render(
      <ProfileView
        preferences={DEFAULT_PREFERENCES}
        totalWorkouts={0}
        streak={0}
        onReplayTutorial={onReplay}
        onUpdatePreferences={vi.fn()}
        onResetAllData={vi.fn()}
      />
    );

    const replayBtn = screen.getByRole('button', { name: /Replay Tutorial/i });
    expect(replayBtn).toBeVisible();

    await act(async () => {
      fireEvent.click(replayBtn);
    });
    expect(onReplay).toHaveBeenCalledTimes(1);
  });
});
