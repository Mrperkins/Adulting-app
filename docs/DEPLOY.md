# Deploy for personal use (about 30 minutes)

You need free accounts at **supabase.com**, **vercel.com** and **aistudio.google.com** (for a Gemini key).

## 1. Supabase (database, sign-in, file storage)

1. Create a project. Note the **Project URL**, **anon key** and **service_role key** (Settings → API).
2. SQL editor → run every file in `supabase/migrations/` in name order (core, storage, then vault/subscriptions/protocols).
3. Authentication → URL Configuration → set **Site URL** to your Vercel URL (after step 2), and add it to Redirect URLs.
4. Optional, for phone sign-in without leaving the app: Authentication → Email Templates → Magic Link, add
   `Your code: {{ .Token }}` to the template.

## 2. Push notification keys

On any computer with Node: `npx web-push generate-vapid-keys`. Keep both keys.

## 3. Vercel (app + server functions)

1. Import the GitHub repo `Mrperkins/Adulting-app`. Framework: Vite (detected from `vercel.json`).
2. Environment variables (all environments):

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL`, `SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY` | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (server only) |
| `GEMINI_API_KEY` | from Google AI Studio |
| `GEMINI_MODEL` | `gemini-2.5-flash` (optional) |
| `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY` | VAPID public key |
| `VAPID_PRIVATE_KEY` | VAPID private key |
| `VAPID_SUBJECT` | `mailto:you@example.com` |
| `CRON_SECRET` | a long random string |

3. Deploy. Visit `https://YOUR-APP.vercel.app/api/health`: it should show `"ai": true, "push": true`.

## 4. Turn on the notification sender

Supabase → Database → Extensions: enable **pg_cron** and **pg_net**. Then edit and run `supabase/setup_cron.sql`
with your Vercel URL and the same `CRON_SECRET`.

## 5. On your phone

Open the app URL. **iPhone:** Share → Add to Home Screen, then open it from the Home Screen (required for
notifications). Settings (gear) → turn on **Notifications on this device**.

## Checks

- `npm test` (API + domain), `npm run test:sql` (database, needs local Postgres), `npm run typecheck`.
- UI smoke test: see the header of `tests/e2e/smoke.py`.
- Full-stack test as a real user (62 checks against real Postgres, RLS, triggers, storage and the /api handlers):
  `npm run build:stack && npm run test:stack &` then `python3 tests/e2e/fullstack.py` (needs Python Playwright).
