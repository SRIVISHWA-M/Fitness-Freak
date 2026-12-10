import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/database';

export type SupabaseConfigErrorReason =
  | 'ok'
  | 'missing_url'
  | 'postgres_url'
  | 'invalid_url'
  | 'missing_key';

export interface SupabaseConfigValidation {
  valid: boolean;
  reason: SupabaseConfigErrorReason;
  message: string | null;
}

export function validateSupabaseConfig(
  rawUrl?: string,
  rawAnonKey?: string
): SupabaseConfigValidation {
  const url = rawUrl?.trim() ?? '';
  const anonKey = rawAnonKey?.trim() ?? '';

  if (!url) {
    return {
      valid: false,
      reason: 'missing_url',
      message:
        'VITE_SUPABASE_URL is missing. Set VITE_SUPABASE_URL to your HTTPS Project URL in .env.local.',
    };
  }

  if (url.toLowerCase().startsWith('postgres')) {
    return {
      valid: false,
      reason: 'postgres_url',
      message:
        'VITE_SUPABASE_URL is a PostgreSQL connection string. Replace it with your HTTPS Project URL (https://<project-ref>.supabase.co) from Supabase Dashboard -> Project Settings -> Data API / API.',
    };
  }

  if (!url.startsWith('https://') || url.includes('your-project-ref')) {
    return {
      valid: false,
      reason: 'invalid_url',
      message:
        'VITE_SUPABASE_URL must be a valid https:// Supabase Project URL in .env.local.',
    };
  }

  if (!anonKey || anonKey === 'your-public-anon-key') {
    return {
      valid: false,
      reason: 'missing_key',
      message:
        'VITE_SUPABASE_ANON_KEY is missing. Set your publishable/anon key in .env.local.',
    };
  }

  return { valid: true, reason: 'ok', message: null };
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const configValidation = validateSupabaseConfig(supabaseUrl, supabaseAnonKey);

export const isSupabaseConfigured = configValidation.valid;
export const supabaseConfigError = configValidation.message;

if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
  console.info('[FITNESSFREAK Supabase Env Diagnostics]', {
    mode: import.meta.env.MODE,
    hasUrl: Boolean(supabaseUrl),
    hasAnonKey: Boolean(supabaseAnonKey),
    reason: configValidation.reason,
    isSupabaseConfigured,
  });
}

let client: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (!client) {
    client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
