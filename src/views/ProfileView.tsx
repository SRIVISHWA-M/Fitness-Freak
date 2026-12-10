import React, { useState } from 'react';
import { Bell, Check, Copy, LogOut, Minus, Plus, Share2, Smartphone, Sparkles, Trash2, UserPlus, Users, Volume2, VolumeX } from 'lucide-react';
import { NotificationSoundType, UserPreferences } from '../types/workout';
import {
  activateAudio,
  isSpeechSupported,
  isVibrationSupported,
  notifyRestComplete,
  SOUND_TYPE_OPTIONS,
} from '../utils/alerts';

interface ProfileViewProps {
  preferences: UserPreferences;
  totalWorkouts: number;
  streak: number;
  userEmail?: string | null;
  friendId?: string | null;
  friendsCount?: number;
  pendingSyncCount?: number;
  onSignOut?: () => Promise<{ error: string | null }>;
  onReplayTutorial?: () => void;
  onOpenFriends?: () => void;
  onUpdatePreferences: (next: UserPreferences) => void;
  onResetAllData: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  preferences,
  totalWorkouts,
  streak,
  userEmail,
  friendId,
  friendsCount = 0,
  pendingSyncCount = 0,
  onSignOut,
  onReplayTutorial,
  onOpenFriends,
  onUpdatePreferences,
  onResetAllData,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [copiedFriendId, setCopiedFriendId] = useState(false);

  const handleCopyFriendId = async () => {
    if (!friendId) return;
    try {
      await navigator.clipboard?.writeText(friendId);
      setCopiedFriendId(true);
      window.setTimeout(() => setCopiedFriendId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareFriendId = async () => {
    if (!friendId) return;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?addFriend=${encodeURIComponent(friendId)}`
        : '';
    const shareText = shareUrl
      ? `Add me on FITNESSFREAK! My Friend ID is ${friendId}: ${shareUrl}`
      : `Add me on FITNESSFREAK! My Friend ID is ${friendId}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'FITNESSFREAK Profile',
          text: shareText,
          ...(shareUrl ? { url: shareUrl } : {}),
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    try {
      await navigator.clipboard?.writeText(shareText);
      setCopiedFriendId(true);
      window.setTimeout(() => setCopiedFriendId(false), 2000);
    } catch {
      await handleCopyFriendId();
    }
  };

  const handleConfirmSignOut = async () => {
    if (!onSignOut || signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      const res = await onSignOut();
      if (res?.error) {
        setSignOutError(res.error);
        setConfirmSignOut(false);
      }
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : 'Failed to sign out.');
      setConfirmSignOut(false);
    } finally {
      setSigningOut(false);
    }
  };

  const vibrationSupported = isVibrationSupported();
  const speechSupported = isSpeechSupported();

  const toggle = (key: 'soundEnabled' | 'vibrationEnabled') => {
    onUpdatePreferences({
      ...preferences,
      [key]: !preferences[key],
    });
  };

  const handleSelectSoundType = (soundType: NotificationSoundType) => {
    onUpdatePreferences({
      ...preferences,
      soundType,
    });
  };

  const handleTestSound = async () => {
    await activateAudio();
    const res = notifyRestComplete({
      ...preferences,
      soundEnabled: true,
    });
    if (res.fallbackMessage) {
      setTestFeedback('Audio unavailable in this browser — visual/vibration fallback used.');
    } else {
      const label =
        SOUND_TYPE_OPTIONS.find((o) => o.id === preferences.soundType)?.label ?? 'Sound';
      setTestFeedback(`Played: ${label} (${Math.round(preferences.soundVolume * 100)}%)`);
    }
    window.setTimeout(() => setTestFeedback(null), 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ paddingTop: 4 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
          Profile &amp; Settings
        </h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
          Rest timer sound, voice alerts &amp; goals
        </p>
      </header>

      {/* Athlete Summary */}
      <section
        className="card-elevated"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {userEmail ? userEmail : 'FITNESSFREAK Athlete'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            {totalWorkouts} workouts • {streak} day streak
          </div>
          {pendingSyncCount > 0 && (
            <div style={{ fontSize: 12, color: 'var(--amber)', marginTop: 4 }}>
              {pendingSyncCount} offline update(s) queued for sync
            </div>
          )}
        </div>
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 16,
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            fontWeight: 800,
            color: 'var(--accent)',
            flexShrink: 0,
          }}
        >
          FF
        </div>
      </section>

      {/* Friend ID & Share Profile Card */}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Your Friend ID
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: friendId ? 20 : 14,
                fontWeight: 800,
                color: friendId ? 'var(--accent)' : 'var(--text-secondary)',
                marginTop: 2,
              }}
            >
              {friendId ?? 'Not generated yet'}
            </div>
            {!friendId && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Apply migration 0007 in Supabase SQL Editor and refresh to activate your Friend ID.
              </div>
            )}
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 999,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            <Users size={14} color="#22c55e" />
            <span>{friendsCount} {friendsCount === 1 ? 'Friend' : 'Friends'}</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: onOpenFriends ? '1fr 1fr 1fr' : '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 42, fontSize: 13, padding: '0 10px' }}
            disabled={!friendId}
            onClick={() => void handleCopyFriendId()}
          >
            {copiedFriendId ? <Check size={15} color="#22c55e" /> : <Copy size={15} />}
            {copiedFriendId ? 'Copied' : 'Copy ID'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 42, fontSize: 13, padding: '0 10px' }}
            disabled={!friendId}
            onClick={() => void handleShareFriendId()}
          >
            <Share2 size={15} />
            Share Profile
          </button>
          {onOpenFriends && (
            <button
              type="button"
              className="btn-primary"
              style={{ minHeight: 42, fontSize: 13, padding: '0 10px', boxShadow: 'none' }}
              onClick={onOpenFriends}
            >
              <UserPlus size={15} />
              Add Friends
            </button>
          )}
        </div>
      </section>

      {/* Account Sign Out */}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!confirmSignOut ? (
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', minHeight: 48, fontSize: 15 }}
            onClick={() => {
              setSignOutError(null);
              setConfirmSignOut(true);
            }}
          >
            <LogOut size={17} />
            Sign Out
          </button>
        ) : (
          <div
            role="dialog"
            aria-label="Confirm sign out"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
              Sign out of {userEmail ?? 'your account'}?
              {pendingSyncCount > 0 && (
                <div style={{ color: 'var(--amber)', marginTop: 4 }}>
                  {pendingSyncCount} offline update(s) will remain safely queued on this device until you sign back in.
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1, minHeight: 46 }}
                disabled={signingOut}
                onClick={() => setConfirmSignOut(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  flex: 1,
                  minHeight: 46,
                  background: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: '#fca5a5',
                }}
                disabled={signingOut}
                onClick={() => void handleConfirmSignOut()}
              >
                <LogOut size={15} />
                {signingOut ? 'Signing out...' : 'Confirm Sign Out'}
              </button>
            </div>
          </div>
        )}

        {signOutError && (
          <div
            role="alert"
            style={{
              fontSize: 13,
              color: '#fca5a5',
              background: 'var(--danger-soft)',
              padding: '10px 12px',
              borderRadius: 12,
            }}
          >
            {signOutError}
          </div>
        )}
      </section>

      {/* Rest Timer Sound & Notification Settings */}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>Rest Timer Sound &amp; Alerts</div>

        <ToggleRow
          icon={
            preferences.soundEnabled ? (
              <Volume2 size={18} color="#22c55e" />
            ) : (
              <VolumeX size={18} color="#71717a" />
            )
          }
          label="Notification Sound"
          description="10s warning beep &amp; rest complete alert"
          checked={preferences.soundEnabled}
          onToggle={() => toggle('soundEnabled')}
        />

        {/* Sound Volume Slider */}
        <div style={{ opacity: preferences.soundEnabled ? 1 : 0.45 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <label htmlFor="sound-volume-slider" style={{ fontSize: 13, fontWeight: 600 }}>
              Sound Volume
            </label>
            <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
              {Math.round(preferences.soundVolume * 100)}%
            </span>
          </div>
          <input
            id="sound-volume-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={!preferences.soundEnabled}
            value={Math.round(preferences.soundVolume * 100)}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                soundVolume: Number(e.target.value) / 100,
              })
            }
            style={{ width: '100%', accentColor: '#22c55e', cursor: 'pointer' }}
          />
        </div>

        {/* Preferred Sound Type Selector */}
        <div style={{ opacity: preferences.soundEnabled ? 1 : 0.45 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            Notification Sound Type
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {SOUND_TYPE_OPTIONS.map((opt) => {
              const selected = preferences.soundType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!preferences.soundEnabled}
                  aria-pressed={selected}
                  onClick={() => handleSelectSoundType(opt.id)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: selected ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    border: `1px solid ${selected ? 'var(--accent-border)' : 'var(--border-subtle)'
                      }`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: selected ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {opt.label}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    {opt.id === 'voice' && !speechSupported
                      ? 'Fallback beep (speech unsupported)'
                      : opt.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Vibration Toggle */}
        <ToggleRow
          icon={<Smartphone size={18} color={vibrationSupported ? '#22c55e' : '#71717a'} />}
          label="Vibration"
          description={
            vibrationSupported
              ? 'Vibrate on 10s warning and rest completion'
              : 'Not supported on this device/browser'
          }
          checked={preferences.vibrationEnabled}
          onToggle={() => toggle('vibrationEnabled')}
        />

        {/* Test Sound Button */}
        <button
          type="button"
          className="btn-secondary"
          style={{ minHeight: 44, fontSize: 14 }}
          onClick={handleTestSound}
        >
          <Bell size={16} />
          Test Sound
        </button>

        {testFeedback && (
          <div
            role="status"
            style={{
              fontSize: 12,
              color: 'var(--accent)',
              textAlign: 'center',
              background: 'var(--accent-soft)',
              padding: '8px 10px',
              borderRadius: 10,
            }}
          >
            {testFeedback}
          </div>
        )}
      </section>

      {/* Weekly Goal */}
      <section
        className="card"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Weekly Workout Goal</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            Target training days per week
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            aria-label="Decrease weekly goal"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                weeklyGoal: Math.max(1, preferences.weeklyGoal - 1),
              })
            }
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Minus size={16} />
          </button>
          <span
            className="tabular-nums"
            style={{ fontSize: 16, fontWeight: 700, minWidth: 20, textAlign: 'center' }}
          >
            {preferences.weeklyGoal}
          </span>
          <button
            type="button"
            aria-label="Increase weekly goal"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                weeklyGoal: Math.min(7, preferences.weeklyGoal + 1),
              })
            }
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={16} />
          </button>
        </div>
      </section>

      {/* Default Rest Intervals */}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>Default Rest Intervals</div>
        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 14,
            color: 'var(--text-secondary)',
          }}
        >
          <span>Strength exercises</span>
          <strong style={{ color: 'var(--text-primary)' }}>{preferences.defaultRestStrength}s</strong>
        </div>
        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 14,
            color: 'var(--text-secondary)',
          }}
        >
          <span>Bodyweight exercises</span>
          <strong style={{ color: 'var(--text-primary)' }}>{preferences.defaultRestBodyweight}s</strong>
        </div>
        <div
          className="tabular-nums"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 14,
            color: 'var(--text-secondary)',
          }}
        >
          <span>Isometric exercises</span>
          <strong style={{ color: 'var(--text-primary)' }}>{preferences.defaultRestIsometric}s</strong>
        </div>
      </section>

      {/* Onboarding Replay */}
      {onReplayTutorial && (
        <section className="card">
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', minHeight: 48, fontSize: 14 }}
            onClick={onReplayTutorial}
          >
            <Sparkles size={16} color="#22c55e" />
            Replay Tutorial
          </button>
        </section>
      )}

      {/* Reset Data */}
      <section className="card">
        {!confirmReset ? (
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.25)' }}
            onClick={() => setConfirmReset(true)}
          >
            <Trash2 size={16} />
            Reset All Workout Data
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
              This clears workout history, active sessions, and custom plan edits.
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{
                  flex: 1,
                  background: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: '#fca5a5',
                }}
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

interface ToggleRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  icon,
  label,
  description,
  checked,
  onToggle,
}) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {icon}
      <div>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{label}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{description}</div>
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      style={{
        width: 48,
        height: 28,
        borderRadius: 999,
        background: checked ? 'var(--accent)' : 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        padding: 3,
        display: 'flex',
        alignItems: 'center',
        justifyContent: checked ? 'flex-end' : 'flex-start',
        transition: 'background-color 0.2s ease',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: checked ? '#041208' : '#a1a1aa',
        }}
      />
    </button>
  </div>
);
