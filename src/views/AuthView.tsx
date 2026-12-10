import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import {
  resetPassword,
  signInWithEmail,
  signUpWithEmail,
  updateUserPassword,
} from '../services/authService';

export type AuthMode = 'login' | 'signup' | 'reset' | 'update-password';

interface AuthViewProps {
  initialMode?: AuthMode;
  onPasswordUpdated?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  onPasswordUpdated,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setInfo(null);
  }, [initialMode]);

  const switchMode = (nextMode: AuthMode) => {
    setError(null);
    setInfo(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMode(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    setInfo(null);

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    if (mode === 'update-password') {
      if (password.length < 6) {
        setError('New password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await signInWithEmail(email, password);
        if (res.error) setError(res.error);
      } else if (mode === 'signup') {
        const res = await signUpWithEmail(email, password, fullName);
        if (res.error) {
          setError(res.error);
        } else if (!res.session) {
          setInfo(
            'Account created! Check your email to verify your address, then sign in.'
          );
          setMode('login');
          setPassword('');
          setConfirmPassword('');
        }
      } else if (mode === 'reset') {
        const res = await resetPassword(email);
        if (res.error) {
          setError(res.error);
        } else {
          setInfo('Password reset link sent. Check your inbox.');
          setMode('login');
        }
      } else {
        const res = await updateUserPassword(password);
        if (res.error) {
          setError(res.error);
        } else {
          setInfo('Your password has been updated.');
          setPassword('');
          setConfirmPassword('');
          onPasswordUpdated?.();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const subtitle =
    mode === 'login'
      ? 'Sign in to sync your weekly workouts'
      : mode === 'signup'
        ? 'Create your FITNESSFREAK account'
        : mode === 'reset'
          ? 'Reset your password'
          : 'Choose a new password for your account';

  return (
    <div
      className="app-shell"
      style={{
        padding: '32px 20px',
        justifyContent: 'center',
        gap: 24,
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>
          FITNESS<span style={{ color: 'var(--accent)' }}>FREAK</span>
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
          {subtitle}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="card-elevated"
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        {mode === 'signup' && (
          <div>
            <label
              htmlFor="auth-name"
              style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}
            >
              Full Name
            </label>
            <div style={{ position: 'relative' }}>
              <User size={16} color="#71717a" style={{ position: 'absolute', left: 12, top: 15 }} />
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                style={inputStyle}
              />
            </div>
          </div>
        )}

        {mode !== 'update-password' && (
          <div>
            <label
              htmlFor="auth-email"
              style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}
            >
              Email
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} color="#71717a" style={{ position: 'absolute', left: 12, top: 15 }} />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={inputStyle}
              />
            </div>
          </div>
        )}

        {mode !== 'reset' && (
          <div>
            <label
              htmlFor="auth-password"
              style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}
            >
              {mode === 'update-password' ? 'New Password' : 'Password'}
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} color="#71717a" style={{ position: 'absolute', left: 12, top: 15 }} />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                style={{ ...inputStyle, paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={eyeButtonStyle}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        )}

        {(mode === 'signup' || mode === 'update-password') && (
          <div>
            <label
              htmlFor="auth-confirm-password"
              style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}
            >
              Confirm Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} color="#71717a" style={{ position: 'absolute', left: 12, top: 15 }} />
              <input
                id="auth-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                style={{ ...inputStyle, paddingRight: 42 }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                }
                style={eyeButtonStyle}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              fontSize: 13,
              color: '#fca5a5',
              background: 'var(--danger-soft)',
              padding: '10px 12px',
              borderRadius: 10,
            }}
          >
            {error}
          </div>
        )}

        {info && (
          <div
            role="status"
            style={{
              fontSize: 13,
              color: 'var(--accent)',
              background: 'var(--accent-soft)',
              padding: '10px 12px',
              borderRadius: 10,
            }}
          >
            {info}
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'signup'
                ? 'Create Account'
                : mode === 'reset'
                  ? 'Send Reset Link'
                  : 'Update Password'}
        </button>

        {mode !== 'update-password' && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 13,
              color: 'var(--text-secondary)',
              marginTop: 4,
            }}
          >
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
              style={{ color: 'var(--accent)', fontWeight: 600 }}
            >
              {mode === 'login' ? 'Create an account' : 'Back to sign in'}
            </button>

            {mode === 'login' && (
              <button type="button" onClick={() => switchMode('reset')}>
                Forgot password?
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  height: 46,
  borderRadius: 12,
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border-subtle)',
  color: 'var(--text-primary)',
  padding: '0 14px 0 38px',
  fontSize: 15,
};

const eyeButtonStyle: React.CSSProperties = {
  position: 'absolute',
  right: 8,
  top: 7,
  width: 32,
  height: 32,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#a1a1aa',
  borderRadius: 8,
};
