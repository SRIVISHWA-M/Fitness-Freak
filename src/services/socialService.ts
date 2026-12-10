import { getSupabaseClient } from '../lib/supabase';
import {
  ChallengeParticipantRecord,
  ChallengeRecord,
  ChallengeType,
  FriendshipRecord,
  PublicProfile,
} from '../types/social';

export async function fetchMyPublicProfile(
  userId: string
): Promise<PublicProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, friend_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    id: data.id,
    fullName: data.full_name,
    avatarUrl: data.avatar_url,
    friendId: data.friend_id,
  };
}

export async function searchUserByFriendId(
  friendId: string
): Promise<PublicProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const trimmed = friendId.trim().toUpperCase();
  if (!trimmed) return null;

  const { data, error } = await supabase.rpc('search_user_by_friend_id', {
    p_friend_id: trimmed,
  });

  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;

  return {
    id: row.id,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    friendId: row.friend_id,
  };
}

async function fetchSocialProfilesMap(
  userIds: string[]
): Promise<Map<string, PublicProfile>> {
  const map = new Map<string, PublicProfile>();
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return map;

  const supabase = getSupabaseClient();
  if (!supabase) return map;

  const { data, error } = await supabase.rpc('get_social_profiles', {
    p_user_ids: uniqueIds,
  });
  if (error || !data) return map;

  for (const row of data) {
    map.set(row.id, {
      id: row.id,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
      friendId: row.friend_id,
    });
  }
  return map;
}

export interface FriendshipsBundle {
  accepted: FriendshipRecord[];
  incoming: FriendshipRecord[];
  outgoing: FriendshipRecord[];
}

export async function fetchFriendships(
  userId: string
): Promise<FriendshipsBundle> {
  const supabase = getSupabaseClient();
  if (!supabase) return { accepted: [], incoming: [], outgoing: [] };

  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (error) throw error;
  const rows = data ?? [];

  const partnerIds = rows.map((r) =>
    r.requester_id === userId ? r.addressee_id : r.requester_id
  );
  const profileMap = await fetchSocialProfilesMap(partnerIds);

  const accepted: FriendshipRecord[] = [];
  const incoming: FriendshipRecord[] = [];
  const outgoing: FriendshipRecord[] = [];

  for (const r of rows) {
    const partnerId = r.requester_id === userId ? r.addressee_id : r.requester_id;
    const item: FriendshipRecord = {
      id: r.id,
      requesterId: r.requester_id,
      addresseeId: r.addressee_id,
      status: r.status,
      createdAt: r.created_at,
      friendProfile: profileMap.get(partnerId) ?? null,
    };

    if (r.status === 'accepted') {
      accepted.push(item);
    } else if (r.status === 'pending') {
      if (r.addressee_id === userId) {
        incoming.push(item);
      } else {
        outgoing.push(item);
      }
    }
  }

  return { accepted, incoming, outgoing };
}

export async function sendFriendRequest(
  currentUserId: string,
  targetUserId: string
): Promise<void> {
  if (currentUserId === targetUserId) {
    throw new Error('You cannot send a friend request to yourself.');
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase.from('friendships').insert({
    requester_id: currentUserId,
    addressee_id: targetUserId,
    status: 'pending',
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('A friend request or friendship already exists with this user.');
    }
    throw error;
  }
}

export async function respondToFriendRequest(
  friendshipId: string,
  decision: 'accepted' | 'rejected'
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase
    .from('friendships')
    .update({ status: decision })
    .eq('id', friendshipId);

  if (error) throw error;
}

export async function removeOrCancelFriendship(
  friendshipId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('id', friendshipId);

  if (error) throw error;
}

export async function fetchChallenges(
  _userId: string
): Promise<ChallengeRecord[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data: challenges, error: cErr } = await supabase
    .from('challenges')
    .select('*')
    .order('created_at', { ascending: false });

  if (cErr) throw cErr;
  if (!challenges || challenges.length === 0) return [];

  const challengeIds = challenges.map((c) => c.id);
  const { data: participants, error: pErr } = await supabase
    .from('challenge_participants')
    .select('*')
    .in('challenge_id', challengeIds);

  if (pErr) throw pErr;

  const participantUserIds = (participants ?? []).map((p) => p.user_id);
  const profileMap = await fetchSocialProfilesMap(participantUserIds);

  return challenges.map((c) => {
    const cParticipants: ChallengeParticipantRecord[] = (participants ?? [])
      .filter((p) => p.challenge_id === c.id)
      .map((p) => ({
        id: p.id,
        challengeId: p.challenge_id,
        userId: p.user_id,
        status: p.status,
        currentProgress: p.current_progress,
        isCompleted: p.is_completed,
        completedAt: p.completed_at,
        profile: profileMap.get(p.user_id) ?? null,
      }))
      .sort((a, b) => b.currentProgress - a.currentProgress);

    return {
      id: c.id,
      creatorId: c.creator_id,
      title: c.title,
      description: c.description,
      challengeType: c.challenge_type,
      customExerciseName: c.custom_exercise_name,
      targetValue: c.target_value,
      startDate: c.start_date,
      endDate: c.end_date,
      createdAt: c.created_at,
      participants: cParticipants,
    };
  });
}

export async function createChallenge(params: {
  creatorId: string;
  title: string;
  description?: string;
  challengeType: ChallengeType;
  customExerciseName?: string;
  targetValue: number;
  startDate: string;
  endDate: string;
  invitedFriendIds: string[];
}): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const trimmedTitle = params.title.trim();
  if (!trimmedTitle) throw new Error('Challenge title is required.');
  if (params.targetValue <= 0) throw new Error('Target value must be positive.');
  if (params.endDate < params.startDate) {
    throw new Error('End date must be on or after start date.');
  }

  const { data: created, error: cErr } = await supabase
    .from('challenges')
    .insert({
      creator_id: params.creatorId,
      title: trimmedTitle,
      description: params.description?.trim() || null,
      challenge_type: params.challengeType,
      custom_exercise_name:
        params.challengeType === 'custom_exercise'
          ? params.customExerciseName?.trim() || null
          : null,
      target_value: Math.round(params.targetValue),
      start_date: params.startDate,
      end_date: params.endDate,
    })
    .select('id')
    .single();

  if (cErr) throw cErr;

  const participantRows = [
    {
      challenge_id: created.id,
      user_id: params.creatorId,
      invited_by: params.creatorId,
      status: 'accepted' as const,
      joined_at: new Date().toISOString(),
    },
    ...params.invitedFriendIds
      .filter((id) => id !== params.creatorId)
      .map((friendUserId) => ({
        challenge_id: created.id,
        user_id: friendUserId,
        invited_by: params.creatorId,
        status: 'invited' as const,
      })),
  ];

  const { error: pErr } = await supabase
    .from('challenge_participants')
    .insert(participantRows);

  if (pErr) throw pErr;
  return created.id;
}

export async function respondToChallengeInvite(
  participantId: string,
  decision: 'accepted' | 'rejected'
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase
    .from('challenge_participants')
    .update({
      status: decision,
      joined_at: decision === 'accepted' ? new Date().toISOString() : null,
    })
    .eq('id', participantId);

  if (error) throw error;
}

export async function syncSessionToChallenges(sessionId: string): Promise<number> {
  const supabase = getSupabaseClient();
  if (!supabase) return 0;

  const { data, error } = await supabase.rpc(
    'record_challenge_progress_from_session',
    { p_session_id: sessionId }
  );

  if (error) throw error;
  return data ?? 0;
}

