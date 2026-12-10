import { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';

export interface AuthResult {
  user: User | null;
  session: Session | null;
  error: string | null;
}

function getAuthRedirectUrl(): string | undefined {
  const configuredSiteUrl = (
    import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined
  )?.trim();
  if (configuredSiteUrl && configuredSiteUrl.startsWith('http')) {
    return configuredSiteUrl;
  }
  return typeof window !== 'undefined' ? window.location.origin : undefined;
}

function formatAuthError(message?: string | null): string | null {
  if (!message) return null;
  if (message.toLowerCase().includes('rate limit')) {
    return 'Email rate limit exceeded. Please wait a few minutes before requesting another email.';
  }
  return message;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName?: string
): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { user: null, session: null, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      data: fullName ? { full_name: fullName.trim() } : undefined,
    },
  });

  return {
    user: data.user,
    session: data.session,
    error: formatAuthError(error?.message),
  };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { user: null, session: null, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  return {
    user: data.user,
    session: data.session,
    error: error?.message ?? null,
  };
}

export async function signOut(): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { error: null };
  const { error } = await supabase.auth.signOut();
  return { error: error?.message ?? null };
}

export async function resetPassword(email: string): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getAuthRedirectUrl(),
  });
  return { error: formatAuthError(error?.message) };
}

export async function updateUserPassword(
  newPassword: string
): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  return { error: error?.message ?? null };
}

export async function getCurrentSession(): Promise<Session | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

