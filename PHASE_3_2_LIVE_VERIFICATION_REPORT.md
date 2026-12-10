# FITTRACK – Phase 3.2: Live Supabase Authentication & Database Verification Report

**Date:** 2026-12-08  
**Workspace:** `c:\Users\user\.gemini\antigravity\scratch\fittrack`

---

## 1. Live Verification Attempt & Blocker

An automated live verification script (`live_verify.mjs`) was executed against `.env.local` in `C:\Users\user\.gemini\antigravity\scratch\fittrack`.

**Result:** **FAILED / BLOCKED AT CONNECTION**

```json
{
  "cwd": "C:\\Users\\user\\.gemini\\antigravity\\scratch\\fittrack",
  "hasUrl": true,
  "urlLen": 88,
  "startsHttps": false,
  "containsPostgres": true,
  "containsSupabase": true,
  "hasKey": true
}
```

- `VITE_SUPABASE_URL` in `.env.local` is currently an 88-character PostgreSQL connection string (`containsPostgres: true`, `startsHttps: false`), **not** an `https://<project-ref>.supabase.co` Supabase Project URL.
- `@supabase/supabase-js` `createClient(url, key)` requires the HTTPS Project URL (`https://<project-ref>.supabase.co`).

---

## 2. Live Test Status Matrix

| Test Category | Status | Details |
|---|---|---|
| **1. Authentication Verification** (Sign up, confirmation, sign in, refresh persistence, sign out, redirect, invalid credentials) | **NOT TESTED** | Blocked by invalid `VITE_SUPABASE_URL` (PostgreSQL connection string in `.env.local`). |
| **2. Profile & Default Plan Verification** (`profiles`, `user_preferences`, `workout_plans`, `workout_days`, `plan_exercises`, no duplicates) | **NOT TESTED** | Blocked by invalid `VITE_SUPABASE_URL`. |
| **3. Row Level Security Verification** (User A vs User B isolation, anonymous access, RPC ownership) | **NOT TESTED** | Blocked by invalid `VITE_SUPABASE_URL`. |
| **4. Live Logout Verification** (Live browser Sign Out, confirmation dialog, offline mutation preservation, account switch) | **NOT TESTED** | Blocked by invalid `VITE_SUPABASE_URL` (and Chrome remote debugging is not enabled). |
| **5. Automated Static & Mocked Checks** (`tsc --noEmit`, `npm run build`, `npm test`) | **PASSED** | `tsc` 0 errors, `vite build` succeeded, `vitest run` passed 21/21 local/mocked tests. |

---

## 3. Findings

- **Authentication Findings:** Code-level auth (`AuthView.tsx`, `useAuth.ts`, `authService.ts`) and Sign Out UI (`ProfileView.tsx`) are implemented and pass mocked tests, but live Supabase Auth could not be exercised because `VITE_SUPABASE_URL` is not an `https://` URL.
- **Database & RLS Findings:** Migrations `0001`–`0005` define RLS on all 8 tables and `auth.uid()` checks in RPCs, but live execution against PostgreSQL remains unverified.
- **Security Warning:** `VITE_SUPABASE_URL` in `.env.local` currently holds a `postgres...` connection string. A PostgreSQL connection string contains database credentials and must never be stored in a `VITE_*` frontend variable.

---

## 4. Recommended Next Steps

1. In [Supabase Dashboard](https://supabase.com/dashboard) → **Project Settings → Data API (or API)**, copy the **Project URL** (`https://<your-project-ref>.supabase.co`).
2. Replace the `postgres...` string in `.env.local` with that `https://...supabase.co` URL (keep `VITE_SUPABASE_ANON_KEY`).
3. Ensure migrations `0001`–`0005` are applied in the Supabase SQL Editor.
4. Restart Vite (`npm run dev`) and re-run live two-account verification.

