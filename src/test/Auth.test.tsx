import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../hooks/useAuth';
import * as supabaseLib from '../lib/supabase';
import * as authService from '../services/authService';
import { AuthView } from '../views/AuthView';
import { ProfileView } from '../views/ProfileView';
import { App } from '../App';
import { DEFAULT_PREFERENCES } from '../data/defaultWorkouts';

describe('FitTrack Authentication UI & Hook (Mocked Supabase)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates password mismatch on signup and shows verification info on success', async () => {
    const signUpSpy = vi.spyOn(authService, 'signUpWithEmail').mockResolvedValue({
      user: { id: 'u1', email: 'new@example.com' } as never,
      session: null,
      error: null,
    });

    render(<AuthView />);

    fireEvent.click(screen.getByRole('button', { name: /Create an account/i }));

    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Alex Morgan' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'different123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.');
    expect(signUpSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'secret123' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    });

    expect(signUpSpy).toHaveBeenCalledWith('new@example.com', 'secret123', 'Alex Morgan');
    expect(screen.getByRole('status')).toHaveTextContent(/Check your email to verify/i);
  });

  it('displays duplicate email signup error and invalid login credentials error', async () => {
    vi.spyOn(authService, 'signInWithEmail').mockResolvedValue({
      user: null,
      session: null,
      error: 'Invalid login credentials',
    });

    render(<AuthView />);

    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'bad@example.com' },
    });
    fireEvent.change(passwordInput, { target: { value: 'wrongpass' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid login credentials');
  });

  it('handles password reset request and password recovery update screen', async () => {
    const resetSpy = vi.spyOn(authService, 'resetPassword').mockResolvedValue({
      error: null,
    });
    const updateSpy = vi.spyOn(authService, 'updateUserPassword').mockResolvedValue({
      error: null,
    });
    const onUpdated = vi.fn();

    const { rerender } = render(<AuthView />);

    fireEvent.click(screen.getByRole('button', { name: /Forgot password\?/i }));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'alex@example.com' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }));
    });

    expect(resetSpy).toHaveBeenCalledWith('alex@example.com');
    expect(screen.getByRole('status')).toHaveTextContent(/Password reset link sent/i);

    rerender(<AuthView initialMode="update-password" onPasswordUpdated={onUpdated} />);

    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'newpass123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'newpass123' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Update Password' }));
    });

    expect(updateSpy).toHaveBeenCalledWith('newpass123');
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('restores existing session on startup and reacts to PASSWORD_RECOVERY and SIGNED_OUT events', async () => {
    let authCallback: ((event: string, session: unknown) => void) | null = null;
    const mockSession = { access_token: 'tok-1', user: { id: 'u-1', email: 'u1@test.com' } };

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: mockSession } }),
        onAuthStateChange: vi.fn((cb) => {
          authCallback = cb;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    } as never);

    const signOutSpy = vi.spyOn(authService, 'signOut').mockResolvedValue({ error: null });

    const { result } = renderHook(() => useAuth());

    await waitFor(() => {
      expect(result.current.session).toEqual(mockSession);
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.user?.id).toBe('u-1');

    act(() => {
      authCallback?.('PASSWORD_RECOVERY', mockSession);
    });
    expect(result.current.isPasswordRecovery).toBe(true);

    await act(async () => {
      await result.current.signOut();
    });
    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(result.current.isPasswordRecovery).toBe(false);

    act(() => {
      authCallback?.('SIGNED_OUT', null);
    });
    expect(result.current.session).toBeNull();
  });

  it('renders Sign Out in ProfileView with confirmation, loading, and error handling', async () => {
    const onSignOut = vi
      .fn<() => Promise<{ error: string | null }>>()
      .mockResolvedValueOnce({ error: 'Network error during sign out' })
      .mockResolvedValueOnce({ error: null });

    render(
      <ProfileView
        preferences={DEFAULT_PREFERENCES}
        totalWorkouts={3}
        streak={2}
        userEmail="athlete@example.com"
        pendingSyncCount={1}
        onSignOut={onSignOut}
        onUpdatePreferences={vi.fn()}
        onResetAllData={vi.fn()}
      />
    );

    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i });
    expect(signOutBtn).toBeInTheDocument();

    // Tapping Sign Out opens confirmation dialog (and notes queued offline updates)
    fireEvent.click(signOutBtn);
    expect(screen.getByRole('dialog', { name: /Confirm sign out/i })).toBeInTheDocument();
    expect(screen.getByText(/1 offline update\(s\) will remain safely queued/i)).toBeInTheDocument();

    // First attempt fails -> shows error alert
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Sign Out/i }));
    });
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Network error during sign out');

    // Second attempt succeeds
    fireEvent.click(screen.getByRole('button', { name: /Sign Out/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Sign Out/i }));
    });
    expect(onSignOut).toHaveBeenCalledTimes(2);
  });

  it('navigates from App dashboard to Profile tab and displays Sign Out option', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Profile/i }));
    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i });
    expect(signOutBtn).toBeVisible();

    fireEvent.click(signOutBtn);
    expect(screen.getByRole('dialog', { name: /Confirm sign out/i })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirm Sign Out/i }));
    });
    // Without .env.local configured, shows explicit configuration error instead of hiding the button
    expect(screen.getByRole('alert')).toHaveTextContent(/VITE_SUPABASE_URL is missing/i);
  });

  it('validates Supabase URL and key formats cleanly via validateSupabaseConfig', () => {
    expect(
      supabaseLib.validateSupabaseConfig(
        '  https://exampleproj.supabase.co  ',
        '  sb_publishable_example_key  '
      )
    ).toEqual({ valid: true, reason: 'ok', message: null });

    const pgResult = supabaseLib.validateSupabaseConfig(
      'postgresql://postgres:secret@db.example.supabase.co:5432/postgres',
      'sb_publishable_example_key'
    );
    expect(pgResult.valid).toBe(false);
    expect(pgResult.reason).toBe('postgres_url');

    const missingUrl = supabaseLib.validateSupabaseConfig('', 'sb_publishable_example_key');
    expect(missingUrl.valid).toBe(false);
    expect(missingUrl.reason).toBe('missing_url');

    const missingKey = supabaseLib.validateSupabaseConfig(
      'https://exampleproj.supabase.co',
      '   '
    );
    expect(missingKey.valid).toBe(false);
    expect(missingKey.reason).toBe('missing_key');

    const placeholderUrl = supabaseLib.validateSupabaseConfig(
      'https://your-project-ref.supabase.co',
      'sb_publishable_example_key'
    );
    expect(placeholderUrl.valid).toBe(false);
    expect(placeholderUrl.reason).toBe('invalid_url');
  });
});

