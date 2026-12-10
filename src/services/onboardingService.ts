import { getSupabaseClient } from '../lib/supabase';

export interface OnboardingStatus {
  completed: boolean;
  skipped: boolean;
  completedAt: string | null;
}

const DEFAULT_ONBOARDING_STATUS: OnboardingStatus = {
  completed: false,
  skipped: false,
  completedAt: null,
};

function cacheKey(userId: string): string {
  return `fittrack_u_${userId}_onboarding_v1`;
}

function readCachedStatus(userId: string): OnboardingStatus | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingStatus>;
    return {
      completed: Boolean(parsed.completed),
      skipped: Boolean(parsed.skipped),
      completedAt: parsed.completedAt ?? null,
    };
  } catch {
    return null;
  }
}

function writeCachedStatus(userId: string, status: OnboardingStatus): void {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(status));
  } catch {
    // ignore storage errors
  }
}

export async function fetchOnboardingStatus(
  userId: string
): Promise<OnboardingStatus> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return readCachedStatus(userId) ?? DEFAULT_ONBOARDING_STATUS;
  }

  try {
    const { data, error } = await supabase
      .from('user_onboarding')
      .select('completed, skipped, completed_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return readCachedStatus(userId) ?? DEFAULT_ONBOARDING_STATUS;
    }

    if (!data) {
      return readCachedStatus(userId) ?? DEFAULT_ONBOARDING_STATUS;
    }

    const status: OnboardingStatus = {
      completed: data.completed,
      skipped: data.skipped,
      completedAt: data.completed_at,
    };
    writeCachedStatus(userId, status);
    return status;
  } catch {
    return readCachedStatus(userId) ?? DEFAULT_ONBOARDING_STATUS;
  }
}

export async function saveOnboardingStatus(
  userId: string,
  update: { completed: boolean; skipped: boolean }
): Promise<OnboardingStatus> {
  const completedAt = new Date().toISOString();
  const nextStatus: OnboardingStatus = {
    completed: update.completed,
    skipped: update.skipped,
    completedAt,
  };

  writeCachedStatus(userId, nextStatus);

  const supabase = getSupabaseClient();
  if (!supabase) {
    return nextStatus;
  }

  const { data, error } = await supabase
    .from('user_onboarding')
    .upsert(
      {
        user_id: userId,
        completed: update.completed,
        skipped: update.skipped,
        completed_at: completedAt,
      },
      { onConflict: 'user_id' }
    )
    .select('completed, skipped, completed_at')
    .single();

  if (error) {
    throw error;
  }

  const persisted: OnboardingStatus = {
    completed: data.completed,
    skipped: data.skipped,
    completedAt: data.completed_at,
  };
  writeCachedStatus(userId, persisted);
  return persisted;
}

