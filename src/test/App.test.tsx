import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import * as alerts from '../utils/alerts';

function addExerciseToDay(dayButtonName: string, dayLabel: string, exerciseName: string) {
  fireEvent.click(screen.getByRole('button', { name: dayButtonName }));
  const addButtons = screen.getAllByRole('button', { name: /Add Exercise/i });
  fireEvent.click(addButtons[0]);
  fireEvent.change(screen.getByLabelText('Exercise Name'), {
    target: { value: exerciseName },
  });
  fireEvent.click(screen.getByRole('button', { name: `Add to ${dayLabel}` }));
}

describe('FITNESSFREAK Day-Wise Weekly Workout App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useRealTimers();
  });

  it('renders 7 selectable day cards (Monday–Sunday) and clean empty state initially', () => {
    render(<App />);

    expect(screen.getByText('Weekly Progress (Mon–Sun)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Monday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tuesday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wednesday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thursday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Friday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saturday – Workout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sunday – Rest & Recovery' })).toBeInTheDocument();

    expect(screen.getByText('No Exercises Yet')).toBeInTheDocument();
    expect(
      screen.getByText('Start building your exercise library by adding your first exercise.')
    ).toBeInTheDocument();
  });

  it('displays only the selected day exercises when switching days', () => {
    render(<App />);

    addExerciseToDay('Monday – Workout', 'Monday', 'Incline Push-ups');
    addExerciseToDay('Wednesday – Workout', 'Wednesday', 'Slow Squats');

    fireEvent.click(screen.getByRole('button', { name: 'Monday – Workout' }));
    expect(screen.getByText('Incline Push-ups')).toBeInTheDocument();
    expect(screen.queryByText('Slow Squats')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Wednesday – Workout' }));
    expect(screen.getByText('Slow Squats')).toBeInTheDocument();
    expect(screen.queryByText('Incline Push-ups')).not.toBeInTheDocument();
  });

  it('allows editing and adding exercises for a specific day independently', () => {
    render(<App />);

    addExerciseToDay('Monday – Workout', 'Monday', 'Incline Push-ups');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Incline Push-ups' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText(/4 sets × 12 Reps/i)).toBeInTheDocument();

    addExerciseToDay('Monday – Workout', 'Monday', 'Cable Flyes');
    expect(screen.getByText('Cable Flyes')).toBeInTheDocument();

    // Switching to Tuesday should not include Monday's added exercise
    fireEvent.click(screen.getByRole('button', { name: 'Tuesday – Workout' }));
    expect(screen.queryByText('Cable Flyes')).not.toBeInTheDocument();
  });

  it('maintains independent workout sessions per day and rest timer controls', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));

    render(<App />);

    addExerciseToDay('Monday – Workout', 'Monday', 'Incline Push-ups');
    addExerciseToDay('Wednesday – Workout', 'Wednesday', 'Slow Squats');

    // Start Monday's workout and complete 1 set
    fireEvent.click(screen.getByRole('button', { name: 'Start Monday workout' }));
    expect(screen.getByText('Incline Push-ups')).toBeInTheDocument();
    expect(screen.getByText('Set 1 / 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /COMPLETE SET/i }));
    expect(screen.getByText('Rest Timer')).toBeInTheDocument();
    expect(screen.getByText('01:00')).toBeInTheDocument();

    // Advance timer until rest completes
    act(() => {
      vi.advanceTimersByTime(61000);
    });
    expect(screen.getByText('Rest Complete')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /START SET 2/i }));
    expect(screen.getByText('Set 2 / 3')).toBeInTheDocument();

    // Minimize back to dashboard -> Monday shows In Progress, Wednesday is still Pending
    fireEvent.click(screen.getByRole('button', { name: 'Back to dashboard' }));
    expect(screen.getByText(/In Progress/i)).toBeInTheDocument();

    // Start Wednesday independently -> starts at Set 1 / 3 of Slow Squats
    fireEvent.click(screen.getByRole('button', { name: 'Start Wednesday workout' }));
    expect(screen.getByText('Slow Squats')).toBeInTheDocument();
    expect(screen.getByText('Set 1 / 3')).toBeInTheDocument();
  });

  it('marks completed day in weekly overview and preserves history when plan is edited', () => {
    render(<App />);

    addExerciseToDay('Saturday – Workout', 'Saturday', 'Bicycle Crunches');

    // Complete Saturday (3 sets total)
    fireEvent.click(screen.getByRole('button', { name: 'Start Saturday workout' }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: /COMPLETE SET/i }));
      if (i < 2) {
        fireEvent.click(screen.getByRole('button', { name: /Skip Rest/i }));
      }
    }

    expect(screen.getByText(/Congratulations! Workout Completed/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Home/i }));

    // Saturday is marked Completed
    const satCard = screen.getByRole('button', { name: 'Saturday – Workout' });
    expect(satCard).toHaveTextContent('Completed');

    // Edit Saturday's category in Workouts tab
    fireEvent.click(screen.getByRole('button', { name: /Workouts/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit Saturday category' }));
    fireEvent.change(screen.getByLabelText('Workout category'), {
      target: { value: 'HIIT Conditioning' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Historical record in Progress still preserves original 'Saturday – Workout'
    fireEvent.click(screen.getByRole('button', { name: /Progress/i }));
    expect(screen.getByText('Saturday – Workout')).toBeInTheDocument();
  });

  it('fires 10s warning beep once and 0s completion notification once without duplicates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));

    const warnSpy = vi.spyOn(alerts, 'notifyTenSecondWarning').mockReturnValue({
      audioPlayed: true,
      fallbackMessage: null,
    });
    const alarmSpy = vi.spyOn(alerts, 'startContinuousAlarm').mockReturnValue({
      audioPlayed: true,
      fallbackMessage: null,
    });
    const stopAlarmSpy = vi.spyOn(alerts, 'stopContinuousAlarm');

    render(<App />);
    addExerciseToDay('Monday – Workout', 'Monday', 'Incline Push-ups');
    fireEvent.click(screen.getByRole('button', { name: 'Start Monday workout' }));
    fireEvent.click(screen.getByRole('button', { name: /COMPLETE SET/i }));

    // 60s rest: advance 45s -> 15s left (no warning yet)
    act(() => {
      vi.advanceTimersByTime(45000);
    });
    expect(warnSpy).not.toHaveBeenCalled();

    // Advance 6s -> 9s left (warning fires once)
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);

    // Advance several ticks (still > 0s) -> warning must NOT duplicate
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(alarmSpy).not.toHaveBeenCalled();

    // Advance past 0s -> continuous alarm starts once
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(alarmSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Stop Alarm/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Stop Alarm/i }));
    expect(stopAlarmSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
    alarmSpy.mockRestore();
    stopAlarmSpy.mockRestore();
  });

  it('allows configuring sound type, volume, vibration, and testing sound in Profile', async () => {
    const completeSpy = vi.spyOn(alerts, 'notifyRestComplete').mockReturnValue({
      audioPlayed: true,
      fallbackMessage: null,
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Profile/i }));

    expect(screen.getByLabelText('Notification Sound')).toBeInTheDocument();
    expect(screen.getByLabelText('Sound Volume')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Single Beep/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Double Beep/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Digital Alarm/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voice Alert/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Voice Alert/i }));
    fireEvent.change(screen.getByLabelText('Sound Volume'), { target: { value: '60' } });
    expect(screen.getByText('60%')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Test Sound/i }));
    });

    expect(completeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        soundEnabled: true,
        soundType: 'voice',
        soundVolume: 0.6,
      })
    );

    completeSpy.mockRestore();
  });
});
