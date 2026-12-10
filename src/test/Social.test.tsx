import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES } from '../data/defaultWorkouts';
import * as supabaseLib from '../lib/supabase';
import * as socialService from '../services/socialService';
import { ProfileView } from '../views/ProfileView';
import { SocialView } from '../views/SocialView';

describe('FITNESSFREAK Social Fitness: Friend IDs, Friends & Challenges (Mocked)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays Friend ID, Copy, Share, Friends count, and Add Friends in ProfileView', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const onOpenFriends = vi.fn();

    render(
      <ProfileView
        preferences={DEFAULT_PREFERENCES}
        totalWorkouts={2}
        streak={1}
        userEmail="user@test.com"
        friendId="FF-A82K91"
        friendsCount={3}
        onOpenFriends={onOpenFriends}
        onUpdatePreferences={vi.fn()}
        onResetAllData={vi.fn()}
      />
    );

    expect(screen.getByText('FF-A82K91')).toBeInTheDocument();
    expect(screen.getByText('3 Friends')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy ID/i }));
    });
    expect(writeText).toHaveBeenCalledWith('FF-A82K91');
    expect(screen.getByText('Copied')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Friends/i }));
    expect(onOpenFriends).toHaveBeenCalledTimes(1);
  });

  it('searches by Friend ID, sends request, accepts incoming request, and prevents self-request', async () => {
    await expect(
      socialService.sendFriendRequest('user-a', 'user-a')
    ).rejects.toThrow(/cannot send a friend request to yourself/i);

    const searchSpy = vi
      .spyOn(socialService, 'searchUserByFriendId')
      .mockResolvedValue({
        id: 'user-c',
        fullName: 'Sam Runner',
        avatarUrl: null,
        friendId: 'FF-C99X12',
      });
    const sendSpy = vi
      .spyOn(socialService, 'sendFriendRequest')
      .mockResolvedValue(undefined);
    const respondSpy = vi
      .spyOn(socialService, 'respondToFriendRequest')
      .mockResolvedValue(undefined);
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <SocialView
        currentUserId="user-a"
        myFriendId="FF-A82K91"
        acceptedFriends={[]}
        incomingRequests={[
          {
            id: 'fr-1',
            requesterId: 'user-b',
            addresseeId: 'user-a',
            status: 'pending',
            createdAt: '2026-12-10T00:00:00Z',
            friendProfile: {
              id: 'user-b',
              fullName: 'Alex Lifter',
              avatarUrl: null,
              friendId: 'FF-B11Z44',
            },
          },
        ]}
        outgoingRequests={[]}
        challenges={[]}
        onRefreshSocial={onRefresh}
      />
    );

    expect(screen.getByText('1 pending')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search by Friend ID'), {
      target: { value: 'ff-c99x12' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Find/i }));
    });
    expect(searchSpy).toHaveBeenCalledWith('FF-C99X12');
    expect(screen.getByText('Sam Runner')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));
    });
    expect(sendSpy).toHaveBeenCalledWith('user-a', 'user-c');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Accept Alex Lifter/i }));
    });
    expect(respondSpy).toHaveBeenCalledWith('fr-1', 'accepted');
  });

  it('creates a friend challenge, displays progress, and renders ranked leaderboard', async () => {
    const createSpy = vi
      .spyOn(socialService, 'createChallenge')
      .mockResolvedValue('ch-1');
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <SocialView
        currentUserId="user-a"
        myFriendId="FF-A82K91"
        acceptedFriends={[
          {
            id: 'fr-2',
            requesterId: 'user-a',
            addresseeId: 'user-b',
            status: 'accepted',
            createdAt: '2026-12-10T00:00:00Z',
            friendProfile: {
              id: 'user-b',
              fullName: 'Alex Lifter',
              avatarUrl: null,
              friendId: 'FF-B11Z44',
            },
          },
        ]}
        incomingRequests={[]}
        outgoingRequests={[]}
        challenges={[
          {
            id: 'ch-existing',
            creatorId: 'user-a',
            title: '100 Pushups Weekly',
            description: 'Hit 100 pushups together',
            challengeType: 'pushups',
            customExerciseName: null,
            targetValue: 100,
            startDate: '2026-12-10',
            endDate: '2026-12-17',
            createdAt: '2026-12-10T00:00:00Z',
            participants: [
              {
                id: 'cp-2',
                challengeId: 'ch-existing',
                userId: 'user-b',
                status: 'accepted',
                currentProgress: 80,
                isCompleted: false,
                completedAt: null,
                profile: {
                  id: 'user-b',
                  fullName: 'Alex Lifter',
                  avatarUrl: null,
                  friendId: 'FF-B11Z44',
                },
              },
              {
                id: 'cp-1',
                challengeId: 'ch-existing',
                userId: 'user-a',
                status: 'accepted',
                currentProgress: 45,
                isCompleted: false,
                completedAt: null,
                profile: {
                  id: 'user-a',
                  fullName: 'You',
                  avatarUrl: null,
                  friendId: 'FF-A82K91',
                },
              },
            ],
          },
        ]}
        onRefreshSocial={onRefresh}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Challenges/i }));
    expect(screen.getByText('100 Pushups Weekly')).toBeInTheDocument();
    expect(screen.getByText('55 remaining')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View Details & Leaderboard/i }));
    expect(screen.getByRole('dialog', { name: 'Challenge Leaderboard' })).toBeInTheDocument();
    expect(screen.getByText('#1 Alex Lifter')).toBeInTheDocument();
    expect(screen.getByText('#2 You')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close leaderboard' }));

    // Open Create Challenge modal
    fireEvent.click(screen.getByRole('button', { name: /Create Challenge/i }));
    fireEvent.change(screen.getByLabelText('Challenge Title'), {
      target: { value: 'Squat Sprint' },
    });
    fireEvent.change(screen.getByLabelText('Challenge Type'), {
      target: { value: 'squats' },
    });
    fireEvent.change(screen.getByLabelText('Target Value'), {
      target: { value: '200' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Alex Lifter/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Launch Challenge/i }));
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        creatorId: 'user-a',
        title: 'Squat Sprint',
        challengeType: 'squats',
        targetValue: 200,
        invitedFriendIds: ['user-b'],
      })
    );
  });

  it('syncs completed workout session to challenges via verified RPC', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 2, error: null });
    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      rpc: mockRpc,
    } as never);

    const updated = await socialService.syncSessionToChallenges('sess-123');
    expect(mockRpc).toHaveBeenCalledWith('record_challenge_progress_from_session', {
      p_session_id: 'sess-123',
    });
    expect(updated).toBe(2);
  });
});

