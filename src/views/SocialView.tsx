import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Plus,
  Search,
  Share2,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ChallengeRecord,
  ChallengeType,
  FriendshipRecord,
  PublicProfile,
} from '../types/social';
import {
  createChallenge,
  removeOrCancelFriendship,
  respondToChallengeInvite,
  respondToFriendRequest,
  searchUserByFriendId,
  sendFriendRequest,
} from '../services/socialService';

interface SocialViewProps {
  currentUserId: string | null;
  myFriendId?: string | null;
  initialFriendQuery?: string;
  acceptedFriends: FriendshipRecord[];
  incomingRequests: FriendshipRecord[];
  outgoingRequests: FriendshipRecord[];
  challenges: ChallengeRecord[];
  onRefreshSocial: () => Promise<void>;
}

type SocialSubTab = 'friends' | 'challenges';

const CHALLENGE_TYPE_OPTIONS: {
  id: ChallengeType;
  label: string;
  unit: string;
}[] = [
  { id: 'pushups', label: 'Push-up Challenge', unit: 'reps' },
  { id: 'squats', label: 'Squat Challenge', unit: 'reps' },
  { id: 'plank', label: 'Plank Challenge', unit: 'seconds' },
  { id: 'consistency', label: 'Workout Consistency', unit: 'workouts' },
  { id: 'custom_exercise', label: 'Custom Exercise', unit: 'reps/sec' },
  { id: 'custom_duration', label: 'Custom Duration', unit: 'seconds' },
];

export const SocialView: React.FC<SocialViewProps> = ({
  currentUserId,
  myFriendId,
  initialFriendQuery = '',
  acceptedFriends,
  incomingRequests,
  outgoingRequests,
  challenges,
  onRefreshSocial,
}) => {
  const [subTab, setSubTab] = useState<SocialSubTab>('friends');
  const [searchQuery, setSearchQuery] = useState(initialFriendQuery);
  const [copiedId, setCopiedId] = useState(false);
  const [searchResult, setSearchResult] = useState<PublicProfile | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<FriendshipRecord | null>(null);

  // Challenge state
  const [showCreateChallenge, setShowCreateChallenge] = useState(false);
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeRecord | null>(
    null
  );
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<ChallengeType>('pushups');
  const [cCustomExercise, setCCustomExercise] = useState('');
  const [cTarget, setCTarget] = useState(100);
  const [cStartDate, setCStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [cEndDate, setCEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [creatingChallenge, setCreatingChallenge] = useState(false);

  const pendingCount = incomingRequests.length + outgoingRequests.length;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSearchResult(null);
    setActionMsg(null);
    const q = searchQuery.trim().toUpperCase();
    if (!q) {
      setSearchError('Enter a Friend ID (e.g. FF-A82K91).');
      return;
    }
    setSearching(true);
    try {
      const found = await searchUserByFriendId(q);
      if (!found) {
        setSearchError('No user found with that Friend ID.');
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (targetId: string) => {
    if (!currentUserId) return;
    setSearchError(null);
    setActionMsg(null);
    try {
      await sendFriendRequest(currentUserId, targetId);
      setActionMsg('Friend request sent!');
      setSearchResult(null);
      setSearchQuery('');
      await onRefreshSocial();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const handleRespondFriend = async (
    friendshipId: string,
    decision: 'accepted' | 'rejected'
  ) => {
    setActionMsg(null);
    try {
      await respondToFriendRequest(friendshipId, decision);
      await onRefreshSocial();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleRemoveFriend = async (friendshipId: string) => {
    setActionMsg(null);
    try {
      await removeOrCancelFriendship(friendshipId);
      setSelectedFriend(null);
      await onRefreshSocial();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not remove friend.');
    }
  };

  const toggleInviteFriend = (friendUserId: string) => {
    setInvitedIds((prev) =>
      prev.includes(friendUserId)
        ? prev.filter((id) => id !== friendUserId)
        : [...prev, friendUserId]
    );
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || creatingChallenge) return;
    setSearchError(null);
    setCreatingChallenge(true);
    try {
      await createChallenge({
        creatorId: currentUserId,
        title: cTitle,
        description: cDesc,
        challengeType: cType,
        customExerciseName: cCustomExercise,
        targetValue: cTarget,
        startDate: cStartDate,
        endDate: cEndDate,
        invitedFriendIds: invitedIds,
      });
      setShowCreateChallenge(false);
      setCTitle('');
      setCDesc('');
      setCCustomExercise('');
      setInvitedIds([]);
      await onRefreshSocial();
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Could not create challenge.'
      );
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleRespondChallenge = async (
    participantId: string,
    decision: 'accepted' | 'rejected'
  ) => {
    try {
      await respondToChallengeInvite(participantId, decision);
      await onRefreshSocial();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not update invite.');
    }
  };

  if (!currentUserId) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 28 }}>
        <Users size={28} color="#71717a" />
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 10 }}>
          Sign In Required
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
          Sign in with your FITNESSFREAK account to add friends and join challenges.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header style={{ paddingTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
            Social
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
            {myFriendId ? `Your Friend ID: ${myFriendId}` : 'Connect with friends & compete'}
          </p>
        </div>
        {myFriendId && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 36, fontSize: 12, padding: '0 10px' }}
              onClick={async () => {
                try {
                  await navigator.clipboard?.writeText(myFriendId);
                  setCopiedId(true);
                  window.setTimeout(() => setCopiedId(false), 2000);
                } catch {
                  // ignore
                }
              }}
            >
              {copiedId ? <Check size={14} color="#22c55e" /> : <Copy size={14} />}
              {copiedId ? 'Copied' : 'Copy ID'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 36, fontSize: 12, padding: '0 10px' }}
              onClick={async () => {
                const url =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}/?addFriend=${encodeURIComponent(myFriendId)}`
                    : '';
                const text = url
                  ? `Add me on FITNESSFREAK! My Friend ID is ${myFriendId}: ${url}`
                  : `Add me on FITNESSFREAK! My Friend ID is ${myFriendId}`;
                if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                  try {
                    await navigator.share({ title: 'FITNESSFREAK Profile', text, ...(url ? { url } : {}) });
                    return;
                  } catch {
                    // fallback to clipboard
                  }
                }
                try {
                  await navigator.clipboard?.writeText(text);
                  setCopiedId(true);
                  window.setTimeout(() => setCopiedId(false), 2000);
                } catch {
                  // ignore
                }
              }}
            >
              <Share2 size={14} />
              Share Profile
            </button>
          </div>
        )}
      </header>

      {/* Sub-navigation: Friends / Challenges */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          type="button"
          className={subTab === 'friends' ? 'btn-primary' : 'btn-secondary'}
          style={{ minHeight: 44, fontSize: 14, boxShadow: 'none' }}
          onClick={() => setSubTab('friends')}
        >
          <Users size={16} />
          Friends ({acceptedFriends.length})
        </button>
        <button
          type="button"
          className={subTab === 'challenges' ? 'btn-primary' : 'btn-secondary'}
          style={{ minHeight: 44, fontSize: 14, boxShadow: 'none' }}
          onClick={() => setSubTab('challenges')}
        >
          <Trophy size={16} />
          Challenges ({challenges.length})
        </button>
      </div>

      {searchError && (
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
          {searchError}
        </div>
      )}

      {actionMsg && (
        <div
          role="status"
          style={{
            fontSize: 13,
            color: 'var(--accent)',
            background: 'var(--accent-soft)',
            padding: '10px 12px',
            borderRadius: 12,
          }}
        >
          {actionMsg}
        </div>
      )}

      {subTab === 'friends' ? (
        <>
          {/* Add Friends Search */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Add Friends</div>
            <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter Friend ID (e.g. FF-A82K91)"
                aria-label="Search by Friend ID"
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  padding: '0 12px',
                  fontSize: 14,
                }}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={searching}
                style={{ width: 'auto', minHeight: 44, padding: '0 16px', boxShadow: 'none' }}
              >
                <Search size={16} />
                {searching ? '...' : 'Find'}
              </button>
            </form>

            {searchResult && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--accent-border)',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>
                    {searchResult.fullName ?? 'FITNESSFREAK Athlete'}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--accent)' }}>
                    {searchResult.friendId}
                  </div>
                </div>
                {searchResult.id === currentUserId ? (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>You</span>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ width: 'auto', minHeight: 38, padding: '0 12px', fontSize: 13, boxShadow: 'none' }}
                    onClick={() => void handleSendRequest(searchResult.id)}
                  >
                    <UserPlus size={15} />
                    Add
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Friend Requests */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Friend Requests</span>
              <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: 'var(--amber)' }}>
                {pendingCount} pending
              </span>
            </div>

            {incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No pending friend requests.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'var(--bg-elevated)',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>
                        {req.friendProfile?.fullName ?? 'Athlete'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Incoming • {req.friendProfile?.friendId ?? 'FF-USER'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        aria-label={`Accept ${req.friendProfile?.fullName ?? 'friend'}`}
                        className="btn-primary"
                        style={{ width: 'auto', minHeight: 36, padding: '0 10px', fontSize: 12, boxShadow: 'none' }}
                        onClick={() => void handleRespondFriend(req.id, 'accepted')}
                      >
                        <Check size={14} />
                        Accept
                      </button>
                      <button
                        type="button"
                        aria-label={`Reject ${req.friendProfile?.fullName ?? 'friend'}`}
                        className="btn-secondary"
                        style={{ minHeight: 36, padding: '0 10px', fontSize: 12 }}
                        onClick={() => void handleRespondFriend(req.id, 'rejected')}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))}

                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'var(--bg-elevated)',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>
                        {req.friendProfile?.fullName ?? 'Athlete'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Outgoing • {req.friendProfile?.friendId ?? 'FF-USER'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 36, padding: '0 10px', fontSize: 12 }}
                      onClick={() => void handleRemoveFriend(req.id)}
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Accepted Friends */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Your Friends</div>
            {acceptedFriends.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No friends added yet. Search by Friend ID above to connect.
              </div>
            ) : (
              acceptedFriends.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFriend(f)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px',
                    borderRadius: 12,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                      {f.friendProfile?.fullName ?? 'FITNESSFREAK Athlete'}
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--accent)' }}>
                      {f.friendProfile?.friendId ?? 'FF-USER'}
                    </div>
                  </div>
                  <ChevronRight size={16} color="#71717a" />
                </button>
              ))
            )}
          </section>
        </>
      ) : (
        /* CHALLENGES TAB */
        <>
          <button
            type="button"
            className="btn-primary"
            style={{ minHeight: 48 }}
            onClick={() => setShowCreateChallenge(true)}
          >
            <Plus size={18} />
            Create Challenge
          </button>

          {challenges.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 28 }}>
              <Trophy size={28} color="#22c55e" />
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 10 }}>
                No Challenges Yet
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                Create a challenge and invite your accepted friends to compete.
              </div>
            </div>
          ) : (
            challenges.map((ch) => {
              const myPart = ch.participants.find((p) => p.userId === currentUserId);
              const myProgress = myPart?.currentProgress ?? 0;
              const remaining = Math.max(0, ch.targetValue - myProgress);
              const pct = Math.min(100, Math.round((myProgress / ch.targetValue) * 100));

              return (
                <div key={ch.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{ch.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {CHALLENGE_TYPE_OPTIONS.find((o) => o.id === ch.challengeType)?.label} •{' '}
                        {ch.startDate} to {ch.endDate}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: 999,
                        background: myPart?.isCompleted ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                        color: myPart?.isCompleted ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {myPart?.isCompleted ? 'Completed' : myPart?.status === 'invited' ? 'Invited' : `${pct}%`}
                    </span>
                  </div>

                  {myPart?.status === 'invited' ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ flex: 1, minHeight: 40, fontSize: 13, boxShadow: 'none' }}
                        onClick={() => void handleRespondChallenge(myPart.id, 'accepted')}
                      >
                        Accept Invite
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ flex: 1, minHeight: 40, fontSize: 13 }}
                        onClick={() => void handleRespondChallenge(myPart.id, 'rejected')}
                      >
                        Decline
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="progress-track" style={{ height: 6 }}>
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                        <span>{myProgress} / {ch.targetValue}</span>
                        <span>{remaining} remaining</span>
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 40, fontSize: 13 }}
                    onClick={() => setSelectedChallenge(ch)}
                  >
                    View Details &amp; Leaderboard
                  </button>
                </div>
              );
            })
          )}
        </>
      )}

      {/* Friend Profile Modal */}
      {selectedFriend && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Friend Profile"
          onClick={() => setSelectedFriend(null)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
                {selectedFriend.friendProfile?.fullName ?? 'Friend Profile'}
              </h3>
              <button type="button" onClick={() => setSelectedFriend(null)} aria-label="Close friend profile">
                <X size={20} />
              </button>
            </div>
            <div className="tabular-nums" style={{ fontSize: 14, color: 'var(--accent)', fontWeight: 700 }}>
              Friend ID: {selectedFriend.friendProfile?.friendId}
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ color: '#fca5a5', borderColor: 'rgba(239,68,68,0.3)', background: 'var(--danger-soft)' }}
              onClick={() => void handleRemoveFriend(selectedFriend.id)}
            >
              <UserMinus size={16} />
              Remove Friend
            </button>
          </div>
        </div>
      )}

      {/* Create Challenge Modal */}
      {showCreateChallenge && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Create Challenge"
          onClick={() => setShowCreateChallenge(false)}
        >
          <div
            className="sheet-panel"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: '88dvh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Create Challenge</h3>
              <button type="button" onClick={() => setShowCreateChallenge(false)} aria-label="Close create challenge">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateChallenge} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="text"
                required
                placeholder="Challenge Title"
                aria-label="Challenge Title"
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                style={fieldStyle}
              />
              <input
                type="text"
                placeholder="Description (optional)"
                aria-label="Challenge Description"
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                style={fieldStyle}
              />
              <select
                aria-label="Challenge Type"
                value={cType}
                onChange={(e) => setCType(e.target.value as ChallengeType)}
                style={fieldStyle}
              >
                {CHALLENGE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.unit})
                  </option>
                ))}
              </select>
              {cType === 'custom_exercise' && (
                <input
                  type="text"
                  required
                  placeholder="Custom Exercise Name (e.g. Burpees)"
                  aria-label="Custom Exercise Name"
                  value={cCustomExercise}
                  onChange={(e) => setCCustomExercise(e.target.value)}
                  style={fieldStyle}
                />
              )}
              <input
                type="number"
                min={1}
                required
                aria-label="Target Value"
                value={cTarget}
                onChange={(e) => setCTarget(Number(e.target.value) || 1)}
                style={fieldStyle}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input type="date" aria-label="Start Date" value={cStartDate} onChange={(e) => setCStartDate(e.target.value)} style={fieldStyle} />
                <input type="date" aria-label="End Date" value={cEndDate} onChange={(e) => setCEndDate(e.target.value)} style={fieldStyle} />
              </div>

              {acceptedFriends.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Invite Friends</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {acceptedFriends.map((f) => {
                      const fUserId =
                        f.requesterId === currentUserId ? f.addresseeId : f.requesterId;
                      const checked = invitedIds.includes(fUserId);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => toggleInviteFriend(fUserId)}
                          className="btn-secondary"
                          style={{
                            minHeight: 38,
                            justifyContent: 'space-between',
                            borderColor: checked ? 'var(--accent-border)' : 'var(--border-subtle)',
                            color: checked ? 'var(--accent)' : 'var(--text-primary)',
                          }}
                        >
                          <span>{f.friendProfile?.fullName ?? f.friendProfile?.friendId}</span>
                          <span>{checked ? '✓ Invited' : 'Invite'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button type="submit" className="btn-primary" disabled={creatingChallenge}>
                {creatingChallenge ? 'Creating...' : 'Launch Challenge'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Challenge Details & Leaderboard Modal */}
      {selectedChallenge && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Challenge Leaderboard"
          onClick={() => setSelectedChallenge(null)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
                {selectedChallenge.title}
              </h3>
              <button type="button" onClick={() => setSelectedChallenge(null)} aria-label="Close leaderboard">
                <X size={20} />
              </button>
            </div>
            {selectedChallenge.description && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {selectedChallenge.description}
              </div>
            )}
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
              Leaderboard (Target: {selectedChallenge.targetValue})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedChallenge.participants.map((p, idx) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                      #{idx + 1} {p.profile?.fullName ?? p.profile?.friendId ?? 'Athlete'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {p.status} {p.isCompleted ? '• Completed' : ''}
                    </div>
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent)' }}>
                    {p.currentProgress} / {selectedChallenge.targetValue}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const fieldStyle: React.CSSProperties = {
  width: '100%',
  height: 44,
  borderRadius: 12,
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border-subtle)',
  color: 'var(--text-primary)',
  padding: '0 12px',
  fontSize: 14,
};

