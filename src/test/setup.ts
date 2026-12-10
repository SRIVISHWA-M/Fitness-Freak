import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Isolate unit/component tests from developer .env.local credentials
vi.stubEnv('VITE_SUPABASE_URL', '');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
