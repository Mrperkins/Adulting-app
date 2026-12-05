# ADULTING_OS

A personal operating system for life admin and follow-through, designed for ADHD brains: one locked commitment a
day, help getting unstuck, a capped project carousel, and source-grounded care for the physical things you own.

Three looks: **Elevated**, **Calm** and **HACKER_OS**. Mobile-first and installable.

- **Now:** energy check, Daily Commitment Lock, Focus Lock timer, Unstuck Protocol, capacity-aware task list, essential mode
- **Plan:** week schedule with reminders, tasks (recurring, essential), Project Carousel and the Hangar, routines
- **My life:** progress, Life Packs, life balance, assets with manuals, cited maintenance, service history, recalls, safe troubleshooting
- **Coach:** tone, check-in times, barrier patterns
- **Capture:** one tap from anywhere, with dictation

Stack: React + TypeScript (Vite), Supabase (Postgres, Auth, Storage), Vercel functions, Gemini (server-side only),
NHTSA and CPSC public APIs, Web Push.

- Deploy: [`docs/DEPLOY.md`](docs/DEPLOY.md)
- What's built and what's next: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- How it fits together: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Audit of the earlier versions: [`docs/AUDIT.md`](docs/AUDIT.md)
- Design reference: [`docs/design/adulting-os-v4-mockup.html`](docs/design/adulting-os-v4-mockup.html)

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # app on :5173 (use `vercel dev` to run /api locally too)
npm test && npm run test:sql && npm run typecheck
```
