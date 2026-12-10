export type FriendshipStatus = 'pending' | 'accepted' | 'rejected';

export type ChallengeType =
  | 'pushups'
  | 'squats'
  | 'plank'
  | 'consistency'
  | 'custom_exercise'
  | 'custom_duration';

export type ChallengeParticipantStatus = 'invited' | 'accepted' | 'rejected';

export interface PublicProfile {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  friendId: string;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  createdAt: string;
  friendProfile: PublicProfile | null;
}

export interface ChallengeParticipantRecord {
  id: string;
  challengeId: string;
  userId: string;
  status: ChallengeParticipantStatus;
  currentProgress: number;
  isCompleted: boolean;
  completedAt: string | null;
  profile: PublicProfile | null;
}

export interface ChallengeRecord {
  id: string;
  creatorId: string;
  title: string;
  description: string | null;
  challengeType: ChallengeType;
  customExerciseName: string | null;
  targetValue: number;
  startDate: string;
  endDate: string;
  createdAt: string;
  participants: ChallengeParticipantRecord[];
}

