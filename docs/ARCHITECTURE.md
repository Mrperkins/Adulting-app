# Architecture

```
Phone (installable PWA, React)
  │  supabase-js (user session, RLS)          │  /api/* (user's bearer token)
  ▼                                           ▼
Supabase Postgres + Auth + Storage      Vercel serverless functions (Node)
  - every table owner-scoped by RLS        - Gemini (server-side key only)
  - business rules in SQL:                 - NHTSA vPIC VIN decode + recalls
      project slot limit, recurrence,      - CPSC recalls
      XP, streaks, reminder queue,         - PDF manual text extraction (unpdf)
      cited-maintenance constraint         - Web Push sender
  - pg_cron → /api/cron/notify (5 min)   Vercel cron → /api/cron/recalls (daily)
```

## Principles

1. **The database enforces the rules.** The 3-project limit, recurrence, XP, reminders and "manual-sourced items must
   be cited" live in Postgres, so a buggy client can't break them. Tests: `supabase/tests/core_test.sql`.
2. **Secrets never reach the browser.** The client holds only the public Supabase URL/anon key and the VAPID public key.
3. **No fabricated facts.**
   - Maintenance items attributed to a manual must quote it; the server checks every quote appears on the cited page
     (`groundedItems`) and the database rejects uncited ones.
   - Troubleshooting answers only from the user's uploaded manual, with quotes verified the same way.
   - Without a manual, the app says so instead of guessing.
   - Recalls come from NHTSA and CPSC. Consumer-product matches are labeled "possible".
4. **Safety first in troubleshooting.** A keyword screen and an explicit safety question stop the flow before any AI
   call. Steps that mention a hazard are dropped.
5. **Degrade honestly.** `/api/health` reports which optional services are configured. Without an AI key, Unstuck
   falls back to labeled "standard starter steps" and photo/manual reading is hidden.
6. **AI is advisory, the user confirms.** Label photos pre-fill a form; manual proposals stay `proposed` until confirmed.

## Code map

| Path | What |
| --- | --- |
| `src/domain/` | Pure, tested logic shared by client and server (capacity filtering, grounding, safety, recalls mapping) |
| `src/data/hooks.ts` | All Supabase reads/writes (React Query) |
| `src/screens/` | Now, Plan, My life, Assets, Coach, sheets and overlays |
| `src/ui/` | Theme CSS (Elevated, Calm, HACKER_OS) and UI kit |
| `api/` | Serverless functions; `api/_lib/core.ts` holds swappable dependencies for tests |
| `supabase/migrations/` | Schema, RLS, triggers, RPCs, storage bucket |
| `public/sw.js` | Offline shell + push notifications |

## Notifications

Triggers maintain a `reminders` queue whenever tasks (with a time), commitments, events, maintenance items or recalls
change. Supabase `pg_cron` calls `/api/cron/notify` every 5 minutes; it sends Web Push to every subscribed device,
removes dead subscriptions and skips reminders more than 6 hours late.
